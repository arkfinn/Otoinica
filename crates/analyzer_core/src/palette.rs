use serde::{Deserialize, Serialize};

/// 抽出されたテーマカラー3色（#rrggbb）とUI選択用の候補パレット。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ThemePalette {
    pub primary: String,
    pub secondary: String,
    pub tertiary: String,
    #[serde(default)]
    pub candidates: Vec<String>,
}

impl Default for ThemePalette {
    fn default() -> Self {
        let primary = "#5b8def".to_string();
        let secondary = "#7f94f0".to_string();
        let tertiary = "#3f9cb8".to_string();
        Self {
            candidates: vec![primary.clone(), secondary.clone(), tertiary.clone()],
            primary,
            secondary,
            tertiary,
        }
    }
}

#[derive(Debug, Clone, Copy)]
struct Oklab {
    l: f32,
    a: f32,
    b: f32,
}

impl Oklab {
    #[inline]
    fn dist_sq(self, other: Self) -> f32 {
        let dl = self.l - other.l;
        let da = self.a - other.a;
        let db = self.b - other.b;
        dl * dl + da * da + db * db
    }

    #[inline]
    fn dist(self, other: Self) -> f32 {
        self.dist_sq(other).sqrt()
    }

    #[inline]
    fn chroma(self) -> f32 {
        (self.a * self.a + self.b * self.b).sqrt()
    }

    #[inline]
    fn hue_deg(self) -> f32 {
        let h = self.b.atan2(self.a).to_degrees();
        if h < 0.0 {
            h + 360.0
        } else {
            h
        }
    }
}

#[inline]
fn hue_diff_deg(a: f32, b: f32) -> f32 {
    let d = (a - b).abs() % 360.0;
    if d > 180.0 {
        360.0 - d
    } else {
        d
    }
}

#[derive(Debug, Clone, Copy)]
struct Sample {
    lab: Oklab,
    rgb: [u8; 3],
    weight: f32,
}

#[inline]
fn srgb_to_linear(c: u8) -> f32 {
    let s = c as f32 / 255.0;
    if s <= 0.04045 {
        s / 12.92
    } else {
        ((s + 0.055) / 1.055).powf(2.4)
    }
}

#[inline]
fn rgb_to_oklab(r: u8, g: u8, b: u8) -> Oklab {
    let lr = srgb_to_linear(r);
    let lg = srgb_to_linear(g);
    let lb = srgb_to_linear(b);

    let l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
    let m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
    let s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

    let l_ = l.cbrt();
    let m_ = m.cbrt();
    let s_ = s.cbrt();

    Oklab {
        l: 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
        a: 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
        b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_,
    }
}

#[inline]
fn rgb_to_hsl_deg(r: u8, g: u8, b: u8) -> (f32, f32, f32) {
    let rn = r as f32 / 255.0;
    let gn = g as f32 / 255.0;
    let bn = b as f32 / 255.0;
    let max = rn.max(gn).max(bn);
    let min = rn.min(gn).min(bn);
    let l = (max + min) * 0.5;
    if (max - min).abs() < f32::EPSILON {
        return (0.0, 0.0, l);
    }
    let d = max - min;
    let s = if l > 0.5 {
        d / (2.0 - max - min)
    } else {
        d / (max + min)
    };
    let h = if (max - rn).abs() < f32::EPSILON {
        ((gn - bn) / d) + if gn < bn { 6.0 } else { 0.0 }
    } else if (max - gn).abs() < f32::EPSILON {
        ((bn - rn) / d) + 2.0
    } else {
        ((rn - gn) / d) + 4.0
    } * 60.0;
    (h, s, l)
}

#[inline]
fn rgb_to_hex(rgb: [u8; 3]) -> String {
    format!("#{:02x}{:02x}{:02x}", rgb[0], rgb[1], rgb[2])
}

#[inline]
fn is_skin_tone(r: u8, g: u8, b: u8, h: f32, s: f32, l: f32) -> bool {
    // 高彩度のオレンジ髪・金髪（例: 夏乃みかん）を保護しつつ、
    // 明るすぎる肌色クリーム（l >= 0.86）は彩度が高くても抑制する
    let is_warm =
        (8.0..=52.0).contains(&h) && (s <= 0.62 || l >= 0.86) && l >= 0.58 && r > g && g > b;
    let is_pink =
        (h >= 340.0 || h <= 52.0) && s <= 0.45 && (0.50..=0.90).contains(&l) && r > g && r > b;
    is_warm || is_pink
}

/// RGBA バッファから Oklab + エッジ抑制 + 重み付き k-means++ + Medoid 代表色 + MMR 3色選出で
/// キャラクターのテーマカラーを抽出する。
pub fn extract_theme_palette(width: usize, height: usize, rgba: &[u8]) -> ThemePalette {
    let expected = width.saturating_mul(height).saturating_mul(4);
    if width == 0 || height == 0 || rgba.len() < expected {
        return ThemePalette::default();
    }

    // 決定論的に最大 ~24,000 サンプルへ均等間引き
    let total_px = width * height;
    let step = ((total_px as f32 / 24_000.0).sqrt().ceil() as usize).max(1);

    let mut samples: Vec<Sample> = Vec::with_capacity((total_px / (step * step)).min(28_000));
    let cx = (width as f32) * 0.5;
    let cy = (height as f32) * 0.5;
    let max_dist = (cx * cx + cy * cy).sqrt().max(1.0);

    let px_lab = |x: usize, y: usize| -> Option<(Oklab, [u8; 3], u8)> {
        let i = (y * width + x) * 4;
        let a = rgba[i + 3];
        if a < 128 {
            return None;
        }
        let r = rgba[i];
        let g = rgba[i + 1];
        let b = rgba[i + 2];
        Some((rgb_to_oklab(r, g, b), [r, g, b], a))
    };

    let mut y = 0;
    while y < height {
        let mut x = 0;
        while x < width {
            if let Some((lab, rgb, _)) = px_lab(x, y) {
                // 極端な白背景・真っ黒線画を除外
                if lab.l <= 0.96 && lab.l >= 0.08 {
                    let (h, s, l_hsl) = rgb_to_hsl_deg(rgb[0], rgb[1], rgb[2]);

                    // 隣接ピクセルとの Oklab 色差でエッジ（輪郭線・境界）を減衰し、「面の塗り」を優先
                    let mut edge_diff = 0.0_f32;
                    let mut nb_count = 0.0_f32;
                    if x + step < width {
                        if let Some((nlab, _, _)) = px_lab(x + step, y) {
                            edge_diff = edge_diff.max(lab.dist(nlab));
                            nb_count += 1.0;
                        }
                    }
                    if y + step < height {
                        if let Some((nlab, _, _)) = px_lab(x, y + step) {
                            edge_diff = edge_diff.max(lab.dist(nlab));
                            nb_count += 1.0;
                        }
                    }
                    let edge_weight = if nb_count > 0.0 {
                        let t = edge_diff / 0.09;
                        1.0 / (1.0 + t * t)
                    } else {
                        0.6
                    };

                    // 肌色抑制（高彩度ピンク・赤髪は s <= 0.45 ガードで保護）
                    let skin_weight = if is_skin_tone(rgb[0], rgb[1], rgb[2], h, s, l_hsl) {
                        0.08
                    } else {
                        1.0
                    };

                    // 彩度ボーナス（有彩度の髪・衣装・差し色を優先しつつ、銀髪・グレー系も 0.55 で保持）
                    let chroma = lab.chroma();
                    let chroma_weight = 0.55 + (chroma * 8.5).clamp(0.0, 2.0);

                    // 画面中央寄りを軽く優遇
                    let dx = x as f32 - cx;
                    let dy = y as f32 - cy;
                    let norm_d = (dx * dx + dy * dy).sqrt() / max_dist;
                    let center_weight = 0.78 + 0.22 * (1.0 - norm_d).max(0.0);

                    // 極端な白・黒（線画・影）を抑え、面として発色する中明度帯を優遇
                    let lum_weight = if lab.l > 0.91 {
                        0.45
                    } else if lab.l < 0.22 {
                        0.15
                    } else if lab.l < 0.30 && chroma < 0.06 {
                        0.35
                    } else {
                        1.0
                    };

                    let weight = edge_weight * skin_weight * chroma_weight * center_weight * lum_weight;
                    if weight > 0.02 {
                        samples.push(Sample { lab, rgb, weight });
                    }
                }
            }
            x += step;
        }
        y += step;
    }

    if samples.is_empty() {
        return ThemePalette::default();
    }

    // 決定論的重み付き k-means++（k = 12: 小さい差し色も独立クラスタとして残す）
    let k = 12.min(samples.len());
    let mut centers: Vec<Oklab> = Vec::with_capacity(k);

    // 1つ目: 最大重みのサンプル
    let first_idx = samples
        .iter()
        .enumerate()
        .max_by(|(_, a), (_, b)| a.weight.total_cmp(&b.weight))
        .map(|(i, _)| i)
        .unwrap_or(0);
    centers.push(samples[first_idx].lab);

    // 2つ目以降: weight * min_dist_sq が最大（決定論的 furthest-weighted）
    while centers.len() < k {
        let next_idx = samples
            .iter()
            .enumerate()
            .map(|(i, s)| {
                let min_d2 = centers
                    .iter()
                    .map(|c| s.lab.dist_sq(*c))
                    .fold(f32::INFINITY, f32::min);
                (i, s.weight * min_d2)
            })
            .max_by(|(_, a), (_, b)| a.total_cmp(b))
            .map(|(i, _)| i)
            .unwrap_or(0);
        centers.push(samples[next_idx].lab);
    }

    let mut assign = vec![0usize; samples.len()];
    for _ in 0..16 {
        let mut changed = false;
        for (i, s) in samples.iter().enumerate() {
            let mut best_c = 0usize;
            let mut best_d = f32::INFINITY;
            for (c_idx, c) in centers.iter().enumerate() {
                let d = s.lab.dist_sq(*c);
                if d < best_d {
                    best_d = d;
                    best_c = c_idx;
                }
            }
            if assign[i] != best_c {
                assign[i] = best_c;
                changed = true;
            }
        }
        if !changed {
            break;
        }

        let mut sums = vec![(0.0_f32, 0.0_f32, 0.0_f32, 0.0_f32); k];
        for (i, s) in samples.iter().enumerate() {
            let slot = &mut sums[assign[i]];
            slot.0 += s.lab.l * s.weight;
            slot.1 += s.lab.a * s.weight;
            slot.2 += s.lab.b * s.weight;
            slot.3 += s.weight;
        }
        for (c_idx, slot) in sums.iter().enumerate() {
            if slot.3 > 0.0 {
                centers[c_idx] = Oklab {
                    l: slot.0 / slot.3,
                    a: slot.1 / slot.3,
                    b: slot.2 / slot.3,
                };
            }
        }
    }

    // クラスタごとの統計と Medoid（重心に近く重みが高い実在ピクセル）を算出
    struct Cluster {
        lab: Oklab,
        rgb: [u8; 3],
        total_weight: f32,
    }

    let mut cluster_weights = vec![0.0_f32; k];
    for (i, s) in samples.iter().enumerate() {
        cluster_weights[assign[i]] += s.weight;
    }

    let mut clusters: Vec<Cluster> = Vec::with_capacity(k);
    for c_idx in 0..k {
        let tw = cluster_weights[c_idx];
        if tw <= 0.0 {
            continue;
        }
        let center = centers[c_idx];
        let mut best_sample = None::<Sample>;
        let mut best_score = f32::INFINITY;
        for (i, s) in samples.iter().enumerate() {
            if assign[i] != c_idx {
                continue;
            }
            // 重心に近く、かつ面として安定した高重み・適度に鮮やかな実在ピクセル（Medoid寄り）を選ぶ
            let mid_lum_bonus = if (0.38..=0.78).contains(&s.lab.l) {
                1.2
            } else {
                1.0
            };
            let vivid_bonus = 1.0 + s.lab.chroma().min(0.25) * 1.6;
            let score = s.lab.dist(center)
                / ((0.35 + s.weight.min(2.5) * 0.4) * mid_lum_bonus * vivid_bonus);
            if score < best_score {
                best_score = score;
                best_sample = Some(*s);
            }
        }
        if let Some(rep) = best_sample {
            clusters.push(Cluster {
                lab: rep.lab,
                rgb: rep.rgb,
                total_weight: tw,
            });
        }
    }

    if clusters.is_empty() {
        return ThemePalette::default();
    }

    // 1位: 重み最大のクラスタ（ただし極端な暗色は中〜高彩度の主色に譲る）
    clusters.sort_by(|a, b| {
        let sa = a.total_weight
            * if a.lab.l < 0.24 {
                0.22
            } else if a.lab.l < 0.32 && a.lab.chroma() < 0.06 {
                0.45
            } else {
                1.0
            };
        let sb = b.total_weight
            * if b.lab.l < 0.24 {
                0.22
            } else if b.lab.l < 0.32 && b.lab.chroma() < 0.06 {
                0.45
            } else {
                1.0
            };
        sb.total_cmp(&sa)
    });
    let max_weight = clusters
        .iter()
        .map(|c| c.total_weight)
        .fold(0.0_f32, f32::max)
        .max(1e-6);

    let mut picked: Vec<&Cluster> = vec![&clusters[0]];

    // 2位・3位: MMR（重み^α × Oklab ΔE × 有彩色同士の色相多様性 × 暗色抑制）
    while picked.len() < 3 && picked.len() < clusters.len() {
        let mut best: Option<&Cluster> = None;
        let mut best_score = -1.0_f32;
        for c in &clusters {
            if picked.iter().any(|p| std::ptr::eq(*p, c)) {
                continue;
            }
            let min_de = picked
                .iter()
                .map(|p| p.lab.dist(c.lab))
                .fold(f32::INFINITY, f32::min);
            // ほぼ同じ色の重複を避ける
            if min_de < 0.09 {
                continue;
            }
            let c_chroma = c.lab.chroma();
            let c_hue = c.lab.hue_deg();
            // 両方とも有彩色なのに色相角が近い場合は抑制し、同色相の明暗3連を防ぐ
            let mut hue_penalty = 1.0_f32;
            if c_chroma >= 0.045 {
                for p in &picked {
                    if p.lab.chroma() >= 0.045 {
                        let hd = hue_diff_deg(c_hue, p.lab.hue_deg());
                        if hd < 30.0 {
                            hue_penalty = hue_penalty.min(0.18);
                        } else if hd < 48.0 {
                            hue_penalty = hue_penalty.min(0.45);
                        }
                    }
                }
            }
            // 黒・ほぼ黒、および無彩色寄りは差し色枠で抑制（モノクロキャラは他候補が尽きれば選ばれる）
            let dark_penalty = if c.lab.l < 0.25 {
                0.20
            } else if c.lab.l < 0.34 && c_chroma < 0.07 {
                0.45
            } else if c.lab.l > 0.82 && c_chroma < 0.045 {
                0.25
            } else if c_chroma < 0.04 {
                0.45
            } else {
                1.0
            };
            let norm_w = (c.total_weight / max_weight).powf(0.55);
            let de_bonus = 0.25 + min_de.clamp(0.0, 0.55) * 2.0;
            let chroma_bonus = 0.72 + c_chroma.min(0.32) * 3.0;
            let score = norm_w * de_bonus * chroma_bonus * hue_penalty * dark_penalty;
            if score > best_score {
                best_score = score;
                best = Some(c);
            }
        }
        match best {
            Some(c) => picked.push(c),
            None => break,
        }
    }

    let primary = rgb_to_hex(picked[0].rgb);
    let secondary = picked
        .get(1)
        .map(|c| rgb_to_hex(c.rgb))
        .unwrap_or_else(|| primary.clone());
    let tertiary = picked
        .get(2)
        .map(|c| rgb_to_hex(c.rgb))
        .unwrap_or_else(|| secondary.clone());

    // UI差し替え用候補パレット（先頭3色を primary/secondary/tertiary にして、残りは重複しない実在代表色を重み順で最大8色まで追加）
    let mut candidates: Vec<String> = Vec::with_capacity(8);
    let mut candidate_labs: Vec<Oklab> = Vec::with_capacity(8);
    for c in &picked {
        let hex = rgb_to_hex(c.rgb);
        if !candidates.contains(&hex) {
            candidates.push(hex);
            candidate_labs.push(c.lab);
        }
    }
    for c in &clusters {
        if candidates.len() >= 8 {
            break;
        }
        let hex = rgb_to_hex(c.rgb);
        if candidates.contains(&hex) {
            continue;
        }
        if candidate_labs.iter().any(|lab| lab.dist(c.lab) < 0.06) {
            continue;
        }
        candidates.push(hex);
        candidate_labs.push(c.lab);
    }

    ThemePalette {
        primary,
        secondary,
        tertiary,
        candidates,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fill_rect(
        buf: &mut [u8],
        w: usize,
        x0: usize,
        y0: usize,
        x1: usize,
        y1: usize,
        rgb: [u8; 3],
    ) {
        for y in y0..y1 {
            for x in x0..x1 {
                let i = (y * w + x) * 4;
                buf[i] = rgb[0];
                buf[i + 1] = rgb[1];
                buf[i + 2] = rgb[2];
                buf[i + 3] = 255;
            }
        }
    }

    #[test]
    fn empty_image_returns_default() {
        let p = extract_theme_palette(0, 0, &[]);
        assert_eq!(p, ThemePalette::default());
    }

    #[test]
    fn separates_navy_and_silver_in_same_hue() {
        let w = 64;
        let h = 64;
        let mut buf = vec![0u8; w * h * 4];
        // 紺服 (#3d425f) と 銀髪 (#8e8da0) を同面積で配置
        fill_rect(&mut buf, w, 0, 0, 32, 64, [0x3d, 0x42, 0x5f]);
        fill_rect(&mut buf, w, 32, 0, 64, 64, [0x8e, 0x8d, 0xa0]);
        // 差し色 (#a35761)
        fill_rect(&mut buf, w, 24, 24, 40, 40, [0xa3, 0x57, 0x61]);

        let p = extract_theme_palette(w, h, &buf);
        let picked = [&p.primary, &p.secondary, &p.tertiary];
        assert!(picked.contains(&&"#3d425f".to_string()), "got {:?}", p);
        assert!(picked.contains(&&"#8e8da0".to_string()), "got {:?}", p);
        assert!(picked.contains(&&"#a35761".to_string()), "got {:?}", p);
    }
}
