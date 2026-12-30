"""Phrases of the course "From zero" that the app does not have: one request per topic and a strict check of the reply.

The screens and exercises are in web/basics.js. The ready phrases for English and French are in web/lessons/basics-*.json."""
import json
import re

import claude_code
import content_engine as engine
import content_jobs
from providers import Problem
import tutor
import writers

FIXED = ('greet', 'me', 'help')
TOPICS = dict(greet='Greetings and politeness', me='Talking about yourself', help='When you do not understand or need help',
              cafe='Café and food', shop='Shopping and prices', way='Getting around: directions and transport',
              family='Family and friends', time='Time, plans and arrangements', health='Health and emergencies',
              hotel='Hotel and housing', work='Work and study', hobby='Hobbies and free time', weather='Weather and small talk',
              home='Home and daily routine', phone='Telephone and internet')
# As the screens name them, for the document of a programme: Russian and English.
NAMES = dict(greet=('Приветствия и вежливость', 'Greetings and politeness'), me=('О себе', 'About me'),
             help=('Если вы не поняли', 'When you need help'), cafe=('Кафе и еда', 'Café and food'),
             shop=('Покупки и цены', 'Shopping and prices'), way=('Дорога и транспорт', 'Getting around'),
             family=('Семья и друзья', 'Family and friends'), time=('Время и планы', 'Time and plans'),
             health=('Здоровье и срочная помощь', 'Health and emergencies'), hotel=('Гостиница и жильё', 'Hotel and housing'),
             work=('Работа и учёба', 'Work and study'), hobby=('Увлечения и отдых', 'Hobbies and free time'),
             weather=('Погода и короткая беседа', 'Weather and small talk'), home=('Дом и обычный день', 'Home and daily routine'),
             phone=('Телефон и интернет', 'Phone and internet'))
OUTPUT_LIMIT = 16_000
KEPT = 12  # replies kept until the browser has stored them


def size(topic):
    return 8 if topic in FIXED else 16


def prompt(course, topic):
    known = [x['text'] for key, items in course['basics']['sets'].items() if key != topic for x in items]
    data = dict(target=dict(language=course['language'], locale=course['locale']), base=course.get('baseLanguage', 'Russian'),
                topic=TOPICS[topic], count=size(topic), known=known)
    return (engine.DIRECTORY/'basics.txt').read_text(encoding='utf-8')+'\nDATA\n'+json.dumps(data, ensure_ascii=False, indent=1)


def plain(text):
    return re.sub(r'[\W_]+', '', text).casefold()


def accept(course, topic, raw):
    """The phrases of a reply. Unusable parts and hints are left out, everything else has to be complete."""
    items, count = engine.read_json(raw).get('phrases'), size(topic)
    engine.require(isinstance(items, list) and len(items) >= count, f'the reply must hold {count} phrases')
    seen = {plain(x['text']) for key, old in course['basics']['sets'].items() if key != topic for x in old}
    meanings, phrases = set(), []
    for n, item in enumerate(items[:count], 1):
        engine.require(isinstance(item, dict), f'phrase {n} is not complete')
        phrase = {}
        for key, limit in dict(text=90, meaning=160, say=160, cue=160, cueMeaning=200).items():
            value = item.get(key)
            engine.require(isinstance(value, str) and value.strip() and len(value) <= limit, f'phrase {n}: "{key}" is missing or too long')
            phrase[key] = ' '.join(value.split())
        text, meaning = plain(phrase['text']), plain(phrase['meaning'])
        engine.require(text and text not in seen, f'phrase {n} repeats another one: {phrase["text"]}')
        engine.require(meaning not in meanings, f'phrase {n} has the meaning of another one: {phrase["meaning"]}')
        seen.add(text)
        meanings.add(meaning)
        phrases.append(extras(item, phrase))
    return phrases


def extras(item, phrase):
    """The parts, the hint and the learner's own word of a phrase, where they can be used."""
    parts = item.get('parts')
    if (isinstance(parts, list) and 1 <= len(parts) <= 5 and all(isinstance(p, dict) and all(isinstance(p.get(k), str) and 0 < len(p[k].strip()) <= 90
                                                                 for k in ('text', 'say', 'means')) for p in parts)
            and plain(''.join(p['text'] for p in parts)) == plain(phrase['text'])):
        phrase['parts'] = [{k: ' '.join(p[k].split()) for k in ('text', 'say', 'means')} for p in parts]
    tip = item.get('tip')
    if isinstance(tip, str) and 0 < len(tip.strip()) <= 200:
        phrase['tip'] = ' '.join(tip.split())
    own = item.get('own')
    if isinstance(own, str) and own.strip() and own in phrase['text']:
        phrase['own'] = own
    return phrase


def restore(data):
    """The topics and phrases of a programme file, with nothing in them but what the screens know."""
    topics, sets, ident = data['topics'], data['sets'], data.get('id')
    validate(dict(topics=topics, sets=sets, n=0, words={}))
    named = isinstance(ident, str) and re.fullmatch('[a-f0-9-]{32,36}', ident)
    return dict(id=ident if named else '', topics=list(topics), sets={key: [extras(x, {name: ' '.join(x[name].split()) for name in ('text', 'meaning', 'say', 'cue', 'cueMeaning')})
                                                 for x in sets[key]] for key in topics if key in sets})


def validate(data):
    """Cheap shape check of the saved course."""
    try:
        good = (len(data['topics']) == 9 and tuple(data['topics'][:3]) == FIXED and len(set(data['topics'])) == 9 and set(data['topics']) <= set(TOPICS)
                and type(data['n']) is int and set(data['sets']) <= set(TOPICS)
                and all(len(items) == size(key) for key, items in data['sets'].items())
                and all(type(w['step']) is int and 0 <= w['step'] <= 4 and isinstance(w['due'], str) for w in data['words'].values()))
    except (KeyError, TypeError, AttributeError):
        good = False
    if not good:
        raise Problem('FORMAT')
    for items in data['sets'].values():
        for item in items:
            tutor.fields(item, 'text meaning say cue cueMeaning')


def create(app, state, course, topic, writer):
    """Ask the chosen model. The reply is kept here as well, so a closed browser does not lose a paid request."""
    name = '|'.join((course['id'], course['language'], course.get('baseLanguage', 'Russian'), topic, '2'))  # raise the number with the rules
    kept = app.get('basics', {}).get(name)
    if kept:
        try:
            return accept(course, topic, kept)
        except Problem:
            pass  # another topic holds one of its phrases by now
    if writer:
        engine.require(state.get('mode') != 'web', 'this course is made in the browser')
        chosen = writers.chosen(app, writer)
        app.put('writer', writer)
    else:
        chosen = content_jobs.connection(app, state)
        engine.require(chosen['mode'] != 'web', 'this course is made in the browser')
    text = prompt(course, topic)
    if chosen['mode'] == 'plan':
        if not app.plan.status().get('connected'):
            raise Problem('SIGNIN')
        raw, usage = app.plan.complete(text, timeout=content_jobs.TIMEOUT, **({'model': chosen['model']} if writer else {}))
    elif chosen['mode'] == 'claude':
        raw, usage = claude_code.complete(app, text, chosen['model'], timeout=content_jobs.TIMEOUT)
    else:
        key = app.ai.key(app.get('keys', {}), chosen['provider'])
        if not key:
            raise Problem('KEY')
        raw, usage = app.ai.completion(chosen['provider'], chosen['model'], key, text, max_output=OUTPUT_LIMIT, timeout=content_jobs.TIMEOUT)
    app.bill(course['id'], {**usage, 'purpose': 'first phrases', 'section': topic})
    phrases = accept(course, topic, raw)
    with app.lock:
        replies = {**app.get('basics', {}), name: raw}
        app.put('basics', dict(list(replies.items())[-KEPT:]))
    return phrases


def route(app, data):
    state = app.current()[1]
    course = next((c for c in state['courses'] if c['id'] == data['cid']), None)
    topic = data['topic']
    engine.require(course and topic in course.get('basics', {}).get('topics', ()), 'unknown topic')
    if data['act'] == 'prompt':
        return dict(prompt=prompt(course, topic))
    if data['act'] == 'accept':
        return dict(phrases=accept(course, topic, data['text']))
    engine.require(data['act'] == 'create', 'unknown request')
    return dict(phrases=create(app, state, course, topic, data.get('writer')))
