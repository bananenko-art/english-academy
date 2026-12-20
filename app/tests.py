"""Run with the app's interpreter. No microphone or external API access."""
import unittest, tempfile, json, sys, subprocess
from unittest.mock import patch
from pathlib import Path
import academy, providers, tutor, office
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
            with patch.multiple(academy,PORT=port,HOST=host,ORIGIN='http://'+host), \
                 patch.object(academy.webbrowser,'open') as opened, patch.object(sys,'argv',['academy.py','--open']), \
                 patch.object(academy,'init',side_effect=AssertionError('Second server started')):
                thread=Thread(target=server.serve_forever,daemon=True)
                thread.start()
                try:
                    academy.main()
                    opened.assert_called_once_with(academy.ORIGIN)
                finally:
                    server.shutdown()
                    thread.join(2)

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
        for i in range(0,32,4):
            r=tutor.validate('plan',json.dumps({'lessons':self.c['lessons'][i:i+4]}),{'count':4},{})
        self.assertEqual(len(r[2]['tasks']),6)
        for bad in ['{}','{"success":"true"}','null','<script>']:
            with self.assertRaises(providers.Problem): tutor.validate('grade',bad,{},self.l)
        q=tutor.prompt('live',self.c,self.l,{})
        self.assertIn(self.l['question'],q)
        self.assertNotIn(self.l['draft'],q)
        self.assertNotIn('Ученик',q)
        self.c['name']='Анна'
        for action in ('live','grade'):
            self.assertIn('Анна',tutor.prompt(action,self.c,self.l,{}))
    def test_workbook(self):
        rows=[dict(title=x['title'],goal=x['goal'],goalEN=x['goalEN'],**x['plan']) for x in self.c['lessons'][:4]]
        request=dict(count=4,number=33,topic='Friends')
        self.assertIn('syllabus',tutor.prompt('outline',self.c,{},request))
        outline=tutor.validate('outline',json.dumps(dict(lessons=rows)),request,{})
        params=dict(count=1,outline=outline[0])
        self.assertIn(rows[0]['grammar'],tutor.prompt('plan',self.c,{},params))
        material=json.dumps(dict(lessons=[self.l]))
        result=tutor.validate('plan',material,params,{})[0]
        self.assertEqual(result['plan'],self.l['plan'])
        self.assertEqual(result['exercises'],self.l['exercises'])
        self.assertIn(lesson_start.OPENING,live.config(self.c,self.l)['instructions'])
        self.assertIn('single fresh check-in',str(live.config(self.c,self.l)['input']))
        self.l['index']=1
        self.assertIn('without a fresh greeting',str(live.config(self.c,self.l)['input']))
        self.assertIn('translate',live.teaching(self.c,self.l))
        self.l['exercises'].pop()
        with self.assertRaises(providers.Problem):
            tutor.validate('plan',json.dumps(dict(lessons=[self.l])),params,{})
        self.assertEqual(len(result['exercises']),10)
        self.assertEqual(tutor.lesson_plan(self.l)['activitiesPerStep'],[1,1,2,2,2,2])
        self.c['baseLanguage']='French'
        self.assertIn('French',tutor.prompt('plan',self.c,{},params))
        self.assertNotIn('Russian-speaking',tutor.prompt('plan',self.c,{},params))
        self.l['index']=2
        self.l['rounds']={'2':1}
        self.assertEqual(tutor.current_task(self.l),self.l['tasks'][2]['followup'])
        self.assertIn(self.l['tasks'][2]['followup']['ask'],tutor.prompt('grade',self.c,self.l,{}))
        self.l['tasks'][2].pop('followup')
        with self.assertRaises(providers.Problem):
            tutor.validate('plan',json.dumps(dict(lessons=[self.l])),params,{})
    def test_strictness(self):
        self.assertEqual(tutor.strictness(self.c),3)
        for level in range(1,6):
            self.c['strictness']=level
            policy=tutor.correction_policy(self.c,True)
            self.assertIn(f'{level}/5',policy)
            self.assertIn(policy,live.config(self.c,self.l)['instructions'])
            self.assertIn(policy,tutor.prompt('live',self.c,self.l,{}))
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
    def test_korean_lesson_retry(self):
        self.c.update(language='Korean',level='A1',locale='ko-KR',lessons=[])
        self.state.update(mode='plan')
        academy.route('save',dict(state=self.state,rev=0))
        row=dict(title='안녕하세요',grammar='이에요/예요',lexis='Знакомство',
                 lexisEN='Greetings',goal='Представиться',goalEN='Introduce yourself')
        request=dict(action='plan',count=1,number=1,outline=row,topic='Поездка в Корею',
                     rev=1,cid=self.c['id'],request=str(uuid4()))
        final=self.l['tasks'][5]
        final.pop('hint')
        final['followup']['hint']=''
        good=json.dumps(dict(lessons=[self.l]))
        self.l['tasks'][2]['followup']['hint']=''
        bad=json.dumps(dict(lessons=[self.l]))
        record=dict(provider='ChatGPT',model='test',inp=1,out=2)
        with patch.object(academy.plan,'complete',side_effect=[(bad,record),(good,record)]) as ask:
            lesson=academy.route('ask',request)[0]
            self.assertEqual(lesson['tasks'][5]['hint'],'')
            self.assertEqual(lesson['title'],row['title'])
            self.assertIn('tasks[2].followup.hint',ask.call_args.args[0])
        with patch.object(academy.plan,'complete',return_value=(bad,record)) as ask:
            with self.assertRaises(tutor.LessonFormat):
                academy.route('ask',dict(request,request=str(uuid4())))
            self.assertEqual(ask.call_count,2)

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
        self.assertEqual(academy.route('welcome',dict(cid=self.c['id']))['button'],'Build a course')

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
                with self.assertRaisesRegex(providers.Problem,'BUSY'):academy.route('ask',self.live_request())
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

