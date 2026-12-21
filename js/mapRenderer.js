import {el,btn} from './ui.js';
import {group,COLORS} from './state.js';
const ns='http://www.w3.org/2000/svg';
function svg(tag,attrs,text){const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(text!==undefined)n.textContent=text;return n;}
function mix(a,b,t){return '#'+[0,2,4].map(i=>Math.round(parseInt(a.slice(i+1,i+3),16)*(1-t)+parseInt(b.slice(i+1,i+3),16)*t).toString(16).padStart(2,'0')).join('');}
export function prefectureColors(data,districts,called=null){
  const counts=Object.fromEntries(data.prefectures.map(p=>[p.name,{dpj:0,ldp:0,other:0,total:0}]));
  for(const d of districts){
    const p=counts[d.pref];if(!p)continue;p.total++;
    if(!called||called.has(d.id))p[group(d.winner.party)==='dpj'?'dpj':group(d.winner.party)==='ldp'?'ldp':'other']++;
  }
  return Object.fromEntries(Object.entries(counts).map(([name,c])=>{
    const a=c.dpj+c.ldp+c.other;if(!a)return [name,'#26354a'];
    const hue=c.dpj>=c.ldp&&c.dpj>=c.other?COLORS.dpj:c.ldp>=c.other?COLORS.ldp:COLORS.other;
    return [name,mix('#26354a',hue,Math.max(.18,a/c.total))];
  }));
}
export function renderMap(data,view,onPick){
  const host=el('section',undefined,'panel map-panel'),head=el('div',undefined,'map-head');
  head.append(el('div','JAPAN ELECTORAL MAP','eyebrow'),el('h2','日本全国の選挙区'));host.append(head);
  const nav=el('div',undefined,'region-nav');
  nav.append(btn('全国',()=>onPick(null,null),'chip '+(!view.block?'active':'')));
  for(const b of data.blocks)nav.append(btn(b.name,()=>onPick(b.id,null),'chip '+(view.block===b.id?'active':'')));
  host.append(nav);
  const prefs=data.prefectures.filter(p=>!view.block||p.block===view.block);
  const map=svg('svg',{class:'japan-map '+(!view.block?'national':''),role:'group','aria-label':'都道府県タイル地図'});
  const w=56,h=38,g=4;
  const minX=Math.min(...prefs.map(p=>p.x)),maxX=Math.max(...prefs.map(p=>p.x));
  const minY=Math.min(...prefs.map(p=>p.y)),maxY=Math.max(...prefs.map(p=>p.y));
  map.setAttribute('viewBox',[(minX*(w+g))-4,(minY*(h+g))-4,(maxX-minX+1)*(w+g)+4,(maxY-minY+1)*(h+g)+4].join(' '));
  if(!view.block){
    map.append(svg('path',{d:'M 660 4 L 714 24 692 72 650 78 618 56 596 90 622 154 580 221 535 276 470 320 393 327 318 300 251 280 186 269 125 292 78 341 70 379 109 384 153 341 210 318 282 322 350 350 421 360 502 332 560 293 611 223 642 159 633 101 Z',fill:'#22334a',opacity:'.65'}));
  }
  const tiles=new Map();
  for(const p of prefs){
    const tile=svg('g',{transform:'translate('+p.x*(w+g)+' '+p.y*(h+g)+')',role:'button',tabindex:'0','aria-label':p.name+'を表示',class:'map-tile'});
    const rect=svg('rect',{x:0,y:0,width:w,height:h,rx:6,fill:'#26354a',stroke:view.pref===p.name?'#f59e0b':'#40516b','stroke-width':view.pref===p.name?2.5:1});
    tile.append(rect,svg('text',{x:w/2,y:24,'text-anchor':'middle',fill:'#f8fafc','font-size':13,'font-weight':700},p.name));
    const pick=()=>onPick(p.block,p.name);tile.onclick=pick;tile.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick();}};
    tiles.set(p.name,{tile,rect});map.append(tile);
  }
  const viewport=el('div',undefined,'map-viewport');viewport.append(map);host.append(viewport);
  if(view.block)host.append(btn('← 全国地図に戻る',()=>onPick(null,null),'button quiet'));
  const legend=el('div',undefined,'legend');
  for(const [label,color] of [['民主',COLORS.dpj],['自民',COLORS.ldp],['その他',COLORS.other],['未確定','#26354a']]){
    const l=el('span'),i=el('i');i.style.background=color;l.append(i,document.createTextNode(label));legend.append(l);
  }
  host.append(legend,el('p','都道府県のタイルを選択すると区別の情報を表示します。','muted'));
  return {element:host,update(colors,flash=[]){
    for(const [p,{tile,rect}] of tiles){
      rect.setAttribute('fill',colors[p]||'#26354a');
      if(flash.includes(p)){tile.classList.remove('flash');void tile.getBoundingClientRect();tile.classList.add('flash');}
    }
  }};
}
