// Offline checks of the answer comparison. Run with node tests-answers.js.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict')
const browserCode=name=>fs.readFileSync(path.join(__dirname,'web',name+'.js'),'utf8')
const code=['seed','content','checks'].map(browserCode).join('\n')+'\n'+browserCode('main').split('boot().catch')[0]
const app=vm.runInNewContext(code+`
;S=fresh();S.ui='en';C=S.courses[0];C.baseLanguage='Spanish'
;({checkAnswer,answerNote,setLocale(x){C.locale=x},setBase(x){C.baseLanguage=x}})`,{
 icons:{},crypto:require('node:crypto'),console,structuredClone,
 document:{querySelector:()=>({addEventListener(){}}),addEventListener(){}},
 window:{addEventListener(){}},setInterval(){},clearTimeout(){},setTimeout(){},
})
// ok: accepted. spelling: accepted, the right spelling is shown. slip: one letter is wrong. no: not accepted.
const table={
'en-US':[
 ["I don't know him.",'i dont know him','ok'],
 ["I don't know him.",'I don’t know him','ok'],
 ["I don't know him.",'I do not know him!','ok'],
 ['I do not know him.','I dont know him','ok'],
 ["I don't know him.",'I don t know him','ok'],
 ["I don't know him.",'I doesnt know him','no'],
 ["She's been ill.",'She is been ill','no'],
 ['She has been ill.',"She's been ill",'ok'],
 ['She is ill.','Shes ill','no'],
 ['She is ill.',"She's ill",'ok'],
 ["She's ill.",'Shes ill','ok'],
 ["She's tired because he is late.","She's tired because he's late",'ok'],
 ["I'd rather stay.",'I would rather stay','ok'],
 ['I had already left.',"I'd already left",'ok'],
 ['I would go.',"I'd go",'ok'],
 ['I would go.','I had go','no'],
 ['I had better go.',"I'd better go",'ok'],
 ["I've known her for years.",'I have known her for years','ok'],
 ['I have known her for years.','Ive known her for years','ok'],
 ["We're late.",'we are late','ok'],
 ["We're late.",'were late','ok'],
 ['They will help.',"They'll help",'ok'],
 ["They'll help.",'they will help','ok'],
 ["I can't swim.",'I cannot swim','ok'],
 ['I cannot swim.','I cant swim','ok'],
 ["I can't swim.",'I can swim','no'],
 ["He won't come.",'He will not come','ok'],
 ["He won't come.",'He wont come','ok'],
 ["We weren't there.",'We were not there','ok'],
 ["You shouldn't smoke.",'You should not smoke','ok'],
 ["I haven't seen it.","I've not seen it",'ok'],
 ["Let's go.",'Let us go','ok'],
 ['a well-known singer','a well known singer','ok'],
 ['a well known singer','a well-known singer','ok'],
 ['e-mail','email','ok'],
 ['at ten o’clock','at ten oclock','ok'],
 ['Yes, please!','yes please','ok'],
 ['“Really?” she asked.','Really, she asked','ok'],
 ['Went','went','ok'],
 ['café','cafe','spelling'],
 ['cafe','café','spelling'],
 ['The café isn’t open.','The cafe is not open','spelling'],
 ['colleague','colleage','slip'],
 ['receive','recieve','slip'],
 ['necessary','neccessary','slip'],
 ['I believe you.','I beleive you','slip'],
 ['went','want','no'],
 ['goes','gos','no'],
 ['cancelled','canceled','slip'],
 ['two different words','too diferent words','no'],
 ['at 7:30','at 7.30','ok'],
 ['19500','19600','no'],
 [['big','large'],'large','ok'],
 [['did not hear','didn’t hear'],"didn't hear",'ok'],
],
'fr-FR':[
 ['française','francaise','spelling'],
 ['française','franciase','slip'],
 ['française','français','slip'],
 ['française','Française','ok'],
 ["l'hôtel",'l’hôtel','ok'],
 ["l'hôtel",'l hôtel','ok'],
 ["l'hôtel",'lhotel','spelling'],
 ["l'hôtel",'l hotel','spelling'],
 ["l'hôtel",'le hotel','no'],
 ["Je m'appelle Léa.",'je m`appelle Léa','ok'],
 ["Je m'appelle Léa.",'Je m´appelle Lea','spelling'],
 ["Qu'est-ce que c'est ?",'quest ce que cest','ok'],
 ['Qu’est-ce que c’est ?',"Qu'est-ce que c'est?",'ok'],
 ['ma sœur','ma soeur','spelling'],
 ['Où habites-tu ?','ou habites tu','spelling'],
 ['Il y a un problème.','Il y a un probleme','spelling'],
 ["aujourd'hui",'aujourdhui','ok'],
 ['Tu es là.','Tu est là','no'],
 ['ça','ca','spelling'],
],
'de-DE':[
 ['Straße','Strasse','spelling'],
 ['schön','schon','spelling'],
 ['schön','schoen','spelling'],
 ['Mädchen','maedchen','spelling'],
 ['Mädchen','Madchen','spelling'],
 ['Fußgänger','Fussgaenger','spelling'],
 ['Ich weiß es nicht.','ich weiß es nicht','ok'],
 ['neue Autos','neu Autos','no'],
 ['im','I am','no'],
 ['verstehen','verstehn','slip'],
 ['verstehen','verkaufen','no'],
],
'es-ES':[
 ['¿Cómo estás?','Cómo estás','ok'],
 ['¿Cómo estás?','como estas','spelling'],
 ['mañana','manana','spelling'],
 ['trabajamos','trabajabas','no'],
 ['¡Qué bien!','que bien','spelling'],
],
'it-IT':[["C'è un bar.",'ce un bar','spelling'],["un'amica",'unamica','ok']],
'pt-BR':[['não','nao','spelling'],['coração','coracao','spelling'],['guarda-chuva','guarda chuva','ok']],
'ca-ES':[['paral·lel','parallel','ok']],
'pl-PL':[
 ['Dziękuję','dziekuje','spelling'],
 ['żółty','zolty','spelling'],
 ['Łódź','lodz','spelling'],
 ['żółty','żółta','slip'],
],
'da-DK':[['rødgrød','rodgrod','spelling'],['æble','aeble','spelling'],['år','ar','spelling']],
'tr-TR':[
 ['İstanbul','istanbul','ok'],
 ['ısı','ISI','ok'],
 ['çalışıyorum','calisiyorum','spelling'],
 ["Ankara'da",'Ankarada','ok'],
 ['güzel','guzel','spelling'],
],
'ru-RU':[
 ['её','ее','spelling'],
 ['Всё в порядке.','все в порядке','spelling'],
 ['мой','мои','no'],
 ['какой','какои','slip'],
 ['хорошо́','хорошо','ok'],
 ['хорошо','хорошо́','ok'],
 ['по-русски','по русски','ok'],
 ['по-русски','порусски','ok'],
 ['«Здравствуйте»','здравствуйте','ok'],
 ['здравствуйте','здраствуйте','slip'],
],
'uk-UA':[["п'ять",'п’ять','ok'],["п'ять",'пять','ok'],['їжа','іжа','no'],['Київ','Киев','no']],
'el-GR':[['καλημέρα','καλημερα','spelling'],['Καλημέρα!','ΚΑΛΗΜΈΡΑ','ok'],['ο φίλος','ο φιλοσ','spelling'],['καλημέρα','καλιμέρα','slip']],
'he-IL':[['שָׁלוֹם','שלום','ok'],['שלום','שָׁלוֹם','ok']],
'ar-SA':[['مَرْحَبًا','مرحبا','ok'],['السلام عليكم','السـلام عليكم','ok'],['أنا','انا','no']],
'ja-JP':[
 ['わたしは学生です。','わたしは学生です','ok'],
 ['わたしは学生です。','わたし は 学生 です','ok'],
 ['わたしは学生です。','わたしが学生です','no'],
 ['がっこう','かっこう','no'],
 ['コーヒー','コヒー','no'],
 ['３時','3時','ok'],
],
'zh-CN':[['我喜欢喝茶。','我 喜欢 喝茶','ok'],['我喜欢喝茶。','我不喜欢喝茶','no'],['我有iPhone','我 有 iPhone','ok']],
'ko-KR':[
 ['안녕하세요?','안녕하세요','ok'],
 ['학교에 가요.','학교에 가요','ok'],
 ['학교에 가요.','학교에가요','no'],
 ['안녕하세요','안넝하세요','no'],
 ['가요','거요','no'],
],
'th-TH':[['ฉันรักเธอ','ฉัน รัก เธอ','ok']],
'vi-VN':[['đường','duong','spelling'],['Cảm ơn','cam on','spelling']],
'hi-IN':[['नमस्ते','नमस्ते','ok'],['मैं','में','no']],
}
let count=0
for(const [locale,rows] of Object.entries(table)){
 app.setLocale(locale)
 for(const [keys,typed,expected] of rows){
  const answers=[keys].flat()
  const {ok,note}=app.checkAnswer({kind:'gap',prompt:'___',answers},typed,null)
  const got=ok?note?'spelling':'ok':note?'slip':'no'
  assert.equal(got,expected,locale+' · '+answers.join(' / ')+' · '+typed)
  if(got==='spelling')assert.ok(note.endsWith(answers[0]))
  count++
 }
}
app.setLocale('en-US')
const check=(q,text,l=null)=>JSON.parse(JSON.stringify(app.checkAnswer({kind:'gap',prompt:'',...q},text,l)))
// Buttons carry the exact text of an option.
const choice={options:['went','Went ','want'],answers:['went']}
assert.deepEqual(check(choice,'went'),{ok:true,note:''})
assert.deepEqual(check(choice,'Went '),{ok:false,note:''})
// The lesson's own language decides, also in a course of another one.
assert.equal(check({answers:['İyi']},'iyi',{contentLanguages:{locale:'tr-TR'}}).note,'')
// The English sample lessons stay English in a course of another language.
app.setLocale('ko-KR')
assert.ok(check({answers:['I don’t know.']},'I do not know',{sample:true}).ok)
assert.ok(!check({answers:['I don’t know.']},'I do not know').ok)
app.setLocale('en-US')
// Copying the base form from the prompt is a wrong form, not a typing slip.
assert.equal(check({prompt:'She often ___ (travel) alone.',answers:['travels']},'travel').note,'')
assert.equal(check({prompt:'She often ___ (travel) alone.',answers:['travels']},'travells').note,'Almost. Check the spelling.')
// The model answer in the learner's own words fills the gap.
assert.equal(check({answers:['did not hear','didn’t hear']},"didn't hear").key,'didn’t hear')
assert.equal(check({answers:['did not hear']},"didn't hear").key,undefined)
assert.equal(check({answers:['café']},'cafe').key,'café')
// The remark follows the language of explanations, the interface is English here.
app.setBase('Russian')
assert.equal(check({answers:['café']},'cafe').note,'Пишется так — café')
app.setBase('Spanish')
// The reason never gives the answer away before it is known.
const q={kind:'gap',prompt:'We ___ (go) last night.',answers:['went'],why:'Last night требует прошедшего времени — went.'}
const note=(answer,task=q)=>app.answerNote(task,answer)
assert.equal(note({text:'goes',ok:false}),'')
assert.equal(note({text:'goes',ok:false,reveal:true}),q.why)
assert.equal(note({text:'went',ok:true}),q.why)
assert.equal(note({text:'goes'}),'')
assert.equal(note({text:'goes',ok:false},{...q,why:'Last night указывает на прошлое.'}),'Last night указывает на прошлое.')
assert.equal(note({text:'cafe',ok:true},{...q,answers:['café'],why:'Место.'}),'Spelling: café\nМесто.')
assert.equal(note({text:'colleage',ok:false},{...q,answers:['colleague'],why:''}),'Almost. Check the spelling.')
// The tutor's own words replace the note.
assert.equal(note({text:'goes',ok:true,feedback:'Подходит.'}),'')
assert.equal(note(undefined),'')
console.log('Answer checks OK · '+count)
