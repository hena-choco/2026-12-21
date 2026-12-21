import {el,panel,select,bar} from './ui.js';
import {cabinetEffects,METRICS,PARTY,POLICY} from './state.js';
import {cabinetCatalogue} from './politicians.js';
export function cabinetPanel(data,state,change){
  const p=panel('影の内閣','NEXT CABINET'),people=cabinetCatalogue(data);
  p.append(el('p','民主・社民・国民新党の候補から連立内閣を編成します。兼任はできません。','muted'));
  const leader=el('div',undefined,'role-row');
  leader.append(el('strong','代表・首相候補'),select(people.map(c=>[c.name,c.name+' ・ '+PARTY[c.party],Object.values(state.cabinet).includes(c.name)]),
    state.leader,name=>change(s=>{s.leader=name;})));
  p.append(leader);
  const policy=el('div',undefined,'role-row');
  policy.append(el('strong','政策の重点'),select(Object.entries(POLICY),state.policyFocus??'balanced',v=>change(s=>{s.policyFocus=v;})));
  p.append(policy,el('p','県別の政策需要と閣僚の政策力から適合度を計算します。','muted'));
  const fx=cabinetEffects(state,data),metrics=el('div',undefined,'metrics-list');
  for(const [k,label] of Object.entries(METRICS)){
    const line=el('div',undefined,'metric-line');line.append(el('span',label),bar(fx.metrics[k]),el('strong',String(Math.round(fx.metrics[k]))));metrics.append(line);
  }
  p.append(metrics,el('p','全国基礎票補正 '+(fx.national>=0?'+':'')+fx.national.toFixed(1)+'pt ・ 失言リスク補正 '+fx.risk.toFixed(1),'muted'));
  for(const role of data.cabinet.roles){
    const row=el('div',undefined,'role-row'),label=el('div');
    label.append(el('strong',role.name),el('small',role.description));
    const options=people.map(c=>[c.name,c.name+' ・ '+PARTY[c.party],
      Object.entries(state.cabinet).some(([id,n])=>id!==role.id&&n===c.name)||c.name===state.leader]);
    row.append(label,select(options,state.cabinet[role.id],name=>change(s=>{s.cabinet[role.id]=name;})));
    p.append(row);
  }
  p.append(el('p','能力と人事補正はゲーム用の仮設定です。小沢幹事長は全国補正 +3.5pt、調整費用 −20%、クリーン度 −15。長妻厚労相は全国補正 +1.5pt。','muted'));
  return p;
}
