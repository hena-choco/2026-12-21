# 鳩山の野望 2009｜選挙速報スタジオ

2009年衆院選を題材に、民主党の影の内閣と選挙区を調整し、投票締め切りから開票確定までを追う静的ゲームです。HTML・CSS・JavaScript ES Modules のみで動作します。外部 API、バックエンド、ビルド工程は不要です。

## 起動

リポジトリのルートで次を実行し、[http://localhost:8000/](http://localhost:8000/) を開きます。

```sh
python3 -m http.server 8000
```

GitHub Pages は Settings → Pages → Deploy from a branch で公開ブランチと `/ (root)` を指定します。すべての実行時パスは相対パスです。JSON の取得と ES Modules のため、HTML ファイルの直接開きには対応していません。

## 遊び方

1. タイトルから新規開始します。影の大臣、選挙区調整、候補者選定をタブで編集します。県境 SVG または地域・都道府県のボタンを選ぶと対象区を表示します。影の内閣は民主・社民・国民新党の候補から編成できます。
2. 100pt の範囲で重点区、共闘、候補者交換、比例順位を調整します。候補者の交換時は元の選挙区との間で入れ替えます。②では重点区と共闘、③では候補者と比例順位を設定し、区内の全候補の能力値を確認できます。重点区は3pt、最重点区は7ptです。
3. 最終遊説で最大5回、地域または都道府県へ遊説します。投票締め切りのカウントダウン後、20:00から開票が始まります。
4. 標準速度では実時間1秒でゲーム内1分が進みます。2x・5x・一時停止を利用できます。地図、選挙区カード、当確ログ、速報通知から開票を追います。音声は任意で有効にできます。
5. 02:00に全議席が確定します。途中で最終結果へ進むこともできます。結果をテキストでコピーできます。

フェーズ遷移と編集時に localStorage へ保存します。開票中の保存から再開すると一時停止状態で復帰します。再スタートは保存を削除します。保存は同じブラウザ内に限られます。

## データとシミュレーション

- `data/constituencies.json` は既存の300小選挙区・1,139候補のデータを保持します。候補名、党派、新旧区分、基準得票、比例重複、出典を参照します。
- `data/blocks.json` は11比例ブロック・180議席、`data/prefectures.json` は47都道府県の所属ブロックとタイル配置を定義します。
- `data/districtProfiles.json` は選挙区別の都市度・地方度のゲーム用推計です。地方度は都市度の補数とし、候補者移動と閣僚補正に使用します。能力値もゲーム用の仮設定です。
- `data/formerMinisters.json` は第1次安倍・福田・麻生内閣と改造内閣の自民党閣僚を記録します。小選挙区で敗れる際は落選速報を表示します。比例復活の可能性は別途判定します。
- `data/cabinetCandidates.json` は大臣候補とゲーム用補正です。人物の能力・清廉性を史実として評価するものではありません。
- 開票開始時に候補ごとの最終得票を乱数シードから計算します。表示中の得票・逆転演出・当確時刻はこの確定値に収束します。比例はブロックごとのドント方式です。
- 比例名簿の正式順位と比例単独候補の実名は未収録です。重複同順位は惜敗率で並べ、ゲーム内の単独優遇を先に扱います。単独枠の実名がない場合は「比例単独枠」と表示します。
- 支持・人事・遊説・調整の補正、開票進行、ランクはゲーム用モデルです。史実欄は2009年8月30日の結果との比較です。比例の諸派はその他に集約します。

## 構成

`index.html` と `css/` が画面とレスポンシブ表示を担当します。`js/main.js` は画面遷移と保存、`dataAdapter.js` はデータ正規化、`state.js` は状態と補正を管理します。`cabinet.js`、`adjustment.js`、`campaign.js` は準備画面、`mapRenderer.js` は SVG 地図、`countingEngine.js` は開票と比例計算、`audio.js` は Web Audio、`result.js` は結果表示を担当します。

## 出典

各区の `source` に参照先を記録しています。主に日本語版 Wikipedia の各小選挙区の記事を参照しています。記事のライセンスは [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.ja) 等です。記事の履歴と個別のライセンス表示も確認してください。埼玉11区と東京22区の参照先は [選挙ドットコム](https://go2senkyo.com/shugiin/44/senkyoku/1013)、[政治データベース](https://seiji-db.jp/districts/shugiin/tokyo-22/) です。[第45回衆議院議員総選挙](https://ja.wikipedia.org/wiki/第45回衆議院議員総選挙)も参照してください。

## 地図素材と出典

県境 SVG は [Geolonia Japanese Prefectures](https://github.com/geolonia/japanese-prefectures) の [map-full.svg](https://github.com/geolonia/japanese-prefectures/blob/master/map-full.svg) を同梱しています。Geolonia は [日本地図.svg](https://ja.wikipedia.org/wiki/ファイル:日本地図.svg) を基に GFDL として公開しています。ライセンス本文は `assets/maps/GFDL-1.3.txt` に収録しています。ゲームでは表示時に県境の色、操作、拡大表示を追加します。一部の離島は元データで省略されています。

閣僚名簿の参照先は首相官邸の [第1次安倍](https://www.kantei.go.jp/jp/rekidainaikaku/090.html)、[福田](https://www.kantei.go.jp/jp/rekidainaikaku/091.html)、[麻生](https://www.kantei.go.jp/jp/rekidainaikaku/092.html) の歴代内閣資料と、日本語版 Wikipedia の各内閣・改造内閣記事です。現職の落選判定は収録された小選挙区候補に限ります。

## テスト

Node.js で `node tests/game.test.mjs` を実行します。データ件数、当確時刻帯、時計の速度と停止、得票合計、比例配分、候補交換、重点区効果、保存を検証します。
