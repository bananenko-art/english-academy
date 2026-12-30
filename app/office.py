"""The only user-facing files are ordinary Excel and Word documents."""
from datetime import date
import io, json, os, re, tempfile, time, math, hashlib, zipfile, plistlib
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.chart import BarChart, Reference
from openpyxl.utils import get_column_letter
from docx import Document
from docx.shared import Pt, RGBColor, Cm
from docx.opc.part import Part
from docx.opc.packuri import PackURI
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from providers import Problem
import content_engine, programmes, tutor
from welcome import VOICES, voice_style

def safe(x):
    return re.sub(r'[\x00-\x08\x0b-\x1f\ufffe\uffff]','',str(x))

def label(x):
    return re.sub(r'[<>:"/\\|?*]','_',safe(x)).strip(' .')[:42] or 'Курс'

def native_path(path):
    path=Path(path).absolute()
    value=str(path)
    if os.name!='nt' or value.startswith('\\\\?\\'):return path
    if value.startswith('\\\\'):return Path('\\\\?\\UNC\\'+value[2:])
    return Path('\\\\?\\'+value)

# Files and folders in Russian and in English.
NAMES=(('Отчёты','Reports'),('Разговорный тренажёр','Conversation practice'),('Уроки','Lessons'),
       ('Разговорный тренажёр/Журнал.xlsx','Conversation practice/Journal.xlsx'),('Вопросы учителю.docx','Questions to the tutor.docx'),
       ('Программа обучения.xlsx','Study programme.xlsx'),('Мой словарь.xlsx','My vocabulary.xlsx'),('Мои ошибки.xlsx','My mistakes.xlsx'),
       ('Мой прогресс.xlsx','My progress.xlsx'),('Профиль ученика.docx','Learner profile.docx'))
PROGRAMME_FOLDERS=('Программы','Programmes')  # in the folder of the app, one file for each programme
SKILLS={'Разговор':'Conversation','Грамматика':'Grammar','Аудирование':'Listening','Устная речь':'Speaking','Чтение и письмо':'Reading and writing','Контроль':'Challenge'}

def in_russian(c,ui):
    """The files are in English when neither the interface nor the explanations are in Russian."""
    return ui!='en' or (c.get('baseLanguage') or 'Russian')=='Russian'

def output(root,c,ui='ru'):
    base=Path(root).resolve()
    folder=base/'English Academy'/(('Ученик ' if in_russian(c,ui) else 'Learner ')+label(c['name']))/(label(c['language'])+' · '+c['id'][:8])
    if not native_path(folder).resolve().is_relative_to(native_path(base).resolve()): raise Problem('FOLDER')
    return folder

def rename(root,c,ui):
    """After a change of language the files take their new names, so nothing is there twice. Existing files are never replaced."""
    russian=in_russian(c,ui)
    new=native_path(output(root,c,ui))
    old=native_path(output(root,{**c,'baseLanguage':'English' if russian else 'Russian'},'en'))
    if old.is_dir() and not new.exists():
        new.parent.mkdir(parents=True,exist_ok=True)
        patiently(lambda:old.rename(new))
        try: old.parent.rmdir()  # only when no other course is left in it
        except OSError: pass
    if not new.is_dir(): return
    for pair in NAMES:
        before,after=pair[::1 if not russian else -1]
        # The folder of the journal has its new name already.
        source=new/after.split('/')[0]/before.split('/')[1] if '/' in before else new/before
        if source.exists() and not (new/after).exists(): patiently(lambda:source.rename(new/after))

def programme_folder(root,russian):
    """The folder with a file for each programme, shared by all courses. It takes its new name after a change of language."""
    base=Path(root).resolve()/'English Academy'
    new,old=(base/name for name in PROGRAMME_FOLDERS[::1 if russian else -1])
    if native_path(old).is_dir() and not native_path(new).exists(): patiently(lambda:native_path(old).rename(native_path(new)))
    return new

def amount(data):
    """How much of a programme there is: its numbered lessons, or the topics of From zero that have phrases."""
    return len(data['basics']['sets']) if 'basics' in data else sum(l['kind']=='course' for l in data['lessons'])

def fuller(path,lessons):
    """A file with more lessons (or topics) than this computer has, brought in from another one. It is not replaced."""
    try:
        with open(native_path(path),'rb') as f: found=programmes.summary(programmes.read_file(f.read(programmes.LIMIT)))
        return bool(found) and len(found.get('topics',found['lessons']))>lessons
    except (OSError,Problem,ValueError): return False

class Ready:
    """A document that is finished already."""
    def __init__(self,data): self.data=data
    def save(self,stream): stream.write(self.data)

def tag_of(c,key):
    """What tells the files of programmes with the same name apart."""
    if key=='zero': return f"{programmes.zero_id(c)[:8]}-zero"
    if key in programmes.BUILT_IN: return f"{c['id'][:8]}-{key}"
    return (c['id'] if key=='own' else key)[:8]

def programme_name(data,c,key,russian):
    return f"{label(programmes.title(data,russian))} · {tag_of(c,key)}.docx"

def programme_copy(home,c,key,members,job,ui):
    """One programme as a document in a folder of the learner's choice, to take it elsewhere. Returns where it is."""
    russian=in_russian(c,ui)
    data=programmes.pack_basics(c) if key=='zero' else programmes.pack(c,members,key,job)
    path=Path(home)/programme_name(data,c,key,russian)
    count,stem,n=amount(data),path.stem,1
    while fuller(path,count):  # a copy with more lessons stays
        n+=1
        path=path.with_name(f'{stem} ({n}).docx')
    write(path,Ready(programmes.word_file(data,'ru' if russian else 'en',programmes.title(data,russian))))
    return path

def patiently(action):
    """Dropbox, OneDrive and virus scanners hold a fresh file for a moment. Only a file that stays locked is a problem."""
    for pause in (.1,.3,.6,1,0):
        try: return action()
        except PermissionError:
            if not pause: raise
            time.sleep(pause)

def write(path,doc):
    path=native_path(path)
    path.parent.mkdir(parents=True,exist_ok=True)
    stream=io.BytesIO()
    doc.save(stream)
    def known():
        if path.exists():
            with open(path,'rb') as f:
                if not zipfile.is_zipfile(f): raise Problem('OFFICE')
    patiently(known)
    with tempfile.NamedTemporaryFile(dir=path.parent,suffix=path.suffix,delete=False) as f:
        f.write(stream.getvalue())
    try:
        patiently(lambda:os.replace(f.name,path))
    finally:
        try: Path(f.name).unlink(missing_ok=True)
        except OSError: pass

def sheet(book,title,headers,widths,rows):
    ws=book.create_sheet(title)
    ws.sheet_view.showGridLines=False
    ws.freeze_panes='B2'
    for i,w in enumerate(widths,1): ws.column_dimensions[get_column_letter(i)].width=w
    for y,row in enumerate([headers]+rows,1):
        lines=1
        for x,val in enumerate(row,1):
            cell=ws.cell(y,x)
            if isinstance(val,str):
                cell.value=safe(val)[:32000]
                cell.data_type='s'
                lines=max(lines,sum(math.ceil(len(line)*1.19/(widths[x-1]-2)) for line in val.splitlines()))
            else: cell.value=val
            cell.font=Font(name='Calibri',size=11,bold=y==1,color='FFFFFF' if y==1 else '193D38')
            cell.fill=PatternFill('solid',fgColor='126353' if y==1 else ('EDF6F2' if y%2==0 else 'FAFBF7'))
            cell.alignment=Alignment(wrap_text=True,vertical='center',horizontal='right' if isinstance(val,(float,int)) else 'left',indent=1)
        ws.row_dimensions[y].height=min(400,12+lines*17)
    if rows: ws.auto_filter.ref=ws.dimensions
    return ws

def workbook():
    b=Workbook()
    b.remove(b.active)
    return b

def document(title,c):
    doc=Document()
    section=doc.sections[0]
    section.left_margin=section.right_margin=Cm(2.15)
    for style,size,color in [('Title',23,'124B43'),('Heading 1',16,'126353'),('Heading 2',13,'23665A'),('Normal',12,'233D37')]:
        f=doc.styles[style].font
        f.name='Calibri'
        f.size=Pt(size)
        f.color.rgb=RGBColor.from_string(color)
    section.header.paragraphs[0].text='ENGLISH ACADEMY     /     '+safe(c['name'])+'     /     '+safe(c['language'])
    doc.add_heading(safe(title),0)
    return doc

def failure(files,locked):
    """Which documents are missing, and whether another program holds them."""
    problem=Problem('OFFICE')
    problem.files,problem.locked=files,locked
    return problem

def course_status(l,t):
    return t('Завершён','Complete') if l['done'] else t('В процессе','In progress') if l.get('started') else t('В плане','Planned')

def questions_document(c,t):
    doc=document(t('Вопросы учителю','Questions to the tutor'),c)
    for entry in reversed(c['consultations']):
        title=(t('Тестовый урок · ','Demo lesson · ') if entry.get('demo') else '')+entry['title']
        doc.add_heading(safe(title),1)
        labels=[entry['when'],entry['stage'],entry.get('focus','')]
        p=doc.add_paragraph(safe('   ·   '.join(x for x in labels if x)))
        p.paragraph_format.keep_with_next=True
        if entry.get('prompt'):
            p=doc.add_paragraph()
            p.add_run(t('Задание','Task')+'    ').bold=True
            p.add_run(safe(entry['prompt'])).italic=True
            p.paragraph_format.keep_with_next=True
        for i,m in enumerate(entry['turns']):
            student=m['role']=='me'
            p=doc.add_paragraph()
            p.paragraph_format.keep_with_next=student and i<len(entry['turns'])-1
            r=p.add_run((t('Вопрос','Question') if student else t('Ответ','Answer'))+'    ')
            r.bold=True
            r.font.color.rgb=RGBColor.from_string('80501E' if student else '126353')
            p.add_run(safe(m['text']).strip())
    return doc

def trainer_style(l,t):
    style=voice_style(l)
    return ', '.join(VOICES[key][style[key]][t('ru','en')] for key in ('persona','accent','pace'))

def trainer_document(c,l,t):
    doc=document(l['title'],c)
    doc.add_paragraph(safe(l['when'])+' · '+course_status(l,t)+f" · {l['seconds']//60}:{l['seconds']%60:02d} · {t('Ответов','Answers')} {l['turns']} {t('из','of')} 3")
    doc.add_paragraph(t('Собеседник','Partner')+' — '+trainer_style(l,t))
    doc.add_paragraph(safe(l['goal']))
    doc.add_heading(t('Полезная лексика','Useful vocabulary'),1)
    for w in l['words']: doc.add_paragraph(safe(w['term'])+' — '+safe(w['meaning']))
    doc.add_heading(t('Разговор','Conversation'),1)
    for m in l['chat']:
        row=doc.add_paragraph()
        row.add_run(safe(c['name'] if m['role']=='me' else m.get('speaker',t('Преподаватель','Tutor')))+'. ').bold=True
        row.add_run(safe(m['text']))
    if l.get('summary'):
        doc.add_heading(t('Разбор','Review'),1)
        doc.add_paragraph(safe(l['summary']))
        for e in l.get('corrections',[]):
            doc.add_paragraph(safe(e['original'])+' → '+safe(e['better'])+'\n'+safe(e['why']))
    return doc

def export(root,c,usage,cache,ui='ru',drafts=None,shared=None):
    """drafts: the programmes of this course that are still being written, by their id.
    shared: whether the folder of the programmes has its Russian name. Without it this course decides."""
    russian=in_russian(c,ui)
    def t(ru,en): return ru if russian else en
    def own(item,key): return (item.get(key+'EN') if not russian else '') or item.get(key,'')
    names={ru:t(ru,en) for ru,en in NAMES}
    errs,locked=[],[]
    try: rename(root,c,ui)
    except OSError as exc: raise failure([output(root,c,ui).name],isinstance(exc,PermissionError)) from exc
    folder=output(root,c,ui)
    def save(name,values,builder):
        path=folder/name
        if not native_path(path).resolve().is_relative_to(native_path(root).resolve()): raise Problem('FOLDER')
        digest=hashlib.sha256(repr(values).encode()).digest()
        if cache.get(path)==digest and native_path(path).exists(): return
        try:
            write(path,builder())
            cache[path]=digest
        except Exception as exc:  # one document must not hold up the others
            busy=isinstance(exc,PermissionError)
            errs.append(path.name if busy else f'{path.name} ({type(exc).__name__})')
            locked.append(busy)
    def table(name,tab,cols,widths,rows,inside=None):
        def build():
            b=workbook()
            sheet(b,tab,cols,widths,rows)
            return programmes.Table(b,inside) if inside else b
        save(names[name+'.xlsx'],(rows,inside) if inside else rows,build)
    lessons=[l for l in c['lessons'] if l['kind']!='trainer']
    sessions=[l for l in c['lessons'] if l['kind']=='trainer']
    if sessions:
        table('Разговорный тренажёр/Журнал',t('Диалоги','Dialogues'),
              t(['Дата','Тема','Собеседник, акцент и темп','Ответов','Секунды','Статус','Разбор'],
                ['Date','Topic','Partner, accent and pace','Answers','Seconds','Status','Review']),
              [22,35,40,13,14,18,68],[[l['when'],l['title'],trainer_style(l,t),l['turns'],l['seconds'],
                                       course_status(l,t),l.get('summary','')] for l in sessions])
        for l in sessions:
            save(names['Разговорный тренажёр']+'/'+label(l['title'])[:50]+' · '+l['id'][:8]+'.docx',l,
                 lambda:trainer_document(c,l,t))
    if c.get('consultations'):
        save(names['Вопросы учителю.docx'],(c['name'],c['language'],c['consultations']),lambda:questions_document(c,t))
    idents=[l['id'] for l in lessons if l['kind'] in programmes.KINDS]
    table('Программа обучения',t('Программа','Programme'),t(['№','Тема','Грамматика','Лексика','Цель урока','Тип','Статус','Этап','Минуты','Практика','Домашнее задание','Сдано'],
        ['No.','Topic','Grammar','Vocabulary','Goal','Type','Status','Step','Minutes','Exercises','Homework','Handed in']),
        [9,32,32,32,50,20,20,12,14,16,50,13],[[i+1,l['title'],own(l.get('plan',{}),'grammar'),own(l.get('plan',{}),'lexis'),own(l,'goal'),
        {'course':t('Курс','Course'),'extra':t('Практика','Practice'),'practice':t('Короткий урок','Short lesson'),'free':t('Диалог','Conversation')}[l['kind']],course_status(l,t),l['index']+1,round(l['seconds']/60,1),
        str(sum(1 for item in l.get('practice',{}).get('items',{}).values() if item.get('ok'))) + t(' из ',' of ')+str(len(l['exercises'])) if l.get('exercises') else '—',
        l['homework'],t('Да','Yes') if l.get('hw') else '—'] for i,l in enumerate(lessons)],programmes.pack(c,idents) if idents else None)
    groups=programmes.groups(c)
    try: home=programme_folder(root,russian if shared is None else shared)
    except OSError as exc: raise failure([PROGRAMME_FOLDERS[0]],isinstance(exc,PermissionError)) from exc
    files={key:programmes.pack(c,members,key,(drafts or {}).get(key)) for key,members in groups.items()}
    if c.get('basics'): files['zero']=programmes.pack_basics(c)  # its topics and phrases, the AI may have written some
    for key,data in files.items():
        tag=tag_of(c,key)
        new,old=(home/programme_name(data,c,key,language) for language in (russian,not russian))
        if native_path(old).is_file() and not native_path(new).exists():
            try: patiently(lambda:native_path(old).rename(native_path(new)))
            except OSError: pass  # it is written under the old name below
        found=sorted(native_path(home).glob(f'* · {tag}.docx'))  # a name the learner gave it is kept
        path=new if native_path(new).exists() or not found else home/found[0].name
        if found and cache.get(path)!=hashlib.sha256(repr(data).encode()).digest() and fuller(path,amount(data)): continue
        save(path,data,lambda:Ready(programmes.word_file(data,'ru' if russian else 'en',programmes.title(data,russian))))
    table('Мой словарь',t('Словарь','Vocabulary'),t(['Слово или выражение','Перевод','Пример','Повторить на уроке','Удачных повторений подряд'],
        ['Word or phrase','Meaning','Example','Review in lesson','Right answers in a row']),
        [35,38,62,24,25],[[w['term'],w['meaning'],w['example'],w['due'],w['hits']] for w in c['words']])
    table('Мои ошибки',t('Исправления','Corrections'),t(['Дата','Мой ответ','Как сказать лучше','Объяснение','Критическая','Отработана'],
        ['Date','My answer','Better','Explanation','Serious','Practised']),
        [18,45,45,60,19,18],[[e['date'],e['original'],e['better'],e['why'],t('Да','Yes') if e['critical'] else t('Нет','No'),t('Да','Yes') if e.get('fixed') else t('Нет','No')] for e in c['errors']])
    days=sorted(c['activity'].items())
    scores=c['scores']
    def progress(period):
        b=workbook()
        data=[[d,round(secs/60,2),sum(l.get('finished')==d for l in lessons),sum(s['date']==d for s in scores)] for d,secs in days if d.startswith(period)]
        ws=sheet(b,t('Занятия','Study time'),t(['Дата','Минуты','Завершено уроков','Проверено ответов'],['Date','Minutes','Lessons completed','Answers checked']),[19,18,25,25],data)
        if data:
            graph=BarChart()
            graph.title=t('Активное время, мин','Active time, min')
            graph.legend=None
            graph.add_data(Reference(ws,min_col=2,min_row=1,max_row=len(data)+1),titles_from_data=True)
            graph.set_categories(Reference(ws,min_col=1,min_row=2,max_row=len(data)+1))
            ws.add_chart(graph,'F2')
        sheet(b,t('Навыки','Skills'),t(['Дата','Урок','Навык','Результат','Подсказка'],['Date','Lesson','Skill','Result','Hint']),[18,42,30,26,18],[
            [s['date'],s['title'],s['skill'] if russian else SKILLS.get(s['skill'],s['skill']),t('Получилось','Done') if s['success'] else t('Повторить','Practise again'),t('Да','Yes') if s['hint'] else t('Нет','No')]
            for s in scores if s['date'].startswith(period)])
        sheet(b,t('Расходы','Costs'),t(['Дата','Сервис','Модель','Вход, токены','Выход, токены','Голос, сек','Оценка, USD'],
            ['Date','Service','Model','Input tokens','Output tokens','Voice, sec','Estimate, USD']),[18,19,32,19,19,17,22],[
            [x['date'],x['provider'],x['model'],x['inp'],x['out'],x.get('seconds',0),x.get('usd') if x.get('usd') is not None else (t('Подписка','Subscription') if x['provider']=='ChatGPT' else t('Нет тарифа','No rate'))]
            for x in usage if x['date'].startswith(period)])
        return b
    total=(days,scores,usage,[l.get('finished') for l in lessons])
    save(names['Мой прогресс.xlsx'],total,lambda:progress(''))
    for month in {d[:7] for d,_ in days}|{date.today().isoformat()[:7]}:
        save(names['Отчёты']+'/'+month+'.xlsx',total,lambda:progress(month))
    for l in lessons:
        if not l.get('started'): continue
        def journal():
            doc=document(l['title'],c)
            def options(item):
                return '   ('+' / '.join(item['options'])+')' if item.get('options') else ''
            def explain(item):
                if item.get('why'):doc.add_paragraph(t('Почему: ','Why: ')+safe(item['why']))
            doc.add_paragraph(safe(own(l,'goal')))
            link=l.get('curriculum',{}).get('link')
            if link: doc.add_paragraph(safe(link))
            plan=l.get('plan')
            if plan:
                doc.add_paragraph(t('Грамматика','Grammar')+' — '+safe(own(plan,'grammar'))+'\n'+t('Лексика','Vocabulary')+' — '+safe(own(plan,'lexis')))
            doc.add_paragraph(f"{course_status(l,t)}. {t('Этап','Step')} {l['index']+1}. {t('Активное время','Active time')} {l['seconds']//60} {t('мин','min')}.")
            doc.add_heading(t('Материалы','Materials'),1)
            if l.get('contentVersion')==2 or l['kind']=='practice':
                for word in l['words']:
                    doc.add_paragraph(safe(word['term']+' — '+word['meaning']+'\n'+word['example']+'\n'+word.get('translation','')))
                for source in l.get('sources',[]):
                    doc.add_paragraph(safe(t('Источник','Source')+' · '+source['title']+'\n'+source['attribution']+'\n'+source['source_url']))
            def structured(task,key):
                if task.get('scaffold'):
                    model=task['scaffold']
                    doc.add_paragraph(safe('\n'.join(model[k] for k in ('phrase','meaning','response','guided'))))
                saved=l.get('activityWork',{}).get(key,{})
                for step in task.get('steps',[]):doc.add_paragraph(safe(step),'List Bullet')
                for kind in ('reading','listening','lexical'):
                    block=task.get(kind)
                    if not block: continue
                    if kind=='reading':
                        doc.add_heading(safe(block['title']),3)
                        for paragraph in block['paragraphs']:doc.add_paragraph(safe(paragraph))
                    for question in block if kind=='lexical' else block['questions']:
                        doc.add_paragraph(safe(question['prompt']+options(question)))
                        answer=saved.get(kind,{}).get(question['id'],{})
                        if answer.get('text'):
                            doc.add_paragraph(safe(answer['text']+'\n'+answer.get('feedback','')))
                            explain(question)
                    if kind=='reading':
                        writing=block['writing']
                        doc.add_paragraph(safe(writing['prompt']+'\n'+writing['audience']+' · '+writing['purpose']))
                        size=writing.get('words') or l.get('writingWords')
                        if size:doc.add_paragraph(f"{t('Объём','Length')}: {size[0]}–{size[1]} {t('слов','words')}")
                        for criterion in writing['criteria']:doc.add_paragraph(safe(criterion),'List Bullet')
                        if writing.get('useful'):doc.add_paragraph(safe(t('Полезные фразы: ','Useful phrases: ')+' · '.join(writing['useful'])))
                        active=tutor.work_key(l,l['index'])
                        attempt=(l if key==active else l.get('stageWork',{}).get(key,{})).get('writing',{})
                        if attempt.get('text'):doc.add_paragraph(safe(attempt['text']+'\n'+attempt.get('feedback','')))
            for idx,task in enumerate(l['tasks'],1) if l['kind']!='practice' else [(at+1,task) for at,task in programmes.steps_of(l)]:
                name=t(['Разминка','Грамматика и лексика','Аудирование','Ролевая игра','Чтение и письмо','Контроль'],
                       ['Warm-up','Grammar and vocabulary','Listening','Role play','Read & write','Challenge'])[idx-1]
                doc.add_heading(str(idx)+'. '+name if l['kind']!='free' else t('Разговор','Conversation'),2)
                if idx==2 and plan:
                    doc.add_paragraph(safe(own(plan,'rule'))+'\n'+safe(plan['example']))
                    for j,x in enumerate(l['exercises']):
                        if l.get('contentVersion')==2 and j in (0,10):
                            doc.add_heading(t('Выбор формы','Choose the form') if j==0 else t('Образование формы','Build the form'),3)
                        a=l.get('practice',{}).get('items',{}).get(str(j),{})
                        doc.add_paragraph(str(j+1)+'. '+safe(x['prompt']+options(x)))
                        if a.get('text'):
                            result=t('Верно','Correct') if a.get('ok') else t('Повторить','Practise again') if 'ok' in a else t('Черновик','Draft')
                            doc.add_paragraph(result+' — '+safe(a['text']))
                        if 'ok' in a:explain(x)
                    if l.get('practiceTransfer'):
                        doc.add_heading(t('Свой текст с этой грамматикой','Your own text with this grammar'),3)
                        doc.add_paragraph(safe(l['practiceTransfer']['prompt']))
                        work=l.get('transferWork',{})
                        if work.get('answer') or work.get('draft'):doc.add_paragraph(safe(work.get('draft') or work['answer']))
                        if work.get('feedback'):doc.add_paragraph(safe(work['feedback']))
                doc.add_paragraph(safe(task['ask']))
                draft=l.get('stageWork',{}).get(str(idx-1),{}).get('draft')
                if draft:doc.add_paragraph(t('Черновик','Draft')+'\n'+safe(draft))
                if task.get('audio'): doc.add_paragraph(safe(task['audio']))
                structured(task,str(idx-1))
                for n,more in enumerate(content_engine.rounds_of(task)[1:],2):
                    key=str(idx-1)+' bcd'[n-1]
                    doc.add_heading(f'Task {n}',2)
                    doc.add_paragraph(safe(more['ask']))
                    if more.get('audio'):doc.add_paragraph(safe(more['audio']))
                    structured(more,key)
                    draft=l.get('stageWork',{}).get(key,{}).get('draft')
                    if draft:doc.add_paragraph(t('Черновик','Draft')+'\n'+safe(draft))
            if l.get('drills'):
                doc.add_heading(t('Дополнительные задания','Extra practice'),1)
                for n,book in enumerate(l['drills'],1):
                    focus=t('Грамматика','Grammar') if book['focus']=='grammar' else t('Лексика','Vocabulary')
                    doc.add_heading(f"{n}. {focus} · {book['when']}",2)
                    for j,q in enumerate(book['exercises']):
                        text=q['prompt']+options(q)
                        p=doc.add_paragraph(str(j+1)+'. '+safe(text))
                        a=book.get('practice',{}).get('items',{}).get(str(j),{})
                        if a.get('text'):
                            p.paragraph_format.keep_with_next=True
                            status=t('Верно','Correct') if a.get('ok') else t('Повторить','Practise again') if 'ok' in a else t('Черновик','Draft')
                            doc.add_paragraph(status+' — '+safe(a['text']))
                        if 'ok' in a:explain(q)
            doc.add_heading(t('Диалог и разбор','Conversation and review'),1)
            for m in l['chat']:
                p=doc.add_paragraph()
                p.add_run({'me':c['name'],'teacher':t('Преподаватель','Tutor'),'note':t('Заметка','Note')}[m['role']]+'\n').bold=True
                p.add_run(safe(m['text']))
            if not l['done']:
                doc.add_heading(t('Продолжить с этого места','Continue from here'),1)
                doc.add_paragraph(safe(l['question']))
                if l.get('draft'): doc.add_paragraph(t('Черновик','Draft')+'\n'+safe(l['draft']))
            if l.get('summary'):
                doc.add_heading(t('Итоги','Summary'),1)
                doc.add_paragraph(safe(l['summary']))
            if l['homework']:
                doc.add_heading(t('Домашнее задание','Homework'),1)
                doc.add_paragraph(safe(l['homework']))
                if l.get('hw'): doc.add_paragraph(safe(l['hw']))
            return doc
        save(names['Уроки']+'/'+label(l['title'])+' · '+l['id'][:8]+'.docx',l,journal)
    def profile():
        doc=document(t('Профиль ученика','Learner profile'),c)
        for heading,value in [(t('Уровень','Level'),c['level']+'  /  '+c['locale']),(t('Строгость исправлений','Correction level'),str(c.get('strictness',3))+t(' из 5',' of 5')),
                              (t('Цели','Goals'),c['goals']),(t('Инструкции преподавателю','Instructions to the tutor'),c['prompt']),
                              (t('Завершено уроков курса','Course lessons completed'),sum(x['done'] for x in lessons if x['kind']=='course')),
                              (t('Ближайшее повторение','Next review'),', '.join(w['term'] for w in sorted(c['words'],key=lambda w:w['due'])[:10]) or t('Пока нет слов','No words yet'))]:
            doc.add_heading(heading,1)
            doc.add_paragraph(safe(value))
        doc.add_paragraph(t('В этом документе есть встроенная копия курса для восстановления в English Academy. Сохраните оригинал документа.',
                            'This document carries a copy of the course that English Academy can restore. Keep the original document.'))
        try: data=plistlib.dumps(c,fmt=plistlib.FMT_XML)
        except (TypeError,ValueError,OverflowError):  # XML has no room for control characters, for example in pasted text
            data=plistlib.dumps(dict(json=json.dumps(c)),fmt=plistlib.FMT_XML)
        part=Part(PackURI('/customXml/academy.xml'),'application/xml',data,doc.part.package)
        doc.part.relate_to(part,RT.CUSTOM_XML)
        return doc
    save(names['Профиль ученика.docx'],c,profile)
    if errs: raise failure(errs,all(locked))

def restore(path):
    try:
        with zipfile.ZipFile(native_path(path)) as doc:
            item=doc.getinfo('customXml/academy.xml')
            if item.file_size>15_000_000: raise Problem('FORMAT')
            data=doc.read(item)
            if b'<!ENTITY' in data: raise Problem('FORMAT')
            course=plistlib.loads(data)
            if 'json' in course: course=json.loads(course['json'])
            if course['schema']!=1 or len(course['lessons'])>2000: raise Problem('FORMAT')
            return course
    except Exception: raise Problem('FORMAT')

