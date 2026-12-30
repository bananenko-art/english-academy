// Headless Edge + Playwright. All requests are handled locally. No account or microphone needed.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const origin='http://127.0.0.1:18747'
const served=['','main.js','content.js','checks.js','letters.js','basics.js','practice.js','style.css','fox.svg','voice.js','live.js','trainer.js','icons.js','seed.js','mic.js']

// Stand-ins for shared functions of main.js. The application's own declarations replace them.
function stubs(){
 window.lessonLevel=l=>l.level||C.level
 window.needsSupport=()=>false
 window.taskSupport=()=>''
 window.grammarTitle=p=>p.grammar
 window.answerNote=()=>''
 window.languagePolicy=()=>''
 window.hasVoice=()=>false
 window.checkAnswer=(q,text)=>{
  const fold=x=>x.toLowerCase().replace(/[.!?’']/g,'').trim()
  return {ok:q.answers.some(a=>fold(a)===fold(text)),note:''}
 }
}

// The generation job API, with the dependencies between steps of the real engine.
function jobServer(){
 const server={jobs:{},calls:[],starts:[],reject:{},running:0,peak:0,delay:40,hold:null,publish:null,n:0}
 const parts=['words','grammar','listening','speaking','reading']
 const ready=(job,step)=>{
  if(step==='outline')return true
  const [n,part]=step.split('-')
  if(!job.done.has('outline'))return false
  if(part==='language')return true
  if(part==='skills')return job.done.has(n+'-language')
  if(part==='words')return [...Array(n-1)].every((_,i)=>job.done.has((i+1)+'-words'))
  if(part==='review')return parts.every(x=>job.done.has(n+'-'+x))
  return job.done.has(n+'-words')
 }
 server.create=d=>{
  const web=d.mode==='web',count=d.lesson||d.custom?1:4, // the length of a programme is a matter of the engine
  steps=['outline']
  for(let n=1;n<=count;n++)steps.push(...(web?['language','skills']:[...parts,...(d.review?['review']:[])]).map(x=>n+'-'+x))
  const job={data:d,web,count,steps,added:[],done:new Set(),running:new Set(),failures:{},prompts:[],used:0,state:'draft',id:'job'+(++server.n)}
  server.jobs[job.id]=job
  return job
 }
 const finished=job=>job.state!=='draft'?[]:[...Array(job.count)].map((_,i)=>i+1).filter(n=>!job.added.includes(n)&&job.steps.every(id=>!id.startsWith(n+'-')||job.done.has(id)))
 server.view=job=>({added:job.added,finished:finished(job),length:job.data.length||'',id:job.id,cid:job.data.cid,mode:job.web?'web':'plan',provider:'ChatGPT',model:'test',topic:job.data.topic,
  custom:job.data.custom,replace:job.data.lesson||'',state:job.state,revision:'r1',created:'now',
  titles:job.done.has('outline')?[...Array(job.count)].map((_,i)=>'Planned '+(i+1)):[],count:job.count,
  steps:job.steps.map(id=>({id,state:job.done.has(id)?'done':job.running.has(id)?'running':job.failures[id]?'failed':ready(job,id)?'ready':'waiting'})),
  done:job.done.size,total:job.steps.length,next:job.steps.filter(id=>!job.done.has(id)&&!job.running.has(id)&&ready(job,id)),
  parallel:job.web?1:3,used:job.used,budget:job.steps.length*2,outputLimit:12000,failures:job.failures,ready:job.state==='draft'&&job.done.size===job.steps.length,
  review:job.done.has('1-review')?[
   {lesson:1,part:'grammar',item:'c1',severity:'major',problem:'Two <b>keys</b> fit',fix:'Narrow it',state:'fixed'},
   {lesson:2,part:'reading',item:'r1',severity:'minor',problem:'Long text',fix:'Shorten it',state:'open'}]:[],
  prompts:job.prompts,sources:[],rules:{folder:'C:/rules',files:['common.txt','grammar.txt']}})
 server.route=async(action,d)=>{
  server.calls.push(action+(d.step?':'+d.step:''))
  if(action==='list')return {json:Object.values(server.jobs).filter(j=>!['published','dropped'].includes(j.state)).map(server.view)}
  if(action==='start'){
   server.starts.push(d)
   return {json:server.view(server.create({...d,mode:server.web?'web':'plan'}))}
  }
  if(action==='rules')return {json:{folder:'C:/rules',files:['common.txt']}}
  if(['audit','dates'].includes(action))return {json:{}}
  const job=server.jobs[d.job]
  if(action==='cancel'){job.state='cancelled';return {json:server.view(job)}}
  if(action==='drop'){job.state='dropped';return {json:server.view(job)}}
  if(action==='resume'){job.state='draft';return {json:server.view(job)}}
  if(action==='status')return {json:server.view(job)}
  if(action==='preview')return {json:{...server.view(job),step:d.step,prompt:'Prompt '+d.step+(job.failures[d.step]||''),files:['common.txt','grammar.txt']}}
  if(action==='sent')return {json:server.view(job)}
  if(action==='publish'){
   assert.ok(finished(job).length)
   job.fresh=finished(job);job.added=[...job.added,...job.fresh].sort()
   if(job.added.length===job.count)job.state='published'
   return {json:server.publish(job,d)}
  }
  assert.ok(action==='run'||action==='submit',action)
  assert.equal(job.state,'draft')
  assert.ok(ready(job,d.step)&&!job.done.has(d.step)&&!job.running.has(d.step),'unexpected step '+d.step)
  job.used++;job.running.add(d.step)
  server.peak=Math.max(server.peak,++server.running)
  await new Promise(resolve=>setTimeout(resolve,server.delay))
  if(server.hold&&d.step!=='outline')await server.hold
  server.running--;job.running.delete(d.step)
  const fault=server.reject[d.step]?.shift()
  if(fault){
   job.failures[d.step]=fault
   return {status:400,json:{error:fault}}
  }
  delete job.failures[d.step];job.done.add(d.step)
  job.prompts.push({step:d.step,attempt:1,prompt:'Sent '+d.step,provider:'ChatGPT',model:'test',revision:'r1',created:'now',sent:['now']})
  return {json:server.view(job)}
 }
 return server
}

const storedLesson=()=>{
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
 const q=(key,extra)=>({id:key,kind:'fact',prompt:'Question '+key,answers:['SECRET'+key],evidence:{turn:0,quote:''},...extra})
 const task=(extra={})=>({ask:'Say something.',ru:'Скажите что-нибудь.',hint:'Well…',audio:'',...extra})
 return {id:id(1),kind:'course',title:'Stored lesson',goal:'Цель',goalEN:'Goal',level:'A2',contentVersion:2,contentRevision:'r1',homework:'',
  contentLanguages:{language:'English',baseLanguage:'Russian',locale:'en-US'},
  plan:{grammar:'Past simple',grammarEN:'Past simple',lexis:'Поездки',lexisEN:'Travel',rule:'Правило',ruleEN:'Rule',example:'I went.'},
  words:[{id:'w1',term:'run late',meaning:'опаздывать',example:'I am running late.',translation:'Я опаздываю.',status:'new',variants:[],practiceRefs:['x1']}],
  exercises:[{id:'c1',kind:'choice',prompt:'I ___ home.',options:['go','went'],answers:['went'],why:'Past.'}],
  practiceTransfer:{prompt:'Write.',criteria:['Past']},
  tasks:[task({lexical:['x1','x2'].map(key=>({id:key,kind:'lex',prompt:'Recall '+key+' ___',answers:['late'],termId:'w1',cue:'опаздывать'}))}),
   task(),
   task({audio:'Ann: Hello there. Ben: Hi Ann.',listening:{speakers:[{name:'Ann',voice:'female'},{name:'Ben',voice:'male'}],
    turns:[{speaker:'Ann',text:'Hello there.'},{speaker:'Ben',text:'Hi Ann.'}],recordingId:'x',
    questions:[q('a1',{options:['north','SECRETa1','south']}),q('a2'),q('a3')]}}),
   task({steps:['Greet','Ask about <plans>','Say goodbye']}),
   task({reading:{title:'A note',paragraphs:['Please come at six.'],questions:[q('r1')],writing:{prompt:'Reply.',purpose:'Confirm',audience:'A friend',
    criteria:['Say the time'],useful:['See you then'],words:[40,60]}}}),
   task({steps:['Start','Finish']})],
  index:0,seconds:0,done:false,chat:[],question:'Say something.',draft:'',hint:false}
}

// A small app session with one stored lesson, for the parts that need no conversation.
async function materials(browser){
 const p=await browser.newPage({viewport:{width:1366,height:768}})
 p.setDefaultTimeout(7000)
 const server=jobServer(),errors=[],checks=[],confirms=[]
 let state=null,rev=0,connected=false,recording='speech',accept=false
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('dialog',d=>{confirms.push(d.message());return accept?d.accept():d.dismiss()})
 server.publish=(job,d)=>{
  assert.equal(d.rev,rev)
  const course=state.courses.find(c=>c.id===state.cid)
  const at=course.lessons.findIndex(l=>l.id===job.data.lesson)
  if(at>=0){
   const old=course.lessons[at]
   course.lessons[at]={...storedLesson(),id:old.id,chat:old.chat,seconds:old.seconds,started:true,title:'Updated lesson'}
  }
  return {state,rev:++rev,lessonIds:[job.data.lesson]}
 }
 await p.route('**/*',async r=>{
  const url=new URL(r.request().url())
  if(url.origin!==origin)return r.abort()
  const resource=url.pathname.slice(1)
  if(resource.startsWith('lessons/')){
   const name=resource.slice(8,-5)
   if(name==='index')return r.fulfill({json:{revision:'builtin-1',sets:{'en-a1':4,'fr-a1':4,'en-b1':32}}})
   if(!name.startsWith('en-a1-'))return r.fulfill({status:404,body:''})
   return r.fulfill({json:{...storedLesson(),title:'Starter '+name.slice(-1),zeroStart:true,level:'A1'}})
  }
  if(!resource.startsWith('api/'))return served.includes(resource)?r.fulfill({path:path.join(__dirname,'web',resource||'index.html')}):r.abort()
  const d=r.request().postDataJSON(),action=resource.slice(4)
  const status={folder:'',backup:{status:'off'},keys:{},plan:{connected,models:[]}}
  if(action==='state')return r.fulfill({json:{...status,rev,state}})
  if(action==='status')return r.fulfill({json:status})
  if(action==='save'){state=d.state;return r.fulfill({json:{rev:++rev,status:'off'}})}
  if(action==='writers')return r.fulfill({json:{claude:false,selected:'plan|ChatGPT|test',models:[{value:'plan|ChatGPT|test',mode:'plan',provider:'ChatGPT',name:'Top',tier:4,best:true}]}})
  if(action.startsWith('content/'))return r.fulfill(await server.route(action.slice(8),d))
  if(action==='ask'){checks.push(d);return r.fulfill({json:{success:false,feedback:'Not quite.'}})}
  if(action==='recording'){
   assert.equal(d.round,0)
   if(recording==='speech')return r.fulfill({status:400,json:{error:'TTS'}})
   const wav=Buffer.alloc(44+1600)
   wav.write('RIFF');wav.writeUInt32LE(36+1600,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22)
   wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(1600,40)
   return r.fulfill({body:wav,headers:{'content-type':'audio/wav','x-recording':'openai'}})
  }
  errors.push(resource);return r.abort()
 })
 await p.addInitScript(stubs)
 await p.addInitScript(()=>{
  window.spoken=[]
  window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
  window.speechSynthesis.speak=u=>spoken.push(u)
  window.speechSynthesis.cancel=()=>{}
  window.speechSynthesis.getVoices=()=>[{name:'Local One',lang:'en-US',localService:true},{name:'Two (Natural)',lang:'en-US'},{name:'Three Online',lang:'en-US'}]
 })
 const tap=action=>p.locator('[data-do="'+action+'"]').first().click()
 const row=key=>p.locator('[data-question="'+key+'"]')
 const focused=()=>p.evaluate(()=>document.activeElement.closest('[data-question]')?.dataset.question)
 const count=text=>p.getByText(text,{exact:true}).count()
 await p.goto(origin)
 await p.waitForSelector('.hero')
 await p.evaluate(async lesson=>{
  C.lessons=[lesson];C.level='A2';C.current=lesson.id;await save();await start(lesson)
 },storedLesson())

 // Warm-up: the list is open until the first recall answer.
 await p.waitForSelector('[data-words][open]')
 assert.equal(await p.locator('[data-do^="lesson-word"]').count(),0)
 await p.fill('[data-item=x1]','wrong')
 await tap('check-activity:lexical:x1')
 await row('lexical:x1').locator('[role=status]').waitFor()
 assert.equal(await p.locator('[data-words][open]').count(),0)
 assert.equal(await row('lexical:x1').locator('.modelText').count(),1) // the word is shown at once and the learner goes on
 assert.equal(await focused(),'lexical:x2')
 await p.fill('[data-item=x1]','Late!')
 await p.press('[data-item=x1]','Enter')
 await row('lexical:x1').locator('.green').waitFor()
 assert.equal(await focused(),'lexical:x2')

 // Listening: buttons compare exactly; typed answers without AI stay neutral.
 await p.evaluate(()=>selectStage(2))
 await row('listening:a1').waitFor()
 assert.equal(await p.locator('[data-do=listen]').count(),1)
 assert.ok(!(await p.locator('.quickCheck').innerText()).includes('SECRETa2'))
 assert.equal(await p.locator('.quickCheck .modelText').count(),0)
 await tap('check-activity:listening:a1:0')
 await row('listening:a1').locator('.wrong').waitFor()
 assert.equal(await row('listening:a1').locator('.modelText').count(),0)
 await tap('check-activity:listening:a1:1')
 await row('listening:a1').locator('.right').waitFor()
 assert.equal(await focused(),'listening:a2')
 await p.fill('[data-item=a2]','no idea')
 const scrolled=await p.evaluate(()=>scrollY)
 await p.press('[data-item=a2]','Enter')
 await row('listening:a2').locator('.note').waitFor()
 assert.equal(checks.length,0)
 assert.equal(await focused(),'listening:a3')
 assert.ok(Math.abs(await p.evaluate(()=>scrollY)-scrolled)<60)
 await tap('check-activity:listening:a2:show')
 assert.equal(await row('listening:a2').locator('.modelText').innerText(),'SECRETa2')
 assert.equal(await p.locator('[data-do="check-activity:listening:a3:show"]').count(),0)
 connected=true
 await p.evaluate(()=>{info.plan.connected=true})
 await p.fill('[data-item=a3]','something else')
 await tap('check-activity:listening:a3')
 await row('listening:a3').getByText('Not quite.').waitFor()
 assert.deepEqual([checks[0].action,checks[0].section,checks[0].item,checks[0].answer],['content_check','listening','a3','something else'])

 // Browser speech: one utterance per turn, natural voices first, stoppable.
 await tap('listen')
 await p.waitForFunction(()=>spoken.length===1)
 await p.evaluate(()=>spoken[0].onend())
 await p.waitForFunction(()=>spoken.length===2)
 assert.deepEqual(await p.evaluate(()=>spoken.map(u=>u.text+' / '+u.voice.name)),['Hello there. / Two (Natural)','Hi Ann. / Three Online'])
 await p.evaluate(()=>{const u=spoken[1];stopSound();u.onend()})
 assert.equal(await p.evaluate(()=>spoken.length),2)
 assert.equal(await p.locator('[data-track]').isVisible(),false)
 recording='openai'
 await p.selectOption('[data-rate]','0.75')
 // The same button pauses and resumes the recording.
 const player=()=>p.evaluate(()=>[recordingRuns(),!!recordingPlayback,trackOf(L).rate])
 await tap('listen')
 await p.locator('[data-track]').waitFor()
 await p.waitForFunction(()=>recordingPlayback?.player)
 assert.deepEqual(await player(),[true,true,.75])
 await tap('listen')
 assert.deepEqual(await player(),[false,true,.75])
 await tap('listen')
 assert.deepEqual(await player(),[true,true,.75])
 await p.evaluate(()=>stopSound())
 await tap('script')
 assert.ok((await p.locator('.note[lang]').innerText()).includes('Ben'))

 // Role play steps and the writing task.
 await p.evaluate(()=>selectStage(3))
 await p.getByText('Ask about <plans>').waitFor()
 assert.equal(await count('Ask about <plans>'),1)
 await p.evaluate(()=>selectStage(4))
 await row('reading:r1').waitFor()
 const reading=await p.locator('.work').innerText()
 for(const text of ['A friend','Confirm','40–60','See you then','Say the time'])assert.ok(reading.includes(text),text)

 // Updating an old lesson.
 await p.evaluate(async()=>{
  const old=C.lessons[0]
  delete old.contentVersion;delete old.contentRevision;delete old.activityWork
  old.chat=[{role:'me',text:'Keep this answer'}];old.index=0;old.draft='';old.question=old.tasks[0].ask
  await save();await start(old);handle('content-upgrade')
 })
 await p.waitForTimeout(300)
 assert.equal(confirms.length,1)
 assert.equal(server.starts.length,0)
 accept=true
 await p.evaluate(()=>{handle('content-upgrade')})
 await p.waitForFunction(()=>contentDialog?.step==='outline')
 assert.equal(server.starts[0].lesson,await p.evaluate(()=>L.id))
 assert.equal(server.starts[0].review,true)
 await p.locator('dialog [type=submit]').click()
 await p.waitForFunction(()=>contentDialog?.job.ready)
 await p.locator('dialog [type=submit]').click()
 await p.waitForFunction(()=>L?.title==='Updated lesson'&&screen==='lesson'&&!dialog.open)
 assert.equal(await p.evaluate(()=>L.chat[0].text),'Keep this answer')
 assert.ok(!server.calls.includes('cancel'))

 // Web mode: two pastes per lesson, with a short correction message.
 server.web=true;server.calls.length=0
 await p.evaluate(async()=>{S.mode='web';await go('course');await generate(true)})
 assert.equal(await p.locator('dialog [name=review]').count(),0)
 await p.fill('dialog [name=topic]','Trains')
 await p.locator('dialog [type=submit]').click()
 const paste=async()=>{await p.fill('#contentResult','{}');await p.locator('dialog [type=submit]').click()}
 await p.waitForFunction(()=>contentDialog?.step==='outline')
 await paste()
 await p.waitForFunction(()=>contentDialog?.step==='1-language')
 server.reject['1-language']=['CONTENT: words.list: 8 entries']
 await paste()
 await p.waitForSelector('#contentFix')
 assert.ok((await p.locator('#contentFix').inputValue()).includes('words.list: 8 entries'))
 assert.equal(await p.locator('#contentResult').inputValue(),'{}')
 await paste()
 await p.waitForFunction(()=>contentDialog?.step==='1-skills')
 await paste()
 await p.waitForFunction(()=>contentDialog?.job.ready)
 assert.deepEqual(server.calls.filter(c=>c.startsWith('submit')),['submit:outline','submit:1-language','submit:1-language','submit:1-skills'])
 await p.evaluate(()=>close())
 await p.waitForTimeout(200)

 // A new A1 course: ready-made starter lessons without any request to AI.
 server.web=false;server.calls.length=0
 await p.evaluate(async()=>{S.mode='plan';C.level='A1';C.lessons=[];await save();await go('course');await generate(false)})
 assert.ok(await p.locator('dialog [name=zero]').isChecked())
 await p.locator('dialog [type=submit]').click()
 await p.waitForFunction(()=>!dialog.open&&regular().length===4)
 assert.ok(await p.evaluate(()=>regular().every(l=>l.zeroStart)&&C.current===regular()[0].id&&document.querySelector('#notice').textContent.length>0))
 assert.deepEqual(server.calls.filter((c,n,all)=>c!=='list'||all.indexOf(c)===n),['list'])
 await p.evaluate(()=>generate(false))
 assert.equal(await p.locator('dialog [name=zero]').count(),0)
 assert.deepEqual(errors,[])
 await p.close()
}

async function test(){
 const browser=await chromium.launch({channel:'msedge',headless:true})
 try{
  await materials(browser)
  const p=await browser.newPage({viewport:{width:1366,height:768}})
  p.setDefaultTimeout(7000)
  let state=null,rev=0,connected=false,asks=0,popups=0,done=false
  const errors=[],planned=[],server=jobServer()
  server.publish=(job,d)=>{
   assert.equal(d.rev,rev)
   for(const n of job.fresh){
    planned.push({...state.courses[0].lessons[n],id:crypto.randomUUID(),programme:{id:job.id,length:'full',topic:''}})
    state.courses[0].lessons.push(planned.at(-1))
   }
   return {state,rev:++rev,lessonIds:planned.map(l=>l.id)}
  }
  p.on('pageerror',e=>errors.push(String(e)))
  p.on('popup',()=>popups++)
  await p.route('**/*',async r=>{
   const url=new URL(r.request().url())
   if(url.origin==='https://auth.openai.com'){
    connected=true
    return r.fulfill({status:303,headers:{location:origin+'/#plan-OK'}})
   }
   if(url.origin!==origin)return r.abort()
   const resource=url.pathname.slice(1)
   if(!resource.startsWith('api/')){
    if(!served.includes(resource))return r.abort()
    return r.fulfill({path:path.join(__dirname,'web',resource||'index.html')})
   }
   const d=r.request().postDataJSON()
   const status={folder:'',backup:{status:'off'},keys:{},plan:{connected,models:[]}}
   if(resource==='api/writers')return r.fulfill({json:{claude:false,selected:'',models:[]}})
   if(resource==='api/programme/list')return r.fulfill({json:{folder:'',files:[]}})
   if(resource.startsWith('api/content/')){
    assert.ok(connected||!resource.endsWith('/run'))
    return r.fulfill(await server.route(resource.slice(12),d))
   }
   switch(resource.slice(4)){
    case 'state':return r.fulfill({json:{...status,rev,state}})
    case 'status':return r.fulfill({json:status})
    case 'save':
     if(d.rev!==rev)return r.fulfill({status:400,json:{error:'CONFLICT'}})
     state=d.state
     return r.fulfill({json:{rev:++rev,status:'off'}})
    case 'plan/start':return r.fulfill({json:{url:'https://auth.openai.com/example'}})
    case 'ask':
     asks++
     if(!connected||d.action!=='grade'||state.mode!=='plan')return r.abort()
     return r.fulfill({json:{feedback:'That sounds interesting.',next:'Where did you go next?',summary:'Разговор о знакомстве',complete:done,success:true}})
    default:errors.push(resource);return r.abort()
   }
  })
  await p.addInitScript(stubs)
  await p.addInitScript(()=>{
   window.events=[]
   window.spoken=[]
   window.speechSynthesis.speak=u=>{spoken.push(u);u.onstart?.()}
   window.speechSynthesis.cancel=()=>{}
   window.SpeechRecognition=class{
    start(){window.recog=this}
    abort(){this.stopped=true}
    stop(){this.onend?.()}
   }
   window.say=text=>{
    const row=[{transcript:text}];row.isFinal=true
    recog.onresult({results:[row]})
   }
   Object.defineProperty(navigator,'clipboard',{value:{
    writeText:async()=>events.push('write'),readText:async()=>events.push('read')
   }})
  })
  const tap=action=>p.locator('[data-do="'+action+'"]').first().click()
  const finishSpeaking=()=>p.evaluate(()=>spoken.at(-1).onend())
  const wait=phase=>p.waitForSelector('#callStage[data-phase="'+phase+'"]')
  await p.goto(origin)
  await p.waitForSelector('.hero')
  assert.equal(await p.evaluate(()=>S.ui),'en')
  await p.locator('[data-do=lang]').click()
  await p.waitForFunction(()=>S.ui==='ru')
  await p.locator('.hero [data-do^="talk:"]').click()
  await wait('speak')
  assert.equal(await p.locator('dialog[open]').count(),0)
  await finishSpeaking()
  await wait('listen')
  await p.evaluate(()=>say('Translate, please.'))
  await p.waitForFunction(()=>L.hint&&document.querySelector('#spokenTranslation').textContent.length>0&&voice.phase==='speak')
  assert.equal(asks,0)
  await finishSpeaking()
  await p.evaluate(()=>say('I met Alex at university.'))
  await p.waitForFunction(()=>L.index===1&&voice.phase==='speak')
  await tap('endvoice')
  await p.waitForSelector('.lessonRule')
  assert.equal(await p.locator('.stageBar button').count(),6)
  assert.equal(await p.locator('.journal').count(),0)
  await tap('lesson-about')
  await p.locator('dialog [data-do=lesson-history]').click()
  assert.ok(await p.locator('dialog .journal').isVisible())
  await tap('close')
  await tap('choose:0')
  await p.waitForSelector('.quickCheck .wrong')
  await tap('choose:1')
  await p.waitForSelector('.quickCheck .right')
  await p.fill('#draft','A saved draft')
  await tap('previous')
  await p.waitForSelector('[data-do="stage:0"][aria-current]')
  assert.equal(await p.locator('#draft').inputValue(),'')
  assert.equal(await p.locator('[data-do=previous]').isDisabled(),true)
  await p.fill('#draft','A warm-up draft')
  await tap('skip')
  await p.waitForSelector('.quickCheck .right')
  assert.equal(await p.locator('#draft').inputValue(),'A saved draft')
  await tap('stage:2')
  await p.waitForSelector('[data-do=listen]')
  await p.locator('.stageActions .backStage').click()
  await p.waitForSelector('.lessonRule')
  assert.equal(await p.locator('#draft').inputValue(),'A saved draft')
  await p.fill('#draft','')
  await tap('home')
  assert.equal(asks,0)
  await p.fill('#intro input','Alex')
  await Promise.all([p.waitForEvent('framenavigated',frame=>frame===p.mainFrame()),tap('plan-login')])
  await p.waitForSelector('.hero')
  await p.waitForFunction(()=>typeof info!=='undefined'&&info?.plan.connected)
  assert.equal(await p.evaluate(()=>C.name),'Alex')
  await p.locator('.hero [data-do^="talk:"]').click()
  await wait('speak')
  await p.waitForSelector('#callStage #head')
  assert.equal(await p.locator('#jaw').evaluate(el=>getComputedStyle(el).animationName),'talkfox')
  await finishSpeaking()
  await p.evaluate(()=>recog.onerror({error:'no-speech'}))
  await wait('speak')
  assert.ok(await p.evaluate(()=>spoken.at(-1).text.includes('again')))
  await finishSpeaking()
  await p.evaluate(()=>say('I have known Alex for five years.'))
  await p.waitForFunction(()=>L.question==='Where did you go next?'&&voice.phase==='speak')
  assert.ok(await p.evaluate(()=>spoken.at(-1).text.includes('That sounds interesting.')))
  await finishSpeaking()
  await tap('pause')
  assert.ok(await p.evaluate(()=>voice===null&&recog.stopped))
  await tap('resume')
  await wait('speak')
  await p.setViewportSize({width:390,height:844})
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await tap('endvoice')
  assert.deepEqual(await p.evaluate(()=>events),[])
  await tap('previous')
  await p.waitForSelector('[data-do="stage:0"][aria-current]')
  assert.equal(await p.locator('#draft').inputValue(),'A warm-up draft')
  await p.evaluate(()=>queue)
  await p.reload()
  await p.waitForSelector('.hero')
  assert.ok(await p.evaluate(()=>actLesson().chat.some(m=>m.text==='I have known Alex for five years.')))
  await p.locator('.hero [data-do^="start:"]').click()
  await tap('stage:1')
  await p.waitForSelector('.lessonRule')
  assert.equal(await p.locator('.task').innerText(),'Where did you go next?')
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await tap('lang')
  await p.waitForSelector('html[lang=en]')
  assert.equal(await p.locator('.backStage').innerText(),'Back')
  await tap('lang')
  await p.waitForSelector('html[lang=ru]')
  await p.evaluate(()=>{L.question='Since when have you known Alex?';delete L.practice;delete L.chat.at(-1).feedback;draw()})
  const pic=async name=>{if(process.env.RESULT)await p.screenshot({path:path.join(process.env.RESULT,name+'.png'),fullPage:true})}
  await pic('grammarMobile')
  await p.setViewportSize({width:1366,height:880})
  await pic('grammarDesktop')
  for(const n of [0,1,2,3,4,5]){
   await tap('stage:'+n)
   await p.waitForFunction(i=>L.index===i,n)
   assert.ok(await p.locator('[data-do=extra-picker]').isVisible())
   if(n>=2)assert.equal(await p.locator('.roundPicker button').count(),await p.evaluate(()=>stageRounds(L).length))
  }
  await tap('stage:4')
  await p.locator('#draft').fill('Draft number one')
  await tap('round:1')
  assert.equal(await p.locator('#draft').inputValue(),'')
  await p.locator('#draft').fill('Draft number two')
  await tap('previous')
  assert.equal(await p.locator('#draft').inputValue(),'Draft number one')
  await tap('round:1')
  assert.equal(await p.locator('#draft').inputValue(),'Draft number two')
  await tap('extra-picker')
  assert.equal(await p.locator('dialog .drillOption').count(),2)
  await tap('close')
  await tap('stage:5')
  await p.evaluate(()=>queue)
  await tap('home')
  done=true
  await p.locator('.hero [data-do^="talk:"]').click()
  await wait('speak')
  await finishSpeaking()
  await p.evaluate(()=>say('Nice to meet you. How did you get here?'))
  await p.waitForFunction(()=>!voice?.finishing&&voice?.phase==='speak'&&roundAt(L)===1&&L.index===5)
  assert.ok(await p.evaluate(()=>L.question===L.tasks[5].followup.ask))
  await finishSpeaking()
  await wait('listen')
  await p.evaluate(()=>say('I have known Alex for ten years. How about you?'))
  await p.waitForFunction(()=>voice?.finishing&&voice.phase==='speak')
  assert.ok(await p.evaluate(()=>spoken.at(-1).text.includes('interesting')))
  await finishSpeaking()
  await p.waitForSelector('#hw')
  assert.equal(asks,3)
  await tap('home')
  const snapshot=async name=>{if(process.env.RESULT)await p.screenshot({path:path.join(process.env.RESULT,name+'.png')})}
  assert.equal(await p.locator('.programmeRow').count(),32)
  assert.equal(await p.locator('.programmeRow.completed').count(),1)
  assert.ok((await p.locator('.programmeRow[aria-current]').innerText()).includes('A change of plans'))
  assert.ok(await p.evaluate(()=>Array.from(document.querySelectorAll('.programmeRow')).filter(row=>row.getBoundingClientRect().bottom<=innerHeight).length>=5))
  await snapshot('programmeDesktop')
  // The programme button and the other ways to a lesson are on the page itself.
  for(const act of ['pick','topic','free','trainer-new'])assert.ok(await p.locator('[data-do="'+act+'"]').first().isVisible(),act)
  await p.setViewportSize({width:390,height:844})
  await snapshot('programmeMobile')
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await tap('topic')
  await p.waitForSelector('dialog [name=topic]')
  await p.keyboard.press('Escape')
  await tap('free')
  await wait('speak')
  await tap('endvoice')
  await tap('home')
  await p.locator('.programmeRow').last().click()
  await p.waitForFunction(()=>L?.unit===32)
  await tap('home')
  await tap('current-row')
  assert.ok(await p.locator('.programmeRow[aria-current]').evaluate(r=>r.getBoundingClientRect().bottom<=innerHeight))
  await p.setViewportSize({width:1366,height:880})
  await tap('course')
  await snapshot('programmeCourse')
  assert.ok(await p.locator('[data-do=edit]').isVisible())
  await tap('pick')
  await p.locator('dialog [data-do=shelf-new]').click()
  // A thematic programme needs a topic. The goals come back with another length.
  await p.waitForSelector('dialog[open] [name=length]')
  // Ready-made goals replace the general line, can be combined and taken away, and leave the learner's own words.
  const field=p.locator('dialog [name=topic]'),general=await field.inputValue(),pressed=()=>p.locator('.goalIdeas [aria-pressed=true]').count()
  assert.equal(await p.locator('.goalIdeas button').count(),8)
  assert.equal(await pressed(),0)
  await tap('goal:1')
  assert.ok(!(await field.inputValue()).includes(general))
  await field.fill(await field.inputValue()+'\nMy own goal')
  for(const n of [0,2,3,4,5,6,7])await tap('goal:'+n)
  assert.equal(await pressed(),8)
  assert.ok((await field.inputValue()).length<=800)
  for(const n of [0,1,3,4,5,6,7])await tap('goal:'+n)
  assert.equal(await pressed(),1)
  assert.equal((await field.inputValue()).split('\n').length,2)
  assert.ok((await field.inputValue()).startsWith('My own goal'))
  await snapshot('goals')
  const goals=await p.locator('dialog [name=topic]').inputValue()
  await p.locator('dialog [name=length]').selectOption('topic')
  assert.equal(await p.locator('dialog [name=topic]').inputValue(),'')
  await tap('content-example:1')
  assert.ok((await p.locator('dialog [name=topic]').inputValue()).length>10)
  await p.locator('dialog [name=length]').selectOption('full')
  assert.equal(await p.locator('dialog [name=topic]').inputValue(),goals)
  assert.equal(await pressed(),1)
  await p.locator('dialog [type=submit]').click()
  const submit=p.locator('dialog [type=submit]')
  const runs=step=>server.calls.filter(c=>c==='run:'+step).length
  const allRuns=()=>server.calls.filter(c=>c.startsWith('run:')).length
  const idle=()=>p.waitForFunction(()=>dialog.open&&contentDialog&&!builds.size&&dialog.querySelector('[type=submit]')?.disabled===false)
  // Nothing is sent before the exact prompt is on screen.
  await p.waitForFunction(()=>contentDialog?.step==='outline')
  assert.equal(await p.locator('#contentPrompt').inputValue(),'Prompt outline')
  assert.equal(await p.locator('dialog [name=zero]').count(),0)
  assert.equal(server.starts[0].review,true)
  assert.equal(server.starts[0].zero,false)
  assert.equal(server.starts[0].length,'full')
  assert.equal(allRuns(),0)
  await p.locator('dialog details').first().locator('summary').click()
  assert.ok((await p.locator('dialog details').first().innerText()).includes('grammar.txt'))
  await tap('content-rules')
  await p.waitForFunction(()=>document.querySelector('#modalMsg').textContent.includes('C:/rules'))
  // Stopping keeps the draft with the sections on their way and starts nothing more.
  let release
  server.hold=new Promise(resolve=>{release=resolve})
  await submit.click()
  await p.waitForFunction(()=>dialog.querySelector('[role=status]').textContent.includes(' 1 ')&&dialog.querySelector('[role=status]').textContent.includes('1 ·'))
  await tap('content-cancel')
  const before=allRuns()
  release();server.hold=null
  await idle()
  assert.equal(allRuns(),before)
  assert.equal(server.jobs.job1.done.size,before)
  await tap('close')
  await p.locator('#courseDrafts [data-do="content-resume:job1"]').waitFor()
  // A rejected reply is repeated, a service error stops new steps.
  server.reject['2-grammar']=['CONTENT: c1: two keys']
  server.reject['3-words']=['LIMIT']
  server.reject['1-reading']=['NETWORK']
  await p.evaluate(()=>{retryPause=20})
  await p.locator('#courseDrafts [data-do="content-resume:job1"]').click()
  await idle()
  server.peak=0
  await submit.click()
  await p.waitForFunction(()=>dialog.querySelector('.error')?.textContent.includes('3'))
  await idle()
  assert.equal(server.peak,3)
  assert.equal(runs('outline'),1)
  assert.equal(runs('1-words'),1)
  assert.ok(runs('2-grammar')<=2)
  assert.equal(runs('3-words'),1)
  assert.equal(runs('4-words'),0)
  // Three rejections in a row are the end of automatic repeats.
  server.reject['3-words']=Array(5).fill('CONTENT: words.list')
  await submit.click()
  await p.waitForFunction(()=>dialog.querySelector('.error')?.textContent.includes('words.list'))
  await idle()
  assert.equal(runs('3-words'),4)
  assert.equal(runs('4-words'),0)
  // The two complete lessons are in the course already, the others follow while the window is closed.
  assert.equal(await p.evaluate(()=>regular().length),34)
  assert.equal(await p.locator('#lessonTitles [data-do^="start:"]').count(),1)
  // Without a window the first lesson is offered once.
  await p.evaluate(()=>{const{job}=contentDialog;close();offerFirst(job)})
  await p.getByText('Первый урок готов',{exact:true}).waitFor()
  await tap('close')
  await p.locator('#courseDrafts [data-do^="start:"]').waitFor()
  await p.locator('#courseDrafts [data-do="content-resume:job1"]').click()
  await idle()
  assert.equal(runs('1-reading'),2)
  assert.equal(runs('2-grammar'),2)
  // Findings and history.
  const findings=p.locator('dialog details',{hasText:'Narrow it'})
  await findings.locator('summary').click()
  assert.ok((await findings.innerText()).includes('Two <b>keys</b> fit'))
  assert.equal(await findings.locator('p b b').count(),0)
  const history=p.locator('dialog details',{has:p.locator('#contentRecord')})
  await history.locator('summary').first().click()
  assert.equal(await history.locator('[data-do^="content-record"]').count(),server.jobs.job1.done.size)
  await history.locator('[data-do="content-record:0"]').click()
  assert.equal(await p.locator('#contentSeen').inputValue(),'Sent outline')
  delete server.reject['3-words']
  const cancels=server.calls.filter(c=>c==='cancel').length
  await submit.click()
  await p.waitForFunction(()=>builds.size===1&&contentDialog)
  await tap('close')
  await p.waitForFunction(()=>regular().length===36&&screen==='course'&&!builds.size)
  assert.equal(runs('1-words'),1)
  assert.equal(server.jobs.job1.done.size,25)
  assert.equal(server.calls.filter(c=>c==='cancel').length,cancels)
  await p.waitForFunction(()=>!document.querySelector('#courseDrafts').innerHTML)
  await tap('lang')
  await p.waitForSelector('html[lang=en]')
  await tap('profiles')
  await tap('newuser')
  const select=name=>p.locator('dialog select[name='+name+']')
  assert.notEqual(await select('base').inputValue(),await select('target').inputValue())
  assert.equal(await p.locator('dialog input[name=locale]').count(),0)
  await tap('close')
  // Another language is chosen in the programme window. It is added when its first programme is made, even if writing cannot start now.
  await tap('profiles')
  await p.locator('dialog [data-do="pick:language"]').click()
  await p.selectOption('#shelfOther','French')
  await p.selectOption('#shelfBase','English')
  await snapshot('languageSelect')
  await p.locator('dialog [data-do=shelf-new]').click()
  await p.route('**/api/content/start',r=>r.fulfill({status:400,json:{error:'BUSY'}}))
  await p.locator('dialog [type=submit]').click()
  await p.waitForFunction(()=>C.language==='French'&&!dialog.open)
  assert.ok(await p.evaluate(()=>C.baseLanguage==='English'&&C.locale==='fr-FR'&&C.lessons.length===0&&S.courses[0].lessons.filter(l=>l.kind==='course').length===36))
  await p.evaluate(()=>queue)
  await p.reload()
  await p.waitForSelector('.hero')
  assert.ok(await p.evaluate(()=>S.ui==='en'&&C.language==='French'&&C.baseLanguage==='English'))
  assert.equal(popups,0)
  assert.deepEqual(await p.evaluate(()=>events),[])
  assert.deepEqual(errors,[])
  console.log('Voice lesson checks OK')
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})

