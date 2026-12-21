import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cabinetCatalogue,ABILITIES,canonicalName} from '../js/politicians.js';
import {normalizeDistricts} from '../js/dataAdapter.js';
import {createState,cabinetEffects,cost,assignCandidate,setPriority,contextFor,probability,readSave,save,KEY} from '../js/state.js';
import {calculate,callTime,dhondt,provisional,totalsAt,clockLabel,CountClock,random} from '../js/countingEngine.js';
import {evaluation,shareText} from '../js/result.js';

const read=name=>JSON.parse(readFileSync(new URL('../data/'+name+'.json',import.meta.url),'utf8'));
const raw=read('constituencies'),prefectures=read('prefectures'),blocks=read('blocks'),cabinet=read('cabinetCandidates');
const profiles=read('districtProfiles'),formerMinisters=read('formerMinisters');
const data={districts:normalizeDistricts(raw,prefectures,profiles),prefectures,blocks,cabinet,formerMinisters};
const state=createState(data);state.seed=12345;
assert.equal(data.districts.length,300);
assert.ok(data.districts.every(d=>Number((d.urbanIndex+d.ruralIndex).toFixed(2))===1));
assert.ok(data.districts.every(d=>d.candidates.every(c=>Object.keys(ABILITIES).every(k=>c.abilities[k]>=1&&c.abilities[k]<=100))));
assert.ok(new Set(data.districts.filter(d=>d.prefecture==='東京').map(d=>d.urbanIndex)).size>1);
const catalogue=cabinetCatalogue(data);
assert.ok(catalogue.some(c=>c.party==='sdp')&&catalogue.some(c=>c.party==='pnp'));
assert.ok(data.districts.flatMap(d=>d.candidates).filter(c=>['dpj','sdp','pnp'].includes(c.party)).every(c=>catalogue.some(p=>p.name===c.name)));
assert.equal(canonicalName('柳澤 伯夫'),canonicalName('柳沢伯夫'));
assert.ok(Object.keys(formerMinisters).length>40);
assert.equal(prefectures.length,47);assert.equal(blocks.length,11);
assert.equal(blocks.reduce((n,b)=>n+b.seats,0),180);
assert.equal(data.districts.flatMap(d=>d.candidates).length,1139);
assert.equal(new Set(data.districts.flatMap(d=>d.candidates.map(c=>c.id))).size,1139);
assert.equal(cost(state,data),0);
assert.equal(cabinetEffects(state,data).costFactor,.8);
assert.ok(cabinet.roles.every(r=>r.candidates.length>=3&&r.candidates.length<=4));
assert.ok(data.districts.every(d=>blocks.some(b=>b.id===d.proportionalBlock)));
assert.throws(()=>normalizeDistricts([{id:'bad',pref:'不存在'}],prefectures));

for(const [margin,lo,hi] of [[.18,0,0],[.12,5,30],[.07,35,90],[.03,95,180],[.01,185,290],[.009,300,360],[0,300,360]]){
  assert.equal(callTime(margin,()=>0),lo);
  assert.equal(callTime(margin,()=>.999999),hi);
}
assert.deepEqual(dhondt({a:100,b:80,c:40},5),{a:2,b:2,c:1});
assert.deepEqual(dhondt({a:0,b:0},3),{a:0,b:0});
assert.equal(clockLabel(0),'20:00');assert.equal(clockLabel(240),'00:00');assert.equal(clockLabel(360),'02:00');
let now=0;const clock=new CountClock(0,1,false,()=>now);
now=60000;assert.equal(clock.tick(),60);
clock.control(2,false);now+=30000;assert.equal(clock.tick(),120);
clock.control(5,false);now+=12000;assert.equal(clock.tick(),180);
clock.control(5,true);now+=60000;assert.equal(clock.tick(),180);
clock.control(1,false);now+=1000;assert.equal(clock.tick(),181);

const base=calculate(data,state);
assert.deepEqual(base.seats,calculate(data,state).seats);
assert.ok(base.calls.some(e=>e.defeated?.length));
assert.ok(base.calls.filter(e=>e.type==='district').every(e=>e.districtName&&e.partyName));
assert.equal(base.districts.length,300);assert.equal(base.pr.length,11);
assert.equal(Object.values(base.seats).reduce((a,b)=>a+b,0),480);
assert.equal(Object.values(base.districtSeats).reduce((a,b)=>a+b,0),300);
assert.equal(Object.values(base.prSeats).reduce((a,b)=>a+b,0),180);
assert.deepEqual(totalsAt(base,360).seats,base.seats);
assert.equal(totalsAt(base,360).called.size,300);
assert.equal(totalsAt(base,360).pr.size,11);
for(const d of base.districts){
  assert.equal(d.rows.reduce((n,c)=>n+c.finalVotes,0),d.total);
  const first=provisional(d,0),last=provisional(d,360);
  assert.equal(first.progress,0);assert.equal(last.progress,1);
  assert.equal(last.rows[0].id,d.winner.id);
  assert.ok(last.rows.every(c=>c.votes===c.finalVotes));
  assert.equal(d.rows.length,data.districts.find(x=>x.districtId===d.id).candidates.length);
}
const edited=structuredClone(state),[d1,d2]=data.districts.filter(d=>state.districts[d.districtId].candidate);
const c1=edited.districts[d1.districtId].candidate,c2=edited.districts[d2.districtId].candidate;
assignCandidate(edited,data,d1.districtId,c2);
assert.equal(edited.districts[d1.districtId].candidate,c2);
assert.equal(edited.districts[d2.districtId].candidate,c1);
setPriority(edited,data,d1.districtId,'priority');
const sameBlock=data.districts.find(d=>d.districtId!==d1.districtId&&d.proportionalBlock===d1.proportionalBlock&&edited.districts[d.districtId].candidate);
setPriority(edited,data,sameBlock.districtId,'priority');
assert.equal(edited.districts[d1.districtId].pr,'dual');
assert.equal(edited.districts[sameBlock.districtId].pr,'priority');
assert.ok(cost(edited,data)>0);
const focused=structuredClone(state);
focused.cabinet.finance='野田佳彦';focused.cabinet.foreign='前原誠司';focused.cabinet.infrastructure='大畠章宏';
for(const d of base.districts.filter(d=>d.winner.party==='dpj'&&d.margin<.18&&d.margin>.12)
  .sort((a,b)=>b.margin-a.margin).slice(0,13))focused.districts[d.id].focus=2;
assert.equal(cost(focused,data),97);
const improved=calculate(data,focused);
assert.ok(improved.districts.filter(d=>d.call===0).length>base.districts.filter(d=>d.call===0).length);
focused.campaign.push({kind:'block',id:'hokkaido'});
const camp=calculate(data,focused);
assert.ok(camp.districts.find(d=>d.id==='hokkaido-1').rows.find(c=>c.party==='dpj').weight>
  improved.districts.find(d=>d.id==='hokkaido-1').rows.find(c=>c.party==='dpj').weight);
assert.ok(evaluation(data,state).score>=0);
assert.match(shareText(state,base,data),/民主 .*議席/);
const storage=new Map();
globalThis.localStorage={setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)??null};
assert.equal(readSave(),null);assert.equal(save(state),true);assert.equal(readSave().seed,12345);
assert.ok(storage.has(KEY));assert.equal(random(7)(),random(7)());
console.log('ゲーム計算・データ・保存テスト成功');
