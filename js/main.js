import {loadData} from './dataAdapter.js';
import {createState,readSave,save,cost,group,PARTY,COLORS,KEY} from './state.js';
import {previewElection,BroadcastEngine,CountClock,totalsAt,provisional,clockLabel} from './countingEngine.js';
import {renderMap,prefectureColors} from './mapRenderer.js';
import {cabinetPanel} from './cabinet.js';
import {adjustmentPanel} from './adjustment.js';
import {campaignPanel} from './campaign.js';
import {resultPanel,shareText} from './result.js';
import {createBoard,meter} from './studioBoard.js';
import {enableAudio,chime} from './audio.js';
import {el,btn,panel,badge,bar,toast} from './ui.js';

const app=document.getElementById('app'),$=id=>document.getElementById(id);
let data,state=null,preview,live,engine,clock,timer,mapView,board,logHost,cardRefs=new Map();
let eventIndex=0,mapMinute=-1,logCount=-1,lastSaved=0,meterKey='',sound=false,highlight=null;
const initialView=()=>({block:null,pref:null,tab:'cabinet',filter:'all',search:'',page:0,layer:'map',liveTab:'districts'});
let view=initialView();
const phases={prep:'準備・人事',campaign:'最終遊説',closing:'投票締め切り',live:'開票速報',result:'最終結果'};

function persist(){if(state&&!save(state))toast('保存できませんでした。ブラウザの保存設定を確認してください。');}
function refreshPreview(){preview=previewElection(data,state);}
function change(fn){
  const next=structuredClone(state);fn(next);
  if(cost(next,data)>100){toast('政治資金・調整力が不足しています。');render();return;}
  state=next;persist();refreshPreview();const y=window.scrollY;render();requestAnimationFrame(()=>window.scrollTo(0,y));
}
function pick(block,pref){
  view.block=block;view.pref=pref;view.page=0;view.search='';
  if(state.phase==='prep')view.tab='adjustment';
  if(state.phase==='live')view.liveTab='districts';
  render();
}
function currentTotals(){return state?.phase==='live'?totalsAt(live,clock.elapsed):null;}
function paintMap(fresh=[]){
  if(!mapView)return;
  const actual=state.phase==='live',source=actual?live:preview;
  if(!source)return;
  const called=actual?totalsAt(source,clock.elapsed).called:null;
  mapView.update(prefectureColors(data,source.districts,called,highlight),fresh.filter(e=>e.type==='district').map(e=>e.pref));
  mapView.updateSeats(source.districts,called,highlight,clock?.elapsed??0,fresh.filter(e=>e.type==='district').map(e=>e.id));
}
function header(seats={},actual=false,breakdown=null){
  $('phase-name').textContent=state?phases[state.phase]:'タイトル';
  $('restart').hidden=!state;$('speed-controls').hidden=state?.phase!=='live';
  $('clock').textContent=state?.phase==='live'?(clock.paused?'停止中 ':'開票中 ')+clockLabel(clock.elapsed):state?.phase==='result'?'開票確定 02:00':'準備中';
  $('pause').textContent=clock?.paused?'再開':'一時停止';$('pause').disabled=!!state?.pendingAlert;
  document.querySelectorAll('[data-speed]').forEach(b=>{
    b.classList.toggle('active',Number(b.dataset.speed)===(clock?.speed??1));b.disabled=!!state?.pendingAlert;
  });
  $('sound').textContent='音声 '+(sound?'ON':'OFF');$('sound').setAttribute('aria-pressed',String(sound));
  const key=JSON.stringify([seats,breakdown?.districtSeats,breakdown?.prSeats,actual]);
  if(key!==meterKey){meterKey=key;meter($('seat-meter'),$('meter-labels'),seats,breakdown,actual);}
  board?.update(seats,breakdown,state?.baselineSeats,highlight,actual);
}
function toggleHighlight(p){
  highlight=highlight===p?null:p;
  if(state?.phase==='live'){const t=currentTotals();header(t.seats,true,live);}
  else if(state?.phase==='result')header(live.seats,true,live);
  else header(preview?.seats??{},false,preview);
  paintMap();
}
function title(){
  const hero=panel(null,'ELECTION STUDIO / 2009');hero.classList.add('hero');
  hero.append(el('h1','鳩山の野望 2009'),el('p','影の内閣を編成し、選挙区を調整する。投票締め切りの瞬間から、政権交代の行方を追う。','lead'));
  hero.append(btn('政権交代への指揮をとる',()=>{
    if(readSave()&&!confirm('保存データを新しいゲームで上書きしますか？'))return;
    state=createState(data);state.sound=sound;persist();refreshPreview();render();
  },'button primary'));
  const old=readSave();
  if(old)hero.append(btn('続きから',()=>resume(old),'button quiet'),btn('最初から',()=>{
    if(confirm('保存データを上書きしますか？')){state=createState(data);state.sound=sound;persist();refreshPreview();render();}
  },'button quiet'));
  app.append(hero);
  const steps=el('div',undefined,'intro-grid');
  for(const [n,t,d] of [['01','準備・人事','影の大臣、公認、重点区を編成'],['02','最終遊説','5回の遊説を全国に配分'],['03','開票速報','20:00から翌02:00までの生中継']]){
    const card=panel(t,n);card.append(el('p',d,'muted'));steps.append(card);
  }
  app.append(steps);
}
function resume(s){
  state=s;sound=!!state.sound;
  if(sound)enableAudio().then(ok=>{if(!ok&&state){sound=false;state.sound=false;persist();}});
  refreshPreview();
  if(state.phase==='live'||state.phase==='result'){
    engine=new BroadcastEngine(data,state);live=engine.advance(state.phase==='result'?360:state.elapsed);
    eventIndex=live.events.length;
    if(state.phase==='live'){clock=new CountClock(state.elapsed,state.speed,true);state.paused=true;if(state.pendingAlert)view.liveTab='alerts';}
  }
  render();
}
function reset(){
  if(!confirm('現在の保存を消してタイトルに戻りますか？'))return;
  clearInterval(timer);clearTimeout(timer);timer=null;
  try{localStorage.removeItem(KEY);localStorage.removeItem('hatoyama-studio-v3');}catch{}
  state=null;clock=null;live=null;engine=null;preview=null;highlight=null;view=initialView();meterKey='';render();
}
function mountMap(){
  mapView=renderMap(data,view,pick,id=>state.phase==='live'?jump(id):pick(
    data.prefectures.find(p=>p.name===data.districts.find(d=>d.districtId===id)?.prefecture)?.block,
    data.districts.find(d=>d.districtId===id)?.prefecture));
  paintMap();
}
function prepare(){
  const layout=el('div',undefined,'studio-grid');mountMap();layout.append(mapView.element);
  const side=el('div',undefined,'side');
  const budget=panel('準備予算','POLITICAL RESOURCES'),spent=cost(state,data);
  budget.append(el('p','政治資金・党内調整力　'+(100-spent).toFixed(1)+' / 100 pt','leader-pill'),bar(100-spent,'#f59e0b'));side.append(budget);
  const tabs=el('div',undefined,'tabs');
  for(const [id,label] of [['cabinet','① 影の大臣'],['adjustment','② 選挙区調整'],['candidate','③ 候補者選定']]){
    tabs.append(btn(label,()=>{view.tab=id;view.page=0;view.search='';render();},'tab '+(view.tab===id?'active':'')));
  }
  side.append(tabs,view.tab==='cabinet'?cabinetPanel(data,state,change):adjustmentPanel(data,state,view,change,view.tab));
  side.append(btn('公示・投開票へ進む',()=>{state.phase='campaign';view.block=null;view.pref=null;persist();refreshPreview();render();},'button primary wide'));
  layout.append(side);app.append(layout);header(preview.seats,false,preview);
}
function campaign(){
  const layout=el('div',undefined,'studio-grid');mountMap();layout.append(mapView.element);
  layout.append(campaignPanel(data,state,view,change,preview,()=>{state.phase='closing';persist();render();}));
  app.append(layout);header(preview.seats,false,preview);
}
function closing(){
  const p=panel('投票締め切り','COUNTDOWN'),n=el('div','00:03','countdown');
  p.append(n,el('p','投票締め切り 20:00 までのカウントダウン','lead'));app.append(p);header(preview.seats,false,preview);
  const deadline=performance.now()+3000;
  timer=setInterval(()=>{const remaining=Math.max(0,Math.ceil((deadline-performance.now())/1000));
    n.textContent='00:'+String(remaining).padStart(2,'0');if(!remaining)beginLive();},100);
}
function beginLive(){
  state.phase='live';state.elapsed=0;state.speed=1;state.paused=false;state.baselineSeats={...preview.seats};
  state.pins??=[];state.handledAlerts??=[];state.pendingAlert=null;
  engine=new BroadcastEngine(data,state);live=engine.result;clock=new CountClock();
  eventIndex=0;lastSaved=0;view.block=null;view.pref=null;view.liveTab='districts';persist();render();
}
function pin(id){
  state.pins??=[];
  if(state.pins.includes(id))state.pins=state.pins.filter(x=>x!==id);
  else if(state.pins.length<5)state.pins.push(id);
  else{toast('ピン留めは5区までです。');return;}
  persist();render();
}
function jump(id){
  const d=live.districts.find(d=>d.id===id);if(!d)return;
  view.block=d.block;view.pref=d.pref;view.liveTab='districts';render();
  requestAnimationFrame(()=>document.getElementById('district-'+id)?.scrollIntoView({behavior:'smooth',block:'start'}));
}
function eventLabel(e){
  if(e.type==='reversal')return e.districtName+' ・ '+e.partyName+' '+e.name+'氏 逆転（前首位 '+e.previousName+'氏）';
  if(e.type==='district')return e.districtName+' ・ '+e.partyName+' '+e.name+'氏 当選確実';
  return e.blockName+'比例 ・ '+e.partyName+' '+e.name+' '+e.kind;
}
function districtCard(d){
  const card=el('article',undefined,'live-card');card.id='district-'+d.id;
  const top=el('div',undefined,'card-head'),rate=el('span','','rate'),stamp=el('span','当確','stamp');
  top.append(el('strong',d.name),rate,stamp,btn(state.pins?.includes(d.id)?'ピン解除':'ピン留め',()=>pin(d.id),'chip'));card.append(top);
  const rows=new Map();
  for(const c of [...d.rows].sort((a,b)=>a.name.localeCompare(b.name,'ja'))){
    const line=el('div',undefined,'vote-row'),label=el('div',undefined,'vote-label'),votes=el('strong','0'),share=el('span','0.0%'),track=bar(0,COLORS[group(c.party)]);
    const rank=el('span','','vote-rank'),callStamp=el('span','当確','stamp');callStamp.hidden=true;
    label.append(rank,el('span',c.name+' ・ '+c.status),badge(c.partyName,COLORS[group(c.party)]),callStamp,votes,share);
    line.append(label,track);card.append(line);rows.set(c.id,{votes,share,rank,callStamp,track:track.firstChild});
  }
  cardRefs.set(d.id,{card,rate,stamp,rows});return card;
}
function resolveAlert(action){
  const e=state.pendingAlert;if(!e)return;
  if(action==='pin'&&!state.pins.includes(e.id)){
    if(state.pins.length>=5){toast('ピン留めは5区までです。');return;}
    state.pins.push(e.id);
  }
  state.editorial??=[];state.editorial.push({id:e.id,time:e.time,mode:action});
  state.pendingAlert=null;clock.control(clock.speed,false);state.paused=false;persist();
  view.liveTab=action==='pin'?'pins':'districts';render();
}
function livePanel(){
  cardRefs=new Map();
  const side=el('div',undefined,'side'),tabs=el('div',undefined,'tabs');
  for(const [id,label] of [['districts','選挙区一覧'],['pins','ピン留め監視'],['alerts','中継・緊急判断']]){
    tabs.append(btn(label,()=>{view.liveTab=id;render();},'tab '+(view.liveTab===id?'active':'')));
  }
  side.append(tabs);
  const p=panel(view.liveTab==='pins'?'ピン留め監視':view.liveTab==='alerts'?'中継コメント・緊急判断':view.pref?view.pref+' 開票状況':'選挙区一覧','LIVE DESK');
  if(view.liveTab==='pins'){
    p.append(el('p',(state.pins?.length||0)+' / 5 区','leader-pill'));
    if(!state.pins?.length)p.append(el('p','選挙区カードからピン留めできます。','muted'));
    for(const id of state.pins??[]){const d=live.districts.find(d=>d.id===id);if(d)p.append(districtCard(d));}
  }else if(view.liveTab==='alerts'){
    const e=state.pendingAlert;
    if(e){
      p.append(el('p',eventLabel(e),'leader-pill'),el('p','逆転速報のため自動停止中です。中継方針を選んで再開してください。','muted'),
        btn('逆転を速報して再開',()=>resolveAlert('report'),'button primary'),
        btn('確認を優先して再開',()=>resolveAlert('verify'),'button quiet'),
        btn('監視に追加して再開',()=>resolveAlert('pin'),'button quiet'));
    }else p.append(el('p','現在、緊急判断はありません。終盤の接戦逆転時に自動停止します。','muted'));
    for(const item of [...(state.editorial??[])].reverse().slice(0,5)){
      const d=live.districts.find(d=>d.id===item.id);
      p.append(el('p',clockLabel(item.time)+' ・ '+(d?.name??item.id)+' ・ '+({report:'逆転を速報',verify:'確認を優先',pin:'監視に追加'}[item.mode]??'確認済み'),'muted'));
    }
    for(const e of live.events.filter(e=>e.type==='reversal').slice(-10).reverse())
      p.append(btn(clockLabel(e.time)+' ・ '+eventLabel(e),()=>jump(e.id),'log-link'));
  }else if(view.pref){
    p.append(btn('← ブロックに戻る',()=>pick(view.block,null),'button quiet'));
    for(const d of live.districts.filter(d=>d.pref===view.pref))p.append(districtCard(d));
  }else{
    p.append(el('p','県境地図または定数ブロックから都道府県を選択してください。','muted'));
    const grid=el('div',undefined,'pref-list');
    for(const p0 of data.prefectures.filter(p0=>!view.block||p0.block===view.block))
      grid.append(btn(p0.name,()=>pick(p0.block,p0.name),'chip'));
    p.append(grid);
  }
  side.append(p);
  const logs=panel('直近の当確・逆転ログ','LIVE LOG');logHost=el('div',undefined,'live-logs');logs.append(logHost);side.append(logs);
  side.append(btn('最終結果へ進む',()=>finishLive(),'button quiet'));
  return side;
}
function renderLogs(){
  if(!logHost||logCount===live.events.length)return;
  logCount=live.events.length;logHost.replaceChildren();
  for(const e of [...live.events].reverse().slice(0,50)){
    const text=clockLabel(e.time)+' ・ '+eventLabel(e);
    if(e.type==='district'||e.type==='reversal')logHost.append(btn(text,()=>jump(e.id),'log-link '+(e.type==='reversal'?'loss-link':'')));
    else logHost.append(el('p',text,'muted'));
    for(const c of e.defeated??[])logHost.append(btn(clockLabel(e.time)+' ・ '+e.districtName+' ・ '+c.partyName+' '+c.name+'氏 小選挙区落選確実',()=>jump(e.id),'log-link loss-link'));
  }
}
function liveScreen(){
  const layout=el('div',undefined,'studio-grid live-studio');mountMap();layout.append(mapView.element,livePanel());app.append(layout);
  updateLive(false);if(state.phase==='live')timer=setInterval(()=>updateLive(true),200);
}
function updateLive(allowAlert){
  if(!state||state.phase!=='live'||!clock)return;
  const t=clock.tick();live=engine.advance(t);const tot=totalsAt(live,t),fresh=live.events.slice(eventIndex);
  eventIndex=live.events.length;state.elapsed=t;state.speed=clock.speed;state.paused=clock.paused;
  if(allowAlert&&t<360&&!clock.paused&&!state.pendingAlert&&(state.handledAlerts?.length||0)<3){
    const alert=fresh.find(e=>e.type==='reversal'&&e.time>=210);
    if(alert){
      clock.control(clock.speed,true);state.elapsed=clock.elapsed;state.paused=true;
      state.pendingAlert=alert;state.handledAlerts.push(alert.id+'-'+alert.time);view.liveTab='alerts';persist();render();return;
    }
  }
  header(tot.seats,true,live);
  if(engine.minute!==mapMinute){mapMinute=engine.minute;paintMap(fresh);}
  if(fresh.length&&sound&&!clock.paused)chime(fresh.some(e=>e.type==='reversal'||e.defeated?.length));
  renderLogs();
  for(const d of live.districts){
    const ref=cardRefs.get(d.id);if(!ref)continue;
    const current=provisional(d,t);
    ref.rate.textContent='開票率 '+Math.round(current.progress*100)+'%';ref.stamp.hidden=d.call===null;
    for(const [index,c] of current.rows.entries()){
      const row=ref.rows.get(c.id);row.rank.textContent=current.progress>0?(index+1)+'位':'';
      row.callStamp.hidden=!(d.call!==null&&c.id===d.winner.id);
      row.votes.textContent=c.votes.toLocaleString('ja-JP');row.share.textContent=c.share.toFixed(1)+'%';row.track.style.width=c.share+'%';
    }
  }
  if(t-lastSaved>=3){persist();lastSaved=t;}
  if(t>=360)finishLive();
}
function finishLive(){
  clearInterval(timer);live=engine.finish();if(clock){clock.elapsed=360;clock.paused=true;}
  state.elapsed=360;state.paused=true;state.pendingAlert=null;state.phase='result';persist();render();
}
function result(){
  app.append(resultPanel(data,state,live,reset,async()=>{
    const text=shareText(state,live,data);
    try{await navigator.clipboard.writeText(text);toast('シェア用テキストをコピーしました。');}
    catch{const box=el('textarea');box.value=text;box.setAttribute('readonly','');app.prepend(box);box.select();toast('テキストを選択しました。コピーしてください。');}
  }));header(live.seats,true,live);
}
function render(){
  clearInterval(timer);clearTimeout(timer);app.replaceChildren();mapView=null;cardRefs=new Map();
  mapMinute=-1;logCount=-1;logHost=null;board=null;
  if(!state){header();title();return;}
  board=createBoard(toggleHighlight);
  if(state.phase==='prep')prepare();
  else if(state.phase==='campaign')campaign();
  else if(state.phase==='closing')closing();
  else if(state.phase==='live')liveScreen();
  else if(state.phase==='result')result();
  app.append(board.element);
}
document.querySelectorAll('[data-speed]').forEach(b=>b.onclick=()=>{
  if(!clock||state?.phase!=='live'||state.pendingAlert)return;
  clock.control(Number(b.dataset.speed),false);updateLive(true);persist();
});
$('pause').onclick=()=>{if(!clock||state?.phase!=='live'||state.pendingAlert)return;
  clock.control(clock.speed,!clock.paused);updateLive(true);persist();};
$('sound').onclick=async()=>{
  if(sound)sound=false;else{sound=await enableAudio();if(sound)chime();else toast('このブラウザでは音声を開始できません。');}
  if(state){state.sound=sound;persist();}
  const tot=currentTotals();
  header(tot?.seats??(state?.phase==='result'?live.seats:preview?.seats)??{},!!tot||state?.phase==='result',tot?live:state?.phase==='result'?live:preview);
};
$('restart').onclick=reset;
try{data=await loadData();render();}
catch(e){console.error(e);app.replaceChildren(panel('データを読み込めませんでした'),el('p','HTTPサーバーまたはGitHub Pagesから開いてください。'),btn('再読み込み',()=>location.reload()));}
