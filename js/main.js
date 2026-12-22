import {loadData} from './dataAdapter.js';
import {createState,readSave,save,group,PARTY,COLORS,KEY,hydrateCabinet,resolveNextCabinet} from './state.js';
import {BroadcastEngine,CountClock,totalsAt,provisional,clockLabel} from './countingEngine.js';
import {renderMap,prefectureColors} from './mapRenderer.js';
import {cabinetPanel} from './cabinet.js';
import {setupDesk} from './setupDesk.js';
import {directoryPanel} from './directory.js';
import {proportionalDesk} from './proportionalDesk.js';
import {liveLists} from './liveLists.js';
import {profileCard} from './candidateProfile.js';
import {startGovernment,governmentPanel} from './government.js';
import {campaignPanel} from './campaign.js';
import {ensureCampaignPlans,campaignComplete} from './campaignPlan.js';
import {resultPanel,shareText} from './result.js';
import {createBoard,meter} from './studioBoard.js';
import {PRE_ELECTION,changeSince2005} from './electionHistory.js';
import {enableAudio,chime} from './audio.js';
import {el,btn,panel,badge,bar,toast} from './ui.js';

const app=document.getElementById('app'),$=id=>document.getElementById(id);
let data,state=null,live,engine,clock,timer,mapView,board,logHost,lossHost,cardRefs=new Map();
let commentary=[],nextCommentAt=0;
let eventIndex=0,mapMinute=-1,logCount=-1,lastSaved=0,meterKey='',sound=false,highlight=null;
const initialView=()=>({block:null,pref:null,tab:'directory',filter:'all',search:'',page:0,layer:'map',liveTab:'districts'});
let view=initialView();
const phases={prep:'準備・人事',campaign:'最終遊説',closing:'投票締め切り',live:'開票速報',formation:'政権発足',result:'最終結果'};

function persist(){if(state&&!save(state))toast('保存できませんでした。ブラウザの保存設定を確認してください。');}
function change(fn){
  const next=structuredClone(state);fn(next);
  if(next.phase==='prep')resolveNextCabinet(next,data);
  state=next;persist();const y=window.scrollY;render();requestAnimationFrame(()=>window.scrollTo(0,y));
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
  const actual=state.phase==='live',source=actual?live:{districts:data.historicalDistricts};
  if(!source)return;
  const totals=actual?totalsAt(source,clock.elapsed):null;
  const called=totals?.called??null;
  mapView.updateProportional(actual?source.pr.filter(b=>totals.pr.has(b.id)):[],highlight);
  mapView.update(prefectureColors(data,source.districts,called,highlight),fresh.filter(e=>e.type==='district').map(e=>e.pref));
  mapView.updateSeats(source.districts,called,highlight,clock?.elapsed??0,fresh.filter(e=>e.type==='district').map(e=>e.id));
}
function header(seats=null,actual=false,breakdown=null){
  const mode=['formation','result'].includes(state?.phase)?'final':actual?'counting':'current';
  if(mode==='current'){seats=PRE_ELECTION.seats;breakdown=null;}
  seats??={};
  $('phase-name').textContent=state?phases[state.phase]:'タイトル';
  $('restart').hidden=!state;$('speed-controls').hidden=state?.phase!=='live';
  $('clock').textContent=state?.phase==='live'?(clock.paused?'停止中 ':'開票中 ')+clockLabel(clock.elapsed):['formation','result'].includes(state?.phase)?'開票確定 02:00':'準備中';
  $('pause').textContent=clock?.paused?'再開':'一時停止';$('pause').disabled=false;
  document.querySelectorAll('[data-speed]').forEach(b=>{
    b.classList.toggle('active',Number(b.dataset.speed)===(clock?.speed??1));b.disabled=false;
  });
  $('sound').textContent='音声 '+(sound?'ON':'OFF');$('sound').setAttribute('aria-pressed',String(sound));
  const key=JSON.stringify([seats,breakdown?.districtSeats,breakdown?.prSeats,mode]);
  if(key!==meterKey){meterKey=key;meter($('seat-meter'),$('meter-labels'),seats,breakdown,mode);}
  board?.update(seats,breakdown,PRE_ELECTION.seats,highlight,mode);
}
function toggleHighlight(p){
  highlight=highlight===p?null:p;
  if(state?.phase==='live'){const t=currentTotals();header(t.seats,true,live);}
  else if(['formation','result'].includes(state?.phase))header(live.seats,true,live);
  else header();
  paintMap();
}
function title(){
  const hero=panel(null,'ELECTION STUDIO / 2009');hero.classList.add('hero');
  hero.append(el('h1','鳩山の野望 2009'),el('p','次の内閣を編成し、選挙区を調整する。投票締め切りの瞬間から、政権交代の行方を追う。','lead'));
  hero.append(btn('政権交代への指揮をとる',()=>{
    if(readSave()&&!confirm('保存データを新しいゲームで上書きしますか？'))return;
    state=createState(data);state.sound=sound;persist();render();
  },'button primary'));
  const old=readSave();
  if(old)hero.append(btn('続きから',()=>resume(old),'button quiet'),btn('最初から',()=>{
    if(confirm('保存データを上書きしますか？')){state=createState(data);state.sound=sound;persist();render();}
  },'button quiet'));
  app.append(hero);
  const steps=el('div',undefined,'intro-grid');
  for(const [n,t,d] of [['01','準備・人事','議員確認、次の内閣、公認と名簿を編成'],['02','最終遊説','5回の遊説を全国に配分'],['03','開票速報','20:00から翌02:00までの生中継']]){
    const card=panel(t,n);card.append(el('p',d,'muted'));steps.append(card);
  }
  app.append(steps);
}
function resume(s){
  state=hydrateCabinet(s,data);
  if(state.phase==='closing'&&!campaignComplete(state,data))state.phase='campaign';
  if(['campaign','closing'].includes(state.phase))ensureCampaignPlans(state,data);
  sound=!!state.sound;
  if(sound)enableAudio().then(ok=>{if(!ok&&state){sound=false;state.sound=false;persist();}});
  if(['live','formation','result'].includes(state.phase)){
    engine=new BroadcastEngine(data,state);live=engine.advance(state.phase!=='live'?360:state.elapsed);
    eventIndex=live.events.length;
    if(state.phase==='live'){clock=new CountClock(state.elapsed,state.speed,true);state.paused=true;state.pendingAlert=null;if(view.liveTab==='alerts')view.liveTab='comments';commentary=[];nextCommentAt=performance.now();}
  }
  render();
}
function reset(){
  if(!confirm('現在の保存を消してタイトルに戻りますか？'))return;
  clearInterval(timer);clearTimeout(timer);timer=null;
  try{localStorage.removeItem(KEY);localStorage.removeItem('hatoyama-studio-v3');}catch{}
  state=null;clock=null;live=null;engine=null;highlight=null;view=initialView();meterKey='';render();
}
function mountMap(){
  mapView=renderMap(data,view,pick,id=>state.phase==='live'?jump(id):pick(
    data.prefectures.find(p=>p.name===data.districts.find(d=>d.districtId===id)?.prefecture)?.block,
    data.districts.find(d=>d.districtId===id)?.prefecture),state.phase!=='live');
  paintMap();
}
function prepare(){
  const layout=el('div',undefined,'prepare-wide');
  const tabs=el('div',undefined,'tabs');
  const steps=[['directory','① 候補者一覧'],['cabinet','② 次の内閣'],['candidate','③ 候補者選定'],['adjustment','④ 選挙区調整'],['proportional','⑤ 比例区調整']];
  for(const [id,label] of steps)tabs.append(btn(label,()=>{view.tab=id;render();},'tab '+(view.tab===id?'active':'')));
  layout.append(tabs,view.tab==='cabinet'?cabinetPanel(data,state,change):
    view.tab==='directory'?directoryPanel(data,view):
    view.tab==='proportional'?proportionalDesk(data,state,view,change):setupDesk(data,state,view,change,view.tab));
  const i=steps.findIndex(([id])=>id===view.tab),nav=el('div',undefined,'filter-row');
  if(i>0)nav.append(btn('前の工程',()=>{view.tab=steps[i-1][0];render();},'button quiet'));
  if(i<steps.length-1)nav.append(btn('次の工程へ',()=>{view.tab=steps[i+1][0];render();},'button primary'));
  nav.append(btn('公示・投開票へ進む',()=>{state.phase='campaign';ensureCampaignPlans(state,data);view.block=null;view.pref=null;persist();render();},'button primary'));
  layout.append(nav);app.append(layout);header();
}
function campaign(){
  const layout=el('div',undefined,'studio-grid');mountMap();layout.append(mapView.element);
  layout.append(campaignPanel(data,state,view,change,()=>{if(!campaignComplete(state,data))return;state.phase='closing';persist();render();}));
  app.append(layout);header();
}
function closing(){
  const p=panel('投票締め切り','COUNTDOWN'),n=el('div','00:03','countdown');
  p.append(n,el('p','投票締め切り 20:00 までのカウントダウン','lead'));app.append(p);header();
  const deadline=performance.now()+3000;
  timer=setInterval(()=>{const remaining=Math.max(0,Math.ceil((deadline-performance.now())/1000));
    n.textContent='00:'+String(remaining).padStart(2,'0');if(!remaining)beginLive();},100);
}
function beginLive(){
  state.phase='live';state.elapsed=0;state.speed=1;state.paused=false;state.baselineSeats={...PRE_ELECTION.seats};
  commentary=[];nextCommentAt=performance.now();
  engine=new BroadcastEngine(data,state);live=engine.result;clock=new CountClock();
  eventIndex=0;lastSaved=0;view.block=null;view.pref=null;view.liveTab='districts';persist();render();
}
function jump(id){
  const d=live.districts.find(d=>d.id===id);if(!d)return;
  view.block=d.block;view.pref=d.pref;view.liveTab='districts';render();
  requestAnimationFrame(()=>document.getElementById('district-'+id)?.scrollIntoView({behavior:'smooth',block:'start'}));
}
function eventLabel(e){
  if(e.type==='district')return e.districtName+' ・ '+e.partyName+' '+e.name+'氏 当選確実';
  return e.blockName+'比例 ・ '+e.partyName+' '+e.name+' '+e.kind;
}
function districtCard(d){
  const card=el('article',undefined,'live-card');card.id='district-'+d.id;
  const top=el('div',undefined,'card-head'),rate=el('span','','rate'),stamp=el('span','当確','stamp');
  top.append(el('strong',d.name),rate,stamp);card.append(top);
  const rows=new Map();
  for(const c of [...d.rows].sort((a,b)=>a.name.localeCompare(b.name,'ja'))){
    const line=el('div',undefined,'vote-row'),label=el('div',undefined,'vote-label'),votes=el('strong','0'),share=el('span','0.0%'),track=bar(0,COLORS[group(c.party)]);
    const rank=el('span','','vote-rank'),callStamp=el('span','当確','stamp');callStamp.hidden=true;
    label.append(rank,el('span',c.name+' ・ '+c.status),badge(c.partyName,COLORS[group(c.party)]),callStamp,votes,share);
    line.append(label,track);
    const info=el('details');info.append(el('summary','候補者紹介'),profileCard(c,data.candidateProfiles,{location:d.name}));
    line.append(info);card.append(line);rows.set(c.id,{votes,share,rank,callStamp,track:track.firstChild});
  }
  cardRefs.set(d.id,{card,rate,stamp,rows});return card;
}
function updateCommentary(){
  if(clock.paused||performance.now()<nextCommentAt)return;
  nextCommentAt=performance.now()+10000;
  const pending=live.districts.filter(d=>d.call===null);
  const pool=pending.length?pending:live.districts;
  if(!pool.length)return;
  const d=pool[Math.floor(Math.random()*pool.length)],current=provisional(d,clock.elapsed);
  const first=current.rows[0],second=current.rows[1];
  let text=d.name+' ・ ';
  if(d.call!==null)text+=d.winner.partyName+' '+d.winner.name+' 当選確実';
  else if(!current.progress||!first?.votes)text+='開票待ち';
  else text+='開票率 '+Math.round(current.progress*100)+'% ・ '+first.partyName+' '+first.name+' '+first.share.toFixed(1)+'%'+
    (second?' / '+second.partyName+' '+second.name+' '+second.share.toFixed(1)+'%':'');
  commentary.unshift({id:d.id,text,time:clockLabel(clock.elapsed)});
  commentary=commentary.slice(0,8);
  const host=document.getElementById('commentary-feed');
  if(host)paintCommentary(host);
}
function paintCommentary(host){
  host.replaceChildren();
  if(!commentary.length)host.append(el('p','選挙区の中継を準備中です。','muted'));
  for(const c of commentary)host.append(btn(c.time+' ・ '+c.text,()=>jump(c.id),'log-link'));
}
function livePanel(){
  cardRefs=new Map();
  const side=el('div',undefined,'side'),tabs=el('div',undefined,'tabs');
  for(const [id,label] of [['districts','選挙区一覧'],['pr','比例名簿'],['comments','中継コメント']]){
    tabs.append(btn(label,()=>{view.liveTab=id;render();},'tab '+(view.liveTab===id?'active':'')));
  }
  side.append(tabs);
  const p=panel(view.liveTab==='pr'?'比例名簿':view.liveTab==='comments'?'中継コメント':view.pref?view.pref+' 開票状況':'選挙区一覧','LIVE DESK');
  if(view.liveTab==='pr'){
    const host=el('div');host.id='live-pr-lists';host.dataset.count=String(live.calls.length);
    liveLists(host,data,state,live,view);p.append(host);
  }else if(view.liveTab==='comments'){
    const feed=el('div',undefined,'live-logs');feed.id='commentary-feed';
    paintCommentary(feed);p.append(el('p','約10秒ごとに選挙区を抽選して更新します。','muted'),feed);
  }else if(view.pref){
    p.append(btn('← ブロックに戻る',()=>pick(view.block,null),'button quiet'));
    for(const d of live.districts.filter(d=>d.pref===view.pref))p.append(districtCard(d));
  }else{
    p.append(el('p','地図または小選挙区から都道府県を選択してください。','muted'));
    const grid=el('div',undefined,'pref-list');
    for(const p0 of data.prefectures.filter(p0=>!view.block||p0.block===view.block))
      grid.append(btn(p0.name,()=>pick(p0.block,p0.name),'chip'));
    p.append(grid);
  }
  side.append(p);
  const logs=panel('当選確実一覧','ELECTION CALLS');logHost=el('div',undefined,'live-logs');logs.append(logHost);side.append(logs);
  const losses=panel('閣僚・入閣予定者 落選確実','CABINET CALLS');
  lossHost=el('div',undefined,'live-logs');losses.append(lossHost);side.append(losses);
  side.append(btn('最終結果へ進む',()=>finishLive(),'button quiet'));
  return side;
}
function jumpPr(block){
  view.prBlock=block;view.liveTab='pr';render();
  requestAnimationFrame(()=>document.getElementById('live-pr-lists')?.scrollIntoView({behavior:'smooth',block:'start'}));
}
function renderLogs(){
  if(!logHost||logCount===live.calls.length)return;
  logCount=live.calls.length;logHost.replaceChildren();
  const calls=[...live.calls].reverse();
  if(!calls.length)logHost.append(el('p','当選確実はまだありません。','muted'));
  for(const e of calls.slice(0,view.allCalls?calls.length:50)){
    const previous=e.type==='district'?data.winners2005.districts[e.id]:null;
    const change=previous?changeSince2005(previous,e.party):'';
    const label=clockLabel(e.time)+' ・ '+eventLabel(e)+(change?' ・ 2005年比 '+change:'');
    const box=el('div',undefined,'call-profile');
    box.append(btn(label,()=>e.type==='district'?jump(e.id):jumpPr(e.block),'log-link'));
    box.append(profileCard({id:e.candidateId,name:e.name,party:e.party,partyName:e.partyName},
      data.candidateProfiles,{location:e.type==='district'?e.districtName:e.blockName+'比例区',type:e.type==='district'?'小選挙区当選':e.kind,elected:true}));
    logHost.append(box);
  }
  if(calls.length>50)logHost.append(btn(view.allCalls?'最新50件を表示':'全件を表示',()=>{
    view.allCalls=!view.allCalls;logCount=-1;renderLogs();
  },'button quiet'));
  lossHost?.replaceChildren();
  for(const e of calls.filter(e=>e.type==='district')){
    for(const c of e.cabinetDefeated??[])lossHost?.append(btn(clockLabel(e.time)+' ・ '+e.districtName+' ・ '+c.name+' 入閣予定（'+c.role+'） 小選挙区落選確実',()=>jump(e.id),'log-link loss-link'));
    for(const c of e.defeated??[])lossHost?.append(btn(clockLabel(e.time)+' ・ '+e.districtName+' ・ '+c.name+' 元'+c.title+' 小選挙区落選確実',()=>jump(e.id),'log-link loss-link'));
  }
  if(lossHost&&!lossHost.childElementCount)lossHost.append(el('p','落選確実はまだありません。','muted'));
}
function liveScreen(){
  const layout=el('div',undefined,'studio-grid live-studio');mountMap();layout.append(mapView.element,livePanel());app.append(layout);
  updateLive(false);if(state.phase==='live')timer=setInterval(()=>updateLive(true),200);
}
function updateLive(allowAlert){
  if(!state||state.phase!=='live'||!clock)return;
  const t=clock.tick();live=engine.advance(t);const tot=totalsAt(live,t),fresh=live.events.slice(eventIndex);
  eventIndex=live.events.length;state.elapsed=t;state.speed=clock.speed;state.paused=clock.paused;
  updateCommentary();
  header(tot.seats,true,live);
  if(engine.minute!==mapMinute){mapMinute=engine.minute;paintMap(fresh);}
  if(fresh.length&&sound&&!clock.paused)chime(fresh.some(e=>e.type==='reversal'||e.defeated?.length||e.cabinetDefeated?.length));
  renderLogs();
  const prHost=document.getElementById('live-pr-lists');
  if(prHost&&prHost.dataset.count!==String(live.calls.length)){
    prHost.dataset.count=String(live.calls.length);liveLists(prHost,data,state,live,view);
  }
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
  state.elapsed=360;state.paused=true;state.pendingAlert=null;state.phase='formation';state.government??=startGovernment(data,state,live);persist();render();
}
function formation(){
  state.government??=startGovernment(data,state,live);
  app.append(governmentPanel(data,state,live,change,()=>{
    state.government.stage='finished';state.phase='result';persist();render();
  }));header(live.seats,true,live);
}
function result(){
  if(state.government)app.append(governmentPanel(data,state,live,change,()=>{}));
  app.append(resultPanel(data,state,live,reset,async()=>{
    const text=shareText(state,live,data);
    try{await navigator.clipboard.writeText(text);toast('シェア用テキストをコピーしました。');}
    catch{const box=el('textarea');box.value=text;box.setAttribute('readonly','');app.prepend(box);box.select();toast('テキストを選択しました。コピーしてください。');}
  }));header(live.seats,true,live);
}
function render(){
  clearInterval(timer);clearTimeout(timer);app.replaceChildren();mapView=null;cardRefs=new Map();
  mapMinute=-1;logCount=-1;logHost=null;lossHost=null;board=null;
  if(!state){header();title();return;}
  board=createBoard(toggleHighlight);
  if(state.phase==='prep')prepare();
  else if(state.phase==='campaign')campaign();
  else if(state.phase==='closing')closing();
  else if(state.phase==='live')liveScreen();
  else if(state.phase==='formation')formation();
  else if(state.phase==='result')result();
  app.append(board.element);
}
document.querySelectorAll('[data-speed]').forEach(b=>b.onclick=()=>{
  if(!clock||state?.phase!=='live')return;
  clock.control(Number(b.dataset.speed),false);updateLive(true);persist();
});
$('pause').onclick=()=>{if(!clock||state?.phase!=='live')return;
  clock.control(clock.speed,!clock.paused);updateLive(true);persist();};
$('sound').onclick=async()=>{
  if(sound)sound=false;else{sound=await enableAudio();if(sound)chime();else toast('このブラウザでは音声を開始できません。');}
  if(state){state.sound=sound;persist();}
  const tot=currentTotals();
  header(tot?.seats??(['formation','result'].includes(state?.phase)?live.seats:null),!!tot||['formation','result'].includes(state?.phase),tot||['formation','result'].includes(state?.phase)?live:null);
};
$('restart').onclick=reset;
try{data=await loadData();render();}
catch(e){console.error(e);app.replaceChildren(panel('データを読み込めませんでした'),el('p','HTTPサーバーまたはGitHub Pagesから開いてください。'),btn('再読み込み',()=>location.reload()));}
