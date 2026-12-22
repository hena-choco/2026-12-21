import {el,btn} from './ui.js';
import {COLORS,PARTY} from './state.js';

function ballots(round,seed){
  const list=round.flatMap((c,i)=>Array(c.votes).fill(i));
  let n=seed>>>0;
  for(let i=list.length-1;i>0;i--){
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    const j=Math.floor(n/4294967296*(i+1));[list[i],list[j]]=[list[j],list[i]];
  }
  return list;
}
export function voteStages(outcome){
  const stages=[];
  for(const [label,vote] of [['衆議院',outcome.lower],['参議院',outcome.senate]]){
    stages.push({label,round:'第1回投票',rows:vote.first,total:vote.total,majority:vote.majority,ballots:vote.ballots??null,field:'first'});
    if(vote.runoff)stages.push({label,round:'決選投票',rows:vote.runoff,total:vote.total,majority:vote.majority,ballots:vote.ballots??null,field:'runoff'});
  }
  return stages;
}
export function voteStudio(outcome,partyFor,onComplete){
  const host=el('section',undefined,'vote-studio'),head=el('div',undefined,'vote-studio-head');
  const live=el('span','● 開票速報','vote-live'),title=el('strong','首相指名選挙');
  head.append(live,title);host.append(head);
  const stageNav=el('div',undefined,'vote-stages'),screen=el('div',undefined,'vote-screen');
  const summary=el('div',undefined,'vote-summary'),controls=el('div',undefined,'vote-controls');
  summary.setAttribute('aria-live','polite');
  const feed=el('div',undefined,'ballot-feed'),feedTitle=el('h3','投票記録');
  host.append(el('p','個別の投票先はゲーム内の割当です。参院の所属は会派を基に推計しています。','muted'),stageNav,screen,feedTitle,feed,summary,controls);
  const stages=voteStages(outcome);
  let frame=0,run=0,speed=1;
  const color=name=>COLORS[partyFor(name)]??'#64748b';
  const partyLabel=name=>PARTY[partyFor(name)]??(name==='白票'?'白票':'その他');
  function ballotLine(b,field){
    const row=el('div',undefined,'ballot-line');
    const who=el('span',b.voter+' ・ '+(PARTY[b.party]??'その他'));
    row.append(who,el('small',b.location,'muted'),el('strong','→ '+(b[field]??'投票なし')));
    return row;
  }
  function speedControls(skip){
    controls.replaceChildren();
    for(const n of [1,2,5]){
      const b=btn(n+'x',()=>{speed=n;speedControls(skip);},'chip '+(speed===n?'active':''));
      b.setAttribute('aria-pressed',String(speed===n));controls.append(b);
    }
    controls.append(btn('結果を表示',skip,'button quiet'));
  }
  function fullRecords(){
    feedTitle.textContent='全投票記録 ・ ゲーム内の割当';
    feed.replaceChildren();
    for(const s of stages){
      if(!s.ballots)continue;
      const details=el('details'),body=el('div',undefined,'ballot-feed');
      details.append(el('summary',s.label+' '+s.round+' ・ '+s.ballots.length+'票'),body);
      let loaded=false;
      details.ontoggle=()=>{if(details.open&&!loaded){loaded=true;for(const b of s.ballots)body.append(ballotLine(b,s.field));}};
      feed.append(details);
    }
  }
  function nav(active){
    stageNav.replaceChildren();
    stages.forEach((s,i)=>{
      const tag=el('span',s.label+' '+s.round,'vote-stage '+(i===active?'current':i<active?'complete':''));
      stageNav.append(tag);
    });
  }
  function renderStage(index,counts,opened){
    const s=stages[index];nav(index);screen.replaceChildren();
    const meta=el('div',undefined,'vote-meta');
    meta.append(el('h3',s.label+' 首相指名投票'),el('span',s.round,'vote-round'));
    const progress=el('div',undefined,'vote-progress'),fill=el('i');fill.style.width=(s.total?opened/s.total*100:0)+'%';progress.append(fill);
    const info=el('div',undefined,'vote-meta');
    info.append(el('span','開票 '+opened.toLocaleString('ja-JP')+' / '+s.total+'票'),el('span','過半数 '+s.majority+'票','vote-majority'));
    screen.append(meta,info,progress);
    const ordered=s.rows.map((c,i)=>({...c,i,count:counts[i]||0})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'ja'));
    for(const c of ordered){
      const card=el('article',undefined,'vote-candidate'),line=el('div',undefined,'vote-meta');
      const label=el('div',undefined,'vote-person');label.append(el('strong',c.name),el('small',partyLabel(c.name)));
      const number=el('strong',c.count.toLocaleString('ja-JP'),'vote-number');
      line.append(label,number);
      const track=el('div',undefined,'vote-track'),bar=el('i'),mark=el('b');
      bar.style.background=color(c.name);bar.style.width=(s.total?c.count/s.total*100:0)+'%';
      mark.style.left=(s.total?s.majority/s.total*100:0)+'%';mark.title='過半数 '+s.majority+'票';
      track.append(bar,mark);card.append(line,track);
      if(opened===s.total&&c.count>=s.majority)card.classList.add('vote-majority-hit');
      screen.append(card);
    }
  }
  function final(){
    run++;if(frame&&typeof window!=='undefined')window.cancelAnimationFrame(frame);
    live.textContent='● 指名確定';live.classList.add('resolved');
    const last=stages.at(-1);
    if(last)renderStage(stages.length-1,last.rows.map(c=>c.votes),last.total);
    nav(stages.length);summary.replaceChildren();
    const banner=el('div',undefined,'vote-winner');
    banner.append(el('small','内閣総理大臣 指名'),el('strong',outcome.winner+' ・ 指名確定'),el('span',partyLabel(outcome.winner)));
    summary.append(banner);
    for(const [label,v] of [['衆議院',outcome.lower],['参議院',outcome.senate]]){
      const row=el('div',undefined,'vote-house-result');
      row.append(el('span',label),el('strong',v.winner||'指名なし'),el('small',v.runoff?'決選投票':'第1回投票'));summary.append(row);
    }
    if(outcome.lower.winner!==outcome.senate.winner)
      summary.append(el('p','両院の指名が異なり、協議不調を仮定して衆議院の指名を採用します。','muted'));
    fullRecords();controls.replaceChildren(btn('開票を再生',play,'button quiet'));onComplete?.();
  }
  function play(){
    const token=++run;
    if(typeof window==='undefined'||!window.requestAnimationFrame||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){final();return;}
    live.textContent='● 開票速報';live.classList.remove('resolved');summary.replaceChildren();
    speedControls(final);feedTitle.textContent='投票記録 ・ ゲーム内の割当';feed.replaceChildren();
    let index=0,last=null,elapsed=0,opened=0,counts=[],order=[];
    const prepare=()=>{
      const s=stages[index];order=s.ballots?s.ballots.map(b=>s.rows.findIndex(c=>c.name===b[s.field])):ballots(s.rows,172+index*37);
      counts=s.rows.map(()=>0);opened=0;elapsed=0;feed.replaceChildren();
    };
    if(!stages.length){final();return;}prepare();renderStage(0,counts,0);
    const tick=now=>{
      if(token!==run)return;
      if(host.isConnected===false)return;
      const s=stages[index],duration=s.ballots?order.length/12*1000:(s.label==='衆議院'?4200:3000);
      if(last!==null)elapsed+=Math.max(0,now-last)*speed;
      last=now;
      const progress=Math.min(1,elapsed/duration);
      const target=Math.floor(order.length*progress);
      if(target!==opened){
        while(opened<target){
          const i=order[opened];if(i>=0)counts[i]++;
          if(s.ballots)feed.prepend(ballotLine(s.ballots[opened],s.field));
          opened++;
        }
        renderStage(index,counts,opened);
      }
      if(progress>=1){
        if(index===stages.length-1){final();return;}
        index++;prepare();renderStage(index,counts,0);
      }
      frame=window.requestAnimationFrame(tick);
    };
    frame=window.requestAnimationFrame(tick);
  }
  // Start after mounting so the first frame can safely check connectivity.
  if(typeof window!=='undefined'&&window.requestAnimationFrame)window.requestAnimationFrame(()=>{if(host.isConnected!==false)play();});
  else final();
  return host;
}
