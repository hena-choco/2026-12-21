import {el,btn,panel,select,bar,badge} from './ui.js';
import {PARTY,group} from './state.js';
import {ABILITIES,canonicalName,gameAbilities,prCandidateId} from './politicians.js';
import {profileCard} from './candidateProfile.js';

export function legislatorDirectory(data){
  const people=new Map();
  function add(c,replace=false){
    const key=canonicalName(c.name);if(!key||people.has(key)&&!replace)return;
    const party=group(c.party);
    people.set(key,{...c,party,abilities:c.abilities??gameAbilities(c.id??c.name,c.status,c.name)});
  }
  for(const d of data.districts)for(const c of d.candidates)
    add({...c,location:d.districtName,chamber:'衆院選候補',profile:c.profile??data.candidateProfiles?.[c.id],category:c.status==='前'?'現職候補':'候補者'});
  for(const [block,parties] of Object.entries(data.prLists??{}))for(const [party,entries] of Object.entries(parties))
    entries.forEach((c,i)=>{
      if(c.dual)return;
      const id=prCandidateId(block,party,i);
      add({...c,id,party,location:(data.blocks.find(b=>b.id===block)?.name??block)+'比例区',chamber:'衆院選候補',
        profile:data.candidateProfiles?.[id],category:c.status==='前'?'現職候補':'候補者'});
    });
  for(const c of data.senateMembers??[]){
    const key=canonicalName(c.name),old=people.get(key);
    if(old?.category==='現職候補')continue;
    add({...c,partyName:c.caucus,chamber:'参議院',status:'参院',category:'参院議員',profile:{career:['参議院議員'],source:'https://www.sangiin.go.jp/japanese/touhyoulist/172/172-0916-v001.pdf'}},true);
  }
  for(const c of data.cabinetMembers??[])add({...c,location:c.chamber??'議員',category:'議員',status:c.chamber??'議員'});
  return [...people.values()].sort((a,b)=>a.name.localeCompare(b.name,'ja'));
}

export function directoryPanel(data,view){
  const p=panel('候補者一覧','LEGISLATOR DIRECTORY'),all=legislatorDirectory(data);
  const search=el('input');search.placeholder='氏名・選挙区で検索';search.value=view.directorySearch??'';
  const results=el('div',undefined,'directory-grid'),nav=el('div',undefined,'filter-row'),count=el('p',undefined,'muted');
  let party=view.directoryParty??'',category=view.directoryCategory??'',page=view.directoryPage??0;
  const size=30;
  function show(){
    const q=canonicalName(search.value),rows=all.filter(c=>(!party||(party.startsWith('caucus:')?
      c.caucus===party.slice(7):c.chamber!=='参議院'&&c.party===party))&&(!category||c.category===category)&&
      canonicalName(c.name+' '+c.location+' '+(c.partyName??'')).includes(q));
    rows.sort((a,b)=>Number(a.chamber==='参議院')-Number(b.chamber==='参議院')||
      (a.caucus??'').localeCompare(b.caucus??'','ja')||a.name.localeCompare(b.name,'ja'));
    page=Math.min(page,Math.max(0,Math.ceil(rows.length/size)-1));view.directoryPage=page;
    count.textContent=rows.length+'件 ・ '+(page+1)+' / '+Math.max(1,Math.ceil(rows.length/size))+'ページ';
    results.replaceChildren();nav.replaceChildren();
    let lastCaucus=null;
    for(const c of rows.slice(page*size,(page+1)*size)){
      if(c.chamber==='参議院'&&c.caucus!==lastCaucus){
        lastCaucus=c.caucus;results.append(el('h3',lastCaucus,'directory-group'));
      }
      const card=profileCard(c,data.candidateProfiles,{location:c.location+' ・ '+c.category});
      const metrics=el('div',undefined,'directory-metrics');
      for(const [k,label] of Object.entries(ABILITIES)){
        const line=el('div',undefined,'metric-line');line.append(el('span',label),bar(c.abilities[k]),el('strong',String(c.abilities[k])));metrics.append(line);
      }
      card.append(metrics);results.append(card);
    }
    const prev=btn('前へ',()=>{page--;show();},'button quiet'),next=btn('次へ',()=>{page++;show();},'button quiet');
    prev.disabled=page===0;next.disabled=(page+1)*size>=rows.length;nav.append(prev,next);
  }
  const filter=el('div',undefined,'directory-filters');
  const caucuses=[...new Set((data.senateMembers??[]).map(c=>c.caucus).filter(Boolean))];
  filter.append(search,select([['','全所属'],...Object.entries(PARTY).map(([k,n])=>[k,'衆院候補 ・ '+n]),
    ...caucuses.map(n=>['caucus:'+n,'参院会派 ・ '+n])],party,v=>{party=v;view.directoryParty=v;page=0;show();}),
    select([['','全区分'],...['現職候補','参院議員','候補者','議員'].map(x=>[x,x])],category,v=>{category=v;view.directoryCategory=v;page=0;show();}));
  search.oninput=()=>{view.directorySearch=search.value;page=0;show();};
  p.append(filter,count,nav,results);show();return p;
}
