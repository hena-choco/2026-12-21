import {applyPotential} from './potentialRatings.js';
export const ABILITIES={leadership:'統率力',rhetoric:'発信力',policy:'政策力',base:'地盤力',funds:'資金力',integrity:'清廉性'};
export const canonicalName=name=>String(name??'').normalize('NFKC').replace(/[\s・]/g,'').replace(/澤/g,'沢').replace(/眞/g,'真').replace(/壯/g,'壮').replace(/齊|齋/g,'斉');
// Fictional game ratings. They do not describe real-world personal qualities.
const ratings={
  '小沢一郎':[96,90,94,96,93,82],'鳩山由紀夫':[92,91,90,89,88,85],
  '菅直人':[89,92,91,82,83,83],'岡田克也':[89,83,94,84,82,94],
  '前原誠司':[85,88,90,79,77,87],'枝野幸男':[83,89,91,76,75,90],
  '松本龍':[68,65,78,70,65,70]
};
export function gameAbilities(id,status='新',name=''){
  const key=canonicalName(name),preset=ratings[key];
  let h=2166136261;
  for(const c of key||String(id))h=Math.imul(h^c.codePointAt(0),16777619)>>>0;
  const result={};
  for(const [i,k] of Object.keys(ABILITIES).entries()){
    h=(Math.imul(h,1664525)+1013904223)>>>0;
    const experience=status==='前'?5:status==='元'?2:0;
    result[k]=preset?.[i]??Math.min(98,Math.max(20,24+(h%68)+experience));
  }
  return applyPotential(key,result);
}
export const prCandidateId=(block,party,index)=>'pr-'+block+'-'+party+'-'+index;
export function cabinetCatalogue(data,state={}){
  const people=new Map();
  for(const d of data.districts)for(const c of d.candidates){
    if(c.party==='dpj'&&c.status==='前')people.set(c.name,{name:c.name,party:c.party,chamber:'衆議院',abilities:c.abilities??gameAbilities(c.id,c.status,c.name)});
  }
  for(const [block,parties] of Object.entries(data.prLists??{}))for(const [party,list] of Object.entries(parties)){
    if(party!=='dpj')continue;
    list.forEach((c,i)=>{if(!c.dual&&c.status==='前'&&!people.has(c.name))people.set(c.name,{name:c.name,party,chamber:'衆議院',
      abilities:gameAbilities(c.name,'新',c.name)});});
  }
  for(const c of data.cabinetMembers??[]){
    if(c.party!=='dpj')continue;
    const old=people.get(c.name);
    people.set(c.name,{...c,abilities:old?.abilities??gameAbilities(c.name,'新',c.name)});
  }
  for(const c of data.senateMembers??[]){
    if(c.party!=='dpj')continue;
    const existing=people.get(c.name);
    people.set(c.name,{...existing,...c,chamber:'参議院',abilities:existing?.abilities??gameAbilities(c.name,'前',c.name)});
  }
  for(const role of data.cabinet.roles){
    const name=role.default;
    if(name&&![...people.keys()].some(n=>canonicalName(n)===canonicalName(name)))people.set(name,{name,party:'dpj',abilities:gameAbilities(name,'前',name)});
  }
  // Include the original cabinet presets, which may include proportional-only members.
  for(const role of data.cabinet.roles)for(const c of role.candidates){
    if(!people.has(c.name))people.set(c.name,{name:c.name,party:'dpj',abilities:gameAbilities(c.name,'新',c.name)});
  }
  return [...people.values()].sort((a,b)=>a.name.localeCompare(b.name,'ja'));
}
export function roleEffect(role,name,people){
  if(role.relativeEffect&&name===role.default)return {name,metrics:{},national:0,risk:0};
  const preset=role.candidates.find(c=>c.name===name);
  if(preset)return preset;
  const person=people.find(c=>c.name===name);
  if(!person)return null;
  const a=person.abilities;
  if(role.relativeEffect){
    const base=people.find(p=>p.name===role.default)?.abilities;
    if(!base)return null;
    return {name,metrics:{unity:(a.leadership-base.leadership)/12,clean:(a.integrity-base.integrity)/12,
      urban:(a.rhetoric-base.rhetoric)/12,rural:(a.base-base.base)/12},
      national:(a.policy-base.policy)/80,risk:(base.integrity-a.integrity)/20};
  }
  return {name,metrics:{unity:Math.round((a.leadership-60)/5),clean:Math.round((a.integrity-60)/4),
    urban:Math.round((a.rhetoric-60)/5),rural:Math.round((a.base-60)/5),
    conservative:Math.round((a.policy-60)/6),liberal:Math.round((a.leadership-60)/6)},
    national:Math.round((a.policy+a.rhetoric-120)/35*10)/10,
    risk:role.id==='cabinet'?-(a.rhetoric-60)/10:0};
}
