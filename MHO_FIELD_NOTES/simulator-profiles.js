(() => {
  'use strict';
  const $=id=>document.getElementById(id),api=window.MHOSim,lib=MHOCharacterLibrary.create({getItem(key){try{return localStorage.getItem(key);}catch{return null;}},setItem(key,value){localStorage.setItem(key,value);}}),D=SIM_DATA;
  const clone=MHOCharacterLibrary.clone,fields=MHOCharacterLibrary.fields;
  function notify(text){api.toast(lib.error||text);}
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const option=(value,label)=>`<option value="${esc(value)}">${esc(label)}</option>`;
  const names=['頭','胴','腕','腰','脚'],elements=['火','水','雷','氷','龍'];
  const initial=api.capture();let applying=false,editorCharacter=null,ocrCharacter=null,ocrBlob=null,ocrPreviewUrl=null,ocrSerial=0;
  function active(){return lib.state.characters.find(c=>c.id===lib.state.active);}
  function profile(){return lib.profile();}
  function save(){lib.save();if(lib.error)notify(lib.error);}
  function lock(fn){applying=true;try{return fn();}finally{applying=false;}}
  function useStats(p=profile()){return p.registered&&p.useStats!==false;}
  function rawNumber(id){const v=$(id).value;return v!==''&&Number.isFinite(+v)?+v:null;}
  function collectMainStats(p){
    if(!useStats(p))return;
    for(const key of ['physical','affinity','physicalCritBonus','elementCritBonus']){const value=rawNumber(key);if(value===null)delete p.stats[key];else p.stats[key]=value;}
    const e=+$('elementType').value;
    if(e>=0)for(const [id,key]of[['elemental','elementAttack'+e],['elementBonus','elementBonus'+e]]){const value=rawNumber(id);if(value===null)delete p.stats[key];else p.stats[key]=value;}
  }
  function applyStoredStats(p=profile()){
    if(!useStats(p))return;
    const e=+$('elementType').value,values={};
    for(const key of ['physical','affinity','physicalCritBonus','elementCritBonus'])values[key]=p.stats[key]??'';
    values.elemental=e<0?0:p.stats['elementAttack'+e]??'';values.elementBonus=e<0?0:p.stats['elementBonus'+e]??'';
    api.setValues(values);
    $('weaponNote').textContent='登録した自キャラの表示値を使用中。武器や装備を変更したら、ステータス画像を再登録してください。';
  }
  function updateSummary(){
    const c=active(),p=profile(),e=+$('elementType').value;
    $('activeCharacterName').textContent=c.name;$('useCharacterStats').checked=useStats(p);$('useCharacterStats').disabled=!p.registered;
    const base=useStats(p)?'自キャラ':'武器の収録値';
    const text=id=>$(id).value===''?'未登録':$(id).value;
    $('characterStatusSummary').textContent=`${base} · 物理 ${text('physical')} / ${e<0?'無属性':elements[e]+' '+text('elemental')} / 会心 ${text('affinity')}%`;
    const note=$('characterBasisNote');note.classList.remove('profile-attention');
    if(useStats(p)&&p.mode==='display'&&(!p.adjustment?.confirmed||p.adjustment.element!==e||p.adjustment.weaponType!==$('weaponType').value)){note.textContent='スキル条件の検索はそのまま利用できます。防具補正が未設定の間は装備防御力順で表示します。火力順の比較を使う場合は「ステータスを編集」から補正を設定できます。';note.classList.add('profile-attention');}
    else note.textContent=useStats(p)?p.mode==='display'?'表示値から登録済みの防具スキル補正を差し引き、候補防具の効果を加算します。':'防具スキル補正前の基準値に、候補防具の効果を加算します。':'自キャラの画像を貼り付けるか、「ステータスを編集」で数値を登録できます。';
  }
  function renderCharacters(){
    $('characterButtons').innerHTML=lib.state.characters.filter(c=>c.visible).map(c=>`<button class="character-button" data-character="${esc(c.id)}" aria-pressed="${c.id===lib.state.active}">${esc(c.name)}</button>`).join('')||'<p class="hint">表示するキャラを「表示ON/OFF」で選んでください。</p>';
    $('characterButtons').hidden=!lib.state.showCharacters;$('toggleCharacters').setAttribute('aria-expanded',String(lib.state.showCharacters));$('toggleCharacters').textContent=lib.state.showCharacters?'一覧を閉じる':'一覧を表示';updateSummary();
  }
  function renderCharacterChoices(){
    $('characterChoices').innerHTML=lib.state.characters.map(c=>`<label><input type="checkbox" data-character-visible="${esc(c.id)}" ${c.visible?'checked':''}>${esc(c.name)}</label>`).join('');
  }
  function renderSets(){
    const sets=lib.state.sets.filter(s=>s.characterId===lib.state.active);$('mySetCount').textContent=sets.length;
    $('mySetsList').innerHTML=sets.map(s=>{const skills=(s.query.required||[]).filter(r=>D.skills[r[0]]).map(([id,lv])=>D.skills[id].name+' Lv'+lv).join(' / ');return `<article class="myset-card"><input class="myset-name" data-rename-set="${esc(s.id)}" value="${esc(s.name)}" maxlength="80" aria-label="マイセット名"><p>${esc(skills||'必要スキル未指定')}<br>${s.items?'保存した防具5部位あり':'検索条件の保存'} · ${esc(new Date(s.updated).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}))}</p><div class="profile-actions"><button class="primary" data-load-set="${esc(s.id)}">読み込む</button><button data-overwrite-set="${esc(s.id)}">今の条件で上書き</button><button data-delete-set="${esc(s.id)}">削除</button></div></article>`;}).join('')||'<p class="hint">このキャラのマイセットはまだありません。検索条件、または検索結果の防具構成を保存できます。</p>';
  }
  function switchCharacter(id){
    if(!lib.state.characters.some(c=>c.id===id)||id===lib.state.active)return;
    collectMainStats(profile());profile().query=api.capture();lib.state.active=id;
    lock(()=>{const p=profile();if(!p.query){const next=clone(initial);next.required=[];next.excluded=[];next.fixed=[];next.rates={};next.inputs.armorRarity=$('armorRarity').value;next.inputs.weaponType=active().weaponType;for(const key of ['weaponSelect','physical','elementType','elemental','affinity','physicalType','physicalHz','elementHz'])delete next.inputs[key];next.inputs.physicalCritBonus='0';next.inputs.elementCritBonus='0';next.inputs.elementBonus='0';next.inputs.physicalBonus='0';next.inputs.specialization='1';api.apply(next);p.query=api.capture();}else api.apply(p.query);applyStoredStats();profile().query=api.capture();api.resetResults(active().name+'の条件で再検索してください。');});
    renderCharacters();renderSets();save();
  }
  function saveSet(query,items=null,characterId=lib.state.active){
    const c=lib.state.characters.find(c=>c.id===characterId),name=$('mySetName').value.trim()||c.name+'のマイセット '+(lib.state.sets.filter(s=>s.characterId===characterId).length+1);
    try{lib.addSet(name,query,items,characterId);$('mySetName').value='';renderSets();$('mySetsDetails').open=true;notify(c.name+'のマイセットに保存しました');}catch(e){notify(e.message);}
  }
  function loadSet(id){
    const s=lib.state.sets.find(s=>s.id===id);if(!s)return;
    if(s.characterId!==lib.state.active)switchCharacter(s.characterId);
    lock(()=>{const query=clone(s.query);if(s.items)query.fixed=s.items.map(a=>a.id);api.apply(query);applyStoredStats();profile().query=api.capture();api.resetResults('「'+s.name+'」を読み込みました。再検索してください。');});updateSummary();save();notify('マイセットを読み込みました');
  }
  function fieldInput(f,value,prefix){return `<label>${esc(f.label)}${f.percent?'（%）':''}<input id="${prefix+f.key}" data-status-key="${f.key}" type="number" min="${f.min}" max="${f.max}" step="${f.step}" value="${value===undefined?'':value}"></label>`;}
  function renderReference(p){
    $('referenceArmors').innerHTML=names.map((name,slot)=>{const old=p.reference?.[slot]||{};return `<div class="reference-armor"><span>${name}</span><select data-reference="${slot}" aria-label="撮影時の${name}防具">${option('','指定しない')}${D.armors.filter(a=>a.slot===slot&&a.defense.some(r=>r[1]!==null)).map(a=>option(a.id,a.name)).join('')}</select><select data-reference-rarity="${slot}" aria-label="撮影時の${name}防具のレア度">${Array.from({length:14},(_,i)=>option(i+1,'R'+(i+1))).join('')}</select></div>`;}).join('');
    document.querySelectorAll('[data-reference]').forEach((el,i)=>{el.value=p.reference?.[i]?.id||'';document.querySelector(`[data-reference-rarity="${i}"]`).value=p.reference?.[i]?.rarity||$('armorRarity').value;});
  }
  function referenceSetItems(set){
    const fixed=set.query?.fixed||[],raw=Array.isArray(set.items)&&set.items.length===5?set.items:fixed.length===5&&fixed.every(Boolean)?fixed.map(id=>({id,rarity:set.query?.inputs?.armorRarity})):null;
    if(!raw)return{error:'防具5部位が未保存'};
    const ids=raw.map(item=>item.id),items=[];
    for(let slot=0;slot<5;slot++){
      const rarity=Number(raw[slot].rarity??set.query?.inputs?.armorRarity);
      if(!Number.isInteger(rarity)||rarity<1||rarity>14)return{error:'レア度情報を確認'};
      const item=api.engine.candidates({rarity,fixed:ids})[slot].find(item=>item.id===ids[slot]);
      if(!item)return{error:names[slot]+'防具の情報を確認'};
      items.push({id:item.id,rarity:item.rarity});
    }
    return{items};
  }
  function renderReferenceSets(p){
    const sets=lib.state.sets.filter(set=>set.characterId===editorCharacter).map(set=>({set,...referenceSetItems(set)}));
    $('referenceMySet').innerHTML=option('','マイセットを選択')+sets.map(({set,error})=>`<option value="${esc(set.id)}" ${error?'disabled':''}>${esc(set.name+(error?'（'+error+'）':''))}</option>`).join('');
    $('referenceMySet').disabled=!sets.some(set=>set.items);
    const saved=sets.find(({set,items})=>set.id===p.referenceSetId&&items&&items.every((item,slot)=>item.id===p.reference?.[slot]?.id&&item.rarity===p.reference?.[slot]?.rarity));
    $('referenceMySet').value=saved?.set.id||'';
    $('referenceMySetHint').textContent=sets.some(set=>set.items)?'選ぶと防具5部位とレア度を反映し、現在の武器種・属性に対する常時補正を計算します。':'このキャラの防具5部位を保存したマイセットがありません。検索結果の「この構成をマイセットに保存」から登録できます。';
  }
  function selectReferenceSet(){
    const set=lib.state.sets.find(set=>set.id===$('referenceMySet').value&&set.characterId===editorCharacter);if(!set)return;
    const result=referenceSetItems(set);
    if(!result.items){$('statusEditorMessage').textContent=result.error+'のため、このマイセットから補正を計算できません。';return;}
    for(const [slot,item]of result.items.entries()){document.querySelector(`[data-reference="${slot}"]`).value=item.id;document.querySelector(`[data-reference-rarity="${slot}"]`).value=item.rarity;}
    if(calculateReference())$('statusEditorMessage').textContent='「'+set.name+'」の5部位で常時補正を計算しました。撮影時に発動していた条件付き補正があれば追加してください。';
  }
  function fillAdjustment(p){
    const e=+$('statusActiveElement').value,a=p.adjustment?.element===e&&p.adjustment.weaponType===$('weaponType').value?p.adjustment:{};
    for(const [id,key]of[['includedAffinity','affinity'],['includedElemental','elemental'],['includedElementBonus','elementBonus'],['includedElementCrit','elementCritBonus']])$(id).value=a[key]||0;
    $('statusAdjustmentConfirmed').checked=a.confirmed===true;
  }
  function openStatusEditor(){
    editorCharacter=lib.state.active;const p=profile();$('statusCharacterName').textContent=active().name;
    $('statusValueMode').value=p.mode||'base';$('statusActiveElement').value=$('elementType').value;
    const values={...p.stats};if(!p.registered){for(const key of ['physical','affinity','physicalCritBonus','elementCritBonus'])values[key]=rawNumber(key);const e=+$('elementType').value;if(e>=0){values['elementAttack'+e]=rawNumber('elemental');values['elementBonus'+e]=rawNumber('elementBonus');}}
    $('characterStatusFields').innerHTML=fields.map(f=>fieldInput(f,values[f.key]??undefined,'status-')).join('');fillAdjustment(p);renderReference(p);renderReferenceSets(p);
    $('statusEditorMessage').textContent='';$('statusAdjustmentDetails').hidden=$('statusValueMode').value!=='display';$('statusAdjustmentDetails').open=$('statusValueMode').value==='display';$('characterStatusDialog').showModal();
  }
  function validateEditor(){const invalid=[...$('characterStatusDialog').querySelectorAll('input[type=number]')].find(el=>!el.checkValidity());if(invalid){invalid.closest('details')?.setAttribute('open','');invalid.reportValidity();invalid.focus();return false;}return true;}
  function saveStatusEditor(){
    if(!validateEditor())return;const p=lib.profile(editorCharacter);
    p.stats=MHOCharacterLibrary.validStats(Object.fromEntries(fields.map(f=>[f.key,$('status-'+f.key).value])));p.mode=$('statusValueMode').value;p.registered=true;p.useStats=true;
    p.adjustment={element:+$('statusActiveElement').value,weaponType:$('weaponType').value,affinity:+$('includedAffinity').value,elemental:+$('includedElemental').value,elementBonus:+$('includedElementBonus').value,elementCritBonus:+$('includedElementCrit').value,confirmed:$('statusAdjustmentConfirmed').checked};
    p.reference=[...document.querySelectorAll('[data-reference]')].map((el,i)=>({id:el.value,rarity:+document.querySelector(`[data-reference-rarity="${i}"]`).value}));
    p.referenceSetId=$('referenceMySet').value||null;
    lock(()=>{api.setValues({elementType:$('statusActiveElement').value});applyStoredStats(p);p.query=api.capture();});save();updateSummary();$('characterStatusDialog').close();notify('キャラのステータスを保存しました');
  }
  function calculateReference(){
    const items=[];for(let slot=0;slot<5;slot++){const id=document.querySelector(`[data-reference="${slot}"]`).value,rarity=+document.querySelector(`[data-reference-rarity="${slot}"]`).value;if(!id){$('statusEditorMessage').textContent='撮影時の防具を5部位とも指定してください。';return false;}const item=api.engine.candidates({rarity,fixed:Array.from({length:5},(_,i)=>i===slot?id:'')})[slot].find(a=>a.id===id);if(!item){$('statusEditorMessage').textContent=names[slot]+'防具のレア度を確認してください。';return false;}items.push(item);}
    const levels=api.engine.aggregate(items).levels,c={...api.context(),element:+$('statusActiveElement').value,rates:{},stacks:0};const totals=api.engine.model(c).evaluate(levels).totals;
    $('includedAffinity').value=totals[2];$('includedElemental').value=totals[3];$('includedElementBonus').value=totals[1];$('includedElementCrit').value=totals[4];$('statusAdjustmentConfirmed').checked=true;
    $('statusEditorMessage').textContent='常時効果を計算しました。撮影時に発動していた条件付き補正があれば追加してください。';
    return true;
  }
  function prepareSearch(config){
    const p=profile(),e=config.context.element,adjusted=useStats(p)&&p.mode==='display';
    const ready=p.adjustment?.confirmed&&p.adjustment.element===e&&p.adjustment.weaponType===config.context.weaponType;
    if(adjusted){
      const a=p.adjustment||{},offsets=[['elemental',a.elemental],['elementBonus',a.elementBonus],['elementCritBonus',a.elementCritBonus]];
      const valid=ready&&offsets.every(([key,offset])=>Number.isFinite(offset)&&offset>=0&&offset<=config.context[key])&&Number.isFinite(a.affinity)&&a.affinity>=0;
      if(valid){for(const [key,offset]of offsets)config.context[key]-=offset;config.context.affinity-=a.affinity;}
      else{
        config.context.ignoreSkillBonuses=true;config.scoreComparable=false;config.sort='defense';
        config.comparisonNotice=(ready?'登録済みの防具補正に確認が必要なため':'表示値に含まれる防具補正が未設定のため')+'、スキル条件を満たす構成を装備防御力順で表示しています。火力比較は未計算です。';
      }
    }
    config.characterId=lib.state.active;config.characterName=active().name;config.queryState=api.capture();return config;
  }
  function renderOcrFields(found){
    const map=new Map(found.map(f=>[f.key,f]));$('ocrStatusFields').innerHTML=fields.map(f=>{const hit=map.get(f.key);return `<div class="ocr-field ${hit&&hit.confidence<75?'review':''}"><input type="checkbox" data-ocr-check="${f.key}" aria-label="${esc(f.label)}を反映" ${hit?'checked':''}><label for="ocr-${f.key}">${esc(f.label)}<small>${hit?(hit.confidence<75?'読み取りを要確認':'認識値を確認'):'未読取・手入力可'}</small></label><input id="ocr-${f.key}" type="number" min="${f.min}" max="${f.max}" step="${f.step}" value="${hit?hit.value:''}" aria-label="読み取った${esc(f.label)}"></div>`;}).join('');
  }
  async function readImage(blob,retry=false){
    if(!retry){if($('statusOcrDialog').open){ocrSerial++;await MHOStatusOCR.cancel();}for(const dialog of document.querySelectorAll('dialog[open]'))if(dialog.id!=='statusOcrDialog')dialog.close();ocrBlob=blob;ocrCharacter=lib.state.active;$('ocrDestination').textContent='保存先：'+active().name;$('ocrActiveElement').value=$('elementType').value;$('ocrFullImage').checked=false;if(ocrPreviewUrl)URL.revokeObjectURL(ocrPreviewUrl);ocrPreviewUrl=URL.createObjectURL(blob);$('statusOcrPreview').src=ocrPreviewUrl;renderOcrFields([]);if(!$('statusOcrDialog').open)$('statusOcrDialog').showModal();}
    const serial=++ocrSerial;$('applyStatusOcr').disabled=true;$('retryStatusOcr').disabled=true;$('cancelStatusOcr').disabled=false;$('ocrProgress').textContent='端末内のOCRを準備しています…';$('ocrRawText').textContent='';
    let timer;try{
      const task=(async()=>{const prepared=await MHOStatusOCR.prepare(ocrBlob,$('ocrFullImage').checked);const data=await MHOStatusOCR.recognize(prepared.image,m=>{if(serial===ocrSerial)$('ocrProgress').textContent=m.status==='recognizing text'?'文字を読み取り中… '+Math.round(m.progress*100)+'%':'端末内のOCRを準備しています…';});return MHOStatusParser.parseLines(data,prepared.width);})();
      const parsed=await Promise.race([task,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('読取がタイムアウトしました。ステータス部分だけの画像で再試行してください。')),90000);})]);if(serial!==ocrSerial)return;
      renderOcrFields(parsed.fields);$('ocrRawText').textContent=parsed.text;$('ocrProgress').textContent=parsed.recognized+'項目を読み取りました。数値と保存先キャラを確認してください。';
      const elem=parsed.fields.find(f=>/^elementAttack\d$/.test(f.key)&&f.value>0);if(elem)$('ocrActiveElement').value=elem.key.at(-1);
    }catch(error){if(serial!==ocrSerial)return;$('ocrProgress').textContent=error.message||'読み取れませんでした。数値は手入力できます。';await MHOStatusOCR.cancel();}
    finally{clearTimeout(timer);if(serial===ocrSerial){$('retryStatusOcr').disabled=false;$('cancelStatusOcr').disabled=true;$('applyStatusOcr').disabled=false;}}
  }
  function closeOcr(){ocrSerial++;MHOStatusOCR.cancel();$('statusOcrDialog').close();ocrBlob=null;if(ocrPreviewUrl)URL.revokeObjectURL(ocrPreviewUrl);ocrPreviewUrl=null;$('statusOcrPreview').removeAttribute('src');}
  function applyOcr(){
    const selected=[...document.querySelectorAll('[data-ocr-check]:checked')];if(!selected.length){$('ocrProgress').textContent='反映する項目にチェックしてください。';return;}
    const values={};for(const el of selected){const field=$('ocr-'+el.dataset.ocrCheck);if(field.value===''||!field.checkValidity()){field.reportValidity();field.focus();return;}values[el.dataset.ocrCheck]=+field.value;}
    const p=lib.profile(ocrCharacter);p.stats={...p.stats,...MHOCharacterLibrary.validStats(values)};p.mode='display';p.registered=true;p.useStats=true;p.adjustment={confirmed:false};
    lock(()=>{api.setValues({elementType:$('ocrActiveElement').value});applyStoredStats(p);p.query=api.capture();});save();closeOcr();renderCharacters();notify('確認したステータスを保存して反映しました');
  }
  async function clipboardImage(){
    if(!navigator.clipboard?.read){$('pasteZone').focus();notify('貼り付け欄を選んでCtrl＋Vを押してください。');return;}
    try{const items=await navigator.clipboard.read();for(const item of items){const type=item.types.find(t=>t.startsWith('image/'));if(type){await readImage(await item.getType(type));return;}}notify('クリップボードに画像がありません。');}catch{$('pasteZone').focus();notify('貼り付け欄でCtrl＋V、または画像ファイルを選んでください。');}
  }

  // Migrate the existing simulator condition into the first character without changing it.
  const p=profile();if(!p.query)p.query=clone(initial);else lock(()=>api.apply(p.query));lock(()=>applyStoredStats());api.prepareSearch=prepareSearch;renderCharacters();renderSets();save();
  document.addEventListener('mho:statechange',e=>{if(applying)return;const p=profile();const changed=e.detail?.changed;
    if(useStats(p)&&['weaponType','weaponRarity','weaponSelect','elementType'].includes(changed))lock(()=>applyStoredStats(p));else collectMainStats(p);
    p.query=api.capture();save();updateSummary();
  });
  document.addEventListener('mho:savebuild',e=>{saveSet(e.detail.config.queryState||api.capture(),e.detail.items,e.detail.config.characterId||lib.state.active);});
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-edit-character-status]')){openStatusEditor();$('statusAdjustmentDetails').open=$('statusValueMode').value==='display';}
    const character=e.target.closest('[data-character]'),close=e.target.closest('[data-close-dialog]'),load=e.target.closest('[data-load-set]'),overwrite=e.target.closest('[data-overwrite-set]'),remove=e.target.closest('[data-delete-set]');
    if(character)switchCharacter(character.dataset.character);if(close)$(close.dataset.closeDialog).close();if(load)loadSet(load.dataset.loadSet);
    if(overwrite){lib.updateSet(overwrite.dataset.overwriteSet,api.capture(),null);renderSets();notify('現在の条件で上書きしました');}
    if(remove){lib.removeSet(remove.dataset.deleteSet);renderSets();$('undoSetDelete').hidden=false;}
  });
  document.addEventListener('change',e=>{const el=e.target;if(el.dataset.characterVisible){lib.state.characters.find(c=>c.id===el.dataset.characterVisible).visible=el.checked;renderCharacters();save();}if(el.dataset.renameSet){if(!lib.renameSet(el.dataset.renameSet,el.value))renderSets();}if(el.dataset.reference!==undefined||el.dataset.referenceRarity!==undefined){$('referenceMySet').value='';$('statusAdjustmentConfirmed').checked=false;$('statusEditorMessage').textContent='防具構成を変更しました。「この防具の常時補正を計算」で補正を更新できます。';}});
  $('toggleCharacters').onclick=()=>{lib.state.showCharacters=!lib.state.showCharacters;renderCharacters();save();};
  $('manageCharacters').onclick=()=>{renderCharacterChoices();$('charactersDialog').showModal();};
  $('showAllCharacters').onclick=()=>{for(const c of lib.state.characters)c.visible=true;renderCharacterChoices();renderCharacters();save();};
  $('hideAllCharacters').onclick=()=>{for(const c of lib.state.characters)c.visible=false;renderCharacterChoices();renderCharacters();save();};
  $('addCustomCharacter').onclick=()=>{const name=$('newCharacterName').value.trim();if(!name)return;if(lib.state.characters.length>=48){notify('追加できるキャラは32人までです。');return;}const id='custom-'+(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36));lib.state.characters.push({id,name:name.slice(0,32),weaponType:'2',visible:true});$('newCharacterName').value='';renderCharacterChoices();renderCharacters();save();};
  $('useCharacterStats').onchange=()=>{profile().useStats=$('useCharacterStats').checked;lock(()=>{if(useStats())applyStoredStats();else{api.loadWeaponData();api.setValues({physicalCritBonus:0,elementCritBonus:0,elementBonus:0});}profile().query=api.capture();});save();updateSummary();api.resetResults('ステータス条件を切り替えました。再検索してください。');};
  $('saveCurrentSet').onclick=()=>saveSet(api.capture());$('undoSetDelete').onclick=()=>{lib.undoRemove();$('undoSetDelete').hidden=true;renderSets();};
  $('editCharacterStatus').onclick=openStatusEditor;$('saveCharacterStatus').onclick=saveStatusEditor;$('calculateReferenceBonuses').onclick=calculateReference;
  $('statusValueMode').onchange=()=>{$('statusAdjustmentDetails').hidden=$('statusValueMode').value!=='display';};
  $('statusActiveElement').onchange=()=>{fillAdjustment(lib.profile(editorCharacter));if($('referenceMySet').value)calculateReference();};
  $('referenceMySet').onchange=selectReferenceSet;
  $('pasteStatusButton').onclick=clipboardImage;$('statusImageFile').onchange=e=>{if(e.target.files[0])readImage(e.target.files[0]);e.target.value='';};
  $('pasteZone').onclick=e=>{if(!e.target.closest('label'))$('pasteZone').focus();};$('pasteZone').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('statusImageFile').click();}};
  document.addEventListener('paste',e=>{const image=[...(e.clipboardData?.items||[])].find(item=>item.type.startsWith('image/'));if(image){e.preventDefault();const blob=image.getAsFile();if(blob)readImage(blob);}});
  $('pasteZone').ondragover=e=>{e.preventDefault();$('pasteZone').classList.add('drag-over');};$('pasteZone').ondragleave=()=>$('pasteZone').classList.remove('drag-over');$('pasteZone').ondrop=e=>{e.preventDefault();$('pasteZone').classList.remove('drag-over');const file=[...e.dataTransfer.files].find(f=>f.type.startsWith('image/'));if(file)readImage(file);};
  $('closeStatusOcr').onclick=closeOcr;$('statusOcrDialog').addEventListener('cancel',e=>{e.preventDefault();closeOcr();});$('retryStatusOcr').onclick=()=>{if(ocrBlob)readImage(ocrBlob,true);};
  $('cancelStatusOcr').onclick=()=>{ocrSerial++;MHOStatusOCR.cancel();$('ocrProgress').textContent='読取を中止しました。再試行または手入力できます。';$('retryStatusOcr').disabled=false;$('cancelStatusOcr').disabled=true;$('applyStatusOcr').disabled=false;};$('applyStatusOcr').onclick=applyOcr;
  $('exportCharacterData').onclick=()=>{const url=URL.createObjectURL(new Blob([lib.export()],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='MHO-キャラとマイセット.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  $('importCharacterData').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>4e6)throw Error('保存データは4MB以下にしてください。');const wasRegistered=profile().registered;const count=lib.mergeBackup(JSON.parse(await file.text()));if(!wasRegistered&&profile().registered)lock(()=>{if(profile().query)api.apply(profile().query);applyStoredStats();});renderCharacters();renderSets();notify(count+'件のマイセットを追加しました。登録済みのキャラ値は維持しています。');}catch(error){notify(error.message||'保存データを読み込めません。');}finally{e.target.value='';}};
  window.addEventListener('beforeunload',()=>{MHOStatusOCR.cancel();if(ocrPreviewUrl)URL.revokeObjectURL(ocrPreviewUrl);});
})();
