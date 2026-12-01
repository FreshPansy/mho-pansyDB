(() => {
  'use strict';
  const $=id=>document.getElementById(id),engine=createEsouEffectEngine(ESOU_DATA),storageKey='mho-esou-effects-v1',workbench=document.querySelector('.esou-workbench');
  const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),percent=value=>value.toFixed(2)+'%';
  let selected=[],undo=null;
  try{const saved=JSON.parse(localStorage.getItem(storageKey));if(saved?.version===1&&Array.isArray(saved.selected))selected=saved.selected.filter(id=>engine.get(id)).slice(0,10);}catch{}
  const groupName=option=>`コスト${option.cost}・${option.family==='elder'?'古龍':'通常'}・Lv${option.level}`;
  function save(){try{localStorage.setItem(storageKey,JSON.stringify({version:1,selected}));$('esouStorageNote').hidden=true;}catch{$('esouStorageNote').textContent='この画面では利用できますが、ブラウザに選択を保存できません。';$('esouStorageNote').hidden=false;}}
  function announce(message){$('esouActionStatus').textContent=message;$('esouActionStatus').hidden=!message;}
  function render(){
    const result=engine.analyze(selected),counts=new Map();for(const id of selected)counts.set(id,(counts.get(id)||0)+1);
    $('esouSelectedCount').textContent=result.count;$('esouElementTotal').textContent=percent(result.totals.element);$('esouCriticalTotal').textContent=percent(result.totals.critical);$('esouChargeTotal').textContent=percent(result.totals.charge);
    const status=$('esouSimStatus');status.dataset.state=result.status;
    status.textContent=result.status==='empty'?'表の数値をクリックして、10枠を選択してください。':result.status==='valid'?`組み合わせ可能：2枠×5枚、コスト ${result.cost} / 12。`:result.status==='pairing'?'5枚に組み合わせられません。同じコスト・通常／古龍・Lvの効果を2枠ずつそろえてください。':result.status==='over-budget'?`${result.count===10?'コスト超過':'この選択で5枚をそろえるとコスト超過'}：${result.minimumCost} / 12（${result.minimumCost-12}超過）。コア特典によるコスト減算はありません。`:`${result.count} / 10枠を選択中。5枚完成時の最小コスト ${result.minimumCost} / 12。`;
    $('esouUndo').disabled=!undo;$('esouClear').disabled=!selected.length;
    $('esouSelectedList').innerHTML=selected.map((id,index)=>{const option=engine.get(id);return `<li><span class="esou-selection-number">${index+1}</span><div><b>${esc(option.label)} ${percent(option.value)}</b><small>${groupName(option)}</small></div><button data-esou-remove="${index}" aria-label="${index+1}枠目の${esc(option.label)}を削除">✕</button></li>`;}).join('')||'<li class="esou-empty-selection">まだ選択していません。</li>';
    $('esouPairList').innerHTML=result.pairs.map((pair,index)=>`<article class="esou-pair"><b>絵装${index+1}</b><span>${groupName(pair)}</span><p>${pair.effects.map(option=>esc(option.label)+' '+percent(option.value)).join('<br>')}</p></article>`).join('')||'<p class="esou-empty-selection">同じコスト・種類・Lvの2枠がそろうと表示します。</p>';
    $('esouPending').hidden=!result.pending.length;$('esouPending').textContent=result.pending.length?'組になる効果が必要：'+result.pending.map(groupName).join(' ／ '):'';
    for(const button of document.querySelectorAll('[data-esou-option]')){
      const option=engine.get(button.dataset.esouOption),count=counts.get(option.id)||0,badge=button.querySelector('.esou-value-count');
      badge.textContent='×'+count;badge.hidden=!count;button.classList.toggle('has-selection',count>0);button.setAttribute('aria-disabled',String(selected.length===10));
      button.setAttribute('aria-label',`${groupName(option)}・${option.label} ${percent(option.value)}を追加${count?'（選択中'+count+'枠）':''}${selected.length===10?'。10枠選択済み':''}`);
      button.title=selected.length===10?'10枠選択済み。「選択を編集」で削除して変更できます。':'クリックで1枠追加（同じ値も複数選択できます）';
    }
    workbench.style.setProperty('--esou-summary-height',($('esouSimulator').getBoundingClientRect().height||180)+'px');
  }
  function change(next){undo=selected.slice();selected=next;announce('');render();save();}
  document.addEventListener('click',event=>{
    const add=event.target.closest('[data-esou-option]'),remove=event.target.closest('[data-esou-remove]');
    if(add&&engine.get(add.dataset.esouOption)){if(selected.length>=10){announce('選択は10枠までです。「選択を編集」または「元に戻す」で変更できます。');return;}change([...selected,add.dataset.esouOption]);}
    if(remove){const index=Number(remove.dataset.esouRemove);if(!Number.isInteger(index)||index<0||index>=selected.length)return;const focused=document.activeElement===remove;change(selected.filter((_,i)=>i!==index));if(focused)(document.querySelector(`[data-esou-remove="${Math.min(index,selected.length-1)}"]`)||$('esouSelectionDetails').querySelector('summary')).focus({preventScroll:true});}
  });
  $('esouUndo').onclick=()=>{if(!undo)return;const previous=undo;undo=null;selected=previous;announce('直前の操作を元に戻しました。');render();save();};
  $('esouClear').onclick=()=>{if(selected.length)change([]);};
  $('esouEditSelection').onclick=()=>{$('esouSelectionDetails').open=true;$('esouSelectionDetails').scrollIntoView({behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});$('esouSelectionDetails').querySelector('summary').focus({preventScroll:true});};
  render();
})();
