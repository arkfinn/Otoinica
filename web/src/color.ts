import initWasm, { extract_theme_palette } from "../pkg/analyzer_wasm";
import type { CardTheme, ExtractedPalette, GroupCode } from "./types";

declare global {
  // スタンドアロン単一HTMLビルド時にインライン注入されるWasmバイナリ
  // eslint-disable-next-line no-var
  var __OTOINICA_WASM_BASE64__: string | undefined;
}

let paletteWasmReadyPromise: Promise<void> | null = null;

function decodeBase64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function ensurePaletteWasm(): Promise<void> {
  if (!paletteWasmReadyPromise) {
    const inlineBase64 = globalThis.__OTOINICA_WASM_BASE64__;
    if (inlineBase64 && inlineBase64.length > 0) {
      const wasmBytes = decodeBase64ToBytes(inlineBase64);
      paletteWasmReadyPromise = initWasm({ module_or_path: wasmBytes }).then(() => undefined);
    } else {
      paletteWasmReadyPromise = initWasm().then(() => undefined);
    }
  }
  return paletteWasmReadyPromise;
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface HSL {
  h: number; // 0..360
  s: number; // 0..1
  l: number; // 0..1
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function rgbToHex({ r, g, b }: RGB): string {
  const toHex = (n: number) =>
    clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToRgb(hex: string): RGB {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHsl({ r, g, b }: RGB): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }
  return { h, s, l };
}

function hslToRgb({ h, s, l }: HSL): RGB {
  const hn = ((h % 360) + 360) % 360 / 360;
  if (s === 0) {
    const v = l * 255;
    return { r: v, g: v, b: v };
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return {
    r: hue2rgb(hn + 1 / 3) * 255,
    g: hue2rgb(hn) * 255,
    b: hue2rgb(hn - 1 / 3) * 255,
  };
}

function relativeLuminance({ r, g, b }: RGB): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexToRgb(hexA));
  const l2 = relativeLuminance(hexToRgb(hexB));
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

function ensureInkContrast(bgHex: string, preferredDark: boolean): string {
  const candidates = preferredDark
    ? ["#111827", "#0b0f19", "#000000"]
    : ["#f8fafc", "#f1f5f9", "#ffffff"];
  for (const cand of candidates) {
    if (contrastRatio(bgHex, cand) >= 4.5) {
      return cand;
    }
  }
  return preferredDark ? "#000000" : "#ffffff";
}

const DEFAULT_PRIMARY_BY_GROUP: Record<GroupCode, string> = {
  L: "#5b8def",
  G: "#3db4a4",
  F: "#7b6fe0",
  B: "#e28a58",
  M: "#5d6f89",
};

export interface ExtractedImageColors {
  primary: string;
  secondary: string;
  tertiary: string;
  candidates?: string[];
}

function hueDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

export function deriveHarmoniousColors(primaryHex: string): ExtractedImageColors {
  const base = rgbToHsl(hexToRgb(primaryHex));
  const secondary = rgbToHex(
    hslToRgb({
      h: (base.h + 36) % 360,
      s: clamp(base.s * 0.85, 0.35, 0.78),
      l: clamp(base.l + 0.08, 0.35, 0.68),
    }),
  );
  const tertiary = rgbToHex(
    hslToRgb({
      h: (base.h + 195) % 360,
      s: clamp(base.s * 0.9, 0.45, 0.85),
      l: clamp(base.l, 0.42, 0.62),
    }),
  );
  return { primary: primaryHex, secondary, tertiary };
}

function ensureReadableAccent(
  hex: string,
  surfaceHex: string,
  theme: CardTheme,
  minRatio = 3.6,
): string {
  const hsl = rgbToHsl(hexToRgb(hex));
  let s = clamp(hsl.s, 0.38, 0.85);
  let l = theme === "dark" ? clamp(hsl.l, 0.56, 0.78) : clamp(hsl.l, 0.28, 0.52);
  let candidate = rgbToHex(hslToRgb({ h: hsl.h, s, l }));

  for (let i = 0; i < 12; i++) {
    if (contrastRatio(surfaceHex, candidate) >= minRatio) {
      return candidate;
    }
    l = theme === "dark" ? clamp(l + 0.04, 0.1, 0.92) : clamp(l - 0.04, 0.12, 0.9);
    s = clamp(s + 0.02, 0.38, 0.9);
    candidate = rgbToHex(hslToRgb({ h: hsl.h, s, l }));
  }
  return candidate;
}

export function buildPaletteFromColors(
  colors: ExtractedImageColors,
  theme: CardTheme,
): ExtractedPalette {
  const primaryHex = colors.primary;
  const baseHsl = rgbToHsl(hexToRgb(primaryHex));

  if (theme === "dark") {
    const bgColor = rgbToHex(
      hslToRgb({ h: baseHsl.h, s: clamp(baseHsl.s * 0.28, 0.1, 0.26), l: 0.12 }),
    );
    const surfaceColor = rgbToHex(
      hslToRgb({ h: baseHsl.h, s: clamp(baseHsl.s * 0.25, 0.08, 0.22), l: 0.17 }),
    );
    const borderColor = rgbToHex(
      hslToRgb({ h: baseHsl.h, s: clamp(baseHsl.s * 0.22, 0.08, 0.2), l: 0.27 }),
    );
    const accentColor = ensureReadableAccent(primaryHex, surfaceColor, theme, 3.8);
    const secondaryAccentColor = ensureReadableAccent(colors.secondary, surfaceColor, theme, 3.2);
    const inkColor = ensureInkContrast(bgColor, false);
    const mutedInkColor = rgbToHex(
      hslToRgb({ h: baseHsl.h, s: 0.14, l: 0.72 }),
    );
    return {
      primaryColor: primaryHex,
      secondaryColor: colors.secondary,
      tertiaryColor: colors.tertiary,
      accentColor,
      secondaryAccentColor,
      bgColor,
      inkColor,
      mutedInkColor,
      surfaceColor,
      borderColor,
    };
  }

  const bgColor = rgbToHex(
    hslToRgb({ h: baseHsl.h, s: clamp(baseHsl.s * 0.35, 0.08, 0.28), l: 0.96 }),
  );
  const surfaceColor = rgbToHex(
    hslToRgb({ h: baseHsl.h, s: clamp(baseHsl.s * 0.2, 0.04, 0.16), l: 0.99 }),
  );
  const borderColor = rgbToHex(
    hslToRgb({ h: baseHsl.h, s: clamp(baseHsl.s * 0.24, 0.08, 0.2), l: 0.85 }),
  );
  const accentColor = ensureReadableAccent(primaryHex, surfaceColor, theme, 3.8);
  const secondaryAccentColor = ensureReadableAccent(colors.secondary, surfaceColor, theme, 3.2);
  const inkColor = ensureInkContrast(bgColor, true);
  const mutedInkColor = rgbToHex(
    hslToRgb({ h: baseHsl.h, s: 0.15, l: 0.38 }),
  );
  return {
    primaryColor: primaryHex,
    secondaryColor: colors.secondary,
    tertiaryColor: colors.tertiary,
    accentColor,
    secondaryAccentColor,
    bgColor,
    inkColor,
    mutedInkColor,
    surfaceColor,
    borderColor,
  };
}

export function buildPaletteFromPrimary(
  primaryHex: string,
  theme: CardTheme,
): ExtractedPalette {
  return buildPaletteFromColors(deriveHarmoniousColors(primaryHex), theme);
}

export function getDefaultPalette(
  group: GroupCode,
  theme: CardTheme,
): ExtractedPalette {
  const primary = DEFAULT_PRIMARY_BY_GROUP[group] ?? "#5b8def";
  return buildPaletteFromPrimary(primary, theme);
}

/**
 * 立ち絵/アイコン画像から色相ヒストグラム（24ビン＝15°刻み）を作成し、
 * 「メインカラー・サブカラー・差し色」の3色を非重複で抽出する。
 * 小さい画像は原寸のまま、大きい画像は最大辺512px・補間なし（ニアレストネイバー）で描画し、
 * 縮小補間による輪郭線・背景・肌の色混じりを防ぐ。
 */
export function extractColorsFromImage(
  img: HTMLImageElement,
): ExtractedImageColors {
  const fallback = deriveHarmoniousColors("#5b8def");
  const MAX_DIM = 512;
  const srcW = img.naturalWidth || img.width || 64;
  const srcH = img.naturalHeight || img.height || 64;
  const scale = Math.min(1, MAX_DIM / Math.max(srcW, srcH));
  const drawW = Math.max(1, Math.round(srcW * scale));
  const drawH = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement("canvas");
  canvas.width = drawW;
  canvas.height = drawH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return fallback;
  }
  ctx.clearRect(0, 0, drawW, drawH);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, drawW, drawH);
  const { data } = ctx.getImageData(0, 0, drawW, drawH);

  const BINS = 24; // 15°刻み
  const bins = Array.from({ length: BINS }, (_, idx) => ({
    idx,
    weight: 0,
    count: 0,
    rSum: 0,
    gSum: 0,
    bSum: 0,
    vividWeight: 0,
    vividCount: 0,
    vividRSum: 0,
    vividGSum: 0,
    vividBSum: 0,
  }));
  let validPixelCount = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a < 128) continue;

    const hsl = rgbToHsl({ r, g, b });
    // 背景白・真っ黒・無彩色グレーを除外（ただし濃紺・深緑など彩度のある暗色はしっかり拾う）
    if (hsl.l > 0.92 || hsl.l < 0.03 || hsl.s < 0.16) continue;
    if (hsl.l < 0.08 && hsl.s < 0.22) continue;
    validPixelCount += 1;

    // 肌色帯（明るめオレンジ〜桃色、およびアニメ塗りで多いピンク〜赤み寄りの肌影）を抑制し、
    // 髪・帽子・衣装の色を優先する。高彩度のピンク髪・赤髪は s <= 0.45 ガードで保護する。
    const isWarmSkin =
      hsl.h >= 8 &&
      hsl.h <= 52 &&
      hsl.l >= 0.58 &&
      r > g &&
      g > b;
    const isPinkSkin =
      (hsl.h >= 340 || hsl.h <= 52) &&
      hsl.s <= 0.45 &&
      hsl.l >= 0.5 &&
      hsl.l <= 0.9 &&
      r > g &&
      r > b;
    const isSkinTone = isWarmSkin || isPinkSkin;

    const satWeight = 0.75 + hsl.s * 1.25;
    const lumWeight = hsl.l > 0.85 || hsl.l < 0.06 ? 0.55 : 1.0;
    const skinPenalty = isSkinTone ? 0.1 : 1.0;
    const w = satWeight * lumWeight * skinPenalty;

    const binIdx = Math.floor(hsl.h / (360 / BINS)) % BINS;
    const bin = bins[binIdx];
    bin.weight += w;
    bin.count += 1;
    bin.rSum += r * w;
    bin.gSum += g * w;
    bin.bSum += b * w;

    // 同一色相ビン内で「暗い影・黒服」に引っ張られないよう、鮮やか帯の代表色も並行集計する
    if (hsl.s >= 0.32 && hsl.l >= 0.24 && hsl.l <= 0.78) {
      const vw = w * (0.5 + hsl.s);
      bin.vividWeight += vw;
      bin.vividCount += 1;
      bin.vividRSum += r * vw;
      bin.vividGSum += g * vw;
      bin.vividBSum += b * vw;
    }
  }

  const minVividCount = Math.max(12, Math.round(validPixelCount * 0.002));

  // 隣接±1ビン（±15°）を加味してスコアを算出する。
  // 代表色は同ビン内に一定量（画像全体の0.2%以上かつビン内の3%以上）の鮮やか帯がある場合はそちらを優先し、
  // 黒服・影による濁りを防ぎつつ、銀髪/パステル髪が1%未満の濃色に上書きされるのを避ける。
  const clusters = bins.map((b, i) => {
    const prev = bins[(i - 1 + BINS) % BINS];
    const next = bins[(i + 1) % BINS];
    const totalWeight = b.weight + prev.weight * 0.45 + next.weight * 0.45;
    const isPeak = b.weight >= prev.weight && b.weight >= next.weight;
    const binVividRatio = b.count > 0 ? b.vividCount / b.count : 0;
    const useVivid =
      b.vividCount >= minVividCount && binVividRatio >= 0.03 && b.vividWeight > 0;
    const wSum = useVivid ? b.vividWeight : b.weight;
    const r = wSum > 0 ? (useVivid ? b.vividRSum : b.rSum) / wSum : 0;
    const g = wSum > 0 ? (useVivid ? b.vividGSum : b.gSum) / wSum : 0;
    const bl = wSum > 0 ? (useVivid ? b.vividBSum : b.bSum) / wSum : 0;
    const hex = rgbToHex({ r, g, b: bl });
    const hsl = rgbToHsl({ r, g, b: bl });
    const hue = (i + 0.5) * (360 / BINS);
    return {
      idx: i,
      hue,
      s: hsl.s,
      l: hsl.l,
      weight: totalWeight,
      rawWeight: b.weight,
      isPeak,
      hex,
    };
  });

  // 局所ピークを優先し、次にスコア順
  clusters.sort((a, b) => {
    if (a.isPeak !== b.isPeak) return a.isPeak ? -1 : 1;
    return b.weight - a.weight;
  });

  const valid = clusters.filter((c) => c.rawWeight > 0 && c.weight >= 0.5);
  if (valid.length === 0) {
    return fallback;
  }

  // 1位（メインカラー）は面積・局所ピーク最大を維持し、キャラの象徴色を壊さない
  const picked: typeof clusters = [valid[0]];
  const maxWeight = Math.max(...valid.map((c) => c.weight), 1);

  const toneDistance = (
    a: { s: number; l: number },
    b: { s: number; l: number },
  ) => Math.hypot((a.l - b.l) * 1.35, a.s - b.s);

  const pickNext = (
    minHueGap: number,
    allowNonPeak: boolean,
    enforceMinWeight: boolean,
  ): (typeof clusters)[number] | null => {
    let best: (typeof clusters)[number] | null = null;
    let bestScore = -1;
    for (const c of valid) {
      if (picked.includes(c)) continue;
      if (!allowNonPeak && !c.isPeak) continue;
      if (enforceMinWeight && c.weight < maxWeight * 0.12) continue;
      if (picked.some((p) => hueDistance(p.hue, c.hue) < minHueGap)) continue;

      const minHue = Math.min(...picked.map((p) => hueDistance(p.hue, c.hue)));
      const minTone = Math.min(...picked.map((p) => toneDistance(p, c)));
      const normW = Math.pow(c.weight / maxWeight, 0.78);
      // 2・3位（差し色枠）では、輪郭・影由来の暗色（黒っぽく見える帯）を強めに抑制する
      const nearBlackPenalty =
        c.l < 0.22 && c.s < 0.38 ? 0.2 : c.l < 0.24 ? 0.35 : 1.0;
      const toneBonus = 0.45 + clamp(minTone, 0, 1.0) * 0.9;
      const hueBonus = 0.7 + (minHue / 180) * 0.4;
      const vividBoost = 0.8 + c.s * 0.45;
      const score = normW * toneBonus * hueBonus * vividBoost * nearBlackPenalty;

      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  };

  // 2位・3位は色相距離だけでなく明度・彩度のコントラストも加味して選ぶ
  // 面積下限（maxWeight の 10%）を先に守ることで、極小の影色・輪郭線が勝つのを防ぐ
  while (picked.length < 3) {
    const next =
      pickNext(38, false, true) ??
      pickNext(38, true, true) ??
      pickNext(38, false, false) ??
      pickNext(38, true, false) ??
      pickNext(22, false, false) ??
      pickNext(22, true, false);
    if (!next) break;
    picked.push(next);
  }

  const derived = deriveHarmoniousColors(picked[0].hex);
  return {
    primary: picked[0].hex,
    secondary: picked[1]?.hex ?? derived.secondary,
    tertiary: picked[2]?.hex ?? derived.tertiary,
  };
}

/**
 * 立ち絵/アイコン画像からメインカラーを抽出する（後方互換用）。
 */
export function extractPrimaryColorFromImage(img: HTMLImageElement): string {
  return extractColorsFromImage(img).primary;
}

/**
 * Rust/Wasm（Oklab + エッジ抑制 + 重み付き k-means++ + Medoid + MMR）で
 * テーマカラー3色とUI選択用の候補パレット（最大8色）を抽出する。
 * 万一 Wasm の読み込みに失敗した場合は JS 版フォールバックへ切り替える。
 */
export async function extractColorsFromImageAsync(
  img: HTMLImageElement,
): Promise<ExtractedImageColors> {
  const MAX_DIM = 512;
  const srcW = img.naturalWidth || img.width || 64;
  const srcH = img.naturalHeight || img.height || 64;
  const scale = Math.min(1, MAX_DIM / Math.max(srcW, srcH));
  const drawW = Math.max(1, Math.round(srcW * scale));
  const drawH = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement("canvas");
  canvas.width = drawW;
  canvas.height = drawH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return extractColorsFromImage(img);
  }
  ctx.clearRect(0, 0, drawW, drawH);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, drawW, drawH);
  const { data } = ctx.getImageData(0, 0, drawW, drawH);

  try {
    await ensurePaletteWasm();
    const rgba = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const rawJson = extract_theme_palette(drawW, drawH, rgba);
    const parsed = JSON.parse(rawJson) as ExtractedImageColors;
    if (parsed && /^#[0-9a-fA-F]{6}$/.test(parsed.primary)) {
      return {
        primary: parsed.primary,
        secondary: parsed.secondary,
        tertiary: parsed.tertiary,
        candidates: Array.isArray(parsed.candidates) && parsed.candidates.length > 0
          ? parsed.candidates
          : [parsed.primary, parsed.secondary, parsed.tertiary],
      };
    }
  } catch (err) {
    console.warn("Wasm palette extraction failed, falling back to JS:", err);
  }
  const fb = extractColorsFromImage(img);
  return {
    ...fb,
    candidates: [fb.primary, fb.secondary, fb.tertiary],
  };
}
