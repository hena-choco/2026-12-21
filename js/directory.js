import {el,btn,panel,select,bar,badge} from './ui.js';
import {PARTY,COLORS,group} from './state.js';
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
    add({...c,chamber:'参議院',status:'参院',category:'参院議員',profile:{career:['参議院議員'],source:'https://kokkai.sugawarataku.net/giin/ecl021.html'}},true);
  }
  for(const c of data.houseRoster??[]){
    add({...c,status:'44期在籍歴',category:'44期在籍歴',profile:{houseWins:c.houseWins,career:['第44期衆院在籍歴'],source:c.source}});
  }
  for(const c of data.cabinetMembers??[])add({...c,location:c.chamber??'議員',category:'議員',status:c.chamber??'議員'});
  return [...people.values()].sort((a,b)=>a.name.localeCompare(b.name,'ja'));
}

export function directoryPanel(data,view){
  const p=panel('候補者一覧','LEGISLATOR DIRECTORY'),all=legislatorDirectory(data);
  p.append(el('p','全党の2009年衆院選候補・参院議員・44期衆院在籍歴を検索できます。44期在籍歴のみの人物は2009年時点の在籍を未確認です。','muted'));
  const search=el('input');search.placeholder='氏名・選挙区で検索';search.value=view.directorySearch??'';
  const results=el('div',undefined,'directory-grid'),nav=el('div',undefined,'filter-row'),count=el('p',undefined,'muted');
  let party=view.directoryParty??'',category=view.directoryCategory??'',page=view.directoryPage??0;
  const size=30;
  function show(){
    const q=canonicalName(search.value),rows=all.filter(c=>(!party||c.party===party)&&(!category||c.category===category)&&
      canonicalName(c.name+' '+c.location+' '+(c.partyName??'')).includes(q));
    page=Math.min(page,Math.max(0,Math.ceil(rows.length/size)-1));view.directoryPage=page;
    count.textContent=rows.length+'件 ・ '+(page+1)+' / '+Math.max(1,Math.ceil(rows.length/size))+'ページ';
    results.replaceChildren();nav.replaceChildren();
    for(const c of rows.slice(page*size,(page+1)*size)){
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
  filter.append(search,select([['','全政党'],...Object.entries(PARTY)],party,v=>{party=v;view.directoryParty=v;page=0;show();}),
    select([['','全区分'],...['現職候補','参院議員','候補者','44期在籍歴','議員'].map(x=>[x,x])],category,v=>{category=v;view.directoryCategory=v;page=0;show();}));
  search.oninput=()=>{view.directorySearch=search.value;page=0;show();};
  p.append(filter,count,nav,results);show();return p;
}
