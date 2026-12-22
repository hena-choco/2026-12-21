import {el,badge} from './ui.js';
import {PARTY,COLORS,group} from './state.js';

export function profileCard(candidate,profiles={},options={}){
  const id=candidate.id??candidate.candidateId,profile=candidate.profile??profiles[id];
  const party=group(candidate.party),card=el('article',undefined,'candidate-profile');
  const head=el('div',undefined,'profile-head');
  head.append(el('strong',candidate.name),badge(candidate.partyName||PARTY[party],COLORS[party]));
  card.append(head);
  if(options.location)card.append(el('p',options.location,'profile-location'));
  const facts=el('div',undefined,'profile-facts');
  if(profile?.houseWins!==null&&profile?.houseWins!==undefined){
    facts.append(el('span','衆院当選歴 '+profile.houseWins+'回'));
    if(options.elected)facts.append(el('span','今回で '+(profile.houseWins+1)+'回目'));
  }else facts.append(el('span',candidate.status||'当選歴未収録'));
  if(options.type)facts.append(el('span',options.type));
  card.append(facts);
  const career=[...(profile?.career??[]),...(profile?.education??[])];
  if(career.length)card.append(el('p','経歴　'+career.join(' / '),'profile-career'));
  else card.append(el('p','略歴の要点は未収録','muted'));
  if(profile?.source){
    const label=profile.source.includes('asahi.com')?'朝日新聞 候補者プロフィール':
      profile.source.includes('sangiin.go.jp')?'参議院 投票結果':'国会議員白書 議員ページ';
    const a=el('a',label);a.href=profile.source;a.target='_blank';a.rel='noopener noreferrer';card.append(a);
  }
  return card;
}
