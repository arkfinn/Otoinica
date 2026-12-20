use crate::model::{AnomalyCode, AnomalyItem, AnomalySeverity};
use crate::pitch::median;

const VOICED_F0_MIN: f64 = 20.0;
const VOICED_F0_MAX: f64 = 2500.0;

fn is_voiced_f0(f0: f64) -> bool {
    f0 > VOICED_F0_MIN && f0 < VOICED_F0_MAX
}

fn read_i32_le(bytes: &[u8], offset: usize) -> Option<i32> {
    let slice = bytes.get(offset..offset + 4)?;
    Some(i32::from_le_bytes(slice.try_into().ok()?))
}

fn read_f64_le(bytes: &[u8], offset: usize) -> Option<f64> {
    let slice = bytes.get(offset..offset + 8)?;
    Some(f64::from_le_bytes(slice.try_into().ok()?))
}

#[derive(Debug, Clone)]
pub struct FrqFrame {
    pub f0: f64,
    pub amp: f64,
}

#[derive(Debug, Clone)]
pub struct FrqData {
    pub samples_per_frq: i32,
    pub average_f0: f64,
    pub frames: Vec<FrqFrame>,
}

pub fn parse_frq(bytes: &[u8]) -> Result<FrqData, String> {
    if bytes.len() < 40 {
        return Err("frqヘッダ長が不足しています".to_string());
    }
    if &bytes[0..8] != b"FREQ0003" {
        return Err("FREQ0003シグネチャと一致しません".to_string());
    }
    let samples_per_frq =
        read_i32_le(bytes, 8).ok_or_else(|| "frqヘッダ長が不足しています".to_string())?;
    let average_f0 =
        read_f64_le(bytes, 12).ok_or_else(|| "frqヘッダ長が不足しています".to_string())?;
    let header_frame_count = read_i32_le(bytes, 36)
        .ok_or_else(|| "frqヘッダ長が不足しています".to_string())?
        .max(0) as usize;
    let body = &bytes[40..];
    let available_frames = body.len() / 16;
    let frame_count = if header_frame_count > 0 {
        available_frames.min(header_frame_count)
    } else {
        available_frames
    };
    let mut frames = Vec::with_capacity(frame_count);
    for chunk in body[..frame_count * 16].chunks_exact(16) {
        let f0 = f64::from_le_bytes(chunk[0..8].try_into().unwrap());
        let amp = f64::from_le_bytes(chunk[8..16].try_into().unwrap());
        frames.push(FrqFrame {
            f0: if f0.is_finite() && f0 > 0.0 { f0 } else { 0.0 },
            amp: if amp.is_finite() && amp >= 0.0 {
                amp
            } else {
                0.0
            },
        });
    }
    Ok(FrqData {
        samples_per_frq,
        average_f0: if average_f0.is_finite() && average_f0 > 0.0 {
            average_f0
        } else {
            0.0
        },
        frames,
    })
}

#[derive(Debug, Clone)]
pub struct FrqAnalysisSummary {
    pub median_f0: f64,
    pub voiced_ratio: f64,
    pub instability: f64,
    pub anomalies: Vec<AnomalyItem>,
}

/// 局所中央値比が >= 1.85 または <= 0.54 の連続区間からオクターブ飛びの疑いを検出する。
fn detect_octave_anomalies(
    path: &str,
    frames: &[FrqFrame],
    voiced_count: usize,
) -> (usize, Option<AnomalyItem>) {
    let total = frames.len();
    const WINDOW_RADIUS: usize = 6;
    const MAX_WIN: usize = WINDOW_RADIUS * 2 + 1;
    let mut octave_frames = 0usize;
    let mut run = 0usize;
    let mut max_run = 0usize;
    let mut local_buf = [0.0_f64; MAX_WIN];
    for i in 0..total {
        let f0 = frames[i].f0;
        if !is_voiced_f0(f0) {
            run = 0;
            continue;
        }
        let mut count = 0usize;
        let start = i.saturating_sub(WINDOW_RADIUS);
        let end = (i + WINDOW_RADIUS + 1).min(total);
        for frame in &frames[start..end] {
            if is_voiced_f0(frame.f0) {
                local_buf[count] = frame.f0;
                count += 1;
            }
        }
        if count >= 3 {
            let local_med = median(&mut local_buf[..count]);
            if local_med > 0.0 {
                let ratio = f0 / local_med;
                if !(0.54..=1.85).contains(&ratio) {
                    run += 1;
                    octave_frames += 1;
                    max_run = max_run.max(run);
                    continue;
                }
            }
        }
        run = 0;
    }
    let anomaly = (max_run >= 2
        || (voiced_count >= 8 && octave_frames as f64 / voiced_count as f64 > 0.08))
        .then(|| AnomalyItem {
            severity: AnomalySeverity::Warn,
            code: AnomalyCode::FrqOctave,
            path: path.to_string(),
            alias: None,
            detail: format!(
                "オクターブ飛びの疑い（該当{}フレーム / 最大連続{}フレーム）",
                octave_frames, max_run
            ),
        });
    (octave_frames, anomaly)
}

/// 隣接有効フレーム間の半音差 >= 7.0 の急激なF0ジャンプを検出する。
fn detect_f0_jumps(path: &str, frames: &[FrqFrame]) -> (usize, Option<AnomalyItem>) {
    let mut jump_count = 0usize;
    let mut max_semitone_diff = 0.0_f64;
    let mut prev_f0: Option<f64> = None;
    for frame in frames {
        if is_voiced_f0(frame.f0) {
            if let Some(prev) = prev_f0 {
                let diff = (12.0 * (frame.f0 / prev).log2()).abs();
                if diff >= 7.0 {
                    jump_count += 1;
                    max_semitone_diff = max_semitone_diff.max(diff);
                }
            }
            prev_f0 = Some(frame.f0);
        } else {
            prev_f0 = None;
        }
    }
    let anomaly = (jump_count > 0).then(|| AnomalyItem {
        severity: AnomalySeverity::Warn,
        code: AnomalyCode::FrqJump,
        path: path.to_string(),
        alias: None,
        detail: format!(
            "急激なF0ジャンプを{}箇所検出（最大 {:.1} 半音）",
            jump_count, max_semitone_diff
        ),
    });
    (jump_count, anomaly)
}

/// 振幅下位15%以下で F0 > 0 となっている無音域の誤検出比率を算出する。
fn detect_silence_false_positives(path: &str, frames: &[FrqFrame]) -> (f64, Option<AnomalyItem>) {
    let mut amps: Vec<f64> = frames.iter().map(|f| f.amp).collect();
    let p15_idx = ((amps.len() as f64) * 0.15).floor() as usize;
    let target = p15_idx.min(amps.len() - 1);
    let (_, &mut amp_threshold, _) =
        amps.select_nth_unstable_by(target, |a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let mut low_amp_total = 0usize;
    let mut low_amp_voiced = 0usize;
    for frame in frames {
        if frame.amp <= amp_threshold {
            low_amp_total += 1;
            if frame.f0 > 0.0 {
                low_amp_voiced += 1;
            }
        }
    }
    let ratio = if low_amp_total > 0 {
        low_amp_voiced as f64 / low_amp_total as f64
    } else {
        0.0
    };
    let anomaly = (low_amp_total >= 4 && ratio > 0.20).then(|| AnomalyItem {
        severity: AnomalySeverity::Warn,
        code: AnomalyCode::FrqSilence,
        path: path.to_string(),
        alias: None,
        detail: format!("無音域でのF0誤検出率が高い（{:.0}%）", ratio * 100.0),
    });
    (ratio, anomaly)
}

fn compute_instability(
    frames: &[FrqFrame],
    median_f0: f64,
    octave_frames: usize,
    jump_count: usize,
    silence_false_ratio: f64,
) -> f64 {
    let mut dev_sum = 0.0_f64;
    let mut dev_count = 0usize;
    if median_f0 > 0.0 {
        for frame in frames {
            if is_voiced_f0(frame.f0) {
                dev_sum += (12.0 * (frame.f0 / median_f0).log2()).abs();
                dev_count += 1;
            }
        }
    }
    let mean_dev_semi = if dev_count > 0 {
        dev_sum / dev_count as f64
    } else {
        0.0
    };
    let penalty = (jump_count.min(10) as f64 * 0.03)
        + if octave_frames > 0 { 0.15 } else { 0.0 }
        + (silence_false_ratio * 0.25);
    ((mean_dev_semi / 6.0) * 0.55 + penalty).clamp(0.0, 1.0)
}

pub fn analyze_frq(path: &str, frq: &FrqData) -> FrqAnalysisSummary {
    let mut anomalies = Vec::new();
    let total = frq.frames.len();
    if total == 0 {
        return FrqAnalysisSummary {
            median_f0: frq.average_f0,
            voiced_ratio: 0.0,
            instability: 0.0,
            anomalies,
        };
    }

    let mut voiced_f0: Vec<f64> = frq
        .frames
        .iter()
        .filter(|f| is_voiced_f0(f.f0))
        .map(|f| f.f0)
        .collect();
    let voiced_ratio = voiced_f0.len() as f64 / total as f64;
    let median_f0 = if !voiced_f0.is_empty() {
        median(&mut voiced_f0)
    } else {
        frq.average_f0
    };

    let (octave_frames, octave_anomaly) =
        detect_octave_anomalies(path, &frq.frames, voiced_f0.len());
    let (jump_count, jump_anomaly) = detect_f0_jumps(path, &frq.frames);
    let (silence_false_ratio, silence_anomaly) = detect_silence_false_positives(path, &frq.frames);
    anomalies.extend(
        [octave_anomaly, jump_anomaly, silence_anomaly]
            .into_iter()
            .flatten(),
    );

    let instability = compute_instability(
        &frq.frames,
        median_f0,
        octave_frames,
        jump_count,
        silence_false_ratio,
    );

    FrqAnalysisSummary {
        median_f0,
        voiced_ratio,
        instability,
        anomalies,
    }
}
