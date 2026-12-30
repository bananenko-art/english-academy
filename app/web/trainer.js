// The same scenario drives Live, typed practice and the saved transcript.
const trainers=()=>C.lessons.filter(l=>l.kind==='trainer')
const trainerPick=items=>items[Math.floor(Math.random()*items.length)]
const practiceThemes=['a missed train','a birthday surprise','a hiking trip','an unusual neighbour','a library event','a broken gadget','a lost suitcase','a film festival','a restaurant mix-up','a new hobby','a weekend market','a shared workspace','a city tour','a changed flight','a job interview','a sports club','a rescue pet','a family recipe','a late delivery','a concert ticket','a group project','a rented flat','an unexpected invitation','a travel photo']
// Ready-to-use English scenes also work with a Live key alone.
const localScenes=[
 ['The last train','Вы опоздали на поезд. Договоритесь с попутчиком, как добраться домой.',
  ['We just missed the last train. How should we get home?','Разделить такси','Найти ночной автобус'],
  ['What matters most to you tonight?','Сэкономить деньги','Поскорее попасть домой'],
  ['What should we do if that doesn’t work out?','Позвонить другу','Остаться до утра'],
  'miss a train|опоздать на поезд|split the fare|разделить плату за проезд|night bus|ночной автобус|backup plan|запасной план'],
 ['A surprise party','Вы с другом устраиваете сюрприз на день рождения. Договоритесь о деталях.',
  ['We’ve got a week until the birthday. Where shall we have the party?','Пикник в парке','Вечеринка дома'],
  ['How can we keep it a surprise?','Придумать повод для встречи','Попросить друзей хранить секрет'],
  ['What can you take care of?','Заказать торт','Собрать фотографии'],
  'keep a secret|хранить секрет|invite|пригласить|take care of|взять на себя|guest list|список гостей'],
 ['The wrong order','В кафе вам принесли чужой заказ. Объясните ситуацию официанту и найдите решение.',
  ['Hi! You look a little surprised. What’s wrong with your order?','Другое блюдо','Неверный размер порции'],
  ['What would you like us to do about it?','Заменить заказ','Вернуть деньги'],
  ['How much time do you have before you need to leave?','Объяснить, почему спешите','Согласиться немного подождать'],
  'side dish|гарнир|portion|порция|replace|заменить|refund|возврат денег'],
 ['A weekend outdoors','Выбираете с другом маршрут выходного дня. Согласуйте план и запасной вариант.',
  ['I’d love to spend Saturday outside. Where could we go?','Тропа у озера','Прогулка по холмам'],
  ['What should we bring along?','Еда и вода','Обувь и одежда'],
  ['What if it starts raining?','Укрыться в кафе','Перенести прогулку'],
  'trail|тропа|bring along|взять с собой|waterproof|непромокаемый|put off|отложить'],
 ['The missing suitcase','Ваш чемодан не приехал. Помогите сотруднику аэропорта найти его.',
  ['Welcome to lost luggage. What does your bag look like?','Цвет и размер','Необычная наклейка'],
  ['Is there anything inside that you need today?','Одежда для встречи','Зарядное устройство'],
  ['How would you like to get your bag back?','Доставка в гостиницу','Забрать в аэропорту'],
  'luggage tag|багажная бирка|zip|молния|charger|зарядное устройство|pick up|забрать'],
 ['Movie night','Выбираете фильм для компании. Договоритесь с другом о жанре и времени.',
  ['We’re picking a film for tonight. What are you in the mood for?','Лёгкая комедия','Напряжённый детектив'],
  ['What makes a movie worth watching for you?','Неожиданная концовка','Хорошая актёрская игра'],
  ['How can we fit everyone’s schedule?','Начать попозже','Выбрать короткий фильм'],
  'plot twist|поворот сюжета|cast|актёрский состав|in the mood for|быть в настроении для|showtime|время сеанса']
]
function localTrainer(){
 const recent=trainers().slice(-5).map(x=>x.title)
 const [title,goal,...rows]=trainerPick(localScenes.filter(row=>!recent.includes(row[0])))
 const terms=rows.pop().split('|')
 return {title,goal,tasks:rows.map(([ask,...ideas])=>({ask,ideas,audio:''})),
  words:[0,2,4,6].map(i=>({term:terms[i],meaning:terms[i+1]}))}
}
function randomVoice(){
 const choices=key=>trainerPick(Object.keys(voiceOptions[key]))
 return {accent:choices('accent'),persona:choices('persona'),pace:choices('pace')}
}
function trainerButton(){
 const active=trainers().filter(x=>!x.done).at(-1)
 return `<section class="card trainerLaunch"><div class="row">${I('MessagesSquare',22)}<h3>${t('Разговорный тренажёр','Conversation practice')}</h3></div>
 <p>${t('Случайная ситуация, три ответа и разбор ошибок.','A surprise scenario, three replies and feedback.')}</p>
 ${B('trainer-new',readyLive()?t('Начать диалог · Live','Start dialogue · Live'):t('Начать диалог','Start dialogue'),'Mic','primary wide')}
 ${active?B('trainer-open:'+active.id,t('Продолжить · ','Resume · ')+h(active.title),'Play','smallbtn wide'):''}</section>`
}
let trainerLoading=false
async function newTrainer(){
 if(busy||voice||trainerLoading||conflict)return
 if(!readyLive()&&!cfg())return planMode()?planSettings(true):connectPrompt()
 if(!voiceOptions)return notice(t('Обновите сервер English Academy.','Update the Academy server.'))
 const course=C,live=readyLive(),epoch=uiEpoch
 const name=$('#intro input')?.value.trim()
 if(name)renameLearner(name)
 trainerLoading=true
 const btn=$('main [data-do=trainer-new], [data-do=trainer-new]'),label=btn?.querySelector('.fill')||btn,before=label?.innerHTML
 if(btn){btn.disabled=true;label.textContent=t('Придумываю ситуацию…','Creating a scenario…')}
 try{
  let scene
  if(cfg()){
   try{scene=await ask('trainer_topic',{topic:trainerPick(practiceThemes)})}
   catch(err){
    if(!live||!C.locale.startsWith('en')||!['LIMIT','FORMAT','NETWORK','SIGNIN','INELIGIBLE'].includes(err.message))throw err
   }
  }
  if(course!==C||uiEpoch!==epoch||voice||conflict)return
  const recent=trainers().slice(-5).map(x=>x.title.toLowerCase())
  if(C.locale.startsWith('en')&&(!scene||recent.includes(scene.title.toLowerCase())))scene=localTrainer()
  if(!scene)throw Error('SIGNIN')
  if(L)leave()
  const l=lesson({...scene,level:C.level,homework:'',turns:0,when:lessonTime(),liveStyle:randomVoice()},'trainer')
  l.initialStyle={...l.liveStyle}
  C.lessons.push(l)
  enterLesson(l)
  if(live&&readyLive()&&!document.hidden)return beginLive()
  if(!live&&cfg())log('teacher',l.question,{speaker:liveName()})
  else paused=true
  await save();draw();scrollTo(0,0)
 }finally{
  trainerLoading=false
  if(btn?.isConnected){btn.disabled=false;label.innerHTML=before}
 }
}
const trainerCount=l=>t('Ответов','Replies')+' · '+l.turns+' / 3'
// The learner's last reply while the tutor has not taken it up. A nod takes nothing up.
function trainerPending(l){
 const last=l.chat.filter(m=>m.role==='me'||m.role==='teacher'&&!(m.live&&isNod(m.text))).at(-1)
 return last?.role==='me'?last.text:''
}
// Real words: neither a command to the app nor a sound of thinking.
const isAnswer=text=>!/^\s*(pause|stop|пауза|повтори|repeat|slower)[.!?]?\s*$/i.test(text)&&
 plainWords(text).some(word=>!/^(m+|h+m+|mhm|u+h+|u+m+|o+h+|a+h+|er+)$/.test(word))
function trainerAdvance(v,turns){
 const l=v.lesson
 l.turns=turns
 l.index=Math.min(2,turns)
 l.question=l.tasks[l.index].ask
 const board=$('.trainerBoard')
 if(board)board.outerHTML=trainerBoard(l)
}
// A transcript cannot tell where an answer ends. The tutor does: it asks the next question or closes the scene.
// Only the closing words end the call by themselves, never the counter.
function trainerHeard(v,line,delta){
 const l=v.lesson
 if(/practice complete[.!"”'’»]*\s*$/i.test(line.text)){v.trainerClosing=true;trainerAdvance(v,3);return}
 if(!/[?？؟]/.test(delta)||plainWords(line.text).length<3)return
 if(isAnswer(v.answer)&&l.turns<2)trainerAdvance(v,l.turns+1)
 v.answer=''
}
function trainerBoard(l){
 const task=l.tasks[l.index]
 return `<aside class="card trainerBoard">
 <div class="spread wrap"><span class="pill">${t('Ситуация','Scenario')}</span><b class="green">${trainerCount(l)}</b></div>
 <p class="trainerGoal">${h(l.goal)}</p>
 ${!l.done?`<b class="trainerCue">${h(l.chat.filter(m=>m.role==='teacher'&&!(m.live&&isNod(m.text))).at(-1)?.text||l.question)}</b>`:''}
 ${!l.done&&l.turns<3?`<h3>${t('Идеи для ответа','Ideas for your answer')}</h3>
 <div class="trainerIdeas">${task.ideas.map((x,i)=>`<div><b>${i+1}</b>${h(x)}</div>`).join('')}</div>
 <small>${t('Выберите идею или предложите свою. Составьте фразу сами.','Pick an idea or use your own. Build your own sentence.')}</small>`:''}
 <h3 class="mt">${t('Полезная лексика','Useful vocabulary')}</h3>
 ${l.words.map(w=>`<div class="trainerWord"><b>${h(w.term)}</b><span>${h(w.meaning)}</span></div>`).join('')}
 </aside>`
}
function trainerStyleLabel(l){
 return ['persona','accent','pace'].map(k=>voiceOptions[k][l.liveStyle[k]][S.ui]).join(' · ')
}
function trainerHistory(){
 const rows=trainers().reverse()
 if(!rows.length)return ''
 return `<section class="card"><h2>${t('Разговорный тренажёр','Conversation practice')}</h2>${rows.map(l=>
 `<div class="spread item"><div class="fill"><strong>${h(l.title)}</strong><small>${h(l.when)} · ${fmt(l.seconds)} · ${trainerCount(l)}</small><small>${h(trainerStyleLabel(l))}</small></div>
 ${B('trainer-open:'+l.id,l.done?t('Разбор','Review'):t('Продолжить','Resume'),'','smallbtn')}</div>`).join('')}</section>`
}
function trainerRoom(l){
 const answered=l.chat.some(m=>m.role==='me')
 const room=`<section class="card stack trainerLog"><div class="spread wrap"><span class="pill">${l.done?t('Диалог завершён','Complete'):paused?t('На паузе','Paused'):t('Разговорный тренажёр','Conversation practice')}</span>
 <small>${h(trainerStyleLabel(l))}</small></div>
 ${l.done?`<h3>${t('Разбор диалога','Feedback')}</h3><p>${h(l.summary||(!answered?t('Ответов пока нет.','No answers yet.'):busy?t('Проверяю ответы…','Reviewing…'):t('Разбор пока недоступен. Диалог сохранён.','Review unavailable. Conversation saved.')))}</p>
 ${(l.corrections||[]).map(e=>`<div class="note"><s>${h(e.original)}</s> → <b>${h(e.better)}</b><p>${h(e.why)}</p></div>`).join('')}
 ${!l.summary&&answered&&!busy?B('trainer-review',t('Получить разбор','Get feedback'),'Sparkles','outline'):''}`:''}
 ${l.chat.length?transcript(l):`<p>${h(l.question)}</p>`}
 ${!l.done&&!paused&&cfg()&&l.turns<3?`<textarea id="draft" rows="2" maxlength="6000" placeholder="${t('Ваш ответ своими словами','Answer in your own words')}"></textarea>
 ${B('trainer-send',t('Ответить','Reply'),'Send','primary')}`:''}
 <small id="wait" role="status"></small><div class="row wrap">
 ${l.done?B('trainer-new',readyLive()?t('Новый диалог · Live','New dialogue · Live'):t('Новый диалог','New dialogue'),'MessagesSquare','primary')+B('progress',t('Прогресс','Progress'),'ChartNoAxesCombined','white'):
 (readyLive()?B('trainer-live',t('Продолжить · Live','Resume · Live'),'Mic','primary'):'')+
 (paused&&cfg()?B('trainer-type',t('Ответить текстом','Type a reply'),'Send','outline'):'')+
 B('trainer-finish',t('Завершить диалог','End dialogue'),'Check','outline')}</div>
 ${!l.done&&!readyLive()?liveLink():''}
 </section>`
 return bookView()?spread(pageBody(trainerBoard(l)),pageBody(room)):`<div class="callLayout">${room}${trainerBoard(l)}</div>`
}
async function trainerText(){
 const l=L,answer=l.draft.trim()
 if(!answer||paused||voice||l.done||busy||l.turns>=3)return
 const reply=await ask('trainer_turn',{answer})
 if(l!==L)return
 log('me',answer);log('teacher',reply.text,{speaker:liveName()})
 l.turns++;l.index=Math.min(2,l.turns)
 l.question=reply.text;l.draft='';clearDraft(l)
 if(l.turns===3)return finishTrainer()
 await save();draw();$('#draft')?.focus()
}
async function trainerReview(){
 const l=L
 if(!l.done||l.summary||busy||!l.chat.some(m=>m.role==='me'))return
 if(!cfg())return connectPrompt()
 const promise=ask('trainer_review')
 draw()
 try{
  const result=await promise
  if(L!==l)return
  l.summary=result.summary;l.corrections=result.errors
  logErrors(result.errors,{trainerId:l.id})
  await save()
 }finally{if(L===l)draw()}
}
async function finishTrainer(){
 const l=L
 if(l?.kind!=='trainer'||l.done||busy)return
 if(isAnswer(trainerPending(l)))l.turns=Math.min(3,l.turns+1)
 l.done=true;l.finished=dateKey();paused=true;resumeCall=''
 stopVoice();stopSound();clearDraft(l)
 draw();scrollTo(0,0)
 await save()
 if(l===L&&cfg())await trainerReview()
}
async function trainerAction(k,value){
 if(k==='trainer-new')return newTrainer()
 if(k==='trainer-open'){
  const l=trainers().find(x=>x.id===value)
  if(!l)return
  enterLesson(l);paused=true;draw();scrollTo(0,0);return
 }
 if(L?.kind!=='trainer'||busy)return
 if(k==='trainer-review')return trainerReview()
 if(L.done)return
 if(k==='trainer-live'&&!voice&&readyLive()){paused=false;return beginLive()}
 if(k==='trainer-type'&&!voice&&cfg()){
  if(!L.chat.length)log('teacher',L.question,{speaker:liveName()})
  paused=false;draw();$('#draft')?.focus();return
 }
 if(k==='trainer-send')return trainerText()
 if(k==='trainer-finish')return finishTrainer()
}
