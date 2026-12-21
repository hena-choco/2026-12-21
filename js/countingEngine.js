import {canonicalName} from './politicians.js';
import {contextFor,makeWeights,group,PARTY} from './state.js';

export function random(seed){
  let n=seed>>>0;
  return ()=>{n=(n+0x6D2B79F5)>>>0;let t=n;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function callTime(margin,r){
  const bands=[[.18,0,0],[.12,5,30],[.07,35,90],[.03,95,180],[.01,185,290],[0,300,360]];
  const [,lo,hi]=bands.find(([min])=>margin>=min)||bands.at(-1);
  return lo===hi?lo:lo+Math.floor(r()*(hi-lo+1));
}
export function dhondt(votes,seats){
  const a=Object.fromEntries(Object.keys(votes).map(p=>[p,0]));
  for(let i=0;i<seats;i++){
    const p=Object.keys(votes).filter(k=>votes[k]>0).sort((x,y)=>votes[y]/(a[y]+1)-votes[x]/(a[x]+1)||votes[y]-votes[x]||x.localeCompare(y))[0];
    if(!p)break;a[p]++;
  }
  return a;
}
export function calculate(data,state,seed=state.seed,preview=false){
  const r=random(seed),ctx=contextFor(state,data),districts=[],calls=[],winners=new Set();
  const keys=Object.keys(PARTY),districtSeats=Object.fromEntries(keys.map(p=>[p,0])),prSeats={...districtSeats};
  const former=new Set(Object.keys(data.formerMinisters??{}).map(canonicalName));
  for(const d of data.districts){
    const rows=makeWeights(d,state,ctx);
    const totalBase=d.candidates.reduce((n,c)=>n+(c.votes||0),0)||300000;
    const total=Math.round(totalBase*(preview?1:.97+r()*.06));
    const weights=rows.map(c=>({...c,w:Math.max(.01,c.weight+(preview?0:(r()-.5)*4))}));
    const sum=weights.reduce((n,c)=>n+c.w,0);
    const votes=weights.map(c=>({...c,finalVotes:Math.round(total*c.w/sum)})).sort((a,b)=>b.finalVotes-a.finalVotes);
    votes[0].finalVotes+=total-votes.reduce((n,c)=>n+c.finalVotes,0);
    const margin=(votes[0].finalVotes-(votes[1]?.finalVotes||0))/total;
    const time=callTime(margin,r);
    const end=Math.min(360,Math.max(time+12,Math.round(time+35+d.urban*40+r()*25)));
    const item={id:d.districtId,pref:d.prefecture,block:d.proportionalBlock,name:d.districtName,total,rows:votes,margin,call:time,end,seed:r(),winner:votes[0]};
    districts.push(item);winners.add(item.winner.id);
    districtSeats[group(item.winner.party)]++;
    calls.push({time,id:item.id,party:group(item.winner.party),type:'district',name:item.winner.name,districtName:item.name,partyName:item.winner.partyName,
      losers:votes.slice(1).map(c=>c.name),
      defeated:votes.slice(1).filter(c=>former.has(canonicalName(c.name))).map(c=>({name:c.name,partyName:c.partyName})),
      pref:item.pref,margin});
  }
  const pr=[];
  // Proportional votes are modeled independently of district votes.
  const base={dpj:42.41,ldp:26.73,komei:11.45,jcp:7.03,sdp:4.27,pnp:1.73,your:4.27,other:2.11};
  for(const b of data.blocks){
    const local=districts.filter(d=>d.block===b.id),votes={};
    for(const p of keys){
      const regional=b.baseShares?.[p]??base[p];
      const dp=p==='dpj'?ctx.effects.national*.35+state.campaign.filter(c=>c.kind==='block'?c.id===b.id:local.some(d=>d.pref===c.id)).length*.6:0;
      votes[p]=Math.max(.01,regional+dp+(preview?0:(r()-.5)*.35));
    }
    const allocation=dhondt(votes,b.seats),elected=[];
    for(const p of keys){
      prSeats[p]+=allocation[p];
      const eligible=local.flatMap(d=>d.rows.filter(c=>c.party===p&&!winners.has(c.id)&&c.finalVotes/d.total>=.1&&
        (p==='dpj'?state.districts[d.id].pr!=='none'&&state.districts[d.id].candidate===c.id:c.dual))
        .map(c=>({...c,ratio:c.finalVotes/d.winner.finalVotes,priority:p==='dpj'&&state.districts[d.id].pr==='priority'})))
        .sort((a,b)=>Number(b.priority)-Number(a.priority)||b.ratio-a.ratio||a.id.localeCompare(b.id));
      for(let i=0;i<allocation[p];i++)elected.push(i<eligible.length?{party:p,name:eligible[i].name,id:eligible[i].id,type:'比例復活',ratio:eligible[i].ratio,priority:eligible[i].priority}:
        {party:p,name:PARTY[p]+' 比例単独枠',type:'比例当選',ratio:0,priority:false});
    }
    const ready=Math.max(150,...local.map(d=>d.call));
    const time=Math.min(360,ready+Math.floor(r()*Math.max(1,Math.min(20,361-ready))));
    pr.push({id:b.id,name:b.name,allocation,elected,time});
    const ordered=[...elected].sort((a,b)=>Number(b.priority)-Number(a.priority)||b.ratio-a.ratio);
    ordered.forEach((person,i)=>{
      const at=Math.min(360,time+Math.floor(i/Math.max(1,ordered.length)*Math.min(12,360-time)));
      calls.push({time:at,id:b.id+'-pr-'+i,block:b.id,type:'prSeat',party:person.party,
        name:person.name,blockName:b.name,partyName:PARTY[person.party],kind:person.type});
    });
  }
  calls.sort((a,b)=>a.time-b.time||Number(a.type==='prSeat')-Number(b.type==='prSeat'));
  const seats=Object.fromEntries(keys.map(p=>[p,districtSeats[p]+prSeats[p]]));
  return {districts,pr,calls,districtSeats,prSeats,seats,context:ctx.effects};
}
export function provisional(d,t){
  const progress=t>=360?1:clamp(Math.pow(Math.max(0,t)/d.end, .88+d.seed*.24),0,1);
  const close=clamp(1-d.margin/.06,0,1);
  const rows=d.rows.map((c,i)=>{
    let bias=0;
    if(i<2)bias=(i===0?-1:1)*close*(.04+.10*Math.sin(progress*11+d.seed*6))*(1-progress);
    if(t>=d.call)bias=0;
    const votes=clamp(Math.round(c.finalVotes*progress*(1+bias)),0,c.finalVotes);
    return {...c,votes};
  });
  const total=rows.reduce((n,c)=>n+c.votes,0);
  return {progress,rows:rows.map(c=>({...c,share:total?c.votes/total*100:0})).sort((a,b)=>b.votes-a.votes)};
}
export function totalsAt(result,t){
  const seats=Object.fromEntries(Object.keys(PARTY).map(p=>[p,0])),called=new Map(),pr=new Set();
  const events=result.calls.filter(c=>c.time<=t);
  for(const e of events){
    if(e.type==='district'){seats[e.party]++;called.set(e.id,e);}
    else if(e.type==='prSeat'){pr.add(e.block);seats[e.party]++;}
  }
  return {seats,called,pr,events};
}
export function clockLabel(minutes){
  const m=1200+Math.min(360,Math.floor(minutes));
  return String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
}
export class CountClock{
  constructor(elapsed=0,speed=1,paused=false,now=()=>performance.now()){
    this.elapsed=elapsed;this.speed=speed;this.paused=paused;this.now=now;this.last=now();
  }
  tick(){const n=this.now(),delta=Math.max(0,n-this.last);this.last=n;if(!this.paused)this.elapsed=Math.min(360,this.elapsed+delta/1000*this.speed);return this.elapsed;}
  control(speed,paused){this.tick();this.speed=speed;this.paused=paused;return this.elapsed;}
}
