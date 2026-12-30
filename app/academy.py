"""Single Windows user, multiple learner profiles. Loopback only."""
import os,re,sys,sqlite3,threading,time,secrets,json,webbrowser,urllib.request,collections,subprocess
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from datetime import date
from contextlib import contextmanager, closing
import providers as ai, tutor, folders, welcome, lesson_start, hashlib
from plan import Plan
from live import Live
from urllib.parse import parse_qsl
from providers import Problem

BASE=Path(__file__).resolve().parent
VERSION='1.5'
def build_id():
    digest=hashlib.sha256()
    # content/ is left out: its rules are read afresh for every draft, so editing one is not another version.
    for path in sorted([*BASE.glob('*.py'),*BASE.glob('*.ps1'),BASE/'voices.json',*(BASE/'web').glob('*')]):
        if path.is_file() and path.name!='tests.py':
            digest.update(path.relative_to(BASE).as_posix().encode())
            digest.update(path.read_bytes())
    return digest.hexdigest()[:12]

# Capture the loaded version once. Replacing files doesn't reload Python modules.
BUILD=build_id()
class DifferentVersion(Exception): pass

def check_server(status):
    if status.get('app')!='english-academy' or status.get('build')!=BUILD or build_id()!=BUILD:
        raise DifferentVersion()

ROOT=Path(os.environ.get('ACADEMY_HOME',Path(os.environ['LOCALAPPDATA'])/'English Academy'))
PORT=int(os.environ.get('ACADEMY_PORT',18743))
HOST=f'127.0.0.1:{PORT}'
ORIGIN='http://'+HOST
TOKEN=secrets.token_hex(32)
lock=threading.RLock()
sync=threading.Event()
stat={'status':'off'}
shown={'window':False} # the app has its own window, see desktop.py
attempts=set()
requests=collections.deque()
cache={}
@contextmanager
def connect():
    with closing(sqlite3.connect(ROOT/'memory.sqlite',timeout=15)) as db:
        with db:
            yield db
def init():
    ROOT.mkdir(parents=True,exist_ok=True)
    with connect() as db:
        db.execute('CREATE TABLE IF NOT EXISTS prefs(k TEXT PRIMARY KEY,v TEXT)')
        db.execute('CREATE TABLE IF NOT EXISTS history(rev INTEGER PRIMARY KEY,state TEXT)')
        db.execute('CREATE TABLE IF NOT EXISTS usage(cid TEXT,record TEXT)')
        db.execute('CREATE TABLE IF NOT EXISTS content_jobs(cid TEXT,id TEXT PRIMARY KEY,state TEXT,touched REAL,payload TEXT)')
    if get('folder'): schedule()

def get(k,default=None):
    with connect() as db:
        r=db.execute('SELECT v FROM prefs WHERE k=?',(k,)).fetchone()
        return json.loads(r[0]) if r else default
def put(k,v):
    with connect() as db: db.execute('REPLACE INTO prefs VALUES (?,?)',(k,json.dumps(v,ensure_ascii=False)))
plan=Plan(get,put,ORIGIN)
def current():
    with connect() as db:
        r=db.execute('SELECT * FROM history ORDER BY rev DESC LIMIT 1').fetchone()
        return (r[0],json.loads(r[1])) if r else (0,None)
def charges(cid):
    with connect() as db: return [json.loads(r[0]) for r in db.execute('SELECT record FROM usage WHERE cid=?',(cid,))]
def bill(cid,record):
    record.update(date=date.today().isoformat())
    rates=get('rates',{}).get(record['provider'],{})
    if 'usd' in record: pass  # priced by the caller, e.g. recorded voices
    elif 'seconds' in record:
        price=rates.get('minute',0)
        if price: record['usd']=record['seconds']/60*price
    elif rates.get('inp') and rates.get('out'):
        record['usd']=(record['inp']*rates['inp']+record['out']*rates['out'])/1e6
    with connect() as db: db.execute('INSERT INTO usage VALUES (?,?)',(cid,json.dumps(record)))
    schedule()
def schedule():
    if get('folder'):
        stat['status']='pending'
        sync.set()

live=Live(get,put,connect,schedule)

export_lock=threading.Lock()
def export_courses(folder):
    import office,content_jobs
    rev,state=current()
    if not Path(folder).is_dir(): raise Problem('FOLDER')
    files,locked=[],[]
    courses=(state or {}).get('courses',[])
    shared=any(office.in_russian(c,state.get('ui')) for c in courses)
    for c in courses:
        drafts={job['id']:job for job in content_jobs.read_jobs(sys.modules[__name__],"cid=? AND state IN ('draft','cancelled')",c['id'])}
        try: office.export(folder,c,charges(c['id']),cache,state.get('ui'),drafts,shared)
        except Problem as ex:
            if not getattr(ex,'files',None): raise
            files+=ex.files
            locked.append(ex.locked)
    if files: raise office.failure(files,all(locked))
    return rev

def select_folder(value):
    # Only commit the preference after the first Office export has succeeded.
    with export_lock:
        folder=str(folders.directory(value))
        try:
            rev=export_courses(folder)
        except OSError: raise Problem('FOLDER_WRITE')
        put('folder',folder)
        for key in ('reason','files','locked'): stat.pop(key,None)
        stat.update(status='ok',rev=rev)
        if current()[0]!=rev or sync.is_set(): schedule()
    return info()

def worker():
    while True:
        sync.wait()
        time.sleep(1)
        with export_lock:
            sync.clear()
            folder=get('folder')
            if not folder:
                stat['status']='off'
                continue
            try:
                rev=export_courses(folder)
                for key in ('reason','files','locked'): stat.pop(key,None)
                stat.update(status='pending' if sync.is_set() else 'ok',rev=rev)
                continue
            except Exception as ex:
                again=getattr(ex,'locked',False) and not stat.get('files')
                stat.update(status='pending' if again else 'error',reason=str(ex) if isinstance(ex,Problem) else type(ex).__name__,
                            files=getattr(ex,'files',[])[:5],locked=getattr(ex,'locked',False))
        sync.wait(25)
        sync.set()

def choose(mode):
    # Only the native dialog supplies a path. No user text is interpolated.
    shell=Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
    program=(BASE/'picker.ps1').read_text(encoding='utf-8')
    if mode not in ('restore','check'): raise Problem('FOLDER')
    cmd=[str(shell),'-NoProfile','-STA','-Command',"$mode='"+mode+"'\n"+program]
    res=subprocess.run(cmd,creationflags=subprocess.CREATE_NO_WINDOW,timeout=300,capture_output=True)
    if res.returncode: raise Problem('FOLDER')
    return res.stdout.decode('utf-8-sig').strip()
def info():
    secret=get('keys',{})
    import claude_code
    return dict(plan=plan.status(),claude=claude_code.view(sys.modules[__name__]),live=live.status(),folder=get('folder',''),backup=stat,keys={k:bool(secret.get(k) or os.getenv(ai.ENV[k])) for k in ai.MODELS},
                models=get('models',ai.MODELS),liveModel=get('liveModel',ai.VOICE),rates=get('rates',{}),speech=speech_status(),**shown)

def speech_status():
    import speech
    return speech.options(get,live.prefs,ai)

def recording(d):
    import speech
    from recordings import get_recording
    course=next((c for c in (current()[1] or {}).get('courses',[]) if c['id']==d['cid']),None)
    if not course: raise Problem('CONTENT: unknown recording course')
    try: wav,source,note=get_recording(ROOT,course,d['lid'],d['round'],None if d.get('local') is True else speech.client(get,live.prefs,ai),windows=d.get('natural') is not True)
    except Problem as e:
        # A failed request may still have been paid for.
        if getattr(e,'usage',None): bill(course['id'],dict(e.usage))
        raise
    if note.get('usage'): bill(course['id'],dict(note['usage']))
    headers={'X-Recording':source}
    if note.get('fallback'): headers['X-Recording-Note']='fallback'
    return wav,headers

speech_slots=threading.BoundedSemaphore(1)
def recognize(pcm):
    if not 3200<=len(pcm)<=1_600_000 or len(pcm)%2: raise Problem('VOICE')
    if not speech_slots.acquire(blocking=False): raise Problem('BUSY')
    try:
        program=(BASE/'recognize.ps1').read_text(encoding='utf-8')
        shell=Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
        result=subprocess.run([str(shell),'-NoProfile','-NonInteractive','-Command',program],
            input=pcm,capture_output=True,creationflags=subprocess.CREATE_NO_WINDOW,timeout=25)
        if result.returncode: raise Problem('VOICE')
        if not result.stdout: return {'text':'','confidence':0}
        value=json.loads(result.stdout.decode('utf-8-sig'))
        return {'text':value['Text'][:6000],'confidence':float(value['Confidence'])}
    except (OSError,ValueError,subprocess.TimeoutExpired): raise Problem('VOICE')
    finally: speech_slots.release()

summaries={}  # path of a programme file -> (time of change, size, what the list shows)
def programme_files():
    """The files in the folder of the programmes, by name."""
    import office
    folder=get('folder')
    found={}
    for name in office.PROGRAMME_FOLDERS if folder else ():
        home=office.native_path(Path(folder)/'English Academy'/name)
        for path in sorted(home.glob('*')) if home.is_dir() else ():
            if path.suffix.lower() in ('.docx','.xlsx','.json') and not path.name.startswith('~$') and path.is_file(): found.setdefault(path.name,path)
    return found

def programme_list():
    import programmes
    result=[]
    for name,path in programme_files().items():
        try:
            info_=path.stat()
            known=summaries.get(path)
            if not known or known[:2]!=(info_.st_mtime_ns,info_.st_size):
                if info_.st_size>programmes.LIMIT: continue
                try: found=programmes.summary(programmes.read_file(path.read_bytes()))
                except Problem: found=None
                known=summaries[path]=(info_.st_mtime_ns,info_.st_size,found)
            if known[2]: result.append(dict(known[2],file=name))
        except OSError: pass  # held by another program, it appears next time
    return dict(folder=get('folder') or '',files=result)

def programme_save(d):
    """A copy of one programme where the learner wants it, for example on a USB stick."""
    import programmes,office,content_jobs
    home=folders.directory(d.get('path'))
    _,state=current()
    c=next((c for c in state['courses'] if c['id']==d.get('cid')),None)
    if not c: raise Problem('PROGRAMME')
    key=str(d.get('key') or '')
    if key=='zero':  # From zero has no lessons, its phrases are the programme
        if not c.get('basics'): raise Problem('PROGRAMME')
        job=members=None
    else:
        job=next(iter(content_jobs.read_jobs(sys.modules[__name__],"cid=? AND id=? AND state IN ('draft','cancelled')",c['id'],key)),None)
        members=programmes.groups(c,built_in=True).get(key,set())
        if not members and not job: raise Problem('PROGRAMME')
    try: path=office.programme_copy(home,c,key,members,job,state.get('ui'))
    except OSError: raise Problem('FOLDER_WRITE')
    return dict(file=str(path))

def programme_load(d):
    """The content of a file. A programme that is here already keeps its ids, so only what is missing is added."""
    import base64,programmes,content_jobs
    courses=current()[1]['courses']
    c=next(x for x in courses if x['id']==d['cid'])
    try:
        if 'name' in d: raw=programme_files()[d['name']].read_bytes()
        else: raw=base64.b64decode(d['file'],validate=True)
    except (KeyError,TypeError,ValueError,OSError): raise Problem('PROGRAMME')
    text=programmes.read_file(raw)
    found=programmes.summary(text) or {}
    ident,here=found.get('id') or '',None
    for course in courses:
        if course['learnerId']!=c['learnerId'] or len(ident)<32: continue
        owns=[l.get('programme') or {} for l in course['lessons']]
        jobs=content_jobs.read_jobs(sys.modules[__name__],'cid=? AND id=?',course['id'],ident)
        if jobs and jobs[0]['state']!='dropped' or any(p.get('id')==ident for p in owns): here=dict(cid=course['id'],key=ident,exact=True)
        else:
            key=next((p['id'] for p in owns if p.get('origin')==ident),'')
            if key: here=dict(cid=course['id'],key=key,exact=False)
        if here: break
    used=set()
    for course in courses:
        if here and course['id']==here['cid']: continue
        used|={l['id'] for l in course['lessons']}|{(l.get('programme') or {}).get('id','') for l in course['lessons']}
    used|={job['id'] for job in content_jobs.read_jobs(sys.modules[__name__],'cid<>?',here['cid'] if here else '')}
    return dict(programmes.unpack(text,c,validate_course,used),here=here)

def validate_course(c):
    def uid(x): return isinstance(x,str) and re.fullmatch('[a-f0-9-]{32,36}',x)
    if not uid(c['id']) or c['schema']!=1: raise Problem('FORMAT')
    for k in ('name','language','locale','level','goals','prompt'): tutor.clean(c[k],5000)
    tutor.clean(c.get('baseLanguage','Russian'),80)
    for k in ('errors','lessons','words','scores'):
        if not isinstance(c[k],list): raise Problem('FORMAT')
    if not isinstance(c['activity'],dict): raise Problem('FORMAT')
    for l in c['lessons']:
        if l['kind']=='practice': check_practice(l)
        elif l.get('contentVersion')==2: check_generated(l)
        if not uid(l['id']) or l['kind'] not in ('course','extra','practice','free','trainer') or not 0<=l['index']<len(l['tasks'])<=6: raise Problem('FORMAT')
        if l['kind']=='trainer':
            tutor.trainer_topic(l)
            if l.get('turns') not in range(4) or l.get('liveStyle')!=welcome.voice_style(l): raise Problem('FORMAT')
            tutor.clean(l['when'],60)
        for k in ('title','question','goal'): tutor.clean(l[k])
        for t in l['tasks']: tutor.fields(t,'ask')
        for m in l['chat']:
            if m['role'] not in ('me','note','teacher') or not isinstance(m['text'],str): raise Problem('FORMAT')
        if type(l['seconds'])!=int or type(l['done'])!=bool: raise Problem('FORMAT')
    for w in c['words']: tutor.fields(w,'term meaning example')
    if 'basics' in c:
        import basics
        basics.validate(c['basics'])
    for e in c['errors']: tutor.fields(e,'original better why')
    # The Office snapshot must be serializable before a revision is accepted.
    import plistlib
    plistlib.dumps(c,fmt=plistlib.FMT_BINARY)

def check_practice(l):
    """The short lessons between the numbered ones."""
    engine=tutor.content_engine
    try:
        good=l['form'] in (*engine.ROUTES,*engine.DRILLS) and isinstance(l['after'],str)
        if l['form'] in engine.ROUTES:
            good=good and list(l['route'])==list(engine.ROUTES[l['form']]) and l['index'] in l['route'] and len(l['tasks'])==6
        else: good=good and len(l['tasks'])==4
        if not good: raise Problem('FORMAT')
        for w in l['words']: tutor.fields(w,'term meaning example')
        for t in l['tasks']:
            for r in engine.rounds_of(t):
                for q in [*r.get('lexical',[]),*r.get('listening',{}).get('questions',[])]:
                    tutor.clean(q['prompt'],9000)
                    if not q['answers']: raise Problem('FORMAT')
    except (KeyError,TypeError,AttributeError): raise Problem('FORMAT')

def check_generated(l):
    """Cheap shape check of a generated lesson. The engine validates the content itself when it is made."""
    def need(ok):
        if not ok: raise Problem('FORMAT')
    def text(value): tutor.clean(value,9000)
    def texts(value):
        need(isinstance(value,list) and value)
        for item in value: text(item)
    def answered(items):
        need(isinstance(items,list))
        for q in items:
            text(q['prompt'])
            texts(q['answers'])
            if 'options' in q: texts(q['options'])
    try:
        need(len(l['tasks'])==6 and len(l['exercises'])==20 and isinstance(l['words'],list))
        for k in ('grammar','lexis'): text(l['plan'][k])
        for w in l['words']: tutor.fields(w,'term meaning example')
        answered(l['exercises'])
        for x in l['exercises']: need(x['kind'] in ('gap','rewrite') or x['kind']=='choice' and 'options' in x)
        for t in l['tasks']:
            for r in tutor.content_engine.rounds_of(t):
                text(r['ask'])
                if 'steps' in r: texts(r['steps'])
                if 'lexical' in r: answered(r['lexical'])
                if 'listening' in r:
                    for turn in r['listening']['turns']: tutor.fields(turn,'speaker text')
                    answered(r['listening']['questions'])
                if 'reading' in r:
                    texts(r['reading']['paragraphs'])
                    answered(r['reading']['questions'])
                    text(r['reading']['writing']['prompt'])
                    texts(r['reading']['writing']['criteria'])
        if 'practiceTransfer' in l: text(l['practiceTransfer']['prompt'])
        for k,n in (('stageMinutes',6),('writingWords',2)):
            if k in l: need(len(l[k])==n and all(type(x) is int and x>=0 for x in l[k]))
        if 'corePerSet' in l: need(type(l['corePerSet']) is int)
    except (KeyError,TypeError,AttributeError): raise Problem('FORMAT')

def route(path,d):
    if path.startswith('content/'):
        import content_jobs
        return content_jobs.route(sys.modules[__name__],path[8:],d)
    if path=='recording': return recording(d)
    if path=='writers':
        import writers
        return writers.options(sys.modules[__name__],current()[1] or {})
    if path=='basics':
        import basics
        return basics.route(sys.modules[__name__],d)
    if path=='claude':
        import claude_code
        claude_code.route(sys.modules[__name__],d)
        return info()
    if path=='connect':
        import writers
        writers.connect(sys.modules[__name__],d)
        return info()
    if path=='open':
        # The window has a browser profile of its own. Other sites open in the browser where the learner is signed in.
        url=str(d.get('url') or '')
        if not re.fullmatch(r'https://[^\s"<>\\^`{|}]+',url): raise Problem('FORMAT')
        webbrowser.open(url)
        return {}
    if path=='programme/list': return programme_list()
    if path=='programme/load': return programme_load(d)
    if path=='programme/save': return programme_save(d)
    if path=='programme/folder':
        import office
        folder=get('folder')
        if not folder or not Path(folder).is_dir(): raise Problem('FOLDER')
        _,state=current()
        home=office.programme_folder(folder,any(office.in_russian(c,state.get('ui')) for c in state['courses']))
        office.native_path(home).mkdir(parents=True,exist_ok=True)
        try: os.startfile(home)
        except OSError: pass
        return {}
    if path=='speech/settings':
        import speech
        val=str(d.get('key') or '').strip()
        if val:
            if len(val)>500 or not val.isascii() or not val.isprintable(): raise Problem('KEY')
            put('keys',{**get('keys',{}),'Gemini':ai.protect(val)})
        speech.choose(put,d.get('source'))
        return info()
    if path=='state':
        rev,state=current()
        return {'rev':rev,'state':state,'version':VERSION,'build':BUILD,
                'demoGreetings':lesson_start.DEMO_GREETINGS,'voiceOptions':welcome.VOICES,
                'correctionPolicies':[tutor.correction_policy({'strictness':n},True) for n in range(1,6)],
                'languagePolicies':tutor.language_policies(),'storyCounts':tutor.story_counts(),**info()}
    if path=='status': return info()
    if path=='welcome':
        _,state=current()
        course=next(c for c in state['courses'] if c['id']==d['cid'])
        return welcome.guide(course,state.get('ui'))
    if path=='plan/start': return plan.start(d.get('new') is True)
    if path=='plan/select': return plan.select(d.get('model'))
    if path=='plan/disconnect': return plan.disconnect()
    if path=='live/settings': return live.setup(d)
    if path=='live/meter': return live.meter(d)
    if path=='usage': return charges(d['cid'])
    if path=='save':
        state=d['state']
        for c in state['courses']: validate_course(c)
        with lock,connect() as db:
            rev,_=current()
            if d['rev']!=rev: raise Problem('CONFLICT')
            db.execute('INSERT INTO history VALUES (?,?)',(rev+1,json.dumps(state,ensure_ascii=False)))
            db.execute('DELETE FROM history WHERE rev<?',(rev-12,))
        schedule()
        return {'rev':rev+1,'status':stat['status']}
    if path=='settings':
        keys=get('keys',{})
        models={}
        rates={}
        lists=get('catalogue',{})
        for p in ai.MODELS:
            val=d['keys'].get(p,'').strip()
            if val:
                if len(val)>500 or not val.isascii() or not val.isprintable(): raise Problem('KEY')
                keys[p]=ai.protect(val)
                lists.pop(p,None)
            if p in d.get('remove',[]): keys.pop(p,None)
            models[p]=ai.valid_model(d['models'][p])
            rates[p]={k:min(max(float(v or 0),0),100000) for k,v in d['rates'][p].items()}
        put('liveModel',ai.valid_model(d['liveModel']))
        put('keys',keys)
        put('catalogue',lists)
        put('models',models)
        put('rates',rates)
        return info()
    if path=='folders': return folders.browse(d.get('path',''))
    if path=='folder': return select_folder(d.get('path'))
    if path=='open':
        import office
        folder=get('folder')
        if not folder: raise Problem('FOLDER')
        c=next(c for c in current()[1]['courses'] if c['id']==d['cid'])
        p=office.output(folder,c,current()[1].get('ui'))
        if not p.is_dir(): raise Problem('FOLDER')
        os.startfile(str(p))
        return {}
    if path=='restore':
        import office
        loc=choose('restore')
        if not loc: return {}
        c=office.restore(loc)
        validate_course(c)
        return {'course':c}
    if path=='retry':
        schedule()
        return info()
    if path=='time':
        bill(d['cid'],dict(provider='OpenAI',model=get('liveModel',ai.VOICE),seconds=min(7200,max(1,int(d['seconds']))),inp=0,out=0))
        return {}
    if path!='ask': raise Problem('CONFIG')
    action=d['action']
    with lock:
        while requests and requests[0]<time.time()-60: requests.popleft()
        if len(requests)>36: raise Problem('BUSY')  # LIMIT means the allowance of the service
        rev,state=current()
        if rev!=d['rev']: raise Problem('CONFLICT')
        if d['request'] in attempts: raise Problem('REPEAT')
        attempts.add(d['request'])
        requests.append(time.time())
    c=next(c for c in state['courses'] if c['id']==d['cid'])
    l=next((l for l in c['lessons'] if l['id']==d.get('lid')), {})
    demo=c.get('demo') and c['demo']['id']==d.get('lid')
    if d.get('demo') is True and not demo: raise Problem('CONFLICT')
    if demo:
        l=c['demo']
        c={**c,'language':'English','baseLanguage':'Russian','locale':'en-US','level':'B1','lessons':[],'words':[],'errors':[],
           'goals':l['goal'],'prompt':'Give a six-minute demo for a Russian-speaking learner.'}
    elif action=='duplex' and d.get('intro') is True:
        visit=welcome.guide(c,state.get('ui'))
        if visit['target']!=d.get('lid'): raise Problem('CONFLICT')
        l=dict(kind='intro',guide=visit,chat=[],target=welcome.target(c))
    if action in ('duplex','live_review','live_help'):
        if state.get('mode')!='plan' or not l: raise Problem('CONFIG')
        if action=='duplex':
            turns=[] if l['kind']=='demo' else d.get('welcomeTurns',[])
            if not isinstance(turns,list) or len(turns)>6: raise Problem('FORMAT')
            # Keep the introduction in this connection only, outside the graded course.
            carry=[]
            for m in turns:
                if not isinstance(m,dict) or m.get('role') not in ('me','teacher'): raise Problem('FORMAT')
                text=tutor.clean(m.get('text'),320,True)
                if text: carry.append(dict(role=m['role'],text=text))
            try: return live.start(c,{**l,'welcomeTurns':carry,'switchVoice':d.get('switchVoice') is True},d)
            except Problem as e:
                # Nothing was created or billed, so the browser may retry the same request.
                if str(e)=='LIVE_BUSY':
                    with lock: attempts.discard(d['request'])
                raise
    prompt=tutor.prompt(action,c,l,d)
    if state.get('mode')=='plan':
        if action=='live': raise Problem('CONFIG')
        import claude_code
        own=state.get('tutor')=='ClaudePlan' and claude_code.view(sys.modules[__name__])['connected']
        secret=ai.key(get('keys',{}),'Claude') if state.get('tutor')=='Claude' else ''
        if own:  # the learner's own Claude subscription
            model=state.get('tutorModel')
            content,record=twice(lambda: claude_code.complete(sys.modules[__name__],prompt,model if model in claude_code.MODELS else claude_code.TUTOR,effort='low'))
        elif secret:  # the learner has put Claude in the place of ChatGPT, for example after its limit
            import writers
            content,record=ai.completion('Claude',writers.tutor_model(sys.modules[__name__],secret),secret,prompt)
        else: content,record=twice(lambda: plan.complete(prompt))
        bill(c['id'],record)
        return tutor.validate(action,content,d,l,c)
    if state.get('mode')!='api': raise Problem('CONFIG')
    if action=='live':
        return {'sdp':ai.rtc(ai.key(get('keys',{}),'OpenAI'),get('liveModel',ai.VOICE),prompt,d['sdp']),'instructions':prompt}
    p=state['provider']
    model=get('models',ai.MODELS)[p]
    content,record=ai.completion(p,model,ai.key(get('keys',{}),p),prompt)
    bill(c['id'],record)
    return tutor.validate(action,content,d,l,c)

def fault(e):
    """Why a request to the tutor failed: time, code and technical cause, never any text of the lesson."""
    parts=[str(e) if isinstance(e,Problem) else type(e).__name__]
    while (e:=e.__cause__ or e.__context__) and len(parts)<5:
        parts.append(type(e).__name__+(': '+' '.join(str(e).split())[:160] if isinstance(e,(OSError,RuntimeError)) else ''))
    try:
        path=ROOT/'faults.log'
        with lock:
            kept=path.read_text('utf-8').splitlines()[-199:] if path.exists() else []
            path.write_text('\n'.join([*kept,time.strftime('%Y-%m-%d %H:%M:%S ')+' < '.join(parts)])+'\n','utf-8')
    except OSError: pass

def twice(send):
    """Within a subscription a short fault is tried once more at once, before the learner hears of it."""
    start=time.monotonic()
    try: return send()
    except Problem as e:
        if str(e) not in ('NETWORK','BUSY') or time.monotonic()-start>20: raise
        fault(e)
    time.sleep(1)
    return send()

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def send(self,code,data,mime='application/json',headers={}):
        raw=data if isinstance(data,bytes) else json.dumps(data,ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        for name,value in headers.items(): self.send_header(name,value)
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.send_header('Content-Length',str(len(raw)))
        self.end_headers()
        try: self.wfile.write(raw)
        except OSError: pass
    def do_GET(self):
        if self.headers.get('Host')!=HOST: return self.send(403,{})
        if self.path=='/health': return self.send(200,{'app':'english-academy','build':BUILD,'version':VERSION,'voice':2,'folders':1,'intro':1,'workbook':1,'strictness':1,**shown})
        if self.path=='/guide.docx':
            from guide import FILE
            if not FILE.exists():return self.send(404,{})
            return self.send(200,FILE.read_bytes(),'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
        if self.path.split('?',1)[0]=='/auth/callback':
            status='OK'
            try:
                pairs=parse_qsl(self.path.partition('?')[2],max_num_fields=32)
                if len(dict(pairs))!=len(pairs): raise Problem('SIGNIN')
                plan.callback_result(dict(pairs))
            except Problem as e: status=str(e)
            except Exception: status='SIGNIN'
            self.send_response(303)
            self.send_header('Cache-Control','no-store')
            self.send_header('Referrer-Policy','no-referrer')
            self.send_header('Location','/#plan-'+status)
            self.end_headers()
            return
        lesson=re.fullmatch(r'/lessons/([a-z0-9-]+)\.json',self.path)
        if lesson:
            file=BASE/'web'/'lessons'/(lesson[1]+'.json')
            if not file.is_file(): return self.send(404,{})
            return self.send(200,file.read_bytes())
        name=self.path[1:] or 'index.html'
        types={'index.html':'text/html','style.css':'text/css','main.js':'text/javascript','seed.js':'text/javascript','voice.js':'text/javascript','icons.js':'text/javascript','fox.svg':'image/svg+xml','owl.svg':'image/svg+xml','capybara.svg':'image/svg+xml','raccoon.svg':'image/svg+xml','hedgehog.svg':'image/svg+xml','academy.ico':'image/x-icon'}
        types['mic.js']='text/javascript'
        types['live.js']='text/javascript'
        types['trainer.js']='text/javascript'
        types['content.js']='text/javascript'
        types['checks.js']='text/javascript'
        types['letters.js']='text/javascript'
        types['basics.js']='text/javascript'
        types['practice.js']='text/javascript'
        if name not in types:return self.send(404,{})
        self.send(200,(BASE/'web'/name).read_bytes().replace(b'__TOKEN__',TOKEN.encode()),types[name])
    def do_POST(self):
        if self.headers.get('Host')!=HOST or self.headers.get('Origin')!=ORIGIN or self.headers.get('X-Academy')!=TOKEN or not self.path.startswith('/api/'):
            return self.send(403,{})
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=40_000_000: raise Problem('SIZE')
            if self.path=='/api/speech':
                if size>1_600_000: raise Problem('SIZE')
                return self.send(200,recognize(self.rfile.read(size)))
            d=json.loads(self.rfile.read(size))
            if self.path=='/api/recording':
                wav,headers=route('recording',d)
                return self.send(200,wav,'audio/wav',headers)
            if self.path=='/api/quit':
                self.send(200,{})
                threading.Thread(target=self.server.shutdown,daemon=True).start()
                return
            self.send(200,route(self.path[5:],d))
        except Problem as e:
            if self.path=='/api/ask': fault(e)
            self.send(400,{'error':str(e)})
        except Exception as e:
            if self.path=='/api/ask': fault(e)
            if '--open' not in sys.argv:
                import traceback
                traceback.print_exc()
            self.send(400,{'error':'SAVE' if self.path=='/api/save' else 'FORMAT'})

class LocalServer(ThreadingHTTPServer):
    # On Windows SO_REUSEADDR can let two launchers share a port and split sessions.
    allow_reuse_address=sys.platform!='win32'

def serve():
    """The server, or nothing when the app is already open. Then its window comes to the front."""
    own='--open' in sys.argv
    limit=time.monotonic()+20
    while True:
        try: return LocalServer(('127.0.0.1',PORT),Handler)
        except OSError:
            local=urllib.request.build_opener(urllib.request.ProxyHandler({}))
            try:
                with local.open(ORIGIN+'/health',timeout=4) as r: status=json.load(r)
            except OSError:
                # The app is just starting or closing.
                if not own or time.monotonic()>limit: raise
                time.sleep(.5)
                continue
            check_server(status)
            if not own: return
            import desktop
            if desktop.focus(ORIGIN): return
            if not status.get('window') or time.monotonic()>limit:
                desktop.open_window(ORIGIN,ROOT)
                return
            time.sleep(.5)

def main():
    server=serve()
    if not server: return
    with server:
        init()
        threading.Thread(target=worker,daemon=True).start()
        if '--open' in sys.argv:
            import desktop
            threading.Thread(target=desktop.run,args=(ORIGIN,ROOT,shown,server.shutdown),daemon=True).start()
        # Without a window of its own the server waits for the power button. Windows can suspend background tabs for hours.
        server.serve_forever(poll_interval=.5)
        if '--open' in sys.argv: desktop.close(ORIGIN)
        # Closed from the interface: finish a pending Word and Excel copy first.
        if stat.get('status')=='pending':
            try:
                with export_lock: export_courses(get('folder'))
            except Exception: pass
if __name__=='__main__':
    try: main()
    except DifferentVersion:
        if '--open' not in sys.argv: raise
        import ctypes
        ctypes.windll.user32.MessageBoxW(0,'Уже открыта другая версия English Academy. Закройте её кнопкой выключения в правом верхнем углу и запустите приложение снова.\n\nAnother version of English Academy is open. Close it with the power button in its top right corner, then start the app again.','English Academy',48)
    except Exception as e:
        if '--open' not in sys.argv: raise
        import ctypes
        ctypes.windll.user32.MessageBoxW(0,'Не удалось открыть приложение. Запустите ещё раз файл Install English Academy.\nThe app could not be opened. Run Install English Academy again.\n\n'+type(e).__name__,'English Academy',16)

