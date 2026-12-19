pub use crate::frq::{analyze_frq, parse_frq, FrqAnalysisSummary, FrqData, FrqFrame};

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
    let mut chars = s.chars();
    let base_ch = chars.next()?.to_ascii_uppercase();
    let base = match base_ch {
        'C' => 0,
        'D' => 2,
        'E' => 4,
        'F' => 5,
        'G' => 7,
        'A' => 9,
        'B' => 11,
        _ => return None,
    };
    let rest_after_base = chars.as_str();
    let (accidental, rest) = if let Some(ch) = chars.next() {
        match ch {
            '#' | '♯' => (1, chars.as_str()),
            'b' | '♭' => (-1, chars.as_str()),
            _ => (0, rest_after_base),
        }
    } else {
        (0, rest_after_base)
    };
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

pub fn median(values: &mut [f64]) -> f64 {
    if values.is_empty() {
        return 0.0;
    }
    values.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let mid = values.len() / 2;
    if values.len().is_multiple_of(2) {
        (values[mid - 1] + values[mid]) * 0.5
    } else {
        values[mid]
    }
}
