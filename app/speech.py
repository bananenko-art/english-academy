"""Optional paid OpenAI voices for listening tracks, one request per turn."""
import base64
from concurrent.futures import ThreadPoolExecutor
from difflib import SequenceMatcher
import io
import json
import re
import threading
import unicodedata
import urllib.error
import urllib.request
import wave

from providers import Problem

URL = 'https://api.openai.com/v1/chat/completions'
MODEL = 'gpt-audio-1.5'
RATE = .08  # USD per minute of audio, approximate
PRICE = dict(text_in=2.5, text_out=10, audio_out=64)  # USD per million tokens
PREFS = 'speech_options'
VOICES = {'female': ('coral', 'shimmer', 'sage', 'marin'), 'male': ('ash', 'echo', 'cedar', 'ballad'),
          '': ('marin', 'alloy', 'cedar')}
LANGUAGES = dict(en='English', fr='French', de='German', es='Spanish', it='Italian', pt='Portuguese', ru='Russian',
                 zh='Chinese', ja='Japanese', ko='Korean', ar='Arabic', hi='Hindi')
GAP = .35
slots = threading.BoundedSemaphore(3)


def find_key(get, live_prefs, ai):
    try:
        value = ai.key(get('keys', {}), 'OpenAI')
        if value:
            return value
    except Problem:
        pass
    try:
        saved = live_prefs().get('key')
        return ai.protect(saved, True) if saved else ''
    except (Problem, ValueError):
        return ''


def options(get, live_prefs, ai):
    return dict(available=bool(find_key(get, live_prefs, ai)), enabled=get(PREFS, {}).get('enabled') is True,
                model=MODEL, rate=RATE)


def enable(put, value):
    put(PREFS, dict(enabled=value is True))


def client(get, live_prefs, ai):
    if get(PREFS, {}).get('enabled') is not True:
        return None
    key = find_key(get, live_prefs, ai)
    return Client(key, ai) if key else None


def assign(turns, speakers):
    """A fixed voice for every speaker, in the order of the speaker list."""
    gender = {s['name']: s.get('voice', '') for s in speakers or [] if isinstance(s, dict) and s.get('name')}
    result = {}
    for name in [*gender, *(t['speaker'] for t in turns)]:
        if name in result:
            continue
        pool = VOICES.get(gender.get(name, ''), VOICES[''])
        free = [v for v in (*pool, 'alloy') if v not in result.values()]
        result[name] = free[0] if free else pool[len(result) % len(pool)]
    return result


def words(text):
    text = unicodedata.normalize('NFKD', text.casefold()).replace('œ', 'oe').replace('æ', 'ae')
    out = []
    for char in text:
        kind = unicodedata.category(char)
        if '\u0300' <= char <= '\u036f' or char in "'’ʼ":
            continue
        out.append(' ' if kind[0] in 'PSZC' else char)
    return ''.join(out).split()


def same_words(text, transcript):
    """The model may only differ in how it writes a number or joins a word."""
    a, b = words(text), words(transcript)
    if not b:
        return not a
    if ''.join(a) == ''.join(b):
        return True
    for tag, i, j, k, m in SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if tag == 'equal':
            continue
        left, right = a[i:j], b[k:m]
        if ''.join(left) == ''.join(right):
            continue
        digits = [sum(any(c.isdigit() for c in w) for w in side) for side in (left, right)]
        # Digits on exactly one side, spelled out by a limited number of words on the other.
        if tag != 'replace' or bool(digits[0]) == bool(digits[1]):
            return False
        if len(right if digits[0] else left) > 8 * max(digits) + len(left if digits[0] else right) - max(digits):
            return False
    return True


def repair(data):
    """Streamed WAV files announce sizes of 0xFFFFFFFF. Write the real ones."""
    data = bytearray(data)
    if data[:4] != b'RIFF' or data[8:12] != b'WAVE':
        raise Problem('TTS')
    data[4:8] = (len(data) - 8).to_bytes(4, 'little')
    offset = 12
    while offset + 8 <= len(data):
        size = int.from_bytes(data[offset+4:offset+8], 'little')
        if data[offset:offset+4] == b'data':
            data[offset+4:offset+8] = min(size, len(data) - offset - 8).to_bytes(4, 'little')
            break
        offset += 8 + size + size % 2
    return bytes(data)


def join(parts):
    shape, frames = None, []
    try:
        for part in parts:
            with wave.open(io.BytesIO(repair(part)), 'rb') as wav:
                current = (wav.getnchannels(), wav.getsampwidth(), wav.getframerate())
                sound = wav.readframes(wav.getnframes())
            sound = sound[:len(sound) - len(sound) % (current[0] * current[1])]
            if not sound or shape and current != shape:
                raise Problem('TTS')
            shape = current
            frames.append(sound)
        channels, width, rate = shape
        silence = (b'\x80' if width == 1 else b'\0') * (int(rate * GAP) * channels * width)
        stream = io.BytesIO()
        with wave.open(stream, 'wb') as out:
            out.setnchannels(channels)
            out.setsampwidth(width)
            out.setframerate(rate)
            out.writeframes(silence.join(frames))
        return stream.getvalue()
    except (wave.Error, EOFError, TypeError, ValueError, ZeroDivisionError) as exc:
        raise Problem('TTS') from exc


class Client:
    model = MODEL

    def __init__(self, key, ai):
        self._key, self._ai = key, ai

    def request(self, body):
        req = urllib.request.Request(URL, json.dumps(body, ensure_ascii=False).encode(),
                                     {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + self._key})
        try:
            with urllib.request.build_opener(self._ai.NoRedirect).open(req, timeout=60) as res:
                return json.loads(res.read(32 * 1024 * 1024))
        except urllib.error.HTTPError as e:
            raise Problem({401: 'KEY', 403: 'DENIED', 429: 'LIMIT', 400: 'CONFIG', 404: 'CONFIG', 503: 'BUSY'}
                          .get(e.code, 'NETWORK')) from None
        except ValueError:
            raise Problem('TTS') from None
        except Exception:
            raise Problem('NETWORK') from None

    def turn(self, text, voice, language, count, scene=''):
        body = dict(model=MODEL, modalities=['text', 'audio'], audio=dict(voice=voice, format='wav'), store=False,
                    messages=[dict(role='system', content=f'You are a voice actor recording a listening exercise in {language}. '
                                   'Speak the text between <line> tags exactly, word for word. Do not answer it, translate it, '
                                   'add or omit anything, and do not read the tags. Act it as a real person in this moment: '
                                   'lively intonation, natural stress, rhythm and short pauses, and the feeling the words '
                                   'suggest. Never read it out flatly. Speak clearly at a relaxed conversational pace.' + scene),
                              dict(role='user', content='<line>' + re.sub(r'</?line>', ' ', text) + '</line>')])
        data = self.request(body)
        try:
            count(data.get('usage') or {})
            audio = data['choices'][0]['message']['audio']
            return base64.b64decode(audio['data'], validate=True), str(audio.get('transcript') or '')
        except (AttributeError, KeyError, IndexError, TypeError, ValueError):
            raise Problem('TTS') from None

    def synthesize(self, turns, speakers, locale):
        """Return (wav, usage). A raised Problem carries the paid part in .usage."""
        voices = assign(turns, speakers)
        code = locale.split('-')[0].lower()
        language = LANGUAGES.get(code, 'the language ' + locale)
        total = dict(inp=0, out=0, audio=0)
        lock, stop = threading.Lock(), threading.Event()
        errors = []

        def count(usage):
            details = usage.get('completion_tokens_details') or {}
            with lock:
                total['inp'] += int(usage.get('prompt_tokens') or 0)
                total['out'] += int(usage.get('completion_tokens') or 0)
                total['audio'] += int(details.get('audio_tokens') or 0)

        def scene(n):
            before = ' '.join(f'{t["speaker"]}: {t["text"]}' for t in turns[max(0, n-3):n])
            return (f' You play {turns[n]["speaker"]}.' + (f' Said just before, for context only, never speak it: {before}' if before else '')
                    if len(voices) > 1 else '')

        def work(n):
            turn = turns[n]
            try:
                for _ in range(2):
                    with slots:
                        if stop.is_set():
                            return None
                        sound, transcript = self.turn(turn['text'], voices[turn['speaker']], language, count, scene(n))
                    if same_words(turn['text'], transcript):
                        return sound
                raise Problem('TTS')
            except Exception as exc:
                errors.append(exc if isinstance(exc, Problem) else Problem('TTS'))
                stop.set()

        def usage():
            if not total['inp'] and not total['out']:
                return None
            usd = (total['inp'] * PRICE['text_in'] + max(0, total['out'] - total['audio']) * PRICE['text_out']
                   + total['audio'] * PRICE['audio_out']) / 1e6
            return dict(provider='OpenAI', model=MODEL, **total, usd=round(usd, 6))

        with ThreadPoolExecutor(max_workers=3) as pool:
            parts = list(pool.map(work, range(len(turns))))
        try:
            if errors:
                raise errors[0]
            return join(parts), usage()
        except Problem as exc:
            exc.usage = usage()
            raise
