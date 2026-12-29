let voice=null,reading=null
function paintVoice(){
 if($('#callStage')){paintCall();return}
 const panel=$('#voice')
 if(!panel)return
 const live=S.mode==='api'&&S.voice==='live',v=voice
 if(L.kind==='demo'&&planMode()&&!v&&!readyLive()){
  panel.innerHTML=B('live-settings',t('Настройки Live','Live settings'),'Settings','outline wide mt')+
   (cfg()?B('demo-backup',t('Резерв · голос браузера','Backup · browser voice'),'Mic','smallbtn wide mt',paused||L.pending?'disabled':''):'')
  return
 }
 if(webMode()&&!v){
  panel.innerHTML=webControls()
  if($('#dictate'))$('#dictate').disabled=!!L.pending
  return
 }
 if(planMode()&&!cfg()&&!v&&!readyLive()){
  panel.innerHTML=`<div class="mt">${signinButton()}</div>${!L.pending&&!paused&&L.kind!=='free'?B('plan-practice',t('Голос без ИИ','Voice without AI'),'Mic','outline wide mt'):''}`
  if($('#dictate'))$('#dictate').disabled=!!L.pending
  return
 }
 panel.innerHTML=`${v?`<div class="activeMic"><span class="green bold">${I('AudioLines')} ${v.muted?t('Микрофон выкл.','Muted'):h(v.status)}</span>
 <div class="row wrap mt">${v.kind==='live'&&v.stream?iconBtn('mute',v.muted?'MicOff':'Mic',t('Микрофон','Microphone')):''}${B('endvoice',t('Остановить','Stop'),'PhoneOff','danger fill')}</div></div>`:
 B('voice',t('Разговор','Talk')+(readyLive()?' · Live':''),'Mic','primary wide mt',paused||L.pending?'disabled':'')}
 <small class="mt" style="display:block">${v?.kind==='dictate'?t('Диктовка браузера','Browser dictation'):live?'OpenAI Realtime':readyLive()?'GPT-Live 1.2 · '+livePrice():t('Браузер · по очереди','Browser · turn-based')}</small>
 ${!v&&!readyLive()?liveLink():''}
 ${live&&!v&&!L.pending&&!paused?B('pronounce',t('Произношение','Pronunciation'),'AudioLines','smallbtn mt'):''}
 ${L.liveText&&!L.pending&&!paused?B('reviewlive',t('Разобрать разговор','Review dialogue'),'NotebookPen','outline wide mt'):''}`
 if($('#dictate'))$('#dictate').disabled=!!v||!!L.pending
}
function status(v,text,phase='wait'){if(voice===v){v.status=text;v.phase=phase;paintVoice()}}
function stopSound(){
 if(typeof stopRecordingPlayback==='function')stopRecordingPlayback()
 if(reading){reading.onend=reading.onerror=null;reading=null}
 window.speechSynthesis?.cancel()
}
function speak(text,rate=.93,end=()=>{},locale=C.locale){
 stopSound()
 if(!window.speechSynthesis||!text){stopVoice();notice(message('TTS'));return}
 const u=new SpeechSynthesisUtterance(text)
 reading=u;u.lang=locale;u.rate=rate
 const voices=speechSynthesis.getVoices().filter(x=>x.lang.replace('_','-').toLowerCase()===locale.toLowerCase())
 u.voice=voices.find(x=>x.localService)||voices[0]||null
 u.onend=()=>{if(reading===u){reading=null;end()}}
 u.onerror=()=>{if(reading===u){reading=null;stopVoice();notice(message('TTS'))}}
 speechSynthesis.speak(u)
}
function stopVoice(){
 const v=voice
 if(!v)return
 voice=null
 if(v.kind==='duplex'){
  stopDuplex(v)
  if($('#callStage'))queueMicrotask(()=>{if(!voice&&L&&screen==='lesson'&&$('#callStage'))draw()})
  return
 }
 clearTimeout(v.timeout)
 if(v.kind==='live'&&busy)cancel()
 endRecording(v)
 v.analyserContext?.close().catch(()=>{})
 v.stream?.getTracks().forEach(track=>track.stop())
 v.channel?.close();v.pc?.close()
 if(v.player){v.player.pause();v.player.srcObject=null}
 if(v.since)api('time',{cid:v.cid,seconds:Math.round((Date.now()-v.since)/1000)},{keepalive:true}).catch(()=>{})
 stopSound();paintVoice();v.closed?.()
 if($('#callStage'))queueMicrotask(()=>{if(!voice&&L&&screen==='lesson'&&$('#callStage'))draw()})
}
function toggleMute(){
 if(!voice?.stream)return
 voice.muted=!voice.muted
 voice.stream.getAudioTracks().forEach(x=>x.enabled=!voice.muted)
 paintVoice()
}
let resumeCall='',localSpeech=false
const mascotArt={}
async function updateFox(){
 const node=$('.callFox, .teacherPic')
 if(!node||!S.mascot)return
 try{
  const kind=mascot()
  mascotArt[kind]??=fetch('/'+kind+'.svg').then(r=>r.text())
  const svg=await mascotArt[kind]
  if(!node.isConnected||!svg.startsWith('<svg'))return
  node.innerHTML=svg
  node.classList.toggle('mia',!!voiceOptions&&liveStyle().persona==='mia')
  node.style.backgroundImage='none'
 }catch{}
}
function updateVoiceStrictness(v){
 if(!v||voice!==v||v.channel?.readyState!=='open'||!v.ready||v.appliedStrictness===strictness())return
 const n=strictness()
 const rule=correctionPolicies[n-1]||('Correction strictness '+n+'/5. '+strictTips()[n-1])
 const instruction='Replace the previous correction policy. Apply silently from the next learner turn. '+rule
 if(v.kind==='duplex'){
  const sentences=instruction.split(/(?<=[.!?])\s+/)
  let chunk=''
  for(const sentence of sentences){
   if(chunk.length+sentence.length>470){liveSend(v,'session.instructions.append',chunk);chunk=''}
   chunk+=sentence+' '
  }
  if(chunk.trim())liveSend(v,'session.instructions.append',chunk.trim())
 }
 else if(v.kind==='live'&&v.instructions){
  const updated=v.instructions.replace(correctionPolicies[v.initialStrictness-1]||'',rule)
  v.channel.send(JSON.stringify({type:'session.update',session:{type:'realtime',instructions:updated}}))
 }
 v.appliedStrictness=n
}
function conversationView(){
 const v=voice
 const intro=L.kind==='intro'
 const training=L.kind==='trainer'
 const guided=!intro&&!training&&L.kind!=='free'&&!L.done&&!v.finishing
 const last=L.chat.filter(x=>x.role==='me').at(-1)
 const menus=v.kind==='duplex'?liveMenus(v):''
 const stage=`<section id="callStage" class="card" data-phase="${v.phase||'wait'}">
 <div class="callBadge">${v.kind==='duplex'?liveName()+' · GPT-Live 1.2':v.kind==='practice'?t('Практика без проверки','Ungraded practice'):v.backup?t('ChatGPT · резерв','ChatGPT · backup'):h(v.kind==='live'?'OpenAI Realtime':tutorName())} · ${intro?t('Русский','English'):h(C.language)+' · '+h(L.level||C.level)}</div>
 ${v.kind==='duplex'?`<small class="liveStage">${training?t('Тренажёр','Practice'):intro?t('Без оценки','Ungraded'):L.coach?t('Первые фразы','First phrases'):L.kind==='free'?t('Свободный разговор','Free conversation'):h(stageName(L,L.index))} · <span id="liveSpend"></span></small>`:''}
 <div class="callActor">${S.mascot?'<div class="callFox"></div>':I('AudioLines',68)}</div>
 <div class="callStatus" role="status"><span class="bars"><i></i><i></i><i></i><i></i><i></i></span> <span id="speechState"></span></div>
 <div class="callText">
 <p id="previous">${last?h(C.name)+' — '+h(last.text.slice(-250)):''}</p>
 <p id="teacherReply"></p><h2>${v.finishing?t('Занятие завершено','Lesson complete'):h(v.checkIn||L.question)}</h2>
 <p id="spokenTranslation"></p>
 <p id="recognized" aria-live="polite"></p></div>
 ${intro?welcomeButton():''}
 <div id="voice"></div>
 ${intro||v.finishing||v.kind==='practice'||L.coach?'':strictControl()}
 <small id="callHelp">${v.finishing?t('Прогресс сохранён','Progress saved'):v.kind==='live'?t('Можете перебить преподавателя.','Interrupt at any time.'):t('Отвечайте, когда появится «Слушаю». В конце фразы сделайте паузу.','Speak when you see “Listening”. Pause when you’ve finished.')}</small>
 </section>`
 const board=training?trainerBoard(L):guided?`<aside class="card liveBoard"><h2>${stageName(L,L.index)}</h2>${exercise(L)}</aside>`:L.coach?`<aside class="card liveBoard" id="coachBoard">${coachBoard(L)}</aside>`:''
 if(!bookView())return `${menus}${guided?lessonTools(L):''}<div class="callLayout${training?' trainerLayout':''}${board?'':' alone'}">${stage}${board}</div>`
 const notes=intro?`<h1>${h(L.title)}</h1><div class="welcomeFacts mt">${L.guide.details.map(line=>`<p>${h(line)}</p>`).join('')}</div>`:`<h1>${h(L.title)}</h1><p class="break mt">${h(L.done&&L.summary||trGoal(L))}</p>`
 return spread((guided?`<div class="pageTools">${lessonTools(L)}</div>`:'')+pageBody(board||notes),pageBody(menus+stage),'calling')
}
function paintCall(){
 const v=voice,stage=$('#callStage')
 if(!stage||!v)return
 stage.dataset.phase=v.phase||'wait'
 $('#speechState').textContent=v.status
 if(v.kind==='duplex')return paintDuplex(v)
 $('#teacherReply').textContent=v.feedback||''
 $('#spokenTranslation').textContent=v.translation||''
 if(v.phase==='listen'&&v.kind!=='live'&&C.locale.toLowerCase().startsWith('en')){
  $('#callHelp').textContent=t('Можно сказать «Repeat», «Translate» или «Pause».','You can say “Repeat”, “Translate” or “Pause”.')
 }
 if(v.finishing){
  $('#voice').innerHTML=B('endvoice',t('Итоги урока','Lesson summary'),'NotebookPen','primary')
  return
 }
 if(v.latest)$('#recognized').textContent=v.latest
 const buttons=v.kind==='live'?iconBtn('mute',v.muted?'MicOff':'Mic',t('Микрофон','Microphone')):
 B('call-slower',t('Медленнее','Slower'),'Turtle','outline',busy||v.phase==='wait'?'disabled':'')+
 B('call-now',v.phase==='listen'?t('Готово','Done speaking'):v.phase==='quiet'?t('Повторить ответ','Try again'):t('Моя очередь','My turn'),v.phase==='listen'?'Check':'Mic','primary',busy||v.phase==='wait'?'disabled':'')
 $('#voice').innerHTML=(L.kind==='free'?'':backStage(L))+buttons+B('endvoice',t('Остановить','Stop'),'PhoneOff','danger')
}
function endRecording(v){
 v.finishAudio=null
 if(v.rec){
  v.rec.onend=v.rec.onresult=v.rec.onerror=null
  try{v.rec.abort()}catch{}
  v.rec=null
 }
 clearTimeout(v.delay)
 v.audioStop?.()
 v.audioStop=null
}
function callControl(action){
 if(!voice||busy)return
 const v=voice
 if(action==='call-now'&&v.phase==='listen'){
  if(v.finishAudio)return v.finishAudio()
  if(v.finalText)return acceptSpeech(v,v.finalText)
  v.rec?.stop();return
 }
 endRecording(v);stopSound()
 if(action==='call-slower')readTurn(v,.7)
 else listenBrowser(v)
}
function beginPractice(){
 if(!L||paused||voice||busy||L.pending||L.done)return
 if(L.kind==='free')return connectPrompt()
 if(L.draft.trim())return notice(t('Сначала отправьте или очистите черновик.','Send or clear the draft first.'))
 stopSound()
 const v=voice={kind:'practice',status:'',cid:C.id}
 draw()
 readTurn(v,.93,preferredName()&&C.locale.startsWith('en')?'Hello, '+preferredName()+'. ':'')
}
const hasVoice=locale=>!!window.speechSynthesis?.getVoices().some(x=>x.lang.replace('_','-').toLowerCase()===locale.toLowerCase())
function missedTurn(v){
 if(voice!==v)return
 endRecording(v)
 if(v.turn){v.closed=null;stopVoice();return v.turn('')}
 if(v.kind==='dictate'){stopVoice();notice(t('Не расслышал ответ.','No speech detected.'));return}
 v.missed=(v.missed||0)+1
 const msg=t('Не расслышал. Повторите, пожалуйста.','I missed that. Please try again.')
 if(v.missed>1){
  v.missed=0
  status(v,t('Микрофон выключен. Нажмите «Повторить ответ».','Microphone off. Select “Try again”.'),'quiet')
  return
 }
 status(v,msg,'speak')
 const base=needsSupport(L)?baseLocale():''
 if(/^(ru|en)/i.test(base)&&hasVoice(base))speak(/^ru/i.test(base)?'Извините, повторите, пожалуйста.':'Sorry, could you say that again?',.89,()=>listenBrowser(v),base)
 else if(C.locale.toLowerCase().startsWith('en'))speak('Sorry, could you say that again?',.89,()=>listenBrowser(v))
 else readTurn(v,.8)
}
async function listenWindows(v){
 if(voice!==v)return
 if(!C.locale.toLowerCase().startsWith('en')||!window.AudioWorkletNode){stopVoice();notice(message('VOICE'));return}
 const controller=new AbortController()
 let stream,ctx,mic,source,ended=false
 const closeMic=()=>{
  stream?.getTracks().forEach(track=>track.stop())
  mic?.disconnect();source?.disconnect()
  if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{})
  mic=null;source=null;stream=null;ctx=null
 }
 v.audioStop=()=>{ended=true;controller.abort();closeMic()}
 try{
  stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
  if(ended||voice!==v){closeMic();return}
  ctx=new AudioContext({sampleRate:16000})
  await ctx.audioWorklet.addModule('/mic.js')
  if(ended||voice!==v)return
  source=ctx.createMediaStreamSource(stream)
  mic=new AudioWorkletNode(ctx,'academy-mic')
  source.connect(mic);mic.connect(ctx.destination)
  await ctx.resume()
  if(ended||voice!==v)return
  status(v,t('Слушаю · Windows','Listening · Windows'),'listen')
  const frames=[]
  let started=false,quiet=0,noise=.002
  v.finishAudio=async()=>{
   if(ended)return
   ended=true;closeMic();v.finishAudio=null
   if(!started)return missedTurn(v)
   status(v,t('Распознаю…','Transcribing…'),'wait')
   const pcm=new Int16Array(frames.length*1024+12800)
   frames.forEach((f,i)=>pcm.set(f.map(n=>Math.max(-32767,Math.min(32767,n*32767))),i*1024))
   try{
    const res=await fetch('/api/speech',{method:'POST',headers:{'X-Academy':$('meta[name=token]').content,'Content-Type':'application/octet-stream'},body:pcm,signal:controller.signal})
    const data=await res.json()
    if(voice!==v)return
    if(!res.ok)throw Error(data.error||'VOICE')
    if(!data.text||data.confidence<.35)return missedTurn(v)
    await acceptSpeech(v,data.text)
   }catch(err){if(voice===v){stopVoice();fail(err)}}
  }
  mic.port.onmessage=event=>{
   if(ended||voice!==v)return
   const f=event.data
   frames.push(f)
   const level=Math.sqrt(f.reduce((sum,n)=>sum+n*n,0)/f.length)
   if(level>Math.max(.009,noise*3)){started=true;quiet=0}
   else{quiet++;if(!started)noise=noise*.9+level*.1}
   if((started&&quiet>19)||(!started&&quiet>225)||frames.length>744)v.finishAudio()
  }
 }catch(err){
  if(voice===v){stopVoice();notice(message(err.name==='NotAllowedError'?'MIC':'VOICE'))}
 }
}
function listenBrowser(v){
 if(voice!==v)return
 v.latest='';v.finalText=''
 if($('#recognized'))$('#recognized').textContent=''
 const Rec=window.SpeechRecognition||window.webkitSpeechRecognition
 if(!Rec||localSpeech)return listenWindows(v)
 const rec=v.rec=new Rec()
 rec.lang=C.locale;rec.continuous=true;rec.interimResults=true
 status(v,t('Слушаю…','Listening…'),'listen')
 rec.onresult=e=>{
  if(voice!==v||v.rec!==rec)return
  const all=Array.from(e.results)
  const text=all.map(r=>r[0].transcript.trim()).join(' ').trim()
  if($('#recognized'))$('#recognized').textContent=text
  clearTimeout(v.delay)
  v.finalText=all.filter(r=>r.isFinal).map(r=>r[0].transcript).join(' ').trim()
  if(v.finalText&&all.every(r=>r.isFinal))v.delay=setTimeout(()=>acceptSpeech(v,v.finalText),1050)
 }
 rec.onend=()=>{
  if(voice!==v||v.rec!==rec)return
  if(v.finalText)return acceptSpeech(v,v.finalText)
  missedTurn(v)
 }
 rec.onerror=e=>{
  if(voice!==v||v.rec!==rec)return
  if(e.error==='no-speech')return missedTurn(v)
  if(['network','service-not-allowed','language-not-supported'].includes(e.error)&&C.locale.toLowerCase().startsWith('en')){
   endRecording(v);localSpeech=true;listenWindows(v);return
  }
  stopVoice();notice(message(['not-allowed','audio-capture'].includes(e.error)?'MIC':'VOICE'))
 }
 try{rec.start()}catch{stopVoice();notice(message('MIC'))}
}
async function resumeAnswer(){
 if(!L?.pending||!cfg()||voice||busy||paused||submitting)return
 const v=voice={kind:'turn',cid:C.id,status:''}
 draw()
 return acceptSpeech(v,L.pending.text,true)
}
async function translateTurn(v){
 const l=L,task=activeTask(l)
 status(v,t('Перевожу…','Translating…'),'wait')
 let translation=l.ru||(l.question===task.ask?task.ru:'')
 if(!translation&&v.kind!=='practice')translation=(await ask('help')).text
 if(voice!==v||L!==l)return
 if(!translation)return readTurn(v,.75)
 l.ru=v.translation=translation
 l.hint=true
 await save()
 if(voice!==v||L!==l)return
 const locale=L.kind==='demo'?'ru-RU':baseLocale()
 if(!hasVoice(locale)){
  return readTurn(v,.83)
 }
 status(v,t('Перевод','Translation'),'speak')
 speak(translation,.95,()=>listenBrowser(v),locale)
}
async function acceptSpeech(v,text,retry=false){
 if(voice!==v||v.processing||!text?.trim())return
 if(v.turn){v.closed=null;stopVoice();return v.turn(text.trim())}
 v.missed=0
 v.processing=true
 endRecording(v)
 text=text.trim().slice(0,6000)
 try{
  if(v.kind==='dictate'){L.draft=(L.draft+' '+text).trim();L.dictated=true;stopVoice();save();draw();return}
  if(!retry&&/^(pause|stop|пауза|стоп)[.!]?$/i.test(text)){await handle('pause');return}
  if(!retry&&/^(repeat|slower|повтори|медленнее)(,? please)?[.!?]?$/i.test(text)){readTurn(v,.7);return}
  if(!retry&&/^(translate|translation|перевод|переведи)(,? please)?[.!?]?$/i.test(text)){await translateTurn(v);return}
  v.latest=text
  v.translation=''
  status(v,v.kind==='practice'?t('Сохраняю…','Saving…'):t('Обдумываю ответ…','Thinking…'),'wait')
  const pos=L.index
  if(v.checkIn){
   const reply=await ask('demo_reply',{topic:v.checkIn,answer:text})
   if(voice!==v||!L||L.index!==pos)return
   log('teacher',v.checkIn)
   log('me',text,{spoken:true})
   log('teacher',reply.text)
   v.checkIn=''
   await save()
   if(voice!==v)return
   draw()
   return readTurn(v,.93,reply.text+' ')
  }
  await submit(text,true)
  if(voice!==v||!L)return
  const feedback=v.kind==='practice'?'':L.chat.filter(x=>x.role==='teacher').at(-1)?.text||''
  v.latest=''
  if(L.done){
   v.feedback=feedback
   if(!feedback)return stopVoice()
   status(v,t('Говорю…','Speaking…'),'speak')
   speak(feedback,.93,()=>{if(voice===v)stopVoice()})
   return
  }
  readTurn(v,.93,feedback+' ',pos!==L.index)
 }catch(err){if(voice===v){stopVoice();fail(err)}}finally{v.processing=false}
}
function readTurn(v,speed=.93,prefix='',include=true){
 if(voice!==v)return
 v.feedback=prefix.trim()
 v.latest=''
 if($('#recognized'))$('#recognized').textContent=''
 status(v,t('Говорю…','Speaking…'),'speak')
 const task=activeTask(L)
 if(task.scaffold&&!v.checkIn&&!L.chat.some(m=>m.role==='me'&&(m.stage??0)===0)){
  return speakScaffold(L,speed,()=>{if(voice===v)listenBrowser(v)})
 }
 const l=L
 if(include&&recorded(l)){
  const play=()=>playRecording(l,speed,()=>{
   if(voice!==v)return
   l.heard=true
   speakTurn(v,'',v.checkIn||l.question,speed,()=>listenBrowser(v))
  })
  return prefix.trim()?speak(prefix,speed,()=>{if(voice===v&&L===l)play()}):play()
 }
 speakTurn(v,prefix,((include&&task.audio)?task.audio+' ':'')+(v.checkIn||L.question),speed,()=>{
  if(include&&task.audio)L.heard=true
  listenBrowser(v)
 })
}
// At A1 and A2 the explanation-language wording comes first, in its own voice.
function speakTurn(v,prefix,text,speed,end){
 const l=L,task=activeTask(l),locale=baseLocale()
 const help=!v.checkIn&&needsSupport(l)&&hasVoice(locale)?(l.question===task.ask?task.ru:l.nextRu):''
 const then=next=>()=>{if(voice===v&&L===l)next()}
 if(!help)return speak(prefix+text,speed,()=>{if(voice===v)end()})
 const explain=()=>speak(help,speed,then(()=>speak(text,speed,then(end))),locale)
 if(prefix.trim())speak(prefix,speed,then(explain))
 else explain()
}
function dictate(){
 if(!L||voice||L.pending||busy)return
 stopSound()
 voice={kind:'dictate',status:''}
 listenBrowser(voice)
}
async function startVoice(pronounce=false,welcomeTurns=[],demoBackup=false){
 if(webMode())return webLesson(pronounce?'pronounce':'talk')
 if(!L||voice||busy||paused)return
 if(L.pending){
  if(planMode()&&cfg()&&L.pending.spoken)return resumeAnswer()
  return notice(t('Сначала проверьте сохранённый ответ.','Check the saved answer first.'))
 }
 if(!demoBackup&&readyLive()&&(!L.draft.trim()||writingStep(L)))return beginLive(welcomeTurns)
 if(L.draft.trim())return notice(t('Сначала отправьте или очистите черновик.','Send or clear the draft first.'))
 if(L.kind==='demo'&&planMode()&&!demoBackup){draw();return}
 const live=S.mode==='api'&&S.voice==='live'
 if(live?!info.keys.OpenAI:!cfg())return connectPrompt()
 if(liveEnabled())notice(t('Live недоступен. Разговор через ChatGPT с голосом браузера.','Live unavailable. Using ChatGPT with browser speech.'))
 if(!S.consent)S.consent={}
 const consent=C.id+(live?'live':'turn'+S.provider)
 if(!planMode()&&!S.consent[consent]){
  const msg=live?t('Начать платный голосовой сеанс OpenAI? В сервис отправятся речь и контекст текущего урока.','Start a paid OpenAI voice session? Audio and current lesson context will be shared.'):t('Браузер может отправлять звук для распознавания. Текст реплик и контекст урока получит ','Your browser may process speech remotely. Text and lesson context will be sent to ')+S.provider+t('. Запросы платные.','. API charges apply.')
  if(!confirm(msg))return
  S.consent[consent]=true
  await save()
 }
 stopSound()
 const v=voice={kind:live?'live':'turn',backup:liveEnabled(),cid:C.id,status:t('Подключаю…','Connecting…')}
 if(demoBackup&&freshDemo(L))v.checkIn=demoGreeting(L)
 draw();scrollTo(0,0)
 if(!live){
  const intro=!v.checkIn&&!L.chat.length&&preferredName()&&C.locale.startsWith('en')?'Hi, '+preferredName()+'. ':''
  readTurn(v,.93,intro);return
 }
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
  if(voice!==v){stream.getTracks().forEach(x=>x.stop());return}
  v.stream=stream
  const pc=v.pc=new RTCPeerConnection(),player=v.player=new Audio()
  player.autoplay=true
  pc.ontrack=e=>{
   if(voice!==v)return
   player.srcObject=e.streams[0]||new MediaStream([e.track])
   player.play().catch(()=>{if(voice===v){stopVoice();notice(message('TTS'))}})
  }
  pc.addTrack(stream.getAudioTracks()[0],stream)
  const dc=v.channel=pc.createDataChannel('oai-events')
  const disconnected=()=>{
   if(voice!==v)return
   stopVoice();save();draw();notice(message('VOICE'))
  }
  const seen=new Set()
  let current='',interrupted=false
  function record(role,text,e){
   const token=e.item_id||e.event_id
   if(!text?.trim()||seen.has(token))return
   seen.add(token)
   log(role,text,{live:true})
   L.liveText=((L.liveText||'')+(role==='me'?'Student: ':'Tutor: ')+text+'\n').slice(-8400)
   save();paintVoice()
   if($('.journal')){
    const b=document.createElement('div')
    b.className='bubble '+role;b.textContent=text
    $('.journal').append(b);$('.journal').scrollTop=999999
   }
  }
  dc.onmessage=event=>{
   if(voice!==v)return
   const e=JSON.parse(event.data)
   switch(e.type){
    case 'session.created':
     clearTimeout(v.timeout);v.since=Date.now();v.ready=true;updateVoiceStrictness(v)
     status(v,t('На связи','Connected'))
     if(recorded(L)){
      playRecording(L,1,()=>{if(voice===v)dc.send(JSON.stringify({type:'response.create'}))})
     }else dc.send(JSON.stringify({type:'response.create'}))
     break
    case 'response.created':interrupted=false;current='';break
    case 'input_audio_buffer.speech_started':
     interrupted=true;current='';status(v,t('Слушаю…','Listening…'),'listen');break
    case 'output_audio_buffer.started':status(v,t('Говорю…','Speaking…'),'speak');break
    case 'response.output_audio_transcript.done':
     if(!interrupted)current=e
     break
    case 'output_audio_buffer.stopped':
     if(current&&!interrupted){record('teacher',current.transcript,current);if(L.index===2)L.heard=true}
     current='';status(v,t('Слушаю…','Listening…'),'listen');break
    case 'output_audio_buffer.cleared':current='';break
    case 'conversation.item.input_audio_transcription.completed':
     if(/^(pause|пауза|stop|стоп)[.!]?$/i.test(e.transcript?.trim())){handle('pause');return}
     record('me',e.transcript,e);break
    case 'conversation.item.input_audio_transcription.failed':notice(t('Фразу не удалось распознать.','Could not transcribe this turn.'));break
    case 'error':disconnected();break
   }
  }
  dc.onclose=disconnected
  pc.onconnectionstatechange=()=>{if(['failed','closed','disconnected'].includes(pc.connectionState))disconnected()}
  await pc.setLocalDescription(await pc.createOffer())
  if(voice!==v)return
  v.appliedStrictness=v.initialStrictness=strictness()
  const {sdp,instructions}=await ask('live',{sdp:pc.localDescription.sdp,pronounce})
  v.instructions=instructions
  if(voice!==v)return
  v.timeout=setTimeout(disconnected,22000)
  await pc.setRemoteDescription({type:'answer',sdp})
 }catch(err){
  if(voice===v){
   stopVoice()
   if(['NotAllowedError','NotFoundError','NotReadableError'].includes(err.name))notice(message('MIC'))
   else fail(err)
  }
 }
}
