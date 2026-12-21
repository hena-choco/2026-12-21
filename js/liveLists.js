import {el,select,badge} from './ui.js';
import {PARTY,COLORS} from './state.js';
import {prCandidateId} from './politicians.js';

// Only expose results already called by the live engine.
export function proportionalStatus(data,state,live,blockId){
  const districts=new Map(live.districts.flatMap(d=>d.rows.map(c=>[c.id,{d,c}])));
  const originalDistricts=new Map(data.districts.flatMap(d=>d.candidates.map(c=>[c.id,d.districtName])));
  const final=live.pr.find(b=>b.id===blockId),elected=new Set(final?.elected.map(c=>c.id)??[]);
  const nominated=new Set(Object.values(state.districts).map(d=>d.candidate).filter(Boolean));
  const lists=data.prLists?.[blockId]??{},out={};
  function row(name,id,rank,dual,pair,removed=false){
    const d=pair?.d,c=pair?.c;
    let status='開票待ち',ratio=null;
    if(removed)status='名簿変更';
    else if(d?.call!==null&&d?.call!==undefined&&d.winner.id===id)status='小選挙区当選';
    else if(final)status=elected.has(id)?(dual?'比例復活':'比例単独当選'):'比例当選ならず';
    else if(d?.call!==null&&d?.call!==undefined)status='小選挙区落選・比例判定待ち';
    if(d&&d.call!==null&&d.winner.id!==id)ratio=c.finalVotes/d.winner.finalVotes*100;
    return {name,rank,dual,district:d?.name??null,status,ratio};
  }
  for(const party of Object.keys(PARTY)){
    const entries=lists[party]??[],rows=[],included=new Set();
    for(const [i,e] of entries.entries()){
      const id=e.dual?e.candidateId:prCandidateId(blockId,party,i),pair=districts.get(id);
      const setting=pair&&party==='dpj'?state.districts[pair.d.id]:null;
      const removed=e.dual?(!pair||pair.d.block!==blockId||!!setting&&setting.pr==='none'):
        party==='dpj'&&nominated.has(id);
      if(!removed)included.add(id);
      const entry=row(e.name,id,e.rank,e.dual,removed?null:pair,removed);
      if(removed&&e.dual)entry.district=originalDistricts.get(id)??null;
      rows.push(entry);
    }
    if(party==='dpj')for(const d of live.districts.filter(d=>d.block===blockId)){
      const setting=state.districts[d.id],id=setting.candidate,pair=districts.get(id);
      if(!pair||included.has(id)||setting.pr==='none')continue;
      rows.push(row(pair.c.name,id,setting.pr==='priority'?0:1000,true,pair));
    }
    out[party]=rows.sort((a,b)=>a.rank-b.rank);
  }
  return out;
}
export function liveLists(host,data,state,live,view){
  host.replaceChildren();
  const block=view.prBlock||data.blocks[0].id;
  host.append(select(data.blocks.map(b=>[b.id,b.name]),block,v=>{view.prBlock=v;liveLists(host,data,state,live,view);}));
  const lists=proportionalStatus(data,state,live,block);
  for(const [party,name] of Object.entries(PARTY)){
    if(!lists[party]?.length)continue;
    const section=el('details');section.open=view.prParty===party;
    section.ontoggle=()=>{if(section.open)view.prParty=party;};
    const title=el('summary',name+' ・ '+lists[party].length+'人');title.style.color=COLORS[party];section.append(title);
    for(const c of lists[party]){
      const line=el('article',undefined,'pr-list-row');
      line.append(el('strong',(c.rank===0?'最上位優遇':c.rank===1000?'追加':c.rank+'位')+' ・ '+c.name),
        badge(c.status,COLORS[party]),el('small',(c.dual?(c.district||'重複立候補'):'比例単独'),'muted'));
      if(c.ratio!==null)line.append(el('small','惜敗率 '+c.ratio.toFixed(2)+'%','muted'));
      section.append(line);
    }
    host.append(section);
  }
}
