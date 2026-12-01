(() => {
  'use strict';
  const shell=document.querySelector('.simulator-shell'), handle=document.getElementById('skillSidebarResizer');
  if(!shell||!handle)return;
  const storageKey='mho-skill-sidebar-width-v1', minimum=280, maximum=620, divider=10, contentMinimum=480;
  let preferred=null, current=310, drag=null;
  try{const value=Number(localStorage.getItem(storageKey));if(Number.isFinite(value)&&value>=minimum&&value<=maximum)preferred=Math.round(value);}catch{}
  const desktop=()=>window.innerWidth>850;
  const defaultWidth=()=>window.innerWidth<=1100?280:310;
  function bounds(){
    const frame=shell.getBoundingClientRect().width||shell.clientWidth||Math.min(window.innerWidth,1650);
    return {min:minimum,max:Math.max(minimum,Math.min(maximum,Math.floor(frame-divider-contentMinimum)))};
  }
  function render(value=preferred??defaultWidth()){
    const range=bounds();current=Math.max(range.min,Math.min(range.max,Math.round(value)));
    shell.style.setProperty('--skill-sidebar-width',current+'px');handle.hidden=!desktop();
    handle.setAttribute('aria-valuemin',String(range.min));handle.setAttribute('aria-valuemax',String(range.max));
    handle.setAttribute('aria-valuenow',String(current));handle.setAttribute('aria-valuetext',current+'ピクセル');
  }
  function save(){try{if(preferred===null)localStorage.removeItem(storageKey);else localStorage.setItem(storageKey,String(preferred));}catch{}}
  function finish(commit){
    if(!drag)return;
    const previous=drag;drag=null;
    preferred=commit?current:previous.preferred;if(commit)save();else render();
    document.documentElement.classList.remove('resizing-skill-sidebar');handle.classList.remove('dragging');
    try{if(handle.hasPointerCapture(previous.pointerId))handle.releasePointerCapture(previous.pointerId);}catch{}
  }
  function reset(){if(!desktop())return;finish(false);preferred=null;save();render();}
  handle.addEventListener('pointerdown',event=>{
    if(!desktop()||drag||event.button!==0||event.isPrimary===false)return;
    event.preventDefault();handle.focus({preventScroll:true});
    drag={pointerId:event.pointerId,x:event.clientX,width:current,preferred};
    document.documentElement.classList.add('resizing-skill-sidebar');handle.classList.add('dragging');
    try{handle.setPointerCapture(event.pointerId);}catch{}
  });
  window.addEventListener('pointermove',event=>{if(drag&&event.pointerId===drag.pointerId)render(drag.width+event.clientX-drag.x);});
  window.addEventListener('pointerup',event=>{if(drag&&event.pointerId===drag.pointerId){render(drag.width+event.clientX-drag.x);finish(true);}});
  window.addEventListener('pointercancel',event=>{if(drag&&event.pointerId===drag.pointerId)finish(false);});
  handle.addEventListener('lostpointercapture',event=>{if(drag&&event.pointerId===drag.pointerId)finish(false);});
  handle.addEventListener('dblclick',reset);
  handle.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&drag){event.preventDefault();finish(false);return;}
    if(!desktop()||drag)return;
    const range=bounds(),step=event.shiftKey?50:10;
    const value={ArrowLeft:current-step,ArrowRight:current+step,Home:range.min,End:range.max}[event.key];
    if(event.key==='Enter'){event.preventDefault();reset();}
    else if(value!==undefined){event.preventDefault();render(value);preferred=current;save();}
  });
  window.addEventListener('resize',()=>{finish(false);render();});
  window.addEventListener('blur',()=>finish(false));
  render();
})();
