export function seeded(seed){
  let n=seed>>>0;
  return ()=>{n=(n+0x6D2B79F5)>>>0;let t=Math.imul(n^(n>>>15),n|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};
}
export function normal(r){return Math.sqrt(-2*Math.log(Math.max(1e-12,r())))*Math.cos(2*Math.PI*r());}
export function dhondt(votes,seats){
  const allocation=Object.fromEntries(Object.keys(votes).map(p=>[p,0]));
  for(let i=0;i<seats;i++){
    const p=Object.keys(votes).filter(k=>votes[k]>0).sort((a,b)=>votes[b]/(allocation[b]+1)-votes[a]/(allocation[a]+1)||votes[b]-votes[a]||a.localeCompare(b))[0];
    if(!p)break;allocation[p]++;
  }
  return allocation;
}
export function group(p){return ['ldp','dpj','komei','jcp','sdp','pnp','your'].includes(p)?p:'other';}
export function simulate(constituencies,blocks,config,state,seed=state.seed){
  const r=seeded(seed),keys=config.order.filter(p=>p!=='none');
  const turnout=Math.max(54,Math.min(82,69.28+normal(r)*2.1));
  const national=Object.fromEntries(keys.map(p=>[p,normal(r)*.025]));
  const regional=Object.fromEntries(blocks.map(b=>[b.id,Object.fromEntries(keys.map(p=>[p,normal(r)*.035]))]));
  const seats=Object.fromEntries(keys.map(p=>[p,0])),districtSeats={...seats},prSeats={...seats};
  const districts=[],winnerIds=new Set(),focus=new Set(state.focus);
  for(const d of constituencies){
    const rows=d.candidates.map(c=>{
      const p=group(c.party);
      const ratio=c.party==='ind'?1:Math.pow(Math.max(.15,state.support[p])/config.parties[p].target,.85);
      const turnoutEffect=(turnout-69.28)/100*(p==='dpj'?.65:p==='ldp'?-.4:0);
      const local=focus.has(d.districtId)&&p==='dpj'?1.065:1;
      const weight=c.baseSupport*ratio*local*Math.exp((national[p]||0)+(regional[d.proportionalBlock]?.[p]||0)+normal(r)*.045+turnoutEffect);
      return {...c,weight};
    });
    const sum=rows.reduce((a,c)=>a+c.weight,0);
    rows.forEach(c=>c.share=c.weight*100/sum);
    rows.sort((a,b)=>b.share-a.share);
    const winner=rows[0];winnerIds.add(winner.id);
    const p=group(winner.party);seats[p]++;districtSeats[p]++;
    districts.push({id:d.districtId,name:d.districtName,block:d.proportionalBlock,rows,winner,margin:winner.share-rows[1].share});
  }
  const proportions={ldp:26.73,dpj:42.41,komei:11.45,jcp:7.03,sdp:4.27,pnp:1.73,your:4.27,other:2.11};
  const pr=[];
  for(const b of blocks){
    const votes={};
    for(const p of keys){
      const ratio=Math.max(.1,state.support[p])/config.parties[p].target;
      votes[p]=(b.baseShares?.[p]??proportions[p])*Math.pow(ratio,.85)*Math.exp(national[p]+regional[b.id][p]);
    }
    const allocation=dhondt(votes,b.seats),elected=[];
    for(const p of keys){
      prSeats[p]+=allocation[p];seats[p]+=allocation[p];
      const eligible=districts.filter(d=>d.block===b.id).flatMap(d=>d.rows.filter(c=>c.party===p&&c.dual&&!winnerIds.has(c.id)&&c.share>=10)
        .map(c=>({...c,lossRatio:c.share/d.winner.share}))).sort((a,b)=>b.lossRatio-a.lossRatio);
      for(let i=0;i<allocation[p];i++)elected.push(i<eligible.length?{party:p,name:eligible[i].name,id:eligible[i].id,type:'復活'}:
        {party:p,name:config.parties[p].name+'・比例単独枠',type:'比例単独枠'});
    }
    pr.push({block:b.id,allocation,elected});
  }
  return {turnout,seats,districtSeats,prSeats,districts,pr};
}
export function forecast(ds,blocks,config,state,runs=16){
  const totals=Object.fromEntries(config.order.filter(p=>p!=='none').map(p=>[p,0]));
  for(let i=0;i<runs;i++){
    const r=simulate(ds,blocks,config,state,(state.seed+i*7919)>>>0);
    for(const p of Object.keys(totals))totals[p]+=r.seats[p]/runs;
  }
  return totals;
}
