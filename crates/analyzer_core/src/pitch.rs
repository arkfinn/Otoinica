use crate::model::{AnomalyCode, AnomalyItem, AnomalySeverity};

const NOTE_NAMES: [&str; 12] = [
    "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B",
];

pub fn hz_to_midi(hz: f64) -> f64 {
    if hz <= 0.0 || !hz.is_finite() {
        return 0.0;
    }
    69.0 + 12.0 * (hz / 440.0).log2()
}

pub fn midi_to_hz(midi: f64) -> f64 {
    440.0 * 2.0_f64.powf((midi - 69.0) / 12.0)
}

pub fn midi_to_note_name(midi: f64) -> String {
    if midi <= 0.0 || !midi.is_finite() {
        return "-".to_string();
    }
    let rounded = midi.round() as i32;
    let note_idx = rounded.rem_euclid(12) as usize;
    let octave = rounded.div_euclid(12) - 1;
    format!("{}{}", NOTE_NAMES[note_idx], octave)
}

pub fn parse_note_name(note: &str) -> Option<f64> {
    let s = note.trim();
    if s.is_empty() {
        return None;
    }
    let bytes = s.as_bytes();
    let base = match (bytes[0] as char).to_ascii_uppercase() {
        'C' => 0,
        'D' => 2,
        'E' => 4,
        'F' => 5,
        'G' => 7,
        'A' => 9,
        'B' => 11,
        _ => return None,
    };
    let mut idx = 1;
    let mut accidental = 0;
    if idx < bytes.len() {
        match bytes[idx] as char {
            '#' | '♯' => {
                accidental = 1;
                idx += 1;
            }
            'b' | '♭' => {
                accidental = -1;
                idx += 1;
            }
            _ => {}
        }
    }
    let rest = &s[idx..];
    let octave: i32 = rest.parse().ok()?;
    if !(-1..=9).contains(&octave) {
        return None;
    }
    Some(((octave + 1) * 12 + base + accidental) as f64)
}

/// 文字列（ファイル名やエイリアス）から最初に見つかった音階名を推定する。
pub fn extract_note_from_text(text: &str) -> Option<f64> {
    let chars: Vec<char> = text.chars().collect();
    for i in 0..chars.len() {
        let ch = chars[i].to_ascii_uppercase();
        if !matches!(ch, 'A'..='G') {
            continue;
        }
        // 直前が英字なら単語の一部なのでスキップ
        if i > 0 && chars[i - 1].is_ascii_alphabetic() {
            continue;
        }
        let mut idx = i + 1;
        let mut acc = "";
        if idx < chars.len() {
            if chars[idx] == '#' {
                acc = "#";
                idx += 1;
            } else if chars[idx] == 'b' && idx + 1 < chars.len() && chars[idx + 1].is_ascii_digit()
            {
                acc = "b";
                idx += 1;
            }
        }
        if idx < chars.len() && chars[idx].is_ascii_digit() {
            let oct = chars[idx];
            // 後ろが数字だと別数値の可能性があるためガード
            if idx + 1 < chars.len() && chars[idx + 1].is_ascii_digit() {
                continue;
            }
            let candidate = format!("{}{}{}", ch, acc, oct);
            if let Some(midi) = parse_note_name(&candidate) {
                if (36.0..=96.0).contains(&midi) {
                    return Some(midi);
                }
            }
        }
    }
    None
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
    let samples_per_frq = i32::from_le_bytes(bytes[8..12].try_into().unwrap());
    let average_f0 = f64::from_le_bytes(bytes[12..20].try_into().unwrap());
    let header_frame_count = i32::from_le_bytes(bytes[36..40].try_into().unwrap()).max(0) as usize;
    let body = &bytes[40..];
    let available_frames = body.len() / 16;
    let frame_count = if header_frame_count > 0 {
        available_frames.min(header_frame_count)
    } else {
        available_frames
    };
    let mut frames = Vec::with_capacity(frame_count);
    for i in 0..frame_count {
        let off = i * 16;
        let f0 = f64::from_le_bytes(body[off..off + 8].try_into().unwrap());
        let amp = f64::from_le_bytes(body[off + 8..off + 16].try_into().unwrap());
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

pub fn median(values: &mut [f64]) -> f64 {
    if values.is_empty() {
        return 0.0;
    }
    values.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let mid = values.len() / 2;
    if values.len() % 2 == 0 {
        (values[mid - 1] + values[mid]) * 0.5
    } else {
        values[mid]
    }
}

#[derive(Debug, Clone)]
pub struct FrqAnalysisSummary {
    pub median_f0: f64,
    pub voiced_ratio: f64,
    pub instability: f64,
    pub anomalies: Vec<AnomalyItem>,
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
        .filter(|f| f.f0 > 20.0 && f.f0 < 2500.0)
        .map(|f| f.f0)
        .collect();
    let voiced_ratio = voiced_f0.len() as f64 / total as f64;
    let median_f0 = if !voiced_f0.is_empty() {
        median(&mut voiced_f0)
    } else {
        frq.average_f0
    };

    // 1. FRQ_OCTAVE: 局所中央値比が >= 1.85 または <= 0.54 の連続区間（2フレーム以上）
    let window_radius = 6usize;
    let mut octave_frames = 0usize;
    let mut run = 0usize;
    let mut max_run = 0usize;
    let mut local_buf = Vec::with_capacity(window_radius * 2 + 1);
    for i in 0..total {
        let f0 = frq.frames[i].f0;
        if f0 <= 20.0 || f0 >= 2500.0 {
            run = 0;
            continue;
        }
        local_buf.clear();
        let start = i.saturating_sub(window_radius);
        let end = (i + window_radius + 1).min(total);
        for frame in &frq.frames[start..end] {
            if frame.f0 > 20.0 && frame.f0 < 2500.0 {
                local_buf.push(frame.f0);
            }
        }
        if local_buf.len() >= 3 {
            let local_med = median(&mut local_buf);
            if local_med > 0.0 {
                let ratio = f0 / local_med;
                if !(0.54..=1.85).contains(&ratio) {
                    run += 1;
                    octave_frames += 1;
                    if run > max_run {
                        max_run = run;
                    }
                    continue;
                }
            }
        }
        run = 0;
    }
    if max_run >= 2 || (voiced_f0.len() >= 8 && octave_frames as f64 / voiced_f0.len() as f64 > 0.08)
    {
        anomalies.push(AnomalyItem {
            severity: AnomalySeverity::Warn,
            code: AnomalyCode::FrqOctave,
            path: path.to_string(),
            alias: None,
            detail: format!(
                "オクターブ飛びの疑い（該当{}フレーム / 最大連続{}フレーム）",
                octave_frames, max_run
            ),
        });
    }

    // 2. FRQ_JUMP: 隣接有効フレーム間の半音差 >= 7.0
    let mut jump_count = 0usize;
    let mut max_semitone_diff = 0.0_f64;
    let mut prev_f0: Option<f64> = None;
    for frame in &frq.frames {
        if frame.f0 > 20.0 && frame.f0 < 2500.0 {
            if let Some(prev) = prev_f0 {
                let diff = (12.0 * (frame.f0 / prev).log2()).abs();
                if diff >= 7.0 {
                    jump_count += 1;
                    if diff > max_semitone_diff {
                        max_semitone_diff = diff;
                    }
                }
            }
            prev_f0 = Some(frame.f0);
        } else {
            prev_f0 = None;
        }
    }
    if jump_count > 0 {
        anomalies.push(AnomalyItem {
            severity: AnomalySeverity::Warn,
            code: AnomalyCode::FrqJump,
            path: path.to_string(),
            alias: None,
            detail: format!(
                "急激なF0ジャンプを{}箇所検出（最大 {:.1} 半音）",
                jump_count, max_semitone_diff
            ),
        });
    }

    // 3. FRQ_SILENCE: 振幅下位15%以下で F0 > 0 のフレーム比率が高い
    let mut amps: Vec<f64> = frq.frames.iter().map(|f| f.amp).collect();
    amps.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let p15_idx = ((amps.len() as f64) * 0.15).floor() as usize;
    let amp_threshold = amps[p15_idx.min(amps.len() - 1)];
    let mut low_amp_total = 0usize;
    let mut low_amp_voiced = 0usize;
    for frame in &frq.frames {
        if frame.amp <= amp_threshold {
            low_amp_total += 1;
            if frame.f0 > 0.0 {
                low_amp_voiced += 1;
            }
        }
    }
    let silence_false_ratio = if low_amp_total > 0 {
        low_amp_voiced as f64 / low_amp_total as f64
    } else {
        0.0
    };
    if low_amp_total >= 4 && silence_false_ratio > 0.20 {
        anomalies.push(AnomalyItem {
            severity: AnomalySeverity::Warn,
            code: AnomalyCode::FrqSilence,
            path: path.to_string(),
            alias: None,
            detail: format!(
                "無音域でのF0誤検出率が高い（{:.0}%）",
                silence_false_ratio * 100.0
            ),
        });
    }

    // 安定性指標 (0.0=安定 ..= 1.0=揺らぎ・異常が多い)
    let mut dev_sum = 0.0_f64;
    let mut dev_count = 0usize;
    if median_f0 > 0.0 {
        for frame in &frq.frames {
            if frame.f0 > 20.0 && frame.f0 < 2500.0 {
                let semi = (12.0 * (frame.f0 / median_f0).log2()).abs();
                dev_sum += semi;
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
    let instability = ((mean_dev_semi / 6.0) * 0.55 + penalty).clamp(0.0, 1.0);

    FrqAnalysisSummary {
        median_f0,
        voiced_ratio,
        instability,
        anomalies,
    }
}
