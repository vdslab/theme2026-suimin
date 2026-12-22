# pickcup 現行仕様

更新日：2026-12-11。現行コードから確認した実装仕様。過去メモより現行コードを優先する。世界地図ページ、豆のネットワーク図、豆一覧、販売元説明の翻訳は削除済みで、この仕様の対象外。

## 1. 起動とページ

```sh
npm install
npm run export:flavor-data   # 初回とデータ更新時。data/private/ にスナップショットが必要
npm run dev                  # http://localhost:5173/
```

[src/App.jsx](../src/App.jsx) が `location.hash` で表示を切り替え、`hashchange` に追従する。

| ハッシュ | 表示 |
| --- | --- |
| なし・`#sunburst`（旧リンク用）・その他 | [FlavorExplorerPage](../src/FlavorExplorerPage.jsx)（トップ） |
| `#matrix` | 評価用。早見表だけ（提案版：似ている順、不確かさを込めた配色） |
| `#matrix-plain` | 評価用。早見表だけ（比較版：ホイール順、普通の配色） |

使用ライブラリは React、Vite、d3-hierarchy、d3-shape、d3-dsv。スタイルは素のCSS（[flavor-explorer.css](../src/flavor-explorer.css)）。

## 2. データ

### 公開用JSONの生成

[scripts/export_public_flavor_data.mjs](../scripts/export_public_flavor_data.mjs) が有料スナップショットの `roasterdb_export.csv` から `src/data/flavor_beans.json` を書き出す。

- 既定のスナップショットは `2026.12`。`ROASTERDB_VERSION` で変更できる。
- CSVに `tasting_notes_raw` 列がなければ、同じスナップショットの `roasterdb_export.json` から補う。対応する説明がない行があれば止まる。
- 誤抽出タグ（ハニープロセスのHoney、コーヒーチェリーのCherry、オレンジの花など）を [flavorCorrections.js](../src/lib/flavorCorrections.js) の規則で除く。規則は [scripts/flavor_analysis.py](../scripts/flavor_analysis.py) の `keep_tag()` と揃える（片方を変えたらもう片方も変える）。
- 味タグのある商品だけを出力する。項目は商品名、焙煎所、国、地域、精製、焙煎度、品種、内容量、標高、価格、`source_url`、味パス、信頼度。販売元の説明文は含めない。
- `source_url` のない豆があれば止まる。
- 1行1豆で書き、先頭に `datasetVersion`、`totalRows`、`totalProducts` を持つ。
- このJSONは git 管理外（`.gitignore`）。公開版へは `npm run deploy` で Netlify にだけ送る。

### 読み込みと階層

[useFlavorData](../src/hooks/useFlavorData.js) がJSONを動的importし、[flavorData.js](../src/lib/flavorData.js) の `buildFlavorIndex` で階層を作る。

- 商品は焙煎所と商品IDの組で1件にまとめる（同一商品の行はタグを統合し、信頼度は最大値）。
- タグは `;`、階層は `>` で区切る。元の英語パスとIDは変更しない。
- 各ノードは `id`（パスのJSON文字列）、`name`、`path`、`children`、子孫を含むユニーク豆の `beanIds`、そのパスが終端の豆 `directIds` を持つ。ルート名は「すべての味」。
- 末端タグが1つもなければエラーにする。読み込み失敗時は理由と `npm run export:flavor-data` の案内を出す。

[flavorStats.js](../src/lib/flavorStats.js) の `beanAttributes` が豆ごとの産地・焙煎度を決める。

- 産地は `origin_country`。味タグ付きの豆が50件以上の国だけを使い、豆数の多い順に並べる。
- 焙煎度は light（Light、Light-Medium）、medium、dark（Medium-Dark、Dark）の3段階。分からない豆は焙煎度の集計から除く。焙煎度が分かるのは全体の約4割。

### 味の性格

[flavorCharacter.json](../src/data/flavorCharacter.json) は分析結果（`data/private/analysis/roast_origin.csv`）から作る。分析スクリプトは [scripts/flavor_analysis.py](../scripts/flavor_analysis.py)。算出方法は [research.md](research.md) の「味の性格」。各味について、焙煎度と産地それぞれとの関連の強さ（%）、その内訳の範囲、種類（`origin` 産地との関連が強い、`roast` 焙煎度との関連が強い、`both` どちらが強いとも言えない、`weak` 産地とも焙煎度とも関連が弱い）を持つ。更新は `python3 scripts/flavor_analysis.py` のあと `node scripts/update_flavor_character.mjs`（既定の入力は 2026.12。別の版は `--db` で指定）。行（パス）は変えず値だけを差し替える。今の値は 2026.12 で計算したもの。

## 3. 画面構成

ページ上部に、左からロゴ（`public/images/logo/logo.svg`）、タブ「味を選ぶ」「味 × 産地の早見表」、右端に「?」がある。「?」は、見方（3行、1行ずつ改行しない幅）と、データの出典（RoasterDB、取得年月、商品数・行数）、対象の豆数・産地数、注意書きをポップオーバーで出す。

- 幅1024px以上：ページは画面の高さに収め、縦にスクロールしない。2つのタブは切り替えで表示し、どちらも残りの高さいっぱいに広がる。
- 幅1023px以下：縦に並べてスクロールする。
- 幅640px以下（スマホ）：丸い図は680pxの大きさで描き、指で動かして見る（最初は真ん中）。2本指で、枠の幅に収まる大きさから2.5倍まで拡大・縮小できる（指を離すとその大きさで描き直し、指の間の点を同じ位置に保つ）。図の枠は高さ min(680px, 画面の80%) で、枠の中ではページの拡大は効かない。早見表も横にスワイプし、産地名は左端に残る。産地かマスを押すと、表の下に出る詳細まで移動する。

## 4. 味を選ぶ（サンバースト）

実装：[SunburstFlavorChart.jsx](../src/components/SunburstFlavorChart.jsx)、[sunburstLayout.js](../src/lib/sunburstLayout.js)、[sunburstLabels.js](../src/lib/sunburstLabels.js)。

### レイアウト

- 最初は何も選んでおらず、サンバーストだけが真ん中にある。
- 味を選ぶと、幅1024px以上ではサンバーストが左半分に縮み、右から「選んだ味」の詳細が滑り込む（0.45秒）。幅1023px以下では詳細がサンバーストの下に出て、そこまでスクロールする。
- 選べるのは1つ。開いている味をもう一度押す、×、Escapeで閉じる。
- 動きを減らす設定（`prefers-reduced-motion: reduce`）ではアニメーションしない。

### 階層と面積

- 階層を `partition` で分割する。表示階層の末端1個を重み1とするため、角度・面積は豆の件数を表さない。件数は `beanIds.size`。
- 深さ2のノードの子が1つだけで、親と同名の末端なら、表示では子を省き深さ2を末端にする（例：Sweet > Honey > Honey → Sweet > Honey）。元データのノードとIDは変えない。
- 兄弟は重みの降順。ただし `Fruity` の下は Citrus Fruit → Berry → Dried Fruit → Other Fruit、`Spices > Spices` の下は Black Tea → Earl Grey → Cinnamon → Nutmeg → Clove → Cardamom の固定順。
- 半径は `max(0, min(幅, 高さ) / 2 - 12)`。中心円に「味の全体像」と豆数を出す。ズーム・パンはない。

### 外周の帯（味の性格）

末端の外側に帯を描く。

- 帯の分け方：焙煎度の比率 s = U_R / (U_R + U_C)（区間の中点）で弧を分ける。緑 `#4f8a7a` が産地、茶 `#9a5a32` が焙煎度。U_R・U_C は [research.md](research.md) の「味の性格」。
- 太さ：U_R + U_C（0〜30%を線形、最小1.5px、最大30px）。
- 種類が「産地とも焙煎度とも関連が弱い」の味は、灰 `#c9bba8` の細い帯にする。
- 帯の上にカーソルを合わせると、その区画と同じく強調する。押すと、その味を選ぶ。
- 凡例は図の下。閉じているときは図の左下に重ねる。

### ラベルと操作

- ラベルは区画の角度・半径の中点に置き、放射方向／接線方向と文字サイズ（12、11、10px、末端はさらに縮小）で収める。収まらない中間分類は出さない。
- 長い名前は固定の2行改行辞書を使う（日本語の表示名で引く）。区画ごとのclipPathではみ出しを防ぐ。
- クリック、Enter、Spaceで選ぶ。ホバー・フォーカスで色を変える。`role=button`、`aria-pressed`、日本語パスと件数の `aria-label` を持つ。
- 図の上の「選択中」に、選んだ味の階層を出す。祖先の名前を押すとその味を選び直す。

## 5. 選んだ味の詳細

実装：[FlavorDetail.jsx](../src/components/FlavorDetail.jsx)。値はすべて「10杯中何杯がその味の書かれた豆か」で、95%区間はWilson法。

- 見出し：親の階層、味の名前、豆の件数、味の性格（未分析なら「味の性格は未分析（件数が少ない）」）。
- 一言：「〇〇の味が書かれたコーヒーを飲みたいなら、深煎り（10杯中7.2杯）。」のように、平均よりはっきり多く確かな産地・焙煎度を勧める。性格が「関連が弱い」なら差が小さい旨、勧め先がなければ差が見えない旨を書く。10杯のカップのアイコンで杯数を示し、全体の平均と、杯は商品の割合を置きかえた目安である旨（`CUP_NOTE`。「?」にも出す）を添える。
- 主な図は性格で変える。産地との関連が強い→産地ごと、焙煎度との関連が強い→焙煎度ごと、どちらとも言えない→産地 × 焙煎度（浅・中・深の3点）、関連が弱い→出さない。残りは「ほかの見方」に畳む。
- 図の点は10杯中何杯、横線は95%区間、点線は全体の平均。豆が30件未満、または区間の幅が3杯より広い行は薄くする。
- 焙煎度の図には「焙煎度が書かれた豆（全体の約4割）の中での値」の注記を付ける。

## 6. 味 × 産地の早見表

実装：[FlavorMatrix.jsx](../src/components/FlavorMatrix.jsx)、[flavorMatrix.js](../src/lib/flavorMatrix.js)、[reorder.js](../src/lib/reorder.js)、[OriginDetail.jsx](../src/components/OriginDetail.jsx)。

### 表の中身

- 行は産地、列は味（トップページでは転置して表示）。
- 味は「まとめて」が中分類（サンバーストの深さ2）、「細かく」が末端。豆20件未満の味は除く。見出し右の2択で切り替える。
- マスの値は、その産地の豆にその味が書かれている割合が、全産地の平均の何倍か（log2で−2〜2に制限）。
- 不確かさは、倍率の95%区間の幅（log2）で4段階（確か、やや確か、不確か、とても不確か）に分ける。区切りは1.3、2.3、4。
- 配色はVSUP（Correll ほか, CHI 2018）。赤 `#B2182B` が多い、青 `#2166AC` が少ない。不確かなほど色の段階を減らして灰色に寄せ、とても不確かなマスは灰 `#DCD8D2`。
- 行と列は、相関距離の平均連結法によるクラスタリングと最適葉順序で、出方の似ているものを隣に並べる。木を切ってまとまりに分け（味は中分類4・末端5、産地4）、すき間で区切る。
- まとまりごとに、右と下へ特徴（「〇〇が多い」「〇〇・〇〇で出やすい」）を書く。確か・やや確かなマスだけで決める。
- 焙煎度は列に入れない（分かる豆が一部だけのため）。

### レイアウトと操作

- 見出しの右に凡例（色の見方）と2択の切り替えを置く。
- マスにカーソルを合わせると、その行と列を枠で示し、見出しの説明文の下に「産地 × 味：10杯中〇杯（平均の〇倍）」を1行で出す。何も合わせていないときは何も出さない。この1行は高さが固定で、出ても表の大きさは変わらない。
- 幅1024px以上では表を残りの高さに収め、元の1.4倍まで拡大する。
- 産地を選ぶまでは右の欄を出さず、表を真ん中に置く。
- 産地の名前かマスを押すと、右に「選んだ産地」の詳細が出て、表は0.45秒かけて左へ移る（表の座標変換を計測して戻すFLIP）。×・Escapeで閉じると真ん中へ戻る。動きを減らす設定では移動しない。
- 味の名前を押すと、「味を選ぶ」タブに移り、その味の詳細を開く。

### 選んだ産地の詳細

- 産地名と豆数、平均よりはっきり多い味・少ない味（確か・やや確かな味から最大3つずつ）。
- マスを押して開いた場合は、そのマスの杯数、全体の平均、倍率、確かさと、「〇〇の詳細を見る」を出す。
- 全部の味について、平均の何倍か（1/4〜4倍の対数軸）を棒で、95%区間を細線で示し、10杯中何杯を添える。並びは表示上の値の順で、とても不確かな味は最後。行を押すとその味の詳細を開く。

## 7. 色

[flavorColors.json](../src/data/flavorColors.json) と [flavorColorUtils.js](../src/lib/flavorColorUtils.js) が味の色を管理する。調整方法は [flavorColors.md](../src/data/flavorColors.md)。

| 大分類 | 基準色 |
| --- | --- |
| Fruity | `#EA5560` |
| Sour/Fermented | `#B4A20B` |
| Green/Vegetative | `#278344` |
| Other | `#168FA8` |
| Roasted | `#3F2C26` |
| Spices | `#8240A6` |
| Nutty/Cocoa | `#7A4A2C` |
| Sweet | `#EEA020` |
| Floral | `#EC86BE` |

- データに出てくる大分類は Fruity、Roasted、Spices、Nutty/Cocoa、Sweet、Floral の6つ。この6色は、通常の色覚と2種の色覚特性（1型・2型、Machado 2009 のシミュレーション）のどれでも、どの2色もOKLabの色差（×100）が12.9以上離れる。最も近いのは2型での Fruity と Floral。
- 参照元の SCA ホイールの色は使わない。赤〜橙系が多く、この6分類では見分けにくいため。
- 子階層は親の色をHSLにして、階層ごとに明度+0.065、彩度−0.035（明度0.2〜0.76、彩度0.25〜0.95に制限）。兄弟は同じ色。未定義の大分類は `#98552F`。
- サンバーストのホバーは明度+0.06、選択は−0.035。枠幅は通常1、ホバー2、選択3。文字色はコントラストの高い方を選び、Roasted系列は常に白。
- 早見表・詳細の味の印には大分類の色を使う。

## 8. 日本語化

[flavorJapanese.js](../src/lib/flavorJapanese.js) が表示時に変換する。元の識別子やパスは変えない。

- 味名は `FLAVOR_JA` の辞書（Fruity→果実の風味など）。未登録は原文。
- 親と同じ英語名の子は、パスごとに別の名前にする（`flavorNodeName(path)`）。同じ言葉が階層に二度並ばないようにするため。

| パス | 表示 |
| --- | --- |
| Floral > Floral | 花 |
| Spices > Spices | 香辛料・紅茶 |
| Sweet > Brown Sugar | 砂糖・カラメル（子の Brown Sugar は「黒糖」のまま） |

- 味パスは「 ＞ 」で結合する（`flavorPath`）。
- 国名は [countryNames.js](../src/lib/countryNames.js) の辞書。未登録は原文。

## 9. 評価用ページ

[FlavorMatrixPage.jsx](../src/FlavorMatrixPage.jsx)。`#matrix` と `#matrix-plain` で、同じデータ・同じマスの大きさの早見表だけを出す。切り替えのボタンはない（参加者が見方を変えられないように）。味は中分類、行は産地・列は味（アプリの早見表と同じ向き）。マスに合わせると、表の上に件数・杯数・倍率・確かさを含む長い説明を出す（どちらの表でも同じ内容）。凡例は右上。文字から答えが分からないように、`#matrix` にもまとまりの名前は出さない（アプリの早見表には出す）。`#matrix-plain` の配色は、平均を薄いグレー `#EFECE6` とし、赤・青へなめらかに濃くする。表は真ん中に置き、倍率は画面の高さだけで決める（0.9〜1.3倍。2つの表で同じ）。マスには細い枠を付ける。

## 10. テスト

データ処理、サンバースト配置、色、統計、補正規則のテストは `src/lib/*.test.js`。

```sh
node --test src/lib/*.test.js
npm run build
npm run check   # Biome
```

`buildFlavorNetwork`、`toggleFlavorSelection` などネットワーク図用の関数は [flavorData.js](../src/lib/flavorData.js) に残っているが、画面からは使っていない（テストだけが使う）。

データの件数の流れは `node scripts/count_flavor_data.mjs` で出せる（[research.md](research.md) の「件数の流れ」）。
