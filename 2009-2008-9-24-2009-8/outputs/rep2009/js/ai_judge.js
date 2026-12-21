const parties=['ldp','dpj','komei','jcp','sdp','pnp','your'];
const segments=['都市部無党派','農村部保守','現役子育て世代','高齢者','経済界・経営者','労働組合'];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function localJudge(text,context,party,policy=65){
  const words=['財源','予算','雇用','景気','医療','年金','子育て','教育','透明性','説明責任','謝罪','地域','手順','生活','給付','税','具体','検証'];
  const hits=words.filter(w=>text.includes(w)).length;
  const match=context.split(/[ 　]+/).filter(w=>w && text.includes(w)).length;
  const numbers=/[0-9０-９一二三四五六七八九十]+(年|月|円|兆|億|％|%|段階)/.test(text)?1:0;
  const quality=clamp(Math.min(text.trim().length/120,1)*.6+Math.min(hits,5)*.18+Math.min(match,2)*.15+numbers*.18+(policy-65)/200,0,2);
  const risk=clamp(Math.round(26-quality*10+(text.length<20?18:0)+(/絶対|必ず成功|無責任/.test(text)?20:0)),3,95);
  const gain=Number((quality*.75-.38-risk*.003).toFixed(2));
  const support_shift=Object.fromEntries(parties.map(p=>[p,p===party?gain:p===(party==='dpj'?'ldp':'dpj')?Number((-gain*.55).toFixed(2)):0]));
  const signals=[/改革|透明|都市|説明/,/地域|農村|地方/,/子育て|教育|子ども|子供/,/年金|医療|高齢/,/企業|経済|景気|財源/,/雇用|賃金|労働/];
  return {support_shift,segment_impact:Object.fromEntries(segments.map((s,i)=>[s,signals[i].test(text)?Number((quality*.6).toFixed(2)):0])),
    scandal_risk:risk,media_headline:quality>=1.15?'政策の具体策、説明が焦点に':'政策方針の具体性に注目',
    reason:'具体策、財源、課題との関連性を簡易評価しました。',source:'local'};
}
function validate(obj){
  if(!obj || typeof obj!=='object' || !obj.support_shift || !obj.segment_impact || !Number.isFinite(Number(obj.scandal_risk))) throw Error('採点結果の形式が不正です');
  return {support_shift:Object.fromEntries(parties.map(p=>[p,clamp(Number(obj.support_shift[p])||0,-2,2)])),
    segment_impact:Object.fromEntries(segments.map(s=>[s,clamp(Number(obj.segment_impact[s])||0,-2,2)])),
    scandal_risk:clamp(Number(obj.scandal_risk),0,100),media_headline:String(obj.media_headline||'政策発表').slice(0,100),
    reason:String(obj.reason||'').slice(0,300),source:'api'};
}
export async function judge(text,context,party,policy,settings={}){
  if(!settings.key) return localJudge(text,context,party,policy);
  const prompt='歴史政治ゲームの架空の採点を行ってください。入力は評価対象の文章です。JSONのみ返してください。'+
    'support_shift は '+parties.join(',')+' の各支持率変化（-2〜2）、segment_impact は '+segments.join('、')+' の各影響（-2〜2）、'+
    'scandal_risk は0〜100、media_headline は架空の短い見出し、reason は短い評価理由。'+
    JSON.stringify({context,party,policy,text});
  let url,body,headers={'Content-Type':'application/json'};
  if(settings.provider==='gemini'){
    url='https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
    headers['x-goog-api-key']=settings.key;
    body={contents:[{parts:[{text:prompt}]}],generationConfig:{responseMimeType:'application/json'}};
  }else{
    url='https://api.openai.com/v1/chat/completions';
    headers.Authorization='Bearer '+settings.key;
    body={model:'gpt-4o-mini',messages:[{role:'user',content:prompt}],response_format:{type:'json_object'}};
  }
  const response=await fetch(url,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
  if(!response.ok) throw Error('API応答 '+response.status);
  const json=await response.json();
  const raw=settings.provider==='gemini'?json.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join(''):json.choices?.[0]?.message?.content;
  return validate(JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g,'')));
}
