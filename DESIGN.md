# Otoinica 詳細設計書

ブラウザ完結型の UTAU 音源解析・紹介カード生成ツール **Otoinica（オトイニカ）** の実装設計ドキュメント。

## 1. アーキテクチャ概要

```text
[Browser Main Thread (main.ts)]
  │  フォルダ選択 (<input webkitdirectory>) / ZIP・UAR ドロップ
  │  立ち絵・アイコン画像 (任意)
  │  UI 状態: selectedEmotion, compareMode, manualOffsets, theme
  ▼
[Web Worker (worker.ts + zip.ts)]
  │  1. ZIP / UAR の場合は Worker 内で必要ファイルのみ部分展開
  │  2. WAV はヘッダ検証用に先頭 4KB を取得し、非標準チャンク時のみ 64KB へフォールバック
  │  3. 各表情につき音高層化した代表 WAV をフルバイトで選定し、flatBytes へ連結
  │  4. Wasm `analyze_voice_pack_bin(metaJson, flatBytes)` をゼロコピー呼出
  ▼
[Rust / Wasm (analyzer_wasm -> analyzer_core)]
  ├── lib.rs      : Phase 1 (PackIndex 収集) / Phase 2 (EmotionBucket 集約・DSP 抽出)
  ├── parser.rs   : UTF-8/Shift_JIS 判定、character.yaml/txt、prefix.map、oto.ini
  ├── bank.rs     : 複数バンクルート解決・表情フォルダ推定・ブレス除外判定
  ├── wav.rs      : WAV ヘッダ走査・規格検証・PCM/IEEE Float モノラルデコード
  ├── frq.rs      : .frq (FREQ0003) パース・異常検知 (OCTAVE / JUMP / SILENCE)
  ├── pitch.rs    : MIDI / Hz / 音名変換・テキストからの音階抽出
  ├── dsp.rs      : Hann 窓 + Radix-2 FFT・F0 自己相関・音響特徴量抽出
  ├── metrics.rs  : バイポーラ 5 軸 / レーダー 5 軸 / パーセンタイル音域推定
  └── classify.rs : 5×4 分類 (L/G/F/B/M × 1..4) / 確度算出
  ▼
[Card Renderer (cardRenderer.ts) + Color Extractor (color.ts)]
  │  64×64 量子化カラー抽出 + WCAG 4.5:1 コントラスト補正
  │  1200×675 SVG カード描画（基準 + 表情重ね描き） -> Canvas 経由 PNG 出力
```

## 2. データ契約 (`model.rs` / `types.ts`)

Wasm エントリは以下の 2 つを提供する。

- `analyze_voice_pack(input_json: &str) -> Result<String, JsValue>`
  - JSON 形式の `AnalysisInput` を受け取る互換エントリ。
- `analyze_voice_pack_bin(meta_json: &str, flat_bytes: &[u8]) -> Result<String, JsValue>`
  - Worker が連結した `Uint8Array` を `FileEntryRef<'a>` としてゼロコピー参照する高速エントリ（フロントエンド標準利用）。

主要フィールド:

- `FileEntryInput.headerOnly?: boolean`（任意）
  - `true` の場合、`bytes` は WAV ヘッダ検証のみに使い、DSP フル解析対象から外す。
- `AnalysisOutput.summary?: { totalWavCount, sampledWavCount, totalFrqCount, totalOtoEntries, encodingFallbacks }`
  - 監査・ステータス表示用メタデータ。
- `AnalysisOutput.mainImagePath?: string`
  - `character.yaml` / `character.txt` から検出された立ち絵・アイコンの相対パス。
- `EmotionSummary.recommendedRange?: string`
  - 例: `"A3 – F5"` のような音名レンジ表示。

## 3. モジュール別詳細仕様

### 3.1 `parser.rs` / `bank.rs`
- **文字コード自動判定**: UTF-8 BOM 除去 → `std::str::from_utf8` 検証 → 失敗時のみ `encoding_rs::SHIFT_JIS.decode` へフォールバックし、`encodingFallbacks` に記録。
- **`oto.ini`**: `wavfile=alias,offset,consonant,cutoff,preutterance,overlap` 形式を解析。空エイリアスは WAV 名で補完。重複エイリアス (`DUP_ALIAS` / `warn`)、参照先 WAV 欠損 (`MISSING_FILE` / `error`) を検出。
- **`prefix.map`**: タブ区切り `音名\t接頭辞\t接尾辞` を解析し、音階レンジ補強や表情グループ推定に利用。
- **`character.yaml` / `character.txt`**: 外部 YAML クレートなしで `name`, `image`, `subbanks` を軽量パース。
- **`bank.rs`**: ネストした複数バンクルートや音階矢印フォルダを識別し、ブレス・息ノイズ専用 WAV / フォルダを表情バケットと DSP 抜粋から除外。
- **同梱資料汚染の防止**: `oto.ini` が存在するパックでは、`oto.ini` 登録済みの WAV のみを解析対象とし、同梱カラオケ・サンプル音源等を除外。

### 3.2 `wav.rs`
- RIFF/WAVE チャンクを順次走査し、`fmt ` と `data` チャンクを取得（`JUNK` / `LIST` / `fact` 等を安全にスキップ）。
- 基準値: `sample_rate` in `{44100, 48000}`、`bits_per_sample` in `{16, 24}`、`channels == 1`。不一致は `WAV_MISMATCH` (`warn`)。
- デコード対応: 8bit unsigned、16bit signed LE、24bit signed LE、32bit IEEE float LE（ステレオは平均でモノラル化）。

### 3.3 `pitch.rs` / `frq.rs`
- **音名 ↔ MIDI ↔ Hz**: `A4 = 69 = 440.0 Hz` 基準。`C#4`, `Db4`, `A3` 等をパース。
- **`.frq` (`FREQ0003`)**: 先頭 8 バイト `"FREQ0003"`、`samples_per_frq: i32 LE`、`average_f0: f64 LE`、16 バイト予約領域、以降 `(f0: f64 LE, amp: f64 LE)` 列。
- **異常検知**:
  - `FRQ_OCTAVE`: 局所中央値との比が `>= 1.85` または `<= 0.54` の区間、およびファイル名等の期待音階から `9.5` 半音以上ズレるケースを検出。
  - `FRQ_JUMP`: 隣接有効フレーム間の半音差 `|12 * log2(f2 / f1)| >= 7.0` を検出。
  - `FRQ_SILENCE`: 下位振幅域で `f0 > 0` が混入する誤検出を検出。

### 3.4 `dsp.rs`
- 自前 Radix-2 Cooley-Tukey FFT（フレーム長 `2048`、Hann 窓、`OnceLock` キャッシュ）で外部 DSP 依存をゼロ化。
- F0 は `.frq` 中央値を優先し、欠損時は 4x サブサンプリング粗探索＋近傍精査の自己相関法（70Hz〜1100Hz）で補完。
- 抽出特徴量: `estimated_f0`, `spectral_centroid_hz`, `spectral_tilt_db`, `hnr_approx`, `h1_h2_db`, `spectral_flatness`, `periodicity`, `attack_slope`, `rms_mean`, `rms_peak`, `high_harmonic_ratio`, `body_ratio_db`。

### 3.5 `metrics.rs`
外れ値や絶対音量に左右されにくい中央値・パーセンタイル基準で算出する。

- **音域推定**: 10 件以上の場合は P8〜P92 パーセンタイルで外れ値耐性を確保。
- **BipolarBars（5 軸、`-1.0 ..= 1.0`）**:
  - `pitchBand`（表示: 声の厚み）: 収録音階(F0)依存を避け、低次倍音(H2-H3)に対する中高域倍音(H4-H8)の F0 相対 dB 比 (`body_ratio_db`) から算出。
  - `texture`（表示: 息 / 芯）: `H1-H2` + スペクトル傾斜 + 周期性。
  - `clarity`（表示: ハスキー / クリア）: 狭帯域 HNR + スペクトル平坦度 (SFM)。
  - `brightness`（表示: 明暗）: 振幅重み重心 (500–4500Hz) + スペクトル傾斜。
  - `attack`（表示: アタック）: 立ち上がり勾配。
- **RadarMetrics（5 軸、`0.0 ..= 1.0`、JSON キーは互換維持）**:
  - `power`（表示: ハリ）: 芯 (`H1-H2`) + 高域倍音密度 + 高域傾斜 + クレスト比 (`peak/rms`)。
  - `quirk`（表示: 個性）: バイポーラ 5 軸の中央からの距離 + 最大振れ幅。
  - `highRangeFit`（表示: 澄み）: `clarity` の `[0, 1]` 写像。
  - `lowRangeFit`（表示: 安定）: 周期性 + 調波性（`.frq` の有無で不公平にならない設計）。
  - `expressionSpan`（表示: 鋭さ）: 高域エッジ（傾斜・高域倍音）+ 素のハリ + 芯の中央値ベース。

### 3.6 `classify.rs`
- GroupCode（`L`: ライト / `G`: ブライト / `F`: ディープ / `B`: バランス / `M`: リッチ）× StyleType（`1`: クリア / `2`: パワフル / `3`: エアリー / `4`: 個性派）の 20 プロトタイプ。
- 重み付きユークリッド距離で `primary`, `secondary` を決定し、距離差と絶対適合度から `confidence` (`0.15..=0.98`) を算出。

## 4. UI / ビルド (`web/`)
- サーバー送信ゼロの完全クライアントサイド動作。
- `64×64` 量子化カラー抽出 + 相対輝度比 `>= 4.5:1` コントラスト補正。
- ライト / ダーク切替、表情重ね描き、手動微調整スライダー、検査テーブル、PNG ダウンロード（`1200×675`px）。
- `npm run build` で `web/dist/` を生成（GitHub Pages は `.github/workflows/deploy-pages.yml` で自動ビルド・デプロイ）。
- `npm run build:standalone` で `esbuild` + base64 埋め込み Wasm による単一 HTML（`Otoinica.html`）を生成。
