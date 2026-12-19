pub mod classify;
pub mod dsp;
pub mod model;
pub mod parser;
pub mod pitch;

use std::collections::{BTreeMap, HashMap, HashSet};

use classify::{classify_voice, round1, round3};
use dsp::{decode_wav_mono, extract_audio_features, AudioFeatures};
use model::{
    AnalysisInput, AnalysisOutput, AnalysisSummary, AnomalyCode, AnomalyItem, AnomalySeverity,
    BipolarBars, EmotionSummary, RadarMetrics,
};
use parser::{
    check_missing_wavs, decode_text_auto, join_path, normalize_rel_path, parent_dir,
    parse_character_txt, parse_character_yaml, parse_oto_ini, parse_prefix_map, parse_wav_header,
    validate_wav_header, OtoEntry, PrefixMapRule,
};
use pitch::{
    analyze_frq, extract_note_from_text, hz_to_midi, median, midi_to_hz, midi_to_note_name,
    parse_frq, parse_note_name,
};

#[derive(Debug, Clone)]
struct BankRoot {
    dir: String,
    depth: usize,
    name: Option<String>,
    image_path: Option<String>,
}

fn dir_depth(dir: &str) -> usize {
    if dir.is_empty() {
        0
    } else {
        dir.split('/').count()
    }
}

fn is_pitch_only_folder_name(name: &str) -> bool {
    let s = name.trim();
    if s.is_empty() {
        return false;
    }
    if parse_note_name(s).is_some() {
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

fn find_matching_bank_root<'a>(rel_path: &str, bank_roots: &'a [BankRoot]) -> Option<&'a BankRoot> {
    let dir = parent_dir(rel_path);
    let mut best: Option<&BankRoot> = None;
    for root in bank_roots {
        let matches = if root.dir.is_empty() {
            true
        } else {
            dir == root.dir || dir.starts_with(&format!("{}/", root.dir))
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

fn infer_emotion_name(
    rel_path: &str,
    bank_roots: &[BankRoot],
    main_bank_dir: Option<&str>,
    subbank_labels: &[String],
    prefix_rules: &[PrefixMapRule],
    root_folder_name: Option<&str>,
) -> String {
    // 1. 複数の character.txt / character.yaml がある統合音源では最長一致する音源ルートで分類
    if bank_roots.len() >= 2 {
        if let Some(matched) = find_matching_bank_root(rel_path, bank_roots) {
            if let Some(name) = &matched.name {
                if !name.trim().is_empty() {
                    return name.trim().to_string();
                }
            }
            let leaf = matched.dir.rsplit('/').next().unwrap_or(&matched.dir);
            if Some(matched.dir.as_str()) == main_bank_dir || leaf.is_empty() {
                return "通常".to_string();
            }
            return leaf.to_string();
        }
    }

    // 2. 単一 character.yaml + subbanks のラベル一致
    let lower = rel_path.to_lowercase();
    for label in subbank_labels {
        if lower.contains(&label.to_lowercase()) {
            return label.clone();
        }
    }

    // 3. prefix.map の接尾辞/接頭辞一致（ただし A4/C4/F4 のような音階名のみは表情として分けない）
    for rule in prefix_rules {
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
        if let Some(root) = root_folder_name {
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

fn is_breath_wav_path(rel_path: &str) -> bool {
    let lower = rel_path.to_lowercase();
    for seg in lower.split('/') {
        if seg.contains("breath")
            || seg.contains("br_")
            || seg.contains("_br")
            || seg.contains("ブレス")
            || seg.contains("語尾息")
            || seg == "息"
            || seg.contains("inhale")
            || seg.contains("exhale")
            || seg.contains("gasp")
        {
            return true;
        }
    }
    false
}

fn stem_key(path: &str) -> String {
    let normalized = normalize_rel_path(path).to_lowercase();
    normalized
        .rsplit_once('.')
        .map(|(stem, _)| stem.to_string())
        .unwrap_or(normalized)
}

fn frq_to_wav_stem_key(frq_path: &str) -> String {
    let lower = normalize_rel_path(frq_path).to_lowercase();
    if let Some(stripped) = lower.strip_suffix("_wav.frq") {
        return stripped.to_string();
    }
    if let Some(stripped) = lower.strip_suffix(".frq") {
        if let Some(inner) = stripped.strip_suffix(".wav") {
            return inner.to_string();
        }
        return stripped.to_string();
    }
    lower
}

fn average_bipolar(list: &[BipolarBars]) -> BipolarBars {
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

pub fn analyze_voice_pack(input: &AnalysisInput) -> AnalysisOutput {
    let mut anomalies: Vec<AnomalyItem> = Vec::new();
    let mut warnings: Vec<String> = Vec::new();
    let mut encoding_fallbacks: Vec<String> = Vec::new();
    let mut oto_entries: Vec<OtoEntry> = Vec::new();
    let mut prefix_rules: Vec<PrefixMapRule> = Vec::new();
    let mut singer_name: Option<String> = None;
    let mut main_image_path: Option<String> = None;
    let mut subbank_labels: Vec<String> = Vec::new();
    let mut bank_roots_map: BTreeMap<String, BankRoot> = BTreeMap::new();

    // ルートフォルダ名を最初のファイルパスから推定
    let root_folder_name: Option<String> = input
        .files
        .first()
        .map(|f| normalize_rel_path(&f.path))
        .and_then(|p| p.split('/').next().map(|s| s.to_string()))
        .filter(|s| !s.contains('.'));

    let mut existing_wav_keys: HashSet<String> = HashSet::new();
    let mut frq_f0_by_stem: HashMap<String, f64> = HashMap::new();
    let mut frq_instability_by_stem: HashMap<String, f64> = HashMap::new();
    let mut total_frq_count = 0usize;
    let mut total_wav_count = 0usize;

    // 1st pass: メタデータ・設定・.frq・WAV存在一覧を集める
    for file in &input.files {
        let norm_path = normalize_rel_path(&file.path);
        let lower = norm_path.to_lowercase();
        let file_name = lower.rsplit('/').next().unwrap_or(&lower);

        if file_name == "character.yaml" || file_name == "character.yml" {
            let dec = decode_text_auto(&file.bytes);
            if dec.used_shift_jis {
                encoding_fallbacks.push(norm_path.clone());
            }
            let meta = parse_character_yaml(&dec.text);
            let dir = parent_dir(&norm_path);
            let entry = bank_roots_map.entry(dir.clone()).or_insert_with(|| BankRoot {
                depth: dir_depth(&dir),
                dir: dir.clone(),
                name: None,
                image_path: None,
            });
            if meta.name.is_some() {
                entry.name = meta.name.clone();
            }
            if let Some(img) = meta.image {
                entry.image_path = Some(join_path(&dir, &img));
            }
            for label in meta.subbank_labels {
                if !subbank_labels.contains(&label) {
                    subbank_labels.push(label);
                }
            }
        } else if file_name == "character.txt" {
            let dec = decode_text_auto(&file.bytes);
            if dec.used_shift_jis {
                encoding_fallbacks.push(norm_path.clone());
            }
            let meta = parse_character_txt(&dec.text);
            let dir = parent_dir(&norm_path);
            let entry = bank_roots_map.entry(dir.clone()).or_insert_with(|| BankRoot {
                depth: dir_depth(&dir),
                dir: dir.clone(),
                name: None,
                image_path: None,
            });
            if entry.name.is_none() && meta.name.is_some() {
                entry.name = meta.name;
            }
            if entry.image_path.is_none() {
                if let Some(img) = meta.image {
                    entry.image_path = Some(join_path(&dir, &img));
                }
            }
        } else if file_name == "prefix.map" {
            let dec = decode_text_auto(&file.bytes);
            if dec.used_shift_jis {
                encoding_fallbacks.push(norm_path.clone());
            }
            prefix_rules.extend(parse_prefix_map(&dec.text));
        } else if file_name == "oto.ini" {
            let dec = decode_text_auto(&file.bytes);
            if dec.used_shift_jis {
                encoding_fallbacks.push(norm_path.clone());
            }
            let (entries, mut oto_anomalies) = parse_oto_ini(&norm_path, &dec.text);
            oto_entries.extend(entries);
            anomalies.append(&mut oto_anomalies);
        } else if lower.ends_with(".frq") {
            total_frq_count += 1;
            match parse_frq(&file.bytes) {
                Ok(frq) => {
                    let res = analyze_frq(&norm_path, &frq);
                    let key = frq_to_wav_stem_key(&norm_path);
                    if res.median_f0 > 0.0 {
                        frq_f0_by_stem.insert(key.clone(), res.median_f0);
                    }
                    frq_instability_by_stem.insert(key, res.instability);
                    anomalies.extend(res.anomalies);
                }
                Err(err) => {
                    warnings.push(format!("{} の解析をスキップ: {}", norm_path, err));
                }
            }
        } else if lower.ends_with(".wav") {
            total_wav_count += 1;
            existing_wav_keys.insert(lower);
        }
    }

    if !encoding_fallbacks.is_empty() {
        warnings.push(format!(
            "Shift_JIS フォールバックで {} 件の設定ファイルをデコードしました",
            encoding_fallbacks.len()
        ));
    }

    let mut bank_roots: Vec<BankRoot> = bank_roots_map.into_values().collect();
    bank_roots.sort_by(|a, b| a.depth.cmp(&b.depth).then_with(|| a.dir.cmp(&b.dir)));
    let main_bank_dir = bank_roots.first().map(|b| b.dir.clone());
    if let Some(main_bank) = bank_roots.first() {
        if singer_name.is_none() {
            singer_name = main_bank.name.clone();
        }
        if main_image_path.is_none() {
            main_image_path = main_bank.image_path.clone();
        }
    }
    if main_image_path.is_none() {
        main_image_path = bank_roots.iter().find_map(|b| b.image_path.clone());
    }

    // 参照切れチェック
    if !oto_entries.is_empty() {
        anomalies.extend(check_missing_wavs(&oto_entries, &existing_wav_keys));
    }

    // oto.ini が存在する音源パックでは、oto.ini に登録されたWAVのみを解析対象として
    // カラオケ・インスト・サンプルソング等の同梱資料WAVによる音域・声質の汚染を防ぐ
    let referenced_wav_keys: HashSet<String> = oto_entries
        .iter()
        .map(|e| e.resolved_wav_key.clone())
        .collect();

    // 表情ごとに情報を集約
    struct EmotionBucket {
        entry_count: usize,
        midi_values: Vec<f64>,
        hz_values: Vec<f64>,
        instabilities: Vec<f64>,
        features: Vec<AudioFeatures>,
        sampled_wavs: usize,
    }

    let mut buckets: BTreeMap<String, EmotionBucket> = BTreeMap::new();
    let sample_limit = input.wav_sample_limit_per_emotion.max(1);
    let mut sampled_wav_count = 0usize;

    // oto.ini エントリからの音階・件数情報（ブレス専用フォルダは表情バケットを作らない）
    for entry in &oto_entries {
        if is_breath_wav_path(&entry.oto_path) || is_breath_wav_path(&entry.wav_filename) {
            continue;
        }
        let emo = infer_emotion_name(
            &entry.oto_path,
            &bank_roots,
            main_bank_dir.as_deref(),
            &subbank_labels,
            &prefix_rules,
            root_folder_name.as_deref(),
        );
        let bucket = buckets.entry(emo).or_insert_with(|| EmotionBucket {
            entry_count: 0,
            midi_values: Vec::new(),
            hz_values: Vec::new(),
            instabilities: Vec::new(),
            features: Vec::new(),
            sampled_wavs: 0,
        });
        bucket.entry_count += 1;
        if let Some(midi) = extract_note_from_text(&entry.alias)
            .or_else(|| extract_note_from_text(&entry.wav_filename))
            .or_else(|| extract_note_from_text(&parent_dir(&entry.oto_path)))
        {
            bucket.midi_values.push(midi);
        }
    }

    // prefix.map 由来の音階レンジも補強
    let prefix_midis: Vec<f64> = prefix_rules
        .iter()
        .filter_map(|r| parse_note_name(&r.note))
        .collect();

    // 2nd pass: 全WAVのヘッダ検証 & 抜粋WAVのDSP特徴量抽出
    for file in &input.files {
        let norm_path = normalize_rel_path(&file.path);
        let lower = norm_path.to_lowercase();
        if !lower.ends_with(".wav") {
            continue;
        }
        if !referenced_wav_keys.is_empty() && !referenced_wav_keys.contains(&lower) {
            continue;
        }
        let header = match parse_wav_header(&file.bytes) {
            Ok(h) => h,
            Err(err) => {
                warnings.push(format!("{} のWAVヘッダ解析失敗: {}", norm_path, err));
                continue;
            }
        };
        if let Some(mismatch) = validate_wav_header(&norm_path, &header) {
            anomalies.push(mismatch);
        }

        // ブレス・息ノイズ専用WAV/フォルダは表情バケット・DSP抜粋から除外する
        if is_breath_wav_path(&norm_path) {
            continue;
        }

        let emo = infer_emotion_name(
            &norm_path,
            &bank_roots,
            main_bank_dir.as_deref(),
            &subbank_labels,
            &prefix_rules,
            root_folder_name.as_deref(),
        );
        let bucket = buckets.entry(emo).or_insert_with(|| EmotionBucket {
            entry_count: 0,
            midi_values: Vec::new(),
            hz_values: Vec::new(),
            instabilities: Vec::new(),
            features: Vec::new(),
            sampled_wavs: 0,
        });

        let stem = stem_key(&norm_path);
        if let Some(&f0) = frq_f0_by_stem.get(&stem) {
            bucket.hz_values.push(f0);
            let midi = hz_to_midi(f0);
            if (40.0..=90.0).contains(&midi) {
                bucket.midi_values.push(midi);
            }
            if let Some(expected_midi) = extract_note_from_text(&norm_path) {
                let diff = (midi - expected_midi).abs();
                if diff >= 9.5 {
                    anomalies.push(AnomalyItem {
                        severity: AnomalySeverity::Warn,
                        code: AnomalyCode::FrqOctave,
                        path: norm_path.clone(),
                        alias: None,
                        detail: format!(
                            "期待音階 {} に対して .frq 中央F0 が {} ({:.1}Hz) と {:.1} 半音ズレています",
                            midi_to_note_name(expected_midi),
                            midi_to_note_name(midi),
                            f0,
                            diff
                        ),
                    });
                }
            }
        } else if let Some(midi) = extract_note_from_text(&norm_path) {
            bucket.midi_values.push(midi);
        }
        if let Some(&inst) = frq_instability_by_stem.get(&stem) {
            bucket.instabilities.push(inst);
        }

        // DSP抜粋上限チェック（Worker側が各音階・サブフォルダから均等選抜したWAVを優先的に全て解析する）
        if file.header_only || bucket.sampled_wavs >= sample_limit.saturating_mul(8).max(24) {
            continue;
        }
        if let Some(samples) = decode_wav_mono(&file.bytes, &header) {
            let frq_hint = frq_f0_by_stem.get(&stem).copied();
            if let Some(feat) = extract_audio_features(&samples, header.sample_rate as f64, frq_hint)
            {
                if feat.estimated_f0 > 40.0 && feat.estimated_f0 < 1600.0 {
                    bucket.hz_values.push(feat.estimated_f0);
                    let midi = hz_to_midi(feat.estimated_f0);
                    if (40.0..=90.0).contains(&midi) {
                        bucket.midi_values.push(midi);
                    }
                }
                bucket.features.push(feat);
                bucket.sampled_wavs += 1;
                sampled_wav_count += 1;
            }
        }
    }

    if buckets.is_empty() {
        warnings.push("解析対象のWAV / oto.ini が見つかりませんでした".to_string());
        let default_bipolar = BipolarBars::default();
        let default_radar = RadarMetrics::default();
        return AnalysisOutput {
            singer_name: singer_name
                .or(root_folder_name)
                .unwrap_or_else(|| "Unnamed Singer".to_string()),
            emotions: Vec::new(),
            classification: classify_voice(&default_bipolar, &default_radar),
            anomalies,
            warnings,
            main_image_path,
            summary: Some(AnalysisSummary {
                total_wav_count,
                sampled_wav_count,
                total_frq_count,
                total_oto_entries: oto_entries.len(),
                encoding_fallbacks,
            }),
        };
    }

    // 表情ごとの bipolar と radar を計算
    let mut temp_emotions: Vec<(String, f64, f64, f64, usize, BipolarBars, RadarMetrics)> =
        Vec::new();

    for (name, mut bucket) in buckets {
        // 外れ値（オクターブ飛び.frqやファイル名誤検出）をそのまま端値にしないようパーセンタイルで範囲推定
        let mut midi_pool: Vec<f64> = bucket
            .midi_values
            .into_iter()
            .filter(|m| m.is_finite() && (40.0..=90.0).contains(m))
            .collect();
        if midi_pool.is_empty() && !prefix_midis.is_empty() {
            midi_pool = prefix_midis.clone();
        }
        let (min_midi, max_midi, med_midi) = if !midi_pool.is_empty() {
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
        } else {
            (55.0, 74.0, 64.0)
        };

        let median_hz = if !bucket.hz_values.is_empty() {
            median(&mut bucket.hz_values)
        } else {
            midi_to_hz(med_midi)
        };

        let (pitch_band, texture, clarity, brightness, attack, power, crispness, focus) = if !bucket.features.is_empty() {
            let fn_cnt = bucket.features.len() as f64;
            let avg_hnr = bucket.features.iter().map(|f| f.hnr_approx).sum::<f64>() / fn_cnt;
            let avg_cent = bucket
                .features
                .iter()
                .map(|f| f.spectral_centroid_hz)
                .sum::<f64>()
                / fn_cnt;
            let avg_attack = bucket.features.iter().map(|f| f.attack_slope).sum::<f64>() / fn_cnt;
            let avg_tilt = bucket
                .features
                .iter()
                .map(|f| f.spectral_tilt_db)
                .sum::<f64>()
                / fn_cnt;

            // 外れ値WAV1本で結果が潰れないよう、各特徴量は中央値ベースで算出する
            let mut rms_vals: Vec<f64> = bucket.features.iter().map(|f| f.rms_mean).collect();
            let mut peak_vals: Vec<f64> = bucket.features.iter().map(|f| f.rms_peak).collect();
            let mut hh_vals: Vec<f64> = bucket
                .features
                .iter()
                .map(|f| f.high_harmonic_ratio)
                .collect();
            let mut tilt_vals: Vec<f64> = bucket
                .features
                .iter()
                .map(|f| f.spectral_tilt_db)
                .collect();
            let mut hnr_vals: Vec<f64> = bucket.features.iter().map(|f| f.hnr_approx).collect();
            let mut h1h2_vals: Vec<f64> = bucket.features.iter().map(|f| f.h1_h2_db).collect();
            let mut sfm_vals: Vec<f64> = bucket
                .features
                .iter()
                .map(|f| f.spectral_flatness)
                .collect();
            let mut period_vals: Vec<f64> =
                bucket.features.iter().map(|f| f.periodicity).collect();
            let mut body_vals: Vec<f64> =
                bucket.features.iter().map(|f| f.body_ratio_db).collect();
            let med_rms = median(&mut rms_vals);
            let med_peak = median(&mut peak_vals);
            let med_hh = median(&mut hh_vals);
            let med_tilt = median(&mut tilt_vals);
            let med_hnr = median(&mut hnr_vals);
            let med_h1h2 = median(&mut h1h2_vals);
            let med_sfm = median(&mut sfm_vals);
            let med_period = median(&mut period_vals);
            let med_body = median(&mut body_vals);

            // 0) 声の厚み (pitch_bandスロット): 収録音階(F0)の帯域跨ぎを避け、
            //    低次倍音(H2-H3)に対する中高域倍音(H4-H8)のF0相対比から声質の重さ・軽さを算出する
            let p_band = ((med_body + 12.0) / 12.0).clamp(-1.0, 1.0);

            // 1) 息 / 芯 (texture): H1-H2（基音過多＝息、第2倍音優位＝芯）+ スペクトル傾斜 + 周期性
            //    H1-H2: +10dB -> -1.0 (息/エアリー), -6dB -> +1.0 (芯/ソリッド)
            let h1h2_core = ((2.0 - med_h1h2) / 10.0).clamp(-1.0, 1.0);
            let tilt_core = ((med_tilt + 14.0) / 12.0).clamp(-1.0, 1.0);
            let period_core = ((med_period - 0.58) / 0.30).clamp(-1.0, 1.0);
            let tex = (h1h2_core * 0.50 + tilt_core * 0.25 + period_core * 0.25).clamp(-1.0, 1.0);

            // 2) ハスキー / クリア (clarity): 狭帯域HNR + スペクトル平坦度(SFM)
            //    実測中央（HNR≈0.54, SFM≈0.032）を0基準に置き、上位層の張り付き(+0.60団子)を解消する
            let hnr_clr = ((med_hnr - 0.54) / 0.28).clamp(-1.0, 1.0);
            let sfm_clr = (1.0 - (med_sfm / 0.064).clamp(0.0, 1.0) * 2.0).clamp(-1.0, 1.0);
            let clr = (hnr_clr * 0.55 + sfm_clr * 0.45).clamp(-1.0, 1.0);

            // 3) 明暗 (brightness): 振幅(m)重みの500-4500Hz重心(中央1600Hz)と広め幅のtiltで
            //    素直な声質は中央付近、低重心(男声等)はダーク側、エッジ強めはブライト側に自然分布させる
            let cent_norm = ((avg_cent - 1600.0) / 400.0).clamp(-1.0, 1.0);
            let tilt_norm = ((avg_tilt + 15.0) / 14.0).clamp(-1.0, 1.0);
            let bri = (cent_norm * 0.72 + tilt_norm * 0.28).clamp(-1.0, 1.0);

            // レーダーの「キレ」計算も振幅重み重心ベースの明暗スケールに揃える
            let bri_for_radar = bri;

            // レーダー新基準: 絶対音量(dB)・音階数・表情数・.frq異常ペナルティに依存しない声質5軸
            // - ハリ (power): 芯(H1-H2) + 高域倍音密度 + 高域傾斜 + 相対ダイナミクス(peak/rms)
            //   実音源の分布が0.20〜0.95に自然に広がり、張りの強い代表音源が0.70前後〜上位が0.85+に届くよう写像する
            let core_norm = ((h1h2_core + 1.0) * 0.5).clamp(0.0, 1.0);
            let hh_norm = (med_hh * 1.65).clamp(0.0, 1.0);
            let tilt_pwr = ((med_tilt + 18.0) / 16.0).clamp(0.0, 1.0);
            let crest_ratio = (med_peak / med_rms.max(1e-5)).clamp(1.0, 6.0);
            let dyn_norm = ((crest_ratio - 1.0) / 3.0).clamp(0.0, 1.0);
            let raw_pwr = (core_norm * 0.34 + hh_norm * 0.26 + tilt_pwr * 0.25 + dyn_norm * 0.15)
                .clamp(0.0, 1.0);
            let pwr = raw_pwr.powf(0.42).clamp(0.18, 0.96);

            // - キレ (expression_spanスロット): ハリ(芯・張り) + 声の抜け(brightness) + 高域倍音 + 局所立ち上がり
            //   代表的なキレ系音源が0.72〜0.80付近に立ち、さらに鋭い音源にも0.85〜0.96の伸びしろを残す
            let atk_norm = ((avg_attack + 1.0) * 0.5).clamp(0.0, 1.0);
            let bri_norm = ((bri_for_radar + 1.0) * 0.5).clamp(0.0, 1.0);
            let raw_crp = (pwr * 0.45 + bri_norm * 0.35 + hh_norm * 0.12 + atk_norm * 0.08)
                .clamp(0.0, 1.0);
            let crp = ((raw_crp - 0.14) / 0.60).clamp(0.18, 0.96);

            // - 安定 (low_range_fitスロット): 周期性 + 調波性（.frq有無で不公平にしない）
            let period_stab = ((med_period - 0.30) / 0.58).clamp(0.0, 1.0);
            let hnr_stab = ((avg_hnr - 0.18) / 0.62).clamp(0.0, 1.0);
            let foc = (period_stab * 0.60 + hnr_stab * 0.40).clamp(0.0, 1.0);

            (p_band, tex, clr, bri, avg_attack.clamp(-1.0, 1.0), pwr, crp, foc)
        } else {
            (0.0, 0.0, 0.0, 0.0, 0.0, 0.50, 0.50, 0.50)
        };

        let bipolar = BipolarBars {
            pitch_band: round3(pitch_band),
            texture: round3(texture),
            clarity: round3(clarity),
            brightness: round3(brightness),
            attack: round3(attack),
        };

        // - 澄み (high_range_fitスロット): clarity [-1, 1] -> [0, 1] 相当
        let clarity_radar = ((clarity + 1.0) * 0.5).clamp(0.0, 1.0);

        // - 個性 (quirk): バイポーラ5軸の「中央(0)」からの距離 + 一点突破の最大軸振れ幅
        let axes = [
            bipolar.pitch_band.abs(),
            bipolar.texture.abs(),
            bipolar.clarity.abs(),
            bipolar.brightness.abs(),
            bipolar.attack.abs(),
        ];
        let dist_from_center = axes.iter().map(|v| v * v).sum::<f64>().sqrt();
        let max_axis = axes.iter().cloned().fold(0.0_f64, f64::max);
        let uniqueness = ((dist_from_center / 1.95).clamp(0.0, 1.0) * 0.60
            + (max_axis * 0.85).clamp(0.0, 1.0) * 0.40)
            .clamp(0.15, 0.96);

        let radar = RadarMetrics {
            power: round3(power),
            quirk: round3(uniqueness),
            high_range_fit: round3(clarity_radar),
            low_range_fit: round3(focus),
            expression_span: round3(crispness),
        };

        let entry_count = if bucket.entry_count > 0 {
            bucket.entry_count
        } else {
            bucket.sampled_wavs.max(1)
        };

        temp_emotions.push((name, min_midi, max_midi, median_hz, entry_count, bipolar, radar));
    }

    let emotions: Vec<EmotionSummary> = temp_emotions
        .into_iter()
        .map(|(name, min_midi, max_midi, median_hz, entry_count, bipolar, radar)| {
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
        })
        .collect();

    // 選択表情があればそのスコアを、なければ全表情平均で分類
    let base_bipolar = input
        .selected_emotion
        .as_deref()
        .and_then(|sel| emotions.iter().find(|e| e.name == sel))
        .map(|e| e.bipolar)
        .unwrap_or_else(|| {
            let list: Vec<BipolarBars> = emotions.iter().map(|e| e.bipolar).collect();
            average_bipolar(&list)
        });

    let base_radar = if let Some(sel) = input.selected_emotion.as_deref() {
        emotions
            .iter()
            .find(|e| e.name == sel)
            .map(|e| e.radar)
            .unwrap_or_default()
    } else {
        let n = emotions.len() as f64;
        RadarMetrics {
            power: round3(emotions.iter().map(|e| e.radar.power).sum::<f64>() / n),
            quirk: round3(emotions.iter().map(|e| e.radar.quirk).sum::<f64>() / n),
            high_range_fit: round3(
                emotions.iter().map(|e| e.radar.high_range_fit).sum::<f64>() / n,
            ),
            low_range_fit: round3(
                emotions.iter().map(|e| e.radar.low_range_fit).sum::<f64>() / n,
            ),
            expression_span: round3(
                emotions.iter().map(|e| e.radar.expression_span).sum::<f64>() / n,
            ),
        }
    };

    let classification = classify_voice(&base_bipolar, &base_radar);

    let resolved_name = singer_name
        .or(root_folder_name)
        .unwrap_or_else(|| "Unnamed Singer".to_string());

    AnalysisOutput {
        singer_name: resolved_name,
        emotions,
        classification,
        anomalies,
        warnings,
        main_image_path,
        summary: Some(AnalysisSummary {
            total_wav_count,
            sampled_wav_count,
            total_frq_count,
            total_oto_entries: oto_entries.len(),
            encoding_fallbacks,
        }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use encoding_rs::SHIFT_JIS;
    use model::{AnomalyCode, FileEntryInput};
    use std::f64::consts::PI;

    fn make_wav_bytes(sample_rate: u32, bits: u16, channels: u16, freq_hz: f64, frames: usize) -> Vec<u8> {
        let bytes_per_sample = (bits / 8) as usize;
        let block_align = channels * (bits / 8);
        let byte_rate = sample_rate * block_align as u32;
        let data_len = frames * channels as usize * bytes_per_sample;

        let mut buf = Vec::with_capacity(44 + data_len);
        buf.extend_from_slice(b"RIFF");
        buf.extend_from_slice(&((36 + data_len) as u32).to_le_bytes());
        buf.extend_from_slice(b"WAVE");
        buf.extend_from_slice(b"fmt ");
        buf.extend_from_slice(&16u32.to_le_bytes());
        buf.extend_from_slice(&1u16.to_le_bytes()); // PCM
        buf.extend_from_slice(&channels.to_le_bytes());
        buf.extend_from_slice(&sample_rate.to_le_bytes());
        buf.extend_from_slice(&byte_rate.to_le_bytes());
        buf.extend_from_slice(&block_align.to_le_bytes());
        buf.extend_from_slice(&bits.to_le_bytes());
        buf.extend_from_slice(b"data");
        buf.extend_from_slice(&(data_len as u32).to_le_bytes());

        for i in 0..frames {
            let t = i as f64 / sample_rate as f64;
            let env = (t / 0.02).min(1.0);
            let sample = (env * (0.65 * (2.0 * PI * freq_hz * t).sin()
                + 0.25 * (2.0 * PI * freq_hz * 2.0 * t).sin()))
            .clamp(-1.0, 1.0);
            for _ in 0..channels {
                if bits == 16 {
                    let s = (sample * 32767.0) as i16;
                    buf.extend_from_slice(&s.to_le_bytes());
                } else {
                    buf.push(((sample + 1.0) * 127.5) as u8);
                }
            }
        }
        buf
    }

    fn make_frq_bytes(f0_amp_pairs: &[(f64, f64)]) -> Vec<u8> {
        let mut buf = Vec::with_capacity(40 + f0_amp_pairs.len() * 16);
        buf.extend_from_slice(b"FREQ0003");
        buf.extend_from_slice(&256i32.to_le_bytes());
        buf.extend_from_slice(&440.0f64.to_le_bytes());
        buf.extend_from_slice(&[0u8; 16]);
        buf.extend_from_slice(&(f0_amp_pairs.len() as i32).to_le_bytes());
        for &(f0, amp) in f0_amp_pairs {
            buf.extend_from_slice(&f0.to_le_bytes());
            buf.extend_from_slice(&amp.to_le_bytes());
        }
        buf
    }

    #[test]
    fn test_oto_shift_jis_and_anomalies() {
        let text = "a_A3.wav=あA3,10,50,-100,20,5\na_A3.wav=あA3,12,50,-100,20,5\nmissing.wav=いA3,10,50,-100,20,5\n";
        let (sjis_bytes, _, _) = SHIFT_JIS.encode(text);
        let input = AnalysisInput {
            files: vec![
                FileEntryInput {
                    path: "MySinger/oto.ini".to_string(),
                    bytes: sjis_bytes.into_owned(),
                    header_only: false,
                },
                FileEntryInput {
                    path: "MySinger/a_A3.wav".to_string(),
                    bytes: make_wav_bytes(44100, 16, 1, 220.0, 4096),
                    header_only: false,
                },
            ],
            selected_emotion: None,
            wav_sample_limit_per_emotion: 3,
        };
        let out = analyze_voice_pack(&input);
        assert!(out
            .anomalies
            .iter()
            .any(|a| a.code == AnomalyCode::DupAlias));
        assert!(out
            .anomalies
            .iter()
            .any(|a| a.code == AnomalyCode::MissingFile));
        assert!(!out.warnings.is_empty());
    }

    #[test]
    fn test_frq_octave_jump_and_silence_detection() {
        let mut pairs = Vec::new();
        for _ in 0..8 {
            pairs.push((440.0, 10.0));
        }
        // オクターブ飛び & 急激ジャンプ
        pairs.push((920.0, 10.0));
        pairs.push((925.0, 10.0));
        pairs.push((922.0, 10.0));
        for _ in 0..8 {
            pairs.push((440.0, 10.0));
        }
        // 無音域での誤検出
        for _ in 0..6 {
            pairs.push((220.0, 0.01));
        }
        let frq_bytes = make_frq_bytes(&pairs);
        let frq = parse_frq(&frq_bytes).expect("frq parse failed");
        let summary = analyze_frq("test.frq", &frq);

        assert!(summary
            .anomalies
            .iter()
            .any(|a| a.code == AnomalyCode::FrqOctave));
        assert!(summary
            .anomalies
            .iter()
            .any(|a| a.code == AnomalyCode::FrqJump));
        assert!(summary
            .anomalies
            .iter()
            .any(|a| a.code == AnomalyCode::FrqSilence));
    }

    #[test]
    fn test_wav_mismatch_and_classification() {
        let input = AnalysisInput {
            files: vec![
                FileEntryInput {
                    path: "TestLib/character.yaml".to_string(),
                    bytes: b"name: Otoinica Demo\nsubbanks:\n  - suffix: _Strong\n".to_vec(),
                    header_only: false,
                },
                FileEntryInput {
                    path: "TestLib/a_C5.wav".to_string(),
                    bytes: make_wav_bytes(22050, 16, 2, 523.25, 4096),
                    header_only: false,
                },
                FileEntryInput {
                    path: "TestLib/_Strong/a_G5.wav".to_string(),
                    bytes: make_wav_bytes(44100, 16, 1, 783.99, 4096),
                    header_only: false,
                },
            ],
            selected_emotion: None,
            wav_sample_limit_per_emotion: 3,
        };
        let out = analyze_voice_pack(&input);
        assert_eq!(out.singer_name, "Otoinica Demo");
        assert_eq!(out.emotions.len(), 2);
        assert!(out
            .anomalies
            .iter()
            .any(|a| a.code == AnomalyCode::WavMismatch));
        assert!(out.classification.primary.len() == 2);
        assert!(out.classification.confidence > 0.0);
    }

    #[test]
    fn test_pitch_conversions() {
        assert_eq!(parse_note_name("A4"), Some(69.0));
        assert_eq!(parse_note_name("C#3"), Some(49.0));
        assert_eq!(midi_to_note_name(69.0), "A4");
        assert!((hz_to_midi(440.0) - 69.0).abs() < 1e-6);
        assert_eq!(extract_note_from_text("あ_F#4_強"), Some(66.0));
    }

    #[test]
    fn test_multi_bank_nested_pitch_folders_and_main_image() {
        let input = AnalysisInput {
            files: vec![
                FileEntryInput {
                    path: "サンプル音源-通常連続音1.1/character.txt".to_string(),
                    bytes: b"name=SampleMain\nimage=main.jpg\n".to_vec(),
                    header_only: false,
                },
                FileEntryInput {
                    path: "サンプル音源-通常連続音1.1/C5/a.wav".to_string(),
                    bytes: make_wav_bytes(44100, 16, 1, 523.25, 2048),
                    header_only: false,
                },
                FileEntryInput {
                    path: "サンプル音源-通常連続音1.1/通常連続音1.1/a.wav".to_string(),
                    bytes: make_wav_bytes(44100, 16, 1, 440.0, 2048),
                    header_only: false,
                },
                FileEntryInput {
                    path: "サンプル音源-通常連続音1.1/凛々しい/character.txt".to_string(),
                    bytes: b"name=SampleCool\nimage=cool.jpg\n".to_vec(),
                    header_only: false,
                },
                FileEntryInput {
                    path: "サンプル音源-通常連続音1.1/凛々しい/C5/a.wav".to_string(),
                    bytes: make_wav_bytes(44100, 16, 1, 523.25, 2048),
                    header_only: false,
                },
                FileEntryInput {
                    path: "サンプル音源-通常連続音1.1/凛々しい/A3/a.wav".to_string(),
                    bytes: make_wav_bytes(44100, 16, 1, 220.0, 2048),
                    header_only: false,
                },
                FileEntryInput {
                    path: "サンプル音源-通常連続音1.1/弱々しい/character.txt".to_string(),
                    bytes: b"name=SampleWeak\nimage=weak.jpg\n".to_vec(),
                    header_only: false,
                },
                FileEntryInput {
                    path: "サンプル音源-通常連続音1.1/弱々しい/高音囁きC5/a.wav".to_string(),
                    bytes: make_wav_bytes(44100, 16, 1, 523.25, 2048),
                    header_only: false,
                },
            ],
            selected_emotion: None,
            wav_sample_limit_per_emotion: 3,
        };
        let out = analyze_voice_pack(&input);
        assert_eq!(out.singer_name, "SampleMain");
        assert_eq!(
            out.main_image_path.as_deref(),
            Some("サンプル音源-通常連続音1.1/main.jpg")
        );
        let names: Vec<&str> = out.emotions.iter().map(|e| e.name.as_str()).collect();
        assert_eq!(names.len(), 3);
        assert!(names.contains(&"SampleMain"));
        assert!(names.contains(&"SampleCool"));
        assert!(names.contains(&"SampleWeak"));
    }

    #[test]
    fn test_unreferenced_sample_song_wav_excluded_when_oto_exists() {
        let oto = "a_B3.wav=あB3,10,50,-100,20,5\na_B4.wav=あB4,10,50,-100,20,5\n";
        let input = AnalysisInput {
            files: vec![
                FileEntryInput {
                    path: "DemoSinger/bank/oto.ini".to_string(),
                    bytes: oto.as_bytes().to_vec(),
                    header_only: false,
                },
                FileEntryInput {
                    path: "DemoSinger/bank/a_B3.wav".to_string(),
                    bytes: make_wav_bytes(44100, 16, 1, 246.94, 4096),
                    header_only: false,
                },
                FileEntryInput {
                    path: "DemoSinger/bank/a_B4.wav".to_string(),
                    bytes: make_wav_bytes(44100, 16, 1, 493.88, 4096),
                    header_only: false,
                },
                // oto.ini 未登録の同梱カラオケ音源（ステレオ・E2低音）
                FileEntryInput {
                    path: "DemoSinger/資料/カラオケ（Off Vocal）/karaoke.wav".to_string(),
                    bytes: make_wav_bytes(44100, 16, 2, 82.41, 8192),
                    header_only: false,
                },
            ],
            selected_emotion: None,
            wav_sample_limit_per_emotion: 3,
        };
        let out = analyze_voice_pack(&input);
        assert_eq!(out.emotions.len(), 1);
        assert_eq!(out.emotions[0].name, "bank");
        assert!(
            out.emotions[0].min_midi >= 58.0,
            "unexpected low min_midi: {}",
            out.emotions[0].min_midi
        );
        assert!(
            !out.anomalies
                .iter()
                .any(|a| a.code == AnomalyCode::WavMismatch),
            "unreferenced stereo WAV should not trigger WavMismatch"
        );
    }
}
