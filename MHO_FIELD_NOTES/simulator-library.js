/* Character-local status and named equipment sets. No image data is stored. */
const MHOCharacterLibrary = (() => {
  const key='mho-character-library-v1';
  const roster=[['1','冒険者','2'],['102002','ミドリ','2'],['104002','ラヤ','4'],['107001','フォリオ','7'],['113001','ペペ','13'],['114002','マドレ','14'],['104001','クレス','4'],['101001','エンショウ','1'],['104004','ヘイズ','4'],['114003','ルカ','14'],['101003','フィーヤ','1'],['107002','アケニア','7'],['102004','リュウノスケ','2'],['101002','ブリックス','1'],['114004','スティリア','14'],['105001','ロード','5']];
  const fields=[
    ['physical','物理攻撃力',0,100000,1],
    ...['火','水','雷','氷','龍'].map((e,i)=>['elementAttack'+i,e+'属性攻撃力',0,100000,1]),
    ['affinity','会心率',-100,100,.1],['physicalCritBonus','物理会心ダメージ',0,1000,.1],['elementCritBonus','属性会心ダメージ',0,1000,.1],
    ...['火','水','雷','氷','龍'].map((e,i)=>['elementBonus'+i,e+'属性ボーナス',0,1000,.1]),
    ['defense','防御力',0,100000,1],['health','体力',0,10000,1],['stamina','スタミナ',0,10000,1],['charge','奥義チャージ効率',0,1000,.1],['damageReduction','被ダメージ軽減',0,100,.1],['healingBonus','回復量ボーナス',0,1000,.1]
  ].map(([key,label,min,max,step])=>({key,label,min,max,step,percent:step===.1}));
  const clone=value=>JSON.parse(JSON.stringify(value));
  const record=value=>value&&typeof value==='object'&&!Array.isArray(value);
  const validStats=stats=>Object.fromEntries(fields.filter(f=>record(stats)&&stats[f.key]!==''&&stats[f.key]!==null&&Number.isFinite(Number(stats[f.key]))&&Number(stats[f.key])>=f.min&&Number(stats[f.key])<=f.max).map(f=>[f.key,Number(stats[f.key])]));
  const validQuery=query=>record(query)?{required:Array.isArray(query.required)?query.required.slice(0,100):[],excluded:Array.isArray(query.excluded)?query.excluded.slice(0,100):[],rates:record(query.rates)?clone(query.rates):{},fixed:Array.isArray(query.fixed)?query.fixed.slice(0,5).map(String):[],inputs:record(query.inputs)?clone(query.inputs):{},variant:query.variant===true}:null;
  function create(storage){
    let raw={};try{raw=JSON.parse(storage.getItem(key))||{};}catch{}
    const state={version:1,active:'1',showCharacters:raw.showCharacters!==false,characters:roster.map(([id,name,weaponType])=>({id,name,weaponType,visible:true})),profiles:{},sets:[]};
    if(Array.isArray(raw.characters)){
      for(const c of state.characters){const old=raw.characters.find(x=>x&&x.id===c.id);if(old)c.visible=old.visible!==false;}
      for(const c of raw.characters.filter(c=>record(c)&&/^custom-[\w-]+$/.test(c.id||'')).slice(0,32))state.characters.push({id:c.id,name:String(c.name||'キャラ').slice(0,32),weaponType:String(c.weaponType||'2'),visible:c.visible!==false});
    }
    if(state.characters.some(c=>c.id===raw.active))state.active=raw.active;
    if(record(raw.profiles))for(const c of state.characters){const p=raw.profiles[c.id];if(record(p))state.profiles[c.id]={...clone(p),stats:validStats(p.stats),query:validQuery(p.query),mode:p.mode==='display'?'display':'base',adjustment:record(p.adjustment)?clone(p.adjustment):{confirmed:false},reference: Array.isArray(p.reference)?clone(p.reference).slice(0,5):[]};}
    if(Array.isArray(raw.sets))state.sets=raw.sets.filter(s=>record(s)&&typeof s.id==='string'&&state.characters.some(c=>c.id===s.characterId)&&record(s.query)).slice(0,200).map(s=>({...clone(s),query:validQuery(s.query),items:Array.isArray(s.items)&&s.items.length===5&&s.items.every(i=>record(i)&&typeof i.id==='string')?clone(s.items):null,name:String(s.name||'マイセット').slice(0,80)}));
    let undo=null,lastError='';
    function save(){try{storage.setItem(key,JSON.stringify(state));lastError='';return true;}catch{lastError='ブラウザに保存できません。保存データを書き出して保管してください。';return false;}}
    function profile(id=state.active){if(!Object.hasOwn(state.profiles,id))state.profiles[id]={stats:{},mode:'base',adjustment:{confirmed:false},reference:[],query:null,registered:false};return state.profiles[id];}
    function addSet(name,query,items=null,characterId=state.active){
      if(state.sets.length>=200)throw Error('保存できるマイセットは200件までです。');
      const c=state.characters.find(c=>c.id===characterId);if(!c)throw Error('保存先キャラが見つかりません。');
      const id=typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
      const now=new Date().toISOString();const entry={id,characterId,name:String(name||c.name+'のマイセット').trim().slice(0,80),query:clone(query),items:items?clone(items):null,created:now,updated:now};
      state.sets.unshift(entry);save();return entry;
    }
    function updateSet(id,query,items){const s=state.sets.find(s=>s.id===id);if(!s)return false;s.query=clone(query);if(items!==undefined)s.items=items?clone(items):null;s.updated=new Date().toISOString();save();return true;}
    function renameSet(id,name){const s=state.sets.find(s=>s.id===id);if(!s||!String(name).trim())return false;s.name=String(name).trim().slice(0,80);s.updated=new Date().toISOString();save();return true;}
    function removeSet(id){const i=state.sets.findIndex(s=>s.id===id);if(i<0)return false;undo={entry:state.sets[i],index:i};state.sets.splice(i,1);save();return true;}
    function undoRemove(){if(!undo)return false;state.sets.splice(Math.min(undo.index,state.sets.length),0,undo.entry);undo=null;save();return true;}
    function mergeBackup(value){
      if(!record(value)||value.version!==1||!Array.isArray(value.sets)||!Array.isArray(value.characters))throw Error('MHOの保存データではありません。');
      const temp=create({getItem:()=>JSON.stringify(value),setItem(){}}).state;
      for(const c of temp.characters)if(!state.characters.some(x=>x.id===c.id))state.characters.push(c);
      for(const c of temp.characters){const p=temp.profiles[c.id];if(p&&(!Object.hasOwn(state.profiles,c.id)||!state.profiles[c.id].registered))state.profiles[c.id]=p;}
      let count=0;for(const s of temp.sets){if(state.sets.length>=200)break;const exists=state.sets.some(x=>x.id===s.id);if(!exists){state.sets.push(s);count++;}}
      save();return count;
    }
    return{state,profile,save,addSet,updateSet,renameSet,removeSet,undoRemove,mergeBackup,get error(){return lastError;},export:()=>JSON.stringify(state,null,2)};
  }
  return{create,fields,validStats,clone};
})();
if(typeof module!=='undefined'&&module.exports)module.exports={MHOCharacterLibrary};
