import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {startState,currentEvent,applyChoice,finishMonth,advance,drawEvent,applyManifesto} from '../js/eventEngine.js';
import {electLeader,eligibleCandidates,strategies} from '../js/representative.js';
import {simulate,forecast,dhondt} from '../js/election.js';
const read=n=>JSON.parse(readFileSync(new URL('../data/'+n+'.json',import.meta.url),'utf8'));
const config=read('parties'),months=read('events'),ds=read('constituencies'),blocks=read('blocks');
assert.equal(months.length,12);assert.equal(ds.length,300);assert.equal(blocks.length,11);
assert.equal(blocks.reduce((a,b)=>a+b.seats,0),180);
assert.equal(new Set(ds.map(d=>d.districtId)).size,300);
const people=ds.flatMap(d=>d.candidates);
assert.equal(people.length,1139);assert.equal(new Set(people.map(c=>c.id)).size,1139);
for(const d of ds){
  assert(blocks.some(b=>b.id===d.proportionalBlock));
  assert(d.candidates.length>=2);
  assert(Math.abs(d.candidates.reduce((s,c)=>s+c.baseSupport,0)-100)<2);
  for(const c of d.candidates){assert(['前','元','新'].includes(c.status));assert(c.name && c.partyName);}
}
for(const m of months)if(!m.special){assert(m.events.length>=3&&m.events.length<=4);for(const e of m.events)assert(e.choices.length>=3);}
assert.deepEqual(dhondt({a:100,b:80,c:30},5),{a:3,b:2,c:0});
assert.equal(drawEvent(months[8]),null);
for(const random of [()=>0,()=>.4,()=>.999]){
  let s=startState(config,months,random);
  for(let i=0;i<12;i++){
    assert.equal(s.month,i);
    if(months[i].special){
      const candidate=eligibleCandidates(s)[0];electLeader(s,candidate.id,strategies[0].id,config,random);
    }else{
      if(s.phase==='manifesto')applyManifesto(s,months[i].manifesto[0],config);
      const event=currentEvent(s,months);assert(event);applyChoice(s,event.choices[0],config,months);
    }
    assert.equal(s.phase,'reactions');assert.equal(s.reactions.length,8);
    finishMonth(s,months,config);assert.equal(s.phase,'result');
    assert(Math.abs(Object.values(s.support).reduce((a,b)=>a+b,0)-100)<1e-8);
    advance(s,months,random);
  }
  assert.equal(s.phase,'election');assert.equal(s.history.length,13);
  const result=simulate(ds,blocks,config,s,12345);
  assert.equal(result.districts.length,300);
  assert.equal(Object.values(result.districtSeats).reduce((a,b)=>a+b,0),300);
  assert.equal(Object.values(result.prSeats).reduce((a,b)=>a+b,0),180);
  assert.equal(Object.values(result.seats).reduce((a,b)=>a+b,0),480);
  assert.deepEqual(result.seats,simulate(ds,blocks,config,s,12345).seats);
  const prediction=forecast(ds,blocks,config,s,4);
  assert(Math.abs(Object.values(prediction).reduce((a,b)=>a+b,0)-480)<1e-8);
}
console.log('Game data, monthly flow, election and forecast tests passed.');
