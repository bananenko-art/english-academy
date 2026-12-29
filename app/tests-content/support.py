"""Offline fixtures: courses, a local server and a writer that answers every request with valid made-up material."""
from contextlib import contextmanager
from copy import deepcopy
from functools import lru_cache
from itertools import cycle
import json
import os
from pathlib import Path
from random import Random
import subprocess
import sys
import tempfile
from threading import Thread
import unittest
from unittest.mock import patch
from uuid import uuid4
from zlib import crc32

APP = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(APP), str(APP/'tests-content')]  # the bundled Python ignores the folder of the script
import academy
import content_engine as engine
import providers

LOCALES = dict(English='en-US', French='fr-FR', German='de-DE', Russian='ru-RU', Japanese='ja-JP', Chinese='zh-CN',
               Arabic='ar-SA', Hindi='hi-IN', Korean='ko-KR')
SYLLABLES = {  # for running text and for the words of the lesson, so that a text contains a lesson word only on purpose
    'Latin': ('ba be bi bo bu da de di do du ka ke ki ko ku la le li lo lu ma me mi mo mu', 'za ze zi zo zu wa we wi wo wu xa xe xi xo xu'),
    'Cyrillic': ('ба бе би бо бу да де ди до ду ка ке ки ко ку ла ле ли ло лу ма ме ми мо му', 'за зе зи зо зу ша ше ши шо шу жа же жи жо жу'),
    'Han': ('天 地 人 山 水 火 土 木 日 月 大 小 上 下 左 右 中 本 来 去', '红 黄 蓝 绿 白 黑 青 紫 金 银'),
    'Arabic': ('با دا كا لا ما نا بو دو كو لو', 'زي شي جي غي في'),
    'Devanagari': ('का ला मा ना पा दा को लो मो नो', 'जी झी शी घी फी'),
    'Korean': ('가 나 다 라 마 바 사 아 자 차', '거 너 더 러 머 버 서'),
}


@lru_cache(maxsize=1)
def original_state():
    # The same seed lessons the browser uses.
    code = """eval(require('fs').readFileSync('seed.js','utf8')+';console.log(JSON.stringify(fresh()))')"""
    return json.loads(subprocess.check_output(['node', '-e', code], cwd=APP/'web'))


def new_course(language='English', level='B1', base='Russian', **fields):
    course = deepcopy(original_state()['courses'][0])
    course.update(id=str(uuid4()), learnerId=str(uuid4()), name='Private learner', language=language, locale=LOCALES[language],
                  level=level, baseLanguage=base, prompt='Correct me gently', goals='Travel and work', lessons=[], errors=[])
    return {**course, **fields}


def brief(language='English', level='B1', base='Russian'):
    return dict(language=language, locale=LOCALES[language], level=level, explanationLanguage=base)


def prompt_data(prompt):
    return json.JSONDecoder().raw_decode(prompt.split('\n\nDATA\n', 1)[1])[0]


class Writer:
    """Writes the sections a request asks for. The same request always gives the same text."""
    def __init__(self, data):
        self.data, self.level = data, data['level']
        names = data['brief']
        self.scripts = dict(target=engine.script_of(names['language']), base=engine.script_of(names['explanationLanguage']), english='Latin')
        self.scripts['level'] = self.scripts['base' if self.level['instructions'] == 'explanation' else 'target']
        self.terms, self.used = [word['term'] for word in data.get('words', [])], 0
        self.number = 0  # of the text being written
        step = data['request'].rpartition(':')[2]
        self.random = Random(crc32(f'{step} {data.get("lesson", {}).get("title")} {len(data.get("taught", []))}'.encode()))

    def word(self, field, terms=False):
        script = self.scripts[field]
        return ''.join(self.random.choices(SYLLABLES[script][terms].split(), k=2 if script == 'Han' else 3))

    def different(self, count, make, known=()):
        found = []
        while len(found) < count:
            item = make()
            found += [item] if item not in found and item not in known else []
        return found

    def join(self, field, words):
        return ('' if self.scripts[field] == 'Han' else ' ').join(words)

    def text(self, field, size=6, *inside):
        """A sentence of about `size` words that contains the given ones."""
        words = [self.word(field) for _ in range(max(1, size-len(inside)))]
        words[1:1] = inside
        line = self.join(field, words)
        return line[:1].upper()+line[1:]+('。' if self.scripts[field] == 'Han' else '.')

    def term(self):
        return self.join('target', [self.word('target', True), self.word('target', True)])

    def task(self, hint=True):
        return dict(ask=self.text('target', 12), ru=self.text('base', 12), **(dict(hint=self.text('target')) if hint else {}))

    def outline(self):
        rows = []
        for slot in self.data['slots']:
            row = {key: self.text(field, 4) for key, field in (('title', 'target'), ('goal', 'base'), ('goalEN', 'english'), ('grammar', 'base'),
                   ('grammarEN', 'english'), ('lexis', 'base'), ('lexisEN', 'english'), ('link', 'base'), ('linkEN', 'english'))}
            row.update(scenario=self.text('english', 90), targets=[self.text('base'), self.text('base')])
            rows.append({**row, **slot.get('keep', {})})
        return rows

    def words(self):
        lesson, entries = self.data['lesson'], []
        if 'review' in lesson:
            terms = [word['term'] for row in lesson['review'] for word in row['words']][:self.level['review'][0]]
        else:
            terms = self.different(self.level['new'][0], self.term, [term for row in self.data['taught'] for term in row['words']])
            terms += [row['words'][0] for row in self.data['taught'][-1:] if row['words'] and self.level['review'][1]]
        for term in terms:
            entries.append(dict(term=term, meaning=self.text('base', 2), example=self.text('target', 5, term), translation=self.text('base', 5), variants=[],
                                **(dict(nuance=self.text('base', 4)) if self.level.get('advanced') else {})))
        recall = [dict(term=term, prompt=self.text('target', 5, ' ___ '), answers=[term], cue=self.text('base', 2)) for term in reversed(terms)]
        result = dict(list=entries, recall=recall, warmup=self.task())
        if 'starter' in lesson:
            result['scaffold'] = dict(phrase=terms[0], meaning=self.text('base'), response=self.text('target', 3), guided=self.text('base'),
                                      independent=self.text('target', 3))
        return result

    def choice(self):
        options = self.different(3, lambda: self.word('target'))
        return dict(prompt=self.text('target', 6, ' ___ '), options=options, answer=self.random.choice(options), why=self.text('base'))

    def form(self):
        if self.level.get('advanced'):
            return self.rewrite()
        return dict(prompt=self.text('target', 6, f' ___ ({self.word("target")}) '), answers=[self.word('target')], why=self.text('base'))

    def rewrite(self):
        given = self.word('target')
        return dict(prompt=self.text('target', 5)+'\n'+self.text('target', 5, f' ___ ({given.upper()}) '),
                    answers=[self.join('target', [self.word('target'), given, self.word('target')])], why=self.text('base'))

    def size(self, key):
        return self.level.get('second', {}).get(key, self.level[key]) if self.number else self.level[key]

    def visual(self):
        mark = lambda: f'{self.word("target")} **{self.word("target")}**'
        return dict(idea=self.text('base', 5), picture=dict(kind='timeline', rows=[
                        {'text': mark(), 'mark': 'line', 'from': 2, 'to': 6, 'note': self.text('base', 2)},
                        {'text': mark(), 'mark': 'point', 'from': 3, 'to': 3, 'note': ''}]),
                    table=dict(head=['', self.word('target')], key=1, rows=[['+', self.word('target')], ['?', self.word('target')]]),
                    compare=[dict(form=self.word('target'), when=self.text('base', 3), text=mark()) for _ in range(2)],
                    mistake=dict(wrong=self.word('target'), right=mark(), why=self.text('base', 3)))

    def grammar(self):
        return dict(visual=self.visual(), rule=self.text('base', 40)+'\n'+self.text('base', 20), ruleEN=self.text('english', 50), example=self.text('target', 8),
                    choose=[self.choice() for _ in range(10)], form=[self.form() for _ in range(10)],
                    transfer=dict(prompt=self.text('level', 15), criteria=[self.text('level') for _ in range(3)]), **self.task())

    def passages(self, count, size):
        """Texts of the required length. Each starts with a sentence of its own and then uses the next word of the lesson."""
        low, high = self.size(size)
        share, terms, texts = (low+high)//2//count, self.terms or [self.term()], []
        for _ in range(count):
            texts.append(self.text('target', 3)+' '+self.text('target', 2, terms[self.used % len(terms)]))
            self.used += 1
        return [text+' '+self.text('target', max(1, share-engine.text_length(text))) for text in texts]

    def questions(self, unit, texts, size):
        rows, kinds = [], cycle(self.level['questionKinds'][1:])
        for n in range(self.size(size)[0]):
            quote = texts[n % len(texts)].split('。' if self.scripts['target'] == 'Han' else '.')[0]
            row = dict(kind=next(kinds) if n else 'gist', prompt=self.text('level', 7), **{unit: n % len(texts)}, quote=quote)
            if n < self.level['optionQuestions']:
                row['options'] = self.different(3, lambda: self.text('level', 4))
                row['answers'] = [row['options'][n % 3]]
            else:
                row['answers'] = [self.text('target', 3), self.text('base', 3)]
            rows.append(row)
        return rows

    def listening_round(self):
        texts, names = self.passages(4, 'listening'), [self.word('target').capitalize() for _ in range(2)]
        return dict(**self.task(), speakers=[dict(name=names[0], voice='female'), dict(name=names[1], voice='male')],
                    turns=[dict(speaker=names[n % 2], text=text) for n, text in enumerate(texts)],
                    questions=self.questions('turn', texts, 'listeningQuestions'))

    def reading_round(self, support=True):
        self.number = 0 if support else 1
        texts = self.passages(8 if self.level.get('advanced') else 3, 'reading')
        writing = dict(prompt=self.text('level', 20), purpose=self.text('level'), audience=self.text('level'), criteria=[self.text('level') for _ in range(3)])
        if support:
            writing['useful'] = [self.text('target', 3) for _ in range(4)]
        return dict(**self.task(), title=self.text('target', 3), paragraphs=texts, questions=self.questions('paragraph', texts, 'readingQuestions'), writing=writing)

    def speaking_round(self, hint=True):
        return dict(**self.task(hint), steps=[self.text('level') for _ in range(3)])

    def listening(self):
        rounds = []
        for self.number in range(self.data['level'].get('listeningRounds', 2)):
            rounds.append(self.listening_round())
        return dict(rounds=rounds)

    def reading(self):
        return dict(rounds=[self.reading_round(), self.reading_round(False)])

    def speaking(self):
        return dict(roleplay=[self.speaking_round(), self.speaking_round()], challenge=[self.speaking_round(False), self.speaking_round(False)],
                    homework=self.text('level', 15))

    def activation(self):
        listening = self.data['activation']['form'] == 'listening'
        recall = [dict(term=term, prompt=self.text('target', 5, ' ___ '), answers=[term], cue=self.text('base', 2)) for term in reversed(self.terms)]
        return dict(title=self.text('target', 3), goal=self.text('base'), goalEN=self.text('english'), recall=recall, warmup=self.task(),
                    **(dict(rounds=[self.listening_round() for _ in range(3)]) if listening else {}),
                    talk=[self.speaking_round() for _ in range(1 if listening else 3)])

    def set(self):
        terms = self.different(self.data['amount'][0], self.term)
        return dict(title=self.text('base', 2), list=[dict(term=term, meaning=self.text('base', 3), example=self.text('target', 5, term),
                                                           translation=self.text('base', 5), variants=[]) for term in terms])

    def round(self):
        given = self.data['round']
        if 'turns' in given:
            return self.listening_round()
        if 'paragraphs' in given:
            return self.reading_round('useful' in given['writing'])
        return self.speaking_round('hint' in given) if 'steps' in given else self.task()

    def exercise(self, kind):
        if kind == 'choice':
            return {**self.choice(), 'kind': kind}
        if kind in ('gap', 'rewrite'):
            return {**(self.form() if kind == 'gap' else self.rewrite()), 'kind': kind}
        if kind == 'lex':
            term = self.random.choice(self.terms)
            return dict(kind=kind, prompt=self.text('target', 6, f' ___ ({self.word("base")}) '), answers=[term], why=self.text('base'))
        if kind == 'order':
            words = [self.word('target') for _ in range(5)]
            return dict(kind=kind, prompt=' / '.join(words[1:]+words[:1]), answers=[self.join('target', words)], why=self.text('base'))
        return dict(kind=kind, prompt=self.text('base'), answers=[self.text('target')], why=self.text('base'))


def material(prompt):
    """The answer to a request as an object, so that a test can spoil it."""
    data = prompt_data(prompt)
    writer, step = Writer(data), data['request'].rpartition(':')[2]
    _, previous, version = prompt.partition('\nPREVIOUS VERSION\n')
    if previous:
        return dict(request=data['request'], **json.JSONDecoder().raw_decode(version)[0])
    if step == 'drills':
        return dict(request=step, exercises=[writer.exercise(kind) for kind in data['kinds']])
    if step == 'story':
        return dict(request=step, round=[writer.listening_round() for _ in range(data['number'])][-1])
    if 'round' in data:
        return dict(request=data['request'], round=writer.round())
    if step == 'outline':
        return dict(request=data['request'], lessons=writer.outline())
    if step == 'plan':
        return dict(request=data['request'], changes=[], lessons=[])
    name = step.partition('-')[2]
    if name == 'review':
        return dict(request=data['request'], findings=[])
    result = dict(request=data['request'])
    for part in engine.BUNDLES.get(name, (name,)):
        result[part] = getattr(writer, part)()
        if part == 'words':
            writer.terms = [row['term'] for row in result['words']['list']]
    return result


def reply(prompt, change=None):
    data = material(prompt)
    if change:
        change(data)
    return json.dumps(data, ensure_ascii=False)


def complete(job, *names):
    """Answer the open steps of a job in order, or only the named ones."""
    for step in names or [step for step in engine.steps(job) if not engine.finished(job, step)]:
        engine.accept(job, step, reply(engine.compile_step(job, step)))
    return job


def one_lesson(language='English', level='B1', base='Russian', **data):
    """A finished draft with one lesson, and the lesson as it is stored in a course."""
    course = new_course(language, level, base)
    job = complete(engine.new_job(course, dict(custom=True, topic='Travel', **data), dict(mode='plan', provider='ChatGPT', model='Stub')))
    engine.insert(course, job)
    return course, job, course['lessons'][0]


@contextmanager
def local_server():
    with academy.LocalServer(('127.0.0.1', 0), academy.Handler) as server:
        host = '127.0.0.1:'+str(server.server_port)
        with patch.multiple(academy, HOST=host, PORT=server.server_port, ORIGIN='http://'+host):
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                yield academy.ORIGIN
            finally:
                server.shutdown()
                thread.join(5)


class OfflineCase(unittest.TestCase):
    """A profile in a temporary folder. Every way to the network fails."""
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory(prefix='qa-')))
        self.enterContext(patch.dict(os.environ, ACADEMY_HOME=str(self.root), ACADEMY_PORT='0'))
        for key in providers.ENV.values():
            os.environ.pop(key, None)
        self.enterContext(patch.multiple(academy, ROOT=self.root, attempts=set(), cache={}, stat={'status': 'off'}))
        self.enterContext(patch('urllib.request.OpenerDirector.open', side_effect=AssertionError('Unexpected outbound request')))
        self.enterContext(patch('providers.post', side_effect=AssertionError('Unexpected API request')))
        self.enterContext(patch('plan.request', side_effect=AssertionError('Unexpected account request')))
        self.enterContext(patch('academy.recognize', side_effect=AssertionError('Unexpected speech input')))
        academy.init()

    def save_courses(self, *courses, mode='web'):
        state = dict(courses=list(courses), cid=courses[0]['id'], mode=mode, directVersion=1, ui='en',
                     interfaceLanguageInitialized=True, provider='OpenAI', voice='turn', mascot=True)
        academy.route('save', dict(state=state, rev=academy.current()[0]))
        return state
