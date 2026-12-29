// Special letters of the European languages. They are trained only by choosing: a typed answer without its marks is never a mistake.
// marks: what to put instead of a letter in "choose the right spelling". A plain letter is left out where the spelling reform allows it.
// skip: words with two accepted spellings. letters: [letter, sound, word, meaning, two wrong spellings]. pairs: two real words that sound alike.
const letterSets={
 French:{marks:{é:'eè',è:'eé',ê:'eé',ë:'eé',à:'aâ',â:'aà',ç:'cs',î:'ïì',ï:'iî',ô:'oó',û:'ùü',ù:'uû'},skip:'événement événements maître connaître paraître',
  letters:[
   ['é','закрытый «э», губы как для улыбки','like “ay” in “day”, but short','thé','чай','tea','the','thè'],
   ['è','открытый «э»','like “e” in “bed”','père','отец','father','pere','pére'],
   ['ê','тоже открытый «э», знак ^ запоминают вместе со словом','the same open “e”, the hat is learnt with the word','fête','праздник','party','fete','féte'],
   ['ç','«с» перед a, o, u','“s” before a, o and u','garçon','мальчик','boy','garcon','garson'],
   ['ô','«о», знак ^ запоминают вместе со словом','“oh”, the hat is learnt with the word','hôtel','гостиница','hotel','hotel','hótel'],
   ['oi','«уа»','“wa”','trois','три','three','troas','trouas'],
   ['ch','«ш»','“sh”','chat','кот','cat','shat','jat'],
   ['gn','мягкое «нь»','like “ny” in “canyon”','montagne','гора','mountain','montanie','montange'],
   ['eau','«о»','“oh”','bateau','лодка, корабль','boat','bato','batau']],
  pairs:[['rue','улица','street','roue','колесо','wheel'],['poisson','рыба','fish','poison','яд','poison'],['dessus','сверху','on top','dessous','снизу','underneath'],
   ['vin','вино','wine','vent','ветер','wind'],['bon','хороший','good','beau','красивый','beautiful']]},
 Spanish:{marks:{á:'aà',é:'eè',í:'iì',ó:'oò',ú:'uù',ñ:'nm',ü:'uú'},skip:'sólo guión éste ésta ése ésa aquél período vídeo fútbol chófer cóctel icono ícono',
  letters:[
   ['ñ','«нь»','“ny”','niño','мальчик, ребёнок','boy, child','nino','ninio'],
   ['á é í ó ú','ударение падает на этот слог','the stress falls on this syllable','café','кофе','coffee','cafe','cáfe'],
   ['ll','«й», в некоторых странах ближе к «ж»','“y”, in some countries closer to “zh”','calle','улица','street','cale','caye'],
   ['j','«х»','a strong “h”','jamón','ветчина','ham','hamón','gamón'],
   ['h','не читается','silent','hola','привет','hello','ola','jola'],
   ['qu','«к» перед e и i','“k” before e and i','queso','сыр','cheese','keso','cueso'],
   ['rr','раскатистое «р»','a rolled “r”','perro','собака','dog','pero','perrro'],
   ['ch','«ч»','“ch”','leche','молоко','milk','lece','lexe'],
   ['z','«с», в Испании как английское th в think','“s”, in Spain like “th” in “think”','zapato','ботинок','shoe','sapato','çapato']],
  pairs:[['pero','но','but','perro','собака','dog'],['caro','дорогой','expensive','carro','машина, тележка','car, cart'],['papa','картофель (в Латинской Америке)','potato (Latin America)','papá','папа','dad'],
   ['hablo','я говорю','I speak','habló','он поговорил','he spoke'],['pena','печаль','sorrow','peña','скала','rock']]},
 German:{marks:{ä:'ae',ö:'oü',ü:'uö',ß:'sz'},skip:'',
  letters:[
   ['ä','«э»','like “e” in “bed”','Mädchen','девочка','girl','Madchen','Medchen'],
   ['ö','язык как для «э», губы как для «о»','say “e” with rounded lips','schön','красивый','beautiful','schon','schün'],
   ['ü','язык как для «и», губы как для «у»','say “ee” with rounded lips','Tür','дверь','door','Tur','Tör'],
   ['ß','«с» после долгого гласного и после ei, au, eu','“s” after a long vowel and after ei, au, eu','heiß','горячий','hot','heis','heiz'],
   ['sch','«ш»','“sh”','Schule','школа','school','Shule','Chule'],
   ['ei','«ай»','like “eye”','klein','маленький','small','klain','klien'],
   ['ie','долгое «и»','a long “ee”','Liebe','любовь','love','Libe','Leibe'],
   ['eu','«ой»','“oy”','Freund','друг','friend','Froind','Freind'],
   ['z','«ц»','“ts”','zehn','десять','ten','cehn','tsehn']],
  pairs:[['schon','уже','already','schön','красивый','beautiful'],['Kuchen','пирог','cake','Küchen','кухни','kitchens'],['Bett','кровать','bed','Beet','грядка','flower bed'],
   ['Tochter','дочь','daughter','Töchter','дочери','daughters'],['Stadt','город','town','Staat','государство','state']]},
 Italian:{marks:{à:'aá',è:'eé',é:'eè',ì:'ií',ò:'oó',ù:'uú'},skip:'',
  letters:[
   ['è','открытый «э» под ударением','an open, stressed “e”','caffè','кофе','coffee','caffe','caffé'],
   ['à','ударение на последнем слоге','the stress is on the last syllable','città','город','city','citta','cittá'],
   ['c','«ч» перед e и i','“ch” before e and i','ciao','привет, пока','hi, bye','chiao','ciào'],
   ['ch','«к» перед e и i','“k” before e and i','chiave','ключ','key','ciave','kiave'],
   ['gh','«г» перед e и i','a hard “g” before e and i','spaghetti','спагетти','spaghetti','spagetti','spagheti'],
   ['gli','мягкое «ль»','like “lli” in “million”','famiglia','семья','family','famillia','familia'],
   ['gn','мягкое «нь»','like “ny” in “canyon”','bagno','ванная','bathroom','banio','banno'],
   ['sc','«ш» перед e и i','“sh” before e and i','pesce','рыба','fish','peshe','pesche'],
   ['nn','двойной согласный тянется','a double consonant is held longer','nonno','дедушка','grandfather','nono','nòno']],
  pairs:[['nono','девятый','ninth','nonno','дедушка','grandfather'],['pala','лопата','shovel','palla','мяч','ball'],['casa','дом','house','cassa','касса','till'],
   ['sete','жажда','thirst','sette','семь','seven'],['pesce','рыба','fish','pesche','персики','peaches']]},
 Portuguese:{marks:{ã:'aá',õ:'oó',ç:'cs',á:'aà',à:'aã',â:'aã',é:'eè',ê:'eè',í:'iì',ó:'oò',ô:'oò',ú:'uù'},skip:'',
  letters:[
   ['ã','«а» в нос','a nasal “a”','irmã','сестра','sister','irma','irmá'],
   ['ão','«ау» в нос','a nasal “ow”','pão','хлеб','bread','pao','pau'],
   ['ç','«с» перед a, o, u','“s” before a, o and u','cabeça','голова','head','cabeca','cabessa'],
   ['é','открытый «э» под ударением','an open, stressed “e”','pé','ступня','foot','pe','pè'],
   ['ê','закрытый «э» под ударением','a closed, stressed “e”','três','три','three','tres','très'],
   ['ô','закрытый «о» под ударением','a closed, stressed “o”','avô','дедушка','grandfather','avo','avó'],
   ['nh','мягкое «нь»','like “ny” in “canyon”','galinha','курица','hen','galinia','galina'],
   ['lh','мягкое «ль»','like “lli” in “million”','filho','сын','son','filio','fillo'],
   ['ch','«ш»','“sh”','chave','ключ','key','xave','shave']],
  pairs:[['avó','бабушка','grandmother','avô','дедушка','grandfather'],['pão','хлеб','bread','pau','палка','stick'],['mão','рука','hand','mau','плохой','bad'],
   ['caro','дорогой','expensive','carro','машина','car'],['lá','там','there','lã','шерсть','wool']]},
 English:{marks:{},skip:'',
  letters:[
   ['sh','«ш»','as in “she”','shop','магазин','a place to buy things','schop','chop'],
   ['ch','«ч»','as in “chair”','cheese','сыр','food made from milk','sheese','tcheese'],
   ['th','язык между зубами, без голоса','tongue between the teeth, no voice','three','три','3','tree','free'],
   ['ee','долгое «и»','a long “ee”','green','зелёный','the colour of grass','grin','grean'],
   ['oo','чаще всего долгое «у»','usually a long “oo”','food','еда','what you eat','fud','foud'],
   ['igh','«ай», gh не читается','“eye”, gh is silent','night','ночь','when it is dark','nait','nihgt'],
   ['kn','«н», k не читается','“n”, the k is silent','know','знать','to have the answer','now','knou'],
   ['ph','«ф»','“f”','phone','телефон','you call people with it','fone','pfone'],
   ['a…e','e в конце не читается, a читается «эй»','the last e is silent and a says its name','cake','торт','something sweet','kake','caik']],
  pairs:[['ship','корабль','a big boat','sheep','овца','a farm animal'],['cat','кошка','a pet','cut','резать','to use a knife'],['think','думать','to use your mind','sink','раковина','where you wash dishes'],
   ['bad','плохой','not good','bed','кровать','where you sleep'],['live','жить','to have a home','leave','уезжать','to go away']]}
}
const letterSet=(c=C)=>letterSets[Object.keys(letterSets).find(name=>name.toLowerCase()===c.language.toLowerCase())]
const lowLevel=level=>['A1','A2'].includes(level)
// The same mixed order every time the screen is drawn.
const mixed=(key,list)=>{
 const weight=text=>{
  let sum=2166136261
  for(const x of key+'|'+text)sum=Math.imul(sum^x.codePointAt(0),16777619)
  sum=Math.imul(sum^sum>>>15,2246822507);sum=Math.imul(sum^sum>>>13,3266489909)
  return (sum^sum>>>16)>>>0
 }
 return [...list].sort((a,b)=>weight(a)-weight(b)||(a<b?-1:1))
}

// Two misspellings of a word, or none if it has no special letter or more than one accepted spelling.
function misspell(word,set){
 if(set.skip.split(' ').includes(word.toLowerCase()))return []
 const letters=[...word.normalize('NFC')]
 const at=letters.findIndex(x=>set.marks[x.toLowerCase()])
 if(at<0)return []
 const x=letters[at],upper=x!==x.toLowerCase()
 return [...set.marks[x.toLowerCase()]].map(y=>letters.with(at,upper?y.toUpperCase():y).join(''))
}
// "Choose the right spelling" for the words of a beginner lesson. It is made from the word list, so older lessons have it too.
function spellingItems(l){
 const set=letterSet()
 if(!set||l.index!==0||!lowLevel(l.level||C.level)||!l.words)return []
 const seen=new Set(),items=[]
 l.words.forEach((w,n)=>{
  if(items.length===4)return
  const term=w.term.normalize('NFC')
  for(const word of term.match(/\p{L}+/gu)||[]){
   const wrong=misspell(word,set)
   if(!wrong.length||seen.has(word.toLowerCase()))continue
   seen.add(word.toLowerCase())
   const prompt=term===word?'':term.replace(word,'___'),meaning=w.meaning.split(/[:;.?(—]/)[0].trim()
   items.push({id:'s'+n,prompt:prompt||meaning||w.meaning,...prompt&&meaning?{cue:meaning}:{},options:mixed(word,[word,...wrong]),answers:[word]})
   return
  }
 })
 return items
}

// A page for the first steps: how the letters sound, then two short exercises. Nothing is sent to an AI.
let lettersDone={}
function sayWord(text,rate=.8){
 const voices=voicesFor(C.locale),v=voices.find(x=>!talkingVoice(x))||voices[0]
 stopSound()
 if(!v)return notice(t('На этом компьютере нет голоса для этого языка. Откройте приложение в Microsoft Edge.','There is no voice for this language here. Open the app in Microsoft Edge.'))
 const u=new SpeechSynthesisUtterance(text)
 reading=u;u.voice=v;u.lang=v.lang;u.rate=rate
 speechSynthesis.speak(u)
}
function lettersView(){
 const set=letterSet()
 if(!set)return courseView()
 const locale=h(C.locale),work=lettersDone[C.language]??={}
 const choices=(key,options,right,after)=>{
  const chosen=work[key]
  return `<div class="answerControls" role="group">${options.map(x=>B('letters-pick:'+key+'.'+x,`<span lang="${locale}">${h(x)}</span>`,chosen===x?x===right?'Check':'X':'',chosen===x?x===right?'right':'wrong':'',`aria-pressed="${chosen===x}"`)).join('')}</div>
  ${chosen?`<p class="${chosen===right?'green':'note'}" role="status">${chosen===right?inBase('Верно','Correct')+' · '+after:inBase('Попробуйте ещё раз.','Try again.')}</p>`:''}`
 }
 const heard=set.pairs.map(([a,ruA,enA,b,ruB,enB],n)=>{
  const right=mixed('heard'+n,[a,b])[0]
  return `<div class="structuredAnswer"><div class="row wrap">${B('letters-say:'+right,t('Послушать','Listen'),'Volume2','smallbtn')}</div>
  ${choices('p'+n,mixed(a,[a,b]),right,`${h(a)} — ${h(t(ruA,enA))}, ${h(b)} — ${h(t(ruB,enB))}`)}</div>`
 }).join('')
 const spelled=set.letters.map(([mark,,,word,ru,en,...wrong],n)=>`<div class="structuredAnswer"><p>${h(t(ru,en))}</p>
  ${choices('w'+n,mixed(word,[word,...wrong]),word,h(mark))}</div>`).join('')
 const total=set.pairs.length+set.letters.length
 const right=set.pairs.filter(([a,,,b],n)=>work['p'+n]===mixed('heard'+n,[a,b])[0]).length+set.letters.filter((x,n)=>work['w'+n]===x[3]).length
 return `<div class="spread wrap mb"><h1>${t('Буквы и звуки','Letters and sounds')}</h1><span class="pill">${t('Верно','Correct')} · ${right} / ${total}</span></div>
 <section class="card lettersPage"><p>${t('Нажмите на слово, чтобы его услышать, и повторите вслух.','Select a word to hear it, then say it aloud.')}</p>
 <div class="letterGrid">${set.letters.map(([mark,ru,en,word,ruWord,enWord])=>`<button type="button" data-do="letters-say:${h(word)}"><b lang="${locale}">${h(mark)}</b><small>${h(t(ru,en))}</small>
  <span><span lang="${locale}">${h(word)}</span> — ${h(t(ruWord,enWord))}</span></button>`).join('')}</div>
 <section class="quickCheck"><h3>${t('Послушайте и выберите слово','Listen and choose the word')}</h3>${heard}</section>
 <section class="quickCheck"><h3>${t('Выберите правильное написание','Choose the right spelling')}</h3>${Object.keys(set.marks).length?`<small>${marksNote()}</small>`:''}${spelled}</section>
 <div class="row wrap mt">${B('course',t('Мой курс','Course'),'ArrowLeft','outline')}${right?B('letters-again',t('Начать заново','Start again'),'RotateCcw','smallbtn'):''}</div></section>`
}
const marksNote=()=>t('В ответах, которые вы печатаете сами, пропущенный знак над буквой не считается ошибкой.','In answers you type yourself, a missing mark is not a mistake.')
function handleLetters(kind,value){
 if(kind==='letters')return go('letters')
 if(kind==='letters-say')return sayWord(value)
 if(kind==='letters-again')lettersDone[C.language]={}
 else{
  const at=value.indexOf('.')
  ;(lettersDone[C.language]??={})[value.slice(0,at)]=value.slice(at+1)
 }
 draw()
}
