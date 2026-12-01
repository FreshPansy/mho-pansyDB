(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MHOChecklist=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const DAY=86400000,OFFSET=4*3600000;
  function period(cycle,now=Date.now()){
    const date=new Date(Number(now)+OFFSET);let start=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate())-OFFSET;
    if(cycle!=='daily')start-=((date.getUTCDay()-(cycle==='friday'?5:1)+7)%7)*DAY;
    return {key:new Date(start+OFFSET).toISOString().slice(0,10),start,end:start+(cycle==='daily'?DAY:7*DAY)};
  }
  const cycle=item=>item.cycle||(item.scope==='daily'?'daily':'weekly');
  const blank=()=>({version:1,checks:{},hidden:[],notes:{},custom:[],settings:{hidePaid:false,unfinished:false,missable:false}});
  function normalize(raw,data){
    const state=blank();if(!raw||typeof raw!=='object'||Array.isArray(raw))return state;
    if(Array.isArray(raw.custom))state.custom=raw.custom.filter(item=>item&&typeof item.id==='string'&&/^custom-[\w-]{1,80}$/.test(item.id)&&['daily','weekly'].includes(item.scope)&&typeof item.title==='string'&&item.title.trim()).slice(0,100).map(item=>({id:item.id,scope:item.scope,group:'自分の項目',title:item.title.trim().slice(0,100),detail:'自分で追加したチェック項目。',custom:true})).filter((item,i,all)=>all.findIndex(other=>other.id===item.id)===i);
    const valid=new Set([...data.items,...state.custom].map(item=>item.id));
    for(const [id,value]of Object.entries(raw.checks||{}))if(valid.has(id)&&value&&/^\d{4}-\d{2}-\d{2}$/.test(value.period)&&typeof value.done==='boolean')state.checks[id]={period:value.period,done:value.done};
    for(const [id,value]of Object.entries(raw.notes||{}))if(valid.has(id)&&typeof value==='string')state.notes[id]=value.slice(0,500);
    // Keep notes and visibility when the party task moves from daily to weekly.
    // Daily participation alone does not complete the new three-chest weekly task.
    if(valid.has('w-guild-party')&&!Object.hasOwn(state.notes,'w-guild-party')&&typeof raw.notes?.['d-guild-party']==='string')state.notes['w-guild-party']=raw.notes['d-guild-party'].slice(0,500);
    if(Array.isArray(raw.hidden))state.hidden=[...new Set(raw.hidden.map(id=>id==='d-guild-party'&&valid.has('w-guild-party')?'w-guild-party':id).filter(id=>valid.has(id)))];
    for(const key of Object.keys(state.settings))state.settings[key]=raw.settings?.[key]===true;
    return state;
  }
  const all=(data,state)=>[...data.items,...state.custom];
  const checked=(state,item,now)=>state.checks[item.id]?.period===period(cycle(item),now).key&&state.checks[item.id]?.done===true;
  function setChecked(state,item,done,now){state.checks[item.id]={period:period(cycle(item),now).key,done:!!done};}
  const enabled=(state,item)=>!state.hidden.includes(item.id)&&!(state.settings.hidePaid&&item.paid);
  function stats(state,items,now){const tasks=items.filter(item=>enabled(state,item));return {total:tasks.length,done:tasks.filter(item=>checked(state,item,now)).length};}
  function windowStatus(item,now=Date.now()){
    const date=new Date(Number(now)+9*3600000),minutes=date.getUTCHours()*60+date.getUTCMinutes();
    if(item.window==='trolley')return minutes>=720?{text:'販売時間内',active:true}:{text:'12:00から販売',active:false};
    if(item.window==='party')return (minutes>=720&&minutes<840)||(minutes>=1080&&minutes<1200)?{text:'開催時間内',active:true}:{text:minutes<720?'12:00 / 18:00開始':minutes<1080?'次回18:00':'本日分は終了',active:false};
    if(item.window==='weekend-hunt'){const p=period('friday',now);return {text:Number(now)<p.start+3*DAY?'開催期間内':'次回 金曜5:00',active:Number(now)<p.start+3*DAY};}
    if(item.window==='guild-arena')return {text:date.getUTCDay()===6?'本日20:15開始':'土曜20:15開始',active:false};
    return null;
  }
  return {DAY,period,cycle,blank,normalize,all,checked,setChecked,enabled,stats,windowStatus};
});
