"""A programme as a file: the lessons without the learner's answers, conversations and results."""
import json
import re
from uuid import uuid4

from content_engine import Check, clean, lesson_brief, load_rules
from providers import Problem

FORMAT = 'english-academy-programme'
CONTENT = ('title', 'goal', 'goalEN', 'level', 'zeroStart', 'contentVersion', 'contentRevision', 'contentLanguages', 'curriculum', 'corePerSet',
           'stageMinutes', 'writingWords', 'plan', 'homework', 'words', 'exercises', 'practiceTransfer', 'tasks', 'sources', 'kind', 'unit',
           'sample', 'keepOld', 'programme')
IDENT = re.compile('[a-f0-9-]{32,36}')


def content(lesson):
    return {key: lesson[key] for key in CONTENT if key in lesson}


def pack(course, idents):
    lessons = [dict(id=lesson['id'], **content(lesson)) for lesson in course['lessons'] if lesson['kind'] in ('course', 'extra') and lesson['id'] in idents]
    if not lessons:
        raise Problem('PROGRAMME')
    return dict(format=FORMAT, version=1, language=course['language'], locale=course['locale'], level=course['level'],
                baseLanguage=course.get('baseLanguage') or 'Russian', lessons=lessons)


def unpack(text, course, validate):
    """New lessons for the course. Every lesson gets a new id, so a programme may be loaded twice or next to its original."""
    try:
        data = json.loads(text.lstrip('\ufeff'))
        lessons = data['lessons']
        if data['format'] != FORMAT or data['version'] != 1 or not isinstance(lessons, list) or not 0 < len(lessons) <= 200:
            raise Problem('PROGRAMME')
        idents = [lesson['id'] for lesson in lessons]
        if len(set(idents)) != len(idents) or not all(isinstance(ident, str) and IDENT.fullmatch(ident) for ident in idents):
            raise Problem('PROGRAMME')
        fresh = {ident: str(uuid4()) for ident in idents}
        # Lessons and their words refer to each other by these ids.
        lessons = json.loads(re.sub(IDENT, lambda found: fresh.get(found[0], found[0]), json.dumps(lessons, ensure_ascii=False)))
        rules, result = load_rules()[0], []
        for lesson in lessons:
            if lesson['kind'] not in ('course', 'extra'):
                raise Problem('PROGRAMME')
            drop_damaged_chart(lesson, rules)
            result.append({**content(lesson), 'id': lesson['id'], 'index': 0, 'seconds': 0, 'done': False, 'chat': [],
                           'question': lesson['tasks'][0]['ask'], 'draft': '', 'hint': False})
        validate({**course, 'lessons': result})
        return dict(language=clean(data['language'])[:80], locale=clean(data['locale'])[:40], level=clean(data['level'])[:10],
                    baseLanguage=clean(data['baseLanguage'])[:80], lessons=result)
    except (Problem, KeyError, TypeError, AttributeError, ValueError, IndexError, RecursionError) as exc:
        raise Problem('PROGRAMME') from exc


def drop_damaged_chart(lesson, rules):
    """A damaged chart is left out: the text explanation is still there."""
    plan = lesson.get('plan')
    if lesson.get('contentVersion') != 2 or not plan or 'visual' not in plan:
        return
    check = Check(lesson_brief(lesson), rules['A1-zero' if lesson.get('zeroStart') else lesson['level']])
    check.visual(plan['visual'])
    if check.faults:
        del plan['visual']
