// Short lessons in headless Edge: dictation, preparation, listening and conversation. Offline, all requests are answered here.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const voiceOptions=require('./voices.json')
const web=path.join(__dirname,'web'),origin='http://127.0.0.1:18751'
let checks=0
const same=(a,b,name)=>{assert.deepEqual(a,b,name);checks++}

async function open(browser,view,size){
 const p=await browser.newPage({viewport:{width:size[0],height:size[1]}}),errors=[],box={state:null,rev:0,started:[]}
 p.setDefaultTimeout(7000)
 p.on('pageerror',e=>errors.push(String(e)))
 await p.route('**/*',async r=>{
  const url=new URL(r.request().url())
  if(url.origin!==origin)return r.abort()
  const name=url.pathname.slice(1)||'index.html',file=path.join(web,name)
  if(!name.startsWith('api/'))return fs.existsSync(file)?r.fulfill({path:file}):r.fulfill({status:404,body:''})
  const status={folder:'',backup:{status:'off'},keys:{},plan:{connected:true,models:[]}}
  if(name==='api/state')return r.fulfill({json:{...status,rev:box.rev,state:box.state,voiceOptions,version:'1.5',build:'0123456789'}})
  if(name==='api/status')return r.fulfill({json:status})
  if(name==='api/save'){box.state=r.request().postDataJSON().state;return r.fulfill({json:{rev:++box.rev,status:'off'}})}
  if(name==='api/usage'||name==='api/content/list')return r.fulfill({json:[]})
  if(name==='api/programme/list')return r.fulfill({json:{folder:'',files:[]}})
  if(name==='api/content/dates')return r.fulfill({json:{}})
  if(name==='api/writers')return r.fulfill({json:{models:[]}})
  if(name==='api/content/start'){box.started.push(r.request().postDataJSON());return r.fulfill({status:400,json:{error:'LIMIT'}})}
  if(name==='api/ask')return r.fulfill({json:{feedback:'Good.',success:true,complete:true,next:'',summary:'ok'}})
  errors.push(name);return r.abort()
 })
 await p.goto(origin);await p.waitForSelector('.hero')
 await p.evaluate(async view=>{
  Object.assign(S,{view,ui:'en'});window.said=[];window.voicesFor=()=>[{}];window.sayWord=text=>said.push(text)
  for(const l of regular().slice(0,3)){await refreshLesson(l);Object.assign(l,{done:true,started:true});l.words.forEach(wordsAdd)}
  await save();draw()
 },view)
 return Object.assign(p,{box,errors})
}
// Answers the item on the screen, rightly unless told otherwise.
const answer=(p,right=true)=>p.evaluate(async right=>{
 const l=L,q=drillRun(l).queue[0],w=l.words[q.n],kind=drillKind(l)
 if(['hear','choose'].includes(kind)){const all=drillOptions(l,q.n);await handle('drill-pick:'+(right?all.indexOf(w.meaning):all.findIndex(x=>x!==w.meaning)))}
 else if(kind==='build'){
  const parts=[...document.querySelectorAll('.tokens [data-do^="drill-token"]')].map(x=>x.textContent),used=new Set()
  for(const piece of right?pieces(w):parts){const n=parts.findIndex((x,i)=>x===piece&&!used.has(i));used.add(n);await handle('drill-token:'+n)}
 }else if(kind!=='meet'){L.typing=$('#drillInput').value=right?drillAnswers(w,kind).at(-1):'nothing like it';await handle('drill-check')}
 const verdict=L.now?.ok
 await handle('drill-next')
 return {n:q.n,verdict}
},right)
const finishStep=async p=>{const at=await p.evaluate(()=>L.index);for(let i=0;i<80&&await p.evaluate(at=>!L.done&&L.index===at,at);i++)await answer(p)}
const fits=p=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)

async function layout(browser,view,size){
 const p=await open(browser,view,size),read=code=>p.evaluate(code)
 const before=await read(()=>({num:num(),stage:courseStage(),numbers:courses()[0].lessons.length,next:actLesson().title}))
 // From the dialog into the dictation, without any request.
 await read(()=>handle('topic'));await p.selectOption('[name=kind]','dictation')
 same(await p.isVisible('[name=topic]'),false,'a ready dictation asks for no topic')
 await p.click('dialog [type=submit]');await p.waitForSelector('.drillCard')
 same(p.box.started,[],'no AI for words of the course')
 same(await read(()=>[L.form,L.words.length,L.after===regular()[2].id,said.length]),['dictation',18,true,1])
 same(await answer(p),{n:await read(()=>+mixed(L.id+'0',L.words.map((_,n)=>String(n)))[0]),verdict:true})
 await finishStep(p)
 // A mistake comes back after four others, twice right settles it.
 const wrong=await answer(p,false);same(wrong.verdict,false)
 same(await read(()=>drillRun(L).queue[4].n),wrong.n,'comes back after four others')
 for(let i=0;i<4;i++)await answer(p)
 same((await answer(p)).n,wrong.n);for(let i=0;i<4;i++)await answer(p)
 same((await answer(p)).n,wrong.n);same(await read(n=>drillRun(L).queue.some(q=>q.n===n),wrong.n).catch(()=>null)??await p.evaluate(n=>drillRun(L).queue.some(q=>q.n===n),wrong.n),false)
 // Keyboard only: Enter checks, Enter goes on. What was typed stays when the page is drawn again.
 await p.locator('#drillInput').pressSequentially('abc');await read(()=>draw());same(await p.inputValue('#drillInput'),'abc')
 await p.keyboard.press('Enter');await p.waitForSelector('.drillCard [data-next]');same(await read(()=>L.now.ok),false)
 await p.keyboard.press('Enter');await p.waitForSelector('#drillInput');same(await read(()=>document.activeElement.id),'drillInput')
 same(await fits(p),true)
 await finishStep(p);same(await read(()=>L.index),2)
 same(await read(()=>L.words.every(w=>{const g=gapIn(w);return g&&g.join('')===w.example})),true,'every example has its gap')
 await finishStep(p);same(await read(()=>said.at(-1)===L.words[drillRun(L).queue[0].n].example),true,'whole sentences are read out')
 await finishStep(p)
 same(await read(()=>[L.done,L.tested.length,L.missed.length]),[true,18,2])
 assert.match(await p.textContent('main'),/Without a mistake: 16 of 18/);checks++
 same(await read(()=>L.missed.every(n=>{const w=C.words.find(x=>x.term===L.words[n].term);return w.hits===0&&w.due===num()+1})),true,'missed words go to the flashcards')
 same(await read(()=>({num:num(),stage:courseStage(),numbers:courses()[0].lessons.length})),{num:before.num,stage:before.stage,numbers:before.numbers},'a short lesson moves no numbers')
 await read(()=>go('home'));same(await read(()=>actLesson().title),before.next);same(await p.locator('[data-do^="past"]',{hasText:/Dictation|Review/}).count()>0,true)
 // Preparation: all four steps, then its dictation.
 await read(async()=>{
  const words=regular()[3].words.length>3?regular()[3].words:regular()[1].words
  const make=(form,extra)=>lesson({form,title:form,goal:'g',goalEN:'g',level:'B1',homework:'',words:words.slice(0,5).map((w,i)=>({...w,id:'w'+(i+1)})),source:[],after:regular()[2].id,tasks:drillSteps[form].map(x=>({ask:x[2],ru:'',hint:'',audio:''})),...extra},'practice')
  placeShort(make('prep'));placeShort(make('dictation'));await go('home')
 })
 same(await read(()=>[actLesson().form,C.lessons.filter(l=>l.after===regular()[2].id).map(l=>l.form)]),['prep',['dictation','prep','dictation']])
 same(await p.locator('.actions [data-do^="talk"]').count(),0,'no conversation in a drill')
 same(await p.locator('.actions button',{hasText:'Skip to'}).count(),1)
 await read(()=>start(actLesson()));await finishStep(p);await finishStep(p)
 same((await answer(p,false)).verdict===true,false,'the wrong order is a mistake')
 await finishStep(p);await finishStep(p);same(await read(()=>[L.form,L.done]),['prep',true])
 await p.click('main button:has-text("Start the dictation now")');same(await read(()=>[L.form,L.done,L.words.length]),['dictation',false,await read(()=>regular()[3].words.length>3?5:5)].slice(0,3))
 // Every step can be left and opened again, the last one ends the lesson.
 await read(()=>handle('skip'));await read(()=>handle('skip'));await read(()=>handle('previous'));same(await read(()=>L.index),1)
 for(let i=0;i<3;i++)await read(()=>handle('skip'))
 same(await read(()=>L.done),true);assert.match(await p.textContent('main'),/No words were checked/);checks++
 // Skipping: the next lesson has been opened, so an open short lesson is no longer offered.
 await read(async()=>{const l=lesson({form:'dictation',title:'x',goal:'g',level:'B1',homework:'',words:[],source:[regular()[0].id],after:regular()[2].id,tasks:drillSteps.dictation.map(x=>({ask:x[2]}))},'practice');placeShort(l);await start(regular()[3]);await go('home')})
 same(await read(()=>actLesson()===regular()[3]),true)
 // Listening and conversation use steps 1, 3 and 4 of a full lesson.
 await read(async()=>{
  const full=structuredClone(regular()[4]),task=n=>({ask:'Question '+n,ru:'',hint:'',audio:'',steps:['One','Two','Three']})
  const l=lesson({form:'talk',route:[0,3],title:'Three scenes',goal:'g',goalEN:'g',level:'B1',contentVersion:2,homework:'',words:regular()[0].words.slice(0,4),after:regular()[2].id,
   tasks:[task(0),task(0),task(0),{...task(1),followup:{...task(2),followup:task(3)}},task(0),task(0)]},'practice')
  placeShort(l);await start(l)
 })
 same(await p.locator('.stageBar [data-do^="stage:"]').allTextContents().then(x=>x.map(s=>s.replace(/\d|\s+$/g,'').trim())),['Warm-up','Role play'])
 await read(()=>handle('skip'));same(await read(()=>[L.index,roundAt(L)]),[3,0])
 await read(()=>handle('skip'));await read(()=>handle('skip'));same(await read(()=>[L.index,roundAt(L),L.done]),[3,2,false])
 await p.fill('#draft','I would like to go.');await read(()=>handle('answer'));same(await read(()=>L.done),true)
 // The page after a reload.
 for(const screen of ['home','course','progress']){await read(s=>go(s),screen).catch(()=>{});await p.evaluate(s=>go(s),screen);same(await fits(p),true)}
 // Removing one keeps everything else.
 const count=await read(()=>C.lessons.length);p.on('dialog',d=>d.accept())
 await read(()=>start(C.lessons.find(l=>l.title==='x')));await read(()=>handle('lesson-about'));await p.click('[data-do="drill-remove"]')
 await p.waitForSelector('.hero');same(await read(()=>C.lessons.length),count-1)
 same(p.errors,[]);await p.close()
}

async function dialogs(browser){
 const p=await open(browser,'side',[1366,650])
 const send=async(kind,words,topic)=>{
  await p.evaluate(()=>handle('topic'));await p.selectOption('[name=kind]',kind)
  if(words)await p.selectOption('[name=words]',words)
  if(topic)await p.fill('[name=topic]',topic)
  await p.click('dialog [type=submit]');await p.waitForFunction(n=>n,1);await p.waitForTimeout(150)
  await p.evaluate(()=>close());return p.box.started.pop()
 }
 const pick=x=>x&&[x.custom,x.single,x.topic,!!x.after]
 same(pick(await send('dictation','topic','Cooking')),[true,'set','Cooking',true])
 same(pick(await send('listening')),[true,'listening','',true])
 same(pick(await send('talk','','A lost key')),[true,'talk','A lost key',true])
 same(pick(await send('lesson','','A lost key')),[true,undefined,'A lost key',false])
 await p.evaluate(()=>handle('plan:full'));same(await p.isChecked('[name=practice]'),true)
 await p.click('dialog [type=submit]');await p.waitForTimeout(150);same(p.box.started.pop()?.practice,true)
 // A learner without any finished lesson gets an explanation, not an error.
 await p.evaluate(async()=>{close();for(const l of C.lessons)Object.assign(l,{done:false,started:false,seconds:0,index:0});await save()})
 for(const kind of ['dictation','talk']){same(await send(kind),undefined);same(await p.evaluate(()=>screen),'home')}
 same(p.errors,[]);await p.close()
}
;(async()=>{
 const browser=await chromium.launch({channel:'msedge'})
 try{await Promise.all([layout(browser,'side',[1354,630]),layout(browser,'book',[1280,560]),layout(browser,'side',[390,844]),dialogs(browser)])}
 finally{await browser.close()}
 console.log('Short lesson checks OK · '+checks)
})().catch(e=>{console.error(e);process.exit(1)})
