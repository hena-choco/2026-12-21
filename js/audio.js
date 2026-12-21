let context,last=-Infinity;
export async function enableAudio(){
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return false;
  try{context??=new Audio();if(context.state==='suspended')await context.resume();return context.state==='running';}catch{return false;}
}
export function chime(special=false){
  if(!context||context.state!=='running')return;
  const t=context.currentTime;if(t-last<.8&&!special)return;last=t;
  const notes=special?[880,660,990]:[784,587];
  notes.forEach((hz,i)=>{
    const o=context.createOscillator(),g=context.createGain(),start=t+i*.22;
    o.type='sine';o.frequency.value=hz;g.gain.setValueAtTime(.0001,start);
    g.gain.exponentialRampToValueAtTime(.10,start+.025);g.gain.exponentialRampToValueAtTime(.0001,start+.3);
    o.connect(g);g.connect(context.destination);o.start(start);o.stop(start+.32);
  });
}
