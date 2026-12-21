import {el,btn,panel} from './ui.js';
import {PARTY,COLORS} from './state.js';
import {PRE_ELECTION} from './electionHistory.js';

export function seatDetails(p,seats,baseline){
  const n=seats[p]||0,delta=n-(baseline?.[p]||0);
  return {n,delta,gap:Math.max(0,241-n)};
}
export function meter(root,labels,seats,breakdown,mode){
  root.replaceChildren();
  for(const [p,name] of Object.entries(PARTY)){
    const n=seats[p]||0;if(!n)continue;
    const segment=el('span',undefined,'meter-segment');
    segment.style.width=n/480*100+'%';segment.style.background=COLORS[p];
    segment.title=mode==='current'?name+' ・ 2009年公示前 '+n+'議席':name+' ・ 小選挙区 '+(breakdown?.districtSeats?.[p]||0)+' / 比例 '+(breakdown?.prSeats?.[p]||0)+' / 合計 '+n+' / 過半数まで '+Math.max(0,241-n);
    segment.setAttribute('aria-label',segment.title);segment.tabIndex=0;root.append(segment);
  }
  for(const n of [241,269]){
    const mark=el('i',undefined,'meter-mark');mark.style.left=n/480*100+'%';root.append(mark);
  }
  labels.replaceChildren(el('span',mode==='current'?PRE_ELECTION.label+' / 480':mode==='final'?'確定議席 / 480':'当確・確定議席 / 480'),
    el('span','241 過半数 ・ 269 絶対安定多数','meter-threshold'),
    el('span',Object.values(seats).reduce((a,b)=>a+b,0)+' / 480'));
}
export function createBoard(onHighlight){
  const host=panel('政党別議席','PARTY SCOREBOARD'),grid=el('div',undefined,'score-grid');
  host.classList.add('scoreboard');host.id='party-board';host.append(grid);
  const cards=new Map();
  for(const [p,name] of Object.entries(PARTY)){
    const card=btn('',()=>onHighlight(p),'score-card');
    card.style.setProperty('--party-color',COLORS[p]);
    const label=el('strong',name),num=el('span','0','score-number'),detail=el('small'),delta=el('span','','score-delta'),gap=el('small');
    card.append(label,num,detail,delta,gap);grid.append(card);cards.set(p,{card,num,detail,delta,gap});
  }
  let signature='';
  return {element:host,update(seats,breakdown,baseline,highlight,mode){
    const key=JSON.stringify([seats,breakdown?.districtSeats,breakdown?.prSeats,baseline,highlight,mode]);
    if(key===signature)return;signature=key;
    for(const [p,{card,num,detail,delta,gap}] of cards){
      const {n,delta:d,gap:g}=seatDetails(p,seats,baseline);
      card.classList.toggle('selected-party',highlight===p);card.setAttribute('aria-pressed',String(highlight===p));
      num.textContent=String(n);
      detail.textContent=mode==='current'?'2009年 公示前現有議席':'区 '+(breakdown?.districtSeats?.[p]||0)+' / 比 '+(breakdown?.prSeats?.[p]||0);
      delta.textContent=mode==='final'?(d>0?'+':'')+d+' 公示前比':'';
      gap.textContent=g?'過半数まで '+g:'過半数到達';
    }
  }};
}
