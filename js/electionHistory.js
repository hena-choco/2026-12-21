import {PARTY} from './state.js';

export const PRE_ELECTION={
  year:2009,label:'2009年 公示前現有議席',
  // みんなの党は結党時の4議席相当。その他は480からの残数。
  seats:{dpj:115,ldp:300,komei:31,jcp:9,sdp:7,pnp:4,your:4,daichi:1,nippon:0,hrp:0,other:9},
  source:'https://www.j-cast.com/2009/08/31048470.html'
};
const fullNames={dpj:'民主党',ldp:'自民党',komei:'公明党',jcp:'共産党',sdp:'社民党',
  pnp:'国民新党',your:'みんなの党',daichi:'新党大地',nippon:'新党日本',hrp:'幸福実現党',reform:'改革クラブ',other:'その他・無所属'};
export const partyName=p=>fullNames[p]??PARTY.other;
export function changeSince2005(previous,current){
  if(!previous||previous===current)return '';
  return partyName(previous)+'→'+partyName(current);
}
export function historicalDistricts(districts,winners){
  return districts.map(d=>({id:d.districtId,pref:d.prefecture,name:d.districtName,
    winner:{party:winners.districts[d.districtId]??'other'},progress:0,rows:[]}));
}
