use crate::model::{BipolarBars, ClassificationResult, GroupCode, RadarMetrics, TypeCode};

#[derive(Debug, Clone, Copy)]
struct Prototype {
    code: TypeCode,
    pitch_band: f64,
    texture: f64,
    brightness: f64,
    power: f64,
    quirk: f64,
}

fn build_prototypes() -> Vec<Prototype> {
    let groups: [(GroupCode, f64, f64, f64); 5] = [
        // (group, pitch_band, brightness, texture_base)
        (GroupCode::L, 0.72, 0.45, 0.25),  // 高音・ライト/リリカル
        (GroupCode::G, 0.35, 0.30, 0.20),  // 中高音・ブライト
        (GroupCode::F, -0.05, -0.15, 0.05), // 中音・落ち着き/ダーク寄り
        (GroupCode::B, 0.15, 0.05, 0.00),  // 中〜中高音・バランス型
        (GroupCode::M, -0.45, -0.25, 0.10), // 低音・マチュア/重厚
    ];

    let mut protos = Vec::with_capacity(20);
    for (group, pitch, bright, tex_base) in groups {
        // 1 = 標準クリア, 2 = 高パワー, 3 = 低パワー/息多め, 4 = 高quirk
        protos.push(Prototype {
            code: TypeCode { group, style: 1 },
            pitch_band: pitch,
            texture: (tex_base + 0.30).clamp(-1.0, 1.0),
            brightness: bright,
            power: 0.55,
            quirk: 0.28,
        });
        protos.push(Prototype {
            code: TypeCode { group, style: 2 },
            pitch_band: pitch,
            texture: (tex_base + 0.40).clamp(-1.0, 1.0),
            brightness: (bright + 0.15).clamp(-1.0, 1.0),
            power: 0.85,
            quirk: 0.35,
        });
        protos.push(Prototype {
            code: TypeCode { group, style: 3 },
            pitch_band: pitch,
            texture: -0.45,
            brightness: (bright - 0.15).clamp(-1.0, 1.0),
            power: 0.28,
            quirk: 0.32,
        });
        protos.push(Prototype {
            code: TypeCode { group, style: 4 },
            pitch_band: pitch,
            texture: tex_base,
            brightness: bright,
            power: 0.58,
            quirk: 0.78,
        });
    }
    protos
}

pub fn classify_voice(bipolar: &BipolarBars, radar: &RadarMetrics) -> ClassificationResult {
    let prototypes = build_prototypes();
    let mut scored: Vec<(f64, TypeCode)> = prototypes
        .into_iter()
        .map(|p| {
            let dp = (bipolar.pitch_band - p.pitch_band) * 1.45;
            let dt = (bipolar.texture - p.texture) * 0.95;
            let db = (bipolar.brightness - p.brightness) * 0.85;
            let dw = (radar.power - p.power) * 1.25;
            let dq = (radar.quirk - p.quirk) * 1.35;
            let dist = (dp * dp + dt * dt + db * db + dw * dw + dq * dq).sqrt();
            (dist, p.code)
        })
        .collect();

    scored.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));

    let (d1, c1) = scored[0];
    let (d2, c2) = scored[1];
    // 1位と2位の距離差＋絶対適合度から確度を算出
    let margin = ((d2 - d1) / (d1 + d2 + 1e-6)).clamp(0.0, 1.0);
    let closeness = (1.0 / (1.0 + d1 * 0.9)).clamp(0.0, 1.0);
    let confidence = (margin * 0.45 + closeness * 0.55).clamp(0.15, 0.98);

    ClassificationResult {
        primary: c1.format_code(),
        secondary: c2.format_code(),
        confidence: round3(confidence),
    }
}

pub fn round3(v: f64) -> f64 {
    if !v.is_finite() {
        return 0.0;
    }
    (v * 1000.0).round() / 1000.0
}

pub fn round1(v: f64) -> f64 {
    if !v.is_finite() {
        return 0.0;
    }
    (v * 10.0).round() / 10.0
}
