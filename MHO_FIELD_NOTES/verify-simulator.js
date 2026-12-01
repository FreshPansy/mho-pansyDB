const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createSimEngine } = require('./simulator-core');
const data = vm.runInNewContext(fs.readFileSync(__dirname + '/simulator-data.js', 'utf8') + ';SIM_DATA');
const context = { physical: 500, elemental: 250, element: 0, affinity: 10, physicalHz: 65, elementHz: 30, physicalMotion: 100, elementMotion: 100, specialization: 1, weaponType: '2', attack: 'normal', variant: false, rates: {}, stacks: 0 };
const engine = createSimEngine(data);
const near = (a, b) => assert(Math.abs(a - b) < 1e-7, `${a} != ${b}`);
const zero = Array(data.skills.length).fill(0);
const id = name => data.skills.find(s => s.name === name).id;
const compare = sort => (a, b) => {
  const score = Math.abs(a.score - b.score) < 1e-8 ? 0 : b.score - a.score;
  return sort === 'defense' ? b.defense - a.defense || score : score || b.defense - a.defense;
};
assert.equal(data.armors.length, 245); assert.equal(data.weapons.length, 279); assert.equal(data.skills.length, 88);
for (const a of data.armors) assert(a.snapshots.every((s,i)=>i===0||a.snapshots[i-1].rarity<s.rarity), 'snapshots must be sorted');
near(engine.model(context).evaluate(zero).score, (500 * .65 + 250 * .30) * .4 * 1.025);
near(engine.model({ ...context, affinity: -100 }).evaluate(zero).score, (500 * .65 + 250 * .30) * .4 * .75);
near(engine.model({...context,affinity:100,physicalCritBonus:20}).evaluate(zero).physical,500*.65*.4*1.45);
near(engine.model({...context,affinity:100,elementCritBonus:24.1}).evaluate(zero).elemental,250*.30*.4*1.491);
near(engine.model({...context,affinity:-100,physicalCritBonus:20,elementCritBonus:24.1}).evaluate(zero).score,(500*.65+250*.30)*.4*.75);
near(engine.model({ ...context, physicalHz: 0, elementHz: 0 }).evaluate(zero).score, 0);
const levels = [...zero]; levels[id('会心撃【属性】')] = 3;
near(engine.model({ ...context, affinity: 100 }).evaluate(levels).elemental, 250 * .30 * .4 * 1.4);
levels.fill(0); levels[id('回避強化')] = 3;
near(engine.model(context).evaluate(levels).score, engine.model(context).evaluate(zero).score);
assert(engine.model({ ...context, rates: { [id('回避強化')]: 100 } }).evaluate(levels).score > engine.model(context).evaluate(zero).score);
levels.fill(0); levels[id('火属性ダメージUP')] = 7;
near(engine.model(context).evaluate(levels).elemental, 300 * 1.28 * .30 * .4 * 1.025);
near(engine.model({ ...context, variant: true }).evaluate(levels).elemental, 300 * 1.70 * .30 * .4 * 1.025);
near(engine.model({...context,ignoreSkillBonuses:true}).evaluate(levels).score,engine.model(context).evaluate(zero).score);
const small = { ...data, armors: data.armors.filter(a => a.group < 3) }, tiny = createSimEngine(small);
const offensiveGroups=data.sets.map((s,g)=>({s,g})).filter(({s})=>s.bonuses.some(b=>b.skills.some(([key])=>['火属性ダメージUP','洞察','会心撃【属性】'].includes(data.skills[key].name)))).map(x=>x.g);
const offensiveTiny=createSimEngine({...data,armors:data.armors.filter(a=>offensiveGroups.includes(a.group))});
function brute(config, sample=tiny) {
  const groups = sample.candidates(config), out = [], calc = sample.model(config.context);
  function next(items) {
    if (items.length === 5) { const a = sample.aggregate(items); if (config.required.every(([id, lv]) => a.levels[id] >= lv)) out.push({ ...a, ...calc.evaluate(a.levels) }); return; }
    for (const item of groups[items.length]) next([...items, item]);
  }
  next([]); return out.sort(compare(config.sort)).slice(0, config.limit);
}
(async () => {
  for (const sample of [tiny,offensiveTiny]) for (const sort of ['score', 'defense']) for (const rarity of [1, 5, 9, 14]) for (const required of [[], [[id(sample===tiny?'気絶耐性':'洞察'), 3]]]) {
    const config = { context: { ...context, rates: { [id('怖いもの無し')]: 80, [id('弁当好き')]: 50 } }, rarity, required, sort, limit: 17, excluded: [] };
    const expected = brute(config,sample), actual = (await sample.search(config)).results;
    assert.equal(actual.length, expected.length);
    actual.forEach((r, i) => { near(r.score, expected[i].score); assert.equal(r.defense, expected[i].defense); assert(required.every(([id, lv]) => r.levels[id] >= lv)); });
  }
  const fixed = tiny.candidates({ rarity: 9 })[0][0].id;
  const result = await tiny.search({ context, rarity: 9, required: [], sort: 'score', limit: 20, fixed: [fixed], excluded: [1] });
  assert(result.results.every(r => r.items[0].id === fixed && r.items.every(i => small.armors.find(a => a.id === i.id).group !== 1)));
  assert.equal((await tiny.search({ context, rarity: 9, required: [[id('火属性ダメージUP'), 7]], limit: 5 })).results.length, 0);
  const a = engine.candidates({ rarity: 9 }).flat().find(a => a.group === 0 && a.slot === 0);
  assert.equal(a.skills.find(([key]) => key === id('弁当好き'))[1], 2, 'latest snapshot must replace lower rarity levels');
  const pair=[[id('不屈の意志'),3],[id('火属性ダメージUP'),7]], expectedPair=['211011901','211011902','212011503','203000704','212011505'];
  for(const rarity of [9,11,12,14])for(const sort of ['score','defense'])for(const ignoreSkillBonuses of [false,true]){
    const actual=await engine.search({context:{...context,ignoreSkillBonuses},rarity,required:pair,sort,limit:10});
    assert.equal(actual.results.length,rarity>=12?1:0,`unwavering+fire: R${rarity}, ${sort}, ignore=${ignoreSkillBonuses}`);
    if(actual.results.length){assert.deepEqual(actual.results[0].items.map(item=>item.id),expectedPair);assert(pair.every(([key,level])=>actual.results[0].levels[key]>=level));}
  }
  const blockedPair={context,rarity:14,required:pair,sort:'score',limit:10};
  assert.equal((await engine.search({...blockedPair,fixed:['208001501']})).results.length,0,'a conflicting fixed head must exclude the pair');
  assert.equal((await engine.search({...blockedPair,excluded:[data.armors.find(a=>a.id===expectedPair[0]).group]})).results.length,0,'an excluded required series must exclude the pair');
  const html = fs.readFileSync(__dirname + '/simulator.html', 'utf8');
  for (const match of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(match[1]);
  assert(!/<(?:script|link|img)[^>]+(?:src|href)=["']https?:\/\//.test(html), 'offline assets only');
  assert(fs.readFileSync(__dirname + '/index.html', 'utf8').includes('id="simulatorLink"'));
  console.log('PASS: 32 exhaustive-oracle searches; unwavering+fire regression across rarity/sort/calibration; set bonuses, exact top-K, fixed/excluded armor, affinity, uptime, offline build and navigation.');
  if (process.argv.includes('--benchmark')) {
    for (const rarity of [9, 14]) {
      const r = await engine.search({ context, rarity, required: [], sort: 'score', limit: 100 }, p => console.log(`R${rarity}: ${(p.elapsed/1000).toFixed(1)}s, ${p.nodes} nodes`));
      console.log(JSON.stringify({ rarity, elapsed: r.elapsed, nodes: r.nodes, visited: r.visited, total: r.total, best: r.results[0].score }));
    }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
