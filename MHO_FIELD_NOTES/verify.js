const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {MONSTERS}=require('./data');
assert.equal(MONSTERS.length,39);assert.deepEqual(MONSTERS.map(m=>m.id),Array.from({length:39},(_,i)=>i+1));
for(const m of MONSTERS){assert(m.rows.length);assert.equal(new Set(m.rows.map(r=>r.part+'@'+r.state)).size,m.rows.length);for(const r of m.rows){assert.equal(r.values.length,8);assert(r.values.every(v=>v===null||Number.isInteger(v)&&v>=0&&v<=500));}}
const row=(id,part,state='通常')=>MONSTERS.find(m=>m.id===id).rows.find(r=>r.part===part&&r.state===state);
assert.deepEqual(row(1,'腹').values,[90,95,85,100,70,90,85,80]);
assert.deepEqual(row(6,'頭').values,[22,75,10,90,60,60,70,65]);
assert.equal(row(8,'尻尾').values[5],425);assert.equal(row(39,'頭').values[6],425);
assert.equal(row(27,'頭','通常／段階2').values[3],null);assert.equal(row(27,'頭','通常／段階2').values[4],0);
assert.equal(MONSTERS.find(m=>m.id===29).prerelease,true);
// Run UI logic in a DOM facade: verify all monster/state selections and cross-monster matching.
const elements=new Map();
function el(id){if(!elements.has(id)){const e={value:'',innerHTML:'',textContent:'',tagName:'DIV',dataset:{},style:{},attrs:{},classList:{toggle(){},add(){},remove(){}},setAttribute(k,v){this.attrs[k]=v},addEventListener(){},focus(){},showModal(){this.open=true},close(){this.open=false},getBoundingClientRect(){return {left:0,right:100,top:0,bottom:100}}};Object.defineProperty(e,'innerHTML',{get(){return this.html||''},set(v){this.html=v;if(id==='state')this.value='all'}});elements.set(id,e)}return elements.get(id)}
const ctx=vm.createContext({console,document:{getElementById:el,querySelectorAll:()=>[],addEventListener(){},activeElement:{tagName:'BODY'},createElement:()=>({click(){}})},localStorage:{getItem(){return null},setItem(){}},location:{hash:''},history:{replaceState(){}},window:{addEventListener(){}},setTimeout(){},Blob,URL});
vm.runInContext(fs.readFileSync('data.js','utf8')+'\n'+fs.readFileSync('app.js','utf8'),ctx);
assert(el('list').innerHTML.includes('ドスジャグラス'));
for(const m of MONSTERS){vm.runInContext(`choose(${m.id})`,ctx);assert.equal(el('name').textContent,m.name);assert(el('tablewrap').innerHTML.includes('<table '));for(const state of new Set(m.rows.map(r=>r.state))){el('state').value=state;vm.runInContext('renderTable()',ctx);const count=(el('tablewrap').innerHTML.match(/<th scope="row">/g)||[]).length;assert.equal(count,m.rows.filter(r=>r.state===state).length);}}
el('search').value='ぷけぷけ';vm.runInContext('renderList()',ctx);assert.equal(el('count').textContent,'2 / 39 種');
el('search').value='zzzz';vm.runInContext('renderList()',ctx);assert(el('list').innerHTML.includes('該当するモンスターがいません'));
vm.runInContext('choose(1)',ctx);el('compare').onclick();assert.equal(el('compareB').value,9);assert(el('compareTable').innerHTML.includes('100 / 500'));assert(el('compareTable').innerHTML.includes('(+400)'));
vm.runInContext('choose(27)',ctx);el('state').value='通常／段階2';vm.runInContext('renderTable()',ctx);assert(el('tablewrap').innerHTML.includes('aria-label="未確認"'));assert(!el('selectedStat').innerHTML.includes('NaN'));
vm.runInContext('view="focus";renderTable()',ctx);assert.equal((el('tablewrap').innerHTML.match(/scope="col" aria-sort/g)||[]).length,2);
el('favorite').onclick();assert.equal(el('favorite').textContent,'★');el('favorite').onclick();assert.equal(el('favorite').textContent,'☆');
assert(!/(?:src|href)=["']https?:\/\//.test(fs.readFileSync('index.html','utf8')),'offline page must not fetch remote dependencies');
el('resetIndex').onclick();
for(const weak of [3,4,5,6,7]){el('weakFilter').value=String(weak);vm.runInContext('renderList()',ctx);const ids=vm.runInContext('filtered().map(m=>m.id)',ctx);assert(ids.length);for(const id of ids){const m=MONSTERS.find(m=>m.id===id);const peaks=[3,4,5,6,7].map(c=>Math.max(...m.rows.map(r=>r.values[c]??-1)));assert.equal(peaks[weak-3],Math.max(...peaks));}}
el('weakFilter').value='all';el('listSort').value='name';vm.runInContext('renderList()',ctx);assert.equal(vm.runInContext('filtered()[0].base',ctx),'アンジャナフ');
el('listSort').value='weak';const groups=vm.runInContext('filtered().map(m=>weakness(m)[0])',ctx);assert(groups.every((x,i)=>i===0||x>=groups[i-1]));
el('listSort').value='element';el('element').value='3';const values=vm.runInContext('filtered().map(m=>maximum(m.rows,3))',ctx);assert(values.every((x,i)=>i===0||x<=values[i-1]));
el('weakFilter').value='4';vm.runInContext('filter="variant";renderList()',ctx);assert(vm.runInContext('filtered().every(m=>m.variant&&weakness(m).includes(4))',ctx));
el('resetIndex').onclick();assert.equal(vm.runInContext('filtered().length',ctx),39);assert.equal(el('listSort').value,'dex');assert.equal(el('weakFilter').value,'all');
assert(el('tablewrap').innerHTML.includes('group-head'));assert(el('tablewrap').innerHTML.includes('selected-head'));
console.log('PASS: all 39 monsters and state filters; search, comparison, null vs zero, favorites, grouped table headers; all five weakness filters, name/weakness/value sorting, combined filters and reset.');
