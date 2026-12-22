import {el,btn,panel,select} from './ui.js';
import {PARTY,setPriority} from './state.js';
import {orderedPrEntries,movePrEntry} from './prOrder.js';

export function proportionalDesk(data,state,view,change){
  const p=panel('比例区調整','PROPORTIONAL DESK');
  const block=view.prEditBlock??data.blocks[0].id,party=view.prEditParty??'dpj';
  p.append(el('p','名簿をドラッグして順位を変更します。上下ボタンでも操作できます。変更した名簿は上から順に順位を付けます。','muted'));
  p.append(select(data.blocks.map(b=>[b.id,b.name]),block,v=>{view.prEditBlock=v;change(()=>{});}),
    select(Object.entries(PARTY),party,v=>{view.prEditParty=v;change(()=>{});}));
  const entries=orderedPrEntries(data,state,block,party),list=el('div',undefined,'pr-editor-list');
  let dragging=null;
  const move=(key,target)=>change(s=>movePrEntry(data,s,block,party,key,target));
  for(const [i,c] of entries.entries()){
    const row=el('article',undefined,'pr-editor-row');row.draggable=true;
    row.dataset.prKey=c.key;
    const name=el('div');name.append(el('strong',c.rank+'位 ・ '+c.name),el('small',c.dual?'重複立候補':'比例単独','muted'));
    const grip=el('span','⠿','drag-grip');grip.setAttribute('aria-hidden','true');
    row.append(grip,name);
    let touchTarget=null;
    grip.onpointerdown=e=>{
      if(e.pointerType!=='touch'&&e.pointerType!=='pen')return;
      e.preventDefault();grip.setPointerCapture(e.pointerId);touchTarget=c.key;row.classList.add('dragging');
    };
    grip.onpointermove=e=>{
      if(touchTarget===null)return;
      const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.pr-editor-row');
      if(target&&list.contains(target))touchTarget=target.dataset.prKey;
    };
    const finishTouch=()=>{
      if(touchTarget===null)return;
      const target=touchTarget;touchTarget=null;row.classList.remove('dragging');
      if(target!==c.key)move(c.key,target);
    };
    grip.onpointerup=finishTouch;
    grip.onpointercancel=()=>{touchTarget=null;row.classList.remove('dragging');};
    row.ondragstart=e=>{dragging=c.key;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',c.key);};
    row.ondragover=e=>{if(dragging!==null){e.preventDefault();e.dataTransfer.dropEffect='move';}};
    row.ondrop=e=>{e.preventDefault();if(dragging!==null){const key=dragging;dragging=null;move(key,c.key);}};
    row.ondragend=()=>{dragging=null;};
    const up=btn('↑',()=>move(c.key,entries[i-1].key),'button quiet'),down=btn('↓',()=>move(c.key,entries[i+1].key),'button quiet');
    up.disabled=i===0;down.disabled=i===entries.length-1;
    up.setAttribute('aria-label',c.name+' を上へ');down.setAttribute('aria-label',c.name+' を下へ');
    row.append(up,down);
    if(party==='dpj'&&c.dual){
      const district=data.districts.find(d=>state.districts[d.districtId]?.candidate===c.candidateId);
      if(district)row.append(select([['dual','比例重複あり'],['none','比例重複なし']],state.districts[district.districtId].pr,
        v=>change(s=>setPriority(s,data,district.districtId,v))));
    }
    list.append(row);
  }
  if(!entries.length)list.append(el('p','この名簿はありません。','muted'));
  p.append(list);
  if(state.prOrder?.[block]?.[party])p.append(btn('史実の順位に戻す',()=>change(s=>{delete s.prOrder[block][party];}),'button quiet'));
  return p;
}
