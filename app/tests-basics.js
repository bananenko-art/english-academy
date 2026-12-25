// The course "From zero" in headless Edge: its phrases, a whole course of 50 sessions, the microphone, AI topics. Offline.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const voiceOptions=require('./voices.json')
const web=path.join(__dirname,'web'),origin='http://127.0.0.1:18748'
const start=new Date('2027-01-04T09:00:00')

async function open(browser,{ears=true}={}){
 const p=await browser.newPage({viewport:{width:1366,height:768}}),errors=[],box={state:null,rev:0,asked:[]}
 p.setDefaultTimeout(7000)
 p.on('pageerror',e=>errors.push(String(e.stack||e)))
 await p.addInitScript(ears=>{
  const wait=window.setTimeout;window.setTimeout=(f,ms,...x)=>wait(f,ms/25,...x) // Sam's pauses
  const voices=['en-GB','fr-FR','es-ES','ru-RU','ko-KR'].map(lang=>({lang,name:'Test '+lang,localService:true}))
  window.spoken=[]
  Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>voices,cancel(){},speak(u){window.spoken.push([u.text,u.lang]);setTimeout(()=>u.onend?.(),25)},addEventListener(){}}})
  window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
  window.SpeechRecognition=window.webkitSpeechRecognition=ears?class{
   start(){window.ear=this}
   stop(){this.onend?.()}
   abort(){}
   say(text){this.onresult({results:[Object.assign([{transcript:text}],{isFinal:true})]})}
  }:undefined
  if(!ears)delete window.AudioWorkletNode
 },ears)
 await p.route('**/*',async r=>{
  const url=new URL(r.request().url()),name=url.pathname.slice(1)||'index.html',file=path.join(web,name)
  if(url.origin!==origin)return r.abort()
  if(!name.startsWith('api/'))return fs.existsSync(file)?r.fulfill({path:file}):r.fulfill({status:404,body:''})
  const status={folder:'',backup:{status:'off'},keys:{},plan:{connected:true,models:[{id:'m'}],email:''}},d=r.request().postDataJSON()
  if(name==='api/state')return r.fulfill({json:{...status,rev:box.rev,state:box.state,voiceOptions,version:'1.5',build:'0123456789'}})
  if(name==='api/status')return r.fulfill({json:status})
  if(name==='api/save'){box.state=d.state;return r.fulfill({json:{rev:++box.rev,status:'off'}})}
  if(name==='api/content/list')return r.fulfill({json:[]})
  if(name==='api/writers')return r.fulfill({json:{models:[{value:'plan|ChatGPT|m',name:'M',provider:'ChatGPT',mode:'plan',tier:3,best:true}],selected:'plan|ChatGPT|m',claude:true}})
  if(name==='api/basics'){
   box.asked.push(d.topic)
   if(box.asked.length===box.stop)return r.fulfill({status:400,json:{error:'NETWORK'}})
   const n=['greet','me','help'].includes(d.topic)?8:16
   return r.fulfill({json:{phrases:Array.from({length:n},(_,i)=>({text:`Frase ${d.topic} ${'abcdefghijklmnop'[i]}`,meaning:`Фраза ${d.topic} ${i}`,say:'фрасэ',cue:'Hola',cueMeaning:'Привет'}))}})
  }
  errors.push(name);return r.abort()
 })
 await p.goto(origin);await p.waitForSelector('.hero')
 await p.evaluate(()=>{C.name='Alex';S.ui='ru';draw()})
 return Object.assign(p,{box,errors})
}
// A course made in the dialog of "New course".
async function create(p,language){
 await p.evaluate(()=>handle('basics'))
 await p.selectOption('dialog [name=target]',language)
 await p.click('dialog [type=submit]')
 await p.waitForFunction(l=>C.language===l&&basicsOn(),language)
}

const checks={
 async 'the ready phrases are complete'(browser){
  for(const [code,bases] of [['en',['ru']],['fr',['ru','en']]]){
   const {topics}=JSON.parse(fs.readFileSync(path.join(web,'lessons','basics-'+code+'.json'),'utf8'))
   assert.deepEqual(Object.entries(topics).map(([k,v])=>[k,v.length].join()),['greet,8','me,8','help,8','cafe,16','shop,16','way,16','family,16','time,16','health,16'])
   const all=Object.values(topics).flat()
   assert.equal(new Set(all.map(x=>x.text)).size,120)
   for(const base of bases){
    assert.equal(new Set(all.map(x=>x.meaning[base])).size,120)
    for(const x of all)for(const key of ['meaning','say','cueMeaning'])assert.ok(x[key][base]&&/[а-яё]/i.test(x[key][base])===(base==='ru'),x.text+' '+key)
   }
  }
  const ko=JSON.parse(fs.readFileSync(path.join(web,'lessons','basics-ko.json'),'utf8')).topics,bare=x=>x.replace(/[^\p{L}]/gu,'')
  assert.deepEqual(Object.entries(ko).map(([k,v])=>[k,v.length].join()),['greet,8','me,8','help,8'])
  for(const x of Object.values(ko).flat())assert.ok(bare(x.parts.map(p=>p.text).join(''))===bare(x.text)&&x.tip.ru&&x.parts.every(p=>/^[а-яё\u0301 -]+$/i.test(p.say.ru)&&p.means.ru),x.text)
  const p=await open(browser);await create(p,'French');return p
 },
 async 'a whole course of 50 sessions'(browser){
  const p=await open(browser);await p.clock.setFixedTime(start);await create(p,'French')
  const log=await p.evaluate(async()=>{
   const day=[];C.basics.quiet=true
   window.runDay=async(good=()=>true)=>{
    await startBasics()
    const run=C.basics.run,first={number:run.number,kind:run.kind,fresh:[...run.fresh],old:[...run.old],size:run.steps.length,parts:run.steps.map(s=>s.part)}
    let guard=0,shown=[]
    while(C.basics.run){
     if(++guard>120)throw Error('no end')
     const s=basicStep(),x=basicItem(s.id)
     if(['ear','pick'].includes(s.k)){
      const list=basicChoices(s,x),right=s.k==='ear'?x.meaning:x.text
      if(list.length!==3||!list.includes(right)||new Set(list).size!==3)throw Error('choices '+s.k+' '+list)
      const yes=good(s),at=run.at
      await handle('basics-pick:'+(yes?list.indexOf(right):list.findIndex(o=>o!==right)))
      if(yes&&C.basics.run&&run.at!==at+1)throw Error('a right answer goes on by itself')
      if(!yes)await handle('basics-next')
     }else{
      if(s.k==='teach')shown.push([...document.querySelectorAll('.written,.pieces')].map(x=>x.innerText).join().includes(x.text))
      await handle(good(s)?'basics-next':'basics-miss')
     }
    }
    return {...first,shown,guard}
   }
   return [await runDay()]
  })
  assert.deepEqual([log[0].number,log[0].kind,log[0].fresh.length,log[0].old.length],[1,'new',3,0])
  assert.ok(log[0].shown.every(x=>!x),'the spelling comes after the first repetition')
  for(let day=1;day<50;day++){
   await p.clock.setFixedTime(new Date(+start+day*864e5))
   log.push(await p.evaluate(()=>runDay()))
  }
  assert.deepEqual(log.map(x=>x.number),Array.from({length:50},(_,i)=>i+1))
  assert.deepEqual(log.filter(x=>x.kind==='check').map(x=>x.number),[10,30,50])
  assert.equal(log.filter(x=>x.kind==='review').length,7)
  assert.equal(new Set(log.flatMap(x=>x.fresh)).size,120)
  for(const x of log){assert.ok(x.size>=9&&x.size<=30,x.number+': '+x.size);assert.deepEqual(x.parts,[...x.parts].sort())}
  // Each phrase comes back, and the later topics are mixed.
  const seen={};for(const x of log)for(const id of [...x.fresh,...x.old])seen[id]=(seen[id]||0)+1
  assert.ok(Object.entries(seen).filter(([id])=>log.findIndex(x=>x.fresh.includes(id))<30).every(([,n])=>n>=3),JSON.stringify(seen))
  assert.equal(new Set(log.slice(10,15).flatMap(x=>x.fresh.map(id=>id.split('-')[0]))).size,3)
  assert.ok(await p.evaluate(()=>basicReady()&&basicSaid()===120&&main.innerText.includes('Готовы начать A1')))
  await p.evaluate(()=>handle('basics-end'))
  assert.deepEqual(await p.evaluate(()=>[basicsOn(),C.words.length,C.level,!!C.basics.done,new Set(C.words.map(w=>w.due)).size,regular().length>0]),[false,120,'A1',true,10,true])
  assert.ok(await p.locator('.programme').isVisible())
  return p
 },
 async 'mistakes bring a phrase back'(browser){
  const p=await open(browser);await p.clock.setFixedTime(start);await create(p,'French')
  const r=await p.evaluate(async()=>{
   C.basics.quiet=true;await startBasics()
   const at=()=>[basicStep().k,basicStep().id]
   const [k,id]=at(),size=C.basics.run.steps.length
   await handle('basics-miss')
   const again=C.basics.run.steps.filter(s=>s.back&&s.id===id).length
   const middle=JSON.stringify(C.basics.run.at)
   await go('home');const label=document.querySelector('[data-do=basics-start]').innerText;await startBasics()
   const same=JSON.stringify(C.basics.run.at)===middle
   while(C.basics.run)await nextBasic(true)
   return {k,again,grew:C.basics.last.ids.length,size,label,same,missed:C.basics.last.missed,box:C.basics.words[id].box,others:Object.values(C.basics.words).map(w=>[w.step,w.box,w.due])}
  })
  assert.deepEqual([r.k,r.again,r.same,r.missed.length,r.box],['teach',1,true,1,0]);assert.ok(r.label.includes('Продолжить'))
  assert.ok(r.others.every(([step,,due])=>step===4&&due==='2027-01-05'))
  // The next plan holds them again. A stage check asks at once for everything met so far.
  assert.equal(await p.evaluate(()=>{const old=basicPlan().old.length;Object.values(C.basics.words).forEach(w=>{w.due='2027-01-01'});return old+'>'+basicPlan().old.length}),'0>3')
  // Many weak phrases: a review comes in between and does not count.
  assert.deepEqual(await p.evaluate(()=>{for(const id of basicOrder().slice(0,12))C.basics.words[id]={step:1,box:0,due:'2027-01-01'};const x=basicPlan();C.basics.rested=true;return [x.kind,x.extra,basicPlan().kind]}),['review',true,'new'])
  return p
 },
 async 'heard words and parts'(browser){
  const p=await open(browser);await create(p,'French')
  const heard=(text,said,own,say='')=>p.evaluate(([text,said,own,say])=>{const x=basicHeard({text,own,say},said);return [x.ok,x.miss.join()]},[text,said,own,say])
  assert.deepEqual(await heard("Je m'appelle Alex.",'je m’appelle Dmitri','Alex'),[true,''])
  assert.deepEqual(await heard('Il est trois heures.','il est 3 heures'),[true,''])
  assert.deepEqual(await heard('Où est la gare ?','ou est',undefined,'у э ля гар'),[false,'2,3'])
  assert.deepEqual(await heard('Bonjour !','bonsoir'),[false,'0'])
  assert.ok(await p.evaluate(()=>basicHeard({text:"What's your name?",say:''},'what is your name','en-GB').ok&&basicHeard({text:"I'd like a coffee, please.",say:''},'I would like a coffee please','en-GB').ok&&!basicHeard({text:'I need a doctor.',say:''},'he is a tractor','en-GB').ok))
  assert.ok(await p.evaluate(()=>basicHeard({text:'すみません、駅はどこですか',say:''},'すみません駅はどこですか','ja-JP').ok))
  await create(p,'Korean')
  const korean=said=>p.evaluate(said=>{const x=basicHeard(basicItem('greet-2'),said);return [x.ok,x.miss.join()]},said)
  assert.deepEqual([await korean('감사 합니다'),await korean('합니다'),await korean('감사'),await korean('물')],[[true,''],[false,'0'],[false,'1'],[false,'0,1']])
  assert.deepEqual(await p.evaluate(()=>[basicSyllables('감사합니다','ка́мса хамнида́'),basicSyllables('안녕','аннё́н'),basicSyllables('괜찮아요','квэнчхана́ё'),basicSyllables('Bonjour','бонжу́р')]),['ка́м-са хам-ни-да́','ан-нён','квэн-чха-на́-ё','бонжу́р'])
  assert.deepEqual(await p.evaluate(()=>{const x=basicItem('greet-2');return [basicIn(x,'음 네 네 감사합니다 맞아요'),basicIn(x,'감기 사람 합격 다음 니트 정말 좋아요')]}),[true,false])
  return p
 },
 async 'Sam teaches, listens, corrects and helps'(browser){
  const p=await open(browser);await create(p,'Korean')
  const hears=async words=>{await p.waitForFunction(()=>basicNow.phase==='ear'&&voice?.rec);await p.evaluate(w=>w?window.ear.say(w):window.ear.onend(),words)}
  const line=text=>p.waitForFunction(t=>window.spoken.some(([x])=>x.includes(t)),text),since=()=>p.evaluate(()=>{const all=window.spoken.map(x=>x[0]);window.spoken.length=0;return all})
  await p.click('[data-do=basics-start]')
  await p.waitForFunction(()=>basicNow.phase==='ear')
  // The meaning in Russian, the phrase, its parts, a tip, the whole.
  let all=await since()
  for(const x of ['Новая фраза:','Здравствуйте.','안녕하세요.','안녕','하세요','Теперь целиком. Повторите.'])assert.ok(all.includes(x),x+' | '+all)
  assert.ok((await p.locator('.pieces').innerText()).includes('ан-нён'));assert.equal(await p.locator('.written').count(),0)
  // One part is missing: Sam names it, and the letters are shown small.
  await hears('안녕');await line('Вот это место');await p.waitForFunction(()=>basicNow.phase==='ear'&&basicNow.tries===1)
  assert.deepEqual(await p.locator('.pieces .missed').count(),1);assert.ok(await p.locator('.written').isVisible())
  all=await since();assert.ok(all.includes('하세요')&&!all.includes('안녕'),''+all)
  await hears('');await line('Я вас не слышу')
  await hears('안녕하세요');await p.waitForFunction(()=>C.basics.run.at===1)
  // The next phrase: three misses, then Sam goes on and brings it back.
  for(const n of [1,2,3]){await hears('물');if(n<3)await p.waitForFunction(n=>basicNow.tries===n&&basicNow.phase==='ear',n)}
  await line('Мы к ней ещё вернёмся');await p.waitForFunction(()=>C.basics.run.at===2)
  assert.ok(await p.evaluate(()=>C.basics.run.steps.some(s=>s.back&&s.id==='greet-2')))
  // From memory: nothing on screen but the meaning, the button gives the beginning.
  await p.waitForFunction(()=>basicStep().k==='say'&&basicNow.phase==='ear');assert.equal(await p.locator('.pieces').count(),0)
  await p.click('[data-do=basics-hint]');await line('Начинается так');await p.waitForFunction(()=>basicNow.phase==='ear')
  assert.equal(await p.locator('.pieces button').count(),1)
  await hears('안녕하세요');await p.waitForFunction(()=>C.basics.run.at===3);assert.equal(await p.evaluate(()=>C.basics.words['greet-1'].step),4)
  // Pause, a dialog and leaving switch the microphone off.
  await p.click('[data-do=basics-pause]');assert.ok(await p.evaluate(()=>!voice&&basicNow.phase==='stopped'));await p.waitForTimeout(100);assert.ok(await p.evaluate(()=>!voice))
  await p.click('[data-do=basics-go]');await p.waitForFunction(()=>basicNow.phase==='ear'&&voice)
  await p.click('#look [data-do="view:book"]');assert.ok(await p.evaluate(()=>!!voice))
  await p.evaluate(()=>go('home'));await p.waitForTimeout(100);assert.deepEqual(await p.evaluate(()=>[voice,screen]),[null,'home'])
  return p
 },
 async 'without speech recognition the learner checks alone'(browser){
  const p=await open(browser,{ears:false});await create(p,'French');await p.click('[data-do=basics-start]')
  await p.waitForFunction(()=>basicNow.phase==='self')
  assert.equal(await p.locator('[data-do=basics-speak],[data-do=basics-quiet]').count(),0)
  await p.click('[data-do=basics-next]');await p.evaluate(()=>nextBasic());await p.waitForFunction(()=>basicStep().k==='say'&&basicNow.phase==='self')
  await p.click('[data-do=basics-show]');assert.ok(await p.locator('.pieces').isVisible());await p.click('[data-do=basics-miss]');return p
 },
 async 'a course of the first version is brought up to date'(browser){
  const p=await open(browser);await create(p,'Korean')
  const r=await p.evaluate(async()=>{
   const b=C.basics,old=n=>Array.from({length:n},(_,i)=>({text:'옛'+i,meaning:'x'+i,say:'ет',cue:'c',cueMeaning:'m'}))
   delete b.v;b.script=false;b.sets={greet:old(8),me:old(8),cafe:old(16)};b.words={'greet-1':{step:1,box:0,due:'2027-01-01'},'me-1':{step:4,box:1,due:'2027-01-01'}};b.run={number:1,kind:'new',fresh:['greet-1'],old:[],at:1,missed:[],steps:[{part:0,k:'listen',id:'greet-1'},{part:0,k:'listen',id:'greet-1'}]}
   const first=await upgradeBasics(C),again=await upgradeBasics(C)
   return [first,again,b.script,b.run,b.sets.greet[0].parts.length,b.sets.me[0].text,b.sets.cafe.length,Object.keys(b.words).join(),basicOld().join()]
  })
  assert.deepEqual(r,[true,false,true,undefined,2,'옛0',16,'me-1','cafe']);return p
 },
 async 'a Live session is led by Sam and counted by the app'(browser){
  const p=await open(browser);await create(p,'Korean')
  await p.evaluate(async()=>{
   info.live={configured:true,enabled:true,budget:100,month:'2026-12',seconds:0,minimum:15,left:90000,model:'m'};draw()
   start=async l=>{enterLesson(l);voice={kind:'duplex',ready:true,phase:'listen',status:'',cid:C.id,lesson:L,lines:{},limit:100,spent:0,budget:100,since:0,clock:0};draw()}
  })
  await p.click('.hero [data-do=basics-live]');await p.waitForSelector('#coachBoard')
  const talk=async(role,text)=>p.evaluate(([role,text])=>{L.chat.push({role,text,live:true});paintCoach()},[role,text])
  await talk('teacher','Скажите: 안녕하세요.');await talk('me','안녕하세요')
  assert.equal(await p.locator('#coachBoard svg').count(),1)
  await talk('teacher','А как сказать спасибо?');await talk('me','감사합니다');await talk('teacher','Теперь 괜찮아요.');await talk('me','괜찮아요')
  assert.deepEqual(await p.evaluate(()=>[L.coach.fresh.length,L.zeroStart,coachMarks()]),[3,true,{'greet-1':2,'greet-2':4,'greet-3':2}])
  await p.evaluate(async()=>{stopVoice=()=>{voice=null};await handle('endvoice')})
  assert.deepEqual(await p.evaluate(()=>[screen,C.basics.n,C.basics.run,C.basics.words['greet-2'].step,C.lessons.at(-1).done]),['basics',1,undefined,4,true])
  // Nothing was said: the session stays open.
  assert.deepEqual(await p.evaluate(async()=>{await startBasics(true);await endCoach();return [screen,C.basics.n,!!C.basics.run]}),['home',1,true])
  return p
 },
 async 'topics by AI are kept one by one'(browser){
  const p=await open(browser);p.box.stop=3;await create(p,'Spanish')
  assert.equal(await p.evaluate(()=>basicMissing().length),9)
  await p.click('.hero [data-do=basics-make]');await p.click('dialog [type=submit]')
  await p.waitForFunction(()=>basicFault&&!basicMaking)
  assert.deepEqual(await p.evaluate(()=>Object.keys(C.basics.sets)),['greet','me'])
  assert.equal(Object.keys(p.box.state.courses.at(-1).basics.sets).length,2)
  p.box.stop=0
  // The first topics are enough to begin.
  assert.ok(await p.locator('.hero [data-do=basics-start]').isVisible())
  await p.click('.hero [data-do=basics-make]');await p.click('dialog [type=submit]')
  await p.waitForFunction(()=>!basicMissing().length&&!basicMaking)
  assert.deepEqual(p.box.asked,['greet','me','help','help','cafe','shop','way','family','time','health'])
  return p
 },
 async 'topics, level and the course menu'(browser){
  const p=await open(browser);await create(p,'French')
  await p.evaluate(()=>{C.basics.words['cafe-1']={step:1,box:0,due:'2027-01-01'};return go('course')})
  await p.click('[data-do=basics-topics]')
  assert.ok(await p.locator('[name=topic-cafe]').isDisabled())
  await p.uncheck('[name=topic-shop]');await p.click('dialog [type=submit]')
  assert.ok((await p.locator('#modalMsg').innerText()).includes('5'))
  await p.check('[name=topic-hotel]');await p.click('dialog [type=submit]');await p.waitForFunction(()=>!dialog.open)
  assert.deepEqual(await p.evaluate(()=>[C.basics.topics.includes('hotel'),C.basics.topics.includes('shop'),C.basics.topics[3],basicMissing()]),[true,false,'cafe',['hotel']])
  assert.ok((await p.locator('#look .learner').getAttribute('title'))&&await p.evaluate(()=>document.querySelector('#look').textContent.includes('С нуля')))
  // Another level closes the course, "From zero" opens it again with its progress.
  for(const [level,on] of [['A2',false],['zero',true]]){
   await p.evaluate(()=>handle('edit'));await p.selectOption('dialog [name=level]',level);await p.click('dialog [type=submit]');await p.waitForFunction(()=>!dialog.open)
   assert.deepEqual(await p.evaluate(()=>[basicsOn(),!!C.basics.words['cafe-1']]),[on,true])
  }
  await p.evaluate(()=>handle('plan'));assert.ok(await p.locator('dialog [data-do=basics]').isVisible());await p.keyboard.press('Escape')
  // Sam keeps to the known phrases, in a conversation of its own.
  await p.evaluate(async()=>{C.basics.last={ids:[],missed:[]};await talkBasics()})
  assert.deepEqual(await p.evaluate(()=>[L.kind,L.zeroStart,L.phrases.length,screen]),['free',true,1,'lesson'])
  return p
 },
}
async function test(){
 const browser=await chromium.launch({channel:'msedge',headless:true}),names=Object.keys(checks).filter(n=>!process.argv[2]||n.includes(process.argv[2])),failed=[]
 await Promise.all(names.map(async name=>{
  try{const p=await checks[name](browser);assert.deepEqual(p.errors,[]);await p.close()}catch(err){failed.push(name);console.error('FAILED: '+name+'\n'+err.message.slice(0,1800))}
 }))
 await browser.close()
 if(failed.length)process.exit(1)
 console.log('From zero checks OK · '+names.length)
}
test()
