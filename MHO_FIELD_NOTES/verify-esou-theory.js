const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const data=JSON.parse(read('esou-theory-data.json')),html=read('esou-theory.html');
// Pinned from the public Lv10 catalogue, not calculated from rounded Lv1 values.
const expected={
  '4:critical':[3.46,4.68,5.59,7.02],
  '4:charge':[3.61,4.84,5.77,7.22],
  '3:element':[4.87,6.50,7.78,9.74],
  '3:charge':[3.38,4.48,5.37,6.67],
  '1:critical':[1.82,2.49,2.91,3.64],
  '1:element':[3.09,4.14,5.01,6.26],
  '1:charge':[1.81,2.38,2.89,3.61]
};
assert.equal(data.rows.length,7);
for(const row of data.rows){assert.deepEqual(row.rollsLevel10,expected[row.cost+':'+row.type]);assert.equal(row.rolls.slice(3).length,4);}
assert.deepEqual(data.elders.monsters,['クシャルダオラ','ルガ・エアルダ','ネルギガンテ']);
assert.equal(data.elders.cost,3);
assert.deepEqual(data.elders.rows.map(row=>[row.type,row.level1,row.level10]),[['element',4.27,8.5],['charge',2.92,5.8]]);
const tables=[...html.matchAll(/<table class="rolls-table[^\"]*">[\s\S]*?<\/table>/g)].map(match=>match[0]);
assert.equal(tables.length,2);
for(const [index,table]of tables.entries()){
  const rows=[...table.match(/<tbody>([\s\S]*?)<\/tbody>/)[1].matchAll(/<tr>([\s\S]*?)<\/tr>/g)];
  assert.equal(rows.length,7);
  rows.forEach((match,i)=>{const values=[...match[1].matchAll(/<span class="esou-value-amount">([\d.]+)<\/span>/g)].map(m=>m[1]);assert.deepEqual(values,(index===0?data.rows[i].rolls.slice(3):expected[data.rows[i].cost+':'+data.rows[i].type]).map(n=>n.toFixed(2)));});
  const elders=table.match(/<tbody class="elder-body">([\s\S]*?)<\/tbody>/)[1];
  for(const name of data.elders.monsters)assert(elders.includes(name));
  const fixed=[...elders.matchAll(/<strong>([\d.]+)<\/strong><span class="fixed-label">固定値<\/span>/g)].map(match=>match[1]);
  assert.deepEqual(fixed,data.elders.rows.map(row=>(index===0?row.level1:row.level10).toFixed(2)));
}
assert(!html.includes('id="rangesTitle"'));assert(!html.includes('class="max-section"'));
assert(!/\/\*(?:ROLL_ROWS|LV10_ROWS|ELDER_LV1_ROWS|ELDER_LV10_ROWS|RANGE_ROWS|MAX_CARDS)\*\//.test(html));
assert(!/<(?:script|link|img)[^>]+(?:src|href)=["']https?:\/\//.test(html),'offline assets only');
assert.equal((html.match(/data-esou-option="/g)||[]).length,60);
for(const script of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new (require('node:vm').Script)(script[1]);
console.log('PASS: both Lv1/Lv10 tables, 28 verified Lv10 candidates, three elder fixed values, removed range/max blocks and offline build.');
