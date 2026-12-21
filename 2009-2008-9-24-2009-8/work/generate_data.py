import json, random
from pathlib import Path
r=random.Random(2009)
out=Path('work/hatoyama-no-yabou/data')
def save(name,obj):
    (out/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')
names='北海道 青森 岩手 宮城 秋田 山形 福島 茨城 栃木 群馬 埼玉 千葉 東京 神奈川 新潟 富山 石川 福井 山梨 長野 岐阜 静岡 愛知 三重 滋賀 京都 大阪 兵庫 奈良 和歌山 鳥取 島根 岡山 広島 山口 徳島 香川 愛媛 高知 福岡 佐賀 長崎 熊本 大分 宮崎 鹿児島 沖縄'.split()
counts=[12,4,4,6,3,3,5,7,5,5,15,13,25,18,6,3,3,3,3,5,5,8,15,5,4,6,19,12,4,3,2,2,5,7,4,3,3,4,3,11,3,4,5,3,3,5,4]
groups=[('北海道',8,[0]),('東北',14,list(range(1,7))),('北関東',20,[7,8,9,10]),('南関東',22,[11,13,18]),('東京',17,[12]),('北陸信越',11,[14,15,16,17,19]),('東海',21,[20,21,22,23]),('近畿',29,[24,25,26,27,28,29]),('中国',11,[30,31,32,33,34]),('四国',6,[35,36,37,38]),('九州',21,list(range(39,47)))]
blocks=[dict(id='b'+str(i),name=n,seats=s,prefs=[names[p] for p in ps]) for i,(n,s,ps) in enumerate(groups)]
shares=[
 [24,43,9,8,5,2,3],[25,44,9,7,5,2,3],[28,41,10,7,3,2,4],
 [27,42,11,7,3,2,4],[25,42,11,9,3,1,5],[30,41,9,7,3,2,3],
 [29,43,10,6,3,1,4],[25,41,13,8,4,1,4],[31,40,10,6,3,3,3],
 [32,39,10,6,4,2,3],[29,41,12,7,5,2,3]]
for b,values in zip(blocks,shares):
    b['baseShares']=dict(zip(['ldp','dpj','komei','jcp','sdp','pnp','your'],values))
blockof={p:'b'+str(i) for i,(_,_,ps) in enumerate(groups) for p in ps}
parties={'ldp':'自民','dpj':'民主','komei':'公明','jcp':'共産','sdp':'社民','pnp':'国民新','your':'みんな','ind':'無所属'}
# Verified 2009 district associations for a small illustrative roster.
known={('北海道',9,'dpj'):('鳩山由紀夫','党執行部'),('福岡',8,'ldp'):('麻生太郎','麻生派'),('岩手',4,'dpj'):('小沢一郎','小沢グループ'),('東京',1,'dpj'):('海江田万里','党執行部'),('東京',1,'ldp'):('与謝野馨','無派閥'),('東京',18,'dpj'):('菅直人','菅グループ'),('京都',1,'ldp'):('伊吹文明','伊吹派'),('京都',2,'dpj'):('前原誠司','前原グループ'),('広島',1,'ldp'):('岸田文雄','古賀派'),('岡山',2,'dpj'):('津村啓介','小沢グループ'),('大阪',6,'dpj'):('村上史好','党執行部'),('大阪',9,'dpj'):('大谷信盛','党執行部'),('愛知',1,'dpj'):('佐藤夕子','党執行部'),('愛知',4,'dpj'):('牧義夫','党執行部')}
# Additional real office holders are not assigned to districts without verification.
staff=[('ldp','町村信孝','町村派'),('ldp','中川昭一','伊吹派'),('ldp','河村建夫','町村派'),('ldp','石破茂','無派閥'),('ldp','二階俊博','二階派'),('ldp','舛添要一','無派閥'),('ldp','鳩山邦夫','無派閥'),('ldp','与謝野馨','無派閥'),('ldp','古賀誠','古賀派'),('dpj','岡田克也','党執行部'),('dpj','枝野幸男','前原グループ'),('dpj','蓮舫','党執行部'),('dpj','野田佳彦','野田グループ'),('dpj','山岡賢次','小沢グループ')]
keys=['leadership','rhetoric','policy','base','funds','integrity']
politicians=[]
def person(id,name,party,faction,district=None,real=False):
    stats={k:r.randint(45,82) for k in keys}
    if name in ['鳩山由紀夫','麻生太郎','小沢一郎','菅直人']:
        stats.update(leadership=84,policy=76,base=82)
    p=dict(id=id,name=name,party=party,faction=faction,district=district,real=real,stats=stats)
    politicians.append(p)
    return p
districts=[]
for p,(pref,count) in enumerate(zip(names,counts)):
    for n in range(1,count+1):
        id=f'd{p+1:02}-{n:02}'
        urban=round(max(0.12,min(.95,({12:.94,13:.83,26:.88,22:.81,10:.72,11:.68,25:.68,39:.65}.get(p,.43))+r.uniform(-.16,.16))),2)
        # Eight illustrative coalition-coordination slots.
        ko=(pref,n) in [('北海道',10),('東京',12),('東京',13),('神奈川',6),('愛知',2),('大阪',3),('大阪',5),('兵庫',8),('広島',3)]
        partylist=['komei' if ko else 'ldp','dpj','jcp']
        if (p+n)%4==0: partylist.append('sdp')
        if (p+n)%11==0: partylist.append('pnp')
        ids=[]
        for party in partylist:
            pid=id+'-'+party
            entry=known.get((pref,n,party))
            person(pid,entry[0] if entry else f'{pref}{n}区 {parties[party]}候補（仮）',party,entry[1] if entry else '仮設定',id,bool(entry))
            ids.append(pid)
        reserve=None
        if ko:
            reserve=id+'-ldp'
            person(reserve,f'{pref}{n}区 自民候補（仮）','ldp','仮設定',id)
        districts.append(dict(id=id,reserve=reserve,pref=pref,number=n,block=blockof[p],urban=urban,electorate=r.randrange(220,440)*1000,baseL=round(.36+(1-urban)*.12+r.uniform(-.06,.06),3),baseD=round(.31+urban*.10+r.uniform(-.06,.06),3),candidates=ids))
for party,name,faction in staff:
    if any(p['name']==name for p in politicians): continue
    person('staff-'+str(len(politicians)),name,party,faction,real=True)
# One fictional proportional-only candidate per party and block.
for b in blocks:
    for party in parties:
        if party=='ind': continue
        person('pr-'+b['id']+'-'+party,b['name']+' '+parties[party]+'比例単独候補（仮）',party,'仮設定').update(listOnly=True,block=b['id'],defaultEnabled=True)
        for n in range(2,5):
            person('pr-'+b['id']+'-'+party+'-'+str(n),b['name']+' '+parties[party]+'比例単独候補'+str(n)+'（仮）',party,'仮設定').update(listOnly=True,block=b['id'],defaultEnabled=False)
save('districts.json',districts)
save('blocks.json',blocks)
save('politicians.json',politicians)
save('parties.json',parties)
rows=[
('2008-09-24','麻生内閣発足','新体制の方針を示す所信表明を行う。','政権発足と党内融和'),
('2008-10-06','金融危機の余波','金融危機への景気対策を示す。','景気対策 財源 雇用'),
('2008-10-20','発言をめぐる批判','発言への批判にどう対応するか説明する。','説明責任 謝罪 医療'),
('2008-11-03','追加経済対策','家計と企業を支える方針を示す。','追加経済対策'),
('2008-11-17','定額給付金の議論','給付の対象と所得制限について説明する。','給付 所得制限'),
('2008-12-01','予算編成','予算の優先順位を示す。','予算 財源'),
('2008-12-15','雇用環境の悪化','雇用対策を説明する。','雇用 失業'),
('2009-01-01','年越し派遣村','生活困窮者への支援策を示す。','雇用 セーフティネット'),
('2009-01-19','通常国会','国会で政策の根拠を説明する。','国会 答弁'),
('2009-02-09','景気の底割れ懸念','地域経済への対応を示す。','地域 景気'),
('2009-03-03','西松建設事件','政治資金をめぐる問題に対応する。','政治資金 説明責任'),
('2009-03-23','政治資金の説明','信頼回復のための方針を示す。','透明性 政治資金'),
('2009-04-20','追加経済対策の論戦','経済対策の効果と財源を説明する。','経済 財源'),
('2009-05-16','民主党代表交代','党の結束と政権構想を示す。','代表交代 党内融和'),
('2009-05-30','政策論争','重点政策の実現手順を示す。','政策 実現手順'),
('2009-06-18','献金問題と党内の動揺','政治資金への疑問と党内の動揺に対応する。','説明責任 党内融和'),
('2009-06-29','党内調整','党内の異論に対応し方針をまとめる。','党内調整'),
('2009-07-13','東京都議選の結果','都議選の結果を受けた方針を示す。','地方選挙 解散'),
('2009-07-21','衆議院解散','選挙に向けた公約と名簿を確定する。','解散 マニフェスト'),
('2009-08-01','公示前の準備','選挙戦の重点を示す。','選挙準備'),
('2009-08-18','総選挙公示','公約の要点を有権者に説明する。','公示 街頭演説'),
('2009-08-21','党首討論','政策の違いと財源を説明する。','党首討論 財源'),
('2009-08-26','選挙戦終盤','最後の訴えをまとめる。','選挙戦 街頭演説'),
('2009-08-30','投開票日','投票率と開票結果を確認する。','投開票')]
save('events.json',[dict(turn=i+1,date=d,title=t,description=x,context=c) for i,(d,t,x,c) in enumerate(rows)])
