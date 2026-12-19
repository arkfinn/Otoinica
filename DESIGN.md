# Otoinica 詳細設計書

`idea.md` の企画を実装レベルへ落とし込んだ詳細設計メモ。

## 1. アーキテクチャ概要

```text
[Browser Main Thread (main.ts)]
  │  Folder picker (<input webkitdirectory> / fallback multiple)
  │  Standee / Icon image File (optional)
  │  UI state: selectedEmotion, compareMode, manualOffsets, theme
  ▼
[Web Worker (worker.ts)]
  │  1. Fileリストを分類（設定・frq・wav）
  │  2. 全WAVはヘッダ検証用に先頭 64KB（または実サイズ）を確保、
  │     各表情につき代表最大3本（低/中/高音高 or ファイル順均等分散）をフルバイトで選定
  │  3. Wasm `analyze_voice_pack(inputJson)` を呼出
  ▼
[Rust / Wasm (analyzer_wasm -> analyzer_core)]
  ├── parser.rs   : Shift_JIS/UTF-8判定、character.yaml / prefix.map / oto.ini / WAVヘッダ検証
  ├── pitch.rs    : MIDI/Hz/音名変換、.frq (FREQ0003) パース、異常検知 (OCTAVE/JUMP/SILENCE)
  ├── dsp.rs      : PCMデコード、Hann窓 + Radix-2 FFT、スペクトル重心/傾斜/HNR近似/アタック勾配
  └── classify.rs : BipolarBars(4軸) / RadarMetrics(5軸) / 5x4分類 (L/G/F/B/M x 1..4) / 確度
  ▼
[Card Renderer (cardRenderer.ts) + Color Extractor (color.ts)]
  │  64x64 量子化カラー抽出 + WCAG 4.5:1 コントラスト補正
  │  1200x675 SVGカード描画（基準 + 選択表情重ね描き） -> Canvas経由 PNG出力
```

## 2. 拡張データ契約（idea.md 互換）

`idea.md` の `AnalysisInput` / `AnalysisOutput` を完全互換で保ちつつ、実音源の巨大WAV読み込みでブラウザメモリを圧迫しないための任意フィールドと、UI表示に有用なメタデータを追加する。

- `FileEntryInput.headerOnly?: boolean`
  - `true` の場合、`bytes` はWAVヘッダ検証のみに使い、DSPフル解析対象から外す。
  - 省略時（`false`）は従来通り全バイト列が渡されたものとして扱う。
- `AnalysisOutput.summary?: { totalWavCount: number; sampledWavCount: number; totalFrqCount: number; totalOtoEntries: number; encodingFallbacks: string[] }`
  - フッターやステータスバーの監査表示用（任意フィールドのため既存契約と衝突しない）。
- `EmotionSummary.recommendedRange?: string`
  - 例: `"A3 – F5"` のような音名レンジ表示。

## 3. モジュール別詳細仕様

### 3.1 `parser.rs`
- **文字コード自動判定**:
  1. UTF-8 BOM (`EF BB BF`) があれば除去。
  2. `std::str::from_utf8` で検証し、成功すれば UTF-8 として採用。
  3. 失敗時は `encoding_rs::SHIFT_JIS.decode` でデコードし、`encodingFallbacks` にファイル名を記録。
- **`oto.ini`**:
  - 行形式: `wavfile=alias,offset,consonant,cutoff,preutterance,overlap`
  - 空白・空行・`#` コメント行をスキップ。
  - エイリアスが空の場合はWAVファイル名（拡張子除く）を暗黙エイリアスとして補完。
  - 重複エイリアスを `DUP_ALIAS` (`warn`) として記録（同一表情/同一フォルダ内）。
  - 参照先WAVが存在しない場合を `MISSING_FILE` (`error`) として記録。
- **`prefix.map`**:
  - タブ区切り `音名\t接頭辞\t接尾辞`。
  - 音階と表情接尾辞/接頭辞のマッピングを抽出し、表情グループ推定に活用。
- **`character.yaml`**:
  - 外部YAMLクレートなしで `name`, `singer`, `subbanks`（`prefix`/`suffix`/`color`/`tone_ranges`）を軽量ステートマシンで抽出。
  - `character.txt` がある場合はフォールバックで `name=` も読む。
- **WAVヘッダ検証**:
  - RIFF/WAVE チャンクを順次走査し、`fmt ` と `data` チャンクを取得（`JUNK`/`LIST`/`fact` 等を安全にスキップ）。
  - `audio_format` (1=PCM, 3=IEEE Float), `channels`, `sample_rate`, `bits_per_sample`, `data_len` を検証。
  - 基準値: `sample_rate` in `{44100, 48000}`, `bits_per_sample` in `{16, 24}`, `channels == 1`。
  - 不一致は `WAV_MISMATCH` (`warn`) として記録。

### 3.2 `pitch.rs`
- **音名 ↔ MIDI ↔ Hz**:
  - `A4 = 69 = 440.0 Hz` 基準。`C3 = 48`, `C6 = 84`。
  - 音名パース: `C#4`, `Db4`, `A3` 等。
- **`.frq` (`FREQ0003`) パース**:
  - 先頭8バイト `"FREQ0003"`、次に `samples_per_frq: i32 LE`、`average_f0: f64 LE`、16バイト予約領域、以降 `(f0: f64 LE, amp: f64 LE)` ペアの列。
- **異常検知**:
  - `FRQ_OCTAVE`: 有効F0（`f0 > 0.0`）の局所中央値（前後ウィンドウ）との比が `>= 1.85` または `<= 0.54` の区間を検出。
  - `FRQ_JUMP`: 隣接有効フレーム間の半音差 `|12 * log2(f2 / f1)| >= 7.0` を検出。
  - `FRQ_SILENCE`: 振幅が下位15%パーセンタイル以下のフレームのうち、`f0 > 0` の比率が `0.20` を超える場合に検出。

### 3.3 `dsp.rs`
- **PCMデコード**: 8bit unsigned, 16bit signed LE, 24bit signed LE, 32bit IEEE float LE を `[-1.0, 1.0]` の `f32` モノラル（ステレオは平均）へ変換。
- **FFT**: 自前 Radix-2 Cooley-Tukey FFT（フレーム長 `2048`、Hann窓、ホップ `512`）。外部DSP依存ゼロでWasmバイナリを軽量化。
- **特徴量**:
  - `estimated_f0`: `.frq` 中央値を優先し、欠損時のみ自己相関法（70Hz〜1100Hz）で補完。
  - `spectral_centroid_hz`: 500Hz〜4500Hz 帯域を中心にエネルギ重み付き平均周波数。
  - `spectral_tilt`: 低域（200〜1000Hz）と高域（2000〜6000Hz）のエネルギ比（dB相当）。
  - `hnr_approx`: 推定F0整数倍付近ピークエネルギ / 全体エネルギ比から調波性（0.0..=1.0）を算出。
  - `attack_slope`: オンセット直前〜ピークまでの立ち上がり勾配を正規化。
  - `rms_dynamics`: フレームRMSの上位90%と平均の比・絶対エネルギからパワー指標を算出。

### 3.4 `classify.rs`
- **BipolarBars (-1.0 ..= 1.0)**:
  - `pitchBand`: F0中央値 MIDI を `C3(48)..=C6(84)` で線形写像してクランプ。
  - `texture`: `hnr_approx` と高域非周期性から（負=息/ハスキー、正=クリア/芯）。
  - `brightness`: スペクトル重心 `500..=4500Hz` を正規化（負=ダーク、正=ブライト）。
  - `attack`: `attack_slope` を正規化（負=なめらか、正=はきはき/鋭い）。
- **RadarMetrics (0.0 ..= 1.0)**:
  - `power`, `quirk`, `highRangeFit`, `lowRangeFit`, `expressionSpan`
- **5×4分類**:
  - GroupCode `L / G / F / B / M` × StyleType `1 / 2 / 3 / 4` の20プロトタイプを `idea.md` の境界条件に基づき定義。
  - ユークリッド距離（重み付き）で `primary`, `secondary` を決定し、`confidence = 1 - d1 / (d1 + d2)` 系で `0.0..=1.0` に正規化。

## 4. UI / カード描画 (`web/`)
- サーバー送信ゼロの完全クライアントサイド動作。
- 立ち絵/アイコン画像から `64×64` 量子化で主色・補助色・背景色を抽出し、相対輝度比 `>= 4.5:1` を保証。
- ライト / ダーク切替、表情重ね描き切替、4軸+5軸手動微調整スライダー、微調整リセット、PNGダウンロード（`1200×675`px）。
