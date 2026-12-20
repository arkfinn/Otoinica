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

/// 文字列（ファイル名やエイリアス）から最初に見つかった音階名を推定する（ゼロアロケーション版）。
pub fn extract_note_from_text(text: &str) -> Option<f64> {
    let bytes = text.as_bytes();
    let len = bytes.len();
    for i in 0..len {
        let base = match bytes[i] {
            b'C' | b'c' => 0,
            b'D' | b'd' => 2,
            b'E' | b'e' => 4,
            b'F' | b'f' => 5,
            b'G' | b'g' => 7,
            b'A' | b'a' => 9,
            b'B' | b'b' => 11,
            _ => continue,
        };
        // 直前が英字なら単語の一部なのでスキップ
        if i > 0 && bytes[i - 1].is_ascii_alphabetic() {
            continue;
        }
        let mut idx = i + 1;
        let mut accidental = 0;
        if idx < len {
            if bytes[idx] == b'#' {
                accidental = 1;
                idx += 1;
            } else if bytes[idx] == b'b' && idx + 1 < len && bytes[idx + 1].is_ascii_digit() {
                accidental = -1;
                idx += 1;
            }
        }
        if idx < len && bytes[idx].is_ascii_digit() {
            // 後ろが数字だと別数値の可能性があるためガード
            if idx + 1 < len && bytes[idx + 1].is_ascii_digit() {
                continue;
            }
            let octave = (bytes[idx] - b'0') as i32;
            let midi = ((octave + 1) * 12 + base + accidental) as f64;
            if (36.0..=96.0).contains(&midi) {
                return Some(midi);
            }
        }
    }
    None
}

pub fn median(values: &mut [f64]) -> f64 {
    let len = values.len();
    if len == 0 {
        return 0.0;
    }
    let mid = len / 2;
    let cmp = |a: &f64, b: &f64| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal);
    let (_, &mut upper, _) = values.select_nth_unstable_by(mid, cmp);
    if len % 2 == 1 {
        upper
    } else {
        let lower = values[..mid]
            .iter()
            .copied()
            .fold(f64::NEG_INFINITY, |acc, x| {
                if cmp(&x, &acc) == std::cmp::Ordering::Greater {
                    x
                } else {
                    acc
                }
            });
        (lower + upper) * 0.5
    }
}
