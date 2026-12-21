import {el,btn,panel,badge} from './ui.js';
import {PARTY,COLORS} from './state.js';
export function campaignPanel(data,state,view,change,forecast,close){
  const p=panel('最終遊説','CAMPAIGN DESK');
  p.append(el('p','遊説ポイント残り '+(5-state.campaign.length)+' / 5','leader-pill'));
  p.append(el('p','地図でブロックまたは都道府県を選び、代表遊説を実行します。1回につき対象地域の民主候補に +2.5pt。','muted'));
  const block=data.blocks.find(b=>b.id===view.block),pref=data.prefectures.find(p=>p.name===view.pref);
  if(block){
    const b=btn(block.name+'全域へ遊説',()=>change(s=>{if(s.campaign.length<5)s.campaign.push({kind:'block',id:block.id});}),'button primary');
    b.disabled=state.campaign.length>=5;p.append(b);
  }
  if(pref){
    const b=btn(pref.name+'へ遊説',()=>change(s=>{if(s.campaign.length<5)s.campaign.push({kind:'pref',id:pref.name});}),'button primary');
    b.disabled=state.campaign.length>=5;p.append(b);
  }
  if(!block)p.append(el('p','全国地図から遊説先を選択してください。','muted'));
  for(const [i,c] of state.campaign.entries()){
    const line=el('div',undefined,'card-head');line.append(el('span',(i+1)+'回目 ・ '+(c.kind==='block'?data.blocks.find(b=>b.id===c.id)?.name:c.id)),
      btn('取り消す',()=>change(s=>{s.campaign.splice(i,1); }),'chip'));p.append(line);
  }
  p.append(el('h3','最終情勢ニュース'));
  p.append(el('p','全国予測　民主 '+forecast.seats.dpj+'議席 ・ 自民 '+forecast.seats.ldp+'議席','lead'));
  const totals={};let all=0;
  for(const d of forecast.districts)for(const c of d.rows){totals[c.party]=(totals[c.party]||0)+c.finalVotes;all+=c.finalVotes;}
  const row=el('div',undefined,'legend');
  for(const p of ['dpj','ldp','komei','jcp','sdp','pnp','your'])row.append(badge(PARTY[p]+' '+((totals[p]||0)/all*100).toFixed(1)+'%',COLORS[p]));
  p.append(row,el('p','小選挙区の推計得票率。開票時に変動します。','muted'),btn('投票締め切り 20:00 へ',close,'button primary'));
  return p;
}
