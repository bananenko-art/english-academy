"""Listening tracks: saved files, OpenAI voices (network mocked) and Windows voices."""
import base64
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
import io
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
from unittest.mock import patch
import wave

APP = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(APP), str(APP/'tests-content')]
import academy
from content_engine import digest, rounds_of
import providers
import recordings
import speech

KEY = 'sk-test-not-a-real-key-000000'
ANNA, TOM = dict(name='Anna', voice='female'), dict(name='Tom', voice='male')


def wav(frames=2400, rate=24000, sample=1, channels=1):
    stream = io.BytesIO()
    with wave.open(stream, 'wb') as out:
        out.setparams((channels, 2, rate, 0, 'NONE', 'not compressed'))
        out.writeframes(struct.pack('<h', sample)*frames*channels)
    return stream.getvalue()


def streamed(data):
    data = bytearray(data)
    data[4:8] = data[40:44] = b'\xff'*4
    return bytes(data)


def samples(data):
    with wave.open(io.BytesIO(data)) as source:
        return source.getnframes(), source.getframerate()


def v2(*turns, speakers=(ANNA, TOM), locale='en-US', level='B1'):
    turns = [dict(speaker=s, text=t) for s, t in turns or [('Anna', 'Is the train late?'), ('Tom', 'No, it is on time.')]]
    task = dict(audio='x', listening=dict(speakers=list(speakers), turns=turns, recordingId=digest([locale, turns])))
    lesson = dict(id='l1', contentVersion=2, level=level, contentLanguages=dict(locale=locale),
                  tasks=[{}, {}, dict(task, followup=old_task('Second round.'))])
    return dict(id='c1', locale=locale, level=level, lessons=[lesson])


def old_task(text):
    return dict(ask='a', audio=text)


def old(text='The shop opens at nine. Come early.', follow='It is closed today.'):
    task = old_task(text)
    if follow:
        task['followup'] = old_task(follow)
    return dict(id='c1', locale='en-US', level='A2', lessons=[dict(id='l1', tasks=[{}, {}, task])])


class Reply(io.BytesIO):
    pass


class OpenAI:
    """Stands in for the network. Answers every request with its own text."""
    def __init__(self, transcript=None, sound=None, error=None):
        self.transcript, self.sound, self.error = transcript, sound, error
        self.requests, self.lock, self.active, self.peak = [], threading.Lock(), 0, 0

    def __call__(self, opener, req, timeout=None):
        body = json.loads(req.data)
        text = body['messages'][1]['content'][6:-7]
        with self.lock:
            self.requests.append((req, body, timeout, text))
            attempt = sum(r[3] == text for r in self.requests)
            self.active += 1
            self.peak = max(self.peak, self.active)
        try:
            time.sleep(.02)
            code = self.error(text) if self.error else None
            if code:
                raise urllib.error.HTTPError(req.full_url, code, 'no', {}, None)
            heard = self.transcript(text, attempt) if self.transcript else text
            sound = self.sound(text) if self.sound else streamed(wav())
            return Reply(json.dumps(dict(
                choices=[dict(message=dict(audio=dict(data=base64.b64encode(sound).decode(), transcript=heard)))],
                usage=dict(prompt_tokens=100, completion_tokens=60, completion_tokens_details=dict(audio_tokens=50)))).encode())
        finally:
            with self.lock:
                self.active -= 1


class Case(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory(prefix='qa-')))
        self.enterContext(patch.dict(os.environ))
        os.environ.pop('OPENAI_API_KEY', None)
        self.enterContext(patch('urllib.request.OpenerDirector.open',
                                side_effect=AssertionError('Unexpected outbound request')))
        self.enterContext(patch.dict(recordings.rejected, clear=True))
        self.enterContext(patch.object(speech, 'WAITS', (0, 0)))

    def net(self, **kw):
        fake = OpenAI(**kw)
        self.enterContext(patch('urllib.request.OpenerDirector.open', new=lambda *a, **k: fake(*a, **k)))
        return fake

    def windows(self, **kw):
        kw.setdefault('return_value', wav(sample=7))
        mock = patch.object(recordings, 'synthesize', **kw)
        self.addCleanup(mock.stop)
        return mock.start()

    def client(self):
        return speech.Client(KEY, providers)

    def get(self, course, round_number=0, client=None):
        return recordings.get_recording(self.root, course, 'l1', round_number, client)


class SettingsTests(Case):
    def test_off_by_default_and_key_order(self):
        store = {}
        get = lambda k, d=None: store.get(k, d)
        put = store.__setitem__
        live = lambda: {}
        self.enterContext(patch.dict(os.environ))
        os.environ.pop('GEMINI_API_KEY', None)
        with patch.object(speech, 'date', wraps=speech.date) as day:
            day.today.return_value = speech.date(2026, 12, 31)
            self.assertEqual(speech.options(get, live, providers), dict(
                source='browser', keys=dict(gemini=False, openai=False), rates=dict(gemini=.02, openai=.08)))
            day.today.return_value = speech.date(2027, 1, 1)
            self.assertEqual(speech.options(get, live, providers)['rates']['gemini'], .03)
        store['speech_options'] = dict(enabled=True)  # saved by an earlier version
        self.assertEqual(speech.source(get), 'openai')
        speech.choose(put, 'openai')
        self.assertIsNone(speech.client(get, live, providers))
        with patch.object(providers, 'protect', side_effect=lambda value, decrypt=False: 'clear-'+value):
            live = lambda: dict(key='live')
            self.assertEqual(speech.client(get, live, providers)._key, 'clear-live')
            store['keys'] = dict(OpenAI='main')
            self.assertEqual(speech.client(get, live, providers)._key, 'clear-main')
            speech.choose(put, 'gemini')
            self.assertIsNone(speech.client(get, live, providers))
            store['keys']['Gemini'] = 'g'
            self.assertIsInstance(speech.client(get, live, providers), speech.Gemini)
        speech.choose(put, 'browser')
        self.assertIsNone(speech.client(get, live, providers))
        for value in (None, 'yes', True):
            with self.assertRaises(providers.Problem):
                speech.choose(put, value)
        self.assertNotIn('clear-', json.dumps(store))


class GeminiTests(Case):
    def gemini(self, seconds=20, code=None):
        requests = []

        class Reply(io.BytesIO):
            def __enter__(self): return self
            def __exit__(self, *a): pass

        def answer(req, timeout=None, **kw):
            requests.append((req, json.loads(req.data)))
            if code:
                raise urllib.error.HTTPError(req.full_url, code, '', {}, None)
            sound = base64.b64encode(wav(frames=int(24000*seconds))).decode()
            return Reply(json.dumps(dict(steps=[dict(type='thought'), dict(
                type='model_output', content=[dict(type='audio', data=sound)])])).encode())
        self.enterContext(patch('urllib.request.OpenerDirector.open', side_effect=answer))
        return requests

    def test_conversation_is_performed_in_one_request(self):
        requests = self.gemini()
        course = v2(('Anna', 'One.'), ('Tom', 'Two.'), ('Anna', 'Three.'))
        course['lessons'][0]['tasks'][2]['listening']['tones'] = ['calm', '', 'horrified, then laughing']
        client = speech.Gemini(KEY, providers)
        raw, source, note = self.get(course, client=client)
        self.assertEqual((source, note['fallback'], len(requests)), ('gemini', False, 1))
        req, body = requests[0]
        self.assertEqual(req.full_url, 'https://generativelanguage.googleapis.com/v1beta/interactions')
        self.assertEqual((req.get_header('X-goog-api-key'), req.get_header('Authorization')), (KEY, None))
        self.assertEqual((body['model'], body['response_format']), ('gemini-3.8-flash-tts', dict(type='audio')))
        lines = body['input'][0]['content']
        self.assertEqual([line['text'] for line in lines], ['One.', 'Two.', 'Three.'])
        marks = [line['annotations'][0] for line in lines]
        self.assertEqual([m['speaker'] for m in marks], ['Anna', 'Tom', 'Anna'])
        self.assertTrue(marks[2]['style'].startswith('horrified, then laughing, spontaneous'))
        self.assertTrue(marks[1]['style'].startswith('spontaneous'))
        self.assertEqual(body['generation_config']['speech_config'],
                         dict(speakers=[dict(speaker='Anna', voice='Sulafat'), dict(speaker='Tom', voice='Achird')]))
        self.assertEqual((note['usage']['provider'], note['usage']['audio']), ('Gemini', 500))
        # Saved, and played without a choice too. A new acting note makes a new recording.
        self.assertEqual(self.get(course, client=client)[0], raw)
        self.assertEqual(self.get(course)[1], 'gemini')
        self.assertEqual(len(requests), 1)
        course['lessons'][0]['tasks'][2]['listening']['tones'][0] = 'angry'
        self.get(course, client=client)
        self.assertEqual(len(requests), 2)

    def test_third_speaker_starts_a_new_scene(self):
        turns = [dict(speaker=name, text='Hello.') for name in 'ABACCAB']
        self.assertEqual([''.join(t['speaker'] for t in part) for part in speech.scenes(turns)], ['ABA', 'CCA', 'B'])
        requests = self.gemini()
        sound, usage = speech.Gemini(KEY, providers).synthesize(turns, [], 'en-GB', 'A1-zero')
        self.assertEqual(samples(sound)[0], 3*20*24000 + 2*int(24000*.2))
        single = next(body for _, body in requests if len(body['input'][0]['content']) == 1)
        self.assertIsInstance(single['generation_config']['speech_config'], list)
        self.assertNotIn('speaker', single['input'][0]['content'][0]['annotations'][0])
        self.assertIn('for a beginner', single['input'][0]['content'][0]['annotations'][0]['style'])

    def test_failures(self):
        with self.assertRaisesRegex(providers.Problem, 'TTS'):  # lines are missing
            self.gemini(seconds=.1)
            speech.Gemini(KEY, providers).synthesize([dict(speaker='A', text='A long line. '*9)], [], 'en-GB')
        self.gemini(code=429)
        with self.assertRaisesRegex(providers.Problem, 'LIMIT'):
            recordings.get_recording(self.root, v2(), 'l1', 0, speech.Gemini(KEY, providers), windows=False)
        self.assertEqual(list(self.root.rglob('*.wav')), [])

    def test_built_in_recordings_have_acting_notes(self):
        notes = json.loads((academy.BASE/'content/tones.json').read_text(encoding='utf-8'))
        sets = json.loads((academy.BASE/'web/lessons/index.json').read_text(encoding='utf-8'))['sets']
        seen = 0
        for name, count in sets.items():
            for n in range(1, count+1):
                lesson = json.loads((academy.BASE/f'web/lessons/{name}-{n:02}.json').read_text(encoding='utf-8'))
                tracks = rounds_of(lesson['tasks'][2])
                self.assertEqual(len(tracks), 3)
                for task in tracks:
                    listening = task['listening']
                    self.assertEqual(len(recordings.acting(listening, len(listening['turns']))), len(listening['turns']))
                    seen += 'tones' not in listening
        self.assertEqual(seen, len(notes))


class OpenAITests(Case):
    def test_request_voices_join_and_usage(self):
        fake = self.net()
        course = v2(('Anna', 'One.'), ('Tom', 'Two.'), ('Anna', 'Three.'), ('Tom', 'Four.'), ('Anna', 'Five.'))
        raw, source, note = self.get(course, client=self.client())
        self.assertEqual((source, note['fallback']), ('openai', False))
        self.assertEqual(samples(raw), (5*2400 + 4*int(24000*.35), 24000))
        self.assertLessEqual(fake.peak, 3)
        req, body, timeout, _ = fake.requests[0]
        self.assertEqual(req.full_url, 'https://api.openai.com/v1/chat/completions')
        self.assertEqual(req.get_header('Authorization'), 'Bearer '+KEY)
        self.assertEqual((timeout, body['model'], body['store']), (60, 'gpt-audio-1.5', False))
        self.assertIn('in English', body['messages'][0]['content'])
        voices = {r[3]: r[1]['audio']['voice'] for r in fake.requests}
        self.assertEqual([voices[w] for w in ('One.', 'Two.', 'Three.', 'Four.')], ['coral', 'ash', 'coral', 'ash'])
        usage = note['usage']
        self.assertEqual((usage['inp'], usage['out'], usage['audio']), (500, 300, 250))
        self.assertAlmostEqual(usage['usd'], (500*2.5 + 50*10 + 250*64)/1e6)
        self.assertNotIn('seconds', usage)
        # Saved: no new request, with or without the paid option.
        for client in (self.client(), None):
            self.assertEqual(self.get(course, client=client), (raw, 'openai', dict(fallback=False, usage=None)))
        self.assertEqual(len(fake.requests), 5)
        self.assertEqual(list(self.root.rglob('*.part')), [])
        for path in self.root.rglob('*'):
            self.assertNotIn(KEY, str(path))

    def test_voice_assignment(self):
        names = [dict(name=n, voice=v) for n, v in zip('abcdef', ['female', 'female', 'male', 'male', '', 'female'])]
        chosen = speech.assign([], names)
        self.assertEqual(list(chosen.values()), ['coral', 'shimmer', 'ash', 'echo', 'marin', 'sage'])
        self.assertEqual(speech.assign([dict(speaker='Narrator', text='x')], []), dict(Narrator='marin'))
        self.assertEqual(speech.assign([dict(speaker='Tom', text='x')], [ANNA, TOM]), dict(Anna='coral', Tom='ash'))

    def test_transcript_comparison(self):
        for text, heard in [('Where’s the café?', "wheres the Cafe"), ('At 9:30, please.', 'At nine thirty, please!'),
                            ('It costs twenty five euros.', 'It costs 25 euros.'), ('Send an e-mail.', 'Send an email.'),
                            ('Born in 1995.', 'born in nineteen ninety-five'), ('OK, Mr. Hill.', 'Okay, Mister Hill.'), ('L’hôtel, œuvre.', "l'hotel oeuvre")]:
            self.assertTrue(speech.same_words(text, heard), text)
        for text, heard in [('The train is late.', 'The train is not late.'), ('Is it late?', 'Yes, it is late.'),
                            ('Room 5.', 'Room'), ('Room 5.', 'Room five and please follow me to the second floor now then'),
                            ('Hello.', '')]:
            self.assertFalse(speech.same_words(text, heard), heard)

    def test_wrong_transcript_is_retried(self):
        fake = self.net(transcript=lambda text, attempt: 'Something else' if attempt < speech.READINGS else text)
        self.assertEqual(self.get(v2(), client=self.client())[1], 'openai')
        self.assertEqual(len(fake.requests), 2*speech.READINGS)

    def test_connection_fault_is_retried_and_finished_lines_are_kept(self):
        course = v2(('Anna', 'One.'), ('Tom', 'Two.'), ('Anna', 'Three.'))
        faults = [500, 503, 429]
        fake = self.net(error=lambda text: faults.pop() if faults else None)
        self.assertEqual(self.get(course, client=self.client())[1], 'openai')
        self.assertEqual(len(fake.requests), 6)
        # One line fails for good: the next attempt asks for this line only.
        course = v2(('Anna', 'Four.'), ('Tom', 'Five.'), ('Anna', 'Six.'))
        self.net(transcript=lambda text, attempt: 'Wrong' if text == 'Five.' else text)
        self.windows()
        self.assertEqual(self.get(course, client=self.client())[1], 'windows')
        fake = self.net()
        recordings.rejected.clear()
        self.assertEqual(self.get(course, client=self.client())[1], 'openai')
        self.assertEqual([r[3] for r in fake.requests], ['Five.'])
        self.assertEqual([p for p in (self.root/'recordings'/'openai').glob('*') if p.is_dir()], [])

    def test_saved_recording_of_the_other_service_is_used_after_a_failure(self):
        self.net()
        raw = self.get(v2(), client=self.client())[0]
        self.net(error=lambda text: 401)
        gemini = speech.Gemini(KEY, providers)
        with patch.object(speech.Gemini, 'request', side_effect=providers.Problem('KEY')):
            self.assertEqual(self.get(v2(), client=gemini)[:2], (raw, 'openai'))

    def test_empty_balance_has_its_own_message(self):
        error = urllib.error.HTTPError('u', 429, 'no', {}, io.BytesIO(b'{"error":{"code":"insufficient_quota"}}'))
        with patch('urllib.request.OpenerDirector.open', side_effect=error):
            with self.assertRaisesRegex(providers.Problem, 'CREDIT'):
                self.client().synthesize([dict(speaker='a', text='Hi.')], [], 'en-US')

    def test_partial_failure_falls_back_and_reports_paid_part(self):
        fake = self.net(transcript=lambda text, attempt: 'No.' if text.startswith('No') and attempt < 9 else text)
        fake.transcript = lambda text, attempt: 'Wrong words here' if text.startswith('No') else text
        windows = self.windows()
        raw, source, note = self.get(v2(), client=self.client())
        self.assertEqual((raw, source, note['fallback']), (wav(sample=7), 'windows', True))
        self.assertEqual(note['usage']['inp'], 100*len(fake.requests))
        count = len(fake.requests)
        # A rejected reading is not bought again on the next replay.
        self.assertEqual(self.get(v2(), client=self.client())[1:], ('windows', dict(fallback=True, usage=None)))
        self.assertEqual((len(fake.requests), windows.call_count), (count, 1))
        self.assertEqual(list((self.root/'recordings'/'openai').glob('*.wav')), [])

    def test_http_errors(self):
        for code, problem in [(401, 'KEY'), (403, 'DENIED'), (429, 'LIMIT'), (400, 'CONFIG'), (404, 'CONFIG'),
                              (503, 'BUSY'), (500, 'NETWORK')]:
            fake = self.net(error=lambda text, code=code: code)
            with self.assertRaisesRegex(providers.Problem, problem) as caught:
                self.client().synthesize([dict(speaker='a', text='Hi.')], [], 'en-US')
            self.assertEqual((len(fake.requests), caught.exception.usage), (3 if problem in ('LIMIT', 'BUSY', 'NETWORK') else 1, None))
        self.assertNotIn(KEY, str(caught.exception))

    def test_network_failure_stops_the_other_turns(self):
        with patch('urllib.request.OpenerDirector.open', side_effect=urllib.error.URLError('down')) as call:
            with self.assertRaisesRegex(providers.Problem, 'NETWORK'):
                self.client().synthesize([dict(speaker='a', text=str(i)) for i in range(12)], [], 'en-US')
        self.assertLess(call.call_count, 12)

    def test_bad_audio(self):
        for sound in (lambda t: b'not a wave', lambda t: wav(rate=16000 if t == 'Two.' else 24000),
                      lambda t: wav(channels=2 if t == 'Two.' else 1), lambda t: wav(0)):
            self.net(sound=sound)
            with self.assertRaisesRegex(providers.Problem, 'TTS'):
                self.client().synthesize([dict(speaker='a', text='One.'), dict(speaker='a', text='Two.')], [], 'en-US')

    def test_both_engines_fail(self):
        self.net(error=lambda text: 429)
        self.windows(side_effect=providers.Problem('TTS'))
        with self.assertRaisesRegex(providers.Problem, 'LIMIT'):
            self.get(v2(), client=self.client())
        with self.assertRaisesRegex(providers.Problem, 'TTS'):
            self.get(v2())
        self.assertEqual(list(self.root.rglob('*.wav')), [])

    def test_new_openai_track_replaces_saved_windows_track(self):
        self.windows()
        self.assertEqual(self.get(v2())[1:], ('windows', dict(fallback=False, usage=None)))
        self.net()
        self.assertEqual(self.get(v2(), client=self.client())[1], 'openai')
        self.assertEqual(self.get(v2())[1], 'openai')


class CacheTests(Case):
    def test_browser_voices_replace_the_windows_voice(self):
        # The browser has natural voices: nothing is synthesized, a saved OpenAI track still plays.
        course, windows = v2(), self.windows()
        ask = lambda client=None: recordings.get_recording(self.root, course, 'l1', 0, client, windows=False)
        with self.assertRaisesRegex(providers.Problem, 'NATURAL'):
            ask()
        self.net()
        self.assertEqual(ask(self.client())[1], 'openai')
        self.assertEqual(ask()[1], 'openai')
        windows.assert_not_called()

    def test_reuse_rounds_and_changed_script(self):
        windows = self.windows(side_effect=lambda *a: wav(sample=len(a[0][0]['text'])))
        course = v2()
        first = self.get(course)[0]
        self.assertEqual(self.get(course)[0], first)
        self.assertNotEqual(self.get(course, 1)[0], first)
        self.assertEqual(windows.call_count, 2)
        turns, speakers, locale, level = windows.call_args_list[0].args
        self.assertEqual((turns[1]['speaker'], speakers, locale, level), ('Tom', [ANNA, TOM], 'en-US', 'B1'))
        course['lessons'][0]['tasks'][2]['listening']['turns'][0]['text'] = 'Different script'
        with self.assertRaisesRegex(providers.Problem, 'CONTENT'):
            self.get(course)
        for bad in (2, True, -1):
            with self.assertRaisesRegex(providers.Problem, 'CONTENT'):
                self.get(course, bad)
        with self.assertRaisesRegex(providers.Problem, 'CONTENT'):
            recordings.get_recording(self.root, course, '../other', 0)

    def test_old_lessons_and_long_narrator_text(self):
        windows = self.windows()
        text = 'This is a fairly long sentence about the town. '*40 + 'word '*200
        self.get(old(text))
        turns, speakers, _, level = windows.call_args.args
        self.assertEqual(({t['speaker'] for t in turns}, speakers, level), ({'Narrator'}, [], 'A2'))
        self.assertTrue(len(turns) > 3 and all(0 < len(t['text']) <= recordings.CHUNK for t in turns))
        self.assertEqual(' '.join(t['text'] for t in turns).split(), text.split())
        self.get(old(), 1)
        self.assertEqual(windows.call_args.args[0][0]['text'], 'It is closed today.')
        for course, number in ((old(''), 0), (old(follow=''), 1)):
            with self.assertRaisesRegex(providers.Problem, 'CONTENT'):
                self.get(course, number)

    def test_single_synthesis_for_simultaneous_requests(self):
        def slow(*a):
            time.sleep(.1)
            return wav()
        windows = self.windows(side_effect=slow)
        with ThreadPoolExecutor(4) as pool:
            results = list(pool.map(lambda _: self.get(v2())[0], range(4)))
        self.assertEqual((windows.call_count, len(set(results))), (1, 1))
        self.assertEqual(recordings.locks, {})

    def test_slow_recording_does_not_block_other_replays(self):
        saved = v2()
        windows = self.windows()
        self.get(saved)
        started, release = threading.Event(), threading.Event()
        def stuck(*a):
            started.set()
            release.wait(5)
            return wav()
        windows.side_effect = stuck
        with ThreadPoolExecutor(2) as pool:
            slow = pool.submit(self.get, saved, 1)
            self.assertTrue(started.wait(5))
            try:
                self.assertEqual(pool.submit(self.get, saved).result(2)[1], 'windows')
            finally:
                release.set()
            slow.result(5)

    def test_pruning_order_and_separate_limits(self):
        self.windows(return_value=wav(1000))
        size = len(wav(1000))
        with patch.object(recordings, 'MAX_CACHE', size*2), patch.object(recordings, 'MAX_PAID_CACHE', size*40):
            self.net(sound=lambda t: wav(1000))
            self.get(old('Paid one.'), client=self.client())
            paid = list((self.root/'recordings'/'openai').glob('*.wav'))
            for i in range(4):
                before = set((self.root/'recordings').glob('*.wav'))
                self.get(old(f'Local {i}.'))
                for path in set((self.root/'recordings').glob('*.wav')) - before:
                    os.utime(path, (i+1, i+1))
        left = list((self.root/'recordings').glob('*.wav'))
        self.assertEqual(sorted(int(p.stat().st_mtime) for p in left), [3, 4])
        self.assertEqual(len(left), 2)
        self.assertEqual(list((self.root/'recordings'/'openai').glob('*.wav')), paid)
        self.assertGreater(recordings.MAX_PAID_CACHE, recordings.MAX_CACHE)

    def test_unwritable_folder_still_returns_audio(self):
        self.windows()
        (self.root/'recordings').write_text('a file in the way')
        self.assertEqual(self.get(v2())[0], wav(sample=7))


@unittest.skipUnless(sys.platform == 'win32', 'Windows voices')
class WindowsTests(Case):
    TURNS = [dict(speaker='Anna', text='Is <the> train & bus "late"?'), dict(speaker='Tom', text='No, it isn’t.')]

    def test_real_english_voice(self):
        raw = recordings.synthesize(self.TURNS, [ANNA, TOM], 'en-US')
        frames, rate = samples(raw)
        self.assertGreater(frames/rate, 2)
        alone = [dict(t, speaker='Anna') for t in self.TURNS]
        # With one installed voice the second speaker is announced by name.
        self.assertGreater(len(raw), len(recordings.synthesize(alone, [ANNA], 'en-US')))
        self.assertGreater(len(recordings.synthesize(alone, [ANNA], 'en-US', 'A1')),
                           len(recordings.synthesize(alone, [ANNA], 'en-US', 'B1')))

    def test_no_voice_for_language(self):
        with self.assertRaisesRegex(providers.Problem, 'TTS'):
            recordings.synthesize(self.TURNS, [], 'sw-KE')

    def ssml(self, voices, turns, speakers):
        """Run the script with stand-in voices and print the markup instead of speaking."""
        fake = ','.join(f"[pscustomobject]@{{Enabled=$true;VoiceInfo=[pscustomobject]@{{Name='{n}';Gender='{g}';"
                        f"Culture=[cultureinfo]'en-US'}}}}" for n, g in voices)
        program = (APP/'recording.ps1').read_text(encoding='utf-8')
        for find, put in [('$synth.GetInstalledVoices()', f'@({fake})'), ('$synth.SpeakSsml($ssml.ToString())',
                          '[Console]::Out.Write($ssml.ToString()); exit 0')]:
            self.assertIn(find, program)
            program = program.replace(find, put)
        request = dict(turns=[dict(speaker=s, text=t) for s, t in turns], locale='en-US', slow=False,
                       genders={s['name']: s['voice'] for s in speakers})
        result = subprocess.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', program],
                                input=json.dumps(request).encode(), capture_output=True, timeout=30,
                                creationflags=subprocess.CREATE_NO_WINDOW)
        self.assertEqual(result.returncode, 0, result.stderr)
        import xml.etree.ElementTree as tree
        return [(v.get('name'), v[0].get('pitch'), v[0].text)
                for v in tree.fromstring(result.stdout).findall('{*}voice')]

    def test_voices_by_gender_without_names(self):
        turns = [('Tom', 'A.'), ('Anna', 'B.'), ('Bob', 'C.')]
        out = self.ssml([('F', 'Female'), ('M', 'Male')], turns, [ANNA, TOM, dict(name='Bob', voice='male')])
        self.assertEqual([(v, text) for v, _, text in out], [('M', 'A.'), ('F', 'B.'), ('M', 'C.')])
        self.assertNotEqual(out[0][1], out[2][1])
        single = self.ssml([('F', 'Female')], [('Anna', 'A.'), ('Anna', 'B.'), ('Tom', 'C.')], [ANNA, TOM])
        self.assertEqual([text for _, _, text in single], ['Anna. A.', 'B.', 'Tom. C.'])
        self.assertNotEqual(single[0][1], single[2][1])
        narrator = self.ssml([('F', 'Female')], [('Narrator', 'A.'), ('Narrator', 'B.')], [])
        self.assertEqual([text for _, _, text in narrator], ['A.', 'B.'])


class RouteTests(Case):
    def test_authenticated_loopback(self):
        course = v2()
        other = dict(course, id='c2', lessons=[])
        self.windows()
        self.enterContext(patch.dict(os.environ, ACADEMY_HOME=str(self.root), ACADEMY_PORT='0'))
        self.enterContext(patch.multiple(academy, ROOT=self.root, stat={'status': 'off'}))
        academy.init()
        self.enterContext(patch.object(academy, 'current', return_value=(1, dict(courses=[course, other]))))
        from support import local_server
        def request(data, **headers):
            conn = HTTPConnection('127.0.0.1', academy.PORT, timeout=20)
            try:
                auth = {'Origin': academy.ORIGIN, 'X-Academy': academy.TOKEN, 'Content-Type': 'application/json'}
                conn.request('POST', '/api/recording', json.dumps(data), {**auth, **headers})
                res = conn.getresponse()
                return res.status, res, res.read()
            finally:
                conn.close()
        query = dict(cid='c1', lid='l1', round=0)
        with local_server():
            for header in [{'X-Academy': 'invalid'}, {'Origin': 'https://wrong.invalid'}, {'Host': 'wrong.invalid'}]:
                self.assertEqual(request(query, **header)[0], 403)
            for override in [dict(cid='c2'), dict(round=2), dict(round=4), dict(round=True), dict(lid='../other.wav')]:
                self.assertEqual(request({**query, **override})[0], 400)
            recordings.synthesize.assert_not_called()
            status, res, body = request(query)
            self.assertEqual((status, res.getheader('Content-Type').split(';')[0]), (200, 'audio/wav'))
            self.assertEqual((body, res.getheader('X-Recording'), res.getheader('X-Recording-Note')),
                             (wav(sample=7), 'windows', None))


if __name__ == '__main__':
    unittest.main()
