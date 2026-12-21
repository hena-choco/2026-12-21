import {tendencies,startState,currentEvent,applyChoice,finishMonth,advance,applyManifesto} from './eventEngine.js';
import {candidates,strategies,eligibleCandidates,electLeader} from './representative.js';
import {simulate,forecast} from './election.js';
import {supportChart,seatGauge} from './chart.js';

const app=document.getElementById('app'),restart=document.getElementById('restart');
const key='hatoyama-monthly-v2';
let config,months,ds,blocks,state,animation=0;
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
function button(label,fn,cls='primary'){
  const b=node('button',label,cls);b.type='button';b.onclick=fn;return b;
}
function panel(title,eyebrow){
  const p=node('section',undefined,'panel');
  if(eyebrow)p.append(node('p',eyebrow,'eyebrow'));
  if(title)p.append(node('h2',title));return p;
}
function save(){
  try{localStorage.setItem(key,JSON.stringify(state));}catch{notice('保存できませんでした。ブラウザの保存設定を確認してください。');}
}
function load(){
  try{const s=JSON.parse(localStorage.getItem(key));return s?.version===2&&s.month>=0&&s.month<months.length?s:null;}catch{return null;}
}
function notice(t){const n=node('p',t,'notice');app.prepend(n);}
function commit(){save();render();}
function leaderName(){return candidates.find(c=>c.id===state.leader)?.name||'小沢一郎';}
function header(){
  const h=panel(null,'CAMPAIGN STATUS'),line=node('div',undefined,'status-line');
  line.append(node('strong',months[state.month].month+' ・ '+months[state.month].theme),node('span','第'+(state.month+1)+'月 / 12'));
  h.append(line,node('p',(state.month<8?'第1部':'第2部')+'　操作中 ・ '+leaderName(),'leader'));
  const track=node('div',undefined,'track'),bar=node('i');bar.style.width=((state.month+1)/12*100)+'%';track.append(bar);h.append(track);
  return h;
}
function metric(label,value,cls=''){
  const box=node('div',undefined,'metric '+cls);box.append(node('span',label),node('strong',Math.round(value)));return box;
}
function meters(){
  const row=node('div',undefined,'metrics');
  row.append(metric('党内求心力',state.unity),metric('世論の信頼度',state.trust),metric('政治資金リスク',state.risk,'risk'));return row;
}
function title(){
  const p=panel('鳩山の野望 2009','ELECTION SIMULATION');
  p.append(node('p','小沢一郎から始まる12か月。代表選を経て新代表を操作し、衆院選の開票を迎えます。','lead'));
  p.append(button('2008年から開始',()=>{state=startState(config,months);commit();}));
  const previous=load();
  if(previous)p.append(button('保存したゲームを再開',()=>{state=previous;render();},'subtle'));
  app.append(p);
}
function focusDesk(){
  const p=panel('重点選挙区','CANDIDATE DESK');
  p.append(node('p','最大10区を指定できます。民主党候補の得票推計に補正が入ります。','muted'));
  const input=node('input');input.placeholder='都道府県・選挙区を検索';input.setAttribute('aria-label','選挙区を検索');
  const select=node('select');select.setAttribute('aria-label','重点選挙区を選択');
  const refresh=()=>{
    select.replaceChildren();
    for(const d of ds.filter(d=>d.districtName.includes(input.value)||d.prefecture.includes(input.value)).filter(d=>d.candidates.some(c=>c.party==='dpj'))){
      const o=node('option',d.districtName);o.value=d.districtId;select.append(o);
    }
  };
  input.oninput=refresh;refresh();
  p.append(input,select,button('重点区に追加',()=>{
    if(!select.value||state.focus.includes(select.value)||state.focus.length>=10)return;
    state.focus.push(select.value);commit();
  },'subtle'));
  const list=node('div',undefined,'focus-list');
  for(const id of state.focus){
    const d=ds.find(d=>d.districtId===id);if(!d)continue;
    list.append(button(d.districtName+' ×',()=>{state.focus=state.focus.filter(x=>x!==id);commit();},'chip'));
  }
  p.append(list);return p;
}
function eventScreen(){
  const ev=currentEvent(state,months),p=panel(ev.title,'SPECIAL REPORT');
  p.append(node('p',ev.description,'lead'),node('p','対応方針を選択してください。','muted'));
  const choices=node('div',undefined,'choices');
  for(const c of ev.choices){
    const b=button('',()=>{applyChoice(state,c,config,months);commit();},'choice');
    b.append(node('span',tendencies[c.tendency]+' '+c.tendency,'tag'),node('strong',c.label));choices.append(b);
  }
  p.append(choices);app.append(p,meters());
  if(state.month===9||state.month===10)app.append(focusDesk());
}
function manifestoScreen(){
  const p=panel('マニフェスト編成','POLICY DESK');
  p.append(node('p','政権公約の優先方針を決めます。次に今月の歴史イベントへ進みます。','lead'));
  const choices=node('div',undefined,'choices');
  for(const c of months[state.month].manifesto){
    const b=button('',()=>{applyManifesto(state,c,config);commit();},'choice');
    b.append(node('span',tendencies[c.tendency]+' '+c.tendency,'tag'),node('strong',c.label));choices.append(b);
  }
  p.append(choices);app.append(p,meters());
}
function representativeScreen(){
  const p=panel('民主党代表選挙','MAY 2009');
  p.append(node('p','党内情勢を踏まえて支持する候補と選挙方針を選びます。投票結果により操作する代表が決まります。','lead'),meters());
  p.append(node('h3','支持する候補'));
  const row=node('div',undefined,'choices');
  for(const c of eligibleCandidates(state)){
    const b=button('',()=>{state.back=c.id;commit();},'choice '+(state.back===c.id?'selected':''));
    b.setAttribute('aria-pressed',String(state.back===c.id));b.append(node('strong',c.name),node('span',c.profile,'muted'));row.append(b);
  }
  p.append(row);
  if(state.back&&!eligibleCandidates(state).some(c=>c.id===state.back))delete state.back;
  if(state.back){
    p.append(node('h3','選挙方針'));
    const actions=node('div',undefined,'choices');
    for(const s of strategies)actions.append(button(s.label,()=>{electLeader(state,state.back,s.id,config);delete state.back;commit();},'choice'));
    p.append(actions);
  }
  app.append(p);
}
function reactions(){
  const p=panel('各党の反応','REACTION DESK');
  if(state.repResult)p.append(node('p','代表選結果 ・ '+state.repResult.winner+' が新代表に就任。支持候補は '+state.repResult.back+'。','lead'));
  else p.append(node('p',state.selection.label,'lead'));
  p.append(node('p','以下はゲーム内の架空の反応です。','muted'));
  const grid=node('div',undefined,'reaction-grid');
  for(const r of state.reactions){
    const party=config.parties[r.party],card=node('article',undefined,'reaction');
    const icon=node('span',party.icon,'party-icon');icon.style.background=party.color;
    card.append(icon,node('strong',party.name),node('p',r.comment),node('span',signed(r.delta)+' pt','delta'));grid.append(card);
  }
  p.append(grid,button('月末リザルトへ',()=>{finishMonth(state,months,config);commit();}));app.append(p);
}
function signed(n){return (n>=0?'+':'')+n.toFixed(1);}
function resultScreen(){
  const p=panel('月末リザルト','MONTHLY REPORT'),prev=state.history.at(-2),current=state.history.at(-1);
  const bars=node('div',undefined,'support-list');
  for(const k of config.order){
    const party=config.parties[k],v=state.support[k],line=node('div',undefined,'support-row'),track=node('div',undefined,'track'),bar=node('i');
    bar.style.width=v+'%';bar.style.background=party.color;track.append(bar);
    line.append(node('strong',party.name),track,node('span',v.toFixed(1)+'%'),node('small',signed(v-(prev?.support[k]||0))+' pt'));bars.append(line);
  }
  if(state.manifesto)p.append(node('p','公約方針 ・ '+state.manifesto,'muted'));
  p.append(bars,node('p','内閣支持率 '+state.cabinet.toFixed(1)+'% ・ 不支持率 '+(100-state.cabinet).toFixed(1)+'%','cabinet-rating'),meters());
  p.append(node('h3','支持率の推移'),supportChart(state.history,config));
  const legend=node('div',undefined,'legend');
  for(const k of config.order){const l=node('span',config.parties[k].name);l.style.color=config.parties[k].color;legend.append(l);}p.append(legend);
  p.append(node('h3','現時点の議席予測'));
  const prediction=forecast(ds,blocks,config,state);
  p.append(seatGauge(prediction,config),node('p',config.order.filter(k=>k!=='none').map(k=>config.parties[k].name+' '+Math.round(prediction[k])).join(' ・ ')+' 議席','muted'),
    node('p','現在の支持率を用いた16回の試算平均です。','muted'));
  p.append(button(state.month===11?'投開票へ進む':'次の月へ',()=>{advance(state,months);commit();}));app.append(p);
}
function districtDetail(d){
  const box=panel(d.name,'開票詳細');
  box.append(node('p','当選 ・ '+d.winner.name+'（'+d.winner.partyName+'）','lead'));
  for(const c of d.rows)box.append(node('p',c.name+' ・ '+c.partyName+' ・ '+c.share.toFixed(2)+'%'+(c.id===d.winner.id?'　当選':'　落選'),'detail-line'));
  const dialog=node('dialog');dialog.append(box,button('閉じる',()=>{dialog.close();dialog.remove();},'subtle'));
  document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
}
function electionScreen(){
  const result=simulate(ds,blocks,config,state);
  const p=panel('衆院選 開票速報','ELECTION NIGHT'),counter=node('p','出口調査から開票を開始します。','lead');
  const board=node('div',undefined,'count-board'),ticker=node('div',undefined,'ticker'),final=node('div');
  const cells=new Map(),byId=new Map(result.districts.map(d=>[d.id,d]));
  for(const b of blocks){
    const section=node('div',undefined,'block'),grid=node('div',undefined,'district-grid');
    section.append(node('strong',b.name+'ブロック'));
    for(const d of ds.filter(d=>d.proportionalBlock===b.id)){
      const cell=button(String(d.number),()=>{if(cell.dataset.counted)districtDetail(byId.get(d.districtId));},'district');
      cell.title=d.districtName;cells.set(d.districtId,cell);grid.append(cell);
    }
    section.append(grid);board.append(section);
  }
  p.append(counter,board,ticker,final);app.append(p);
  const order=[...result.districts].sort((a,b)=>b.margin-a.margin);
  let index=0;
  function count(n){
    for(let j=0;j<n&&index<order.length;j++){
      const d=order[index++],cell=cells.get(d.id),party=config.parties[d.winner.party]||config.parties.other;
      cell.style.background=party.color;cell.dataset.counted='1';cell.title=d.name+' '+d.winner.name;
      ticker.prepend(node('div',d.name+'　当選 '+d.winner.name+'（'+d.winner.partyName+'）'));
      if(d.rows.length>1)ticker.prepend(node('div',d.name+'　落選 '+d.rows[1].name));
      while(ticker.children.length>10)ticker.lastChild.remove();
    }
    counter.textContent='小選挙区 '+index+' / 300 区 開票';
  }
  function finish(){
    clearInterval(animation);count(300-index);
    counter.textContent='開票確定 ・ 投票率 '+result.turnout.toFixed(2)+'%';
    final.replaceChildren();
    final.append(node('h3','比例代表・復活当選'));
    for(const b of result.pr){
      const block=blocks.find(x=>x.id===b.block),detail=node('details');
      detail.append(node('summary',block.name+' ・ '+block.seats+'議席'));
      for(const e of b.elected)detail.append(node('p',config.parties[e.party].name+' ・ '+e.name+' ・ '+e.type,'detail-line'));
      final.append(detail);
    }
    final.append(node('p','比例順位は同順位として惜敗率で試算しています。単独枠の実名名簿は未収録です。','muted'));
    const ending=panel('エンディング','FINAL RESULT');
    ending.append(node('p','代表 ・ '+leaderName(),'lead'),
      node('h3',result.seats.dpj>=241?'民主党が単独過半数を獲得':result.seats.dpj+result.seats.sdp+result.seats.pnp>=241?'野党連携で過半数に到達':'民主党は単独過半数に届かず'));
    ending.append(seatGauge(result.seats,config));
    for(const k of config.order.filter(k=>k!=='none')){
      const row=node('div',undefined,'final-row');
      row.append(node('strong',config.parties[k].name),node('span','小選挙区 '+result.districtSeats[k]),node('span','比例 '+result.prSeats[k]),node('strong',result.seats[k]+' 議席'));ending.append(row);
    }
    ending.append(button('タイトルへ戻る',()=>reset(),'subtle'));final.append(ending);
    state.phase='ending';save();
  }
  if(state.phase==='ending'||matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
  const skip=button('開票を早送り',()=>{skip.remove();finish();},'subtle');p.append(skip);
  function animateProportional(){
    clearInterval(animation);
    counter.textContent='比例代表の開票・復活判定';
    const queue=result.pr.flatMap(b=>b.elected.map(e=>({...e,block:b.block})));
    let n=0;
    animation=setInterval(()=>{
      for(let j=0;j<4&&n<queue.length;j++){
        const e=queue[n++];
        ticker.prepend(node('div',blocks.find(b=>b.id===e.block).name+'　'+e.name+'　'+e.type));
      }
      while(ticker.children.length>10)ticker.lastChild.remove();
      if(n>=queue.length){skip.remove();finish();}
    },100);
  }
  animation=setInterval(()=>{count(15);if(index>=300)animateProportional();},250);
}
function render(){
  clearInterval(animation);app.replaceChildren();
  restart.hidden=!state;
  if(!state){title();return;}
  if(state.phase==='election'||state.phase==='ending'){electionScreen();return;}
  app.append(header());
  if(state.phase==='event')eventScreen();
  else if(state.phase==='manifesto')manifestoScreen();
  else if(state.phase==='representative')representativeScreen();
  else if(state.phase==='reactions')reactions();
  else if(state.phase==='result')resultScreen();
}
function reset(){
  if(!confirm('保存したゲームを終了してタイトルに戻りますか？'))return;
  clearInterval(animation);try{localStorage.removeItem(key);}catch{}
  state=null;render();
}
restart.onclick=reset;
async function init(){
  try{
    const get=async name=>{const r=await fetch('./data/'+name+'.json');if(!r.ok)throw Error(name);return r.json();};
    [config,months,ds,blocks]=await Promise.all(['parties','events','constituencies','blocks'].map(get));
    render();
  }catch(e){app.replaceChildren(panel('読み込みに失敗しました'));app.append(node('p','HTTPサーバーまたはGitHub Pagesから開いてください。'),button('再読み込み',()=>location.reload()));}
}
init();
