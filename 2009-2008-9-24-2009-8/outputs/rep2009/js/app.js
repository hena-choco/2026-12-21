import {estimateDistrict,campaignShift,makeLists,simulate,rankResult,PARTY_ORDER,rng} from './election.js';
import {drawMap,colorFor} from './map.js';
import {judge,localJudge} from './ai_judge.js';

const $=id=>document.getElementById(id);
const names={ldp:'自民',dpj:'民主',komei:'公明',jcp:'共産',sdp:'社民',pnp:'国民新',your:'みんな',ind:'無所属'};
const statNames={leadership:'統率',rhetoric:'発信',policy:'政策',base:'地盤',funds:'資金',integrity:'清廉'};
const offices={ldp:['官房長官','財務','総務','厚生労働','農林水産','経済産業'],dpj:['幹事長','財政担当','総務担当','社会保障担当','農政担当','経済産業担当']};
const baseSupport={ldp:31,dpj:24,komei:4,jcp:4,sdp:2,pnp:1,your:1};
const saveKey='hatoyama-yabou-v1';
let data,state,tab='dashboard',pref='東京',settings={},active=false,toastTimer,countTimer;
function el(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function error(msg){$('error').textContent=msg;$('error').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('error').hidden=true,6000);}
function save(){try{localStorage.setItem(saveKey,JSON.stringify(state));}catch{error('保存できませんでした。ブラウザの保存設定を確認してください。');}}
function readSave(){try{const s=JSON.parse(localStorage.getItem(saveKey));return s?.version===1 && ['ldp','dpj'].includes(s.party) && s.turn>=1 && s.turn<=24?s:null;}catch{return null;}}
function stats(p){return Object.entries(statNames).map(([k,n])=>n+' '+p.stats[k]).join(' / ');}
function option(value,label){const o=el('option',label);o.value=value;return o;}
function chooseParty(p){
  const roster=Object.values(data.people).filter(x=>x.real && x.party===p && !['鳩山由紀夫','麻生太郎'].includes(x.name));
  const preferred=p==='ldp'?['河村建夫','中川昭一','町村信孝','舛添要一','石破茂','二階俊博']:['小沢一郎','岡田克也','菅直人','前原誠司','枝野幸男','野田佳彦'];
  roster.sort((a,b)=>(preferred.includes(a.name)?preferred.indexOf(a.name):99)-(preferred.includes(b.name)?preferred.indexOf(b.name):99));
  state={version:1,party:p,turn:1,shift:{},segments:{},cabinet:roster.slice(0,6).map(x=>x.id),lists:makeLists(data,p),unity:75,history:[],finished:false,seed:2009,budget:100,dispatch:[],localBoost:{}};
  active=true;save();renderGame();
}
function effectiveData(){
  const modes=new Map(Object.values(state.lists).flat().map(x=>[x.id,x.mode]));
  const districts=data.districts.map(d=>{
    let candidates=d.candidates.filter(id=>modes.get(id)!=='off');
    if(d.reserve && modes.has(d.reserve) && modes.get(d.reserve)!=='off'){
      candidates=candidates.filter(id=>data.people[id].party!=='komei');candidates.push(d.reserve);
    }
    const impact=Object.values(state.segments);
    const avg=impact.length?impact.reduce((a,b)=>a+b,0)/impact.length:0;
    const urban=(state.segments['都市部無党派']||0)*(d.urban-.5);
    const adjustment=(avg+urban)*.002;
    return {...d,candidates,baseD:d.baseD+(state.party==='dpj'?adjustment+(state.localBoost?.[d.id]||0):0),baseL:d.baseL+(state.party==='ldp'?adjustment+(state.localBoost?.[d.id]||0):0)};
  });
  return {...data,districts};
}
function renderGame(){
  $('start').hidden=true;$('game').hidden=false;
  if(state.finished){showResults(false);return;}
  $('results').hidden=true;document.querySelector('.tabs').hidden=false;
  renderStatus();showTab(tab);renderDashboard();
}
function renderStatus(){
  const ev=data.events[state.turn-1];
  $('turn-label').textContent='TURN '+String(state.turn).padStart(2,'0')+' / 24';
  const date=state.turn===19 && state.history.some(h=>h.dissolution==='delay')?'2009-07-27':ev.date;
  $('date-label').textContent=date.replace(/-/g,'年').replace('年','年').replace(/年(\d\d)年/,'年$1月')+'日';
  $('party-label').textContent=state.party==='dpj'?'民主党・鳩山陣営':'自民党・麻生陣営';
  $('unity-label').textContent='党内結束 '+Math.round(state.unity)+' / 100';
  $('progress-fill').style.width=(state.turn/24*100)+'%';
}
function showTab(t){
  tab=t;
  for(const id of ['dashboard','cabinet','lists']) $(id).hidden=id!==t;
  document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===t));
  if(t==='cabinet') renderCabinet();
  if(t==='lists') renderLists();
}
function renderDashboard(){
  const ev=data.events[state.turn-1];
  $('event-title').textContent=state.turn===19 && state.history.some(h=>h.dissolution==='delay')?'衆議院解散（延期後）':ev.title;
  $('event-desc').textContent=state.turn===24?'投票率と各選挙区の得票を抽選し、開票速報を開始します。':ev.description;
  $('policy-form').hidden=state.turn===24;
  $('dissolution-wrap').hidden=!(state.turn===18 && state.party==='ldp');
  $('submit-policy').disabled=false;
  $('judge-result').replaceChildren();
  if(state.turn===24){
    $('judge-result').append(el('p','投開票日を迎えました。'));
    const b=el('button','開票速報を開始');b.onclick=()=>{state.finished=true;save();showResults(true);};$('judge-result').append(b);
  }
  renderSupport();renderMap();renderCampaignDesk();
}
function renderSupport(){
  const root=$('support-bars');root.replaceChildren();
  const raw=Object.fromEntries(Object.entries(baseSupport).map(([p,n])=>[p,Math.max(.2,n+(campaignShift(state.shift,state.turn)[p]||0))]));
  raw.none=Math.max(5,100-Object.values(raw).reduce((a,b)=>a+b,0));
  const sum=Object.values(raw).reduce((a,b)=>a+b,0);
  for(const [p,v] of Object.entries(raw)){
    const value=v/sum*100,row=el('div',undefined,'bar-row'),track=el('div',undefined,'track'),bar=el('i');
    bar.style.width=value+'%';bar.style.background=p==='ldp'?'#477fc2':p==='dpj'?'#c75a66':'#65b5b7';track.append(bar);
    row.append(el('span',p==='none'?'無党派':names[p]),track,el('b',value.toFixed(1)+'%'));root.append(row);
  }
  root.append(el('p','支持率はゲーム内推計です。','muted'));
}
function renderMap(){
  const current=effectiveData();
  drawMap($('map'),current,campaignShift(state.shift,state.turn),pref,p=>{pref=p;renderMap();});
  const root=$('district-panel');root.replaceChildren(el('h2',pref+'の小選挙区'));
  const grid=el('div',undefined,'district-grid');
  for(const d of current.districts.filter(x=>x.pref===pref)){
    const v=estimateDistrict(d,data.people,campaignShift(state.shift,state.turn));
    const dp=v.find(x=>x.party==='dpj')?.share||0,ld=v.find(x=>x.party==='ldp'||x.party==='komei')?.share||0;
    const b=el('button',d.number+'区');b.style.background=colorFor(dp-ld);
    b.onclick=()=>detail(d,v);grid.append(b);
  }
  root.append(grid);
}
function detail(d,v){
  $('detail-title').textContent=d.pref+' 第'+d.number+'区';
  const root=$('detail-content');root.replaceChildren(el('p','都市度 '+Math.round(d.urban*100)+' / 有権者 約'+Math.round(d.electorate/10000)+'万人','muted'));
  for(const x of v){
    const p=data.people[x.id],line=el('div',undefined,'detail-line');
    line.append(el('strong',p.name+' ・ '+names[p.party]+' ・ '+(x.share*100).toFixed(1)+'%'),el('small',stats(p),'muted'));root.append(line);
  }
  $('detail-dialog').showModal();
}
function renderCabinet(){
  $('cabinet-title').textContent=state.party==='ldp'?'麻生内閣の人事':'次の内閣の人事';
  const root=$('cabinet-fields');root.replaceChildren();
  const roster=Object.values(data.people).filter(p=>p.real && p.party===state.party && !['鳩山由紀夫','麻生太郎'].includes(p.name)).sort((a,b)=>a.name.localeCompare(b.name,'ja'));
  offices[state.party].forEach((office,i)=>{
    const box=el('div',undefined,'office'),label=el('label',office),sel=el('select');label.htmlFor='office-'+i;sel.id='office-'+i;
    for(const p of roster){const o=option(p.id,p.name);o.disabled=state.cabinet.some((id,j)=>j!==i&&id===p.id);sel.append(o);}
    sel.value=state.cabinet[i];
    const p=data.people[sel.value];box.append(label,sel,el('small',p.faction+' / '+stats(p)));
    sel.onchange=()=>{state.cabinet[i]=sel.value;save();renderCabinet();renderStatus();};
    root.append(box);
  });
  const a=cabinetMetrics();
  $('cabinet-note').textContent='平均統率 '+a.lead.toFixed(0)+' / 政策 '+a.policy.toFixed(0)+' / 資金 '+a.funds.toFixed(0)+' / 清廉 '+a.integrity.toFixed(0)+' / 派閥偏重 '+a.imbalance+'。人事変更は次の採点から反映されます。';
}
function cabinetMetrics(){
  const ps=state.cabinet.map(id=>data.people[id]).filter(Boolean),avg=k=>ps.reduce((a,p)=>a+p.stats[k],0)/Math.max(1,ps.length);
  const factions={};ps.forEach(p=>factions[p.faction]=(factions[p.faction]||0)+1);
  return {lead:avg('leadership'),policy:avg('policy'),funds:avg('funds'),integrity:avg('integrity'),imbalance:Math.max(0,...Object.values(factions))-1};
}
function renderLists(){
  const select=$('block-select'),old=select.value||data.blocks[0].id;
  select.replaceChildren(...data.blocks.map(b=>option(b.id,b.name+'（'+b.seats+'議席）')));select.value=old;
  const root=$('nomination-fields');root.replaceChildren();
  const locked=state.turn>19;
  if(locked) root.append(el('p','公認・名簿は確定済みです。','notice'));
  const list=state.lists[select.value];
  const sorted=[...list].sort((a,b)=>a.rank-b.rank || data.people[a.id].name.localeCompare(data.people[b.id].name,'ja'));
  for(const entry of sorted){
    const p=data.people[entry.id],row=el('div',undefined,'nom-row'),info=el('div');
    info.append(el('strong',p.name),el('small',p.district?'小選挙区 '+data.districtIndex[p.district].pref+' '+data.districtIndex[p.district].number+'区':'比例単独'));
    const mode=el('select');mode.setAttribute('aria-label',p.name+'の公認形態');
    const modes=p.district?[['dual','重複立候補'],['district','小選挙区のみ'],['off','公認なし']]:[['single','比例単独'],['off','名簿から外す']];
    mode.append(...modes.map(([v,n])=>option(v,n)));mode.value=entry.mode;mode.disabled=locked;
    const rank=el('select');rank.setAttribute('aria-label',p.name+'の比例順位');
    for(let i=1;i<=Math.max(30,list.length);i++)rank.append(option(i,i+'位'));
    rank.value=entry.rank;rank.disabled=locked || ['off','district'].includes(entry.mode);
    mode.onchange=()=>{
      if(mode.value==='off' && p.district){
        const d=data.districtIndex[p.district];
        const effective=effectiveData().districts.find(x=>x.id===d.id);
        if(effective.candidates.length<=2){error('この区では候補者を最低2人残してください。');mode.value=entry.mode;return;}
      }
      entry.mode=mode.value;save();renderLists();renderMap();
    };
    rank.onchange=()=>{entry.rank=Number(rank.value);save();renderLists();};
    row.append(info,mode,rank);root.append(row);
  }
}
function renderCampaignDesk(){
  const root=$('campaign-desk');root.replaceChildren();
  root.hidden=state.turn<20 || state.turn>23;
  if(root.hidden)return;
  root.append(el('h3','応援弁士の派遣'),el('p','遊説予算 '+(state.budget??100)+' / 100','muted'));
  if(state.pending || state.dispatch?.some(x=>x.turn===state.turn)){
    root.append(el('p','今ターンの派遣は実施済みです。','muted'));return;
  }
  const district=el('select');district.setAttribute('aria-label','派遣先');
  const current=effectiveData();
  const ordered=current.districts.map(d=>({d,v:estimateDistrict(d,current.people,campaignShift(state.shift,state.turn))})).sort((a,b)=>(a.v[0].share-a.v[1].share)-(b.v[0].share-b.v[1].share));
  for(const {d,v} of ordered)district.append(option(d.id,d.pref+' '+d.number+'区 ・ 首位差 '+((v[0].share-v[1].share)*100).toFixed(1)+'pt'));
  const speaker=el('select');speaker.setAttribute('aria-label','応援弁士');
  for(const p of Object.values(data.people).filter(p=>p.real && p.party===state.party))speaker.append(option(p.id,p.name+' ・ 発信 '+p.stats.rhetoric));
  root.append(el('label','派遣先'),district,el('label','応援弁士'),speaker);
  const send=el('button','派遣する');
  const cost=10;
  send.disabled=(state.budget??100)<cost;
  send.onclick=()=>{
    if(state.pending || state.dispatch?.some(x=>x.turn===state.turn) || (state.budget??100)<cost)return;
    const p=data.people[speaker.value],m=cabinetMetrics(),id=district.value;
    state.budget=(state.budget??100)-cost;
    state.localBoost??={};state.localBoost[id]=(state.localBoost[id]||0)+.006+p.stats.rhetoric*.00008+m.funds*.00002;
    state.dispatch??=[];state.dispatch.push({turn:state.turn,id,speaker:p.id});
    save();renderMap();renderCampaignDesk();
  };
  root.append(send);
}
function showAssessment(){
  const a=state.pending;if(!a)return;
  $('policy-form').hidden=true;
  const root=$('judge-result');root.replaceChildren();
  root.append(el('strong',a.media_headline),el('p',a.reason),el('p','支持率変動 '+(a.gain>=0?'+':'')+a.gain.toFixed(2)+'pt / リスク '+Math.round(a.risk)+' / '+(a.source==='api'?'API採点':'ローカル採点'),'muted'));
  if(a.incident)root.append(el('p','説明対応への批判が拡大。支持率と党内結束が低下しました。'));
  if(a.fallback)root.append(el('p','APIに接続できなかったため、ローカル採点を使用しました。','muted'));
  const next=el('button','次のターンへ');next.onclick=()=>{
    state.pending=null;state.turn++;save();tab='dashboard';$('policy-text').value='';renderGame();
  };root.append(next);
}
$('policy-form').addEventListener('submit',async e=>{
  e.preventDefault();if(!active || state.pending || state.turn>=24)return;
  const text=$('policy-text').value.trim();
  if(text.length<10){error('10文字以上で方針を入力してください。');return;}
  const button=$('submit-policy');button.disabled=true;button.textContent='採点中…';
  const ev=data.events[state.turn-1],m=cabinetMetrics();
  let result,fallback=false;
  try{result=await judge(text,ev.context,state.party,m.policy,settings);}
  catch{result=localJudge(text,ev.context,state.party,m.policy);fallback=true;}
  const singleExcess=Object.values(state.lists).reduce((sum,list)=>sum+Math.max(0,list.filter(x=>x.mode==='single').length-1),0);
  const risk=Math.max(1,Math.min(95,result.scandal_risk+(65-m.integrity)*.3+m.imbalance*1.2+(75-state.unity)*.15));
  let hash=state.seed;for(const ch of text)hash=(Math.imul(hash,31)+ch.codePointAt(0))>>>0;
  const random=rng(hash+state.turn),incident=random()<risk/100*.45;
  const gain=(result.support_shift[state.party]||0)+(m.funds-65)*.001-(incident?.55:0);
  result.support_shift[state.party]=gain;
  for(const [p,n] of Object.entries(result.support_shift))state.shift[p]=Math.max(-14,Math.min(14,(state.shift[p]||0)+n));
  for(const [s,n] of Object.entries(result.segment_impact))state.segments[s]=Math.max(-8,Math.min(8,(state.segments[s]||0)+n));
  state.unity=Math.max(10,Math.min(100,state.unity+(m.lead-65)*.025-m.imbalance*.35-singleExcess*.12-(incident?3:0)));
  const dissolution=state.turn===18&&state.party==='ldp'?$('dissolution').value:null;
  if(dissolution==='delay'){state.shift.ldp=Math.max(-14,(state.shift.ldp||0)-.3);state.unity=Math.min(100,state.unity+1);}
  state.seed=hash>>>0;
  state.pending={media_headline:result.media_headline,reason:result.reason,gain,risk,incident,source:result.source,fallback};
  state.history.push({turn:state.turn,gain,risk,incident,dissolution});
  save();button.disabled=false;button.textContent='採点して次へ';renderStatus();renderSupport();renderMap();renderCampaignDesk();showAssessment();
});
function showResults(animate){
  clearInterval(countTimer);
  for(const id of ['dashboard','cabinet','lists'])$(id).hidden=true;
  document.querySelector('.tabs').hidden=true;$('results').hidden=false;
  renderStatus();
  const current=effectiveData(),r=simulate(current,state,state.seed);
  const board=$('seat-board'),ticker=$('ticker'),final=$('final-result'),progress=$('count-progress');
  board.replaceChildren();ticker.replaceChildren();final.replaceChildren();progress.replaceChildren();
  const cells=el('div',undefined,'count-map');board.append(cells);
  const cellMap=new Map();
  const ordered=[...current.districts].sort((a,b)=>r.results[b.id].margin-r.results[a.id].margin);
  for(const d of current.districts){
    const cell=el('span',d.number);cell.title=d.pref+' '+d.number+'区';cell.className='count-cell';cells.append(cell);cellMap.set(d.id,cell);
  }
  const bar=el('div',undefined,'track'),fill=el('i');bar.append(fill);progress.append(bar);
  const counter=el('p');progress.append(counter);
  let count=0;
  function tick(limit){
    const batch=document.createDocumentFragment();
    while(count<limit && count<ordered.length){
      const d=ordered[count++],winner=data.people[r.results[d.id].winner],c=cellMap.get(d.id);
      c.style.background=winner.party==='dpj'?'#c75a66':winner.party==='ldp'?'#477fc2':'#7c6ca8';
      c.title=d.pref+' '+d.number+'区 '+winner.name+'（'+names[winner.party]+'）';
      if(animate)batch.prepend(el('div',d.pref+' '+d.number+'区　'+names[winner.party]+' 当確　'+winner.name));
    }
    if(animate){ticker.prepend(batch);while(ticker.children.length>30)ticker.lastChild.remove();}
    fill.style.width=count/300*100+'%';counter.textContent='小選挙区 '+count+' / 300 開票';
  }
  function finish(){
    counter.textContent='開票確定　投票率 '+(r.turnout*100).toFixed(2)+'%';
    const rank=rankResult(state.party,r.total);
    const labels=state.party==='dpj'?{S:'歴史的圧勝',A:'史実超え',B:'史実並み',C:'過半数確保',D:'政権交代失敗'}:
      {S:'奇跡の政権死守',A:'大善戦',B:'史実超えの踏みとどまり',C:'史実並みの大敗',D:'壊滅的敗北'};
    final.append(el('p','最終結果','eyebrow'),el('div','ランク '+rank,'result-rank'),el('h2',labels[rank]));
    const historical={dpj:308,ldp:119,komei:21,jcp:9,sdp:7,your:5,pnp:3,ind:8};
    const table=el('div',undefined,'result-table');
    const head=el('div',undefined,'result-row');
    for(const v of ['政党','小選挙区','比例','合計','史実'])head.append(el('strong',v));table.append(head);
    for(const p of [...PARTY_ORDER].sort((a,b)=>r.total[b]-r.total[a])){
      const row=el('div',undefined,'result-row');
      for(const v of [names[p],r.districtSeats[p],r.prSeats[p],r.total[p],historical[p]])row.append(el('span',String(v)));
      table.append(row);
    }
    final.append(table,el('p','史実値は第45回総選挙の議席数です。開票結果は仮候補と確率モデルによる推計です。','muted'));
    const reset=el('button','新しいゲーム','ghost');reset.onclick=resetGame;final.append(reset);
  }
  if(!animate){tick(300);finish();return;}
  tick(0);
  countTimer=setInterval(()=>{tick(Math.min(300,count+12));if(count>=300){clearInterval(countTimer);finish();}},300);
}
function resetGame(){
  if(!confirm('保存したゲームを削除して開始画面に戻りますか？'))return;
  clearInterval(countTimer);
  try{localStorage.removeItem(saveKey);}catch{}
  state=null;active=false;tab='dashboard';$('settings-dialog').close();$('game').hidden=true;$('start').hidden=false;
  $('resume').hidden=true;
}
$('settings-open').onclick=()=>$('settings-dialog').showModal();
$('save-settings').onclick=()=>{
  settings={provider:$('provider').value,key:$('api-key').value.trim()};
  $('settings-dialog').close();
  error(settings.key?'API採点を有効にしました。':'ローカル採点を使用します。');
};
$('reset-game').onclick=resetGame;
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>showTab(b.dataset.tab));
$('block-select').onchange=renderLists;
document.querySelectorAll('[data-party]').forEach(b=>b.onclick=()=>{chooseParty(b.dataset.party);});
$('resume').onclick=()=>{state=readSave();if(state){active=true;renderGame();if(state.pending)showAssessment();}};
async function init(){
  try{
    const keys=['districts','blocks','politicians','events'];
    const values=await Promise.all(keys.map(async k=>{
      const res=await fetch('data/'+k+'.json');if(!res.ok)throw Error(k);return res.json();
    }));
    const [districts,blocks,politicians,events]=values;
    data={districts,blocks,events,people:Object.fromEntries(politicians.map(p=>[p.id,p])),districtIndex:Object.fromEntries(districts.map(d=>[d.id,d]))};
    $('resume').hidden=!readSave();
  }catch{
    error('データを読み込めませんでした。ローカルHTTPサーバーまたはGitHub Pagesから開いてください。');
    document.querySelectorAll('[data-party]').forEach(b=>b.disabled=true);
  }
}
document.querySelectorAll('[data-party]').forEach(b=>b.disabled=true);
init().then(()=>{if(data)document.querySelectorAll('[data-party]').forEach(b=>b.disabled=false);});
