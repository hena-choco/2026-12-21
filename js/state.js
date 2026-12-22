import {campaignBonus} from './campaignPlan.js';
import {cabinetCatalogue,ABILITIES,canonicalName,gameAbilities,prCandidateId} from './politicians.js';
export const METRICS={unity:'党内結束度',clean:'クリーン度',urban:'都市部補正',rural:'地方補正',conservative:'保守層浸透',liberal:'リベラル結束'};
export const KEY='hatoyama-studio-v4';
export const PARTY={dpj:'民主',sdp:'社民',pnp:'国民新',ldp:'自民',komei:'公明',jcp:'共産',your:'みんな',daichi:'新党大地',nippon:'新党日本',hrp:'幸福',other:'その他/無所属'};
export const COLORS={dpj:'#CE2029',ldp:'#3CA324',komei:'#F55881',sdp:'#01A8EC',pnp:'#FFA500',nippon:'#9B3088',jcp:'#B22222',your:'#00A0E9',hrp:'#0168B7',daichi:'#008040',other:'#64748B'};
export function colorInk(hex){
  const [r,g,b]=[1,3,5].map(i=>{
    const c=parseInt(hex.slice(i,i+2),16)/255;
    return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
  });
  return .2126*r+.7152*g+.0722*b>.179?'#101522':'#FFFFFF';
}
export const group=p=>Object.hasOwn(PARTY,p)?p:'other';
export function createState(data){
  const cabinet=Object.fromEntries(data.cabinet.roles.map(r=>[r.id,r.default]));
  const districts={};
  for(const d of data.districts){
    const c=d.candidates.find(c=>c.party==='dpj');
    districts[d.districtId]={candidate:c?.id??null,focus:0,coalition:false,pr:c?.dual?'dual':'none'};
  }
  const state={version:4,cabinetSchema:6,phase:'prep',leader:'鳩山由紀夫',cabinet,cabinetAuto:{},districts,prOrder:{},campaign:[],extraCandidates:[],policyFocus:'balanced',speed:1,elapsed:0,paused:false,
    seed:Math.floor(Math.random()*2147483647),sound:false};
  resolveNextCabinet(state,data);return state;
}
const ROLE_SKILLS={
  vice:['leadership','policy'],internal:['base','policy'],justice:['integrity','policy'],
  foreign:['rhetoric','policy'],finance:['policy','integrity'],education:['policy','rhetoric'],
  health:['policy','leadership'],agriculture:['base','policy'],economy:['policy','funds'],
  infrastructure:['base','policy'],environment:['policy','rhetoric'],defense:['leadership','policy'],
  cabinet:['leadership','integrity'],safety:['integrity','leadership'],financial:['policy','integrity'],
  consumer:['rhetoric','integrity'],administration:['policy','leadership'],secretary:['leadership','base']
};
export function roleFit(person,id){
  if(!person)return 0;
  const skills=ROLE_SKILLS[id]??['leadership','policy'];
  return skills.reduce((n,k)=>n+(person.abilities?.[k]??0),0)/skills.length;
}
export function cabinetEffects(s,data){
  const metrics={unity:55,clean:60,urban:50,rural:50,conservative:50,liberal:50};
  const people=cabinetCatalogue(data,s),byName=new Map(people.map(p=>[canonicalName(p.name),p]));
  const lookup=n=>byName.get(canonicalName(n));
  const fields={unity:'leadership',clean:'integrity',urban:'rhetoric',rural:'base',conservative:'policy',liberal:'leadership'};
  let national=0,risk=0,urbanBonus=0,ruralBonus=0,conservativeBonus=0;
  const policyScores={economy:53,welfare:78,regional:65};
  const portfolio={finance:'economy',health:'welfare',agriculture:'regional',infrastructure:'regional'};
  const abilityTotals=Object.fromEntries(Object.keys(ABILITIES).map(k=>[k,0]));
  const experienceByName=new Map(data.districts.flatMap(d=>d.candidates.map(c=>[canonicalName(c.name),c.status])));
  for(const parties of Object.values(data.prLists??{}))for(const entries of Object.values(parties))
    for(const c of entries)if(!experienceByName.has(canonicalName(c.name)))experienceByName.set(canonicalName(c.name),c.status);
  let experiencePoints=0,experience=0;
  let count=0,fitTotal=0;
  for(const role of data.cabinet.roles){
    const person=lookup(s.cabinet[role.id]),baseline=lookup(role.default);
    if(!person){for(const k of Object.keys(metrics))metrics[k]-=2;risk+=1;continue;}
    const a=person.abilities,b=baseline?.abilities??Object.fromEntries(Object.keys(ABILITIES).map(k=>[k,60]));
    const status=experienceByName.get(canonicalName(person.name));
    if(person.chamber==='参議院'||status==='前'||status==='元')experience++;
    experiencePoints+=person.chamber==='参議院'?.85:status==='前'?.9:status==='元'?.65:.25;
    count++;const skill=role.skillRole??role.id,weight=role.kind==='deputy'?.35:1;
    const fit=roleFit(person,skill),baseFit=roleFit(baseline,skill),delta=fit-baseFit;
    fitTotal+=fit;
    for(const k of Object.keys(abilityTotals))abilityTotals[k]+=a[k];
    metrics.unity+=weight*delta/24;metrics.clean+=weight*delta/30;
    national+=weight*delta/100;risk-=weight*delta/35;
    for(const [k,field] of Object.entries(fields))metrics[k]+=weight*(a[field]-b[field])/9;
    const area=portfolio[skill];if(area)policyScores[area]+=weight*(a.policy-b.policy)*(area==='regional'?.5:1);
    national+=weight*(a.policy+a.rhetoric-b.policy-b.rhetoric)/100;
    risk+=weight*(b.integrity-a.integrity)/16;
  }
  const leader=lookup(s.leader),baseLeader=lookup('鳩山由紀夫');
  if(leader&&baseLeader){
    const a=leader.abilities,b=baseLeader.abilities;
    for(const [k,field] of Object.entries(fields))metrics[k]+=(a[field]-b[field])/4;
    national+=(a.rhetoric-b.rhetoric)/20;risk+=(b.integrity-a.integrity)/12;
  }
  for(const k of Object.keys(metrics))metrics[k]=Math.max(0,Math.min(100,metrics[k]));
  if(Object.hasOwn(policyScores,s.policyFocus))policyScores[s.policyFocus]=Math.min(100,policyScores[s.policyFocus]+8);
  const average=Object.fromEntries(Object.entries(abilityTotals).map(([k,v])=>[k,count?v/count:0]));
  const readiness=Math.max(0,Math.min(100,average.leadership*.25+average.policy*.2+average.integrity*.2+
    (leader?.abilities.leadership??0)*.2+experiencePoints/Math.max(1,data.cabinet.roles.length)*100*.15+
    ((count?fitTotal/count:0)-65)*.2));
  return {metrics,national,risk,urbanBonus,ruralBonus,conservativeBonus,policyScores,average,experience,readiness,roleFit:count?fitTotal/count:0};
}
export function candidatePool(data,s={}){
  const pool=new Map(data.districts.flatMap(d=>d.candidates.filter(c=>c.party==='dpj').map(c=>[c.id,{...c,origin:d.districtId}])));
  for(const [block,parties] of Object.entries(data.prLists??{})){
    (parties.dpj??[]).forEach((c,i)=>{
      if(c.dual)return;
      const id=prCandidateId(block,'dpj',i);
      pool.set(id,{id,name:c.name,party:'dpj',partyName:'民主党',status:c.status,baseSupport:32,dual:false,
        origin:null,profile:data.candidateProfiles?.[id],abilities:gameAbilities(id,c.status,c.name)});
    });
  }
  for(const c of s.extraCandidates??[])pool.set(c.id,c);
  return pool;
}
export function registerCandidate(s,data,name){
  name=String(name??'').trim();
  if(!name||name.length>40)return null;
  const key=canonicalName(name);
  if([...data.districts.flatMap(d=>d.candidates),...candidatePool(data,s).values(),...cabinetCatalogue(data)].some(c=>canonicalName(c.name)===key))return null;
  s.extraCandidates??=[];
  const id='custom-dpj-'+(s.extraCandidates.length+1);
  s.extraCandidates.push({id,name,party:'dpj',partyName:'民主党',status:'新',baseSupport:32,dual:true,
    origin:null,abilities:gameAbilities(id),custom:true});
  return id;
}
export function assignCandidate(s,data,districtId,candidateId,mode='swap'){
  const a=s.districts[districtId];if(!a)return;
  const previous=a.candidate;if(previous===candidateId)return;
  if(!candidateId&&previous){
    const d=data.districts.find(x=>x.districtId===districtId);
    if(!d.candidates.some(c=>c.party!=='dpj'&&!(a.withdrawn??[]).includes(c.id)))return;
  }
  if(candidateId&&!candidatePool(data,s).has(candidateId))return;
  if(candidateId){
    const other=Object.keys(s.districts).find(id=>id!==districtId&&s.districts[id].candidate===candidateId);
    if(other){
      const source=s.districts[other];
      source.withdrawn=(source.withdrawn??[]).filter(id=>id!==candidateId&&id!==previous);
      source.candidate=mode==='swap'?previous:null;source.pr=source.candidate?'dual':'none';
      if(!source.candidate){source.coalition=false;source.allianceChoice=null;source.focus=0;}
    }
  }
  a.candidate=candidateId;a.pr=candidateId?'dual':'none';a.withdrawn=(a.withdrawn??[]).filter(id=>id!==previous&&id!==candidateId);
  if(!candidateId){a.coalition=false;if(a.allianceChoice==='dpj')a.allianceChoice=null;a.focus=0;}
}
export function nextCabinetCandidates(data,s){
  const active=new Set(),pool=candidatePool(data,s),districtIds=new Set(data.districts.flatMap(d=>d.candidates.map(c=>c.id)));
  for(const a of Object.values(s.districts)){
    const c=pool.get(a.candidate);
    if(c&&!(a.withdrawn??[]).includes(c.id)&&(!a.allianceChoice||a.allianceChoice==='dpj'))active.add(canonicalName(c.name));
  }
  for(const [block,parties] of Object.entries(data.prLists??{}))(parties.dpj??[]).forEach((c,i)=>{
    if(!c.dual&&c.status==='前'&&!districtIds.has(prCandidateId(block,'dpj',i)))active.add(canonicalName(c.name));
  });
  for(const c of data.senateMembers??data.cabinetMembers?.filter(p=>p.chamber==='参議院')??[])
    if(c.party==='dpj')active.add(canonicalName(c.name));
  const seen=new Set();
  return cabinetCatalogue(data,s).filter(c=>{
    const key=canonicalName(c.name);
    if(!active.has(key)||seen.has(key))return false;
    seen.add(key);return true;
  });
}
export function resolveNextCabinet(s,data){
  s.cabinetAuto??={};
  const eligible=new Map(nextCabinetCandidates(data,s).map(c=>[canonicalName(c.name),c.name]));
  const used=new Set([canonicalName(s.leader)]),roles=data.cabinet.roles,assigned={};
  for(const role of roles){
    if(s.cabinetAuto[role.id]!==false)continue;
    const current=s.cabinet[role.id],key=canonicalName(current);
    if(!current){assigned[role.id]=null;continue;}
    if(eligible.has(key)&&!used.has(key)){assigned[role.id]=eligible.get(key);used.add(key);}
    else s.cabinetAuto[role.id]=true;
  }
  for(const role of roles){
    if(Object.hasOwn(assigned,role.id))continue;
    const key=canonicalName(role.default);
    if(eligible.has(key)&&!used.has(key)){assigned[role.id]=eligible.get(key);used.add(key);}
  }
  for(const role of roles){
    if(Object.hasOwn(assigned,role.id))continue;
    const key=(role.fallbacks??[]).map(canonicalName).find(k=>eligible.has(k)&&!used.has(k));
    assigned[role.id]=key?eligible.get(key):null;
    if(key)used.add(key);
  }
  s.cabinet=assigned;return s;
}
export function hydrateCabinet(s,data){
  s.cabinet??={};s.extraCandidates??=[];s.prOrder??={};
  if(s.cabinetSchema!==6){
    const old=s.cabinet;s.cabinet={};s.cabinetAuto={};
    for(const role of data.cabinet.roles){
      const current=old[role.id]??(role.id==='vice'?old.vice1:null);
      s.cabinet[role.id]=current??role.default;
      s.cabinetAuto[role.id]=!current||canonicalName(current)===canonicalName(role.default);
    }
    s.cabinetSchema=6;
  }
  if(!cabinetCatalogue(data,s).some(p=>canonicalName(p.name)===canonicalName(s.leader)))s.leader='鳩山由紀夫';
  return resolveNextCabinet(s,data);
}
export function setPriority(s,data,id,mode){
  const a=s.districts[id];if(!a?.candidate)return;
  if(mode==='priority'){
    const block=data.districts.find(d=>d.districtId===id).proportionalBlock;
    for(const d of data.districts)if(d.proportionalBlock===block&&s.districts[d.districtId].pr==='priority')s.districts[d.districtId].pr='dual';
  }
  a.pr=mode;
}
export function districtNominees(d,s,pool){
  return d.candidates.filter(c=>c.party!=='dpj').concat(
    s.districts[d.districtId]?.candidate?[pool.get(s.districts[d.districtId].candidate)].filter(Boolean):[]);
}
// Candidates can be individually withdrawn and restored.
export function setRunning(s,data,id,candidateId,running){
  const d=data.districts.find(x=>x.districtId===id),a=s.districts[id];
  if(!d||!a)return;
  const candidates=districtNominees(d,s,candidatePool(data,s));
  const c=candidates.find(x=>x.id===candidateId);
  if(!c)return;
  const withdrawn=new Set(a.withdrawn??[]);
  const old=a.allianceChoice??(a.coalition?'dpj':null);
  if(old)for(const x of candidates)if(['dpj','sdp','pnp'].includes(x.party)&&x.party!==old)withdrawn.add(x.id);
  a.allianceChoice=null;a.coalition=false;
  if(!running&&candidates.filter(x=>x.id!==candidateId&&!withdrawn.has(x.id)).length===0)return false;
  if(running)withdrawn.delete(candidateId);else withdrawn.add(candidateId);
  a.withdrawn=[...withdrawn];return true;
}
export function coalitionAvailable(d){return d.candidates.some(c=>c.party==='sdp'||c.party==='pnp');}
export function probability(d,s,context){
  const weights=makeWeights(d,s,context);
  const dp=weights.find(c=>c.party==='dpj')?.weight??0;
  const rival=Math.max(0,...weights.filter(c=>c.party!=='dpj').map(c=>c.weight));
  return dp===0?0:1/(1+Math.exp(-(dp-rival)/5));
}
export const POLICY={balanced:'均衡',economy:'経済・雇用',welfare:'社会保障',regional:'地方・社会基盤'};
export function policyFit(d,context){
  const needs=d.policyNeeds??context.needs.get(d.prefecture)??{economy:34,welfare:33,regional:33};
  const score=Object.keys(needs).reduce((sum,k)=>sum+needs[k]*(context.effects.policyScores[k]??60)/100,0);
  return Math.round(score*100+1e-8)/100;
}
export function makeWeights(d,s,context){
  const a=s.districts[d.districtId],pool=context.pool,fx=context.effects;
  const original=d.candidates.find(c=>c.party==='dpj');
  const unified=a.allianceChoice??(a.coalition?'dpj':null);
  const personal=c=>{
    const b=c.abilities;if(!b)return 0;
    return (b.base-65)*.045+(b.funds-65)*.025+(b.rhetoric-65)*.035*d.urbanIndex+
      (b.integrity-65)*.025+(b.policy-65)*.025;
  };
  const withdrawn=d.candidates.filter(c=>['dpj','sdp','pnp'].includes(c.party)&&c.party!==unified);
  const transfer=unified?withdrawn.reduce((n,c)=>n+c.baseSupport*.45,0):0;
  const withdrawnIds=new Set(a.withdrawn??[]);
  const rows=d.candidates.filter(c=>c.party!=='dpj'&&!withdrawnIds.has(c.id)&&(!unified||!['sdp','pnp'].includes(c.party)||c.party===unified))
    .map(c=>({...c,weight:Math.max(.3,c.baseSupport+personal(c)+campaignBonus(s,c.party,d.prefecture)+(unified===c.party?transfer:0))}));
  if(a.candidate&&!withdrawnIds.has(a.candidate)&&(!unified||unified==='dpj')){
    const person=pool.get(a.candidate);
    if(person){
      const moved=person.origin!==d.districtId;
      const relocation=moved?(2*d.urbanIndex-3*d.ruralIndex):0;
      const campaign=campaignBonus(s,'dpj',d.prefecture);
      const urban=fx.metrics.urban-50,rural=fx.metrics.rural-50;
      const social=(fx.metrics.conservative+fx.metrics.liberal-100)*.025;
      const bonus=personal(person)-8+(policyFit(d,context)-60)*.08+fx.national+(fx.metrics.unity-75)*.03+(fx.metrics.clean-75)*.025*d.urbanIndex+(urban*.08+fx.urbanBonus)*d.urbanIndex+(rural*.08+fx.ruralBonus)*d.ruralIndex+social+fx.conservativeBonus*.2-fx.risk*.12+
        (a.focus===1?4:a.focus===2?8:0)+(unified==='dpj'?transfer:0)+campaign+relocation;
      rows.push({...person,weight:Math.max(.3,(original?.baseSupport??32)* (moved?.96:1)+bonus)});
    }
  }
  return rows.map(c=>({...c,weight:Math.max(.1,c.weight)}));
}
export function contextFor(s,data){return {data,pool:candidatePool(data,s),effects:cabinetEffects(s,data),needs:new Map(data.prefectures.map(p=>[p.name,p.policyNeeds]))};}
export function readSave(){
  try{
    const current=JSON.parse(localStorage.getItem(KEY));
    if(current?.version===4)return current;
    const old=JSON.parse(localStorage.getItem('hatoyama-studio-v3'));
    if(old?.version!==3)return null;
    // The old live model cannot be replayed by the new engine.
    return {...old,version:4,phase:['live','result','closing'].includes(old.phase)?'campaign':old.phase,
      elapsed:0,paused:false,pins:[],handledAlerts:[],pendingAlert:null};
  }catch{return null;}
}
export function save(s){try{localStorage.setItem(KEY,JSON.stringify(s));return true;}catch{return false;}}
