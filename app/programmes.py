"""A programme as a file: a Word workbook to read and print that the app can load again.

It holds the lessons without the learner's answers, conversations and results, the settings the programme was made with and,
while lessons are still to be written, what is needed to write them. The exact data travels inside the document.
The table "Программа обучения.xlsx" in the learner's folder carries the lessons of a course and can be loaded too."""
import base64
import io
import json
import re
import zipfile
from uuid import uuid4

from content_engine import DRILLS, Check, clean, lesson_brief, load_rules, rounds_of
from providers import Problem

FORMAT = 'english-academy-programme'
CONTENT = ('title', 'goal', 'goalEN', 'level', 'zeroStart', 'contentVersion', 'contentRevision', 'contentLanguages', 'curriculum', 'corePerSet',
           'stageMinutes', 'writingWords', 'plan', 'homework', 'words', 'exercises', 'practiceTransfer', 'tasks', 'sources', 'kind', 'unit',
           'sample', 'keepOld', 'programme', 'form', 'route', 'after', 'source')
KINDS = ('course', 'extra', 'practice')
SETTINGS = ('goals', 'prompt', 'strictness')  # of each programme, main.js keeps them the same way
# What it takes to write the remaining lessons. Nothing about the learner's mistakes, requests or connection.
PORTABLE = ('id', 'slots', 'rows', 'parts', 'taught', 'waiting', 'topic', 'length', 'stage', 'published', 'practice', 'dictations', 'practised',
            'planned', 'check_plan', 'review', 'reviewed', 'repairs', 'findings', 'catalogue', 'sources', 'upto', 'created')
LENGTH_NAMES = {'full': ('Полный курс', 'Full course'), 'recap': ('Краткий обзор', 'Level recap'), 'topic': ('Курс по теме', 'Thematic course')}
STEP_NAMES = (('Основа', 'Foundation'), ('Укрепление', 'Strengthening'), ('Расширение', 'Expansion'))
BUILT_IN = {'ready': ('Готовые уроки', 'Ready-made lessons'), 'start': ('Первые шаги', 'First steps')}  # they come with the app
IDENT = re.compile('[a-f0-9-]{32,36}')
LIMIT = 40_000_000
BOOK, BOOK_LINKS, TYPES = 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', '[Content_Types].xml'
INSIDE = re.compile(rb'english-academy-programme:([A-Za-z0-9+/=\s]+)')
STAGES = (('Разминка', 'Warm-up'), ('Грамматика', 'Grammar'), ('Аудирование', 'Listening'), ('Ролевая игра', 'Role play'),
          ('Чтение и письмо', 'Read & write'), ('Контроль', 'Challenge'))


def steps_of(lesson):
    """The steps on paper with their numbers. The four steps of a dictation exist only on the screen."""
    if lesson.get('form') in DRILLS:
        return []
    return [(at, task) for at, task in enumerate(lesson['tasks']) if at in lesson.get('route', range(6))]


def content(lesson):
    return {key: lesson[key] for key in CONTENT if key in lesson}


def key_of(lesson):
    """The programme a numbered lesson belongs to, as courseKey in main.js."""
    return (lesson.get('programme') or {}).get('id') or ('ready' if lesson.get('unit') else 'start' if lesson.get('zeroStart') else 'own')


def groups(course, built_in=False):
    """The programmes of a course: key and the ids of their lessons. The lessons that come with the app get no file by themselves,
    they are in it (built_in) when the learner asks for a copy."""
    found = {}
    for lesson in course['lessons']:
        if lesson['kind'] == 'course' and (built_in or key_of(lesson) not in BUILT_IN):
            found.setdefault(key_of(lesson), set()).add(lesson['id'])
    owner = {ident: key for key, idents in found.items() for ident in idents}
    for lesson in course['lessons']:  # short lessons stay with the lesson they follow
        if lesson['kind'] == 'practice' and lesson.get('after') in owner:
            found[owner[lesson['after']]].add(lesson['id'])
    return found


def level_of(course, lessons, job=None):
    """The level belongs to the programme. A single lesson may have been adapted, so older programmes go by most lessons."""
    if job:
        return job['brief']['level']
    for lesson in lessons:
        if (lesson.get('programme') or {}).get('level'):
            return lesson['programme']['level']
    found = [lesson.get('level') or course['level'] for lesson in lessons if lesson['kind'] == 'course']
    return max(found, key=found.count) if found else course['level']


def settings_of(course, key):
    """The open programme has its settings in the course itself, the others wait in course['kept']."""
    kept = (course.get('kept') or {}).get(key)
    source = kept if kept and course.get('of') != key else course
    return {name: source[name] for name in SETTINGS if name in source}


def portable(job):
    return {**{key: job[key] for key in PORTABLE if key in job}, 'level': job['brief']['level']}


def pack(course, idents, key='', job=None):
    """The data of a file. key names the programme: its level, settings and, while it is being written, its draft (job) travel too."""
    lessons = [dict(id=lesson['id'], **content(lesson)) for lesson in course['lessons'] if lesson['kind'] in KINDS and lesson['id'] in idents]
    if not lessons and not job:
        raise Problem('PROGRAMME')
    data = dict(format=FORMAT, version=1, language=course['language'], locale=course['locale'], level=course['level'],
                baseLanguage=course.get('baseLanguage') or 'Russian', lessons=lessons)
    if key:
        first = next((lesson['programme'] for lesson in lessons if lesson.get('programme')), job or {})
        data.update(level=level_of(course, lessons, job), settings=settings_of(course, key),
                    programme=dict(id=key, **{name: first[name] for name in ('length', 'topic', 'stage', 'created', 'origin') if first.get(name)}))
        if job:
            data['draft'] = portable(job)
    return data


def zero_id(course):
    """What names the file of From zero. It travels with the file, so that another computer writes to the same one."""
    return course['basics'].get('id') or course['id']


def pack_basics(course):
    """The course From zero as a file: its topics and phrases, without what the learner has done."""
    own = course.get('basics')
    if not own:
        raise Problem('PROGRAMME')
    return dict(format=FORMAT, version=1, language=course['language'], locale=course['locale'], level='A1',
                baseLanguage=course.get('baseLanguage') or 'Russian', lessons=[],
                basics=dict(id=zero_id(course), topics=own['topics'], sets={key: own['sets'][key] for key in own['topics'] if key in own['sets']}))


def title(data, russian=True):
    """A short name for people: language, level and kind of the programme."""
    if 'basics' in data:
        return f"{data['language']} · {'С нуля' if russian else 'From zero'}"
    own = data.get('programme') or {}
    kind = own.get('length')
    name = clean(own.get('topic'))[:40] if kind == 'topic' else ''
    name = name or (BUILT_IN.get(own.get('id')) or LENGTH_NAMES.get(kind, ('Программа', 'Programme')))[0 if russian else 1]
    step = own.get('stage')
    if step in (2, 3):
        name += ' · ' + STEP_NAMES[step-1][0 if russian else 1]
    return f"{data['language']} {data['level']} · {name}"


def summary(text):
    """What a list of files needs to know about one of them. None for anything that is no programme."""
    try:
        data = json.loads(text.lstrip('\ufeff'))
        if data['format'] != FORMAT:
            return None
        own, draft = data.get('programme') or {}, data.get('draft') or {}
        lessons = [lesson for lesson in data['lessons'] if lesson['kind'] == 'course']
        zero = data.get('basics')  # From zero has no lessons, the list counts its topics with phrases
        extra = dict(level='zero', topics=[clean(key)[:20] for key in zero['sets']][:20]) if zero else dict(level=clean(data['level'])[:10])
        return dict(extra, language=clean(data['language'])[:80], baseLanguage=clean(data['baseLanguage'])[:80],
                    id=clean(own.get('id'))[:36], length=clean(own.get('length'))[:10], topic=clean(own.get('topic'))[:200],
                    stage=own.get('stage') if own.get('stage') in (1, 2, 3) else 0, created=clean(own.get('created'))[:40],
                    lessons=[str(lesson['id'])[:36] for lesson in lessons], total=max(len(lessons), len(draft.get('slots') or ())))
    except (KeyError, TypeError, AttributeError, ValueError, RecursionError):
        return None


def read_file(raw):
    """The programme inside a Word or Excel file. Office gives the part another name when it saves the document, so every part is looked at.
    Files made before the Word format are plain JSON."""
    if not raw.startswith(b'PK'):
        return raw.decode('utf-8-sig', 'replace')
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as doc:
            for part in doc.infolist():
                if part.filename.startswith('customXml/') and part.file_size <= LIMIT:
                    found = INSIDE.search(doc.read(part))
                    if found:
                        return base64.b64decode(found[1]).decode('utf-8')
            table = BOOK in doc.namelist()
    except (zipfile.BadZipFile, ValueError, OSError, RuntimeError, NotImplementedError) as exc:
        raise Problem('PROGRAMME') from exc
    raise Problem('PROGRAMME_TABLE' if table else 'PROGRAMME')


def part_inside(data):
    return (b'<?xml version="1.0" encoding="UTF-8"?><academy xmlns="urn:english-academy">english-academy-programme:' +
            base64.b64encode(json.dumps(data, ensure_ascii=False).encode()) + b'</academy>')


class Table:
    """An Excel workbook that carries the programme. openpyxl cannot add such a part, so it goes into the finished file."""
    def __init__(self, book, data):
        self.book, self.data = book, data

    def save(self, stream):
        plain, office_ns = io.BytesIO(), 'http://schemas.openxmlformats.org/officeDocument/2006'
        self.book.save(plain)
        extra = {
            BOOK_LINKS: (b'</Relationships>', f'<Relationship Id="rIdAcademy" Type="{office_ns}/relationships/customXml" Target="/customXml/item1.xml"/>'),
            TYPES: (b'</Types>', '<Override PartName="/customXml/itemProps1.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/>')}
        with zipfile.ZipFile(plain) as old, zipfile.ZipFile(stream, 'w', zipfile.ZIP_DEFLATED) as new:
            for part in old.infolist():
                body = old.read(part)
                if part.filename in extra:
                    end, line = extra[part.filename]
                    if body.count(end) != 1:
                        raise ValueError(part.filename)
                    body = body.replace(end, line.encode() + end)
                new.writestr(part.filename, body)
            new.writestr('customXml/item1.xml', part_inside(self.data))
            new.writestr('customXml/itemProps1.xml', '<?xml version="1.0" encoding="UTF-8" standalone="no"?><ds:datastoreItem '
                         f'ds:itemID="{{{str(uuid4()).upper()}}}" xmlns:ds="{office_ns}/customXml"><ds:schemaRefs/></ds:datastoreItem>')
            new.writestr('customXml/_rels/item1.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                         '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" '
                         f'Type="{office_ns}/relationships/customXmlProps" Target="itemProps1.xml"/></Relationships>')


def word_file(data, ui='en', name=''):
    """The workbook: contents, lessons, then the answers and the texts of the recordings."""
    from docx.opc.constants import RELATIONSHIP_TYPE as RT
    from docx.opc.packuri import PackURI
    from docx.opc.part import Part
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from docx.shared import Cm, Pt, RGBColor
    import office

    def t(ru, en):
        return ru if ui == 'ru' else en

    def own(item, key):  # in English for the English interface, otherwise in the explanation language
        return item.get(key + 'EN') if ui != 'ru' and item.get(key + 'EN') else item.get(key) or ''

    zero = data.get('basics')
    level = t('С нуля', 'From zero') if zero else data['level']
    doc = office.document(name or f"{data['language']} · {level}", dict(name=level, language=data['language']))
    doc.styles['Normal'].font.size = Pt(11)
    doc.styles['Heading 3'].font.color.rgb = RGBColor.from_string('23665A')
    doc.styles['Normal'].paragraph_format.space_after = Pt(6)

    def text(value, style=None, bold=False, italic=False, keep=False):
        line = doc.add_paragraph(style=style)
        run = line.add_run(office.safe(value).strip())
        run.bold, run.italic, line.paragraph_format.keep_with_next = bold, italic, keep
        return line

    def table(head, rows, widths):
        grid = doc.add_table(rows=0, cols=len(head), style='Table Grid')
        grid.autofit = False
        for n, row in enumerate([head, *rows]):
            line = grid.add_row()
            for mark in ('cantSplit', 'tblHeader')[:1 if n else 2]:  # rows stay whole, the heading repeats on the next page
                line._tr.get_or_add_trPr().append(OxmlElement('w:' + mark))
            for at, (cell, value, width) in enumerate(zip(line.cells, row, widths)):
                if not n:
                    shade = OxmlElement('w:shd')
                    for field, setting in (('val', 'clear'), ('color', 'auto'), ('fill', 'DCEBE5')):
                        shade.set(qn('w:' + field), setting)
                    cell._tc.get_or_add_tcPr().append(shade)
                cell.width = Cm(width)
                cell.paragraphs[0].paragraph_format.space_after = Pt(2)
                run = cell.paragraphs[0].add_run(office.safe(value).replace('**', ''))
                run.font.size, run.bold = Pt(10), not n or not at
        doc.add_paragraph().paragraph_format.space_after = Pt(0)

    def questions(items):
        for n, item in enumerate(items, 1):
            text(f"{n}. {item['prompt']}", keep=bool(item.get('options')))
            if item.get('options'):
                options = [f'{chr(97+k)}) {option}' for k, option in enumerate(item['options'])]
                text(('     ' if sum(map(len, options)) < 80 else '\n').join(options)).paragraph_format.left_indent = Cm(.7)

    def key(title, items):
        if items:
            line = text(title + '.', bold=True)
            line.add_run(office.safe('   ' + '   '.join(f"{n}. {' / '.join(item['answers'][:3])}" for n, item in enumerate(items, 1)))).bold = False

    def writing(task, criteria=()):
        text(task)
        for point in criteria:
            text(point, 'List Bullet')

    how_to_load = t('Чтобы заниматься по этой программе в English Academy на другом компьютере, откройте выбор программы и нажмите «Добавить файл».',
                    'To study this programme in English Academy on another computer, open the programme chooser and choose Add file.')

    def finished():
        part = Part(PackURI('/customXml/academy.xml'), 'application/xml', part_inside(data), doc.part.package)
        doc.part.relate_to(part, RT.CUSTOM_XML)
        stream = io.BytesIO()
        doc.save(stream)
        return stream.getvalue()

    if zero:
        import basics
        text(t('Курс с нуля: 50 коротких устных занятий. Упражнения приложение строит из этих фраз само. Пройденное и результаты в файл не входят.',
               'The course From zero: 50 short spoken sessions. The app builds the exercises from these phrases itself. What you have done is not in the file.'))
        text(how_to_load)
        table([t('Настройка', 'Setting'), t('Значение', 'Value')],
              [[t('Язык и уровень', 'Language and level'), f"{data['language']} · {level}"],
               [t('Язык объяснений', 'Language of explanations'), data['baseLanguage']]], [5, 11.6])
        for topic in zero['topics']:
            doc.add_heading(t(*basics.NAMES[topic]), 1)
            phrases = zero['sets'].get(topic)
            if phrases:
                table([t('Фраза', 'Phrase'), t('Как звучит', 'How it sounds'), t('Значение', 'Meaning')],
                      [[x['text'], x['say'], x['meaning']] for x in phrases], [6, 5.3, 5.3])
            else:
                text(t('Фразы для этой темы ещё не составлены. Их составит ИИ в приложении.',
                       'This topic has no phrases yet. AI writes them in the app.'), italic=True)
        return finished()

    lessons = data['lessons']
    draft, settings = data.get('draft') or {}, data.get('settings') or {}
    written = {lesson['id'] for lesson in lessons}
    waiting = [row['title'] for slot, row in zip(draft.get('slots') or (), draft.get('rows') or ()) if slot['id'] not in written]
    text(t(f'Уроков: {len(lessons)}. Ответы и тексты записей — в конце документа.',
           f'Lessons: {len(lessons)}. The answers and the texts of the recordings are at the end.'))
    text(how_to_load)
    if settings:
        doc.add_heading(t('Настройки программы', 'Programme settings'), 2)
        table([t('Настройка', 'Setting'), t('Значение', 'Value')],
              [[t('Язык и уровень', 'Language and level'), f"{data['language']} · {data['level']}"],
               [t('Язык объяснений', 'Language of explanations'), data['baseLanguage']],
               [t('Цели', 'Goals'), settings.get('goals', '')],
               [t('Инструкции преподавателю', 'Tutor prompt'), settings.get('prompt', '')],
               [t('Строгость исправлений', 'Correction level'), f"{settings.get('strictness', 3)} {t('из', 'of')} 5"]], [5, 11.6])
    if waiting:
        doc.add_heading(t('Уроки, которые ещё не созданы', 'Lessons still to be written'), 2)
        for name in waiting:
            text(name, 'List Bullet')
    table(['№', t('Урок', 'Lesson'), t('Грамматика', 'Grammar'), t('Лексика', 'Vocabulary')],
          [[n, l['title'], own(l.get('plan') or {}, 'grammar'), own(l.get('plan') or {}, 'lexis')] for n, l in enumerate(lessons, 1)], [1, 5, 5.3, 5.3])
    for number, lesson in enumerate(lessons, 1):
        doc.add_heading(office.safe(f"{number}. {lesson['title']}"), 1).paragraph_format.page_break_before = True
        text(own(lesson, 'goal'), italic=True)
        plan = lesson.get('plan') or {}
        if lesson.get('words'):
            doc.add_heading(t('Слова урока', 'Words'), 2)
            table([t('Слово', 'Word'), t('Значение', 'Meaning'), t('Пример', 'Example')],
                  [[w['term'], '\n'.join(filter(None, (w['meaning'], w.get('nuance')))), w.get('example', '')] for w in lesson['words']], [4.3, 5.8, 6.5])
        for at, task in steps_of(lesson):
            doc.add_heading(t(*STAGES[at]), 2)
            if at == 1 and plan:
                text(own(plan, 'grammar'), bold=True, keep=True)
                text(own(plan, 'rule'))
                text(plan.get('example', ''), italic=True)
                chart = (plan.get('visual') or {}).get('table')
                if chart:
                    table(chart['head'], chart['rows'], [16.6/len(chart['head'])]*len(chart['head']))
                questions(lesson.get('exercises') or [])
                if lesson.get('practiceTransfer'):
                    writing(lesson['practiceTransfer']['prompt'], lesson['practiceTransfer'].get('criteria') or ())
            for turn, part in enumerate(rounds_of(task)):
                if turn:
                    doc.add_heading(f"{t('Задание', 'Task')} {turn+1}", 3)
                text(part['ask'], bold=True)
                for step in part.get('steps') or ():
                    text(step, 'List Bullet')
                if part.get('audio'):
                    text(t('Запись звучит в приложении. Её текст — в конце документа.', 'The recording plays in the app. Its text is at the end.'), italic=True)
                questions(part.get('lexical') or [])
                questions((part.get('listening') or {}).get('questions') or [])
                reading = part.get('reading')
                if reading:
                    doc.add_heading(office.safe(reading['title']), 3)
                    for paragraph in reading['paragraphs']:
                        text(paragraph)
                    questions(reading['questions'])
                    size = reading['writing'].get('words') or lesson.get('writingWords')
                    writing(reading['writing']['prompt'] + (f" ({size[0]}–{size[1]} {t('слов', 'words')})" if size else ''), reading['writing']['criteria'])
        if lesson.get('homework'):
            doc.add_heading(t('Домашнее задание', 'Homework'), 2)
            text(lesson['homework'])
    doc.add_heading(t('Ответы и тексты записей', 'Answers and texts of the recordings'), 1).paragraph_format.page_break_before = True
    for number, lesson in enumerate(lessons, 1):
        doc.add_heading(office.safe(f"{number}. {lesson['title']}"), 2)
        for at, task in steps_of(lesson):
            if at == 1:
                key(t(*STAGES[1]), lesson.get('exercises'))
            for turn, part in enumerate(rounds_of(task), 1):
                title = t(*STAGES[at]) + (f' {turn}' if task.get('followup') else '')
                key(title, part.get('lexical'))
                key(title, (part.get('listening') or {}).get('questions'))
                key(title, (part.get('reading') or {}).get('questions'))
                if part.get('audio'):
                    text(f"{title} · {t('текст записи', 'text of the recording')}", bold=True, keep=True)
                    text(part['audio'])
    return finished()


def unpack(text, course, validate, used=None):
    """The lessons of a file, its settings and its draft. used: the ids taken on this computer. A programme keeps its ids, so that
    a newer file of it adds only what is missing. If one is taken, or without used, every id is new and the copy stands on its own."""
    try:
        data = json.loads(text.lstrip('\ufeff'))
        lessons, draft = data['lessons'], data.get('draft')
        if data.get('basics') and data['format'] == FORMAT and data['version'] == 1:
            import basics
            return dict(language=clean(data['language'])[:80], locale=clean(data['locale'])[:40], level='A1', baseLanguage=clean(data['baseLanguage'])[:80],
                        lessons=[], settings={}, draft=None, source=dict(programme='', lessons=[]), basics=basics.restore(data['basics']))
        if data['format'] != FORMAT or data['version'] != 1 or not isinstance(lessons, list) or not (0 if draft else 1) <= len(lessons) <= 200:
            raise Problem('PROGRAMME')
        idents = [lesson['id'] for lesson in lessons]
        slots = [slot['id'] for slot in draft['slots']] if draft else []
        programmes = [lesson['programme']['id'] for lesson in lessons if lesson.get('programme')] + ([draft['id']] if draft else [])
        owned = [*idents, *slots, *programmes]
        if len(set(idents)) != len(idents) or not all(isinstance(ident, str) and IDENT.fullmatch(ident) for ident in owned):
            raise Problem('PROGRAMME')
        fresh = {ident: str(uuid4()) for ident in owned} if used is None or used.intersection(owned) else {}
        # Lessons, their words and the draft refer to each other by these ids.
        renamed = lambda value: json.loads(re.sub(IDENT, lambda found: fresh.get(found[0], found[0]), json.dumps(value, ensure_ascii=False)))
        source = dict(programme=programmes[0] if programmes else '', lessons=idents)
        lessons, draft = renamed(lessons), renamed(draft) if draft else None
        if fresh:
            was = {new: old for old, new in fresh.items()}
            for lesson in lessons:
                if lesson.get('programme'):
                    lesson['programme'].setdefault('origin', was[lesson['programme']['id']])
        rules, result = load_rules()[0], []
        for lesson in lessons:
            if lesson['kind'] not in KINDS:
                raise Problem('PROGRAMME')
            drop_damaged_chart(lesson, rules)
            result.append({**content(lesson), 'id': lesson['id'], 'index': 0, 'seconds': 0, 'done': False, 'chat': [],
                           'question': lesson['tasks'][0]['ask'], 'draft': '', 'hint': False})
        validate({**course, 'lessons': result})
        given, settings = data.get('settings') or {}, {}
        for name in ('goals', 'prompt'):
            if isinstance(given.get(name), str):
                settings[name] = clean(given[name])[:5000]
        if given.get('strictness') in (1, 2, 3, 4, 5):
            settings['strictness'] = int(given['strictness'])
        return dict(language=clean(data['language'])[:80], locale=clean(data['locale'])[:40], level=clean(data['level'])[:10],
                    baseLanguage=clean(data['baseLanguage'])[:80], lessons=result, settings=settings, draft=draft, source=source)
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
