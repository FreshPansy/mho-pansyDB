(() => {
  'use strict';
  const $ = id => document.getElementById(id), D = SIM_DATA, engine = createSimEngine(D);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normalize = s => s.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/[\s・ー]/g, '');
  const option = (v, name) => `<option value="${esc(v)}">${esc(name)}</option>`;
  const parts = ['頭', '胴', '腕', '腰', '脚'];
  const storageKey = 'mho-simulator-v1';
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch {}
  const validIds = list => Array.isArray(list) ? list.filter(id => Number.isInteger(id) && D.skills[id]) : [];
  const defaults = ['洞察', '弱点攻撃', '連撃強化', '回避強化', '火属性ダメージUP', '水属性ダメージUP', '氷属性ダメージUP', '雷属性ダメージUP'];
  const favorites = new Set(saved.favorites ? validIds(saved.favorites) : D.skills.filter(s => defaults.includes(s.name)).map(s => s.id));
  const pinnedFavorites = new Set(validIds(saved.pinnedFavorites).filter(id=>favorites.has(id)));
  const pinOrder=(a,b)=>Number(pinnedFavorites.has(b))-Number(pinnedFavorites.has(a));
  const required = new Map((Array.isArray(saved.required) ? saved.required : []).filter(r => Array.isArray(r) && D.skills[r[0]] && Number.isInteger(r[1]) && r[1] >= 1 && r[1] <= D.skills[r[0]].max));
  const excluded = new Set((Array.isArray(saved.excluded) ? saved.excluded : []).filter(g => D.sets[g]));
  const rates = Object.fromEntries(D.skills.filter(s => s.effect && !s.effect.passive).map(s => [s.id, Number.isFinite(+saved.rates?.[s.id]) ? Math.max(0, Math.min(100, +saved.rates[s.id])) : 0]));
  const inputIds = ['armorRarity', 'resultLimit', 'resultSort', 'weaponType', 'weaponRarity', 'weaponSelect', 'physical', 'elementType', 'elemental', 'affinity', 'physicalCritBonus', 'elementCritBonus', 'monster', 'monsterPart', 'physicalType', 'physicalHz', 'elementHz', 'attack', 'physicalMotion', 'elementMotion', 'physicalBonus', 'elementBonus', 'specialization', 'stacks'];
  let showCatalog = false, last = null, dirty = false, visible = 3, worker = null, workerUrl = null, busy = false, runSerial = 0, toastTimer, apiReady=false, skillUndo=null;
  const isValidControl = el => !('checkValidity' in el) || el.checkValidity();
  function persist(changed='') {
    updateConstraintSummary();
    try { localStorage.setItem(storageKey, JSON.stringify({ favorites: [...favorites], pinnedFavorites: [...pinnedFavorites], required: [...required], excluded: [...excluded], rates,
      fixed: [...document.querySelectorAll('[data-fixed]')].map(el => el.value), inputs: Object.fromEntries(inputIds.map(id => [id, $(id).value])), variant: $('variant').checked })); } catch {}
    if(apiReady)document.dispatchEvent(new CustomEvent('mho:statechange',{detail:{changed:typeof changed==='string'?changed:''}}));
  }
  function toast(text) { $('toast').textContent = text; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').hidden = true, 2600); }
  function stale(changed='') {
    if (busy) stopSearch(false);
    dirty = true;
    if (last) { $('resultStatus').textContent = '条件が変わりました。再検索すると、現在の条件での上位候補を表示します。'; $('resultStatus').classList.add('stale'); }
    persist(changed);
  }
  function category(s) { return D.categoryNames[s.category] || 'その他'; }
  function updateConstraintSummary(){
    $('searchConstraints').textContent=`防具上限 R${$('armorRarity').value} · 固定 ${[...document.querySelectorAll('[data-fixed]')].filter(el=>el.value).length}部位 · 除外 ${excluded.size}シリーズ`;
  }
  function renderFavorites() {
    $('favoriteChips').innerHTML = [...favorites].sort(pinOrder).map(id => { const s = D.skills[id], chosen=required.has(id), pinned=pinnedFavorites.has(id); return `<button class="skill-chip ${chosen ? 'chosen' : ''} ${pinned?'pinned':''}" data-add="${id}" aria-pressed="${chosen}" title="${esc(s.name)}を${chosen?'選択解除':'選択'}${pinned?'（上部固定）':''}">${esc(s.name)}${pinned?'<span class="priority-badge">優先</span>':''}${chosen ? '<span class="added">✓ 選択中</span>' : ''}</button>`; }).join('') || '<p class="hint">「登録を編集」から、よく使うスキルを登録できます。</p>';
    $('favoriteCount').textContent = `${favorites.size}スキルを登録 · ${pinnedFavorites.size}スキルを上部固定`;
  }
  function renderRequired() {
    $('requiredCount').textContent = required.size;
    $('clearRequired').disabled = required.size === 0;
    $('undoSkills').disabled = !skillUndo;
    $('requiredSkills').innerHTML = [...required].map(([id, lv]) => { const s = D.skills[id]; return `<div class="required-row"><button class="required-name" data-remove="${id}" aria-label="${esc(s.name)}を選択解除" title="クリックで選択解除">${esc(s.name)}<small>${esc(category(s))}</small></button><select data-level="${id}" aria-label="${esc(s.name)}の必要Lv">${Array.from({ length: s.max }, (_, i) => `<option value="${i + 1}" ${lv === i + 1 ? 'selected' : ''}>Lv ${i + 1}</option>`).join('')}</select><button class="remove-button" data-remove="${id}" aria-label="${esc(s.name)}を条件から外す">✕</button></div>`; }).join('') || '<div class="empty-selection">上のスキル名を押して追加してください。<br>未指定でも検索できます。</div>';
    renderFavorites();
  }
  function skillNotice(message) { $('skillSelectionStatus').textContent=message; $('skillSelectionStatus').hidden=!message; }
  function refreshSkillViews() {
    const focused=document.activeElement, host=focused?.closest('#favoriteChips, #skillMatches, #requiredSkills, #favoriteChoices');
    const attribute=['add','star','level','remove','favorite','pin'].find(key=>focused?.dataset?.[key]!==undefined);
    const rowIndex=host?.id==='requiredSkills'?[...host.children].indexOf(focused.closest('.required-row')):-1;
    const fields=document.querySelector('.search-fields'), fieldScroll=fields.scrollTop, matchScroll=$('skillMatches').scrollTop, choiceScroll=$('favoriteChoices').scrollTop, dialogScroll=$('favoritesDialog').scrollTop;
    renderRequired(); renderMatches();
    if($('favoritesDialog').open)renderFavoriteChoices();
    if(host&&attribute&&!focused.isConnected){
      const selector=`[data-${attribute}="${focused.dataset[attribute]}"]${attribute==='remove'?(focused.classList.contains('required-name')?'.required-name':'.remove-button'):''}`;
      const fallback=host.id==='requiredSkills'?host.children[Math.min(rowIndex,host.children.length-1)]?.querySelector('button'):null;
      (host.querySelector(selector)||fallback||(host.id==='favoriteChoices'?$('favoriteSearch'):$('skillSearch'))).focus({preventScroll:true});
    }
    fields.scrollTop=fieldScroll; $('skillMatches').scrollTop=matchScroll; $('favoriteChoices').scrollTop=choiceScroll; $('favoritesDialog').scrollTop=dialogScroll;
  }
  function changeSkills(change,message) {
    skillUndo=[...required]; change(); skillNotice(message); refreshSkillViews(); stale();
  }
  function toggleSkill(id) {
    if(!D.skills[id])return;
    const chosen=required.has(id);
    changeSkills(()=>chosen?required.delete(id):required.set(id,D.skills[id].max),`${D.skills[id].name}を${chosen?'解除':'選択'}しました。`);
  }
  function renderMatches() {
    const q = normalize($('skillSearch').value), cat = $('skillCategory').value;
    $('clearSkillSearch').hidden=!$('skillSearch').value;
    $('skillMatchCount').hidden=!q&&!showCatalog&&cat==='all';
    if (!q && !showCatalog && cat === 'all') { $('skillMatches').innerHTML = ''; $('skillMatchCount').textContent=''; return; }
    const matches = D.skills.filter(s => (!q || normalize(s.name).includes(q)) && (cat === 'all' || s.category === cat)).sort((a,b)=>pinOrder(a.id,b.id));
    $('skillMatchCount').textContent=`候補 ${matches.length}件 · 選択中 ${matches.filter(s=>required.has(s.id)).length}件`;
    $('skillMatches').innerHTML = matches.map(s => {const chosen=required.has(s.id);return `<div class="skill-match ${chosen?'chosen':''}"><button class="star-button" data-star="${s.id}" aria-pressed="${favorites.has(s.id)}" aria-label="${esc(s.name)}をよく使うスキル${favorites.has(s.id) ? 'から外す' : 'に登録'}">${favorites.has(s.id) ? '★' : '☆'}</button><button class="match-add" data-add="${s.id}" aria-pressed="${chosen}" title="${esc(s.name)}を${chosen?'選択解除':'選択'}"><span>${esc(s.name)}</span>${chosen?'<span class="selection-state">✓ 選択中</span>':''}<small>${pinnedFavorites.has(s.id)?'上部固定 · ':''}${esc(category(s))} · 最大Lv ${s.max}</small></button></div>`;}).join('') || '<p class="hint">該当するスキルがありません。検索文字やカテゴリを変えてください。</p>';
  }
  function renderFavoriteChoices() {
    const q = normalize($('favoriteSearch').value);
    $('favoriteChoices').innerHTML = D.skills.filter(s => !q || normalize(s.name + category(s)).includes(q)).sort((a,b)=>pinOrder(a.id,b.id)).map(s => {const pinned=pinnedFavorites.has(s.id);return `<div class="favorite-choice ${pinned?'pinned':''}"><label><input type="checkbox" data-favorite="${s.id}" ${favorites.has(s.id) ? 'checked' : ''}><span>${esc(s.name)}<small>${esc(category(s))}</small></span></label><button class="pin-skill" data-pin="${s.id}" aria-pressed="${pinned}" aria-label="${esc(s.name)}の上部固定を${pinned?'解除':'設定'}" title="${favorites.has(s.id)?'よく使うスキルと候補一覧の先頭に表示':'先にチェックして、よく使うスキルに登録してください'}" ${favorites.has(s.id)?'':'disabled'}>${pinned?'固定を解除':'上に固定'}</button></div>`;}).join('') || '<p class="hint">該当するスキルがありません。</p>';
  }
  function renderSeries() {
    const q = normalize($('seriesSearch').value);
    $('seriesChoices').innerHTML = D.sets.map((s, g) => ({ s, g })).filter(({ s }) => !q || normalize(s.name).includes(q)).map(({ s, g }) => `<label><input type="checkbox" data-exclude="${g}" ${excluded.has(g) ? 'checked' : ''}>${esc(s.name)}を除外</label>`).join('');
    $('exclusionCount').textContent = excluded.size ? `（${excluded.size}シリーズ除外）` : '';
  }
  function renderFixed(preserve = true, explicit=null) {
    const prev = explicit || (preserve ? [...document.querySelectorAll('[data-fixed]')].map(el => el.value) : saved.fixed || []);
    const available = engine.candidates({rarity:+$('armorRarity').value, excluded:[...excluded]});
    $('fixedArmors').innerHTML = parts.map((p, slot) => `<label>${p}<select data-fixed="${slot}" aria-label="${p}防具の固定">${option('', '指定しない')}${available[slot].map(item => {const a=D.armors.find(a=>a.id===item.id);return option(a.id,a.name);}).join('')}</select></label>`).join('');
    document.querySelectorAll('[data-fixed]').forEach((el, i) => { if ([...el.options].some(o => o.value === prev[i])) el.value = prev[i]; });
  }
  function renderRates() {
    $('skillRates').innerHTML = D.skills.filter(s => s.effect && !s.effect.passive).map(s => `<label class="rate-row"><span>${esc(s.name)}<small>${esc(s.effect.when)}</small></span><input data-rate="${s.id}" type="number" min="0" max="100" step="1" value="${rates[s.id]}" required aria-label="${esc(s.name)}の発動率"><output>%</output></label>`).join('');
    updateRateSummary();
  }
  function updateRateSummary() { $('rateSummary').textContent = `（${Object.values(rates).filter(v => v > 0).length}スキルに設定）`; }

  function renderWeapons(keep = true, preferredElement = null) {
    const previous = keep ? $('weaponSelect').value : saved.inputs?.weaponSelect;
    const options = D.weapons.filter(w => w.type === $('weaponType').value && w.ranks.some(r => r.rarity <= +$('weaponRarity').value));
    $('weaponSelect').innerHTML = options.map(w => { const r = w.ranks.filter(r => r.rarity <= +$('weaponRarity').value).at(-1); return option(w.id, r.name); }).join('');
    if (previous && options.some(w => w.id === previous)) $('weaponSelect').value = previous;
    else if (preferredElement !== null) {
      const match = options.find(w => w.ranks.filter(r => r.rarity <= +$('weaponRarity').value).at(-1)?.elements[preferredElement] > 0);
      if (match) $('weaponSelect').value = match.id;
    }
    applyWeapon();
  }
  function applyWeapon() {
    const w = D.weapons.find(w => w.id === $('weaponSelect').value);
    const r = w?.ranks.filter(r => r.rarity <= +$('weaponRarity').value).at(-1);
    if (!r) { $('weaponNote').textContent = 'この条件で収録された武器がありません。攻撃力を手入力できます。'; return; }
    const element = r.elements.findIndex(v => v > 0);
    $('physical').value = r.physical ?? ''; $('elementType').value = element; $('elemental').value = element < 0 ? 0 : r.elements[element]; $('affinity').value = r.affinity ?? '';
    $('physicalType').value = w.type === '5' ? 1 : ['13', '14'].includes(w.type) ? 2 : 0;
    $('weaponNote').textContent = `R${r.rarity}の収録値。育成後の表示攻撃力に手動で変更できます。${r.status ? ' 状態異常のダメージ・蓄積は火力に含みません。' : ''}${r.guild ? ' 冒険団の成長効果は未反映です。' : ''}`;
    applyHitzones();
  }
  function selectedMonster() { return MONSTERS.find(m => m.id === +$('monster').value) || MONSTERS[0]; }
  function renderMonsterParts(wantedState) {
    const m = selectedMonster(), previous = $('monsterPart').value;
    $('monsterPart').innerHTML = m.rows.map((r, i) => option(i, r.part + (r.state === '通常' ? '' : ` / ${r.state}`))).join('');
    if (wantedState && wantedState !== 'all') { const index = m.rows.findIndex(r => r.state === wantedState); if (index >= 0) $('monsterPart').value = index; }
    else if (previous && +previous < m.rows.length) $('monsterPart').value = previous;
    $('variant').checked = m.variant;
    $('dbLink').href = `index.html#${m.id}`;
    applyHitzones();
  }
  function applyHitzones() {
    const row = selectedMonster().rows[+$('monsterPart').value] || selectedMonster().rows[0], e = +$('elementType').value;
    $('physicalHz').value = row.values[+$('physicalType').value] ?? '';
    $('elementHz').value = e < 0 ? 0 : row.values[e + 3] ?? '';
  }
  function context() {
    return { weaponType: $('weaponType').value, element: +$('elementType').value, physical: +$('physical').value, elemental: +$('elemental').value, affinity: +$('affinity').value,
      physicalHz: +$('physicalHz').value, elementHz: +$('elementHz').value, attack: $('attack').value, variant: $('variant').checked,
      physicalMotion: +$('physicalMotion').value, elementMotion: +$('elementMotion').value, physicalBonus: +$('physicalBonus').value, elementBonus: +$('elementBonus').value,
      physicalCritBonus: +$('physicalCritBonus').value, elementCritBonus: +$('elementCritBonus').value,
      specialization: +$('specialization').value, stacks: +$('stacks').value, rates: { ...rates } };
  }
  function options() { return { context: context(), rarity: +$('armorRarity').value, required: [...required], excluded: [...excluded], fixed: [...document.querySelectorAll('[data-fixed]')].map(el => el.value), sort: $('resultSort').value, limit: +$('resultLimit').value }; }
  function setBusy(value) {
    busy = value; $('runSearch').disabled = value; $('cancelSearch').hidden = !value;
    $('runSearch').textContent = value ? '装備を探索中…' : 'この条件で装備を検索';
  }
  function releaseWorker() { if (worker) worker.terminate(); worker = null; if (workerUrl) URL.revokeObjectURL(workerUrl); workerUrl = null; }
  function stopSearch(announce = true) { runSerial++; releaseWorker(); setBusy(false); if (announce) $('searchProgress').textContent = '検索を中止しました。条件を調整して再検索できます。'; }
  async function runSearch() {
    const invalid = [...document.querySelectorAll('.search-panel input[type=number], .context-card input[type=number]')].find(el => !isValidControl(el));
    if (invalid) { invalid.closest('details')?.setAttribute('open', ''); $('contextBody').hidden = false; $('toggleContext').textContent = '折りたたむ'; $('toggleContext').setAttribute('aria-expanded', 'true'); invalid.reportValidity(); invalid.focus(); return; }
    let config=options();
    try{if(window.MHOSim?.prepareSearch)config=window.MHOSim.prepareSearch(config);}catch(error){toast(error.message);return;}
    if(!config)return;
    stopSearch(false); const serial = ++runSerial; persist(); setBusy(true);
    $('searchProgress').textContent = '全候補から上位の組み合わせを探索しています。';
    const progress = p => { if (serial === runSerial) $('searchProgress').textContent = `${(p.elapsed / 1000).toFixed(1)}秒経過 · 上位${p.found}候補を保持 · 探索を続けています`; };
    const monsterId = +$('monster').value;
    const done = result => { if (serial !== runSerial) return; releaseWorker(); setBusy(false); dirty = false; last = { ...result, config, monsterId }; visible = 3; renderResults(); setResultsCollapsed(false); $('searchProgress').textContent = `探索完了 · ${(result.elapsed / 1000).toFixed(2)}秒 · 条件を満たす上位${result.results.length}件`; $('resultsPanel').scrollIntoView?.({behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'}); };
    const failed = error => { if (serial !== runSerial) return; releaseWorker(); setBusy(false); $('searchProgress').textContent = '検索に失敗しました。条件を調整して再試行してください。'; console.error(error); };
    try {
      const source = `const engine=(${createSimEngine.toString()})(${JSON.stringify(D)});onmessage=async e=>{try{const result=await engine.search(e.data,p=>postMessage({progress:p}));postMessage({result});}catch(error){postMessage({error:String(error)});}};`;
      workerUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' })); worker = new Worker(workerUrl);
      worker.onmessage = e => e.data.error ? failed(e.data.error) : e.data.progress ? progress(e.data.progress) : done(e.data.result);
      worker.onerror = e => failed(e.message); worker.postMessage(config);
    } catch (error) {
      // Offline browsers with Blob workers disabled still support the same cancellable engine.
      releaseWorker();
      try { const result = await engine.search(config, p => { if (serial !== runSerial) throw new Error('cancelled'); progress(p); }); done(result); } catch (e) { failed(e); }
    }
  }
  const fmt = v => Number(v).toLocaleString('ja-JP', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function emptyResults(config){
    const lists=engine.candidates(config), upper=new Int16Array(D.skills.length), groupSlots=new Int8Array(D.sets.length), notes=[];
    for(const list of lists){const best=new Int16Array(D.skills.length),groups=new Set();for(const item of list){groups.add(item.group);for(const [id,lv]of item.skills)best[id]=Math.max(best[id],lv);}for(let id=0;id<best.length;id++)upper[id]+=best[id];for(const group of groups)groupSlots[group]++;}
    D.sets.forEach((set,g)=>set.bonuses.forEach(b=>{if(groupSlots[g]>=b.count)for(const [id,lv]of b.skills)upper[id]+=lv;}));
    lists.forEach((list,slot)=>{if(!list.length)notes.push(parts[slot]+'の防具候補がありません。上限レア度・固定・除外を確認してください。');});
    for(const [id,lv]of config.required){if(upper[id]>=lv)continue;const s=D.skills[id];let message=`${s.name} Lv${lv}は現在の防具候補では届きません。`;
      const first=Math.min(...D.armors.flatMap(a=>a.snapshots.filter(r=>r.skills.some(([key,amount])=>key===id&&amount>0)).map(r=>Math.max(a.min,r.rarity))));
      if(first>config.rarity&&Number.isFinite(first)&&!D.sets.some(set=>set.bonuses.some(b=>b.skills.some(([key])=>key===id))))message+=`このスキルを持つ収録防具はR${first}以上です。`;notes.push(message);
    }
    if(!notes.length)notes.push('選択中のLvを同時に満たす構成が、現在の上限レア度・固定・除外条件では見つかりませんでした。');
    const fixed=(config.fixed||[]).map((id,slot)=>id?parts[slot]+'：'+(D.armors.find(a=>a.id===id)?.name||id):'').filter(Boolean), excludedNames=(config.excluded||[]).map(g=>D.sets[g]?.name).filter(Boolean);
    const actions=[config.rarity<14?'<button data-relax-search="rarity">防具上限をR14にして再検索</button>':'',fixed.length?'<button data-relax-search="fixed">固定防具を解除して再検索</button>':'',excludedNames.length?'<button data-relax-search="excluded">シリーズ除外を解除して再検索</button>':'',fixed.length||excludedNames.length?'<button data-relax-search="all">R14・固定と除外なしで再検索</button>':''].join('');
    return `<div class="empty-state no-builds"><h3>条件に合う装備が見つかりません。</h3><p>防具上限 R${config.rarity} · 固定 ${fixed.length}部位 · 除外 ${excludedNames.length}シリーズ</p><ul>${notes.map(note=>'<li>'+esc(note)+'</li>').join('')}</ul>${fixed.length?'<p>固定中：'+esc(fixed.join(' / '))+'</p>':''}${excludedNames.length?'<p>除外中：'+esc(excludedNames.join(' / '))+'</p>':''}<div class="retry-actions">${actions}</div><p class="hint">必要スキルとLvを維持し、ボタンに記載した条件を変更して検索します。</p></div>`;
  }
  function renderResults() {
    if (!last) return;
    const rows = last.results, config = last.config;
    $('resultStatus').classList.toggle('stale', dirty); $('resultCount').textContent = rows.length;
    const contextText = `${config.characterName?config.characterName+' · ':''}${MONSTERS.find(m => m.id === last.monsterId)?.name || selectedMonster().name} / 物理肉質${config.context.physicalHz}・属性肉質${config.context.elementHz}`;
    $('resultStatus').textContent = dirty ? '条件が変わりました。表示中の候補は前回の条件です。再検索して更新してください。' : `${contextText} · R${config.rarity}以下 · 固定 ${(config.fixed||[]).filter(Boolean).length}部位・除外 ${(config.excluded||[]).length}シリーズ · ${config.sort === 'score' ? '火力期待値順' : '装備防御力順'}の上位${config.limit}件を探索済み（${(last.elapsed / 1000).toFixed(2)}秒）`;
    $('comparisonNotice').hidden=!config.comparisonNotice;$('comparisonNoticeText').textContent=config.comparisonNotice||'';
    if (!rows.length) { $('resultSummary').innerHTML = ''; $('results').innerHTML = emptyResults(config); $('loadMore').hidden = true; return; }
    const top = rows[0], scoreFmt=value=>config.scoreComparable===false?"—":fmt(value), affinityFmt=value=>config.scoreComparable===false?'—':fmt(value)+'%';
    $('resultSummary').innerHTML = `<div class="summary-strip"><div><span>先頭候補の火力期待値</span><strong>${scoreFmt(top.score)}</strong></div><div><span>物理 / 属性の内訳</span><strong><small>${scoreFmt(top.physical)} / ${scoreFmt(top.elemental)}</small></strong></div><div><span>装備防御力 / 会心率</span><strong><small>${top.defense} / ${affinityFmt(top.affinity)}</small></strong></div></div>`;
    $('results').innerHTML = rows.slice(0, visible).map((r, i) => {
      const skillTags = r.levels.map((lv, id) => ({ lv, s: D.skills[id] })).filter(x => x.lv).sort((a, b) => Number(new Map(config.required).has(b.s.id)) - Number(new Map(config.required).has(a.s.id)) || a.s.id - b.s.id);
      const tags = skillTags.map(({ s, lv }) => `<span class="build-skill ${config.required.some(x => x[0] === s.id) ? 'required' : ''} ${s.note && s.name === '融光活性' ? 'unsupported' : ''}">${esc(s.name)} Lv${lv}${s.name === '融光活性' ? '（火力未反映）' : ''}</span>`).join('');
      const active = skillTags.filter(x => x.s.effect && !x.s.effect.passive).map(({ s, lv }) => `<li>${esc(s.name)} Lv${lv}：${config.context.rates[s.id] || 0}%（${esc(s.effect.when)}）</li>`).join('');
      return `<article class="build-card"><div class="build-head"><span class="build-rank">候補<strong>${String(i + 1).padStart(2, '0')}</strong></span><div><span class="score-label">火力期待値</span><span class="score">${scoreFmt(r.score)}</span></div></div><div class="build-meta"><span>物理 ${scoreFmt(r.physical)}</span><span>属性 ${scoreFmt(r.elemental)}</span><span>会心 ${affinityFmt(r.affinity)}</span><span>装備防御力 ${r.defense}</span></div><div class="build-equipment">${r.items.map((item, slot) => { const a = D.armors.find(x => x.id === item.id); return `<div class="armor-piece"><span class="part-label">${parts[slot]}</span><span class="armor-name">${esc(a.name)}</span><span class="rarity">RARE ${item.rarity}</span></div>`; }).join('')}</div><div class="build-skills">${tags}</div><details class="build-details"><summary>シリーズ効果・計算条件</summary><div class="detail-content">${r.activeSets.length ? '<b>発動したシリーズ効果</b><ul>' + r.activeSets.map(s => `<li>${esc(s.name)}（${s.count}部位）</li>`).join('') + '</ul>' : '発動したシリーズ効果なし'}${active ? '<b>条件付きスキルの設定</b><ul>' + active + '</ul>' : ''}<p>物理MV ${config.context.physicalMotion}% / 属性MV ${config.context.elementMotion}% · 同時発動の相関は未反映。防御・快適性・追加攻撃スキルは、直接の火力指標に加算しません。</p><button class="save-build" data-save-build="${i}">この構成をマイセットに保存</button><button class="copy-build" data-copy="${i}">この構成をコピー</button></div></details></article>`;
    }).join('');
    $('loadMore').hidden = rows.length <= visible; $('loadMore').textContent = `続きを表示（${Math.min(visible, rows.length)} / ${rows.length}件）`;
  }
  function toggleStar(id) { if(favorites.has(id)){favorites.delete(id);pinnedFavorites.delete(id);}else favorites.add(id); refreshSkillViews(); persist(); }

  function setResultsCollapsed(collapsed){$('resultsBody').hidden=collapsed;$('toggleResults').textContent=collapsed?'検索結果を開く':'検索結果を閉じる';$('toggleResults').setAttribute('aria-expanded',String(!collapsed));}
  function captureState(){return{required:[...required],excluded:[...excluded],rates:{...rates},fixed:[...document.querySelectorAll('[data-fixed]')].map(el=>el.value),inputs:Object.fromEntries(inputIds.map(id=>[id,$(id).value])),variant:$('variant').checked};}
  function setControl(id,value){const el=$(id);if(!el||value===undefined)return;if(el.tagName==='SELECT'&&![...el.options].some(o=>o.value===String(value)))return;el.value=String(value);}
  function applyState(state){
    stopSearch(false);const inputs=state.inputs||{};
    skillUndo=null; skillNotice('');
    required.clear();for(const entry of state.required||[])if(Array.isArray(entry)&&D.skills[entry[0]]&&Number.isInteger(entry[1])&&entry[1]>=1&&entry[1]<=D.skills[entry[0]].max)required.set(entry[0],entry[1]);
    excluded.clear();for(const g of state.excluded||[])if(D.sets[g])excluded.add(g);
    for(const id of Object.keys(rates))rates[id]=Math.max(0,Math.min(100,Number(state.rates?.[id])||0));
    for(const id of ['armorRarity','weaponType','weaponRarity','resultLimit','resultSort'])setControl(id,inputs[id]);
    renderWeapons();setControl('weaponSelect',inputs.weaponSelect);applyWeapon();setControl('monster',inputs.monster);$('monsterPart').value='';renderMonsterParts();setControl('monsterPart',inputs.monsterPart);
    for(const id of inputIds)setControl(id,inputs[id]);
    if(typeof state.variant==='boolean')$('variant').checked=state.variant;
    renderRequired();renderMatches();renderSeries();renderFixed(false,state.fixed||[]);renderRates();stale();
  }
  function resetResults(message='キャラの条件で再検索してください。'){stopSearch(false);last=null;$('resultCount').textContent='0';$('resultSummary').innerHTML='';$('results').innerHTML='<div class="empty-selection">'+esc(message)+'</div>';$('resultStatus').textContent=message;$('resultStatus').classList.remove('stale');$('comparisonNotice').hidden=true;$('loadMore').hidden=true;setResultsCollapsed(false);}

  // Initialize controls before applying stored values and incoming meat-database context.
  $('armorRarity').innerHTML = $('weaponRarity').innerHTML = Array.from({ length: 14 }, (_, i) => option(i + 1, `RARE ${i + 1}`)).join('');
  $('armorRarity').value = '14'; $('weaponRarity').value = '9';
  $('weaponType').innerHTML = [...new Map(D.weapons.map(w => [w.type, w.typeName]))].map(([id, name]) => option(id, name)).join(''); $('weaponType').value = '2';
  $('monster').innerHTML = MONSTERS.map(m => option(m.id, m.name)).join('');
  $('skillCategory').innerHTML += Object.entries(D.categoryNames).map(([id, name]) => option(id, name)).join('');
  for (const id of ['armorRarity', 'weaponRarity', 'weaponType', 'resultLimit', 'resultSort', 'monster']) if (saved.inputs?.[id] && [...$(id).options].some(o => o.value === saved.inputs[id])) $(id).value = saved.inputs[id];
  const query = new URLSearchParams(location.search);
  if (MONSTERS.some(m => m.id === +query.get('monster'))) $('monster').value = query.get('monster');
  renderMonsterParts(query.get('state')); renderWeapons(false, query.has('element') ? +query.get('element') - 3 : 0);
  for (const id of inputIds.filter(id => !['armorRarity', 'weaponRarity', 'weaponType', 'weaponSelect', 'resultLimit', 'resultSort', 'monster'].includes(id))) {
    if (saved.inputs?.[id] !== undefined) { const el = $(id), old = el.value; el.value = saved.inputs[id]; if (!isValidControl(el) || el.value === '') el.value = old; }
  }
  if (typeof saved.variant === 'boolean') $('variant').checked = saved.variant;
  if (query.has('monster')) { if (['0', '1', '2'].includes(query.get('weapon'))) $('physicalType').value = query.get('weapon'); renderMonsterParts(query.get('state')); }
  renderRequired(); renderMatches(); renderRates(); renderSeries(); renderFixed(false); updateConstraintSummary();

  document.addEventListener('click', e => {
    const retry=e.target.closest('[data-relax-search]');
    if(retry){const mode=retry.dataset.relaxSearch;if(mode==='rarity'||mode==='all')$('armorRarity').value='14';if(mode==='excluded'||mode==='all')excluded.clear();renderSeries();renderFixed();if(mode==='fixed'||mode==='all')for(const el of document.querySelectorAll('[data-fixed]'))el.value='';stale();runSearch();}
    const add = e.target.closest('[data-add]'), star = e.target.closest('[data-star]'), pin=e.target.closest('[data-pin]'), remove = e.target.closest('[data-remove]'), bulk = e.target.closest('[data-rates]'), copy = e.target.closest('[data-copy]'), saveBuild=e.target.closest('[data-save-build]');
    if (add) toggleSkill(+add.dataset.add);
    if (star) toggleStar(+star.dataset.star);
    if (pin) { const id=+pin.dataset.pin; if(favorites.has(id)){pinnedFavorites.has(id)?pinnedFavorites.delete(id):pinnedFavorites.add(id);refreshSkillViews();persist();} }
    if (remove) { const id=+remove.dataset.remove; if(required.has(id))changeSkills(()=>required.delete(id),`${D.skills[id].name}を解除しました。`); }
    if (bulk) { for (const id of Object.keys(rates)) rates[id] = +bulk.dataset.rates; renderRates(); stale(); }
    if (copy && last) {
      const r = last.results[+copy.dataset.copy], scoreFmt=value=>last.config.scoreComparable===false?'未設定':fmt(value), text = r.items.map((a, i) => `${parts[i]}：${D.armors.find(x => x.id === a.id).name} R${a.rarity}`).join('\n') + '\n' + r.levels.map((lv, id) => lv ? `${D.skills[id].name} Lv${lv}` : '').filter(Boolean).join(' / ') + `\n火力期待値 ${scoreFmt(r.score)}（比較用指標）`;
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast('構成をコピーしました')).catch(() => toast('このブラウザではコピーを利用できません。'));
      else toast('このブラウザではコピーを利用できません。');
    }
    if(saveBuild&&last)document.dispatchEvent(new CustomEvent('mho:savebuild',{detail:{config:last.config,items:last.results[+saveBuild.dataset.saveBuild].items}}));
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.level !== undefined) { const id=+el.dataset.level, level=+el.value; if(required.get(id)!==level)changeSkills(()=>required.set(id,level),`${D.skills[id].name}をLv${level}に変更しました。`); }
    if (el.dataset.favorite !== undefined) { const id = +el.dataset.favorite; if(el.checked)favorites.add(id);else{favorites.delete(id);pinnedFavorites.delete(id);} refreshSkillViews(); persist(); }
    if (el.dataset.exclude !== undefined) { const g = +el.dataset.exclude; el.checked ? excluded.add(g) : excluded.delete(g); renderSeries(); renderFixed(); stale(); }
    if (el.dataset.fixed !== undefined) stale();
  });
  $('skillSearch').oninput = renderMatches; $('skillSearch').onsearch = renderMatches; $('skillCategory').onchange = renderMatches;
  function clearSkillQuery(){ $('skillSearch').value=''; renderMatches(); $('skillSearch').focus({preventScroll:true}); }
  $('clearSkillSearch').onclick=clearSkillQuery;
  $('skillSearch').onkeydown=e=>{if(e.key==='Escape'&&!e.isComposing&&$('skillSearch').value){e.preventDefault();e.stopPropagation();clearSkillQuery();}};
  $('showCatalog').onclick = () => { showCatalog = !showCatalog; $('showCatalog').textContent = showCatalog ? '一覧を閉じる' : 'すべてのスキルを見る'; $('showCatalog').setAttribute('aria-expanded', showCatalog); renderMatches(); };
  $('clearRequired').onclick = () => { if(required.size)changeSkills(()=>required.clear(),'選択中のスキルをすべて解除しました。'); };
  $('undoSkills').onclick = () => { if(!skillUndo)return;const previous=skillUndo;skillUndo=null;required.clear();for(const [id,level]of previous)required.set(id,level);skillNotice('直前のスキル操作を元に戻しました。');refreshSkillViews();stale(); };
  $('manageFavorites').onclick = () => { $('favoriteSearch').value = ''; renderFavoriteChoices(); $('favoritesDialog').showModal(); };
  $('favoriteSearch').oninput = renderFavoriteChoices;
  $('closeFavorites').onclick = $('doneFavorites').onclick = () => $('favoritesDialog').close();
  $('seriesSearch').oninput = renderSeries;
  $('toggleContext').onclick = () => { const open = $('contextBody').hidden; $('contextBody').hidden = !open; $('toggleContext').setAttribute('aria-expanded', open); $('toggleContext').textContent = open ? '折りたたむ' : '条件を編集'; };
  for (const id of inputIds) $(id).addEventListener('change', () => {
    if (id === 'armorRarity') renderFixed();
    if (id === 'weaponType' || id === 'weaponRarity') renderWeapons();
    if (id === 'weaponSelect') applyWeapon();
    if (id === 'monster') { $('monsterPart').value = ''; renderMonsterParts(); }
    if (['monsterPart', 'elementType', 'physicalType'].includes(id)) applyHitzones();
    stale(id);
    if (id === 'resultSort' && last) runSearch();
  });
  document.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.rate !== undefined) { if (isValidControl(el)) rates[+el.dataset.rate] = +el.value; updateRateSummary(); stale(); }
    else if (el.type === 'number' && inputIds.includes(el.id)) stale(el.id);
  });
  $('variant').onchange = stale;
  $('runSearch').onclick = runSearch; $('cancelSearch').onclick = () => stopSearch();
  $('loadMore').onclick = () => { visible += 3; renderResults(); };
  $('toggleResults').onclick=()=>setResultsCollapsed(!$('resultsBody').hidden);
  $('closeResultsAndEdit').onclick=()=>{setResultsCollapsed(true);$('skillsTitle').scrollIntoView?.({behavior:'smooth',block:'start'});};
  window.MHOSim={capture:captureState,apply:applyState,context,engine,resetResults,toast,search:runSearch,setValues(values){for(const [id,value] of Object.entries(values))setControl(id,value);if(Object.hasOwn(values,'elementType'))applyHitzones();stale();},loadWeaponData:applyWeapon};
  apiReady=true;
  window.addEventListener('beforeunload', () => { releaseWorker(); persist(); });
})();
