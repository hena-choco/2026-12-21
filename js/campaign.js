import {el,btn,panel} from './ui.js';
import {PARTY,COLORS} from './state.js';
import {RIVAL_PARTIES,CAMPAIGN_LIMIT,CAMPAIGN_BONUS,campaignComplete} from './campaignPlan.js';

export function campaignPanel(data,state,view,change,close){
  const p=panel('最終遊説','CAMPAIGN DESK'),selected=new Set(state.campaign.map(c=>c.id));
  p.append(el('p','遊説先 '+selected.size+' / '+CAMPAIGN_LIMIT+' 都道府県','leader-pill'),
    el('p','47都道府県から異なる5か所を選択してください。各党は遊説先の候補に +'+CAMPAIGN_BONUS+'pt の補正を得ます。','muted'));
  const list=el('div',undefined,'campaign-pref-grid');
  for(const pref of data.prefectures){
    const active=selected.has(pref.name);
    const b=btn(pref.name+(active?' ✓':''),()=>change(s=>{
      const i=s.campaign.findIndex(c=>c.id===pref.name);
      if(i>=0)s.campaign.splice(i,1);
      else if(s.campaign.length<CAMPAIGN_LIMIT)s.campaign.push({kind:'pref',id:pref.name});
    }),'chip '+(active?'active':''));
    b.disabled=!active&&selected.size>=CAMPAIGN_LIMIT;b.setAttribute('aria-pressed',String(active));list.append(b);
  }
  const rivals=el('details');rivals.open=true;rivals.append(el('summary','他党の遊説予定'));
  for(const party of RIVAL_PARTIES){
    const row=el('div',undefined,'rival-plan');
    const name=el('strong',PARTY[party]);name.style.color=COLORS[party];row.append(name);
    const places=state.rivalCampaign?.[party]??[];
    row.append(el('span',places.join(' ・ '),'muted'));rivals.append(row);
  }
  p.append(rivals,list);
  const next=btn('投票締め切り 20:00 へ',()=>{
    if(campaignComplete(state,data))close();
  },'button primary');
  next.disabled=!campaignComplete(state,data);p.append(next);
  return p;
}
