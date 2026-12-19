use std::collections::{HashMap, HashSet};

use encoding_rs::SHIFT_JIS;

use crate::model::{AnomalyCode, AnomalyItem, AnomalySeverity};

#[derive(Debug, Clone)]
pub struct DecodedText {
    pub text: String,
    pub used_shift_jis: bool,
}

/// UTF-8（BOM許容）で検証し、失敗したら Shift_JIS でデコードする。
pub fn decode_text_auto(bytes: &[u8]) -> DecodedText {
    let slice = if bytes.starts_with(&[0xEF, 0xBB, 0xBF]) {
        &bytes[3..]
    } else {
        bytes
    };
    if let Ok(s) = std::str::from_utf8(slice) {
        return DecodedText {
            text: s.to_string(),
            used_shift_jis: false,
        };
    }
    let (decoded, _, _) = SHIFT_JIS.decode(slice);
    DecodedText {
        text: decoded.into_owned(),
        used_shift_jis: true,
    }
}

#[derive(Debug, Clone)]
pub struct OtoEntry {
    pub oto_path: String,
    pub wav_filename: String,
    pub resolved_wav_key: String,
    pub alias: String,
    pub offset: f64,
    pub consonant: f64,
    pub cutoff: f64,
    pub preutterance: f64,
    pub overlap: f64,
}

pub fn normalize_rel_path(path: &str) -> String {
    let replaced = path.replace('\\', "/");
    let mut parts = Vec::new();
    for part in replaced.split('/') {
        if part.is_empty() || part == "." {
            continue;
        }
        parts.push(part);
    }
    parts.join("/")
}

pub fn parent_dir(path: &str) -> String {
    match path.rsplit_once('/') {
        Some((dir, _)) => dir.to_string(),
        None => String::new(),
    }
}

pub fn join_path(dir: &str, name: &str) -> String {
    if dir.is_empty() {
        normalize_rel_path(name)
    } else {
        normalize_rel_path(&format!("{}/{}", dir, name))
    }
}

pub fn parse_oto_ini(oto_path: &str, text: &str) -> (Vec<OtoEntry>, Vec<AnomalyItem>) {
    let dir = parent_dir(oto_path);
    let mut entries = Vec::new();
    let mut anomalies = Vec::new();
    let mut seen_aliases: HashMap<String, usize> = HashMap::new();

    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') || trimmed.starts_with(';') {
            continue;
        }
        let Some((wav_part, rest)) = trimmed.split_once('=') else {
            continue;
        };
        let wav_filename = wav_part.trim().to_string();
        if wav_filename.is_empty() {
            continue;
        }
        let cols: Vec<&str> = rest.split(',').collect();
        let raw_alias = cols.first().map(|s| s.trim()).unwrap_or("");
        let alias = if raw_alias.is_empty() {
            wav_filename
                .rsplit_once('.')
                .map(|(stem, _)| stem.to_string())
                .unwrap_or_else(|| wav_filename.clone())
        } else {
            raw_alias.to_string()
        };
        let parse_num = |idx: usize| -> f64 {
            cols.get(idx)
                .and_then(|s| s.trim().parse::<f64>().ok())
                .unwrap_or(0.0)
        };

        let resolved_wav_key = join_path(&dir, &wav_filename).to_lowercase();

        let count = seen_aliases.entry(alias.clone()).or_insert(0);
        *count += 1;
        if *count == 2 {
            anomalies.push(AnomalyItem {
                severity: AnomalySeverity::Warn,
                code: AnomalyCode::DupAlias,
                path: oto_path.to_string(),
                alias: Some(alias.clone()),
                detail: format!("エイリアス「{}」が同一oto.ini内で重複しています", alias),
            });
        }

        entries.push(OtoEntry {
            oto_path: oto_path.to_string(),
            wav_filename,
            resolved_wav_key,
            alias,
            offset: parse_num(1),
            consonant: parse_num(2),
            cutoff: parse_num(3),
            preutterance: parse_num(4),
            overlap: parse_num(5),
        });
    }

    (entries, anomalies)
}

pub fn check_missing_wavs(
    entries: &[OtoEntry],
    existing_wav_keys: &HashSet<String>,
) -> Vec<AnomalyItem> {
    let mut anomalies = Vec::new();
    let mut reported: HashSet<String> = HashSet::new();
    for entry in entries {
        if !existing_wav_keys.contains(&entry.resolved_wav_key) {
            let dedup_key = format!("{}::{}", entry.oto_path, entry.resolved_wav_key);
            if reported.insert(dedup_key) {
                anomalies.push(AnomalyItem {
                    severity: AnomalySeverity::Error,
                    code: AnomalyCode::MissingFile,
                    path: entry.oto_path.clone(),
                    alias: Some(entry.alias.clone()),
                    detail: format!("参照先WAVが見つかりません: {}", entry.wav_filename),
                });
            }
        }
    }
    anomalies
}

#[derive(Debug, Clone)]
pub struct PrefixMapRule {
    pub note: String,
    pub prefix: String,
    pub suffix: String,
}

pub fn parse_prefix_map(text: &str) -> Vec<PrefixMapRule> {
    let mut rules = Vec::new();
    for line in text.lines() {
        let trimmed = line.trim_end_matches(&['\r', '\n'][..]);
        if trimmed.trim().is_empty() {
            continue;
        }
        let cols: Vec<&str> = trimmed.split('\t').collect();
        if cols.is_empty() {
            continue;
        }
        let note = cols[0].trim().to_string();
        if note.is_empty() {
            continue;
        }
        let prefix = cols.get(1).map(|s| s.trim().to_string()).unwrap_or_default();
        let suffix = cols.get(2).map(|s| s.trim().to_string()).unwrap_or_default();
        if !prefix.is_empty() || !suffix.is_empty() {
            rules.push(PrefixMapRule {
                note,
                prefix,
                suffix,
            });
        }
    }
    rules
}

#[derive(Debug, Clone, Default)]
pub struct CharacterMeta {
    pub name: Option<String>,
    pub image: Option<String>,
    pub subbank_labels: Vec<String>,
}

fn unquote_yaml_value(raw: &str) -> String {
    let s = raw.trim();
    if (s.starts_with('"') && s.ends_with('"')) || (s.starts_with('\'') && s.ends_with('\'')) {
        if s.len() >= 2 {
            return s[1..s.len() - 1].to_string();
        }
    }
    s.to_string()
}

/// character.yaml から音源名・画像パス・subbanks の接頭辞/接尾辞を軽量抽出する。
pub fn parse_character_yaml(text: &str) -> CharacterMeta {
    let mut meta = CharacterMeta::default();
    let mut in_subbanks = false;
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        let indent = line.chars().take_while(|c| *c == ' ' || *c == '\t').count();
        if indent == 0 {
            in_subbanks = false;
            if let Some((k, v)) = trimmed.split_once(':') {
                let key = k.trim();
                let val = unquote_yaml_value(v);
                match key {
                    "name" | "singer" if !val.is_empty() => {
                        meta.name = Some(val);
                    }
                    "image" | "portrait" if !val.is_empty() => {
                        meta.image = Some(val);
                    }
                    "subbanks" => {
                        in_subbanks = true;
                    }
                    _ => {}
                }
            }
        } else if in_subbanks {
            let item = trimmed.strip_prefix('-').unwrap_or(trimmed).trim();
            if let Some((k, v)) = item.split_once(':') {
                let key = k.trim();
                let val = unquote_yaml_value(v);
                if matches!(key, "suffix" | "prefix" | "label" | "name") && !val.is_empty() {
                    if !meta.subbank_labels.contains(&val) {
                        meta.subbank_labels.push(val);
                    }
                }
            }
        }
    }
    meta
}

#[derive(Debug, Clone, Default)]
pub struct CharacterTxtMeta {
    pub name: Option<String>,
    pub image: Option<String>,
}

pub fn parse_character_txt(text: &str) -> CharacterTxtMeta {
    let mut meta = CharacterTxtMeta::default();
    for line in text.lines() {
        let trimmed = line.trim();
        if let Some((k, v)) = trimmed.split_once('=') {
            let key = k.trim();
            let val = v.trim();
            if val.is_empty() {
                continue;
            }
            if key.eq_ignore_ascii_case("name") {
                meta.name = Some(val.to_string());
            } else if key.eq_ignore_ascii_case("image") {
                meta.image = Some(val.to_string());
            }
        }
    }
    meta
}

#[derive(Debug, Clone)]
pub struct WavHeader {
    pub audio_format: u16,
    pub channels: u16,
    pub sample_rate: u32,
    pub bits_per_sample: u16,
    pub data_offset: usize,
    pub data_len: usize,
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

    while pos + 8 <= bytes.len() {
        let chunk_id = &bytes[pos..pos + 4];
        let chunk_size = u32::from_le_bytes(bytes[pos + 4..pos + 8].try_into().unwrap()) as usize;
        let payload_start = pos + 8;

        if chunk_id == b"fmt " {
            if payload_start + 16 > bytes.len() {
                return Err("fmtチャンクが途中で切れています".to_string());
            }
            audio_format =
                u16::from_le_bytes(bytes[payload_start..payload_start + 2].try_into().unwrap());
            channels = u16::from_le_bytes(
                bytes[payload_start + 2..payload_start + 4]
                    .try_into()
                    .unwrap(),
            );
            sample_rate = u32::from_le_bytes(
                bytes[payload_start + 4..payload_start + 8]
                    .try_into()
                    .unwrap(),
            );
            bits_per_sample = u16::from_le_bytes(
                bytes[payload_start + 14..payload_start + 16]
                    .try_into()
                    .unwrap(),
            );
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
        detail: format!("推奨仕様(44.1/48kHz, 16/24bit, 1ch)と不一致: {}", issues.join(", ")),
    })
}
