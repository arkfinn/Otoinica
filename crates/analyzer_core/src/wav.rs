use crate::model::{AnomalyCode, AnomalyItem, AnomalySeverity};

#[derive(Debug, Clone)]
pub struct WavHeader {
    pub audio_format: u16,
    pub channels: u16,
    pub sample_rate: u32,
    pub bits_per_sample: u16,
    pub data_offset: usize,
    pub data_len: usize,
}

fn read_u16_le(bytes: &[u8], offset: usize) -> Option<u16> {
    let slice = bytes.get(offset..offset + 2)?;
    Some(u16::from_le_bytes(slice.try_into().ok()?))
}

fn read_u32_le(bytes: &[u8], offset: usize) -> Option<u32> {
    let slice = bytes.get(offset..offset + 4)?;
    Some(u32::from_le_bytes(slice.try_into().ok()?))
}

pub fn parse_wav_header(bytes: &[u8]) -> Result<WavHeader, String> {
    if bytes.len() < 12 {
        return Err("WAVヘッダ長が不足しています".to_string());
    }
    if &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WAVE" {
        return Err("RIFF/WAVEシグネチャが不正です".to_string());
    }

    let mut pos = 12usize;
    let mut audio_format = 0u16;
    let mut channels = 0u16;
    let mut sample_rate = 0u32;
    let mut bits_per_sample = 0u16;
    let mut found_fmt = false;
    let mut data_offset = 0usize;
    let mut data_len = 0usize;
    let mut found_data = false;

    while let Some(chunk_size) = read_u32_le(bytes, pos + 4) {
        let chunk_id = &bytes[pos..pos + 4];
        let chunk_size = chunk_size as usize;
        let payload_start = pos + 8;

        if chunk_id == b"fmt " {
            if payload_start + 16 > bytes.len() {
                return Err("fmtチャンクが途中で切れています".to_string());
            }
            audio_format = read_u16_le(bytes, payload_start)
                .ok_or_else(|| "fmtチャンクが途中で切れています".to_string())?;
            channels = read_u16_le(bytes, payload_start + 2)
                .ok_or_else(|| "fmtチャンクが途中で切れています".to_string())?;
            sample_rate = read_u32_le(bytes, payload_start + 4)
                .ok_or_else(|| "fmtチャンクが途中で切れています".to_string())?;
            bits_per_sample = read_u16_le(bytes, payload_start + 14)
                .ok_or_else(|| "fmtチャンクが途中で切れています".to_string())?;
            found_fmt = true;
        } else if chunk_id == b"data" {
            data_offset = payload_start;
            data_len = chunk_size;
            found_data = true;
            if found_fmt {
                break;
            }
        }

        // チャンクサイズは偶数バイト境界にパディングされる
        let step = chunk_size.saturating_add(chunk_size & 1);
        match payload_start.checked_add(step) {
            Some(next) if next > pos => pos = next,
            _ => break,
        }
    }

    if !found_fmt {
        return Err("fmtチャンクが見つかりません".to_string());
    }
    if !found_data {
        // headerOnly でdata開始前に切れていない限りエラー
        return Err("dataチャンクが見つかりません".to_string());
    }

    Ok(WavHeader {
        audio_format,
        channels,
        sample_rate,
        bits_per_sample,
        data_offset,
        data_len,
    })
}

pub fn validate_wav_header(path: &str, header: &WavHeader) -> Option<AnomalyItem> {
    let mut issues = Vec::new();
    if header.sample_rate != 44100 && header.sample_rate != 48000 {
        issues.push(format!("{}Hz", header.sample_rate));
    }
    if header.bits_per_sample != 16 && header.bits_per_sample != 24 {
        issues.push(format!("{}bit", header.bits_per_sample));
    }
    if header.channels != 1 {
        issues.push(format!("{}ch", header.channels));
    }
    if issues.is_empty() {
        return None;
    }
    Some(AnomalyItem {
        severity: AnomalySeverity::Warn,
        code: AnomalyCode::WavMismatch,
        path: path.to_string(),
        alias: None,
        detail: format!(
            "推奨仕様(44.1/48kHz, 16/24bit, 1ch)と不一致: {}",
            issues.join(", ")
        ),
    })
}

fn decode_pcm_sample(
    bytes: &[u8],
    offset: usize,
    audio_format: u16,
    bits_per_sample: u16,
) -> Option<f64> {
    let sample = match (audio_format, bits_per_sample) {
        (1, 8) => (bytes[offset] as f64 - 128.0) / 128.0,
        (1, 16) => {
            let v = i16::from_le_bytes([bytes[offset], bytes[offset + 1]]);
            v as f64 / 32768.0
        }
        (1, 24) => {
            let raw = (bytes[offset] as i32)
                | ((bytes[offset + 1] as i32) << 8)
                | ((bytes[offset + 2] as i32) << 16);
            let signed = if raw & 0x80_0000 != 0 {
                raw | !0xFF_FFFF
            } else {
                raw
            };
            signed as f64 / 8_388_608.0
        }
        (1, 32) => {
            let v = i32::from_le_bytes([
                bytes[offset],
                bytes[offset + 1],
                bytes[offset + 2],
                bytes[offset + 3],
            ]);
            v as f64 / 2_147_483_648.0
        }
        (3, 32) => {
            let v = f32::from_le_bytes([
                bytes[offset],
                bytes[offset + 1],
                bytes[offset + 2],
                bytes[offset + 3],
            ]);
            if v.is_finite() {
                (v as f64).clamp(-1.0, 1.0)
            } else {
                0.0
            }
        }
        _ => return None,
    };
    Some(sample)
}

/// WAVバイト列からモノラルf64サンプル（-1.0..=1.0）を抽出する。
pub fn decode_wav_mono(bytes: &[u8], header: &WavHeader) -> Option<Vec<f64>> {
    if header.channels == 0 || header.data_offset >= bytes.len() {
        return None;
    }
    let available = bytes.len() - header.data_offset;
    let data_len = header.data_len.min(available);
    let bytes_per_sample = (header.bits_per_sample / 8) as usize;
    if bytes_per_sample == 0 {
        return None;
    }
    let frame_size = bytes_per_sample * header.channels as usize;
    if frame_size == 0 {
        return None;
    }
    // 長すぎるWAVは先頭6秒相当に制限してメモリと処理時間を抑える
    let max_frames = (header.sample_rate as usize).saturating_mul(6).max(2048);
    let frame_count = (data_len / frame_size).min(max_frames);
    let mut out = Vec::with_capacity(frame_count);
    let channels = header.channels as usize;

    for f in 0..frame_count {
        let frame_start = header.data_offset + f * frame_size;
        let mut acc = 0.0_f64;
        for c in 0..channels {
            let off = frame_start + c * bytes_per_sample;
            acc += decode_pcm_sample(bytes, off, header.audio_format, header.bits_per_sample)?;
        }
        out.push(acc / channels as f64);
    }
    Some(out)
}
