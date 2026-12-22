import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cabinetCatalogue,ABILITIES,canonicalName} from '../js/politicians.js';
import {normalizeDistricts} from '../js/dataAdapter.js';
import {createState,cabinetEffects,assignCandidate,setPriority,contextFor,probability,policyFit,readSave,save,KEY,registerCandidate,hydrateCabinet,candidatePool} from '../js/state.js';
import {calculate,previewElection,BroadcastEngine,COUNTING_CONFIG,dhondt,provisional,totalsAt,clockLabel,CountClock,random} from '../js/countingEngine.js';
import {evaluation,shareText} from '../js/result.js';
import {PRE_ELECTION,changeSince2005,historicalDistricts} from '../js/electionHistory.js';
import {COLORS,colorInk,group} from '../js/state.js';

const read=name=>JSON.parse(readFileSync(new URL('../data/'+name+'.json',import.meta.url),'utf8'));
assert.deepEqual(COLORS,{dpj:'#CE2029',ldp:'#3CA324',komei:'#F55881',sdp:'#01A8EC',pnp:'#FFA500',nippon:'#9B3088',jcp:'#B22222',your:'#00A0E9',hrp:'#0168B7',daichi:'#008040',other:'#64748B'});
assert.equal(group('reform'),'other');
assert.ok(Object.values(COLORS).every(c=>['#101522','#FFFFFF'].includes(colorInk(c))));
const theme=readFileSync(new URL('../css/theme.css',import.meta.url),'utf8');
for(const [party,color] of Object.entries(COLORS))assert.ok(theme.includes('--party-'+party+':'+color));
const raw=read('constituencies'),prefectures=read('prefectures'),blocks=read('blocks'),cabinet=read('cabinetCandidates');
const profiles=read('districtProfiles'),formerMinisters=read('formerMinisters');
const data={prLists:read('proportionalLists'),districts:normalizeDistricts(raw,prefectures,profiles),prefectures,blocks,cabinet,formerMinisters,formerMinisterTitles:read('formerMinisterTitles'),cabinetMembers:read('cabinetMembers'),senateMembers:read('senateMembers2009')};
const state=createState(data);state.seed=12345;
const history=read('districtWinners2005');
assert.equal(history.year,2005);
assert.equal(Object.keys(history.districts).length,300);
assert.ok(data.districts.every(d=>Object.hasOwn(history.districts,d.districtId)));
assert.equal(Object.values(PRE_ELECTION.seats).reduce((a,b)=>a+b,0),480);
assert.equal(changeSince2005('ldp','dpj'),'自民党→民主党');
assert.equal(changeSince2005('dpj','dpj'),'');
assert.equal(historicalDistricts(data.districts,history).length,300);

assert.equal(data.districts.length,300);
assert.ok(data.districts.every(d=>Number((d.urbanIndex+d.ruralIndex).toFixed(2))===1));
assert.ok(data.districts.every(d=>d.candidates.every(c=>Object.keys(ABILITIES).every(k=>c.abilities[k]>=1&&c.abilities[k]<=100))));
assert.ok(new Set(data.districts.filter(d=>d.prefecture==='東京').map(d=>d.urbanIndex)).size>1);
const districtContext=contextFor(state,data);
for(const pref of prefectures){
  const districts=data.districts.filter(d=>d.prefecture===pref.name);
  assert.equal(new Set(districts.map(d=>d.urbanIndex)).size,districts.length,pref.name+' 都市部補正重複');
  assert.equal(new Set(districts.map(d=>[d.urbanIndex,d.ruralIndex,policyFit(d,districtContext)].join('/'))).size,districts.length);
}
for(const d of data.districts){
  assert.ok(d.urbanIndex>=0&&d.urbanIndex<=1&&d.ruralIndex>=0&&d.ruralIndex<=1);
  assert.equal(Number(Object.values(d.policyNeeds).reduce((a,b)=>a+b,0).toFixed(2)),100);
  assert.ok(Math.abs(policyFit(d,districtContext)-d.baselinePolicyFit)<=.01,d.districtId);
  assert.ok(d.cityCount>=0&&d.townVillageCount>=0);
}

const catalogue=cabinetCatalogue(data);
assert.ok(catalogue.length>0&&catalogue.every(c=>c.party==='dpj'));
assert.ok(data.districts.flatMap(d=>d.candidates).filter(c=>c.party==='dpj'&&c.status==='前').every(c=>catalogue.some(p=>p.name===c.name)));
assert.equal(canonicalName('柳澤 伯夫'),canonicalName('柳沢伯夫'));
assert.ok(Object.keys(formerMinisters).length>40);
assert.ok(Object.keys(formerMinisters).every(n=>data.formerMinisterTitles[n]));
assert.equal(prefectures.length,47);assert.equal(blocks.length,11);
assert.equal(blocks.reduce((n,b)=>n+b.seats,0),180);
assert.equal(data.districts.flatMap(d=>d.candidates).length,1139);
assert.equal(new Set(data.districts.flatMap(d=>d.candidates.map(c=>c.id))).size,1139);
assert.ok(Number.isFinite(cabinetEffects(state,data).readiness));
assert.ok(cabinet.roles.every(r=>r.default&&catalogue.some(c=>canonicalName(c.name)===canonicalName(r.default))));
assert.equal(state.leader,'鳩山由紀夫');
assert.equal(state.cabinet.vice,'小沢一郎');
assert.equal(state.cabinet.justice,'細川律夫');
assert.equal(state.cabinet.financial,'大畠章宏');
assert.equal(state.cabinet.consumer,'神本美恵子');
assert.equal(new Set([state.leader,...Object.values(state.cabinet)]).size,cabinet.roles.length+1);
const legacy=structuredClone(state);legacy.cabinetSchema=5;legacy.cabinet={vice1:'小沢一郎'};legacy.leader='小沢一郎';
hydrateCabinet(legacy,data);assert.equal(legacy.cabinet.vice,'菅直人');
assert.ok(data.districts.every(d=>blocks.some(b=>b.id===d.proportionalBlock)));
assert.throws(()=>normalizeDistricts([{id:'bad',pref:'不存在'}],prefectures));

assert.equal(COUNTING_CONFIG.baseMinutesPerRealSecond,.1);
assert.deepEqual(dhondt({a:100,b:80,c:40},5),{a:2,b:2,c:1});
assert.deepEqual(dhondt({a:0,b:0},3),{a:0,b:0});
assert.equal(clockLabel(0),'20:00');assert.equal(clockLabel(240),'00:00');assert.equal(clockLabel(360),'02:00');
let now=0;const clock=new CountClock(0,1,false,()=>now);
now=60000;assert.equal(clock.tick(),6);
clock.control(2,false);now+=30000;assert.equal(clock.tick(),12);
clock.control(5,false);now+=12000;assert.equal(clock.tick(),18);
clock.control(5,true);now+=60000;assert.equal(clock.tick(),18);
clock.control(1,false);now+=1000;assert.equal(clock.tick(),18.1);
assert.ok(Number.isFinite(policyFit(data.districts[0],contextFor(state,data))));
const forecast=previewElection(data,state);
assert.equal(Object.values(forecast.seats).reduce((a,b)=>a+b,0),480);
const engine=new BroadcastEngine(data,state,12345);
const zero=engine.result.calls.filter(e=>e.type==='district');
assert.ok(zero.length>0&&zero.length<300);
engine.advance(120);
const locked=new Map(engine.result.calls.filter(e=>e.type==='district').map(e=>[e.id,e.name]));
assert.ok(locked.size>zero.length);
engine.advance(210);
const base=engine.finish();
assert.ok(base.events.some(e=>e.type==='reversal'&&e.time>=210));
assert.ok(base.calls.some(e=>e.defeated?.length));
assert.ok(base.calls.flatMap(e=>e.defeated??[]).every(c=>c.title));
const loser=base.districts.find(d=>d.rows.length>1&&d.winner.name!==d.rows.find(c=>c.id!==d.winner.id)?.name);
const lostName=loser.rows.find(c=>c.id!==loser.winner.id).name;
const cabinetState=structuredClone(state);cabinetState.cabinet.justice=lostName;
const cabinetResult=calculate(data,cabinetState,12345);
assert.ok(cabinetResult.calls.some(e=>e.cabinetDefeated?.some(c=>c.name===lostName&&c.role==='ネクスト法務大臣')));
assert.ok(base.calls.filter(e=>e.type==='district').every(e=>e.districtName&&e.partyName));
assert.equal(base.districts.length,300);assert.equal(base.pr.length,11);
assert.equal(Object.values(base.seats).reduce((a,b)=>a+b,0),480);
assert.equal(Object.values(base.districtSeats).reduce((a,b)=>a+b,0),300);
assert.equal(Object.values(base.prSeats).reduce((a,b)=>a+b,0),180);
assert.deepEqual(totalsAt(base,360).seats,base.seats);
assert.equal(totalsAt(base,360).called.size,300);
assert.equal(totalsAt(base,360).pr.size,11);
assert.deepEqual(base.seats,calculate(data,state,12345).seats);
assert.notDeepEqual(base.seats,calculate(data,state,98765).seats);
for(const d of base.districts){
  assert.equal(d.rows.reduce((n,c)=>n+c.finalVotes,0),d.total);
  assert.equal(provisional(d,0).progress,0);assert.equal(provisional(d,360).progress,1);
  if(locked.has(d.id))assert.equal(d.winner.name,locked.get(d.id));
  if(d.call===0)assert.ok(d.margin>=COUNTING_CONFIG.earlyCallMarginThreshold);
}
const replay=new BroadcastEngine(data,state,12345);replay.advance(120);replay.advance(210);
assert.deepEqual(replay.finish().events,base.events);
const edited=structuredClone(state),[d1,d2]=data.districts.filter(d=>state.districts[d.districtId].candidate);
const c1=edited.districts[d1.districtId].candidate,c2=edited.districts[d2.districtId].candidate;
assignCandidate(edited,data,d1.districtId,c2);
assert.equal(edited.districts[d1.districtId].candidate,c2);
assert.equal(edited.districts[d2.districtId].candidate,c1);
const moved=structuredClone(state);
assignCandidate(moved,data,d1.districtId,c2,'move');
assert.equal(moved.districts[d2.districtId].candidate,null);
assignCandidate(moved,data,d1.districtId,null,'move');
assert.equal(moved.districts[d1.districtId].candidate,null);
assignCandidate(moved,data,d2.districtId,c1,'move');
assert.equal(moved.districts[d2.districtId].candidate,c1);
const custom=registerCandidate(moved,data,'ゲーム候補テスト');
assert.ok(custom&&candidatePool(data,moved).has(custom));
assert.equal(registerCandidate(moved,data,'ゲーム候補テスト'),null);
assignCandidate(moved,data,d1.districtId,custom,'move');
assert.equal(moved.districts[d1.districtId].candidate,custom);
assert.ok(previewElection(data,moved).districts.find(d=>d.id===d1.districtId).rows.some(c=>c.id===custom));

setPriority(edited,data,d1.districtId,'priority');
const sameBlock=data.districts.find(d=>d.districtId!==d1.districtId&&d.proportionalBlock===d1.proportionalBlock&&edited.districts[d.districtId].candidate);
setPriority(edited,data,sameBlock.districtId,'priority');
assert.equal(edited.districts[d1.districtId].pr,'dual');
assert.equal(edited.districts[sameBlock.districtId].pr,'priority');
assert.equal(edited.districts[sameBlock.districtId].pr,'priority');
const focused=structuredClone(state);
focused.campaign.push({kind:'pref',id:'北海道'});
const camp=previewElection(data,focused);
assert.ok(camp.districts.find(d=>d.id==='hokkaido-1').rows.find(c=>c.party==='dpj').weight>
  forecast.districts.find(d=>d.id==='hokkaido-1').rows.find(c=>c.party==='dpj').weight);
const policy=structuredClone(state);policy.policyFocus='welfare';
assert.ok(cabinetEffects(policy,data).policyScores.welfare>cabinetEffects(state,data).policyScores.welfare);
assert.ok(evaluation(data,state).score>=0);
assert.match(shareText(state,base,data),/民主 .*議席/);
const storage=new Map();
globalThis.localStorage={setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)??null};
assert.equal(readSave(),null);assert.equal(save(state),true);assert.equal(readSave().seed,12345);
assert.ok(storage.has(KEY));assert.equal(random(7)(),random(7)());
console.log('ゲーム計算・データ・保存テスト成功');

// Proportional lists: real names, valid district links and block membership.
const lists=data.prLists,allCandidates=new Map(data.districts.flatMap(d=>d.candidates.map(c=>[c.id,{c,d}])));
assert.equal(Object.keys(lists).length,11);
assert.equal(Object.values(lists).flatMap(b=>Object.values(b).flat()).length,888);
for(const [block,parties] of Object.entries(lists))for(const [party,entries] of Object.entries(parties)){
  for(const e of entries){
    assert.ok(e.name&&Number.isInteger(e.rank)&&e.rank>0);
    if(e.dual){
      const pair=allCandidates.get(e.candidateId);
      assert.ok(pair,e.name);
      assert.equal(pair.d.proportionalBlock,block);
      assert.equal(pair.c.party==='reform'||pair.c.party==='ind'?'other':pair.c.party,party);
    }else assert.equal(e.candidateId,null);
  }
}
assert.deepEqual(dhondt({a:100,b:50},4,{a:1,b:5}),{a:1,b:3});
for(const seed of [1,23,12345,98765]){
  const result=calculate(data,state,seed);
  assert.equal(Object.values(result.prSeats).reduce((a,b)=>a+b,0),180);
  assert.equal(result.pr.flatMap(b=>b.elected).length,180);
  assert.equal(new Set(result.pr.flatMap(b=>b.elected.map(c=>c.id))).size,180);
  const winners=new Set(result.districts.map(d=>d.winner.id));
  for(const b of result.pr){
    for(const party of Object.keys(b.allocation)){
      const elected=b.elected.filter(c=>c.party===party);
      assert.equal(elected.length,b.allocation[party]);
      for(let i=0;i<elected.length;i++){
        const c=elected[i];assert.ok(!winners.has(c.id));
        if(c.type==='比例復活')assert.ok(c.ratio>=.1);
        if(i&&!elected[i-1].priority&&!c.priority){
          assert.ok(elected[i-1].rank<=c.rank);
          if(elected[i-1].rank===c.rank)assert.ok(elected[i-1].ratio>=c.ratio);
        }
      }
    }
  }
  assert.ok(result.pr.some(b=>b.elected.some(c=>c.type==='比例単独')));
}

const {startGovernment,holdNomination,defaultMinistries}=await import('../js/government.js');
const {proportionalStatus}=await import('../js/liveLists.js');
const {gameAbilities}=await import('../js/politicians.js');
assert.equal(gameAbilities('x','前','小沢一郎').leadership,96);
assert.equal(gameAbilities('x','前','松本龍').leadership,24);
const benchmark={districts:[{winner:{name:'鳩山由紀夫',party:'dpj'},name:'試験区'}],pr:[],
  seats:{dpj:308,sdp:7,pnp:3,ldp:119,komei:21,jcp:9,your:5,daichi:1,nippon:1,hrp:0,other:6}};
const gov=startGovernment(data,state,benchmark),vote=holdNomination(data,state,benchmark,gov);
assert.equal(vote.lower.first.find(c=>c.name==='鳩山由紀夫').votes,327);
assert.equal(vote.lower.first.find(c=>c.name==='若林正俊').votes,119);
assert.equal(vote.senate.first.find(c=>c.name==='鳩山由紀夫').votes,124);
assert.equal(vote.lower.total,480);assert.equal(vote.senate.total,237);
assert.equal(vote.government,true);
const weak=structuredClone(state);for(const k of Object.keys(weak.cabinet))weak.cabinet[k]=null;
const minority={...benchmark,seats:{dpj:160,sdp:15,pnp:10,ldp:220,komei:30,jcp:15,your:10,daichi:1,nippon:1,hrp:0,other:18}};
const failure=holdNomination(data,weak,minority,{...gov,concession:'firm'});
assert.equal(failure.government,false);assert.equal(failure.winner,'若林正俊');
const ministries=defaultMinistries(data,state,calculate(data,state),vote.winner);
assert.equal(new Set(Object.values(ministries).filter(Boolean)).size,Object.values(ministries).filter(Boolean).length);
const liveTest=new BroadcastEngine(data,state,12345);
const before=proportionalStatus(data,state,liveTest.result,'hokkaido');
assert.ok(Object.values(before).flat().every(c=>!['比例復活','比例単独当選','比例当選ならず'].includes(c.status)));
liveTest.finish();
const after=proportionalStatus(data,state,liveTest.result,'hokkaido');
assert.ok(Object.values(after).flat().some(c=>c.status==='比例単独当選'));
assert.ok(Object.values(after).flat().some(c=>c.status==='小選挙区当選'));
assert.ok(Object.values(after).flat().some(c=>c.status==='比例当選ならず'));

// Render the new panels with a minimal DOM to catch missing data and bindings.
class TestElement{
  constructor(tag){this.tag=tag;this.children=[];this.style={setProperty(){}};this.dataset={};this.classList={add(){},toggle(){}};}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=[...nodes];}
  setAttribute(){}
}
globalThis.document={createElement:tag=>new TestElement(tag)};
globalThis.requestAnimationFrame=fn=>fn();
const {setupDesk}=await import('../js/setupDesk.js');
const {cabinetPanel}=await import('../js/cabinet.js');
const {governmentPanel}=await import('../js/government.js');
const {liveLists}=await import('../js/liveLists.js');
const changeTest=fn=>fn(state);
assert.ok(setupDesk(data,state,{},changeTest,'candidate').children.length);
assert.ok(setupDesk(data,state,{},changeTest,'adjustment').children.length);
assert.ok(cabinetPanel(data,state,changeTest).children.length);
const uiState={...state,government:gov};
assert.ok(governmentPanel(data,uiState,benchmark,changeTest,()=>{}).children.length);
uiState.government={...gov,stage:'vote',outcome:vote};
assert.ok(governmentPanel(data,uiState,benchmark,changeTest,()=>{}).children.length);
const host=new TestElement('div');liveLists(host,data,state,liveTest.result,{});
assert.ok(host.children.length>1);

const {rivalPlans,RIVAL_PARTIES,ensureCampaignPlans,campaignComplete,campaignBonus}=await import('../js/campaignPlan.js');
const plans=rivalPlans(12345,prefectures);
assert.deepEqual(plans,rivalPlans(12345,prefectures));
assert.notDeepEqual(plans,rivalPlans(54321,prefectures));
for(const party of RIVAL_PARTIES){
  assert.equal(plans[party].length,5);assert.equal(new Set(plans[party]).size,5);
  assert.ok(plans[party].every(n=>prefectures.some(p=>p.name===n)));
}
const campaignState=structuredClone(state);
campaignState.campaign=[{kind:'block',id:'hokkaido'},{kind:'pref',id:'北海道'}];
ensureCampaignPlans(campaignState,data);
assert.equal(campaignState.campaign.length,1);
assert.equal(campaignComplete(campaignState,data),false);
campaignState.campaign=plans.ldp.map(id=>({kind:'pref',id}));
assert.equal(campaignComplete(campaignState,data),true);
assert.equal(campaignBonus(campaignState,'dpj',plans.ldp[0]),2.5);
assert.equal(campaignBonus(campaignState,'ldp',plans.ldp[0]),2.5);
campaignState.campaign[1]=campaignState.campaign[0];
assert.equal(campaignComplete(campaignState,data),false);
const target=data.districts.find(d=>d.prefecture===plans.ldp[0]&&d.candidates.some(c=>c.party==='ldp'));
assert.ok(target);
const noRivals=structuredClone(campaignState);delete noRivals.rivalCampaign;
const {makeWeights}=await import('../js/state.js');
const weight=(s)=>makeWeights(target,s,contextFor(s,data)).find(c=>c.party==='ldp').weight;
assert.ok(Math.abs(weight(campaignState)-weight(noRivals)-2.5)<1e-8);

const {voteStages,voteStudio}=await import('../js/voteStudio.js');
const stages=voteStages(vote);
assert.equal(stages.length,2);
assert.ok(stages.every(s=>s.rows.reduce((n,c)=>n+c.votes,0)===s.total));
const runoffStages=voteStages({...vote,lower:{...vote.lower,runoff:vote.lower.first.slice(0,2)}});
assert.equal(runoffStages[1].round,'決選投票');
let studioDone=false;
assert.ok(voteStudio(vote,()=> 'dpj',()=>{studioDone=true;}).children.length);
assert.equal(studioDone,true);

// Profile coverage, independent district withdrawals and named ballot totals.
const candidateProfiles=read('candidateProfiles2009'),senateMembers=read('senateMembers2009');
assert.ok(data.districts.every(d=>d.candidates.every(c=>candidateProfiles[c.id]?.source)));
assert.ok(Object.values(data.prLists).flatMap(b=>Object.values(b).flat()).every(c=>!c.candidateId||candidateProfiles[c.candidateId]));
assert.equal(senateMembers.length,237);
assert.equal(new Set(senateMembers.map(p=>p.name)).size,237);
assert.ok(senateMembers.every(p=>p.location&&p.party));
assert.deepEqual(Object.fromEntries([...new Set(senateMembers.map(p=>p.caucus))].map(c=>[c,senateMembers.filter(p=>p.caucus===c).length])),
  {'民主党・新緑風会・国民新・日本':117,'社会民主党・護憲連合':5,'各派に属しない議員':3,'自由民主党・改革クラブ':84,'公明党':21,'日本共産党':7});
const {setRunning}=await import('../js/state.js');
const adjustment=structuredClone(state),district=data.districts.find(d=>d.candidates.some(c=>c.party==='jcp')&&d.candidates.some(c=>c.party==='ldp'));
const communist=district.candidates.find(c=>c.party==='jcp'),liberal=district.candidates.find(c=>c.party==='ldp');
assert.equal(setRunning(adjustment,data,district.districtId,liberal.id,false),true);
assert.ok(!makeWeights(district,adjustment,contextFor(adjustment,data)).some(c=>c.id===liberal.id));
setRunning(adjustment,data,district.districtId,liberal.id,true);
assert.equal(setRunning(adjustment,data,district.districtId,communist.id,false),true);
assert.ok(!makeWeights(district,adjustment,contextFor(adjustment,data)).some(c=>c.id===communist.id));
assert.equal(setRunning(adjustment,data,district.districtId,communist.id,true),true);
assert.ok(makeWeights(district,adjustment,contextFor(adjustment,data)).some(c=>c.id===communist.id));
const fullData={...data,candidateProfiles,senateMembers},fullResult=calculate(fullData,state);
const fullVote=holdNomination(fullData,state,fullResult,startGovernment(fullData,state,fullResult));
for(const chamber of [fullVote.lower,fullVote.senate]){
  assert.equal(chamber.ballots.length,chamber.total);
  assert.ok(chamber.ballots.every(b=>b.voter&&b.location&&b.party&&b.first));
  for(const row of chamber.first)assert.equal(chamber.ballots.filter(b=>b.first===row.name).length,row.votes);
  for(const row of chamber.runoff??[])assert.equal(chamber.ballots.filter(b=>b.runoff===row.name).length,row.votes);
}
const {coalitionParties,cabinetEligible,formationOptions}=await import('../js/government.js');
const coalitionGov={...startGovernment(fullData,state,fullResult),coalition:['ldp','jcp']};
const coalitionVote=holdNomination(fullData,state,fullResult,coalitionGov);
assert.ok(coalitionParties(fullResult).some(p=>p.party==='ldp'));
assert.ok(formationOptions(fullData,state,fullResult).every(p=>p.party==='dpj'));
for(const chamber of [coalitionVote.lower,coalitionVote.senate]){
  assert.ok(chamber.ballots.filter(b=>['ldp','jcp'].includes(b.party)).every(b=>b.first===coalitionGov.pm));
}
const coalitionState={...state,government:coalitionGov};
const eligible=cabinetEligible(fullData,coalitionState,fullResult,coalitionVote.winner);
assert.ok(eligible.some(p=>p.party==='ldp'));
assert.ok(eligible.every(p=>['dpj','ldp','jcp'].includes(p.party)));

const {orderedPrEntries,movePrEntry}=await import('../js/prOrder.js');
const {legislatorDirectory,directoryPanel}=await import('../js/directory.js');
const {proportionalDesk}=await import('../js/proportionalDesk.js');
const directoryData=fullData;
assert.ok(legislatorDirectory(directoryData).length>=1000);
assert.ok(directoryPanel(directoryData,{}).children.length);
assert.ok(proportionalDesk(directoryData,state,{},changeTest).children.length);
const reorder=structuredClone(state),block=fullResult.pr.find(b=>b.elected.filter(c=>c.party==='dpj').length>=2);
assert.ok(block);
const entries=orderedPrEntries(data,reorder,block.id,'dpj');
movePrEntry(data,reorder,block.id,'dpj',entries[1].key,entries[0].key);
const reordered=orderedPrEntries(data,reorder,block.id,'dpj');
assert.equal(reordered[0].key,entries[1].key);
assert.equal(reordered[0].rank,1);
assert.equal(reordered[0].index,entries[1].index);
const reorderedResult=calculate(data,reorder,12345);
assert.ok(reorderedResult.pr.find(b=>b.id===block.id).elected.filter(c=>c.party==='dpj').length>=2);
const electedDpj=block.elected.filter(c=>c.party==='dpj');
const entryId=e=>e.dual?e.candidateId:'pr-'+block.id+'-dpj-'+e.index;
const e1=entries.find(e=>entryId(e)===electedDpj[0].id),e2=entries.find(e=>entryId(e)===electedDpj[1].id);
const orderTest=structuredClone(state);
movePrEntry(data,orderTest,block.id,'dpj',e2.key,entries[0].key);
const newElected=calculate(fullData,orderTest,12345).pr.find(b=>b.id===block.id).elected.filter(c=>c.party==='dpj');
assert.equal(newElected[0].id,electedDpj[1].id);
assert.ok(!newElected.some(c=>c.id===electedDpj[0].id)||newElected.findIndex(c=>c.id===electedDpj[1].id)<newElected.findIndex(c=>c.id===electedDpj[0].id));
assert.ok(cabinet.roles.some(r=>r.default==='鉢呂吉雄'));
assert.ok(cabinet.roles.every(r=>r.kind==='minister'));
assert.ok(cabinet.roles.find(r=>r.id==='pension').fallbacks.includes('蓮舫'));
const {resolveNextCabinet,nextCabinetCandidates}=await import('../js/state.js');
const fallbackState=structuredClone(state);
const foreignDistrict=data.districts.find(d=>d.candidates.some(c=>c.name==='鉢呂吉雄'));
const foreignCandidate=foreignDistrict.candidates.find(c=>c.name==='鉢呂吉雄');
assert.equal(setRunning(fallbackState,data,foreignDistrict.districtId,foreignCandidate.id,false),true);
resolveNextCabinet(fallbackState,data);
assert.equal(fallbackState.cabinet.foreign,'武正公一');
assert.ok(!nextCabinetCandidates(data,fallbackState).some(c=>c.name==='鉢呂吉雄'));
const deputyDistrict=data.districts.find(d=>d.candidates.some(c=>c.name==='武正公一'));
const deputy=deputyDistrict.candidates.find(c=>c.name==='武正公一');
assert.equal(setRunning(fallbackState,data,deputyDistrict.districtId,deputy.id,false),true);
resolveNextCabinet(fallbackState,data);
assert.equal(canonicalName(fallbackState.cabinet.foreign),canonicalName('白眞勲'));
setRunning(fallbackState,data,deputyDistrict.districtId,deputy.id,true);
setRunning(fallbackState,data,foreignDistrict.districtId,foreignCandidate.id,true);
resolveNextCabinet(fallbackState,data);
assert.equal(fallbackState.cabinet.foreign,'鉢呂吉雄');
