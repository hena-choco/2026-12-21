const ns='http://www.w3.org/2000/svg';
function svg(tag,attrs,text){
  const n=document.createElementNS(ns,tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  if(text!==undefined)n.textContent=text;return n;
}
export function supportChart(history,config){
  const root=svg('svg',{viewBox:'0 0 680 270',role:'img','aria-label':'政党支持率の推移',class:'chart'});
  const x=i=>43+i*610/12,y=v=>230-v*3.1;
  for(let v=0;v<=60;v+=10){
    root.append(svg('line',{x1:43,x2:653,y1:y(v),y2:y(v),stroke:'#34445a','stroke-width':1}),
      svg('text',{x:36,y:y(v)+4,'text-anchor':'end',fill:'#aebdd0','font-size':12},v+'%'));
  }
  for(let i=0;i<history.length;i++){
    if(i===0||i%3===0||i===history.length-1)root.append(svg('text',{x:x(i),y:253,'text-anchor':'middle',fill:'#aebdd0','font-size':11},i===0?'開始':history[i].label.slice(5)+'月'));
  }
  for(const p of config.order){
    const points=history.map((h,i)=>x(i)+','+y(Math.min(70,h.support[p]))).join(' ');
    root.append(svg('polyline',{points,fill:'none',stroke:config.parties[p].color,'stroke-width':p==='dpj'||p==='ldp'?3:1.7,'stroke-linejoin':'round'}));
  }
  return root;
}
export function seatGauge(total,config){
  const root=svg('svg',{viewBox:'0 0 680 62',role:'img','aria-label':'予測議席と過半数241議席',class:'chart'});
  let x=12;
  for(const p of config.order.filter(p=>p!=='none')){
    const w=total[p]/480*656;
    root.append(svg('rect',{x,y:12,width:w,height:23,fill:config.parties[p].color}));x+=w;
  }
  const mark=12+241/480*656;
  root.append(svg('line',{x1:mark,x2:mark,y1:5,y2:40,stroke:'#fff','stroke-width':2}),
    svg('text',{x:mark,y:56,'text-anchor':'middle',fill:'#fff','font-size':13},'過半数 241'));
  return root;
}
