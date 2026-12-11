# data/private — 有料データ置き場

このディレクトリの中身は **このREADME以外すべて Git 管理外** です（`.gitignore` 参照）。
リポジトリは公開されているので、ここにあるファイルをコミット・共有しないでください。

## 配置

```
data/private/
└── roasterdb/
    ├── 2026.10/                  ← RoasterDB Full Snapshot 2026.10（受領物をそのまま置く・編集しない）
    │   └── （2026.12 と同じ構成）
    └── 2026.12/                  ← RoasterDB Full Snapshot 2026.12（公開版が使う版）
        ├── roasterdb.sqlite      ← スクリプトが読む正本
        ├── roasterdb.sql
        ├── roasterdb_export.csv
        ├── roasterdb_export.json
        ├── COMMERCIAL_LICENSE.md
        └── README.txt
```

新しいスナップショットを入手したら `roasterdb/<バージョン>/` を並べて置き、スクリプト側のパス定数を切り替えます。`npm run export:flavor-data` の既定は `2026.12` で、`ROASTERDB_VERSION=2026.10 npm run export:flavor-data` のように切り替えられます。

分析の出力（`scripts/flavor_analysis.py` が書く `analysis/roast_origin.csv`）は `data/private/analysis/` に置きます。

## 入手方法

RoasterDB（DataEngineered）の有料スナップショット。購入済みのファイルはチーム内で受け渡してください。
問い合わせ: roasterdb@dataengineered.io

## 扱いのルール（ライセンス要約。正確な条文は同梱の COMMERCIAL_LICENSE.md）

- OK: 分析、可視化、集計値、アプリ機能などの派生物の公開
- NG: 生データや軽く加工しただけのデータの大部分を再配布すること、ダウンロードしたファイルを組織外へ共有すること
- `src/data/` に出力するのは、アプリで使う最小限のフィールドだけにする
- フレーバー探索ページ用の `src/data/flavor_beans.json`（`npm run export:flavor-data` で生成）は **Git 管理外**。公開版へは `npm run deploy` で Netlify にだけ送る（[docs/development.md](../../docs/development.md)「公開（Netlify）」参照）
- 販売者の説明文（`tasting_notes_raw`）は公開版に含めない（誤抽出タグの判定にだけ使い、画面には出さない）
- 表示する豆の `source_url`（出典リンク）は消さない
- 味覚分類を表示するときは "SCA Flavor Wheel" とクレジットする
- 中間生成物は `data/interim/`（こちらも Git 管理外）に置く
