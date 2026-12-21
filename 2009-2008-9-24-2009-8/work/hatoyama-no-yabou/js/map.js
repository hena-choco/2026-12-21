import {estimateDistrict} from './election.js';
// Schematic prefecture positions, arranged approximately from north-east to south-west.
const positions={
  '北海道':[11,0],'青森':[10,1],'岩手':[11,2],'宮城':[10,3],'秋田':[9,2],'山形':[9,3],'福島':[10,4],
  '茨城':[10,5],'栃木':[9,5],'群馬':[8,5],'埼玉':[9,6],'千葉':[10,7],'東京':[9,7],'神奈川':[8,7],
  '新潟':[8,3],'富山':[7,4],'石川':[6,4],'福井':[6,5],'山梨':[8,6],'長野':[7,5],
  '岐阜':[6,6],'静岡':[7,7],'愛知':[7,6],'三重':[6,7],'滋賀':[5,5],'京都':[5,4],'大阪':[5,6],
  '兵庫':[4,5],'奈良':[5,7],'和歌山':[4,7],'鳥取':[4,4],'島根':[3,4],'岡山':[4,6],
  '広島':[3,5],'山口':[2,5],'徳島':[4,8],'香川':[3,7],'愛媛':[2,7],'高知':[3,8],
  '福岡':[1,5],'佐賀':[0,6],'長崎':[0,7],'熊本':[1,7],'大分':[2,6],'宮崎':[2,8],'鹿児島':[1,9],'沖縄':[0,10]
};
const ns='http://www.w3.org/2000/svg';
export function colorFor(margin){return Math.abs(margin)<.045?'#d9ab43':margin>0?'#c75a66':'#477fc2';}
export function drawMap(svg,data,shift,selected,onSelect){
  svg.replaceChildren(); svg.setAttribute('viewBox','0 0 600 450');
  for(const [pref,[x,y]] of Object.entries(positions)){
    const ds=data.districts.filter(d=>d.pref===pref);
    const margin=ds.reduce((sum,d)=>{
      const v=estimateDistrict(d,data.people,shift);
      const dp=v.find(x=>x.party==='dpj')?.share||0;
      const ld=v.find(x=>x.party==='ldp'||x.party==='komei')?.share||0;
      return sum+dp-ld;
    },0)/ds.length;
    const g=document.createElementNS(ns,'g');
    g.setAttribute('transform','translate('+x*50+' '+y*40+')');
    g.setAttribute('role','button');g.setAttribute('tabindex','0');g.setAttribute('aria-label',pref+' '+ds.length+'区');
    const rect=document.createElementNS(ns,'rect');
    for(const [k,v] of Object.entries({x:2,y:2,width:46,height:35,rx:6,fill:colorFor(margin),stroke:selected===pref?'#ffffff':'#263a52','stroke-width':selected===pref?2.5:1})) rect.setAttribute(k,v);
    const label=document.createElementNS(ns,'text'); label.setAttribute('x',25);label.setAttribute('y',24);
    label.setAttribute('text-anchor','middle');label.setAttribute('fill','#fff');label.setAttribute('font-size','13');label.textContent=pref;
    g.append(rect,label);g.addEventListener('click',()=>onSelect(pref));
    g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(pref);}});
    svg.append(g);
  }
}
