# Otoinica（オトイニカ）

ブラウザ上で UTAU 音源フォルダまたは ZIP / UAR ファイルと任意の立ち絵・アイコンを読み込み、サーバー送信なしで **構造検証・`.frq` 異常検知・得意音域推定・5×4 タイプ分類・声質紹介カード PNG 出力** を行う静的 Web アプリ（Rust + Wasm / TypeScript + Vite）。

## 主な機能

- **完全クライアントサイド動作**: 音源や立ち絵を外部サーバーへ送信せず、ブラウザ内（Web Worker + Wasm）で完結。
- **フォルダ / ZIP / UAR 対応**: 解凍済みフォルダ選択だけでなく、配布用 ZIP / UAR を Worker 内で部分展開してそのまま解析可能。
- **配布前チェック**: `character.yaml` / `character.txt` / `prefix.map` / `oto.ini`（UTF-8 / Shift_JIS 自動判定）、WAV ヘッダ整合性、`.frq`（`FREQ0003`）異常検知（オクターブ飛び・急激なジャンプ・無音誤検出）。
- **声質解析 & 5×4 タイプ分類**: バイポーラ 5 軸（声の厚み・息/芯・ハスキー/クリア・明暗・アタック）とレーダー 5 軸（ハリ・個性・澄み・安定・鋭さ）を算出し、`L/G/F/B/M × 1..4` の 20 タイプに分類。
- **紹介カード PNG 出力**: 立ち絵・アイコンから `64×64` 量子化で配色を自動抽出し、WCAG 4.5:1 コントラスト補正を適用した `1200×675`px SVG カードを Canvas 経由で PNG 出力。ライト/ダーク切替、表情重ね描き、手動微調整スライダーに対応。

## ディレクトリ構成

```text
Otoinica/
├── .github/workflows/
│   └── deploy-pages.yml    # GitHub Pages 自動ビルド・デプロイ
├── DESIGN.md               # 詳細設計書
├── LICENSE                 # MIT ライセンス
├── Cargo.toml              # Rust ワークスペース
├── crates/
│   ├── analyzer_core/      # 解析コア
│   │   ├── src/
│   │   │   ├── lib.rs      # 解析エントリ（ゼロコピー FileEntryRef / Phase 1・2）
│   │   │   ├── model.rs    # 入出力データ契約・異常コード定義
│   │   │   ├── parser.rs   # 文字コード判定・character.yaml/txt・prefix.map・oto.ini
│   │   │   ├── bank.rs     # 複数バンク・表情フォルダ・ブレス除外判定
│   │   │   ├── wav.rs      # WAV ヘッダ検証・PCM/IEEE Float デコード
│   │   │   ├── frq.rs      # .frq (FREQ0003) パース・異常検知
│   │   │   ├── pitch.rs    # MIDI / Hz / 音名変換・音階抽出
│   │   │   ├── dsp.rs      # Hann 窓 + Radix-2 FFT・音響特徴量抽出
│   │   │   ├── metrics.rs  # バイポーラ 5 軸・レーダー 5 軸・音域推定
│   │   │   └── classify.rs # 5×4 タイプ分類（20 プロトタイプ）
│   │   └── tests/
│   │       └── property_tests.rs
│   └── analyzer_wasm/      # wasm-bindgen エントリ（analyze_voice_pack / analyze_voice_pack_bin）
└── web/
    ├── index.html
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    ├── scripts/
    │   └── build-standalone.mjs # 単一 HTML (Otoinica.html) 生成
    └── src/
        ├── types.ts        # Wasm JSON 契約・UI 状態型
        ├── color.ts        # 64×64 量子化カラー抽出・コントラスト補正
        ├── zip.ts          # Worker 内 ZIP/UAR 部分展開・代表 WAV 層化選定
        ├── worker.ts       # Wasm 初期化・4KB→64KB ヘッダプローブ・解析実行 Worker
        ├── cardRenderer.ts # 1200×675 SVG カード描画 & PNG 出力
        ├── main.ts         # UI 状態管理・スライダー微調整・検査テーブル
        └── style.css
```

## ビルド・テスト・起動

```powershell
# 1. Rust コアの単体テスト & プロパティテスト
cargo test -p analyzer_core

# 2. Wasm モジュールの release ビルド
wasm-pack build crates/analyzer_wasm --target web --release --out-dir ../../web/pkg

# 3. Web フロントエンドのビルド（通常配信用 / 単一HTMLスタンドアロン版）
npm --prefix web install
npm --prefix web run build              # -> web/dist/
npm --prefix web run build:standalone   # -> Otoinica.html (file:// ダブルクリックで起動)

# 4. ローカル起動（開発サーバー）
npm --prefix web run dev
```

または `web/dist/` を任意の静的 HTTP サーバーで配信しても動作します。

## GitHub Pages デプロイ

`main` ブランチへの push で `.github/workflows/deploy-pages.yml` が Wasm と Web アプリをビルドし、`web/dist/` を GitHub Pages へ自動デプロイします。初回のみ GitHub リポジトリの **Settings → Pages → Build and deployment → Source** を **GitHub Actions** に設定してください。

## ライセンス

MIT（[LICENSE](./LICENSE) 参照）
