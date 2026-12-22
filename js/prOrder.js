export function orderedPrEntries(data,state,block,party){
  const original=data.prLists?.[block]?.[party]??[];
  const entries=original.map((c,index)=>({...c,index,key:String(index)}));
  if(party==='dpj'){
    const listed=new Set(entries.map(c=>c.candidateId).filter(Boolean));
    const pool=new Map(data.districts.flatMap(d=>d.candidates.map(c=>[c.id,c])));
    for(const c of state.extraCandidates??[])pool.set(c.id,c);
    for(const d of data.districts.filter(d=>d.proportionalBlock===block)){
      const a=state.districts[d.districtId],id=a?.candidate,c=pool.get(id);
      if(!c||listed.has(id))continue;
      listed.add(id);entries.push({name:c.name,candidateId:id,dual:true,rank:1000,index:entries.length,key:'extra:'+id});
    }
  }
  const order=state.prOrder?.[block]?.[party];
  if(!Array.isArray(order))return entries;
  const position=new Map(order.map((key,i)=>[key,i]));
  return entries.sort((a,b)=>(position.get(a.key)??Infinity)-(position.get(b.key)??Infinity)||a.index-b.index)
    .map((c,i)=>({...c,rank:i+1}));
}
export function movePrEntry(data,state,block,party,key,target){
  const keys=orderedPrEntries(data,state,block,party).map(c=>c.key);
  const from=keys.indexOf(key),to=keys.indexOf(target);
  if(from<0||to<0||from===to)return;
  keys.splice(to,0,keys.splice(from,1)[0]);
  state.prOrder??={};state.prOrder[block]??={};state.prOrder[block][party]=keys;
}
