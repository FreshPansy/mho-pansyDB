const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createEsouEffectEngine}=require('./esou-sim-core');
const engine=createEsouEffectEngine(JSON.parse(fs.readFileSync(path.join(__dirname,'esou-theory-data.json'),'utf8')));
const id=(cost,type,level=10,family='normal',tier=3)=>[family,level,cost,type,family==='elder'?0:tier].join(':');
const copies=(key,count)=>Array(count).fill(key),small=id(1,'critical'),medium=id(3,'element'),large=id(4,'critical'),charge=id(1,'charge'),elder=id(3,'element',10,'elder');
assert.equal(engine.options.length,60);assert.equal(new Set(engine.options.map(o=>o.id)).size,60);
assert.equal(engine.get(id(3,'critical')),undefined,'cost 3 has no affinity candidate');
let result=engine.analyze(copies(small,10));assert(result.valid);assert.equal(result.cost,5);assert.equal(result.pairs.length,5);assert.equal(result.totals.critical,36.4);
result=engine.analyze([...copies(large,2),...copies(medium,4),...copies(charge,4)]);assert(result.valid);assert.equal(result.cost,12);assert.deepEqual(result.totals,{critical:14.04,element:38.96,charge:14.44});
result=engine.analyze([...copies(large,2),...copies(medium,6),...copies(charge,2)]);assert.equal(result.status,'over-budget');assert.equal(result.cost,14,'the core set-count perk must not lower equipment cost');
result=engine.analyze([...copies(medium,3),...copies(large,3),...copies(small,4)]);assert.equal(result.status,'pairing');assert.equal(result.requiredCards,6);assert.equal(result.cost,null);
assert.equal(engine.analyze([medium,elder,...copies(small,8)]).status,'pairing','normal and elder effects cannot share one visage');
assert.equal(engine.analyze([medium,id(3,'charge',1),...copies(small,8)]).status,'pairing','Lv1 and Lv10 cannot share one visage');
assert(engine.analyze([medium,medium,elder,elder,...copies(small,6)]).valid);
assert(engine.analyze([medium,medium,id(3,'charge',1),id(3,'charge',1),...copies(small,6)]).valid);
result=engine.analyze(copies(large,6));assert.equal(result.status,'over-budget');assert.equal(result.minimumCost,14,'two more minimum-cost visages are needed to complete five');
result=engine.analyze([large,medium,small,elder,id(1,'charge',1),id(3,'charge',1)]);assert.equal(result.status,'pairing');assert.equal(result.requiredCards,6);
assert.equal(engine.analyze(copies(id(1,'charge',1),10)).totals.charge,18.1,'decimal totals must not drift');
assert.equal(engine.analyze(copies(small,11)).valid,false);assert.throws(()=>engine.analyze(['unknown']));assert.equal(engine.analyze([]).status,'empty');
function brute(entries){
  if(!entries.length)return 0;
  const first=entries[0];let minimum=Infinity;
  for(let i=1;i<entries.length;i++){const second=entries[i];if(first.cost!==second.cost||first.family!==second.family||first.level!==second.level)continue;
    const rest=entries.slice(1,i).concat(entries.slice(i+1));minimum=Math.min(minimum,first.cost+brute(rest));
  }
  return minimum;
}
let cases=0;
for(let a=0;a<=10;a++)for(let b=0;b<=10-a;b++)for(let c=0;c<=10-a-b;c++){
  const d=10-a-b-c,ids=[...copies(small,a),...copies(medium,b),...copies(large,c),...copies(elder,d)],before=ids.slice();
  const expected=brute(ids.map(key=>engine.get(key))),actual=engine.analyze(ids);
  assert.equal(actual.valid,Number.isFinite(expected)&&expected<=12);assert.equal(actual.cost,Number.isFinite(expected)?expected:null);assert.deepEqual(ids,before);cases++;
}
console.log(`PASS: ${cases} independent pairing-oracle cases, duplicate effects, level/elder separation, exact totals, 5-visage completion and cost limit without core discount.`);
