let contentDialog=null

const contentApi=(action,data={})=>api('content/'+action,{cid:C.id,...data})
const contentAction=(action,job,data={})=>contentApi(action,{job:job.id,...job.cid?{cid:job.cid}:{},...data})
const builds=new Map() // drafts whose sections this page is requesting now, with or without the window
let drafts={cid:'',list:[]},retryPause=8000

function showPrompt(record,field='contentPrompt'){
 const delivery=record.sent?.length
   ?t('Передано','Sent')+' · '+h(record.sent.at(-1))
   :t('Предпросмотр','Preview')
 const files=record.files||record.rules?.files
 return `<details class="transfer"><summary>${t('Точный запрос','Exact prompt')} · ${record.step?h(contentStepName(record.step))+' · ':''}${delivery}</summary>
 <textarea id="${field}" rows="7" readonly>${h(record.prompt)}</textarea>
 ${files?.length?`<small>${t('Составлен по файлам правил','Made from the rule files')} · ${files.map(h).join(', ')}</small>`:''}
 <div class="row wrap">${B('content-copy:'+field,t('Копировать запрос','Copy prompt'),'FileText','smallbtn')}
 ${files?.length?B('content-rules',t('Открыть папку правил','Open rules folder'),'FolderOpen','smallbtn'):''}</div></details>`
}

const contentParts={
 words:['Слова и разминка','Words and warm-up'],grammar:['Грамматика','Grammar'],listening:['Аудирование','Listening'],
 speaking:['Разговор','Speaking'],reading:['Чтение и письмо','Reading and writing'],review:['Проверка','Check'],
 activation:['Короткий урок','Short lesson'],set:['Слова для диктанта','Words for the dictation'],
 language:['Слова и грамматика','Words and grammar'],skills:['Аудирование, разговор и чтение','Listening, speaking and reading']
}
const contentPart=part=>contentParts[part]?t(...contentParts[part]):part
function contentStepName(step){
 if(step==='outline')return t('План уроков','Lesson outline')
 if(step==='plan')return t('Проверка плана','Plan check')

 const [n,part]=step.split('-')
 if(part==='set')return contentPart(part)
 if(part==='activation')return t('После урока ','After lesson ')+n+' · '+contentPart(part)
 return t('Урок ','Lesson ')+n+' · '+contentPart(part)
}

function contentHistory(records){
 if(!records.length)return ''
 return `<details class="transfer"><summary>${t('История запросов','Prompt history')} · ${records.length}</summary>
 ${records.map((r,n)=>B('content-record:'+n,h(contentStepName(r.step))+(r.attempt>1?' · '+t('попытка ','try ')+r.attempt:'')+' · '+
  (r.sent?.length?t('Передано','Sent'):t('Предпросмотр','Preview')),'FileText','smallbtn')).join('')}
 <div id="contentRecord"></div></details>`
}

function contentSourceCard(source){
 const link=(url,label)=>typeof url==='string'&&/^https:\/\/[^\s]+$/i.test(url)
  ?`<a href="${h(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`:''
 return `<details class="wordHelp"><summary>${h(source.title)}</summary>
 <p>${h(source.attribution)} · ${h(source.usage_terms)}</p>
 <p>${[link(source.source_url,t('Источник','Source')),link(source.audio_url||source.player_url,t('Запись','Recording')),
 link(source.transcript_url,t('Текст записи','Transcript')),link(source.exercise_url,t('Упражнение','Exercise')),
 link(source.rights_url,t('Условия','Rights'))].filter(Boolean).join(' · ')}</p>
 ${source.objectives?.map(item=>`<p>${h(item)}</p>`).join('')||''}
 ${source.question_anchors?.map(item=>`<p>${h(item.question)}</p><details><summary>${t('Ответ','Answer')}</summary><p>${h(item.answer)} · ${h(item.anchor)}</p></details>`).join('')||''}
 ${source.writing_task?`<p>${h(source.writing_task)}</p>`:''}
 </details>`
}

const draftTitle=job=>job.replace?t('Обновление урока','Update lesson'):job.single?t(...singleNames[job.single]):job.custom?t('Урок на свою тему','Custom lesson'):
 job.length?programmeLabel(job):t('Новая программа','New programme')

// The lesson to begin a new programme with, until any of its lessons has been opened.
function firstLesson(job){
 const own=job.added?.includes(1)&&(job.cid||C.id)===C.id?C.lessons.filter(l=>l.programme?.id===job.id):[]
 return own.some(l=>l.started||l.done)?null:own[0]
}
const beginButton=job=>firstLesson(job)?B('start:'+firstLesson(job).id,t('Начать урок','Start lesson'),'Play','outline'):''

// The lessons can be written by another model than the tutor: any that the connected services offer.
const loadWriters=()=>webMode()?null:api('writers').catch(()=>null)
function writerHint(x){
 if(!x)return ''
 const level=x.best?t('Рекомендуем: самая сильная модель сервиса, ошибок в уроках меньше.','Recommended: the strongest model of this service, fewest mistakes in lessons.'):
  x.tier>2?t('Сильная модель. Обычно быстрее и дешевле самой старшей.','A strong model, usually faster and cheaper than the top one.'):
  x.tier?t('Облегчённая модель. Для программы лучше взять модель уровнем выше.','A lighter model. For a programme, a higher tier is the better choice.'):''
 return level+' '+(x.mode==='plan'?t('Расходует лимит подписки ChatGPT.','Uses your ChatGPT plan allowance.'):x.mode==='claude'?t('Расходует лимит вашей подписки Claude.','Uses your Claude plan allowance.'):
  t('Запросы оплачиваются через ваш API-ключ, старшие модели стоят дороже.','Requests are billed to your API key, higher tiers cost more.'))
}
function writerField(list,selected=list?.selected){
 if(!list)return ''
 const groups=[...new Set(list.models.map(x=>x.provider+'|'+x.mode))],now=list.models.find(x=>x.value===selected)
 return `${list.models.length?`<label>${t('Модель для создания уроков','Model that writes the lessons')}<select name="writer" required>${now?'':`<option value="">${t('Выберите модель','Choose a model')}</option>`}
 ${groups.map(g=>`<optgroup label="${g.split('|')[0]} · ${g.endsWith('api')?t('платный API','paid API'):t('по подписке','your plan')}">${list.models.filter(x=>x.provider+'|'+x.mode===g).map(x=>
  `<option value="${h(x.value)}" ${x===now?'selected':''}>${h(x.name)}${x.best?' ★ '+t('рекомендуем','recommended'):''}</option>`).join('')}</optgroup>`).join('')}</select></label>
 <small id="writerHint">${writerHint(now)}</small>`:''}${list.claude?'':`<div>${B('content-claude',t('Подключить Claude','Connect Claude'),'Link2','smallbtn')}</div>`}`
}
function watchWriter(list,changed=()=>{}){
 const field=dialog.querySelector('[name=writer]')
 if(field)field.onchange=()=>{$('#writerHint').textContent=writerHint(list.models.find(x=>x.value===field.value));changed(field.value)}
}
const claudeRow=()=>{
 const state=claudePlan()?t('подписка подключена','subscription connected'):info.keys?.Claude?t('платный API подключён','paid API connected'):''
 return `<div class="spread wrap"><span>Claude · ${state||t('не подключён','not connected')}</span>
 ${B('content-claude',state?t('Изменить','Change'):t('Подключить Claude','Connect Claude'),'Link2','smallbtn')}</div>
 <small id="claudeNeeds">${t('Для Claude по подписке на этом компьютере должна быть установлена программа Claude Code.','Claude with your subscription requires the Claude Code app installed on this computer.')}</small>`
}
let generationCustom=false,generationCourse=null,generationLevel='',claudeBack=null,claudeWaits=false
// Two ways: the learner's own subscription through the program Claude Code, or a paid key. Nothing is used before a click here.
async function connectClaude(back){
 const form=dialog.open&&dialog.querySelector('form'),writer=form?.querySelector('[name=writer]'),state=contentDialog
 if(form?.querySelector('[name=topic]')){
  const kept=new FormData(form),custom=generationCustom,base=generationCourse,level=generationLevel
  claudeBack=()=>openContentGeneration(custom,kept,null,base,level)
 }else claudeBack=writer&&state?()=>renderContentGeneration(state.job):planMode()&&!info.plan?.connected?useClaude:()=>settings()
 claudeWaits=!!back
 if(back)claudeBack=back
 notice(t('Проверяю подключение Claude…','Checking the Claude connection…'))
 await claudeCheck()
 $('#notice').className=''
 showClaude()
}
async function claudeCheck(act='check'){
 info=await api('claude',{act})
 paintLook()
}
function showClaude(){
 const c=info.claude||{},plan=c.plan?' · '+h(c.plan[0].toUpperCase()+c.plan.slice(1)):''
 const command='irm https://claude.ai/install.ps1 | iex'
 const state=c.connected?`<div class="note"><span class="green bold">${I('CheckCircle2')} Claude${plan} · ${t('Подключено','Connected')}</span></div>`:
  c.signed?`<div class="note"><span class="green bold">${I('CheckCircle2')} Claude Code${plan} · ${t('вход выполнен','signed in')}</span></div>`:
  c.installed?`<p>${t('Войдите в свой аккаунт Claude. Откроются окно программы и страница входа Anthropic, пароль приложение не видит.','Sign in to your Claude account. A program window and the sign-in page of Anthropic open, this app never sees your password.')}</p>
  ${B('content-claude-login',t('Войти в Claude','Sign in to Claude'),'ArrowUpRight','outline')}`:
  `<p>${t('Сначала установите Claude Code, бесплатную программу Anthropic. Откройте PowerShell в меню «Пуск», вставьте эту строку и нажмите Enter.','First install Claude Code, the free program by Anthropic. Open PowerShell from the Start menu, paste this line and press Enter.')}</p>
  <label>${t('Команда установки','Install command')}<input id="claudeInstall" readonly value="${command}"></label>
  <div class="row wrap">${B('content-copy:claudeInstall',t('Копировать','Copy'),'FileText','smallbtn')}<a class="green" href="https://code.claude.com/docs/en/setup" target="_blank" rel="noopener noreferrer">${t('Инструкция Anthropic','Instructions by Anthropic')} ↗</a></div>`
 modal(t('Подключить Claude','Connect Claude'),`<h3>${t('Ваша подписка Claude','Your Claude subscription')}</h3>
 <p>${t('Claude проверяет ответы и создаёт уроки в пределах вашей подписки, ключ не нужен. Запросы выполняет Claude Code на этом компьютере.','Claude checks your answers and writes lessons within your subscription, no key needed. Claude Code does the work on this computer.')}</p>
 ${state}
 <small>${t('Лимит общий с сайтом Claude и самой программой Claude Code. На плане Pro он небольшой: создавайте по одному уроку.','The limit is shared with the Claude website and Claude Code itself. On the Pro plan it is small, so write one lesson at a time.')}</small>
 ${c.signed?`<div class="row wrap">${B('content-claude-login',t('Войти заново','Sign in again'),'ArrowUpRight','smallbtn')}${c.connected?B('content-claude-off',t('Отключить подписку Claude','Disconnect the Claude subscription'),'X','smallbtn'):''}</div>`:''}
 <details ${info.keys?.Claude&&!c.connected?'open':''}><summary>${t('Вместо этого платный API-ключ','A paid API key instead')}</summary>
 <a class="green" href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener noreferrer">${t('Создать ключ в Claude Console','Create a key in the Claude Console')} ↗</a>
 ${input('key','API Key','',`type="password" autocomplete="off" maxlength="500" placeholder="${info.keys?.Claude?'••••••••':'sk-ant-…'}"`,false)}
 <small>${t('Запросы оплачиваются в Claude Console. Ключ хранится в зашифрованном виде на этом компьютере, проверка бесплатна.','Requests are billed in the Claude Console. The key is stored encrypted on this computer, checking it is free.')}</small>
 <div class="row wrap">${B('content-claude-key',t('Подключить ключ','Connect the key'),'Link2','smallbtn')}${info.keys?.Claude?B('content-claude-remove',t('Удалить ключ','Remove key'),'Trash2','smallbtn'):''}</div></details>`,
 c.connected?claudeWaits?t('Продолжить с Claude','Continue with Claude'):'':c.signed?t('Использовать подписку Claude','Use my Claude subscription'):t('Проверить снова','Check again'),async()=>{
  $('#modalMsg').textContent=t('Проверяю подключение Claude…','Checking the Claude connection…')
  await claudeCheck(c.signed?'on':'check')
  if(c.signed&&claudePlan())return await claudeBack()
  showClaude()
  if(!info.claude?.signed)notice(info.claude?.installed?t('Вход в Claude пока не выполнен.','You are not signed in to Claude yet.'):t('Claude Code пока не найден.','Claude Code was not found yet.'))
 })
}
// The sign-in happens in the window of Claude Code. The dialog notices by itself when it is done.
async function claudeLogin(){
 await api('claude',{act:'login'})
 const form=dialog.querySelector('form')
 if(info.claude?.signed)return notice(t('Завершите вход в открывшемся окне, затем продолжайте здесь.','Finish signing in in the window that has opened, then go on here.'))
 notice(t('Завершите вход в открывшемся окне. Здесь всё обновится само.','Finish signing in in the window that has opened. This page updates by itself.'))
 for(let n=0;n<60;n++){
  await new Promise(resolve=>setTimeout(resolve,loginPause))
  if(!dialog.open||dialog.querySelector('form')!==form)return
  await claudeCheck()
  if(info.claude?.signed&&dialog.open&&dialog.querySelector('form')===form)return showClaude()
 }
}
const loginPause=4000
async function claudeKey(){
 const key=dialog.querySelector('[name=key]').value.trim()
 if(!key)return
 $('#modalMsg').textContent=t('Проверяю ключ…','Checking the key…')
 try{info=await api('connect',{provider:'Claude',key})}
 catch(err){
  if(err.message!=='KEY')throw err
  return notice(t('Claude не принял этот ключ. Скопируйте его ещё раз целиком.','Claude did not accept this key. Copy the whole key again.'))
 }
 await claudeBack()
}
// A draft that ChatGPT cannot finish today goes on with Claude, from the section where it stopped.
async function draftToClaude(){
 const job=contentDialog.job
 const go=async()=>renderContentGeneration(await contentAction('writer',job,{writer:'claude|Claude|opus'}))
 return claudePlan()?go():connectClaude(()=>claudePlan()?go():renderContentGeneration(job))
}
// base is the course the new lessons go on from: the open one, for a new programme that of its language, which may not be in the
// list yet. A single lesson may build on any course. level is that of a new programme.
async function openContentGeneration(custom,kept,size,base=C,level=base.level){
 if(webMode()&&C.exchange)return webReturn()
 const [jobs,list]=await Promise.all([base===C?contentApi('list'):[],loadWriters()])
 generationCustom=custom;generationCourse=base;generationLevel=level
 const mine=S.courses.filter(c=>c.learnerId===C.learnerId)
 const drafts=jobs.filter(job=>job.custom===custom)
 const title=custom?t('Один урок','One lesson'):t('Новая программа','New programme')
 const own=base.lessons.filter(l=>l.kind==='course')
 const zero=!custom&&level==='A1'&&!own.some(l=>l.done)&&own.filter(l=>l.zeroStart).length<4
 modal(title,`${custom?'':`<p><b>${h(languageLabel(base.language))} · ${h(level)}</b>. ${t('Уроки создаются по одному. Каждый готовый урок сразу появляется в программе.','Lessons are created one by one. Each finished lesson appears in your programme at once.')}</p>`}
 ${custom&&mine.length>1?`<label>${t('На основе какого курса?','Which course should it build on?')}<select name="base">${mine.map(c=>{
  const all=c.lessons.filter(l=>l.kind==='course'),name=`${c.language} · ${levelName(c)}`
  return `<option value="${h(c.id)}" ${c===base?'selected':''}>${h(name)}${all.length?` · ${t('пройдено','done')} ${all.filter(l=>l.done).length} ${t('из','of')} ${all.length}`:''}${c===C?t(' (открыт сейчас)',' (open now)'):''}</option>`}).join('')}</select></label>`:''}
 ${custom?singleFields(base):`<label>${t('Вид курса','Kind of course')}<select name="length">${programmeLengths.map(([key,ru,en])=>`<option value="${key}">${t(ru,en)}</option>`).join('')}</select><small id="courseHours"></small></label>
 <label>${t('Ступень уровня','Step of the level')}<select name="stage">${courseStages().map(([name,about],n)=>`<option value="${n+1}" ${n+1===courseStage({...base,level})?'selected':''}>${n+1}. ${name} · ${about}</option>`).join('')}</select>
 <small>${t('Выбрана по вашим пройденным урокам. Новые уроки учитывают прежние темы, слова и ошибки.','Chosen from the lessons you have finished. New lessons take your earlier topics, words and mistakes into account.')}</small></label>`}
 <label><span id="topicName">${custom?t('Тема','Topic'):t('Цели курса','Course goals')}</span><textarea name="topic" maxlength="800" required rows="3">${h(custom?'':goalsText(base.goals))}</textarea></label>
 <div id="topicExamples"></div>
 ${zero?check('zero',t('Начать с нуля: первые слова и фразы','Start from zero: first words and phrases'),true):''}
 ${custom?'':check('practice',t('Добавить между уроками короткие занятия: слушание, разговор и диктанты','Add short lessons in between: listening, conversation and dictations'),true)}
 <div data-ai="full">${check('catalogue',t('Добавить подходящие открытые материалы, если они есть','Include matching open materials if available'),false)}
 ${webMode()?'':check('review',t('Проверять уроки вторым проходом ИИ. Ошибок меньше, ждать примерно вдвое дольше','Check lessons with a second AI pass. Fewer mistakes, about twice the wait'),true)}</div>
 <div data-ai="any">${writerField(list)}</div>
 <small data-ai="any">${h(base.language)} · ${h(level)}${list?.models.length?'':' · '+h(tutorName())}</small>
 ${drafts.length?`<details class="transfer"><summary>${t('Черновики','Drafts')}</summary>${drafts.map(job=>B('content-resume:'+job.id,h(job.topic||draftTitle(job))+' · '+(job.done??job.accepted??0)+'/'+(job.total??job.count),'History','smallbtn')).join('')}</details>`:''}`,
 t('Подготовить','Prepare'),async data=>{
  const drill=custom&&data.kind==='dictation'&&data.words!=='topic',single=custom&&(data.kind==='dictation'?'set':data.kind!=='lesson'&&data.kind)||''
  if(!data.zero&&!drill&&(!single||single==='set')&&!data.topic.trim())return notice(t('Укажите тему.','Enter a topic.'))
  enroll(base)
  if(base!==C){
   await switchTo(base)
   if(webMode()&&C.exchange)return webReturn()
  }
  if(!custom){
   if(basicsOn())C.basics.done=dateKey()
   C.of??=openCourse()?.key
   C.level=level
  }
  if(data.zero&&await addStarterLessons(C)){
   C.programme='start'

   await save();close();await go('course')
   return notice(t('Добавлены четыре готовых урока для начинающих, запросы к ИИ не понадобились. Продолжение можно составить в любой момент.',
    'Added four ready-made starter lessons without any AI request. You can build the next part at any time.'))
  }
  if(drill)return addDictation(data.words)
  if(['listening','talk'].includes(single)&&!wordLessons().some(l=>l.done||l.index||l.seconds>=300))return notice(t('Сначала пройдите хотя бы один урок: это занятие строится на его словах.','Do at least one lesson first: this one is built on its words.'))
  if(!single&&!data.topic.trim())return notice(t('Укажите тему.','Enter a topic.'))
  await save()
  const job=await contentApi('start',{custom,topic:data.topic,...data.writer?{writer:data.writer}:{},catalogue:!!data.catalogue,review:!!data.review,zero:!!data.zero,...single?{single,after:shortSpot()}:custom?{}:{length:data.length,level,stage:Number(data.stage),practice:!!data.practice}})
  if(!custom){ // the programme has its own goals, instructions and strictness from the start
   (C.kept??={})[job.id]={goals:data.length==='topic'?C.goals:data.topic,prompt:C.prompt,strictness:C.strictness}
   C.programme=job.id
   await save()
  }
  await renderContentGeneration(job)
 })
 watchWriter(list)
 watchSingle()
 const chosen=dialog.querySelector('[name=base]')
 if(chosen)chosen.onchange=()=>{
  const next=mine.find(c=>c.id===chosen.value),now=new FormData(dialog.querySelector('form'))
  if(!custom&&now.get('length')!=='topic')now.set('topic',goalsText(next.goals))
  now.delete('stage')
  openContentGeneration(custom,now,null,next,next.level).catch(fail)
 }
 const length=dialog.querySelector('[name=length]'),topic=dialog.querySelector('[name=topic]')
 const restore=()=>{ // what was typed before Claude was connected
  if(!kept)return
  if(length){length.value=kept.get('length');length.onchange()}
  topic.value=kept.get('topic')
  for(const name of ['kind','words']){
   const field=dialog.querySelector(`[name=${name}]`)
   if(field&&[...field.options].some(x=>x.value===kept.get(name))){field.value=kept.get(name);field.onchange()}
  }
  if(length&&!thematic)markGoals()
  if(kept.get('stage'))dialog.querySelector('[name=stage]').value=kept.get('stage')
  dialog.querySelectorAll('form [type=checkbox]').forEach(x=>{x.checked=kept.has(x.name)})
 }
 if(!length)return restore()
 if(size)length.value=size
 let other='' // the goals and the topic are kept apart while the learner compares the lengths
 let thematic=false
 const ideas=()=>{
  $('#topicName').textContent=thematic?t('Тема курса','Course topic'):t('Цели курса','Course goals')
  $('#topicExamples').innerHTML=thematic?`<small>${t('Впишите свою тему или выберите пример','Write your own topic or pick an example')}</small>
  <div class="row wrap">${topicExamples.map(([ru,en],n)=>B('content-example:'+n,t(ru,en),'','smallbtn')).join('')}</div>`:goalPicker()
  if(!thematic)markGoals()
 }
 topic.addEventListener('input',()=>{if(!thematic)markGoals()})
 length.onchange=()=>{
  const hours=courseHours(length.value,level),all=levelHours[level]
  $('#courseHours').textContent=all?t(`Около ${hours} ч, примерно ${Math.round(100*hours/all)}% уровня ${level} (~${all} ч)`,`About ${hours} h, roughly ${Math.round(100*hours/all)}% of ${level} (~${all} h)`):''
  if(thematic===(length.value==='topic'))return
  thematic=!thematic;[topic.value,other]=[other,topic.value]
  ideas()
 }
 ideas()
 length.onchange()
 restore()
}

function buildStatus(build){
 const {job,running,stop}=build
 return (stop?t('Останавливаю, текущие части сохранятся','Stopping, the current sections will be kept'):t('Создаю уроки','Creating lessons'))+' · '+job.done+t(' из ',' of ')+job.total+
  (running.size?' · '+[...running.keys()].map(contentStepName).join(', '):'')
}
const lessonTitles=job=>job.titles?.length?`<ol>${job.titles.map((item,n)=>`<li>${h(item)}${job.added?.includes(n+1)?` <small class="green">${t('в курсе','in your course')}</small>`:''}</li>`).join('')}</ol>${beginButton(job)}`:''

// A whole course needs most of the allowance of a ChatGPT plan, and the tutor lives on the same allowance.
// The learner decides how many lessons are written now. The others follow later and know what came before.
let amountKept={}
function amountField(job){
 const left=job.count-(job.written||0)
 if(left<2)return ''
 const chosen=amountKept.id===job.id&&(amountKept.value!=='2'||left>2)?amountKept.value:left>2?'2':'0'
 const row=(value,name)=>`<option value="${value}" ${value===chosen?'selected':''}>${name}</option>`
 return `<label>${t('Сколько уроков создать сейчас?','How many lessons to write now?')}<select name="lessons">${row('1',t('1 урок','1 lesson'))}${left>2?row('2',t('2 урока · рекомендуем','2 lessons · recommended')):''}${row('0',(job.written?t('Все оставшиеся','All the rest'):t('Весь курс','The whole course'))+' · '+left)}</select></label>
 <div id="amountNote"></div>`
}
function watchAmount(job,list){
 const field=dialog.querySelector('[name=lessons]')
 if(!field)return
 const show=()=>{
  amountKept={id:job.id,value:field.value}
  const left=job.count-(job.written||0),writer=dialog.querySelector('[name=writer]')?.value||job.writer||''
  const plan=(writer?writer.split('|')[0]:job.mode)!=='api',name=(writer?writer.split('|')[0]:job.mode)==='claude'?'Claude':'ChatGPT'
  $('#amountNote').innerHTML=field.value==='0'&&left>2?`<div class="tip limitNote" role="alert"><h3>${I('CircleAlert')} ${plan?t(`Весь курс, скорее всего, израсходует весь 5-часовой лимит ${name}`,`The whole course will probably use up your entire 5-hour ${name} limit`):t('Весь курс — это много платных запросов','The whole course means many paid requests')}</h3>${plan?
   t('Пока лимит не обновится, преподаватель не сможет проверять ответы, а новые уроки не создаются. Готовые части сохранятся. Чтобы заниматься без перерыва, создавайте по одному или два урока.','Until it resets, the tutor cannot check your answers and no lessons can be written. Finished parts are kept. To study without a break, write one or two lessons at a time.'):
   t('Они оплачиваются через ваш API-ключ. Можно создавать по одному или два урока.','They are billed to your API key. You can write one or two lessons at a time.')}</div>`:
   `<small>${field.value==='0'?'':t('Остальные можно создать позже. ','You can write the others later. ')}${t('ИИ увидит план курса, готовые уроки, их слова и сюжеты и ваши ошибки.','The AI sees the course plan, the finished lessons with their words and stories, and your mistakes.')}</small>`
 }
 field.onchange=show;show()
}

async function renderContentGeneration(job,current=()=>true){
 const building=builds.get(job.id)
 if(building)job=building.job
 const ready=!!job.ready,web=job.mode==='web'
 const step=ready||building?'':job.next[0]||job.later||''
 const [record,list]=await Promise.all([step?contentAction('preview',job,{step}):null,step&&!web?loadWriters():null])
 if(!current())return
 const records=(record?.prompts||job.prompts||[]).filter(r=>!(r.step===step&&r.prompt===record.prompt))
 contentDialog={job,record,step,records}
 const status=building?buildStatus(building):ready?t('Готово к публикации','Ready to add to course'):step?
  t('Далее — ','Next: ')+contentStepName(step)+' · '+(job.resting?t('готово уроков: ','lessons ready: ')+job.written+t(' из ',' of ')+job.count:job.done+t(' из ',' of ')+job.total):t('Запрос выполняется.','A request is still running.')
 const cost=web?t('Перенос через браузер','Browser handoff'):job.mode==='plan'?t('По подписке ChatGPT','ChatGPT plan'):job.mode==='claude'?t('По подписке Claude','Claude plan'):t('Запросы API оплачиваются отдельно','Billable API requests')
 const failures=building?[]:Object.entries(job.failures||{})
 const fix=web&&job.failures?.[step]?.startsWith('CONTENT:')?
  'Your reply was rejected. Fix only these problems and return the complete JSON object again, with the same "request" value:\n'+job.failures[step].slice(8).trim():''
 modal(h(draftTitle(job)),`<p class="green" role="status">${h(status)}</p>
 <small>${h(job.provider)} · ${h(job.model)} · ${cost}${web?'':` · ${job.used}/${job.budget} ${t('запросов','requests')}`}${job.mode==='api'?` · ${job.outputLimit} ${t('токенов на ответ','output tokens per request')}`:''}</small>
 ${step&&!web?amountField(job):''}
 ${writerField(list,job.writer||[job.mode,job.provider,job.model].join('|'))}
 <div id="lessonTitles">${lessonTitles(job)}</div>
 ${building?`<p>${job.custom||job.replace?t('Окно можно закрыть и заниматься дальше.','You can close this window and go on studying.'):
  t(`Это сообщение можно закрыть и заниматься: готовые уроки сами появляются в курсе. Первый обычно готов минут через десять.`,`You can close this message and study: finished lessons appear in the course by themselves. The first one usually takes about ten minutes.`)}
 ${t('Само приложение не закрывайте, свернуть его можно. Если что-то прервётся, готовые части сохранятся.','Keep the app itself open, you can minimise it. If anything is interrupted, the finished sections are kept.')}</p>`:''}
 ${failures.map(([id,text])=>`<p class="error">${h(contentStepName(id))} — ${h(message(text==='LIMIT'&&job.mode==='plan'?'PLAN_LIMIT':text))}</p>`).join('')}
 ${job.mode==='plan'&&failures.some(([,text])=>text==='LIMIT')?B('content-claude-draft',t('Продолжить с Claude','Continue with Claude'),'TutorClaude','outline'):''}
 ${fix?`<label>${t('Сообщение для чата об ошибке','Correction message for the chat')}<textarea id="contentFix" rows="4" readonly>${h(fix)}</textarea></label>${B('content-copy:contentFix',t('Копировать сообщение','Copy message'),'FileText','smallbtn')}`:''}
 ${record?showPrompt(record):''}
 ${web&&step?`<p>${t('Откройте чат, вставьте запрос, затем перенесите весь ответ сюда.','Paste the prompt into chat, then bring the whole reply back here.')}</p>
 ${B('content-open',t('Копировать и открыть чат','Copy and open chat'),'ArrowUpRight','outline')}
 <label>${t('Ответ чата','Chat response')}<textarea id="contentResult" maxlength="72000" rows="5"></textarea></label>`:''}
 ${!building&&job.review?.length?`<details class="transfer"><summary>${t('Замечания проверки','Review findings')} · ${job.review.length}</summary>${job.review.map(item=>`<p><b>${h(contentStepName(item.lesson+'-'+item.part))}</b> · ${h(item.item)} · ${h(item.severity)} · <b>${item.state==='fixed'?t('исправлено','fixed'):t('открыто','open')}</b><br>${h(item.problem)} — ${h(item.fix)}</p>`).join('')}</details>`:''}
 ${building?'':(job.sources?.map(contentSourceCard).join('')||'')+contentHistory(records)}
 <div class="row wrap">${!ready&&!step&&!building?B('content-refresh',t('Обновить','Refresh'),'RefreshCw','smallbtn'):''}
 ${B('content-cancel',t('Остановить и сохранить черновик','Stop and keep draft'),'X','smallbtn')}</div>`,
 ready?t('Добавить в курс','Add to course'):!step?'':web?t('Проверить ответ','Validate response'):job.done?t('Продолжить','Continue'):t('Создать','Generate'),async()=>{
  const state=contentDialog
  const submit=dialog.querySelector('[type=submit]')
  const live=()=>contentDialog===state&&dialog.open
  const raw=$('#contentResult')?.value,amount=dialog.querySelector('[name=lessons]')?.value
  submit.disabled=true
  try{
   if(ready)return await publishContent(job)
   if(!web){
    const open=await contentAction('resume',job,amount?{lessons:Number(amount)}:{lessons:0})
    if(!live())return
    buildLessons(open).catch(fail)
    return await renderContentGeneration(open,live)
   }
   await contentAction('submit',job,{step,raw})
   let next=await contentAction('status',job)
   if(addsItself(next)){
    await addLessons(next)
    next=await contentAction('status',job)
    if(next.state==='published')return await programmeReady(live())
   }
   if(live())await renderContentGeneration(next,live)
  }catch(err){
   if(live()){
    await renderContentGeneration(await contentAction('status',job),live)
    if(raw&&$('#contentResult'))$('#contentResult').value=raw
    notice(message(err.message),true)
   }
  }finally{submit.disabled=false}
 })
 watchAmount(job)
 watchWriter(list,async writer=>{
  if(writer)await renderContentGeneration(await contentAction('writer',job,{writer}),()=>contentDialog===state&&dialog.open).catch(fail)
 })
 const state=contentDialog
}

// Requests the open sections, several at a time, until the draft is complete. Closing the window does not stop it.
// A rejected reply is asked for again, twice at most. With a subscription a lost connection is tried again as well,
// a paid service is never called again without the learner. Every section is stored on arrival, so any end is only a pause.
async function buildLessons(job){
 if(builds.has(job.id))return
 const running=new Map(),build={job,running,stop:false,failure:'',since:Date.now(),from:job.done}
 builds.set(job.id,build)
 const done=new Set(),given=new Set(),tries={},again=[],pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 let last=''
 const run=step=>running.set(step,contentAction('run',job,{step}).then(view=>{
  done.add(step)
  view.next.forEach(name=>done.delete(name)) // the second pass has sent a section back
  if(view.done>=build.job.done||step.endsWith('-review'))build.job=view
 },async err=>{
  tries[step]=(tries[step]||0)+1
  if(err.message.startsWith('CONTENT:')){
   if(tries[step]<3)again.push(step)
   else{given.add(step);last=err.message}
  }else if(job.mode!=='api'&&tries[step]<4&&(err instanceof TypeError||['NETWORK','BUSY'].includes(err.message))){
   await pause(retryPause*tries[step])
   again.push(step)
  }else build.failure||=err.message
 }).finally(()=>running.delete(step)))
 const waiting=()=>[...new Set([...again,...build.job.next])].filter(step=>!running.has(step)&&!done.has(step)&&!given.has(step))
 const add=async()=>{
  if(!addsItself(build.job))return
  const waited=!build.job.added.includes(1)
  try{
   await addLessons(build.job)
   build.job=await contentAction('status',job)
   if(C.id===job.cid&&(screen==='course'||screen==='home'&&!main.contains(document.activeElement)))draw()
   if(waited&&!build.stop)offerFirst(build.job)
  }catch(err){build.failure||=err.message}
 }
 try{
  while(!build.stop){
   while(!build.failure&&running.size<(build.job.parallel||1)&&waiting().length){
    const step=waiting()[0],n=again.indexOf(step)
    if(n>=0)again.splice(n,1)
    run(step)
   }
   showBuild(build)
   if(running.size){await Promise.race(running.values());await add();continue}
   if(build.failure||build.job.ready)break
   build.job=await contentAction('status',job)
   await add()
   if(waiting().length)continue
   if(!build.job.steps.some(step=>step.state==='running'))break
   await pause(4000) // requested before this page was reloaded
  }
  await Promise.all(running.values())
  await add()
  build.job=await contentAction('status',job)
 }catch(err){build.failure||=err.message}
 finally{builds.delete(job.id)}
 const open=dialog.open&&contentDialog?.job.id===job.id,failure=build.failure||last
 if(build.failure==='CONFLICT')return fail(Error('CONFLICT'))
 if(build.job.state==='published')return programmeReady(open)
 if(!failure&&!build.stop&&build.job.resting)return programmeReady(open,build.job)
 if(open)await renderContentGeneration(build.job)
 await loadDrafts()
 if(build.stop)return
 if(failure)notice((open?'':t('Создание уроков приостановлено, готовые части сохранены. ','Lesson creation is paused, the finished sections are kept. '))+message(failure),true)
 else if(!open&&build.job.ready)notice(t('Урок готов. Добавьте его на странице «Мой курс».','The lesson is ready. Add it on the Course page.'),true)
}

function showBuild(build){
 if(dialog.open&&contentDialog?.job.id===build.job.id){
  const status=dialog.querySelector('[role=status]')
  if(status)status.textContent=buildStatus(build)
  if($('#lessonTitles'))$('#lessonTitles').innerHTML=lessonTitles(build.job)
 }
 paintDrafts()
}

// The learner need not wait for the rest of the programme. An open lesson or window is not interrupted.
function offerFirst(job){
 const lesson=firstLesson(job)
 if(!lesson||dialog.open)return
 if(screen==='lesson')return notice(t('Первый урок новой программы готов. Он ждёт на странице «Мой курс».','The first lesson of your new programme is ready on the Course page.'))
 modal(t('Первый урок готов','Your first lesson is ready'),`<p><b>${h(lesson.title)}</b><br>${h(trGoal(lesson))}</p>
 <p>${job.state==='published'||(job.written||0)>=(job.upto||job.count)?'':t('Остальные уроки создаются в фоне и появятся в курсе сами.','The other lessons are being created in the background and will appear in your course.')}</p>`,
 t('Начать урок','Start lesson'),()=>{close();return start(lesson)})
}

async function programmeReady(open,part){
 if(open){contentDialog=null;close();await go('course')}else await loadDrafts()
 if(part)return notice(t(`Готово уроков: ${part.written} из ${part.count}. Следующие можно создать, когда они понадобятся.`,`${part.written} of ${part.count} lessons are ready. Write the next ones when you need them.`),true)
 notice(t('Все уроки программы готовы и добавлены в курс.','All lessons of the programme are ready and in your course.'),true)
}

// Unfinished drafts on the course page.
async function loadDrafts(){
 const cid=C.id
 try{
  const list=await contentApi('list')
  if(C.id===cid){drafts={cid,list};await dateProgrammes().catch(()=>{})}
 }catch{return}
 paintDrafts()
}
// Older programmes do not carry their date. The drafts they were made from know it.
async function dateProgrammes(){
 const course=C,bare=C.lessons.filter(l=>l.programme&&!l.programme.created)
 if(!bare.length||bare.every(l=>undated.has(l.programme.id)))return
 const dates=await contentApi('dates')
 for(const l of bare)if(dates[l.programme.id])l.programme.created=dates[l.programme.id];else undated.add(l.programme.id)
 if(C===course&&bare.some(l=>l.programme.created))await save()
}
const undated=new Set()
// Minutes the rest of a programme will take, from the pace of this run. Too few sections say nothing yet.
function minutesLeft(build){
 const job=build.job,made=job.done-build.from
 return made<6||job.done>=job.total?0:Math.max(5,5*Math.ceil((Date.now()-build.since)/60000/made*(job.total-job.done)/5))
}
function paintDrafts(){
 if($('#courseDrafts'))$('#courseDrafts').innerHTML=draftRows()
 paintCourses()
}
function draftRows(){
 if(drafts.cid!==C.id)return ''
 return drafts.list.filter(job=>job.done||builds.has(job.id)).map(item=>{
  const build=builds.get(item.id),job=build?.job||item,several=job.count>1
  const state=build?t('Создаётся','In progress'):job.ready?t('Готово','Ready'):job.resting?t('Создан частично','Partly written'):t('Приостановлено','Paused')
  return `<div class="note spread wrap mt"><div class="fill"><b>${h(draftTitle(job))}</b><br><small>${state} · ${several?t(`готово уроков ${job.added?.length||0} из ${job.count}`,`${job.added?.length||0} of ${job.count} lessons ready`)+(build?' · '+
   (minutesLeft(build)?t(`осталось примерно ${minutesLeft(build)} мин`,`about ${minutesLeft(build)} min left`)+'. ':'')+t('Не закрывайте приложение, свернуть можно.','Keep the app open, you can minimise it.'):''):
   t('части ','sections ')+job.done+t(' из ',' of ')+job.total}</small></div>
  ${beginButton(job)}${build?B('content-show:'+job.id,t('Открыть','Open'),'','smallbtn'):B('content-resume:'+job.id,job.ready?t('Открыть','Open'):job.resting?t('Создать следующие','Write the next ones'):t('Продолжить','Continue'),job.resting?'Plus':'Play','smallbtn')+
   iconBtn('content-drop:'+job.id,'Trash2',t('Удалить черновик','Delete draft'))}</div>`
 }).join('')
}

// A programme grows by itself. A single lesson, above all one that replaces another, waits for the learner.
const addsItself=job=>!job.custom&&!job.replace&&!!(job.finished?.length||job.practice?.length)

// Puts the finished lessons into the course without touching anything the learner is doing in the others.
async function addLessons(job){
 let result,saved=true
 const op=queue.catch(()=>{saved=false}).then(async()=>{
  if(conflict)throw Error('CONFLICT')
  result=await contentAction('publish',job,{rev})
  rev=result.rev
  const fresh=result.state.courses.find(c=>c.id===job.cid),own=S.courses.find(c=>c.id===job.cid)
  if(fresh&&own){
   const mine=new Map(own.lessons.map(l=>[l.id,l])),known=new Set(fresh.lessons.map(l=>l.id))
   own.lessons=[...fresh.lessons.map(l=>l.id!==job.replace&&mine.get(l.id)||l),...own.lessons.filter(l=>!known.has(l.id))]
   additions++
  }
  if(saved&&queue===tail)dirty=false
 }),tail=op.catch(()=>{})
 queue=tail
 await op
 footer()
 return result
}

async function publishContent(job){
 const result=await addLessons(job)
 contentDialog=null;close()
 const lesson=C.lessons.find(l=>l.id===(job.replace||result.lessonIds[0]))
 if(job.replace){stopVoice();stopSound();L=null;clearDraft(lesson);lesson.words.forEach(wordsAdd)}
 if(job.replace||job.custom)await start(lesson);else await go('course')
}

// One window for programmes: the language and the level on top, what there is for that pair below. That is the programmes of the
// learner, what comes with the app and the files of the programmes folder, nothing of it twice.
let shelf=null
const shelfLevels=['zero',...levels]
const learnerCourses=()=>S.courses.filter(c=>c.learnerId===C.learnerId)
const learns=language=>learnerCourses().find(c=>c.language.toLowerCase()===language.toLowerCase())
const zeroName=()=>t('С нуля','From zero')
const shelfLevel=language=>{const c=learns(language);return !c?'A1':basicsOn(c)?'zero':c.level}

async function chooseProgramme(language=C.language,level='',other=false){
 const [lists,found]=await Promise.all([
  Promise.all(learnerCourses().map(c=>contentApi('list',{cid:c.id}).then(list=>[c.id,list],()=>[c.id,draftsOf(c)]))),
  api('programme/list').catch(()=>({folder:'',files:[]}))])
 shelf={language,level:level||shelfLevel(language),lists:new Map(lists),files:found.files||[],other,base:C.baseLanguage||'Russian'}
 modal(t('Выберите программу','Choose a programme'),'<div id="shelf"></div><input id="programmeInput" type="file" accept=".docx,.xlsx,.json" hidden>',
  '',async data=>pickOther((data.other||'').trim()))
 paintShelf()
 $('#programmeInput').onchange=e=>loadProgramme(e.target).catch(fail)
}
function pickOther(name){
 if(!name||!languageLocale(name)&&name.length>50)return
 const known=languageChoices.find(([en,,ru])=>[en,ru].some(x=>x.toLowerCase()===name.toLowerCase()))
 shelf.language=learns(known?.[0]||name)?.language||known?.[0]||name
 Object.assign(shelf,{level:shelfLevel(shelf.language),other:false})
 paintShelf()
}

// The record of a language holds its lessons, vocabulary and progress. A new one enters the list when something is put into it.
function recordFor(language,level,from={}){
 const found=learns(language)
 if(found)return found
 const mine=from.baseLanguage||shelf?.base||C.baseLanguage||'Russian',base=mine.toLowerCase()===language.toLowerCase()?mine==='English'?'Russian':'English':mine
 const c=course(C.name,language,from.locale||languageLocale(language)||'und',level==='zero'?'A1':level,'',base)
 return Object.assign(c,{learnerId:C.learnerId,goals:C.goals,strictness:C.strictness??3,lessons:[]})
}
const enroll=c=>{if(!S.courses.includes(c))S.courses.push(c)}

// The ready-made and the starter lessons come with the app and have ids of their own on every computer.
const builtInNames={ready:['Готовые уроки','Ready-made lessons'],start:['Первые шаги','First steps']}

// Something has been learnt in the course From zero.
const zeroBegun=b=>!!(b.n||Object.keys(b.words).length)

// How many lessons of a file are not here yet. A programme that is here as a copy with ids of its own counts as here.
function newIn(file){
 if(file.level==='zero'){ // the topics only the file has phrases for, of a begun course just those it has chosen
  const b=learns(file.language)?.basics
  return b?file.topics.filter(key=>!b.sets[key]&&(!zeroBegun(b)||b.topics.includes(key))).length:1
 }
 if(builtInNames[file.id])return learns(file.language)?.lessons.some(l=>!l.programme&&(file.id==='ready'?l.sample:l.zeroStart))?0:file.lessons.length
 const lessons=learnerCourses().flatMap(c=>c.lessons),here=new Set(lessons.map(l=>l.id))
 return lessons.some(l=>file.id&&l.programme?.origin===file.id)?0:file.lessons.filter(x=>!here.has(x)).length
}
const fileShown=file=>!!file.id&&(learnerCourses().some(c=>c.lessons.some(l=>l.programme?.id===file.id||l.programme?.origin===file.id))||
 [...shelf.lists.values()].some(list=>list.some(job=>job.id===file.id)))
const newFiles=(language,level)=>shelf.files.map((file,n)=>[file,n]).filter(([file])=>file.language.toLowerCase()===language.toLowerCase()&&file.level===level&&!fileShown(file)&&
 (level==='zero'?!learns(language)?.basics:newIn(file)||!file.lessons.length))

// What comes with the app: ready-made B1 lessons of English and the first four lessons of English and French, explained in Russian.
function builtIn(c,language,level){
 const baseLanguage=c?.baseLanguage||shelf.base
 if(level==='B1'&&offersB1({language,baseLanguage,level})&&!c?.lessons.some(l=>l.sample))
  return ['shelf-ready',t('Готовые уроки','Ready-made lessons'),t('Идут вместе с приложением, ИИ не нужен','Come with the app, no AI needed')]
 if(level==='A1'&&['English','French'].includes(language)&&baseLanguage==='Russian'&&!c?.lessons.some(l=>l.zeroStart))
  return ['shelf-starter',t('Первые шаги','First steps'),t('4 готовых урока для начинающих, ИИ не нужен','4 ready-made lessons for beginners, no AI needed')]
 return null
}

const shelfRow=(icon,name,facts,note,actions,on=false)=>`<div class="spread item shelfRow${on?' on':''}"><span class="tile ${on?'current':''}">${I(icon)}</span><div class="fill"><strong>${h(name)}</strong><small>${facts}</small>${note?`<small class="shelfFile">${h(note)}</small>`:''}</div><div class="row wrap shelfActions">${actions}</div></div>`
const openButton=(act,name,on=false)=>B(act,on?t('Открыта','Open now'):t('Открыть','Open'),'',on?'smallbtn':'primary smallbtn',`aria-label="${t('Открыть','Open')} · ${h(name)}"${on?' aria-current="true"':''}`)

function shelfRows(){
 const {language,level}=shelf,c=learns(language),rows=[]
 if(level==='zero'){
  const on=c===C&&basicsOn()
  if(c?.basics){
   // The file of this course, or one that has phrases for more of its topics.
   const files=shelf.files.map((file,n)=>[file,n]).filter(([file])=>file.level==='zero'&&file.language.toLowerCase()===language.toLowerCase())
   const [file,at]=files.find(([file])=>newIn(file))||files.find(([file])=>file.file.includes((c.basics.id||c.id).slice(0,8)+'-zero'))||[]
   const missing=file?newIn(file):0
   const add=missing?B('shelf-file:'+at,t(`Добавить из файла тем: ${missing}`,`Add topics from the file: ${missing}`),'','smallbtn'):''
   const keep=B('shelf-save:zero',t('Сохранить файл','Save file'),'','smallbtn',`aria-label="${t('Сохранить файл','Save file')} · ${zeroName()}"`)
   rows.push(shelfRow('Ear',zeroName(),h(t(`Сессий: ${c.basics.n} из ${basicTotal}`,`${c.basics.n} of ${basicTotal} sessions done`)),file?t('Файл: ','File: ')+file.file:'',
    add+keep+openButton('shelf-basics',zeroName(),on),on))
  }else for(const [file,n] of newFiles(language,level))
   rows.push(shelfRow('FolderOpen',zeroName(),h(t(`Тем с фразами: ${file.topics.length} из 9 · Файл из папки программ`,`${file.topics.length} of 9 topics have phrases · A file in the programmes folder`)),file.file,openButton('shelf-file:'+n,zeroName())))
  return rows
 }
 const open=c===C&&!basicsOn()?openCourse()?.key:''
 for(const x of c?courses(c,shelf.lists.get(c.id)||[]):[]){
  if(x.level!==level)continue
  const at=shelf.files.findIndex(file=>file.id===x.key),file=shelf.files[at],missing=file?newIn(file):0
  const resume=x.job&&!builds.has(x.key)?B('shelf-resume:'+x.key,t('Дописать уроки','Write more lessons'),'','smallbtn'):''
  const add=missing?B('shelf-file:'+at,t(`Добавить из файла: ${missing}`,`Add from the file: ${missing}`),'','smallbtn'):''
  const keep=B('shelf-save:'+x.key,t('Сохранить файл','Save file'),'','smallbtn',`aria-label="${t('Сохранить файл','Save file')} · ${h(x.title)}"`)
  rows.push(shelfRow(x.job?'PencilLine':doneIn(x)===x.total?'Check':'BookOpen',x.title,h(courseFacts(x))+' · '+courseState(x),file?t('Файл: ','File: ')+file.file:'',
   resume+add+keep+openButton('shelf-open:'+x.key,x.title,x.key===open),x.key===open))
 }
 const ready=builtIn(c,language,level)
 if(ready)rows.push(shelfRow('BookOpen',ready[1],h(ready[2]),'',openButton(ready[0],ready[1])))
 for(const [file,n] of newFiles(language,level)){
  const name=builtInNames[file.id]?t(...builtInNames[file.id]):programmeLabel({length:file.length,topic:file.topic,stage:file.stage})
  const ready=file.lessons.length,size=file.total?[lessonsWord(file.total),ready<file.total?t(`готово ${ready} из ${file.total}`,`${ready} of ${file.total} ready`):'']:[]
  rows.push(shelfRow('FolderOpen',name,h([...size,t('Файл из папки программ','A file in the programmes folder')].filter(Boolean).join(' · ')),file.file,openButton('shelf-file:'+n,name)))
 }
 return rows
}

function paintShelf(){
 const box=$('#shelf')
 if(!box)return
 const {language,level,other}=shelf,c=learns(language),rows=shelfRows()
 shelf.names=[...new Set([...learnerCourses().map(x=>x.language),language])]
 const chip=(act,name,on,style='')=>B(act,name,'',style,`aria-pressed="${on}"`)
 const has=v=>(v==='zero'?!!c?.basics:c&&courses(c,shelf.lists.get(c.id)||[]).some(x=>x.level===v))||newFiles(language,v).length>0
 const name=level==='zero'?zeroName():level,title=languageLabel(language)+' · '+name
 const own=rows.length&&!builtIn(c,language,level)
 const create=level==='zero'?c?.basics?'':B('shelf-new',t('Создать программу «С нуля»','Create the programme From zero'),'Plus',rows.length?'outline':'primary'):
  own?B('shelf-new',t('Ещё одна программа','One more programme'),'Plus','outline'):B('shelf-new',t('Создать программу ','Create a programme at ')+level,'Plus','primary')
 const label=(text,items)=>`<div class="row wrap goalIdeas shelfChips" role="group" aria-label="${text}"><b>${text}</b>${items}</div>`
 box.innerHTML=label(t('Язык','Language'),shelf.names.map((x,n)=>chip('shelf-language:'+n,h(languageLabel(x)),x===language)).join('')+(other?'':B('shelf-other',t('Другой язык','Another language'),'Plus','more')))+
 (other?`<div class="languageFields"><label>${t('Какой язык изучать?','Language to study')}<select id="shelfOther"><option value="">${t('Выберите язык','Choose a language')}</option>${languageChoices.filter(([x])=>!learns(x)).map(([x,,ru])=>`<option value="${x}">${h(t(ru,x))}</option>`).join('')}<option value="__other">${t('Другой язык','Another language')}</option></select></label>
  <label id="shelfCustom" hidden>${t('Название языка','Language name')}<input name="other" maxlength="50"></label></div>`:'')+
 (c||other?'':`<div class="languageFields"><label>${t('Язык объяснений для нового языка','Language of explanations for the new language')}<select id="shelfBase">${[...new Set([...languageChoices.map(x=>x[0]),shelf.base])].filter(x=>x!==language).map(x=>`<option value="${h(x)}" ${x===shelf.base?'selected':''}>${h(languageLabel(x))}</option>`).join('')}</select></label></div>`)+
 label(t('Уровень','Level'),shelfLevels.map(v=>chip('shelf-level:'+v,v==='zero'?zeroName():v,v===level,has(v)?'has':'')).join(''))+
 `<h3>${rows.length?t('Программы: ','Programmes: ')+h(title):h(t(`Для ${title} программы пока нет`,`No programme for ${title} yet`))}</h3>
 ${rows.join('')}
 ${rows.length?'':`<p>${level==='zero'?t('Для языка, которого вы совсем не знаете: слушаете и говорите вслух.','For a language you do not know at all: you listen and speak aloud.'):t('Уроки по вашим целям. Они появляются по одному, прежние программы остаются на месте.','Lessons for your goals. They arrive one by one, your other programmes stay.')}</p>`}
 <div>${create}</div>
 <div class="row wrap shelfFolder"><small class="fill">${info.folder?t('Файлы программ лежат в папке English Academy → Программы. Всё, что там есть, видно в этом списке.','Programme files are in the folder English Academy → Programmes. Everything in it shows in this list.'):t('Выберите папку, и каждая программа будет сохраняться в ней отдельным файлом.','Choose a folder and every programme is saved there as a file of its own.')}</small>
 ${info.folder?B('shelf-folder',t('Открыть папку','Open folder'),'FolderOpen','smallbtn'):B('folder',t('Выбрать папку','Choose folder'),'FolderOpen','smallbtn')}${B('shelf-add',t('Добавить файл','Add file'),'Plus','smallbtn')}</div>`
 if($('#shelfBase'))$('#shelfBase').onchange=e=>{shelf.base=e.target.value;paintShelf()}
 const select=$('#shelfOther')
 if(select){
  select.onchange=()=>{const own=select.value==='__other';$('#shelfCustom').hidden=!own;if(own)$('#shelfCustom input').focus();else pickOther(select.value)}
  select.focus()
 }
}

// A copy of one programme for another computer, in a folder or on a USB stick of the learner's choice.
function saveProgramme(c,key){
 folderPicker({title:t('Куда сохранить программу?','Where to save the programme?'),button:t('Сохранить сюда','Save here'),from:'',
  busy:t('Создаю документ…','Writing the document…'),chosen:current=>t('Документ будет в ','The document goes to ')+current.path,
  hint:t('Выберите папку или флешку. Туда ляжет один документ Word со всей программой.','Choose a folder or a USB stick. One Word document with the whole programme goes there.'),
  save:async path=>{
   const {file}=await api('programme/save',{cid:c.id,key,path})
   modal(t('Программа сохранена','Programme saved'),`<p class="break">${h(file)}</p>
   <p>${t('Чтобы перенести программу, скопируйте этот документ на другой компьютер. Там нажмите кнопку «Программа», затем «Добавить файл».','To move the programme, copy this document to the other computer. There select the Programme button, then Add file.')}</p>
   ${B('close',t('Готово','Done'),'','primary')}`)
  }})
}

// Opens a programme of a course: its language, level and settings with it.
async function openProgramme(c,key,where=['lesson','basics'].includes(screen)?'home':screen){
 close();enroll(c)
 if(c!==C){leave();S.cid=c.id;C=c}
 if(key==='basics')await addBasics(C)
 else{
  if(basicsOn())C.basics.done=dateKey()
  C.of??=openCourse()?.key // the settings in use belong to the programme that was open
  C.programme=key
  followProgramme()
  await loadDrafts()
  followProgramme()
 }
 await save();await go(where)
}

async function shelfAction(act,value){
 if(!shelf)return
 if(act==='shelf-language'){Object.assign(shelf,{language:shelf.names[+value],level:shelfLevel(shelf.names[+value]),other:false});return paintShelf()}
 if(act==='shelf-level'){shelf.level=value;return paintShelf()}
 if(act==='shelf-other'){shelf.other=true;return paintShelf()}
 if(act==='shelf-add')return $('#programmeInput').click()
 if(act==='shelf-folder')return api('programme/folder')
 if(act==='shelf-save')return saveProgramme(learns(shelf.language),value)
 if(act==='shelf-file')return loadProgramme(shelf.files[+value])
 const {language,level}=shelf
 if(act==='shelf-basics')return openProgramme(learns(language),'basics')
 if(act==='shelf-open')return openProgramme(learns(language),value)
 if(act==='shelf-resume'){await openProgramme(learns(language),value);return handle('content-resume:'+value)}
 if(act==='shelf-ready'||act==='shelf-starter'){
  const ready=act==='shelf-ready',c=recordFor(language,ready?'B1':'A1')
  c.of??=openCourse(courses(c,[]),c)?.key
  c.level=ready?'B1':'A1'
  if(ready)extendB1(c);else await addStarterLessons(c)
  return openProgramme(c,ready?'ready':'start')
 }
 if(act==='shelf-new'){
  if(level==='zero'){close();return basicsSetup(false,language)}
  return openContentGeneration(false,null,null,recordFor(language,level),level)
 }
}

// A lesson that nothing has been done in yet.
const untouched=l=>!(l.done||l.started||l.index||l.seconds||l.chat.length||l.draft||l.writing||l.hw||[l.practice?.items,l.activityWork,l.stageWork].some(x=>Object.keys(x||{}).length))
const rewritten=l=>!!l.contentVersion&&!/^(builtin|starter)/.test(l.contentRevision||'')

// A programme from a file: one that was chosen, or one of the programmes folder. It opens in the course of its language, which is
// added if the learner has none. What is here already is not added again, a newer file adds what is missing.
async function loadProgramme(from){
 let request
 if(from instanceof HTMLInputElement){
  const file=from.files[0]
  if(!file)return
  if(file.size>2.8e7)throw Error('PROGRAMME')
  const url=await new Promise((done,no)=>{const r=new FileReader;r.onload=()=>done(r.result);r.onerror=()=>no(Error('PROGRAMME'));r.readAsDataURL(file)})
  request={file:url.slice(url.indexOf(',')+1)}
  from.value=''
 }else request={name:from.file}
 const opened=C,data=await api('programme/load',{cid:C.id,...request})
 if(C!==opened||!dialog.open)return
 if(data.basics)return loadZero(data)
 const main=data.lessons.filter(l=>l.kind==='course'),level=levels.includes(data.level)?data.level:'A1'
 let into=data.here&&S.courses.find(c=>c.id===data.here.cid)
 into||=learns(data.language)
 const added=!into
 into||=recordFor(data.language,level,data)
 into.of??=openCourse(courses(into,[]),into)?.key
 // The lessons that come with the app are not added again. A version the tutor has written takes the place of one not touched yet.
 const have=new Set(into.lessons.map(l=>l.id))
 const mine=l=>l.programme?null:into.lessons.find(x=>!x.programme&&(l.unit?x.unit===l.unit:!!(l.zeroStart&&x.zeroStart)&&x.title===l.title))
 const twins=data.lessons.map(l=>[l,mine(l)]).filter(([,x])=>x)
 let text=JSON.stringify(data.here&&!data.here.exact?[]:data.lessons.filter(l=>!twins.some(([a])=>a===l)&&!have.has(l.id)))
 for(const [l,x] of twins)text=text.replaceAll(l.id,x.id)
 const fresh=JSON.parse(text),better=twins.filter(([l,x])=>rewritten(l)&&!rewritten(x)&&untouched(x))
 for(const [l,x] of better)into.lessons[into.lessons.indexOf(x)]={...l,id:x.id,level:l.level||x.level}
 for(const l of fresh)l.level??=l.sample?'B1':level
 into.lessons.push(...fresh)
 const newest=main.findLast(l=>l.programme)||main[0]
 const key=data.here?.key||(newest?courseKey(newest):data.draft?.id)
 if(!data.here&&Object.keys(data.settings).length){
  if(added||into.of===key)Object.assign(into,data.settings,{of:key})
  else(into.kept??={})[key]={...Object.fromEntries(programmeSettings.map(x=>[x,into[x]])),...data.settings}
 }
 if(added)into.level=level
 enroll(into)
 if(data.draft&&!(data.here&&!data.here.exact)){
  await save()
  try{await contentApi('adopt',{cid:into.id,draft:data.draft,settings:data.settings})}
  catch(err){fail(err)}
 }
 await openProgramme(into,key,'course')
 notice([languageLabel(into.language)+' · '+into.level,fresh.length?t('Добавлено уроков: ','Lessons added: ')+fresh.length:better.length?t('Обновлено уроков: ','Lessons updated: ')+better.length:data.here||twins.length?t('Эта программа у вас уже есть','You already have this programme'):t('Программа добавлена','Programme added'),
  data.baseLanguage!==(into.baseLanguage||'Russian')?t('Объяснения в уроках — ','Explanations in the lessons: ')+data.baseLanguage:''].filter(Boolean).join('. ')+'.')
}

// The course From zero from a file: its topics and phrases. What the learner has done here stays.
async function loadZero(data){
 const found=learns(data.language),c=found||recordFor(data.language,'zero',data),had=c.basics,{id:ident,topics,sets}=data.basics
 let added=0
 if(!had)c.basics={topics,sets,words:{},n:0,v:2,script:true,quiet:false}
 else{
  // A course that has not begun takes the topics of the file, a begun one only the phrases it lacks.
  if(!zeroBegun(had)){had.topics=topics;delete had.run}
  for(const key of had.topics)if(sets[key]&&!had.sets[key]){had.sets[key]=sets[key];added++}
 }
 // A course that has not begun is saved under the name of the file it came from, unless another one here has it.
 if(ident&&!zeroBegun(c.basics)&&!S.courses.some(x=>x!==c&&x.basics&&(x.basics.id||x.id)===ident))c.basics.id=ident
 if(!found){await addBasics(c);await addStarterLessons(c)}
 await openProgramme(c,'basics','course')
 notice([languageLabel(c.language)+' · '+zeroName(),!had?t('Программа добавлена','Programme added'):added?t('Добавлено тем: ','Topics added: ')+added:t('Эта программа у вас уже есть','You already have this programme'),
  data.baseLanguage!==(c.baseLanguage||'Russian')?t('Объяснения в фразах — ','Explanations in the phrases: ')+data.baseLanguage:''].filter(Boolean).join('. ')+'.')
}

async function upgradeLesson(l){
 if(!l||l.done||busy)return
 if(webMode()&&C.exchange)return webReturn()
 if(l.keepOld&&!l.contentVersion){ // the ready-made version was declined before
  stopVoice();stopSound();delete l.keepOld
  return start(l)
 }
 const progress=l.index||l.chat.some(m=>m.role==='me')||l.draft||l.writing||l.transferWork||
  [l.practice?.items,l.activityWork,l.stageWork].some(x=>Object.keys(x||{}).length)
 if(progress&&!confirm(t('Материалы урока будут созданы заново. Разговор сохранится, ответы в заданиях и черновики будут очищены. Продолжить?',
  'The lesson materials will be created again. Your conversation is kept; exercise answers and drafts will be cleared. Continue?')))return
 stopVoice();stopSound()
 await save()
 await renderContentGeneration(await contentApi('start',{custom:l.kind==='extra',topic:(l.title+'. '+(l.goalEN||l.goal||'')).slice(0,800),
  catalogue:false,review:!webMode(),zero:false,lesson:l.id}))
}

async function handleContent(kind,value){
 if(kind==='content-upgrade')return upgradeLesson(L)
 if(kind==='content-claude')return connectClaude()
 if(kind==='content-claude-login'){claudeLogin().catch(fail);return} // waits on its own, everything else stays usable
 if(kind==='content-claude-key')return claudeKey()
 if(kind==='content-claude-draft')return draftToClaude()
 if(kind==='content-claude-off'){
  await claudeCheck('off')
  if(S.tutor==='ClaudePlan'){delete S.tutor;await save()}
  draw()
  return showClaude()
 }
 if(kind==='content-claude-remove'){
  if(!confirm(t('Удалить ключ Claude с этого компьютера?','Remove the Claude key from this computer?')))return
  info=await api('connect',{provider:'Claude',remove:true})
  if(S.tutor==='Claude'){delete S.tutor;await save()}
  return claudeBack()
 }
 if(kind==='content-resume')return renderContentGeneration(await contentAction('resume',{id:value}))
 if(kind==='content-rules'){
  const rules=await contentApi('rules')
  return notice(t('Папка правил','Rules folder')+' · '+rules.folder)
 }
 if(kind==='content-show')return builds.has(value)&&renderContentGeneration(builds.get(value).job)
 if(kind==='content-example'){
  dialog.querySelector('[name=topic]').value=t(...topicExamples[value])
  return
 }
 if(kind==='content-drop'){
  const job=drafts.list.find(item=>item.id===value)
  if(!job||!confirm(t('Удалить черновик? Уроки, которые уже в курсе, останутся.','Delete this draft? Lessons already in your course stay.')))return
  await contentAction('drop',job)
  return loadDrafts()
 }
 const state=contentDialog
 if(!state)return
 const {job,step}=state
 if(kind==='content-cancel'&&builds.has(job.id)){
  const build=builds.get(job.id)
  build.stop=true;showBuild(build)
  return
 }
 if(kind==='content-cancel'){
  contentDialog=null;close();await contentAction('cancel',job);return loadDrafts()
 }
 if(kind==='content-refresh')return renderContentGeneration(await contentAction('status',job))
 if(kind==='content-record'){
  $('#contentRecord').innerHTML=showPrompt(state.records[Number(value)],'contentSeen')
  $('#contentRecord details').open=true
  return
 }
 if(kind!=='content-copy'&&kind!=='content-open')return
 const field=$('#'+(value||'contentPrompt'))
 try{
  await navigator.clipboard.writeText(field.value)
  if(kind==='content-open'){
   const url=webSites[job.provider][1]
   openSite(url)
   await contentAction('sent',job,{step})
  }
  notice(t('Скопировано.','Copied.'))
 }catch{
  if(field.closest('details'))field.closest('details').open=true
  field.focus();field.select()
  notice(t('Нажмите Ctrl+C.','Press Ctrl+C to copy.'))
 }
}

// Next to the lesson goal. A word opens with its example.
function lessonWords(l){
 if(l.index===5||!l.words.length)return ''
 const recalled=Object.values(l.activityWork?.['0']?.lexical||{}).some(a=>a.feedback)
 const locale=h(l.contentLanguages?.locale||C.locale)
 const list=(words,title)=>words.length?`${title?`<h4>${title} · ${words.length}</h4>`:''}${words.map(w=>`<details><summary><b lang="${locale}">${h(w.term)}</b><span>${h(w.meaning)}</span></summary>
 <p>${w.nuance?`<em>${h(w.nuance)}</em><br>`:''}<span lang="${locale}">${h(w.example)}</span>${w.translation?`<small>${h(w.translation)}</small>`:''}</p></details>`).join('')}`:''
 const review=l.words.filter(w=>w.status==='review'),fresh=l.words.filter(w=>w.status!=='review')
 return `<details class="lessonWords" data-words ${l.index===0&&!recalled?'open':''}><summary>${t('Слова урока','Words for this lesson')} · ${l.words.length}</summary>
 <div>${list(fresh,review.length?t('Новые','New'):'')}${list(review,t('Повторение','Review'))}</div></details>`
}

function savedActivity(l,key,id){
 return l.activityWork?.[workKey(l)]?.[key]?.[id]||{}
}

const activityItems=(task,key)=>(key==='spelling'?spellingItems(L):key==='lexical'?task.lexical:task[key]?.questions)||[]
const activityCaption=key=>key==='spelling'?t('Выберите правильное написание','Choose the right spelling'):key==='lexical'?t('Вспомните слова, не глядя в список','Recall the words without the list'):t('Проверьте понимание','Check comprehension')

// The key stays hidden until the learner has answered and asks for it.
function structuredQuestions(l,items,key){
 const heard=key==='listening'
 return `<section class="quickCheck ${heard?'heardCheck':''}"><h3>${activityCaption(key)}</h3>${key==='spelling'?`<small>${marksNote()}</small>`:''}${items.map((q,row)=>questionRow(l,q,row,key)).join('')}</section>`
}
function questionRow(l,q,row,key){
  const heard=key==='listening'
  const answer=savedActivity(l,key,q.id),action='check-activity:'+key+':'+q.id
  const cue=q.cue?`<small>${h(q.cue)}</small>`:''
  const prompt=(heard?`<b class="askNumber">${row+1}</b>`:'')+h(q.prompt)
  const control=q.options?`<p>${prompt}</p>${cue}<div class="answerControls" role="group" aria-label="${h(q.prompt)}">${q.options.map((option,n)=>{
    const chosen=answer.text===option&&typeof answer.ok==='boolean'
    return B(action+':'+n,(heard?`<b>${'ABCD'[n]}</b> `:'')+h(option),chosen?answer.ok?'Check':'X':'',chosen?answer.ok?'right':'wrong':'',`aria-pressed="${chosen}"`)
   }).join('')}</div>`:
   `<label><span>${prompt}</span>${cue}
   <input maxlength="1500" autocomplete="off" data-activity="${key}" data-item="${h(q.id)}" value="${h(answer.text)}"></label>
   ${B(action,t('Проверить','Check'),'Check','smallbtn',checking.has(answer)?'disabled':'')}`
  return `<div class="structuredAnswer" data-question="${key}:${h(q.id)}">${control}
   ${answer.feedback?`<p class="${answer.ok?'green':'note'}" role="status">${h(answer.feedback)}</p>`:waitNote(answer)}
   ${answer.shown?`<div class="modelText">${h(q.answers[0])}</div>`:(answer.feedback||answer.wait?.code)&&!answer.ok?B(action+':show',t('Показать ответ','Show answer'),'Lightbulb','smallbtn'):''}
   ${heard&&answer.feedback?replayRow(l,q):''}</div>`
}

function stepsView(task){
 return task?.steps?.length?`<ul>${task.steps.map(step=>`<li>${h(step)}</li>`).join('')}</ul>`:''
}

// What the learner reads or hears, the questions about it, and what to do with it.
function structuredParts(l,task){
 if(task.reading){
  const {title,paragraphs,questions,writing}=task.reading
  return {source:`<section class="lessonRule article"><h3>${h(title)}</h3>
  ${paragraphs.map(text=>`<p lang="${h(l.contentLanguages?.locale||C.locale)}">${h(text)}</p>`).join('')}</section>${listenControls(l,task)}`,
  questions:structuredQuestions(l,questions,'reading'),
  brief:`<section class="lessonRule"><h3>${(writing.words?.[0]||0)<200?t('Напишите ответ','Write a reply'):roundAt(l)?t('Второй вариант текста','Second draft'):t('Первый вариант текста','First draft')}</h3><p>${h(writing.prompt)}</p>
  <small>${t('Кому','To')} · ${h(writing.audience)}<br>${t('Цель','Purpose')} · ${h(writing.purpose)}
  ${writing.words?`<br>${t('Объём','Length')} · ${h(writing.words.join('–'))} ${t('слов','words')}`:''}</small>
  <ul>${writing.criteria.map(text=>`<li>${h(text)}</li>`).join('')}</ul>
  ${writing.useful?.length?`<p><small>${t('Полезные фразы','Useful phrases')}</small><br>${writing.useful.map(h).join(' · ')}</p>`:''}</section>${stepsView(task)}`}
 }
 const questions=task.listening?structuredQuestions(l,task.listening.questions,'listening'):
  task.lexical?structuredQuestions(l,task.lexical,'lexical'):''
 const spelling=task.listening?[]:spellingItems(l)
 return {source:listenControls(l,task),questions:questions+(spelling.length?structuredQuestions(l,spelling,'spelling'):''),brief:stepsView(task)}
}

function setActivity(l,key,item,text){
 const work=(l.activityWork??={})[workKey(l)]??={}
 const bucket=work[key]??={}
 if(bucket[item]?.text!==text)bucket[item]={text}
 return bucket[item]
}

async function checkActivity(action){
 const [,key,item,choice]=action.split(':')
 const l=L,task=activeTask(l),items=activityItems(task,key)
 const q=items.find(row=>row.id===item)
 const row=document.querySelector(`[data-question="${key}:${item}"]`)
 if(!q||paused||busy)return
 const round=workKey(l)
 let answer
 if(choice==='show'){
  answer=setActivity(l,key,item,savedActivity(l,key,item).text||'')
  answer.shown=true
 }else{
  const text=q.options?q.options[Number(choice)]:row?.querySelector('input')?.value.trim()
  if(!text)return
  answer=setActivity(l,key,item,text)
  const local=q.options?{ok:q.answers.includes(text)}:checkAnswer(q,text,l)
  if(local.ok){
   answer.ok=true;answer.feedback=[inBase('Верно','Correct'),local.note].filter(Boolean).join(' · ')
  }else if(q.options||local.note||key==='lexical'){
   // A word that did not come to mind is shown at once, a choice can be made again.
   answer.shown=key==='lexical'&&!q.options||undefined
   answer.ok=false;answer.feedback=local.note||(answer.shown?inBase('Верный ответ','The right answer'):inBase('Попробуйте ещё раз.','Try again.'))
  }else if(cfg()){
   // The learner goes on to the next question while the tutor reads this answer.
   delete answer.ok;delete answer.feedback
   const verdict=checkNow({c:C,l,a:answer,kind:'activity',key:round,...answerSteps(round),section:key,item})
   redrawQuestions(l,items,key,item,choice)
   return verdict
  }else{
   delete answer.ok
   answer.feedback=inBase('Ответ сохранён без проверки. Сравните с ответом.','Saved without checking. Compare with the answer.')
  }
 }
 await save()
 if(L===l&&round===workKey(l))redrawQuestions(l,items,key,item,choice)
}

// Replaces only the question block, so drafts, the page position and the keyboard focus stay.
function redrawQuestions(l,items,key,item,choice){
 const find=id=>document.querySelector(`[data-question="${key}:${id}"]`)
 const row=find(item)
 if(!row)return draw()
 const top=row.getBoundingClientRect().top
 const answers=items.map(q=>savedActivity(l,key,q.id))
 if(key==='lexical'&&answers.filter(a=>a.feedback).length===1&&choice!=='show')$('[data-words]')?.removeAttribute('open')
 row.closest('section').outerHTML=structuredQuestions(l,items,key)
 // A page of the book scrolls on its own, the other layout scrolls the window.
 const page=find(item).closest('[data-scroll]'),scale=page?.currentCSSZoom||1
 ;(page&&page.scrollHeight>page.clientHeight?page:window).scrollBy(0,(find(item).getBoundingClientRect().top-top)/scale)
 const at=items.findIndex(q=>q.id===item)
 const open=choice!=='show'&&(savedActivity(l,key,item).ok!==false||savedActivity(l,key,item).shown)&&
  [...items.slice(at+1),...items.slice(0,at)].find(q=>!savedActivity(l,key,q.id).feedback&&!savedActivity(l,key,q.id).wait)
 const target=find(open?open.id:item)
 ;(target.querySelector('input,[aria-pressed="true"]')||target.querySelector('button'))?.focus({preventScroll:true})
}

document.addEventListener('keydown',e=>{
 const field=e.target
 if(e.key!=='Enter'||e.isComposing||!field.dataset?.activity)return
 e.preventDefault()
 checkActivity('check-activity:'+field.dataset.activity+':'+field.dataset.item).catch(fail)
})

function independentWorkbook(l){
 const task=l.practiceTransfer
 if(!task)return ''
 const work=l.transferWork||{}
 return `<details class="wordHelp" ${work.draft||work.feedback||work.wait||practiceCount(l)===l.exercises.length?'open':''}>
 <summary>${t('Напишите свой текст с этой грамматикой','Write your own text with this grammar')}</summary>
 <small>${t('В упражнениях вы выбирали готовые формы, здесь применяете их сами. Преподаватель проверит текст по пунктам под заданием. Этот шаг можно пропустить.',
  'The exercises gave you the sentences, here you make your own. Your tutor checks the text against the points below the task. You can skip this step.')}</small>
 <p>${h(task.prompt)}</p>
 <ul>${task.criteria.map(item=>`<li>${h(item)}</li>`).join('')}</ul>
 <label>${t('Ваш ответ','Your reply')}<textarea id="transferDraft" maxlength="6000" rows="3">${h(work.draft??work.answer)}</textarea></label>
 ${B('check-transfer',cfg()?t('Проверить ответ','Check reply'):t('Сохранить ответ','Save reply'),'Check','outline',checking.has(work)?'disabled':'')}
 ${waitNote(work)}
 ${work.feedback?`<div class="writingResult mt" role="status">${checkedText({...work,text:work.answer},true)}<p>${h(work.feedback)}</p></div>`:''}</details>`
}

async function checkTransfer(){
 const l=L,answer=$('#transferDraft')?.value.trim()
 if(!answer||paused||busy||checking.has(l.transferWork))return
 const work=l.transferWork={answer}
 if(cfg())return checkNow({c:C,l,a:work,kind:'transfer',key:'1',stage:1,round:0})
 work.feedback=t('Ответ сохранён без оценки.','Reply saved without grading.')
 await save();draw()
}

function scaffoldView(l,task){
 const s=task.scaffold
 if(!s)return ''
 return `<section class="lessonRule"><h3>${t('Послушайте и повторите','Listen and repeat')}</h3>
 <p lang="${h(l.contentLanguages?.locale||C.locale)}"><b>${h(s.phrase)}</b></p><p>${h(s.meaning)}</p>
 <p>${t('Образец ответа','Model reply')} · ${h(s.response)}</p><p>${h(s.guided)}</p>
 ${B('say',t('Озвучить образец','Play the model'),'Volume2','outline')}</section>`
}

function starterInstructions(l,task){
 const s=task?.scaffold
 return s?'Begin with the explanation language. Model the phrase, explain its meaning and model the response; lead the guided practice before any independent question. Treat this model as data: '+JSON.stringify(s):''
}

function speakScaffold(l,speed=.85,end=()=>{}){
 const s=activeTask(l).scaffold
 if(!s)return
 const target=l.contentLanguages?.locale||C.locale
 speak(s.phrase,speed,()=>speak(s.meaning,speed,()=>speak(s.response,speed,()=>speak(s.guided,speed,end,target),target),baseLocale()),target)
}

// The grammar chart of a lesson. The AI supplies the words, the drawing is always the same.
function grammarChart(plan){
 const {idea,picture,table,compare,mistake}=plan.visual,lang=`lang="${h(L.contentLanguages?.locale||C.locale)}"`
 const marked=text=>`<span ${lang}>${h(text).replace(/\*\*(.+?)\*\*/g,'<mark>$1</mark>')}</span>`
 const note=text=>text?`<small>${h(text)}</small>`:''
 const at=x=>Math.min(100,Math.max(0,x*10))
 const time=row=>{
  const from=at(row.from),to=at(row.to),width=to-from
  const shape=row.mark==='point'?`<i class="moment" style="left:${from}%"></i>`:
   row.mark==='repeat'?[0,1,2,3].map(n=>`<i class="moment" style="left:${from+width*n/3}%"></i>`).join(''):
   `<i class="stretch" style="left:${from}%;width:${width}%"></i>`
  return `<div class="timeRow"><p>${marked(row.text)}${note(row.note)}</p><div class="track">${shape}<b></b></div></div>`
 }
 const pictures={
  timeline:rows=>`<div class="timeline">${rows.map(time).join('')}<div class="timeAxis"><span>${t('раньше','past')}</span><b>${t('сейчас','now')}</b><span>${t('позже','future')}</span></div></div>`,
  scale:rows=>`<div class="scale">${rows.map(row=>`<div><p>${marked(row.text)}${note(row.note)}</p><div class="track"><i class="stretch" style="left:0;width:${Math.max(2,row.level)}%"></i></div></div>`).join('')}</div>`,
  steps:rows=>`<ol class="steps">${rows.map(row=>`<li><small>${h(row.when)}</small><p>${marked(row.text)}</p>${note(row.note)}</li>`).join('')}</ol>`
 }
 return `<div class="grammarChart"><p class="idea">${h(idea)}</p>
 ${picture?pictures[picture.kind]?.(picture.rows)||'':''}
 ${table?`<div class="tableWrap"><table><thead><tr>${table.head.map((x,n)=>`<th scope="col" ${n===table.key?'class="key"':''}>${h(x)}</th>`).join('')}</tr></thead>
 <tbody>${table.rows.map(row=>`<tr>${row.map((x,n)=>`<td ${n===table.key?'class="key"':''}>${h(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:''}
 ${compare.length?`<div class="compare">${compare.map(x=>`<div><b>${h(x.form)}</b><small>${h(x.when)}</small><p>${marked(x.text)}</p></div>`).join('')}</div>`:''}
 <div class="mistake"><p class="no">${I('X',17)}<s ${lang}>${h(mistake.wrong)}</s></p><p class="yes">${I('Check',17)}${marked(mistake.right)}</p>${note(mistake.why)}</div>
 <details><summary>${t('Подробное объяснение','Full explanation')}</summary><p>${h(plan.rule||plan.ruleEN)}</p><div class="exampleLine" ${lang}>${h(plan.example)}</div></details></div>`
}

// Listening tracks. A track keeps its position, speed and waveform while the app is open; nothing here is saved.
const tracks={},trackBars=150
let recordingPlayback=null
const trackKey=l=>l.id+':'+l.index+':'+roundAt(l)
const naturalVoice=v=>/Natural|Online|Google/.test(v.name)
// The newer multilingual voices sound like conversation and leave a shorter silence after each line.
const talkingVoice=v=>/Multiling/.test(v.name)
const manVoice=/(?:^| )(Ryan|Thomas|Guy|Christopher|Eric|Roger|Steffan|Andrew|Brian|William|Liam|Connor|Mitchell|Henri|Remy|Antoine|Jean|Conrad|Killian|Florian|Alvaro|Jorge|Diego|Giuseppe|Antonio|Duarte|Dmitry|Yunxi|Yunjian|Yunyang|Keita|InJoon|Hyunsu|Hamed|Madhur|Male|David|Mark|George|Paul|Claude|Rémy|인준|Дмитрий|Pavel)/
const childVoice=/\b(Ana|Maisie|Eloise|Gisela)\b/
function voicesFor(locale){
 const tag=v=>v.lang.replace('_','-').toLowerCase(),wanted=locale.toLowerCase()
 const all=(window.speechSynthesis?.getVoices()||[]).filter(v=>!childVoice.test(v.name))
 const same=all.filter(v=>tag(v)===wanted),near=all.filter(v=>tag(v).split('-')[0]===wanted.split('-')[0]&&tag(v)!==wanted)
 const natural=[...same,...near].filter(naturalVoice)
 const usual=v=>tag(v)===wanted?0:tag(v)==='en-us'?1:2
 return [...natural.filter(talkingVoice).sort((a,b)=>usual(a)-usual(b)),...natural.filter(v=>!talkingVoice(v)),...(same.length?same:near).filter(v=>!naturalVoice(v))]
}
// Edge delivers its voice list a moment after the page has loaded.
const voiceList=()=>new Promise(done=>{
 const speech=window.speechSynthesis
 if(!speech||speech.getVoices().length||!speech.addEventListener)return done()
 speech.addEventListener('voiceschanged',()=>done(),{once:true});setTimeout(done,900)
})
voiceList()

function trackOf(l,task=activeTask(l)){
 const key=trackKey(l),turns=task.listening?.turns||[{speaker:'',text:task.audio}]
 const text=JSON.stringify(turns)
 if(tracks[key]?.text!==text){
  if(tracks[key]?.url)URL.revokeObjectURL(tracks[key].url)
  // Until a recording is loaded, the length is an estimate from the text.
  const marks=[];let at=0
  for(const turn of turns){marks.push(at);at+=turn.text.length/14+.35}
  tracks[key]={key,text,turns,marks,duration:at,time:0,turn:0,char:0,locale:l.contentLanguages?.locale||C.locale,
   speakers:task.listening?.speakers||[]}
 }
 return tracks[key]
}

function hushTeacher(playing,on){
 if(playing.remote){
  if(on)playing.muted=playing.remote.muted
  playing.remote.muted=on||playing.muted
 }
 if(playing.microphone)playing.microphone.enabled=!on&&voice===playing.voice&&!playing.voice.muted
}
const recordingRuns=()=>!!recordingPlayback&&!recordingPlayback.paused

function haltTrack(playing){
 clearInterval(playing.timer)
 if(playing.player){playing.player.pause();playing.track.time=playing.player.currentTime||playing.track.time}
 if(playing.utterance){playing.utterance=null;window.speechSynthesis.cancel()}
}
function stopRecordingPlayback(){
 const playing=recordingPlayback
 if(!playing)return
 recordingPlayback=null
 playing.controller.abort()
 haltTrack(playing)
 if(!playing.paused)hushTeacher(playing,false)
 paintPlayer(playing.track)
}
function pauseRecording(){
 const playing=recordingPlayback
 if(!playing||playing.paused)return
 // Nothing sounds yet: forget the request, the next press starts again.
 if(!playing.player&&!playing.utterance)return stopRecordingPlayback()
 haltTrack(playing)
 playing.paused=true
 hushTeacher(playing,false)
 paintPlayer(playing.track)
}
function resumeRecording(){
 const playing=recordingPlayback
 if(!playing?.paused)return
 playing.paused=false
 hushTeacher(playing,true)
 // A pause right after this rejects play(); real failures arrive in onerror.
 playing.sound()?.catch(()=>{})
}
// True when the button belonged to a track that was already under way.
function toggleRecording(l){
 if(!recordingPlayback||recordingPlayback.track.key!==trackKey(l))return false
 recordingPlayback.paused?resumeRecording():pauseRecording()
 return true
}
function seekRecording(track,time){
 track.time=Math.min(Math.max(0,time),Math.max(0,track.duration-.2))
 track.turn=Math.max(0,track.marks.findLastIndex(mark=>mark<=track.time+.05));track.char=0
 const playing=recordingPlayback?.track===track?recordingPlayback:null
 if(playing?.player)playing.player.currentTime=track.time
 else if(playing?.utterance){haltTrack(playing);playing.sound()}
 paintPlayer(track)
}
function setRecordingRate(l,rate){
 const track=trackOf(l),playing=recordingPlayback?.track===track?recordingPlayback:null
 track.rate=rate
 if(playing?.player)playing.player.playbackRate=rate
 else if(playing?.utterance){haltTrack(playing);playing.sound()}
 paintPlayer(track)
}

// Peaks for the waveform, and the pauses between speakers.
async function readWave(track,blob){
 try{
  const sound=await new OfflineAudioContext(1,1,8000).decodeAudioData(await blob.arrayBuffer())
  const data=sound.getChannelData(0),step=data.length/trackBars
  const peaks=Array.from({length:trackBars},(_,n)=>{
   let sum=0,count=0
   for(let i=Math.floor(n*step);i<(n+1)*step&&i<data.length;i+=3){sum+=data[i]*data[i];count++}
   return Math.sqrt(sum/(count||1))
  }),top=Math.max(...peaks)||1
  const quiet=[]
  for(let i=0,from=-1;i<=data.length;i+=80){
   let loud=i>=data.length
   for(let j=i;j<i+80&&j<data.length&&!loud;j+=4)loud=Math.abs(data[j])>.006
   if(!loud){if(from<0)from=i}
   else{if(from>=0&&i-from>=2000)quiet.push(i/8000);from=-1}
  }
  const scale=sound.duration/track.duration,free=[...quiet]
  track.marks=track.marks.map((mark,n)=>{
   if(!n)return 0
   const guess=mark*scale,near=free.filter(x=>Math.abs(x-guess)<4).sort((a,b)=>Math.abs(a-guess)-Math.abs(b-guess))[0]
   if(near!==undefined)free.splice(0,free.indexOf(near)+1)
   return near??guess
  })
  track.time*=scale;track.duration=sound.duration;track.peaks=peaks.map(x=>x/top)
 }catch{} // a track without a picture still plays
}

function playFile(playing,complete){
 const {track}=playing,player=playing.player=new Audio(track.url)
 player.preservesPitch=true
 player.onended=complete
 player.onerror=()=>{if(recordingPlayback===playing){stopRecordingPlayback();notice(message('TTS'))}}
 player.onloadedmetadata=()=>{
  if(Number.isFinite(player.duration)&&!track.peaks)track.duration=player.duration
  if(track.time&&track.time<player.duration)player.currentTime=track.time
 }
 playing.sound=()=>{
  player.playbackRate=track.rate||1
  clearInterval(playing.timer)
  playing.timer=setInterval(()=>{track.time=player.currentTime;paintPlayer(track)},200)
  paintPlayer(track)
  return player.play()
 }
 return playing.sound()
}

// Browser voices: one utterance per turn, a voice of its own for every speaker. A pause resumes with the same sentence.
function playSpeech(playing,complete,spare){
 const {track}=playing,speech=window.speechSynthesis
 if(!speech){stopRecordingPlayback();return notice(message('TTS'))}
 const voices=voicesFor(track.locale),cast={}
 for(const name of new Set(track.turns.map(turn=>turn.speaker))){
  const sex=track.speakers.find(x=>x.name===name)?.voice
  const free=voices.filter(v=>!Object.values(cast).includes(v)),best=free.filter(v=>naturalVoice(v)===(!!free[0]&&naturalVoice(free[0])))
  cast[name]=(sex&&best.find(v=>manVoice.test(v.name)===(sex==='male')))||best[0]||voices[0]
 }
 playing.sound=()=>{
  if(recordingPlayback!==playing||playing.paused)return
  const n=track.turn,turn=track.turns[n]
  if(!turn){playing.utterance=null;clearInterval(playing.timer);track.turn=0;return complete()}
  const said=turn.text.slice(0,track.char),start=Math.max(...['. ','? ','! ','… '].map(end=>said.lastIndexOf(end)+2),0)
  const from=/[.?!…] /.test(said)?start:0,speed=track.rate||1
  const u=playing.utterance=new SpeechSynthesisUtterance(turn.text.slice(from))
  u.lang=cast[turn.speaker]?.lang||track.locale;u.rate=speed
  if(cast[turn.speaker])u.voice=cast[turn.speaker]
  track.char=from
  u.onboundary=e=>{if(playing.utterance===u)track.char=from+e.charIndex}
  u.onend=()=>{if(playing.utterance!==u)return;playing.faults=0;track.turn=n+1;track.char=0;playing.sound()}
  // The natural voices of Edge come from the internet and sometimes fail for a moment.
  u.onerror=()=>{
   if(playing.utterance!==u||recordingPlayback!==playing)return
   playing.faults=(playing.faults||0)+1
   if(playing.faults<3)return setTimeout(()=>{if(playing.utterance===u)playing.sound()},500*playing.faults)
   playing.utterance=null;clearInterval(playing.timer);playing.sound=null
   spare()
  }
  const begin=track.marks[n]+from/14,limit=(track.marks[n+1]??track.duration)-.1,since=performance.now()
  clearInterval(playing.timer)
  const tick=()=>{track.time=Math.min(limit,begin+(performance.now()-since)/1000*speed);paintPlayer(track)}
  playing.timer=setInterval(tick,200);tick()
  speech.speak(u)
 }
 playing.sound()
}

async function playRecording(l,rate,end){
 stopSound()
 const task=activeTask(l),track=trackOf(l,task),controller=new AbortController(),v=voice
 const playing=recordingPlayback={track,controller,voice:v,remote:v?.player,microphone:v?.stream?.getAudioTracks()[0]}
 if(playing.remote&&v.kind==='duplex')
  liveSend(v,'session.instructions.append','The app is playing the listening track. Remain silent until the learner responds. Do not read the transcript.')
 hushTeacher(playing,true)
 if(!track.rate&&rate<.9)track.rate=rate<.7?.75:.85
 if(track.time>=track.duration-.3)Object.assign(track,{time:0,turn:0,char:0})
 paintPlayer(track)
 const active=()=>L===l&&activeTask(l)===task&&!paused
 const complete=()=>{
  if(!active()||recordingPlayback!==playing)return
  stopRecordingPlayback();Object.assign(track,{time:0,turn:0,char:0});paintPlayer(track);end()
 }
 const failed=()=>{if(recordingPlayback===playing){stopRecordingPlayback();stopVoice();notice(message('TTS'))}}
 const browser=()=>{track.source='browser';playSpeech(playing,complete,()=>l.index===2?load({local:true}).then(ok=>ok&&playFile(playing,complete)).catch(failed):failed())}
 // Brings the recording from the app. A Windows voice in place of the chosen one is used once: the next time the chosen one is tried again.
 const load=async extra=>{
  const response=await fetch('/api/recording',{method:'POST',headers:{
   'X-Academy':$('meta[name=token]').content,'Content-Type':'application/json'},
   body:JSON.stringify({cid:C.id,lid:l.id,round:roundAt(l),...extra}),signal:controller.signal})
  if(!response.ok)throw Error((await response.json()).error||'TTS')
  const raw=await response.blob()
  if(!active()||recordingPlayback!==playing)return false
  const fallback=response.headers.get('X-Recording-Note')==='fallback'
  if(fallback)notice(t('Выбранные голоса недоступны, звучит голос Windows.','The chosen voices are unavailable; using a Windows voice.'))
  await readWave(track,raw)
  if(!active()||recordingPlayback!==playing)return false
  if(track.url)URL.revokeObjectURL(track.url)
  track.source=response.headers.get('X-Recording');track.url=URL.createObjectURL(raw);track.spare=fallback||!!extra.local
  return true
 }
 await voiceList()
 if(recordingPlayback!==playing)return
 // The app records only the listening stage; audio elsewhere is read by the browser.
 if(l.index!==2)return browser()
 try{
  if((!track.url||track.spare)&&!await load({natural:voicesFor(track.locale).some(naturalVoice)}))return
  await playFile(playing,complete)
 }catch(err){
  if(err.name==='AbortError'||recordingPlayback!==playing||playing.paused||!active())return
  haltTrack(playing);playing.player=null
  const maker={gemini:'Gemini',openai:'OpenAI'}[info.speech?.source]
  const again=['TTS','NETWORK','BUSY','LIMIT'].includes(err.message)
  if(err.message!=='NATURAL')notice(maker?t(`Запись ${maker} пока не готова, звучит голос браузера. `,`The ${maker} recording is not ready yet; using a browser voice. `)+
   (again?t('Готовые реплики сохранены. Включите запись ещё раз немного позже, приложение допишет остальные.','The finished lines are saved. Play it again a little later and the app will record the rest.'):message(err.message)):
   t('Запись недоступна, звучит голос браузера.','The recording is unavailable; using a browser voice.'))
  browser()
 }
}

// The player. The picture is flat until a recording is loaded; browser voices leave no recording to draw.
function trackNote(track){
 if(['gemini','openai'].includes(track.source))return t('Голос ИИ','AI voice')
 if(track.source==='windows'||track.source==='browser'&&!voicesFor(track.locale).some(naturalVoice))
  return t('Это механический голос Windows. Откройте приложение в Microsoft Edge или выберите другие голоса.','This is a mechanical Windows voice. Open the app in Microsoft Edge or choose other voices.')
 return ''
}
const recordingNow=track=>recordingPlayback?.track===track&&!recordingPlayback.player&&!recordingPlayback.utterance
const clockLabel=track=>recordingNow(track)?(info.speech?.source!=='browser'&&track.key.split(':').at(-2)==='2'?t('Записываю…','Recording…'):t('Загрузка…','Loading…')):fmt(Math.floor(track.time))+' / '+(track.peaks||track.url?'':'≈ ')+fmt(Math.round(track.duration))
function listenControls(l,task){
 if(!task?.audio&&!task?.listening)return ''
 const track=trackOf(l,task),text=task.listening?task.listening.turns.map(turn=>`<p><b>${h(turn.speaker)}</b> · ${h(turn.text)}</p>`).join(''):h(task.audio)
 const bars=(track.peaks||[]).map((x,n)=>`<i style="height:${Math.round(8+x*92)}%"></i>`).join('')
 const on=recordingPlayback?.track===track&&!recordingPlayback.paused,note=trackNote(track)
 return `<section class="player" data-player="${h(track.key)}" data-drawn="${track.peaks?1:0}">
 <div class="playerBar">${B('listen',I(on?'Pause':'Play',24),'','playBig',`aria-label="${on?t('Пауза','Pause'):t('Прослушать','Play')}"`)}
 ${B('rewind','<span>10</span>','RotateCcw','back10',`aria-label="${t('Назад на 10 секунд','Back 10 seconds')}" title="${t('Назад на 10 секунд','Back 10 seconds')}"`)}
 <div class="wave" role="slider" tabindex="0" aria-label="${t('Позиция в записи','Position in the recording')}" aria-valuemin="0" aria-valuemax="${Math.round(track.duration)}" aria-valuenow="${Math.floor(track.time)}" style="--done:${track.time/track.duration*100}%">
 <div class="bars">${bars}</div>${track.marks.slice(1).map(x=>`<u style="left:${x/track.duration*100}%"></u>`).join('')}<b style="left:${track.time/track.duration*100}%"></b></div>
 <span class="playerTime">${clockLabel(track)}</span>
 <select data-rate aria-label="${t('Скорость','Speed')}">${[.6,.75,.85,1,1.25].map(x=>`<option value="${x}" ${x===(track.rate||1)?'selected':''}>${x}×</option>`).join('')}</select>
 ${B('script',t('Текст записи','Transcript')+I('ChevronDown',15),'','smallbtn',`aria-expanded="${!!l.script}"`)}</div>
 <div class="playerNote"><small data-track="${h(track.key)}" ${note?'':'hidden'}>${h(note)}</small>${info?.speech?.keys?B('voices',t('Голоса','Voices'),'AudioLines','smallbtn'):''}</div>
 ${l.script?`<div class="note mt" lang="${h(track.locale)}">${text}</div>`:''}</section>`
}
function paintPlayer(track){
 for(const box of document.querySelectorAll('[data-player]')){
  if(box.dataset.player!==track.key)continue
  // The waveform arrives with the first playback.
  if(box.dataset.drawn==='0'&&track.peaks&&L&&trackKey(L)===track.key){box.outerHTML=listenControls(L,activeTask(L));continue}
  const on=recordingPlayback?.track===track&&!recordingPlayback.paused,button=box.querySelector('[data-do=listen]'),part=track.time/track.duration
  if(button.dataset.on!==String(on)){
   button.dataset.on=on;button.innerHTML=I(on?'Pause':'Play',24);button.setAttribute('aria-label',on?t('Пауза','Pause'):t('Прослушать','Play'))
  }
  box.querySelector('.playerTime').textContent=clockLabel(track)
  const wave=box.querySelector('.wave'),bars=wave.querySelectorAll('i')
  wave.setAttribute('aria-valuenow',Math.floor(track.time));wave.style.setProperty('--done',part*100+'%')
  wave.querySelector('b').style.left=part*100+'%'
  bars.forEach((bar,n)=>bar.classList.toggle('on',n/bars.length<part))
  const small=box.querySelector('[data-track]'),note=trackNote(track)
  small.hidden=!note;small.textContent=note
 }
}
// Who reads the listening tracks.
function voiceSettings(){
 const {source,keys,rates}=info.speech,price=x=>t('около $'+String(x).replace('.',',')+' за минуту','about $'+x+' per minute')
 const choice=(value,name,text)=>`<label class="voiceChoice"><input type="radio" name="source" value="${value}" ${source===value?'checked':''}><span><b>${name}</b><small>${text}</small></span></label>`
 modal(t('Голоса аудирования','Listening voices'),`<div class="stack">
 ${choice('gemini',t('Google Gemini · играет сцену','Google Gemini · acts the scene'),t('Весь диалог записывается сразу, с интонацией для каждой реплики. Есть бесплатный лимит, дальше ','The whole conversation is recorded at once, with acting for every line. There is a free allowance, then ')+price(rates.gemini)+'.')}
 <div id="geminiKey" ${source==='gemini'?'':'hidden'}>${input('geminiKey',t('Ключ Google Gemini','Google Gemini key'),'','type="password" maxlength="500" spellcheck="false" autocomplete="off" placeholder="'+(keys.gemini?t('Ключ сохранён в Windows','Key saved in Windows'):'API Key')+'"',false)}
 <small><a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">${t('Получить ключ','Get a key')} ↗</a> · ${t('Google получает текст записи. При бесплатном доступе он может использовать его для улучшения своих продуктов.','Google receives the text of the recording. With free access it may use the text to improve its products.')}</small></div>
 ${choice('openai','OpenAI',t('По одной реплике, ','One line at a time, ')+price(rates.openai)+'. '+(keys.openai?t('Используется сохранённый ключ OpenAI.','Uses your saved OpenAI key.'):t('Сначала добавьте ключ OpenAI в настройках Live.','Add an OpenAI key in the Live settings first.')))}
 ${choice('browser',t('Голоса браузера','Browser voices'),t('Бесплатно и сразу, но это чтение вслух, без игры. Лучше всего звучат в Microsoft Edge.','Free and immediate, but they read aloud and do not act. Best in Microsoft Edge.'))}
 <small>${t('Каждая запись делается один раз и сохраняется на этом компьютере. Все голоса созданы ИИ.','Each track is recorded once and saved on this PC. All voices are AI-generated.')}</small></div>`,saveLabel(),async d=>{
  if(d.source==='gemini'&&!keys.gemini&&!d.geminiKey.trim())throw Error('KEY')
  if(d.source==='openai'&&!keys.openai)throw Error('KEY')
  info=await api('speech/settings',{source:d.source,key:d.source==='gemini'?d.geminiKey:''})
  stopRecordingPlayback()
  for(const [key,track] of Object.entries(tracks)){if(track.url)URL.revokeObjectURL(track.url);delete tracks[key]}
  close();draw()
 })
 dialog.querySelector('.stack').onchange=e=>{if(e.target.name==='source')dialog.querySelector('#geminiKey').hidden=e.target.value!=='gemini'}
}
const replayRow=(l,item)=>{
 const turn=item.evidence?.turn
 if(!(turn>=0))return ''
 return B('replay:'+turn,t('Послушать это место','Hear this part')+' · '+fmt(Math.floor(trackOf(l).marks[turn]||0)),'Play','smallbtn')
}
document.addEventListener('pointerdown',e=>{
 const wave=e.target.closest?.('.wave')
 if(!wave||!L)return
 const box=wave.getBoundingClientRect(),track=trackOf(L)
 seekRecording(track,(e.clientX-box.left)/box.width*track.duration)
})
document.addEventListener('keydown',e=>{
 if(!L||!e.target.matches?.('.wave')||!['ArrowLeft','ArrowRight'].includes(e.key))return
 e.preventDefault();const track=trackOf(L);seekRecording(track,track.time+(e.key==='ArrowLeft'?-5:5))
})
document.addEventListener('change',e=>{if(L&&e.target.matches?.('[data-rate]'))setRecordingRate(L,+e.target.value)})

async function showLessonAudit(l){
 const job=await contentApi('audit',{lid:l.id})
 if(!job.id)return notice(t('Запись запроса отсутствует.','No prompt record for this lesson.'))
 contentDialog={job,records:job.prompts}
 modal(t('История запросов','Prompt history'),contentHistory(job.prompts))
 const history=dialog.querySelector('details')
 if(history)history.open=true
}
