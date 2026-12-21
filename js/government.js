import {cabinetEffects,PARTY,group} from './state.js';
import {cabinetCatalogue,canonicalName} from './politicians.js';
import {random} from './countingEngine.js';
import {el,btn,panel,select,badge} from './ui.js';

const opposition={ldp:'若林正俊',komei:'山口那津男',jcp:'志位和夫',other:'平沼赳夫',
  your:'渡辺喜美',daichi:'鈴木宗男',nippon:'田中康夫',hrp:'大川隆法'};
const partners=['dpj','sdp','pnp'];
const upper={dpj:117,sdp:5,pnp:2,ldp:84,komei:21,jcp:7,other:1,your:0,daichi:0,nippon:0,hrp:0};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function electedPeople(data,state,result){
  const catalogue=cabinetCatalogue(data,state),byName=new Map();
  const add=(name,party,chamber,location)=>{
    const key=canonicalName(name);
    if(!byName.has(key))byName.set(key,{name,party:group(party),chamber,location});
  };
  for(const d of result.districts)add(d.winner.name,d.winner.party,'衆議院',d.name);
  for(const b of result.pr)for(const c of b.elected)add(c.name,c.party,'衆議院',b.name+'比例');
  for(const p of data.cabinetMembers??[])if(p.chamber==='参議院')add(p.name,p.party,p.chamber,'参議院');
  return [...byName.values()].map(p=>{
    const known=catalogue.find(c=>canonicalName(c.name)===canonicalName(p.name));
    return {...p,abilities:known?.abilities};
  });
}
export function formationOptions(data,state,result){
  return electedPeople(data,state,result).filter(p=>partners.includes(p.party));
}
export function startGovernment(data,state,result){
  const options=formationOptions(data,state,result);
  const preferred=options.find(p=>canonicalName(p.name)===canonicalName(state.leader))??options.find(p=>p.party==='dpj')??options[0];
  return {stage:'negotiate',pm:preferred?.name??'',sdp:true,pnp:true,concession:'balanced',outcome:null,ministries:{}};
}
function countVotes(seats,gov,fx,r,agreement,upperHouse=false){
  const votes=new Map(),add=(n,v)=>{if(v>0)votes.set(n,(votes.get(n)||0)+v);};
  const pm=gov.pm,pmParty=gov.pmParty;
  const strength=clamp(fx.readiness*.65+fx.metrics.unity*.2+fx.metrics.clean*.15+
    (gov.concession==='compromise'?12:gov.concession==='firm'?-14:5),0,100);
  const agreed=agreement;
  const support={dpj:pmParty==='dpj'||strength>=55,sdp:pmParty==='sdp'||agreed.sdp,pnp:pmParty==='pnp'||agreed.pnp};
  const nominee={...opposition,dpj:pmParty==='dpj'?pm:gov.dpjNominee,sdp:'福島瑞穂',pnp:'亀井静香'};
  const dissent=clamp((62-fx.readiness)/100+(50-fx.metrics.unity)/250,0,.45);
  for(const [p,n] of Object.entries(seats)){
    if(!n)continue;
    if(partners.includes(p)&&support[p]){
      const defect=p===pmParty?Math.floor(n*dissent):Math.floor(n*dissent*.7);
      add(pm,n-defect);add(opposition.ldp,defect);
    }else if(p==='other'){
      if(upperHouse){add('白票',n);continue;}
      const h=Math.min(n,4);add(opposition.other,h);
      if(strength>=62)add(pm,n-h);else add(opposition.other,n-h);
    }else if(['your','daichi','nippon'].includes(p)&&strength>=62)add(pm,n);
    else add(nominee[p]??'その他・無所属候補',n);
  }
  const first=[...votes].map(([name,votes])=>({name,votes})).sort((a,b)=>b.votes-a.votes||a.name.localeCompare(b.name,'ja'));
  const total=first.reduce((n,c)=>n+c.votes,0),majority=Math.floor(total/2)+1;
  let winner=first[0]?.name??null,runoff=null;
  if(first[0]?.votes<majority&&first.length>1){
    const [a,b]=first,second=new Map([[a.name,a.votes],[b.name,b.votes]]);
    for(const c of first.slice(2)){
      const dest=c.name===pm||[nominee.sdp,nominee.pnp].includes(c.name)?(second.has(pm)?pm:a.name):
        second.has(opposition.ldp)?opposition.ldp:(strength>=62&&second.has(pm)?pm:a.name);
      second.set(dest,second.get(dest)+c.votes);
    }
    runoff=[...second].map(([name,votes])=>({name,votes})).sort((a,b)=>b.votes-a.votes||a.name.localeCompare(b.name,'ja'));
    winner=runoff[0].votes===runoff[1].votes?(r()<.5?runoff[0].name:runoff[1].name):runoff[0].name;
  }
  return {first,runoff,winner,total,majority,agreed,strength:Math.round(strength)};
}
export function holdNomination(data,state,result,gov){
  const options=formationOptions(data,state,result),pm=options.find(p=>canonicalName(p.name)===canonicalName(gov.pm));
  if(!pm)return null;
  const fx=cabinetEffects(state,data),r=random((state.seed^0x93ab)>>>0);
  const previous=cabinetCatalogue(data,state).find(p=>canonicalName(p.name)===canonicalName(state.leader));
  if(pm.abilities){
    const a=pm.abilities,b=previous?.abilities??{leadership:65,policy:65,integrity:65};
    fx.readiness=clamp(fx.readiness+(a.leadership-b.leadership)*.22+(a.policy-b.policy)*.12+(a.integrity-b.integrity)*.12,0,100);
    fx.metrics.unity=clamp(fx.metrics.unity+(a.leadership-b.leadership)*.2,0,100);
    fx.metrics.clean=clamp(fx.metrics.clean+(a.integrity-b.integrity)*.2,0,100);
  }
  const settings={...gov,pm:pm.name,pmParty:pm.party,dpjNominee:options.find(p=>p.party==='dpj')?.name??'民主党候補'};
  const strength=clamp(fx.readiness*.65+fx.metrics.unity*.2+fx.metrics.clean*.15+
    (gov.concession==='compromise'?12:gov.concession==='firm'?-14:5),0,100);
  const agreed={};
  for(const [p,threshold] of [['sdp',62],['pnp',59]])agreed[p]=!!gov[p]&&strength+(r()-.5)*12>=threshold;
  const lower=countVotes(result.seats,settings,fx,r,agreed);
  const senate=countVotes(upper,settings,fx,r,agreed,true);
  const winner=lower.winner; // Lower house prevails if the houses cannot agree.
  return {lower,senate,winner,government:canonicalName(winner)===canonicalName(pm.name)};
}
export function defaultMinistries(data,state,result,winner){
  const people=electedPeople(data,state,result),winnerPerson=people.find(p=>canonicalName(p.name)===canonicalName(winner));
  const party=winnerPerson?.party??(winner===opposition.ldp?'ldp':winner===opposition.komei?'komei':winner===opposition.jcp?'jcp':'other');
  const used=new Set([canonicalName(winner)]),roles={};
  for(const role of data.cabinet.roles){
    if(role.kind==='party')continue;
    const original=state.cabinet[role.id],eligible=people.filter(p=>!used.has(canonicalName(p.name)));
    const preferred=eligible.find(p=>canonicalName(p.name)===canonicalName(original)&&
      (partners.includes(party)?partners.includes(p.party):p.party===party));
    const pick=preferred??eligible.filter(p=>partners.includes(party)?partners.includes(p.party):p.party===party)
      .sort((a,b)=>(b.abilities?.policy??55)-(a.abilities?.policy??55))[0]??eligible[0];
    roles[role.id]=pick?.name??'';if(pick)used.add(canonicalName(pick.name));
  }
  return roles;
}
function voteDisplay(title,vote){
  const box=el('section',undefined,'government-box');box.append(el('h3',title),
    el('p','投票 '+vote.total+' ・ 過半数 '+vote.majority,'muted'));
  for(const [i,round] of [vote.first,vote.runoff].entries()){
    if(!round)continue;
    if(i)box.append(el('strong','決選投票'));
    for(const c of round)box.append(el('p',c.name+'　'+c.votes+'票','detail-line'));
  }
  return box;
}
export function governmentPanel(data,state,result,change,finish){
  const gov=state.government,p=panel('政権発足プロセス','GOVERNMENT FORMATION');
  if(gov.stage==='negotiate'){
    p.append(el('h3','連立協議'),el('p','社民党・国民新党との政策協議を設定します。人事の準備度と協議方針が合意に影響します。','muted'));
    for(const k of ['sdp','pnp']){
      const row=el('div',undefined,'role-row');row.append(el('strong',PARTY[k]+'党'),select([['yes','連立協議を行う'],['no','単独政権を目指す']],gov[k]?'yes':'no',v=>change(s=>{s.government[k]=v==='yes';})));p.append(row);
    }
    p.append(select([['balanced','協議方針・均衡'],['compromise','政策調整を重視'],['firm','政策の独自性を重視']],gov.concession,v=>change(s=>{s.government.concession=v;})));
    const options=formationOptions(data,state,result);
    p.append(el('h3','首相指名候補'),select([['','未選択'],...options.map(c=>[c.name,c.name+' ・ '+PARTY[c.party]+' ・ '+c.chamber])],gov.pm,v=>change(s=>{s.government.pm=v;})));
    const vote=btn('首相指名投票へ',()=>change(s=>{
      const g=s.government,out=holdNomination(data,s,result,g);if(!out)return;
      g.outcome=out;g.stage='vote';
    }),'button primary');vote.disabled=!gov.pm;p.append(vote);
  }else if(gov.stage==='vote'){
    const out=gov.outcome;
    p.append(el('h3','連立協議結果'));
    for(const k of ['sdp','pnp'])p.append(el('p',PARTY[k]+' ・ '+(out.lower.agreed[k]?'合意':'連立不成立'),'detail-line'));
    p.append(voteDisplay('衆議院 首相指名投票',out.lower),voteDisplay('参議院 首相指名投票',out.senate),
      el('p','指名結果 '+out.winner,'leader-pill'));
    if(out.lower.winner!==out.senate.winner)p.append(el('p','両院の指名が異なるため、協議不調を仮定して衆議院の指名を採用します。','muted'));
    if(!out.government)p.append(el('p','予定した首相候補は指名されませんでした。指名された候補による組閣へ進みます。','muted'));
    p.append(btn('閣僚人事へ',()=>change(s=>{
      const g=s.government;g.ministries=defaultMinistries(data,s,result,g.outcome.winner);g.stage='cabinet';
    }),'button primary'));
  }else{
    const people=electedPeople(data,state,result),used=new Set([canonicalName(gov.outcome.winner)]);
    p.append(el('h3',gov.outcome.winner+' 内閣'));
    for(const role of data.cabinet.roles.filter(r=>r.kind!=='party')){
      const row=el('div',undefined,'role-row');
      const options=[['','未任命'],...people.map(c=>[c.name,c.name+' ・ '+PARTY[c.party],
        used.has(canonicalName(c.name))||Object.entries(gov.ministries).some(([id,n])=>id!==role.id&&canonicalName(n)===canonicalName(c.name))])];
      row.append(el('strong',role.name));
      if(gov.stage==='finished')row.append(el('span',gov.ministries[role.id]||'未任命'));
      else row.append(select(options,gov.ministries[role.id]||'',v=>change(s=>{s.government.ministries[role.id]=v;})));
      p.append(row);
    }
    if(gov.stage==='finished')p.append(el('p','内閣発足','leader-pill'));
    else{
      const incomplete=Object.values(gov.ministries).some(n=>!n);
      const launch=btn('内閣を発足させる',()=>{if(!incomplete)finish();},'button primary');launch.disabled=incomplete;p.append(launch);
    }
  }
  return p;
}
