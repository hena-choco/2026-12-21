import {clamp,normalize} from './eventEngine.js';
export const candidates=[
  {id:'hatoyama',name:'鳩山由紀夫',profile:'挙党態勢と党内調整',unity:5,trust:1},
  {id:'okada',name:'岡田克也',profile:'政治資金の透明性と財政規律',unity:0,trust:5},
  {id:'kan',name:'菅直人',profile:'政策論争と発信を重視する IF ルート',unity:2,trust:2},
  {id:'ozawa',name:'小沢一郎',profile:'続投への信任を問う IF ルート',unity:3,trust:-2}
];
export const strategies=[
  {id:'unity',label:'党内の結束を訴える'},
  {id:'clean',label:'政治資金の透明性を重視する'},
  {id:'policy',label:'政策と政権構想を示す'}
];
export function eligibleCandidates(s){
  return candidates.filter(c=>c.id!=='ozawa'||(s.trust>=65&&s.risk<60));
}
export function electLeader(s,back,strategy,config,random=Math.random){
  const pool=eligibleCandidates(s);
  if(!pool.some(c=>c.id===back)||!strategies.some(x=>x.id===strategy))throw Error('代表選の選択が不正です。');
  const weights=pool.map(c=>{
    let w=22+(c.id===back?17:0);
    if(c.id==='hatoyama')w+=s.unity*.10+(strategy==='unity'?8:0);
    if(c.id==='okada')w+=(100-s.trust)*.12+(strategy==='clean'?8:0);
    if(c.id==='kan')w+=strategy==='policy'?12:0;
    if(c.id==='ozawa')w+=s.unity*.15-s.risk*.1;
    return Math.max(1,w);
  });
  let roll=random()*weights.reduce((a,b)=>a+b,0);
  const winner=pool.find((c,i)=>(roll-=weights[i])<0)||pool.at(-1);
  s.leader=winner.id;s.unity=clamp(s.unity+winner.unity);s.trust=clamp(s.trust+winner.trust);
  s.risk=clamp(s.risk-(winner.id==='okada'?8:2));
  let next={...s.support};
  next.dpj+=winner.id==='okada'?1.2:winner.id==='hatoyama'?1:.6;
  // Apply the same monthly background movement as ordinary events.
  for(const p of config.order)next[p]+=(config.parties[p].target-config.parties[p].initial)/12;
  s.support=normalize(next,config.order);s.cabinet=clamp(s.cabinet+(22-48)/12);
  s.selection={label:strategies.find(x=>x.id===strategy).label,tendency:strategy==='unity'?'協調':strategy==='clean'?'世論':'経済'};
  s.repResult={winner:winner.name,back:pool.find(c=>c.id===back).name};
  s.reactions=config.order.filter(p=>p!=='none').map(p=>({party:p,comment:config.parties[p].comments[s.selection.tendency],delta:s.support[p]-s.history.at(-1).support[p]}));
  s.phase='reactions';return s;
}
