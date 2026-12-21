import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dhondt,makeLists,simulate,rankResult,estimateDistrict} from './js/election.js';
import {localJudge} from './js/ai_judge.js';
const read=n=>JSON.parse(readFileSync(new URL('./data/'+n+'.json',import.meta.url)));
const districts=read('districts'),blocks=read('blocks'),people=Object.fromEntries(read('politicians').map(p=>[p.id,p]));
const data={districts,blocks,people};
assert.equal(districts.length,300);assert.equal(new Set(districts.map(d=>d.id)).size,300);
assert.equal(blocks.length,11);assert.equal(blocks.reduce((s,b)=>s+b.seats,0),180);
assert.equal(read('events').length,24);
for(const d of districts){assert(blocks.some(b=>b.id===d.block));for(const id of d.candidates)assert(people[id]);}
for(const p of Object.values(people))for(const n of Object.values(p.stats))assert(n>=1&&n<=100);
assert.deepEqual(dhondt({a:100,b:80,c:30},5),{a:3,b:2,c:0});
assert.deepEqual(dhondt({a:100,b:80},3,{a:1,b:2}),{a:1,b:2});
for(const party of ['dpj','ldp'])for(const seed of [1,2009,12345]){
 const s={party,shift:{},lists:makeLists(data,party)};
 const r=simulate(data,s,seed);
 assert.equal(Object.values(r.districtSeats).reduce((a,b)=>a+b,0),300);
 assert.equal(Object.values(r.prSeats).reduce((a,b)=>a+b,0),180);
 assert.equal(Object.values(r.total).reduce((a,b)=>a+b,0),480);
 assert.deepEqual(r.total,simulate(data,s,seed).total);
 console.log(party,seed,r.total,'rank',rankResult(party,r.total));
}
const j=localJudge('雇用と生活を守るため、予算の財源を検証し、来年1月から地域の支援を実施します。','雇用 財源','dpj');
assert.equal(j.source,'local');assert(Number.isFinite(j.scandal_risk));
console.log('All tests passed.');
const {judge}=await import('./js/ai_judge.js');
for(const provider of ['openai','gemini']){
 let request;
 globalThis.fetch=async (url,options)=>{
  request={url,options};
  const payload=JSON.stringify(j);
  return {ok:true,json:async()=>provider==='openai'?{choices:[{message:{content:payload}}]}:{candidates:[{content:{parts:[{text:payload}]}}]}};
 };
 const result=await judge('テストの文章です。','雇用','dpj',65,{provider,key:'test-placeholder'});
 assert.equal(result.source,'api');
 assert(request.url.includes(provider==='openai'?'api.openai.com':'googleapis.com'));
}
console.log('API response parsing tests passed.');
