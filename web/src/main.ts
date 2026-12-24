import "./style.css";
import {
  copySvgAsPngToClipboard,
  exportSvgToPngDownload,
  OTOINICA_VERSION,
  renderCardSvg,
  type StandeeMeta,
} from "./cardRenderer";
import {
  buildPaletteFromColors,
  deriveHarmoniousColors,
  extractColorsFromImageAsync,
  getDefaultPalette,
  type ExtractedImageColors,
} from "./color";
import type {
  AnalysisOutput,
  BipolarBars,
  CardTheme,
  ClassificationResult,
  GroupCode,
  RadarMetrics,
  StyleType,
  TypeCodeString,
  WorkerResponse,
} from "./types";

const PRESET_COLORS: { hex: string; label: string }[] = [
  { hex: "#3d7a8a", label: "ティールブルー" },
  { hex: "#5b8def", label: "スカイブルー" },
  { hex: "#7b6fe0", label: "ラベンダー" },
  { hex: "#d96b83", label: "ローズピンク" },
  { hex: "#e28a58", label: "コーラルオレンジ" },
  { hex: "#3fa37c", label: "ミントグリーン" },
];

const DEMO_OUTPUT: AnalysisOutput = {
  singerName: "サンプル音源",
  emotions: [
    {
      name: "通常",
      minMidi: 55,
      maxMidi: 76,
      medianHz: 330,
      entryCount: 120,
      bipolar: { pitchBand: 0.18, texture: 0.25, clarity: 0.42, brightness: 0.15, attack: 0.12 },
      radar: {
        power: 0.56,
        quirk: 0.34,
        highRangeFit: 0.68,
        lowRangeFit: 0.55,
        expressionSpan: 0.62,
      },
      recommendedRange: "G3 – E5",
    },
    {
      name: "強",
      minMidi: 58,
      maxMidi: 79,
      medianHz: 392,
      entryCount: 96,
      bipolar: { pitchBand: 0.38, texture: 0.48, clarity: 0.35, brightness: 0.42, attack: 0.46 },
      radar: {
        power: 0.84,
        quirk: 0.42,
        highRangeFit: 0.81,
        lowRangeFit: 0.42,
        expressionSpan: 0.62,
      },
      recommendedRange: "A#3 – G5",
    },
    {
      name: "ウィスパー",
      minMidi: 53,
      maxMidi: 72,
      medianHz: 294,
      entryCount: 84,
      bipolar: { pitchBand: 0.02, texture: -0.62, clarity: 0.52, brightness: -0.24, attack: -0.45 },
      radar: {
        power: 0.3,
        quirk: 0.48,
        highRangeFit: 0.54,
        lowRangeFit: 0.66,
        expressionSpan: 0.62,
      },
      recommendedRange: "F3 – C5",
    },
  ],
  classification: {
    primary: "G1",
    secondary: "B1",
    confidence: 0.72,
  },
  anomalies: [],
  warnings: [
    "現在はサンプル表示中です。右上の「1. 音源をよみこむ」からフォルダや ZIP を選ぶと、あなたの音源でカードを作れます。",
  ],
  summary: {
    totalWavCount: 0,
    sampledWavCount: 0,
    totalFrqCount: 0,
    totalOtoEntries: 0,
    encodingFallbacks: [],
  },
};

function reclassifyClient(
  bipolar: BipolarBars,
  radar: RadarMetrics,
): ClassificationResult {
  const groups: [GroupCode, number, number, number][] = [
    ["L", 0.72, 0.45, 0.25],
    ["G", 0.35, 0.3, 0.2],
    ["F", -0.05, -0.15, 0.05],
    ["B", 0.15, 0.05, 0.0],
    ["M", -0.45, -0.25, 0.1],
  ];
  const clamp = (v: number, lo: number, hi: number) =>
    Math.min(hi, Math.max(lo, v));

  const scored: { dist: number; code: TypeCodeString }[] = [];
  for (const [g, pitch, bright, texBase] of groups) {
    const styles: { s: StyleType; tex: number; bri: number; pwr: number; qrk: number }[] = [
      { s: 1, tex: clamp(texBase + 0.3, -1, 1), bri: bright, pwr: 0.55, qrk: 0.28 },
      { s: 2, tex: clamp(texBase + 0.4, -1, 1), bri: clamp(bright + 0.15, -1, 1), pwr: 0.85, qrk: 0.35 },
      { s: 3, tex: -0.45, bri: clamp(bright - 0.15, -1, 1), pwr: 0.28, qrk: 0.32 },
      { s: 4, tex: texBase, bri: bright, pwr: 0.58, qrk: 0.78 },
    ];
    for (const st of styles) {
      const dp = (bipolar.pitchBand - pitch) * 1.45;
      const dt = (bipolar.texture - st.tex) * 0.95;
      const db = (bipolar.brightness - st.bri) * 0.85;
      const dw = (radar.power - st.pwr) * 1.25;
      const dq = (radar.quirk - st.qrk) * 1.35;
      scored.push({
        dist: Math.sqrt(dp * dp + dt * dt + db * db + dw * dw + dq * dq),
        code: `${g}${st.s}` as TypeCodeString,
      });
    }
  }
  scored.sort((a, b) => a.dist - b.dist);
  const d1 = scored[0].dist;
  const d2 = scored[1].dist;
  const margin = clamp((d2 - d1) / (d1 + d2 + 1e-6), 0, 1);
  const closeness = clamp(1 / (1 + d1 * 0.9), 0, 1);
  const confidence = clamp(margin * 0.45 + closeness * 0.55, 0.15, 0.98);
  return {
    primary: scored[0].code,
    secondary: scored[1].code,
    confidence: Math.round(confidence * 1000) / 1000,
  };
}

function averageBipolar(output: AnalysisOutput): BipolarBars {
  if (output.emotions.length === 0) {
    return { pitchBand: 0, texture: 0, clarity: 0, brightness: 0, attack: 0 };
  }
  const n = output.emotions.length;
  return {
    pitchBand: output.emotions.reduce((s, e) => s + e.bipolar.pitchBand, 0) / n,
    texture: output.emotions.reduce((s, e) => s + e.bipolar.texture, 0) / n,
    clarity: output.emotions.reduce((s, e) => s + e.bipolar.clarity, 0) / n,
    brightness: output.emotions.reduce((s, e) => s + e.bipolar.brightness, 0) / n,
    attack: output.emotions.reduce((s, e) => s + e.bipolar.attack, 0) / n,
  };
}

function averageRadar(output: AnalysisOutput): RadarMetrics {
  if (output.emotions.length === 0) {
    return {
      power: 0.5,
      quirk: 0.3,
      highRangeFit: 0.5,
      lowRangeFit: 0.5,
      expressionSpan: 0.3,
    };
  }
  const n = output.emotions.length;
  return {
    power: output.emotions.reduce((s, e) => s + e.radar.power, 0) / n,
    quirk: output.emotions.reduce((s, e) => s + e.radar.quirk, 0) / n,
    highRangeFit: output.emotions.reduce((s, e) => s + e.radar.highRangeFit, 0) / n,
    lowRangeFit: output.emotions.reduce((s, e) => s + e.radar.lowRangeFit, 0) / n,
    expressionSpan: output.emotions.reduce((s, e) => s + e.radar.expressionSpan, 0) / n,
  };
}

const state = {
  output: DEMO_OUTPUT,
  cropImage: true,
  imageZoom: 1.0,
  imageOffsetY: 0.08,
  theme: "light" as CardTheme,
  extractedColors: null as ExtractedImageColors | null,
  customPrimaryColor: null as string | null,
  customSecondaryColor: null as string | null,
  customTertiaryColor: null as string | null,
  activeColorSlot: "primary" as "primary" | "secondary" | "tertiary",
  standeeDataUrl: undefined as string | undefined,
  standeeMeta: undefined as StandeeMeta | undefined,
  isCustomImage: false,
  lastFolderFiles: [] as File[],
  hasLoadedSource: false,
  anomalyFilter: "ALL" as string,
  currentSvg: "",
  busy: false,
};

const app = document.querySelector<HTMLDivElement>("#app")!;

app.innerHTML = `
  <div class="shell">
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">♪</span>
        <div>
          <div class="title-row">
            <h1>オトイニカ</h1>
            <span class="version-badge">${OTOINICA_VERSION}</span>
          </div>
          <p class="subtitle">UTAU音源の声質を、配布・紹介にすぐ使える1枚のカードに。</p>
        </div>
      </div>
      <div class="privacy-pill">サーバー送信なし・ブラウザ完結</div>
    </header>

    <section class="highlights" aria-label="オトイニカの特長">
      <div class="highlight-item">
        <strong>配布前の音源がそのまま使える</strong>
        <span>フォルダでも ZIP でも読み込みOK。元ファイルは変更せず、外部へも送りません。</span>
      </div>
      <div class="highlight-item">
        <strong>声質と音域を自動でカード化</strong>
        <span>立ち絵の色に合う1200×675のPNGを作成。色や画像のトリミングもその場で調整できます。</span>
      </div>
      <div class="highlight-item">
        <strong>うっかりミスも一緒にチェック</strong>
        <span><code>oto.ini</code> の重複やリンク切れ、<code>.frq</code> の周波数飛びを配布前にまとめて確認できます。</span>
      </div>
    </section>

    <div id="statusBar" class="status-bar" data-mode="idle">
      準備OK — 右上の「1. 音源をよみこむ」から音源フォルダまたは ZIP を選んでください。
    </div>

    <main class="workspace">
      <section class="preview-panel">
        <div id="cardPreview" class="card-preview"></div>
        <div class="summary-strip" id="summaryStrip"></div>
      </section>

      <aside class="control-panel" id="controlPanel">
        <div class="panel-card" id="dropZone">
          <div class="step-head">
            <span class="step-num">1</span>
            <h2>音源をよみこむ</h2>
          </div>
          <div class="input-row">
            <label class="btn secondary file-btn">
              フォルダを選択
              <input id="folderInput" type="file" webkitdirectory directory multiple hidden />
            </label>
            <label class="btn secondary file-btn">
              ZIP を選択
              <input id="zipInput" type="file" accept=".zip,.uar,application/zip" hidden />
            </label>
          </div>
          <p class="hint">
            ZIP のドラッグ＆ドロップにも対応しています。<br />
            複数フォルダに分かれた統合音源（表情・音階別）もまとめて解析できます。
          </p>
        </div>

        <details class="panel-card collapsible">
          <summary class="step-head collapsible-head">
            <span class="step-num">2</span>
            <h2>立ち絵・アイコン</h2>
            <span class="step-meta">変えたい時だけ</span>
            <span class="chevron" aria-hidden="true"></span>
          </summary>
          <div class="collapsible-body">
            <label class="btn ghost file-btn full-width">
              画像を差し替える
              <input id="imageInput" type="file" accept="image/*" hidden />
            </label>
            <p id="imageNote" class="hint">音源内の画像は自動で読み込みます。別の立ち絵やアイコンに変更したいときに使ってください。</p>
            <label class="checkbox-row">
              <input id="cropImageToggle" type="checkbox" checked />
              <span>枠いっぱいに大きく切り抜く</span>
            </label>
            <div class="slider-group">
              <label class="slider-row">
                <span>ズーム</span>
                <input id="imageZoomSlider" type="range" min="1" max="2.2" step="0.02" value="1.00" />
                <code id="val-imageZoom">1.00x</code>
              </label>
              <label class="slider-row">
                <span>上下位置</span>
                <input id="imageOffsetYSlider" type="range" min="0" max="1" step="0.02" value="0.08" />
                <code id="val-imageOffsetY">8%</code>
              </label>
            </div>
          </div>
        </details>

        <details class="panel-card collapsible">
          <summary class="step-head collapsible-head">
            <span class="step-num">3</span>
            <h2>テーマカラー</h2>
            <span class="step-meta">変えたい時だけ</span>
            <span class="chevron" aria-hidden="true"></span>
          </summary>
          <div class="collapsible-body">
            <div class="segmented" role="group" aria-label="カードの明るさ">
              <button id="themeLightBtn" class="seg-btn active" type="button">ライトカード</button>
              <button id="themeDarkBtn" class="seg-btn" type="button">ダークカード</button>
            </div>
            <div class="color-slots" id="colorSlots" role="group" aria-label="編集するカラー枠">
              <button type="button" class="color-slot active" data-slot="primary">
                <span class="color-slot-dot" data-dot="primary"></span>
                <span>メイン</span>
              </button>
              <button type="button" class="color-slot" data-slot="secondary">
                <span class="color-slot-dot" data-dot="secondary"></span>
                <span>サブ</span>
              </button>
              <button type="button" class="color-slot" data-slot="tertiary">
                <span class="color-slot-dot" data-dot="tertiary"></span>
                <span>差し色</span>
              </button>
            </div>
            <div class="color-picker-row">
              <label class="field-inline" for="customColorInput">
                <span id="customColorLabel">メイン色</span>
                <input id="customColorInput" type="color" value="#3d7a8a" />
              </label>
            </div>
            <div class="swatches" id="colorSwatches" aria-label="おすすめカラー">
              ${PRESET_COLORS.map(
                (c) =>
                  `<button type="button" class="swatch" data-hex="${c.hex}" title="${c.label}" style="background:${c.hex};"></button>`,
              ).join("")}
            </div>
            <p class="hint">枠（メイン / サブ / 差し色）を選んで、色を入れ替えられます。</p>
            <div class="color-actions">
              <button id="harmonizeColorBtn" class="btn tiny ghost" type="button" title="今のメイン色をもとに、サブ・差し色を選び直します">メインに合わせる</button>
              <button id="resetColorBtn" class="btn tiny ghost" type="button">初期の色に戻す</button>
            </div>
          </div>
        </details>

        <div class="panel-card save-card">
          <div class="step-head">
            <span class="step-num">4</span>
            <h2>カードを保存</h2>
          </div>
          <button id="exportPngBtn" class="btn primary full-width" type="button">
            PNGを保存 (1200×675)
          </button>
          <div class="share-actions">
            <button id="copyPngBtn" class="btn secondary" type="button">
              画像をコピー
            </button>
            <button id="postXBtn" class="btn x-btn" type="button">
              Xに投稿
            </button>
          </div>
          <p class="hint">画像をコピーすれば保存せずそのままSNSへ <code>Ctrl+V</code> で貼り付けできます。Xに投稿はコピー後に投稿画面を開きます。</p>
        </div>
      </aside>
    </main>

    <section class="diagnostics-panel">
      <div class="panel-head-row">
        <div>
          <h2>配布前チェック（構造・<code>.frq</code> 検査レポート）</h2>
          <p class="section-sub">設定ミスや周波数ファイルの異常を自動で拾い上げます。配布前の最終確認にどうぞ。</p>
        </div>
        <select id="anomalyFilter" class="select compact" aria-label="異常コードで絞り込み">
          <option value="ALL">すべて表示</option>
          <option value="error">エラーのみ</option>
          <option value="DUP_ALIAS">エイリアス重複 (DUP_ALIAS)</option>
          <option value="MISSING_FILE">ファイル欠落 (MISSING_FILE)</option>
          <option value="WAV_MISMATCH">WAV形式不一致 (WAV_MISMATCH)</option>
          <option value="FRQ_OCTAVE">オクターブ誤認 (FRQ_OCTAVE)</option>
          <option value="FRQ_JUMP">急な周波数飛び (FRQ_JUMP)</option>
          <option value="FRQ_SILENCE">無音・欠損 (FRQ_SILENCE)</option>
        </select>
      </div>
      <div id="warningsList" class="warnings-list"></div>
      <div id="anomalyTableWrap" class="anomaly-table-wrap"></div>
    </section>

    <footer class="site-footer">
      <span>オトイニカ ${OTOINICA_VERSION}</span>
      <span>UTAU音源制作者のための、静かでやさしいカード作成・検査ツール</span>
    </footer>
  </div>

  <dialog id="postXDialog" class="guide-dialog" aria-labelledby="postXDialogTitle">
    <div class="guide-dialog-body">
      <h2 id="postXDialogTitle" class="guide-dialog-title">Xに投稿する前のご案内</h2>
      <p class="guide-dialog-lead">
        Xの仕様上、画像は自動で添付できません。<br />
        次のボタンから、以下の手順で投稿してください。
      </p>
      <ol class="guide-steps">
        <li>
          <strong>この後起きること</strong>
          <span>カード画像をクリップボードにコピーした状態で、本文入力済みのX投稿画面を新しいタブで開きます。</span>
        </li>
        <li>
          <strong>あなたがすること</strong>
          <span>開いたXの投稿画面で <code>Ctrl+V</code>（Macは <code>Cmd+V</code>）を押して画像を貼り付け、投稿してください。</span>
        </li>
      </ol>
      <p class="guide-dialog-note">
        ※ コピーがうまくいかない場合やスマホをお使いの場合は、「PNGを保存」してから画像を添付してください。
      </p>
      <div class="guide-dialog-actions">
        <button id="cancelPostXBtn" class="btn ghost" type="button">キャンセル</button>
        <button id="confirmPostXBtn" class="btn x-btn" type="button">コピーしてXを開く</button>
      </div>
    </div>
  </dialog>
`;

const statusBar = document.querySelector<HTMLDivElement>("#statusBar")!;
const cardPreview = document.querySelector<HTMLDivElement>("#cardPreview")!;
const summaryStrip = document.querySelector<HTMLDivElement>("#summaryStrip")!;
const dropZone = document.querySelector<HTMLDivElement>("#dropZone")!;
const folderInput = document.querySelector<HTMLInputElement>("#folderInput")!;
const zipInput = document.querySelector<HTMLInputElement>("#zipInput")!;
const imageInput = document.querySelector<HTMLInputElement>("#imageInput")!;
const imageNote = document.querySelector<HTMLParagraphElement>("#imageNote")!;
const cropImageToggle = document.querySelector<HTMLInputElement>("#cropImageToggle")!;
const imageZoomSlider = document.querySelector<HTMLInputElement>("#imageZoomSlider")!;
const imageOffsetYSlider = document.querySelector<HTMLInputElement>("#imageOffsetYSlider")!;
const themeLightBtn = document.querySelector<HTMLButtonElement>("#themeLightBtn")!;
const themeDarkBtn = document.querySelector<HTMLButtonElement>("#themeDarkBtn")!;
const colorSlots = document.querySelector<HTMLDivElement>("#colorSlots")!;
const customColorLabel = document.querySelector<HTMLSpanElement>("#customColorLabel")!;
const customColorInput = document.querySelector<HTMLInputElement>("#customColorInput")!;
const harmonizeColorBtn = document.querySelector<HTMLButtonElement>("#harmonizeColorBtn")!;
const resetColorBtn = document.querySelector<HTMLButtonElement>("#resetColorBtn")!;
const colorSwatches = document.querySelector<HTMLDivElement>("#colorSwatches")!;
const exportPngBtn = document.querySelector<HTMLButtonElement>("#exportPngBtn")!;
const copyPngBtn = document.querySelector<HTMLButtonElement>("#copyPngBtn")!;
const postXBtn = document.querySelector<HTMLButtonElement>("#postXBtn")!;
const postXDialog = document.querySelector<HTMLDialogElement>("#postXDialog")!;
const cancelPostXBtn = document.querySelector<HTMLButtonElement>("#cancelPostXBtn")!;
const confirmPostXBtn = document.querySelector<HTMLButtonElement>("#confirmPostXBtn")!;
const anomalyFilter = document.querySelector<HTMLSelectElement>("#anomalyFilter")!;
const warningsList = document.querySelector<HTMLDivElement>("#warningsList")!;
const anomalyTableWrap = document.querySelector<HTMLDivElement>("#anomalyTableWrap")!;

declare global {
  // スタンドアロン単一HTMLビルド時に注入されるWorkerコード
  // eslint-disable-next-line no-var
  var __OTOINICA_WORKER_CODE__: string | undefined;
}

function createAnalyzerWorker(): Worker {
  const inlineCode = globalThis.__OTOINICA_WORKER_CODE__;
  if (inlineCode && inlineCode.length > 0) {
    const blob = new Blob([inlineCode], { type: "text/javascript" });
    const url = URL.createObjectURL(blob);
    return new Worker(url);
  }
  return new Worker(new URL("./worker.ts", import.meta.url), {
    type: "module",
  });
}

const worker = createAnalyzerWorker();

function setStatus(text: string, mode: "idle" | "busy" | "ok" | "error" = "idle") {
  statusBar.textContent = text;
  statusBar.dataset.mode = mode;
}

function renderSummary() {
  const s = state.output.summary;
  const errCnt = state.output.anomalies.filter((a) => a.severity === "error").length;
  const warnCnt = state.output.anomalies.filter((a) => a.severity === "warn").length;
  summaryStrip.innerHTML = `
    <div class="stat"><span class="stat-label">WAV ファイル</span><strong>${s?.totalWavCount ?? 0}</strong></div>
    <div class="stat"><span class="stat-label">解析サンプル</span><strong>${s?.sampledWavCount ?? 0}</strong></div>
    <div class="stat"><span class="stat-label">.frq ファイル</span><strong>${s?.totalFrqCount ?? 0}</strong></div>
    <div class="stat"><span class="stat-label">oto エントリ</span><strong>${s?.totalOtoEntries ?? 0}</strong></div>
    <div class="stat"><span class="stat-label">エラー / 警告</span><strong>${errCnt} / ${warnCnt}</strong></div>
  `;
}

function renderDiagnostics() {
  if (state.output.warnings.length > 0) {
    warningsList.innerHTML = state.output.warnings
      .map((w) => `<div class="warn-chip">${escapeHtml(w)}</div>`)
      .join("");
  } else {
    warningsList.innerHTML = "";
  }

  const filter = state.anomalyFilter;
  const filtered = state.output.anomalies.filter((a) => {
    if (filter === "ALL") return true;
    if (filter === "error") return a.severity === "error";
    return a.code === filter;
  });

  if (filtered.length === 0) {
    const msg = state.hasLoadedSource
      ? "該当するエラーや警告は見つかりませんでした。"
      : "音源を読み込むと、ここに検査結果が表示されます。";
    anomalyTableWrap.innerHTML = `<p class="empty-msg">${msg}</p>`;
    return;
  }

  anomalyTableWrap.innerHTML = `
    <table class="anomaly-table">
      <thead>
        <tr>
          <th>種別</th>
          <th>コード</th>
          <th>ファイル</th>
          <th>エイリアス</th>
          <th>内容</th>
        </tr>
      </thead>
      <tbody>
        ${filtered
          .slice(0, 200)
          .map(
            (a) => `
          <tr>
            <td><span class="sev sev-${a.severity}">${a.severity === "error" ? "ERROR" : "WARN"}</span></td>
            <td><code>${a.code}</code></td>
            <td class="path-cell">${escapeHtml(a.path)}</td>
            <td>${a.alias ? escapeHtml(a.alias) : "-"}</td>
            <td>${escapeHtml(a.detail)}</td>
          </tr>
        `,
          )
          .join("")}
      </tbody>
    </table>
    ${filtered.length > 200 ? `<p class="hint">先頭 200 件を表示しています（全 ${filtered.length} 件）。</p>` : ""}
  `;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getActivePalette(group: GroupCode) {
  const base = state.extractedColors
    ? state.extractedColors
    : (() => {
        const def = getDefaultPalette(group, state.theme);
        return {
          primary: def.primaryColor,
          secondary: def.secondaryColor,
          tertiary: def.tertiaryColor,
        };
      })();
  return buildPaletteFromColors(
    {
      primary: state.customPrimaryColor ?? base.primary,
      secondary: state.customSecondaryColor ?? base.secondary,
      tertiary: state.customTertiaryColor ?? base.tertiary,
    },
    state.theme,
  );
}

function getSlotHex(palette: {
  primaryColor: string;
  secondaryColor: string;
  tertiaryColor: string;
}): string {
  if (state.activeColorSlot === "secondary") return palette.secondaryColor;
  if (state.activeColorSlot === "tertiary") return palette.tertiaryColor;
  return palette.primaryColor;
}

function setActiveSlotColor(hex: string) {
  if (state.activeColorSlot === "secondary") {
    state.customSecondaryColor = hex;
  } else if (state.activeColorSlot === "tertiary") {
    state.customTertiaryColor = hex;
  } else {
    state.customPrimaryColor = hex;
  }
}

function clearCustomColors() {
  state.customPrimaryColor = null;
  state.customSecondaryColor = null;
  state.customTertiaryColor = null;
}

function renderColorSwatches() {
  const extracted = state.extractedColors?.candidates;
  if (extracted && extracted.length > 0) {
    colorSwatches.setAttribute("aria-label", "画像から抽出した候補カラー");
    colorSwatches.innerHTML = extracted
      .map((hex, i) => {
        const label =
          i === 0
            ? `抽出1位（${hex}）`
            : i === 1
              ? `抽出2位（${hex}）`
              : i === 2
                ? `抽出3位（${hex}）`
                : `抽出候補 ${i + 1}（${hex}）`;
        return `<button type="button" class="swatch" data-hex="${hex}" title="${label}" style="background:${hex};"></button>`;
      })
      .join("");
  } else {
    colorSwatches.setAttribute("aria-label", "おすすめカラー");
    colorSwatches.innerHTML = PRESET_COLORS.map(
      (c) =>
        `<button type="button" class="swatch" data-hex="${c.hex}" title="${c.label}" style="background:${c.hex};"></button>`,
    ).join("");
  }
}

function syncColorControls(palette: {
  primaryColor: string;
  secondaryColor: string;
  tertiaryColor: string;
}) {
  const slotLabels = {
    primary: "メイン色",
    secondary: "サブ色",
    tertiary: "差し色",
  };
  customColorLabel.textContent = slotLabels[state.activeColorSlot];
  colorSlots.querySelectorAll<HTMLButtonElement>(".color-slot").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.slot === state.activeColorSlot);
  });
  const primaryDot = colorSlots.querySelector<HTMLSpanElement>('[data-dot="primary"]');
  const secondaryDot = colorSlots.querySelector<HTMLSpanElement>('[data-dot="secondary"]');
  const tertiaryDot = colorSlots.querySelector<HTMLSpanElement>('[data-dot="tertiary"]');
  if (primaryDot) primaryDot.style.background = palette.primaryColor;
  if (secondaryDot) secondaryDot.style.background = palette.secondaryColor;
  if (tertiaryDot) tertiaryDot.style.background = palette.tertiaryColor;

  const activeHex = getSlotHex(palette);
  if (/^#[0-9a-fA-F]{6}$/.test(activeHex)) {
    customColorInput.value = activeHex.toLowerCase();
  }
  resetColorBtn.textContent = state.extractedColors ? "画像の色に戻す" : "初期の色に戻す";
  renderColorSwatches();
  const normalizedActive = activeHex.toLowerCase();
  colorSwatches.querySelectorAll<HTMLButtonElement>(".swatch").forEach((btn) => {
    btn.classList.toggle("active", (btn.dataset.hex ?? "").toLowerCase() === normalizedActive);
  });
}

function renderCard() {
  const displayBipolar = averageBipolar(state.output);
  const displayRadar = averageRadar(state.output);
  const classification = reclassifyClient(displayBipolar, displayRadar);
  const group = classification.primary[0] as GroupCode;
  const palette = getActivePalette(group);

  syncColorControls(palette);

  state.currentSvg = renderCardSvg({
    output: state.output,
    palette,
    showOverlay: true,
    cropImage: state.cropImage,
    imageZoom: state.imageZoom,
    imageOffsetY: state.imageOffsetY,
    displayBipolar,
    displayRadar,
    baseBipolar: displayBipolar,
    baseRadar: displayRadar,
    classification,
    standeeDataUrl: state.standeeDataUrl,
    standeeMeta: state.standeeMeta,
  });

  cardPreview.innerHTML = state.currentSvg;
}

function getRelativePath(file: File): string {
  const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
  const raw = rel && rel.length > 0 ? rel : file.name;
  return raw.replace(/\\/g, "/").replace(/^\/+/, "");
}

function findMainImageFile(
  files: File[],
  mainImagePath: string | undefined,
  singerName: string,
): File | undefined {
  if (files.length === 0) return undefined;
  const isImage = (p: string) => /\.(png|jpe?g|webp|bmp)$/i.test(p);

  if (mainImagePath) {
    const targetLower = mainImagePath.replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase();
    const exact = files.find((f) => getRelativePath(f).toLowerCase() === targetLower);
    if (exact) return exact;
    const baseName = targetLower.split("/").pop();
    if (baseName) {
      const byName = files.find((f) => f.name.toLowerCase() === baseName);
      if (byName) return byName;
    }
  }

  const imgFiles = files
    .map((file) => {
      const rel = getRelativePath(file);
      return { file, rel, depth: rel.split("/").length };
    })
    .filter((x) => isImage(x.rel));
  if (imgFiles.length === 0) return undefined;

  const minDepth = Math.min(...imgFiles.map((x) => x.depth));
  const topImgs = imgFiles.filter((x) => x.depth === minDepth);
  topImgs.sort((a, b) => {
    const aScore =
      (a.file.name.includes(singerName) ? 2 : 0) +
      (!a.file.name.includes("透過") ? 1 : 0);
    const bScore =
      (b.file.name.includes(singerName) ? 2 : 0) +
      (!b.file.name.includes("透過") ? 1 : 0);
    if (aScore !== bScore) return bScore - aScore;
    return a.rel.localeCompare(b.rel);
  });
  return topImgs[0].file;
}

/**
 * 透過余白の多い立ち絵・サムネイルからキャラ本体領域だけを自動トリミングして大きく表示する。
 */
function trimTransparentImage(
  img: HTMLImageElement,
  fallbackDataUrl: string,
): { dataUrl: string; width: number; height: number; trimmed: boolean } {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (w < 4 || h < 4) {
    return { dataUrl: fallbackDataUrl, width: w, height: h, trimmed: false };
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return { dataUrl: fallbackDataUrl, width: w, height: h, trimmed: false };
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, w, h);

    const alphaThreshold = 16;
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    let hasTransparent = false;
    const step = w * h > 600_000 ? 2 : 1;

    for (let y = 0; y < h; y += step) {
      const rowOffset = y * w * 4;
      for (let x = 0; x < w; x += step) {
        const a = data[rowOffset + x * 4 + 3];
        if (a <= alphaThreshold) {
          hasTransparent = true;
        } else {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (!hasTransparent || maxX <= minX || maxY <= minY) {
      return { dataUrl: fallbackDataUrl, width: w, height: h, trimmed: false };
    }

    const padX = Math.round((maxX - minX) * 0.02);
    const padY = Math.round((maxY - minY) * 0.02);
    const sx = Math.max(0, minX - padX);
    const sy = Math.max(0, minY - padY);
    const sw = Math.min(w - sx, maxX - minX + 1 + padX * 2);
    const sh = Math.min(h - sy, maxY - minY + 1 + padY * 2);

    if (sw * sh >= w * h * 0.95) {
      return { dataUrl: fallbackDataUrl, width: w, height: h, trimmed: false };
    }

    const outCanvas = document.createElement("canvas");
    outCanvas.width = sw;
    outCanvas.height = sh;
    const outCtx = outCanvas.getContext("2d");
    if (!outCtx) return { dataUrl: fallbackDataUrl, width: w, height: h, trimmed: false };
    outCtx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    return {
      dataUrl: outCanvas.toDataURL("image/png"),
      width: sw,
      height: sh,
      trimmed: true,
    };
  } catch {
    return { dataUrl: fallbackDataUrl, width: w, height: h, trimmed: false };
  }
}

function applyImageFile(file: File, isCustom: boolean) {
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = typeof reader.result === "string" ? reader.result : undefined;
    if (!dataUrl) return;
    const img = new Image();
    img.onload = async () => {
      const trimmed = trimTransparentImage(img, dataUrl);
      state.standeeDataUrl = trimmed.dataUrl;
      state.standeeMeta = { width: trimmed.width, height: trimmed.height };
      state.extractedColors = await extractColorsFromImageAsync(img);
      if (isCustom) {
        // 立ち絵を差し替えた時は新しい画像の配色に自動で合わせる
        clearCustomColors();
      }
      state.isCustomImage = isCustom;
      renderCard();
      imageNote.textContent = `表示中の画像: ${file.name}${trimmed.trimmed ? "（余白を自動トリミング）" : ""}`;
      const label = isCustom
        ? "立ち絵・アイコンを差し替えました"
        : `音源内の画像（${file.name}）を自動で読み込みました`;
      setStatus(label, "ok");
    };
    img.src = dataUrl;
  };
  reader.readAsDataURL(file);
}

function startAnalysis(files: File[], sourceLabel: string) {
  if (files.length === 0) return;
  state.lastFolderFiles = files;
  state.isCustomImage = false;
  state.standeeDataUrl = undefined;
  state.standeeMeta = undefined;
  state.extractedColors = null;
  clearCustomColors();
  state.busy = true;
  imageNote.textContent = "音源内の画像を探しています…";
  setStatus(`${sourceLabel}: ${files.length} 件のファイルをスキャン中…`, "busy");
  worker.postMessage({
    type: "analyze",
    files,
    wavSampleLimitPerEmotion: 6,
  });
}

async function handleFolderFiles(fileList: FileList | null) {
  if (!fileList || fileList.length === 0) return;
  const files = Array.from(fileList);
  const hasVoiceAssets = files.some((f) => {
    const lower = f.name.toLowerCase();
    return lower.endsWith(".wav") || lower === "oto.ini";
  });
  if (!hasVoiceAssets) {
    const uarFiles = files.filter((f) => /\.uar$/i.test(f.name));
    if (uarFiles.length >= 1) {
      await handleZipFile(uarFiles[0]);
      return;
    }
  }
  startAnalysis(files, "フォルダ読込");
}

function handleZipFile(file: File | undefined) {
  if (!file) return;
  const kind = /\.uar$/i.test(file.name) ? "UAR" : "ZIP";
  state.lastFolderFiles = [];
  state.isCustomImage = false;
  state.standeeDataUrl = undefined;
  state.standeeMeta = undefined;
  state.extractedColors = null;
  clearCustomColors();
  state.busy = true;
  imageNote.textContent = "音源内の画像を探しています…";
  setStatus(`${kind} を解析中: ${file.name}…`, "busy");
  worker.postMessage({
    type: "analyzeZip",
    zipFile: file,
    wavSampleLimitPerEmotion: 6,
  });
}

worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
  const msg = event.data;
  if (msg.type === "progress") {
    const suffix =
      msg.current != null && msg.total != null
        ? ` (${msg.current} / ${msg.total})`
        : "";
    setStatus(`${msg.stage}${suffix}`, "busy");
  } else if (msg.type === "result") {
    state.busy = false;
    state.hasLoadedSource = true;
    state.output = msg.output;
    if (msg.imageFiles) {
      state.lastFolderFiles = msg.imageFiles;
    }
    renderSummary();
    renderDiagnostics();
    renderCard();

    if (!state.isCustomImage) {
      const mainImg = findMainImageFile(
        state.lastFolderFiles,
        msg.output.mainImagePath,
        msg.output.singerName,
      );
      if (mainImg) {
        applyImageFile(mainImg, false);
      } else {
        imageNote.textContent = "音源内に画像が見つかりませんでした。ここから立ち絵やアイコンを追加できます。";
      }
    }

    const sec = (msg.elapsedMs / 1000).toFixed(1);
    setStatus(
      `カード完成！（${sec}秒） — ${msg.output.singerName} / 音源・表情 ${msg.output.emotions.length} 種。右側から画像や色を差し替えて PNG で保存できます。`,
      "ok",
    );
  } else if (msg.type === "error") {
    state.busy = false;
    setStatus(`解析エラー: ${msg.message}`, "error");
  }
};

folderInput.addEventListener("change", () => {
  void handleFolderFiles(folderInput.files);
  folderInput.value = "";
});

zipInput.addEventListener("change", () => {
  void handleZipFile(zipInput.files?.[0]);
  zipInput.value = "";
});

// ZIP ドラッグ＆ドロップ
dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropZone.classList.add("drag-over");
});

dropZone.addEventListener("dragleave", () => {
  dropZone.classList.remove("drag-over");
});

dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("drag-over");
  const dropped = e.dataTransfer?.files;
  if (!dropped || dropped.length === 0) return;
  if (dropped.length === 1 && /\.(zip|uar)$/i.test(dropped[0].name)) {
    void handleZipFile(dropped[0]);
    return;
  }
  startAnalysis(Array.from(dropped), "ドロップ読込");
});

imageInput.addEventListener("change", () => {
  const file = imageInput.files?.[0];
  if (!file) return;
  applyImageFile(file, true);
  imageInput.value = "";
});

cropImageToggle.addEventListener("change", () => {
  state.cropImage = cropImageToggle.checked;
  renderCard();
});

imageZoomSlider.addEventListener("input", () => {
  const val = parseFloat(imageZoomSlider.value);
  if (Number.isNaN(val)) return;
  state.imageZoom = val;
  const code = document.querySelector<HTMLElement>("#val-imageZoom");
  if (code) code.textContent = `${val.toFixed(2)}x`;
  renderCard();
});

imageOffsetYSlider.addEventListener("input", () => {
  const val = parseFloat(imageOffsetYSlider.value);
  if (Number.isNaN(val)) return;
  state.imageOffsetY = val;
  const code = document.querySelector<HTMLElement>("#val-imageOffsetY");
  if (code) code.textContent = `${Math.round(val * 100)}%`;
  renderCard();
});

function setTheme(theme: CardTheme) {
  state.theme = theme;
  themeLightBtn.classList.toggle("active", theme === "light");
  themeDarkBtn.classList.toggle("active", theme === "dark");
  renderCard();
}

themeLightBtn.addEventListener("click", () => setTheme("light"));
themeDarkBtn.addEventListener("click", () => setTheme("dark"));

colorSlots.addEventListener("click", (e) => {
  const target = e.target;
  if (!(target instanceof Element)) return;
  const btn = target.closest<HTMLButtonElement>(".color-slot");
  const slot = btn?.dataset.slot;
  if (slot === "primary" || slot === "secondary" || slot === "tertiary") {
    state.activeColorSlot = slot;
    renderCard();
  }
});

customColorInput.addEventListener("input", () => {
  setActiveSlotColor(customColorInput.value);
  renderCard();
});

colorSwatches.addEventListener("click", (e) => {
  const target = e.target;
  if (!(target instanceof HTMLButtonElement)) return;
  const hex = target.dataset.hex;
  if (!hex) return;
  setActiveSlotColor(hex);
  renderCard();
});

harmonizeColorBtn.addEventListener("click", () => {
  const displayBipolar = averageBipolar(state.output);
  const displayRadar = averageRadar(state.output);
  const classification = reclassifyClient(displayBipolar, displayRadar);
  const group = classification.primary[0] as GroupCode;
  const currentPrimary = getActivePalette(group).primaryColor;
  const harmonized = deriveHarmoniousColors(currentPrimary);
  state.customPrimaryColor = harmonized.primary;
  state.customSecondaryColor = harmonized.secondary;
  state.customTertiaryColor = harmonized.tertiary;
  renderCard();
  setStatus("メイン色をもとに、サブ・差し色を合わせました。", "ok");
});

resetColorBtn.addEventListener("click", () => {
  clearCustomColors();
  renderCard();
  setStatus(
    state.extractedColors
      ? "画像から抽出した元の3色に戻しました。"
      : "声質タイプに合わせた初期の色に戻しました。",
    "ok",
  );
});

anomalyFilter.addEventListener("change", () => {
  state.anomalyFilter = anomalyFilter.value;
  renderDiagnostics();
});

exportPngBtn.addEventListener("click", async () => {
  if (!state.currentSvg) return;
  const safeName = (state.output.singerName || "otoinica")
    .replace(/[\\/:*?"<>|]/g, "_")
    .trim();
  try {
    await exportSvgToPngDownload(state.currentSvg, `${safeName}_card.png`);
    setStatus(`PNG を保存しました: ${safeName}_card.png`, "ok");
  } catch (err) {
    setStatus(
      `PNG 保存に失敗しました: ${err instanceof Error ? err.message : String(err)}`,
      "error",
    );
  }
});

copyPngBtn.addEventListener("click", async () => {
  if (!state.currentSvg) return;
  copyPngBtn.disabled = true;
  try {
    await copySvgAsPngToClipboard(state.currentSvg);
    setStatus(
      "画像をクリップボードにコピーしました。XやDiscordに Ctrl+V でそのまま貼り付けできます。",
      "ok",
    );
  } catch (err) {
    setStatus(
      `画像コピーに失敗しました: ${err instanceof Error ? err.message : String(err)}`,
      "error",
    );
  } finally {
    copyPngBtn.disabled = false;
  }
});

async function executePostToX() {
  if (!state.currentSvg) return;
  const singerName = (state.output.singerName || "UTAU音源").trim();
  const postText = `「${singerName}」の声質プロファイルを作成しました！\n#UTAU #オトイニカ`;
  const intentUrl = `https://x.com/intent/post?text=${encodeURIComponent(postText)}`;

  postXBtn.disabled = true;
  confirmPostXBtn.disabled = true;
  // ユーザージェスチャーを維持するため、画像コピーと投稿画面の起動を同期で開始する
  const copyPromise = copySvgAsPngToClipboard(state.currentSvg);
  window.open(intentUrl, "_blank", "noopener,noreferrer");

  try {
    await copyPromise;
    setStatus(
      "画像をコピーしてXの投稿画面を開きました。Ctrl+V（MacはCmd+V）で画像を貼り付けて投稿してください。",
      "ok",
    );
  } catch (err) {
    setStatus(
      `Xの投稿画面を開きました（画像の自動コピーに失敗: ${err instanceof Error ? err.message : String(err)}）。必要に応じてPNGを保存して添付してください。`,
      "error",
    );
  } finally {
    postXBtn.disabled = false;
    confirmPostXBtn.disabled = false;
  }
}

postXBtn.addEventListener("click", () => {
  if (!state.currentSvg) return;
  if (typeof postXDialog.showModal === "function") {
    postXDialog.showModal();
  } else {
    void executePostToX();
  }
});

cancelPostXBtn.addEventListener("click", () => {
  postXDialog.close();
});

confirmPostXBtn.addEventListener("click", () => {
  postXDialog.close();
  void executePostToX();
});

postXDialog.addEventListener("click", (e) => {
  if (e.target === postXDialog) {
    postXDialog.close();
  }
});

// 初期描画
renderSummary();
renderDiagnostics();
renderCard();
