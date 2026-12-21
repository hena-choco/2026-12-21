import {el,btn,panel,select,bar,toast} from './ui.js';
import {PARTY,COLORS,candidatePool,assignCandidate,setPriority,registerCandidate,coalitionAvailable} from './state.js';
import {ABILITIES} from './politicians.js';

export function setupDesk(data,state,view,change,mode){
  const candidate=mode==='candidate',p=panel(candidate?'候補者選定':'選挙区調整',candidate?'CANDIDATE DESK':'COALITION DESK');
  p.append(el('p',candidate?'民主党の公認候補を選びます。区を選択して擁立・比例設定を変更できます。':'民主・社民・国民新の候補が競合する区で、一本化する候補を選びます。','muted'));
  const legend=el('div',undefined,'legend');
  for(const k of ['dpj','sdp','pnp']){
    const label=el('span'),color=el('i');color.style.background=COLORS[k];label.append(color,el('span',PARTY[k]));legend.append(label);
  }
  p.append(legend);
  const filtered=data.districts.filter(d=>!view.setupBlock||d.proportionalBlock===view.setupBlock);
  if(!filtered.some(d=>d.districtId===view.setupDistrict))view.setupDistrict=filtered[0]?.districtId;
  p.append(select([['','全国'],...data.blocks.map(b=>[b.id,b.name])],view.setupBlock||'',v=>{
    view.setupBlock=v;view.setupDistrict=null;view.setupScroll=0;change(()=>{});
  }));
  if(candidate&&data.prLists){
    const lists=el('details'),content=el('div');let b=view.setupBlock||data.blocks[0].id,party='dpj';
    lists.append(el('summary','2009年 比例代表名簿'));
    const show=()=>{
      content.replaceChildren();
      for(const c of data.prLists[b]?.[party]??[])content.append(el('p',c.rank+'位 ・ '+c.name+' ・ '+(c.dual?'重複':'比例単独'),'detail-line'));
    };
    lists.append(select(data.blocks.map(x=>[x.id,x.name]),b,v=>{b=v;show();}),
      select(Object.entries(PARTY),party,v=>{party=v;show();}),content);show();p.append(lists);
  }
  const layout=el('div',undefined,'setup-grid'),tiles=el('div',undefined,'setup-tiles'),detail=el('div',undefined,'setup-detail');
  tiles.onscroll=()=>{view.setupScroll=tiles.scrollTop;};
  requestAnimationFrame(()=>{tiles.scrollTop=view.setupScroll||0;});
  const pool=candidatePool(data,state);
  for(const pref of data.prefectures){
    const ds=filtered.filter(d=>d.prefecture===pref.name);if(!ds.length)continue;
    const box=el('section',undefined,'setup-pref');box.append(el('strong',pref.name));
    const cells=el('div',undefined,'setup-cells');
    for(const d of ds){
      const a=state.districts[d.districtId],names={dpj:pool.get(a.candidate)?.name};
      for(const c of d.candidates)if(['sdp','pnp'].includes(c.party))names[c.party]=c.name;
      const text=['dpj','sdp','pnp'].filter(k=>names[k]).map(k=>PARTY[k]).join('・');
      const cell=btn(String(d.number),()=>{view.setupDistrict=d.districtId;change(()=>{});},'setup-cell '+(view.setupDistrict===d.districtId?'selected':''));
      cell.title=d.districtName+' '+(text||'三党候補なし');
      cell.setAttribute('aria-label',cell.title);
      for(const k of ['dpj','sdp','pnp'])if(names[k]){
        const dot=el('i');dot.style.background=COLORS[k];cell.append(dot);
      }
      cells.append(cell);
    }
    box.append(cells);tiles.append(box);
  }
  const d=data.districts.find(d=>d.districtId===view.setupDistrict);
  if(d){
    const a=state.districts[d.districtId],person=pool.get(a.candidate);
    detail.append(el('h3',d.districtName));
    const entries=[['dpj',person],...['sdp','pnp'].map(k=>[k,d.candidates.find(c=>c.party===k)])];
    for(const [k,c] of entries){
      const line=el('p',PARTY[k]+' ・ '+(c?.name||'擁立なし'),'detail-line');line.style.borderLeft='4px solid '+COLORS[k];detail.append(line);
    }
    if(candidate){
      const choices=[['','擁立なし'],...[...pool.values()].sort((a,b)=>a.name.localeCompare(b.name,'ja')).map(c=>[c.id,c.name+'（'+c.status+'）'])];
      detail.append(select(choices,a.candidate||'',v=>change(s=>assignCandidate(s,data,d.districtId,v||null,'move'))));
      if(person){
        const metrics=el('div',undefined,'metrics-list');
        for(const [k,label] of Object.entries(ABILITIES)){
          const row=el('div',undefined,'metric-line');row.append(el('span',label),bar(person.abilities[k]),el('strong',String(person.abilities[k])));metrics.append(row);
        }
        detail.append(metrics,select([['none','比例重複なし'],['dual','比例重複'],['priority','名簿最上位に優遇']],a.pr,v=>change(s=>setPriority(s,data,d.districtId,v))));
      }
      const form=el('details'),input=el('input');input.placeholder='新規候補者名';form.append(el('summary','新規候補を登録'),input,btn('登録して擁立',()=>{
        const draft=structuredClone(state),id=registerCandidate(draft,data,input.value);
        if(!id){toast('名前を確認してください。');return;}
        change(s=>{const key=registerCandidate(s,data,input.value);if(key)assignCandidate(s,data,d.districtId,key,'move');});
      }));detail.append(form);
    }else{
      const choices=[['','各党が擁立を維持'],...entries.filter(([,c])=>c).map(([k,c])=>[k,PARTY[k]+' '+c.name+' に一本化'])];
      detail.append(select(choices,a.allianceChoice??(a.coalition?'dpj':''),v=>change(s=>{
        const x=s.districts[d.districtId];x.coalition=false;x.allianceChoice=v||null;
      })));
      if(!coalitionAvailable(d))detail.append(el('p','社民・国民新の候補との競合はありません。','muted'));
    }
  }
  layout.append(tiles,detail);p.append(layout);return p;
}
