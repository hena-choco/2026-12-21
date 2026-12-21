import {cabinetCatalogue,roleEffect} from './politicians.js';
export const METRICS={unity:'党内結束度',clean:'クリーン度',urban:'都市部補正',rural:'地方補正',conservative:'保守層浸透',liberal:'リベラル結束'};
export const KEY='hatoyama-studio-v4';
export const PARTY={dpj:'民主',ldp:'自民',komei:'公明',your:'みんな',pnp:'国民新',daichi:'新党大地',nippon:'新党日本',jcp:'共産',sdp:'社民',hrp:'幸福',other:'その他/無所属'};
export const COLORS={dpj:'#2563eb',ldp:'#16a34a',komei:'#eab308',your:'#38bdf8',pnp:'#b65b3c',daichi:'#a855f7',nippon:'#0d9488',jcp:'#b91c45',sdp:'#db498e',hrp:'#b49a54',other:'#64748b'};
export const group=p=>Object.hasOwn(PARTY,p)?p:'other';
export function createState(data){
  const defaults=['小沢一郎','藤井裕久','岡田克也','長妻昭','赤松広隆','前原誠司','平野博文'];
  const cabinet=Object.fromEntries(data.cabinet.roles.map((r,i)=>[r.id,defaults[i]??r.candidates[0].name]));
  const districts={};
  for(const d of data.districts){
    const c=d.candidates.find(c=>c.party==='dpj');
    districts[d.districtId]={candidate:c?.id??null,focus:0,coalition:false,pr:c?.dual?'dual':'none'};
  }
  return {version:4,phase:'prep',leader:'鳩山由紀夫',cabinet,districts,campaign:[],policyFocus:'balanced',pins:[],handledAlerts:[],pendingAlert:null,speed:1,elapsed:0,paused:false,
    seed:Math.floor(Math.random()*2147483647),sound:false};
}
export function cabinetEffects(s,data){
  const metrics={unity:55,clean:60,urban:50,rural:50,conservative:50,liberal:50};
  let national=0,risk=0,costFactor=1,urbanBonus=0,ruralBonus=0,conservativeBonus=0;
  const policyScores={economy:60,welfare:60,regional:60};
  const people=cabinetCatalogue(data);
  for(const role of data.cabinet.roles){
    const c=roleEffect(role,s.cabinet[role.id],people);if(!c)continue;
    const ability=people.find(p=>p.name===s.cabinet[role.id])?.abilities.policy??60;
    const area={finance:'economy',health:'welfare',agriculture:'regional',infrastructure:'regional'}[role.id];
    if(area)policyScores[area]+=(ability-60)*(area==='regional'?.5:1);
    for(const k of Object.keys(metrics))metrics[k]+=c.metrics[k]||0;
    national+=c.national||0;risk+=c.risk||0;costFactor*=c.costFactor||1;
    urbanBonus+=c.urban||0;ruralBonus+=c.rural||0;conservativeBonus+=c.conservative||0;
  }
  if(s.leader!=='鳩山由紀夫'){
    const leader=people.find(c=>c.name===s.leader);
    if(leader){metrics.unity+=(leader.abilities.leadership-60)/4;metrics.clean+=(leader.abilities.integrity-60)/4;national+=(leader.abilities.rhetoric-60)/20;}
  }
  for(const k of Object.keys(metrics))metrics[k]=Math.max(0,Math.min(100,metrics[k]));
  if(Object.hasOwn(policyScores,s.policyFocus))policyScores[s.policyFocus]=Math.min(100,policyScores[s.policyFocus]+8);
  return {metrics,national,risk,costFactor,urbanBonus,ruralBonus,conservativeBonus,policyScores};
}
export function cost(s,data){
  let total=s.leader==='鳩山由紀夫'?0:2;const factor=cabinetEffects(s,data).costFactor;
  const defaults=['小沢一郎','藤井裕久','岡田克也','長妻昭','赤松広隆','前原誠司','平野博文'];
  data.cabinet.roles.forEach((r,i)=>{if(s.cabinet[r.id]!==defaults[i])total+=2;});
  for(const d of data.districts){
    const a=s.districts[d.districtId],original=d.candidates.find(c=>c.party==='dpj');
    total+=(a.focus===1?3:a.focus===2?7:0);
    if(a.coalition)total+=4*factor;
    if(a.candidate!==(original?.id??null))total+=3*factor;
    if(a.pr==='priority')total+=2;
  }
  return Math.round(total*10)/10;
}
export function candidatePool(data){return new Map(data.districts.flatMap(d=>d.candidates.filter(c=>c.party==='dpj').map(c=>[c.id,{...c,origin:d.districtId}])));}
export function assignCandidate(s,data,districtId,candidateId){
  const a=s.districts[districtId];if(!a)return;
  const previous=a.candidate;if(previous===candidateId)return;
  if(candidateId&&!candidatePool(data).has(candidateId))return;
  if(candidateId){
    const other=Object.keys(s.districts).find(id=>id!==districtId&&s.districts[id].candidate===candidateId);
    if(other){s.districts[other].candidate=previous;s.districts[other].pr=previous?'dual':'none';if(!previous)s.districts[other].coalition=false;}
  }
  a.candidate=candidateId;a.pr=candidateId?'dual':'none';if(!candidateId){a.coalition=false;a.focus=0;}
}
export function setPriority(s,data,id,mode){
  const a=s.districts[id];if(!a?.candidate)return;
  if(mode==='priority'){
    const block=data.districts.find(d=>d.districtId===id).proportionalBlock;
    for(const d of data.districts)if(d.proportionalBlock===block&&s.districts[d.districtId].pr==='priority')s.districts[d.districtId].pr='dual';
  }
  a.pr=mode;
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
  const needs=context.needs.get(d.prefecture)??{economy:34,welfare:33,regional:33};
  return Object.keys(needs).reduce((sum,k)=>sum+needs[k]*(context.effects.policyScores[k]??60)/100,0);
}
export function makeWeights(d,s,context){
  const a=s.districts[d.districtId],pool=context.pool,fx=context.effects;
  const original=d.candidates.find(c=>c.party==='dpj');
  const rows=d.candidates.filter(c=>c.party!=='dpj'&&!(a.coalition&&['sdp','pnp'].includes(c.party))).map(c=>({...c,weight:c.baseSupport}));
  if(a.candidate){
    const person=pool.get(a.candidate);
    if(person){
      const moved=person.origin!==d.districtId;
      const relocation=moved?(2*d.urbanIndex-3*d.ruralIndex):0;
      const campaign=s.campaign.reduce((sum,c)=>sum+((c.kind==='block'?c.id===d.proportionalBlock:c.id===d.prefecture)?2.5:0),0);
      const urban=fx.metrics.urban-50,rural=fx.metrics.rural-50;
      const social=(fx.metrics.conservative+fx.metrics.liberal-100)*.025;
      const bonus=-8+(policyFit(d,context)-60)*.08+fx.national+(fx.metrics.unity-75)*.03+(fx.metrics.clean-75)*.025*d.urbanIndex+(urban*.08+fx.urbanBonus)*d.urbanIndex+(rural*.08+fx.ruralBonus)*d.ruralIndex+social+fx.conservativeBonus*.2-fx.risk*.12+
        (a.focus===1?4:a.focus===2?8:0)+(a.coalition?3:0)+campaign+relocation;
      rows.push({...person,weight:Math.max(.3,(original?.baseSupport??32)* (moved?.96:1)+bonus)});
    }
  }
  return rows.map(c=>({...c,weight:Math.max(.1,c.weight)}));
}
export function contextFor(s,data){return {pool:candidatePool(data),effects:cabinetEffects(s,data),needs:new Map(data.prefectures.map(p=>[p.name,p.policyNeeds]))};}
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
