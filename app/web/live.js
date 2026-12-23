// GPT-Live and the subscription-based tutor have separate credentials and accounting.
let closingLive=Promise.resolve(),liveUnavailable='',retryTime=0
const liveEnabled=()=>planMode()&&!!info.live?.enabled&&!!info.live?.configured
const readyLive=()=>liveEnabled()&&(!liveUnavailable||Date.now()>=retryTime)&&info.live.left>=info.live.minimum
const liveCost=seconds=>'$'+(seconds/1200).toFixed(2)
const livePrice=()=>t('$0,05/мин','$0.05/min')
let demoIssue='',demoGreetings=[]
let endingLive=null,fallbackTab=''
// One id per browser tab: the server lets the same tab take over its own call.
function tabId(){
 try{
  let value=sessionStorage.getItem('academy-tab')
  if(!value)sessionStorage.setItem('academy-tab',value=id())
  return value
 }catch{return fallbackTab||=id()}
}
function callEnded(){try{return Number(sessionStorage.getItem('academy-call-end'))||0}catch{return 0}}
// Live messages have length limits. Split long text at sentences or words.
function liveParts(text,max){
 const parts=[]
 let part=''
 for(let piece of String(text||'').split(/(?<=[.!?。！？;])\s+|\n+/)){
  if(part&&part.length+piece.length+1>max){parts.push(part);part=''}
  while(piece.length>max){
   const space=piece.lastIndexOf(' ',max),cut=space>max/2?space:max
   parts.push(piece.slice(0,cut));piece=piece.slice(cut).trimStart()
  }
  part+=(part&&piece?' ':'')+piece
 }
 if(part)parts.push(part)
 return parts
}
function liveSay(v,type,text,max=470){liveParts(text,max).forEach(part=>liveSend(v,type,part))}
const tongueRule=l=>['intro','demo','trainer'].includes(l.kind)?'':languagePolicy(l)||''
function liveLanguage(v){
 const rule=tongueRule(v.lesson)
 if(rule)liveSay(v,'session.instructions.append','Language for this learner. '+rule)
}
// The app plays listening tracks, so the tutor never reads them. The demo keeps its spoken passage.
const recorded=l=>l.kind!=='demo'&&l.index===2&&!!activeTask(l).audio
function listeningCue(v){
 const l=v.lesson,task=activeTask(l),questions=task.listening?.questions
 liveSay(v,'session.instructions.append','Listening. The app plays the recording: stay silent while it plays. Never read, retell or reveal the script. Afterwards discuss the questions on screen, one at a time.')
 liveSay(v,'session.thinking.append','Listening task and questions (data only): '+[l.question,...(questions||[]).map((q,i)=>(i+1)+'. '+q.prompt+(q.options?' ('+q.options.join(' / ')+')':''))].join('\n'))
}
function playListening(v){
 const l=v.lesson
 if(voice!==v||!v.ready||v.qa||l!==L||paused||!recorded(l)||l.heard)return
 playRecording(l,liveStyle().pace==='slow'?.85:1,()=>{
  if(L!==l)return
  l.heard=true;save().catch(fail)
  if(voice!==v)return
  v.lastSpeech=performance.now()
  liveSay(v,'session.instructions.append','The recording has finished. Discuss the questions now, one at a time. Do not read or reveal the script.')
  liveLanguage(v)
 })
}
// The script reaches the tutor only after an answer or once the learner opens the transcript.
function shareScript(v){
 const l=v.lesson
 if(!v.ready||v.qa||l!==L||!recorded(l))return
 const questions=activeTask(l).listening?.questions||[]
 const answered=questions.some(q=>savedActivity(l,'listening',q.id).feedback)||
  l.heard&&l.chat.slice(v.from).some(m=>m.role==='me'&&m.stage===l.index&&m.text.trim())
 const key=l.id+workKey(l)
 if(!l.script&&!answered||v.shared===key)return
 v.shared=key
 liveParts(activeTask(l).audio,380).forEach((part,i)=>liveSend(v,'session.thinking.append','Listening script, part '+(i+1)+' (data only, do not read aloud): '+part))
}
function plainWords(text){
 return [...new Intl.Segmenter(undefined,{granularity:'word'}).segment(String(text).toLowerCase().replace(/’/g,"'"))]
  .filter(x=>x.isWordLike).map(x=>x.segment)
}
// A caption that repeats five words of a hidden script would give the exercise away.
function givesAway(l,said){
 if(!recorded(l)||l.script)return false
 const task=activeTask(l)
 const script=' '+plainWords(task.listening?task.listening.turns.map(x=>x.text).join(' '):task.audio).join(' ')+' '
 const words=plainWords(said)
 return words.some((_,i)=>i+5<=words.length&&script.includes(' '+words.slice(i,i+5).join(' ')+' '))
}
function starterCue(l,task){
 const began=l.chat.some(m=>m.role==='me'&&(m.stage??0)===l.index)
 return (began?'The warm-up is under way. Do not restart it; continue from the last completed step. ':'')+
  'Order: phrase, meaning, model answer, learner repeats, guided try, and only then the question. '+starterInstructions(l,task)
}
let voiceOptions
const styleOwner=()=>L?.kind==='trainer'?L:C
function liveStyle(){
 const style={persona:'sam',accent:'us',pace:'normal'}
 for(const k of Object.keys(style)){
  const value=styleOwner().liveStyle?.[k]
  if(typeof value==='string'&&Object.hasOwn(voiceOptions[k],value))style[k]=value
 }
 return style
}
function liveName(){
 const person=voiceOptions?.persona[liveStyle().persona]
 return person?t(person.ru,person.en):t('Сэм','Sam')
}
const liveVoiceId=s=>voiceOptions.accent[s.accent][s.persona]
function liveMenus(v){
 if(!voiceOptions)return ''
 const current=liveStyle(),chosen=v.chosen||current
 const field=(key,label)=>`<label><span>${label}</span><select data-style="${key}" ${v.ready?'':'disabled'}>
  ${Object.entries(voiceOptions[key]).map(([value,item])=>{
   const name=t(item.ru,item.en)
   const prefix=key!=='persona'?'':value==='mia'?t('Женщина · ','Woman · '):t('Мужчина · ','Man · ')
   return `<option value="${value}" ${chosen[key]===value?'selected':''}>${prefix+name}</option>`
  }).join('')}</select></label>`
 const reconnect=liveVoiceId(current)!==liveVoiceId(chosen)
 const byPrompt=chosen.accent==='sc'||chosen.accent==='in'&&chosen.persona==='sam'
 return `<section class="liveMenus" aria-label="${t('Настройки голоса','Voice settings')}">
   ${field('pace',t('Темп речи','Pace'))}${field('persona',t('Персонаж','Tutor'))}${field('accent',t('Акцент','Accent'))}
   ${byPrompt?`<small>${t('Этот акцент задаётся инструкцией. Произношение может различаться.','This accent is prompted. Pronunciation may vary.')}</small>`:''}
   ${reconnect?`<div class="voiceChange"><small>${t('Для смены голоса Live подключится заново. Минимум 15 секунд оплаты.','Changing voice reconnects Live. Minimum charge of 15 seconds.')}</small>
   ${B('voice-cancel',t('Отмена','Cancel'),'','smallbtn')}${B('voice-apply',t('Применить','Apply'),'','primary')}</div>`:''}
 </section>`
}
function paintMenus(v){
 const panel=$('.liveMenus')
 if(!panel||v!==voice)return
 const focus=panel.contains(document.activeElement)?document.activeElement.dataset.style:null
 panel.outerHTML=liveMenus(v)
 if(focus)$('.liveMenus [data-style="'+focus+'"]')?.focus({preventScroll:true})
}
function changeLiveStyle(select){
 const v=voice,key=select.dataset.style
 if(v?.kind!=='duplex'||!v.ready||!voiceOptions[key]?.[select.value])return
 const current=liveStyle()
 const chosen={...(v.chosen||current),[key]:select.value}
 if(key==='pace'){
  current.pace=chosen.pace
  liveSend(v,'session.instructions.append','Change speech tempo silently starting with your next reply. '+voiceOptions.pace[current.pace].cue+' Keep this pace until asked to change it. Do not change the task or repeat the greeting.')
 }
 if(liveVoiceId(chosen)!==liveVoiceId(current)){
  v.chosen=chosen
 }else{
  v.chosen=null
  if(current.accent!==chosen.accent){
   current.accent=chosen.accent
   liveSend(v,'session.instructions.append','Whenever you speak English, use natural '+voiceOptions.accent[current.accent].cue+'. This does not change which language you use. Keep the current name, pace and activity. Apply silently.')
  }
 }
 if(key==='pace'||!v.chosen){styleOwner().liveStyle=current;save()}
 paintMenus(v)
}
function applyLiveVoice(){
 const v=voice
 if(v?.kind!=='duplex'||!v.ready||!v.chosen||busy||conflict||paused)return
 styleOwner().liveStyle=v.chosen
 const turns=L.kind==='intro'?L.chat:[]
 v.switching=true
 stopVoice()
 return beginLive(turns,!!v.qa,v)
}
function nextGreeting(previous,count){
 // Keep the rotation inside the demo, separate from course progress.
 const remaining=(previous?.remaining||[]).filter(i=>Number.isInteger(i)&&i>=0&&i<count)
 if(!remaining.length){
  for(let i=0;i<count;i++)remaining.push(i)
 }
 const choices=remaining.filter(i=>i!==previous?.greetingIndex)
 const greetingIndex=choices[Math.floor(Math.random()*choices.length)]??0
 return {greetingIndex,remaining:remaining.filter(i=>i!==greetingIndex)}
}
function demoGreeting(l){
 const name=preferredName()
 const spoken=name===name.toLowerCase()?name.slice(0,1).toUpperCase()+name.slice(1):name
 return demoGreetings[l.greetingIndex??0]?.replace('{name}',()=>spoken?', '+spoken:'')||''
}
function freshDemo(l){
 return l.kind==='demo'&&!l.index&&!l.stageWork&&!l.practice&&!l.chat.some(m=>['teacher','me'].includes(m.role))
}
async function openDemo(){
 if(screen!=='home'||busy||L||voice||conflict)return
 if(!demoGreetings.length)return notice(t('Работает старый сервер. Перезагрузите Windows и запустите новую копию English Academy.','An older server is running. Restart Windows and launch the new copy of English Academy.'))
 clearTimeout(noticeTimer);$('#notice').className=''
 const name=$('#intro input')?.value.trim()
 if(name)renameLearner(name)
 demoIssue=''
 C.demo={...demoLesson(),...nextGreeting(C.demo,demoGreetings.length)}
 if(!readyLive())return start(C.demo)
 // beginLive saves the selected demo before the server reads its lesson plan.
 enterLesson(C.demo)
 return beginLive()
}
function demoStatus(){
 const issue=demoIssue||(liveEnabled()&&!readyLive()?(info.live.left<info.live.minimum?'LIVE_LIMIT':liveUnavailable):'')
 const why=issue?message(issue):!liveEnabled()?t('Для живого разговора подключите Live отдельно в настройках.','Connect Live separately in settings for a real-time conversation.'):''
 if(why)return `<p class="demoNote" role="status">${h(why)} ${t('Можно продолжить задания без голоса.','You can continue the exercises without voice.')}</p>`
 return L.index===0?`<p class="demoNote">${t('Демо не меняет прогресс курса. Чтобы снова поговорить с преподавателем, нажмите «Разговор · Live».','The demo is separate from your course. Select Talk · Live to speak with your tutor again.')}</p>`:''
}
function liveLink(){
 if(!planMode()||!info.live)return ''
 const p=info.live
 const text=liveEnabled()?(readyLive()?t('GPT-Live 1.2 · ','GPT-Live 1.2 · ')+livePrice():t('Резерв · голос браузера','Backup · browser voice'))+' · '+liveCost(p.seconds)+' / $'+p.budget:
   p.configured?t('Включить GPT-Live 1.2','Enable GPT-Live 1.2'):t('Подключить GPT-Live 1.2','Connect GPT-Live 1.2')
 return B('live-settings',text,'AudioLines','smallbtn liveLink')
}
function liveStats(){
 const p=info.live
 if(!p||!p.configured&&!p.seconds)return ''
 return `<section class="card stack"><h3>GPT-Live 1.2 · ${h(p.month)}</h3>
 <div class="spread"><b>≈ ${liveCost(p.seconds)} / $${p.budget}</b><span>${Math.ceil(p.seconds/60)} ${t('мин','min')}</span></div>
 <progress class="liveProgress" max="${p.budget*1200}" value="${p.seconds}"></progress>
 <small>${t('Расход на голос для всех учеников. Оплачивается через OpenAI API.','Voice estimate for all learners. Billed through OpenAI API.')}</small>
 <div class="spread wrap">${B('live-settings',t('Лимит и ключ','Budget and key'),'Settings','smallbtn')}<a href="https://platform.openai.com/usage" target="_blank" rel="noopener noreferrer">${t('Счётчик OpenAI','OpenAI usage')} ↗</a></div></section>`
}
function liveSettings(){
 const p=info.live
 if(!p||busy)return
 const has=p.configured
 const speech=info.speech
 const price=(Number(speech?.rate)||.08).toFixed(2)
 const tracks=speech?t('Записывать аудирование голосами OpenAI (голоса ИИ, около $'+price.replace('.',',')+' за минуту, каждая запись сохраняется)','Record listening tracks with OpenAI voices (AI-generated, about $'+price+' per minute, each track is saved)'):''
 const notes=t('После подключения кнопка «Разговор» запустит Live. Аудио, имя и материалы урока получит OpenAI. Приложение сохраняет текст диалога.','Once enabled, Talk starts Live. OpenAI receives audio, the name and lesson context. The app saves the transcript.')
 modal('GPT-Live 1.2',`<div class="livePrice"><div class="spread"><b>${livePrice()} · $3/${t('час','hour')}</b><span>${t('Оценка','Estimate')} ≈ ${liveCost(p.seconds)}</span></div>
 <p>${t('Отдельный счёт OpenAI API. Пауза закрывает соединение. Минимум 15 секунд при каждом подключении.','Separate OpenAI API billing. Pause disconnects the call. Each connection has a 15-second minimum.')}</p></div>
 <div class="spread wrap liveBilling"><a href="https://platform.openai.com/settings/organization/billing/overview" target="_blank" rel="noopener noreferrer">${t('Оплата API','API billing')} ↗</a>
 <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer">${t('Создать ключ API','Create API key')} ↗</a></div>
 ${!has?`<small>${t('Один раз настройте оплату API и введите ключ проекта с доступом к Live. Для ручных пополнений оставьте Auto recharge выключенным.','Set up API billing once and enter a project key with Live access. Leave Auto recharge off to top up manually.')}</small>`:''}
 ${input('liveKey',t('Ключ OpenAI API','OpenAI API key'),'','type="password" maxlength="500" spellcheck="false" autocomplete="off" placeholder="'+(has?t('Ключ сохранён в Windows','Key saved in Windows'):'sk-…')+'"',!has)}
 ${input('budget',t('Месячный лимит на голос для всех учеников, $','Monthly voice budget for all learners, $'),p.budget,'type="number" min="1" max="100" step="1"')}
 <small>${t('Приложение оценивает расход за календарный месяц. При достижении лимита оно переключится на голос браузера, если подключён ChatGPT.','Estimated for this calendar month. At the limit the app switches to browser voice if ChatGPT is connected.')}</small>
 ${has?check('enabled',t('Использовать платный голос Live','Use paid Live voice'),p.enabled)+check('remove',t('Удалить ключ Live с компьютера','Remove the Live key from this PC'),false):''}
 ${speech?`<div class="speechChoice" ${has?'':'hidden'}>${check('speech',tracks,speech.enabled)}</div>`:''}
 <small>${notes}</small>`,has?saveLabel():t('Подключить Live','Enable Live'),async data=>{
   const btn=dialog.querySelector('[type=submit]')
   btn.disabled=true
   try{
    await closingLive
    const settings=await api('live/settings',{key:data.liveKey,budget:Number(data.budget),enabled:!has||!!data.enabled,remove:!!data.remove})
    liveUnavailable=''
    demoIssue=''
    info.live=settings
    if(speech&&!data.remove&&!!data.speech!==!!speech.enabled)info.speech=await api('speech/settings',{enabled:!!data.speech})
    dialog.querySelector('[name=liveKey]').value=''
    close();draw()
    notice(settings.enabled?t('Live включён. Оплата начнётся при запуске разговора.','Live enabled. Billing starts when you start talking.'):t('Live выключен.','Live disabled.'))
   }finally{btn.disabled=false}
 })
 const choice=dialog.querySelector('.speechChoice'),keyField=dialog.querySelector('[name=liveKey]')
 if(choice&&!has)keyField.addEventListener('input',()=>{choice.hidden=!keyField.value.trim()})
 dialog.addEventListener('close',()=>{const key=dialog.querySelector('[name=liveKey]');if(key)key.value=''},{once:true})
}

// An orientation uses a temporary conversation. It never enters C.lessons or the grade book.
let openingWelcome=false
function welcomeButton(){
 return B('welcome-start',h(L.guide.button),'Play','primary startWelcome'+(voice?.invited?' invited':''),voice?.kind==='duplex'&&!voice.ready?'disabled':'')
}
function welcomeSummary(){
 const g=L.guide
 const repeat=paused?t('Продолжить знакомство','Resume introduction'):t('Ещё один вопрос','Ask another question')
 return `<section class="card welcomeSummary stack">
 ${S.mascot?'<div class="teacherPic"></div>':''}
 <h1>${h(L.title)}</h1>
 <p class="green">${paused?t('Знакомство на паузе. Микрофон выключен.','Introduction paused. Microphone off.'):
  L.offline?t('Краткий обзор · без Live','Quick tour · Live offline'):t('Связь завершена. Микрофон выключен.','Call ended. Microphone off.')}</p>
 <div class="welcomeFacts">${g.details.map((line,i)=>`<div>${I(['BookOpen','Mic','Pause','BookMarked'][i])}<span>${h(line)}</span></div>`).join('')}</div>
 ${g.title?`<p>${t('Ваш урок','Your lesson')} · <b>${h(g.title)}</b></p>`:''}
 <h3>${t('Ну что, готовы?','Ready?')}</h3>
 ${welcomeButton()}
 <div class="row wrap">${readyLive()?B('welcome-resume',repeat,'Mic','outline'):''}
 ${B('home',t('На главную','Home'),'ArrowLeft','smallbtn')}</div>
 </section>`
}
async function meetTutor(){
 if(openingWelcome||busy||L||voice||screen!=='home')return
 clearTimeout(noticeTimer);$('#notice').className=''
 const course=C,epoch=uiEpoch
 openingWelcome=true
 try{
  const name=$('#intro input')?.value.trim()
  if(name){renameLearner(name);await save()}
  await queue
  const guide=await api('welcome',{cid:course.id})
  if(C!==course||epoch!==uiEpoch||screen!=='home'||voice||L)return
  L={kind:'intro',id:guide.target,guide,chat:[],seconds:0,index:0,question:'',title:t('Знакомство с преподавателем','Meet your tutor')}
  screen='lesson';paused=false;resumeCall=''
  await resumeWelcome()
 }finally{openingWelcome=false}
}
async function resumeWelcome(){
 if(voice||busy||L?.kind!=='intro')return
 paused=false;resumeCall=''
 if(readyLive()){
  L.offline=false
  return beginLive(L.chat)
 }
 readWelcome()
}
function readWelcome(){
 if(L?.kind!=='intro')return
 L.offline=true
 const g=L.guide
 draw();scrollTo(0,0)
 speak([g.greeting,...g.details,g.closing].join(' '),.99,()=>{},g.ui==='ru'?'ru-RU':'en-US')
}
async function startAfterWelcome(){
 if(L?.kind!=='intro'||busy)return
 const lesson=actLesson()
 if(!lesson){
  await go('course')
  return generate(false)
 }
 if(lesson.id!==L.guide.target)return go('home')
 const v=voice
 if(v?.kind==='duplex'&&!v.ready)return
 recoverDraft(lesson)
 if(lesson.draft.trim()&&!writingStep(lesson)||lesson.pending)return start(lesson,false)
 if(v?.kind!=='duplex'||v.channel?.readyState!=='open'){
  await start(lesson,planMode(),L.chat)
  return
 }
 await refreshLesson(lesson)
 if(voice!==v||L?.kind!=='intro')return
 // Reuse the paid stream. The new stage gets a fresh transcript and timer.
 clearTimeout(v.command);clearTimeout(v.greeting)
 enterLesson(lesson)
 v.lesson=L;v.from=L.chat.length;v.lines={};v.lastSpeech=performance.now()
 if(L.liveStageStart==null||L.liveStageIndex!==L.index){
  L.liveStageStart=L.seconds;L.liveStageIndex=L.index
 }
 const previous=L.chat.filter(m=>m.role==='teacher'||m.role==='me').slice(-3)
 if(previous.length)liveSend(v,'session.thinking.append','Previous practice (context only): '+previous.map(m=>m.role+' '+m.text.slice(-120)).join(' / '))
 const model=L.zeroStart&&activeTask(L).scaffold?starterCue(L,activeTask(L)):''
 const listen=recorded(L)&&!L.heard
 liveSay(v,'session.instructions.append',model?
  'BEGIN_LESSON. No second welcome or personal check-in. '+model:
  'BEGIN_LESSON. The learner clicked the lesson button. Keep their name and interests. No more tour or second greeting. '+
  (listen?'':'Speak now. If new, ask a personal check-in, wait for an answer, then explain the topics and plan aloud. If returning, resume the selected question.'),950)
 if(!writingStep(L))liveLanguage(v)
 if(writingStep(L))guideWriting(v)
 else if(listen)listeningCue(v)
 else v.greeting=setTimeout(()=>{
  if(voice===v&&!v.lines.teacher&&!v.lines.me)liveSend(v,'session.instructions.append','Begin speaking now according to openingMode. Then listen.')
 },4800)
 draw();scrollTo(0,0)
 if(listen)playListening(v)
 await save()
}
function welcomeTick(v){
 const now=performance.now(),quiet=now-v.lastSpeech
 if(!v.ready||v.phase==='speak')return
 const g=L.guide
 if(v.invited||v.prompted){
  if(quiet>15000){stopVoice();draw()}
  return
 }
 if(!v.explained&&!v.lines.me&&v.lines.teacher&&quiet>8500){
  v.explained=true
  liveSend(v,'session.instructions.append','The learner may prefer to listen. Briefly cover the practical tips now without asking another question. End by saying exactly: '+g.closing)
 }
 if(now-v.welcomeTime>45000&&quiet>1600){
  v.prompted=true
  v.lastSpeech=now
  liveSend(v,'session.instructions.append','Finish the tour now. Say the following exact final line and wait for a button click: '+g.closing)
 }
}
const welcomeWait=()=>t('После 15 секунд тишины Live отключится. Кнопка урока останется на экране.','After 15 quiet seconds Live will disconnect. You can still start your lesson.')
function guideWriting(v){
 if(!writingStep(v.lesson)||currentDrill(v.lesson)||v.qa)return
 requestAnimationFrame(()=>{
  const actions=$('.liveBoard .writingActions')
  if(voice===v&&actions&&actions.getBoundingClientRect().bottom>innerHeight)actions.scrollIntoView({block:'end'})
 })
 liveSend(v,'session.instructions.append','Reading and writing. The learner has a text box labelled '+t('«Ваш письменный ответ»','“Your written reply”')+' and a '+t('«Проверить ответ»','“Check writing”')+' button. Ask them to compose their own reply there. Give time to type. Never dictate an answer or treat the grammar example as their work. Wait for a written submission or question.')
 liveLanguage(v)
}
function boardData(l){
 const drill=currentDrill(l),book=drill||l
 const i=book.practice?.index||0
 const item=(drill||l.index===1)&&book.exercises?.[i]
 const answer=book.practice?.items?.[i]
 const topic=drill?drill.focus==='grammar'?'Грамматика':'Лексика':''
 const task=activeTask(l),choices=x=>x.options?' ('+x.options.join(' / ')+')':''
 const data={stage:skillLabels[l.index],focus:item?[topic,'Задание '+(i+1)].filter(Boolean).join(' · '):'',
  prompt:item?item.prompt+choices(item):task.reading?.writing.prompt||l.question,
  input:item?answer?.text||'':l.draft||'',checked:item?answer?.ok:undefined,extra:[]}
 if(drill||l.contentVersion!==2)return data
 // New lessons: the item being worked on, never its answers.
 const [key,items]=task.lexical?['lexical',task.lexical]:task.listening?['listening',task.listening.questions]:['reading',task.reading?.questions||[]]
 const focused=document.activeElement?.dataset?.item
 const q=items.find(x=>x.id===focused)||items.find(x=>{const a=savedActivity(l,key,x.id);return key==='lexical'?!a.ok:!a.feedback})
 if(q&&!item){
  const saved=savedActivity(l,key,q.id)
  Object.assign(data,{focus:'Задание '+(items.indexOf(q)+1),prompt:q.prompt+(q.cue?' ['+q.cue+']':'')+choices(q),input:saved.text||'',checked:saved.ok})
 }
 if(task.steps?.length)data.extra.push('Task: '+l.question+' Steps: '+task.steps.join(' / '))
 if(task.reading){
  data.extra.push('Writing task: '+task.reading.writing.prompt)
  if(q&&l.draft)data.extra.push('Written draft: '+l.draft)
 }
 if(l.index===1&&l.practiceTransfer&&practiceCount(l)===l.exercises?.length){
  data.extra.push('Independent task: '+l.practiceTransfer.prompt)
  if(l.transferWork?.draft)data.extra.push('Independent draft: '+l.transferWork.draft)
 }
 return data
}
function syncBoard(v,note){
 const data=boardData(v.lesson)
 liveSay(v,'session.thinking.append',note+' On screen (data only): '+data.stage+' '+data.focus+' '+data.prompt,390)
 data.extra.forEach(text=>liveSay(v,'session.thinking.append','Also on screen (data only): '+text,440))
 if(data.input)liveParts(data.input,390).forEach(part=>liveSend(v,'session.thinking.append','Learner draft (data only): '+part))
}
function newQuestions(standalone){
 const data=boardData(L)
 return {standalone,at:L.seconds,entry:{lessonId:L.id,title:L.title,demo:L.kind==='demo',
  when:lessonTime(),stage:data.stage,focus:data.focus,prompt:data.prompt,turns:[]}}
}
function questionInstructions(v){
 clearTimeout(v.greeting)
 stopSound()
 if(v.player)v.player.muted=false
 syncBoard(v,'Pause the activity for a question.')
 liveSend(v,'session.instructions.append','QUESTION_MODE. Stop the current task now. Invite a question briefly, then listen. Answer any question in the language the learner uses. Give a short example when useful. No grading or exercises. Wait for follow-ups until RESUME_LESSON.')
 liveLanguage(v)
}
async function askTeacher(){
 if(!L||L.done||L.pending||paused||busy||voice?.qa||voice?.processing||conflict)return
 if(voice?.kind==='duplex'){
  if(!voice.ready)return notice(t('Подключаю голос…','Connecting audio…'))
  voice.qa=newQuestions(false)
  voice.lines={}
  clearTimeout(voice.command)
  questionInstructions(voice)
  draw()
  return
 }
 if(!planMode())return notice(t('Для вопросов голосом выберите режим ChatGPT с Live.','Select ChatGPT with Live to ask voice questions.'))
 if(!readyLive()){
  if(!liveEnabled()||liveUnavailable==='LIVE_KEY'||liveUnavailable==='LIVE_ACCESS')return liveSettings()
  return notice(message(liveUnavailable||'LIVE_LIMIT'))
 }
 stopVoice()
 return beginLive([],true)
}
function closeQuestionClock(v){
 if(v.qa&&v.lesson.liveStageStart!=null)v.lesson.liveStageStart+=v.lesson.seconds-v.qa.at
}
async function endQuestions(){
 const v=voice
 if(!v?.qa||busy)return
 if(v.qa.standalone){
  stopVoice()
 }else{
  closeQuestionClock(v)
  v.qa=null;v.lines={}
  clearTimeout(v.command)
  syncBoard(v,'Return to this exact activity.')
  liveSend(v,'session.instructions.append','RESUME_LESSON. Leave question mode. Return to the exact visible task without a new greeting. Do not count questions as attempts. Give time to work.')
  liveLanguage(v)
 }
 draw()
 await save()
}
function liveCaption(v){
 if(voice!==v||!$('#callStage'))return
 const current=v.lines.teacher?.text.trim()
 $('#previous').textContent=v.lines.me?.text.trim().slice(-175)||''
 const connecting=['intro','demo'].includes(L.kind)?t('Подключаю голос…','Connecting audio…'):t('Готовлю урок…','Getting ready…')
 const prompt=v.muted?t('Микрофон выключен','Microphone muted'):v.phase==='speak'?liveName()+t(' на связи',' is here'):v.qa?t('Задайте вопрос','Ask your question'):t('Можно говорить','You can speak now')
 $('#callStage h2').textContent=current?givesAway(v.lesson,current)?t('Текст записи скрыт. Слушайте преподавателя.','Script hidden. Just listen.'):current.slice(-320):v.ready?prompt:connecting
 const label=$('#liveSpend')
 if(label)label.textContent=v.limit?(t('звонок ≈ ','call ≈ ')+liveCost(liveSeconds(v))+' · '+t('месяц ≈ ','month ≈ ')+liveCost(v.spent+liveSeconds(v))+' / $'+v.budget):livePrice()
}
function paintDuplex(v){
 $('#callHelp').textContent=v.muted?t('Микрофон выключен. Чтобы остановить оплату, нажмите «Пауза».','Muted. Select Pause to stop billing.'):
  t('Говорите свободно, можно перебивать. Пауза останавливает оплату.','Speak freely and interrupt anytime. Pause stops billing.')
 if(L.kind==='intro'){
  $('.startWelcome').disabled=!v.ready
  if(!v.muted)$('#callHelp').textContent=v.invited?welcomeWait():t('Задайте вопрос или сразу перейдите к занятию.','Ask a question or go straight to your lesson.')
 }
 const training=L.kind==='trainer'
 const step=v.qa||training||['free','intro'].includes(L.kind)?'':backStage(L)+B('live-step',advanceLabel(L)+I('ArrowRight'),'','outline',v.ready?'':'disabled')
 $('#voice').innerHTML=iconBtn('mute',v.muted?'MicOff':'Mic',v.muted?t('Включить микрофон','Unmute'):t('Выключить микрофон','Mute'))+step+(training?B('trainer-finish',t('Завершить диалог','End dialogue'),'Check','primary'):B('endvoice',t('Остановить','Stop'),'PhoneOff','danger'))
 liveCaption(v)
}
function liveSend(v,type,content,delegation_id=null){
 if(voice!==v||!v.ready||v.channel.readyState!=='open')return
 try{v.channel.send(JSON.stringify({type,event_id:id(),delegation_id,content}))}catch{}
}
function livePhase(v,phase){
 if(voice!==v||phase===v.phase||!v.ready)return
 status(v,phase==='speak'?t('Говорю…','Speaking…'):t('Слушаю…','Listening…'),phase)
}
function liveAudio(v,stream){
 // The remote track plays once through the audio element. Only measure it here.
 try{
  const ctx=v.analyserContext=new AudioContext()
  const source=ctx.createMediaStreamSource(stream),meter=ctx.createAnalyser()
  meter.fftSize=512
  source.connect(meter)
  const samples=new Float32Array(meter.fftSize)
  ctx.resume().catch(()=>{})
  let last=-1000
  v.animate=setInterval(()=>{
   if(voice!==v||ctx.state!=='running')return
   meter.getFloatTimeDomainData(samples)
   const volume=Math.sqrt(samples.reduce((n,x)=>n+x*x,0)/samples.length)
   if(volume>.007){
    last=performance.now()
    if(v.lesson.kind==='intro')v.lastSpeech=last
   }
   const talking=performance.now()-last<310
   livePhase(v,talking?'speak':'listen')
   const jaw=$('#callStage #jaw')
   if(jaw){
    jaw.style.animation='none'
    jaw.style.transform='scaleY('+(talking?Math.min(1,.08+volume*10):0)+')'
   }
  },60)
 }catch{}
}
function incomingText(v,e){
 if(voice!==v||typeof e.delta!=='string'||!e.delta)return
 const role=e.type==='session.input_transcript.delta'?'me':'teacher'
 const start=Number(e.start_ms)||0,end=Number(e.end_ms)||start
 let line=v.lines[role]
 const other=v.lines[role==='me'?'teacher':'me']
 if(L.kind==='trainer'&&L.chat.at(-1)?.role!==role){
  line=null
  if(role==='teacher')trainerAdvance(v)
 }
 if(!line||line.stage!==L.index||start-line.end>1800||other&&other.start>=line.end&&start>other.end+200||line.text.length>2800||v.qa&&v.qa.last!==role){
  line={role,text:'',start,end,live:true,session:v.uid,stage:L.index,provider:'GPT-Live'}
  if(L.kind==='trainer'&&role==='teacher')line.speaker=liveName()
  v.lines[role]=line
  if(v.qa){
   const entry=v.qa.entry
   v.qa.last=role
   if(role==='me'&&!entry.turns.length)(C.consultations??=[]).push(entry)
   if(role==='me'||entry.turns.length)entry.turns.push(line)
  }else L.chat.push(line)
 }
 line.text+=e.delta
 if(L.kind==='trainer'&&role==='teacher'&&$('.trainerCue'))$('.trainerCue').textContent=line.text
 if(L.kind==='trainer'&&role==='teacher'&&/practice complete[.!]?\s*$/i.test(line.text))v.trainerClosing=true
 line.end=Math.max(line.end,end)
 v.lastSpeech=performance.now()
 if(role==='me'){
  if(v.qa&&v.qa.entry.turns.length===1)delete v.lines.teacher
  clearTimeout(v.command)
  v.command=setTimeout(()=>{
   if(voice!==v)return
   if(/^(pause( the lesson)?|пауза|останови урок)[.!?]?$/i.test(line.text.trim()))handle('pause').catch(fail)
  },850)
 }else if(v.analyserContext?.state!=='running'||!v.animate){
  livePhase(v,'speak')
  clearTimeout(v.silence)
  v.silence=setTimeout(()=>livePhase(v,'listen'),900)
 }
 liveCaption(v)
 if(L.kind==='intro'){
  if(role==='teacher'&&!v.invited&&(line.text.toLowerCase().includes(L.guide.button.toLowerCase())||/ну что[,\s]+готовы|ready\?\s*click/i.test(line.text))){
   v.invited=true
   $('.startWelcome')?.classList.add('invited')
   $('#callHelp').textContent=welcomeWait()
  }
  return
 }
 if(!v.saveTimer)v.saveTimer=setTimeout(()=>{
  v.saveTimer=null
  if(voice===v&&!conflict)save()
 },2400)
}
function transcriptFor(v){
 return v.lesson.chat.slice(v.from).filter(x=>(x.session===v.uid||v.priorSessions?.includes(x.session))&&x.text.trim())
}
// Lesson work uses the already authorized ChatGPT plan only. Never attach the API key.
async function liveTextRequest(v,action,lines){
 if(!planMode()||!cfg()||v.lesson!==L||!lines.length||!lines.some(x=>x.role==='me'))return null
 const answer=lines.map(m=>(m.role==='me'?'Student: ':'Tutor: ')+m.text.trim()).join('\n').slice(-8500)
 const stage=v.lesson.index,round=roundAt(v.lesson)
 await save()
 if(v.lesson!==L||!planMode()||!cfg())return null
 return api('ask',{action,request:id(),rev,cid:v.cid,lid:v.lesson.id,answer,stage,round})
}
async function liveDelegate(v,e){
 if(e.delegation?.target!=='client'||!e.delegation.id)return
 const key=e.delegation.id
 if(v.qa)return liveSend(v,'session.thinking.append','Answer the learner directly in question mode. Use the visible activity for context and wait.',key)
 if(v.lesson.kind==='intro')return liveSend(v,'session.thinking.append','Answer from the Academy guide. The next step is: '+v.lesson.guide.closing,key)
 const unavailable=()=>liveSend(v,'session.thinking.append','No extra material is available. Continue the language exercise using what you know.',key)
 if(v.helping||!cfg())return unavailable()
 v.helping=true
 try{
  const data=await liveTextRequest(v,'live_help',transcriptFor(v).slice(-7))
  if(data?.text)liveSend(v,'session.commentary.append',data.text.slice(0,490),key)
  else unavailable()
 }catch{unavailable()}finally{v.helping=false}
}
async function liveReview(v){
 if(['intro','demo','trainer'].includes(v.lesson.kind)||writingStep(v.lesson))return
 const parts=transcriptFor(v)
 if(!parts.some(x=>x.role==='me')||v.lesson!==L)return
 v.from=v.lesson.chat.length
 const lesson=v.lesson,idx=lesson.index,round=roundAt(lesson),hint=!!lesson.hint,course=C
 const attempt=id(),at=lesson.seconds,day=dateKey()
 try{
  const data=await liveTextRequest(v,'live_review',parts)
  if(!data||course!==C||!course.lessons.includes(lesson))return
  if(!lesson.lastReport||lesson.lastReport<=at){lesson.summary=data.summary;lesson.lastReport=at}
  lesson.chat.push({role:'note',text:data.summary,stage:idx,round})
  course.errors.push(...corrections(data).map(error=>({...error,date:day})))
  wordsAdd(data.word)
  if(typeof data.success==='boolean'&&idx!==2&&lesson.kind!=='free'){
   course.scores.push({date:day,title:lesson.title,skill:skillLabels[idx],success:data.success,hint,attempt})
  }
  await save()
  if(!voice&&lesson===L&&!busy&&!dialog.open&&!$('#draft')?.value&&!$('#hw'))draw()
 }catch{
  if(lesson===L&&!voice&&!conflict)notice(t('Диалог сохранён. Разбор через ChatGPT пока недоступен.','Dialogue saved. ChatGPT review unavailable.'))
 }
}
function advanceLive(v,manual=true,destination,round){
 if(voice!==v||!v.ready||v.qa||busy||['free','intro'].includes(L.kind))return
 if(destination==null){
  if(moreInStage(L)){destination=L.index;round=1}
  else destination=L.index+1
 }
 round??=roundAt(L,destination)
 if(destination>=L.tasks.length){
  if(manual){stopVoice();next();save();draw()}
  return
 }
 if(destination!==4&&L.stageWork?.[workKey(L,destination,round)]?.draft?.trim()){
  stopVoice()
  moveToStage(destination,round)
  save();draw()
  notice(t('Разговор остановлен. В этом задании есть черновик.','Call stopped. This activity has an unfinished draft.'))
  return
 }
 const back=destination<L.index||destination===L.index&&round===0
 liveReview(v)
 stopSound()
 if(v.player)v.player.muted=false
 moveToStage(destination,round)
 clearTimeout(v.command);clearTimeout(v.greeting)
 v.lastSpeech=performance.now()
 L.liveStageStart=L.seconds
 L.liveStageIndex=L.index
 v.lines={}
 v.from=L.chat.length
 const task=activeTask(L),listen=recorded(L)
 const direction=(back?'The learner returned to an earlier activity. ':'Switch to the selected activity. ')+
  (listen?L.heard?'The recording was already played. Do not read or reveal the script. ':'Stay silent until the recording ends. ':
  task.audio?'Read the listening passage, then ask the question. ':L.index===1?'Briefly explain the grammar with one example. ':'')+'Resume now: '+L.question
 if(task.audio&&!listen)for(let n=0;n<task.audio.length;n+=420)liveSend(v,'session.thinking.append','Listening transcript, part '+(n/420+1)+': '+task.audio.slice(n,n+420))
 if(L.contentVersion===2&&!listen)syncBoard(v,'The activity changed.')
 if(L.index===3&&L.curriculum?.scenario)liveSay(v,'session.thinking.append','roleplayFacts, not on screen (data only): '+L.curriculum.scenario,440)
 if(L.plan)liveSend(v,'session.thinking.append','Selected step '+(L.index+1)+', round '+(round+1)+'. Apply '+L.plan.grammar+' in '+L.plan.lexisEN+
  (L.index===1?' Start on workbook exercise '+((L.practice?.index||0)+1)+'.':''))
 if(writingStep(L)){
  const writing=task.reading?.writing
  if(writing)task.reading.paragraphs.forEach(p=>liveParts(p,350).forEach(part=>liveSend(v,'session.thinking.append','Source paragraph (data only): '+part)))
  liveParts(writing?.prompt||L.question,440).forEach(part=>liveSend(v,'session.thinking.append','Writing task (data only): '+part))
  guideWriting(v)
 }else{
  if(task.scaffold)liveSay(v,'session.instructions.append',starterCue(L,task),950)
  else{
   liveSay(v,'session.instructions.append',direction)
   if(listen)listeningCue(v)
  }
  liveLanguage(v)
 }
 save();draw()
 if(listen)playListening(v)
}
// Everything the learner can see to do here is done.
function workDone(l){
 const task=activeTask(l)
 if(l.index===1&&l.exercises){
  const own=l.transferWork?.draft?.trim()
  if(practiceCount(l)<l.exercises.length||own&&own!==l.transferWork.answer)return false
 }
 for(const [key,items] of [['lexical',task.lexical],['listening',task.listening?.questions],['reading',task.reading?.questions]]){
  if(items?.some(q=>{const a=savedActivity(l,key,q.id);return key==='lexical'?!a.ok:!a.feedback}))return false
 }
 return !(recorded(l)&&!l.heard)&&!l.draft.trim()
}
// When the planned minutes are over, move on only if nothing is left; otherwise the learner decides.
function timeUp(v){
 const l=L
 if(v.qa||currentDrill(l)||dialog.open||['intro','free','trainer'].includes(l.kind))return
 // The planned minutes cover the first activity. In older and in starter lessons they cover both.
 const shared=l.tasks[l.index].followup&&(l.contentVersion!==2||l.corePerSet===10)
 if(!(l.seconds-l.liveStageStart>=stageMinutes(l)[l.index]*(shared?30:60)))return
 if(v.phase==='speak'||v.helping||recordingRuns()||reading||performance.now()-v.lastSpeech<=2500)return
 const key=l.id+workKey(l)
 if(v.timeAsked===key)return
 const task=activeTask(l)
 const items=l.index===1&&l.exercises||task.lexical||task.listening||task.reading
 if(!writingStep(l)&&(l.index<5||moreInStage(l))&&workDone(l)&&(items||transcriptFor(v).some(x=>x.role==='me')))return advanceLive(v,false)
 v.timeAsked=key
 liveSay(v,'session.instructions.append','The planned time for this activity is over. Let the learner finish any answer, then ask once whether they want to go on here or finish. They decide: to move on they press “'+advanceLabel(l)+'”. Do not change the activity yourself.')
 liveLanguage(v)
}
function liveSeconds(v){
 return Math.max(15,Math.ceil(v.reported||0),v.began?Math.ceil((performance.now()-v.began)/1000):0)
}
function meterLive(v,finish=false,confirmed=false){
 return api('live/meter',{request:v.uid,seconds:confirmed?v.reported:liveSeconds(v),finish,confirmed},
   {keepalive:finish,signal:AbortSignal.timeout(finish?4500:6000)})
}
function tickLive(v){
 if(voice!==v)return
 liveCaption(v)
 if(liveSeconds(v)>=v.limit)return fallbackLive(v,'LIVE_LIMIT')
 if(!v.ready)return
 // Listening to the track is not silence.
 if(recordingRuns()||reading)v.lastSpeech=performance.now()
 shareScript(v)
 if(performance.now()-v.lastSpeech>120000){
  handle('pause').catch(fail)
  notice(t('Две минуты тишины. Платная связь остановлена.','Two minutes of silence. Paid voice paused.'))
  return
 }
 if(L.kind==='intro')welcomeTick(v)
 if(L.kind==='trainer'&&v.trainerClosing&&performance.now()-v.lastSpeech>(v.phase==='speak'?12000:2200)){
  finishTrainer().catch(fail);return
 }
 if(voice!==v)return
 timeUp(v)
 if(voice!==v)return
 if(!v.pinging&&performance.now()-v.lastPing>=10000){
  v.lastPing=performance.now();v.pinging=true
  meterLive(v).then(data=>{if(data.stop)fallbackLive(v,'LIVE_LIMIT')})
    .catch(()=>fallbackLive(v,'NETWORK')).finally(()=>{v.pinging=false})
 }
}
function stopDuplex(v){
 if(v.lesson.kind==='trainer'&&L===v.lesson&&!v.switching)paused=true
 closeQuestionClock(v)
 clearInterval(v.animate);clearInterval(v.clock)
 stopSound()
 if(v.sent)try{sessionStorage.setItem('academy-call-end',Date.now())}catch{}
 for(const key of ['command','saveTimer','silence','disconnect','timeout','greeting','deadline'])clearTimeout(v[key])
 v.stream?.getTracks().forEach(tr=>tr.stop())
 v.analyserContext?.close().catch(()=>{})
 if(v.player){v.player.pause();v.player.srcObject=null}
 let resolve
 closingLive=new Promise(r=>{resolve=r})
 endingLive=v
 const finish=async(confirmed=false)=>{
  if(v.final)return
  v.final=true
  clearTimeout(v.drain)
  v.channel?.close();v.pc?.close()
  try{
   if(v.sent){
    await meterLive(v,true,confirmed)
    if(!v.exiting)info.live=(await api('status',{},{signal:AbortSignal.timeout(4000)})).live
   }
  }catch{}finally{if(endingLive===v)endingLive=null;resolve()}
 }
 v.finish=finish
 if(v.channel?.readyState==='open'&&v.ready&&!v.closed){
  try{
   v.drain=setTimeout(()=>finish(false),2100)
   v.channel.send(JSON.stringify({type:'session.close',event_id:id()}))
   if(v.exiting)finish(false)
  }catch{finish(false)}
 }else finish(!!v.closed&&v.reported>0)
 if(!v.exiting&&!v.backup&&!v.switching)liveReview(v)
 if(L===v.lesson&&!conflict&&!v.exiting)save()
}
// A page closed while the last call is still closing must report it at once.
window.addEventListener('pagehide',()=>{
 if(!endingLive)return
 endingLive.exiting=true
 endingLive.finish?.(false)
})
// Typing on the board counts as activity, so nobody is cut off mid-answer.
document.addEventListener('input',e=>{
 if(voice?.kind==='duplex'&&e.target.closest?.('.liveBoard'))voice.lastSpeech=performance.now()
})
async function fallbackLive(v,reason){
 if(voice!==v)return
 const l=L
 v.backup=true
 if(['LIVE_KEY','LIVE_ACCESS','LIVE_LIMIT','LIVE_CONFIG'].includes(reason)){
  liveUnavailable=reason
  retryTime=Date.now()+15*60000
 }
 stopVoice()
 if(!L||paused||conflict||L!==l||screen!=='lesson')return
 if(v.qa){
  if(l.kind==='demo')demoIssue=reason
  draw();notice(message(reason))
  return
 }
 if(l.kind==='demo'){
  demoIssue=reason
  draw()
  return
 }
 const why=message(reason)
 if(l.kind==='trainer'){
  paused=true;draw();notice(why);return
 }
 if(l.kind==='intro'){
  readWelcome()
  notice(why+' '+t('Обзор озвучит браузер.','The browser will read the tour.'))
  return
 }
 if(!planMode()||!cfg()){
  notice(why+' '+t('Для резерва нужен вход в ChatGPT.','Sign in to ChatGPT for backup.'));return
 }
 const last=transcriptFor(v).at(-1)
 const b=voice={kind:'turn',backup:true,cid:C.id,status:''}
 draw()
 notice(why+' '+t('Продолжаем через ChatGPT с голосом браузера.','Continuing with ChatGPT and browser speech.'))
 if(last?.role==='me'){
  // Preserve the original transcript, including the final words before disconnection.
  status(b,t('Продолжаю урок…','Resuming lesson…'),'wait')
  try{
   const reply=await liveTextRequest(v,'live_help',transcriptFor(v).slice(-7))
   if(voice!==b)return
   if(reply?.text){
    log('teacher',reply.text,{provider:'ChatGPT'})
    await save()
   }
   if(voice===b)readTurn(b,.93,(reply?.text||'')+' ',false)
  }catch{if(voice===b)readTurn(b,.93,'',false)}
 }else{
  if(last?.role==='teacher'&&last.text.includes('?')){l.question=last.text.trim();l.nextRu=''}
  draw();readTurn(b,.93,'',!last||recorded(l)&&!l.heard)
 }
}
function liveMessage(v,event){
 let e
 try{e=JSON.parse(event.data)}catch{return}
 if(v.final)return
 if(['session.closed','session.usage.updated'].includes(e.type)&&Number.isFinite(e.usage?.seconds)){
  v.reported=Math.max(v.reported,e.usage.seconds)
 }
 if(e.type==='session.closed'){
  v.closed=true
  if(v.finish){v.finish(v.reported>0);return}
  if(voice!==v)return
  if(e.reason==='content'){stopVoice();notice(message('LIVE_CONTENT'));return}
  if(e.reason==='expired'&&L.seconds>=3590){handle('pause').catch(fail);return}
  fallbackLive(v,e.reason==='expired'?'LIVE_EXPIRED':'NETWORK');return
 }
 if(voice!==v)return
 switch(e.type){
  case 'session.started':
   clearTimeout(v.timeout)
   v.ready=true;v.lastSpeech=performance.now();updateVoiceStrictness(v);paintMenus(v)
   if(v.lesson.kind==='intro')v.welcomeTime=v.lastSpeech
   livePhase(v,'listen')
   if(writingStep(L)){guideWriting(v);break}
   if(v.qa)break
   const listen=recorded(v.lesson)&&!v.lesson.heard
   if(listen){listeningCue(v);playListening(v)}
   if(v.switched){liveLanguage(v);break}
   if(listen)break
   const demoOpening=freshDemo(v.lesson)?'English café demo. Say only this first line: '+JSON.stringify(demoGreeting(v.lesson))+' Wait for the reply. Respond to one detail, explain ordering at a café with some and any, preview the six steps, then start the warm-up.':''
   v.greeting=setTimeout(()=>{
    if(voice!==v||v.qa||v.lines.me||v.lines.teacher)return
    const starter=v.lesson.zeroStart&&v.lesson.index===0&&activeTask(v.lesson).scaffold
    if(starter){
     liveSay(v,'session.instructions.append','Speak now. No small talk or check-in. '+starterCue(v.lesson,activeTask(v.lesson)),950)
     return liveLanguage(v)
    }
    const cue=v.lesson.kind==='trainer'?'Stay in the scene. Ask just the pending question and listen: '+v.lesson.question:
     v.lesson.kind==='intro'?'Open with: '+v.lesson.guide.greeting+' '+v.lesson.guide.question:
     demoOpening&&freshDemo(v.lesson)?demoOpening:'Follow the supplied openingMode. When resuming, continue the current task without a greeting. For a new lesson, greet by name and '+
     ((v.lesson.level||C.level)==='A1'?'say what this lesson teaches. No personal check-in.':'ask how their day is going.')+' Then listen.'
    liveSay(v,'session.instructions.append','Speak now. '+cue+(recorded(v.lesson)?' Do not read or reveal the listening script.':''),950)
    liveLanguage(v)
   },4800)
   break
  case 'session.input_transcript.delta':case 'session.output_transcript.delta':
   incomingText(v,e);break
  case 'session.usage.updated':
   if(v.reported>=v.limit)fallbackLive(v,'LIVE_LIMIT')
   break
  case 'session.delegation.created':liveDelegate(v,e);break
  case 'error':{
   const code=e.error?.code||''
   if(/safety|moderat|content/.test(code)){stopVoice();notice(message('LIVE_CONTENT'));return}
   if(/quota|limit|billing|credit/.test(code)){fallbackLive(v,'LIVE_LIMIT');break}
   if(!v.ready||!e.error?.client_event_id)fallbackLive(v,'LIVE_CONFIG')
   break
  }
 }
}
function gatherIce(pc){
 if(pc.iceGatheringState==='complete')return Promise.resolve()
 return new Promise((ok,reject)=>{
  const done=()=>{
   if(pc.iceGatheringState==='complete'||pc.signalingState==='closed'){
    clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',done);ok()
   }
  }
  const timer=setTimeout(()=>{pc.removeEventListener('icegatheringstatechange',done);reject(Error('NETWORK'))},10000)
  pc.addEventListener('icegatheringstatechange',done);done()
 })
}
async function beginLive(welcomeTurns=[],questionMode=false,previous=null){
 if(L.kind==='demo')demoIssue=''
 stopSound()
 clearTimeout(noticeTimer)
 $('#notice').className=''
 const v=voice={kind:'duplex',status:t('Подключаю Live…','Connecting Live…'),phase:'wait',cid:C.id,lesson:L,
   uid:id(),lines:{},from:previous?.from??L.chat.length,reported:0,spent:0,ready:false,
   muted:!!previous?.muted,switched:!!previous,invited:!!previous?.invited,
   priorSessions:previous?[...(previous.priorSessions||[]),previous.uid]:[],
   qa:previous?.qa?{...previous.qa,at:L.seconds}:questionMode?newQuestions(true):null}
 if(L.liveStageStart==null||L.liveStageIndex!==L.index){
  L.liveStageStart=L.seconds;L.liveStageIndex=L.index
 }
 draw();scrollTo(0,0)
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
  if(voice!==v){stream.getTracks().forEach(x=>x.stop());return}
  v.stream=stream
  const pc=v.pc=new RTCPeerConnection()
  const player=v.player=new Audio()
  player.autoplay=true
  pc.ontrack=e=>{
   if(voice!==v)return
   player.srcObject=e.streams[0]||new MediaStream([e.track])
   liveAudio(v,player.srcObject)
   player.play().catch(()=>{if(voice===v){if(L.kind==='demo')demoIssue='LIVE_AUDIO';stopVoice();notice(message('LIVE_AUDIO'))}})
  }
  const track=stream.getAudioTracks()[0]
  track.enabled=!v.muted
  track.onended=()=>{if(voice===v){if(L.kind==='demo')demoIssue='MIC';stopVoice();notice(message('MIC'))}}
  pc.addTrack(track,stream)
  const dc=v.channel=pc.createDataChannel('oai-events')
  dc.onmessage=e=>liveMessage(v,e)
  dc.onclose=()=>{if(voice===v)fallbackLive(v,'NETWORK');else v.finish?.(false)}
  pc.onconnectionstatechange=()=>{
   clearTimeout(v.disconnect)
   if(voice!==v)return
   if(pc.connectionState==='failed'||pc.connectionState==='closed')fallbackLive(v,'NETWORK')
   else if(pc.connectionState==='disconnected')v.disconnect=setTimeout(()=>fallbackLive(v,'NETWORK'),5000)
  }
  await pc.setLocalDescription(await pc.createOffer())
  await gatherIce(pc)
  await closingLive
  if(voice!==v)return
  if(previous&&!readyLive())throw Error('LIVE_LIMIT')
  await save()
  if(voice!==v)return
  if(previous&&L.kind==='intro'){
   const guide=await api('welcome',{cid:C.id})
   if(voice!==v)return
   L.guide=guide
  }
  v.sent=true;v.appliedStrictness=strictness()
  const connect=()=>api('ask',{request:v.uid,client:tabId(),rev,cid:C.id,lid:L.id,action:'duplex',sdp:pc.localDescription.sdp,
    demo:L.kind==='demo',intro:L.kind==='intro',questionMode,switchVoice:!!previous,welcomeTurns:L.kind==='demo'?[]:welcomeTurns.slice(-6).map(m=>({role:m.role,text:m.text.slice(-320)}))})
  const ended=callEnded()
  let r
  try{r=await connect()}catch(err){
   // Right after our own call the server may still count it as running.
   if(err.message!=='LIVE_BUSY'||voice!==v||Date.now()-ended>=60000)throw err
   await new Promise(ok=>setTimeout(ok,3000))
   await queue
   if(voice!==v)return
   r=await connect()
  }
  if(voice!==v){meterLive(v,true).catch(()=>{});return}
  v.began=v.lastPing=performance.now()
  v.limit=r.limit;v.budget=r.budget;v.spent=r.spent
  v.clock=setInterval(()=>tickLive(v),1000)
  v.deadline=setTimeout(()=>fallbackLive(v,'LIVE_LIMIT'),v.limit*1000)
  v.timeout=setTimeout(()=>fallbackLive(v,'NETWORK'),22000)
  await pc.setRemoteDescription({type:'answer',sdp:r.sdp})
 }catch(err){
  if(voice!==v)return
  if(['NotAllowedError','NotFoundError','NotReadableError'].includes(err.name)){
   if(L.kind==='demo')demoIssue='MIC'
   stopVoice();notice(message('MIC'));return
  }
  if(['CONFLICT','SAVE','BUSY','REPEAT'].includes(err.message)){stopVoice();fail(err);return}
  if(err.message==='LIVE_BUSY'){
   // Another window is talking. Nothing was started here; keep the lesson as it is.
   v.sent=false
   if(L.kind==='demo')demoIssue=err.message
   stopVoice();draw();notice(message(err.message));return
  }
  await fallbackLive(v,err.message||'NETWORK')
 }
}

