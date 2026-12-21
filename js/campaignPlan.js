export const RIVAL_PARTIES=['sdp','pnp','ldp','komei','jcp','your','daichi','nippon','hrp'];
export const CAMPAIGN_LIMIT=5;
export const CAMPAIGN_BONUS=2.5;

// Each party gets a separate seeded shuffle. Plans are saved before the player chooses.
export function rivalPlans(seed,prefectures){
  const names=prefectures.map(p=>p.name);
  return Object.fromEntries(RIVAL_PARTIES.map((party,index)=>{
    let n=((seed>>>0)^Math.imul(index+1,0x9e3779b9))>>>0;
    const rand=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};
    const shuffled=[...names];
    for(let i=shuffled.length-1;i>0;i--){
      const j=Math.floor(rand()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
    }
    return [party,shuffled.slice(0,CAMPAIGN_LIMIT)];
  }));
}
export function ensureCampaignPlans(state,data){
  state.rivalCampaign??=rivalPlans(state.seed,data.prefectures);
  // Older saves could contain regional visits or repeated prefectures.
  const valid=new Set(data.prefectures.map(p=>p.name)),chosen=[];
  for(const visit of state.campaign??[]){
    const id=visit.kind==='block'?data.blocks.find(b=>b.id===visit.id)?.prefectures[0]:visit.id;
    if(valid.has(id)&&!chosen.some(c=>c.id===id)&&chosen.length<CAMPAIGN_LIMIT)chosen.push({kind:'pref',id});
  }
  state.campaign=chosen;
  return state;
}
export function campaignComplete(state,data){
  const valid=new Set(data.prefectures.map(p=>p.name));
  const visits=state.campaign??[];
  return visits.length===CAMPAIGN_LIMIT&&visits.every(c=>c.kind==='pref'&&valid.has(c.id))&&
    new Set(visits.map(c=>c.id)).size===CAMPAIGN_LIMIT;
}
export function campaignBonus(state,party,pref){
  if(party==='dpj')return (state.campaign??[]).reduce((n,c)=>n+(
    c.kind==='pref'&&c.id===pref?CAMPAIGN_BONUS:0),0);
  return state.rivalCampaign?.[party]?.includes(pref)?CAMPAIGN_BONUS:0;
}
