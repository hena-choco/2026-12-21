import {gameAbilities} from './politicians.js';
import {historicalDistricts} from './electionHistory.js';
export function normalizeDistricts(raw,prefectures,profiles={}){
  const list=Array.isArray(raw)?raw:raw.constituencies??raw.districts;
  if(!Array.isArray(list))throw Error('選挙区データの形式が不正です。');
  const prefMap=new Map(prefectures.map(p=>[p.name,p]));
  const codes={'民主':'dpj','民主党':'dpj','自由民主党':'ldp','自民':'ldp','公明党':'komei','日本共産党':'jcp','社会民主党':'sdp','国民新党':'pnp','みんなの党':'your','無所属':'ind'};
  const seen=new Set();
  return list.map((d,i)=>{
    const id=d.districtId??d.id??'district-'+i;
    const prefecture=d.prefecture??d.pref;
    const pref=prefMap.get(prefecture);
    if(!pref||seen.has(id))throw Error('選挙区の都道府県またはIDが不正です。 '+id);
    seen.add(id);
    const block=d.proportionalBlock??d.block??pref.block;
    const rawUrban=Number(profiles[id]?.urbanIndex??pref.urban??.5);
    const urbanIndex=Number(Math.max(0,Math.min(1,Number.isFinite(rawUrban)?rawUrban:.5)).toFixed(2));
    const ruralIndex=Number((1-urbanIndex).toFixed(2));
    const candidates=(d.candidates??[]).map((c,j)=>{
      const originalPartyName=c.partyName??c.party??'その他';
      const party=c.party==='reform'?'other':c.party&&/^[a-z][a-z0-9-]*$/.test(c.party)?c.party:(codes[originalPartyName]??'other');
      const partyName=c.party==='reform'?'その他/無所属':originalPartyName;
      return {...c,id:c.id??id+'-'+j,name:c.name,party,partyName,status:c.status??'新',
        abilities:c.abilities??gameAbilities(c.id??id+'-'+j,c.status,c.name),baseSupport:Number(c.baseSupport??0),dual:Boolean(c.dual??c.proportionalDuplicate),proportionalBlock:block};
    });
    if(candidates.length<2||candidates.some(c=>!c.name||!Number.isFinite(c.baseSupport)||c.baseSupport<0))throw Error('候補者データが不正です。 '+id);
    return {...d,districtId:id,districtName:d.districtName??prefecture+'第'+(d.number??i+1)+'区',prefecture,
      number:d.number??Number(id.split('-').at(-1)),proportionalBlock:block,candidates,
      urbanIndex,ruralIndex,urban:urbanIndex,
      policyNeeds:profiles[id]?.policyNeeds??pref.policyNeeds,
      cityCount:profiles[id]?.cityCount??null,townVillageCount:profiles[id]?.townVillageCount??null,
      baselinePolicyFit:profiles[id]?.policyFit??null};
  });
}
export async function loadData(){
  const get=async name=>{const r=await fetch('./data/'+name+'.json');if(!r.ok)throw Error(name);return r.json();};
  const [raw,prefectures,blocks,cabinet,profiles,formerMinisters,winners2005,cabinetMembers,formerMinisterTitles,prLists,candidateProfiles,senateMembers,houseRoster,mapSvg]=await Promise.all([
    ...['constituencies','prefectures','blocks','cabinetCandidates','districtProfiles','formerMinisters','districtWinners2005','cabinetMembers','formerMinisterTitles','proportionalLists','candidateProfiles2009','senateMembers2009','houseRoster44'].map(get),
    fetch('./assets/maps/japan-geolonia.svg').then(r=>{if(!r.ok)throw Error('地図');return r.text();})
  ]);
  const districts=normalizeDistricts(raw,prefectures,profiles);
  for(const d of districts)for(const c of d.candidates)c.profile=candidateProfiles[c.id];
  return {districts,prefectures,blocks,cabinet,formerMinisters,winners2005,cabinetMembers,formerMinisterTitles,prLists,candidateProfiles,senateMembers,houseRoster,
    historicalDistricts:historicalDistricts(districts,winners2005),mapSvg};
}
