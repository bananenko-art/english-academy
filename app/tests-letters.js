// The spelling exercises: right options, no accepted variant among the wrong ones, answers in every place.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const scope={C:{language:'French',level:'A1'}}
vm.createContext(scope)
vm.runInContext(fs.readFileSync(path.join(__dirname,'web','letters.js'),'utf8')+';this.tools={letterSets,misspell,spellingItems,mixed}',scope)
const {letterSets,misspell,spellingItems,mixed}=scope.tools,places=[0,0,0]
for(const [name,set] of Object.entries(letterSets)){
 for(const row of set.letters){
  assert.equal(row.length,8,name+' '+row[0])
  assert.equal(new Set([row[3],row[6],row[7]]).size,3,name+' '+row[3])
  places[mixed(row[3],[row[3],row[6],row[7]]).indexOf(row[3])]++
 }
 for(const row of set.pairs)assert.ok(row.length===6&&row[0]!==row[3])
}
assert.ok(places.every(n=>n>=9),'answers in one place: '+places)
const wrong=(language,word)=>[...misspell(word,letterSets[language])]
assert.deepEqual(wrong('French','forêt'),['foret','forét'])
assert.ok(!wrong('French','île').includes('ile')) // accepted since 1990
assert.deepEqual(wrong('Spanish','sólo'),[])
assert.deepEqual(wrong('German','Äpfel'),['Apfel','Epfel'])
const words=[['le thé','чай'],['la fête','праздник'],['le thé vert','зелёный чай'],['merci','спасибо']].map(([term,meaning])=>({term,meaning}))
const items=spellingItems({index:0,level:'A1',words})
assert.deepEqual(items.map(x=>[x.prompt,x.cue,x.answers[0]]).join('|'),'le ___,чай,thé|la ___,праздник,fête')
assert.ok(items.every(x=>x.options.length===3&&x.options.includes(x.answers[0])))
for(const lesson of [{index:1,level:'A1',words},{index:0,level:'B1',words}])assert.equal(spellingItems(lesson).length,0)
scope.C.language='Turkish'
assert.equal(spellingItems({index:0,level:'A1',words}).length,0)
console.log('Letter checks OK')
