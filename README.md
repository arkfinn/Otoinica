# Otoinica

ブラウザ上で統合済み UTAU 音源フォルダ（`character.yaml` / `character.txt` / `prefix.map` / `oto.ini` / `.frq` / `WAV`）と任意の立ち絵・アイコンを参照し、サーバー送信なしで**構造検証・`.frq` 異常検知・得意音域推定・5×4 タイプ分類・バートレーダーカード PNG 出力**を行う静的 Web アプリ（Rust + Wasm / TypeScript + Vite）。

## ディレクトリ構成

```text
Otoinica/
├── idea.md                 # 元企画書
├── DESIGN.md               # 詳細設計書
├── Cargo.toml              # Rust ワークスペース
├── crates/
│   ├── analyzer_core/      # 解析コア（parser / pitch / dsp / classify / model）
│   └── analyzer_wasm/      # wasm-bindgen エントリ
└── web/
    ├── index.html
    ├── package.json
    ├── vite.config.ts
    ├── pkg/                # wasm-pack 出力先
    └── src/
        ├── types.ts        # Wasm JSON 契約・UI状態型
        ├── color.ts        # 64x64 量子化カラー抽出・コントラスト補正
        ├── worker.ts       # 抜粋WAV選定・Wasm 実行 Worker
        ├── cardRenderer.ts # 1200x675 SVGカード描画 & PNG 出力
        ├── main.ts         # UI状態管理・スライダー微調整・検査テーブル
        └── style.css
```

## ビルド・テスト・起動

```powershell
# 1. Rust コアの単体テスト
cargo test -p analyzer_core

# 2. Wasm モジュールの release ビルド
wasm-pack build crates/analyzer_wasm --target web --release --out-dir ../../web/pkg

# 3. Web フロントエンドのビルド（通常配信用 / 単一HTMLスタンドアロン版）
npm --prefix web install
npm --prefix web run build              # -> web/dist/ および docs/ (GitHub Pages 用)
npm --prefix web run build:standalone   # -> Otoinica.html (file:// ダブルクリックで起動)

# 4. ローカル起動（開発サーバー）
npm --prefix web run dev
```

または `web/dist/` を任意の静的 HTTP サーバーで配信しても動作します。
