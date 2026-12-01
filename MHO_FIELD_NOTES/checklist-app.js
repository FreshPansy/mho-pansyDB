(()=>{
  'use strict';
  const C=MHOChecklist,D=CHECKLIST_DATA,KEY='mho-checklist-v1',$=id=>document.getElementById(id);
  const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let state=C.blank(),undo=null,catalogKey='',clockKey='',toastTimer;
  const clone=value=>JSON.parse(JSON.stringify(value));
  function load(){try{const raw=localStorage.getItem(KEY);state=C.normalize(raw?JSON.parse(raw):null,D);$('storageStatus').textContent='チェック・表示設定・メモは、このブラウザに自動保存されます。';$('storageStatus').classList.remove('error');}catch(e){$('storageStatus').textContent='保存データを読み込めませんでした。現在の操作はこのページ内で利用できます。';$('storageStatus').classList.add('error');}}
  function save(){try{localStorage.setItem(KEY,JSON.stringify(state));$('storageStatus').textContent='チェック・表示設定・メモは、このブラウザに自動保存されます。';$('storageStatus').classList.remove('error');}catch(e){$('storageStatus').textContent='ブラウザに保存できません。このページを閉じると今回の変更が失われます。';$('storageStatus').classList.add('error');}}
  function announce(message){$('status').textContent=message;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('status').textContent='',4500);}
  function change(fn,message){undo=clone(state);fn();save();render();if(message)announce(message);}
  function format(time,withYear=false){const date=new Date(time+9*3600000),day=['日','月','火','水','木','金','土'][date.getUTCDay()];return `${withYear?date.getUTCFullYear()+'/':''}${date.getUTCMonth()+1}/${date.getUTCDate()}（${day}）${String(date.getUTCHours()).padStart(2,'0')}:${String(date.getUTCMinutes()).padStart(2,'0')}`;}
  function sourceMarkup(item){return (item.sources||[]).map(id=>D.sources[id]).filter(Boolean).map(s=>`<a href="${escape(s.url)}" target="_blank" rel="noopener noreferrer">${escape(s.label)}</a>`).join('');}
  function buildCatalog(items){
    const key=items.map(item=>item.id+item.title).join('|');if(key===catalogKey)return;catalogKey=key;
    const openIds=new Set([...document.querySelectorAll('.task-details[open]')].map(node=>node.dataset.for));
    for(const scope of ['daily','weekly']){
      const groups=new Map();for(const item of items.filter(item=>item.scope===scope)){if(!groups.has(item.group))groups.set(item.group,[]);groups.get(item.group).push(item);}
      $(scope+'Items').innerHTML=[...groups].map(([group,tasks])=>`<div class="task-group"><h3>${escape(group)}</h3>${tasks.map(item=>`<article class="task" data-task="${item.id}"><label class="task-label"><input type="checkbox" data-check="${item.id}" id="check-${item.id}"><span class="task-title">${escape(item.title)}</span></label><p class="task-description">${escape(item.detail)}</p><div class="task-flags">${item.missable?'<span class="badge warning">見逃し注意</span>':''}${item.paid?'<span class="badge paid">課金関連・任意</span>':''}${item.habit?'<span class="badge">巡回記録</span>':''}${item.cycle==='friday'?'<span class="badge">金曜更新</span>':''}${item.window?'<span class="badge window-status"></span>':''}</div><div class="task-actions"><details class="task-details" data-for="${item.id}"${openIds.has(item.id)?' open':''}><summary>${state.notes[item.id]?'メモあり・詳細':'詳細・メモ'}</summary><label>メモ（周期が変わっても残ります）<textarea data-note="${item.id}" maxlength="500" rows="2" placeholder="残ったモンスター、買う物、交換期限など">${escape(state.notes[item.id]||'')}</textarea></label>${item.sources?.length?'<p class="task-sources">'+sourceMarkup(item)+'</p>':''}</details><button type="button" class="task-hide" data-hide="${item.id}" aria-label="${escape(item.title)}：この項目は今後表示しない">この項目は今後表示しない</button></div></article>`).join('')}</div>`).join('');
    }
    $('visibilityLists').innerHTML=['daily','weekly'].map(scope=>`<section><h3>${scope==='daily'?'デイリー':'ウィークリー'}</h3>${items.filter(item=>item.scope===scope).map(item=>`<div class="visibility-item"><label><input type="checkbox" data-visible="${item.id}"><span>${escape(item.title)}</span></label>${item.custom?`<button type="button" data-delete="${item.id}" aria-label="${escape(item.title)}を削除">削除</button>`:''}</div>`).join('')}</section>`).join('');
  }
  function render(){
    const now=Date.now(),items=C.all(D,state);buildCatalog(items);
    const daily=C.period('daily',now),weekly=C.period('weekly',now);
    $('dailyReset').textContent=format(daily.end);$('weeklyReset').textContent=format(weekly.end);
    $('dailyPeriod').textContent=`${format(daily.start,true)} からの記録`;
    $('weeklyPeriod').textContent=`${format(weekly.start,true)} からの記録 / 金曜更新の2項目は別周期`;
    for(const item of items){
      const row=document.querySelector(`[data-task="${item.id}"]`),done=C.checked(state,item,now),visible=C.enabled(state,item)&&(!state.settings.unfinished||!done)&&(!state.settings.missable||item.missable);
      row.hidden=!visible;row.classList.toggle('is-done',done);row.querySelector('[data-check]').checked=done;
      const flag=row.querySelector('.window-status'),window=C.windowStatus(item,now);if(flag&&window){flag.textContent=window.text;flag.classList.toggle('active',window.active);}
      row.querySelector('.task-flags').hidden=!row.querySelector('.badge');
      document.querySelector(`[data-visible="${item.id}"]`).checked=!state.hidden.includes(item.id);
    }
    for(const group of document.querySelectorAll('.task-group'))group.hidden=![...group.querySelectorAll('.task')].some(row=>!row.hidden);
    for(const scope of ['daily','weekly']){const progress=C.stats(state,items.filter(item=>item.scope===scope),now);$(scope+'Count').textContent=`${progress.done} / ${progress.total}`;$(scope+'Progress').max=progress.total||1;$(scope+'Progress').value=progress.done;$(scope+'Empty').hidden=[...$(scope+'Items').querySelectorAll('.task')].some(row=>!row.hidden);}
    $('unfinishedFilter').checked=state.settings.unfinished;$('missableFilter').checked=state.settings.missable;$('hidePaid').checked=state.settings.hidePaid;$('undo').disabled=!undo;
    clockKey=[daily.key,weekly.key,C.period('friday',now).key,...items.map(item=>C.windowStatus(item,now)?.text||'')].join('|');
  }
  function itemById(id){return C.all(D,state).find(item=>item.id===id);}
  document.addEventListener('change',event=>{
    const node=event.target;
    if(node.matches('[data-check]')){const item=itemById(node.dataset.check);if(item)change(()=>C.setChecked(state,item,node.checked,Date.now()));}
    if(node.matches('[data-visible]'))change(()=>{state.hidden=state.hidden.filter(id=>id!==node.dataset.visible);if(!node.checked)state.hidden.push(node.dataset.visible);});
  });
  let noteEditing=null;
  document.addEventListener('focusin',event=>{if(event.target.matches('[data-note]'))noteEditing={id:event.target.dataset.note,before:clone(state),changed:false};});
  document.addEventListener('input',event=>{
    if(!event.target.matches('[data-note]'))return;const id=event.target.dataset.note;
    if(noteEditing?.id===id&&!noteEditing.changed){undo=noteEditing.before;noteEditing.changed=true;$('undo').disabled=false;}
    state.notes[id]=event.target.value.slice(0,500);save();event.target.closest('details').querySelector('summary').textContent=state.notes[id]?'メモあり・詳細':'詳細・メモ';
  });
  for(const [id,key]of [['unfinishedFilter','unfinished'],['missableFilter','missable'],['hidePaid','hidePaid']])$(id).addEventListener('change',()=>change(()=>state.settings[key]=$(id).checked));
  $('undo').addEventListener('click',()=>{if(!undo)return;state=undo;undo=null;catalogKey='';save();render();announce('直前の操作を戻しました');});
  $('addTask').addEventListener('submit',event=>{event.preventDefault();const title=$('customTitle').value.trim();if(!title){$('customTitle').focus();return;}if(state.custom.length>=100){announce('自分の項目は100件まで追加できます');return;}const id='custom-'+(typeof crypto.randomUUID==='function'?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));change(()=>state.custom.push({id,scope:$('customScope').value,group:'自分の項目',title:title.slice(0,100),detail:'自分で追加したチェック項目。',custom:true}),'項目を追加しました');$('customTitle').value='';$('customTitle').focus();});
  document.addEventListener('click',event=>{
    const hide=event.target.closest('[data-hide]');
    if(hide&&itemById(hide.dataset.hide)){
      const buttons=[...document.querySelectorAll('.task:not([hidden]) [data-hide]')],index=buttons.indexOf(hide),next=buttons[index+1]||buttons[index-1];
      change(()=>{if(!state.hidden.includes(hide.dataset.hide))state.hidden.push(hide.dataset.hide);},'非表示にしました。「項目の表示・追加」で戻せます');
      (next||$('undo')).focus();
    }
    const reset=event.target.closest('[data-reset]');if(reset)change(()=>{for(const item of C.all(D,state).filter(item=>item.scope===reset.dataset.reset))C.setChecked(state,item,false,Date.now());},'チェックを外しました。「直前の操作を戻す」で取り消せます');
    const remove=event.target.closest('[data-delete]');if(remove){const id=remove.dataset.delete;change(()=>{state.custom=state.custom.filter(item=>item.id!==id);state.hidden=state.hidden.filter(value=>value!==id);delete state.checks[id];delete state.notes[id];},'項目を削除しました。「直前の操作を戻す」で取り消せます');}
  });
  $('sourceLinks').className='source-links';$('sourceLinks').innerHTML=Object.values(D.sources).map(s=>`<a href="${escape(s.url)}" target="_blank" rel="noopener noreferrer">${escape(s.label)}</a>`).join('');
  function tick(){const now=Date.now(),items=C.all(D,state),key=[C.period('daily',now).key,C.period('weekly',now).key,C.period('friday',now).key,...items.map(item=>C.windowStatus(item,now)?.text||'')].join('|');if(key!==clockKey){render();announce('更新時刻に合わせて表示を更新しました');}}
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();});window.addEventListener('focus',tick);
  window.addEventListener('storage',event=>{if(event.key===KEY||event.key===null){load();undo=null;catalogKey='';render();}});
  load();render();setInterval(tick,30000);
})();
