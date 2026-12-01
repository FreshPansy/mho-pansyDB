const fs=require('node:fs');
const path=require('node:path');
const dir=__dirname;
const read=file=>fs.readFileSync(path.join(dir,file),'utf8');
const escapeHtml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function navigation(active){
  const links=[['index.html','肉質情報','dbLink'],['simulator.html','スキルシミュレータ','simulatorLink'],['esou-theory.html','絵装理論値','esouLink'],['checklist.html','日課チェック','checklistLink']];
  return '<nav class="tool-nav" aria-label="ツール切り替え">'+links.map(([url,label,id])=>`<a id="${id}" href="${url}"${active===url?' class="current" aria-current="page"':''}>${label}</a>`).join('')+'</nav>';
}
function header(active){
  return '<header class="site-header"><div class="header-inner"><a class="brand" href="index.html" aria-label="MHO FIELD NOTES ホーム"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2 35 11v18L20 38 5 29V11Z" stroke="#d8ec99" fill="none" stroke-width="1.5"/><path d="m13 27 3-15 4 7 4-7 3 15-7-4Z" fill="#d8ec99"/></svg><span><b>MHO FIELD NOTES</b><small>MONSTER HUNTER OUTLANDERS</small></span></a>'+navigation(active)+'<div class="site-actions"><span class="site-local">LOCAL EDITION</span>'+(active==='index.html'?'<button class="mobile-toggle" id="menu" aria-label="モンスター一覧を開閉" title="モンスターを選ぶ">モンスター</button>':'')+'</div></div></header>';
}
function compile(template,output,replacements){
  let html=read(template);
  for(const [marker,value] of Object.entries(replacements))html=html.replace(marker,()=>value);
  html=html.replace('<!--HEADER-->',()=>header(output)).replace('</style>',()=>read('navigation.css')+'\n</style>');
  fs.writeFileSync(path.join(dir,output),html);
  console.log('Built offline '+output);
}
compile('index.template.html','index.html',{'/*DATA*/':read('data.js'),'/*APP*/':read('app.js')});
compile('simulator.template.html','simulator.html',{'/*CSS*/':read('simulator.css')+'\n'+read('simulator-profiles.css'),'/*PROFILE_UI*/':read('simulator-profiles.html'),'/*DATA*/':read('simulator-data.js'),'/*MONSTERS*/':read('data.js'),'/*CORE*/':read('simulator-core.js'),'/*LIBRARY*/':read('simulator-library.js'),'/*STATUS_PARSER*/':read('status-parser.js'),'/*STATUS_OCR*/':read('status-ocr.js'),'/*APP*/':read('simulator-app.js'),'/*PROFILES*/':read('simulator-profiles.js'),'/*LAYOUT*/':read('simulator-layout.js')});
const theory=JSON.parse(read('esou-theory-data.json'));
const {createEsouEffectEngine}=require('./esou-sim-core.js'),effectEngine=createEsouEffectEngine(theory);
const num=value=>value.toFixed(2);
function effectButton(family,level,cost,type,tier){
  const option=effectEngine.options.find(option=>option.family===family&&option.level===level&&option.cost===cost&&option.type===type&&option.tier===tier);
  if(!option)throw Error('Missing esou option');
  return `<button type="button" class="esou-value" data-esou-option="${option.id}" aria-label="Lv${level}・コスト${cost}・${escapeHtml(option.label)} ${num(option.value)}%を追加">${family==='elder'?'<strong>'+num(option.value)+'</strong><span class="fixed-label">固定値</span>':'<span class="esou-value-amount">'+num(option.value)+'</span>'}<span class="esou-value-count" aria-hidden="true" hidden></span></button>`;
}
function rollRows(level){return theory.rows.map(row=>`<tr><td class="cost">${row.cost}</td><th scope="row">${escapeHtml(row.stat)}</th>${(level===1?row.rolls.slice(3):row.rollsLevel10).map((value,i)=>`<td${i===3?' class="maximum"':''}>${effectButton('normal',level,row.cost,row.type,i)}</td>`).join('')}</tr>`).join('');}
function elderRows(level){
  const names=theory.elders.monsters.map(escapeHtml).join(' ／ ');
  return `<tr class="elder-heading"><th scope="rowgroup" colspan="6">古龍絵装共通<small>${names}</small></th></tr>`+theory.elders.rows.map(row=>`<tr><td class="cost">${theory.elders.cost}</td><th scope="row">${escapeHtml(row.stat)}</th><td colspan="4" class="fixed-value">${effectButton('elder',level,theory.elders.cost,row.type,0)}</td></tr>`).join('');
}
compile('esou-theory.template.html','esou-theory.html',{'/*CSS*/':read('esou-theory.css')+'\n'+read('esou-sim.css'),'/*SIM_UI*/':read('esou-sim.html'),'/*ROLL_ROWS*/':rollRows(1),'/*LV10_ROWS*/':rollRows(10),'/*ELDER_LV1_ROWS*/':elderRows(1),'/*ELDER_LV10_ROWS*/':elderRows(10),'/*ESOU_DATA*/':'const ESOU_DATA='+JSON.stringify(theory).replace(/</g,'\\u003c')+';','/*ESOU_CORE*/':read('esou-sim-core.js'),'/*ESOU_APP*/':read('esou-sim.js')});
compile('checklist.template.html','checklist.html',{'/*CSS*/':read('checklist.css'),'/*CHECKLIST_DATA*/':'const CHECKLIST_DATA='+JSON.stringify(JSON.parse(read('checklist-data.json'))).replace(/</g,'\\u003c')+';','/*CHECKLIST_CORE*/':read('checklist-core.js'),'/*CHECKLIST_APP*/':read('checklist-app.js')});
