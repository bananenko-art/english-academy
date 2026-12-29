// Offline regression checks for the personal-account workflow. Run with node tests-web.js.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const browserCode=name=>fs.readFileSync(path.join(__dirname,'web',name+'.js'),'utf8')
const code=browserCode('seed')+'\n'+browserCode('content')+'\n'+browserCode('checks')+'\n'+browserCode('practice')+'\n'+browserCode('main').split('boot().catch')[0]
async function checks(){
S=fresh()
C=S.courses[0]
L=C.lessons[0]
info={plan:{connected:false}}
assert(planMode())
assert.equal(S.voice,'turn')
assert(!webMode())
assert(!cfg())
info.plan.connected=true
assert(cfg())
S.mode='web'
assert.equal(siteName(),'ChatGPT')
assert(!cfg())
const x={code:'ACBD123456',provider:'OpenAI',kind:'talk',lesson:L.id,level:C.level,index:0,question:L.question}
assert.equal(C.lessons.length,32)
assert.equal(grammarB1.length,C.lessons.length)
for(const lesson of C.lessons){
 const rule=grammarB1[lesson.unit-1]
 assert.equal(lesson.plan.grammar,rule[0])
 assert.equal(lesson.exercises.length,8)
 assert.ok(lesson.exercises.every(x=>x.kind!=='lex'))
 assert.equal(lesson.tasks[0].lexical.map(x=>x.id).join(),'x1')
 assert.ok(lesson.tasks.slice(2).every(t=>t.followup.ask&&t.followup.ask!==t.ask))
 assert.notEqual(lesson.tasks[2].audio,lesson.tasks[2].followup.audio)
 assert.ok(lesson.exercises.every(x=>x.prompt&&x.answers[0]))
 assert.equal(rule.length,8)
 assert.ok(rule[4].includes('___')&&['0','1'].includes(rule[7]))
 assert.ok(rule.every(x=>x.trim()))
}
assert.equal(new Set(C.lessons.map(l=>l.tasks[2].audio)).size,32)
assert.equal(new Set(C.lessons.map(l=>l.title)).size,32)
assert.equal(new Set(C.lessons.map(moduleLabel)).size,8)
assert(!webPrompt(x).includes('Ученик'))
const other=course('Анна')
S.courses.push(other)
renameLearner('Анна')
renameLearner('Ольга')
assert.equal(other.name,'Анна')
assert(webPrompt(x).includes('Ольга'))
const old=fresh()
const demo=old.courses[0]
demo.lessons=starterLessons()
delete demo.syllabusVersion
delete demo.learnerId
const first=demo.lessons[0]
first.draft='Half a thought'
first.started=true
assert(migrateProfiles(old))
assert(!migrateProfiles(old))
assert.equal(demo.lessons.length,32)
assert.equal(demo.lessons[0].id,first.id)
assert.equal(demo.lessons[0].draft,'Half a thought')
const custom=course()
delete custom.syllabusVersion
custom.lessons=[lesson({...first,sample:false,title:'My custom lesson'})]
migrateProfiles({courses:[custom]})
assert.equal(custom.lessons.length,1)
assert(webPrompt(x).includes(L.question))
assert(!webPrompt(x).includes('C:\\Users'))
const block=[marker(x),'Итог | Готово','Пройдено | 1','Оценка | 1 | САМ','Ошибка | He go | He goes | Добавьте s | 0','Слово | take | взять | Take one.','КОНЕЦ'].join('\n')
const r=readWebBlock(x,block)
assert.equal(r.completed,1)
assert.equal(r.scores[0].success,true)
assert.equal(r.words[0].term,'take')
assert.equal(r.errors[0].better,'He goes')
assert.throws(()=>readWebBlock(x,block.replace(x.code,'OTHER')))
assert.throws(()=>readWebBlock(x,block.replace('КОНЕЦ','')))
assert.throws(()=>readWebBlock(x,block.replace('Пройдено | 1','Пройдено | 7')))
L.index++
assert.throws(()=>readWebBlock(x,block))
const y={kind:'plan',code:'1122334455',topic:'Weekend',replace:true}
const rows=['Урок | Hello | Привет | Greetings',...L.tasks.map((s,i)=>(i+1)+' | '+s.ask+' | '+s.ru+' | '+s.hint),'Аудио | Hello','Слово | yes | да | Yes please','Домой | Write a story'].join('\n')
const plan=[marker(y),rows,rows,rows,rows,'КОНЕЦ'].join('\n')
assert.equal(readWebBlock(y,plan).length,4)
assert.throws(()=>readWebBlock(y,plan.replace(rows,'')))
assert.throws(()=>readWebBlock({...y,practiceVersion:2},plan))
const full=[rows,'План | some | кафе | cafe | Правило | Rule | Some tea.',
 ...L.tasks.slice(2).map((s,i)=>(i+3)+'b | '+s.followup.ask+' | '+s.followup.ru+' | '+s.followup.hint),
 'Аудио2 | New recording',
 ...[0,1].flatMap(n=>studyBlock(grammarB1[n],practiceRows[n],'x').exercises).map(e=>['Задание',e.kind,e.prompt,e.answers[0],...(e.options||[]).filter(v=>v!==e.answers[0])].join(' | '))
].join('\n')
const fullPlan=[marker(y),full,full,full,full,'КОНЕЦ'].join('\n')
assert.equal(readWebBlock({...y,practiceVersion:2},fullPlan)[0].exercises.length,10)
// Older workbooks carried vocabulary items inside grammar practice.
const oldLesson=()=>{
 const l=lesson({...starterLessons()[0],sample:true,unit:1})
 prepareB1(l)
 const extra=[['choice','Extra choice'],['gap','Extra gap'],['lex','We met and hit it ___.'],['order','b / a'],['translate','Фраза']]
 l.exercises.push(...extra.map(([kind,prompt])=>({kind,prompt,answers:[kind==='lex'?'off':'a b'],...(kind==='choice'?{options:['a b','c']}:{})})))
 l.practiceVersion=2
 l.words=[{term:'hit it off',meaning:'поладить',example:'We hit it off.'}]
 l.practice={index:2,items:{1:{ok:true,text:'saved'},2:{ok:false,text:'wrong'},3:{text:'order'},7:{ok:true,text:'off'}}}
 return l
}
const previous=fresh()
const moved=oldLesson(),finished=oldLesson()
finished.done=true
const finishedBefore=JSON.stringify([finished.exercises,finished.practice,finished.tasks])
previous.courses[0].lessons=[moved,finished]
assert(migrateProfiles(previous))
assert(!migrateProfiles(previous))
assert.equal(JSON.stringify([finished.exercises,finished.practice,finished.tasks]),finishedBefore)
assert.equal(moved.exercises.length,8)
assert.equal(moved.tasks[0].lexical.map(x=>x.id+':'+x.kind).join(),'x1:lex,x2:lex')
assert.equal(moved.tasks[0].lexical[1].cue,'поладить')
assert.equal(moved.practice.items[1].text,'saved')
assert.equal(moved.practice.items[2].text,'order')
assert.equal(moved.practice.index,2)
assert.equal(Object.keys(moved.practice.items).join(),'1,2')
assert.equal(moved.activityWork['0'].lexical.x1.text,'wrong')
assert.equal(moved.activityWork['0'].lexical.x1.ok,false)
assert.equal(moved.activityWork['0'].lexical.x2.ok,true)
const five=oldLesson()
five.exercises.length=5
delete five.practiceVersion
five.practice={index:4,items:{1:{ok:true,text:'saved'}}}
migrateProfiles({courses:[{...previous.courses[0],lessons:[five]}]})
assert.equal(five.exercises.length,8)
assert.equal(five.practice.index,3)
assert.equal(five.practice.items[1].text,'saved')
// Imported lessons get no vocabulary items and no gaps made of random words.
const imported=lesson({title:'Imported',goal:'Talk',words:[],tasks:Array.from({length:6},()=>({ask:'Tell me about your last holiday, please.',ru:'',hint:'',audio:''}))})
assert(expandSavedLesson(imported,previous.courses[0]))
assert.ok(imported.exercises.length>=1&&imported.exercises.length<10)
assert.ok(imported.exercises.every(x=>x.kind!=='lex'&&x.kind!=='gap'))
// B1 lessons belong to English courses with Russian explanations at B1 and B2.
const count=(language,level,base='Russian')=>course('A',language,'en-US',level,'',base).lessons.length
assert.equal(count('English','B2'),32)
assert.equal(count('English','A1')+count('English','C1')+count('French','B1')+count('English','B1','French'),0)
const beginnerB1=course('A','English','en-US','A1')
extendB1(beginnerB1)
assert.equal(beginnerB1.lessons.length,0)
// Early versions filled other languages with the English samples and the American locale.
const wrongCourse=course('A','Корейский','en-US','A1')
wrongCourse.lessons=samples().slice(0,3)
const answered=wrongCourse.lessons[1]
answered.chat=[{role:'me',text:'Hello'}]
wrongCourse.lessons.push(lesson({...wrongCourse.lessons[0],sample:undefined,title:'Mine'}))
wrongCourse.current=wrongCourse.lessons[0].id
wrongCourse.words=[...wrongCourse.lessons[0].words.map(w=>({...w,hits:0})),{term:'안녕하세요',meaning:'здравствуйте',example:'안녕하세요!',hits:0}]
assert(migrateProfiles({courses:[wrongCourse]}))
assert.equal(wrongCourse.language+wrongCourse.locale,'Koreanko-KR')
assert.equal(wrongCourse.lessons.map(l=>l.title).join(),answered.title+',Mine')
assert.equal(wrongCourse.current,undefined)
assert.equal(wrongCourse.words.map(w=>w.term).join(),'안녕하세요')
assert(!migrateProfiles({courses:[wrongCourse]}))
const british=course('A','English','en-GB')
migrateProfiles({courses:[british]})
assert.equal(british.locale+british.lessons.length,'en-GB32')
// Ready-made lessons come from files; a missing file changes nothing.
const stored=(title,extra={})=>({title,goal:title,contentVersion:2,plan:{grammar:'g'},words:[{id:'w1',term:'hi',meaning:'привет',example:'Hi!'}],
 exercises:[{id:'c1',kind:'choice',prompt:'___',options:['a','b'],answers:['a']}],
 tasks:Array.from({length:6},(_,i)=>({ask:title+' '+i,ru:'',hint:'',audio:''})),...extra})
let files={},asked=[],answer=false,questions=0
fetch=async url=>{const name=url.slice(9,-5);asked.push(name);return {ok:name in files,json:async()=>structuredClone(files[name])}}
confirm=()=>{questions++;return answer}
S=fresh();C=S.courses[0]
const untouched=C.lessons[0],started=C.lessons[1],declined=C.lessons[2],done=C.lessons[3]
assert.equal(legacyLesson(untouched),false)
assert.equal(await refreshLesson(untouched),false)
files={index:{revision:'builtin-1',sets:{'en-b1':32,'en-a1':4}},'en-b1-01':stored('New one'),'en-b1-02':stored('New two'),'en-b1-03':stored('New three'),'en-b1-04':stored('New four')}
const firstId=untouched.id
assert.equal(await refreshLesson(untouched),true)
assert.equal(questions,0)
assert.equal(untouched.id,firstId)
assert.equal(untouched.unit,1)
assert.equal(untouched.title,'New one')
assert.equal(untouched.question,'New one 0')
assert.equal(untouched.practiceVersion,undefined)
assert.equal(await refreshLesson(untouched),false)
const fill=l=>Object.assign(l,{started:true,index:3,seconds:90,hw:'My homework',draft:'draft',writing:{text:'x'},rounds:{2:1},hint:true,
 chat:[{role:'me',text:'Hello',showOn:1}],practice:{index:1,items:{0:{ok:true}}},activityWork:{4:{}},stageWork:{2:{}},drills:[{id:'d'}]})
fill(started);fill(declined);fill(done);done.done=true
assert.equal(await refreshLesson(declined),false)
assert.equal(questions,1)
assert.equal(declined.keepOld,true)
assert.equal(await refreshLesson(declined),false)
assert.equal(questions,1)
assert.equal(await refreshLesson(done),false)
assert.equal(questions,1)
// The declined version stays within reach. In a course at another level the lesson can be written anew.
assert.equal(legacyLesson(declined),true)
Object.assign(untouched,{contentRevision:'builtin-1'})
assert.equal(legacyLesson(untouched),false)
C.level='B2'
assert.equal(legacyLesson(untouched),true)
assert.equal(legacyLesson({...untouched,contentRevision:'116d7e1614e2ba2e'}),false)
C.level='B1'
answer=true
assert.equal(await refreshLesson(started),true)
assert.equal(started.title,'New two')
assert.equal(JSON.stringify([started.seconds,started.hw,started.drills.length,started.chat.length,started.index,started.draft,started.hint,started.sample,started.started]),
 JSON.stringify([90,'My homework',1,1,0,'',false,true,true]))
assert.equal(started.practice||started.activityWork||started.stageWork||started.rounds||started.writing||started.chat[0].showOn,undefined)
assert.ok(C.words.some(w=>w.term==='hi'))
assert(!migrateProfiles(S)||!migrateProfiles(S))
assert.equal(started.exercises.length,1)
assert.equal(started.tasks[0].followup,undefined)
// A saved built-in lesson with two stories gets the third one. Answers, finished lessons and changed stories are left alone.
const story=n=>({ask:'Story '+n,ru:'',hint:'',audio:'x',listening:{recordingId:'r'+n,questions:[]}})
const stories=(...n)=>n.reduceRight((next,x)=>({...story(x),...(next?{followup:next}:{})}),null)
const told=(...n)=>{const l=stored('New one',{contentRevision:'builtin-1',contentLanguages:{locale:'en-GB'},plan:{grammar:'g',rule:'R',visual:{idea:'v'}}});l.tasks[2]=stories(...n);return l}
files.index.sets['en-b1']=4
files['en-b1-01']=told(1,2,3)
const two=Object.assign(told(1,2),{index:2,rounds:{2:1}}),over=Object.assign(told(1,2),{done:true}),mixed=told(1,9)
for(const l of [two,over,mixed])await addChart(l)
assert.equal([two,over,mixed].map(l=>stageRounds(l,2).length).join(),'3,2,2')
two.contentLanguages={}
assert.equal([roundAt(two),workKey(two),workKey(two,2,2),moreInStage(two)].join(),'1,2b,2c,true')
two.rounds[2]=7
assert.equal([activeTask(two).ask,workKey(two),moreInStage(two)].join(),'Story 3,2c,false')
const starter=course('A','English','en-US','A1')
for(let n=1;n<=3;n++)files['en-a1-0'+n]=stored('Zero '+n,{zeroStart:true})
assert.equal(await addStarterLessons(starter),0)
assert.equal(starter.lessons.length,0)
files['en-a1-04']=stored('Zero 4',{zeroStart:true})
assert.equal(await addStarterLessons(starter),4)
assert.equal(starter.lessons.map(l=>l.title).join(),'Zero 1,Zero 2,Zero 3,Zero 4')
assert.ok(starter.lessons.every(l=>l.id&&l.kind==='course'&&l.index===0&&!l.done&&l.question===l.tasks[0].ask))
assert.equal(starter.current,starter.lessons[0].id)
assert.equal(await addStarterLessons(starter),0)
assert.equal(await addStarterLessons(course('A','German','de-DE','A1')),0)
assert.equal(legacyLesson({kind:'course',plan:{},done:false}),true)
assert.equal(legacyLesson({kind:'course',plan:{},done:true}),false)
assert.equal(legacyLesson({kind:'course',plan:{},contentVersion:2}),false)
// The answer key is not in the page before the learner has answered and asked for it.
S=fresh();C=S.courses[0];L=C.lessons[0]
const items=[{id:'a1',prompt:'Where?',answers:['SECRETPLACE']}]
assert.ok(!structuredQuestions(L,items,'listening').includes('SECRETPLACE'))
setActivity(L,'listening','a1','home').feedback='Try again.'
assert.ok(structuredQuestions(L,items,'listening').includes(':show'))
assert.ok(!structuredQuestions(L,items,'listening').includes('SECRETPLACE'))
L.activityWork[workKey(L)].listening.a1.shown=true
assert.ok(structuredQuestions(L,items,'listening').includes('SECRETPLACE'))
assert.equal(stepsView({}),'')
assert.ok(stepsView({steps:['<a>']}).includes('<li>&lt;a&gt;</li>'))
console.log('Web transfer checks OK')
}
const run=vm.runInNewContext(code+'\n;('+checks.toString()+')()', {
 icons:{},assert:require('node:assert/strict'),crypto:require('node:crypto'),console,structuredClone,
 document:{querySelector:()=>({addEventListener(){}}),addEventListener(){}},
 window:{addEventListener(){}},setInterval(){},clearTimeout(){},setTimeout(){},localStorage:{removeItem(){}},
})
run.catch(e=>{console.error(e);process.exitCode=1})


