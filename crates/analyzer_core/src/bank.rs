use crate::parser::{parent_dir, PrefixMapRule, SubbankRule};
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
    pub subbank_rules: &'a [SubbankRule],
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

    // 2. 単一 character.yaml + subbanks のルール一致（color優先 & 短いsuffixのcontains暴爆を防止）
    if !ctx.subbank_rules.is_empty() {
        let dir = parent_dir(rel_path);
        let dir_leaf_lower = dir.rsplit('/').next().unwrap_or(&dir).to_lowercase();
        let path_lower = rel_path.to_lowercase();

        // 2a. まず color 名そのものがフォルダ名やパスに含まれていれば最優先（例: growl_S- -> Growl, Evil_Whisper -> Evil_Whisper）
        let mut color_match: Option<(&str, usize)> = None;
        for rule in ctx.subbank_rules {
            if let Some(color) = rule.color.as_deref() {
                let c_trim = color.trim();
                if c_trim.is_empty() {
                    continue;
                }
                let c_lower = c_trim.to_lowercase();
                if dir_leaf_lower == c_lower
                    || (c_lower.chars().count() >= 3 && dir_leaf_lower.contains(&c_lower))
                    || (c_lower.chars().count() >= 4 && path_lower.contains(&c_lower))
                {
                    let score = c_lower.chars().count();
                    if color_match.map(|(_, s)| score > s).unwrap_or(true) {
                        color_match = Some((c_trim, score));
                    }
                }
            }
        }
        if let Some((color, _)) = color_match {
            return color.to_string();
        }

        // 2b. 次に suffix / prefix の完全一致・末尾一致（最長一致優先）。
        //     短い文字列（例: "E", "S", "S-"）が "Scream" や "Retake" の途中に誤爆しないようにする。
        let mut affix_match: Option<(String, usize)> = None;
        for rule in ctx.subbank_rules {
            if let Some(suf) = rule.suffix.as_deref() {
                let s_trim = suf.trim();
                let s_lower = s_trim.to_lowercase();
                if !s_lower.is_empty() {
                    let matched = dir_leaf_lower == s_lower
                        || (s_lower.chars().count() >= 2 && dir_leaf_lower.ends_with(&s_lower));
                    if matched {
                        let label = match rule.color.as_deref() {
                            Some(c) if !c.trim().is_empty() => c.trim().to_string(),
                            Some(_) => "通常".to_string(),
                            None => {
                                let clean = s_trim.trim_start_matches('_').trim();
                                if clean.is_empty() || is_pitch_only_folder_name(clean) {
                                    "通常".to_string()
                                } else {
                                    clean.to_string()
                                }
                            }
                        };
                        let score = s_lower.chars().count()
                            + if dir_leaf_lower == s_lower { 100 } else { 0 };
                        if affix_match.as_ref().map(|(_, s)| score > *s).unwrap_or(true) {
                            affix_match = Some((label, score));
                        }
                    }
                }
            }
            if let Some(pre) = rule.prefix.as_deref() {
                let p_trim = pre.trim();
                let p_lower = p_trim.to_lowercase();
                if !p_lower.is_empty() {
                    let matched = dir_leaf_lower == p_lower
                        || (p_lower.chars().count() >= 2 && dir_leaf_lower.starts_with(&p_lower));
                    if matched {
                        let label = match rule.color.as_deref() {
                            Some(c) if !c.trim().is_empty() => c.trim().to_string(),
                            Some(_) => "通常".to_string(),
                            None => {
                                let clean = p_trim.trim_end_matches('_').trim();
                                if clean.is_empty() || is_pitch_only_folder_name(clean) {
                                    "通常".to_string()
                                } else {
                                    clean.to_string()
                                }
                            }
                        };
                        let score = p_lower.chars().count()
                            + if dir_leaf_lower == p_lower { 100 } else { 0 };
                        if affix_match.as_ref().map(|(_, s)| score > *s).unwrap_or(true) {
                            affix_match = Some((label, score));
                        }
                    }
                }
            }
        }
        if let Some((label, _)) = affix_match {
            return label;
        }
    } else if !ctx.subbank_labels.is_empty() {
        let lower = rel_path.to_lowercase();
        for label in ctx.subbank_labels {
            if label.chars().count() >= 2 && lower.contains(&label.to_lowercase()) {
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

fn is_breath_folder_segment(seg: &str) -> bool {
    matches!(seg, "息" | "br" | "breath" | "breaths" | "無声" | "無声音")
        || seg.contains("breath")
        || seg.contains("br_")
        || seg.contains("_br")
        || seg.contains("ブレス")
        || seg.contains("語尾息")
        || seg.contains("語尾音")
        || seg.contains("息音素")
        || seg.contains("息継ぎ")
        || seg.contains("特殊音素")
        || seg.contains("吸い息")
        || seg.contains("吐き息")
        || seg.contains("無声音")
        || seg.contains("inhale")
        || seg.contains("exhale")
        || seg.contains("gasp")
        || seg.contains("sigh")
}

fn is_breath_file_stem(stem: &str) -> bool {
    let s = stem.trim();
    if s.is_empty() {
        return false;
    }
    if s.contains("breath")
        || s.contains("br_")
        || s.contains("_br")
        || s.contains("ブレス")
        || s.contains("語尾息")
        || s.contains("息音素")
        || s.contains("息継ぎ")
        || s.contains("息捨")
        || s.contains("息吸")
        || s.contains("吸い息")
        || s.contains("吐き息")
        || s.contains("inhale")
        || s.contains("exhale")
        || s.contains("gasp")
        || s.contains("sigh")
    {
        return true;
    }
    // 「あ吸あ吐」「あ吸か息」のような吸気・呼気セット録音
    if s.contains('吸') && (s.contains('吐') || s.contains('息')) {
        return true;
    }
    // 「P-03/息.wav」「aR息.wav」「息2.wav」などの単体/末尾ブレス表記
    if s.ends_with('息') {
        return true;
    }
    if let Some(rest) = s.strip_prefix('息') {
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
    // ファイル名先頭の "br" / "br (2)" / "br2" / "brスッ" / "brハァッ" 形式
    // （bright / brown 等を誤除外しないよう、直後が ASCII 英字のものは除外しない）
    if let Some(rest) = s.strip_prefix("br") {
        match rest.chars().next() {
            None => return true,
            Some(ch) if !ch.is_ascii_alphabetic() => return true,
            _ => {}
        }
    }
    false
}

pub fn is_breath_wav_path(rel_path: &str) -> bool {
    let lower = rel_path.to_lowercase();
    let segments: Vec<&str> = lower.split('/').collect();
    for (idx, seg) in segments.iter().enumerate() {
        if idx + 1 < segments.len() {
            if is_breath_folder_segment(seg) {
                return true;
            }
        } else {
            let stem = seg.rsplit_once('.').map(|(s, _)| s).unwrap_or(seg);
            if is_breath_file_stem(stem) {
                return true;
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
            subbank_rules: &[],
            prefix_rules: &rules,
            root_folder_name: Some("りょくもSplash ver1.0"),
        };

        assert_eq!(infer_emotion_name("↓/あ↓.wav", &ctx), "通常");
        assert_eq!(infer_emotion_name("↑/あ↑.wav", &ctx), "通常");
        assert_eq!(infer_emotion_name("囁き/↓/あ↓.wav", &ctx), "囁き");
        assert_eq!(infer_emotion_name("あ↓.wav", &ctx), "通常");
    }

    #[test]
    fn subbank_rules_map_colors_without_single_char_explosion() {
        let yaml = r#"
name: セツ・ソラ
subbanks:
- color: ""
  prefix: ""
  suffix: F3
- color: ""
  prefix: ""
  suffix: C4
- color: Evil_Whisper
  prefix: ""
  suffix: E
- color: Growl
  prefix: ""
  suffix: S-
- color: Scream
  prefix: ""
  suffix: S
- color: Weightless
  prefix: ""
  suffix: A4W
- color: Weightless
  prefix: ""
  suffix: C4W
"#;
        let meta = crate::parser::parse_character_yaml(yaml);
        assert_eq!(meta.subbank_rules.len(), 7);
        let ctx = BankContext {
            bank_roots: &[],
            main_bank_dir: None,
            subbank_labels: &meta.subbank_labels,
            subbank_rules: &meta.subbank_rules,
            prefix_rules: &[],
            root_folder_name: Some("Konpekinosora"),
        };

        // 通常音階は「通常」に統合
        assert_eq!(infer_emotion_name("F3/oto.ini", &ctx), "通常");
        assert_eq!(infer_emotion_name("C4/oto.ini", &ctx), "通常");
        // A4W / C4W は Weightless に統合
        assert_eq!(infer_emotion_name("A4W/oto.ini", &ctx), "Weightless");
        assert_eq!(infer_emotion_name("C4W/oto.ini", &ctx), "Weightless");
        // 1文字 suffix "E" が "Scream" や "FryScream" に誤爆しない
        assert_eq!(infer_emotion_name("Scream/oto.ini", &ctx), "Scream");
        assert_eq!(infer_emotion_name("FryScream/oto.ini", &ctx), "Scream");
        assert_eq!(infer_emotion_name("growl_S-/oto.ini", &ctx), "Growl");
        assert_eq!(infer_emotion_name("Evil_Whisper/oto.ini", &ctx), "Evil_Whisper");
    }

    #[test]
    fn breath_phoneme_and_inhale_paths_are_excluded() {
        // フォルダ規則（各実在ベンチ音源より）
        assert!(is_breath_wav_path("スザク-童歌-/息音素/oto.ini"));
        assert!(is_breath_wav_path("スザク-童歌-/息音素/あRいRうRえRおRんR.wav"));
        assert!(is_breath_wav_path("Mici4_VCV_Ver1.1/語尾音・息継ぎ音素/_あ吸あ吐.wav"));
        assert!(is_breath_wav_path("飯田ハルト/特殊音素/brスッ.wav"));
        assert!(is_breath_wav_path("Singer/息/a.wav"));
        assert!(is_breath_wav_path("Singer/br/a.wav"));
        assert!(is_breath_wav_path("音花桐花ver4.00/無声音/sh.wav"));
        // ファイル名規則（各実在ベンチ音源より）
        assert!(is_breath_wav_path("スザク-童歌-/息音素/吸い息.wav"));
        assert!(is_breath_wav_path("P-03/息.wav"));
        assert!(is_breath_wav_path("Singer/息2.wav"));
        assert!(is_breath_wav_path("Singer/吐き息.wav"));
        assert!(is_breath_wav_path("飯田ハルト/aR息.wav"));
        assert!(is_breath_wav_path("飯田ハルト/brスゥゥー.wav"));
        assert!(is_breath_wav_path("ふっきんちゃん/追加/br (2).wav"));
        assert!(is_breath_wav_path("榊っぽいぞ/A3/あ吸あ吐い吸い吐.wav"));
        assert!(is_breath_wav_path("Mici4/_あ＼か息捨.wav"));
        assert!(is_breath_wav_path("Mici4/_あ息吸.wav"));
        // 誤除外ガード（歌唱表情フォルダ名・英単語）
        assert!(!is_breath_wav_path("Singer/吐息/あ.wav"));
        assert!(!is_breath_wav_path("Singer/息遣い/あ.wav"));
        assert!(!is_breath_wav_path("Singer/Bright/a.wav"));
        assert!(!is_breath_wav_path("Singer/a.wav"));
    }
}
