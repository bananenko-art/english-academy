"""Optional AI voices for listening tracks.

Gemini performs a whole conversation in one request and takes an acting note for every line.
OpenAI reads one line per request."""
import base64
from datetime import date
from concurrent.futures import ThreadPoolExecutor
from difflib import SequenceMatcher
import io
import json
from math import ceil
import re
import threading
import time
import unicodedata
import urllib.error
import urllib.request
import wave

from providers import Problem

URL = 'https://api.openai.com/v1/chat/completions'
MODEL = 'gpt-audio-1.5'
RATE = .08  # USD per minute of audio, approximate
PRICE = dict(text_in=2.5, text_out=10, audio_out=64)  # USD per million tokens
GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions'
GEMINI_MODEL = 'gemini-3.8-flash-tts'
GEMINI_SPEAKERS = 2  # prebuilt voices in one request
GEMINI_VOICES = {'female': ('Sulafat', 'Aoede', 'Callirrhoe', 'Leda'), 'male': ('Achird', 'Zubenelgenubi', 'Umbriel', 'Puck'),
                 '': ('Sulafat', 'Achird', 'Aoede')}
SOURCES = ('gemini', 'openai')
PREFS = 'speech_options'
VOICES = {'female': ('coral', 'shimmer', 'sage', 'marin'), 'male': ('ash', 'echo', 'cedar', 'ballad'),
          '': ('marin', 'alloy', 'cedar')}
LANGUAGES = dict(en='English', fr='French', de='German', es='Spanish', it='Italian', pt='Portuguese', ru='Russian',
                 zh='Chinese', ja='Japanese', ko='Korean', ar='Arabic', hi='Hindi')
GAP = .35
WAITS = (1, 3)  # seconds before a line is asked for again after a fault of the connection
READINGS = 4  # attempts to hear a line word for word
PAUSE = .2  # between two Gemini requests: a performed scene brings its own pauses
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


def gemini_key(get, ai):
    try:
        return ai.key(get('keys', {}), 'Gemini')
    except Problem:
        return ''


def gemini_price():
    """USD per million tokens (text, audio). Google announced the higher price for 2027."""
    return (.5, 9) if date.today().year < 2027 else (1, 18)


def source(get):
    prefs = get(PREFS, {})
    if prefs.get('source') in SOURCES:
        return prefs['source']
    return 'openai' if prefs.get('enabled') is True else 'browser'  # “enabled” was saved before there was a choice


def options(get, live_prefs, ai):
    return dict(source=source(get), keys=dict(gemini=bool(gemini_key(get, ai)), openai=bool(find_key(get, live_prefs, ai))),
                rates=dict(gemini=ceil(gemini_price()[1]*25*60/1e4)/100, openai=RATE))


def choose(put, value):
    if value not in ('browser', *SOURCES):
        raise Problem('CONFIG')
    put(PREFS, dict(source=value))


def client(get, live_prefs, ai):
    chosen = source(get)
    key = gemini_key(get, ai) if chosen == 'gemini' else find_key(get, live_prefs, ai) if chosen == 'openai' else ''
    return (Gemini if chosen == 'gemini' else Client)(key, ai) if key else None


def assign(turns, speakers, voices=VOICES):
    """A fixed voice for every speaker, in the order of the speaker list."""
    gender = {s['name']: s.get('voice', '') for s in speakers or [] if isinstance(s, dict) and s.get('name')}
    result = {}
    for name in [*gender, *(t['speaker'] for t in turns)]:
        if name in result:
            continue
        pool = voices.get(gender.get(name, ''), voices[''])
        free = [v for v in (*pool, voices[''][1]) if v not in result.values()]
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


# The same spoken word in two spellings.
SPELLINGS = dict(ok='okay', mr='mister', mrs='missus', dr='doctor', vs='versus', alright='allright', grey='gray', hmm='hm', mm='hm', mmm='hm',
                 ohh='oh', ahh='ah', aah='ah', yep='yeah', uhm='um', umm='um', colour='color', favourite='favorite', metre='meter', litre='liter', theatre='theater', centre='center')


def same_words(text, transcript):
    """The model may only differ in how it writes a number or joins a word."""
    a, b = words(text), words(transcript)
    if not b:
        return not a
    if ''.join(a) == ''.join(b):
        return True
    a, b = [[SPELLINGS.get(word, word) for word in side] for side in (a, b)]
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


def join(parts, gap=GAP):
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
        silence = (b'\x80' if width == 1 else b'\0') * (int(rate * gap) * channels * width)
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
    source, model, voices, url, timeout = 'openai', MODEL, VOICES, URL, 60
    rest = 15  # seconds before the next attempt at a recording that failed; the lines already made are kept

    def __init__(self, key, ai):
        self._key, self._ai = key, ai

    def headers(self):
        return {'Authorization': 'Bearer ' + self._key}

    def request(self, body):
        req = urllib.request.Request(self.url, json.dumps(body, ensure_ascii=False).encode(),
                                     {'Content-Type': 'application/json', **self.headers()})
        try:
            with urllib.request.build_opener(self._ai.NoRedirect).open(req, timeout=self.timeout) as res:
                return json.loads(res.read(32 * 1024 * 1024))
        except urllib.error.HTTPError as e:
            if e.code == 429 and self.out_of_money(e):
                raise Problem('CREDIT') from None
            raise Problem({401: 'KEY', 403: 'DENIED', 429: 'LIMIT', 400: 'CONFIG', 404: 'CONFIG', 503: 'BUSY'}
                          .get(e.code, 'NETWORK')) from None
        except ValueError:
            raise Problem('TTS') from None
        except Exception:
            raise Problem('NETWORK') from None

    def out_of_money(self, answer):
        try:
            return b'insufficient_quota' in answer.read(20_000)
        except (OSError, ValueError, AttributeError):
            return False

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

    def synthesize(self, turns, speakers, locale, level='', parts=None):
        """Return (wav, usage). A raised Problem carries the paid part in .usage.
        "parts" keeps the finished lines, so that the next attempt asks only for the others."""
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
            tone = f' Manner of this line: {turns[n]["tone"]}.' if turns[n].get('tone') else ''
            before = ' '.join(f'{t["speaker"]}: {t["text"]}' for t in turns[max(0, n-3):n])
            return tone + (f' You play {turns[n]["speaker"]}.' + (f' Said just before, for context only, never speak it: {before}' if before else '')
                    if len(voices) > 1 else '')

        def work(n):
            turn, faults, misread = turns[n], 0, 0
            sound = parts and parts.load(n)
            if sound:
                return sound
            try:
                while True:
                    try:
                        with slots:
                            if stop.is_set():
                                return None
                            # The lines before help the acting, but sometimes the model reads them too.
                            sound, transcript = self.turn(turn['text'], voices[turn['speaker']], language, count, scene(n) if misread < 2 else '')
                            if not length(sound):
                                raise Problem('TTS')
                    except Problem as exc:
                        if str(exc) not in ('NETWORK', 'BUSY', 'LIMIT', 'TTS') or faults == len(WAITS):
                            raise
                        stop.wait(WAITS[faults])
                        faults += 1
                        continue
                    if same_words(turn['text'], transcript):
                        if parts:
                            parts.save(n, sound)
                        return sound
                    misread += 1
                    if misread == READINGS:
                        raise Problem('TTS')
            except Exception as exc:
                errors.append(exc if isinstance(exc, Problem) else Problem('TTS'))
                # One line that is read wrong does not stop the others: they are kept.
                if str(errors[-1]) != 'TTS' or not parts:
                    stop.set()

        def usage():
            if not total['inp'] and not total['out']:
                return None
            usd = (total['inp'] * PRICE['text_in'] + max(0, total['out'] - total['audio']) * PRICE['text_out']
                   + total['audio'] * PRICE['audio_out']) / 1e6
            return dict(provider='OpenAI', model=MODEL, **total, usd=round(usd, 6))

        with ThreadPoolExecutor(max_workers=3) as pool:
            lines = list(pool.map(work, range(len(turns))))
        try:
            if errors:
                raise next((error for error in errors if str(error) != 'TTS'), errors[0])
            try:
                return join(lines), usage()
            except Problem:  # lines that do not fit together are of no use next time
                if parts:
                    parts.clear()
                raise
        except Problem as exc:
            exc.usage = usage()
            raise


def scenes(turns, limit=GEMINI_SPEAKERS):
    """Cut a conversation only where one more speaker would be too many."""
    result = []
    for turn in turns:
        if not result or len({t['speaker'] for t in result[-1]} | {turn['speaker']}) > limit:
            result.append([])
        result[-1].append(turn)
    return result


def length(sound):
    try:
        with wave.open(io.BytesIO(repair(sound)), 'rb') as wav:
            return wav.getnframes()/wav.getframerate()
    except (wave.Error, EOFError, ValueError, ZeroDivisionError) as exc:
        raise Problem('TTS') from exc


class Gemini(Client):
    source, model, voices, url, timeout = 'gemini', GEMINI_MODEL, GEMINI_VOICES, GEMINI_URL, 120
    rest = 60

    def headers(self):
        return {'x-goog-api-key': self._key}

    def scene(self, turns, voices, level):
        pace = 'unhurried and clear, for a beginner' if level.startswith('A1') else 'spontaneous everyday conversation, natural pace'
        names = list(dict.fromkeys(turn['speaker'] for turn in turns))
        content = []
        for turn in turns:
            note = dict(type='speech_metadata', style=', '.join(filter(None, (turn.get('tone'), pace))))
            if len(names) > 1:
                note['speaker'] = turn['speaker']
            content.append(dict(type='text', text=turn['text'], annotations=[note]))
        cast = (dict(speakers=[dict(speaker=name, voice=voices[name]) for name in names]) if len(names) > 1
                else [dict(voice=voices[names[0]])])
        data = self.request(dict(model=self.model, input=[dict(type='user_input', content=content)], store=False,
                                 response_format=dict(type='audio'), generation_config=dict(speech_config=cast)))
        try:
            parts = [base64.b64decode(item['data'], validate=True) for step in data['steps'] if step['type'] == 'model_output'
                     for item in step['content'] if item['type'] == 'audio']
            sound = join(parts, 0)
            # There is no transcript to compare. A recording that is far too short has lost lines.
            if length(sound) < sum(len(turn['text']) for turn in turns)/30:
                raise Problem('TTS')
            return sound
        except (KeyError, TypeError, ValueError, wave.Error, EOFError, ZeroDivisionError):
            raise Problem('TTS') from None

    def synthesize(self, turns, speakers, locale, level='', parts=None):
        voices = assign(turns, speakers, self.voices)
        made, failure = [], None

        def work(n, part):
            sound = parts and parts.load(n)
            if failure or sound:
                return sound
            for wait in (*WAITS[:1], None):
                try:
                    with slots:
                        sound = self.scene(part, voices, level)
                    break
                except Problem as exc:
                    if wait is None or str(exc) not in ('NETWORK', 'BUSY'):
                        raise
                    time.sleep(wait)
            made.append((sum(len(turn['text']) for turn in part), length(sound)))
            if parts:
                parts.save(n, sound)
            return sound

        def usage():
            if not made:
                return None
            text, audio = sum(chars for chars, _ in made)//4, round(sum(seconds for _, seconds in made)*25)
            price = gemini_price()
            return dict(provider='Gemini', model=self.model, inp=text, out=audio, audio=audio,
                        usd=round((text*price[0] + audio*price[1])/1e6, 6))

        with ThreadPoolExecutor(max_workers=2) as pool:
            jobs = [pool.submit(work, n, part) for n, part in enumerate(scenes(turns))]
            lines = []
            for job in jobs:
                try:
                    lines.append(job.result())
                except Exception as exc:
                    failure = failure or (exc if isinstance(exc, Problem) else Problem('TTS'))
        if failure:
            failure.usage = usage()
            raise failure
        return join(lines, PAUSE), usage()
