import {el,btn,panel,select,bar} from './ui.js';
import {cabinetEffects,METRICS,PARTY,POLICY,roleFit,nextCabinetCandidates} from './state.js';
import {ABILITIES,canonicalName} from './politicians.js';

export function cabinetPanel(data,state,change){
  const p=panel('次の内閣','NEXT CABINET'),people=nextCabinetCandidates(data,state);
  const byName=new Map(people.map(c=>[canonicalName(c.name),c]));
  p.append(el('p','大臣ごとに1名を配置します。初期候補が不出馬の場合は、同じ担当の副大臣候補から自動選出します。','muted'));
  function choose(role=null){
    const dialog=el('dialog',undefined,'person-picker'),head=el('div',undefined,'picker-head');
    head.append(el('h3',role?.name??'代表・首相候補'),btn('閉じる',()=>dialog.close(),'button quiet'));
    const search=el('input');search.placeholder='氏名で検索';
    const list=el('div',undefined,'picker-list');
    const used=new Set([state.leader,...Object.entries(state.cabinet).filter(([id])=>id!==role?.id).map(([,n])=>n)].filter(Boolean).map(canonicalName));
    if(!role)used.delete(canonicalName(state.leader));
    function assign(name){
      dialog.close();
      change(s=>{if(role){s.cabinet[role.id]=name||null;s.cabinetAuto[role.id]=false;}else s.leader=name;});
    }
    function show(){
      list.replaceChildren();
      const q=canonicalName(search.value);
      const rows=people.filter(c=>!used.has(canonicalName(c.name))&&canonicalName(c.name).includes(q))
        .sort((a,b)=>role?roleFit(b,role.skillRole??role.id)-roleFit(a,role.skillRole??role.id):a.name.localeCompare(b.name,'ja'));
      if(role)list.append(btn('未任命にする',()=>assign(null),'button quiet'));
      for(const c of rows.slice(0,80)){
        const fit=role?roleFit(c,role.skillRole??role.id):null;
        list.append(btn(c.name+' ・ '+(c.caucus??PARTY[c.party])+(fit===null?'':' ・ 担当適性 '+fit.toFixed(1)),()=>assign(c.name),'picker-person'));
      }
      if(rows.length>80)list.append(el('small','検索で候補を絞れます。','muted'));
    }
    search.oninput=show;dialog.append(head,search,list);p.append(dialog);
    dialog.onclose=()=>dialog.remove();show();dialog.showModal();search.focus();
  }
  const leader=el('div',undefined,'role-row');
  leader.append(el('strong','ネクスト総理大臣 ・ '+state.leader),btn('担当者を変更',()=>choose(),'button quiet'));p.append(leader);
  const policy=el('div',undefined,'role-row');
  policy.append(el('strong','政策の重点'),select(Object.entries(POLICY),state.policyFocus??'balanced',v=>change(s=>{s.policyFocus=v;})));p.append(policy);
  const fx=cabinetEffects(state,data),metrics=el('div',undefined,'metrics-list');
  for(const [k,label] of Object.entries(METRICS)){
    const line=el('div',undefined,'metric-line');line.append(el('span',label),bar(fx.metrics[k]),el('strong',String(Math.round(fx.metrics[k]))));metrics.append(line);
  }
  p.append(metrics,el('p','政権準備度 '+fx.readiness.toFixed(1)+' / 100 ・ 議会経験者 '+fx.experience+' / '+data.cabinet.roles.length,'leader-pill'));
  const grid=el('div',undefined,'cabinet-role-grid');
  for(const role of data.cabinet.roles){
    const person=byName.get(canonicalName(state.cabinet[role.id]));
    const card=el('article',undefined,'cabinet-role');
    card.append(el('strong',role.name),el('span',person?person.name+' ・ '+(person.caucus??PARTY[person.party]):'未任命','leader-pill'));
    if(person){
      const fit=roleFit(person,role.skillRole??role.id);
      card.append(el('small','担当適性 '+fit.toFixed(1)+' / 100','muted'),bar(fit));
      const abilities=el('div',undefined,'minister-metrics');
      for(const [k,label] of Object.entries(ABILITIES))abilities.append(el('span',label+' '+person.abilities[k]));
      card.append(abilities);
      if(canonicalName(person.name)!==canonicalName(role.default)&&state.cabinetAuto[role.id]!==false)
        card.append(el('small','代替候補から自動選出','muted'));
    }
    if(role.description)card.append(el('small',role.description,'muted'));
    card.append(btn('担当者を変更',()=>choose(role),'button quiet'));grid.append(card);
  }
  p.append(grid,el('p','能力・適性・補正はゲーム用の仮設定です。','muted'));return p;
}
