// "From zero": a course of short spoken sessions for a language the learner does not know at all.
// 50 sessions, three new phrases in each. A phrase has four steps: understood, repeated, chosen, said without help.
// Everything is kept in C.basics. The phrases are data, the exercises are made here.
const basicTopics={
 greet:['Приветствия и вежливость','Greetings and politeness'],me:['О себе','About me'],help:['Если вы не поняли','When you need help'],
 cafe:['Кафе и еда','Café and food'],shop:['Покупки и цены','Shopping and prices'],way:['Дорога и транспорт','Getting around'],
 family:['Семья и друзья','Family and friends'],time:['Время и планы','Time and plans'],health:['Здоровье и срочная помощь','Health and emergencies'],
 hotel:['Гостиница и жильё','Hotel and housing'],work:['Работа и учёба','Work and study'],hobby:['Увлечения и отдых','Hobbies and free time'],
 weather:['Погода и короткая беседа','Weather and small talk'],home:['Дом и обычный день','Home and daily routine'],phone:['Телефон и интернет','Phone and internet']}
const basicFixed=['greet','me','help'],basicUsual=['cafe','shop','way','family','time','health']
const basicSize=topic=>basicFixed.includes(topic)?8:16
const basicTotal=50,basicStages=[[10,'Первые слова','First words'],[30,'Простые ситуации','Getting by'],[50,'Короткий разговор','A short talk']]
const basicPauses=[1,3,7,16,35] // days until a phrase comes back
const basicSteps=()=>t(['Новая','Понимаю','Повторяю','Выбираю','Говорю сам'],['New','I understand it','I can repeat it','I can choose it','I can say it'])
const basicParts=()=>t(['Повторение','Слушаем','Повторяем вслух','Выбираем','Говорим сами','Диалог'],['Review','Listen','Repeat aloud','Choose','Say it yourself','Dialogue'])

const basicsOn=(c=C)=>!!c.basics&&!c.basics.done
const levelName=(c=C)=>basicsOn(c)?t('С нуля','From zero'):c.level
const basicTopic=key=>t(...basicTopics[key])
const basicSet=(key,b=C.basics)=>b.sets[key]
const basicMissing=(b=C.basics)=>b.topics.filter(key=>!b.sets[key])
const basicStage=number=>Math.max(0,basicStages.findIndex(([last])=>number<=last))
function basicItem(id,b=C.basics){
 const [topic,n]=id.split('-')
 return {id,topic,...b.sets[topic]?.[n-1]}
}
// The order of teaching. Three topics at a time take turns, three phrases of each.
function basicOrder(b=C.basics){
 const ids=topic=>Array.from({length:basicSize(topic)},(_,n)=>topic+'-'+(n+1)),out=b.topics.slice(0,3).flatMap(ids)
 for(let at=3;at<b.topics.length;at+=3){
  const lists=b.topics.slice(at,at+3).map(ids)
  while(lists.some(x=>x.length))for(const list of lists)out.push(...list.splice(0,list.length>1?3:1))
 }
 return out
}
const basicDay=(days=0)=>{const d=new Date();d.setDate(d.getDate()+days);return dateKey(d)}
const basicSaid=(b=C.basics)=>Object.values(b.words).filter(w=>w.step>=4).length
const basicReady=(b=C.basics)=>b.n>=basicTotal&&basicSaid(b)>=basicOrder(b).length*.8
// The ready phrases of a course. They are copied into it, so an update of the app does not change a course that has begun.
async function loadBasicSets(c){
 const code={English:'en',French:'fr'}[c.language],base={Russian:'ru',English:'en'}[c.baseLanguage||'Russian'],b=c.basics
 const file=code&&base&&b.topics.some(key=>!b.sets[key])?await builtinFile('basics-'+code):null
 for(const key of file?b.topics:[]){
  const list=file.topics[key]
  if(!b.sets[key]&&list?.every(x=>x.meaning[base]))b.sets[key]=list.map(x=>({...x,meaning:x.meaning[base],say:x.say[base],cueMeaning:x.cueMeaning[base]}))
 }
}
async function addBasics(c,topics=basicUsual){
 if(c.basics)delete c.basics.done
 else c.basics={topics:[...basicFixed,...topics],sets:{},words:{},n:0,script:false,quiet:false}
 c.level='A1'
 await loadBasicSets(c)
}

// What comes next: new phrases, a review, or a check at the end of a stage.
function basicPlan(b=C.basics){
 const number=Math.min(b.n+1,basicTotal),known=Object.keys(b.words),order=basicOrder(b),today=basicDay()
 const due=known.filter(id=>b.words[id].due<=today).sort((x,y)=>b.words[x].due.localeCompare(b.words[y].due)||b.words[x].step-b.words[y].step)
 const later=known.filter(id=>!due.includes(id)).sort((x,y)=>b.words[x].step-b.words[y].step||b.words[x].due.localeCompare(b.words[y].due))
 const weak=known.filter(id=>b.words[id].step<3).length
 const next=order.filter(id=>!b.words[id]).slice(0,3)
 if(b.n>=basicTotal)return {number,kind:'review',extra:true,fresh:[],old:[...due,...later].slice(0,18)}
 if(weak>=9&&!b.rested)return {number,kind:'review',extra:true,fresh:[],old:[...due,...later].slice(0,18)}
 if(basicStages.some(([last])=>last===number)){
  const from=[0,24,72][basicStage(number)],stage=order.slice(from,[24,72,120][basicStage(number)]).filter(id=>b.words[id])
  return {number,kind:'check',fresh:[],old:mixed('check'+number+known.length,stage).slice(0,12)}
 }
 if(number%5===0||!next.length)return {number,kind:'review',fresh:[],old:[...due,...later].slice(0,18)}
 return {number,kind:'new',fresh:next,old:due.slice(0,8)}
}
function basicQueue(plan,b=C.basics){
 const step=(part,k,id)=>({part,k,id}),{fresh}=plan
 if(plan.kind==='check')return plan.old.map((id,n)=>step(n<8?4:5,n<8?'say':'talk',id))
 const choose=id=>basicItem(id,b).gap?'gap':'pick'
 const review=plan.old.map(id=>step(0,['listen','repeat',choose(id),'say','say'][b.words[id].step],id))
 const talk=[...fresh,...plan.old.filter(id=>b.words[id].step>2).slice(0,fresh.length?2:4)]
 return [...review,...fresh.map(id=>step(1,'listen',id)),...fresh.map(id=>step(2,'repeat',id)),...fresh.map(id=>({...step(2,'repeat',id),again:true})),
  ...mixed('ear'+plan.number,fresh).map(id=>step(3,'ear',id)),...mixed('pick'+plan.number,fresh).map(id=>step(3,choose(id),id)),
  ...mixed('say'+plan.number,fresh).map(id=>step(4,'say',id)),...talk.map(id=>step(5,'talk',id))]
}

// Which words of the phrase were heard. Speech recognition knows words, not the accent.
function basicWords(text,locale=C.locale,key=''){
 let plain=foldLetters(plainAnswer(text,locale))
 if(/^en/i.test(locale))plain=fullForms(plain,(key||plain)+' is has would')
 const words=plain.split(/[\s']+/).filter(Boolean)
 return new RegExp(unspaced,'u').test(plain)?words.flatMap(w=>[...w]):words
}
function basicHeard(item,text,locale=C.locale){
 const wanted=basicWords(item.text,locale),heard=basicWords(text,locale),own=basicWords(item.own||'',locale)
 // A number may arrive as a figure.
 const same=(a,b)=>a===b||/^\d+$/.test(b)||a.length>3&&oneSlip(a,b)
 const table=Array.from({length:wanted.length+1},()=>Array(heard.length+1).fill(0))
 for(let i=wanted.length-1;i>=0;i--)for(let j=heard.length-1;j>=0;j--)table[i][j]=same(wanted[i],heard[j])?table[i+1][j+1]+1:Math.max(table[i+1][j],table[i][j+1])
 const hit=wanted.map(()=>false)
 for(let i=0,j=0;i<wanted.length&&j<heard.length;)if(same(wanted[i],heard[j])){hit[i++]=true;j++}else if(table[i+1][j]>=table[i][j+1])i++;else j++
 // The learner may say a name, a city or a job of their own.
 const counted=wanted.map((w,i)=>own.includes(w)?null:hit[i]).filter(x=>x!==null),right=counted.filter(Boolean).length
 return {ok:right>=(counted.length<3?counted.length:Math.round(counted.length*.7)),hit:wanted.filter((w,i)=>hit[i]||own.includes(w))}
}
// The phrase with the missed words marked.
function basicMarked(item,now){
 const text=h(item.text)
 if(!now.hit)return text
 const left=[...now.hit]
 return item.text.split(/(\s+)/).map(piece=>{
  const words=basicWords(piece,C.locale,item.text)
  if(!words.length)return h(piece)
  const missed=words.filter(w=>{const at=left.indexOf(w);if(at<0)return true;left.splice(at,1);return false}).length
  return missed?`<span class="missed">${h(piece)}</span>`:h(piece)
 }).join('')
}

let basicNow={},basicMaking='',basicFault='',basicMute=''
const basicRun=()=>C.basics?.run
const basicStep=()=>basicRun()?.steps[basicRun().at]
// A missing voice is reported once per language, then only when the learner asks to listen.
function basicSay(text,slow,byItself){
 const v=voicesFor(C.locale).find(x=>!talkingVoice(x))||voicesFor(C.locale)[0]
 stopSound()
 if(!v&&byItself&&basicMute===C.locale)return
 if(!v)basicMute=C.locale
 if(!v)return notice(t('На этом компьютере нет голоса для этого языка. Откройте приложение в Microsoft Edge.','There is no voice for this language here. Open the app in Microsoft Edge.'))
 const u=new SpeechSynthesisUtterance(text)
 reading=u;u.voice=v;u.lang=v.lang;u.rate=slow?.55:.85
 speechSynthesis.speak(u)
}
// Every step starts here, also after a break.
function openStep(){
 const step=basicStep()
 basicNow={}
 draw();scrollTo(0,0)
 if(!step)return
 const item=basicItem(step.id)
 if(['listen','ear','repeat'].includes(step.k))basicSay(item.text,false,true)
 else if(step.k==='talk')basicSay(item.cue,false,true)
}
async function startBasics(){
 const b=C.basics
 if(!b.run){
  const plan=basicPlan(),lost=[...new Set(plan.fresh.map(id=>id.split('-')[0]))].filter(key=>!b.sets[key])
  if(lost.length)return makeBasics()
  b.run={...plan,at:0,steps:basicQueue(plan),missed:[]}
  delete b.last
  await save()
 }
 await go('basics')
 openStep()
}
function markBasic(id,step,ok){
 const b=C.basics,run=b.run,w=b.words[id]??={step:0,box:0,due:basicDay(1)}
 if(ok)w.step=Math.max(w.step,step)
 else{
  w.step=Math.max(1,w.step-1)
  if(!run.missed.includes(id))run.missed.push(id)
 }
}
async function nextBasic(ok=true){
 const run=basicRun(),step=basicStep()
 if(!step)return
 stopVoice();stopSound()
 // With the text in sight it was repeated, not said alone.
 const aided=['say','talk'].includes(step.k)&&basicNow.tries>1
 const worth={listen:1,repeat:step.again||!step.part?2:0,ear:0,pick:3,gap:3,say:aided?2:4,talk:aided?2:4}[step.k]
 if(worth||!ok)markBasic(step.id,worth,ok)
 // A miss comes round once more before the next part.
 if(!ok&&!step.back&&run.kind!=='check'){
  let end=run.at+1
  while(run.steps[end]?.part===step.part)end++
  run.steps.splice(end,0,{...step,back:true})
 }
 run.at++
 if(run.at>=run.steps.length)finishSession()
 await save()
 openStep()
}
function finishSession(){
 const b=C.basics,run=b.run
 for(const id of new Set(run.steps.map(x=>x.id))){
  const w=b.words[id],missed=run.missed.includes(id)
  w.box=missed?0:Math.min(w.box+1,basicPauses.length)
  w.due=basicDay(w.step<4||missed?1:basicPauses[w.box-1])
 }
 b.last={kind:run.kind,number:run.number,ids:[...new Set(run.steps.map(x=>x.id))],missed:run.missed,date:dateKey(),minutes:Math.max(1,Math.round((run.seconds||0)/60))}
 if(run.extra)b.rested=true
 else{b.n++;delete b.rested}
 delete b.run
}
// The time of a session counts as study time.
function basicTick(){
 const run=screen==='basics'&&basicRun()
 if(!run||document.hidden||dialog.open)return
 run.seconds=(run.seconds||0)+1
 C.activity[dateKey()]=(C.activity[dateKey()]||0)+1
}

// The microphone uses the same recognition as a conversation, with "turn" in place of the tutor.
const basicEars=()=>!!(window.SpeechRecognition||window.webkitSpeechRecognition||/^en/i.test(C.locale)&&window.AudioWorkletNode)
const basicAlone=()=>C.basics.quiet||!basicEars()
function listenBasic(){
 if(voice?.rec)return voice.rec.stop()
 if(voice)return voice.finishAudio?voice.finishAudio():stopVoice()
 stopSound()
 const step=basicStep(),now=basicNow
 const v=voice={kind:'phrase',cid:C.id,status:'',turn:text=>{
  if(basicStep()!==step||basicNow!==now)return
  if(!text){now.note=t('Ничего не слышно. Нажмите ещё раз и говорите сразу.','I heard nothing. Press again and speak at once.');return draw()}
  const {ok,hit}=basicHeard(basicItem(step.id),text)
  Object.assign(now,{said:text.slice(0,200),hit,ok,note:''})
  if(!ok)now.tries=(now.tries||0)+1
  if(ok&&step.k==='talk')now.shown=true
  draw()
 },closed:()=>{if(screen==='basics')draw()}}
 draw()
 listenBrowser(v)
}
const basicChoices=(step,item)=>{
 if(step.k==='gap')return mixed(item.id,item.options)
 const own=Object.keys(C.basics.words).filter(id=>id!==item.id),near=basicOrder().filter(id=>id.split('-')[0]===item.topic&&id!==item.id&&!own.includes(id))
 const field=step.k==='ear'?'meaning':'text',right=item[field]
 const others=[...new Set([...mixed(item.id+step.k,own),...near].map(id=>basicItem(id)[field]).filter(x=>x&&x!==right))].slice(0,2)
 return mixed(item.id+step.k,[right,...others])
}

const basicTurn=(item,step)=>({
 listen:t('Послушайте и поймите фразу. Как она пишется, покажу позже.','Listen and get the meaning. I will show the spelling later.'),
 repeat:step.again?t('Ещё раз, теперь смотрите и на текст.','Once more, and now look at the text too.'):t('Послушайте и повторите вслух.','Listen and say it aloud.'),
 ear:t('Послушайте. Что это значит?','Listen. What does it mean?'),
 pick:t('Как это сказать? Выберите фразу.','How do you say it? Choose the phrase.'),
 gap:t('Выберите правильную форму.','Choose the right form.'),
 say:t('Скажите сами, без подсказки.','Now say it yourself.')}[step.k]||'')
const basicFox=content=>`<section class="samCard">${S.mascot?'<div class="teacherPic"></div>':''}<div class="samTalk"><div class="samBubble"><b>${h(liveName())}</b>${content}</div></div></section>`
const basicText=(item,now)=>`<div class="task" lang="${h(C.locale)}">${basicMarked(item,now)}</div>${C.basics.script?`<p class="sounds">[${h(item.say)}]</p>`:''}`
function basicWork(step,item){
 const now=basicNow,alone=basicAlone(),listen=B('basics-play',t('Послушать','Listen'),'Volume2','outline')+B('basics-slow',t('Медленнее','Slower'),'Turtle','smallbtn')
 const next=(text=t('Дальше','Next'),style='primary')=>B('basics-next',text+I('ArrowRight'),'',style)
 const meaning=`<h2>${h(item.meaning)}</h2>`
 if(step.k==='listen')return `${meaning}<div class="row wrap">${listen}</div><div class="actions row">${next()}</div>`
 if(['ear','pick','gap'].includes(step.k)){
  const right=step.k==='gap'?item.answer:step.k==='ear'?item.meaning:item.text,done=now.pick!==undefined,foreign=step.k==='ear'?'':` lang="${h(C.locale)}"`
  const options=basicChoices(step,item).map((x,n)=>B('basics-pick:'+n,`<span${foreign}>${h(x)}</span>`,done&&x===right?'Check':now.pick===x?'X':'',done&&x===right?'right':now.pick===x?'wrong':'',done?'disabled':'')).join('')
  return `${step.k==='ear'?`<div class="row wrap">${listen}</div>`:meaning}${step.k==='gap'?`<div class="task" lang="${h(C.locale)}">${h(done?item.text:item.gap)}</div>`:''}
  <div class="quickCheck"><div class="answerControls basicChoices${step.k==='gap'?' short':''}">${options}</div></div>
  ${done?`<p class="${now.pick===right?'green':'note'}" role="status">${now.pick===right?t('Верно','Correct'):t('Правильный ответ отмечен. Фраза вернётся ещё раз.','The right answer is marked. This phrase will come back.')}</p>
  ${step.k==='ear'?`<div>${basicText(item,{})}</div>`:''}<div class="actions row">${next()}${step.k==='ear'?'':B('basics-play',t('Послушать','Listen'),'Volume2','outline')}</div>`:''}`
 }
 const help=step.k==='say'||step.k==='talk',open=now.shown||(help?now.ok||now.tries>1:step.again||now.said||!step.part),over=now.ok||now.tries>2||now.gaveUp
 const speak=B('basics-speak',voice?t('Слушаю… Готово','Listening… Done'):now.said?t('Ещё раз','Try again'):t('Сказать','Speak'),voice?'AudioWaveform':'Mic',over?'outline':'primary',`aria-pressed="${!!voice}"`)
 const verdict=now.ok===undefined?'':now.ok?`<p class="green" role="status">${t('Хорошо, фразу слышно.','Good, I can hear the phrase.')}</p>`:
  `<p class="note" role="status">${t('Я услышал: ','I heard: ')}<span lang="${h(C.locale)}">${h(now.said)}</span>${now.tries>2?'<br>'+t('Ничего страшного, идём дальше. Эта фраза ещё вернётся.','That is fine, let us go on. This phrase will come back.'):''}</p>`
 const buttons=alone?(!open||help&&!now.shown?B('basics-show',t('Проверить себя','Check yourself'),'Check','primary'):
   B('basics-next',t('Получилось','I did it'),'Check','primary')+B('basics-miss',t('Не получилось','Not yet'),'RotateCcw','outline')):
  over?(now.ok?next():B('basics-miss',t('Дальше','Next')+I('ArrowRight'),'','primary'))+(now.gaveUp?'':speak):speak
 return `${step.k==='talk'?`<small>${t('Ответьте','Your answer')}</small>`:''}${meaning}${open?basicText(item,now):''}${item.own&&!alone?`<small>${t('Вместо «','Instead of “')}${h(item.own)}${t('» можно сказать своё.','” you can say your own.')}</small>`:''}
 ${help&&!open?'':`<div class="row wrap">${listen}</div>`}${alone&&(!help||!now.shown)?`<p>${t('Скажите фразу вслух.','Say the phrase aloud.')}</p>`:''}${now.note?`<p class="note" role="status">${now.note}</p>`:verdict}
 <div class="actions row wrap">${buttons}${help&&!open&&!alone?B('basics-hint',t('Не помню','I forgot'),'Lightbulb','smallbtn'):''}</div>`
}
function basicsView(){
 const b=C.basics
 if(!b)return home()
 const run=b.run,step=basicStep()
 if(!run||!step)return b.last?basicResult():home()
 const item=basicItem(step.id),part=run.kind==='check'?t('Проверка','Check'):basicParts()[step.part]
 const head=`<div class="spread wrap stageTitle"><h1>${part}</h1><span class="pill">${run.at+1} / ${run.steps.length}</span></div><div class="meter"><i style="width:${100*run.at/run.steps.length}%"></i></div>`
 const talk=step.k==='talk'
 const fox=basicFox(talk?`<div class="task" lang="${h(C.locale)}">${h(item.cue)}</div><p>${h(item.cueMeaning)}</p><div class="row">${B('basics-cue',t('Послушать','Listen'),'Volume2','smallbtn')}</div>`:`<p>${basicTurn(item,step)}</p>`)
 const tools=`<div class="row wrap basicTools">${B('home',t('Сохранить и выйти','Save and leave'),'ArrowLeft','smallbtn')}<span class="fill"></span>
 ${B('basics-script',t('Транскрипция','Transcription'),'Languages','smallbtn'+(b.script?' chosen':''),`aria-pressed="${!!b.script}"`)}
 ${basicEars()?B('basics-quiet',b.quiet?t('Включить микрофон','Use the microphone'):t('Без микрофона','No microphone'),b.quiet?'Mic':'MicOff','smallbtn'):''}</div>`
 const work=`<div class="basicWork">${basicWork(step,item)}</div>`
 return bookView()?spread(pageBody(head+fox),pageBody(work+tools),'basics'):`${head}<section class="card basicCard">${fox}${work}</section>${tools}`
}
function basicResult(){
 const b=C.basics,last=b.last,said=last.ids.length-last.missed.length,ready=basicReady()
 const title=ready?t('Готовы начать A1','Ready to start A1'):last.kind==='check'?t('Проверка: ','Check: ')+said+t(' из ',' of ')+last.ids.length:t('Готово на сегодня','Done for today')
 const text=ready?t('Вы сами говорите больше 80% фраз. Они перейдут в словарь, а уроки продолжатся на уровне A1.','You can say more than 80% of the phrases yourself. They move to your vocabulary and the lessons go on at A1.'):
  b.n>=basicTotal?t('Осталось закрепить фразы, которые пока не получаются. Для перехода на A1 нужно говорить самому 80%.','Some phrases still need practice. To move on to A1 you should be able to say 80% yourself.'):
  last.kind==='check'?said>=last.ids.length*.7?t('Этап пройден. Можно двигаться дальше.','You have passed this stage and can move on.'):t('Эти фразы ещё вернутся в следующих сессиях.','These phrases will come back in the next sessions.'):
  t('Следующая сессия лучше всего завтра: после ночи фразы запоминаются крепче.','The next session is best tomorrow. Phrases settle overnight.')
 const words=last.ids.map(id=>{const x=basicItem(id);return `<div class="row item">${iconBtn('basics-word:'+id,'Volume2',t('Послушать','Listen'))}<div class="fill"><b lang="${h(C.locale)}">${h(x.text)}</b> — ${h(x.meaning)}</div>${last.missed.includes(id)?`<small>${t('Вернётся завтра','Back tomorrow')}</small>`:I('Check',18)}</div>`}).join('')
 const buttons=`<div class="row wrap actions">${ready?B('basics-end',t('Начать A1','Start A1'),'ArrowRight','primary'):B('home',t('На главную','Home'),'ArrowLeft','primary')}
 ${B('basics-talk',t('Поговорить с преподавателем','Talk with your tutor')+liveTag(),'MessageCircle','outline')}${B('basics-start',t('Ещё одна сессия','Another session'),'Play','smallbtn')}</div>`
 const top=`<h1>${title}</h1><p>${text}</p><small>${last.minutes}${t(' мин',' min')}</small>${buttons}`
 return bookView()?spread(pageBody(`<div class="stack">${top}</div>`),pageBody(words),'basics'):`<div class="spread"><h1>${t('С нуля','From zero')}</h1></div><section class="card stack basicEnd">${top.replace('h1>','h2>').replace('/h1>','/h2>')}<div>${words}</div></section>`
}

// The card on the home page and the list of topics in the course.
function basicsCard(){
 const b=C.basics,plan=basicPlan(),run=b.run,number=(run||plan).number,at=basicStage(number)
 const lost=basicMissing(),waits=!run&&plan.fresh.some(id=>!basicSet(id.split('-')[0]))
 const text=basicMaking?t('Составляю фразы: ','Writing phrases: ')+basicTopic(basicMaking):waits?t('Для этих тем ещё нет фраз. Их составит ИИ.','These topics have no phrases yet. AI will write them.'):
  basicReady()?t('Вы сами говорите больше 80% фраз.','You can say more than 80% of the phrases yourself.'):
  (run||plan).kind==='check'?t('Короткая проверка этапа вслух','A short spoken check of this stage'):
  (run||plan).kind==='review'?t('Только повторение, без новых фраз','Review only, no new phrases'):t('3 новые фразы, на повторение: ','3 new phrases, to review: ')+(run||plan).old.length
 const main=waits?B('basics-make',t('Составить фразы','Write the phrases'),'Sparkles','primary',basicMaking?'disabled':''):
  basicReady()&&!run?B('basics-end',t('Начать A1','Start A1'),'ArrowRight','primary'):B('basics-start',run?t('Продолжить сессию','Resume session'):t('Начать сессию','Start session'),'Play','primary')
 return `<section class="hero"><div class="copy"><div class="row meta"><span>${t('Сессия ','Session ')+number+t(' из ',' of ')+basicTotal}</span><span>~15 ${t('мин','min')}</span></div>
 <h2>${t(basicStages[at][1],basicStages[at][2])}</h2><p>${text}</p></div>${samButton()}
 <ol class="stageTiles basicTiles">${basicStages.map(([last,ru,en],n)=>{const from=n?basicStages[n-1][0]:0,done=Math.max(0,Math.min(b.n,last)-from);return `<li ${n===at?'class="on"':''}><span class="step${done===last-from?' passed':''}">${done===last-from?I('Check',14):n+1}</span><b>${t(ru,en)}</b><small>${done} / ${last-from}</small></li>`}).join('')}</ol>
 <div class="row wrap actions">${main}${!waits&&lost.length?B('basics-make',t('Составить остальные темы','Write the other topics'),'Sparkles','outline',basicMaking?'disabled':''):''}${bookView()?'':B('course',t('Темы и фразы','Topics and phrases'),'BookOpen','outline')}</div>${basicFault?`<p class="note">${h(basicFault)}</p>`:''}</section>`
}
function basicsBoard(){
 const b=C.basics,steps=basicSteps(),words=Object.values(b.words),count=n=>words.filter(w=>w.step>=n).length
 return `<section class="card basicsBoard"><div class="spread wrap"><h2>${t('С нуля: 120 фраз','From zero: 120 phrases')}</h2><div class="row wrap tight">${B('basics-topics',t('Выбрать темы','Choose topics'),'SlidersHorizontal','smallbtn')}${B('basics-leave',t('Перейти на A1','Move to A1'),'ArrowRight','smallbtn')}</div></div>
 <div class="basicCounts">${[1,2,3,4].map(n=>`<div><b>${count(n)}</b><small>${steps[n]}</small></div>`).join('')}</div>
 ${b.topics.map((key,n)=>{
  const set=basicSet(key)||[],met=set.map((x,i)=>[x,b.words[key+'-'+(i+1)],key+'-'+(i+1)]),begun=met.filter(x=>x[1]).length,said=met.filter(x=>x[1]?.step>=4).length
  return `<details class="module"><summary><span class="tile ${begun&&said<basicSize(key)?'current':''}">${said===basicSize(key)?I('Check'):n+1}</span><span class="fill">${basicTopic(key)}</span><small>${set.length?said+' / '+basicSize(key):t('нет фраз','no phrases')}</small>${I('ChevronDown',18)}</summary>
  <div class="moduleBody">${met.map(([x,w,id])=>w?`<div class="row item">${iconBtn('basics-word:'+id,'Volume2',t('Послушать','Listen'))}<div class="fill"><b lang="${h(C.locale)}">${h(x.text)}</b> — ${h(x.meaning)}${b.script?`<small>[${h(x.say)}]</small>`:''}</div><small>${steps[w.step]}</small></div>`:
   `<div class="row item"><div class="fill">${h(x.meaning)}</div><small>${steps[0]}</small></div>`).join('')||`<p>${t('Фразы для этой темы составит ИИ.','AI will write the phrases for this topic.')}</p>${B('basics-make',t('Составить фразы','Write the phrases'),'Sparkles','outline')}`}</div></details>`
 }).join('')}</section>`
}

// Choosing the language and six topics. A topic that has begun stays.
function basicsSetup(topicsOnly=false){
 const b=topicsOnly?C.basics:null,used=key=>!!b&&Object.keys(b.words).some(id=>id.startsWith(key+'-'))
 const chosen=b?b.topics.slice(3):basicUsual,base=C.baseLanguage||'Russian'
 const target=C.level==='A1'&&!C.basics?C.language:languageChoices.map(x=>x[0]).find(name=>name!==base&&!S.courses.some(c=>c.learnerId===C.learnerId&&c.language===name))||''
 modal(topicsOnly?t('Темы','Topics'):t('Курс с нуля','Course from zero'),`${topicsOnly?'':`<p>${t('Для языка, которого вы совсем не знаете. 50 сессий по 15 минут: слушаете, повторяете вслух и отвечаете. В конце вы готовы начать A1.','For a language you do not know at all. 50 sessions of 15 minutes: you listen, repeat aloud and answer. At the end you are ready to start A1.')}</p>
 <div class="languageFields">${languageSelect('target',t('Какой язык изучать?','Language to study'),target)}</div>`}
 <h3>${t('Выберите шесть тем','Choose six topics')}</h3><div class="topicGrid">${Object.keys(basicTopics).filter(key=>!basicFixed.includes(key)).map(key=>
  `<label class="inline"><input type="checkbox" name="topic-${key}" ${chosen.includes(key)?'checked':''} ${used(key)?'disabled':''}>${basicTopic(key)}</label>`).join('')}</div>
 <small>${t('Приветствия, рассказ о себе и просьбы о помощи входят всегда. Для английского и французского первые шесть тем готовы, остальное составит ИИ.','Greetings, talking about yourself and asking for help are always included. For English and French the first six topics are ready, AI writes the rest.')}</small>`,
 topicsOnly?saveLabel():t('Создать курс','Create course'),async d=>{
  const topics=[...chosen.filter(key=>used(key)||d['topic-'+key]),...Object.keys(basicTopics).filter(key=>d['topic-'+key]&&!chosen.includes(key))]
  if(topics.length!==6)return notice(t('Выберите ровно шесть тем. Сейчас: ','Choose exactly six topics. Now: ')+topics.length)
  if(topicsOnly){
   if(b.run&&!b.run.fresh.every(id=>basicFixed.includes(id.split('-')[0])||topics.includes(id.split('-')[0])))return notice(t('Сначала закончите начатую сессию.','Finish the open session first.'))
   b.topics=[...basicFixed,...topics.sort((x,y)=>used(y)-used(x))]
   await loadBasicSets(C);await save();close();return draw()
  }
  const language=d.target==='__other'?(d.targetCustom||'').trim():d.target
  if(!language||language.toLowerCase()===base.toLowerCase())return notice(t('Выберите язык, который вы хотите изучать.','Choose the language you want to study.'))
  let c=S.courses.find(c=>c.learnerId===C.learnerId&&c.language.toLowerCase()===language.toLowerCase())
  if(c?.basics)return notice(basicsOn(c)?t('Этот курс уже начат.','This course has already begun.'):t('Этот курс уже пройден. Вернуться к нему можно в настройках курса: уровень «С нуля».','You have finished this course. To return to it, choose the level “From zero” in the course settings.'))
  if(c&&c.level!=='A1'&&!confirm(c.language+' · '+c.level+'. '+t('Уровень этого курса станет «С нуля». Уроки и ответы сохранятся. Продолжить?','This course will change to “From zero”. Lessons and answers are kept. Continue?')))return
  if(!c){
   c=course(C.name,language,languageLocale(language)||'und','A1',C.prompt,base)
   Object.assign(c,{learnerId:C.learnerId,goals:C.goals})
   await addBasics(c,topics);await addStarterLessons(c);S.courses.push(c)
  }else await addBasics(c,topics)
  close();await switchTo(c)
 })
 const select=dialog.querySelector('[name=target]'),custom=dialog.querySelector('[name=targetCustom]')
 if(select)select.onchange=()=>{custom.hidden=custom.disabled=select.value!=='__other';if(!custom.disabled)custom.focus()}
}

// Phrases the app does not have. One request per topic, each is stored as soon as it arrives.
async function makeBasics(){
 const missing=basicMissing()
 if(!missing.length||basicMaking)return
 const list=await loadWriters(),web=webMode(),key=missing[0]
 const record=web?await api('basics',{act:'prompt',cid:C.id,topic:key}):null
 if(!web&&!list?.models.length)return connectPrompt()
 modal(t('Фразы для тем','Phrases for the topics'),web?`<p>${basicTopic(key)} · ${t('осталось тем: ','topics left: ')}${missing.length}</p>
  <label>${t('Запрос','Prompt')}<textarea id="basicPrompt" rows="4" readonly>${h(record.prompt)}</textarea></label>${B('content-copy:basicPrompt',t('Копировать запрос','Copy prompt'),'FileText','smallbtn')}
  <label>${t('Ответ чата','Reply from the chat')}<textarea name="reply" rows="5" required></textarea></label>`:
  `<p>${missing.map(basicTopic).map(h).join(' · ')}</p><p>${t('Один запрос на тему. Каждая готовая тема сразу появляется в курсе.','One request per topic. Each finished topic appears in your course at once.')}</p>${writerField(list)}`,
  web?t('Добавить','Add'):t('Составить фразы','Write the phrases'),async d=>{
  if(web){
   C.basics.sets[key]=(await api('basics',{act:'accept',cid:C.id,topic:key,text:d.reply})).phrases
   await save();close();draw()
   return makeBasics()
  }
  await save();close();writeBasics(C,missing,d.writer)
 })
 if(!web)watchWriter(list)
}
async function writeBasics(c,topics,writer){
 basicFault=''
 const show=()=>{if(C===c&&['home','course'].includes(screen)&&!dialog.open)draw()}
 try{
  for(const topic of topics){
   if(c.basics.sets[topic]||!c.basics.topics.includes(topic))continue
   basicMaking=topic;show()
   const {phrases}=await api('basics',{act:'create',cid:c.id,topic,writer})
   c.basics.sets[topic]=phrases
   await save()
  }
 }catch(err){basicFault=t('Остановились на теме «','Stopped at the topic “')+basicTopic(basicMaking)+t('». Готовое сохранено, можно продолжить.','”. Finished topics are saved, you can go on.');fail(err)}
 basicMaking='';show()
}
// The phrases go into the vocabulary, a dozen per lesson, and the usual course takes over. Nothing is deleted.
async function endBasics(){
 const b=C.basics
 Object.keys(b.words).forEach((id,n)=>{
  const x=basicItem(id),before=C.words.length
  wordsAdd({term:x.text,meaning:x.meaning,example:x.cue+' — '+x.text})
  if(C.words.length>before)C.words.at(-1).due=num()+1+Math.floor(n/12)
 })
 b.done=dateKey()
 await addStarterLessons(C)
 await save();close();await go('home')
 notice(t('Фразы теперь в словаре. Дальше идут уроки A1.','The phrases are in your vocabulary now. Next come the A1 lessons.'))
}
function leaveBasics(){
 modal(t('Перейти на A1','Move to A1'),`<p>${t('Вы сами говорите фраз: ','Phrases you can say yourself: ')}<b>${basicSaid()} ${t('из','of')} ${basicOrder().length}</b>. ${t('Для уверенного начала советуем 80%.','For a confident start we suggest 80%.')}</p>
 <p>${t('Изученные фразы перейдут в словарь. Вернуться сюда можно в настройках курса: уровень «С нуля».','The phrases you have met move to your vocabulary. To return, choose the level “From zero” in the course settings.')}</p>`,t('Перейти на A1','Move to A1'),endBasics)
}
// A conversation that stays within the known phrases. It uses the voice chosen in the settings.
async function talkBasics(){
 if(!webMode()&&!cfg()&&!readyLive()&&!(S.mode==='api'&&S.voice==='live'&&info.keys.OpenAI))return connectPrompt()
 const b=C.basics,ids=Object.keys(b.words).sort((x,y)=>(b.last?.ids.includes(y)||0)-(b.last?.ids.includes(x)||0)||b.words[y].step-b.words[x].step)
 const phrases=ids.slice(0,24).map(id=>basicItem(id)),first=phrases.find(x=>b.words[x.id].step>=3)||phrases[0]
 let l=C.lessons.find(l=>l.kind==='free'&&l.phrases&&!l.done)
 if(!l){
  l=lesson({title:t('Разговор с нуля','First conversation'),goal:'First conversation with known phrases',words:[],homework:'',tasks:[{ask:first.cue,ru:first.cueMeaning,audio:'',hint:first.text}]},'free')
  l.zeroStart=true;C.lessons.push(l)
 }
 l.phrases=phrases.map(x=>x.text)
 await start(l,true)
}
function handleBasics(kind,value){
 const step=basicStep(),item=step&&basicItem(step.id),b=C.basics
 if(kind==='basics')return basicsSetup()
 if(!b)return
 if(kind==='basics-word')return basicSay(basicItem(value).text)
 if(kind==='basics-start')return startBasics()
 if(kind==='basics-topics')return basicsSetup(true)
 if(kind==='basics-make')return makeBasics()
 if(kind==='basics-talk')return talkBasics()
 if(kind==='basics-leave')return leaveBasics()
 if(kind==='basics-end')return endBasics()
 if(kind==='basics-script'){b.script=!b.script;draw();return save()}
 if(kind==='basics-quiet'){b.quiet=!b.quiet;stopVoice();draw();return save()}
 if(!step)return
 if(kind==='basics-speak')return listenBasic()
 if(['basics-play','basics-slow','basics-cue'].includes(kind)){
  if(voice)stopVoice()
  return basicSay(kind==='basics-cue'?item.cue:item.text,kind==='basics-slow')
 }
 if(kind==='basics-show'||kind==='basics-hint'){
  basicNow.shown=true;if(kind==='basics-hint')basicNow.gaveUp=true
  draw();return basicSay(item.text)
 }
 if(kind==='basics-pick'){
  if(basicNow.pick!==undefined)return
  basicNow.pick=basicChoices(step,item)[value]
  draw()
  if(step.k!=='ear')basicSay(item.text)
  return
 }
 if(kind==='basics-miss')return nextBasic(false)
 if(kind==='basics-next')return nextBasic(basicNow.pick===undefined||basicNow.pick===(step.k==='gap'?item.answer:step.k==='ear'?item.meaning:item.text))
}
