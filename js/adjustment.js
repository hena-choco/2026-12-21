import {ABILITIES} from './politicians.js';
import {el,btn,panel,select,badge,bar} from './ui.js';
import {contextFor,probability,policyFit,coalitionAvailable,candidatePool,assignCandidate,setPriority} from './state.js';
export function adjustmentPanel(data,state,view,change,mode){
  const p=panel(mode==='candidate'?'候補者選定':'選挙区調整',mode==='candidate'?'CANDIDATE DESK':'DISTRICT DESK');
  p.append(el('p',mode==='candidate'?'公認候補の入れ替えと比例順位を設定します。':'重点区への資金配分と、社民・国民新との候補者調整を行います。','muted'));
  const ctx=contextFor(state,data),pool=candidatePool(data);
  const districtNames=new Map(data.districts.map(d=>[d.districtId,d.districtName]));
  const filters=el('div',undefined,'filter-row'),list=el('div',undefined,'district-list');
  const options=[['all','すべて'],['close','接戦区'],['coalition','競合あり'],['top','最重点区']];
  const search=el('input');search.placeholder='選挙区・候補者を検索';search.value=view.search||'';
  function refresh(){
    list.replaceChildren();
    const area=data.districts.filter(d=>(!view.block||d.proportionalBlock===view.block)&&(!view.pref||d.prefecture===view.pref));
    const rows=area.map(d=>({d,win:probability(d,state,ctx)})).filter(({d,win})=>{
      const a=state.districts[d.districtId],name=pool.get(a.candidate)?.name||'';
      return (view.filter==='close'?win>=.45&&win<=.55:view.filter==='coalition'?coalitionAvailable(d):view.filter==='top'?a.focus===2:true)
        &&(d.districtName+name).includes(view.search||'');
    });
    const pages=Math.max(1,Math.ceil(rows.length/20));view.page=Math.min(view.page||0,pages-1);
    list.append(el('p',rows.length+' 区 ・ '+(view.page+1)+' / '+pages+' ページ','muted'));
    for(const {d,win} of rows.slice(view.page*20,(view.page+1)*20)){
      const a=state.districts[d.districtId],c=pool.get(a.candidate);
      const card=el('article',undefined,'district-card'),top=el('div',undefined,'card-head');
      top.append(el('strong',d.districtName),badge('勝率 '+Math.round(win*100)+'%',win>=.45&&win<=.55?'#d97706':'#334766'));
      card.append(top,el('p',c?c.name+' ・ 民主':'民主候補なし','muted'));
      card.append(el('small','都市部補正 '+d.urbanIndex.toFixed(2)+' ・ 地方補正 '+d.ruralIndex.toFixed(2)+' ・ 政策適合 '+Math.round(policyFit(d,ctx)),'muted'));
      if(mode==='candidate'){
        const choices=[['','擁立なし'],...Array.from(pool.values()).sort((x,y)=>x.name.localeCompare(y.name,'ja')).map(x=>[x.id,x.name+'（'+x.status+'・'+(districtNames.get(x.origin)||x.origin)+'）'])];
        card.append(select(choices,a.candidate||'',id=>change(s=>assignCandidate(s,data,d.districtId,id||null))));
        card.append(el('small','他区の候補を選ぶと候補者を交換します。','muted'));
        const candidates=[...d.candidates];
        if(c&&!candidates.some(x=>x.id===c.id))candidates.push(c);
        const inspect=el('div'),details=el('details');
        details.append(el('summary','区内の全候補者の能力を見る'));
        function showPerson(id){
          inspect.replaceChildren();
          const person=candidates.find(x=>x.id===id);if(!person)return;
          inspect.append(el('p',person.name+' ・ '+person.partyName+' ・ '+person.status,'muted'));
          const metrics=el('div',undefined,'metrics-list');
          for(const [k,label] of Object.entries(ABILITIES)){
            const line=el('div',undefined,'metric-line');
            line.append(el('span',label),bar(person.abilities[k]),el('strong',String(person.abilities[k])));metrics.append(line);
          }
          inspect.append(metrics);
        }
        const initial=c?.id??candidates[0]?.id;
        details.append(select(candidates.map(x=>[x.id,x.name+' ・ '+x.partyName]),initial,showPerson),inspect,
          el('small','能力値はゲーム用の仮設定です。','muted'));
        showPerson(initial);card.append(details);
        const pr=select([['none','重複なし'],['dual','重複同順位'],['priority','名簿1位単独優遇']],a.pr,v=>change(s=>setPriority(s,data,d.districtId,v)));
        pr.disabled=!c;card.append(pr);
      }else{
        card.append(select([['0','通常区'],['1','重点区 ・ 3pt'],['2','最重点区 ・ 7pt']],String(a.focus),v=>change(s=>{s.districts[d.districtId].focus=Number(v);})));
        if(coalitionAvailable(d))card.append(select([['free','自主投票'],['unified','共闘・一本化 ・ 基礎票 +3pt']],a.coalition?'unified':'free',v=>change(s=>{s.districts[d.districtId].coalition=v==='unified';})));
      }
      list.append(card);
    }
    const pager=el('div',undefined,'filter-row');
    const prev=btn('前へ',()=>{view.page--;refresh();},'button quiet');prev.disabled=view.page===0;
    const next=btn('次へ',()=>{view.page++;refresh();},'button quiet');next.disabled=view.page>=pages-1;
    pager.append(prev,next);list.append(pager);
  }
  for(const [id,label] of options)filters.append(btn(label,()=>{view.filter=id;view.page=0;for(const b of filters.children)b.classList.toggle('active',b.textContent===label);refresh();},'chip '+((view.filter||'all')===id?'active':'')));
  search.oninput=()=>{view.search=search.value;view.page=0;refresh();};
  p.append(filters,search);
  if(view.pref||view.block)p.append(btn('対象地域を全国に戻す',()=>{view.block=null;view.pref=null;view.page=0;change(()=>{});},'button quiet'));
  p.append(el('p',view.pref||data.blocks.find(b=>b.id===view.block)?.name||'全国','leader-pill'),list);refresh();return p;
}
