import type {
  AnalysisOutput,
  BipolarBars,
  ClassificationResult,
  EmotionSummary,
  ExtractedPalette,
  RadarMetrics,
} from "./types";

export const OTOINICA_VERSION = "v1.1.0";

export interface StandeeMeta {
  width: number;
  height: number;
}

export interface CardRenderOptions {
  output: AnalysisOutput;
  palette: ExtractedPalette;
  selectedEmotionName?: string;
  showOverlay: boolean;
  cropImage?: boolean;
  imageZoom?: number;
  imageOffsetY?: number;
  displayBipolar: BipolarBars;
  displayRadar: RadarMetrics;
  baseBipolar: BipolarBars;
  baseRadar: RadarMetrics;
  classification: ClassificationResult;
  standeeDataUrl?: string;
  standeeMeta?: StandeeMeta;
  memoText?: string;
}

const GROUP_LABELS: Record<string, string> = {
  L: "ライト",
  G: "ブライト",
  F: "ディープ",
  B: "バランス",
  M: "リッチ",
};

const STYLE_LABELS: Record<string, string> = {
  "1": "クリア",
  "2": "パワフル",
  "3": "エアリー",
  "4": "個性派",
};

export function describeTypeCode(code: string): string {
  const g = code.charAt(0);
  const s = code.charAt(1);
  const gLabel = GROUP_LABELS[g];
  const sLabel = STYLE_LABELS[s];
  if (gLabel && sLabel) return `${gLabel}・${sLabel}`;
  return code;
}

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

// 重ね描き時に各表情を見分けやすくする調和パレット
const OVERLAY_COLORS = [
  "#0ea5e9",
  "#f43f5e",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
];

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function truncateLabel(text: string, maxChars: number): string {
  const chars = Array.from(text);
  if (chars.length <= maxChars) return text;
  return `${chars.slice(0, maxChars - 1).join("")}…`;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function midiToNoteName(midi: number): string {
  if (!Number.isFinite(midi) || midi <= 0) return "-";
  const rounded = Math.round(midi);
  const noteIdx = ((rounded % 12) + 12) % 12;
  const octave = Math.floor(rounded / 12) - 1;
  return `${NOTE_NAMES[noteIdx]}${octave}`;
}

export function generateAutoMemo(
  bipolar: BipolarBars,
  radar: RadarMetrics,
  classification: ClassificationResult,
): string {
  const traits: string[] = [];
  if (bipolar.pitchBand >= 0.45) traits.push("軽やかで抜けの良い声質");
  else if (bipolar.pitchBand <= -0.3) traits.push("深みと厚みのあるリッチな声質");
  else traits.push("軽さと深みの扱いやすいバランス");

  if (bipolar.texture <= -0.25) traits.push("息成分多め（g/BRE調整と相性良）");
  else if (bipolar.texture >= 0.35) traits.push("しっかりした芯（力強いフレーズ向け）");

  if (bipolar.clarity >= 0.35) traits.push("澄んだクリアな音色");
  else if (bipolar.clarity <= -0.25) traits.push("ハスキーで味のある質感");

  if (radar.power >= 0.72) traits.push("ハリと芯のある声質");
  else if (radar.quirk >= 0.65) traits.push("個性が立ちやすい表現特化型");

  const typeLabel = describeTypeCode(classification.primary);
  return `${typeLabel}（${classification.primary}） / ${traits.slice(0, 2).join("・")}。`;
}

function buildRadarPolygonPoints(
  cx: number,
  cy: number,
  radius: number,
  values: number[],
): string {
  return values
    .map((v, idx) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / values.length;
      const r = radius * clamp(v, 0.04, 1.0);
      return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
    })
    .join(" ");
}

function radarToArray(r: RadarMetrics): number[] {
  return [r.power, r.highRangeFit, r.expressionSpan, r.lowRangeFit, r.quirk];
}

function findOverallRange(emotions: EmotionSummary[]): {
  minMidi: number;
  maxMidi: number;
} {
  if (emotions.length === 0) return { minMidi: 55, maxMidi: 74 };
  let minMidi = Infinity;
  let maxMidi = -Infinity;
  for (const e of emotions) {
    if (e.minMidi < minMidi) minMidi = e.minMidi;
    if (e.maxMidi > maxMidi) maxMidi = e.maxMidi;
  }
  return {
    minMidi: Number.isFinite(minMidi) ? minMidi : 55,
    maxMidi: Number.isFinite(maxMidi) ? maxMidi : 74,
  };
}

/**
 * 収録音域と声質指標（安定・澄み・響き・収録中心）から、
 * 実用目安レンジの上下拡張幅を非対称に推定する。
 */
export function estimateGuideRange(
  rangeMin: number,
  rangeMax: number,
  bipolar: BipolarBars,
  radar: RadarMetrics,
): {
  isMonoPitch: boolean;
  rangeCenter: number;
  padDown: number;
  padUp: number;
  guideMin: number;
  guideMax: number;
} {
  const rangeSpan = Math.max(0, rangeMax - rangeMin);
  const isMonoPitch = rangeSpan < 4;
  const rangeCenter = (rangeMin + rangeMax) / 2;

  const basePad = isMonoPitch ? 4 : 2;
  const minPad = isMonoPitch ? 3 : 1;
  const maxPad = isMonoPitch ? 9 : 6;

  // 安定度（lowRangeFit）と澄み（highRangeFit）が高いほどピッチシフト時の破綻が少ない
  const stability = (radar.lowRangeFit + radar.highRangeFit) / 2;
  const stabBonus = (stability - 0.5) * 3.0;

  // 響きが軽やか・低め収録ほど上方向へ、重め・高め収録ほど下方向へ余力を寄せる
  const pitchBiasUp = clamp(bipolar.pitchBand, -0.5, 0.8) * 1.6;
  const pitchBiasDown = clamp(-bipolar.pitchBand, -0.5, 0.8) * 1.2;
  const lowRegisterBonus = rangeCenter < 58 ? 1.5 : rangeCenter < 62 ? 0.8 : 0;
  const highRegisterBonus = rangeCenter > 72 ? 1.5 : rangeCenter > 68 ? 0.8 : 0;

  const padUp = Math.round(clamp(basePad + stabBonus + pitchBiasUp + lowRegisterBonus, minPad, maxPad));
  const padDown = Math.round(clamp(basePad + stabBonus + pitchBiasDown + highRegisterBonus, minPad, maxPad));

  return {
    isMonoPitch,
    rangeCenter,
    padDown,
    padUp,
    guideMin: (isMonoPitch ? rangeCenter : rangeMin) - padDown,
    guideMax: (isMonoPitch ? rangeCenter : rangeMax) + padUp,
  };
}

function getEmotionColor(idx: number, isActive: boolean, accentColor: string): string {
  if (isActive) return accentColor;
  const candidate = OVERLAY_COLORS[idx % OVERLAY_COLORS.length];
  if (candidate.toLowerCase() === accentColor.toLowerCase()) {
    return OVERLAY_COLORS[(idx + 1) % OVERLAY_COLORS.length];
  }
  return candidate;
}

function findCommonPrefix(names: string[]): string {
  if (names.length < 2) return "";
  let prefix = names[0];
  for (let i = 1; i < names.length; i++) {
    const target = names[i];
    let j = 0;
    while (j < prefix.length && j < target.length && prefix[j] === target[j]) {
      j += 1;
    }
    prefix = prefix.slice(0, j);
    if (!prefix) break;
  }
  return prefix;
}

/**
 * 複数表情の音源名部分・共通接頭辞・バージョン表記を凡例用にスッキリ削る。
 */
function shortenEmotionNameForLegend(
  name: string,
  singerName: string,
  commonPrefix: string,
): string {
  let s = name.trim();
  const baseCharName = singerName
    .split(/[\s\-_（(]|CVVC|VCV|CV/i)[0]
    ?.trim();

  const prefixes = [singerName, commonPrefix, baseCharName].filter(
    (p): p is string => Boolean(p && p.length >= 2),
  );
  // 長い接頭辞から優先して剥がす
  prefixes.sort((a, b) => b.length - a.length);
  for (const p of prefixes) {
    if (s.startsWith(p) && s.length > p.length) {
      const rest = s.slice(p.length).replace(/^[\s\-_・]+/, "");
      if (rest.length > 0) {
        s = rest;
        break;
      }
    }
  }

  s = s.replace(/[\s\-_]*ver\.?\s*\d+(\.\d+)?$/i, "").trim();
  s = s.replace(/^[\s\-_・]+|[\s\-_・]+$/g, "");
  return truncateLabel(s || name, 12);
}

export function renderCardSvg(opts: CardRenderOptions): string {
  const {
    output,
    palette,
    selectedEmotionName,
    showOverlay,
    cropImage = true,
    imageZoom = 1.0,
    imageOffsetY = 0.08,
    displayBipolar,
    displayRadar,
    baseBipolar,
    baseRadar,
    classification,
    standeeDataUrl,
    standeeMeta,
  } = opts;

  const W = 1200;
  const H = 675;
  const overallRange = findOverallRange(output.emotions);
  const activeEmo = output.emotions.find((e) => e.name === selectedEmotionName);
  const rangeMin = activeEmo ? activeEmo.minMidi : overallRange.minMidi;
  const rangeMax = activeEmo ? activeEmo.maxMidi : overallRange.maxMidi;
  const { isMonoPitch, rangeCenter, padDown, padUp, guideMin, guideMax } = estimateGuideRange(
    rangeMin,
    rangeMax,
    displayBipolar,
    displayRadar,
  );
  const guidePadText = padDown === padUp ? `±${padUp}半音` : `-${padDown}/+${padUp}半音`;
  const rangeLabel = `${midiToNoteName(guideMin)} – ${midiToNoteName(guideMax)}`;
  const rangeSubLabel = isMonoPitch ? "RANGE · 単音階目安" : "RANGE · 実用目安";

  // 画像サイズとアスペクト比から「ミニアイコン（ヘッダー左）」か「ポートレート枠（大きく表示）」かを自動判定
  // OpenUtau の正方形・やや横長の高解像度サムネイルもポートレート枠へ昇格させる
  const hasImage = Boolean(standeeDataUrl);
  const imgW = standeeMeta?.width ?? 1;
  const imgH = standeeMeta?.height ?? 1;
  const aspect = imgH > 0 ? imgW / imgH : 1;
  const isPortrait =
    hasImage && Math.max(imgW, imgH) >= 200 && aspect <= 1.25;
  const isHeaderIcon = hasImage && !isPortrait;

  // ヘッダー左のアイコン配置（UTAU 100×100等を縮小せず等倍で大きく表示）
  const iconH = 100;
  const iconW = isHeaderIcon
    ? aspect > 1.25
      ? Math.min(144, Math.round(iconH * aspect))
      : iconH
    : 0;
  const iconX = 56;
  const iconY = 33;
  const titleX = isHeaderIcon ? iconX + iconW + 20 : 64;
  const singerName = output.singerName || "Unnamed Singer";
  const nameLen = singerName.length;
  const nameFontSize =
    nameLen > 24 ? 26 : nameLen > 16 ? 32 : isHeaderIcon && iconW > 110 ? 38 : 42;

  const headerIconPreserve = cropImage ? "xMidYMid slice" : "xMidYMid meet";
  const headerIconSvg = isHeaderIcon
    ? `
          <defs>
            <clipPath id="headerIconClip">
              <rect x="${iconX}" y="${iconY}" width="${iconW}" height="${iconH}" rx="14" />
            </clipPath>
          </defs>
          <rect x="${iconX}" y="${iconY}" width="${iconW}" height="${iconH}" rx="14" fill="${palette.bgColor}" stroke="${palette.secondaryColor}" stroke-opacity="0.72" stroke-width="1.8" />
          <image href="${standeeDataUrl}" x="${iconX}" y="${iconY}" width="${iconW}" height="${iconH}" preserveAspectRatio="${headerIconPreserve}" clip-path="url(#headerIconClip)" />
        `
    : "";

  // 左カラムのレーダー座標（立ち絵がある場合は左に寄せて立ち絵枠を最大化する）
  // 凡例領域を広く確保できるよう、やや上寄りに配置する
  const rCx = isPortrait ? 196 : 308;
  const rCy = isPortrait ? 324 : 336;
  const rMax = isPortrait ? 98 : 130;
  const radarLabels = ["ハリ", "澄み", "鋭さ", "安定", "個性"];
  const gridLevels = [0.25, 0.5, 0.75, 1.0];

  const gridSvgs = gridLevels
    .map((lvl) => {
      const pts = buildRadarPolygonPoints(rCx, rCy, rMax, [lvl, lvl, lvl, lvl, lvl]);
      return `<polygon points="${pts}" fill="none" stroke="${palette.borderColor}" stroke-width="${lvl === 1 ? 1.5 : 1}" />`;
    })
    .join("");

  const axisSvgs = radarLabels
    .map((label, idx) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / radarLabels.length;
      const x2 = rCx + rMax * Math.cos(angle);
      const y2 = rCy + rMax * Math.sin(angle);
      const labelDist = isPortrait ? rMax + 24 : rMax + 28;
      const lx = rCx + labelDist * Math.cos(angle);
      const ly = rCy + (labelDist - 4) * Math.sin(angle) + 5;
      const anchor =
        Math.abs(Math.cos(angle)) < 0.25
          ? "middle"
          : Math.cos(angle) > 0
            ? "start"
            : "end";
      return `
        <line x1="${rCx}" y1="${rCy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${palette.borderColor}" stroke-width="1" />
        <text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}" fill="${palette.mutedInkColor}" font-size="${isPortrait ? 14.5 : 16}" font-weight="700">${label}</text>
      `;
    })
    .join("");

  // 全表情音源の重ね描きポリゴン & 凡例
  const multiEmotions = output.emotions.length >= 2;
  const overlayPolys: string[] = [];
  const legendItems: { label: string; color: string; bold: boolean }[] = [];

  if (showOverlay && multiEmotions) {
    const commonPrefix = findCommonPrefix(output.emotions.map((e) => e.name.trim()));
    output.emotions.forEach((emo, idx) => {
      const isSelected = Boolean(activeEmo && emo.name === activeEmo.name);
      const color = getEmotionColor(idx, isSelected, palette.accentColor);
      const poly = buildRadarPolygonPoints(
        rCx,
        rCy,
        rMax,
        radarToArray(isSelected ? displayRadar : emo.radar),
      );
      // 非選択の表情は背面に半透明で敷き、選択表情（または平均）を前面に出す
      if (!isSelected) {
        overlayPolys.push(
          `<polygon points="${poly}" fill="${color}" fill-opacity="0.13" stroke="${color}" stroke-width="1.8" stroke-opacity="0.78" />`,
        );
      }
      legendItems.push({
        label: shortenEmotionNameForLegend(emo.name, singerName, commonPrefix),
        color,
        bold: isSelected || !activeEmo,
      });
    });
  } else if (showOverlay) {
    const basePoly = buildRadarPolygonPoints(rCx, rCy, rMax, radarToArray(baseRadar));
    overlayPolys.push(
      `<polygon points="${basePoly}" fill="${palette.mutedInkColor}" fill-opacity="0.12" stroke="${palette.mutedInkColor}" stroke-width="1.6" stroke-dasharray="5 4" />`,
    );
  }

  const activePoly = buildRadarPolygonPoints(rCx, rCy, rMax, radarToArray(displayRadar));
  const activeStrokeWidth = activeEmo ? 2.8 : multiEmotions && showOverlay ? 2.4 : 2.6;
  const activeStrokeDash = !activeEmo && multiEmotions && showOverlay ? `stroke-dasharray="6 3"` : "";
  const activeFillOpacity = !activeEmo && multiEmotions && showOverlay ? 0.16 : 0.28;

  // 凡例描画（全角/半角幅を正確に見積もり、やや上寄りの広い領域へ最大10〜12件折り返し表示）
  const legendStartX = isPortrait ? 52 : 68;
  const legendMaxX = isPortrait ? 344 : 566;
  const legendRowHeight = 20;
  const maxLegendRows = isPortrait ? 4 : 3;
  const maxLegendItems = isPortrait ? 10 : 12;
  const estimateLegendItemWidth = (label: string): number => {
    let textW = 0;
    for (const ch of Array.from(label)) {
      textW += ch.charCodeAt(0) > 0x7f ? 13.0 : 7.8;
    }
    return Math.ceil(22 + textW);
  };
  let legX = legendStartX;
  let legY = isPortrait ? 474 : 504;
  let legRow = 0;
  const legendPlaced: string[] = [];
  const candidates = legendItems.slice(0, maxLegendItems);
  for (let i = 0; i < candidates.length; i++) {
    const item = candidates[i];
    const approxW = estimateLegendItemWidth(item.label);
    if (legX + approxW > legendMaxX && legX > legendStartX) {
      legRow += 1;
      if (legRow >= maxLegendRows) {
        break;
      }
      legX = legendStartX;
      legY += legendRowHeight;
    }
    if (legX + approxW > legendMaxX && legX === legendStartX) {
      // 1件だけで幅を超える場合は無理にはみ出させず短縮
      const shortLabel = truncateLabel(item.label, isPortrait ? 10 : 16);
      legendPlaced.push(`
        <g>
          <circle cx="${legX + 5}" cy="${legY - 4}" r="4.2" fill="${item.color}" />
          <text x="${legX + 13}" y="${legY}" fill="${item.bold ? palette.inkColor : palette.mutedInkColor}" font-size="12.5" font-weight="${item.bold ? 700 : 600}">${escapeXml(shortLabel)}</text>
        </g>
      `);
      legRow += 1;
      if (legRow >= maxLegendRows) {
        break;
      }
      legX = legendStartX;
      legY += legendRowHeight;
      continue;
    }
    legendPlaced.push(`
      <g>
        <circle cx="${legX + 5}" cy="${legY - 4}" r="4.2" fill="${item.color}" />
        <text x="${legX + 13}" y="${legY}" fill="${item.bold ? palette.inkColor : palette.mutedInkColor}" font-size="12.5" font-weight="${item.bold ? 700 : 600}">${escapeXml(item.label)}</text>
      </g>
    `);
    legX += approxW;
  }
  const hiddenCount = legendItems.length - legendPlaced.length;
  if (hiddenCount > 0 && legRow < maxLegendRows) {
    const moreText = `+${hiddenCount}`;
    const moreW = estimateLegendItemWidth(moreText) - 8;
    if (legX + moreW <= legendMaxX) {
      legendPlaced.push(
        `<text x="${legX + 2}" y="${legY}" fill="${palette.mutedInkColor}" font-size="12" font-weight="600">${moreText}</text>`,
      );
    }
  }
  const legendSvgs = legendPlaced.join("");

  // ポートレート枠（余白なしで大きく表示。ズームと上下位置で顔〜上半身を主役に切り抜ける）
  const portraitSvg = isPortrait
    ? (() => {
        const px = 358;
        const py = 158;
        const pw = 282;
        const ph = 414;
        const zoom = clamp(imageZoom, 1.0, 2.2);
        const offsetY = clamp(imageOffsetY, 0.0, 1.0);
        let drawX = px;
        let drawY = py;
        let drawW = pw;
        let drawH = ph;
        let preserve = "xMidYMid meet";

        if (cropImage && imgW > 0 && imgH > 0) {
          const baseScale = Math.max(pw / imgW, ph / imgH);
          const scale = baseScale * zoom;
          drawW = imgW * scale;
          drawH = imgH * scale;
          drawX = px + (pw - drawW) / 2;
          drawY = py + (ph - drawH) * offsetY;
          preserve = "none";
        }
        return `
          <defs>
            <clipPath id="portraitClip">
              <rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="16" />
            </clipPath>
          </defs>
          <rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="16" fill="${palette.bgColor}" stroke="${palette.secondaryColor}" stroke-opacity="0.58" stroke-width="1.6" />
          <g clip-path="url(#portraitClip)">
            <image href="${standeeDataUrl}" x="${drawX.toFixed(1)}" y="${drawY.toFixed(1)}" width="${drawW.toFixed(1)}" height="${drawH.toFixed(1)}" preserveAspectRatio="${preserve}" />
          </g>
          <rect x="${px + 20}" y="${py + ph - 3}" width="${pw - 40}" height="3" rx="1.5" fill="${palette.tertiaryColor}" />
        `;
      })()
    : "";

  // バイポーラバー 5軸
  const bipolarSpecs: {
    key: keyof BipolarBars;
    left: string;
    right: string;
    title: string;
  }[] = [
    { key: "pitchBand", left: "リッチ / 深み", right: "ライト / 軽やか", title: "声の響き" },
    { key: "texture", left: "エアリー / 息", right: "ソリッド / 芯", title: "息 / 芯" },
    { key: "clarity", left: "ハスキー / ざらつき", right: "クリア / 澄み", title: "クリア度" },
    { key: "brightness", left: "ダーク", right: "ブライト", title: "明暗" },
    { key: "attack", left: "なめらか", right: "はきはき / 鋭い", title: "アタック" },
  ];

  const barX = isPortrait ? 668 : 630;
  const barW = isPortrait ? 472 : 490;
  const barCenter = barX + barW / 2;
  const barStartY = 212;
  const barGap = 62;

  const bipolarSvgs = bipolarSpecs
    .map((spec, idx) => {
      const y = barStartY + idx * barGap;
      const val = clamp(displayBipolar[spec.key], -1, 1);
      const baseVal = clamp(baseBipolar[spec.key], -1, 1);
      const valX = barCenter + val * (barW / 2);
      const baseX = barCenter + baseVal * (barW / 2);
      const fillStart = Math.min(barCenter, valX);
      const fillWidth = Math.abs(valX - barCenter);
      const formattedVal = `${val >= 0 ? "+" : ""}${val.toFixed(2)}`;

      // 全表情オーバーレイ時は各表情の小さなドットマーカーも並べる
      const emoDots =
        showOverlay && multiEmotions
          ? output.emotions
              .map((emo, eIdx) => {
                if (activeEmo && emo.name === activeEmo.name) return "";
                const ev = clamp(emo.bipolar[spec.key], -1, 1);
                const ex = barCenter + ev * (barW / 2);
                const ec = getEmotionColor(eIdx, false, palette.accentColor);
                return `<circle cx="${ex.toFixed(1)}" cy="${y + 7}" r="4.5" fill="${ec}" fill-opacity="0.88" stroke="${palette.surfaceColor}" stroke-width="1.2" />`;
              })
              .join("")
          : showOverlay
            ? `<circle cx="${baseX.toFixed(1)}" cy="${y + 7}" r="5.5" fill="${palette.surfaceColor}" stroke="${palette.mutedInkColor}" stroke-width="2" />`
            : "";

      return `
        <g>
          <text x="${barX}" y="${y - 10}" fill="${palette.inkColor}" font-size="16" font-weight="700">${spec.title}</text>
          <text x="${barX + barW}" y="${y - 10}" text-anchor="end" fill="${palette.accentColor}" font-size="14.5" font-weight="700">${formattedVal}</text>
          <rect x="${barX}" y="${y}" width="${barW}" height="12" rx="6" fill="${palette.bgColor}" stroke="${palette.borderColor}" stroke-width="1" />
          <rect x="${fillStart.toFixed(1)}" y="${y + 1}" width="${Math.max(0, fillWidth).toFixed(1)}" height="10" rx="5" fill="${palette.accentColor}" fill-opacity="0.86" />
          <line x1="${barCenter}" y1="${y - 4}" x2="${barCenter}" y2="${y + 16}" stroke="${palette.mutedInkColor}" stroke-width="1.5" stroke-opacity="0.7" />
          ${emoDots}
          <circle cx="${valX.toFixed(1)}" cy="${y + 6}" r="7.5" fill="${palette.accentColor}" stroke="${palette.surfaceColor}" stroke-width="2.2" />
          <text x="${barX}" y="${y + 27}" fill="${palette.mutedInkColor}" font-size="13">${spec.left}</text>
          <text x="${barX + barW}" y="${y + 27}" text-anchor="end" fill="${palette.mutedInkColor}" font-size="13">${spec.right}</text>
        </g>
      `;
    })
    .join("");

  // 音域レンジバー (複数音源の横並び比較のため下端は C2=36 固定、上限は C6=84 / はみ出し時 C7=96)
  const rngY = 532;
  const rngMinMidi = 36;
  const rngMaxMidi = guideMax > 84 ? 96 : 84;
  const toRngX = (m: number) =>
    barX + ((clamp(m, rngMinMidi, rngMaxMidi) - rngMinMidi) / (rngMaxMidi - rngMinMidi)) * barW;
  const rngStartX = toRngX(rangeMin);
  const rngEndX = toRngX(rangeMax);
  const guideStartX = toRngX(guideMin);
  const guideEndX = toRngX(guideMax);
  const coreWidth = Math.max(isMonoPitch ? 20 : 12, rngEndX - rngStartX);
  const coreX =
    rngEndX - rngStartX < coreWidth
      ? clamp((rngStartX + rngEndX) / 2 - coreWidth / 2, barX, barX + barW - coreWidth)
      : rngStartX;
  const monoCenterX = toRngX(rangeCenter);
  const coreBarSvg = isMonoPitch
    ? `<line x1="${monoCenterX.toFixed(1)}" y1="${rngY - 2}" x2="${monoCenterX.toFixed(1)}" y2="${rngY + 20}" stroke="${palette.secondaryAccentColor}" stroke-width="2.5" stroke-linecap="round" />
    <circle cx="${monoCenterX.toFixed(1)}" cy="${rngY + 9}" r="5.5" fill="${palette.secondaryAccentColor}" stroke="${palette.surfaceColor}" stroke-width="1.8" />`
    : `<rect x="${coreX.toFixed(1)}" y="${rngY + 2}" width="${coreWidth.toFixed(1)}" height="14" rx="7" fill="${palette.secondaryAccentColor}" fill-opacity="0.92" />`;
  const guideSvg = `<rect x="${guideStartX.toFixed(1)}" y="${rngY + 2}" width="${Math.max(24, guideEndX - guideStartX).toFixed(1)}" height="14" rx="7" fill="${palette.secondaryAccentColor}" fill-opacity="0.2" stroke="${palette.secondaryAccentColor}" stroke-opacity="0.68" stroke-width="1.2" stroke-dasharray="4 3" />`;
  const ticks: { midi: number; label: string }[] = [];
  for (let m = rngMinMidi; m <= rngMaxMidi; m += 12) {
    ticks.push({ midi: m, label: midiToNoteName(m) });
  }
  const tickSvgs = ticks
    .map((t) => {
      const tx = toRngX(t.midi);
      return `
        <line x1="${tx.toFixed(1)}" y1="${rngY - 2}" x2="${tx.toFixed(1)}" y2="${rngY + 20}" stroke="${palette.borderColor}" stroke-width="1" />
        <text x="${tx.toFixed(1)}" y="${rngY + 40}" text-anchor="middle" fill="${palette.mutedInkColor}" font-size="14" font-weight="600">${t.label}</text>
      `;
    })
    .join("");

  const s = output.summary;
  const summaryLine = s
    ? `WAV ${s.totalWavCount} 件 · DSP抜粋 ${s.sampledWavCount} 件 · .frq ${s.totalFrqCount} 件 · oto ${s.totalOtoEntries} 件`
    : "静的・抜粋解析による参考値";
  const memo = opts.memoText ?? generateAutoMemo(displayBipolar, displayRadar, classification);

  const emoBadge = activeEmo
    ? `表情: ${escapeXml(activeEmo.name)}`
    : "";

  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="font-family: 'Segoe UI', 'Hiragino Sans', 'Yu Gothic UI', sans-serif;">
  <defs>
    <clipPath id="brandBarClip">
      <rect x="24" y="24" width="12" height="${H - 48}" rx="6" />
    </clipPath>
  </defs>

  <!-- ベース（70%） -->
  <rect width="${W}" height="${H}" fill="${palette.bgColor}" />
  <rect x="24" y="24" width="${W - 48}" height="${H - 48}" rx="24" fill="${palette.surfaceColor}" stroke="${palette.borderColor}" stroke-width="1.5" />

  <!-- 左端カラーバー: 1位（メイン）/ 2位（サブ）/ 3位（差し色）の比率配分 -->
  <g clip-path="url(#brandBarClip)">
    <rect x="24" y="24" width="12" height="440" fill="${palette.primaryColor}" />
    <rect x="24" y="464" width="12" height="147" fill="${palette.secondaryColor}" />
    <rect x="24" y="611" width="12" height="40" fill="${palette.tertiaryColor}" />
  </g>

  <!-- ヘッダー -->
  <g>
    ${headerIconSvg}
    <text x="${titleX}" y="${emoBadge ? 84 : 94}" fill="${palette.inkColor}" font-size="${nameFontSize}" font-weight="800" letter-spacing="-0.02em">${escapeXml(singerName)}</text>
    ${emoBadge ? `<text x="${titleX}" y="112" fill="${palette.mutedInkColor}" font-size="13.5" font-weight="600">${emoBadge}</text>` : ""}

    <!-- Primary / Secondary バッジ（1位: メイン） -->
    <rect x="708" y="52" width="236" height="62" rx="14" fill="${palette.accentColor}" fill-opacity="0.14" stroke="${palette.accentColor}" stroke-width="1.5" />
    <text x="726" y="74" fill="${palette.mutedInkColor}" font-size="12.5" font-weight="700">${escapeXml(classification.primary)} / ${escapeXml(classification.secondary)} · CONF ${Math.round(classification.confidence * 100)}%</text>
    <text x="726" y="102" fill="${palette.accentColor}" font-size="21.5" font-weight="800">${escapeXml(describeTypeCode(classification.primary))}</text>

    <!-- 推奨音域バッジ（2位: サブ） -->
    <rect x="958" y="52" width="166" height="62" rx="14" fill="${palette.secondaryAccentColor}" fill-opacity="0.12" stroke="${palette.secondaryAccentColor}" stroke-opacity="0.65" stroke-width="1.4" />
    <text x="974" y="75" fill="${palette.mutedInkColor}" font-size="12" font-weight="700">${escapeXml(rangeSubLabel)}</text>
    <text x="974" y="102" fill="${palette.inkColor}" font-size="22" font-weight="800">${escapeXml(rangeLabel)}</text>

    <!-- 抽出カラーチップ 3個（1位 / 2位 / 3位） -->
    <circle cx="1142" cy="64" r="9" fill="${palette.primaryColor}" stroke="${palette.borderColor}" stroke-width="1"><title>1位 メインカラー: ${palette.primaryColor}</title></circle>
    <circle cx="1142" cy="84" r="9" fill="${palette.secondaryColor}" stroke="${palette.borderColor}" stroke-width="1"><title>2位 サブカラー: ${palette.secondaryColor}</title></circle>
    <circle cx="1142" cy="104" r="9" fill="${palette.tertiaryColor}" stroke="${palette.borderColor}" stroke-width="1"><title>3位 差し色: ${palette.tertiaryColor}</title></circle>

    <!-- ヘッダー下仕切り線（2位: サブ） -->
    <rect x="60" y="141" width="1088" height="2" rx="1" fill="${palette.secondaryAccentColor}" fill-opacity="0.45" />
  </g>

  <!-- 左カラム: 5軸レーダー（1位: メイン）+ 縦長/高解像度サムネイルがある場合ポートレート枠 -->
  <g>
    <rect x="64" y="160" width="4" height="18" rx="2" fill="${palette.primaryColor}" />
    <text x="76" y="176" fill="${palette.inkColor}" font-size="18" font-weight="700">キャラクター特性</text>
    ${gridSvgs}
    ${axisSvgs}
    ${overlayPolys.join("")}
    <polygon points="${activePoly}" fill="${palette.accentColor}" fill-opacity="${activeFillOpacity}" stroke="${palette.accentColor}" stroke-width="${activeStrokeWidth}" ${activeStrokeDash} />
    ${legendSvgs}
    ${portraitSvg}
  </g>

  <!-- 右カラム: バイポーラバー 4本（1位: メイン）+ 音域レンジ（2位: サブ） -->
  <g>
    <rect x="${barX}" y="160" width="4" height="18" rx="2" fill="${palette.primaryColor}" />
    <text x="${barX + 12}" y="176" fill="${palette.inkColor}" font-size="18" font-weight="700">声質プロファイル</text>
    ${bipolarSvgs}

    <rect x="${barX}" y="${rngY - 28}" width="4" height="16" rx="2" fill="${palette.secondaryAccentColor}" />
    <text x="${barX + 12}" y="${rngY - 14}" fill="${palette.inkColor}" font-size="17" font-weight="700">音域レンジ <tspan font-size="12.5" font-weight="600" fill="${palette.mutedInkColor}">破線: 実用目安 (${guidePadText})</tspan></text>
    <rect x="${barX}" y="${rngY}" width="${barW}" height="18" rx="9" fill="${palette.bgColor}" stroke="${palette.borderColor}" stroke-width="1" />
    ${guideSvg}
    ${coreBarSvg}
    ${tickSvgs}
  </g>

  <!-- フッター -->
  <g>
    <line x1="60" y1="586" x2="1148" y2="586" stroke="${palette.borderColor}" stroke-width="1" />
    <text x="64" y="616" fill="${palette.inkColor}" font-size="15.5" font-weight="600">${escapeXml(memo)}</text>
    <text x="64" y="639" fill="${palette.mutedInkColor}" font-size="13">${escapeXml(summaryLine)}</text>
    <circle cx="998" cy="622" r="3.5" fill="${palette.tertiaryColor}" />
    <text x="1146" y="627" text-anchor="end" fill="${palette.mutedInkColor}" font-size="13.5" font-weight="800" letter-spacing="0.06em">OTOINICA ${OTOINICA_VERSION}</text>
  </g>
</svg>`.trim();
}

export async function svgToPngBlob(svgString: string): Promise<Blob> {
  const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = "sync";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("SVGの画像変換に失敗しました"));
      img.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 675;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D コンテキストを取得できませんでした");
    ctx.drawImage(img, 0, 0, 1200, 675);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((pngBlob) => {
        if (!pngBlob) {
          reject(new Error("PNGデータの生成に失敗しました"));
          return;
        }
        resolve(pngBlob);
      }, "image/png");
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function exportSvgToPngDownload(
  svgString: string,
  filename: string,
): Promise<void> {
  const pngBlob = await svgToPngBlob(svgString);
  const pngUrl = URL.createObjectURL(pngBlob);
  try {
    const link = document.createElement("a");
    link.href = pngUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    URL.revokeObjectURL(pngUrl);
  }
}

export async function copySvgAsPngToClipboard(
  svgString: string,
): Promise<void> {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    throw new Error(
      "この環境では画像のクリップボードコピーに対応していません（https:// または localhost で開いてください）",
    );
  }
  const pngPromise = svgToPngBlob(svgString);
  await navigator.clipboard.write([
    new ClipboardItem({ "image/png": pngPromise }),
  ]);
}
