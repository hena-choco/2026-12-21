export const ABILITIES={leadership:'統率力',rhetoric:'発信力',policy:'政策力',base:'地盤力',funds:'資金力',integrity:'清廉性'};
export const canonicalName=name=>String(name??'').normalize('NFKC').replace(/\s/g,'').replace(/澤/g,'沢').replace(/齊|齋/g,'斉');
export function gameAbilities(id,status='新'){
  let h=2166136261;
  for(const c of String(id))h=Math.imul(h^c.codePointAt(0),16777619)>>>0;
  const result={};
  for(const k of Object.keys(ABILITIES)){
    h=(Math.imul(h,1664525)+1013904223)>>>0;
    const experience=status==='前'?5:status==='元'?2:0;
    result[k]=Math.min(95,Math.max(35,48+(h%29)+experience));
  }
  return result;
}
export function cabinetCatalogue(data){
  const people=new Map(),allowed=new Set(['dpj','sdp','pnp']);
  for(const d of data.districts)for(const c of d.candidates){
    if(allowed.has(c.party))people.set(c.name,{name:c.name,party:c.party,abilities:c.abilities??gameAbilities(c.id,c.status)});
  }
  // Include the original cabinet presets, which may include proportional-only members.
  for(const role of data.cabinet.roles)for(const c of role.candidates){
    if(!people.has(c.name))people.set(c.name,{name:c.name,party:'dpj',abilities:gameAbilities(c.name)});
  }
  return [...people.values()].sort((a,b)=>a.name.localeCompare(b.name,'ja'));
}
export function roleEffect(role,name,people){
  const preset=role.candidates.find(c=>c.name===name);
  if(preset)return preset;
  const person=people.find(c=>c.name===name);
  if(!person)return null;
  const a=person.abilities;
  return {name,metrics:{unity:Math.round((a.leadership-60)/5),clean:Math.round((a.integrity-60)/4),
    urban:Math.round((a.rhetoric-60)/5),rural:Math.round((a.base-60)/5),
    conservative:Math.round((a.policy-60)/6),liberal:Math.round((a.leadership-60)/6)},
    national:Math.round((a.policy+a.rhetoric-120)/35*10)/10,
    risk:role.id==='cabinet'?-(a.rhetoric-60)/10:0};
}
