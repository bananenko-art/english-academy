"""Lesson generation: one request per section, a strict check of every reply, assembly of the stored lesson.

A job is plain JSON data. The app keeps its jobs in the database (content_jobs.py). Lessons can also be made without it:
job_from_rows() starts from a ready outline, compile_step() returns the prompt of a step, accept() checks the reply
and assemble() returns the finished lesson. Lessons are numbered from 1, as in the step names."""
from copy import deepcopy
from datetime import datetime, timezone
from functools import lru_cache
import hashlib
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlsplit
from uuid import uuid4

from providers import Problem

DIRECTORY = Path(__file__).with_name('content')
VERSION = 2
MAX_REPLY = 72_000
MAX_PREVIOUS = 24_000
MAX_TURN = 1800     # limits of recordings.py
MAX_SCRIPT = 8000
MAX_TURNS = 24
LEVELS = ('A1-zero', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2')
PARTS = ('words', 'grammar', 'listening', 'speaking', 'reading')
BUNDLES = {'language': PARTS[:2], 'skills': PARTS[2:]}  # two pastes per lesson in browser mode
RULES = ('common', 'outline', 'plan', *PARTS, 'review', 'adapt', 'drills', 'stories', 'advanced', 'activation', 'dictation')
FILES = (*(name+'.txt' for name in RULES), 'levels.json', 'languages.json')
KINDS = ('gist', 'fact', 'reason', 'decision', 'inference', 'meaning', 'tone')
GAP = '___'
TRACKS = 'abde'  # question ids of the recordings, c and f belong to the grammar
LENGTHS = {'full': 12, 'recap': 6, 'topic': 4}  # lessons in a programme
# Short lessons between the numbered ones. An activation lesson takes a few of the six steps, a drill has four steps of its own.
ROUTES = {'listening': (0, 2, 3), 'talk': (0, 3)}
ACTIVATIONS = {'full': {'2': 'listening', '6': 'talk', '10': 'listening'}, 'recap': {'3': 'listening'}, 'topic': {'2': 'talk'}}
DICTATIONS = {'full': (3, 7, 11), 'recap': (5,), 'topic': (3,)}
DRILLS = {'prep': ('Meet the words', 'Choose the meaning', 'Build the word', 'Try it out'),
          'dictation': ('Listen and choose', 'Write what you hear', 'Write from the meaning', 'Write whole sentences')}
SINGLE = ('listening', 'talk', 'set')  # a short lesson on request. A set becomes a preparation and a dictation
STARTER = (
    'First contact, from nothing. The learner hears one greeting, learns what it means and when people say it, repeats it '
    'and greets back. Then comes one phrase for giving one’s own name: the learner puts their own name into it. Then one '
    'way to say goodbye. Ask nothing in the target language that has not been explained with a model answer first.',
    'A short first dialogue. It opens and closes with the greeting, the name phrase and the goodbye of the first lesson. '
    'Two things are new: asking the other person’s name and saying where one is from. Introduce each new question with '
    'its meaning and a model answer before the learner hears it in the dialogue.',
    'One practical exchange: asking politely for something, for example a drink, a ticket or an object on a table. Keep '
    'one pattern for the request and change only the thing asked for. Add please, thank you and the two or three things '
    'the learner can ask for. Open and close the exchange with phrases from the earlier lessons.',
    'Review in a new scene without new phrases. The learner meets somebody new, greets them, gives a name, asks for the '
    'other name, says where they are from, asks politely for one thing and says goodbye. Help becomes weaker step by step.',
)


def timestamp():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def digest(value):
    raw = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
    return hashlib.sha256(raw.encode()).hexdigest()


def require(condition, field):
    if not condition:
        raise Problem('CONTENT:' + field)


class Rejected(Problem):
    """A reply that has to be written again. The message shows the first faults, `faults` holds them all."""
    def __init__(self, faults):
        self.faults = faults[:40]
        more = len(faults)-10
        super().__init__('CONTENT:' + '; '.join(faults[:10]) + (f'; and {more} more' if more > 0 else ''))


# Rule files

PAIRS = {'new': (1, 20), 'review': (0, 20), 'reading': (1, 1500), 'readingQuestions': (1, 12), 'listening': (1, 900),
         'listeningQuestions': (1, 12), 'writing': (1, 1000)}
SECOND = ('reading', 'readingQuestions', 'listening', 'listeningQuestions')
TEXTS = ('structures', 'avoid', 'vocabulary', 'sentences', 'support', 'independence', 'tutor')


def read_rule(directory, name):
    try:
        text = (directory/name).read_text(encoding='utf-8-sig').strip()
    except UnicodeDecodeError as exc:
        raise Problem(f'CONTENT:{name} is not saved as UTF-8') from exc
    except OSError as exc:
        raise Problem(f'CONTENT:{name} is missing or cannot be read') from exc
    require(text, f'{name} is empty')
    if not name.endswith('.json'):
        return text
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise Problem(f'CONTENT:{name}, line {exc.lineno}, column {exc.colno}: {exc.msg}') from exc
    require(isinstance(data, dict), f'{name} must contain one object in braces')
    return data


def check_level(level, policy):
    def need(correct, key, rule):
        require(correct, f'levels.json: {level}.{key} must be {rule}')

    def whole(value, low, high):
        return type(value) is int and low <= value <= high

    require(isinstance(policy, dict), f'levels.json: the level {level} is missing')
    for key, (low, high) in PAIRS.items():
        pair = policy.get(key)
        need(isinstance(pair, list) and len(pair) == 2 and all(whole(n, low, high) for n in pair) and pair[0] <= pair[1],
             key, f'two whole numbers from {low} to {high}, the smaller one first')
    most = min(policy['readingQuestions'][0], policy['listeningQuestions'][0])
    need(whole(policy.get('optionQuestions'), 1, most), 'optionQuestions', f'a whole number from 1 to {most}')
    need(whole(policy.get('corePerSet'), 1, 10), 'corePerSet', 'a whole number from 1 to 10')
    need(whole(policy.get('listeningRounds'), 2, len(TRACKS)), 'listeningRounds', f'a whole number from 2 to {len(TRACKS)}')
    second = policy.get('second', {})  # sizes of the second text and recording, when they differ
    need(isinstance(second, dict) and set(second) <= set(SECOND), 'second', 'an object with any of '+', '.join(SECOND))
    for key, pair in second.items():
        low, high = PAIRS[key]
        need(isinstance(pair, list) and len(pair) == 2 and all(whole(n, low, high) for n in pair) and pair[0] <= pair[1],
             f'second.{key}', f'two whole numbers from {low} to {high}, the smaller one first')
        need('Questions' not in key or pair[0] >= policy['optionQuestions'], f'second.{key}', 'at least optionQuestions')
    need(type(policy.get('advanced', False)) is bool, 'advanced', 'true or false')
    kinds = policy.get('questionKinds')
    need(isinstance(kinds, list) and 'gist' in kinds and all(kind in KINDS for kind in kinds), 'questionKinds',
         'a list with gist and any of '+', '.join(KINDS[1:]))
    need(policy.get('instructions') in ('explanation', 'target'), 'instructions', '"explanation" or "target"')
    for key in TEXTS:
        need(isinstance(policy.get(key), str) and policy[key].strip(), key, 'a text')
    minutes = policy.get('stageMinutes')
    need(isinstance(minutes, list) and len(minutes) == 6 and all(whole(n, 1, 55) for n in minutes) and 60 <= sum(minutes) <= 180,
         'stageMinutes', 'six whole numbers that add up to 60 to 180')


def load_rules(directory=None):
    """Level requirements, section texts and language notes. An edited file counts from the next call."""
    directory = directory or DIRECTORY
    levels = read_rule(directory, 'levels.json')
    for level in LEVELS:
        check_level(level, levels.get(level))
    languages = read_rule(directory, 'languages.json')
    require('default' in languages and all(isinstance(note, str) and note.strip() for note in languages.values()),
            'languages.json must give a text for every language code and for "default"')
    return levels, {name: read_rule(directory, name+'.txt') for name in RULES}, languages


# Text comparison in any script

HIDDEN = re.compile('[\x00-\x09\x0b-\x1f\x7f-\x9f\xad\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\ud800-\udfff]')
UNSPACED = re.compile('[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3005-\u3007\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff'
                      '\U00020000-\U0003ffff]')
ATTACHED = re.compile('[\u0590-\u06ff\uac00-\ud7af]')  # articles and particles are written together with the word
MARKS = re.compile('[\u0301\u0591-\u05bd\u05bf-\u05c7\u0640\u064b-\u065f\u0670]')  # stress and optional vowel marks
QUOTES = set('"\'`´‘’‚‛“”„‟«»‹›「」『』＂＇ʼ′')
QUOTED = re.compile('“[^“”]*”|«[^«»]*»|„[^„“”]*[“”]|‘[^‘’]*’|「[^「」]*」|"[^"]*"|[(（\\[][^()（）\\[\\]]*[)）\\]]')
BRACKETS = re.compile(r'(?<=.)[(（][^()（）]*[^\W_][^()（）]*[)）]')  # base form or meaning, not a situation before the sentence
GIVEN = re.compile(r'___\s*[(（]([^()（）]+)[)）]')  # the word a rewritten sentence must contain
OPEN_PLACE = re.compile(r'…|\.{3}|_{2,}')
ARTICLES = {'en': r'(?:an?|the|to)\s+', 'fr': r'(?:les?|la|une?|des)\s+|l[’\']\s*', 'de': r'(?:der|die|das|eine?)\s+',
            'es': r'(?:el|l[ao]s?|un[ao]?s?)\s+', 'it': r'(?:il|l[aoe]|i|gli|un[oa]?)\s+|(?:l|un)[’\']\s*',
            'pt': r'(?:os?|as?|uma?)\s+'}
SCRIPTS = {  # letters, then the languages by code and English name. A language that is not listed is not checked.
    'Latin': ('A-Za-zÀ-ɏḀ-ỿ', 'en fr de es it pt nl pl cs sk sl hr ro hu fi sv da no et lv lt tr vi id ms ca '
              'english french german spanish italian portuguese dutch polish czech slovak slovenian croatian romanian '
              'hungarian finnish swedish danish norwegian estonian latvian lithuanian turkish vietnamese indonesian malay catalan'),
    'Cyrillic': ('Ѐ-ԯ', 'ru uk be bg mk ky tg russian ukrainian belarusian bulgarian macedonian kyrgyz tajik'),
    'Greek': ('Ͱ-Ͽἀ-῿', 'el greek'),
    'Hebrew': ('\u0590-\u05ff', 'he hebrew'),
    'Arabic': ('\u0600-\u06ff', 'ar fa ur ps arabic persian farsi urdu pashto'),
    'Devanagari': ('\u0900-\u097f', 'hi mr ne hindi marathi nepali'),
    'Thai': ('\u0e00-\u0e7f', 'th thai'),
    'Georgian': ('\u10a0-\u10ff', 'ka georgian'),
    'Armenian': ('\u0530-\u058f', 'hy armenian'),
    'Korean': ('\u1100-\u11ff\uac00-\ud7af', 'ko korean'),
    'Han': ('\u3040-\u30ff\u3400-\u9fff', 'zh ja chinese mandarin cantonese japanese'),
}


def clean(value):
    """Plain text without markup and invisible characters. Numbers count as text, anything else as nothing."""
    if type(value) in (int, float):
        value = str(value)
    if not isinstance(value, str):
        return ''
    value = value.replace('\r\n', '\n').replace('\\n', '\n').replace('\t', ' ').replace('**', '')
    lines = unicodedata.normalize('NFC', HIDDEN.sub('', value)).split('\n')
    return '\n'.join(re.sub(' {2,}', ' ', line).strip() for line in lines).strip()


def listed(value):
    return value if isinstance(value, list) else [] if value is None else [value]


def whole_number(value):
    try:
        return int(value)
    except (TypeError, ValueError, OverflowError):
        return None


def short(text):
    return text if len(text) <= 60 else text[:57].rstrip()+'…'


def language_code(locale):
    return locale.split('-')[0].lower()


@lru_cache(maxsize=4096)
def tokens(text):
    """Words without case and punctuation. In scripts without spaces every character stands alone."""
    found = ['']
    for char in MARKS.sub('', unicodedata.normalize('NFKC', text).casefold()):
        if UNSPACED.match(char):
            found += [char, '']
        elif unicodedata.category(char)[0] in 'LMN':
            found[-1] += char
        elif found[-1]:
            found.append('')
    return tuple(filter(None, found))


def loose(text):
    return ' '.join(tokens(text))


def contains(text, form):
    """The words of the form stand together in the text. A form with an open place matches around it."""
    body = f' {loose(text)} '
    pieces = [piece for piece in map(loose, OPEN_PLACE.split(form)) if piece]
    return bool(pieces) and all((piece if ATTACHED.search(piece) else f' {piece} ') in body for piece in pieces)


def base_form(term, code):
    """A term without brackets, gender mark and article."""
    text = re.sub(r'\s+(?:m|f|n|pl|sg)\.?$', '', re.sub(r'\([^()]*\)|\[[^\[\]]*\]', ' ', term).strip())
    if code in ARTICLES:
        text = re.sub(f'^(?:{ARTICLES[code]})', '', text, flags=re.I)
    return text if tokens(text) else term


def identity(term, code):
    return loose(base_form(term, code))


def forms(word, code):
    """Every text that counts as this word: the term, its variants and the alternatives written inside them."""
    found = set()
    for text in [word['term'], *word.get('variants', [])]:
        for piece in [text, *re.split(r'\s+/\s+|\s*[,;]\s+', text)]:
            pair = re.search(r'(\S+)/(\S+)', piece)
            for option in [piece] if not pair else [piece[:pair.start()]+pair[n]+piece[pair.end():] for n in (1, 2)]:
                found |= {option, base_form(option, code), re.sub(r'[()\[\]]', '', option)}
    return {form for form in found if tokens(form)}


def mentions(word, text, code):
    return any(contains(text, form) for form in forms(word, code))


def occurs(word, text, code):
    """Like mentions, but the endings may differ. Inflected languages need no list of all forms."""
    if mentions(word, text, code):
        return True
    body = tokens(text)
    for form in forms(word, code):
        stems = [token[:max(4, len(token)*2//3)] for token in tokens(form) if len(token) > 3]
        if stems and all(any(stem in token for token in body) for stem in stems):
            return True
        if len(form) > 1 and '\u3040' <= form[-1] <= '\u309f' and contains(text, form[:-1]):
            return True
    return False


def text_length(text):
    """Number of words. Two characters of a script without spaces count as one word."""
    return (sum(any(map(str.isalnum, unit)) for unit in UNSPACED.sub(' ', text).split())
            + round(len(UNSPACED.findall(text))/2))


def shingles(text):
    words, size = tokens(text), 10 if UNSPACED.search(text) else 5
    return {words[n:n+size] for n in range(len(words)-size+1)}


def fold(text):
    """The characters that matter in a quotation, each with its position."""
    return [(part, n) for n, char in enumerate(text) if not char.isspace() and char not in QUOTES
            for part in ('-' if unicodedata.category(char) == 'Pd' else unicodedata.normalize('NFKC', char).casefold())]


def find_quote(quote, text):
    """The passage as it stands in the text, also when quotation marks, dashes, case or spaces differ."""
    if quote and quote in text:
        return quote
    chars, needle = fold(text), ''.join(char for char, _ in fold(quote)).strip('.,;:!?-')
    start = ''.join(char for char, _ in chars).find(needle) if needle else -1
    return text[chars[start][1]:chars[start+len(needle)-1][1]+1] if start >= 0 else ''


def script_of(*names):
    known = {word for name in names for word in re.findall(r'\w+', name.casefold())}
    return next((script for script, (_, languages) in SCRIPTS.items() if known & set(languages.split())), None)


def letters(text, script):
    return len(re.findall(f'[{SCRIPTS[script][0]}]', text))


def may_be_name(text):
    """Capitalised words, or a short word in a script without capitals."""
    words = re.findall(r'[^\W\d_]+', text)
    return bool(words) and all(word[0].isupper() or word == word.swapcase() and len(word) < 5 for word in words)


def split_turn(text):
    """A long monologue becomes several turns of the same speaker, cut after a sentence."""
    if len(text) <= MAX_TURN:
        return [text]
    pieces = ['']
    for sentence in re.split(r'(?<=[.!?…])\s+|(?<=[。！？])', text):
        if len(pieces[-1])+len(sentence) >= MAX_TURN:
            pieces.append('')
        pieces[-1] = f'{pieces[-1]} {sentence}'.strip()
    return [piece for piece in pieces if piece]


def passage(task):
    """The whole text of a listening or reading round."""
    if 'listening' in task:
        return ' '.join(turn['text'] for turn in task['listening']['turns'])
    return ' '.join(task['reading']['paragraphs'])


def rounds_of(task):
    """The rounds of a stage in order. Each one is stored inside the one before it."""
    result = []
    while task:
        result.append({key: value for key, value in task.items() if key != 'followup'})
        task = task.get('followup')
    return result


def nested(rounds):
    """The stored shape of the rounds of a stage."""
    result = {}
    for item in reversed(rounds):
        result = {**item, **({'followup': result} if result else {})}
    return result


def questions_of(task):
    return (task.get('listening') or task.get('reading'))['questions']


# Checking a reply

ROW = {'title': ('target', 150), 'goal': ('base', 500), 'goalEN': ('english', 500),
       'grammar': ('', 250),  # may consist of names such as Present Perfect
       'grammarEN': ('english', 250), 'lexis': ('base', 250), 'lexisEN': ('english', 250), 'link': ('base', 900),
       'linkEN': ('english', 900), 'scenario': ('english', 2400)}
ENTRY = {'term': ('target', 160), 'meaning': ('base', 300), 'example': ('target', 500), 'translation': ('base', 500)}
SCAFFOLD = {'phrase': ('target', 450), 'meaning': ('base', 450), 'response': ('target', 450), 'guided': ('base', 600),
            'independent': ('', 600)}


class Check:
    """Reads the sections of one reply, repairs what is certain and collects every fault.

    The language of a field is 'target', 'base' (the explanation language), 'english' or 'level': questions and
    instructions are in the explanation language at the lowest levels and in the target language above them."""

    def __init__(self, brief, policy, words=(), taught=None, allowed=None, starter=False, fixed=None):
        self.locale, self.code = brief['locale'], language_code(brief['locale'])
        self.policy, self.words = policy, words
        self.advanced = bool(policy.get('advanced'))
        self.taught = taught or {}  # identity of a term -> id of the word it repeats
        self.allowed = allowed      # identities a review lesson may use
        self.starter = starter
        self.fixed = fixed          # words that must stay while the list is corrected
        self.waiting = set()        # words of lessons the learner has not opened yet
        self.form = ''              # kind of an activation lesson
        self.names = dict(target=brief['language'], base=brief['explanationLanguage'], english='English')
        self.scripts = dict(target=script_of(brief['language'], self.code), base=script_of(brief['explanationLanguage']),
                            english='Latin')
        self.found = {}

    def fault(self, place, problem):
        places = self.found.setdefault(problem, [])
        if place not in places:
            places.append(place)

    @property
    def faults(self):
        return [f'{", ".join(places)}: {problem}' for problem, places in self.found.items()]

    def finish(self):
        if self.found:
            raise Rejected(self.faults)

    def language(self, field):
        return field if field != 'level' else 'base' if self.policy['instructions'] == 'explanation' else 'target'

    def written(self, value, field):
        """False when the letters show that a text is in the wrong language. Quoted words do not count."""
        field = self.language(field)
        own = self.scripts[field]
        others = {self.scripts['target'], self.scripts['base']}-{own}
        body = QUOTED.sub(' ', value)
        if not own or not others or None in others or sum(map(str.isalpha, body)) < 5:
            return True
        mine, foreign = letters(body, own), sum(letters(body, other) for other in others)
        return mine > 0 and mine >= (mine+foreign)*(.2 if field == 'base' else .5)

    def in_language(self, value, field, place, key):
        if field and value and not self.written(value, field):
            self.fault(place, f'“{key}” must be written in {self.names[self.language(field)]}')

    def text(self, source, key, place, field='', limit=900, optional=False):
        value = clean(source.get(key))
        if not value and not optional:
            self.fault(place, f'“{key}” is missing')
        if len(value) > limit:
            self.fault(place, f'“{key}” is longer than {limit} characters')
        self.in_language(value, field, place, key)
        return value

    def fields(self, source, place, table):
        return {key: self.text(source, key, place, field, limit) for key, (field, limit) in table.items()}

    def texts(self, source, key, place, field='', low=1, high=5, limit=600):
        """A list of different texts. A repeated entry is dropped."""
        found = {}
        for value in map(clean, listed(source.get(key))):
            if value:
                found.setdefault(loose(value) or value, value)
        found = list(found.values())
        if not low <= len(found) <= high:
            self.fault(place, f'“{key}” has {len(found)} entries instead of {low} to {high}')
        if any(len(value) > limit for value in found):
            self.fault(place, f'“{key}” has an entry longer than {limit} characters')
        self.in_language(' '.join(found), field, place, key)
        return found

    def rows(self, value, place, low, high, noun):
        found = [row for row in listed(value) if isinstance(row, dict)]
        if not low <= len(found) <= high:
            self.fault(place, f'{len(found)} {noun} instead of {low if low == high else f"{low} to {high}"}')
        return found[:high]

    def once(self, seen, key, place):
        if key and seen.setdefault(key, place) != place:
            self.fault(place, f'the same as {seen[key]}')

    def answers(self, row, place, field=''):
        given = listed(row.get('answers', row.get('answer')))[:12]
        return self.texts({'answers': given}, 'answers', place, field, 1, 12, 400)

    def options(self, row, prompt, place, low, high):
        """The options in an order that does not depend on the reply, and the correct one."""
        options = list(dict.fromkeys(filter(None, map(clean, listed(row.get('options'))))))
        if not low <= len(options) <= high:
            self.fault(place, f'{len(options)} different options instead of {low if low == high else f"{low} to {high}"}')
            return options, []
        answers = [clean(answer) for answer in listed(row.get('answers', row.get('answer')))]
        right = ([option for option in options if option in answers]
                 or [option for option in options if loose(option) in {loose(answer) for answer in answers if answer}])
        if len(right) != 1:
            self.fault(place, 'the answer is not exactly one of the options')
        return sorted(options, key=lambda option: digest([prompt, option])), right

    def gap(self, row, place):
        prompt = re.sub(r'_+(?:\s*_+)*', GAP, self.text(row, 'prompt', place, 'target', 700))
        if prompt and prompt.count(GAP) != 1:
            self.fault(place, f'{prompt.count(GAP)} gaps instead of one')
        return prompt

    def exercise(self, row, kind, place):
        if kind in ('choice', 'gap', 'lex', 'rewrite'):
            prompt = self.gap(row, place)
        else:
            prompt = self.text(row, 'prompt', place, 'base' if kind == 'translate' else 'target', 700)
        item = dict(kind=kind, prompt=prompt)
        if kind == 'choice':
            item['options'], item['answers'] = self.options(row, prompt, place, 2, 4)
        else:
            item['answers'] = self.answers(row, place, 'target')
        if kind in ('gap', 'lex') and prompt and not BRACKETS.search(prompt):
            self.fault(place, 'no base form in parentheses' if kind == 'gap' else 'no meaning in parentheses')
        if kind == 'rewrite' and prompt:
            given = GIVEN.search(prompt)
            if not given or '\n' not in prompt.strip():
                self.fault(place, 'two sentences on separate lines are needed, with the given word in parentheses after the gap')
            elif any(not contains(re.sub(r"n['’]t\b", ' not', answer), given[1]) for answer in item['answers']):  # “needn't” has NEED and NOT
                self.fault(place, f'every answer must contain the given word “{short(given[1])}” unchanged')
            elif any(text_length(answer) > 10 for answer in item['answers']):
                self.fault(place, 'an answer has more than eight words')
        if kind == 'lex' and self.words and item['answers']:
            sentence = BRACKETS.sub(' ', prompt.replace(GAP, item['answers'][0]))
            if not any(occurs(word, sentence, self.code) for word in self.words):
                self.fault(place, 'the completed sentence contains no word of this lesson')
        if kind == 'order' and prompt and item['answers']:
            words = sorted(tokens(prompt))
            item['answers'] = [answer for answer in item['answers'] if sorted(tokens(answer)) == words]
            if prompt.count('/') < 2 or not item['answers']:
                self.fault(place, 'the parts do not make up the answer')
            elif loose(prompt) == loose(item['answers'][0]):
                self.fault(place, 'the words are already in the right order')
        item['why'] = self.text(row, 'why', place, 'base')
        return item

    def task(self, row, place, hint=True):
        field = '' if self.language('level') == 'base' else 'target'  # a beginner's hint explains a phrase or is one
        return dict(ask=self.text(row, 'ask', place, 'target', 1800), ru=self.text(row, 'ru', place, 'base', 1800),
                    hint=self.text(row, 'hint', place, field) if hint else '', audio='')

    def size(self, key, number):
        """The range for a round. At the highest levels the second text is shorter than the first."""
        return (self.policy.get('second') or {}).get(key) if number and key in (self.policy.get('second') or {}) else self.policy[key]

    def fits(self, text, key, place, number=0):
        size, (low, high) = text_length(text), self.size(key, number)
        if text and not low*85 <= size*100 <= high*125:
            self.fault(place, f'the text has {size} words, {low} to {high} are required')

    def usage(self, rounds):
        """The texts together use at least a third of the new words. reading.txt asks for as many in each text."""
        words = [word for word in self.words if word['status'] == 'new'] or list(self.words)
        body = '\n'.join(map(passage, rounds))
        unused = [word['term'] for word in words if not occurs(word, body, self.code)]
        used, need = len(words)-len(unused), max(1, round(len(words)/3))
        if words and used < need:
            self.fault('both texts' if len(rounds) == 2 else 'all texts', f'only {used} of the {len(words)} words of the lesson are used, at least {need} are '
                       f'required. Not used: {", ".join(unused)}')

    def evidence(self, row, place, unit, sources, origin):
        """The quoted passage and its place. A wrong number is corrected when the passage exists only once."""
        quote, named = clean(row.get('quote')), whole_number(row.get(unit))
        spots = {n: copy for n, source in enumerate(sources) if (copy := find_quote(quote, source))}
        right = [n for n in spots if origin[n] == named] or (list(spots) if len(spots) == 1 else [])
        if not quote:
            self.fault(place, '“quote” is missing')
        elif not right:
            where = ', '.join(map(str, sorted({origin[n] for n in spots})))
            self.fault(place, f'the quote is not an exact copy from {unit} {named} (counted from 0)'
                       + (f', it stands in {where}' if where else ''))
        return {unit: right[0], 'quote': spots[right[0]]} if right else {}

    def questions(self, raw, place, unit, sources, origin, letter, number=0):
        low, high = self.size('listeningQuestions' if unit == 'turn' else 'readingQuestions', number)
        kinds, result, seen = self.policy['questionKinds'], [], {}
        for n, row in enumerate(self.rows(raw.get('questions'), place, low, high+1, 'questions'), 1):
            where = f'{place}, question {n}'
            item = dict(id=f'{letter}{n}', kind=clean(row.get('kind')).lower(), prompt=self.text(row, 'prompt', where, 'level'))
            if item['kind'] not in kinds:
                self.fault(where, f'the kind “{short(item["kind"])}” is not one of {", ".join(kinds)}')
            self.once(seen, loose(item['prompt']), where)
            if listed(row.get('options')):
                item['options'], item['answers'] = self.options(row, item['prompt'], where, 3, 3)
                if any(len(tokens(option)) > 3 for option in item['options']):  # names and times look alike in all languages
                    self.in_language(' '.join(item['options']), 'level', where, 'options')
            else:
                item['answers'] = self.answers(row, where)
                if self.language('level') == 'base' and item['answers'] and not any(
                        self.written(answer, 'base') for answer in item['answers']):
                    self.fault(where, f'the answer must also be given in {self.names["base"]}')
            item['evidence'] = self.evidence(row, where, unit, sources, origin)
            result.append(item)
        if result:
            if result[0]['kind'] != 'gist' or 'options' not in result[0]:
                self.fault(f'{place}, question 1', 'must be a gist question with three options')
            options, least = sum('options' in item for item in result), self.policy['optionQuestions']
            if options < least:
                self.fault(place, f'{options} questions with options, at least {least} are required')
            if len(kinds) > 3 and len({item['kind'] for item in result}) < 3:
                self.fault(place, 'at least three different kinds of question are required')
        return result

    def leaks(self, task, place):
        """The task text gives no answer away. A name is no hint when the text also names another candidate."""
        speakers = [speaker['name'] for speaker in task['listening']['speakers']] if 'listening' in task else []
        for n, item in enumerate(questions_of(task), 1):
            others = [name for name in (*item.get('options', []), *speakers) if name not in item['answers']]
            for answer in item['answers']:
                words = tokens(answer)
                if len(words) == 1 and (answer != item['answers'][0] or len(words[0]) < 4 and not words[0].isdigit()):
                    continue
                for key in ('ask', 'ru', 'hint'):
                    if contains(task[key], answer) and not (may_be_name(answer) and any(contains(task[key], other) for other in others)):
                        self.fault(f'{place}, question {n}', f'“{key}” gives away the answer “{short(answer)}”')

    def distinct(self, task, other, place):
        """Every round is another situation with its own text and questions."""
        full = 'ru' if self.language('level') == 'base' else 'ask'  # for beginners “ask” is only a phrase
        if loose(task[full]) == loose(other[full]):
            self.fault(place, 'the same task as in the other round')
        if 'steps' in task:
            return
        mine, theirs = shingles(passage(task)), shingles(passage(other))
        smaller = min(len(mine), len(theirs))
        # The few phrases of a first lesson have to return. A longer text has no reason to repeat the other one.
        if smaller and len(mine & theirs) > smaller*(.2 if smaller > 60 else .5):
            self.fault(place, 'repeats the text of the other round')
        asked = {loose(item['prompt']) for item in questions_of(other)}
        for n, item in enumerate(questions_of(task), 1):
            if item['prompt'] and loose(item['prompt']) in asked:
                self.fault(f'{place}, question {n}', 'is also asked in the other round')
        if 'reading' in task and loose(task['reading']['writing']['prompt']) == loose(other['reading']['writing']['prompt']):
            self.fault(place, 'the same writing task as in the other round')

    def listening_round(self, raw, place, number):
        task = self.task(raw, place)
        voices = {clean(row.get('name')): clean(row.get('voice')).lower()[:1]
                  for row in listed(raw.get('speakers')) if isinstance(row, dict)}
        turns, tones, origin, target, base = [], [], [], self.scripts['target'], self.scripts['base']
        for n, row in enumerate(self.rows(raw.get('turns'), place, 1, MAX_TURNS, 'turns')):
            where = f'{place}, turn {n}'
            name = clean(row.get('speaker')) or (list(voices)[0] if len(voices) == 1 else '')
            same = [full for full in voices if loose(full) == loose(name)] or [full for full in voices if contains(full, name)]
            name = same[0] if len(same) == 1 else name
            text = re.sub(rf'^{re.escape(name)}\s*:\s*', '', self.text(row, 'text', where, 'target', MAX_SCRIPT))
            if not 0 < len(name) <= 100:
                self.fault(where, '“speaker” is missing or too long')
            if target and base not in (None, 'Latin', target) and letters(text, base):
                self.fault(where, f'a recording cannot contain words in {self.names["base"]}')
            for piece in split_turn(text) if text else []:
                turns.append(dict(speaker=name, text=piece))
                tones.append(clean(row.get('tone'))[:120])
                origin.append(n)
        speakers = []
        for name in dict.fromkeys(turn['speaker'] for turn in turns):
            given = {'f': 'female', 'w': 'female', 'm': 'male'}.get(voices.get(name))
            used = [speaker['voice'] for speaker in speakers]
            speakers.append(dict(name=name, voice=given or min(('female', 'male'), key=used.count)))
        if len(speakers) > 4:
            self.fault(place, f'{len(speakers)} speakers, at most four are possible')
        texts = [turn['text'] for turn in turns]
        if len(turns) > MAX_TURNS or any(len(text) > MAX_TURN for text in texts) or sum(map(len, texts)) > MAX_SCRIPT:
            self.fault(place, 'the recording is too long, use shorter turns and sentences')
        self.fits(' '.join(texts), 'listening', place, number)
        task['audio'] = '\n'.join(f'{turn["speaker"]}: {turn["text"]}' for turn in turns)
        task['listening'] = dict(speakers=speakers, turns=turns, questions=self.questions(raw, place, 'turn', texts, origin, TRACKS[number], number),
                                 recordingId=digest([self.locale, turns]), **({'tones': tones} if any(tones) else {}))
        self.leaks(task, place)
        return task

    def reading_round(self, raw, place, number):
        task = self.task(raw, place)
        paragraphs = raw.get('paragraphs')
        if isinstance(paragraphs, str):
            paragraphs = re.split(r'\n\s*\n', paragraphs)
        paragraphs = self.texts({'paragraphs': paragraphs}, 'paragraphs', place, 'target', 2, 14 if self.advanced else 8, 2600)
        self.fits(' '.join(paragraphs), 'reading', place, number)
        given, where = raw.get('writing'), f'{place}, writing'
        given = given if isinstance(given, dict) else {}
        writing = self.fields(given, where, {'prompt': ('level', 1500), 'purpose': ('level', 500), 'audience': ('level', 500)})
        writing['criteria'] = self.texts(given, 'criteria', where, 'level', 3, 5, 400)
        if not number and not self.advanced and listed(given.get('useful')):
            writing['useful'] = self.texts({'useful': listed(given['useful'])[:6]}, 'useful', where, 'target', 0, 6, 250)
        writing['words'] = list(self.policy['writing'])
        task['reading'] = dict(title=self.text(raw, 'title', place, 'target', 200), paragraphs=paragraphs, writing=writing,
                               questions=self.questions(raw, place, 'paragraph', paragraphs, range(len(paragraphs)), 'rs'[number], number))
        self.leaks(task, place)
        return task

    def round(self, raw, stage, number, place):
        if stage == 2:
            return self.listening_round(raw, place, number)
        if stage == 4:
            return self.reading_round(raw, place, number)
        task = self.task(raw, place, hint=stage != 5)
        if stage > 2:
            task['steps'] = self.texts(raw, 'steps', place, 'level', 3, 5, 400)
        return task

    def rounds(self, value, stage, name):
        """All rounds of a stage. A draft from before there were more recordings keeps its two."""
        amount = self.policy.get('listeningRounds', 2) if stage == 2 else 2
        rows = self.rows(value, name, amount, amount, 'rounds')
        rounds = [self.round(row, stage, n, f'{name} {n+1}') for n, row in enumerate(rows)]
        if len(rounds) < amount:
            return {}
        for n, item in enumerate(rounds):
            for other in rounds[:n]:
                self.distinct(item, other, f'{name} {n+1}')
        if stage in (2, 4):
            self.usage(rounds)
        return nested(rounds)

    def read(self, part, raw):
        return getattr(self, 'read_'+part)(raw)

    def read_outline(self, value, count):
        titles, points, result = {}, {}, []
        for n, row in enumerate(self.rows(value, 'lessons', count, count, 'lessons'), 1):
            place = f'lesson {n}'
            item = self.fields(row, place, ROW)
            item['targets'] = self.texts(row, 'targets', place, 'base', 2, 4, 300)
            size = text_length(item['scenario'])
            if item['scenario'] and not 50 <= size <= (280 if self.advanced else 200):  # outline.txt names the length to aim at
                self.fault(place, f'the scenario is too {"short" if size < 50 else "long"} ({size} words)')
            self.once(titles, loose(item['title']), place)
            self.once(points, loose(item['grammar']), place)
            result.append(item)
        return result

    def read_words(self, raw):
        found = {}
        for n, row in enumerate(self.rows(raw.get('list'), 'list', 1, 40, 'words'), 1):
            key = identity(clean(row.get('term')), self.code)
            if key in found:
                continue
            place = f'“{short(clean(row["term"]))}”' if key else f'word {n}'
            word = dict(id='', **self.fields(row, place, ENTRY), status='review' if key in self.taught else 'new',
                        variants=self.texts({'variants': listed(row.get('variants'))[:12]}, 'variants', place, 'target', 0, 12, 160))
            if self.taught.get(key):
                word['priorId'] = self.taught[key]
            if self.advanced:
                word['nuance'] = self.text(row, 'nuance', place, 'base', 350)
            if word['example'] and not mentions(word, word['example'], self.code):
                self.fault(place, 'the example contains neither the term nor a listed variant')
            if key:
                found[key] = word
        found = self.kept_words(found) if self.fixed else found
        self.word_counts(found)
        for n, word in enumerate(found.values(), 1):
            word['id'] = f'w{n}'
        warmup = raw.get('warmup') if isinstance(raw.get('warmup'), dict) else {}
        task = self.task(warmup, 'warmup')
        if self.starter:
            scaffold = next((item for item in (raw.get('scaffold'), warmup.get('scaffold')) if isinstance(item, dict)), {})
            task['scaffold'] = self.fields(scaffold, 'scaffold', SCAFFOLD)
        return dict(words=list(found.values()), lexical=self.recall(raw.get('recall'), found), task=task)

    def read_set(self, raw):
        """The words of a dictation on a topic of the learner's own."""
        found, meanings = {}, {}
        for n, row in enumerate(self.rows(raw.get('list'), 'list', 1, 40, 'words'), 1):
            key = identity(clean(row.get('term')), self.code)
            if key in found:
                continue
            place = f'“{short(clean(row["term"]))}”' if key else f'word {n}'
            word = dict(id=f'w{len(found)+1}', **self.fields(row, place, ENTRY), status='new',
                        variants=self.texts({'variants': listed(row.get('variants'))[:12]}, 'variants', place, 'target', 0, 12, 160))
            if word['example'] and not mentions(word, word['example'], self.code):
                self.fault(place, 'the example contains neither the term nor a listed variant')
            self.once(meanings, loose(word['meaning']), place)
            if key:
                found[key] = word
        low, high = self.policy['new']
        if not low <= len(found) <= high+2:
            self.fault('list', f'{len(found)} words instead of {low} to {high}')
        return dict(title=self.text(raw, 'title', 'title', 'base', 120), words=list(found.values()))

    def read_activation(self, raw):
        """A short lesson that brings back known words: three recordings and a retelling, or three role plays."""
        head = self.fields(raw, 'lesson', {key: ROW[key] for key in ('title', 'goal', 'goalEN')})
        lexical = self.recall(raw.get('recall'), {identity(word['term'], self.code): word for word in self.words})
        result = dict(**head, lexical=lexical, task=self.task(raw['warmup'] if isinstance(raw.get('warmup'), dict) else {}, 'warmup'))
        for stage, key, amount in ((2, 'rounds', 3), (3, 'talk', 1)) if self.form == 'listening' else ((3, 'talk', 3),):
            rounds = [self.round(row, stage, n, f'{key} {n+1}') for n, row in enumerate(self.rows(raw.get(key), key, amount, amount, 'parts'))]
            for n, item in enumerate(rounds):
                for other in rounds[:n]:
                    self.distinct(item, other, f'{key} {n+1}')
            if stage == 2 and len(rounds) == amount:
                self.usage(rounds)
            result[key] = nested(rounds)
        return result

    def kept_words(self, found):
        """While a list is corrected its terms, their order and their ids stay: other sections are built on them."""
        kept = {identity(word['term'], self.code): word['term'] for word in self.fixed}
        for terms, rule in (([term for key, term in kept.items() if key not in found], 'must stay in it'),
                            ([word['term'] for key, word in found.items() if key not in kept], 'must not be added')):
            if terms:
                self.fault('list', f'other sections already use this list. {", ".join(terms)} {rule}')
        return {key: found[key] for key in kept if key in found}

    def word_counts(self, found):
        new = [word['term'] for word in found.values() if word['status'] == 'new']
        review = [word['term'] for word in found.values() if word['status'] == 'review']
        if self.allowed is not None:
            strange = [word['term'] for key, word in found.items() if key not in self.allowed]
            if strange:
                self.fault('list', f'not among the words of the reviewed lessons: {", ".join(strange)}')
        else:
            low, high = self.policy['new']
            if not low <= len(new) <= high+2:
                taught = f'. Taught before: {", ".join(review)}' if review and len(new) < low else ''
                self.fault('list', f'{len(new)} new words instead of {low} to {high}{taught}')
            ahead = [word['term'] for key, word in found.items() if key in self.waiting and key not in self.taught]
            if len(ahead) > 3 and not self.fixed:
                self.fault('list', f'these words already belong to lessons that are waiting in the course, choose others: {", ".join(ahead)}')
        low, high = self.policy['review']
        if len(review) > high+2 or self.allowed is not None and len(review) < low:
            self.fault('list', f'{len(review)} review words instead of {low} to {high}')

    def recall(self, value, found):
        lexical, seen = [], {}
        for n, row in enumerate(self.rows(value, 'recall', 1, 60, 'items'), 1):
            place, term = f'recall {n}', clean(row.get('term'))
            prompt, answers, cue = self.gap(row, place), self.answers(row, place, 'target'), self.text(row, 'cue', place, 'base', 250)
            if GAP not in prompt or not answers:
                continue
            sentence = prompt.replace(GAP, answers[0])
            inside = [word for word in found.values() if mentions(word, sentence, self.code)]
            word = found.get(identity(term, self.code)) or max(inside, key=lambda item: len(item['term']), default=None)
            if word is None:
                self.fault(place, f'“{short(term)}” is not in the list')
                continue
            if word not in inside:
                self.fault(place, f'the completed sentence contains neither “{short(word["term"])}” nor a listed variant')
            if any(contains(cue, answer) for answer in answers):
                self.fault(place, 'the cue contains the answer')
            self.once(seen, loose(prompt+' '+cue if self.starter else prompt), place)  # hello or goodbye: only the cue can decide
            lexical.append(dict(id=f'x{n}', kind='lex', prompt=prompt, answers=answers, termId=word['id'], cue=cue))
        for word in found.values():
            if all(item['termId'] != word['id'] for item in lexical):
                self.fault(f'“{short(word["term"])}”', 'no recall item')
        return lexical

    def marked(self, row, key, place, limit=110):
        """A sentence with the form of the lesson between double asterisks."""
        raw = row.get(key)
        # clean() removes markup, so the marks travel as another character.
        value = self.text({key: raw.replace('**', '¦') if isinstance(raw, str) else raw}, key, place, 'target', limit).replace('¦', '**')
        if value and (not re.search(r'\*\*[^*]+\*\*', value) or '*' in re.sub(r'\*\*[^*]+\*\*', '', value)):
            self.fault(place, f'“{key}” needs the form of this lesson between double asterisks')
        return value

    def visual(self, raw):
        """The grammar chart. The app draws it, so every part has a fixed shape and little text."""
        place = 'visual'
        if not isinstance(raw, dict):
            self.fault(place, 'the chart is missing')
            return {}
        result = dict(idea=self.text(raw, 'idea', place, 'base', 160), picture=None, table=None)
        picture, table = raw.get('picture'), raw.get('table')
        if isinstance(picture, dict) and listed(picture.get('rows')):
            kind = clean(picture.get('kind')).lower()
            low, high = {'timeline': (1, 3), 'scale': (2, 6), 'steps': (2, 6)}.get(kind, (0, 0))
            if not high:
                self.fault(place, 'the picture must be “timeline”, “scale” or “steps”')
            rows = []
            for n, row in enumerate(self.rows(picture['rows'], place, low, high, 'rows') if high else [], 1):
                where = f'{place}, row {n}'
                item = dict(text=self.marked(row, 'text', where), note=self.text(row, 'note', where, 'base', 70, optional=True))
                if kind == 'steps':
                    item['when'] = self.text(row, 'when', where, 'base', 70)
                elif kind == 'scale':
                    item['level'] = row.get('level')
                    if type(item['level']) not in (int, float) or not 0 <= item['level'] <= 100:
                        self.fault(where, '“level” must be a number from 0 to 100')
                else:
                    item['mark'] = clean(row.get('mark')).lower()
                    start, end = row.get('from'), row.get('to')
                    end = start if end is None or item['mark'] == 'point' else end
                    if item['mark'] not in ('point', 'repeat', 'line'):
                        self.fault(where, '“mark” must be “point”, “repeat” or “line”')
                    if any(type(x) not in (int, float) or not 0 <= x <= 10 for x in (start, end)):
                        self.fault(where, '“from” and “to” must be numbers from 0 to 10')
                    elif end < start or end == start and item['mark'] != 'point':
                        self.fault(where, '“to” must lie after “from”')
                    item.update({'from': start, 'to': end})
                rows.append(item)
            result['picture'] = dict(kind=kind, rows=rows)
        if isinstance(table, dict) and listed(table.get('rows')):
            head = [clean(cell) for cell in listed(table.get('head'))]
            rows = [[clean(cell) for cell in listed(row)] for row in listed(table['rows'])]
            if not 2 <= len(head) <= 5 or not 2 <= len(rows) <= 6 or any(len(row) != len(head) for row in rows):
                self.fault(place, 'the table needs two to five columns, two to six rows and a cell for every column')
            if any(len(cell) > 45 for row in (head, *rows) for cell in row):
                self.fault(place, 'a table cell is longer than 45 characters')
            if type(table.get('key')) is not int or not 0 <= table['key'] < len(head):
                self.fault(place, '“key” must be the number of a column, counted from 0')
            result['table'] = dict(head=head, key=table.get('key'), rows=rows)
        if not result['picture'] and not result['table']:
            self.fault(place, 'a picture or a table is needed')
        cards = listed(raw.get('compare'))
        result['compare'] = [dict(form=self.text(row, 'form', place, '', 60), when=self.text(row, 'when', place, 'base', 90),
                                  text=self.marked(row, 'text', f'{place}, compare {n}'))
                             for n, row in enumerate(self.rows(cards, place, 2, 3, 'forms to compare') if cards else [], 1)]
        mistake = raw.get('mistake') if isinstance(raw.get('mistake'), dict) else {}
        result['mistake'] = dict(wrong=self.text(mistake, 'wrong', place, 'target', 110), right=self.marked(mistake, 'right', place),
                                 why=self.text(mistake, 'why', place, 'base', 110, optional=True))

        def strings(value):
            if isinstance(value, str):
                return [value]
            return [text for item in (value.values() if isinstance(value, dict) else value if isinstance(value, list) else [])
                    for text in strings(item)]
        if text_length(' '.join(strings(result))) > 170:
            self.fault(place, 'the chart has too much text, remove rows and words')
        return result

    def read_grammar(self, raw):
        plan = self.fields(raw, 'presentation', {'rule': ('base', 3000), 'ruleEN': ('english', 3000), 'example': ('target', 900)})
        plan['visual'] = self.visual(raw.get('visual'))
        exercises, seen = [], {}
        for key, kind in (('choose', 'choice'), ('form', 'rewrite' if self.advanced else 'gap')):
            for n, row in enumerate(self.rows(raw.get(key), key, 10, 10, 'items'), 1):
                item = self.exercise(row, kind, f'{key} {n}')
                self.once(seen, loose(BRACKETS.sub(' ', item['prompt'])), f'{key} {n}')
                exercises.append(dict(id=f'{key[0]}{n}', **item))
        given = raw.get('transfer') if isinstance(raw.get('transfer'), dict) else {}
        transfer = dict(prompt=self.text(given, 'prompt', 'transfer', 'level', 2400 if self.advanced else 1200),
                        criteria=self.texts(given, 'criteria', 'transfer', 'level', 3, 5, 400))
        return dict(plan=plan, exercises=exercises, practiceTransfer=transfer, task=self.task(raw, 'speaking turn'))

    def read_listening(self, raw):
        return self.rounds(raw.get('rounds'), 2, 'round')

    def read_reading(self, raw):
        return self.rounds(raw.get('rounds'), 4, 'round')

    def read_speaking(self, raw):
        return dict(roleplay=self.rounds(raw.get('roleplay'), 3, 'roleplay'), challenge=self.rounds(raw.get('challenge'), 5, 'challenge'),
                    homework=self.text(raw, 'homework', 'homework', 'level', 1700))

    def read_drill(self, value, kinds, known):
        seen = {loose(BRACKETS.sub(' ', prompt)): 'an exercise the learner has already done' for prompt in known}
        result = []
        for n, (row, kind) in enumerate(zip(self.rows(value, 'exercises', len(kinds), len(kinds), 'items'), kinds), 1):
            if clean(row.get('kind')).lower() != kind:
                self.fault(f'item {n}', f'the kind must be “{kind}”')
            item = self.exercise(row, kind, f'item {n}')
            self.once(seen, loose(BRACKETS.sub(' ', item['prompt'])), f'item {n}')
            result.append(item)
        return result

    def read_findings(self, value):
        if not isinstance(value, list):
            self.fault('findings', 'must be a list, empty when the lesson is sound')
        result = []
        for n, row in enumerate([row for row in listed(value) if isinstance(row, dict)][:12], 1):
            place = f'finding {n}'
            part, severity = clean(row.get('part')).lower(), clean(row.get('severity')).lower()
            if part not in PARTS:
                self.fault(place, f'“part” must be one of {", ".join(PARTS)}')
            if severity not in ('minor', 'major', 'critical'):
                self.fault(place, '“severity” must be minor, major or critical')
            result.append(dict(part=part, item=self.text(row, 'item', place, limit=150, optional=True), severity=severity,
                               problem=self.text(row, 'problem', place, limit=1500), fix=self.text(row, 'fix', place, limit=3000, optional=True)))
        return result


def read_json(raw):
    """The object in a reply. Text around it, line breaks inside strings and a spare comma do no harm."""
    require(isinstance(raw, str) and '{' in raw, 'the reply contains no JSON object')
    require(len(raw) <= MAX_REPLY, f'the reply is longer than {MAX_REPLY} characters')
    decoder = json.JSONDecoder(strict=False, parse_constant=lambda name: None)
    body, reason = raw[raw.index('{'):], ''
    for text in (body, re.sub(r',(\s*[}\]])', r'\1', body)):
        try:
            return decoder.raw_decode(text)[0]
        except json.JSONDecodeError as exc:
            reason = reason or f'{exc.msg}, line {exc.lineno}, column {exc.colno}'
        except (ValueError, RecursionError):
            reason = reason or 'it cannot be read'
    raise Problem(f'CONTENT:the reply is cut off or is not valid JSON ({reason})')


# Stored lesson and reply shape

def compose(head, parts):
    """The stored lesson: the head made from the outline and the five accepted sections."""
    vocabulary, grammar, speaking = parts['words'], parts['grammar'], parts['speaking']
    tasks = [{**vocabulary['task'], 'lexical': vocabulary['lexical']}, grammar['task'], parts['listening'], speaking['roleplay'],
             parts['reading'], speaking['challenge']]
    items = [*grammar['exercises'], *(item for task in (tasks[2], tasks[4]) for each in rounds_of(task) for item in questions_of(each))]
    code = language_code(head['contentLanguages']['locale'])
    texts = {item['id']: '\n'.join([item['prompt'].replace(GAP, item['answers'][0]), item['answers'][0], item.get('evidence', {}).get('quote', '')])
             for item in items}
    words = [{**word, 'practiceRefs': [*(item['id'] for item in vocabulary['lexical'] if item['termId'] == word['id']),
                                       *(ident for ident, text in texts.items() if mentions(word, text, code))]} for word in vocabulary['words']]
    return deepcopy({**head, 'homework': speaking['homework'], 'plan': {**head['plan'], **grammar['plan']}, 'words': words,
                     'exercises': grammar['exercises'], 'practiceTransfer': grammar['practiceTransfer'], 'tasks': tasks})


def pick(source, *keys):
    return {key: source[key] for key in keys if key in source}


def export_round(task, stage):
    """A round in the shape in which the AI writes it."""
    row = pick(task, 'ask', 'ru', *(['hint'] if stage != 5 else []), 'steps')
    if stage in (2, 4):
        content = task['listening' if stage == 2 else 'reading']
        row.update(pick(content, 'speakers', 'turns', 'title', 'paragraphs'))
        if content.get('tones'):
            row['turns'] = [{**turn, 'tone': tone} for turn, tone in zip(row['turns'], content['tones'])]
        row['questions'] = [{**pick(item, 'kind', 'prompt', 'options', 'answers'), **item['evidence']} for item in content['questions']]
    if stage == 4:
        row['writing'] = pick(content['writing'], 'prompt', 'purpose', 'audience', 'criteria', 'useful')
    return row


def export_part(lesson, part):
    """A section of a stored lesson, or its outline row, in the shape of the AI reply."""
    tasks = lesson['tasks']

    def rounds(stage):
        return [export_round(task, stage) for task in rounds_of(tasks[stage])]

    if part == 'outline':
        source = {**lesson['curriculum'], **lesson['plan'], **pick(lesson, 'title', 'goal', 'goalEN')}
        return {key: source[key] for key in (*ROW, 'targets')}
    if part == 'words':
        terms = {word['id']: word['term'] for word in lesson['words']}
        return {'list': [pick(word, *ENTRY, 'nuance', 'variants') for word in lesson['words']],
                'recall': [dict(term=terms[item['termId']], **pick(item, 'prompt', 'answers', 'cue')) for item in tasks[0]['lexical']],
                'warmup': pick(tasks[0], 'ask', 'ru', 'hint'), **pick(tasks[0], 'scaffold')}
    if part == 'grammar':
        choose, form = lesson['exercises'][:10], lesson['exercises'][10:]
        return {**pick(lesson['plan'], 'visual', 'rule', 'ruleEN', 'example'),
                'choose': [dict(**pick(item, 'prompt', 'options', 'why'), answer=item['answers'][0]) for item in choose],
                'form': [pick(item, 'prompt', 'answers', 'why') for item in form],
                'transfer': lesson['practiceTransfer'], **pick(tasks[1], 'ask', 'ru', 'hint')}
    if part == 'speaking':
        return dict(roleplay=rounds(3), challenge=rounds(5), homework=lesson['homework'])
    return dict(rounds=rounds(2 if part == 'listening' else 4))


def lesson_brief(lesson):
    names = lesson.get('contentLanguages') or {}
    return dict(language=names.get('language', ''), locale=names.get('locale', ''), explanationLanguage=names.get('baseLanguage', ''))


HEAD = ('title', 'goal', 'goalEN', 'level', 'zeroStart', 'contentVersion', 'contentRevision', 'contentLanguages', 'curriculum',
        'corePerSet', 'stageMinutes', 'writingWords')


def check_lesson(lesson):
    """Every fault of a stored lesson. It is read back like a reply, assembled again and compared."""
    levels = load_rules()[0]
    try:
        head = {key: lesson[key] for key in HEAD}
        tracks = len(rounds_of(lesson['tasks'][2]))
        policy = {**levels['A1-zero' if head['zeroStart'] else head['level']], 'writing': head['writingWords'], 'listeningRounds': tracks}
        faults = [f'“{key}” has a wrong value' for key, correct in (
            ('contentVersion', head['contentVersion'] == VERSION), ('contentRevision', clean(head['contentRevision'])),
            ('tasks', 2 <= tracks <= len(TRACKS)), ('corePerSet', head['corePerSet'] in range(1, 11)), ('writingWords', len(head['writingWords']) == 2),
            ('stageMinutes', len(head['stageMinutes']) == 6 and 60 <= sum(head['stageMinutes']) <= 180)) if not correct]
        code = language_code(head['contentLanguages']['locale'])
        review = {identity(word['term'], code): word.get('priorId', '') for word in lesson['words'] if word['status'] == 'review'}
        if head['curriculum']['reviewOf']:
            policy = review_policy(policy, len(review))
        check = Check(lesson_brief(lesson), policy, lesson['words'], review, review if head['curriculum']['reviewOf'] else None, head['zeroStart'])
        check.read_outline([export_part(lesson, 'outline')], 1)
        faults, parts = faults+check.faults, {}
        for part in PARTS:
            check.found = {}
            parts[part] = check.read(part, export_part(lesson, part))
            faults += [f'{part}, {fault}' for fault in check.faults]
        if not faults:
            fresh = compose({**head, 'plan': pick(lesson['plan'], 'grammar', 'grammarEN', 'lexis', 'lexisEN')}, parts)
            faults = [f'“{key}” differs from the checked material' for key, value in fresh.items() if value != lesson[key]]
        return faults
    except (KeyError, IndexError, TypeError, AttributeError, ValueError) as exc:
        return [f'a field is missing or damaged: {exc!r}']


# Open materials

GENERIC = frozenset('the and for you your how our his her who why not are was can its one two get let use using with from into about after '
                    'before have make more other some talk than that their them they this what when where which will while level lesson '
                    'learn practice practical english language course goal goals understand identify explain recognize find give follow '
                    'compare people person between during simple short new three'.split())


def catalogue():
    path = DIRECTORY/'materials-pilot.json'
    if not path.is_file():
        return []
    accepted = []
    for item in json.loads(path.read_text(encoding='utf-8'))['items']:
        if item.get('decision') != 'accept' or item.get('level') not in LEVELS:
            continue
        item = {key: value for key, value in item.items() if not key.endswith('_url') or
                isinstance(value, str) and urlsplit(value).scheme == 'https' and urlsplit(value).netloc and
                not urlsplit(value).username and not any(char.isspace() or char == '\\' for char in value)}
        if item.get('source_url') and item.get('rights_url') and item.get('attribution'):
            accepted.append(item)
    return accepted


def related(a, b):
    brief, long = sorted((a, b), key=len)
    return a[:6] == b[:6] or long.startswith(brief) and (len(brief) > 3 or len(long) < 5)


def common_topics(text, other):
    """Number of topic words in the text that also occur in the other one, in any form."""
    mine, theirs = ({word for word in tokens(value) if len(word) > 2 and word not in GENERIC} for value in (text, other))
    return sum(any(related(a, b) for b in theirs) for a in mine)


def matching_sources(brief, topic, rows=()):
    """Up to three materials that fit the topic, the exact level first. Each belongs to the lesson it fits best."""
    level, lessons = LEVELS.index(brief['level']), [' '.join(pick(row, 'title', 'goalEN', 'lexisEN', 'scenario').values()) for row in rows]
    found = []
    for n, item in enumerate(catalogue()):
        distance = abs(LEVELS.index(item['level'])-level)
        if item['language'] != language_code(brief['locale']) or distance > 1:
            continue
        about = ' '.join([item['topic'], item['title'], *item['objectives']])
        wanted, scores = common_topics(topic, about), [common_topics(about, text) for text in lessons]
        best = max(scores, default=0)
        if wanted or best > 2:
            found.append((distance, -wanted-best, n, {**item, 'lesson': scores.index(best)+1 if best else 1}))
    return [entry[-1] for entry in sorted(found)[:3]]


# Jobs

def brief_for(course):
    return dict(language=course['language'], locale=course['locale'], level=course['level'],
                explanationLanguage=course.get('baseLanguage') or 'Russian',
                goals=clean(course.get('goals'))[:800], preferences=clean(course.get('prompt'))[:600])


def mistakes_of(course, count=6):
    return [{key: clean(item.get(key))[:300] for key in ('original', 'better')} for item in course.get('errors', [])[-count:]]


def met(lesson):
    """The learner has worked in this lesson. Opening it for a moment does not count. The lessons from zero always come first."""
    return bool(lesson.get('zeroStart') or lesson.get('done') or lesson.get('index') or lesson.get('seconds', 0) >= 300)


def weak_points(course):
    """Grammar and words that went wrong in the exercises, the latest last."""
    grammar, words = [], []
    for lesson in filter(met, course['lessons']):
        point = clean((lesson.get('plan') or {}).get('grammar'))
        items = list(((lesson.get('practice') or {}).get('items') or {}).values())
        if point and sum(bool(item.get('reveal') or item.get('ok') is False or item.get('tries', 0) > 1) for item in items) >= 4:
            grammar.append(point)
        terms = {word.get('id'): word['term'] for word in lesson.get('words') or []}
        recall = ((lesson.get('activityWork') or {}).get('0') or {}).get('lexical') or {}
        for item in ((lesson.get('tasks') or [{}])[0].get('lexical') or []):
            answer = recall.get(item['id']) or {}
            if (answer.get('shown') or answer.get('ok') is False) and terms.get(item.get('termId')):
                words.append(terms[item['termId']])
    return dict(grammar=list(dict.fromkeys(grammar))[-12:], words=list(dict.fromkeys(words))[-30:])


def same_course(course, job):
    """A draft goes on as long as the languages are the same. It keeps its own level, so another programme may be open meanwhile.
    Goals, new lessons and mistakes do not make it out of date."""
    now = brief_for(course)
    return all(now[key] == job['brief'][key] for key in ('language', 'locale', 'explanationLanguage'))


def stories(lesson):
    """The situation of a lesson and how its texts begin, so that later lessons tell something else."""
    texts = []
    for stage, name in ((2, 'listening'), (4, 'reading')):
        for task in rounds_of(lesson['tasks'][stage]) if len(lesson.get('tasks') or []) > stage else []:
            content = task.get(name) if isinstance(task.get(name), dict) else {}
            start = ' '.join(clean(turn.get('text')) for turn in content.get('turns') or [] if isinstance(turn, dict)) or ' '.join(map(clean, content.get('paragraphs') or []))
            line = '. '.join(filter(None, [clean(content.get('title')), start]))[:160]
            texts += [line] if line else []
    found = dict(scenario=clean((lesson.get('curriculum') or {}).get('scenario'))[:600], texts=texts)
    return {key: value for key, value in found.items() if value}


def taught_row(lesson):
    return dict(id=lesson['id'], title=lesson['title'], grammar=(lesson.get('plan') or {}).get('grammar', ''),
                lexis=(lesson.get('plan') or {}).get('lexis', ''), goal=clean(lesson.get('goalEN') or lesson.get('goal'))[:200], **stories(lesson),
                words=[dict(id=word.get('id') or f'legacy-{n}', term=word['term'], meaning=word.get('meaning', ''), variants=word.get('variants', []))
                       for n, word in enumerate(lesson.get('words') or [], 1) if word.get('status') != 'review'])


def make_job(brief, slots, **settings):
    levels, texts, languages = load_rules()
    require(brief['level'] in LEVELS[1:], 'the course has no valid level')
    return {**dict(id=str(uuid4()), brief=brief, slots=slots, rows=[], parts=[{} for _ in slots], taught=[], mistakes=[], topic='',
                   rules=dict(levels=levels, texts=texts, languages=languages), revision=digest([VERSION, levels, texts, languages])[:16],
                   mode='plan', review=False, findings=[], reviewed=[], repairs=[], catalogue=False, sources=[], failures={}, rejected={},
                   created=timestamp()), **settings}


def new_job(course, data, connection):
    """A draft for the course: a programme, one lesson on a topic, or new material for an old lesson.
    connection holds mode, provider and model."""
    replace = data.get('lesson') or ''
    old = next((lesson for lesson in course['lessons'] if lesson['id'] == replace), None)
    require(not replace or old and old['kind'] in ('course', 'extra'), 'unknown lesson')
    require(not old or not old['done'], 'a finished lesson is not replaced')
    custom = old['kind'] == 'extra' if old else data.get('custom') is True
    single = data.get('single') or ''
    require(not single or custom and not old and single in SINGLE, 'unknown kind of lesson')
    brief = brief_for(course)
    if data.get('level') and not old:  # a new programme names its own level
        require(data['level'] in LEVELS[1:], 'unknown level')
        brief['level'] = data['level']
    length = '' if custom or old else data.get('length') or ''
    require(not length or length in LENGTHS, 'unknown programme length')
    topic = clean(data.get('topic'))[:800]
    require(topic or old or single in ROUTES or not custom and length != 'topic', 'write a topic for the lesson')
    topic = topic or ('' if custom else brief['goals'])
    regular = [lesson for lesson in course['lessons'] if lesson['kind'] == 'course']
    others = [lesson for lesson in course['lessons'] if teaches(lesson) and lesson is not old]
    # New lessons build on what the learner has worked on. Lessons still to come are only not to be repeated.
    earlier = [lesson for lesson in others if met(lesson)] if custom or not old else regular[:regular.index(old)]
    waiting = [lesson for lesson in others if lesson not in earlier] if custom or not old else []
    stage = data.get('stage') if length and data.get('stage') in (1, 2, 3) else 0
    if old:
        slots = [replaced_slot(old, earlier, custom)]
    elif custom:
        slots = [dict(id=str(uuid4()), ordinal=0, reviewOf=[], buildsOn=[lesson['id'] for lesson in earlier[-3:]])]
    else:
        slots = new_slots([str(uuid4()) for _ in range(LENGTHS.get(length, 4))], regular, data.get('zero') is True and brief['level'] == 'A1', length)
    job = make_job(brief, slots, cid=course['id'], custom=custom, replace=replace, topic=topic, length=length, published=[], extra=0, **connection,
                   check_plan=bool(length) and connection['mode'] != 'web', planned=False,  # one more paste would be a burden in the browser
                   taught=[taught_row(lesson) for lesson in earlier], waiting=[taught_row(lesson) for lesson in waiting], stage=stage,
                   weak=weak_points(course), mistakes=mistakes_of(course, 20 if stage > 1 else 6), review=data.get('review') is True, catalogue=data.get('catalogue') is True,
                   attempts=[], prompts=[], state='draft')
    if single:
        known = [word for lesson in earlier[-3:][::-1] for word in lesson.get('words') or [] if word.get('example')]
        require(known or single == 'set', 'finish a lesson first, its words are practised here')
        job.update(single=single, after=clean(data.get('after')), wordlist=recalled(known, job['weak'], brief), catalogue=False, review=False)
    elif length and data.get('practice') is True and not any('starter' in slot for slot in slots):
        # In the browser every activation lesson would be one more paste.
        job.update(practice=dict(ACTIVATIONS[length]) if connection['mode'] != 'web' else {}, dictations=list(DICTATIONS[length]), practised=[])
    if job['catalogue']:
        job['sources'] = matching_sources(brief, topic)
    return job


def teaches(lesson):
    """Lessons that bring new words: full ones and the preparation of a dictation."""
    return lesson['kind'] in ('course', 'extra') or lesson.get('form') == 'prep'


def recalled(words, weak, brief, most=12):
    """Known words for an activation lesson: the ones that went wrong first, then the latest."""
    code, found = language_code(brief['locale']), {}
    wrong = {identity(term, code) for term in (weak or {}).get('words', [])}
    for word in sorted(words, key=lambda word: identity(word['term'], code) not in wrong):
        found.setdefault(identity(word['term'], code), word)
    return [{'translation': '', 'variants': [], **pick(word, *ENTRY, 'variants', 'nuance'), 'id': f'w{n}', 'status': 'review'}
            for n, word in enumerate(list(found.values())[:most], 1)]


def activation_words(job, n):
    if job.get('single'):
        return job['wordlist']
    batch = [parts['words']['words'] for parts in job['parts'][max(0, n-3):n] if 'words' in parts]
    return recalled([word for words in batch[::-1] for word in words if word['status'] == 'new'], job.get('weak'), job['brief'])


def activation_form(job, n):
    return job['single'] if job.get('single') else job['practice'][str(n)]


def activation_policy(job):
    """The easy end of the level: shorter recordings and no more questions than necessary."""
    policy = job['rules']['levels'][job['brief']['level']]
    low, high = policy['listening']
    policy = {**policy, 'listening': [low, (low+high)//2], **(policy.get('second') or {}), 'advanced': False}
    policy['listeningQuestions'] = [policy['listeningQuestions'][0]]*2
    return {key: value for key, value in policy.items() if key != 'second'}


def refresh(course, job):
    """The learner may have studied for weeks between two parts of a programme. The next lessons take that into account."""
    if job['replace']:
        return
    known = {lesson['id'] for lesson in job['taught']} | {slot['id'] for slot in job['slots']}
    others = [lesson for lesson in course['lessons'] if teaches(lesson) and lesson['id'] not in known]
    job['taught'] += [taught_row(lesson) for lesson in others if met(lesson)]
    job.update(waiting=[taught_row(lesson) for lesson in others if not met(lesson)], weak=weak_points(course),
               mistakes=mistakes_of(course, 20 if job.get('stage', 0) > 1 else 6))


def job_from_rows(brief, rows, name, zero=False, review=False):
    """A job without a course and a database. The outline is ready, the lessons are called name-01, name-02 and so on.

    brief needs language, locale, level and explanationLanguage. zero gives the first four lessons the starter objectives."""
    names = [f'{name}-{n:02}' for n in range(1, len(rows)+1)]
    job = make_job({**brief, 'goals': brief.get('goals', ''), 'preferences': brief.get('preferences', '')}, new_slots(names, [], zero), review=review)
    check = Check(job['brief'], job['rules']['levels'][brief['level']])
    job['rows'] = check.read_outline(rows, len(rows))
    check.finish()
    return job


def new_slots(names, existing, zero, length=''):
    """The next lessons of a course. Every fourth one reviews the three before it, if they taught any words.
    A programme with a length counts from its own first lesson. The recap has one review, of all its lessons, at the end."""
    earlier = [lesson for lesson in existing if met(lesson)]  # only these can be built on and reviewed
    before = [lesson['id'] for lesson in earlier]
    teaching = {lesson['id'] for lesson in earlier if taught_row(lesson)['words']}
    first = [lesson['id'] for lesson in existing if lesson.get('zeroStart')]
    slots = []
    for n, ident in enumerate(names, 1):
        ordinal = len(existing)+n
        span = (n == len(names))*(n-1) if length == 'recap' else ((n if length else ordinal) % 4 == 0)*3
        slot = dict(id=ident, ordinal=ordinal, reviewOf=before[-span:] if span else [], buildsOn=before[-3:])
        if zero and len(first) < len(STARTER):
            slot.update(starter=len(first)+1, reviewOf=first[-3:] if len(first) == 3 else [])
            first.append(ident)
        slot['reviewOf'] = [other for other in slot['reviewOf'] if other in teaching]
        if not slot['reviewOf']:
            teaching.add(ident)
        before.append(ident)
        slots.append(slot)
    return slots


def replaced_slot(old, earlier, custom):
    plan, history = old.get('plan') or {}, old.get('curriculum') or {}
    teaching = {lesson['id'] for lesson in earlier if taught_row(lesson)['words']}
    keep = dict(title=clean(old['title']), goal=clean(old.get('goal')), grammar=clean(plan.get('grammar')), lexis=clean(plan.get('lexis')))
    slot = dict(id=old['id'], ordinal=0 if custom else len(earlier)+1, reviewOf=[ident for ident in history.get('reviewOf', []) if ident in teaching],
                buildsOn=[lesson['id'] for lesson in earlier[-3:]], keep={key: value for key, value in keep.items() if value})
    if old.get('zeroStart'):
        slot['starter'] = history.get('starter') or min(4, 1+sum(bool(lesson.get('zeroStart')) for lesson in earlier))
    return slot


def lesson_ready(job, n):
    """Lesson n is complete, checked and corrected, whatever is still missing in the others or in the short lesson after it."""
    single = job.get('single')
    return bool(job['rows'] or single) and all(finished(job, step) for step in steps(job)
                                               if split_step(step)[0] == n and (single or split_step(step)[1] != 'activation'))


def complete_parts(parts):
    return all(part in parts for part in PARTS)


def split_step(step):
    number, _, name = step.partition('-')
    return (int(number), name) if name else (0, step)


def steps(job):
    names = [*(BUNDLES if job['mode'] == 'web' else PARTS), *(['review'] if job['review'] else [])]
    if job.get('single'):
        return ['1-set' if job['single'] == 'set' else '1-activation']
    return ['outline', *(['plan'] if job.get('check_plan') else []), *(f'{n}-{name}' for n in range(1, len(job['slots'])+1)
            for name in (*names, *(['activation'] if str(n) in job.get('practice', {}) else [])))]


def open_parts(job, step):
    """Sections a step still has to deliver: missing ones and those the editor sent back."""
    n, name = split_step(step)
    return [part for part in BUNDLES.get(name, (name,)) if part not in job['parts'][n-1] or f'{n}-{part}' in job['repairs']]


def finished(job, step):
    n, name = split_step(step)
    if name == 'plan':
        return job['planned']
    return bool(job['rows']) if not n else n in job['reviewed'] if name == 'review' else not open_parts(job, step)


def possible(job, step):
    """The earlier results a step builds on are there."""
    n, name = split_step(step)
    if job.get('single'):
        return True
    if name == 'plan':
        return bool(job['rows'])
    if not n or not job['rows']:
        return not n
    if job.get('check_plan') and not job['planned']:  # lessons are written only from the final plan
        return False
    if name == 'activation':
        return lesson_ready(job, n)
    if name == 'review':
        return complete_parts(job['parts'][n-1])
    return all('words' in parts for parts in job['parts'][:n-1 if name in ('words', 'language') else n])


def states(job, running=()):
    return {step: 'done' if finished(job, step) else 'running' if step in running else 'waiting' if not possible(job, step)
            else 'failed' if step in job['failures'] else 'ready' for step in steps(job)}


def require_open(job, step):
    require(step in steps(job), 'unknown step')
    require(not finished(job, step), 'this step is already done')
    require(possible(job, step), 'an earlier step has to be done first')


def lessons_before(job, n):
    """Everything taught before lesson n: the course, then the earlier lessons of the batch."""
    batch = [dict(id=slot['id'], **pick(row, 'title', 'grammar', 'lexis'), goal=row['goalEN'], words=[word for word in parts['words']['words'] if word['status'] == 'new'],
                  **pick(row, 'scenario'), **(pick(stories(assemble(job, at)), 'texts') if complete_parts(parts) else {}))
             for at, (slot, row, parts) in enumerate(zip(job['slots'][:n-1], job['rows'], job['parts']), 1) if 'words' in parts]
    return job['taught']+batch


def reviewed_lessons(job, n):
    return [lesson for lesson in lessons_before(job, n) if lesson['id'] in job['slots'][n-1]['reviewOf']]


def review_policy(policy, amount):
    """A review lesson has no new words and up to fourteen of the words taught before."""
    return {**policy, 'new': [0, 0], 'review': [min(10, amount), min(14, amount)]}


def policy_of(job, n):
    slot = job['slots'][n-1]
    policy = job['rules']['levels']['A1-zero' if 'starter' in slot else job['brief']['level']]
    return review_policy(policy, sum(len(lesson['words']) for lesson in reviewed_lessons(job, n))) if slot['reviewOf'] else policy


def section_check(job, n, part=''):
    if part == 'set':
        return Check(job['brief'], {**job['rules']['levels'][job['brief']['level']], 'new': set_size(job)})
    if part == 'activation':
        check = Check(job['brief'], activation_policy(job), activation_words(job, n))
        check.form = activation_form(job, n)
        return check
    code, slot, parts, taught = language_code(job['brief']['locale']), job['slots'][n-1], job['parts'][n-1], {}
    for lesson in lessons_before(job, n):
        for word in lesson['words']:
            taught.setdefault(identity(word['term'], code), f'{lesson["id"]}:{word["id"]}')
    allowed = {identity(word['term'], code) for lesson in reviewed_lessons(job, n) for word in lesson['words']} if slot['reviewOf'] else None
    words = parts['words']['words'] if 'words' in parts else ()
    check = Check(job['brief'], policy_of(job, n), words, taught, allowed, 'starter' in slot, words if part == 'words' else None)
    check.waiting = {identity(word['term'], code) for lesson in job.get('waiting', []) for word in lesson['words']}
    return check


def set_size(job):
    return [10, 14] if job['brief']['level'] == 'A1' else [15, 20]


def word_rows(words):
    return [dict(term=word['term'], meaning=word['meaning'], variants=word.get('variants', [])) for word in words]


def for_prompt(policy):
    return {key: value for key, value in policy.items() if key != 'tutor'}


def advanced_rules(texts, names, level):
    """What advanced.txt changes in these sections. Drafts from before that file have no such rules."""
    if not level.get('advanced') or 'advanced' not in texts:
        return ''
    pieces = re.split(r'^== (\w+)$\n?', texts['advanced'], flags=re.M)[1:]
    parts = dict(zip(pieces[::2], map(str.strip, pieces[1::2])))
    return '\n\n'.join([parts['all'], *(f'C1 AND C2, {name}\n{parts[name]}' for name in names if name in parts)])


def base_data(request, brief, policy, languages, mistakes):
    note = languages.get(language_code(brief['locale'])) or languages['default']
    return dict(request=request, brief=brief, level=for_prompt(policy), notes=note, mistakes=mistakes)


def outline_slots(job):
    rows, number = [], {slot['id']: n for n, slot in enumerate(job['slots'], 1)}
    titles = {lesson['id']: f'{lesson["title"]} ({lesson["grammar"]})' for lesson in job['taught']}
    for n, slot in enumerate(job['slots'], 1):
        row = dict(lesson=n)
        if 'starter' in slot:
            row['starter'] = STARTER[slot['starter']-1]
            if any('starter' not in other for other in job['slots']):
                row['level'] = for_prompt(job['rules']['levels']['A1-zero'])
        if slot['reviewOf']:
            row.update(review=True, lessons=[f'lesson {number[ident]} of this outline' if ident in number else titles[ident] for ident in slot['reviewOf']])
        rows.append({**row, **pick(slot, 'keep')})
    return rows


def history_data(older, waiting):
    """All other lessons in short form, so that no point, situation or word comes twice by accident."""
    def lines(lessons):
        return ['; '.join(filter(None, [lesson['title'], lesson['grammar'], lesson.get('lexis'), lesson.get('goal')])) for lesson in lessons[-80:]]

    def terms(lessons):
        return ', '.join(list(dict.fromkeys(word['term'] for lesson in lessons for word in lesson['words']))[-700:])
    result = dict(earlier=lines(older), earlierWords=terms(older), waiting=lines(waiting), waitingWords=terms(waiting))
    return {key: value for key, value in result.items() if value}


def step_data(job, step):
    n, name = split_step(step)
    brief, levels = job['brief'], job['rules']['levels']
    if name in ('activation', 'set'):
        return short_data(job, n, step)
    policy = policy_of(job, n) if n else levels['A1-zero' if all('starter' in slot for slot in job['slots']) else brief['level']]
    data = base_data(f'{job["id"]}:{step}', brief, policy, job['rules']['languages'], job['mistakes'])
    before, waiting = lessons_before(job, n or 1), job.get('waiting', [])
    data['taught'] = [dict(title=lesson['title'], grammar=lesson['grammar'], words=[word['term'] for word in lesson['words']], **pick(lesson, 'scenario'),
                          **(pick(lesson, 'texts') if name in ('outline', 'listening', 'reading', 'speaking') else {})) for lesson in before[-8:]]
    if not n or name in ('words', 'language'):
        data.update(history_data(before[:-8], waiting))
        data['weak'] = job.get('weak', {})
    if job.get('stage'):
        data['stage'] = job['stage']
    if not n:
        return {**data, 'topic': job['topic'], **({'programme': job['length']} if job.get('length') else {}), 'slots': outline_slots(job),
                **({'outline': [{key: row[key] for key in (*ROW, 'targets')} for row in job['rows']]} if name == 'plan' else {})}
    slot, parts = job['slots'][n-1], job['parts'][n-1]
    data['lesson'] = lesson = dict(job['rows'][n-1])
    if 'starter' in slot:
        lesson['starter'] = STARTER[slot['starter']-1]
    if slot['reviewOf']:
        lesson['review'] = [dict(title=row['title'], grammar=row['grammar'], words=word_rows(row['words'])) for row in reviewed_lessons(job, n)]
    if name == 'review':
        stored = assemble(job, n)
        data['material'] = {part: export_part(stored, part) for part in PARTS}
    elif 'words' in parts and 'words' not in open_parts(job, step):
        data['words'] = word_rows(parts['words']['words'])
    return data


def short_data(job, n, step):
    """What the AI needs for an activation lesson or for the words of a dictation."""
    policy, before = activation_policy(job), lessons_before(job, n+1)
    data = base_data(f'{job["id"]}:{step}', job['brief'], pick(policy, 'instructions', 'structures', 'avoid', 'vocabulary', 'sentences', 'support',
                     'independence', *(('listening', 'listeningQuestions', 'optionQuestions', 'questionKinds') if job.get('single') != 'set' else ())),
                     job['rules']['languages'], job['mistakes'])
    if job['topic'] and job.get('single'):
        data['topic'] = job['topic']
    if job.get('single') == 'set':
        return {**data, 'amount': set_size(job), 'known': ', '.join(list(dict.fromkeys(word['term'] for lesson in before for word in lesson['words']))[-400:])}
    data['taught'] = [pick(lesson, 'title', 'scenario', 'texts') for lesson in before[-8:]]
    return {**data, 'words': word_rows(activation_words(job, n)), 'activation': dict(form=activation_form(job, n), lessons=[
        dict(title=lesson['title'], grammar=lesson['grammar'], words=[word['term'] for word in lesson['words']]) for lesson in before[-3:]])}


def compile_prompt(texts, names, data, note=''):
    block = json.dumps(data, ensure_ascii=False, indent=1)
    block = re.sub(r'\[\s+(\d+(?:,\s+\d+)*)\s+\]', lambda pair: '['+re.sub(r'\s+', ' ', pair[1])+']', block)
    return '\n\n'.join([*(texts[name] for name in names), *filter(None, [advanced_rules(texts, names, data['level']), note])])+'\n\nDATA\n'+block


def step_rules(job, step):
    """The rule texts a step uses."""
    n, name = split_step(step)
    if name == 'set':
        return ['common', 'dictation']
    return ['common', *(['outline'] if name == 'plan' else []), *([name] if not n or name == 'review' else open_parts(job, step))]


def compile_step(job, step):
    """The exact request of a step. It carries the editor's notes and the faults of a rejected reply."""
    require_open(job, step)
    n, names, note = split_step(step)[0], step_rules(job, step), ''
    rejected = job['rejected'].get(step)
    faults = '\n'.join('- '+fault for fault in rejected['faults']) if rejected else ''
    if rejected and job['mode'] == 'web':
        return ('Your last reply was rejected. Correct these faults and return the complete corrected object again, '
                f'not only the changed items. Keep "request": "{job["id"]}:{step}".\n{faults}')
    if n and len(names) > 2:
        note = ('THIS REQUEST COVERS SEVERAL SECTIONS\nWrite them in the order above and return one object with the keys "request", '
                + ', '.join(f'"{key}"' for key in names[1:])+'. If DATA has no words yet, the list you write here is DATA.words for the sections after it.')
    prompt = compile_prompt(job['rules']['texts'], names, step_data(job, step), note)
    sent_back = [part for part in names if f'{n}-{part}' in job['repairs']]
    if sent_back:
        stored = assemble(job, n)
        notes = [f'- {item["part"]}, {item["item"]} ({item["severity"]}): {item["problem"]} Suggested correction: {item["fix"]}'
                 for item in job['findings'] if item['lesson'] == n and item['part'] in sent_back]
        prompt += ('\n\nCORRECTIONS\nThe section exists already. An editor found the faults below. Correct them and keep everything else. '
                   'Do not write the section again: return only the values that change, in this shape instead of the one above:\n'
                   + json.dumps({'request': f'{job["id"]}:{step}', **{part: {'changes': [{'path': '', 'value': '...'}]} for part in sent_back}})
                   + '\n"path" leads to a value of PREVIOUS VERSION, with list items counted from 1: "choose.4" is the whole fourth item of "choose", '
                   '"rounds.2.questions.3.answers" only its answers. "value" is the complete new value for this place.\n'+'\n'.join(notes)+'\nPREVIOUS VERSION\n'
                   + json.dumps({part: export_part(stored, part) for part in sent_back}, ensure_ascii=False))
        if 'words' in sent_back:
            prompt += '\nThe other sections already use this word list: keep every term and add none.'
    if rejected:
        prompt += (f'\n\nREJECTED REPLY\nYour previous reply was rejected for these faults:\n{faults}\nThe reply was:\n{rejected["raw"]}\n\n'
                   + ('Correct every fault and return all changes again, with "path" and "value".' if sent_back else
                      'Correct every fault and return the complete corrected object, not only the changed items.'))
    return prompt


def accept(job, step, raw):
    """Check a reply and keep every section without faults. Otherwise raise CONTENT with all faults and remember them:
    the next request of the step carries them. An editor's pass that fails again and again is given up instead."""
    require_open(job, step)
    try:
        read_reply(job, step, raw)
    except Problem as error:
        if not give_up(job, step, error, raw):
            raise
        return
    job['failures'].pop(step, None)
    job['rejected'].pop(step, None)


def read_reply(job, step, raw):
    reply = read_json(raw)
    # Other connections return the answer to exactly this request. Only a paste can come from another chat.
    require(job['mode'] != 'web' or clean(reply.get('request')) == f'{job["id"]}:{step}', 'this reply belongs to another request')
    n, name = split_step(step)
    if not n:
        if name == 'plan' and reply.get('lessons') == []:  # nothing to correct
            job['planned'] = True
            return
        check = Check(job['brief'], job['rules']['levels'][job['brief']['level']])
        rows = check.read_outline(reply.get('lessons'), len(job['slots']))
        check.finish()
        job['rows'] = rows
        job['planned'] = name == 'plan'
        if job['catalogue']:
            job['sources'] = matching_sources(job['brief'], job['topic'], rows)
        return
    if name == 'review':
        check = section_check(job, n)
        findings = check.read_findings(reply.get('findings'))
        check.finish()
        job['reviewed'].append(n)
        return send_back(job, n, findings)
    names, faults = open_parts(job, step), []
    for part in names:
        section, check = reply.get(part, reply if len(names) == 1 else None), section_check(job, n, part)
        if f'{n}-{part}' in job['repairs'] and isinstance(section, dict) and 'changes' in section:
            section = corrected(export_part(assemble(job, n), part), section['changes'], check)
        fresh = check.read(part, section) if isinstance(section, dict) else check.fault('section', 'is missing')
        if check.found:
            faults += [f'{part}, {fault}' if len(names) > 1 else fault for fault in check.faults]
            continue
        job['parts'][n-1][part] = fresh
        if f'{n}-{part}' in job['repairs']:
            job['repairs'].remove(f'{n}-{part}')
            for item in job['findings']:
                if (item['lesson'], item['part']) == (n, part):
                    item['state'] = 'fixed'
    if faults:
        raise Rejected(faults)


def corrected(section, changes, check):
    """The stored section with the editor's corrections. A path that leads nowhere is a fault."""
    section = json.loads(json.dumps(section))
    for change in changes if isinstance(changes, list) and changes else [None]:
        path = str(change.get('path') or '') if isinstance(change, dict) else ''
        place, keys = section, [int(key)-1 if key.isdecimal() else key for key in path.split('.')]
        try:
            for key in keys[:-1]:
                place = place[key]
            if isinstance(place, list) != isinstance(keys[-1], int) or -1 in keys or 'value' not in change:
                raise KeyError
            place[keys[-1]]  # corrections replace, they add nothing
            place[keys[-1]] = change['value']
        except (KeyError, IndexError, TypeError):
            check.fault('changes', f'“{path[:80]}” is not a place in the section')
    return section


def send_back(job, n, findings):
    """Note what an editor found. Sections with a major or critical fault have to be written again."""
    job['findings'] += [dict(lesson=n, **item, state='open') for item in findings]
    for part in PARTS:
        if f'{n}-{part}' not in job['repairs'] and any(item['part'] == part and item['severity'] != 'minor' for item in findings):
            job['repairs'].append(f'{n}-{part}')


def give_up(job, step, error, raw):
    """Remember the faults for the next request. True when the draft goes on without another try."""
    n, name = split_step(step)
    record = job['rejected'].setdefault(step, dict(count=0))
    record.update(count=record['count']+1, faults=getattr(error, 'faults', [str(error)[8:]]),
                  raw=raw[:MAX_PREVIOUS] if isinstance(raw, str) and job['mode'] != 'web' else '')
    job['failures'][step] = str(error)
    if name == 'activation' and not job.get('single') and record['count'] > 2:  # a short lesson never holds the course up
        del job['practice'][str(n)], job['rejected'][step], job['failures'][step]
        return True
    if name == 'plan' and record['count'] > 1:  # the first plan was valid already
        job['planned'] = True
        del job['rejected'][step], job['failures'][step]
        return True
    if name == 'review' and record['count'] > 1:
        job['reviewed'].append(n)
        return True
    sent_back = [f'{n}-{part}' for part in BUNDLES.get(name, (name,)) if f'{n}-{part}' in job['repairs']]
    if not sent_back or record['count'] < 3:
        return False
    job['repairs'] = [part for part in job['repairs'] if part not in sent_back]  # the accepted version stays, the finding stays open
    del job['rejected'][step], job['failures'][step]
    return True


def end_review(job):
    """When no requests are left, a complete draft can be published without the rest of the editor's pass."""
    if all(map(complete_parts, job['parts'])):
        job.update(repairs=[], reviewed=list(range(1, len(job['slots'])+1)))


def assemble(job, n):
    """Lesson n in the stored form, without id, kind and progress."""
    slot, row, brief, policy = job['slots'][n-1], job['rows'][n-1], job['brief'], policy_of(job, n)
    head = dict(title=row['title'], goal=row['goal'], goalEN=row['goalEN'], level=brief['level'], zeroStart='starter' in slot,
                contentVersion=VERSION, contentRevision=job['revision'],
                contentLanguages=dict(language=brief['language'], baseLanguage=brief['explanationLanguage'], locale=brief['locale']),
                curriculum={**pick(slot, 'id', 'ordinal', 'reviewOf', 'buildsOn', 'starter'), **pick(row, 'targets', 'scenario', 'link', 'linkEN')},
                **pick(policy, 'corePerSet', 'stageMinutes'), writingWords=policy['writing'], plan=pick(row, 'grammar', 'grammarEN', 'lexis', 'lexisEN'))
    lesson = compose(head, job['parts'][n-1])
    sources = [{key: value for key, value in item.items() if key != 'lesson'} for item in job['sources'] if item['lesson'] == n]
    return {**lesson, 'sources': sources} if sources else lesson


def short_lesson(brief, form, title, goal, tasks, after='', **fields):
    """A lesson without a number. `after` is the lesson it follows in the course."""
    return dict(id=str(uuid4()), kind='practice', form=form, title=title, goal=goal[0], goalEN=goal[1], level=brief['level'],
                contentLanguages=dict(language=brief['language'], baseLanguage=brief['explanationLanguage'], locale=brief['locale']),
                homework='', words=[], tasks=tasks, after=after, index=0, seconds=0, done=False, chat=[], question=tasks[0]['ask'],
                draft='', hint=False) | fields


def drill(brief, form, name='', words=(), source=(), after=''):
    russian = brief['explanationLanguage'] == 'Russian'
    title = {'prep': ('Подготовка к диктанту', 'Preparation'), 'dictation': ('Диктант', 'Dictation')}[form][not russian]
    goal = {'prep': ('Познакомиться со словами и научиться их писать', 'Meet the words and learn to write them'),
            'dictation': ('Написать слова на слух, по смыслу и в целых фразах', 'Write the words from hearing, from meaning and in whole sentences')}[form]
    return short_lesson(brief, form, title+(f' · {name}' if name else ''), goal, [dict(ask=ask, ru='', hint='', audio='') for ask in DRILLS[form]],
                        after, words=deepcopy(list(words)), source=list(source))


def activation_lesson(job, n, after):
    part, form = job['parts'][n-1]['activation'], activation_form(job, n)
    # Steps outside the route are never opened. They hold the warm-up, so that every step number has a task.
    tasks = [{**part['task'], 'lexical': part['lexical']}, *(dict(part['task']) for _ in range(5))]
    tasks[3] = part['talk']
    if form == 'listening':
        tasks[2] = part['rounds']
    return deepcopy(short_lesson(job['brief'], form, part['title'], (part['goal'], part['goalEN']), tasks, after, contentVersion=VERSION,
                                 route=list(ROUTES[form]), words=activation_words(job, n)))


def place(course, lesson):
    """Put a short lesson behind the lesson it follows and the short ones that are there already."""
    behind = [at for at, other in enumerate(course['lessons']) if lesson['after'] and lesson['after'] in (other['id'], other.get('after'))]
    course['lessons'].insert(max(behind)+1 if behind else len(course['lessons']), lesson)


def insert_single(course, job):
    slot, brief = job['slots'][0], job['brief']
    require(all(lesson['id'] != slot['id'] for lesson in course['lessons']), 'the lesson is already in the course')
    if job['single'] != 'set':
        return place(course, {**activation_lesson(job, 1, job['after']), 'id': slot['id']})
    part = job['parts'][0]['set']
    for form in DRILLS:
        lesson = drill(brief, form, part['title'], part['words'], after=job['after'])
        place(course, {**lesson, 'id': slot['id']} if form == 'prep' else lesson)


def insert_practice(course, job, numbers):
    """The activation lessons that are ready, each behind its lesson."""
    for n in numbers:
        place(course, activation_lesson(job, n, job['slots'][n-1]['id']))


def dictation_source(job, n):
    """The lessons since the dictation before this one, without reviews: their words are dictated."""
    start = max([other for other in job['dictations'] if other < n], default=0)
    return [slot['id'] for slot in job['slots'][start:n] if not slot['reviewOf']]


def insert(course, job, numbers=None):
    """Add the lessons to the course, or put the new material into the lesson it replaces. numbers: only these lessons of the draft."""
    if job.get('single'):
        return insert_single(course, job)
    for n in numbers or range(1, len(job['slots'])+1):
        slot, places = job['slots'][n-1], {lesson['id']: at for at, lesson in enumerate(course['lessons'])}
        lesson = assemble(job, n)
        if job.get('length'):
            lesson['programme'] = dict(id=job['id'], length=job['length'], topic=job['topic'], created=job['created'], level=job['brief']['level'],
                                       **({'stage': job['stage']} if job.get('stage') else {}))
        lesson.update(id=slot['id'], kind='extra' if job['custom'] else 'course', index=0, seconds=0, done=False, chat=[],
                      question=lesson['tasks'][0]['ask'], draft='', hint=False)
        if not job['replace']:
            require(slot['id'] not in places, 'the lesson is already in the course')
            # A lesson that took longer than the next ones still gets its own place.
            course['lessons'].insert(min([places[other['id']] for other in job['slots'][n:] if other['id'] in places], default=len(places)), lesson)
            if n in job.get('dictations', []):
                place(course, drill(job['brief'], 'dictation', source=dictation_source(job, n), after=slot['id']))
            continue
        require(slot['id'] in places, 'the lesson was removed from the course')
        old = course['lessons'][places[slot['id']]]
        require(not old['done'], 'a finished lesson is not replaced')
        lesson.update(pick(old, 'unit', 'sample', 'seconds', 'started'))
        lesson['chat'] = [{key: value for key, value in message.items() if key != 'showOn'} for message in old['chat']]
        course['lessons'][places[slot['id']]] = lesson


# One activity at another level, and extra practice

STAGES = ('words', 'grammar', 'listening', 'speaking', 'reading', 'speaking')


def locate(lesson, task):
    """Stage and round of an activity, both counted from 0."""
    for stage, item in enumerate(lesson['tasks']):
        for number, each in enumerate(rounds_of(item)):
            if task == each:
                return stage, number
    raise Problem('CONTENT:unknown activity')


def adapt_prompt(course, lesson, task, others, level):
    levels, texts, languages = load_rules()
    stage, _ = locate(lesson, task)
    brief = {**brief_for(course), **lesson_brief(lesson), 'level': level.split('-')[0]}
    data = base_data(f'adapt:{stage+1}', brief, levels[level], languages, mistakes_of(course))
    data.update(lesson=export_part(lesson, 'outline'), words=word_rows(lesson['words']), round=export_round(task, stage))
    if others:
        data['otherRounds'] = [export_round(other, stage) for other in others]
    return compile_prompt(texts, ('common', 'adapt', STAGES[stage]), data)


def accept_adaptation(raw, course, lesson, task, others, level):
    """The new round without followup. Of the warm-up and the workbook only the task text changes."""
    stage, number = locate(lesson, task)
    reply, check = read_json(raw), Check(lesson_brief(lesson), load_rules()[0][level], lesson['words'])
    section = reply.get('round', reply)
    fresh = check.round(section if isinstance(section, dict) else {}, stage, number, 'round')
    for other in others:
        check.distinct(fresh, other, 'round')
    check.finish()
    return fresh if stage > 1 else {**task, **fresh}


def stories_level(course, lesson):
    level = lesson.get('level') or course['level']
    return 'A1-zero' if lesson.get('zeroStart') and level == 'A1' else level


def story_prompt(course, lesson):
    """One more recording for a lesson that was written with fewer of them."""
    levels, texts, languages = load_rules()
    level, have = stories_level(course, lesson), rounds_of(lesson['tasks'][2])
    require(lesson.get('contentVersion') == VERSION and len(have) < levels[level]['listeningRounds'], 'the lesson has all its recordings')
    brief = {**brief_for(course), **lesson_brief(lesson), 'level': level.split('-')[0]}
    data = base_data('story', brief, levels[level], languages, mistakes_of(course))
    data.update(lesson=export_part(lesson, 'outline'), words=word_rows(lesson['words']), number=len(have)+1,
                recordings=[export_round(item, 2) for item in have])
    return compile_prompt(texts, ('common', 'stories', 'listening'), data)


def accept_story(raw, course, lesson):
    have, reply = rounds_of(lesson['tasks'][2]), read_json(raw)
    check = Check(lesson_brief(lesson), load_rules()[0][stories_level(course, lesson)], lesson['words'])
    section = reply.get('round', reply)
    fresh = check.round(section if isinstance(section, dict) else {}, 2, len(have), 'round')
    for other in have:
        check.distinct(fresh, other, 'round')
    check.finish()
    return fresh


def drill_prompt(course, lesson, focus, kinds, known):
    levels, texts, languages = load_rules()
    level = lesson.get('level') or course['level']
    policy = levels['A1-zero' if lesson.get('zeroStart') and level == 'A1' else level]
    data = base_data('drills', {**brief_for(course), 'level': level}, policy, languages, mistakes_of(course))
    plan = pick(lesson.get('plan') or {}, 'grammar', 'lexis', 'rule', 'example')
    data.update(lesson=dict(**pick(lesson, 'title', 'goal'), **plan), words=word_rows(lesson['words']), focus=focus, kinds=kinds, known=known[-60:])
    return compile_prompt(texts, ('common', 'drills'), data)


def accept_drill(raw, lesson, kinds, known):
    """Ten checked exercises. A lesson from before contentVersion 2 names no languages, so these are not checked."""
    check = Check(lesson_brief(lesson), {}, lesson['words'])
    result = check.read_drill(read_json(raw).get('exercises'), kinds, known)
    check.finish()
    return result
