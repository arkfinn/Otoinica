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
    if !path.contains('\\')
        && !path.contains("//")
        && !path.starts_with('/')
        && !path.ends_with('/')
        && !path.starts_with("./")
        && !path.contains("/./")
        && !path.ends_with("/.")
    {
        return path.to_string();
    }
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
        let mut cols = rest.split(',');
        let raw_alias = cols.next().map(|s| s.trim()).unwrap_or("");
        let alias = if raw_alias.is_empty() {
            wav_filename
                .rsplit_once('.')
                .map(|(stem, _)| stem.to_string())
                .unwrap_or_else(|| wav_filename.clone())
        } else {
            raw_alias.to_string()
        };
        let mut next_num = || -> f64 {
            cols.next()
                .and_then(|s| s.trim().parse::<f64>().ok())
                .unwrap_or(0.0)
        };
        let offset = next_num();
        let consonant = next_num();
        let cutoff = next_num();
        let preutterance = next_num();
        let overlap = next_num();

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
            offset,
            consonant,
            cutoff,
            preutterance,
            overlap,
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
    if ((s.starts_with('"') && s.ends_with('"')) || (s.starts_with('\'') && s.ends_with('\'')))
        && s.len() >= 2
    {
        return s[1..s.len() - 1].to_string();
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
                if matches!(key, "suffix" | "prefix" | "label" | "name")
                    && !val.is_empty()
                    && !meta.subbank_labels.contains(&val)
                {
                    meta.subbank_labels.push(val);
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

pub use crate::wav::{parse_wav_header, validate_wav_header, WavHeader};
