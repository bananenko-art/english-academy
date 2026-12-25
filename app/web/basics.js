// "From zero": a course of short spoken sessions for a language the learner does not know at all.
// 50 sessions, three new phrases in each. A phrase has four steps: met, repeated, recognised, said without help.
// Sam leads every step aloud (leadStep), or in a paid Live call the whole session (coachBasics).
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
const basicSteps=()=>t(['Новая','Знакомо','Повторяю','Узнаю','Говорю сам'],['New','Met','I can repeat it','I recognise it','I can say it'])
const basicParts=()=>t(['Повторение','Новые фразы','Новые фразы','Узнаём','Говорим сами','Диалог'],['Review','New phrases','New phrases','Recognise','Say it yourself','Dialogue'])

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
const basicFile=c=>{const code={English:'en',French:'fr',Korean:'ko'}[c.language];return code?builtinFile('basics-'+code):null}
// The ready phrases of a course. They are copied into it, so an update of the app does not change a course that has begun.
async function loadBasicSets(c){
 const b=c.basics,base={Russian:'ru',English:'en'}[c.baseLanguage||'Russian'],file=base&&b.topics.some(key=>!b.sets[key])?await basicFile(c):null
 for(const key of file?b.topics:[]){
  const list=file.topics[key]
  if(!b.sets[key]&&list?.every(x=>x.meaning[base]))b.sets[key]=list.map(x=>({...x,meaning:x.meaning[base],say:x.say[base],cueMeaning:x.cueMeaning[base],
   ...x.tip?{tip:x.tip[base]}:{},...x.parts?{parts:x.parts.map(p=>({text:p.text,say:p.say[base],means:p.means[base]}))}:{}}))
 }
}
async function addBasics(c,topics=basicUsual){
 if(c.basics)delete c.basics.done
 else c.basics={topics:[...basicFixed,...topics],sets:{},words:{},n:0,v:2,script:true,quiet:false}
 c.level='A1'
 await loadBasicSets(c)
}

// Courses from the first version: sound before letters, and ready phrases in place of AI ones nobody has practised yet.
async function upgradeBasics(c){
 const b=c.basics
 if(!b||b.v===2)return false
 const file=await basicFile(c)
 for(const key of b.topics){
  const met=Object.keys(b.words).filter(id=>id.startsWith(key+'-'))
  if(!file?.topics[key]?.[0].parts||b.sets[key]?.some(x=>x.parts)||met.some(id=>b.words[id].step>1))continue
  delete b.sets[key];met.forEach(id=>delete b.words[id])
 }
 delete b.run
 Object.assign(b,{v:2,script:true})
 await loadBasicSets(c)
 return true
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
 const review=plan.old.map(id=>step(0,['teach','repeat','pick','say','say'][b.words[id].step],id)),[one,two,three]=fresh
 const talk=[...fresh,...plan.old.filter(id=>b.words[id].step>2).slice(0,fresh.length?2:4)]
 // Each new phrase is taught, and the one before it is asked for again.
 const teach=[[one,'teach'],[two,'teach'],[one,'say'],[three,'teach'],[two,'say']].filter(([id])=>id).map(([id,k])=>step(1,k,id))
 return [...review,...teach,...mixed('ear'+plan.number,fresh).map(id=>step(3,'ear',id)),...mixed('pick'+plan.number,fresh).map(id=>step(3,'pick',id)),
  ...mixed('say'+plan.number,fresh).map(id=>step(4,'say',id)),...talk.map(id=>step(5,'talk',id))]
}

// Letters the learner cannot read yet: neither Latin nor those of the language of explanations.
function basicForeign(text){
 const cyrillic=/\p{sc=Cyrl}/u,own=cyrillic.test(C.basics?.sets.greet?.[0]?.meaning||(basicRu()?'я':''))
 return !/\p{sc=Latn}/u.test(text)&&!(own&&cyrillic.test(text))&&/\p{L}/u.test(text)
}
// The parts of a phrase, each with its sound and its meaning if it is known.
function basicPieces(item){
 if(item.parts?.length)return item.parts
 const trim=x=>x.replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu,'')
 for(const by of [/\s+(?=[\p{L}\p{N}])/u,/,\s*/]){
  const words=item.text.split(by),say=item.say.split(by)
  if(words.length<2||words.length!==say.length)continue
  const size=Math.ceil(words.length/4),out=[]
  for(let at=0;at<words.length;at+=size)out.push({text:trim(words.slice(at,at+size).join(' ')),say:trim(say.slice(at,at+size).join(' '))})
  return out
 }
 return [{text:item.text,say:trim(item.say)}]
}
// A foreign word in syllables: камсахамнида becomes кам-са-хам-ни-да.
function basicSyllables(text,say){
 say=say.replace(/ё\u0301/g,'ё') // always stressed
 if(!basicForeign(text)||!/\p{sc=Cyrl}/u.test(say))return say||text
 return say.toLowerCase().replace(/[\p{sc=Cyrl}\u0301]+/gu,word=>{
  const parts=word.match(/(?:[кчтп]х|дж|[^аеёиоуыэюя\u0301])*[аеёиоуыэюя]\u0301?/g)
  if(!parts||parts.length<2)return word
  const rest=word.slice(parts.join('').length)
  for(let n=1;n<parts.length;n++){
   const start=parts[n].match(/^(?:[кчтп]х|дж|[^аеёиоуыэюя\u0301][ьъ]?)*/)[0].match(/[кчтп]х|дж|[^аеёиоуыэюя\u0301][ьъ]?/g)||[]
   if(start.length<2)continue
   parts[n-1]+=start[0];parts[n]=parts[n].slice(start[0].length)
  }
  return parts.join('-')+rest
 })
}
// Which words of the phrase were heard. Speech recognition knows words, not the accent.
function basicWords(text,locale=C.locale,key=''){
 let plain=foldLetters(plainAnswer(text,locale))
 if(/^en/i.test(locale))plain=fullForms(plain,(key||plain)+' is has would')
 plain=plain.normalize('NFC')
 const words=plain.split(/[\s']+/).filter(Boolean)
 return new RegExp(unspaced+'|\\p{sc=Hang}','u').test(plain)?words.flatMap(w=>[...w]):words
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
 const fine=wanted.map((w,i)=>own.includes(w)?null:hit[i]),counted=fine.filter(x=>x!==null),right=counted.filter(Boolean).length
 // The parts that were not heard.
 let at=0
 const miss=[]
 basicPieces(item).forEach((x,n)=>{
  const size=basicWords(x.text,locale,item.text).length,mine=fine.slice(at,at+size).filter(x=>x!==null)
  at+=size
  if(mine.filter(Boolean).length<mine.length*.6)miss.push(n)
 })
 return {ok:right>=(counted.length<3?counted.length:Math.round(counted.length*.7)),miss:at===wanted.length?miss:[]}
}
// The same in a longer turn of a conversation.
function basicIn(item,text,locale=C.locale){
 const phrase=basicWords(item.text,locale),words=basicWords(text,locale)
 // Single characters stand close together, otherwise half a sentence contains them by chance.
 const size=phrase.length+(phrase.every(w=>w.length===1)?1:2)
 for(let at=0;at===0||at+size<=words.length+1;at++)if(basicHeard(item,words.slice(at,at+size).join(' '),locale).ok)return true
 return false
}

let basicNow={},basicFlow=null,basicMaking='',basicFault='',basicMute=''
const basicRun=()=>C.basics?.run
const basicStep=()=>basicRun()?.steps[basicRun().at]
// Sam speaks the language of explanations. His own lines exist in Russian and English.
const basicRu=()=>(C.baseLanguage||'Russian')==='Russian'
const inBase=(ru,en)=>basicRu()?ru:en
const lineLocale=()=>basicRu()?'ru-RU':'en-GB'
const basicMs=text=>700+text.length*55
function utter(text,locale,rate=1){
 return new Promise(done=>{
  const list=voicesFor(locale),v=locale===C.locale?list.find(x=>!talkingVoice(x))||list[0]:list.find(x=>liveName()!=='Мия'&&liveName()!=='Mia'&&manVoice.test(x.name))||list[0]
  stopSound()
  if(!v){
   if(locale===C.locale&&basicMute!==locale){
    basicMute=locale
    notice(t('На этом компьютере нет голоса для этого языка. Откройте приложение в Microsoft Edge.','There is no voice for this language here. Open the app in Microsoft Edge.'))
   }
   return setTimeout(done,basicMs(text)) // time to read the line
  }
  const u=new SpeechSynthesisUtterance(text),timer=setTimeout(done,4000+text.length*260/rate)
  reading=u;u.voice=v;u.lang=v.lang;u.rate=rate
  u.onend=u.onerror=()=>{clearTimeout(timer);if(reading===u)reading=null;done()}
  speechSynthesis.speak(u)
 })
}
const basicSay=(text,slow)=>utter(text,C.locale,slow?.55:.85)

// Every step starts here, also after a break.
function openStep(){
 basicNow={}
 draw();scrollTo(0,0)
 if(basicStep())leadStep()
}
function pauseBasics(note=''){
 basicFlow=null
 stopVoice();stopSound()
 Object.assign(basicNow,{phase:'stopped',part:undefined,note})
 if(screen==='basics')draw()
}
// The learner's words, '' for silence, null when the microphone stopped.
const hearBasic=()=>new Promise(done=>{
 if(voice)stopVoice()
 stopSound()
 const v=voice={kind:'phrase',cid:C.id,status:'',turn:done,closed:()=>done(null)}
 listenBrowser(v)
})
const flowEnd=Symbol('end')
const praise=()=>inBase(['Отлично!','Верно, хорошо слышно.','Да, именно так.','Хорошо!'],['Excellent!','Right, I heard you well.','Yes, exactly.','Good!'])[basicRun().at%4]
// Sam leads one step: he explains, says the phrase, listens, corrects and helps. `mode` is a button the learner has used.
async function leadStep(mode=''){
 const flow=basicFlow={},step=basicStep(),now=basicNow,item=basicItem(step.id),pieces=basicPieces(item),known=['say','talk'].includes(step.k)
 const check=()=>{
  if(basicFlow!==flow||screen!=='basics')throw flowEnd
  if(dialog.open||document.hidden){pauseBasics();throw flowEnd}
 }
 const show=x=>{Object.assign(now,x);draw()}
 const rest=async ms=>{await new Promise(done=>setTimeout(done,ms));check()}
 const meaning=[item.meaning,baseLocale()]
 const tell=async(...lines)=>{
  show({line:lines.map(x=>Array.isArray(x)?x[2]?x[0]:`«${x[0].replace(/\.$/,'')}»`:x).join(' '),phase:'sam',part:undefined})
  for(const x of lines){await utter(...Array.isArray(x)?x:[x,lineLocale()]);check()}
 }
 const play=async(text=item.text,slow=false,part)=>{show({phase:'play',part});await utter(text,C.locale,slow?.55:.85);check()}
 // One piece after another, with time to say each of them.
 const byParts=async list=>{
  for(const n of list){await play(pieces[n].text,true,n);show({phase:'echo'});await rest(1300+pieces[n].say.length*110)}
  show({part:undefined})
 }
 const hint=async()=>{
  if(pieces.length>1){show({opened:1});await tell(inBase('Подсказка. Начинается так:','A hint. It begins like this:'));await play(pieces[0].text,true,0)}
  else await answer()
 }
 const answer=async()=>{show({open:true,helped:true});await tell(inBase('Вот эта фраза. Послушайте и повторите.','Here it is. Listen and repeat.'));await play(item.text,true);await play()}
 const correct=async miss=>{
  if(miss.length&&miss.length<pieces.length){
   show({open:true})
   await tell(inBase('Почти! Вот это место пока не слышно. Послушайте и повторите.','Nearly! I could not hear this part. Listen and repeat it.'))
   await byParts(miss)
   await tell(inBase('А теперь целиком.','And now all of it.'));await play()
  }else if(known)await (now.tries>1?answer():hint())
  else if(now.tries>1){await tell(inBase('Давайте по частям. Повторяйте за мной.','Let us take it in parts. Repeat after me.'));await byParts(pieces.map((_,n)=>n));await tell(inBase('И целиком.','And all of it.'));await play()}
  else{
   await tell(inBase('Я услышал что-то другое.','I heard something else.'),...item.tip?[[item.tip,baseLocale(),true]]:[],inBase('Послушайте медленно и повторите.','Listen to it slowly and repeat.'))
   await play(item.text,true)
  }
 }
 const attempt=async()=>{
  if(basicAlone())return show({phase:'self'})
  for(;;){
   show({phase:'ear',note:''})
   const said=await hearBasic()
   check()
   if(said===null)return pauseBasics()
   if(!said){
    now.silent=(now.silent||0)+1
    if(now.silent>2)return pauseBasics(t('Микрофон ничего не слышит. Проверьте его и нажмите «Продолжить» или занимайтесь без микрофона.','The microphone hears nothing. Check it and select “Continue”, or go on without a microphone.'))
    if(known&&!now.open)await hint()
    else{await tell(inBase('Я вас не слышу. Говорите сразу после меня.','I cannot hear you. Speak right after me.'));await play()}
    continue
   }
   const heard=basicHeard(item,said)
   now.silent=0
   if(heard.ok){show({ok:true,open:true,miss:[],phase:''});await tell(praise());await rest(350);return nextBasic(true)}
   now.tries=(now.tries||0)+1
   show({ok:false,said:said.slice(0,200),miss:heard.miss,phase:''})
   if(now.tries>2){show({open:true});await tell(inBase('Ничего страшного. Мы к ней ещё вернёмся.','That is fine. We will come back to it.'));await play();return nextBasic(false)}
   await correct(heard.miss)
  }
 }
 try{
  if(window.speechSynthesis&&!speechSynthesis.getVoices().length)await rest(500) // Edge delivers its voices late
  if(mode==='hint'){now.tries=Math.max(now.tries||0,now.opened?2:1);await (now.opened?answer():hint());return await attempt()}
  if(mode==='part'){await byParts([now.wanted]);await play();return await attempt()}
  if(step.k==='ear'){
   if(!mode)await tell(inBase('Что это значит?','What does this mean?'))
   await play(item.text,mode==='slow');return show({phase:'choose'})
  }
  if(step.k==='pick'){await tell(inBase('Как сказать','How do you say'),meaning);return show({phase:'choose'})}
  if(known){
   if(mode&&now.open)await play(item.text,mode==='slow')
   else if(step.k==='talk'){await play(item.cue,mode==='slow');await tell(inBase('Ответьте:','Answer:'),meaning)}
   else await tell(inBase('Скажите сами:','Now say it yourself:'),meaning)
   return await attempt()
  }
  if(mode)await play(item.text,mode==='slow')
  else if(step.k==='repeat'){await tell(inBase('Вспоминаем:','Remember this one?'),meaning);await play()}
  else{
   if(!C.basics.n&&!basicRun().at)await tell(inBase('Привет! Я говорю фразу, вы повторяете вслух. Я слушаю и поправляю.','Hello! I say a phrase and you repeat it aloud. I listen and correct you.'))
   await tell(inBase('Новая фраза:','A new phrase:'),meaning);await play();await rest(300);await play(item.text,true)
   if(pieces.length>1){await tell(inBase('Повторяйте за мной по частям.','Repeat the parts after me.'));await byParts(pieces.map((_,n)=>n))}
   if(item.tip)await tell([item.tip,baseLocale(),true])
   await tell(inBase('Теперь целиком. Повторите.','Now all of it. Repeat.'));await play()
  }
  await attempt()
 }catch(err){if(err!==flowEnd){pauseBasics();fail(err)}}
}
async function startBasics(live=false){
 const b=C.basics
 if(!b.run){
  const plan=basicPlan(),lost=[...new Set(plan.fresh.map(id=>id.split('-')[0]))].filter(key=>!b.sets[key])
  if(lost.length)return makeBasics()
  b.run={...plan,at:0,steps:basicQueue(plan),missed:[]}
  delete b.last
  await save()
 }
 if(live)return coachBasics()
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
 basicFlow=null
 stopVoice();stopSound()
 // With the phrase in sight it was repeated, not said alone.
 const worth={teach:2,repeat:2,ear:0,pick:3,say:basicNow.helped?2:4,talk:basicNow.helped?2:4}[step.k]
 if(worth||!ok)markBasic(step.id,worth,ok)
 // A miss comes round once more before the next part.
 if(!ok&&!step.back&&run.kind!=='check'){
  let end=run.at+1
  while(run.steps[end]?.part===step.part)end++
  run.steps.splice(end,0,{...step,k:step.k==='teach'?'repeat':step.k,back:true})
 }
 run.at++
 if(run.at>=run.steps.length)finishSession()
 await save()
 if(screen==='basics')openStep()
}
function finishSession(){
 const b=C.basics,run=b.run,ids=[...new Set(run.steps.map(x=>x.id))].filter(id=>b.words[id])
 for(const id of ids){
  const w=b.words[id],missed=run.missed.includes(id)
  w.box=missed?0:Math.min(w.box+1,basicPauses.length)
  w.due=basicDay(w.step<4||missed?1:basicPauses[w.box-1])
 }
 b.last={kind:run.kind,number:run.number,ids,missed:run.missed,date:dateKey(),minutes:Math.max(1,Math.round((run.seconds||0)/60))}
 if(run.extra){if(run.kind==='review')b.rested=true}
 else{b.n++;delete b.rested}
 delete b.run
}
// The time of a session counts as study time.
function basicTick(){
 const run=screen==='basics'&&basicRun()
 if(!run||document.hidden||dialog.open||basicNow.phase==='stopped')return
 run.seconds=(run.seconds||0)+1
 C.activity[dateKey()]=(C.activity[dateKey()]||0)+1
}

// The microphone uses the same recognition as a conversation, with "turn" in place of the tutor.
const basicEars=()=>!!(window.SpeechRecognition||window.webkitSpeechRecognition||/^en/i.test(C.locale)&&window.AudioWorkletNode)
const basicAlone=()=>C.basics.quiet||!basicEars()
const basicChoices=(step,item)=>{
 const own=Object.keys(C.basics.words).filter(id=>id!==item.id),near=basicOrder().filter(id=>id.split('-')[0]===item.topic&&id!==item.id&&!own.includes(id))
 const field=step.k==='ear'?'meaning':'text',right=item[field]
 const others=[...new Set([...mixed(item.id+step.k,own),...near].map(id=>basicItem(id)[field]).filter(x=>x&&x!==right))].slice(0,2)
 return mixed(item.id+step.k,[right,...others])
}
// How a phrase sounds comes first. Letters nobody has taught yet stay small.
const basicSound=(text,say)=>C.basics.script!==false?basicSyllables(text,say):text
function basicBoard(item,now,open){
 const pieces=basicPieces(item),count=open?pieces.length:now.opened||0
 if(!count)return ''
 const foreign=basicForeign(item.text),sound=C.basics.script!==false
 return `<div class="pieces">${pieces.slice(0,count).map((x,n)=>`<button type="button" data-do="basics-part:${n}" class="${now.part===n?'on':''}${now.miss?.includes(n)?' missed':''}"${sound?'':` lang="${h(C.locale)}"`}><b>${h(basicSound(x.text,x.say))}</b>${x.means?`<small>${h(x.means)}</small>`:''}</button>`).join('')}</div>
 ${sound&&open&&(now.open||!foreign&&basicStep()?.k!=='teach')?`<p class="written${foreign?'':' plain'}" lang="${h(C.locale)}">${h(item.text)}</p>`:''}`
}
function basicWork(step,item){
 const now=basicNow,phase=now.phase,choice=['ear','pick'].includes(step.k),done=now.pick!==undefined,known=['say','talk'].includes(step.k)
 const next=B('basics-next',t('Дальше','Next')+I('ArrowRight'),'','primary'),field=step.k==='ear'?'meaning':'text',right=item[field]
 const bars='<span class="bars"><i></i><i></i><i></i><i></i><i></i></span>'
 const say=text=>{const x=[item.id,...Object.keys(C.basics.words),...basicOrder()].map(id=>basicItem(id)).find(x=>x.text===text);return basicSound(text,x?.say||'')}
 const options=()=>`<div class="quickCheck"><div class="answerControls basicChoices">${basicChoices(step,item).map((x,n)=>B('basics-pick:'+n,`<span>${h(step.k==='ear'?x:say(x))}</span>`,done&&x===right?'Check':now.pick===x?'X':'',done&&x===right?'right':now.pick===x?'wrong':'',done?'disabled':'')).join('')}</div></div>`
 const state=phase==='ear'?`<div class="turn listen" role="status">${bars}<b>${t('Говорите, я слушаю','Speak, I am listening')}</b>${B('basics-speak',t('Готово','Done'),'Check','smallbtn')}</div>`:
  phase==='echo'?`<div class="turn" role="status">${I('Mic')}<b>${t('Повторите вслух','Say it aloud')}</b></div>`:
  phase==='stopped'?`<div class="row wrap">${B('basics-go',t('Продолжить','Continue'),'Play','primary')}</div>`:
  phase==='self'?`<p>${known&&!now.open?t('Скажите вслух, потом проверьте себя.','Say it aloud, then check yourself.'):t('Скажите вслух. Получилось?','Say it aloud. Did it work?')}</p><div class="row wrap">${known&&!now.open?B('basics-show',t('Проверить себя','Check yourself'),'Check','primary'):B('basics-next',t('Получилось','I did it'),'Check','primary')+B('basics-miss',t('Не получилось','Not yet'),'RotateCcw','outline')}</div>`:
  choice?'':`<div class="turn quiet" role="status">${I('Volume2')}<b>${now.ok?t('Верно','Correct'):t('Слушайте','Listen')}</b></div>`
 const heard=now.ok===false&&now.said&&!basicForeign(item.text)?`<small>${t('Я услышал: ','I heard: ')}<span lang="${h(C.locale)}">${h(now.said)}</span></small>`:''
 return `${step.k==='ear'&&!done?'':`<h2>${h(item.meaning)}</h2>`}${choice&&!done?'':basicBoard(item,now,choice||!known||now.open)}${choice?options():''}
 ${item.own&&!choice?`<small>${t('Можно сказать своё вместо «','You can say your own word instead of “')}${h(basicPieces(item).find(x=>x.text.includes(item.own))?.means||item.own)}${t('».','”.')}</small>`:''}
 ${now.note?`<p class="note">${h(now.note)}</p>`:''}${done&&now.pick!==right&&phase!=='stopped'?`<div class="row">${next}</div>`:state}${heard}
 ${done?'':`<div class="row wrap tight">${step.k==='pick'?'':B('basics-play',t('Ещё раз','Again'),'Volume2','smallbtn')+B('basics-slow',t('Медленнее','Slower'),'Turtle','smallbtn')}${known&&!now.open?B('basics-hint',t('Подсказка','Hint'),'Lightbulb','smallbtn'):''}${B('basics-miss',t('Пропустить','Skip'),'ArrowRight','smallbtn')}</div>`}`
}
const basicFox=content=>`<section class="samCard">${S.mascot?'<div class="teacherPic"></div>':''}<div class="samTalk"><div class="samBubble"><b>${h(liveName())}</b>${content}</div></div></section>`
function basicsView(){
 const b=C.basics
 if(!b)return home()
 const run=b.run,step=basicStep()
 if(!run||!step)return b.last?basicResult():home()
 const now=basicNow,item=basicItem(step.id),part=run.kind==='check'?t('Проверка','Check'):basicParts()[step.part]
 const head=`<div class="spread wrap stageTitle"><h1>${part}</h1><span class="pill">${run.at+1} / ${run.steps.length}</span></div><div class="meter"><i style="width:${100*run.at/run.steps.length}%"></i></div>`
 const cue=step.k==='talk'?`<div class="cueLine">${basicForeign(item.cue)?'':`<b lang="${h(C.locale)}">${h(item.cue)}</b>`}<span>«${h(item.cueMeaning)}»</span>${B('basics-cue',t('Послушать','Listen'),'Volume2','smallbtn')}</div>`:''
 const fox=basicFox(`${cue}<p class="samLine" aria-live="polite">${h(now.line||'…')}</p>`)
 const tools=`<div class="row wrap basicTools">${B('home',t('Сохранить и выйти','Save and leave'),'ArrowLeft','smallbtn')}${now.phase==='stopped'?'':B('basics-pause',t('Пауза','Pause'),'Pause','smallbtn')}<span class="fill"></span>
 ${B('basics-script',t('Транскрипция','Transcription'),'Languages','smallbtn',`aria-pressed="${b.script!==false}"`)}
 ${basicEars()?B('basics-quiet',b.quiet?t('Включить микрофон','Use the microphone'):t('Без микрофона','No microphone'),b.quiet?'Mic':'MicOff','smallbtn'):''}</div>`
 const work=`<div class="basicWork">${basicWork(step,item)}</div>`
 return bookView()?spread(pageBody(head+fox),pageBody(work+tools),'basics'):`${head}<section class="card basicCard">${fox}${work}</section>${tools}`
}
// A phrase in a list: its sound, its meaning, and how it is written.
const basicRow=x=>{
 const text=`<span lang="${h(C.locale)}">${h(x.text)}</span>`
 return C.basics.script===false?`<b>${text}</b> — ${h(x.meaning)}`:basicForeign(x.text)?`<b>${h(basicSyllables(x.text,x.say))}</b> — ${h(x.meaning)}<small>${text}</small>`:`<b>${text}</b> — ${h(x.meaning)}<small>${h(x.say)}</small>`
}
function basicResult(){
 const b=C.basics,last=b.last,said=last.ids.length-last.missed.length,ready=basicReady()
 const title=ready?t('Готовы начать A1','Ready to start A1'):last.kind==='check'?t('Проверка: ','Check: ')+said+t(' из ',' of ')+last.ids.length:t('Готово на сегодня','Done for today')
 const text=ready?t('Вы сами говорите больше 80% фраз. Они перейдут в словарь, а уроки продолжатся на уровне A1.','You can say more than 80% of the phrases yourself. They move to your vocabulary and the lessons go on at A1.'):
  b.n>=basicTotal?t('Осталось закрепить фразы, которые пока не получаются. Для перехода на A1 нужно говорить самому 80%.','Some phrases still need practice. To move on to A1 you should be able to say 80% yourself.'):
  last.kind==='check'?said>=last.ids.length*.7?t('Этап пройден. Можно двигаться дальше.','You have passed this stage and can move on.'):t('Эти фразы ещё вернутся в следующих сессиях.','These phrases will come back in the next sessions.'):
  t('Следующая сессия лучше всего завтра: после ночи фразы запоминаются крепче.','The next session is best tomorrow. Phrases settle overnight.')
 const words=last.ids.map(id=>{const x=basicItem(id);return `<div class="row item">${iconBtn('basics-word:'+id,'Volume2',t('Послушать','Listen'))}<div class="fill">${basicRow(x)}</div>${last.missed.includes(id)?`<small>${t('Вернётся завтра','Back tomorrow')}</small>`:I('Check',18)}</div>`}).join('')
 const buttons=`<div class="row wrap actions">${ready?B('basics-end',t('Начать A1','Start A1'),'ArrowRight','primary'):B('home',t('На главную','Home'),'ArrowLeft','primary')}
 ${B('basics-talk',t('Поговорить с преподавателем','Talk with your tutor')+liveTag(),'MessageCircle','outline')}${B(readyLive()?'basics-live':'basics-start',t('Ещё одна сессия','Another session')+liveTag(),'Play','smallbtn')}</div>`
 const top=`<h1>${title}</h1><p>${text}</p><small>${last.minutes}${t(' мин',' min')}</small>${buttons}`
 return bookView()?spread(pageBody(`<div class="stack">${top}</div>`),pageBody(words),'basics'):`<div class="spread"><h1>${t('С нуля','From zero')}</h1></div><section class="card stack basicEnd">${top.replace('h1>','h2>').replace('/h1>','/h2>')}<div>${words}</div></section>`
}

const basicWith=()=>({'Сэм':'Сэмом','Мия':'Мией'}[liveName()]||liveName())
// The card on the home page and the list of topics in the course.
function basicsCard(){
 const b=C.basics,plan=basicPlan(),run=b.run,number=(run||plan).number,at=basicStage(number)
 const lost=basicMissing(),waits=!run&&plan.fresh.some(id=>!basicSet(id.split('-')[0]))
 const text=basicMaking?t('Составляю фразы: ','Writing phrases: ')+basicTopic(basicMaking):waits?t('Для этих тем ещё нет фраз. Их составит ИИ.','These topics have no phrases yet. AI will write them.'):
  basicReady()?t('Вы сами говорите больше 80% фраз.','You can say more than 80% of the phrases yourself.'):
  (run||plan).kind==='check'?t('Короткая проверка этапа вслух','A short spoken check of this stage'):
  (run||plan).kind==='review'?t('Только повторение, без новых фраз','Review only, no new phrases'):t('3 новые фразы, на повторение: ','3 new phrases, to review: ')+(run||plan).old.length
 const main=waits?B('basics-make',t('Составить фразы','Write the phrases'),'Sparkles','primary',basicMaking?'disabled':''):
  basicReady()&&!run?B('basics-end',t('Начать A1','Start A1'),'ArrowRight','primary'):readyLive()?B('basics-live',(run?t('Продолжить с ','Resume with '):t('Начать с ','Start with '))+h(basicWith())+' · Live','Mic','primary',`title="GPT-Live · ${livePrice()}"`)+B('basics-start',t('Без Live, бесплатно','Without Live, free'),'Play','outline'):
  B('basics-start',run?t('Продолжить сессию','Resume session'):t('Начать сессию','Start session'),'Play','primary')
 return `<section class="hero"><div class="copy"><div class="row meta"><span>${t('Сессия ','Session ')+number+t(' из ',' of ')+basicTotal}</span><span>~15 ${t('мин','min')}</span></div>
 <h2>${t(basicStages[at][1],basicStages[at][2])}</h2><p>${text}</p></div>${samButton()}
 <ol class="stageTiles basicTiles">${basicStages.map(([last,ru,en],n)=>{const from=n?basicStages[n-1][0]:0,done=Math.max(0,Math.min(b.n,last)-from);return `<li ${n===at?'class="on"':''}><span class="step${done===last-from?' passed':''}">${done===last-from?I('Check',14):n+1}</span><b>${t(ru,en)}</b><small>${done} / ${last-from}</small></li>`}).join('')}</ol>
 <div class="row wrap actions">${main}${!waits&&lost.length?B('basics-make',t('Составить остальные темы','Write the other topics'),'Sparkles','outline',basicMaking?'disabled':''):''}${bookView()?'':B('course',t('Темы и фразы','Topics and phrases'),'BookOpen','outline')}</div>${basicFault?`<p class="note">${h(basicFault)}</p>`:''}</section>`
}
function basicsBoard(){
 const b=C.basics,steps=basicSteps(),words=Object.values(b.words),count=n=>words.filter(w=>w.step>=n).length
 return `<section class="card basicsBoard"><div class="spread wrap"><h2>${t('С нуля: 120 фраз','From zero: 120 phrases')}</h2><div class="row wrap tight">${B('basics-topics',t('Выбрать темы','Choose topics'),'SlidersHorizontal','smallbtn')}${basicOld().length?B('basics-renew',t('Обновить фразы','Renew phrases'),'RefreshCw','smallbtn',`title="${t('Добавить разбор по частям и подсказки','Add the parts and hints')}"${basicMaking?' disabled':''}`):''}${B('basics-leave',t('Перейти на A1','Move to A1'),'ArrowRight','smallbtn')}</div></div>
 <div class="basicCounts">${[1,2,3,4].map(n=>`<div><b>${count(n)}</b><small>${steps[n]}</small></div>`).join('')}</div>
 ${b.topics.map((key,n)=>{
  const set=basicSet(key)||[],met=set.map((x,i)=>[x,b.words[key+'-'+(i+1)],key+'-'+(i+1)]),begun=met.filter(x=>x[1]).length,said=met.filter(x=>x[1]?.step>=4).length
  return `<details class="module"><summary><span class="tile ${begun&&said<basicSize(key)?'current':''}">${said===basicSize(key)?I('Check'):n+1}</span><span class="fill">${basicTopic(key)}</span><small>${set.length?said+' / '+basicSize(key):t('нет фраз','no phrases')}</small>${I('ChevronDown',18)}</summary>
  <div class="moduleBody">${met.map(([x,w,id])=>w?`<div class="row item">${iconBtn('basics-word:'+id,'Volume2',t('Послушать','Listen'))}<div class="fill">${basicRow(x)}</div><small>${steps[w.step]}</small></div>`:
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
 <small>${t('Приветствия, рассказ о себе и просьбы о помощи входят всегда. Для английского и французского первые шесть тем готовы, для корейского готовы первые 24 фразы. Остальное составит ИИ.','Greetings, talking about yourself and asking for help are always included. For English and French the first six topics are ready, for Korean the first 24 phrases. AI writes the rest.')}</small>`,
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
// Topics written before the parts and hints existed, as long as nobody has begun them.
const basicOld=(b=C.basics)=>b.topics.filter(key=>b.sets[key]&&!b.sets[key].some(x=>x.parts)&&!Object.keys(b.words).some(id=>id.startsWith(key+'-'))&&!(['English','French'].includes(C.language)&&[...basicFixed,...basicUsual].includes(key)))
async function makeBasics(renew=false){
 const missing=renew?basicOld():basicMissing()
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
   return makeBasics(renew)
  }
  await save();close();writeBasics(C,missing,d.writer,renew)
 })
 if(!web)watchWriter(list)
}
async function writeBasics(c,topics,writer,renew=false){
 basicFault=''
 const show=()=>{if(C===c&&['home','course'].includes(screen)&&!dialog.open)draw()}
 try{
  for(const topic of topics){
   if(c.basics.sets[topic]&&!renew||!c.basics.topics.includes(topic)||Object.keys(c.basics.words).some(id=>id.startsWith(topic+'-')))continue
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
// A session led by GPT-Live. It hears the learner, so it can correct sounds. The app notes which phrases were said.
async function coachBasics(){
 const b=C.basics,run=b.run,pack=id=>{const x=basicItem(id);return {id,text:x.text,meaning:x.meaning,say:x.say,tip:x.tip||'',cue:x.cue,cueMeaning:x.cueMeaning,parts:x.parts||[]}}
 const coach={number:run.number,kind:run.kind,fresh:run.fresh.map(pack),old:run.old.slice(0,8).map(pack)},first=[...coach.fresh,...coach.old][0]
 let l=C.lessons.find(l=>l.coach&&!l.done)
 if(!l){
  l=lesson({title:'',goal:'First spoken phrases, led by the tutor',words:[],homework:'',tasks:[{ask:first.text,ru:first.meaning,audio:'',hint:''}]},'free')
  l.zeroStart=true;C.lessons.push(l)
 }
 if(l.coach?.number!==run.number||!l.chat.length)l.coachFrom=l.chat.length
 Object.assign(l,{coach,title:t('С нуля · сессия ','From zero · session ')+run.number,question:first.text})
 await start(l,true)
}
// 2: repeated after the tutor, 4: said without hearing it just before.
function coachMarks(l=L){
 const marks={},items=[...l.coach.fresh,...l.coach.old],plain=x=>plainAnswer(x,C.locale).replace(/\s/g,'')
 let model=''
 for(const line of l.chat.slice(l.coachFrom||0)){
  if(line.role==='teacher')model=line.text
  if(line.role!=='me')continue
  for(const x of items)if(basicIn({...basicItem(x.id),...x},line.text))marks[x.id]=Math.max(marks[x.id]||0,plain(model).includes(plain(x.text))?2:4)
 }
 return marks
}
function coachBoard(l){
 const marks=coachMarks(l),row=x=>`<div class="row item"><div class="fill">${basicRow(x)}</div>${marks[x.id]?I('Check',18):''}</div>`
 return `${l.coach.fresh.length?`<h3>${t('Новые фразы','New phrases')}</h3>${l.coach.fresh.map(row).join('')}`:''}${l.coach.old.length?`<h3>${t('Повторение','Review')}</h3>${l.coach.old.map(row).join('')}`:''}`
}
function paintCoach(){const board=$('#coachBoard');if(board&&L?.coach)board.innerHTML=coachBoard(L)}
async function endCoach(){
 const l=L,b=C.basics,run=b?.run,marks=coachMarks(l),ids=Object.keys(marks)
 stopVoice();stopSound()
 if(!run||!ids.length){
  await go('home')
  return run&&notice(t('Сэм пока не услышал фраз целиком. Сессия осталась открытой, её можно продолжить.','No complete phrase was heard yet. The session stays open and you can go on.'))
 }
 for(const id of ids)markBasic(id,marks[id],true)
 // Unfinished sessions do not count, the phrases that were not reached come next time.
 if(run.fresh.some(id=>!marks[id]))run.extra=true
 run.steps=ids.map(id=>({id}));run.seconds=l.seconds
 finishSession()
 Object.assign(l,{done:true,finished:dateKey()})
 await go('basics')
}
async function handleBasics(kind,value){
 const step=basicStep(),item=step&&basicItem(step.id),b=C.basics
 if(kind==='basics')return basicsSetup()
 if(!b)return
 if(kind==='basics-word')return basicSay(basicItem(value).text)
 if(kind==='basics-start')return startBasics()
 if(kind==='basics-live')return startBasics(readyLive())
 if(kind==='basics-topics')return basicsSetup(true)
 if(kind==='basics-make')return makeBasics()
 if(kind==='basics-talk')return talkBasics()
 if(kind==='basics-leave')return leaveBasics()
 if(kind==='basics-end')return endBasics()
 if(kind==='basics-renew')return makeBasics(true)
 if(kind==='basics-script'){b.script=b.script===false;draw();return save()}
 if(!step)return
 if(kind==='basics-quiet'){b.quiet=!b.quiet;pauseBasics();leadStep('again');return save()}
 if(kind==='basics-pause')return pauseBasics()
 // The end of the learner's turn.
 if(kind==='basics-speak'){
  if(voice?.rec)return voice.rec.stop()
  return voice?.finishAudio?.()
 }
 if(kind==='basics-miss')return nextBasic(false)
 if(kind==='basics-next')return nextBasic(basicNow.pick===undefined||basicNow.pick===item[step.k==='ear'?'meaning':'text'])
 const mode={'basics-go':'again','basics-cue':'again','basics-play':'again','basics-slow':'slow','basics-hint':'hint','basics-part':'part'}[kind]
 if(mode){
  basicFlow=null;stopVoice();stopSound()
  basicNow.note='';basicNow.silent=0
  if(mode==='part')basicNow.wanted=Number(value)
  return leadStep(basicNow.line||mode!=='again'?mode:'')
 }
 if(kind==='basics-show'){
  basicFlow=null;Object.assign(basicNow,{open:true,phase:'self'});draw();return basicSay(item.text)
 }
 if(kind==='basics-pick'&&basicNow.pick===undefined){
  const list=basicChoices(step,item),right=item[step.k==='ear'?'meaning':'text'],now=basicNow
  basicFlow=null;stopSound()
  Object.assign(now,{pick:list[value],open:true,phase:'',line:list[value]===right?praise():inBase('Не совсем. Правильный ответ отмечен, послушайте.','Not quite. The right answer is marked, listen.')})
  draw()
  await utter(now.line,lineLocale())
  if(basicNow!==now||screen!=='basics')return
  await basicSay(item.text)
  if(now.pick===right&&basicNow===now&&screen==='basics'&&!dialog.open)return nextBasic(true)
 }
}
