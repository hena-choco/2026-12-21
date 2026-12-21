export const PARTY_ORDER = ['ldp','dpj','komei','jcp','sdp','pnp','your','ind'];
export function rng(seed=2009) {
  let a=seed>>>0;
  return () => { a=(a+0x6D2B79F5)>>>0; let t=a; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; };
}
export function normal(random) {
  return Math.sqrt(-2*Math.log(Math.max(random(),1e-12)))*Math.cos(2*Math.PI*random());
}
export function campaignShift(shift={},turn=24){
  const t=Math.max(0,Math.min(1,(turn-1)/23));
  return {...shift,dpj:(shift.dpj||0)+5.5*t,ldp:(shift.ldp||0)-5.5*t};
}
export function estimateDistrict(d, people, shift={}, noise=0, turnout=.69) {
  let weights=d.candidates.map(id=> {
    const p=people[id], s=p.stats;
    let base=p.party==='ldp'?d.baseL:p.party==='dpj'?d.baseD:p.party==='komei'?d.baseL*.95:
      p.party==='jcp'?.075:p.party==='sdp'?.045:.04;
    const urbanEffect=(d.urban-.5)*noise*.8;
    const wind=(p.party==='dpj'?noise+urbanEffect:p.party==='ldp' || p.party==='komei'?-noise-urbanEffect:0);
    const participation=(turnout-.69)*(d.urban-.4)*(p.party==='dpj'?1:p.party==='ldp'?-0.7:0);
    return {id,party:p.party,weight:Math.max(.008,base+(shift[p.party]||0)/100+wind+participation+(s.base-65)*.0009+(s.rhetoric-65)*d.urban*.0005)};
  });
  const total=weights.reduce((a,x)=>a+x.weight,0);
  return weights.map(x=>({...x,share:x.weight/total})).sort((a,b)=>b.share-a.share);
}
// Highest averages. Capacity limits account for exhausted candidate lists.
export function dhondt(votes, seats, capacities={}) {
  const result=Object.fromEntries(Object.keys(votes).map(k=>[k,0]));
  for(let i=0;i<seats;i++){
    const eligible=Object.keys(votes).filter(k=>votes[k]>0 && result[k]<(capacities[k]??Infinity));
    if(!eligible.length) break;
    eligible.sort((a,b)=>votes[b]/(result[b]+1)-votes[a]/(result[a]+1) || votes[b]-votes[a] || a.localeCompare(b));
    result[eligible[0]]++;
  }
  return result;
}
function defaultList(data,b,party){
  const singles=Object.values(data.people).filter(p=>p.listOnly && p.block===b.id && p.party===party)
    .map(p=>({id:p.id,rank:1,mode:p.defaultEnabled?'single':'off'}));
  const districts=data.districts.filter(d=>d.block===b.id);
  const reserve=new Set(districts.map(d=>d.reserve).filter(Boolean));
  const ids=districts.flatMap(d=>[...d.candidates,...(d.reserve?[d.reserve]:[])])
    .filter(id=>data.people[id].party===party);
  return [...singles,...ids.map(id=>({id,rank:2,mode:reserve.has(id)?'off':'dual'}))];
}
export function makeLists(data,party){
  return Object.fromEntries(data.blocks.map(b=>[b.id,defaultList(data,b,party)]));
}
export function simulate(data,state,seed=2009){
  const random=rng(seed);
  const turnout=Math.max(.53,Math.min(.81,.692+normal(random)*.025));
  const national=normal(random)*.009;
  const region=Object.fromEntries(data.blocks.map(b=>[b.id,normal(random)*.014]));
  const winners=new Set(), results={}, districtSeats=Object.fromEntries(PARTY_ORDER.map(p=>[p,0]));
  for(const d of data.districts){
    const noise=national+region[d.block]+normal(random)*(.035+(d.urban*.018));
    const votes=estimateDistrict(d,data.people,campaignShift(state.shift,state.turn??24),noise,turnout);
    const win=votes[0]; winners.add(win.id); districtSeats[win.party]++;
    results[d.id]={winner:win.id, votes, margin:win.share-votes[1].share};
  }
  const prSeats=Object.fromEntries(PARTY_ORDER.map(p=>[p,0])), blockResults={};
  for(const b of data.blocks){
    const base=b.baseShares||{ldp:27,dpj:42,komei:11,jcp:7,sdp:4,pnp:2,your:4};
    const votes={};
    for(const p of PARTY_ORDER) if(p!=='ind') votes[p]=Math.max(.1,base[p]+(state.shift[p]||0)+normal(random)*1.4+(p==='dpj'?national*100:p==='ldp'?-national*100:0));
    const lists={};
    for(const p of Object.keys(votes)){
      let list=p===state.party?state.lists[b.id]:defaultList(data,b,p);
      lists[p]=list.filter(x=>{
        if(winners.has(x.id) || x.mode==='off' || x.mode==='district') return false;
        const person=data.people[x.id];
        if(x.mode==='single') return true;
        if(!person?.district) return false;
        const res=results[person.district], v=res.votes.find(v=>v.id===x.id);
        return v && v.share>=.10;
      }).sort((a,c)=>a.rank-c.rank || lossRatio(c.id)-lossRatio(a.id) || a.id.localeCompare(c.id));
      function lossRatio(id){
        const d=data.people[id]?.district, res=results[d];
        return res ? (res.votes.find(v=>v.id===id)?.share||0)/res.votes[0].share : 1;
      }
    }
    const capacities=Object.fromEntries(Object.entries(lists).map(([p,l])=>[p,l.length]));
    const allocation=dhondt(votes,b.seats,capacities);
    const elected={};
    for(const p of Object.keys(allocation)){
      prSeats[p]+=allocation[p]; elected[p]=lists[p].slice(0,allocation[p]).map(x=>x.id);
    }
    blockResults[b.id]={votes,allocation,elected};
  }
  const total=Object.fromEntries(PARTY_ORDER.map(p=>[p,districtSeats[p]+prSeats[p]]));
  return {turnout,results,blockResults,districtSeats,prSeats,total};
}
export function rankResult(party,total){
  const n=total[party];
  if(party==='dpj') return n>=320?'S':n>=309?'A':n>=280?'B':n>=241?'C':'D';
  return total.ldp+total.komei>=241?'S':n>=180?'A':n>=120?'B':n>=100?'C':'D';
}
