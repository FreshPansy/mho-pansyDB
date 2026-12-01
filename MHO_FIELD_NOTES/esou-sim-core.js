/* The two slots share a pool within each cost/family/level, as in the catalogue. */
function createEsouEffectEngine(data){
  const options=[];
  function add(family,level,cost,row,values){values.forEach((value,tier)=>{
    if(!Number.isFinite(value))throw Error('絵装の候補値を確認できません。');
    options.push(Object.freeze({id:[family,level,cost,row.type,tier].join(':'),family,level,cost,type:row.type,label:row.stat,tier,value,cents:Math.round(value*100),group:[family,level,cost].join(':')}));
  });}
  for(const level of [1,10]){
    for(const row of data.rows)add('normal',level,row.cost,row,level===1?row.rolls.slice(3):row.rollsLevel10);
    for(const row of data.elders.rows)add('elder',level,data.elders.cost,row,[level===1?row.level1:row.level10]);
  }
  const byId=new Map(options.map(option=>[option.id,option]));
  function analyze(ids){
    if(!Array.isArray(ids))throw Error('選択値は配列で指定してください。');
    const selected=ids.map(id=>{const option=byId.get(id);if(!option)throw Error('未対応の絵装候補です。');return option;}),groups=new Map(),sums={element:0,critical:0,charge:0};
    for(const option of selected){if(!groups.has(option.group))groups.set(option.group,[]);groups.get(option.group).push(option);sums[option.type]+=option.cents;}
    const pairs=[],pending=[];let requiredCards=0,requiredCost=0;
    for(const entries of groups.values()){
      requiredCards+=Math.ceil(entries.length/2);requiredCost+=Math.ceil(entries.length/2)*entries[0].cost;
      for(let i=0;i+1<entries.length;i+=2)pairs.push({cost:entries[i].cost,level:entries[i].level,family:entries[i].family,effects:[entries[i],entries[i+1]]});
      if(entries.length%2)pending.push(entries.at(-1));
    }
    const count=selected.length,canPair=count<=10&&requiredCards<=5,complete=count===10&&pending.length===0;
    const minimumCost=canPair?requiredCost+5-requiredCards:null,cost=complete?requiredCost:null;
    const status=count===0?'empty':!canPair?'pairing':minimumCost>12?'over-budget':complete?'valid':'incomplete';
    return {selected,count,pairs,pending,requiredCards,minimumCost,cost,costLimit:12,status,valid:status==='valid',totals:Object.fromEntries(Object.entries(sums).map(([key,value])=>[key,value/100]))};
  }
  return {options:Object.freeze(options),get:id=>byId.get(id),analyze};
}
if(typeof module!=='undefined'&&module.exports)module.exports={createEsouEffectEngine};
