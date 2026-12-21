export function el(tag,text,cls){
  const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;
}
export function btn(text,fn,cls='button'){
  const n=el('button',text,cls);n.type='button';n.onclick=fn;return n;
}
export function panel(title,kicker){
  const n=el('section',undefined,'panel');
  if(kicker)n.append(el('p',kicker,'eyebrow'));
  if(title)n.append(el('h2',title));return n;
}
export function select(options,value,change){
  const n=el('select');
  for(const [v,label,disabled] of options){const o=el('option',label);o.value=v;o.disabled=!!disabled;n.append(o);}
  n.value=value??'';n.onchange=()=>change(n.value);return n;
}
export function badge(text,color){const n=el('span',text,'badge');if(color)n.style.setProperty('--badge',color);return n;}
export function bar(value,color){const n=el('div',undefined,'bar'),i=el('i');i.style.width=Math.max(0,Math.min(100,value))+'%';if(color)i.style.background=color;n.append(i);return n;}
export function toast(text,action,important=false){
  const host=document.getElementById('toasts'),n=btn(text,()=>{n.remove();action?.();},'toast '+(important?'important':''));
  host.append(n);setTimeout(()=>n.remove(),6500);
}
