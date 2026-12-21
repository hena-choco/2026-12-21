export const tendencies={強硬:'⚑',協調:'◇',経済:'¥',世論:'◎'};
export function drawEvent(month,random=Math.random){
  if(month.special)return null;
  const total=month.events.reduce((s,e)=>s+(e.weight||1),0);
  let n=random()*total;
  return month.events.find(e=>(n-=e.weight||1)<0)||month.events.at(-1);
}
export function normalize(s,order){
  const values=Object.fromEntries(order.map(p=>[p,Math.max(0,s[p]||0)]));
  const total=Object.values(values).reduce((a,b)=>a+b,0)||1;
  return Object.fromEntries(order.map(p=>[p,values[p]*100/total]));
}
export function startState(config,months,random=Math.random){
  const support=Object.fromEntries(config.order.map(p=>[p,config.parties[p].initial]));
  const s={version:2,month:0,phase:'event',leader:'ozawa',support,cabinet:48,unity:75,trust:60,risk:25,history:[{label:'開始',support:{...support},cabinet:48}],focus:[],seed:Math.floor(random()*2147483647)};
  return prepare(s,months,random);
}
export function prepare(s,months,random=Math.random){
  s.eventId=drawEvent(months[s.month],random)?.id||null;
  s.phase=months[s.month].special?'representative':months[s.month].manifesto?'manifesto':'event';
  delete s.reactions;delete s.selection;delete s.repResult;
  return s;
}
export function currentEvent(s,months){return months[s.month].events.find(e=>e.id===s.eventId);}
export function applyChoice(s,choice,config,months){
  const e=choice.effects;
  const next={...s.support};
  next.dpj+=e.dpj;next.ldp+=e.ldp;
  if(s.leader==='hatoyama'&&choice.tendency==='協調'){next.dpj+=.15;s.unity=clamp(s.unity+1.5);}
  if(s.leader==='okada'&&choice.tendency==='世論'){next.dpj+=.15;s.trust=clamp(s.trust+1.5);s.risk=clamp(s.risk-1.5);}
  if(s.leader==='kan'&&choice.tendency==='経済'){next.dpj+=.15;s.trust=clamp(s.trust+1);}
  if(s.leader==='ozawa'&&choice.tendency==='協調'){s.unity=clamp(s.unity+2);s.risk=clamp(s.risk+1);}
  // The scenario's historical background moves gradually each month.
  for(const p of config.order)next[p]+=(config.parties[p].target-config.parties[p].initial)/12;
  if(s.eventId==='2009-03-1'){s.risk+=18;s.trust-=8;s.unity-=5;}
  s.support=normalize(next,config.order);
  s.cabinet=clamp(s.cabinet+e.cabinet+(22-48)/12);
  s.unity=clamp(s.unity+e.unity);
  s.trust=clamp(s.trust+e.trust);
  s.risk=clamp(s.risk+e.risk);
  s.selection={label:choice.label,tendency:choice.tendency};
  s.reactions=config.order.filter(p=>p!=='none').map(p=>({party:p,comment:config.parties[p].comments[choice.tendency]+(p==='dpj'&&s.leader!=='ozawa'?' 新代表の方針を受けた党内調整が進む。':''),delta:s.support[p]-(s.history.at(-1).support[p]||0)}));
  s.phase='reactions';return s;
}
export function finishMonth(s,months,config){
  s.history.push({label:months[s.month].month,support:{...s.support},cabinet:s.cabinet});
  s.phase='result';return s;
}
export function advance(s,months,random=Math.random){
  if(s.month===months.length-1){s.phase='election';return s;}
  s.month++;return prepare(s,months,random);
}
export function clamp(n){return Math.max(0,Math.min(100,n));}

export function applyManifesto(s,choice,config){
  const e=choice.effects,next={...s.support};next.dpj+=e.dpj;next.ldp+=e.ldp;
  s.support=normalize(next,config.order);
  s.unity=clamp(s.unity+e.unity);s.trust=clamp(s.trust+e.trust);s.risk=clamp(s.risk+e.risk);
  s.manifesto=choice.label;s.phase='event';return s;
}
