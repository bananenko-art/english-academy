let contentDialog=null

const contentApi=(action,data={})=>api('content/'+action,{cid:C.id,...data})
const contentAction=(action,job,data={})=>contentApi(action,{job:job.id,...data})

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
 language:['Слова и грамматика','Words and grammar'],skills:['Аудирование, разговор и чтение','Listening, speaking and reading']
}
const contentPart=part=>contentParts[part]?t(...contentParts[part]):part
function contentStepName(step){
 if(step==='outline')return t('План уроков','Lesson outline')
 const [n,part]=step.split('-')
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

async function openContentGeneration(custom){
 if(webMode()&&C.exchange)return webReturn()
 const jobs=await contentApi('list')
 const drafts=jobs.filter(job=>job.custom===custom)
 const title=custom?t('Урок на свою тему','Custom lesson'):t('Составить программу','Build a course')
 const course=C.lessons.filter(l=>l.kind==='course')
 const zero=!custom&&C.level==='A1'&&!course.some(l=>l.done)&&course.filter(l=>l.zeroStart).length<4
 modal(title,`<p>${custom?t('Дополнительное занятие сохранится отдельно.','Add a separate practice lesson.'):t('Добавьте четыре урока в текущую программу.','Append four lessons to your course.')}</p>
 ${box('topic',custom?t('Тема','Topic'):t('Цели программы','Course goals'),custom?'':C.goals,800)}
 ${zero?check('zero',t('Начать с нуля: первые слова и фразы','Start from zero: first words and phrases'),true):''}
 ${check('catalogue',t('Добавить подходящие открытые материалы, если они есть','Include matching open materials if available'),false)}
 ${webMode()?'':check('review',t('Проверить готовые уроки вторым проходом ИИ','Check finished lessons with a second AI pass'),true)}
 <small>${h(C.language)} · ${h(C.level)} · ${h(tutorName())}</small>
 ${drafts.length?`<details class="transfer"><summary>${t('Черновики','Drafts')}</summary>${drafts.map(job=>B('content-resume:'+job.id,h(job.topic)+' · '+(job.done??job.accepted??0)+'/'+(job.total??job.count),'History','smallbtn')).join('')}</details>`:''}`,
 t('Подготовить','Prepare'),async data=>{
  if(data.zero&&await addStarterLessons(C)){
   await save();close();await go('course')
   return notice(t('Добавлены четыре готовых урока для начинающих. Запросы к ИИ не понадобились.','Added four ready-made starter lessons. No AI request was needed.'))
  }
  await save()
  await renderContentGeneration(await contentApi('start',{custom,topic:data.topic,catalogue:!!data.catalogue,review:!!data.review,zero:!!data.zero}))
 })
}

async function renderContentGeneration(job,current=()=>true){
 const ready=!!job.ready,web=job.mode==='web'
 const step=ready?'':job.next[0]||''
 const record=step?await contentAction('preview',job,{step}):null
 if(!current())return
 const records=(record?.prompts||job.prompts||[]).filter(r=>!(r.step===step&&r.prompt===record.prompt))
 contentDialog={job,record,step,records}
 const title=job.replace?t('Обновление урока','Update lesson'):job.custom?t('Урок на свою тему','Custom lesson'):t('Создание программы','Build a course')
 const status=ready?t('Готово к публикации','Ready to add to course'):step?
  t('Далее — ','Next: ')+contentStepName(step)+' · '+job.done+t(' из ',' of ')+job.total:t('Запрос выполняется.','A request is still running.')
 const cost=web?t('Перенос через браузер','Browser handoff'):job.mode==='plan'?t('По подписке ChatGPT','ChatGPT plan'):t('Запросы API оплачиваются отдельно','Billable API requests')
 const failures=Object.entries(job.failures||{})
 const fix=web&&job.failures?.[step]?.startsWith('CONTENT:')?
  'Your reply was rejected. Fix only these problems and return the complete JSON object again, with the same "request" value:\n'+job.failures[step].slice(8).trim():''
 modal(title,`<p class="green" role="status">${h(status)}</p>
 <small>${h(job.provider)} · ${h(job.model)} · ${cost}${web?'':` · ${job.used}/${job.budget} ${t('запросов','requests')}`}${job.mode==='api'?` · ${job.outputLimit} ${t('токенов на ответ','output tokens per request')}`:''}</small>
 ${job.titles?.length?`<ol>${job.titles.map(item=>`<li>${h(item)}</li>`).join('')}</ol>`:''}
 ${failures.map(([id,text])=>`<p class="error">${h(contentStepName(id))} — ${h(message(text))}</p>`).join('')}
 ${fix?`<label>${t('Сообщение для чата об ошибке','Correction message for the chat')}<textarea id="contentFix" rows="4" readonly>${h(fix)}</textarea></label>${B('content-copy:contentFix',t('Копировать сообщение','Copy message'),'FileText','smallbtn')}`:''}
 ${record?showPrompt(record):''}
 ${web&&step?`<p>${t('Откройте чат, вставьте запрос, затем перенесите весь ответ сюда.','Paste the prompt into chat, then bring the whole reply back here.')}</p>
 ${B('content-open',t('Копировать и открыть чат','Copy and open chat'),'ArrowUpRight','outline')}
 <label>${t('Ответ чата','Chat response')}<textarea id="contentResult" maxlength="72000" rows="5"></textarea></label>`:''}
 ${job.review?.length?`<details class="transfer"><summary>${t('Замечания проверки','Review findings')} · ${job.review.length}</summary>${job.review.map(item=>`<p><b>${h(contentStepName(item.lesson+'-'+item.part))}</b> · ${h(item.item)} · ${h(item.severity)} · <b>${item.state==='fixed'?t('исправлено','fixed'):t('открыто','open')}</b><br>${h(item.problem)} — ${h(item.fix)}</p>`).join('')}</details>`:''}
 ${job.sources?.map(contentSourceCard).join('')||''}
 ${contentHistory(records)}
 <div class="row wrap">${!ready&&!step?B('content-refresh',t('Обновить','Refresh'),'RefreshCw','smallbtn'):''}
 ${B('content-cancel',t('Остановить и сохранить черновик','Stop and keep draft'),'X','smallbtn')}</div>`,
 ready?t('Добавить в курс','Add to course'):!step?'':web?t('Проверить ответ','Validate response'):job.done?t('Продолжить','Continue'):t('Создать','Generate'),async()=>{
  const state=contentDialog
  const submit=dialog.querySelector('[type=submit]')
  const live=()=>contentDialog===state&&dialog.open
  const raw=$('#contentResult')?.value
  submit.disabled=true
  try{
   if(ready)return await publishContent(job)
   let failure=''
   if(web)await contentAction('submit',job,{step,raw})
   else failure=await runContentSteps(state,live)
   if(live())await renderContentGeneration(await contentAction('status',state.job),live)
   if(failure&&dialog.open)notice(message(failure),true)
  }catch(err){
   if(live()){
    await renderContentGeneration(await contentAction('status',job),live)
    if(raw&&$('#contentResult'))$('#contentResult').value=raw
    notice(message(err.message),true)
   }
  }finally{submit.disabled=false}
 })
}

// Runs independent sections side by side. Only a rejected reply is repeated, twice at most.
async function runContentSteps(state,live){
 const running=new Map(),done=new Set(),tries={},again=[]
 let failure=''
 const show=()=>{
  const status=live()&&dialog.querySelector('[role=status]')
  if(status)status.textContent=t('Создаю уроки','Creating lessons')+' · '+state.job.done+t(' из ',' of ')+state.job.total+
   ' · '+[...running.keys()].map(contentStepName).join(', ')
 }
 const run=step=>running.set(step,contentAction('run',state.job,{step}).then(view=>{
  done.add(step)
  view.next.forEach(name=>done.delete(name)) // the second pass has sent a section back
  if(view.done>=state.job.done||step.endsWith('-review'))state.job=view
 },err=>{
  tries[step]=(tries[step]||0)+1
  if(err.message.startsWith('CONTENT:')&&tries[step]<3)again.push(step)
  else failure||=err.message
 }).finally(()=>running.delete(step)))
 const waiting=()=>[...new Set([...again,...state.job.next])].filter(step=>!running.has(step)&&!done.has(step))
 while(live()){
  while(!failure&&running.size<(state.job.parallel||1)&&waiting().length){
   const step=waiting()[0],n=again.indexOf(step)
   if(n>=0)again.splice(n,1)
   run(step)
  }
  show()
  if(running.size){await Promise.race(running.values());continue}
  if(failure||state.job.ready)break
  state.job=await contentAction('status',state.job)
  if(!waiting().length)break
 }
 return failure
}

async function publishContent(job){
 await queue
 const result=await contentAction('publish',job,{rev})
 rev=result.rev;S=result.state;C=S.courses.find(course=>course.id===S.cid)
 contentDialog=null;close()
 const lesson=C.lessons.find(l=>l.id===(job.replace||result.lessonIds[0]))
 if(job.replace){stopVoice();stopSound();L=null;clearDraft(lesson);lesson.words.forEach(wordsAdd)}
 if(job.replace||job.custom)await start(lesson);else await go('course')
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
 if(kind==='content-resume')return renderContentGeneration(await contentAction('resume',{id:value}))
 if(kind==='content-rules'){
  const rules=await contentApi('rules')
  return notice(t('Папка правил','Rules folder')+' · '+rules.folder)
 }
 const state=contentDialog
 if(!state)return
 const {job,step}=state
 if(kind==='content-cancel'){
  contentDialog=null;close();await contentAction('cancel',job);return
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
   window.open(url,'_blank','noopener,noreferrer')
   await contentAction('sent',job,{step})
  }
  notice(t('Скопировано.','Copied.'))
 }catch{
  if(field.closest('details'))field.closest('details').open=true
  field.focus();field.select()
  notice(t('Нажмите Ctrl+C.','Press Ctrl+C to copy.'))
 }
}

function lessonWords(l){
 if(l.index===5||!l.words.length)return ''
 const levels={new:t('новое','new'),review:t('повторение','review')}
 const recalled=Object.values(l.activityWork?.['0']?.lexical||{}).some(a=>a.feedback)
 return `<details class="wordHelp" data-words ${l.index===0&&!recalled?'open':''}><summary>${t('Слова урока','Words for this lesson')} · ${l.words.length}</summary>
 ${l.words.map(w=>`<p><b>${h(w.term)}</b> — ${h(w.meaning)}${levels[w.status]?` <small>· ${levels[w.status]}</small>`:''}<br>
 ${h(w.example)}<br><small>${h(w.translation||'')}</small></p>`).join('')}</details>`
}

function savedActivity(l,key,id){
 return l.activityWork?.[workKey(l)]?.[key]?.[id]||{}
}

const activityItems=(task,key)=>(key==='lexical'?task.lexical:task[key]?.questions)||[]
const activityCaption=key=>key==='lexical'?t('Вспомните слова, не глядя в список','Recall the words without the list'):t('Проверьте понимание','Check comprehension')

// The key stays hidden until the learner has answered and asks for it.
function structuredQuestions(l,items,key){
 const heard=key==='listening'
 return `<section class="quickCheck ${heard?'heardCheck':''}"><h3>${activityCaption(key)}</h3>${items.map((q,row)=>{
  const answer=savedActivity(l,key,q.id),action='check-activity:'+key+':'+q.id
  const cue=q.cue?`<small>${h(q.cue)}</small>`:''
  const prompt=(heard?`<b class="askNumber">${row+1}</b>`:'')+h(q.prompt)
  const control=q.options?`<p>${prompt}</p>${cue}<div class="answerControls" role="group" aria-label="${h(q.prompt)}">${q.options.map((option,n)=>{
    const chosen=answer.text===option&&typeof answer.ok==='boolean'
    return B(action+':'+n,(heard?`<b>${'ABCD'[n]}</b> `:'')+h(option),chosen?answer.ok?'Check':'X':'',chosen?answer.ok?'right':'wrong':'',`aria-pressed="${chosen}"`)
   }).join('')}</div>`:
   `<label><span>${prompt}</span>${cue}
   <input maxlength="1500" autocomplete="off" data-activity="${key}" data-item="${h(q.id)}" value="${h(answer.text)}"></label>
   ${B(action,t('Проверить','Check'),'Check','smallbtn')}`
  return `<div class="structuredAnswer" data-question="${key}:${h(q.id)}">${control}
   ${answer.feedback?`<p class="${answer.ok?'green':'note'}" role="status">${h(answer.feedback)}</p>`:''}
   ${answer.shown?`<div class="modelText">${h(q.answers[0])}</div>`:answer.feedback&&!answer.ok?B(action+':show',t('Показать ответ','Show answer'),'Lightbulb','smallbtn'):''}
   ${heard&&answer.feedback?replayRow(l,q):''}</div>`
 }).join('')}</section>`
}

function stepsView(task){
 return task?.steps?.length?`<ul>${task.steps.map(step=>`<li>${h(step)}</li>`).join('')}</ul>`:''
}

function structuredMaterials(l,task){
 if(task.reading){
  const {title,paragraphs,questions,writing}=task.reading
  return `<section class="lessonRule"><h3>${h(title)}</h3>
  ${paragraphs.map(text=>`<p lang="${h(l.contentLanguages?.locale||C.locale)}">${h(text)}</p>`).join('')}</section>
  ${listenControls(l,task)}${structuredQuestions(l,questions,'reading')}
  <section class="lessonRule"><h3>${t('Напишите ответ','Write a reply')}</h3><p>${h(writing.prompt)}</p>
  <small>${t('Кому','To')} · ${h(writing.audience)}<br>${t('Цель','Purpose')} · ${h(writing.purpose)}
  ${writing.words?`<br>${t('Объём','Length')} · ${h(writing.words.join('–'))} ${t('слов','words')}`:''}</small>
  <ul>${writing.criteria.map(text=>`<li>${h(text)}</li>`).join('')}</ul>
  ${writing.useful?.length?`<p><small>${t('Полезные фразы','Useful phrases')}</small><br>${writing.useful.map(h).join(' · ')}</p>`:''}</section>${stepsView(task)}`
 }
 const questions=task.listening?structuredQuestions(l,task.listening.questions,'listening'):
  task.lexical?structuredQuestions(l,task.lexical,'lexical'):''
 return listenControls(l,task)+questions+stepsView(task)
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
   answer.ok=true;answer.feedback=[t('Верно','Correct'),local.note].filter(Boolean).join(' · ')
  }else if(q.options||local.note||key==='lexical'){
   answer.ok=false;answer.feedback=local.note||t('Попробуйте ещё раз.','Try again.')
  }else if(cfg()){
   const result=await ask('content_check',{section:key,item,answer:text})
   if(L!==l||round!==workKey(l)||answer!==savedActivity(l,key,item))return
   Object.assign(answer,{ok:result.success,feedback:result.feedback})
  }else{
   delete answer.ok
   answer.feedback=t('Ответ сохранён без проверки. Сравните с ответом.','Saved without checking. Compare with the answer.')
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
 window.scrollBy(0,find(item).getBoundingClientRect().top-top)
 const at=items.findIndex(q=>q.id===item)
 const open=choice!=='show'&&savedActivity(l,key,item).ok!==false&&
  [...items.slice(at+1),...items.slice(0,at)].find(q=>!savedActivity(l,key,q.id).feedback)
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
 return `<details class="wordHelp" ${work.draft||work.feedback||practiceCount(l)===l.exercises.length?'open':''}>
 <summary>${t('Самостоятельная практика','Independent application')}</summary><p>${h(task.prompt)}</p>
 <ul>${task.criteria.map(item=>`<li>${h(item)}</li>`).join('')}</ul>
 <label>${t('Ваш ответ','Your reply')}<textarea id="transferDraft" maxlength="6000" rows="3">${h(work.draft??work.answer)}</textarea></label>
 ${B('check-transfer',cfg()?t('Проверить ответ','Check reply'):t('Сохранить ответ','Save reply'),'Check','outline')}
 ${work.feedback?`<p role="status">${h(work.feedback)}</p>`:''}</details>`
}

async function checkTransfer(){
 const l=L,answer=$('#transferDraft')?.value.trim()
 if(!answer||paused||busy)return
 const result=cfg()?await ask('content_check',{section:'transfer',answer}):null
 if(L!==l||l.index!==1||$('#transferDraft')?.value.trim()!==answer)return
 l.transferWork={answer,feedback:result?.feedback||t('Ответ сохранён без оценки.','Reply saved without grading.')}
 if(result)l.transferWork.ok=result.success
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

// Listening tracks. A track keeps its position, speed and waveform while the app is open; nothing here is saved.
const tracks={},trackBars=150
let recordingPlayback=null
const trackKey=l=>l.id+':'+l.index+':'+roundAt(l)
const naturalVoice=v=>/Natural|Online|Google/.test(v.name)
const manVoice=/(?:^| )(Ryan|Thomas|Guy|Christopher|Eric|Roger|Steffan|Andrew|Brian|William|Liam|Connor|Mitchell|Henri|Remy|Antoine|Jean|Conrad|Killian|Florian|Alvaro|Jorge|Diego|Giuseppe|Antonio|Duarte|Dmitry|Yunxi|Yunjian|Yunyang|Keita|InJoon|Hyunsu|Hamed|Madhur|Male|David|Mark|George|Paul|Claude|Rémy|인준|Дмитрий|Pavel)/
const childVoice=/\b(Ana|Maisie|Eloise|Gisela)\b/
function voicesFor(locale){
 const tag=v=>v.lang.replace('_','-').toLowerCase(),wanted=locale.toLowerCase()
 const all=(window.speechSynthesis?.getVoices()||[]).filter(v=>!childVoice.test(v.name))
 const same=all.filter(v=>tag(v)===wanted),near=all.filter(v=>tag(v).split('-')[0]===wanted.split('-')[0]&&tag(v)!==wanted)
 return [...same.filter(naturalVoice),...near.filter(naturalVoice),...(same.length?same:near).filter(v=>!naturalVoice(v))]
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
function playSpeech(playing,complete){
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
  u.onend=()=>{if(playing.utterance!==u)return;track.turn=n+1;track.char=0;playing.sound()}
  u.onerror=()=>{if(playing.utterance===u&&recordingPlayback===playing){stopRecordingPlayback();stopVoice();notice(message('TTS'))}}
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
 const browser=()=>{track.source='browser';playSpeech(playing,complete)}
 await voiceList()
 if(recordingPlayback!==playing)return
 // The app records only the listening stage; audio elsewhere is read by the browser.
 if(l.index!==2)return browser()
 try{
  if(!track.url){
   const response=await fetch('/api/recording',{method:'POST',headers:{
    'X-Academy':$('meta[name=token]').content,'Content-Type':'application/json'},
    body:JSON.stringify({cid:C.id,lid:l.id,round:roundAt(l),natural:voicesFor(track.locale).some(naturalVoice)}),signal:controller.signal})
   if(!response.ok)throw Error((await response.json()).error||'TTS')
   const raw=await response.blob()
   if(!active()||recordingPlayback!==playing)return
   if(response.headers.get('X-Recording-Note')==='fallback')notice(t('Голоса OpenAI недоступны, звучит голос Windows.','OpenAI voices are unavailable; using a Windows voice.'))
   await readWave(track,raw)
   if(!active()||recordingPlayback!==playing)return
   track.source=response.headers.get('X-Recording');track.url=URL.createObjectURL(raw)
  }
  await playFile(playing,complete)
 }catch(err){
  if(err.name==='AbortError'||recordingPlayback!==playing||playing.paused||!active())return
  haltTrack(playing);playing.player=null
  if(err.message!=='NATURAL')notice(info.speech?.enabled?t('Голоса OpenAI недоступны, звучит голос браузера.','OpenAI voices are unavailable; using a browser voice.'):
   t('Запись недоступна, звучит голос браузера.','The recording is unavailable; using a browser voice.'))
  browser()
 }
}

// The player. The picture is flat until a recording is loaded; browser voices leave no recording to draw.
function trackNote(track){
 if(track.source==='openai')return t('Голос ИИ','AI voice')
 if(track.source==='windows'||track.source==='browser'&&!voicesFor(track.locale).some(naturalVoice))
  return t('Это механический голос Windows. Естественные голоса есть в Microsoft Edge или в настройках Live (OpenAI).','This is a mechanical Windows voice. Natural voices come with Microsoft Edge or from the Live settings (OpenAI).')
 return ''
}
const clockLabel=track=>fmt(Math.floor(track.time))+' / '+(track.peaks||track.url?'':'≈ ')+fmt(Math.round(track.duration))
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
 <small data-track="${h(track.key)}" ${note?'':'hidden'}>${h(note)}</small>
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
