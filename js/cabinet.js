import {el,panel,select,bar} from './ui.js';
import {cabinetEffects,METRICS,PARTY,POLICY,roleFit} from './state.js';
import {cabinetCatalogue,ABILITIES} from './politicians.js';
export function cabinetPanel(data,state,change){
  const p=panel('影の内閣','NEXT CABINET'),people=cabinetCatalogue(data,state);
  p.append(el('p','2009年9月16日発足時の鳩山内閣を初期設定としています。民主・社民・国民新党から人事を変更できます。','muted'));
  const leader=el('div',undefined,'role-row');
  leader.append(el('strong','代表・首相候補'),select(people.map(c=>[c.name,c.name+' ・ '+PARTY[c.party]+(c.chamber?' ・ '+c.chamber:''),Object.values(state.cabinet).includes(c.name)]),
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
  p.append(el('p','政権準備度 '+fx.readiness.toFixed(1)+' / 100 ・ 議会経験者 '+fx.experience+' / '+data.cabinet.roles.length,'leader-pill'));
  for(const role of data.cabinet.roles){
    const row=el('div',undefined,'role-row'),label=el('div');
    label.append(el('strong',role.name),el('small',role.description));
    const options=[['','未任命'],...people.map(c=>[c.name,c.name+' ・ '+PARTY[c.party]+(c.chamber?' ・ '+c.chamber:''),
      Object.entries(state.cabinet).some(([id,n])=>id!==role.id&&n===c.name)||c.name===state.leader])];
    row.append(label,select(options,state.cabinet[role.id],name=>change(s=>{s.cabinet[role.id]=name;})));
    p.append(row);
    const person=people.find(c=>c.name===state.cabinet[role.id]);
    if(person){
      const metrics=el('div',undefined,'minister-metrics');
      for(const [key,label] of Object.entries(ABILITIES)){
        const item=el('span',label+' '+person.abilities[key]);metrics.append(item);
      }
      p.append(metrics,el('small','担当適性 '+roleFit(person,role.id).toFixed(1),'muted'));
    }
  }
  p.append(el('p','党幹事長は閣僚と別枠です。能力・経験補正はゲーム用の仮設定です。','muted'));
  return p;
}
