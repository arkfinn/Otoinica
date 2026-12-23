use crate::parser::{parent_dir, PrefixMapRule};
use crate::pitch::{extract_note_from_text, parse_note_name};

#[derive(Debug, Clone)]
pub struct BankRoot {
    pub dir: String,
    pub depth: usize,
    pub name: Option<String>,
    pub image_path: Option<String>,
}

pub struct BankContext<'a> {
    pub bank_roots: &'a [BankRoot],
    pub main_bank_dir: Option<&'a str>,
    pub subbank_labels: &'a [String],
    pub prefix_rules: &'a [PrefixMapRule],
    pub root_folder_name: Option<&'a str>,
}

pub fn dir_depth(dir: &str) -> usize {
    if dir.is_empty() {
        0
    } else {
        dir.split('/').count()
    }
}

pub fn is_pitch_only_folder_name(name: &str) -> bool {
    let s = name.trim();
    if s.is_empty() {
        return false;
    }
    if parse_note_name(s).is_some() {
        return true;
    }
    // 「↑」「↓」「↑↑」「↓↓」のように音高矢印のみで構成されるフォルダ/サフィックスも音階扱い
    if s.chars().all(|c| matches!(c, '↑' | '↓')) {
        return true;
    }
    // 「高音囁きC5」「一番低い囁きG3」のように末尾に音階名だけが付いているフォルダも音階サブフォルダ扱い
    if s.chars().count() <= 16 && extract_note_from_text(s).is_some() {
        let lower = s.to_lowercase();
        let has_pitch_word = lower.contains("高音")
            || lower.contains("低音")
            || lower.contains("低く")
            || lower.contains("高く")
            || lower.contains("中音")
            || lower.contains("裏声")
            || lower.contains("出しやすい");
        if has_pitch_word {
            return true;
        }
    }
    false
}

pub fn find_matching_bank_root<'a>(rel_path: &str, bank_roots: &'a [BankRoot]) -> Option<&'a BankRoot> {
    let dir = match rel_path.rsplit_once('/') {
        Some((d, _)) => d,
        None => "",
    };
    let mut best: Option<&BankRoot> = None;
    for root in bank_roots {
        let rdir = root.dir.as_str();
        let matches = if rdir.is_empty() {
            true
        } else {
            dir.starts_with(rdir)
                && (dir.len() == rdir.len() || dir.as_bytes()[rdir.len()] == b'/')
        };
        if matches {
            match best {
                None => best = Some(root),
                Some(prev) if root.depth > prev.depth => best = Some(root),
                _ => {}
            }
        }
    }
    best
}

pub fn infer_emotion_name(rel_path: &str, ctx: &BankContext<'_>) -> String {
    // 1. 複数の character.txt / character.yaml がある統合音源では最長一致する音源ルートで分類
    if ctx.bank_roots.len() >= 2 {
        if let Some(matched) = find_matching_bank_root(rel_path, ctx.bank_roots) {
            if let Some(name) = &matched.name {
                if !name.trim().is_empty() {
                    return name.trim().to_string();
                }
            }
            let leaf = matched.dir.rsplit('/').next().unwrap_or(&matched.dir);
            if Some(matched.dir.as_str()) == ctx.main_bank_dir || leaf.is_empty() {
                return "通常".to_string();
            }
            return leaf.to_string();
        }
    }

    // 2. 単一 character.yaml + subbanks のラベル一致
    if !ctx.subbank_labels.is_empty() {
        let lower = rel_path.to_lowercase();
        for label in ctx.subbank_labels {
            if lower.contains(&label.to_lowercase()) {
                return label.clone();
            }
        }
    }

    // 3. prefix.map の接尾辞/接頭辞一致（ただし A4/C4/F4 のような音階名のみは表情として分けない）
    for rule in ctx.prefix_rules {
        if !rule.suffix.is_empty() && rel_path.contains(&rule.suffix) {
            let label = rule.suffix.trim_start_matches('_').trim();
            if !label.is_empty() && !is_pitch_only_folder_name(label) {
                return label.to_string();
            }
        }
        if !rule.prefix.is_empty() && rel_path.contains(&rule.prefix) {
            let label = rule.prefix.trim_end_matches('_').trim();
            if !label.is_empty() && !is_pitch_only_folder_name(label) {
                return label.to_string();
            }
        }
    }

    // 4. フォルダ名からのフォールバック（音階サブフォルダは親へ統合）
    let mut dir = parent_dir(rel_path);
    while !dir.is_empty() {
        let leaf = dir.rsplit('/').next().unwrap_or(&dir);
        if let Some(root) = ctx.root_folder_name {
            if leaf == root {
                return "通常".to_string();
            }
        }
        if is_pitch_only_folder_name(leaf) {
            dir = parent_dir(&dir);
            continue;
        }
        return leaf.to_string();
    }
    "通常".to_string()
}

pub fn is_breath_wav_path(rel_path: &str) -> bool {
    let lower = rel_path.to_lowercase();
    let segments: Vec<&str> = lower.split('/').collect();
    for (idx, seg) in segments.iter().enumerate() {
        if seg.contains("breath")
            || seg.contains("br_")
            || seg.contains("_br")
            || seg.contains("ブレス")
            || seg.contains("語尾息")
            || *seg == "息"
            || seg.contains("inhale")
            || seg.contains("exhale")
            || seg.contains("gasp")
        {
            return true;
        }
        // ファイル名単体の "br" / "br (2)" / "br2" 形式もブレス扱いとする
        if idx + 1 == segments.len() {
            let stem = seg.rsplit_once('.').map(|(s, _)| s).unwrap_or(seg).trim();
            if let Some(rest) = stem.strip_prefix("br") {
                if rest.is_empty()
                    || rest.chars().all(|c| {
                        c.is_ascii_digit()
                            || c.is_whitespace()
                            || matches!(c, '(' | ')' | '-' | '_' | '（' | '）')
                    })
                {
                    return true;
                }
            }
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pitch_arrow_only_folders_and_suffixes_are_merged() {
        assert!(is_pitch_only_folder_name("↑"));
        assert!(is_pitch_only_folder_name("↓"));
        assert!(is_pitch_only_folder_name("↑↑"));
        assert!(is_pitch_only_folder_name("↓↓"));
        assert!(is_pitch_only_folder_name(" ↓ "));
        assert!(!is_pitch_only_folder_name("囁き↓"));
        assert!(!is_pitch_only_folder_name("通常"));

        let rules = vec![PrefixMapRule {
            note: "B3".to_string(),
            prefix: String::new(),
            suffix: "↓".to_string(),
        }];
        let ctx = BankContext {
            bank_roots: &[],
            main_bank_dir: None,
            subbank_labels: &[],
            prefix_rules: &rules,
            root_folder_name: Some("りょくもSplash ver1.0"),
        };

        assert_eq!(infer_emotion_name("↓/あ↓.wav", &ctx), "通常");
        assert_eq!(infer_emotion_name("↑/あ↑.wav", &ctx), "通常");
        assert_eq!(infer_emotion_name("囁き/↓/あ↓.wav", &ctx), "囁き");
        assert_eq!(infer_emotion_name("あ↓.wav", &ctx), "通常");
    }
}
