"""Run with the app's interpreter. No microphone or external API access."""
import unittest, tempfile, json, re, sys, subprocess, time, os
from unittest.mock import patch
from pathlib import Path
import academy, basics, claude_code, providers, tutor, office
import plan, live
import lesson_start
from uuid import uuid4
from urllib.parse import urlsplit, parse_qs
from openpyxl import load_workbook

class LauncherTest(unittest.TestCase):
    def test_reject_old_server(self):
        for status in [{'app':'english-academy'}, {'app':'english-academy','build':'older'}]:
            with self.assertRaises(academy.DifferentVersion):
                academy.check_server(status)

    def test_idle_server(self):
        with patch.object(academy,'LocalServer') as factory, patch.object(academy,'init'), \
             patch.object(academy,'worker',return_value=None), patch.object(sys,'argv',['academy.py']):
            academy.main()
            factory.assert_called_once_with(('127.0.0.1',academy.PORT),academy.Handler)
            factory.return_value.serve_forever.assert_called_once()
            factory.return_value.__exit__.assert_called_once()

    def test_second_launch_reuses_server(self):
        from threading import Thread
        with academy.LocalServer(('127.0.0.1',0),academy.Handler) as server:
            port=server.server_port
            host=f'127.0.0.1:{port}'
            import desktop
            with patch.multiple(academy,PORT=port,HOST=host,ORIGIN='http://'+host), \
                 patch.object(desktop,'focus',side_effect=[True,False]) as focus, patch.object(desktop,'open_window') as opened, \
                 patch.object(sys,'argv',['academy.py','--open']), \
                 patch.object(academy,'init',side_effect=AssertionError('Second server started')):
                thread=Thread(target=server.serve_forever,daemon=True)
                thread.start()
                try:
                    academy.main() # the window is open: it comes to the front
                    opened.assert_not_called()
                    academy.main() # a server without a window gets one
                    opened.assert_called_once_with(academy.ORIGIN,academy.ROOT)
                    focus.assert_called_with(academy.ORIGIN)
                finally:
                    server.shutdown()
                    thread.join(2)

    def test_other_sites_open_in_the_browser(self):
        with patch.object(academy.webbrowser,'open') as opened:
            academy.route('open',{'url':'https://chatgpt.com/settings/usage?a=1#b'})
            opened.assert_called_once_with('https://chatgpt.com/settings/usage?a=1#b')
            for bad in ('','http://a.example','file:///C:/Windows','https://a.example/"x','calc.exe',None):
                with self.assertRaises(providers.Problem): academy.route('open',{'url':bad})
            opened.assert_called_once()

    def test_icons(self):
        import desktop
        with tempfile.TemporaryDirectory() as tmp:
            folder=Path(tmp)/'Рабочий стол'
            folder.mkdir()
            self.assertEqual(desktop.install([folder,Path(tmp)/'missing']),[folder])
            raw=(folder/'English Academy.lnk').read_bytes()
            for part in ('--open','academy.py','academy.ico',desktop.APP_ID): self.assertIn(part.encode('utf-16-le'),raw)
        self.assertTrue(desktop.ICON.is_file())

class BasicsTest(unittest.TestCase):
    """The course "From zero": topics written by a model."""
    def setUp(self):
        self.course=dict(id='a'*32,language='Spanish',locale='es-ES',baseLanguage='Russian',name='Secret',
            basics=dict(topics=[*basics.FIXED,'cafe','shop','way','family','time','hotel'],sets={'greet':[dict(text='¡Hola!')]},words={},n=0))
        self.items=[dict(text=f'Quiero {w}.',meaning=f'Я хочу {w}.',say='кье́ро',cue='¿Qué quiere?',cueMeaning='Что хотите?') for w in 'abcdefghijklmnopq']
    def reply(self,items): return '```json\n'+json.dumps(dict(phrases=items),ensure_ascii=False)+'\n```'
    def test_prompt(self):
        text=basics.prompt(self.course,'hotel')
        for part in ('"count": 16','¡Hola!','es-ES','Russian','Hotel and housing'): self.assertIn(part,text)
        self.assertNotIn('Secret',text)
    def test_accept(self):
        part=lambda text: dict(text=text,say='кье́ро',means='хочу')
        self.items[0].update(parts=[part('Quiero'),part('a')],tip=' Легко. ',own='a')
        self.items[1].update(parts=[part('Quiero'),part('x')],tip=5)
        got=basics.accept(self.course,'hotel',self.reply(self.items))
        self.assertEqual((len(got),len(got[0]['parts']),got[0]['tip'],'parts' in got[1],'tip' in got[1]),(16,2,'Легко.',False,False))
        self.assertEqual(len(basics.accept(self.course,'me',self.reply(self.items))),8)
        for broken in (dict(text='Hola'),dict(meaning=''),dict(text=self.items[4]['text']),dict(meaning=self.items[4]['meaning']),dict(cue=None)):
            with self.assertRaisesRegex(providers.Problem,'CONTENT'):
                basics.accept(self.course,'hotel',self.reply([self.items[0],{**self.items[1],**broken},*self.items[2:]]))
        with self.assertRaisesRegex(providers.Problem,'16'): basics.accept(self.course,'hotel',self.reply(self.items[:15]))
    def test_saved_course(self):
        good=dict(self.course['basics'],sets={'hotel':self.items[:16]},words={'hotel-1':dict(step=2,box=0,due='2027-01-01')})
        basics.validate(good)
        for broken in (dict(topics=['greet']),dict(n='1'),dict(sets={'hotel':self.items[:3]}),dict(words={'hotel-1':dict(step=9,due='x')})):
            with self.assertRaises(providers.Problem): basics.validate({**good,**broken})
    def test_paid_reply_is_kept(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(academy,'ROOT',Path(tmp)):
            academy.init()
            state=dict(mode='api',provider='OpenAI',courses=[self.course])
            answer=(self.reply(self.items),dict(provider='OpenAI',model='m',input=1,output=1))
            with patch.object(academy.ai,'key',return_value='k'), patch.object(academy.ai,'completion',return_value=answer) as asked, \
                 patch.object(academy,'bill') as billed, patch.object(academy,'current',return_value=(1,state)):
                for _ in range(2):
                    got=academy.route('basics',dict(act='create',cid=self.course['id'],topic='hotel'))
                    self.assertEqual(len(got['phrases']),16)
                asked.assert_called_once(); billed.assert_called_once()
                with self.assertRaises(providers.Problem): academy.route('basics',dict(act='create',cid=self.course['id'],topic='phone'))
                state['mode']='web'
                with self.assertRaises(providers.Problem): academy.route('basics',dict(act='create',cid=self.course['id'],topic='shop'))
                self.assertEqual(len(academy.route('basics',dict(act='accept',cid=self.course['id'],topic='shop',text=answer[0]))['phrases']),16)
    def test_talk_stays_within_the_phrases(self):
        course=dict(self.course,level='A1',goals='',prompt='',lessons=[],words=[],errors=[],strictness=3)
        lesson=dict(id='l',kind='free',zeroStart=True,phrases=['¡Hola!'],title='t',goal='g',index=0,done=False,question='¡Hola!',chat=[],tasks=[dict(ask='¡Hola!',ru='',hint='',audio='')])
        course['lessons']=[lesson]
        text=live.teaching(course,lesson)
        self.assertIn('knows only the phrases',text)
        self.assertNotIn('Have a natural free conversation',text)
        self.assertIn('knows only the phrases',tutor.prompt('grade',course,lesson,dict(text='hola')))
        self.assertNotIn('knows only the phrases',live.teaching(course,{k:v for k,v in lesson.items() if k!='phrases'}))
        lesson.update(coach=dict(fresh=[dict(text='¡Hola!',meaning='Привет!',say='о́ла',tip='',parts=[])],old=[]))
        text=live.teaching(course,lesson)
        for part in ('FIRST_PHRASES','Привет!','give a hint','Never say correct'): self.assertIn(part,text)
        self.assertIn('begin the session plan',json.dumps(live.config(course,lesson)['input']))

class TutorTest(unittest.TestCase):
    """What the tutor sees of a lesson, and Claude in the place of ChatGPT."""
    def setUp(self):
        tasks=[dict(ask=f'Task {n}',ru='',hint='',audio='') for n in range(6)]
        said=lambda text,stage,role='me',**more: dict(role=role,text=text,stage=stage,**more)
        self.l=dict(id='l',kind='course',title='t',goal='g',index=1,done=False,question='Q',tasks=tasks,words=[],exercises=[],
            chat=[dict(role='me',text='OLD WARMUP'),said('NEW WARMUP',0),said('GRAMMAR ONE',1),said('OWN TEXT',1,written=True)])
        self.c=dict(id='c',name='Alex',language='English',locale='en-US',level='B1',goals='',prompt='',lessons=[self.l],words=[],errors=[],strictness=3)
    def test_each_step_has_its_own_talk(self):
        text=tutor.prompt('grade',self.c,self.l,dict(answer='x'))
        for part in ('GRAMMAR ONE','answer 2 of 2','Do not return to the questions of the warm-up'): self.assertIn(part,text)
        for part in ('OLD WARMUP','NEW WARMUP'): self.assertNotIn(part,text)
        text=tutor.prompt('grade',self.c,{**self.l,'index':0},dict(answer='x'))
        for part in ('OLD WARMUP','NEW WARMUP','answer 3 in this stage'): self.assertIn(part,text)
        self.assertIn('GRAMMAR ONE',tutor.prompt('grade',self.c,{**self.l,'kind':'free','index':0},dict(answer='x')))
    def test_claude_takes_the_place_of_chatgpt(self):
        good=json.dumps(dict(feedback='Good.',success=True,complete=True,summary='ok',error=None,word=None))
        lists={'Claude':dict(time=time.time(),models=[dict(id=x,name=x) for x in ('claude-opus-5-6','claude-sonnet-5','claude-sonnet-5-6','claude-haiku-5-5')])}
        with tempfile.TemporaryDirectory() as tmp, patch.object(academy,'ROOT',Path(tmp)), patch.object(academy,'attempts',set()):
            academy.init(); academy.put('catalogue',lists)
            state=dict(mode='plan',provider='OpenAI',tutor='Claude',courses=[self.c])
            ask=lambda n: academy.route('ask',dict(action='grade',request=f'r{n}',rev=1,cid='c',lid='l',answer='x'))
            with patch.object(academy,'current',return_value=(1,state)), patch.object(academy,'bill') as billed, \
                 patch.object(academy.ai,'completion',return_value=(good,{})) as claude, patch.object(academy.plan,'complete',return_value=(good,{})) as plan:
                with patch.object(academy.ai,'key',return_value='k'): self.assertTrue(ask(1)['complete'])
                self.assertEqual((claude.call_args.args[:3],plan.call_count),(('Claude','claude-sonnet-5-6','k'),0))
                with patch.object(academy.ai,'key',return_value=''): ask(2)  # the key was removed
                state.pop('tutor')
                with patch.object(academy.ai,'key',return_value='k'): ask(3)
                self.assertEqual((claude.call_count,plan.call_count,billed.call_count),(1,2,3))

class ClaudePlanTest(unittest.TestCase):
    """Claude through the learner's own subscription. The program is replaced here, nothing is called."""
    def setUp(self):
        tmp=tempfile.TemporaryDirectory(); self.addCleanup(tmp.cleanup)
        for change in (patch.object(academy,'ROOT',Path(tmp.name)),patch.object(academy,'attempts',set()),
                       patch.object(claude_code,'program',lambda: 'claude.exe'),patch.object(claude_code.subprocess,'run',self.answer)):
            change.start(); self.addCleanup(change.stop)
        academy.init()
        self.calls=[]; self.status=dict(loggedIn=True,authMethod='claude.ai',subscriptionType='pro',email='a@b.c'); self.reply=dict(is_error=False,result='Hello')
    def answer(self,command,**options):
        self.calls.append((command,options))
        found=self.status if command[1]=='auth' else self.reply
        if isinstance(found,Exception): raise found
        return subprocess.CompletedProcess(command,0,found if isinstance(found,bytes) else json.dumps(found).encode())
    def act(self,act): return academy.route('claude',dict(act=act))['claude']
    def test_nothing_runs_before_it_is_switched_on(self):
        self.assertEqual((academy.info()['claude']['connected'],self.calls),(False,[]))
        with self.assertRaisesRegex(providers.Problem,'CLAUDE_SIGNIN'): claude_code.complete(academy,'x')
        found=self.act('check')
        self.assertEqual((found['signed'],found['plan'],found['connected']),(True,'pro',False))
        with self.assertRaisesRegex(providers.Problem,'CLAUDE_SIGNIN'): claude_code.complete(academy,'x')
        self.assertTrue(self.act('on')['connected'])
        self.assertNotIn('a@b.c',json.dumps(academy.get('claudePlan',{})))
        calls=len(self.calls); academy.info(); self.assertEqual(len(self.calls),calls)
        self.assertFalse(self.act('off')['connected'])
    def test_only_a_subscription_counts(self):
        for status in (dict(loggedIn=False,authMethod='none'),dict(loggedIn=True,authMethod='api_key'),b'no json'):
            self.status=status
            with self.assertRaisesRegex(providers.Problem,'CLAUDE_SIGNIN'): self.act('on')
        with patch.object(claude_code,'program',lambda: None):
            self.assertFalse(self.act('check')['installed'])
            for act in ('on','login'):
                with self.assertRaisesRegex(providers.Problem,'CLAUDE_MISSING'): self.act(act)
    def test_request(self):
        self.act('on'); self.reply=dict(is_error=False,result='Привет',usage=dict(input_tokens=5,cache_read_input_tokens=7,output_tokens=3))
        extra=dict(ANTHROPIC_API_KEY='paid',ANTHROPIC_BASE_URL='x',CLAUDECODE='1',CLAUDE_CODE_USE_BEDROCK='1',CLAUDE_CONFIG_DIR='kept')
        with patch.dict(os.environ,extra): text,usage=claude_code.complete(academy,'Вопрос','opus',timeout=9)
        command,options=self.calls[-1]
        self.assertEqual((text,usage),('Привет',dict(provider='Claude plan',model='opus',inp=12,out=3)))
        self.assertEqual((options['input'].decode(),options['timeout']),('Вопрос',9))
        self.assertNotIn('Вопрос',command)
        self.assertEqual({k for k in options['env'] if k.upper().startswith(('ANTHROPIC','CLAUDE'))},{'CLAUDE_CONFIG_DIR'})
        self.assertEqual((command[command.index('--tools')+1],command[command.index('--model')+1],list(options['cwd'].iterdir())),('','opus',[]))
        claude_code.complete(academy,'x','haiku'); self.assertNotIn('--effort',self.calls[-1][0])
        with self.assertRaisesRegex(providers.Problem,'CONFIG'): claude_code.complete(academy,'x','--help')
    def test_errors(self):
        self.act('on')
        for reply,code in ((dict(is_error=True,result="You've hit your limit · resets 3pm"),'CLAUDE_LIMIT'),(dict(is_error=True,api_error_status=429,result='x'),'CLAUDE_LIMIT'),
                           (dict(is_error=True,api_error_status=529,result='Overloaded'),'BUSY'),(dict(is_error=True,result='Other'),'NETWORK'),(dict(result='No mark'),'NETWORK'),
                           (b'','NETWORK'),(b'[]','NETWORK'),(dict(is_error=False,result=' '),'FORMAT'),(subprocess.TimeoutExpired('claude',1),'NETWORK'),
                           (dict(is_error=True,result='Not logged in · Please run /login'),'CLAUDE_SIGNIN')):
            self.reply=reply
            with self.subTest(code=code,reply=str(reply)), self.assertRaises(providers.Problem) as caught: claude_code.complete(academy,'x')
            self.assertEqual(str(caught.exception),code)
        self.assertFalse(academy.info()['claude']['connected'])
    def test_tutor(self):
        self.act('on'); self.reply=dict(is_error=False,result=json.dumps(dict(feedback='Good.',success=True,complete=True,summary='ok',error=None,word=None)))
        case=TutorTest(); case.setUp()
        state=dict(mode='plan',provider='OpenAI',tutor='ClaudePlan',tutorModel='opus',courses=[case.c])
        ask=lambda n: academy.route('ask',dict(action='grade',request=f'p{n}',rev=1,cid='c',lid='l',answer='x'))
        with patch.object(academy,'current',return_value=(1,state)), patch.object(academy.plan,'complete',return_value=(self.reply['result'],dict(provider='ChatGPT',inp=1,out=1))) as plan:
            self.assertTrue(ask(1)['complete']); self.assertIn('opus',self.calls[-1][0])
            state['tutorModel']='unknown'; ask(2); self.assertIn('sonnet',self.calls[-1][0])
            self.assertEqual(plan.call_count,0)
            self.act('off'); ask(3); self.assertEqual(plan.call_count,1)

class AcademyTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        base=Path(self.tmp.name)
        home=patch.object(academy,'ROOT',base)
        home.start()
        self.addCleanup(home.stop)
        academy.init()
        self.state=json.loads(subprocess.check_output(['node','-e',
            "eval(require('fs').readFileSync('seed.js','utf8')+';console.log(JSON.stringify(fresh()))')"],
            cwd=academy.BASE/'web'))
        self.c=self.state['courses'][0]
        self.l=self.c['lessons'][0]
        self.l.update(started=True,draft='=notAFormula',seconds=61,hint=True)
        self.c['activity']['2026-12-01']=61
        self.c['words']=[dict(term='=1+1',meaning='выражение',example='example',due=2,hits=0)]
    def test_revision(self):
        d=dict(state=self.state,rev=0)
        self.assertEqual(academy.route('save',d)['rev'],1)
        with self.assertRaisesRegex(providers.Problem,'CONFLICT'): academy.route('save',d)
        self.assertEqual(academy.current()[1],self.state)
    def test_folder_selection(self):
        self.addCleanup(academy.sync.clear)
        root=academy.ROOT/'Проверка выбора'
        folder=root/'Уроки английского'
        folder.mkdir(parents=True)
        (root/'Не папка.txt').write_text('test')
        academy.route('save',dict(state=self.state,rev=0))
        view=academy.route('folders',dict(path=str(root)))
        self.assertEqual(view['folders'],[folder.name])
        self.assertEqual(academy.route('folders',dict(path=str(folder)))['parent'],view['path'])
        self.assertFalse(academy.info()['folder'])
        self.assertFalse((folder/'English Academy').exists())
        with patch('academy.choose',side_effect=AssertionError('no external picker')):
            result=academy.route('folder',dict(path=str(folder)))
        self.assertEqual(result['backup']['status'],'ok')
        self.assertEqual(result['folder'],str(folder.resolve()))
        course=office.output(folder,self.c)
        self.assertEqual(office.restore(course/'Профиль ученика.docx'),self.c)
        self.assertTrue((course/'Мой прогресс.xlsx').is_file())
        for path in ('',None,'relative',str(root/'Не папка.txt'),str(root/'missing')):
            with self.assertRaisesRegex(providers.Problem,'FOLDER_PATH'):
                academy.route('folder',dict(path=path))
        with patch('office.export',side_effect=PermissionError()):
            with self.assertRaisesRegex(providers.Problem,'FOLDER_WRITE'):
                academy.route('folder',dict(path=str(root)))
        self.assertEqual(academy.get('folder'),str(folder.resolve()))
        self.assertEqual(academy.current()[1],self.state)
    def test_word_excel(self):
        office.export(academy.ROOT,self.c,[],{})
        p=office.output(academy.ROOT,self.c)
        self.assertTrue(all(x.suffix in ('.docx','.xlsx') for x in p.rglob('*') if x.is_file()))
        self.assertEqual(office.restore(p/'Профиль ученика.docx'),self.c)
        self.assertEqual(load_workbook(p/'Мой словарь.xlsx').active['A2'].data_type,'s')
        self.assertEqual(load_workbook(p/'Мой прогресс.xlsx').active['B2'].value,1.02)
        with self.assertRaises(providers.Problem): office.restore(p/'Мой прогресс.xlsx')
    def test_trainer(self):
        scenes=json.loads(subprocess.check_output(['node','-e',
            """eval(require('fs').readFileSync('trainer.js','utf8')+
            ';let C={lessons:[]};for(let i=0;i<6;i++)C.lessons.push({...localTrainer(),kind:"trainer"});console.log(JSON.stringify(C.lessons))')"""],
            cwd=academy.BASE/'web'))
        self.assertEqual(len(set(s['title'] for s in scenes)),6)
        for scene in scenes:
            data=tutor.validate('trainer_topic',json.dumps(scene),{}, {})
            self.assertEqual(len(data['words']),4)
        with self.assertRaises(providers.Problem):
            tutor.validate('trainer_topic',json.dumps({**scene,'tasks':[]}),{}, {})
        self.assertIn('a lost suitcase',tutor.prompt('trainer_topic',self.c,{},dict(topic='a lost suitcase')))
        l=dict(**data,id=str(uuid4()),index=0,turns=0,seconds=15,when='20.12.2026 16:30',level='B1',
               kind='trainer',started=True,done=False,chat=[],question=data['tasks'][0]['ask'],
               liveStyle=dict(persona='mia',pace='slow',accent='au'),homework='')
        self.c['lessons'].append(l)
        academy.route('save',dict(state=self.state,rev=0))
        with patch.object(academy.live,'start') as call:
            academy.route('ask',{**self.live_request(),'lid':l['id']})
        session=live.config(*call.call_args.args[:2])
        self.assertEqual(session['audio']['output']['voice'],'pearl')
        self.assertIn('Speak first now',str(session['input']))
        self.assertIn(l['question'],session['input'][-1]['content'][0]['text'])
        self.assertIn(tutor.correction_policy(self.c,True),session['instructions'])
        self.assertNotIn(lesson_start.OPENING,session['instructions'])
        l['chat']=[dict(role='teacher',text=l['question']),dict(role='me',text='I go yesterday')]
        self.assertIn('Resume from the history',str(live.config(self.c,l)['input']))
        review=dict(summary='Повторите Past Simple.',errors=[
            dict(original=x,better='I went yesterday',why='Past Simple') for x in ('I go yesterday','Imaginary answer')])
        l.update(tutor.validate('trainer_review',json.dumps(review),{},l))
        l['corrections']=l.pop('errors')
        self.assertEqual(len(l['corrections']),1)
        l.update(done=True,turns=1)
        office.export(academy.ROOT,self.c,[],{})
        p=office.output(academy.ROOT,self.c)
        folder=p/'Разговорный тренажёр'
        self.assertEqual(load_workbook(folder/'Журнал.xlsx').active['B2'].value,l['title'])
        self.assertEqual(load_workbook(p/'Программа обучения.xlsx').active.max_row,33)
        doc=office.Document(next(folder.glob('*.docx')))
        self.assertIn('I went yesterday',' '.join(x.text for x in doc.paragraphs))
        self.assertEqual(office.restore(p/'Профиль ученика.docx'),self.c)

    def test_teaching(self):
        self.assertEqual(len(self.c['lessons']),32)
        for bad in ['{}','{"success":"true"}','null','<script>']:
            with self.assertRaises(providers.Problem): tutor.validate('grade',bad,{},self.l)
        for gone in ('outline','plan'):
            with self.assertRaisesRegex(providers.Problem,'CONFIG'): tutor.prompt(gone,self.c,self.l,{'count':1})
        q=tutor.prompt('live',self.c,self.l,{})
        self.assertIn(self.l['question'],q)
        self.assertNotIn(self.l['draft'],q)
        self.assertNotIn('Ученик',q)
        self.c['name']='Анна'
        for action in ('live','grade'):
            self.assertIn('Анна',tutor.prompt(action,self.c,self.l,{}))
    def test_workbook(self):
        self.assertIn(lesson_start.OPENING,live.config(self.c,self.l)['instructions'])
        self.assertIn('single fresh check-in',str(live.config(self.c,self.l)['input']))
        self.l['index']=1
        self.assertIn('without a fresh greeting',str(live.config(self.c,self.l)['input']))
        self.assertIn('translate',live.teaching(self.c,self.l))
        self.assertEqual(tutor.lesson_plan(self.l)['activitiesPerStep'],[1,1,2,2,2,2])
        self.l['index']=2
        self.l['rounds']={'2':1}
        self.assertEqual(tutor.current_task(self.l),self.l['tasks'][2]['followup'])
        self.assertIn(self.l['tasks'][2]['followup']['ask'],tutor.prompt('grade',self.c,self.l,{}))

    def test_language_policy(self):
        policies=academy.route('state',{})['languagePolicies']
        self.assertEqual(list(policies),['A1-zero','A1','A2','B1','B2','C1','C2'])
        levels=tutor.level_rules()
        for level,text in policies.items():
            self.assertTrue(text.startswith(levels[level]['tutor']))
            self.assertIn('{base}',text)
            self.assertIn('exact spelling',text)
        self.assertIn('No personal small talk',policies['A1'])
        self.assertNotIn('No personal small talk',policies['A2'])
        self.c.update(language='French',baseLanguage='Russian',level='A1')
        self.assertEqual(tutor.lesson_level(self.c,{'zeroStart':True}),'A1-zero')
        self.assertEqual(tutor.lesson_level(self.c,{'level':'B2'}),'B2')
        self.l.pop('level',None)
        policy=tutor.language_policy(self.c,self.l)
        self.assertIn('in Russian',policy)
        self.assertNotIn('{',policy)
        session=live.config(self.c,self.l)
        for text in (tutor.prompt('live',self.c,self.l,{}),tutor.prompt('grade',self.c,self.l,{}),session['instructions']):
            self.assertIn(policy,text)
            self.assertNotIn('Short Russian translation only on request',text)
            self.assertNotIn('Teach in the target language',text)
        self.assertIn(lesson_start.BEGINNER_OPENING,session['instructions'])
        self.assertIn('No personal check-in',str(session['input']))
        self.assertNotIn('check-in about their day',str(session['input']))
        self.assertNotIn('Speak first in the target',str(live.config(self.c,{**self.l,'plan':None})['input']))
        with patch.object(tutor.content_engine,'DIRECTORY',academy.ROOT/'missing'):
            self.assertIn('in Russian',tutor.language_policy(self.c,self.l))
            self.assertEqual(len(tutor.language_policies()),7)

    def test_grade_translation(self):
        reply=dict(success=True,complete=False,summary='OK',feedback='Good',next='What is it?',nextRu='Что это?')
        self.assertEqual(tutor.validate('grade',json.dumps(reply),{},self.l)['nextRu'],'Что это?')
        with self.assertRaises(providers.Problem): tutor.validate('grade',json.dumps({**reply,'nextRu':5}),{},self.l)
        for level,asked in (('A1',True),('A2',True),('B1',False)):
            self.l['level']=level
            self.assertEqual('"nextRu"' in tutor.prompt('grade',self.c,self.l,{}),asked)

    def test_practice_check(self):
        self.l['index']=1
        self.l['exercises'][0]['why']='After when, use the past simple.'
        self.c['baseLanguage']='French'
        text=tutor.prompt('practice',self.c,self.l,dict(index=0,answer='We were waiting when the rain started'))
        for part in ('keeps the meaning','word order','missing accents','decisive error','in the base language',
                     'After when, use',json.dumps(self.l['plan']['grammar'],ensure_ascii=False)[1:-1],'the rain started'):
            self.assertIn(part,text)
        self.assertNotIn('in Russian',text)

    def generated(self,level='B1'):
        q=lambda i,**more:dict(id=i,kind='fact',prompt='Question '+i,options=['yes','no','maybe'],answers=['SECRETKEY'+i],
                               evidence=dict(turn=0,paragraph=0,quote='SECRETQUOTE'),**more)
        def round_(stage,n):
            task=dict(ask=f'Do task {stage} {n}',ru='Задание',hint='Cue',audio='')
            if stage==2:
                task['listening']=dict(speakers=[],turns=[dict(speaker='Ann',text=f'Script {n}')],questions=[q(f'a{n}')],recordingId='x')
                task['audio']=f'Ann: Script {n}'
            if stage in (3,5): task['steps']=['Say why','Agree a time','Confirm']
            if stage==4:
                task['reading']=dict(title='Note',paragraphs=[f'Text {n}'],questions=[q(f'r{n}')],writing=dict(
                    prompt='Reply',purpose='Arrange',audience='A friend',criteria=['Gives a time'],useful=['See you'],words=[80,120]))
            return task
        tasks=[{**round_(i,1),**({'followup':round_(i,2)} if i>=2 else {})} for i in range(6)]
        tasks[0]['lexical']=[dict(id='x1',kind='lex',prompt='A ___ train',answers=['SECRETLEX'],termId='w1',cue='прямой')]
        exercises=[dict(id=f'c{i}',kind='choice' if i<10 else 'gap',prompt=f'Item {i} ___',answers=['alpha' if i<10 else 'SECRETITEM'],
                        why='WHY'+str(i),**({'options':['alpha','other']} if i<10 else {})) for i in range(20)]
        return dict(id=str(uuid4()),kind='course',title='Trains',goal='Цель',goalEN='Goal',level=level,zeroStart=False,homework='Write',
            contentVersion=2,contentRevision='r',contentLanguages=dict(language='English',baseLanguage='Russian',locale='en-US'),
            curriculum=dict(id='t',ordinal=1,reviewOf=[],buildsOn=[],targets=['t'],scenario='s',link='Связь с уроком',linkEN='Link'),
            corePerSet=5,stageMinutes=[11,14,7,8,14,6],writingWords=[80,120],
            plan=dict(grammar='Past',grammarEN='Past',lexis='Поезда',lexisEN='Trains',rule='Правило\nещё',ruleEN='Rule',example='Ex'),
            words=[dict(id='w1',term='direct train',meaning='прямой поезд',example='A direct train.',translation='Поезд',status='new',variants=[],practiceRefs=['x1'])],
            exercises=exercises,practiceTransfer=dict(prompt='Tell a story',criteria=['Uses past']),tasks=tasks,
            index=0,seconds=0,done=False,chat=[],question='Do task 0 1',draft='',hint=False,started=True)

    def test_tutor_material(self):
        l=self.generated()
        seen=[]
        for stage in range(6):
            l['index']=stage
            text=tutor.prompt('grade',self.c,l,{})+live.teaching(self.c,l)+str(live.config(self.c,l))
            self.assertNotIn('SECRET',text)
            self.assertNotIn('WHY',text)
            self.assertIn('Never read a listening script aloud',text)
            seen.append(tutor.study_task(l))
        self.assertEqual(seen[3]['steps'][0],'Say why')
        self.assertEqual([x.get('roleplayFacts') for x in seen],[None,None,None,'s',None,None])
        self.assertEqual(seen[4]['reading']['writing']['words'],[80,120])
        self.assertEqual(seen[4]['reading']['writing']['useful'],['See you'])
        self.assertEqual(seen[2]['listeningQuestions'][0]['options'],['yes','no','maybe'])
        self.assertEqual(seen[1]['independentTask']['prompt'],'Tell a story')
        l.update(index=1,practice=dict(index=0,items={'0':dict(text='a',ok=True)}))
        self.assertEqual(tutor.exercise_context(l)['why'],'WHY0')
        l.update(index=2,practice={})
        self.assertIn('Never read or reveal',str(live.config(self.c,l)['input']))
        self.assertNotIn('minutesForEachStage',tutor.context(self.c,l))
        self.assertIn('no planned length',live.teaching(self.c,l))
        self.assertNotIn('minutes across',live.teaching(self.c,l))
        l.pop('stageMinutes')
        legacy={**self.l,'index':2}
        self.assertIn('Never read or reveal',str(live.config(self.c,legacy)['input']))
        l['index']=4
        self.assertIn('criterion by criterion',tutor.prompt('grade',self.c,l,dict(written=True)))

    def test_listening_script_held_back(self):
        l=self.generated()
        l.update(index=2,question='Do task 2 1')
        def texts():
            return [live.teaching(self.c,l),tutor.prompt('live',self.c,l,{}),tutor.prompt('live_help',self.c,l,{}),
                    str(live.config(self.c,dict(kind='intro',chat=[],target=l,guide=academy.welcome.guide(self.c,'en'))))]
        def hidden(script):
            for text in texts():
                self.assertNotIn(script,text)
                self.assertNotIn('profile field passage is',text)
        def sent(script):
            self.assertEqual(live.teaching(self.c,l).count(script),1)
            self.assertIn('profile field passage is',live.teaching(self.c,l))
            for text in texts(): self.assertIn(script,text)
        hidden('Script')
        self.assertIn('Script 1',tutor.prompt('grade',self.c,l,{}))
        l['script']=True
        sent('Script 1')
        l.update(script=False,activityWork={'2':dict(listening={'a1':dict(text='yes',feedback='Correct')})})
        sent('Script 1')
        l['rounds']={'2':1}
        hidden('Script')
        l['activityWork']['2b']=dict(listening={'a2':dict(text='no',feedback='Again')})
        sent('Script 2')
        legacy={**self.l,'index':2}
        script=legacy['tasks'][2]['audio']
        self.assertNotIn(script,live.teaching(self.c,legacy))
        self.assertNotIn(script,tutor.prompt('live',self.c,legacy,{}))
        self.assertIn(script,live.teaching(self.c,{**legacy,'kind':'demo'}))

    def test_live_busy_retry(self):
        academy.route('save',dict(state=self.state,rev=0))
        academy.put('live_options',dict(enabled=True,key='sealed',budget=100))
        now=[1000.0]
        with patch('providers.protect',return_value='test'),patch('live.create',return_value='v=0') as create, \
             patch('live.time.monotonic',lambda:now[0]),patch.object(academy.live,'active',None):
            academy.route('ask',{**self.live_request(),'client':'tab-a'})
            other={**self.live_request(),'client':'tab-b'}
            with self.assertRaisesRegex(providers.Problem,'LIVE_BUSY'): academy.route('ask',other)
            create.assert_called_once()
            now[0]+=26
            self.assertEqual(academy.route('ask',other)['sdp'],'v=0')
            with self.assertRaisesRegex(providers.Problem,'REPEAT'): academy.route('ask',other)
            academy.route('live/meter',dict(request=other['request'],seconds=16,finish=True,confirmed=True))

    def test_content_check(self):
        l=self.generated('A2')
        l.update(index=2)
        ask=lambda **d:tutor.prompt('content_check',self.c,l,dict(answer='yes',**d))
        self.assertIn('expected language is the target',ask(section='listening',item='a1'))
        l['level']='A1'
        self.assertIn('equally valid',ask(section='listening',item='a1'))
        l['index']=1
        self.assertIn('one criterion at a time',ask(section='transfer'))

    def test_waiting_answer(self):
        """An answer that waited is judged at its own step, wherever the learner is now."""
        l=self.generated('A2')
        l.update(index=4,pending=dict(id='p',text='Unsent',spoken=True),activeDrill='gone')
        ask=lambda action,**d:tutor.prompt(action,self.c,l,dict(answer='yes',**d))
        self.assertIn('expected language is the target',ask('content_check',section='listening',item='a1',stage=2,round=0))
        self.assertIn('one criterion at a time',ask('content_check',section='transfer',stage=1))
        with self.assertRaisesRegex(providers.Problem,'CONFIG'): ask('content_check',section='listening',item='a1')
        for wrong in (dict(stage=9),dict(stage='2'),dict(stage=2,round=7)):
            with self.assertRaisesRegex(providers.Problem,'CONFIG'): ask('content_check',section='listening',item='a1',**wrong)
        l['index']=0
        self.assertIn('This is a written reply',ask('grade',written=True,stage=4,round=0))
        self.assertIn(l['exercises'][3]['prompt'],ask('practice',index=3,stage=1))

    def test_short_fault_is_tried_twice(self):
        log=academy.ROOT/'faults.log'
        log.unlink(missing_ok=True)
        with patch('academy.time.sleep'):
            replies=[providers.Problem('NETWORK'),'ok']
            def send():
                x=replies.pop(0)
                if isinstance(x,Exception): raise x from OSError('reset')
                return x
            self.assertEqual(academy.twice(send),'ok')
            self.assertRegex(log.read_text('utf-8'),r'NETWORK < OSError: reset')
            for code,left in (('LIMIT',1),('BUSY',0)):
                replies[:]=[providers.Problem(code),providers.Problem(code)]
                with self.assertRaisesRegex(providers.Problem,code): academy.twice(send)
                self.assertEqual(len(replies),left)
        for n in range(230): academy.fault(providers.Problem('NETWORK'))
        self.assertEqual(len(log.read_text('utf-8').splitlines()),200)
        with self.assertRaises(providers.Problem) as caught: plan.consume([b'data: {}\n'])
        self.assertIn('ended early',str(caught.exception.__cause__))

    def test_adapt_and_drills(self):
        l=self.generated()
        l.update(index=2,rounds={'2':1},zeroStart=True,level='A1')
        engine=tutor.content_engine
        with patch.object(engine,'adapt_prompt',return_value='adapt',create=True) as ap, \
             patch.object(engine,'accept_adaptation',return_value=dict(ask='new'),create=True) as aa:
            self.assertEqual(tutor.prompt('adapt',self.c,l,dict(level='A1')),'adapt')
            first={k:v for k,v in l['tasks'][2].items() if k!='followup'}
            ap.assert_called_once_with(self.c,l,l['tasks'][2]['followup'],[first],'A1-zero')
            self.assertEqual(tutor.validate('adapt','raw',dict(level='B1'),l,self.c),dict(ask='new'))
            aa.assert_called_once_with('raw',self.c,l,l['tasks'][2]['followup'],[first],'B1')
            with self.assertRaisesRegex(providers.Problem,'CONFIG'): tutor.prompt('adapt',self.c,l,dict(level='Z9'))
        with patch.object(engine,'drill_prompt',return_value='drill',create=True) as dp, \
             patch.object(engine,'accept_drill',return_value=[1],create=True) as ad:
            self.assertEqual(tutor.prompt('drills',self.c,self.l,dict(focus='grammar')),'drill')
            kinds=list(tutor.DRILL_KINDS['grammar'])
            known=[x['prompt'] for x in self.l['exercises']]
            dp.assert_called_once_with(self.c,self.l,'grammar',kinds,known)
            self.assertEqual(tutor.validate('drills','raw',dict(focus='grammar'),self.l),[1])
            ad.assert_called_once_with('raw',self.l,kinds,known)
            with self.assertRaisesRegex(providers.Problem,'CONFIG'): tutor.prompt('drills',self.c,self.l,dict(focus='x'))

    def test_generated_lesson_storage(self):
        l=self.generated()
        l.update(index=4,practice=dict(index=0,items={'0':dict(text='x',ok=False)}),
                 activityWork={'2':dict(listening={'a1':dict(text='yes',feedback='ok')})})
        self.c['lessons'].append(l)
        academy.route('save',dict(state=self.state,rev=0))
        office.export(academy.ROOT,self.c,[],{})
        p=office.output(academy.ROOT,self.c)
        self.assertEqual(office.restore(p/'Профиль ученика.docx'),self.c)
        text='\n'.join(x.text for x in office.Document(next((p/'Уроки').glob('Trains*'))).paragraphs)
        for part in ('Связь с уроком','Say why','yes / no / maybe','Полезные фразы: See you','Объём: 80–120','Почему: WHY0'):
            self.assertIn(part,text)
        self.assertNotIn('WHY1',text)
        import copy
        for broken in (dict(exercises=[]),dict(tasks=l['tasks'][:5]),dict(plan=None),dict(stageMinutes=[1]),
                       dict(words=[dict(term='x')]),dict(exercises=[{**l['exercises'][0],'answers':[]}]*20)):
            with self.assertRaisesRegex(providers.Problem,'FORMAT'):
                academy.validate_course({**self.c,'lessons':[{**copy.deepcopy(l),**broken}]})

    def test_limits_and_timeouts(self):
        for name,data in [('OpenAI',dict(status='incomplete',output=[])),('Claude',dict(stop_reason='max_tokens',content=[])),
                          ('Gemini',dict(status='incomplete',steps=[]))]:
            with patch('providers.post',return_value=json.dumps(data)) as send:
                with self.assertRaisesRegex(providers.Problem,'FORMAT'):
                    providers.completion(name,providers.MODELS[name],'dummy','test',timeout=240)
                self.assertEqual(send.call_args.kwargs['timeout'],240)
        with patch.object(academy.plan,'ready',return_value=dict(model='m',access_token='t')), \
             patch('plan.request',return_value=('ok',{})) as req:
            self.assertEqual(academy.plan.complete('Hi',timeout=240)[0],'ok')
            self.assertEqual(req.call_args.kwargs['timeout'],240)
        with self.assertRaisesRegex(providers.Problem,'FORMAT'):
            plan.consume([b'data: {"type":"response.incomplete","response":{}}\n'])
        with self.assertRaisesRegex(providers.Problem,'NETWORK'):
            plan.consume([b'data: {}\n'],deadline=1e-9)

    def test_live_takeover(self):
        academy.route('save',dict(state=self.state,rev=0))
        academy.put('live_options',dict(enabled=True,key='sealed',budget=100))
        now=[1000.0]
        def start(client):
            d={**self.live_request(),'client':client}
            academy.route('ask',d)
            return d['request']
        def seconds():
            return sorted(x['seconds'] for x in academy.charges(self.c['id']))
        with patch('providers.protect',return_value='test'),patch('live.create',return_value='v=0'), \
             patch('live.time.monotonic',lambda:now[0]),patch.object(academy.live,'active',None):
            first=start('tab-a')
            now[0]+=20
            with self.assertRaisesRegex(providers.Problem,'LIVE_BUSY'): start('tab-b')
            with self.assertRaisesRegex(providers.Problem,'LIVE_BUSY'):
                academy.route('live/settings',dict(budget=100,enabled=True))
            second=start('tab-a')
            self.assertEqual(seconds(),[15,20])
            self.assertTrue(academy.route('live/meter',dict(request=first,seconds=25))['stop'])
            self.assertEqual(academy.live.active['uid'],second)
            academy.route('live/meter',dict(request=first,seconds=18,finish=True,confirmed=True))
            self.assertEqual(seconds(),[15,18])
            now[0]+=26
            third=start('tab-b')
            # A silent call keeps what its last heartbeat reserved; a late unconfirmed report cannot lower it.
            self.assertEqual(seconds(),[15,15,18])
            academy.route('live/meter',dict(request=second,seconds=40,finish=True))
            self.assertEqual(seconds(),[15,18,40])
            academy.route('live/meter',dict(request=third,seconds=16,finish=True,confirmed=True))
            self.assertIsNone(academy.live.active)

    def test_server_files(self):
        import http.client
        from threading import Thread
        base=academy.ROOT/'app'
        (base/'web'/'lessons').mkdir(parents=True)
        (base/'content').mkdir()
        (base/'web'/'lessons'/'en-a1-01.json').write_text('{"title":"x"}',encoding='utf-8')
        (base/'web'/'secret.json').write_text('{}')
        with patch.object(academy,'BASE',base):
            build=academy.build_id()
            (base/'content'/'levels.json').write_text('{}')
            self.assertEqual(academy.build_id(),build)
        academy.route('save',dict(state=self.state,rev=0))
        usage=dict(provider='OpenAI',model='gpt-audio-1.5',inp=5,out=9,usd=.01)
        academy.put('rates',dict(OpenAI=dict(inp=1000,out=1000)))
        with academy.LocalServer(('127.0.0.1',0),academy.Handler) as server:
            host=f'127.0.0.1:{server.server_port}'
            thread=Thread(target=server.serve_forever,daemon=True)
            thread.start()
            def call(method,path,body=None):
                con=http.client.HTTPConnection(host,timeout=5)
                con.request(method,path,body and json.dumps(body),
                            {'Origin':'http://'+host,'X-Academy':academy.TOKEN})
                res=con.getresponse()
                result=(res.status,res.headers,res.read())
                con.close()
                return result
            try:
                with patch.multiple(academy,HOST=host,ORIGIN='http://'+host):
                    for name in re.findall(r'<script defer src="(/[^"]+)"',(academy.BASE/'web'/'index.html').read_text(encoding='utf-8')):
                        self.assertEqual(call('GET',name)[0],200,name)
                    with patch.object(academy,'BASE',base):
                        self.assertEqual(call('GET','/lessons/en-a1-01.json')[2],b'{"title":"x"}')
                        for path in ('/lessons/missing.json','/lessons/../secret.json','/lessons/%2e%2e.json','/secret.json'):
                            self.assertEqual(call('GET',path)[0],404)
                    body=dict(cid=self.c['id'],lid=self.l['id'],round=0)
                    with patch('recordings.get_recording',return_value=(b'RIFFdata','windows',dict(fallback=True,usage=usage))) as make, \
                         patch('speech.client',return_value=None):
                        status,headers,raw=call('POST','/api/recording',body)
                    self.assertEqual((status,raw,headers['X-Recording'],headers['X-Recording-Note']),(200,b'RIFFdata','windows','fallback'))
                    self.assertEqual(make.call_args.args[2:],(self.l['id'],0,None))
                    self.assertEqual(academy.charges(self.c['id'])[0]['usd'],.01)
                    with patch('recordings.get_recording',side_effect=providers.Problem('TTS')),patch('speech.client',return_value=None):
                        self.assertEqual(json.loads(call('POST','/api/recording',body)[2]),{'error':'TTS'})
                    with patch('providers.key',return_value=''):
                        reply=json.loads(call('POST','/api/speech/settings',dict(source='openai'))[2])
                        self.assertEqual(set(reply['speech']),{'source','keys','rates'})
                        self.assertEqual(academy.route('status',{})['speech']['source'],'openai')
                    with patch('providers.protect',side_effect=lambda v,*a:'sealed-'+v[::-1]):
                        raw=call('POST','/api/speech/settings',dict(source='gemini',key=' new-key '))[2]
                        self.assertNotIn(b'new-key',raw)
                        self.assertEqual(academy.get('keys')['Gemini'],'sealed-yek-wen')
                    self.assertEqual(json.loads(call('POST','/api/speech/settings',dict(source='other'))[2]),{'error':'CONFIG'})
            finally:
                server.shutdown()
                thread.join(2)

    def test_strictness(self):
        self.assertEqual(tutor.strictness(self.c),3)
        for level in range(1,6):
            self.c['strictness']=level
            policy=tutor.correction_policy(self.c,True)
            self.assertIn(f'{level}/5',policy)
            self.assertIn(policy,live.config(self.c,self.l)['instructions'])
            self.assertIn(policy,tutor.prompt('live',self.c,self.l,{}))
            # A model phrase is practised aloud at every strictness, and only in voice.
            for voiced in (live.config(self.c,self.l)['instructions'],tutor.prompt('live',self.c,self.l,{})):
                self.assertIn(tutor.REPEAT,voiced)
            self.assertNotIn(tutor.REPEAT,tutor.prompt('grade',self.c,self.l,{}))
            for action in ('grade','live_review','live_help'):
                prompt=tutor.prompt(action,self.c,self.l,{})
                self.assertIn('Never infer pronunciation',prompt)
                self.assertIn(f'{level}/5',prompt)
        self.assertIn('repeat and WAIT',policy)
        self.assertNotIn('Let other small slips pass',policy)
        self.assertEqual(tutor.strictness({'strictness':10}),3)
        err=dict(original='he go',better='he goes',why='Third person',critical=False)
        extra=dict(original='yesterday morning at',better='yesterday morning',why='Remove at',critical=False)
        result=tutor.validate('grade',json.dumps(dict(success=False,complete=False,summary='Try again',feedback='Review both changes',next='Try again?',error=err,moreErrors=[extra])),{},self.l)
        self.assertEqual(result['moreErrors'],[extra])
        self.assertEqual(result['error'],err)
        # Written answers are corrected once, at every strictness. Only the voice tutor asks for a repeat.
        for level in range(1,6):
            self.c['strictness']=level
            prompt=tutor.prompt('grade',self.c,self.l,{})
            self.assertIn('Never ask for a rewrite',prompt)
            for old in ('keep practising until correct','Ask for a corrected sentence','request the corrected version'): self.assertNotIn(old,prompt)
        reply=dict(success=True,complete=True,summary='OK',feedback='Good',corrected='He goes.',error=err,moreErrors=[extra]*9)
        result=tutor.validate('grade',json.dumps(reply),{},self.l)
        self.assertEqual((result['corrected'],len(result['moreErrors'])),('He goes.',tutor.MISTAKES-1))
        reply=dict(success=False,feedback='Short',corrected='He goes.',errors=[err])
        self.assertEqual(tutor.validate('content_check',json.dumps(reply),dict(section='transfer'),self.l),reply)
        self.assertEqual(set(tutor.validate('content_check',json.dumps(reply),dict(section='reading'),self.l)),{'success','feedback'})
    def test_adapters(self):
        answer=dict(feedback='Good',summary='OK',next='Why?',success=True,complete=False)
        s=json.dumps(answer)
        fakes={'OpenAI':{'output':[{'type':'message','content':[{'type':'output_text','text':s}]}]},
               'Claude':{'content':[{'type':'text','text':s}]},
               'Gemini':{'steps':[{'type':'model_output','content':[{'type':'text','text':s}]}]}}
        for name,data in fakes.items():
            with patch('providers.post',return_value=json.dumps(data)) as send:
                response,usage=providers.completion(name,providers.MODELS[name],'dummy','test')
                self.assertEqual(usage['provider'],name)
                self.assertEqual(tutor.validate('grade',response,{},self.l),answer)
                self.assertNotIn('dummy',str(send.call_args.args[2]))
        with patch('providers.post',return_value='v=0') as send:
            self.assertEqual(providers.rtc('dummy',providers.VOICE,'ask one question','v=0'),'v=0')
            self.assertIn(b'ask one question',send.call_args.args[2])
    def test_claude_stream(self):
        row=lambda **data:b'data: '+json.dumps(data).encode()+b'\n'
        start=row(type='message_start',message=dict(usage=dict(input_tokens=7,output_tokens=1)))
        block=row(type='content_block_start',index=1,content_block=dict(type='text',text=''))
        thought=row(type='content_block_delta',index=0,delta=dict(type='thinking_delta',thinking='secret'))
        text=row(type='content_block_delta',index=1,delta=dict(type='text_delta',text='ok'))
        ending=lambda reason:[row(type='message_delta',delta=dict(stop_reason=reason),usage=dict(output_tokens=9)),row(type='message_stop')]
        def run(model,lines):
            with patch('urllib.request.OpenerDirector.open') as send:
                send.return_value.__enter__.return_value=lines
                return providers.completion('Claude',model,'dummy','test',max_output=48000,timeout=60),send.call_args.args[0]
        (content,usage),req=run('claude-fable-5-2',[b'event: ping\n',start,thought,block,text,text,*ending('end_turn')])
        self.assertEqual((content,usage),('okok',dict(provider='Claude',model='claude-fable-5-2',inp=7,out=9)))
        body=json.loads(req.data)
        self.assertEqual((body['stream'],body['fallbacks'],body['max_tokens'],'output_config' in body),(True,'default',48000,False))
        self.assertEqual(req.get_header('Anthropic-beta'),'server-side-fallback-2026-07-01')
        body=json.loads(run('claude-opus-5-6',[start,block,text,*ending('end_turn')])[1].data)
        self.assertEqual(body['output_config'],dict(effort='medium'))
        req=run('claude-haiku-4-5',[start,block,text,*ending('end_turn')])[1]
        self.assertEqual((set(json.loads(req.data)),req.get_header('Anthropic-beta')),({'model','max_tokens','messages','stream'},None))
        for lines,code in [([start,block,text],'NETWORK'),([start,*ending('refusal')],'REFUSED'),([start,text,*ending('max_tokens')],'FORMAT'),
                           ([start,row(type='error',error=dict(type='overloaded_error'))],'BUSY')]:
            with self.assertRaisesRegex(providers.Problem,code): run('claude-opus-5-6',lines)
    def test_chatgpt_stream(self):
        data=[b'data: {"type":"response.output_text.delta","delta":"ok"}\n']
        with self.assertRaises(providers.Problem): plan.consume(data)
        failed=b'data: {"type":"response.failed","response":{"error":{"code":"subscription_sharing_usage_limit_exceeded"}}}\n'
        with self.assertRaisesRegex(providers.Problem,'LIMIT'): plan.consume(data+[failed])
        self.assertEqual(plan.consume(data+[b'data: {"type":"response.completed","response":{}}\n'])[0],'ok')
    def test_plan_auth(self):
        config={'authorization_endpoint':plan.ISSUER+'/api/accounts/authorize',
                'token_endpoint':plan.ISSUER+'/api/accounts/oauth/token','revocation_endpoint':plan.ISSUER+'/api/accounts/oauth/revoke'}
        account=academy.plan
        with patch('plan.discover',return_value=config),patch('plan.protect',side_effect=lambda value,*a:value),patch('plan.request') as req:
            transaction=parse_qs(urlsplit(account.start()['url']).query)
            self.assertEqual(transaction['client_id'],[plan.DYNAMIC])
            self.assertIn('code_challenge',transaction)
            with self.assertRaises(providers.Problem):account.callback_result(dict(state='wrong',code='fake'))
            req.assert_not_called()
            callback=dict(state=transaction['state'][0],code='test-only',client_id='client-A')
            token=dict(access_token='stub-access',refresh_token='stub-refresh',id_token='stub-id',scope=plan.SCOPE,expires_in=3600)
            req.side_effect=[token,dict(models=[dict(visibility='list',slug='demo-model')])]
            with patch('plan.verify',return_value={'sub':'learner'}) as verify:
                account.callback_result(callback)
                verify.assert_called_once_with('stub-id','client-A',transaction['nonce'][0])
            with self.assertRaises(providers.Problem):account.callback_result(callback)
            self.assertTrue(account.status()['connected'])
            self.assertNotIn('stub-',json.dumps(academy.info()))
            req.side_effect=[('OK',dict(input_tokens=7,output_tokens=3)),{}]
            text,record=account.complete('Hi')
            self.assertEqual(record['inp'],7)
            self.assertEqual(req.call_args.args[0],plan.RESOURCE+'/responses')
            self.assertTrue(req.call_args.kwargs['body']['stream'])
            self.assertFalse(req.call_args.kwargs['body']['store'])
            account.disconnect()
            self.assertFalse(account.status()['connected'])
    def test_adapted_final_task_without_hint(self):
        row=json.dumps(dict(ask='Tell a story',ru='Расскажите историю',hint=''))
        self.assertEqual(tutor.validate('adapt',row,{},{**self.l,'index':5})['hint'],'')
        with self.assertRaises(tutor.Problem): tutor.validate('adapt',row,{},{**self.l,'index':0})

    def test_plan_no_paid_fallback(self):
        self.state.update(mode='plan')
        academy.route('save',dict(state=self.state,rev=0))
        with patch('providers.completion') as paid,patch('providers.rtc') as live:
            for action in ('grade','live'):
                with self.assertRaises(providers.Problem):
                    academy.route('ask',dict(action=action,rev=1,cid=self.c['id'],lid=self.l['id'],request=self.l['id']+action))
            paid.assert_not_called()
            live.assert_not_called()
    def live_request(self):
        return dict(request=str(uuid4()),action='duplex',rev=1,cid=self.c['id'],lid=self.l['id'],
                    sdp='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n')

    def test_greeting_variants(self):
        lines=[lesson_start.demo_greeting('dima',{'greetingIndex':i})
               for i in range(len(lesson_start.DEMO_GREETINGS))]
        self.assertGreaterEqual(len(set(lines)),8)
        for line in lines:
            self.assertIn('Dima',line)
            self.assertEqual(line.count('?'),1)
        self.assertNotIn('Ученик',lesson_start.demo_greeting('Ученик',{}))

    def test_demo_live(self):
        demo=json.loads(subprocess.check_output(['node','-e',
            "eval(require('fs').readFileSync('seed.js','utf8')+';console.log(JSON.stringify(demoLesson()))')"],
            cwd=academy.BASE/'web'))
        demo['greetingIndex']=3
        self.c['demo']=demo
        self.c['name']='Alex'
        academy.route('save',dict(state=self.state,rev=0))
        initial=academy.current()
        academy.put('live_options',dict(enabled=True,key='sealed',budget=100))
        request={**self.live_request(),'lid':demo['id'],'demo':True,'intro':True,
                 'welcomeTurns':[{'role':'teacher','text':'В какой ситуации хочется говорить увереннее?'}]}
        with self.assertRaises(academy.Problem):
            academy.route('ask',{**request,'request':str(uuid4()),'lid':self.l['id']})
        with patch('providers.protect',return_value='test'),patch('live.create',return_value='v=0') as create:
            academy.route('ask',request)
            try:
                session=create.call_args.args[1]
                self.assertEqual(session['model'],live.MODEL)
                for field in ['Alex',demo['plan']['grammar'],demo['plan']['lexisEN'],lesson_start.OPENING]:
                    self.assertIn(field,session['instructions'])
                self.assertIn('Stop and listen',str(session['input']))
                expected=lesson_start.demo_greeting('Alex',demo)
                self.assertIn(expected,str(session['input']))
                self.assertNotIn('увереннее',str(session))
                self.assertNotIn('WELCOME mode',str(session))
                self.assertIn('After their answer',str(session['input']))
                resumed=live.config(self.c,{**demo,'index':1})
                self.assertNotIn(expected,str(resumed['input']))
                self.assertIn('without a fresh greeting',str(resumed['input']))
            finally:
                academy.route('live/meter',dict(request=request['request'],seconds=32,finish=True,confirmed=True))
        self.assertEqual(initial,academy.current())

    def test_welcome(self):
        self.state['ui']='ru'
        self.l.update(started=False,seconds=0,draft='')
        self.c['name']='Alex'
        academy.route('save',dict(state=self.state,rev=0))
        initial=academy.current()
        visit=academy.route('welcome',dict(cid=self.c['id']))
        self.assertEqual(visit['button'],'Начать первый урок')
        self.assertEqual(visit['target'],self.l['id'])
        self.assertIn(visit['button'],visit['closing'])
        self.assertIn('Alex',visit['greeting'])
        self.assertIn('Пауза',str(visit['details']))
        academy.put('live_options',dict(enabled=True,key='sealed',budget=100))
        req={**self.live_request(),'intro':True}
        with patch('providers.protect',return_value='test'),patch('live.create',return_value='v=0') as create:
            result=academy.route('ask',req)
            try:
                session=create.call_args.args[1]
                self.assertEqual(session['model'],'gpt-live-1.2')
                self.assertIn('Russian',session['input'][0]['content'][0]['text'])
                self.assertIn(visit['closing'],session['instructions'])
                self.assertIn('BEGIN_LESSON',session['instructions'])
                self.assertIn(self.l['question'],session['instructions'])
                self.assertEqual(result['budget'],100)
            finally:
                academy.route('live/meter',dict(request=req['request'],seconds=43,finish=True,confirmed=True))
        self.assertEqual(initial,academy.current())
        self.assertEqual(academy.info()['live']['seconds'],43)
        turns=[dict(role='me',text='I like hiking.')]
        for intro in (True,False):
            req={**self.live_request(),'intro':intro,'welcomeTurns':turns}
            with patch.object(academy.live,'start') as start:
                academy.route('ask',req)
            course,lesson,_=start.call_args.args
            session=live.config(course,lesson)
            self.assertEqual(session['input'][0]['role'],'user')
            self.assertEqual(session['input'][0]['content'][0]['text'],'I like hiking.')
            self.assertIn('Resume the tour' if intro else 'tour has finished',session['input'][-1]['content'][0]['text'])
        self.assertEqual(initial,academy.current())
        self.c['current']=self.c['lessons'][2]['id']
        self.c['lessons'][2]['started']=True
        self.state['ui']='en'
        academy.route('save',dict(state=self.state,rev=1))
        visit=academy.route('welcome',dict(cid=self.c['id']))
        self.assertEqual(visit['button'],'Resume lesson')
        self.assertEqual(visit['target'],self.c['current'])
        self.assertIn(visit['button'],visit['closing'])
        self.c['lessons']=[]
        academy.route('save',dict(state=self.state,rev=2))
        self.assertEqual(academy.route('welcome',dict(cid=self.c['id']))['button'],'Choose a programme')

    def test_live_personas(self):
        catalogue=academy.route('state',{})['voiceOptions']
        self.assertEqual(len(catalogue['pace']),5)
        self.assertEqual(len(catalogue['accent']),7)
        for persona,name in [('mia','Мия'),('sam','Сэм')]:
            for accent,choice in catalogue['accent'].items():
                self.c['liveStyle']=dict(persona=persona,accent=accent,pace='fast')
                session=live.config(self.c,self.l)
                self.assertEqual(session['audio']['output']['voice'],choice[persona])
                self.assertIn(name,session['instructions'])
                self.assertIn(choice['cue'],session['instructions'])
                self.assertIn('brisk',session['instructions'])
        self.c['liveStyle']=dict(persona='mia',accent='in',pace='slow')
        guide=academy.welcome.guide(self.c,'ru')
        self.assertIn('Я Мия',guide['greeting'])
        self.assertIn('I’m Mia',academy.welcome.guide(self.c,'en')['greeting'])
        lesson=dict(kind='intro',guide=guide,target=self.l,switchVoice=True,
                    welcomeTurns=[dict(role='teacher',text='Привет! Я Сэм, ваш ИИ-репетитор.')])
        session=live.config(self.c,lesson)
        self.assertEqual(session['audio']['output']['voice'],'aabha')
        self.assertIn('feminine',session['instructions'])
        self.assertIn('Resume the tour',str(session['input']))
        self.assertNotIn('Я Сэм',str(session))
        self.assertNotIn('You are Sam',str(session))
        self.assertNotIn('Ты Сэм',str(session))
        self.assertIn('without restarting',str(live.config(self.c,{**self.l,'switchVoice':True})['input']))
        self.c['liveStyle']=dict(persona='invalid',pace=[],accent='bad')
        self.assertEqual(live.config(self.c,self.l)['audio']['output']['voice'],'meridian')

    def test_live_api_request(self):
        self.c['name']='Alex'
        session=live.config(self.c,self.l)
        self.assertEqual(session['model'],'gpt-live-1.2')
        self.assertFalse(session['store'])
        self.assertEqual(session['delegation'],dict(type='client'))
        self.assertIn('Alex',session['instructions'])
        self.assertIn(self.l['question'],session['instructions'])
        self.assertEqual(session['input'][-1]['role'],'developer')
        with patch('live.urllib.request.build_opener') as client:
            res=client.return_value.open.return_value.__enter__.return_value
            res.read.return_value=b'{"session":{"id":"test"},"transport":{"sdp":"v=0"}}'
            offer=self.live_request()['sdp']
            self.assertEqual(live.create('fake-key',session,offer),'v=0')
            request=client.return_value.open.call_args.args[0]
            self.assertEqual(request.full_url,'https://api.openai.com/v1/live/sessions')
            self.assertEqual(json.loads(request.data)['transport'],dict(type='webrtc',sdp=offer))
            self.assertNotIn(b'fake-key',request.data)
        self.l['chat']=[{'role':'me','text':'We met at school.'}]
        self.assertEqual(live.config(self.c,self.l)['input'][0]['role'],'user')

    @patch('providers.protect',side_effect=lambda value,decrypt=False:'sample-key' if decrypt else 'sealed')
    def test_live_budget(self,protect):
        academy.route('save',dict(state=self.state,rev=0))
        settings=dict(enabled=True,budget=100,key='sk-this-is-a-test-key')
        self.assertEqual(academy.info()['live']['budget'],100)
        with self.assertRaisesRegex(providers.Problem,'LIVE_CONFIG'):
            academy.route('live/settings',{**settings,'budget':101})
        with patch('live.create',return_value='v=0') as create:
            with self.assertRaisesRegex(providers.Problem,'LIVE_KEY'):academy.route('ask',self.live_request())
            create.assert_not_called()
            state=academy.route('live/settings',settings)
            self.assertNotIn(settings['key'],json.dumps(academy.info()))
            self.assertNotIn(settings['key'],json.dumps(academy.get('live_options')))
            self.assertTrue(state['enabled'])
            req=self.live_request()
            data=academy.route('ask',req)
            self.assertLessEqual(data['limit'],120000)
            self.assertEqual(data['sdp'],'v=0')
            try:
                with self.assertRaisesRegex(providers.Problem,'LIVE_BUSY'):academy.route('ask',self.live_request())
                self.assertTrue(academy.route('live/meter',dict(request='another',finish=True))['stop'])
                academy.route('live/meter',dict(request=req['request'],seconds=55))
            finally:
                for _ in range(2):academy.route('live/meter',dict(request=req['request'],seconds=60,finish=True,confirmed=True))
            self.assertEqual(academy.info()['live']['seconds'],60)
            self.assertEqual(len(academy.charges(self.c['id'])),1)
            self.assertAlmostEqual(academy.charges(self.c['id'])[0]['usd'],0.05)
            self.assertEqual(live.Live(academy.get,academy.put,academy.connect,lambda:None).status()['seconds'],60)
            office.export(academy.ROOT,self.c,academy.charges(self.c['id']),{})
            workbook=load_workbook(office.output(academy.ROOT,self.c)/'Мой прогресс.xlsx')
            self.assertEqual(workbook['Расходы']['C2'].value,live.MODEL)
            self.assertEqual(workbook['Расходы']['G2'].value,0.05)
            workbook.close()
            academy.bill('other-profile',dict(provider='GPT-Live',seconds=119931,model=live.MODEL,inp=0,out=0))
            with self.assertRaisesRegex(providers.Problem,'LIVE_LIMIT'):academy.route('ask',self.live_request())
            create.assert_called_once()
            academy.route('live/settings',dict(remove=True,budget=100))
            self.assertFalse(academy.info()['live']['configured'])

    def test_live_in_call_cutoff(self):
        academy.route('save',dict(state=self.state,rev=0))
        academy.put('live_options',dict(enabled=True,key='sealed',budget=1))
        academy.bill('other-profile',dict(provider='GPT-Live',seconds=1150,model=live.MODEL,inp=0,out=0))
        req=self.live_request()
        key=dict(request=req['request'])
        with patch('providers.protect',return_value='test'),patch('live.create',return_value='v=0'):
            reply=academy.route('ask',req)
            try:
                self.assertEqual(reply['limit'],45)
                self.assertFalse(academy.route('live/meter',dict(**key,seconds=20))['stop'])
                self.assertTrue(academy.route('live/meter',dict(**key,seconds=45))['stop'])
            finally:
                academy.route('live/meter',dict(**key,seconds=46,finish=True,confirmed=True))
            with self.assertRaisesRegex(providers.Problem,'LIVE_LIMIT'):academy.route('ask',self.live_request())
        with patch('live.date') as clock:
            from datetime import date,timedelta
            clock.today.return_value=date.today()+timedelta(days=35)
            self.assertEqual(academy.info()['live']['seconds'],0)

    def test_live_no_retry_and_review(self):
        academy.route('save',dict(state=self.state,rev=0))
        academy.put('live_options',dict(enabled=True,key='sealed',budget=100))
        with patch('providers.protect',return_value='test'),patch('live.create',side_effect=providers.Problem('LIVE_LIMIT')) as send:
            with self.assertRaisesRegex(providers.Problem,'LIVE_LIMIT'):academy.route('ask',self.live_request())
            send.assert_called_once()
        self.assertEqual(academy.info()['live']['seconds'],0)
        response=json.dumps(dict(success=None,summary='Next activity'))
        with patch.object(academy.plan,'complete',return_value=(response,dict(provider='ChatGPT',model='demo',inp=7,out=9))),patch('providers.completion') as paid:
            r=academy.route('ask',{**self.live_request(),'action':'live_review','stage':0,'answer':'I am here.'})
            self.assertEqual(r['summary'],'Next activity')
            self.assertIsNone(r['success'])
            paid.assert_not_called()
if __name__=='__main__': unittest.main()

