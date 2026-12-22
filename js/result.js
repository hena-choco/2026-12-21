import {el,btn,panel,badge} from './ui.js';
import {PARTY,COLORS,cabinetEffects,cost} from './state.js';
const historical={dpj:308,ldp:119,komei:21,jcp:9,sdp:7,pnp:3,your:5,daichi:1,nippon:1,hrp:0,other:6};
function grade(n){return n>=85?'S':n>=70?'A':n>=55?'B':n>=40?'C':'D';}
export function evaluation(data,state){
  const m=cabinetEffects(state,data).metrics;
  const ministers=Math.max(0,Math.min(100,Math.round((Object.values(m).reduce((a,b)=>a+b,0)/6-35)*1.8)));
  const focus=Object.values(state.districts).reduce((n,d)=>n+(d.focus===2?2:d.focus===1?1:0)+(d.coalition?1:0),0);
  const adjustment=Math.min(100,Math.round(25+focus*1.6+state.campaign.length*2));
  const formation=state.government?.outcome;
  const bonus=formation?(formation.government?15:-15):0;
  const score=Math.max(0,Math.min(100,Math.round((ministers+adjustment)/2+bonus)));
  return {ministers,adjustment,score,rank:grade(score)};
}
export function resultPanel(data,state,result,restart,copy){
  const p=panel('最終結果','ELECTION RESULT'),score=evaluation(data,state);
  p.append(el('p',result.seats.dpj>=241?'民主党 単独過半数': '民主党 '+result.seats.dpj+' 議席','result-hero'));
  p.append(badge('総合ランク '+score.rank,'#b77913'),el('p','大臣人事 '+score.ministers+' / 100 ・ 選挙区調整 '+score.adjustment+' / 100 ・ 総合 '+score.score+' / 100','muted'));
  if(state.government?.outcome)p.append(el('p','首相指名 '+state.government.outcome.winner+' ・ '+(state.government.outcome.government?'政権発足':'予定した首相候補は指名されず'),'leader-pill'));
  const table=el('table',undefined,'result-table'),head=el('tr');
  for(const t of ['政党','小選挙区','比例','合計','史実','差'])head.append(el('th',t));
  const thead=el('thead');thead.append(head);table.append(thead);
  const body=el('tbody');
  for(const k of Object.keys(PARTY)){
    const row=el('tr'),actual=historical[k]??0,diff=(result.seats[k]??0)-actual;
    for(const v of [PARTY[k],result.districtSeats[k]??0,result.prSeats[k]??0,result.seats[k]??0,actual,(diff>0?'+':'')+diff])row.append(el('td',String(v)));
    row.firstChild.style.color=COLORS[k];body.append(row);
  }
  table.append(body);const scroll=el('div',undefined,'table-scroll');scroll.append(table);p.append(scroll);
  p.append(el('h3','比例代表・復活当選'));
  for(const b of result.pr){
    const d=el('details');d.append(el('summary',b.name+' ・ '+b.elected.length+'議席'));
    for(const e of b.elected)d.append(el('p',PARTY[e.party]+' ・ '+e.name+' ・ '+e.type+' ・ '+(e.rank===1000?'追加順位':'名簿'+e.rank+'位'),'detail-line'));
    p.append(d);
  }
  p.append(el('p','比例名簿は2009年の掲載順位を使用します。同順位の重複候補は惜敗率で決定します。史実欄は2009年8月30日の結果です。','muted'));
  p.append(btn('結果をシェア用テキストでコピー',copy,'button primary'),btn('もう一度挑戦',restart,'button quiet'));
  return p;
}
export function shareText(state,result,data){
  const e=evaluation(data,state);
  return '鳩山の野望 2009｜民主 '+result.seats.dpj+'議席・自民 '+result.seats.ldp+'議席｜総合 '+e.rank+'ランク（'+e.score+'点）';
}
