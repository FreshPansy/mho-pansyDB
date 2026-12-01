const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const C=require('./checklist-core.js'),D=require('./checklist-data.json'),at=value=>Date.parse(value+'+09:00');
const ids=new Set(D.items.map(item=>item.id));assert.equal(ids.size,D.items.length);assert.equal(D.items.length,46);
for(const item of D.items){assert(['daily','weekly'].includes(item.scope));assert(item.title&&item.group&&item.detail);for(const source of item.sources||[])assert(D.sources[source]);}
assert.equal(D.items.filter(item=>item.group==='フィールドモンスター全狩り').length,4);assert(D.items.some(item=>item.paid&&item.scope==='daily'));assert(D.items.some(item=>item.paid&&item.scope==='weekly'));
for(const id of ['d-gunzan-slash','d-gunzan-blunt','d-gunzan-ammo','d-anonymous','d-bounty-refresh']){const item=D.items.find(item=>item.id===id);assert.equal(item.scope,'daily');assert(item.missable&&item.sources.length);}
for(const id of ['w-expedition-reset','w-event-missions'])assert.equal(D.items.find(item=>item.id===id).scope,'weekly');
assert.equal(D.items.filter(item=>item.scope==='daily').length,25);assert.equal(D.items.filter(item=>item.scope==='weekly').length,21);
const cases=[
 ['daily','2026-12-01T04:59:59','2026-11-30','2026-12-01T05:00:00'],
 ['daily','2026-12-01T05:00:00','2026-12-01','2026-12-02T05:00:00'],
 ['daily','2027-01-01T04:59:59','2026-12-31','2027-01-01T05:00:00'],
 ['weekly','2026-11-30T04:59:59','2026-11-23','2026-11-30T05:00:00'],
 ['weekly','2026-11-30T05:00:00','2026-11-30','2026-12-07T05:00:00'],
 ['weekly','2026-12-06T23:59:59','2026-11-30','2026-12-07T05:00:00'],
 ['weekly','2027-01-01T12:00:00','2026-12-28','2027-01-04T05:00:00'],
 ['friday','2026-12-04T04:59:59','2026-11-27','2026-12-04T05:00:00'],
 ['friday','2026-12-04T05:00:00','2026-12-04','2026-12-11T05:00:00'],
 ['friday','2026-12-07T05:00:00','2026-12-04','2026-12-11T05:00:00']
];
for(const [cycle,when,key,end]of cases){const p=C.period(cycle,at(when));assert.equal(p.key,key);assert.equal(p.end,at(end));assert(p.start<=at(when)&&p.end>at(when));}
const state=C.blank(),daily=D.items.find(item=>item.id==='d-trolley-limited'),weekly=D.items.find(item=>item.id==='w-proposal'),friday=D.items.find(item=>item.id==='f-exchange');
for(const item of [daily,weekly,friday])C.setChecked(state,item,true,at('2026-12-06T23:00:00'));
assert(C.checked(state,daily,at('2026-12-07T04:59:59')));assert(!C.checked(state,daily,at('2026-12-07T05:00:00')));
assert(!C.checked(state,weekly,at('2026-12-07T05:00:00')));assert(C.checked(state,friday,at('2026-12-07T05:00:00')));assert(!C.checked(state,friday,at('2026-12-11T05:00:00')));
// More than one skipped period never revives the old completion.
assert(!C.checked(state,daily,at('2027-02-01T12:00:00')));
state.notes[daily.id]='残りの素材';state.hidden.push(weekly.id);state.settings.hidePaid=true;
assert.equal(C.stats(state,D.items,at('2026-12-06T23:00:00')).total,D.items.length-1-D.items.filter(item=>item.paid).length);
const restored=C.normalize(JSON.parse(JSON.stringify(state)),D);assert.equal(restored.notes[daily.id],'残りの素材');assert.deepEqual(restored.hidden,[weekly.id]);assert(C.checked(restored,friday,at('2026-12-08T12:00:00')));
const invalid=C.normalize({custom:[null,{id:'evil',scope:'daily',title:'x'},{id:'custom-ok',scope:'daily',title:'own'},{id:'custom-ok',scope:'weekly',title:'duplicate'}],hidden:['unknown','custom-ok'],checks:{unknown:{period:'2026-12-01',done:true},'d-trolley':{period:'invalid',done:true}},settings:{hidePaid:'true'}},D);
assert.equal(invalid.custom.length,1);assert.deepEqual(invalid.hidden,['custom-ok']);assert.deepEqual(invalid.checks,{});assert.equal(invalid.settings.hidePaid,false);
for(const [time,expected]of [['2026-12-01T11:59:59',false],['2026-12-01T12:00:00',true],['2026-12-01T23:59:59',true],['2026-12-02T00:00:00',false]])assert.equal(C.windowStatus(daily,at(time)).active,expected);
const hunt=D.items.find(item=>item.id==='f-hunt');assert(!C.windowStatus(hunt,at('2026-12-04T04:59:59')).active);assert(C.windowStatus(hunt,at('2026-12-04T05:00:00')).active);assert(C.windowStatus(hunt,at('2026-12-07T04:59:59')).active);assert(!C.windowStatus(hunt,at('2026-12-07T05:00:00')).active);
const party=D.items.find(item=>item.id==='w-guild-party');assert.equal(party.scope,'weekly');assert(party.title.includes('週3個'));assert(!D.items.some(item=>item.id==='d-guild-party'));
for(const [time,active]of [['11:59:59',false],['12:00:00',true],['13:59:59',true],['14:00:00',false],['18:00:00',true],['20:00:00',false]])assert.equal(C.windowStatus(party,at('2026-12-01T'+time)).active,active);
const partyState=C.blank();C.setChecked(partyState,party,true,at('2026-12-01T13:00:00'));assert(C.checked(partyState,party,at('2026-12-02T05:00:00')));assert(!C.checked(partyState,party,at('2026-12-07T05:00:00')));
const migrated=C.normalize({hidden:['d-guild-party','w-guild-party'],notes:{'d-guild-party':'2個まで回収'},checks:{'d-guild-party':{period:'2026-11-30',done:true}}},D);assert.deepEqual(migrated.hidden,['w-guild-party']);assert.equal(migrated.notes['w-guild-party'],'2個まで回収');assert.deepEqual(migrated.checks,{});
assert.equal(C.normalize({notes:{'d-guild-party':'old','w-guild-party':'new'}},D).notes['w-guild-party'],'new');
const pages=['index.html','simulator.html','esou-theory.html','checklist.html'];
for(const page of pages){const html=fs.readFileSync(page,'utf8'),nav=html.match(/<nav class="tool-nav"[\s\S]*?<\/nav>/)[0];for(const route of pages)assert(nav.includes('href="'+route+'"'));assert.equal((nav.match(/aria-current="page"/g)||[]).length,1);assert(nav.includes('href="'+page+'" class="current"'));}
const html=fs.readFileSync('checklist.html','utf8');for(const script of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(script[1]);assert(!/<(?:script|link|img)[^>]+(?:src|href)=["']https?:/i.test(html));assert(!/\/\*CHECKLIST_|<!--HEADER-->|\/\*CSS\*\//.test(html));assert(fs.readFileSync('server.js','utf8').includes('"/checklist.html":"checklist.html"'));
console.log('PASS: checklist 46 items including three Gunzan missions and unlocked-content reminders, JST daily/Monday/Friday boundaries, saved state and party migration, visibility/progress, time windows, four-page offline navigation and generated scripts.');
