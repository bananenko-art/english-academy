"""Local listening tracks keyed by script, voices and synthesizer revision."""
from contextlib import contextmanager
import json
import os
import re
from pathlib import Path
import shutil
import subprocess
import tempfile
import threading
import time

from content_engine import digest, require
from providers import Problem
import speech as voices

BASE = Path(__file__).parent
REVISION = 2
MAX_BYTES = 32 * 1024 * 1024  # a talk of six minutes is about 16 MB
MAX_CACHE = 1024 * 1024 * 1024
MAX_PAID_BYTES = 48 * 1024 * 1024
MAX_PAID_CACHE = 3 * 1024 * 1024 * 1024  # about 600 tracks: what was paid for should stay
CHUNK = 600
guard = threading.Lock()
pruning = threading.Lock()
locks = {}  # script -> [lock, users]
rejected = {}  # script -> time until which a paid recording that failed is not tried again


def synthesize(turns, speakers, locale, level=''):
    """Windows voices."""
    shell = Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
    program = (BASE/'recording.ps1').read_text(encoding='utf-8')
    request = dict(turns=turns, locale=locale, slow=level in ('A1', 'A2'),
                   genders={s['name']: s['voice'] for s in speakers})
    try:
        result = subprocess.run([str(shell), '-NoProfile', '-NonInteractive', '-Command', program],
            input=json.dumps(request, ensure_ascii=False).encode('utf-8'),
            capture_output=True, creationflags=subprocess.CREATE_NO_WINDOW, timeout=45)
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise Problem('TTS') from exc
    if result.returncode or not 44 < len(result.stdout) <= MAX_BYTES or not result.stdout.startswith(b'RIFF'):
        raise Problem('TTS')
    return result.stdout


def split_text(text):
    """Keep each request short: cut long text after a sentence, else at a space."""
    parts = []
    for sentence in re.split(r'(?<=[.!?…])\s+|(?<=[。！？])', text.strip()):
        while len(sentence) > CHUNK:
            cut = sentence.rfind(' ', 1, CHUNK + 1)
            cut = cut if cut > 0 else CHUNK
            parts.append(sentence[:cut].strip())
            sentence = sentence[cut:].strip()
        if not sentence:
            continue
        if parts and len(parts[-1]) + len(sentence) < CHUNK:
            parts[-1] += ' ' + sentence
        else:
            parts.append(sentence)
    return parts


def acting(listening, count):
    """How each line is said. Built-in lessons keep these notes in one file, so saved copies have them too."""
    tones = listening.get('tones')
    if not tones:
        try:
            tones = json.loads((BASE/'content/tones.json').read_text(encoding='utf-8')).get(listening['recordingId'], {}).get('tones')
        except (OSError, ValueError, AttributeError):
            tones = None
    good = isinstance(tones, list) and len(tones) == count and all(isinstance(tone, str) and len(tone) <= 120 for tone in tones)
    return tones if good else []


def script(course, lesson_id, round_number):
    require(type(round_number) is int and 0 <= round_number < 4, 'listening round')
    lesson = next((item for item in course['lessons'] if item['id'] == lesson_id), None)
    require(lesson and len(lesson.get('tasks') or []) > 2, 'unknown recording')
    task = lesson['tasks'][2]
    for _ in range(round_number):
        task = task.get('followup') or {}
    locale = (lesson.get('contentLanguages') or {}).get('locale') or course['locale']
    level = lesson.get('level') or course.get('level', '')
    listening = task.get('listening') if lesson.get('contentVersion') == 2 else None
    speakers, tones = [], []
    if listening:
        turns = listening.get('turns')
        require(isinstance(turns, list) and 1 <= len(turns) <= 24, 'listening script')
        clean = []
        for turn in turns:
            require(isinstance(turn, dict) and isinstance(turn.get('speaker'), str) and isinstance(turn.get('text'), str)
                    and 0 < len(turn['speaker']) <= 100 and 0 < len(turn['text']) <= 1800, 'listening turn')
            clean.append(dict(speaker=turn['speaker'], text=turn['text']))
        require(sum(len(t['text']) for t in clean) <= 8000, 'listening script size')
        require(listening.get('recordingId') == digest([locale, clean]), 'recording no longer matches script')
        tones = acting(listening, len(clean))
        for item in listening.get('speakers') or []:
            if isinstance(item, dict) and isinstance(item.get('name'), str) and item.get('voice') in ('female', 'male'):
                speakers.append(dict(name=item['name'], voice=item['voice']))
    else:
        text = task.get('audio')
        require(isinstance(text, str) and text.strip() and len(text) <= 8000, 'listening script')
        clean = [dict(speaker='Narrator', text=text.strip())]
    parts = [dict(speaker=turn['speaker'], text=part, **({'tone': tones[n]} if tones else {}))
             for n, turn in enumerate(clean) for part in split_text(turn['text'])]
    require(parts, 'listening script')
    return parts, speakers, locale, level, digest([locale, clean])


@contextmanager
def single(key):
    with guard:
        entry = locks.setdefault(key, [threading.Lock(), 0])
        entry[1] += 1
    try:
        with entry[0]:
            yield
    finally:
        with guard:
            entry[1] -= 1
            if not entry[1]:
                locks.pop(key, None)


def load(path, limit):
    try:
        if 44 < path.stat().st_size <= limit:
            raw = path.read_bytes()
            os.utime(path)  # pruning removes the least recently played first
            return raw
    except OSError:
        pass
    return None


def save(path, raw, limit):
    """A full disk must not lose audio that is already made (and maybe paid for)."""
    temp = None
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=path.parent, suffix='.part', delete=False) as output:
            temp = Path(output.name)
            output.write(raw)
        os.replace(temp, path)
        prune(path, limit)
    except OSError:
        pass
    finally:
        if temp:
            temp.unlink(missing_ok=True)


class Parts:
    """Finished lines of a recording that is not complete yet."""
    def __init__(self, folder):
        self.folder = folder

    def load(self, n):
        return load(self.folder/f'{n}.wav', MAX_PAID_BYTES)

    def save(self, n, raw):
        temp = self.folder/f'{n}.part'
        try:
            self.folder.mkdir(parents=True, exist_ok=True)
            temp.write_bytes(raw)
            os.replace(temp, self.folder/f'{n}.wav')
        except OSError:
            pass

    def clear(self):
        shutil.rmtree(self.folder, ignore_errors=True)


def prune(keep, limit):
    with pruning:
        total = keep.stat().st_size
        others = [item for item in keep.parent.glob('*.wav')
                  if item != keep and re.fullmatch(r'[a-f0-9]{64}\.wav', item.name)]
        for item in sorted(others, key=lambda entry: entry.stat().st_mtime, reverse=True):
            size = item.stat().st_size
            if total + size > limit:
                item.unlink(missing_ok=True)
            else:
                total += size


def get_recording(root, course, lesson_id, round_number, speech=None, windows=True):
    """Return (wav, 'gemini'|'openai'|'windows', {'fallback': bool, 'usage': dict|None}).

    windows=False: the browser has better voices, so only an AI recording is of use."""
    turns, speakers, locale, level, identity = script(course, lesson_id, round_number)

    def place(maker):
        key = [identity, voices.assign(turns, speakers, maker.voices), maker.model, REVISION]
        if maker.source == 'gemini':
            key.append([turn.get('tone', '') for turn in turns])
        return root/'recordings'/maker.source/(digest(key)+'.wav')

    # The chosen voices come first. Without a choice any saved AI recording is better than none.
    makers = [speech] if speech else [voices.Gemini, voices.Client]
    paid = place(makers[0])
    local = root/'recordings'/(digest([identity, speakers, level in ('A1', 'A2'), 'system-speech', REVISION])+'.wav')

    def saved(path, source, limit, fallback=False, usage=None):
        raw = load(path, limit)
        return raw and (raw, source, dict(fallback=fallback, usage=usage))

    # Replays do not wait for a recording that is being made.
    def ready():
        return next(filter(None, (saved(place(maker), maker.source, MAX_PAID_BYTES) for maker in makers)), None)

    found = ready() or (None if speech or not windows else saved(local, 'windows', MAX_BYTES))
    if found:
        return found
    with single(identity):
        found = ready()
        if found:
            return found
        failure = usage = None
        if speech:
            if time.monotonic() < rejected.get(str(paid), 0):
                failure = Problem('TTS')  # do not pay again for every replay
            else:
                try:
                    parts = Parts(paid.with_suffix(''))
                    raw, usage = speech.synthesize(turns, speakers, locale, level, parts)
                    if not 44 < len(raw) <= MAX_PAID_BYTES:
                        raise Problem('TTS')
                    save(paid, raw, MAX_PAID_CACHE)
                    parts.clear()
                    return raw, speech.source, dict(fallback=False, usage=usage)
                except Problem as exc:
                    failure, usage = exc, getattr(exc, 'usage', None) or usage
                    if str(exc) == 'TTS':
                        rejected[str(paid)] = time.monotonic() + speech.rest
            # A recording by the other service is better than a computer voice.
            makers = [voices.Gemini, voices.Client]
            found = ready()
            if found:
                return *found[:2], dict(fallback=False, usage=usage)
        if not windows:
            error = failure or Problem('NATURAL')
            error.usage = usage
            raise error
        found = saved(local, 'windows', MAX_BYTES, bool(speech), usage)
        if found:
            return found
        try:
            raw = synthesize(turns, speakers, locale, level)
        except Problem as exc:
            error = failure or exc
            error.usage = usage
            raise error
        save(local, raw, MAX_CACHE)
        return raw, 'windows', dict(fallback=bool(speech), usage=usage)
