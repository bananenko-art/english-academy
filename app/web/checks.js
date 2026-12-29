'use strict'
// Typed answers that the tutor checks in the background. Until the verdict is there, the answer carries the mark `wait`
// in the saved lesson, so it outlives a lost connection and a closed app. The queue is read from these marks, oldest first.
const answerSteps=key=>({stage:+key[0],round:'bcd'.indexOf(key[1]||'-')+1})
function markedAnswers(mark){
 const list=[]
 for(const c of S.courses)for(const l of [...c.lessons,...(c.demo?[c.demo]:[])]){
  const add=(a,kind,key,more={})=>{if(a?.[mark])list.push({c,l,a,kind,key,...answerSteps(key),...more})}
  for(const [key,work] of Object.entries(l.activityWork||{}))for(const section of ['reading','listening'])
   for(const [item,a] of Object.entries(work[section]||{}))add(a,'activity',key,{section,item})
  for(const book of [l,...(l.drills||[])])for(const [i,a] of Object.entries(book.practice?.items||{}))add(a,'practice','1',{book,index:+i})
  add(l.transferWork,'transfer','1')
  if(l.writing)add(l.writing,'writing',workKey(l))
  for(const [key,work] of Object.entries(l.stageWork||{}))add(work.writing,'writing',key)
 }
 return list
}
const waitingAnswers=()=>markedAnswers('wait').filter(e=>!checking.has(e.a)).sort((x,y)=>x.a.wait.since-y.a.wait.since)
const answerText=a=>a.answer??a.text
// A fault that passes, one that needs the learner or time, and otherwise a reply that was no use.
const passingFault=err=>err instanceof TypeError||['NETWORK','BUSY'].includes(err.message)
const blockedTutor=err=>['SIGNIN','LIMIT','INELIGIBLE','KEY','DENIED','CREDIT','CLAUDE_LIMIT','CLAUDE_SIGNIN','CLAUDE_MISSING'].includes(err.message)
const keepsAnswer=err=>err.name!=='AbortError'&&!['CONFLICT','STALE','WAIT'].includes(err.message)
const heldNote=()=>inBase('Ответ сохранён, но проверить его сейчас не получилось. Проверю сам чуть позже, можно идти дальше.',
 'Your answer is saved, but it could not be checked right now. It will be checked a little later, you can go on.')
const waitNote=a=>checking.has(a)?`<p class="green" role="status">${inBase('Проверяю ответ…','Checking your answer…')}</p>`:
 a.wait?`<p class="note" role="status">${heldNote()}</p>`:''

function answerRequest(e){
 const data={cid:e.c.id,lid:e.l.id,stage:e.stage,round:e.round,answer:answerText(e.a)}
 if(e.kind==='practice')return ['practice',{...data,index:e.index,...(e.book===e.l?{}:{drill:e.book.id})}]
 if(e.kind==='writing')return ['grade',{...data,written:true}]
 return ['content_check',{...data,...(e.kind==='transfer'?{section:'transfer'}:{section:e.section,item:e.item})}]
}
// Mistakes, words and scores go to the course of the answer, which need not be the open one.
function inCourse(e,change){
 const open=[C,L]
 C=e.c;L=e.l
 try{change()}finally{[C,L]=open}
}
function settleAnswer(e,r){
 const {a,l}=e
 inCourse(e,()=>{
  const hint=a.wait.hint
  delete a.wait
  if(e.kind==='activity')return Object.assign(a,{ok:r.success,feedback:r.feedback})
  if(e.kind==='practice'){
   delete a.compare
   Object.assign(a,{ok:!!r.success,feedback:r.feedback})
   return a.ok?forgive(e.book,e.index):missPractice(e.book,e.index,a)
  }
  const issues=e.kind==='transfer'?r.errors||[]:corrections(r)
  Object.assign(a,{ok:r.success,feedback:r.feedback,corrected:r.corrected||'',issues})
  logErrors(issues)
  if(e.kind==='transfer')return
  // The remark stands in the conversation right after the text it belongs to.
  const at=l.chat.findIndex(m=>m.attempt===a.attempt&&m.role==='me')
  l.chat.splice(at<0?l.chat.length:at+1,0,{role:'teacher',text:[r.feedback,correctedNote(a.text,r,issues)].filter(Boolean).join('\n\n'),stage:4,written:true,attempt:a.attempt})
  if(l.index===4&&!l.done)l.summary=r.summary
  wordsAdd(r.word)
  C.scores.push({date:dateKey(),title:l.title,skill:skillLabels[4],success:r.success,hint:!!hint,attempt:a.attempt})
 })
}
// After three replies that could not be used the answer stays without a verdict.
function giveUp(e){
 delete e.a.wait
 inCourse(e,()=>{
  if(e.kind==='practice')Object.assign(e.a,{compare:true,done:true,reveal:true})
  else e.a.feedback=inBase('Ответ сохранён без проверки. Сравните с ответом.','Saved without checking. Compare with the answer.')
 })
}
const stepOpen=e=>screen==='lesson'&&L===e.l&&(currentDrill(L)?currentDrill(L)===e.book:e.book!==undefined&&e.book!==L?false:workKey(L)===e.key)
function paintAnswer(e){
 footer()
 if(!stepOpen(e))return
 if(e.kind==='practice')return paintPractice(e.book)
 if(e.kind!=='activity')return draw()
 const row=document.querySelector(`[data-question="${e.section}:${e.item}"]`),items=activityItems(activeTask(L),e.section),n=items.findIndex(q=>q.id===e.item)
 if(!row||n<0)return
 const act=row.contains(document.activeElement)&&document.activeElement.dataset.do
 keepCursor(()=>{row.outerHTML=questionRow(L,items[n],n,e.section)})
 if(act)document.querySelector(`[data-question="${e.section}:${e.item}"] [data-do="${CSS.escape(act)}"]`)?.focus({preventScroll:true})
}
// Asks for one verdict. Returns the fault when there is none yet, the answer then stays in the queue.
async function askVerdict(e,late=false){
 const {a}=e,text=answerText(a)
 if(checking.has(a))return
 a.wait??={since:Date.now()}
 checking.add(a);paintAnswer(e)
 // The learner may have changed or cleared the answer in the meantime.
 const same=()=>answerText(a)===text&&markedAnswers('wait').some(x=>x.a===a)
 let reply,fault
 try{reply=await ask(...answerRequest(e),true)}
 catch(err){fault=err}
 checking.delete(a)
 if(same()){
  if(reply)settleAnswer(e,reply)
  else if(keepsAnswer(fault)){
   a.wait.code=fault instanceof TypeError?'STOPPED':fault.message
   if(!passingFault(fault)&&!blockedTutor(fault)&&(a.wait.tries=(a.wait.tries||0)+1)>=3)giveUp(e)
  }
  if(!a.wait&&(!stepOpen(e)||late&&e.kind==='practice'&&e.book.practice.index!==e.index))a.late=true
 }
 paintAnswer(e)
 if(fault&&!keepsAnswer(fault))throw fault
 await save()
 return fault
}
// A check the learner asked for. Only a fault that needs a decision opens a window, any other is told under the answer.
async function checkNow(e){
 const fault=await askVerdict(e)
 if(fault)recheck(false,blockedTutor(fault))
 else if(waitingAnswers().length)recheck(true)
 if(fault&&blockedTutor(fault))throw fault
 return !fault
}

const queuePauses=window.queuePauses=[5,15,30,60,120] // seconds
let queueTimer,queuePause=0,queueRuns=false
const heldReply=()=>L?.pending?.wait&&!L.done&&!paused&&!voice&&screen==='lesson'
function recheck(now=false,blocked=false){
 if(now)queuePause=0
 clearTimeout(queueTimer)
 if(queueRuns||!waitingAnswers().length&&!L?.pending?.wait)return
 queueTimer=setTimeout(()=>workQueue().catch(fail),now?0:1000*(blocked?600:queuePauses[Math.min(queuePause++,queuePauses.length-1)]))
}
async function workQueue(){
 if(queueRuns||conflict)return
 if(!cfg())return recheck()
 queueRuns=true
 let stopped,done=[]
 try{
  for(const e of waitingAnswers()){
   const fault=await askVerdict(e,true)
   if(!e.a.wait)done.push(e)
   if(fault&&(passingFault(fault)||blockedTutor(fault))){stopped=fault;break}
  }
  // An answer in a conversation was waiting for the tutor's next question.
  if(!stopped&&heldReply()&&!busy&&!submitting)await submit(L.pending.text,L.pending.spoken)
 }finally{queueRuns=false}
 if(done.length&&!stopped)queuePause=0
 recheck(false,!!stopped&&blockedTutor(stopped))
 if(!done.length)return
 const wrong=done.filter(e=>e.a.ok===false).length,away=done.some(e=>e.a.late)
 notice(t('Проверены сохранённые ответы: ','Saved answers checked: ')+done.length+(wrong?t('. Нужно исправить: ','. To correct: ')+wrong:'')+
  (away?t('. Список — внизу, «Проверены ответы».','. See “Answers checked” at the bottom.'):'.'))
}
window.addEventListener('online',()=>{if(S)recheck(true)})

// In the footer the button takes the place of the line about saving, as long as there is something to tell.
function lateButton(){
 const wait=waitingAnswers().length,late=markedAnswers('late')
 if(late.length)return B('late',t('Проверены ответы','Answers checked')+' · '+late.length,'CheckCheck',late.some(e=>e.a.ok===false)?'warn':'')
 return wait?B('late',t('Ждут проверки','Waiting for a check')+' · '+wait,'Clock3'):''
}
let lateList=[]
function lateQuestion(e){
 if(e.kind==='practice')return e.book.exercises[e.index]
 if(e.kind==='transfer')return e.l.practiceTransfer
 const task=stageRounds(e.l,e.stage)[e.round]
 return e.kind==='writing'?task?.reading?.writing:task?.[e.section]?.questions.find(q=>q.id===e.item)
}
async function showLate(){
 const checked=markedAnswers('late')
 lateList=[...checked,...waitingAnswers()]
 if(!lateList.length)return
 const code=lateList.find(e=>e.a.wait?.code)?.a.wait.code
 const row=(e,n)=>{
  const q=lateQuestion(e),{a}=e
  return `<section class="lessonRule"><small>${h(e.l.title)} · ${typeof stageName==="function"?stageName(e.l,e.stage):stages()[e.stage]}</small><p><b>${h(q?.prompt)}</b></p>
  <p lang="${h(e.c.locale)}">${h(answerText(a))}</p>
  ${a.wait?`<p class="warn">${t('Ждёт проверки','Waiting for a check')}</p>`:`${a.issues?checkedText({...a,text:answerText(a)}):typeof a.ok==='boolean'?`<b class="${a.ok?'green':'warn'}">${a.ok?t('Верно','Correct'):t('Нужно исправить','To correct')}</b>`:''}
  ${a.feedback?`<p>${h(a.feedback)}</p>`:''}${a.ok===false&&q?.answers?`<p>${t('Образец','Model answer')} · ${h(q.answers[0])}</p>`:''}`}
  ${e.c===C&&!e.l.done?B('late-open:'+n,t('Открыть задание','Open the task'),'ArrowRight','smallbtn'):''}</section>`
 }
 modal(checked.length?t('Проверенные ответы','Answers checked'):t('Ответы ждут проверки','Answers waiting for a check'),
  (code?`<p>${h(message(code))} ${t('Ответы сохранены и будут проверены сами.','The answers are saved and will be checked by themselves.')}</p>`:'')+lateList.map(row).join(''),
  code?t('Проверить сейчас','Check now'):'',()=>{close();recheck(true)})
 for(const e of checked)delete e.a.late
 await save()
}
async function openLate(n){
 const e=lateList[n]
 if(!e||e.c!==C)return
 close()
 if(L!==e.l||screen!=='lesson')await start(e.l)
 if(L!==e.l)return
 delete L.activeDrill
 if(e.book&&e.book!==L)L.activeDrill=e.book.id
 else await selectStage(e.stage,e.round)
 if(e.book)e.book.practice.index=e.index
 await save();draw()
}
