import {loadData} from './dataAdapter.js';
import {createState,readSave,save,cost,group,PARTY,COLORS} from './state.js';
import {calculate,CountClock,totalsAt,provisional,clockLabel} from './countingEngine.js';
import {renderMap,prefectureColors} from './mapRenderer.js';
import {cabinetPanel} from './cabinet.js';
import {adjustmentPanel} from './adjustment.js';
import {campaignPanel} from './campaign.js';
import {resultPanel,shareText} from './result.js';
import {enableAudio,chime} from './audio.js';
import {el,btn,panel,badge,bar,toast} from './ui.js';

const app=document.getElementById('app'),$=id=>document.getElementById(id);
let data,state=null,preview,live,clock,timer,lastTime=-1,lastSaved=0,mapView,cardRefs=new Map(),lastLogTime=-1;
let sound=false,view={block:null,pref:null,tab:'cabinet',filter:'all',search:'',page:0};
const phases={prep:'準備・人事',campaign:'最終遊説',closing:'投票締め切り',live:'開票速報',result:'最終結果'};
const important=['鳩山由紀夫','小沢一郎','麻生太郎','岡田克也','中川昭一','菅直人'];
function persist(){if(state&&!save(state))toast('保存できませんでした。ブラウザの保存設定を確認してください。');}
function refreshPreview(){preview=calculate(data,state,state.seed,true);}
function change(fn){
  const next=structuredClone(state);fn(next);
  if(cost(next,data)>100){toast('政治資金・調整力が不足しています。');render();return;}
  state=next;persist();refreshPreview();
  const y=window.scrollY;render();requestAnimationFrame(()=>window.scrollTo(0,y));
}
function pick(block,pref){
  view.block=block;view.pref=pref;view.page=0;view.search='';
  if(state.phase==='prep')view.tab='adjustment';
  render();
}
function meter(seats,actual=false){
  const root=$('seat-meter');root.replaceChildren();
  const dp=seats.dpj||0,ld=seats.ldp||0;
  const a=el('i',undefined,'meter-dpj'),b=el('i',undefined,'meter-ldp');
  a.style.width=dp/480*100+'%';b.style.width=ld/480*100+'%';root.append(a,b);
  for(const n of [241,269,300]){const mark=el('i',undefined,'meter-mark');mark.style.left=n/480*100+'%';root.append(mark);}
  $('meter-labels').replaceChildren(el('span',(actual?'確定':'予測')+' 民主 '+dp,'meter-dpj-label'),
    el('span','241 過半数 ・ 269 絶対安定多数 ・ 300','meter-threshold'),el('span','自民 '+ld,'meter-ldp-label'));
}
function header(seats,actual=false){
  $('phase-name').textContent=state?phases[state.phase]:'タイトル';
  $('restart').hidden=!state;$('speed-controls').hidden=state?.phase!=='live';
  $('clock').textContent=state?.phase==='live'?'開票中 '+clockLabel(clock?.elapsed??state.elapsed):state?.phase==='result'?'開票確定 02:00':'準備中';
  $('pause').textContent=clock?.paused?'再開':'一時停止';
  document.querySelectorAll('[data-speed]').forEach(b=>{b.classList.toggle('active',Number(b.dataset.speed)===(clock?.speed??1));b.disabled=!!clock?.paused;});
  $('sound').textContent='音声 '+(sound?'ON':'OFF');$('sound').setAttribute('aria-pressed',String(sound));
  meter(seats||{},actual);
}
function news(text){$('ticker-text').textContent=text;}
function title(){
  const hero=panel(null,'ELECTION STUDIO / 2009');hero.classList.add('hero');
  hero.append(el('h1','鳩山の野望 2009'),el('p','影の内閣を編成し、選挙区を調整する。投票締め切りの瞬間から、政権交代の行方を追う。','lead'));
  hero.append(btn('政権交代への指揮をとる',()=>{
    if(readSave()&&!confirm('保存データを新しいゲームで上書きしますか？'))return;
    state=createState(data);state.sound=sound;persist();refreshPreview();render();
  },'button primary'));
  const old=readSave();
  if(old)hero.append(btn('続きから',()=>resume(old),'button quiet'),btn('最初から',()=>{if(confirm('保存データを上書きしますか？')){state=createState(data);state.sound=sound;persist();refreshPreview();render();}},'button quiet'));
  app.append(hero);
  const steps=el('div',undefined,'intro-grid');
  for(const [n,t,d] of [['01','準備・人事','影の大臣、公認、重点区を編成'],['02','最終遊説','5回の遊説を全国に配分'],['03','開票速報','20:00から翌02:00までの生中継']]){
    const card=panel(t,n);card.append(el('p',d,'muted'));steps.append(card);
  }
  app.append(steps);news('選挙速報スタジオ ・ 2009年 第45回衆議院議員総選挙');
}
function resume(s){
  state=s;sound=!!state.sound;
  if(sound)enableAudio().then(ok=>{if(!ok){sound=false;state.sound=false;persist();header(live?totalsAt(live,clock?.elapsed??0).seats:preview?.seats);}});
  if(state.phase==='live'){
    live=calculate(data,state);clock=new CountClock(state.elapsed,state.speed,true);state.paused=true;lastTime=state.elapsed;lastLogTime=state.elapsed;
  }else refreshPreview();
  render();
}
function reset(){
  if(!confirm('現在の保存を消してタイトルに戻りますか？'))return;
  clearInterval(timer);clearTimeout(timer);timer=null;
  try{localStorage.removeItem('hatoyama-studio-v3');}catch{}
  state=null;clock=null;live=null;lastTime=-1;view={block:null,pref:null,tab:'cabinet',filter:'all',search:'',page:0};render();
}
function prepare(){
  const layout=el('div',undefined,'studio-grid');
  mapView=renderMap(data,view,pick);mapView.update(prefectureColors(data,preview.districts));layout.append(mapView.element);
  const side=el('div',undefined,'side');
  const budget=panel('準備予算','POLITICAL RESOURCES'),spent=cost(state,data);
  budget.append(el('p','政治資金・党内調整力　'+(100-spent).toFixed(1)+' / 100 pt','leader-pill'),bar(100-spent,'#f59e0b'));
  side.append(budget);
  const tabs=el('div',undefined,'tabs');
  for(const [id,label] of [['cabinet','① 影の大臣'],['adjustment','② 選挙区調整'],['candidate','③ 候補者選定']]){
    tabs.append(btn(label,()=>{view.tab=id;view.page=0;view.search='';render();},'tab '+(view.tab===id?'active':'')));
  }
  side.append(tabs);
  const edit=s=>change(s);
  side.append(view.tab==='cabinet'?cabinetPanel(data,state,edit):adjustmentPanel(data,state,view,edit,view.tab));
  side.append(btn('公示・投開票へ進む',()=>{state.phase='campaign';view.block=null;view.pref=null;persist();refreshPreview();render();},'button primary wide'));
  layout.append(side);app.append(layout);
  news('準備・人事フェーズ ・ 民主党 '+preview.seats.dpj+'議席、自民党 '+preview.seats.ldp+'議席の予測');
  header(preview.seats);
}
function campaign(){
  const layout=el('div',undefined,'studio-grid');
  mapView=renderMap(data,view,pick);mapView.update(prefectureColors(data,preview.districts));layout.append(mapView.element);
  layout.append(campaignPanel(data,state,view,change,preview,()=>{
    state.phase='closing';persist();render();
  }));
  app.append(layout);header(preview.seats);news('最終遊説 ・ 民主 '+preview.seats.dpj+'議席、自民 '+preview.seats.ldp+'議席の予測');
}
function closing(){
  const p=panel('投票締め切り','COUNTDOWN'),n=el('div','00:03','countdown');
  p.append(n,el('p','投票締め切り 20:00 までのカウントダウン','lead'));app.append(p);header(preview?.seats);
  news('19:59 ・ 投票締め切りまでまもなく');
  const deadline=performance.now()+3000;
  timer=setInterval(()=>{
    const remaining=Math.max(0,Math.ceil((deadline-performance.now())/1000));
    n.textContent='00:'+String(remaining).padStart(2,'0');
    if(remaining===0)beginLive();
  },100);
}
function beginLive(){
  state.phase='live';state.elapsed=0;state.speed=1;state.paused=false;
  live=calculate(data,state);clock=new CountClock(0,1,false);lastTime=-1;lastLogTime=-1;lastSaved=0;
  view.block=null;view.pref=null;persist();render();
}
function liveCards(){
  const side=panel(view.pref?view.pref+' 開票状況':view.block?(data.blocks.find(b=>b.id===view.block)?.name+' 開票状況'):'全国開票状況','LIVE COUNT');
  cardRefs=new Map();
  if(view.pref){
    side.append(btn('← ブロックに戻る',()=>pick(view.block,null),'button quiet'));
    for(const d of live.districts.filter(d=>d.pref===view.pref)){
      const card=el('article',undefined,'live-card');card.id='district-'+d.id;
      const top=el('div',undefined,'card-head'),rate=el('span','','rate'),stamp=el('span','当確','stamp');
      top.append(el('strong',d.name),rate,stamp);card.append(top);
      const rows=new Map();
      for(const c of [...d.rows].sort((a,b)=>a.name.localeCompare(b.name,'ja'))){
        const line=el('div',undefined,'vote-row'),label=el('div',undefined,'vote-label'),votes=el('strong','0'),share=el('span','0.0%'),track=bar(0,COLORS[group(c.party)]);
        const rank=el('span','','vote-rank'),callStamp=el('span','当確','stamp');callStamp.hidden=true;
        label.append(rank,el('span',c.name+' ・ '+c.status),badge(c.partyName,COLORS[group(c.party)]),callStamp,votes,share);
        line.append(label,track);card.append(line);rows.set(c.id,{votes,share,rank,callStamp,track:track.firstChild});
      }
      side.append(card);cardRefs.set(d.id,{card,rate,stamp,rows});
    }
  }else{
    side.append(el('p','地図から都道府県を選ぶと候補者別の開票速報を表示します。','muted'));
    const prefs=data.prefectures.filter(p=>!view.block||p.block===view.block);
    const grid=el('div',undefined,'pref-list');
    for(const p of prefs)grid.append(btn(p.name,()=>pick(p.block,p.name),'chip'));
    side.append(grid);
  }
  const logs=el('div',undefined,'live-logs');side.append(el('h3','当確ログ'),logs);
  side.append(btn('最終結果へ進む',()=>finishLive(),'button quiet'));
  side.logs=logs;return side;
}
let liveSide;
function jump(id){
  const d=live.districts.find(d=>d.id===id);if(!d)return;
  view.block=d.block;view.pref=d.pref;render();
  requestAnimationFrame(()=>document.getElementById('district-'+id)?.scrollIntoView({behavior:'smooth',block:'start'}));
}
function liveScreen(){
  const layout=el('div',undefined,'studio-grid');
  mapView=renderMap(data,view,pick);layout.append(mapView.element);
  liveSide=liveCards();layout.append(liveSide);app.append(layout);
  updateLive();
  if(state.phase==='live')timer=setInterval(updateLive,200);
}
function eventLabel(e){
  if(e.type==='district')return e.districtName+' ・ '+e.partyName+' '+e.name+'氏 当選確実';
  return e.blockName+'比例 ・ '+e.partyName+' '+e.name+' '+e.kind;
}
function lossLabel(e,c){return e.districtName+' ・ '+c.partyName+' '+c.name+'氏 小選挙区落選確実';}
function renderLogs(events){
  const log=liveSide.logs;log.replaceChildren();
  for(const e of [...events].reverse().slice(0,40)){
    const time=clockLabel(e.time)+' ・ ';
    if(e.type==='district'){
      log.append(btn(time+eventLabel(e),()=>jump(e.id),'log-link'));
      for(const c of e.defeated??[])log.append(btn(time+lossLabel(e,c),()=>jump(e.id),'log-link loss-link'));
    }else log.append(el('p',time+eventLabel(e),'muted'));
  }
}
function updateLive(){
  if(!state||state.phase!=='live'||!clock)return;
  const t=clock.tick(),tot=totalsAt(live,t),fresh=tot.events.filter(e=>e.time>lastTime);
  state.elapsed=t;state.speed=clock.speed;state.paused=clock.paused;
  header(tot.seats,true);
  if(fresh.length){
    const prefs=fresh.filter(e=>e.type==='district').map(e=>e.pref);
    mapView.update(prefectureColors(data,live.districts,tot.called),prefs);
    if(sound&&!clock.paused){
      const special=fresh.some(e=>e.type==='district'&&(important.includes(e.name)||e.losers?.some(n=>important.includes(n))||e.defeated?.length));
      chime(special);
    }
    for(const e of fresh.filter(e=>e.type==='district'&&(important.includes(e.name)||e.losers?.some(n=>important.includes(n)))).slice(0,4)){
      const d=live.districts.find(d=>d.id===e.id),lost=e.losers.find(n=>important.includes(n));
      toast('【速報】'+eventLabel(e)+(lost?'・'+lost+'氏 小選挙区落選確実':''),()=>jump(e.id),true);
    }
    const losses=fresh.filter(e=>e.type==='district').flatMap(e=>(e.defeated??[]).map(c=>clockLabel(e.time)+' '+lossLabel(e,c)));
    news([...losses,...fresh.slice(-8).map(e=>clockLabel(e.time)+' '+eventLabel(e))].join('　◆　'));
    renderLogs(tot.events);
  }else if(lastTime<0||!mapView.initialized){
    mapView.update(prefectureColors(data,live.districts,tot.called));mapView.initialized=true;
    renderLogs(tot.events);
  }
  if(fresh.length)mapView.initialized=true;
  for(const d of live.districts){
    const ref=cardRefs.get(d.id);if(!ref)continue;
    const current=provisional(d,t);
    ref.rate.textContent='開票率 '+Math.round(current.progress*100)+'%';
    ref.stamp.hidden=!tot.called.has(d.id);
    for(const [index,c] of current.rows.entries()){
      const row=ref.rows.get(c.id);row.rank.textContent=current.progress>0?(index+1)+'位':'';
      row.callStamp.hidden=!(tot.called.has(d.id)&&c.id===d.winner.id);
      row.votes.textContent=c.votes.toLocaleString('ja-JP');
      row.share.textContent=c.share.toFixed(1)+'%';row.track.style.width=c.share+'%';
    }
  }
  lastTime=t;
  if(t-lastSaved>=3){persist();lastSaved=t;}
  if(t>=360)finishLive();
}
function finishLive(){
  clearInterval(timer);if(clock){clock.elapsed=360;clock.paused=true;}
  state.elapsed=360;state.phase='result';persist();render();
}
function result(){
  app.append(resultPanel(data,state,live,reset,async()=>{
    const text=shareText(state,live,data);
    try{await navigator.clipboard.writeText(text);toast('シェア用テキストをコピーしました。');}
    catch{const box=el('textarea');box.value=text;box.setAttribute('readonly','');app.prepend(box);box.select();toast('テキストを選択しました。コピーしてください。');}
  }));
  header(live.seats,true);news('開票確定 ・ 民主 '+live.seats.dpj+'議席、自民 '+live.seats.ldp+'議席');
}
function render(){
  clearInterval(timer);clearTimeout(timer);app.replaceChildren();
  if(!state){header({});title();return;}
  if(state.phase==='prep')prepare();
  else if(state.phase==='campaign')campaign();
  else if(state.phase==='closing')closing();
  else if(state.phase==='live'){
    live??=calculate(data,state);clock??=new CountClock(state.elapsed,state.speed,state.paused);
    liveScreen();
  }else if(state.phase==='result'){live??=calculate(data,state);result();}
}
document.querySelectorAll('[data-speed]').forEach(b=>b.onclick=()=>{
  if(!clock||state?.phase!=='live')return;
  clock.control(Number(b.dataset.speed),false);updateLive();if(state.phase==='live')persist();
});
$('pause').onclick=()=>{if(!clock||state?.phase!=='live')return;clock.control(clock.speed,!clock.paused);updateLive();persist();};
$('sound').onclick=async()=>{
  if(sound)sound=false;else{sound=await enableAudio();if(sound)chime();else toast('このブラウザでは音声を開始できません。');}
  if(state){state.sound=sound;persist();}
  header(state?.phase==='live'?totalsAt(live,clock.elapsed).seats:state?.phase==='result'?live.seats:preview?.seats,state?.phase==='live'||state?.phase==='result');
};
$('restart').onclick=reset;
try{
  data=await loadData();render();
}catch(e){
  console.error(e);app.replaceChildren(panel('データを読み込めませんでした'),el('p','HTTPサーバーまたはGitHub Pagesから開いてください。'),btn('再読み込み',()=>location.reload()));
}
