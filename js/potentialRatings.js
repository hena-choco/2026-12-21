// Game design adjustments based on the activity categories supplied by the player.
// These are fictional potential ratings, not assessments of personal integrity.
export const POTENTIAL={
  leadership:['鳩山由紀夫','小沢一郎','菅直人','仙谷由人','中井洽','生方幸夫','山岡賢次','松野頼久','川内博史'],
  policy:['岡田克也','前原誠司','赤松広隆','稲富修二','三宅雪子','小林千代美','馬淵澄夫','田中美絵子',
    '松木謙公','横粂勝仁','松本龍','鉢呂吉雄','鹿野道彦','小宮山洋子','田中慶秋','小沢鋭仁',
    '山田正彦','樋高剛','鈴木克昌','東祥三','太田和美','福田衣里子','内山晃'],
  base:['石川知裕','川内博史','太田和美','赤松広隆','鹿野道彦','鉢呂吉雄'],
  rhetoric:['鳩山由紀夫','小沢一郎','菅直人','前原誠司','横粂勝仁','福田衣里子']
};
export function applyPotential(name,abilities){
  const a={...abilities};
  const minimum={leadership:78,policy:80,base:72,rhetoric:76};
  for(const [field,names] of Object.entries(POTENTIAL))
    if(names.includes(name))a[field]=Math.max(a[field],minimum[field]);
  return a;
}
