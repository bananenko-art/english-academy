'use strict'
// Short lessons between the numbered ones. Listening and conversation use the steps of a full lesson, but only a few of them (l.route).
// A dictation and the preparation for it are drills: four steps of their own, played and checked here without any AI.
const practiceForms={
 listening:['Headphones','Слушание','Listening'],talk:['MessagesSquare','Разговор','Conversation'],
 prep:['Layers3','Подготовка к диктанту','Preparation'],dictation:['PencilLine','Диктант','Dictation']}
const drillSteps={
 prep:[['meet','Знакомство','Meet'],['choose','Значение','Meaning'],['build','Написание','Spelling'],['recall','Проба','Try out']],
 dictation:[['hear','Разогрев','Warm-up'],['write','На слух','By ear'],['recall','По смыслу','By meaning'],['phrase','Фразы','Sentences']]}
const isPractice=l=>l?.kind==='practice'
const isDrill=l=>isPractice(l)&&!!drillSteps[l.form]
const formName=l=>t(...practiceForms[l.form].slice(1))
const lessonIcon=l=>isPractice(l)?practiceForms[l.form][0]:'MessagesSquare'
// The steps of a lesson in order, by their numbers in l.tasks.
const route=l=>l.route||l.tasks.map((_,i)=>i)
const nextStage=l=>route(l)[route(l).indexOf(l.index)+1]
const previousStage=l=>route(l)[route(l).indexOf(l.index)-1]
const stageName=(l,i)=>isDrill(l)?t(...drillSteps[l.form][i].slice(1)):l.form==='listening'&&i===3?t('Пересказ','Retelling'):stages()[i]
// The short lessons of a course stand behind the lesson they follow.
const shortOf=(x,l)=>l?x?.short.filter(p=>p.after===l.id)||[]:[]
const withShort=(x,lessons=x.lessons)=>lessons.flatMap(l=>[l,...shortOf(x,l)])
// Skipping a short lesson means going on with the next one.
const afterShort=l=>{const own=courses().find(x=>x.short.includes(l)),at=own?own.lessons.findIndex(x=>x.id===l.after):-1;return at<0?null:own.lessons.slice(at+1).find(x=>!x.done)}
function placeShort(l){
 const behind=C.lessons.findLastIndex(x=>l.after&&[x.id,x.after].includes(l.after))
 C.lessons.splice(behind<0?C.lessons.length:behind+1,0,l)
}
// Where a short lesson made on request belongs: behind the last lesson the learner has worked in.
const shortSpot=()=>{const own=openCourse()?.lessons||[];return (own.findLast(l=>l.started||l.done)||own[0])?.id||''}

// Words for a dictation. The ones that went wrong come first.
const termText=w=>w.term.replace(/\s*[([][^()[\]]*[)\]]/g,'').replace(/\s+(?:m|f|n|pl|sg)\.?$/,'').trim()
const dictatable=w=>w.example&&termText(w)&&!/…|\.{3}|\/|_{2,}/.test(w.term)&&termText(w).length<60
const wordLessons=()=>C.lessons.filter(l=>(['course','extra'].includes(l.kind)||l.form==='prep')&&l.words?.some(dictatable))
const dictationSize=18
function dictationWords(source){
 const found=new Map()
 for(const l of wordLessons().filter(l=>source.includes(l.id)).reverse()){
  const recall=l.activityWork?.['0']?.lexical||{},wrong=new Set((l.tasks[0].lexical||[]).filter(q=>recall[q.id]?.shown||recall[q.id]?.ok===false).map(q=>q.termId))
  for(const w of l.words.filter(dictatable)){
   const key=termText(w).toLowerCase(),saved=C.words.find(x=>x.term.toLowerCase()===w.term.toLowerCase())
   if(!found.has(key))found.set(key,{w,weight:(wrong.has(w.id)?2:0)+(saved&&!saved.hits&&saved.due<=num()?1:0)})
  }
 }
 return [...found.values()].sort((a,b)=>b.weight-a.weight).slice(0,dictationSize).map(({w},n)=>({id:'w'+(n+1),term:w.term,meaning:w.meaning,example:w.example,
  translation:w.translation||'',variants:w.variants||[]}))
}
async function addDictation(choice){
 const open=openCourse(),done=l=>l.done||l.started,own=wordLessons().filter(done),here=own.filter(l=>open?.lessons.includes(l))
 const one=choice!=='auto'&&C.lessons.find(l=>l.id===choice)
 const from=one?[one]:(here.length?here:own).slice(-12)
 if(dictationWords(from.map(l=>l.id)).length<4)return notice(t('Слов пока мало. Сначала пройдите урок или выберите свою тему.','Not enough words yet. Do a lesson first or choose your own topic.'))
 const l=lesson({form:'dictation',title:inBase('Диктант','Dictation')+(one?' · '+one.title:''),goal:'Написать слова на слух, по смыслу и в целых фразах',
  goalEN:'Write the words from hearing, from meaning and in whole sentences',level:C.level,homework:'',words:[],source:from.map(l=>l.id),
  after:one?.kind==='course'?one.id:shortSpot(),tasks:drillSteps.dictation.map(x=>({ask:x[2],ru:'',hint:'',audio:''}))},'practice')
 placeShort(l)
 close()
 await start(l)
}

// One item at a time from a queue. A wrong one comes back a few items later until it was right twice, but no more than three times.
const drillKind=(l,i=l.index)=>drillSteps[l.form][i][0]
// The parts of a word in a mixed order that is never the right one already.
const tiles=(l,n)=>{const own=pieces(l.words[n]),list=mixed(l.id+'b'+n,own.map((x,i)=>x+'\u0000'+i)).map(x=>x.split('\u0000')[0]);return list.join('\u0000')===own.join('\u0000')?[...list.slice(1),list[0]]:list}
const pieces=w=>{const text=termText(w),words=text.split(/\s+/);return words.length>1?words:[...new Intl.Segmenter(C.locale,{granularity:'grapheme'}).segment(text)].map(x=>x.segment)}
const typed=kind=>['write','recall','phrase'].includes(kind)
function drillRun(l){
 const all=l.run??={},key=String(l.index)
 if(all[key])return all[key]
 const kind=drillKind(l)
 let list=l.words.map((_,n)=>n)
 if(kind!=='meet')list=mixed(l.id+key,list.map(String)).map(Number)
 if(kind==='hear')list=list.slice(0,8)
 if(kind==='build')list=list.filter(n=>pieces(l.words[n]).length>1&&pieces(l.words[n]).length<19)
 if(kind==='phrase')list=list.filter(n=>l.words[n].example.length<110).sort((a,b)=>(l.missed||[]).includes(b)-(l.missed||[]).includes(a)).slice(0,6)
 return all[key]={queue:list.map(n=>({n,need:1,wrong:0})),total:list.length}
}
// The place of the word in its example: [before, the word as it stands there, after].
function gapIn(w){
 const bare=termText(w).replace(/^(?:to|the|an?|les?|la|une?|des|der|die|das|eine?|el|l[ao]s|un[ao]?|il|lo|gli|i)\s+|^l['’]\s*/i,'')
 for(const form of [termText(w),...(w.variants||[]),bare].filter(Boolean).sort((a,b)=>b.length-a.length)){
  const found=new RegExp(`(?<![\\p{sc=Latn}\\p{sc=Cyrl}\\p{sc=Grek}\\p{M}])${form.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/['’]/g,"['’]")}(?![\\p{sc=Latn}\\p{sc=Cyrl}\\p{sc=Grek}\\p{M}])`,'iu').exec(w.example)
  if(found)return [w.example.slice(0,found.index),found[0],w.example.slice(found.index+found[0].length)]
 }
 return null
}
const drillAnswers=(w,kind)=>kind==='phrase'?[w.example]:kind==='recall'?[...new Set([gapIn(w)?.[1],termText(w)].filter(Boolean))]:[termText(w)]
const drillOptions=(l,n)=>{const own=l.words[n].meaning,others=mixed(l.id+'o'+n,[...new Set(l.words.map(w=>w.meaning))].filter(x=>x!==own)).slice(0,3);return mixed(l.id+'p'+n,[own,...others])}
const canSay=()=>voicesFor(C.locale).length>0
const drillText=(w,kind)=>kind==='phrase'?w.example:termText(w)
let drillHeard=''
// After every repaint: a new item is read out once and gets the keyboard.
function drillReady(){
 const l=L
 if(screen!=='lesson'||!isDrill(l)||l.done||paused||l.now)return
 const q=drillRun(l).queue[0],kind=drillKind(l),key=[l.id,l.index,drillRun(l).queue.length,q?.n,q?.wrong,q?.need].join()
 if(!q||drillHeard===key)return
 drillHeard=key
 if(kind!=='recall'&&kind!=='build'&&canSay())sayWord(drillText(l.words[q.n],kind))
 $('#drillInput')?.focus()
}
function drillItem(l){
 const run=drillRun(l),q=run.queue[0]
 if(!q)return `<div class="card stack flash drillCard"><h2>${t('Этот этап пройден','This step is done')}</h2><p>${t('Продолжайте со следующего.','Go on with the next one.')}</p></div>`
 const kind=drillKind(l),w=l.words[q.n],now=l.now,locale=h(C.locale),text=now?.text||'',silent=!canSay()
 const listen=B('drill-say',t('Прослушать','Listen'),'Volume2',now?'white':'primary')+B('drill-slow',t('Медленнее','Slower'),'Turtle','white')
 const word=`<div class="word" lang="${locale}">${h(termText(w))}</div>`
 const byEar=silent?`<h2>${h(kind==='phrase'?w.translation:w.meaning)}</h2><small>${t('На этом компьютере нет голоса для этого языка, поэтому показано значение.','There is no voice for this language on this computer, so you see the meaning.')}</small>`:`<div class="row wrap drillSound">${listen}</div>`
 const gap=kind==='recall'&&gapIn(w)
 const question={
  meet:()=>`${word}<div class="row wrap drillSound">${listen}</div><h2>${h(w.meaning)}</h2><p lang="${locale}">${h(w.example)}</p><small>${h(w.translation)}</small>`,
  choose:()=>`<p>${t('Что это значит?','What does it mean?')}</p>${word}<div class="row wrap drillSound">${listen}</div>`,
  hear:()=>`<p>${t('Послушайте и выберите значение','Listen and choose the meaning')}</p>${silent?word:byEar}`,
  build:()=>`<p>${t('Соберите слово','Put it together')}</p><h2>${h(w.meaning)}</h2>`,
  write:()=>`<p>${t('Послушайте и напишите','Listen and write')}</p>${byEar}`,
  phrase:()=>`<p>${t('Напишите всю фразу','Write the whole sentence')}</p>${byEar}`,
  recall:()=>`<p>${t('Напишите это на языке курса','Write it in the language you learn')}</p><h2>${h(w.meaning)}</h2>${gap?`<p lang="${locale}">${h(gap[0])}___${h(gap[2])}</p>`:''}`}[kind]()
 let control=''
 if(['choose','hear'].includes(kind))control=`<div class="answerControls drillOptions">${drillOptions(l,q.n).map((x,n)=>B('drill-pick:'+n,h(x),now?x===w.meaning?'Check':x===text?'X':'':'',now?x===w.meaning?'right':x===text?'wrong':'':'white',now?'disabled':'')).join('')}</div>`
 if(kind==='build'){
  const parts=tiles(l,q.n),used=l.built||[]
  const join=pieces(w).length>1&&/\s/.test(termText(w))?' ':''
  control=`<div class="word" lang="${locale}">${h(now?termText(w):used.map(n=>parts[n]).join(join))||'…'}</div>${now?'':`<div class="tokens">${parts.map((x,n)=>B('drill-token:'+n,h(x),'','white',used.includes(n)?'disabled':'')).join('')}${B('drill-reset',t('Сбросить','Reset'),'RotateCcw','smallbtn',used.length?'':'disabled')}</div>`}`
 }
 if(typed(kind)&&!now)control=`<input id="drillInput" lang="${locale}" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="300" aria-label="${t('Ваш ответ','Your answer')}" placeholder="${t('Ваш вариант','Your answer')}" value="${h(l.typing)}">
  ${l.hintShown?`<small>${h(kind==='phrase'?w.translation||w.meaning:w.meaning)}</small>`:''}
  <div class="grid2">${kind==='recall'||silent?B('drill-show',t('Показать ответ','Show answer'),'Lightbulb','white'):l.hintShown?B('drill-show',t('Показать ответ','Show answer'),'Lightbulb','white'):B('drill-hint',t('Подсказка: значение','Hint: the meaning'),'Lightbulb','white')}${B('drill-check',t('Проверить','Check'),'Check','primary')}</div>`
 const right=drillAnswers(w,kind)[0]
 const verdict=now?`<strong role="status" class="${now.ok?'green':'warn'}">${now.ok?inBase('Верно!','Correct!'):text?inBase('Верный ответ','The right answer'):inBase('Запомните','Remember')}</strong>
  ${typed(kind)?`<h2 lang="${locale}">${now.ok||!text?h(right):markedText(text,right,C.locale)}</h2>`:''}${!now.ok&&text&&(typed(kind)||kind==='build')?`<small>${t('Вы написали','You wrote')} · <span lang="${locale}">${h(text)}</span></small>`:''}${now.note?`<div class="checkNote">${h(now.note)}</div>`:''}
  ${typed(kind)||kind==='hear'?`<small>${kind==='phrase'?h(w.translation):`<span lang="${locale}">${h(termText(w))}</span> — ${h(w.meaning)}`}</small>`:''}
  ${!now.ok&&q.wrong<2?`<small>${t('Вернётся через несколько слов.','It comes back in a few items.')}</small>`:''}`:''
 return `<div class="card stack flash drillCard"><small>${t('Осталось','Remaining')} · ${run.queue.length}</small>
 ${question}${control}${verdict}${now||kind==='meet'?B('drill-next',t('Дальше','Next')+I('ArrowRight'),'','primary','data-next'):''}</div>`
}
const drillAbout=l=>l.form==='prep'?
 t('Познакомьтесь со словами, научитесь их узнавать и писать. Потом пройдите диктант, лучше на следующий день: так слова запоминаются надёжнее.','Meet the words, learn to recognise and to write them. Then do the dictation, best on the next day: that makes the words stay.'):
 t('Слова звучат, вы пишете. Ошибка возвращается через несколько слов, а в конце трудные слова уходят в карточки. Пропущенные знаки над буквами и апострофы ошибкой не считаются.','You hear the words and write them. A mistake comes back a few items later, and difficult words go to your flashcards at the end. Missing accents and apostrophes are not mistakes.')
function drillPage(l){
 const run=drillRun(l),head=`<div class="spread stageTitle"><h1>${stageName(l,l.index)}</h1></div>`
 const meter=`<div class="meter"><i style="width:${100*Math.max(0,run.total-run.queue.length)/(run.total||1)}%"></i></div>`
 const body=paused?pausedNote():drillItem(l)
 const about=`<p>${drillAbout(l)}</p><p><b>${t('Слов в занятии','Words in this lesson')} · ${l.words.length}</b></p>${meter}${l.form==='prep'?lessonWords(l):''}`
 if(bookView())return spread(pageBody(head+about),`${pageBody(body)}${paused?'':stageActions(l)}`,'lesson')
 return `<div class="lessonPage"><section class="work">${head}${body}${paused?'':stageActions(l)}</section><aside class="help" data-scroll="help"><section class="helpTools">${about}</section></aside></div>`
}
function drillResult(l){
 const missed=(l.missed||[]).map(n=>l.words[n]).filter(Boolean),prep=l.form==='prep'
 const follow=prep&&C.lessons.find(x=>x.form==='dictation'&&x.after===l.after&&!x.done&&x.words[0]?.term===l.words[0]?.term)
 const summary=`<span class="green">${t('Занятие завершено','Lesson complete')}</span><h1>${h(l.title)}</h1>
 ${prep?`<p>${t('Слова уже в вашем словаре. Диктант открыт, но на следующий день он полезнее.','The words are in your vocabulary now. The dictation is open, but it helps more on the next day.')}</p>`:
  `<p><b>${drillScore(l)}</b></p>${missed.length?`<p>${t('Остальные слова вернутся в карточках.','The other words will come back in your flashcards.')}</p>`:''}`}
 <div class="row wrap">${B('home',t('На главную','Home'),'ArrowLeft','primary')}${follow?B('start:'+follow.id,t('Начать диктант сейчас','Start the dictation now'),'PencilLine','white'):''}${prep?'':B('drill-again',t('Пройти ещё раз','Do it again'),'RotateCcw','white')}</div>`
 const words=(prep?l.words:missed).map(w=>`<div class="row item">${iconBtn('drill-word:'+l.words.indexOf(w),'Volume2',t('Прослушать','Listen'))}<div class="fill"><b lang="${h(C.locale)}">${h(termText(w))}</b> — ${h(w.meaning)}<p lang="${h(C.locale)}">${h(w.example)}</p></div></div>`).join('')
 const list=words?`<h2>${prep?t('Слова','Words'):t('Повторить','To repeat')}</h2>${words}`:''
 return bookView()?spread(pageBody(`<div class="stack">${summary}</div>`),pageBody(list)):`<div class="card stack lessonResult">${summary}${list}</div>`
}
const drillScore=l=>{
 const all=(l.tested||[]).length,good=all-(l.missed||[]).length
 return all?t(`Без ошибок: ${good} из ${all}`,`Without a mistake: ${good} of ${all}`):t('Слова не проверялись.','No words were checked.')
}
function endDrill(){
 const l=L
 stopSound()
 if(l.form==='dictation'){
  // Only what was written counts. Words that were due are repeated by this, as in the flashcards.
  for(const n of l.tested||[]){
   const w=l.words[n],wrong=(l.missed||[]).includes(n)
   wordsAdd({term:w.term,meaning:w.meaning,example:w.example})
   const saved=C.words.find(x=>x.term.toLowerCase()===w.term.toLowerCase())
   if(saved&&(wrong||saved.due<=num()))rateWord(saved,!wrong)
  }
  log('note',dateKey()+' · '+drillScore(l))
 }
 Object.assign(l,{done:true,finished:dateKey()})
 forgetItem(l)
 paused=true
}
const forgetItem=l=>{for(const key of ['now','built','hintShown','typing'])delete l[key]}
// The learner sees the verdict first and goes on with Next.
function judge(ok,text='',note=''){
 const l=L,run=drillRun(l),q=run.queue[0],kind=drillKind(l)
 l.now={text,ok,note}
 delete l.typing
 if(l.form==='dictation'&&['write','recall'].includes(kind)&&!(l.tested??=[]).includes(q.n))l.tested.push(q.n)
 if(!ok){
  q.wrong++
  if(l.form==='dictation'&&['write','recall'].includes(kind)&&!(l.missed??=[]).includes(q.n))l.missed.push(q.n)
 }
}
async function drillNext(){
 const l=L,run=drillRun(l),q=run.queue.shift(),kind=drillKind(l)
 if(l.now){
  q.need=l.now.ok?q.need-1:typed(kind)&&kind!=='phrase'?2:1
  if(q.need>0&&q.wrong<3)run.queue.splice(Math.min(4,run.queue.length),0,q)
 }
 forgetItem(l)
 if(!run.queue.length){
  run.done=true
  while(nextStage(l)!=null){moveToStage(nextStage(l));if(drillRun(l).queue.length)break}
  if(!drillRun(l).queue.length)endDrill()
  scrollTo(0,0)
 }
 draw();await save()
}
async function drillAction(k,v){
 const l=L
 if(k==='drill-remove'){
  if(!isPractice(l)||!confirm(t('Убрать это занятие из курса? Ваши ответы в нём удалятся, слова останутся в словаре.','Remove this lesson from the course? Your answers in it are deleted, the words stay in your vocabulary.')))return
  close();leave();C.lessons=C.lessons.filter(x=>x!==l);clearDraft(l)
  await save();return go('home')
 }
 if(!isDrill(l))return
 if(k==='drill-word')return sayWord(termText(l.words[+v]))
 if(k==='drill-again'){Object.assign(l,{done:false,index:0,run:{},missed:[],tested:[],stageWork:{},question:l.tasks[0].ask});forgetItem(l);paused=false;drillHeard='';await save();draw();return}
 if(l.done||paused)return
 const q=drillRun(l).queue[0],kind=drillKind(l),w=q&&l.words[q.n]
 if(!q)return
 if(k==='drill-say'||k==='drill-slow')return sayWord(drillText(w,kind),k==='drill-slow'?.55:.85)
 if(k==='drill-next')return l.now||kind==='meet'?drillNext():undefined
 if(l.now)return
 const typing=$('#drillInput')?.value||''
 if(k==='drill-hint')l.hintShown=true
 else if(k==='drill-show')judge(false)
 else if(k==='drill-pick'){const text=drillOptions(l,q.n)[+v];judge(text===w.meaning,text)}
 else if(k==='drill-check'){
  if(!typing.trim())return $('#drillInput')?.focus()
  const r=checkAnswer({prompt:'',answers:drillAnswers(w,kind)},typing,l)
  judge(r.ok,typing.trim(),r.note)
 }else if(k==='drill-reset')l.built=[]
 else if(k==='drill-token'){
  const parts=tiles(l,q.n)
  l.built=[...l.built||[],+v]
  if(l.built.length===parts.length){
   const text=l.built.map(n=>parts[n]).join('\u0000')
   judge(text===pieces(w).join('\u0000'),text.replaceAll('\u0000',/\s/.test(termText(w))?' ':''))
  }
 }
 draw()
 if(k==='drill-hint')$('#drillInput')?.focus()
 else $('.drillCard [data-next]')?.focus()
 await save()
}
window.speechSynthesis?.addEventListener?.('voiceschanged',()=>{if(typeof C!=='undefined'&&L&&isDrill(L)&&screen==='lesson'&&!L.done)draw()})

// The dialog for one lesson: which kind, and for a dictation where the words come from.
const singleKinds=[['lesson','Обычный урок на свою тему','Full lesson on your topic'],['dictation','Диктант · 15 минут','Dictation · 15 minutes'],
 ['listening','Слушание · 30–40 минут','Listening · 30–40 minutes'],['talk','Разговор · 30–40 минут','Conversation · 30–40 minutes']]
const singleNames={listening:['Слушание','Listening'],talk:['Разговор','Conversation'],set:['Диктант на свою тему','Dictation on your topic']}
function singleFields(base){
 const lessons=base===C?wordLessons().slice(-40).reverse():[]
 return `<label>${t('Вид урока','Kind of lesson')}<select name="kind">${singleKinds.map(([key,ru,en])=>`<option value="${key}">${t(ru,en)}</option>`).join('')}</select><small id="kindNote"></small></label>
 <label id="wordsField" hidden>${t('Слова для диктанта','Words for the dictation')}<select name="words"><option value="auto">${t('Из пройденных уроков, сначала трудные','From the lessons you have done, difficult ones first')}</option>
 <option value="topic">${t('На свою тему: подготовка и диктант','On your own topic: preparation and dictation')}</option>
 ${lessons.length?`<optgroup label="${t('Слова одного урока','Words of one lesson')}">${lessons.map(l=>`<option value="${h(l.id)}">${h([lessonPlace(l),l.title].filter(Boolean).join(' · '))}</option>`).join('')}</optgroup>`:''}</select></label>`
}
function watchSingle(){
 const kind=dialog.querySelector('[name=kind]'),words=dialog.querySelector('[name=words]'),topic=dialog.querySelector('[name=topic]')
 if(!kind)return
 const show=()=>{
  const ready=kind.value==='dictation'&&words.value!=='topic',free=['listening','talk'].includes(kind.value)
  $('#wordsField').hidden=kind.value!=='dictation'
  topic.closest('label').hidden=ready
  topic.required=!ready&&!free
  $('#topicName').textContent=free?t('Тема истории, если хотите её выбрать','Topic of the story, if you want to choose it'):kind.value==='dictation'?t('Тема или сами слова','Topic, or the words themselves'):t('Тема','Topic')
  dialog.querySelectorAll('[data-ai]').forEach(x=>{x.hidden=ready||x.dataset.ai==='full'&&kind.value!=='lesson'})
  dialog.querySelector('[type=submit]').textContent=ready?t('Начать диктант','Start the dictation'):t('Подготовить','Prepare')
  $('#kindNote').textContent={lesson:t('Все шесть этапов. Сохранится отдельно от курса.','All six steps. It is kept apart from your course.'),
   dictation:ready?t('Готов сразу, ИИ не нужен. Встанет в курс после текущего урока.','Ready at once, no AI needed. It takes its place in the course after your current lesson.'):t('ИИ подберёт 15–20 слов. В курс добавятся два занятия: подготовка и диктант.','The AI chooses 15 to 20 words. Two lessons are added to your course: the preparation and the dictation.'),
   listening:t('История в трёх сериях на знакомых словах и пересказ. Ничего нового.','A story in three parts with words you know, then you retell it. Nothing new to learn.'),
   talk:t('Три сцены одной истории на знакомых словах. Ничего нового.','Three scenes of one story with words you know. Nothing new to learn.')}[kind.value]
 }
 kind.onchange=words.onchange=show;show()
}
