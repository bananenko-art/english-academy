// The two page layouts in headless Edge: side menu and book. Offline, all requests are answered here.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const voiceOptions=require('./voices.json')
const web=path.join(__dirname,'web'),origin='http://127.0.0.1:18748'
const sizes=[[1440,900],[1366,650],[1040,760],[820,900],[390,844]]

async function open(browser,box={state:null,rev:0},size=sizes[0],deviceScaleFactor=1){
 const p=await browser.newPage({viewport:{width:size[0],height:size[1]},deviceScaleFactor}),errors=[]
 p.setDefaultTimeout(7000)
 p.on('pageerror',e=>errors.push(String(e)))
 await p.route('**/*',async r=>{
  const url=new URL(r.request().url())
  if(url.origin!==origin)return r.abort()
  const name=url.pathname.slice(1)||'index.html',file=path.join(web,name)
  if(!name.startsWith('api/'))return fs.existsSync(file)?r.fulfill({path:file}):r.fulfill({status:404,body:''})
  const status={folder:'',backup:{status:'off'},keys:{},plan:{connected:false,models:[]}}
  if(name==='api/state')return r.fulfill({json:{...status,rev:box.rev,state:box.state,voiceOptions,version:'1.5',build:'0123456789'}})
  if(name==='api/status')return r.fulfill({json:status})
  if(name==='api/save'){if(box.slow)await new Promise(done=>setTimeout(done,box.slow));box.state=r.request().postDataJSON().state;return r.fulfill({json:{rev:++box.rev,status:'off'}})}
  if(name==='api/usage')return r.fulfill({json:[]})
  if(name==='api/content/list')return r.fulfill({json:[]})
  if(name==='api/programme/list')return r.fulfill({json:{folder:'',files:[]}})
  if(name==='api/content/cancel')return r.fulfill({json:{}})
  if(name==='api/content/preview')return r.fulfill({json:{prompt:'Prompt',prompts:[],files:[]}})
  if(name==='api/connect'){status.keys={Claude:true};status.plan.connected=true;return r.fulfill({json:status})}
  if(name==='api/claude'){
   const {act}=r.request().postDataJSON(),c=box.claude||={};(box.acts||=[]).push(act)
   if(act==='login')c.signed=true
   if(act==='on'||act==='off')c.on=act==='on'
   Object.assign(c,{plan:c.signed?'pro':'',connected:!!(c.on&&c.signed)})
   status.plan.connected=true
   return r.fulfill({json:{...status,claude:{...c}}})
  }
  if(name==='api/ask'){box.asked=(box.asked||0)+1;if(box.claudeLimit&&box.state.tutor==='ClaudePlan')return r.fulfill({status:400,json:{error:'CLAUDE_LIMIT'}});return box.limit&&!/^Claude/.test(box.state.tutor)?r.fulfill({status:400,json:{error:'LIMIT'}}):(x=>box.error?r.fulfill({status:400,json:{error:box.error}}):r.fulfill({json:x}))(box.reply?.(r.request().postDataJSON())||{feedback:'Good.',success:true,complete:false,next:'And then?',summary:'ok'})}
  if(name==='api/content/dates')return r.fulfill({json:box.dates||{}})
  if(name==='api/writers')return r.fulfill({json:{models:[]}})
  errors.push(name);return r.abort()
 })
 await p.goto(origin)
 await p.waitForSelector('.hero')
 await p.addStyleTag({content:'*{transition:none!important;animation:none!important}'})
 return Object.assign(p,{box,errors})
}

// A learner in the middle of the first built-in lesson, with paid voice switched on but never called.
async function learner(p,{view='side',ui='en',accent='green'}={}){
 await p.evaluate(async([view,ui,accent])=>{
  Object.assign(S,{view,ui,accent})
  info.live={configured:true,enabled:true,budget:100,month:'2026-12',seconds:840,minimum:15,left:90000,model:'gpt-live-1.2'}
  info.plan={connected:true,models:[],email:''}
  const l=regular()[0]
  await refreshLesson(l)
  C.name='Alex';C.words=l.words.slice(0,14).map((w,i)=>({...w,due:i<6?1:2,hits:0}))
  C.activity[dateKey()]=1900
  C.errors=[{original:'He work in York',better:'He works in York',why:'Third person -s.',date:dateKey(),critical:true}]
  Object.assign(l,{started:true,seconds:760,index:1,question:l.tasks[1].ask,stageWork:{0:{}},practice:{index:7,items:{}}})
  for(let i=0;i<7;i++)l.practice.items[i]={text:l.exercises[i].answers[0],ok:true}
  C.current=l.id
  await save();draw()
 },[view,ui,accent])
}
const stage=(p,i)=>p.evaluate(async i=>{if(L!==regular()[0])await start(regular()[0]);if(L.index!==i)await selectStage(i)},i)
const screens={
 home:p=>p.evaluate(()=>go('home')),course:p=>p.evaluate(()=>go('course')),words:p=>p.evaluate(()=>go('words')),
 cards:p=>p.evaluate(async()=>{await go('words');await handle('cards');await handle('show')}),
 progress:p=>p.evaluate(()=>go('progress')),
 letters:p=>p.evaluate(async()=>{const level=C.level;C.level='A1';await go('letters');C.level=level}),
 ...Object.fromEntries([0,1,2,3,4,5].map(i=>['stage'+i,p=>stage(p,i)])),
 pause:p=>p.evaluate(()=>handle('pause')),
 call:async p=>{await stage(p,3);await p.evaluate(()=>{paused=false;voice={kind:'duplex',ready:true,phase:'listen',status:'',cid:C.id,lesson:L,lines:{teacher:{text:'So how are you finding Larkhill Road?'}},limit:100,spent:0,budget:100,since:0};draw()})},
 intro:p=>p.evaluate(()=>{voice=null;L={kind:'intro',id:'w',guide:{target:'w',details:['The timer runs only during a lesson.','Your answers stay on this computer.']},chat:[],seconds:0,index:0,question:'',title:'Meet your tutor'};screen='lesson';paused=false;draw()}),
 trainer:p=>p.evaluate(()=>{const l=lesson({...localTrainer(),level:C.level,homework:'',turns:0,when:lessonTime(),liveStyle:randomVoice()},'trainer');l.initialStyle={...l.liveStyle};C.lessons.push(l);L=l;draw()}),
 done:p=>p.evaluate(async()=>{const l=C.lessons.pop()&&regular()[0];Object.assign(l,{done:true,summary:'Good work.',homework:'Write five sentences.',chat:[{role:'teacher',text:'How did you meet?'},{role:'me',text:'At work.'}]});await start(l)}),
 // Three courses: the ready-made lessons, a finished one and one that is being written.
 ...Object.fromEntries(['home','course'].map(name=>[name+'Chosen',p=>p.evaluate(async name=>{
  const add=(id,title,done,programme)=>C.lessons.some(l=>l.id===id)||C.lessons.push({...structuredClone(regular()[1]),unit:undefined,sample:undefined,started:false,id,title,done,level:'B2',programme})
  for(let i=0;i<4;i++)add('old'+i,'Travel '+i,true,{id:'old',length:'topic',topic:'Travelling for work'})
  const planned=Array.from({length:12},(x,i)=>'Planned lesson '+(i+1)),made={length:'full',stage:1,topic:'Speak at work\nTell stories',created:'2026-12-26T09:00:00+00:00'}
  for(let i=0;i<2;i++)add('new'+i,planned[i],false,{id:'new',...made})
  const job={id:'new',cid:C.id,state:'draft',level:'B2',titles:planned,count:12,done:14,total:74,added:[1,2],finished:[],...made}
  builds.set(job.id,{job,since:Date.now()-6e5,from:0});C.programme='new'
  await go(name)
 },name)])),
 chooser:p=>p.evaluate(async()=>{await go('home');await chooseProgramme()}),
 limit:p=>p.evaluate(async()=>{await go('home');voice=null;limitDialog()}),
 amount:p=>p.evaluate(async()=>{
  await go('course')
  const steps=[{id:'3-words',state:'ready'}],list=[{value:'plan|ChatGPT|m',name:'Astra',provider:'ChatGPT',mode:'plan',best:true}]
  await renderContentGeneration({id:'part',cid:C.id,mode:'plan',provider:'ChatGPT',model:'m',writer:list[0].value,state:'draft',length:'full',topic:'Work',count:12,written:2,upto:2,resting:true,added:[1,2],done:14,total:14,next:[],later:'3-words',steps,used:14,budget:148,titles:Array.from({length:12},(x,i)=>'Lesson '+(i+1)),failures:{},review:[],prompts:[],sources:[],rules:{folder:'',files:[]}})
  const field=dialog.querySelector('[name=lessons]');field.value='0';field.onchange()}),
 // The last ones: a second course, begun from zero.
 zero:p=>p.evaluate(async()=>{const c=course('Alex','French','fr-FR','A1','','Russian');await addBasics(c);S.courses.push(c);C=c;S.cid=c.id;basicOrder().slice(0,30).forEach((id,i)=>c.basics.words[id]={step:i%5,box:1,due:'2026-01-01'});c.basics.n=12;c.basics.script=true;await go('home');document.querySelector('.basicsBoard details').open=true}),
 zeroCourse:p=>p.evaluate(()=>go('course')),
 ...Object.fromEntries(['teach','repeat','ear','pick','say','talk'].map(k=>['zero-'+k,p=>p.evaluate(async k=>{if(!C.basics.run)await startBasics();else await go('basics');const run=C.basics.run;run.steps[run.at]={part:3,k,id:'way-1'};Object.assign(C.basics.words,{'way-1':{step:3,box:0,due:'2026-01-01'}});openStep();pauseBasics();
  Object.assign(basicNow,{line:'Почти! Вот это место пока не слышно. Послушайте и повторите.',phase:{teach:'echo',repeat:'ear',say:'ear',talk:'self'}[k]||'choose',...k==='teach'?{part:1}:k==='pick'?{pick:basicItem('way-1').text,open:true}:k==='ear'?{pick:'x'}:{said:'excusez moi gare',tries:2,ok:false,miss:[1],open:true}});draw()},k)])),
 zeroEnd:p=>p.evaluate(async()=>{while(C.basics.run)await nextBasic(C.basics.run.at%4>0);draw()}),
}

// Buttons whose words are cut off, or that stick out of the page or its scrolling part.
const cut=()=>[...document.querySelectorAll('button,select,h1,h2,.task')].filter(x=>x.offsetWidth&&!x.closest('dialog')).filter(x=>{
 const r=x.getBoundingClientRect(),part=x.closest('.page,.help')?.getBoundingClientRect(),right=Math.min(innerWidth,part?.right||innerWidth)
 return r.right>right+1||r.left<-1||x.tagName==='BUTTON'&&x.scrollWidth>x.clientWidth+1&&getComputedStyle(x).fontSize!=='0px'
}).map(x=>(x.dataset.do||x.tagName)+': '+x.textContent.trim().slice(0,30))
// Text with less contrast than 4.5:1 against what is really behind it.
const pale=()=>{
 const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
 const rgba=c=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=c;ctx.fillRect(0,0,1,1);const d=ctx.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]/255]}
 const over=(a,b)=>[0,1,2].map(i=>a[i]*a[3]+b[i]*(1-a[3])).concat(1)
 const behind=x=>{const list=[];for(;x;x=x.parentElement){const c=rgba(getComputedStyle(x).backgroundColor);list.push(c);if(c[3]>.99)break}return list.reverse().reduce((b,c)=>over(c,b),[255,255,255,1])}
 const light=c=>c.slice(0,3).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0)
 const found=new Set(),walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
 for(let n;n=walk.nextNode();){
  const x=n.parentElement
  if(!n.data.trim()||!x.offsetWidth||x.closest('svg,script,option,dialog:not([open]),:disabled,#notice')||getComputedStyle(x).fontSize==='0px')continue
  const back=behind(x),front=over(rgba(getComputedStyle(x).color),back),[a,b]=[light(front),light(back)].sort((m,n)=>n-m),ratio=(a+.05)/(b+.05)
  if(ratio<4.5)found.add(ratio.toFixed(2)+' '+(x.className||x.tagName)+': '+n.data.trim().slice(0,30))
 }
 return [...found]
}

const accents=['green','blue','plum','graphite','lagoon','turtle','olive']
const checks={
 async 'the switch and the colours are saved'(browser){
  const p=await open(browser),root=name=>p.evaluate(n=>document.documentElement.dataset[n],name)
  assert.equal(await root('view'),'side')
  assert.equal(await p.locator('#palette').isVisible(),false)
  await p.click('.colourButton')
  assert.equal(await p.locator('#palette button').count(),accents.length)
  assert.ok(await p.locator('footer .version').isVisible())
  const tone=()=>p.evaluate(()=>getComputedStyle(document.querySelector('header')).backgroundColor),tones=new Set([await tone()])
  for(const name of accents.slice(1)){
   await p.click('#palette .'+name) // the palette stays open to compare
   assert.equal(await root('accent'),name)
   assert.equal(await p.locator('#palette [aria-pressed=true]').getAttribute('data-do'),'accent:'+name)
   tones.add(await tone())
  }
  assert.equal(tones.size,accents.length)
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('#palette').isVisible(),false)
  await p.click('#look [data-do="view:book"]')
  assert.equal(await root('view'),'book')
  // The book takes the same colours.
  const paper=()=>p.evaluate(()=>getComputedStyle(document.body).backgroundColor),papers=new Set
  await p.click('.colourButton')
  for(const name of [...accents].reverse()){await p.click('#palette .'+name);papers.add(await paper())}
  assert.equal(papers.size,accents.length)
  await p.click('#palette .graphite')
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('.book .page').count(),2)
  await p.evaluate(()=>queue)
  assert.deepEqual([p.box.state.view,p.box.state.accent],['book','graphite'])
  await p.reload();await p.waitForSelector('.book')
  // The page of the book that the side menu does not have.
  await p.click('.tabs [data-do=speaking]')
  assert.ok(await p.locator('.rightPage [data-do=trainer-new], .rightPage [data-do^=trainer]').count())
  await p.click('#look [data-do="view:side"]')
  assert.equal(await p.evaluate(()=>screen),'home')
  assert.equal(await root('accent'),'graphite')
  // An unknown value in the saved data falls back to the default.
  await p.evaluate(()=>{S.view='x';S.accent='toString';draw()})
  assert.deepEqual([await root('view'),await root('accent')],['side','green'])
  return p
 },
 async 'Sam opens the warm-up and the challenge'(browser){
  const p=await open(browser);await learner(p)
  for(const [w,h] of [[1440,900],[1366,650]])for(const view of ['side','book']){
   await p.setViewportSize({width:w,height:h})
   await p.evaluate(v=>{S.view=v;draw()},view)
   for(const i of [0,5]){
    await stage(p,i)
    const fox=await p.locator('.samCard .teacherPic').boundingBox(),at=[view,i,w,h].join()
    assert.ok(fox.width>=90&&fox.height>=70&&fox.y>=0&&fox.y+fox.height<=h,at)
    assert.ok((await p.locator('.samBubble').innerText()).includes(await p.evaluate(()=>L.question)),at)
    assert.equal(await p.locator('.samCard [data-do=voice]').count(),1,at)
    assert.equal(await p.locator('#voice').count(),1,at)
   }
   for(const i of [1,2,3,4]){await stage(p,i);assert.ok(await p.locator('.tutorPanel .face').isVisible(),view+i);assert.equal(await p.locator('.samCard').count(),0)}
   await p.evaluate(()=>go('home'))
  }
  // The learner can still switch the fox off in the settings. His words on the home page remain a button.
  await p.evaluate(()=>{S.mascot=false;draw()})
  assert.equal(await p.locator('.illustration').count(),0)
  await p.click('[data-do=sam]');assert.equal(await p.locator('dialog .speakChoice').count(),2);await p.keyboard.press('Escape')
  // Beginners find the letters next to the vocabulary.
  const at=level=>p.evaluate(level=>{for(const l of C.lessons)l.level=level;C.level=level},level)
  await at('A1');await p.evaluate(async()=>{S.view='book';await go('words')});assert.ok(await p.locator('.leftPage [data-do=letters]').isVisible())
  await p.evaluate(()=>{S.view='side';draw()});assert.ok(await p.locator('nav [data-do=words]+[data-do=letters]').isVisible())
  await at('B1');await p.evaluate(()=>go('home'));await stage(p,0)
  assert.equal(await p.locator('.teacherPic').count(),0)
  assert.ok(await p.locator('.samBubble').isVisible())
  return p
 },
 async 'both layouts offer the same functions'(browser){
  const p=await open(browser);await learner(p)
  const acts=async names=>{
   const all=new Set()
   for(const name of names){await screens[name](p);for(const a of await p.evaluate(()=>[...document.querySelectorAll('[data-do]')].filter(x=>x.offsetWidth).map(x=>x.dataset.do)))all.add(a)}
   return all
  }
  const main=['pick','topic','free','trainer-new','edit','demo','welcome','lang','settings','quit','profiles','storage','cards','word']
  const step=['home','lang','settings','quit','lesson-about','pause','finish','voice','ask-teacher','dictate','answer','writing-send','previous','skip','hint','translate','say','slow','word','extra-picker','round:1','stage:0','stage:5','listen','provider']
  const seen={}
  for(const view of ['side','book']){
   await p.evaluate(v=>{S.view=v;draw()},view)
   await screens.home(p)
   const pages=await acts(['home','course','words','progress'])
   await screens.home(p);await p.click('[data-do=sam]')
   for(const a of ['welcome','demo']){assert.ok(await p.locator(`dialog [data-do=${a}]`).isVisible(),view);pages.add(a)}
   await p.keyboard.press('Escape')
   if(view==='book'){await p.evaluate(()=>go('speaking'));for(const a of await p.evaluate(()=>[...document.querySelectorAll('[data-do]')].map(x=>x.dataset.do)))pages.add(a)}
   const steps=await acts(['stage0','stage1','stage2','stage3','stage4','stage5'])
   seen[view]=[pages,steps]
   await p.locator('[data-do=lesson-about]').click()
   assert.ok((await p.locator('dialog').innerText()).length>100)
   assert.ok(await p.locator('dialog [data-do=difficulty]').isVisible())
   await p.keyboard.press('Escape')
   await p.evaluate(()=>go('home'))
   await p.locator('[data-do=profiles]').click()
   assert.ok(await p.locator('dialog [data-do=edit]').isVisible())
   await p.keyboard.press('Escape')
  }
  if(process.env.LIST)console.log(seen)
  for(const [n,wanted] of [main,step].entries())for(const view in seen)assert.deepEqual(wanted.filter(a=>!seen[view][n].has(a)),[],view)
  return p
 },
 // The user's own window is low, on a sharp screen. A plain screen keeps the full size.
 async 'a low window shows the whole menu'(browser){
  for(const [size,sharp] of [[[1354,630],2.75],[[1354,630],1],[[1280,560],2],[[1280,560],1]]){
   const p=await open(browser,undefined,size,sharp),at=size+' x'+sharp;await learner(p,{ui:'ru'})
   assert.ok(Math.abs(await p.evaluate(()=>document.body.currentCSSZoom)-(sharp>1?.8:1))<.01,at)
   for(const page of ['home','stage1']){
    await screens[page](p)
    const [foot,parts,hidden,top]=await p.evaluate(()=>{
     const menu=document.querySelector('.menuTop')
     return [document.querySelector('footer').getBoundingClientRect().top,[...document.querySelectorAll('.menuTop,.clockBox button')].map(x=>x.getBoundingClientRect().bottom),
      menu.scrollHeight-menu.clientHeight,menu.getBoundingClientRect().height]})
    assert.ok(parts.length&&parts.every(y=>y<=foot),at+' '+page)
    if(size[1]===630&&sharp>1)assert.ok(hidden<=0,page+' '+hidden)
    assert.ok(top>120,at+' '+page+' '+top)
   }
   // Parts as high as the window end at its edge.
   const help=await p.locator('.help').boundingBox()
   assert.ok(Math.abs(help.y+help.height-size[1])<2,at+' '+help.height)
   await p.evaluate(()=>handle('view:book'))
   assert.ok(await p.evaluate(()=>document.querySelector('footer').getBoundingClientRect().bottom<=innerHeight+1||innerHeight<561),at)
   assert.deepEqual(p.errors,[]);if(at!=='1280,560 x1')await p.close();else return p
  }
 },
 async 'the layout and the colour keep one place'(browser){
  const p=await open(browser);await learner(p)
  for(const [width,height] of [[1692,788],[1440,900],[1366,650],[1100,700],[1040,760],[820,900],[390,844]])for(const name of ['home','words','progress','stage0','stage3','call']){
   await p.setViewportSize({width,height})
   const spots=[]
   for(const view of ['side','book']){
    await p.evaluate(v=>{voice=null;S.view=v;draw()},view);await screens[name](p)
    const at=[name,width,view].join(),box=await p.locator('#look').boundingBox();spots.push([Math.round(box.x+box.width),Math.round(box.y)])
    assert.ok(box.x>=0&&box.x+box.width<=width&&box.y<20,at)
    const under=await p.evaluate(()=>{
     const a=document.querySelector('#look').getBoundingClientRect()
     return [...document.querySelectorAll('header button,main button,main select,h1,h2,.pill,.timer,.lessonName,.tutorName')].filter(x=>x.offsetWidth).filter(x=>{
      // A heading is as wide as its row, so its words are measured.
      const range=document.createRange();range.selectNodeContents(x)
      const b=/^H/.test(x.tagName)?range.getBoundingClientRect():x.getBoundingClientRect()
      return b.left<a.right-1&&b.right>a.left+1&&b.top<a.bottom-1&&b.bottom>a.top+1
     }).map(x=>x.tagName+' '+(x.dataset.do||x.textContent.trim().slice(0,30)))})
    assert.deepEqual(under,[],at)
   }
   // The book has the programme button there too, outside a lesson, so the block is wider. Its right end stays.
   assert.deepEqual(spots[0],spots[1],name+width)
   assert.deepEqual(await p.locator('#look>[data-do]').evaluateAll(all=>all.map(x=>x.dataset.do)),['provider','lang','settings','quit',...['home','words','progress'].includes(name)?['pick']:[],'profiles'])
  }
  return p
 },
 async 'the corner stays while the page scrolls'(browser){
  const p=await open(browser,undefined,[1354,630],2.75);await learner(p,{ui:'ru'});await p.evaluate(()=>{C.name='Константин Константинопольский';draw()})
  for(const name of ['home','course','words','stage3','stage4']){
   await screens[name](p)
   const spot=()=>p.locator('#look').boundingBox(),before=await spot()
   await p.evaluate(()=>scrollTo(0,300));await p.waitForTimeout(60)
   assert.deepEqual(await spot(),before,name)
   if(await p.evaluate(()=>scrollY>24))assert.equal(await p.evaluate(()=>getComputedStyle(document.body,'::before').opacity),'1',name)
   await p.locator('#look [data-do=profiles]').click()
   assert.ok(await p.locator('dialog [data-do=edit]').isVisible());await p.keyboard.press('Escape')
  }
  return p
 },
 async 'one button chooses, makes and loads programmes'(browser){
  const p=await open(browser,undefined,[1354,630],2);await learner(p)
  await p.route('**/api/writers',r=>r.fulfill({json:{models:[]}}))
  for(const view of ['side','book']){
   await p.evaluate(v=>{S.view=v;return go('home')},view)
   assert.match(await p.locator('.programmeButton').innerText(),/English · B1/,view)
   await p.click('.programmeButton');await p.waitForSelector('dialog[open] #shelf')
   for(const act of ['shelf-other','shelf-new','shelf-add','folder','shelf-level:zero','shelf-level:C2','shelf-open:ready','shelf-save:ready'])
    assert.ok(await p.locator(`dialog [data-do="${act}"]`).isVisible(),view+' '+act)
   assert.ok(await p.evaluate(()=>dialog.scrollHeight<=dialog.clientHeight+1&&dialog.scrollWidth<=dialog.clientWidth),'the window fits')
   if(process.env.RESULT)await p.screenshot({path:path.join(process.env.RESULT,view+'-chooser.png')})
   assert.deepEqual(await p.evaluate(pale),[],view)
   // A level without a programme says so and offers to make one.
   await p.click('dialog [data-do="shelf-level:A2"]')
   assert.match(await p.locator('#shelf').innerText(),/No programme for English · A2 yet[^]*Create a programme at A2/)
   await p.click('dialog [data-do=shelf-new]');await p.waitForSelector('dialog [name=length]')
   assert.match(await p.locator('dialog').innerText(),/New programme[^]*English · A2/)
   assert.equal(await p.locator('dialog [name=base]').count(),0)
   for(const kind of ['recap','topic','full']){
    await p.selectOption('dialog [name=length]',kind)
    assert.equal(await p.locator('dialog [name=topic]').inputValue()==='',kind==='topic')
   }
   await p.keyboard.press('Escape')
   assert.equal(await p.evaluate(()=>C.level),'B1') // looking changes nothing
  }
  // A language the learner does not study is added only when something is put into it.
  await p.click('.programmeButton');await p.click('dialog [data-do=shelf-other]');await p.selectOption('#shelfOther','French')
  assert.ok(await p.locator('dialog [data-do=shelf-starter]').count()+await p.locator('dialog [data-do=shelf-new]').count())
 assert.equal(await p.locator('dialog [data-do^="shelf-save:"]').count(),0) // no programme there yet
  await p.keyboard.press('Escape')
  assert.equal(await p.evaluate(()=>S.courses.length),1)
  return p
 },
 async 'the cards do not wait for saving'(browser){
  const p=await open(browser);await learner(p,{view:'book'});await screens.cards(p)
  assert.ok(!(await p.locator('main').innerText()).includes(await p.evaluate(()=>C.words[3].meaning)))
  p.box.slow=1500
  const left=()=>p.evaluate(()=>flash.items.length),count=await left()
  const took=await p.evaluate(async()=>{const from=performance.now();for(const act of ['hit','show','miss','show','hit'])await handle(act);return performance.now()-from})
  assert.equal(await left(),count-3)
  assert.ok(took<700,'three cards took '+Math.round(took)+' ms')
  await p.waitForFunction(()=>!dirty)
  assert.equal(p.box.state.courses[0].words.filter(w=>w.hits).length,2)
  return p
 },
 async 'switching keeps the answer and the call'(browser){
  const p=await open(browser);await learner(p);await stage(p,4)
  await p.fill('#draft','Half a sentence')
  for(const view of ['book','side']){
   await p.click('#look [data-do="view:'+view+'"]')
   assert.deepEqual(await p.evaluate(()=>[S.view,L.index,document.querySelector('#draft').value]),[view,4,'Half a sentence'])
  }
  await screens.call(p)
  for(const view of ['book','side']){
   await p.click('#look [data-do="view:'+view+'"]')
   assert.ok(await p.evaluate(()=>voice?.kind==='duplex'&&screen==='lesson'))
   assert.ok(await p.locator('#callStage [data-do=endvoice]').isVisible())
   await p.waitForFunction(()=>document.querySelector('.callText').innerText.includes('Larkhill'))
  }
  // In a low window the button that ends the call stays in sight.
  await p.setViewportSize({width:1366,height:620})
  for(const view of ['book','side']){
   await p.evaluate(v=>{S.view=v;draw()},view)
   const stop=await p.locator('#callStage [data-do=endvoice]').boundingBox()
   assert.ok(stop.y+stop.height<=620,view+' '+(stop.y+stop.height))
  }
  return p
 },
 async 'the book shows five exercises at a time'(browser){
  const p=await open(browser);await learner(p,{view:'book'});await stage(p,1)
  const numbers=()=>p.locator('.setRow .askNumber').allInnerTexts()
  assert.deepEqual((await numbers()).map(Number),[6,7,8,9,10])
  const right=await p.evaluate(()=>L.exercises[7].answers[0])
  await p.locator('.setRow').nth(2).getByRole('button',{name:right,exact:true}).click()
  await p.waitForFunction(()=>L.practice.items[7]?.ok)
  // Another exercise of the set is answered without opening it first.
  const wrong=await p.evaluate(()=>{const n=[8,9].find(n=>L.exercises[n].options);const q=L.exercises[n];return [n,q.options.find(o=>!q.answers.includes(o))]})
  await p.locator('.setRow').nth(wrong[0]-5).getByRole('button',{name:wrong[1],exact:true}).click()
  await p.waitForFunction(n=>L.practice.items[n]?.ok===false,wrong[0])
  await p.locator('.setRow .wrong').waitFor()
  await p.locator('.numbers button').last().click()
  assert.deepEqual((await numbers()).map(Number),[16,17,18,19,20])
  // The side menu shows the same exercise on its own.
  await p.click('#look [data-do="view:side"]')
  assert.equal(await p.locator('.setRow').count(),0)
  assert.equal(await p.locator('.quickCheck .sentence').count(),1)
  assert.equal(await p.locator('.numbers button').count(),20)
  return p
 },
}
Object.assign(checks,{
 async 'the hours and the step of the level'(browser){
  const p=await open(browser);await learner(p)
  // Only finished lessons of this level count: 6 for the second step, 18 for the third. The ready-made ones are B1.
  assert.deepEqual(await p.evaluate(()=>{
   const list=n=>({level:'B2',lessons:Array.from({length:n},()=>({kind:'course',done:true,level:'B2',seconds:3600}))})
   const old={level:'B2',lessons:Array.from({length:20},()=>({kind:'course',done:true,sample:true,seconds:3600}))}
   return [...[0,5,6,17,18].map(n=>courseStage(list(n))),courseStage(old),levelSeconds(old),levelSeconds(list(5))]
  }),[1,1,2,2,3,1,0,18000])
  for(const view of ['side','book']){
   await p.evaluate(v=>{S.view=v;draw()},view)
   await screens.home(p);assert.match(await p.locator('.levelLine').innerText(),/ of ~\d+ h · course [123]\/3/,view)
   await screens.progress(p);assert.equal(await p.locator('.levelCard li').count(),3,view);assert.equal(await p.locator('.levelCard [aria-current=step]').count(),1,view)
  }
  return p
 },
 async 'a new programme builds on the lessons of its language'(browser){
  const p=await open(browser);await learner(p)
  await p.evaluate(async()=>{
   const c=course('Alex','Spanish','es-ES','B2','','English');c.goals='Films';c.learnerId=C.learnerId;S.courses.push(c)
   c.lessons=Array.from({length:6},(x,i)=>({...regular()[0],id:'es'+i,index:i,done:true,level:'B2',sample:false}))
  })
  const step=p.locator('dialog [name=stage]'),open1=await p.evaluate(()=>C.id),other=await p.evaluate(()=>S.courses.at(-1).id)
  await p.click('.programmeButton');await p.click('dialog [data-do^="shelf-language:"]:has-text("Spanish")');await p.click('dialog [data-do=shelf-new]')
  await p.waitForSelector('dialog [name=length]')
  assert.equal(await step.inputValue(),'2')
  assert.equal(await p.locator('dialog [name=topic]').inputValue(),'Films')
  assert.equal(await p.evaluate(()=>C.id),open1) // looking changes nothing
  assert.ok((await p.locator('#courseHours').innerText()).trim())
  await step.selectOption('3')
  let sent
  await p.route('**/api/content/start',r=>{sent=r.request().postDataJSON();return r.fulfill({status:400,json:{error:'BUSY'}})})
  await p.click('dialog form [type=submit]')
  await p.waitForFunction(id=>C.id===id,other)
  for(let n=0;!sent&&n<50;n++)await p.waitForTimeout(50)
  assert.deepEqual([sent.cid,sent.level,sent.stage,sent.topic],[other,'B2',3,'Films'])
  return p
 },
 async 'the second draft starts from the first one'(browser){
  const p=await open(browser);await learner(p);await stage(p,4)
  assert.equal(await p.evaluate(()=>firstDraft(L)),'') // below C1 the second text has its own topic
  await p.evaluate(()=>{
   L.exercises=[...L.exercises,{kind:'rewrite'}];L.rounds={...L.rounds,4:1};L.writing=null;L.draft=''
   L.stageWork={...L.stageWork,4:{writing:{text:'My first version.'}}};draw()
  })
  const text=await p.evaluate(()=>firstDraft(L))
  assert.equal(text,'My first version.')
  await p.click('[data-do=writing-first]')
  assert.equal(await p.locator('textarea').evaluateAll(x=>x.some(e=>e.value==='My first version.')),true)
  assert.equal(await p.locator('[data-do=writing-first]').count(),0)
  return p
 },
})
for(const view of ['side','book'])for(const ui of ['en','ru'])checks[`${view}, ${ui}: everything fits`]=async browser=>{
 const p=await open(browser),faults=[];await learner(p,{view,ui})
 for(const name in screens){
  await p.setViewportSize({width:1440,height:900})
  await screens[name](p)
  for(const [width,height] of sizes){
   await p.setViewportSize({width,height})
   const wide=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
   if(wide>0)faults.push(`${name} ${width}: ${wide} px too wide`)
   for(const x of await p.evaluate(cut))faults.push(`${name} ${width}: ${x}`)
   if(process.env.RESULT)await p.screenshot({path:path.join(process.env.RESULT,[view,ui,name,width].join('-')+'.png')})
  }
 }
 assert.deepEqual(faults,[])
 return p
}
for(const view of ['side','book'])for(const accent of accents)checks[`${view} ${accent}: text is easy to read`]=async browser=>{
 const p=await open(browser),faults=[];await learner(p,{view,accent})
 for(const name in screens){await screens[name](p);for(const x of await p.evaluate(pale))faults.push(name+' '+x)}
 assert.deepEqual(faults,[])
 return p
}

// One programme as a document for a USB stick or another computer.
checks['a programme is saved where the learner wants it']=async browser=>{
 const p=await open(browser,undefined,[1354,630],2),sent=[];await learner(p)
 await p.route('**/api/folders',r=>{const{path}=r.request().postDataJSON();return r.fulfill({json:path?{path,parent:'',folders:[],destination:path}:{places:[{kind:'drive',path:'E:\\'}]}})})
 await p.route('**/api/programme/save',r=>{sent.push(r.request().postDataJSON());return r.fulfill({json:{file:'E:\\English A2 · Full course · kids.docx'}})})
 await p.evaluate(async()=>{C.lessons.push({...structuredClone(regular()[1]),unit:undefined,sample:undefined,started:false,id:'kids1',title:'Kids',level:'A2',programme:{id:'kids',length:'full',level:'A2',created:'2026-12-27T09:00:00+00:00'}});await go('home')})
 await p.click('.programmeButton');await p.click('dialog [data-do="shelf-level:A2"]')
 if(process.env.RESULT)await p.screenshot({path:path.join(process.env.RESULT,'chooser-save.png')})
 assert.ok(await p.evaluate(()=>dialog.scrollWidth<=dialog.clientWidth))
 await p.click('dialog [data-do="shelf-save:kids"]');await p.waitForSelector('#folderPicker')
 assert.match(await p.locator('dialog h2').innerText(),/Where to save the programme/)
 assert.ok(await p.locator('#dirUse').isDisabled())
 await p.click('#dirList button');await p.waitForFunction(()=>!document.querySelector('#dirUse').disabled)
 assert.match(await p.locator('#dirPreview').innerText(),/The document goes to E:/)
 await p.click('#dirUse');await p.waitForFunction(()=>/Programme saved/.test(dialog.innerText))
 assert.match(await p.locator('dialog').innerText(),/English A2 · Full course · kids\.docx[^]*Add file/)
 assert.deepEqual([sent.length,sent[0].key,sent[0].path],[1,'kids','E:\\'])
 await p.click('dialog button:has-text("Done")')
 assert.equal(await p.evaluate(()=>dialog.open),false)
 // The choice of the folder for Word and Excel is as it was.
 await p.evaluate(()=>folderPicker())
 assert.match(await p.locator('dialog h2').innerText(),/Choose a folder/)
 assert.equal(await p.locator('#dirUse').innerText(),'Save here')
 return p
}

// From zero is a programme like the others: saved where the learner wants it, and opened from its file.
checks['From zero is saved and comes back from a file']=async browser=>{
 const p=await open(browser,undefined,[1354,630],2),sent=[];await learner(p);await screens.zero(p)
 await p.route('**/api/folders',r=>{const{path}=r.request().postDataJSON();return r.fulfill({json:path?{path,parent:'',folders:[],destination:path}:{places:[{kind:'drive',path:'E:\\'}]}})})
 await p.route('**/api/programme/save',r=>{sent.push(r.request().postDataJSON());return r.fulfill({json:{file:'E:\\French · From zero · abcd1234-zero.docx'}})})
 const open_=()=>p.click('.programmeButton').then(()=>p.waitForSelector('dialog[open] #shelf'))
 await open_()
 assert.match(await p.locator('dialog .shelfRow').innerText(),/From zero\s+12 of 50 sessions done[^]*Save file/)
 if(process.env.RESULT)await p.screenshot({path:path.join(process.env.RESULT,'chooser-zero.png')})
 assert.ok(await p.evaluate(()=>dialog.scrollWidth<=dialog.clientWidth))
 await p.click('dialog [data-do="shelf-save:zero"]');await p.waitForSelector('#folderPicker')
 await p.click('#dirList button');await p.waitForFunction(()=>!document.querySelector('#dirUse').disabled)
 await p.click('#dirUse');await p.waitForFunction(()=>/Programme saved/.test(dialog.innerText))
 assert.deepEqual([sent.length,sent[0].key],[1,'zero'])
 await p.click('dialog button:has-text("Done")')
 // Korean from a file of the programmes folder, for a learner who has no Korean yet.
 await p.evaluate(async()=>{
  const file=await builtinFile('basics-ko'),topics=['greet','me','help','cafe','shop','way','family','time','health']
  const sets=Object.fromEntries(Object.entries(file.topics).map(([key,list])=>[key,list.map(x=>({text:x.text,meaning:x.meaning.ru,say:x.say.ru,cue:x.cue,cueMeaning:x.cueMeaning.ru}))]))
  window.pack={language:'Korean',locale:'ko-KR',level:'A1',baseLanguage:'Russian',lessons:[],settings:{},draft:null,here:null,basics:{id:'1234abcd-0000-4000-8000-000000000000',topics,sets}}
  window.listed={file:'Korean · From zero · 1234abcd-zero.docx',language:'Korean',baseLanguage:'Russian',level:'zero',topics:Object.keys(sets),id:'',length:'',topic:'',stage:0,lessons:[],total:0}
  const usual=window.fetch
  window.fetch=async(url,o)=>String(url).endsWith('/api/programme/load')?new Response(JSON.stringify(pack)):
   String(url).endsWith('/api/programme/list')?new Response(JSON.stringify({folder:'D:/x',files:[listed]})):usual(url,o)
 })
 await open_();await p.click('dialog [data-do=shelf-other]');await p.selectOption('#shelfOther','Korean')
 await p.click('dialog [data-do="shelf-level:zero"]')
 assert.match(await p.locator('dialog .shelfRow').innerText(),/From zero\s+3 of 9 topics have phrases[^]*1234abcd-zero\.docx/)
 await choose(p,'dialog [data-do="shelf-file:0"]')
 const now=()=>p.evaluate(()=>[C.language,basicsOn(),screen,C.basics.n,Object.keys(C.basics.sets).length,S.courses.filter(c=>c.language==='Korean').length])
 assert.deepEqual(await now(),['Korean',true,'course',0,3,1])
 assert.equal(await p.evaluate(()=>C.basics.id.slice(0,8)),'1234abcd')
 assert.match(await p.locator('#notice').innerText(),/Programme added/)
 // The same file again changes nothing. What has been learnt stays, and a file with more topics adds only those.
 await p.evaluate(()=>{C.basics.words={'greet-1':{step:4,box:1,due:'2026-01-01'}};C.basics.n=5})
 const again=async()=>{await open_();await p.click('dialog [data-do="shelf-level:zero"]');await p.setInputFiles('#programmeInput',{name:'a.docx',mimeType:'application/zip',buffer:Buffer.from('PK')});await p.waitForFunction(()=>!dialog.open&&/already have this programme/.test(document.querySelector('#notice').innerText))}
 await again()
 assert.deepEqual(await now(),['Korean',true,'course',5,3,1])
 await p.evaluate(()=>{pack.basics.sets.cafe=Array.from({length:16},(_,n)=>({text:'w'+n,meaning:'m'+n,say:'s',cue:'c',cueMeaning:'d'}));listed.topics.push('cafe')})
 await open_();await p.click('dialog [data-do="shelf-level:zero"]')
 assert.match(await p.locator('dialog .shelfRow').innerText(),/5 of 50 sessions done[^]*Add topics from the file: 1[^]*Save file/)
 await choose(p,'dialog [data-do="shelf-file:0"]')
 await p.waitForFunction(()=>/Topics added: 1/.test(document.querySelector('#notice').innerText))
 assert.deepEqual(await now(),['Korean',true,'course',5,4,1])
 assert.deepEqual(await p.evaluate(()=>Object.keys(C.basics.words)),['greet-1'])
 assert.deepEqual(p.errors,[])
 return p
}

// Its level and its own goals come with a programme.
// Clicks in the chooser and waits until the programme is on the page.
async function choose(p,selector){
 await p.evaluate(()=>{if(window.shelfOpened!==undefined)return;window.shelfOpened=0;const real=openProgramme;openProgramme=async(...a)=>{await real(...a);shelfOpened++}})
 const before=await p.evaluate(()=>shelfOpened)
 await p.click(selector);await p.waitForFunction(n=>shelfOpened>n,before)
}
checks['a programme brings its level and settings']=async browser=>{
 const box={state:null,rev:0},p=await open(browser,box);await learner(p)
 await p.evaluate(async()=>{
  C.goals='Old goals'
  const made={...structuredClone(regular()[1]),unit:undefined,sample:undefined,started:false,id:'kids1',title:'Kids',level:'A2',programme:{id:'kids',length:'full',level:'A2',created:'2026-12-27T09:00:00+00:00'}}
  C.lessons.push(made);(C.kept??={}).kids={goals:'New goals',prompt:'Slowly',strictness:2}
  await go('home')
 })
 const now=()=>p.evaluate(()=>[C.level,C.goals,C.strictness??3,C.of])
 const before=await now()
 assert.deepEqual([before[0],before[1],before[3]],['B1','Old goals','ready'])
 await p.click('.programmeButton');await p.click('dialog [data-do="shelf-level:A2"]');await choose(p,'dialog [data-do="shelf-open:kids"]')
 assert.deepEqual(await now(),['A2','New goals',2,'kids'])
 assert.match(await p.locator('.programmeButton').innerText(),/English · A2/)
 // Back again: the first programme has what it had, and both are saved.
 await p.click('.programmeButton');await p.click('dialog [data-do="shelf-level:B1"]');await choose(p,'dialog [data-do="shelf-open:ready"]')
 assert.deepEqual(await now(),before)
 await p.evaluate(()=>queue)
 assert.equal(box.state.courses[0].kept.kids.goals,'New goals')
 return p
}

// The lessons that come with the app travel too: nothing doubles, and what the tutor has rewritten arrives.
checks['ready-made lessons from a file update the untouched ones']=async browser=>{
 const p=await open(browser);await learner(p)
 await p.evaluate(async()=>{
  const usual=window.fetch
  window.pack={language:'English',locale:'en-US',level:'B1',baseLanguage:'Russian',settings:{},draft:null,lessons:[1,2,3].map(n=>{
   const l=structuredClone(C.lessons.find(x=>x.unit===n))
   return Object.assign(l,{id:id(),title:'Rewritten '+n,contentVersion:2,contentRevision:'r9',started:false,done:false,seconds:0,index:0,chat:[],draft:'',practice:undefined,activityWork:undefined,stageWork:undefined,writing:undefined,hw:undefined})
  })}
  window.fetch=async(url,o)=>String(url).endsWith('/api/programme/load')?new Response(JSON.stringify(pack)):usual(url,o)
  await chooseProgramme()
 })
 const before=await p.evaluate(()=>[C.lessons.length,C.lessons.find(x=>x.unit===2).id,C.lessons.find(x=>x.unit===1).title])
 // Lesson 1 has answers already and stays. The other two were not touched.
 await p.setInputFiles('#programmeInput',{name:'a.docx',mimeType:'application/zip',buffer:Buffer.from('PK')})
 await p.waitForFunction(()=>!dialog.open&&/Lessons updated: 2/.test(document.querySelector('#notice').innerText))
 assert.deepEqual(await p.evaluate(()=>[C.lessons.length,...[1,2,3].map(n=>C.lessons.find(x=>x.unit===n).title),C.lessons.find(x=>x.unit===2).id]),
  [before[0],before[2],'Rewritten 2','Rewritten 3',before[1]])
 return p
}

checks['the chosen course fills the home page']=async browser=>{
 const box={state:null,rev:0,dates:{old:'2026-11-02T10:00:00+00:00'}},p=await open(browser,box);await learner(p)
 const text=q=>p.locator(q).innerText(),rows=()=>p.locator('.programmeRow').count()
 assert.equal(await rows(),32)
 await screens.homeChosen(p)
 assert.equal(await rows(),12)
 assert.equal(await p.locator('.programmeRow.planned').count(),10)
 assert.match(await text('.hero'),/Full course · Foundation · Lesson 1 of 12/)
 assert.match(await text('#courseBoard'),/Created 26 Dec 2026 · B2 · 12 lessons · Being written · 2 of 12 ready/)
 await p.click('#courseBoard [data-do=course]')
 await p.click('.programmeButton');await p.waitForSelector('dialog[open] #shelf')
 const list=p.locator('dialog .shelfRow')
 assert.equal(await list.count(),2) // both programmes of this level
 assert.match(await list.nth(1).innerText(),/Travelling for work\s+Created 2 Nov 2026 · B2 · 4 lessons · Completed/)
 assert.equal(await p.locator('dialog [aria-current]').count(),1)
 // The choice is kept, moves nothing and changes no lesson.
 const before=await p.evaluate(()=>JSON.stringify(C.lessons))
 await choose(p,'dialog [data-do="shelf-open:old"]')
 await p.evaluate(()=>go('home'))
 assert.equal(await rows(),4)
 assert.match(await text('.hero'),/You have finished this course/)
 assert.equal(await p.evaluate(()=>JSON.stringify(C.lessons)),before)
 await p.evaluate(()=>queue)
 assert.equal(box.state.courses[0].programme,'old')
 // The book opens the same choice, and a lesson started elsewhere brings its course along.
 await p.evaluate(()=>{S.view='book';draw()})
 await p.click('.hero [data-do=pick]');await p.click('dialog [data-do="shelf-level:B1"]');await choose(p,'dialog [data-do="shelf-open:ready"]')
 assert.match(await text('.hero'),/Ready-made lessons · Lesson 1 of 32/)
 await p.evaluate(()=>start(C.lessons.find(l=>l.id==='new1')))
 assert.equal(await p.evaluate(()=>C.programme),'new')
 // Before its first lesson is there, a course already has its place and its titles.
 await p.evaluate(()=>{S.view='side';C.lessons=C.lessons.filter(l=>l.programme?.id!=='new');const{job}=builds.get('new');Object.assign(job,{added:[],done:3});C.programme='new';return go('home')})
 assert.match(await text('.hero'),/Your lesson is being written/)
 assert.equal(await p.locator('.programmeRow.planned').count(),12)
 return p
}

checks['every language and course is one click away']=async browser=>{
 const p=await open(browser,undefined,[1354,630],2);await learner(p);await screens.homeChosen(p) // a low window, as the user's own
 const english=await p.evaluate(()=>C.id)
 await screens.zero(p)
 const french=await p.evaluate(()=>C.id)
 // French is the same learner's second language. Another learner's course stays out of the list.
 await p.evaluate(id=>{C.learnerId=S.courses.find(c=>c.id===id).learnerId;S.courses.push(course('Maria','German','de-DE'))},english)
 // A course of the other language that is written only in part says so.
 await p.route('**/api/content/list',r=>r.fulfill({json:r.request().postDataJSON().cid===english?[{id:'old',state:'draft',resting:true,count:12,done:20,total:20,added:[1,2,3,4],titles:Array(12).fill('Trip')}]:[]}))
 const rows=p.locator('dialog .shelfRow'),chips=p.locator('dialog [data-do^="shelf-language:"]')
 const language=name=>p.click(`dialog [data-do^="shelf-language:"]:has-text("${name}")`)
 for(const view of ['side','book']){
  await p.evaluate(([v,id])=>{S.view=v;C=S.courses.find(c=>c.id===id);S.cid=id;return go('course')},[view,french])
  await p.click('.programmeButton');await p.waitForSelector('dialog[open] #shelf')
  assert.deepEqual(await chips.allInnerTexts(),['English','French'],view)
  assert.match(await rows.first().innerText(),/From zero\s+12 of 50 sessions done/)
  assert.equal(await p.locator('dialog [aria-current]').count(),1)
  await language('English');await p.click('dialog [data-do="shelf-level:B2"]')
  assert.equal(await rows.count(),2)
  assert.match(await rows.nth(1).innerText(),/Travelling for work[^]*12 lessons · Partly written · 4 of 12 ready/)
  assert.ok(await rows.nth(1).locator('[data-do="shelf-resume:old"]').isVisible())
  if(process.env.RESULT)await p.screenshot({path:path.join(process.env.RESULT,view+'-pick.png')})
  assert.deepEqual(await p.evaluate(pale),[],view)
  assert.ok(await p.evaluate(()=>dialog.scrollWidth<=dialog.clientWidth),view)
  await p.click('dialog [data-do="shelf-open:old"]')
  await p.waitForFunction(()=>!dialog.open&&C.language==='English'&&!!document.querySelector('#courseBoard'))
  assert.deepEqual(await p.evaluate(()=>[C.programme,S.cid===C.id,screen,C.level]),['old',true,'course','B2'],view)
  await p.click('.programmeButton');await p.waitForSelector('dialog[open] #shelf')
  assert.match(await p.locator('dialog .shelfRow.on').innerText(),/Travelling for work/)
  await language('French');await p.click('dialog [data-do=shelf-basics]')
  await p.waitForFunction(()=>!dialog.open&&C.language==='French')
  assert.deepEqual(await p.evaluate(()=>[S.cid===C.id,!!document.querySelector('.basicsBoard')]),[true,true],view)
 }
 assert.deepEqual(p.errors,[])
 return p
}

checks['one or two lessons at a time, with a warning for the whole course']=async browser=>{
 const p=await open(browser);await learner(p)
 await screens.amount(p)
 assert.deepEqual(await p.locator('dialog [name=lessons] option').allInnerTexts(),['1 lesson','2 lessons · recommended','All the rest · 10'])
 assert.match(await p.locator('.limitNote').innerText(),/entire 5-hour ChatGPT limit[^]*tutor cannot check your answers/)
 for(const n of ['1','2']){await p.selectOption('dialog [name=lessons]',n);assert.equal(await p.locator('.limitNote').count(),0)}
 return p
}
checks['the lesson goes on when the limit is reached']=async browser=>{
 const box={state:null,rev:0,limit:true},p=await open(browser,box);await learner(p)
 await stage(p,1)
 const label=()=>p.locator('.taskLabel').first().innerText()
 const say=async text=>{await p.fill('#draft',text);await p.click('[data-do=answer]')}
 assert.match(await label(),/1 of 2$/)
 await say('One.')
 await p.waitForSelector('dialog [data-do=limit-claude]')
 // Going on without a check keeps the answer. Another step can be chosen as well, the answer stays as a draft.
 await p.keyboard.press('Escape')
 await p.click('[data-do=skip]')
 assert.deepEqual(await p.evaluate(()=>[L.index,!!L.pending,Object.values(L.stageWork).some(x=>x.draft==='One.')]),[2,false,true])
 await stage(p,1)
 await p.click('[data-do=answer]')
 await p.waitForSelector('dialog [data-do=limit-claude]')
 // Claude is connected here, checks the waiting answer at once and stays until ChatGPT is chosen again.
 await p.click('dialog [data-do=limit-claude]')
 await p.click('dialog details summary')
 await p.fill('dialog [name=key]','sk-ant-test')
 await p.click('dialog [data-do=content-claude-key]')
 await p.waitForFunction(()=>!submitting&&/2 of 2$/.test(document.querySelector('.taskLabel').innerText))
 assert.equal(await p.evaluate(()=>L.question),'And then?')
 assert.deepEqual(await p.evaluate(()=>[tutorName(),S.mode,S.tutor]),['Claude','plan','Claude'])
 await say('Two.')
 await p.waitForFunction(()=>L.index===2&&!submitting)
 await p.evaluate(()=>settings())
 assert.equal(await p.locator('dialog [name=tutor]').inputValue(),'api')
 await p.selectOption('dialog [name=tutor]','plan|')
 await p.click('dialog [type=submit]')
 await p.waitForFunction(()=>!dialog.open&&tutorName()==='ChatGPT')
 await stage(p,1)
 await say('Three.')
 await p.click('dialog [data-do=limit-skip]')
 await p.waitForFunction(()=>!L.pending&&L.index===2&&L.chat.at(-1).text.includes('Not graded'))
 return p
}

checks['Claude helps with the learner\'s own subscription']=async browser=>{
 const box={state:null,rev:0,limit:true},p=await open(browser,box);await learner(p)
 const now=()=>p.locator('#look .tutorNow').getAttribute('title'),name=()=>p.locator('#look .tutorNow').textContent()
 const say=async text=>{await p.fill('#draft',text);await p.click('[data-do=answer]')}
 assert.deepEqual([await name(),await now()],['GPT','Tutor · ChatGPT'])
 await stage(p,1)
 await say('One.')
 // Not installed, installed, signed in: each step is explained, and nothing is switched on without a click.
 assert.match(await p.locator('dialog [data-do=limit-claude]').innerText(),/Requires the Claude Code app installed on this computer/)
 await p.click('dialog [data-do=limit-claude]')
 await p.waitForSelector('#claudeInstall')
 assert.equal(box.state.tutor,undefined)
 box.claude={installed:true}
 await p.click('dialog [type=submit]')
 await p.evaluate(()=>{window.open=()=>{throw Error('no other window')}})
 await p.click('dialog [data-do=content-claude-login]')
 await p.waitForFunction(()=>/Pro · signed in/.test(dialog.innerText))
 assert.deepEqual([box.acts,box.claude.on],[['check','check','login','check'],undefined])
 await p.click('dialog [type=submit]')
 await p.waitForFunction(()=>!submitting&&!dialog.open&&/2 of 2$/.test(document.querySelector('.taskLabel').innerText))
 assert.deepEqual([box.state.tutor,await name(),await now()],['ClaudePlan','Claude','Tutor · Claude Sonnet'])
 // The other way round: Claude has no allowance left, ChatGPT takes the same answer.
 box.claudeLimit=true;box.limit=false
 await say('Two.')
 await p.click('dialog [data-do=limit-gpt]')
 await p.waitForFunction(()=>!L.pending&&!submitting)
 assert.deepEqual([box.state.tutor,await name()],[undefined,'GPT'])
 // One list holds all models. The button at the top opens it.
 await p.evaluate(()=>{info.plan.models=[{id:'a',name:'Astra'}];info.plan.model='a'})
 await p.click('#look .tutorNow')
 assert.deepEqual(await p.locator('dialog [name=tutor] option').allInnerTexts(),['Astra','Claude Opus','Claude Sonnet','Claude Haiku'])
 assert.match(await p.locator('#claudeNeeds').innerText(),/requires the Claude Code app installed on this computer/)
 await p.selectOption('dialog [name=tutor]','claude|haiku')
 await p.click('dialog [type=submit]')
 await p.waitForFunction(()=>!dialog.open&&S.tutorModel==='haiku')
 assert.equal(await now(),'Tutor · Claude Haiku')
 // Switched off, everything goes back to ChatGPT, and the list offers to connect Claude.
 await p.click('#look .tutorNow');await p.click('dialog [data-do=content-claude]')
 await p.click('dialog [data-do=content-claude-off]')
 await p.waitForFunction(()=>!S.tutor&&/Pro · signed in/.test(dialog.innerText))
 await p.evaluate(()=>{info.plan.models=[{id:'a',name:'Astra'}];settings()})
 await p.selectOption('dialog [name=tutor]','connect')
 await p.waitForFunction(()=>/Your Claude subscription/.test(dialog.innerText))
 // A draft that stopped at the ChatGPT limit goes on with Claude.
 const sent=[]
 await p.exposeFunction('sent',x=>sent.push(x))
 await p.evaluate(()=>{
  info.claude={installed:true,signed:true,on:true,connected:true,plan:'pro'}
  const job={id:'j',cid:C.id,state:'draft',mode:'plan',provider:'ChatGPT',model:'a',count:2,done:3,total:12,used:3,budget:30,next:['1-words'],steps:[],lessons:[],added:[],prompts:[],failures:{'1-words':'LIMIT'},title:'Course'}
  const real=api
  api=async(path,data)=>{const act=path.split('/')[1];if(!path.startsWith('content/')||act==='preview')return real(path,data);window.sent([act,data?.writer]);return {...job,mode:'claude',provider:'Claude',model:'opus',writer:data?.writer}}
  return renderContentGeneration(job)
 })
 assert.match(await p.locator('dialog .error').first().innerText(),/Your ChatGPT limit is used up/)
 await p.click('dialog [data-do=content-claude-draft]')
 await p.waitForFunction(()=>/Claude plan/.test(dialog.innerText)&&!dialog.querySelector('[data-do=content-claude-draft]'))
 assert.ok(sent.some(([act,writer])=>act==='writer'&&writer==='claude|Claude|opus'))
 return p
}

checks['a written answer is corrected once and never holds the lesson up']=async browser=>{
 const wrong={original:'He go',better:'He goes',why:'Third person -s.',critical:false}
 const box={state:null,rev:0,reply:d=>d.action==='practice'?{success:false,feedback:'Word order.'}:
  d.action==='content_check'?{success:true,feedback:'Clear.',corrected:'She goes home.',errors:[{...wrong,original:'She go',better:'She goes'}]}:
  {feedback:'You answered the question.',success:false,complete:false,next:'And then?',summary:'ok',corrected:'He goes to work.',error:wrong,moreErrors:[]}}
 const p=await open(browser,box);await learner(p)
 await p.evaluate(()=>{C.strictness=5;C.errors=[]})
 await stage(p,1)
 const items=()=>p.evaluate(()=>L.practice.items[L.practice.index])
 // One attempt in the workbook: the model answer, a saved mistake, and the way on.
 const at=kinds=>p.evaluate(async kinds=>{L.practice.index=L.exercises.findIndex((q,i)=>kinds.includes(q.kind)&&!L.practice.items[i]);draw();return L.practice.index},kinds)
 const gap=await at(['gap','lex']),count=await p.evaluate(()=>practiceCount(L))
 await p.fill('#practiceInput','zzz');await p.press('#practiceInput','Enter')
 await p.waitForSelector('.checkResult .modelText')
 assert.deepEqual(await p.evaluate(i=>[L.practice.items[i].done,practiceCount(L),C.errors.length,C.errors[0].better.includes('___'),C.errors[0].due],gap),[true,count+1,1,false,2])
 assert.ok(await p.locator('.checkResult [data-next]').count())
 // Trying again is possible and does not take the step back.
 await p.click('[data-do=practice-retry]')
 assert.equal(await p.evaluate(()=>practiceCount(L)),count+1)
 await p.fill('#practiceInput',await p.evaluate(()=>L.exercises[L.practice.index].answers[0]));await p.press('#practiceInput','Enter')
 assert.equal((await items()).ok,true)
 // The tutor looks at a whole sentence, a wrong one is not asked for again.
 await p.evaluate(()=>{const i=L.exercises.findIndex((q,i)=>q.kind!=='choice'&&!L.practice.items[i]);Object.assign(L.exercises[i],{kind:'translate',prompt:'Она идёт домой.',answers:['She goes home.']});L.practice.index=i;draw()})
 await p.fill('#practiceInput','Home she go');await p.click('[data-do=check-practice]')
 await p.waitForSelector('.checkResult .modelText')
 assert.deepEqual(await p.evaluate(()=>[C.errors.at(-1).why,!!C.errors.at(-1).task]),['Word order.',true])
 // Two answers finish the grammar talk, also at the strictest level and with mistakes.
 const say=async text=>{await p.fill('#draft',text);await p.click('[data-do=answer]');await p.waitForFunction(()=>!submitting&&!L.pending)}
 await say('He go to work.')
 assert.equal(await p.locator('.checkedText s').first().innerText(),'go')
 assert.equal(await p.locator('.checkedText mark').first().innerText(),'goes')
 assert.match(await p.locator('.checkedText .outcome').innerText(),/Not accepted, but you can go on/)
 await say('He go to work.')
 assert.equal(await p.evaluate(()=>L.index),2)
 assert.equal(await p.evaluate(()=>C.errors.filter(e=>e.better==='He goes').length),1)
 // Role play stops after six answers.
 await stage(p,3)
 for(let n=0;n<6;n++){assert.deepEqual(await p.evaluate(()=>[L.index,roundAt(L)]),[3,0]);await say('He go to work.')}
 assert.notDeepEqual(await p.evaluate(()=>[L.index,roundAt(L)]),[3,0])
 // The writing step shows the text with its corrections and leaves the choice to the learner.
 await stage(p,4)
 await p.fill('#draft','He go to work.\n<b>Bye</b>');await p.click('[data-do=writing-send]')
 await p.waitForSelector('.writingResult .checkedText')
 assert.equal(await p.locator('.writingResult .checkedText details[open]').count(),1)
 assert.equal(await p.locator('.writingResult b b').count(),0)
 assert.ok(await p.locator('[data-do=skip]').isEnabled()&&await p.locator('[data-do=writing-edit]').isVisible())
 // The mistakes come back in the cards with one attempt each.
 await p.evaluate(async()=>{C.words=[];C.errors.forEach(e=>e.due=1);await go('words')})
 const left=await p.evaluate(()=>dueErrors().length)
 await p.click('[data-do=cards]')
 const model=await p.evaluate(()=>flash.items[0].better)
 await p.fill('#fixInput',model);await p.press('#fixInput','Enter')
 assert.match(await p.locator('.flash').innerText(),/Верно!/)
 await p.click('[data-do=hit]')
 assert.deepEqual(await p.evaluate(m=>{const e=C.errors.find(e=>e.better===m);return [e.hits,e.due,e.fixed,flash.items.length]},model),[1,4,false,left-1])
 await p.fill('#fixInput','something else');await p.click('[data-do=fix-check]')
 assert.match(await p.locator('.flash').innerText(),/Сравните с образцом/)
 await p.click('[data-do=miss]')
 // From the list of mistakes the card leads back to it.
 await p.evaluate(()=>go('progress'))
 await p.locator('[data-do^="fix:"]').first().click()
 await p.click('[data-do=show]');await p.click('[data-do=miss]')
 assert.equal(await p.evaluate(()=>screen),'progress')
 return p
}
// The translation and the hint stand by the task. A recording with questions has no second answer field.
checks['the listening step has help by the task and no needless field']=async browser=>{
 const p=await open(browser);await learner(p)
 for(const view of ['side','book']){
  await p.evaluate(v=>{S.view=v;draw()},view);await stage(p,2)
  assert.ok(await p.evaluate(()=>activeTask(L).listening.questions.length>0))
  assert.equal(await p.locator('#draft').count(),0,view)
  for(const [act,text] of [['translate',await p.evaluate(()=>activeTask(L).ru)],['hint',await p.evaluate(()=>activeTask(L).hint)]]){
   await p.click(`[data-do=${act}]`)
   const help=p.locator('[data-help]',{hasText:text})
   await help.waitFor()
   const gap=await help.evaluate(x=>x.getBoundingClientRect().top-document.querySelector('.task').getBoundingClientRect().bottom)
   assert.ok(gap>=0&&gap<160,view+' '+act+' '+gap)
   assert.ok(await help.evaluate(x=>{const r=x.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}),view+' '+act)
  }
  await p.click('[data-do=translate]')
  await p.evaluate(()=>{L.hint=false;L.question='And you? When did you last miss a train?';draw()})
  assert.equal(await p.locator('#draft').count(),1,view)
  // The interface is English, the remark is in the language of explanations.
  const q=await p.evaluate(()=>{L.question=activeTask(L).ask;draw();const q=activeTask(L).listening.questions.find(q=>q.options);return [q.id,q.options.indexOf(q.answers[0])]})
  await p.click(`[data-do="check-activity:listening:${q[0]}:${q[1]}"]`)
  await p.waitForSelector(`[data-question="listening:${q[0]}"] [role=status]`)
  assert.equal(await p.locator(`[data-question="listening:${q[0]}"] [role=status]`).innerText(),'Верно')
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+view+'.png'})
 }
 return p
}
// A check that fails keeps the answer, lets the learner go on and comes back by itself.
checks['answers wait for the tutor and are checked later']=async browser=>{
 for(const view of ['side','book']){
  const seen=[],box={state:null,rev:0,error:'NETWORK',reply:d=>{seen.push(d)
   if(box.error)return null
   return d.action==='grade'?{feedback:'Clear letter.',success:false,complete:true,next:'',summary:'ok',corrected:'He goes to work.',error:{original:'He go',better:'He goes',why:'-s',critical:false},moreErrors:[]}:
    {success:d.answer==='good one',feedback:'About: '+d.answer}}}
  const p=await open(browser,box);await learner(p,{view})
  const waiting=()=>p.evaluate(()=>waitingAnswers().length)
  await p.evaluate(()=>{C.errors=[];window.queuePauses.fill(3600)})
  // Listening: the answer stays, the next question gets the keyboard, no error message.
  await stage(p,2)
  const ids=await p.evaluate(()=>{const list=activeTask(L).listening.questions;list.slice(0,2).forEach(q=>{delete q.options;q.answers=['the model']});draw();return list.map(q=>q.id)})
  const row=id=>p.locator(`[data-question="listening:${id}"]`)
  await p.fill(`[data-item="${ids[0]}"]`,'good one');await p.press(`[data-item="${ids[0]}"]`,'Enter')
  await row(ids[0]).getByText(/Ответ сохранён, но проверить его сейчас не получилось/).waitFor()
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.item),ids[1],view)
  assert.equal(await p.locator('#notice.show').count(),0)
  assert.ok(await row(ids[0]).getByText('Show answer').count())
  await p.fill(`[data-item="${ids[1]}"]`,'bad one');await p.press(`[data-item="${ids[1]}"]`,'Enter')
  await p.waitForFunction(()=>waitingAnswers().length===2)
  assert.match(await p.locator('footer [data-do=late]').innerText(),/2/)
  assert.deepEqual([seen.at(-1).stage,seen.at(-1).round,seen.at(-1).item],[2,0,ids[1]])
  // The workbook and the letter wait as well.
  await stage(p,1)
  const n=await p.evaluate(()=>{const i=L.exercises.findIndex((q,i)=>q.kind!=='choice'&&!L.practice.items[i]);Object.assign(L.exercises[i],{kind:'translate',prompt:'Она идёт домой.',answers:['She goes home.']});L.practice.index=i;draw();return i})
  await p.fill('#practiceInput','Home she go');await p.click('[data-do=check-practice]')
  await p.waitForFunction(()=>waitingAnswers().length===3)
  assert.ok(await p.locator('.checkResult [data-next]').count())
  await stage(p,4)
  await p.fill('#draft','He go to work.');await p.click('[data-do=writing-send]')
  await p.waitForFunction(()=>waitingAnswers().length===4&&!submitting)
  assert.match(await p.locator('.writingResult').innerText(),/He go to work/)
  assert.deepEqual(await p.evaluate(()=>[L.draft,C.errors.length]),['',0])
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+view+'-waiting.png'})
  // They are in the saved data and still wait after a new start.
  await p.evaluate(()=>save())
  await p.evaluate(()=>queue)
  await p.reload();await p.waitForSelector('footer [data-do=late]')
  assert.equal(await waiting(),4)
  await p.click('footer [data-do=late]')
  assert.equal(await p.locator('dialog .lessonRule').count(),4)
  // The connection is back: all are checked in the order of writing, also outside their step.
  box.error='';seen.length=0
  await p.evaluate(()=>{info.plan={connected:true,models:[]};close();recheck(true)})
  await p.waitForFunction(()=>/checked/.test(document.querySelector('#notice').innerText))
  assert.deepEqual(seen.map(d=>[d.action,d.stage]),[['content_check',2],['content_check',2],['practice',1],['grade',4]])
  assert.match(await p.locator('#notice').innerText(),/Saved answers checked: 4\. To correct: 3/)
  assert.deepEqual(await p.evaluate(n=>{const l=regular()[0],w=l.activityWork['2'].listening;return [Object.values(w).map(a=>a.ok).join(),l.practice.items[n].ok,l.practice.items[n].done,C.errors.length,l.chat.at(-1).role]},n),['true,false',false,true,2,'teacher'])
  // The list shows every verdict once and leads to the task.
  await p.click('footer [data-do=late]')
  assert.match(await p.locator('dialog').innerText(),/About: bad one/)
  assert.ok(await p.locator('dialog .checkedText mark').count())
  if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+view+'-late.png'})
  await p.locator('dialog .lessonRule',{hasText:'About: bad one'}).locator('button').click()
  await row(ids[1]).getByText('About: bad one').waitFor()
  assert.equal(await p.locator('footer [data-do=late]').count(),0)
  // A changed answer drops its old check. A reply that is never usable does not wait for ever.
  await p.evaluate(()=>window.queuePauses.fill(3600))
  box.error='FORMAT'
  await p.fill(`[data-item="${ids[1]}"]`,'third');await p.press(`[data-item="${ids[1]}"]`,'Enter')
  await p.waitForFunction(()=>waitingAnswers().length===1)
  await p.fill(`[data-item="${ids[1]}"]`,'fourth')
  assert.equal(await waiting(),0)
  await p.press(`[data-item="${ids[1]}"]`,'Enter');await p.waitForFunction(()=>waitingAnswers().length===1)
  for(let i=0;i<2;i++)await p.evaluate(()=>workQueue())
  assert.equal(await waiting(),0)
  assert.match(await row(ids[1]).innerText(),/сохранён без проверки/)
  // A limit opens its window and keeps the answer.
  box.error='LIMIT'
  await p.fill(`[data-item="${ids[1]}"]`,'fifth');await p.press(`[data-item="${ids[1]}"]`,'Enter')
  await p.waitForFunction(()=>dialog.open&&/limit is used up/.test(dialog.innerText))
  assert.equal(await waiting(),1)
  await p.evaluate(()=>close())
  // An answer in a conversation is sent again by itself.
  box.error='NETWORK';await stage(p,3)
  await p.fill('#draft','Hello there');await p.click('[data-do=answer]')
  await p.waitForFunction(()=>L.pending?.wait&&!submitting)
  box.error=''
  await p.evaluate(()=>workQueue())
  assert.deepEqual(await p.evaluate(()=>[!!L.pending,L.chat.some(m=>m.text==='Hello there'),markedAnswers('wait').length]),[false,true,0])
  assert.deepEqual(p.errors,[])
  if(view==='book')return p
  await p.close()
 }
}
// A programme brings its language and level, nothing is added twice.
checks['a programme file sets the language and the level']=async browser=>{
 const p=await open(browser);await learner(p)
 await p.evaluate(()=>{
  const usual=window.fetch,made=structuredClone(regular()[0]),ready=structuredClone(regular()[1])
  for(const l of [made,ready])Object.assign(l,{id:id(),started:false,done:false,seconds:0,index:0,chat:[]})
  delete made.unit;delete made.sample
  Object.assign(made,{title:'Made by AI',level:'B2',programme:{id:id(),length:'full',stage:1,topic:'Work',created:'2026-12-26T09:00:00+00:00'}})
  made.curriculum={...made.curriculum,reviewOf:[ready.id]}
  window.pack={language:'English',locale:'en-US',level:'B1',baseLanguage:'Russian',lessons:[ready,made],settings:{},draft:null}
  window.fetch=async(url,o)=>String(url).endsWith('/api/programme/load')?new Response(JSON.stringify(pack)):usual(url,o)
 })
 const load=async()=>{
  await p.evaluate(()=>chooseProgramme());await p.setInputFiles('#programmeInput',{name:'a.xlsx',mimeType:'application/zip',buffer:Buffer.from('PK')})
 }
 const now=()=>p.evaluate(()=>[S.courses.length,C.language,C.level,C.lessons.length,screen,openCourse().lessons.map(l=>l.title).join()])
 const count=await p.evaluate(()=>C.lessons.length)
 // A Spanish course is open, the file is English: the English course of the same learner opens.
 await p.evaluate(async()=>{const c=course('Alex','Spanish','es-ES','A2','','Russian');c.learnerId=C.learnerId;S.courses.push(c);await switchTo(c)})
 await load();await p.waitForFunction(()=>screen==='course'&&C.language==='English'&&C.level==='B2')
 assert.deepEqual(await now(),[2,'English','B2',count+1,'course','Made by AI'])
 await p.waitForFunction(()=>/Lessons added/.test(document.querySelector('#notice').innerText))
 assert.match(await p.locator('#notice').innerText(),/English · B2.*Lessons added: 1/)
 assert.ok(await p.evaluate(()=>C.lessons.at(-1).curriculum.reviewOf[0]===C.lessons.find(l=>l.unit===pack.lessons[0].unit).id))
 // The same file once more: it opens, without a question and without copies.
 let asked=0;p.on('dialog',d=>{asked++;d.dismiss()})
 await load();await p.waitForFunction(()=>!dialog.open)
 assert.deepEqual([asked,(await now())[3]],[0,count+1])
 // A language the learner does not study yet is added.
 await p.evaluate(()=>Object.assign(pack,{language:'German',locale:'de-DE',lessons:[{...pack.lessons[1],id:id(),level:'A2'}]}))
 await load();await p.waitForFunction(()=>screen==='course'&&C.language==='German'&&openCourse()?.lessons.length===1)
 assert.deepEqual((await now()).slice(0,3),[3,'German','A2'])
 assert.ok(await p.evaluate(()=>C.learnerId===S.courses[0].learnerId&&C.locale==='de-DE'&&S.cid===C.id&&S.courses[0].level==='B2'))
 // A programme that lies in the folder is in the list and opens from there.
 await p.evaluate(()=>{
  const usual=window.fetch
  window.fetch=async(url,o)=>String(url).endsWith('/api/programme/list')?new Response(JSON.stringify({folder:'D:/x',files:[{file:'Italian A2 · Full course · 1234.docx',language:'Italian',level:'A2',id:'0'.repeat(36),length:'full',topic:'',stage:1,lessons:['it1'],total:12}]})):usual(url,o)
  Object.assign(pack,{language:'Italian',locale:'it-IT',level:'A2',lessons:[{...pack.lessons[0],id:'it1',level:'A2',programme:{id:'0'.repeat(36),length:'full',level:'A2'}}],settings:{goals:'Holidays',strictness:2}})
 })
 await p.click('.programmeButton');await p.click('dialog [data-do=shelf-other]');await p.selectOption('#shelfOther','Italian');await p.click('dialog [data-do="shelf-level:A2"]')
 assert.match(await p.locator('dialog .shelfRow').innerText(),/Full course[^]*12 lessons · 1 of 12 ready[^]*Italian A2 · Full course · 1234\.docx/)
 await choose(p,'dialog [data-do="shelf-file:0"]')
 assert.deepEqual(await p.evaluate(()=>[C.level,C.goals,C.strictness,screen,openCourse().lessons.length]),['A2','Holidays',2,'course',1])
 return p
}
// The player keeps its buttons inside the card at every width of the window.
checks['the player fits its card at every width']=async browser=>{
 const p=await open(browser),faults=[];await learner(p)
 await p.evaluate(()=>{info.speech={source:'openai',keys:{openai:true}}})
 for(const [view,ui] of [['side','en'],['side','ru'],['book','en'],['book','ru']]){
  await p.evaluate(([v,u])=>{S.view=v;S.ui=u;draw()},[view,ui]);await stage(p,2)
  for(let width=360;width<=1500;width+=38){
   await p.setViewportSize({width,height:800})
   const out=await p.evaluate(()=>{
    const box=document.querySelector('.player').getBoundingClientRect()
    return [...document.querySelectorAll('.player button,.player select,.player .wave,.playerTime')].filter(x=>{const r=x.getBoundingClientRect();return r.right>box.right+1||r.left<box.left-1}).map(x=>x.dataset.do||x.className||x.tagName)
   })
   if(out.length)faults.push([view,ui,width,...out].join(' '))
   if(process.env.SHOT&&ui==='en'&&width===1196)await p.screenshot({path:process.env.SHOT+'player-'+view+'.png'})
  }
 }
 assert.deepEqual(faults,[])
 return p
}
// A voice of the browser that fails is asked again, then the app brings its own recording.
checks['a failing browser voice is replaced']=async browser=>{
 const p=await open(browser);await learner(p)
 await p.evaluate(()=>{
  window.asked=[];window.tries=0
  const usual=window.fetch
  window.fetch=async(url,o)=>{
   if(!String(url).endsWith('/api/recording'))return usual(url,o)
   asked.push(JSON.parse(o.body))
   if(!asked.at(-1).local)return new Response(JSON.stringify({error:'TTS'}),{status:400})
   const n=16000,b=new DataView(new ArrayBuffer(44+n*2)),s=(at,x)=>[...x].forEach((c,i)=>b.setUint8(at+i,c.charCodeAt(0)))
   s(0,'RIFF');b.setUint32(4,36+n*2,true);s(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,1,true);b.setUint32(24,8000,true);b.setUint32(28,16000,true);b.setUint16(32,2,true);b.setUint16(34,16,true);s(36,'data');b.setUint32(40,n*2,true)
   return new Response(b.buffer,{headers:{'X-Recording':'windows'}})
  }
  info.speech={source:'openai',keys:{openai:true}}
  window.speechSynthesis.speak=u=>{tries++;setTimeout(()=>u.onerror?.({error:'network'}),5)}
 })
 await stage(p,2);await p.click('[data-do=listen]')
 await p.waitForFunction(()=>asked.length===2&&recordingPlayback?.player)
 assert.deepEqual(await p.evaluate(()=>[tries,asked[1].local,Object.values(tracks).at(-1).spare]),[3,true,true])
 assert.match(await p.locator('#notice').innerText(),/finished lines are saved/)
 await p.evaluate(()=>stopSound())
 return p
}

async function test(){
 const browser=await chromium.launch({channel:'msedge',headless:true}),failed=[]
 const names=Object.keys(checks).filter(n=>!process.argv[2]||n.includes(process.argv[2])),queue=[...names]
 await Promise.all(Array.from({length:4},async()=>{
  for(let name;name=queue.shift();)try{
   const p=await checks[name](browser)
   assert.deepEqual(p.errors,[])
   await p.close()
  }catch(err){failed.push(name);console.error('FAILED: '+name+'\n'+err.message.slice(0,2500))}
 }))
 await browser.close()
 if(failed.length)process.exit(1)
 console.log('Layout checks OK · '+names.length)
}
test()
