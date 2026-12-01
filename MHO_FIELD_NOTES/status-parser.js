const MHOStatusParser=(()=>{
  const normalize=text=>String(text).normalize('NFKC').replace(/[\s・①②③④⑤⑥⑦⑧⑨⑩©®]/g,'').toLowerCase();
  function identify(text){
    const t=normalize(text);
    if(/物理会心|physicalcrit/.test(t))return'physicalCritBonus';
    if(/属(?:性)?会心|element.*crit/.test(t))return'elementCritBonus';
    if(/物理攻|physical(?:attack|atk)/.test(t))return'physical';
    if(/会心率|心率|critrate|affinity/.test(t))return'affinity';
    if(/防御[力カ]|defen[cs]e/.test(t))return'defense';
    if(/^.*体[力カ]$|health/.test(t))return'health';
    if(/スタミナ|stamina/.test(t))return'stamina';
    if(/奥義.*チャ|チャージ効|ultimate.*(?:charge|efficiency)/.test(t))return'charge';
    if(/被ダメージ|軽減/.test(t))return'damageReduction';
    if(/回復[量書]|healing/.test(t))return'healingBonus';
    const e=['火','水','雷','氷','龍'].findIndex(e=>t.includes(e+'属性')||(e==='龍'&&t.includes('竜属性')));
    if(e>=0){if(/攻[撃擎]?|attack|atk/.test(t))return'elementAttack'+e;if(/ボ|bonus/.test(t))return'elementBonus'+e;}
    return null;
  }
  function numeric(text){
    let t=String(text).normalize('NFKC').trim().replace(/[%％\s]/g,'').replace(/[Oo]/g,'0').replace(/[Il|]/g,'1').replace(/−/g,'-');
    if(/^\d{1,3}(,\d{3})+$/.test(t))t=t.replaceAll(',','');else t=t.replace(',','.');
    return /^[-+]?\d+(?:\.\d+)?$/.test(t)?Number(t):null;
  }
  function parseLines(data,width){
    const lines=(data.blocks||[]).flatMap(b=>(b.paragraphs||[]).flatMap(p=>p.lines||[])).filter(l=>l.bbox&&l.text);
    const numberLines=lines.map(l=>({...l,value:numeric(l.text)})).filter(l=>l.value!==null);
    const found=new Map();
    const textLines=lines.filter(l=>numeric(l.text)===null);
    const labels=textLines.map(line=>{
      const cy=(line.bbox.y0+line.bbox.y1)/2,h=line.bbox.y1-line.bbox.y0,left=line.bbox.x0<width*.48;
      const peers=textLines.filter(other=>(other.bbox.x0<width*.48)===left&&Math.abs((other.bbox.y0+other.bbox.y1)/2-cy)<=Math.max(12,h*.5)).sort((a,b)=>a.bbox.x0-b.bbox.x0);
      return{text:peers.map(p=>p.text.trim()).join(' '),confidence:Math.min(...peers.map(p=>p.confidence||0)),bbox:{x0:Math.min(...peers.map(p=>p.bbox.x0)),x1:Math.max(...peers.map(p=>p.bbox.x1)),y0:Math.min(...peers.map(p=>p.bbox.y0)),y1:Math.max(...peers.map(p=>p.bbox.y1))}};
    });
    for(const line of labels){
      const key=identify(line.text);if(!key)continue;
      const cy=(line.bbox.y0+line.bbox.y1)/2,h=line.bbox.y1-line.bbox.y0;
      const leftColumn=line.bbox.x0<width*.48;
      const candidates=numberLines.filter(n=>n.bbox.x0>=line.bbox.x1-8&&Math.abs((n.bbox.y0+n.bbox.y1)/2-cy)<=Math.max(15,h*.65)&&(leftColumn?n.bbox.x0<width*.56:n.bbox.x0>=width*.48)).sort((a,b)=>a.bbox.x0-b.bbox.x0);
      if(!candidates.length)continue;
      const n=candidates[0],confidence=Math.round(Math.min(line.confidence||0,n.confidence||0));
      const max=/Attack|^physical$|^defense$/.test(key)?100000:key==='affinity'?100:key==='health'||key==='stamina'?10000:1000;
      if(n.value<(key==='affinity'?-100:0)||n.value>max)continue;
      if(!found.has(key)||confidence>found.get(key).confidence)found.set(key,{key,value:n.value,confidence,labelText:line.text.trim(),numberText:n.text.trim()});
    }
    return{fields:[...found.values()],text:data.text||'',recognized:found.size};
  }
  return{identify,numeric,parseLines};
})();
if(typeof module!=='undefined'&&module.exports)module.exports={MHOStatusParser};
