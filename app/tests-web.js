// Offline regression checks for the personal-account workflow. Run with node tests-web.js.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const browserCode=name=>fs.readFileSync(path.join(__dirname,'web',name+'.js'),'utf8')
const code=browserCode('seed')+'\n'+browserCode('main').split('boot().catch')[0]
function checks(){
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
 assert.equal(lesson.exercises.length,10)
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
 ...L.exercises.map(e=>['Задание',e.kind,e.prompt,e.answers[0],...(e.options||[]).filter(v=>v!==e.answers[0])].join(' | '))
].join('\n')
const fullPlan=[marker(y),full,full,full,full,'КОНЕЦ'].join('\n')
assert.equal(readWebBlock({...y,practiceVersion:2},fullPlan)[0].exercises.length,10)
const previous=fresh()
const prior=previous.courses[0].lessons
for(const l of prior){
 delete l.practiceVersion
 l.exercises.length=5
 l.tasks.forEach(t=>delete t.followup)
 l.practice={index:3,items:{1:{ok:true,text:'saved'}}}
}
assert(migrateProfiles(previous))
assert(!migrateProfiles(previous))
for(const l of prior){
 assert.equal(new Set(l.exercises.map(x=>x.prompt)).size,10)
 assert.equal(l.practice.items[1].text,'saved')
 assert.equal(l.practice.index,3)
}
console.log('Web transfer checks OK')
}
vm.runInNewContext(code+'\n;('+checks.toString()+')()', {
 assert:require('node:assert/strict'),crypto:require('node:crypto'),console,structuredClone,
 document:{querySelector:()=>({addEventListener(){}}),addEventListener(){}},
 window:{addEventListener(){}},setInterval(){},
})


