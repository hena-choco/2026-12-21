import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
class Element {
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.style={};this.events={};this.hidden=false;this._value='';this.classList={toggle(){}};}
  set value(v){this._value=String(v);}
  get value(){return this._value;}
  append(...nodes){for(const n of nodes){if(n.tag==='fragment'){this.append(...n.children);continue;}this.children.push(n);if(this.tag==='select'&&this.children.length===1)this._value=n.value;}}
  prepend(...nodes){this.children.unshift(...nodes);}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  setAttribute(k,v){this[k]=v;}
  addEventListener(k,f){this.events[k]=f;}
  showModal(){} close(){}
  get lastChild(){return this.children.at(-1);}
  remove(){}
}
const ids={};
for(const m of html.matchAll(/<([a-z]+)[^>]*\bid="([^"]+)"/g))ids[m[2]]=new Element(m[1]);
const partyButtons=['dpj','ldp'].map(p=>{const e=new Element('button');e.dataset.party=p;return e;});
const tabs=['dashboard','cabinet','lists'].map(t=>{const e=new Element('button');e.dataset.tab=t;return e;});
const nav=new Element('nav');
globalThis.document={getElementById:id=>{assert(ids[id],id);return ids[id];},createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t),createDocumentFragment:()=>new Element('fragment'),querySelector:()=>nav,querySelectorAll:s=>s==='[data-party]'?partyButtons:tabs};
const storage=new Map();
globalThis.localStorage={setItem:(k,v)=>storage.set(k,v),getItem:k=>storage.get(k)??null,removeItem:k=>storage.delete(k)};
globalThis.confirm=()=>true;
// 開票アニメーションのタイマーは模擬環境では停止します。
globalThis.setInterval=()=>0;
globalThis.fetch=async url=>({ok:true,json:()=>JSON.parse(readFileSync(new URL('./'+url,import.meta.url),'utf8'))});
await import('./js/app.js');
await new Promise(r=>setTimeout(r,0));
for(const party of partyButtons){
  party.onclick();
  tabs[1].onclick();
  assert.equal(ids['cabinet-fields'].children.length,6);
  const select=ids['cabinet-fields'].children[0].children[1];select.onchange();
  tabs[2].onclick();assert(ids['nomination-fields'].children.length>1);
  ids['block-select'].value='b2';ids['block-select'].onchange();
  tabs[0].onclick();
  for(let turn=1;turn<24;turn++){
    const getState=()=>JSON.parse(storage.get('hatoyama-yabou-v1'));
    assert.equal(getState().turn,turn);
    ids['policy-text'].value='雇用と生活を支えるため、予算の財源と実施手順を検証します。';
    await ids['policy-form'].events.submit({preventDefault(){}});
    assert(getState().pending);
    ids['judge-result'].children.at(-1).onclick();
  }
  assert.equal(JSON.parse(storage.get('hatoyama-yabou-v1')).turn,24);
  ids['judge-result'].children.at(-1).onclick();
  assert.equal(JSON.parse(storage.get('hatoyama-yabou-v1')).finished,true);
  ids['reset-game'].onclick();
}
console.log('UI flow smoke tests passed.');
