import {RIVAL_PARTIES} from './campaignPlan.js';
import {canonicalName,prCandidateId} from './politicians.js';
import {contextFor,makeWeights,group,PARTY} from './state.js';

export const COUNTING_CONFIG={
  baseMinutesPerRealSecond:0.1,startMinutes:0,endMinutes:360,
  swingAmplitude:0.08,lateUpsideChance:0.22,earlyCallMarginThreshold:0.16,
  minLockProgress:0.35,tieBreakJitter:0.025
};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function random(seed){
  let n=seed>>>0;
  return ()=>{n=(n+0x6D2B79F5)>>>0;let t=n;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};
}
const noise=r=>(r()+r()+r()-1.5);
const empty=()=>Object.fromEntries(Object.keys(PARTY).map(p=>[p,0]));
export function dhondt(votes,seats,caps={}){
  const a=Object.fromEntries(Object.keys(votes).map(p=>[p,0]));
  for(let i=0;i<seats;i++){
    const p=Object.keys(votes).filter(k=>votes[k]>0&&a[k]<(caps[k]??Infinity)).sort((x,y)=>votes[y]/(a[y]+1)-votes[x]/(a[x]+1)||votes[y]-votes[x]||x.localeCompare(y))[0];
    if(!p)break;a[p]++;
  }
  return a;
}
function normalize(values){
  const positive=values.map(v=>Math.max(.0001,v)),sum=positive.reduce((a,b)=>a+b,0);
  return positive.map(v=>v/sum);
}
function districtData(data,state){
  const ctx=contextFor(state,data);
  return {ctx,districts:data.districts.map(d=>{
    const rows=makeWeights(d,state,ctx),total=d.candidates.reduce((n,c)=>n+(c.votes||0),0)||300000;
    const base=normalize(rows.map(c=>c.weight));
    return {id:d.districtId,pref:d.prefecture,block:d.proportionalBlock,name:d.districtName,
      urban:d.urbanIndex??d.urban,total,rows:rows.map(c=>({...c})),base,shares:[...base],
      call:null,margin:0,winner:null,progress:0,lastLeader:null,lastFlip:-30,lateApplied:false};
  })};
}
function rankDistrict(d){
  d.rows=d.rows.map((c,i)=>({...c,share:d.shares[i],finalVotes:Math.round(d.total*d.shares[i])}));
  const ranked=[...d.rows].sort((a,b)=>b.share-a.share||a.id.localeCompare(b.id));
  ranked[0].finalVotes+=d.total-ranked.reduce((n,c)=>n+c.finalVotes,0);
  d.winner=ranked[0];d.margin=ranked[0].share-(ranked[1]?.share||0);
  return ranked;
}
function prVotes(block,ctx,state,swing=0){
  const base={dpj:42.41,ldp:26.73,komei:11.45,jcp:7.03,sdp:4.27,pnp:1.73,your:4.27,other:2.11};
  const v={...base,...block.baseShares};
  // List availability and small-party shares are scenario estimates.
  const nipponBlocks=['north-kanto','south-kanto','tokyo','hokuriku-shinetsu','tokai','kinki'];
  const small={daichi:block.id==='hokkaido'?13.44:0,
    nippon:nipponBlocks.includes(block.id)?(block.id==='tokyo'?2:1.2):0,
    hrp:.65,other:.1};
  const major=['dpj','ldp','komei','jcp','sdp','pnp','your'];
  const sum=major.reduce((n,p)=>n+v[p],0),remaining=100-Object.values(small).reduce((a,b)=>a+b,0);
  for(const p of major)v[p]=v[p]/sum*remaining;
  Object.assign(v,small);
  const local=dataBlock=>state.campaign.filter(c=>c.kind==='block'?c.id===dataBlock.id:dataBlock.prefectures.includes(c.id)).length;
  v.dpj=Math.max(.01,v.dpj+ctx.effects.national*.35+local(block)*.6+swing*45);
  for(const p of RIVAL_PARTIES){
    const visits=(state.rivalCampaign?.[p]??[]).filter(pref=>block.prefectures.includes(pref)).length;
    if(visits)v[p]=Math.max(0,(v[p]||0)+visits*.6);
  }
  v.ldp=Math.max(.01,v.ldp-swing*30);
  return Object.fromEntries(Object.keys(PARTY).map(p=>[p,Math.max(0,v[p]||0)]));
}
export function proportional(block,districts,state,ctx,lists,swing=0){
  const local=districts.filter(d=>d.block===block.id);
  const winners=new Set(districts.map(d=>d.winner.id));
  const rows=new Map(local.flatMap(d=>d.rows.map(c=>[c.id,{c,d}])));
  const nominated=new Set(Object.values(state.districts).map(a=>a.candidate).filter(Boolean));
  const eligible={};
  for(const p of Object.keys(PARTY)){
    const entries=lists?.[block.id]?.[p]??[], candidates=[], seen=new Set();
    for(const [index,e] of entries.entries()){
      if(!e.dual){
        if(p==='dpj'&&nominated.has(prCandidateId(block.id,p,index)))continue;
        candidates.push({name:e.name,id:prCandidateId(block.id,p,index),rank:e.rank,index,type:'比例単独',ratio:0,priority:false});
        continue;
      }
      const pair=rows.get(e.candidateId);
      if(!pair)continue;
      const {c,d}=pair;
      if(winners.has(c.id)||c.finalVotes/d.total<.1)continue;
      const setting=p==='dpj'?state.districts[d.id]:null;
      if(setting&&(setting.candidate!==c.id||setting.pr==='none'))continue;
      seen.add(c.id);
      candidates.push({name:c.name,id:c.id,rank:e.rank,index,type:'比例復活',ratio:c.finalVotes/d.winner.finalVotes,
        priority:setting?.pr==='priority'});
    }
    // Newly nominated or moved candidates can be added to the Democratic list.
    if(p==='dpj')for(const d of local){
      const setting=state.districts[d.id],c=d.rows.find(c=>c.id===setting.candidate);
      if(!c||seen.has(c.id)||setting.pr==='none'||winners.has(c.id)||c.finalVotes/d.total<.1)continue;
      candidates.push({name:c.name,id:c.id,rank:1000,index:0,type:'比例復活',
        ratio:c.finalVotes/d.winner.finalVotes,priority:setting.pr==='priority'});
    }
    candidates.sort((a,b)=>Number(b.priority)-Number(a.priority)||a.rank-b.rank||b.ratio-a.ratio||a.index-b.index);
    eligible[p]=candidates;
  }
  const caps=Object.fromEntries(Object.entries(eligible).map(([p,cs])=>[p,cs.length]));
  const allocation=dhondt(prVotes(block,ctx,state,swing),block.seats,caps),elected=[];
  for(const p of Object.keys(PARTY))for(const c of eligible[p].slice(0,allocation[p]))elected.push({...c,party:p});
  return {id:block.id,name:block.name,allocation,elected};
}
export function previewElection(data,state){
  const {ctx,districts}=districtData(data,state),districtSeats=empty(),prSeats=empty();
  for(const d of districts){rankDistrict(d);districtSeats[group(d.winner.party)]++;}
  const pr=data.blocks.map(b=>proportional(b,districts,state,ctx,data.prLists));
  for(const b of pr)for(const p of Object.keys(PARTY))prSeats[p]+=b.allocation[p];
  const seats=Object.fromEntries(Object.keys(PARTY).map(p=>[p,districtSeats[p]+prSeats[p]]));
  return {districts,pr,districtSeats,prSeats,seats,calls:[],events:[],context:ctx.effects};
}
function progressAt(d,t){
  if(t>=360)return 1;
  return clamp(Math.pow(Math.max(0,t)/360,.72+d.urban*.32+d.pace*.15),0,1);
}
function lockThreshold(margin){
  if(margin>=.16)return COUNTING_CONFIG.minLockProgress;
  if(margin>=.10)return .42;
  if(margin>=.06)return .55;
  if(margin>=.035)return .70;
  if(margin>=.02)return .82;
  return .92;
}
export class BroadcastEngine{
  constructor(data,state,seed=state.seed){
    this.data=data;this.state=state;this.r=random(seed);this.minute=-1;
    const {ctx,districts}=districtData(data,state);this.ctx=ctx;this.districts=districts;
    this.former=new Set(Object.keys(data.formerMinisters??{}).map(canonicalName));
    this.formerTitles=new Map(Object.entries(data.formerMinisterTitles??{}).map(([n,t])=>[canonicalName(n),t]));
    this.cabinetNames=new Map();
    if(state.leader)this.cabinetNames.set(canonicalName(state.leader),'内閣総理大臣候補');
    for(const role of data.cabinet.roles){
      const name=state.cabinet[role.id];
      if(name&&role.kind!=='party')this.cabinetNames.set(canonicalName(name),role.name);
    }
    this.regions=new Map(data.blocks.map(b=>[b.id,noise(this.r)*COUNTING_CONFIG.swingAmplitude*.55]));
    for(const d of districts){
      d.pace=this.r();d.drift=noise(this.r)*.025;d.local=noise(this.r)*.025;
    }
    this.result={districts,pr:[],calls:[],events:[],districtSeats:empty(),prSeats:empty(),seats:empty(),context:ctx.effects};
    this.advance(0);
  }
  lock(d,ranked,t){
    d.call=t;d.progress=progressAt(d,t);d.winner=ranked[0];
    const party=group(d.winner.party);this.result.districtSeats[party]++;
    const e={time:t,id:d.id,party,type:'district',candidateId:d.winner.id,name:d.winner.name,districtName:d.name,partyName:d.winner.partyName,
      pref:d.pref,margin:d.margin,losers:ranked.slice(1).map(c=>c.name),
      defeated:ranked.slice(1).filter(c=>this.former.has(canonicalName(c.name))).map(c=>({name:c.name,partyName:c.partyName,title:this.formerTitles.get(canonicalName(c.name))??'国務大臣'})),
      cabinetDefeated:ranked.slice(1).filter(c=>this.cabinetNames.has(canonicalName(c.name))).map(c=>({
        name:c.name,partyName:c.partyName,role:this.cabinetNames.get(canonicalName(c.name))}))};
    this.result.calls.push(e);this.result.events.push(e);
  }
  step(t){
    const r=this.r,cfg=COUNTING_CONFIG;
    const stage=t<60?'early':t<210?'middle':'late';
    const persistence=stage==='early'?.90:stage==='middle'?.82:.87;
    const intensity=t===0?.12:stage==='early'?.14:stage==='middle'?.30:.24;
    for(const [id,old] of this.regions){
      this.regions.set(id,clamp(old*(t===0?1:persistence)+noise(r)*cfg.swingAmplitude*intensity,-cfg.swingAmplitude,cfg.swingAmplitude));
    }
    for(const d of this.districts){
      if(d.call!==null){d.progress=progressAt(d,t);continue;}
      const region=this.regions.get(d.block)||0,progress=progressAt(d,t);
      d.local=d.local*.82+noise(r)*cfg.tieBreakJitter*.30;
      const swing=region*(.45+d.urban*.8)+d.drift+d.local*(1-progress*.5);
      const values=d.base.map((v,i)=>{
        const p=group(d.rows[i].party);
        return v+(p==='dpj'?swing:p==='ldp'?-swing*.75:-swing*.08);
      });
      d.shares=normalize(values);
      let ranked=rankDistrict(d);
      if(t>=210&&!d.lateApplied){
        d.lateApplied=true;
        if(d.margin<.065&&r()<cfg.lateUpsideChance){
          const first=d.rows.findIndex(c=>c.id===ranked[0].id),second=d.rows.findIndex(c=>c.id===ranked[1].id);
          const push=(.02+r()*.045)*(r()<.68?1:-1);
          d.drift-=push;d.shares[first]-=push;d.shares[second]+=push;d.shares=normalize(d.shares);ranked=rankDistrict(d);
        }
      }
      d.progress=progress;
      if(d.lastLeader&&d.lastLeader!==ranked[0].id&&progress>.08&&t-d.lastFlip>=15){
        const old=d.rows.find(c=>c.id===d.lastLeader);
        this.result.events.push({time:t,type:'reversal',id:d.id,districtName:d.name,pref:d.pref,
          name:ranked[0].name,partyName:ranked[0].partyName,previousName:old?.name||'',margin:d.margin});
        d.lastFlip=t;
      }
      d.lastLeader=ranked[0].id;
      const zero=t===0&&d.margin>=cfg.earlyCallMarginThreshold&&r()<clamp(.50+(d.margin-cfg.earlyCallMarginThreshold)*4,.50,.95);
      const confidence=d.margin>Math.max(.012,(1-progress)*.055);
      if(zero||t===360||(t>0&&progress>=lockThreshold(d.margin)&&confidence))this.lock(d,ranked,t);
    }
    for(const block of this.data.blocks){
      if(this.result.pr.some(b=>b.id===block.id))continue;
      const local=this.districts.filter(d=>d.block===block.id);
      if(t<150||local.some(d=>d.call===null))continue;
      const pr=proportional(block,this.districts,this.state,this.ctx,this.data.prLists,this.regions.get(block.id)||0);
      this.result.pr.push(pr);
      for(const [i,c] of [...pr.elected].sort((a,b)=>Number(b.priority)-Number(a.priority)||b.ratio-a.ratio).entries()){
        const p=c.party;this.result.prSeats[p]++;
        const e={time:t,id:block.id+'-pr-'+i,block:block.id,type:'prSeat',candidateId:c.id,party:p,name:c.name,blockName:block.name,partyName:PARTY[p],kind:c.type};
        this.result.calls.push(e);this.result.events.push(e);
      }
    }
    for(const p of Object.keys(PARTY))this.result.seats[p]=this.result.districtSeats[p]+this.result.prSeats[p];
  }
  advance(target){
    const end=clamp(Math.floor(target),0,360);
    while(this.minute<end){this.minute++;this.step(this.minute);}
    return this.result;
  }
  finish(){return this.advance(360);}
}
export function calculate(data,state,seed=state.seed,preview=false){
  return preview?previewElection(data,state):new BroadcastEngine(data,state,seed).finish();
}
export function provisional(d,t){
  const progress=progressAt(d,t);
  const rows=d.rows.map((c,i)=>{
    const votes=clamp(Math.round(d.total*d.shares[i]*progress),0,d.total);
    return {...c,votes};
  });
  const total=rows.reduce((n,c)=>n+c.votes,0);
  return {progress,rows:rows.map(c=>({...c,share:total?c.votes/total*100:0})).sort((a,b)=>b.votes-a.votes)};
}
export function totalsAt(result,t){
  const seats=empty(),called=new Map(),pr=new Set(),events=result.calls.filter(c=>c.time<=t);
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
  tick(){const n=this.now(),delta=Math.max(0,n-this.last);this.last=n;
    if(!this.paused)this.elapsed=Math.min(360,this.elapsed+delta/1000*this.speed*COUNTING_CONFIG.baseMinutesPerRealSecond);
    return this.elapsed;
  }
  control(speed,paused){this.tick();this.speed=speed;this.paused=paused;return this.elapsed;}
}
