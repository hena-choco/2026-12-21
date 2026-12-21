import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
class Element {
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.style={};this.value='';this.textContent='';this.hidden=false;}
  append(...ns){for(const n of ns){n.parent=this;this.children.push(n);if(this.tag==='select'&&this.children.length===1)this.value=n.value;}}
  prepend(...ns){for(const n of ns)n.parent=this;this.children.unshift(...ns);}
  replaceChildren(...ns){this.children=[];this.append(...ns);}
  setAttribute(k,v){this[k]=v;}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);}
  showModal(){} close(){}
  get lastChild(){return this.children.at(-1);}
}
const app=new Element('main'),restart=new Element('button'),body=new Element('body');
globalThis.document={getElementById:id=>id==='app'?app:restart,createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t),body};
const store=new Map();
globalThis.localStorage={setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)??null,removeItem:k=>store.delete(k)};
globalThis.fetch=async path=>({ok:true,json:()=>JSON.parse(readFileSync(new URL('..'+path.slice(1),import.meta.url),'utf8'))});
globalThis.matchMedia=()=>({matches:true});globalThis.confirm=()=>true;
const walk=n=>[n,...n.children.flatMap(walk)];
const click=label=>{const b=walk(app).find(n=>n.tag==='button'&&n.textContent===label);assert(b,'Missing button '+label);b.onclick();};
const saved=()=>JSON.parse(store.get('hatoyama-monthly-v2'));
await import('../js/main.js');await new Promise(r=>setTimeout(r,0));
click('2008年から開始');
for(let m=0;m<12;m++){
  assert.equal(saved().month,m);
  if(m===8){
    const c=walk(app).find(n=>n.tag==='button'&&n.children.some(x=>x.textContent==='岡田克也'));assert(c);c.onclick();
    click('政治資金の透明性を重視する');
  }else{
    if(saved().phase==='manifesto'){
      const m=walk(app).find(n=>n.tag==='button'&&n.className==='choice');assert(m);m.onclick();
    }
    const c=walk(app).find(n=>n.tag==='button'&&n.className==='choice');
    assert(c,'No choice at '+m);c.onclick();
  }
  assert.equal(saved().phase,'reactions');click('月末リザルトへ');assert.equal(saved().phase,'result');
  click(m===11?'投開票へ進む':'次の月へ');
}
assert.equal(saved().phase,'ending');
restart.onclick();assert.equal(store.size,0);
console.log('Simulated DOM: title, 12 months, representative election, results and restart passed.');
