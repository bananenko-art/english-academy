"""The only user-facing files are ordinary Excel and Word documents."""
from datetime import date
import io, os, re, tempfile, math, hashlib, zipfile, plistlib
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

def output(root,c):
    base=Path(root).resolve()
    folder=base/'English Academy'/('Ученик '+label(c['name']))/(label(c['language'])+' · '+c['id'][:8])
    if not native_path(folder).resolve().is_relative_to(native_path(base).resolve()): raise Problem('FOLDER')
    return folder

def write(path,doc):
    path=native_path(path)
    path.parent.mkdir(parents=True,exist_ok=True)
    stream=io.BytesIO()
    doc.save(stream)
    if path.exists() and not zipfile.is_zipfile(path): raise Problem('OFFICE')
    with tempfile.NamedTemporaryFile(dir=path.parent,suffix=path.suffix,delete=False) as f:
        f.write(stream.getvalue())
    try:
        os.replace(f.name,path)
    finally:
        Path(f.name).unlink(missing_ok=True)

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

def course_status(l):
    return 'Завершён' if l['done'] else 'В процессе' if l.get('started') else 'В плане'

def questions_document(c):
    doc=document('Вопросы учителю',c)
    for entry in reversed(c['consultations']):
        title=('Тестовый урок · ' if entry.get('demo') else '')+entry['title']
        doc.add_heading(safe(title),1)
        labels=[entry['when'],entry['stage'],entry.get('focus','')]
        p=doc.add_paragraph(safe('   ·   '.join(x for x in labels if x)))
        p.paragraph_format.keep_with_next=True
        if entry.get('prompt'):
            p=doc.add_paragraph()
            p.add_run('Задание    ').bold=True
            p.add_run(safe(entry['prompt'])).italic=True
            p.paragraph_format.keep_with_next=True
        for i,m in enumerate(entry['turns']):
            student=m['role']=='me'
            p=doc.add_paragraph()
            p.paragraph_format.keep_with_next=student and i<len(entry['turns'])-1
            r=p.add_run(('Вопрос' if student else 'Ответ')+'    ')
            r.bold=True
            r.font.color.rgb=RGBColor.from_string('80501E' if student else '126353')
            p.add_run(safe(m['text']).strip())
    return doc

def trainer_style(l):
    style=voice_style(l)
    return ', '.join(VOICES[key][style[key]]['ru'] for key in ('persona','accent','pace'))

def trainer_document(c,l):
    doc=document(l['title'],c)
    doc.add_paragraph(safe(l['when'])+' · '+course_status(l)+f" · {l['seconds']//60}:{l['seconds']%60:02d} · Ответов {l['turns']} из 3")
    doc.add_paragraph('Собеседник — '+trainer_style(l))
    doc.add_paragraph(safe(l['goal']))
    doc.add_heading('Полезная лексика',1)
    for w in l['words']: doc.add_paragraph(safe(w['term'])+' — '+safe(w['meaning']))
    doc.add_heading('Разговор',1)
    for m in l['chat']:
        row=doc.add_paragraph()
        row.add_run(safe(c['name'] if m['role']=='me' else m.get('speaker','Преподаватель'))+'. ').bold=True
        row.add_run(safe(m['text']))
    if l.get('summary'):
        doc.add_heading('Разбор',1)
        doc.add_paragraph(safe(l['summary']))
        for e in l.get('corrections',[]):
            doc.add_paragraph(safe(e['original'])+' → '+safe(e['better'])+'\n'+safe(e['why']))
    return doc

def export(root,c,usage,cache):
    folder=output(root,c)
    errs=[]
    def save(name,values,builder):
        path=folder/name
        if not native_path(path).resolve().is_relative_to(native_path(root).resolve()): raise Problem('FOLDER')
        digest=hashlib.sha256(repr(values).encode()).digest()
        if cache.get(path)==digest and native_path(path).exists(): return
        try:
            write(path,builder())
            cache[path]=digest
        except (PermissionError,OSError,Problem): errs.append(path.name)
    def table(name,tab,cols,widths,rows):
        def build():
            b=workbook()
            sheet(b,tab,cols,widths,rows)
            return b
        save(name+'.xlsx',rows,build)
    lessons=[l for l in c['lessons'] if l['kind']!='trainer']
    sessions=[l for l in c['lessons'] if l['kind']=='trainer']
    if sessions:
        table('Разговорный тренажёр/Журнал','Диалоги',
              ['Дата','Тема','Собеседник, акцент и темп','Ответов','Секунды','Статус','Разбор'],
              [22,35,40,13,14,18,68],[[l['when'],l['title'],trainer_style(l),l['turns'],l['seconds'],
                                       course_status(l),l.get('summary','')] for l in sessions])
        for l in sessions:
            save('Разговорный тренажёр/'+label(l['title'])[:50]+' · '+l['id'][:8]+'.docx',l,
                 lambda:trainer_document(c,l))
    if c.get('consultations'):
        save('Вопросы учителю.docx',(c['name'],c['language'],c['consultations']),lambda:questions_document(c))
    table('Программа обучения','Программа',['№','Тема','Грамматика','Лексика','Цель урока','Тип','Статус','Этап','Минуты','Практика','Домашнее задание','Сдано'],
        [9,32,32,32,50,20,20,12,14,16,50,13],[[i+1,l['title'],l.get('plan',{}).get('grammar',''),l.get('plan',{}).get('lexis',''),l['goal'],
        {'course':'Курс','extra':'Практика','free':'Диалог'}[l['kind']],course_status(l),l['index']+1,round(l['seconds']/60,1),
        str(sum(1 for item in l.get('practice',{}).get('items',{}).values() if item.get('ok'))) + ' из '+str(len(l['exercises'])) if l.get('exercises') else '—',
        l['homework'],'Да' if l.get('hw') else '—'] for i,l in enumerate(lessons)])
    table('Мой словарь','Словарь',['Слово или выражение','Перевод','Пример','Повторить на уроке','Удачных повторений подряд'],
        [35,38,62,24,25],[[w['term'],w['meaning'],w['example'],w['due'],w['hits']] for w in c['words']])
    table('Мои ошибки','Исправления',['Дата','Мой ответ','Как сказать лучше','Объяснение','Критическая','Отработана'],
        [18,45,45,60,19,18],[[e['date'],e['original'],e['better'],e['why'],'Да' if e['critical'] else 'Нет','Да' if e.get('fixed') else 'Нет'] for e in c['errors']])
    days=sorted(c['activity'].items())
    scores=c['scores']
    def progress(period):
        b=workbook()
        data=[[d,round(t/60,2),sum(l.get('finished')==d for l in lessons),sum(s['date']==d for s in scores)] for d,t in days if d.startswith(period)]
        ws=sheet(b,'Занятия',['Дата','Минуты','Завершено уроков','Проверено ответов'],[19,18,25,25],data)
        if data:
            graph=BarChart()
            graph.title='Активное время, мин'
            graph.legend=None
            graph.add_data(Reference(ws,min_col=2,min_row=1,max_row=len(data)+1),titles_from_data=True)
            graph.set_categories(Reference(ws,min_col=1,min_row=2,max_row=len(data)+1))
            ws.add_chart(graph,'F2')
        sheet(b,'Навыки',['Дата','Урок','Навык','Результат','Подсказка'],[18,42,30,26,18],[
            [s['date'],s['title'],s['skill'],'Получилось' if s['success'] else 'Повторить','Да' if s['hint'] else 'Нет']
            for s in scores if s['date'].startswith(period)])
        sheet(b,'Расходы',['Дата','Сервис','Модель','Вход, токены','Выход, токены','Голос, сек','Оценка, USD'],[18,19,32,19,19,17,22],[
            [x['date'],x['provider'],x['model'],x['inp'],x['out'],x.get('seconds',0),x.get('usd') if x.get('usd') is not None else ('Подписка' if x['provider']=='ChatGPT' else 'Нет тарифа')]
            for x in usage if x['date'].startswith(period)])
        return b
    total=(days,scores,usage,[l.get('finished') for l in lessons])
    save('Мой прогресс.xlsx',total,lambda:progress(''))
    for month in {d[:7] for d,t in days}|{date.today().isoformat()[:7]}:
        save('Отчёты/'+month+'.xlsx',total,lambda:progress(month))
    for l in lessons:
        if not l.get('started'): continue
        def journal():
            doc=document(l['title'],c)
            def options(item):
                return '   ('+' / '.join(item['options'])+')' if item.get('options') else ''
            def explain(item):
                if item.get('why'):doc.add_paragraph('Почему: '+safe(item['why']))
            doc.add_paragraph(safe(l['goal']))
            link=l.get('curriculum',{}).get('link')
            if link: doc.add_paragraph(safe(link))
            plan=l.get('plan')
            if plan:
                doc.add_paragraph('Грамматика — '+safe(plan['grammar'])+'\nЛексика — '+safe(plan['lexis']))
            doc.add_paragraph(f"{course_status(l)}. Этап {l['index']+1}. Активное время {l['seconds']//60} мин.")
            doc.add_heading('Материалы',1)
            if l.get('contentVersion')==2:
                for word in l['words']:
                    doc.add_paragraph(safe(word['term']+' — '+word['meaning']+'\n'+word['example']+'\n'+word.get('translation','')))
                for source in l.get('sources',[]):
                    doc.add_paragraph(safe('Источник · '+source['title']+'\n'+source['attribution']+'\n'+source['source_url']))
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
                        if size:doc.add_paragraph(f'Объём: {size[0]}–{size[1]} слов')
                        for criterion in writing['criteria']:doc.add_paragraph(safe(criterion),'List Bullet')
                        if writing.get('useful'):doc.add_paragraph(safe('Полезные фразы: '+' · '.join(writing['useful'])))
                        active=str(l['index'])+('b' if l.get('rounds',{}).get(str(l['index']))==1 else '')
                        attempt=(l if key==active else l.get('stageWork',{}).get(key,{})).get('writing',{})
                        if attempt.get('text'):doc.add_paragraph(safe(attempt['text']+'\n'+attempt.get('feedback','')))
            for idx,t in enumerate(l['tasks'],1):
                name=['Разминка','Грамматика и лексика','Аудирование','Ролевая игра','Чтение и письмо','Контроль'][idx-1]
                doc.add_heading(str(idx)+'. '+name if l['kind']!='free' else 'Разговор',2)
                if idx==2 and plan:
                    doc.add_paragraph(safe(plan['rule'])+'\n'+safe(plan['example']))
                    for j,x in enumerate(l['exercises']):
                        if l.get('contentVersion')==2 and j in (0,10):
                            doc.add_heading('Выбор формы' if j==0 else 'Образование формы',3)
                        a=l.get('practice',{}).get('items',{}).get(str(j),{})
                        doc.add_paragraph(str(j+1)+'. '+safe(x['prompt']+options(x)))
                        if a.get('text'):
                            result='Верно' if a.get('ok') else 'Повторить' if 'ok' in a else 'Черновик'
                            doc.add_paragraph(result+' — '+safe(a['text']))
                        if 'ok' in a:explain(x)
                    if l.get('practiceTransfer'):
                        doc.add_heading('Свой текст с этой грамматикой',3)
                        doc.add_paragraph(safe(l['practiceTransfer']['prompt']))
                        work=l.get('transferWork',{})
                        if work.get('answer') or work.get('draft'):doc.add_paragraph(safe(work.get('draft') or work['answer']))
                        if work.get('feedback'):doc.add_paragraph(safe(work['feedback']))
                doc.add_paragraph(safe(t['ask']))
                draft=l.get('stageWork',{}).get(str(idx-1),{}).get('draft')
                if draft:doc.add_paragraph('Черновик\n'+safe(draft))
                if t['audio']: doc.add_paragraph(safe(t['audio']))
                structured(t,str(idx-1))
                if t.get('followup'):
                    second=t['followup']
                    doc.add_heading('Task 2',2)
                    doc.add_paragraph(safe(second['ask']))
                    if second.get('audio'):doc.add_paragraph(safe(second['audio']))
                    structured(second,str(idx-1)+'b')
                    draft=l.get('stageWork',{}).get(str(idx-1)+'b',{}).get('draft')
                    if draft:doc.add_paragraph('Черновик\n'+safe(draft))
            if l.get('drills'):
                doc.add_heading('Дополнительные задания',1)
                for n,book in enumerate(l['drills'],1):
                    focus='Грамматика' if book['focus']=='grammar' else 'Лексика'
                    doc.add_heading(f"{n}. {focus} · {book['when']}",2)
                    for j,q in enumerate(book['exercises']):
                        text=q['prompt']+options(q)
                        p=doc.add_paragraph(str(j+1)+'. '+safe(text))
                        a=book.get('practice',{}).get('items',{}).get(str(j),{})
                        if a.get('text'):
                            p.paragraph_format.keep_with_next=True
                            status='Верно' if a.get('ok') else 'Повторить' if 'ok' in a else 'Черновик'
                            doc.add_paragraph(status+' — '+safe(a['text']))
                        if 'ok' in a:explain(q)
            doc.add_heading('Диалог и разбор',1)
            for m in l['chat']:
                p=doc.add_paragraph()
                p.add_run({'me':c['name'],'teacher':'Преподаватель','note':'Заметка'}[m['role']]+'\n').bold=True
                p.add_run(safe(m['text']))
            if not l['done']:
                doc.add_heading('Продолжить с этого места',1)
                doc.add_paragraph(safe(l['question']))
                if l.get('draft'): doc.add_paragraph('Черновик\n'+safe(l['draft']))
            if l.get('summary'):
                doc.add_heading('Итоги',1)
                doc.add_paragraph(safe(l['summary']))
            if l['homework']:
                doc.add_heading('Домашнее задание',1)
                doc.add_paragraph(safe(l['homework']))
                if l.get('hw'): doc.add_paragraph(safe(l['hw']))
            return doc
        save('Уроки/'+label(l['title'])+' · '+l['id'][:8]+'.docx',l,journal)
    def profile():
        doc=document('Профиль ученика',c)
        for heading,value in [('Уровень',c['level']+'  /  '+c['locale']),('Строгость исправлений',str(c.get('strictness',3))+' из 5'),
                              ('Цели',c['goals']),('Инструкции преподавателю',c['prompt']),
                              ('Завершено уроков курса',sum(x['done'] for x in lessons if x['kind']=='course')),
                              ('Ближайшее повторение',', '.join(w['term'] for w in sorted(c['words'],key=lambda w:w['due'])[:10]) or 'Пока нет слов')]:
            doc.add_heading(heading,1)
            doc.add_paragraph(safe(value))
        doc.add_paragraph('В этом документе есть встроенная копия курса для восстановления в English Academy. Сохраните оригинал документа.')
        data=plistlib.dumps(c,fmt=plistlib.FMT_XML)
        part=Part(PackURI('/customXml/academy.xml'),'application/xml',data,doc.part.package)
        doc.part.relate_to(part,RT.CUSTOM_XML)
        return doc
    save('Профиль ученика.docx',c,profile)
    if errs: raise Problem('OFFICE')

def restore(path):
    try:
        with zipfile.ZipFile(native_path(path)) as doc:
            item=doc.getinfo('customXml/academy.xml')
            if item.file_size>15_000_000: raise Problem('FORMAT')
            data=doc.read(item)
            if b'<!ENTITY' in data: raise Problem('FORMAT')
            course=plistlib.loads(data)
            if course['schema']!=1 or len(course['lessons'])>2000: raise Problem('FORMAT')
            return course
    except Exception: raise Problem('FORMAT')

