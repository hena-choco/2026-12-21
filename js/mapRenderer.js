import {el,btn} from './ui.js';
import {group,COLORS,PARTY,colorInk} from './state.js';

function mix(a,b,t){return '#'+[0,2,4].map(i=>Math.round(parseInt(a.slice(i+1,i+3),16)*(1-t)+parseInt(b.slice(i+1,i+3),16)*t).toString(16).padStart(2,'0')).join('');}
export function prefectureColors(data,districts,called=null,highlight=null){
  const counts=Object.fromEntries(data.prefectures.map(p=>[p.name,{total:0,parties:{}}]));
  for(const d of districts){
    const p=counts[d.pref];if(!p)continue;p.total++;
    if(!called||called.has(d.id)){const party=group(d.winner.party);p.parties[party]=(p.parties[party]||0)+1;}
  }
  return Object.fromEntries(Object.entries(counts).map(([name,c])=>{
    const entries=Object.entries(c.parties).sort((a,b)=>b[1]-a[1]);
    const party=highlight||entries[0]?.[0],n=c.parties[party]||0;
    if(!n)return [name,'#26354a'];
    return [name,mix('#26354a',COLORS[party],Math.max(.18,.55*n/c.total))];
  }));
}
// The source combines remote islands and mainland in a single path.
function mainBounds(group){
  const shapes=[];
  for(const node of group.querySelectorAll('path,polygon')){
    const paths=node.tagName.toLowerCase()==='path'?(node.getAttribute('d')||'').match(/M[^M]+/g)||[]:[node.getAttribute('points')||''];
    for(const path of paths){
      const nums=(path.match(/-?\d+(?:\.\d+)?/g)||[]).map(Number),points=[];
      for(let i=0;i+1<nums.length;i+=2)points.push([nums[i],nums[i+1]]);
      if(points.length<3)continue;
      let area=0;
      for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];area+=a[0]*b[1]-b[0]*a[1];}
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
      shapes.push({area:Math.abs(area),x:Math.min(...xs),y:Math.min(...ys),right:Math.max(...xs),bottom:Math.max(...ys)});
    }
  }
  if(!shapes.length)return group.getBBox();
  const main=shapes.reduce((a,b)=>a.area>b.area?a:b);
  const radius=Math.max(main.right-main.x,main.bottom-main.y,1)*.65;
  const near=shapes.filter(s=>Math.hypot((s.x+s.right-main.x-main.right)/2,(s.y+s.bottom-main.y-main.bottom)/2)<=radius);
  const x=Math.min(...near.map(s=>s.x)),y=Math.min(...near.map(s=>s.y));
  return {x,y,width:Math.max(...near.map(s=>s.right))-x,height:Math.max(...near.map(s=>s.bottom))-y};
}
function zoomTo(svg,groups){
  if(!svg.isConnected||!groups.length)return;
  const root=svg.getCTM();if(!root)return;
  const inverse=root.inverse(),points=[];
  for(const g of groups){
    const box=mainBounds(g),matrix=g.getCTM();if(!matrix)continue;
    const m=inverse.multiply(matrix);
    for(const x of [box.x,box.x+box.width])for(const y of [box.y,box.y+box.height]){
      const p=new DOMPoint(x,y).matrixTransform(m);points.push(p);
    }
  }
  if(!points.length)return;
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y),x=Math.min(...xs),y=Math.min(...ys);
  const w=Math.max(1,Math.max(...xs)-x),h=Math.max(1,Math.max(...ys)-y),pad=Math.max(w,h)*.12;
  svg.setAttribute('viewBox',[x-pad,y-pad,w+2*pad,h+2*pad].join(' '));
}
export function renderMap(data,view,onPick,onDistrict=null,historical=false){
  const host=el('section',undefined,'panel map-panel'),head=el('div',undefined,'map-head');
  head.append(el('div','JAPAN ELECTORAL MAP','eyebrow'),el('h2','日本全国の選挙区'));host.append(head);
  const nav=el('div',undefined,'region-nav');
  nav.append(btn('全国',()=>onPick(null,null),'chip '+(!view.block?'active':'')));
  for(const b of data.blocks)nav.append(btn(b.name,()=>onPick(b.id,null),'chip '+(view.block===b.id?'active':'')));
  host.append(nav);
  const parsed=new DOMParser().parseFromString(data.mapSvg,'image/svg+xml');
  const svg=document.importNode(parsed.documentElement,true);
  svg.setAttribute('class','japan-map geographic');svg.setAttribute('role','group');
  svg.setAttribute('aria-label','都道府県境日本地図');
  const tiles=new Map(),visible=[];
  const prefs=data.prefectures.filter(p=>!view.block||p.block===view.block);
  for(const p of data.prefectures){
    const g=svg.querySelector('[data-code="'+Number(p.code)+'"]');if(!g)continue;
    const shown=!view.block||p.block===view.block;
    g.classList.add('map-pref');g.setAttribute('fill','#26354a');
    g.setAttribute('role','button');g.setAttribute('tabindex',shown?'0':'-1');g.setAttribute('aria-label',p.name+'を表示');
    if(!shown)g.style.display='none';else visible.push(g);
    if(view.pref===p.name)g.classList.add('selected');
    const pick=()=>onPick(p.block,p.name);
    g.onclick=pick;g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick();}};
    tiles.set(p.name,g);
  }
  const layerControls=el('div',undefined,'filter-row');
  const viewport=el('div',undefined,'map-viewport');viewport.append(svg);host.append(layerControls,viewport);
  const cellsHost=el('div',undefined,'seat-cells');host.append(cellsHost);
  const cells=new Map();
  for(const p of prefs){
    const card=el('section',undefined,'pref-seat-card');
    card.append(btn(p.name+' ・ '+data.districts.filter(d=>d.prefecture===p.name).length+'区',()=>onPick(p.block,p.name),'pref-seat-title'));
    const grid=el('div',undefined,'seat-cell-grid');
    for(const d of data.districts.filter(d=>d.prefecture===p.name)){
      const cell=btn(String(d.number),()=>onDistrict?onDistrict(d.districtId):onPick(p.block,p.name),'seat-cell');
      cell.title=d.districtName;grid.append(cell);cells.set(d.districtId,cell);
    }
    card.append(grid);cellsHost.append(card);
  }
  const prHost=el('div',undefined,'seat-cells');host.append(prHost);
  let prSignature='';
  function updateProportional(results=[],highlight=null){
    const signature=JSON.stringify([results.map(b=>[b.id,b.allocation]),highlight]);
    if(signature===prSignature)return;prSignature=signature;prHost.replaceChildren();
    for(const block of data.blocks){
      const result=results.find(r=>r.id===block.id);
      const card=el('section',undefined,'pref-seat-card');
      card.append(el('strong',block.name+' ・ 比例 '+block.seats+'議席'));
      const grid=el('div',undefined,'seat-cell-grid');
      const parties=result?Object.keys(PARTY).flatMap(p=>Array(result.allocation[p]||0).fill(p)):[];
      for(let i=0;i<block.seats;i++){
        const p=parties[i],cell=el('span',String(i+1),'seat-cell pr-seat');
        if(p){cell.style.setProperty('--cell-color',COLORS[p]);cell.style.setProperty('--cell-ink',colorInk(COLORS[p]));cell.classList.add('filled');
          cell.classList.toggle('dim',!!highlight&&highlight!==p);cell.title=PARTY[p]+' 当確';}
        else cell.title='未確定';
        grid.append(cell);
      }
      card.append(grid);
      if(result)card.append(el('small',Object.keys(PARTY).filter(p=>result.allocation[p]).map(p=>PARTY[p]+' '+result.allocation[p]).join(' ・ '),'muted'));
      else card.append(el('small','未確定','muted'));
      prHost.append(card);
    }
  }
  const controls=[];
  function layer(name){
    if(!['map','cells','pr'].includes(name))name='map';
    view.layer=name;viewport.hidden=name!=='map';cellsHost.hidden=name!=='cells';prHost.hidden=name!=='pr';
    for(const [button,key] of controls)button.classList.toggle('active',key===name);
    if(name==='map'&&view.block)requestAnimationFrame(()=>zoomTo(svg,view.pref?[tiles.get(view.pref)].filter(Boolean):visible));
  }
  for(const [key,label] of [['map','地図'],['cells','小選挙区'],['pr','比例区']]){
    const button=btn(label,()=>layer(key),'chip');controls.push([button,key]);layerControls.append(button);
  }
  updateProportional();layer(view.layer||'map');
  if(view.block){
    host.append(btn('← 全国地図に戻る',()=>onPick(null,null),'button quiet'));
  }
  const list=el('div',undefined,'pref-list map-pref-list');
  for(const p of prefs)list.append(btn(p.name,()=>onPick(p.block,p.name),'chip '+(view.pref===p.name?'active':'')));
  host.append(list);
  const legend=el('div',undefined,'legend');
  for(const [p,label] of Object.entries(PARTY)){
    const l=el('span'),i=el('i');i.style.background=COLORS[p];l.append(i,document.createTextNode(label));legend.append(l);
  }
  host.append(legend,el('p',historical?'2005年小選挙区当選党を表示しています。':'県境または都道府県名を選択してください。','muted'));
  return {element:host,updateProportional,updateSeats(districts,called=null,highlight=null,minute=0,flash=[]){
    for(const d of districts){
      const cell=cells.get(d.id);if(!cell)continue;
      const locked=!called||called.has(d.id),party=group(d.winner.party);
      cell.style.setProperty('--cell-color',COLORS[party]);
      cell.style.setProperty('--cell-ink',colorInk(COLORS[party]));
      cell.classList.toggle('filled',locked);
      cell.classList.toggle('dim',!!highlight&&party!==highlight);
      const close=!!called&&!locked&&d.progress>=.70&&d.margin<.035;
      cell.classList.toggle('close-cell',close);
      if(close){
        const ranked=[...d.rows].sort((a,b)=>b.share-a.share);
        cell.style.setProperty('--first-color',COLORS[group(ranked[0].party)]);
        cell.style.setProperty('--second-color',COLORS[group(ranked[1]?.party)]||COLORS.other);
      }
      const label=d.name+' ・ '+(historical?PARTY[party]+' 2005年当選':locked?PARTY[party]+' 当確':'未確定'+(close?' 接戦':''));
      cell.title=label;cell.setAttribute('aria-label',label);
      if(flash.includes(d.id)){cell.classList.remove('cell-flash');void cell.offsetWidth;cell.classList.add('cell-flash');}
    }
  },update(colors,flash=[]){
    for(const [p,g] of tiles){
      g.setAttribute('fill',colors[p]||'#26354a');
      if(flash.includes(p)){g.classList.remove('flash');void g.getBoundingClientRect();g.classList.add('flash');}
    }
  }};
}
