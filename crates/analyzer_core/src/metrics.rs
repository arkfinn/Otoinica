use crate::classify::{round1, round3};
use crate::dsp::AudioFeatures;
use crate::model::{BipolarBars, EmotionSummary, RadarMetrics};
use crate::pitch::{median, midi_to_hz, midi_to_note_name};

#[derive(Default)]
pub struct EmotionBucket {
    pub entry_count: usize,
    pub midi_values: Vec<f64>,
    pub hz_values: Vec<f64>,
    pub instabilities: Vec<f64>,
    pub features: Vec<AudioFeatures>,
    pub sampled_wavs: usize,
}

pub fn average_bipolar(list: &[BipolarBars]) -> BipolarBars {
    if list.is_empty() {
        return BipolarBars::default();
    }
    let n = list.len() as f64;
    let mut pitch_band = 0.0;
    let mut texture = 0.0;
    let mut clarity = 0.0;
    let mut brightness = 0.0;
    let mut attack = 0.0;
    for b in list {
        pitch_band += b.pitch_band;
        texture += b.texture;
        clarity += b.clarity;
        brightness += b.brightness;
        attack += b.attack;
    }
    BipolarBars {
        pitch_band: round3((pitch_band / n).clamp(-1.0, 1.0)),
        texture: round3((texture / n).clamp(-1.0, 1.0)),
        clarity: round3((clarity / n).clamp(-1.0, 1.0)),
        brightness: round3((brightness / n).clamp(-1.0, 1.0)),
        attack: round3((attack / n).clamp(-1.0, 1.0)),
    }
}

pub fn average_radar(list: &[RadarMetrics]) -> RadarMetrics {
    if list.is_empty() {
        return RadarMetrics::default();
    }
    let n = list.len() as f64;
    let mut power = 0.0;
    let mut quirk = 0.0;
    let mut high_range_fit = 0.0;
    let mut low_range_fit = 0.0;
    let mut expression_span = 0.0;
    for r in list {
        power += r.power;
        quirk += r.quirk;
        high_range_fit += r.high_range_fit;
        low_range_fit += r.low_range_fit;
        expression_span += r.expression_span;
    }
    RadarMetrics {
        power: round3(power / n),
        quirk: round3(quirk / n),
        high_range_fit: round3(high_range_fit / n),
        low_range_fit: round3(low_range_fit / n),
        expression_span: round3(expression_span / n),
    }
}

/// 外れ値（オクターブ飛び.frqやファイル名誤検出）をそのまま端値にしないようパーセンタイルで範囲推定する。
pub fn estimate_midi_range(midi_values: Vec<f64>, prefix_midis: &[f64]) -> (f64, f64, f64) {
    let mut midi_pool: Vec<f64> = midi_values
        .into_iter()
        .filter(|m| m.is_finite() && (40.0..=90.0).contains(m))
        .collect();
    // prefix.map が全鍵盤（C1-B7 等、3オクターブ超）を埋めているだけのダミー表の場合は
    // 音域根拠として使わず、無音/不定時の既定レンジへフォールバックする
    if midi_pool.is_empty() && !prefix_midis.is_empty() {
        let mut p_min = f64::INFINITY;
        let mut p_max = f64::NEG_INFINITY;
        for &m in prefix_midis {
            if m.is_finite() {
                p_min = p_min.min(m);
                p_max = p_max.max(m);
            }
        }
        let span = p_max - p_min;
        if prefix_midis.len() < 48 && span <= 36.0 {
            midi_pool = prefix_midis
                .iter()
                .copied()
                .filter(|m| m.is_finite() && (40.0..=90.0).contains(m))
                .collect();
        }
    }
    if midi_pool.is_empty() {
        return (55.0, 74.0, 64.0);
    }
    midi_pool.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let n = midi_pool.len();
    let (min_v, max_v) = if n >= 10 {
        // P8〜P92 で外れ値に強く、収録音域の実態に沿ったレンジを返す
        let lo_idx = ((n as f64 - 1.0) * 0.08).round() as usize;
        let hi_idx = ((n as f64 - 1.0) * 0.92).round() as usize;
        (midi_pool[lo_idx.min(n - 1)], midi_pool[hi_idx.min(n - 1)])
    } else {
        (midi_pool[0], midi_pool[n - 1])
    };
    let med_v = median(&mut midi_pool);
    (min_v, max_v, med_v)
}

struct FeatureStats {
    med_rms: f64,
    med_peak: f64,
    med_hh: f64,
    med_tilt: f64,
    med_hnr: f64,
    med_h1h2: f64,
    med_sfm: f64,
    med_period: f64,
    med_body: f64,
    avg_hnr: f64,
    avg_cent: f64,
    avg_attack: f64,
    avg_tilt: f64,
    crisp_raw: f64,
}

fn median_of(features: &[AudioFeatures], f: impl Fn(&AudioFeatures) -> f64) -> f64 {
    let mut vals: Vec<f64> = features.iter().map(f).collect();
    median(&mut vals)
}

fn sample_raw_crispness(f: &AudioFeatures) -> f64 {
    let h1h2_core = ((2.0 - f.h1_h2_db) / 10.0).clamp(-1.0, 1.0);
    let core_norm = ((h1h2_core + 1.0) * 0.5).clamp(0.0, 1.0);
    let hh_norm = (f.high_harmonic_ratio * 1.65).clamp(0.0, 1.0);
    let tilt_pwr = ((f.spectral_tilt_db + 18.0) / 16.0).clamp(0.0, 1.0);
    let crest_ratio = (f.rms_peak / f.rms_mean.max(1e-5)).clamp(1.0, 6.0);
    let dyn_norm = ((crest_ratio - 1.0) / 3.0).clamp(0.0, 1.0);
    let raw_pwr = (core_norm * 0.34 + hh_norm * 0.26 + tilt_pwr * 0.25 + dyn_norm * 0.15)
        .clamp(0.0, 1.0);
    (tilt_pwr * 0.45 + hh_norm * 0.32 + raw_pwr * 0.18 + core_norm * 0.05).clamp(0.0, 1.0)
}

fn compute_feature_stats(features: &[AudioFeatures]) -> FeatureStats {
    let fn_cnt = features.len() as f64;
    // P75等を混ぜると通常音源に混在する少数の強WAVで逆転するため中央値のみを使う
    let crisp_raw = median_of(features, sample_raw_crispness);
    FeatureStats {
        med_rms: median_of(features, |f| f.rms_mean),
        med_peak: median_of(features, |f| f.rms_peak),
        med_hh: median_of(features, |f| f.high_harmonic_ratio),
        med_tilt: median_of(features, |f| f.spectral_tilt_db),
        med_hnr: median_of(features, |f| f.hnr_approx),
        med_h1h2: median_of(features, |f| f.h1_h2_db),
        med_sfm: median_of(features, |f| f.spectral_flatness),
        med_period: median_of(features, |f| f.periodicity),
        med_body: median_of(features, |f| f.body_ratio_db),
        avg_hnr: features.iter().map(|f| f.hnr_approx).sum::<f64>() / fn_cnt,
        avg_cent: features.iter().map(|f| f.spectral_centroid_hz).sum::<f64>() / fn_cnt,
        avg_attack: features.iter().map(|f| f.attack_slope).sum::<f64>() / fn_cnt,
        avg_tilt: features.iter().map(|f| f.spectral_tilt_db).sum::<f64>() / fn_cnt,
        crisp_raw,
    }
}

struct BipolarResult {
    bipolar: BipolarBars,
    h1h2_core: f64,
    raw_clarity: f64,
}

fn compute_bipolar_bars(stats: &FeatureStats) -> BipolarResult {
    // 0) 声の厚み (pitch_bandスロット): 収録音階(F0)の帯域跨ぎを避け、
    //    低次倍音(H2-H3)に対する中高域倍音(H4-H8)のF0相対比から声質の重さ・軽さを算出する。
    //    線形クランプだと 0dB 以上で +1.0 に張り付くため、tanh で両端のみ穏やかに圧縮する。
    let pitch_band = ((stats.med_body + 12.0) / 12.0).tanh();

    // 1) 息 / 芯 (texture): H1-H2（基音過多＝息、第2倍音優位＝芯）+ スペクトル傾斜 + 周期性
    //    H1-H2: +10dB -> -1.0 (息/エアリー), -6dB -> +1.0 (芯/ソリッド)
    let h1h2_core = ((2.0 - stats.med_h1h2) / 10.0).clamp(-1.0, 1.0);
    let tilt_core = ((stats.med_tilt + 14.0) / 12.0).clamp(-1.0, 1.0);
    let period_core = ((stats.med_period - 0.58) / 0.30).clamp(-1.0, 1.0);
    let texture = (h1h2_core * 0.50 + tilt_core * 0.25 + period_core * 0.25).clamp(-1.0, 1.0);

    // 2) ハスキー / クリア (clarity): 狭帯域HNR + スペクトル平坦度(SFM)
    //    実測中央（HNR≈0.54, SFM≈0.032）を0基準に置き、上位層の張り付き(+0.60団子)を解消する
    let hnr_clr = ((stats.med_hnr - 0.54) / 0.28).clamp(-1.0, 1.0);
    let sfm_clr = (1.0 - (stats.med_sfm / 0.064).clamp(0.0, 1.0) * 2.0).clamp(-1.0, 1.0);
    let clarity = (hnr_clr * 0.55 + sfm_clr * 0.45).clamp(-1.0, 1.0);

    // 3) 明暗 (brightness): 振幅(m)重みの500-4500Hz重心(中央1600Hz)と広め幅のtiltで
    //    素直な声質は中央付近、低重心(男声等)はダーク側、エッジ強めはブライト側に自然分布させる
    let cent_norm = ((stats.avg_cent - 1600.0) / 400.0).clamp(-1.0, 1.0);
    let tilt_norm = ((stats.avg_tilt + 15.0) / 14.0).clamp(-1.0, 1.0);
    let brightness = (cent_norm * 0.72 + tilt_norm * 0.28).clamp(-1.0, 1.0);

    let bipolar = BipolarBars {
        pitch_band: round3(pitch_band),
        texture: round3(texture),
        clarity: round3(clarity),
        brightness: round3(brightness),
        attack: round3(stats.avg_attack.clamp(-1.0, 1.0)),
    };
    BipolarResult {
        bipolar,
        h1h2_core,
        raw_clarity: clarity,
    }
}

fn compute_uniqueness(bipolar: &BipolarBars) -> f64 {
    // 個性 (quirk): バイポーラ5軸の「中央(0)」からの距離 + 一点突破の最大軸振れ幅
    let axes = [
        bipolar.pitch_band.abs(),
        bipolar.texture.abs(),
        bipolar.clarity.abs(),
        bipolar.brightness.abs(),
        bipolar.attack.abs(),
    ];
    let dist_from_center = axes.iter().map(|v| v * v).sum::<f64>().sqrt();
    let max_axis = axes.iter().cloned().fold(0.0_f64, f64::max);
    ((dist_from_center / 1.95).clamp(0.0, 1.0) * 0.60
        + (max_axis * 0.85).clamp(0.0, 1.0) * 0.40)
        .clamp(0.15, 0.96)
}

fn compute_radar_metrics(
    stats: &FeatureStats,
    bipolar: &BipolarBars,
    h1h2_core: f64,
    raw_clarity: f64,
) -> RadarMetrics {
    // レーダー新基準: 絶対音量(dB)・音階数・表情数・.frq異常ペナルティに依存しない声質5軸
    // - ハリ (power): 芯(H1-H2) + 高域倍音密度 + 高域傾斜 + 相対ダイナミクス(peak/rms)
    let core_norm = ((h1h2_core + 1.0) * 0.5).clamp(0.0, 1.0);
    let hh_norm = (stats.med_hh * 1.65).clamp(0.0, 1.0);
    let tilt_pwr = ((stats.med_tilt + 18.0) / 16.0).clamp(0.0, 1.0);
    let crest_ratio = (stats.med_peak / stats.med_rms.max(1e-5)).clamp(1.0, 6.0);
    let dyn_norm = ((crest_ratio - 1.0) / 3.0).clamp(0.0, 1.0);
    let raw_pwr = (core_norm * 0.34 + hh_norm * 0.26 + tilt_pwr * 0.25 + dyn_norm * 0.15)
        .clamp(0.0, 1.0);
    let power = raw_pwr.powf(0.42).clamp(0.18, 0.96);

    // - 鋭さ/エッジ (expression_spanスロット): 高域エッジ(tilt + 高域倍音) + 素のハリ(raw_pwr) + 芯(H1-H2)
    //   振幅重心(brightness)はささやき・明るい通常音源で誤爆しやすいため除外し、
    //   連続音の影響を受けやすいattack_slopeも外す。
    let crispness = stats.crisp_raw.powf(0.50).clamp(0.15, 0.96);

    // - 安定 (low_range_fitスロット): 周期性 + 調波性（.frq有無で不公平にしない）
    let period_stab = ((stats.med_period - 0.30) / 0.58).clamp(0.0, 1.0);
    let hnr_stab = ((stats.avg_hnr - 0.18) / 0.62).clamp(0.0, 1.0);
    let focus = (period_stab * 0.60 + hnr_stab * 0.40).clamp(0.0, 1.0);

    // - 澄み (high_range_fitスロット): clarity [-1, 1] -> [0, 1] 相当
    let clarity_radar = ((raw_clarity + 1.0) * 0.5).clamp(0.0, 1.0);

    RadarMetrics {
        power: round3(power),
        quirk: round3(compute_uniqueness(bipolar)),
        high_range_fit: round3(clarity_radar),
        low_range_fit: round3(focus),
        expression_span: round3(crispness),
    }
}

pub fn compute_voice_metrics(features: &[AudioFeatures]) -> (BipolarBars, RadarMetrics) {
    if features.is_empty() {
        let bipolar = BipolarBars::default();
        let radar = RadarMetrics {
            power: 0.50,
            quirk: round3(compute_uniqueness(&bipolar)),
            high_range_fit: 0.50,
            low_range_fit: 0.50,
            expression_span: 0.50,
        };
        return (bipolar, radar);
    }
    let stats = compute_feature_stats(features);
    let bipolar_res = compute_bipolar_bars(&stats);
    let radar = compute_radar_metrics(
        &stats,
        &bipolar_res.bipolar,
        bipolar_res.h1h2_core,
        bipolar_res.raw_clarity,
    );
    (bipolar_res.bipolar, radar)
}

pub fn summarize_emotion(
    name: String,
    mut bucket: EmotionBucket,
    prefix_midis: &[f64],
) -> EmotionSummary {
    let (min_midi, max_midi, med_midi) = estimate_midi_range(bucket.midi_values, prefix_midis);
    let median_hz = if !bucket.hz_values.is_empty() {
        median(&mut bucket.hz_values)
    } else {
        midi_to_hz(med_midi)
    };
    let (bipolar, radar) = compute_voice_metrics(&bucket.features);
    let entry_count = if bucket.entry_count > 0 {
        bucket.entry_count
    } else {
        bucket.sampled_wavs.max(1)
    };
    let recommended_range = Some(format!(
        "{} – {}",
        midi_to_note_name(min_midi),
        midi_to_note_name(max_midi)
    ));

    EmotionSummary {
        name,
        min_midi: round1(min_midi),
        max_midi: round1(max_midi),
        median_hz: round1(median_hz),
        entry_count,
        bipolar,
        radar,
        recommended_range,
    }
}
