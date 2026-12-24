pub mod bank;
pub mod classify;
pub mod dsp;
pub mod frq;
pub mod metrics;
pub mod model;
pub mod palette;
pub mod parser;
pub mod pitch;
pub mod wav;

use std::collections::{BTreeMap, HashMap, HashSet};

use bank::{dir_depth, infer_emotion_name, is_breath_wav_path, BankContext, BankRoot};
use classify::classify_voice;
use dsp::{estimate_f0_shs, extract_audio_features};
use frq::{analyze_frq, parse_frq};
use metrics::{average_bipolar, average_radar, summarize_emotion, EmotionBucket};
use model::{
    AnalysisInput, AnalysisOutput, AnalysisSummary, AnomalyCode, AnomalyItem, AnomalySeverity,
    BipolarBars, EmotionSummary, RadarMetrics,
};
use parser::{
    check_missing_wavs, decode_text_auto, join_path, normalize_rel_path, parent_dir,
    parse_character_txt, parse_character_yaml, parse_oto_ini, parse_prefix_map, OtoEntry,
    PrefixMapRule, SubbankRule,
};
use pitch::{extract_note_from_text, hz_to_midi, midi_to_note_name, parse_note_name};
use wav::{decode_wav_mono, parse_wav_header, validate_wav_header};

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

/// バイト列を借用したゼロコピー解析入力（Wasmからの大量ファイル渡し向け）。
#[derive(Debug, Clone, Copy)]
pub struct FileEntryRef<'a> {
    pub path: &'a str,
    pub bytes: &'a [u8],
    pub header_only: bool,
}

struct WavFileEntry {
    file_idx: usize,
    norm_path: String,
    lower: String,
}

struct PackIndex {
    anomalies: Vec<AnomalyItem>,
    warnings: Vec<String>,
    encoding_fallbacks: Vec<String>,
    oto_entries: Vec<OtoEntry>,
    prefix_rules: Vec<PrefixMapRule>,
    singer_name: Option<String>,
    main_image_path: Option<String>,
    subbank_labels: Vec<String>,
    subbank_rules: Vec<SubbankRule>,
    bank_roots: Vec<BankRoot>,
    main_bank_dir: Option<String>,
    root_folder_name: Option<String>,
    frq_f0_by_stem: HashMap<String, f64>,
    frq_voiced_ratio_by_stem: HashMap<String, f64>,
    frq_instability_by_stem: HashMap<String, f64>,
    total_frq_count: usize,
    total_wav_count: usize,
    wav_files: Vec<WavFileEntry>,
}

fn register_bank_root<'a>(
    bank_roots_map: &'a mut BTreeMap<String, BankRoot>,
    dir: &str,
) -> &'a mut BankRoot {
    bank_roots_map
        .entry(dir.to_string())
        .or_insert_with(|| BankRoot {
            depth: dir_depth(dir),
            dir: dir.to_string(),
            name: None,
            image_path: None,
        })
}

/// Phase 1: メタデータ・設定・.frq・WAV存在一覧を収集する。
fn collect_pack_index(files: &[FileEntryRef<'_>]) -> PackIndex {
    let mut anomalies: Vec<AnomalyItem> = Vec::new();
    let mut warnings: Vec<String> = Vec::new();
    let mut encoding_fallbacks: Vec<String> = Vec::new();
    let mut oto_entries: Vec<OtoEntry> = Vec::new();
    let mut prefix_rules: Vec<PrefixMapRule> = Vec::new();
    let mut subbank_labels: Vec<String> = Vec::new();
    let mut subbank_rules: Vec<SubbankRule> = Vec::new();
    let mut bank_roots_map: BTreeMap<String, BankRoot> = BTreeMap::new();

    let root_folder_name: Option<String> = files
        .first()
        .map(|f| normalize_rel_path(f.path))
        .and_then(|p| p.split('/').next().map(|s| s.to_string()))
        .filter(|s| !s.contains('.'));

    let mut existing_wav_keys: HashSet<String> = HashSet::new();
    let mut frq_f0_by_stem: HashMap<String, f64> = HashMap::new();
    let mut frq_voiced_ratio_by_stem: HashMap<String, f64> = HashMap::new();
    let mut frq_instability_by_stem: HashMap<String, f64> = HashMap::new();
    let mut total_frq_count = 0usize;
    let mut total_wav_count = 0usize;
    let mut wav_files: Vec<WavFileEntry> = Vec::new();

    for (file_idx, file) in files.iter().enumerate() {
        let norm_path = normalize_rel_path(file.path);
        let lower = norm_path.to_lowercase();
        let file_name = lower.rsplit('/').next().unwrap_or(&lower);

        if file_name == "character.yaml" || file_name == "character.yml" {
            let dec = decode_text_auto(file.bytes);
            if dec.used_shift_jis {
                encoding_fallbacks.push(norm_path.clone());
            }
            let meta = parse_character_yaml(&dec.text);
            let dir = parent_dir(&norm_path);
            let entry = register_bank_root(&mut bank_roots_map, &dir);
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
            subbank_rules.extend(meta.subbank_rules);
        } else if file_name == "character.txt" {
            let dec = decode_text_auto(file.bytes);
            if dec.used_shift_jis {
                encoding_fallbacks.push(norm_path.clone());
            }
            let meta = parse_character_txt(&dec.text);
            let dir = parent_dir(&norm_path);
            let entry = register_bank_root(&mut bank_roots_map, &dir);
            if entry.name.is_none() && meta.name.is_some() {
                entry.name = meta.name;
            }
            if entry.image_path.is_none() {
                if let Some(img) = meta.image {
                    entry.image_path = Some(join_path(&dir, &img));
                }
            }
        } else if file_name == "prefix.map" {
            let dec = decode_text_auto(file.bytes);
            if dec.used_shift_jis {
                encoding_fallbacks.push(norm_path.clone());
            }
            prefix_rules.extend(parse_prefix_map(&dec.text));
        } else if file_name == "oto.ini" {
            let dec = decode_text_auto(file.bytes);
            if dec.used_shift_jis {
                encoding_fallbacks.push(norm_path.clone());
            }
            let (entries, mut oto_anomalies) = parse_oto_ini(&norm_path, &dec.text);
            oto_entries.extend(entries);
            anomalies.append(&mut oto_anomalies);
        } else if lower.ends_with(".frq") {
            total_frq_count += 1;
            match parse_frq(file.bytes) {
                Ok(frq) => {
                    let res = analyze_frq(&norm_path, &frq);
                    let key = frq_to_wav_stem_key(&norm_path);
                    if res.median_f0 > 0.0 {
                        frq_f0_by_stem.insert(key.clone(), res.median_f0);
                    }
                    frq_voiced_ratio_by_stem.insert(key.clone(), res.voiced_ratio);
                    frq_instability_by_stem.insert(key, res.instability);
                    anomalies.extend(res.anomalies);
                }
                Err(err) => {
                    warnings.push(format!("{} の解析をスキップ: {}", norm_path, err));
                }
            }
        } else if lower.ends_with(".wav") {
            total_wav_count += 1;
            existing_wav_keys.insert(lower.clone());
            wav_files.push(WavFileEntry {
                file_idx,
                norm_path,
                lower,
            });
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
    let singer_name = bank_roots.first().and_then(|b| b.name.clone());
    let main_image_path = bank_roots
        .first()
        .and_then(|b| b.image_path.clone())
        .or_else(|| bank_roots.iter().find_map(|b| b.image_path.clone()));

    if !oto_entries.is_empty() {
        anomalies.extend(check_missing_wavs(&oto_entries, &existing_wav_keys));
    }

    PackIndex {
        anomalies,
        warnings,
        encoding_fallbacks,
        oto_entries,
        prefix_rules,
        singer_name,
        main_image_path,
        subbank_labels,
        subbank_rules,
        bank_roots,
        main_bank_dir,
        root_folder_name,
        frq_f0_by_stem,
        frq_voiced_ratio_by_stem,
        frq_instability_by_stem,
        total_frq_count,
        total_wav_count,
        wav_files,
    }
}

struct BucketCollectionResult {
    buckets: BTreeMap<String, EmotionBucket>,
    sampled_wav_count: usize,
    anomalies: Vec<AnomalyItem>,
    warnings: Vec<String>,
}

/// Phase 2: oto.ini エントリ集約・WAVヘッダ検証・抜粋WAVのDSP特徴量抽出。
fn collect_emotion_buckets(
    files: &[FileEntryRef<'_>],
    wav_sample_limit_per_emotion: usize,
    index: &PackIndex,
    ctx: &BankContext<'_>,
) -> BucketCollectionResult {
    // oto.ini が存在する音源パックでは、oto.ini に登録されたWAVのみを解析対象として
    // カラオケ・インスト・サンプルソング等の同梱資料WAVによる音域・声質の汚染を防ぐ
    let referenced_wav_keys: HashSet<&str> = index
        .oto_entries
        .iter()
        .map(|e| e.resolved_wav_key.as_str())
        .collect();

    let mut buckets: BTreeMap<String, EmotionBucket> = BTreeMap::new();
    let mut measured_midis_by_emo: BTreeMap<String, Vec<f64>> = BTreeMap::new();
    let mut shs_fallback_midis_by_emo: BTreeMap<String, Vec<f64>> = BTreeMap::new();
    let mut text_midis_by_emo: BTreeMap<String, Vec<f64>> = BTreeMap::new();
    let mut anomalies: Vec<AnomalyItem> = Vec::new();
    let mut warnings: Vec<String> = Vec::new();
    let sample_limit = wav_sample_limit_per_emotion.max(1);
    let mut sampled_wav_count = 0usize;

    // oto.ini エントリからの音階・件数情報（ブレス専用フォルダは表情バケットを作らない）
    // .frq が存在する WAV は実測 F0 を優先するため、エイリアス名（"A2"=2番目のA 等）の誤検出を混ぜない
    for entry in &index.oto_entries {
        if is_breath_wav_path(&entry.oto_path) || is_breath_wav_path(&entry.wav_filename) {
            continue;
        }
        let emo = infer_emotion_name(&entry.oto_path, ctx);
        let bucket = buckets.entry(emo.clone()).or_default();
        bucket.entry_count += 1;
        let stem = entry
            .resolved_wav_key
            .rsplit_once('.')
            .map(|(s, _)| s)
            .unwrap_or(entry.resolved_wav_key.as_str());
        if index.frq_f0_by_stem.contains_key(stem) {
            continue;
        }
        if let Some(midi) = extract_note_from_text(&entry.alias)
            .or_else(|| extract_note_from_text(&entry.wav_filename))
            .or_else(|| extract_note_from_text(&parent_dir(&entry.oto_path)))
        {
            text_midis_by_emo.entry(emo).or_default().push(midi);
        }
    }

    // 全WAVのヘッダ検証 & 抜粋WAVのDSP特徴量抽出
    for wav_entry in &index.wav_files {
        let file = &files[wav_entry.file_idx];
        let norm_path = &wav_entry.norm_path;
        let lower = &wav_entry.lower;
        if !referenced_wav_keys.is_empty() && !referenced_wav_keys.contains(lower.as_str()) {
            continue;
        }
        let header = match parse_wav_header(file.bytes) {
            Ok(h) => h,
            Err(err) => {
                warnings.push(format!("{} のWAVヘッダ解析失敗: {}", norm_path, err));
                continue;
            }
        };
        if let Some(mismatch) = validate_wav_header(norm_path, &header) {
            anomalies.push(mismatch);
        }

        // ブレス・息ノイズ専用WAV/フォルダは表情バケット・DSP抜粋から除外する
        if is_breath_wav_path(norm_path) {
            continue;
        }

        let emo = infer_emotion_name(norm_path, ctx);
        let bucket = buckets.entry(emo.clone()).or_default();

        let stem = lower
            .rsplit_once('.')
            .map(|(s, _)| s)
            .unwrap_or(lower.as_str());
        if let Some(&f0) = index.frq_f0_by_stem.get(stem) {
            let voiced_ratio = index
                .frq_voiced_ratio_by_stem
                .get(stem)
                .copied()
                .unwrap_or(1.0);
            let instability = index
                .frq_instability_by_stem
                .get(stem)
                .copied()
                .unwrap_or(0.0);
            // 台パン等の効果音・ノイズ（有声フレーム比率が極端に低い）や、
            // デスボ・スクリーム・オクターブ飛び（F0不安定度が極端に高い）は音域・F0統計から除外
            if voiced_ratio >= 0.15 && instability <= 0.60 {
                bucket.hz_values.push(f0);
                let midi = hz_to_midi(f0);
                if (40.0..=90.0).contains(&midi) {
                    measured_midis_by_emo
                        .entry(emo.clone())
                        .or_default()
                        .push(midi);
                }
            }
            if let Some(expected_midi) = extract_note_from_text(norm_path) {
                let midi = hz_to_midi(f0);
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
        } else if let Some(midi) = extract_note_from_text(norm_path) {
            text_midis_by_emo.entry(emo.clone()).or_default().push(midi);
        }
        if let Some(&inst) = index.frq_instability_by_stem.get(stem) {
            bucket.instabilities.push(inst);
        }

        // DSP抜粋上限チェック（Worker側が各音階・サブフォルダから均等選抜したWAVを優先的に全て解析する）
        if file.header_only || bucket.sampled_wavs >= sample_limit.saturating_mul(8).max(24) {
            continue;
        }
        if let Some(samples) = decode_wav_mono(file.bytes, &header) {
            let frq_hint = index.frq_f0_by_stem.get(stem).copied();
            let frq_inst = index.frq_instability_by_stem.get(stem).copied().unwrap_or(0.0);
            let need_shs = frq_hint.is_none() || frq_inst > 0.60;
            let shs_est = if need_shs {
                estimate_f0_shs(&samples, header.sample_rate as f64)
            } else {
                None
            };
            if let Some((shs_midi, shs_ratio)) = shs_est {
                if (40.0..=90.0).contains(&shs_midi) {
                    if shs_ratio >= 2.2 {
                        // 通常歌唱・芯のあるささやき（ユフ等）は高信頼な実測として採用
                        measured_midis_by_emo
                            .entry(emo.clone())
                            .or_default()
                            .push(shs_midi);
                        bucket.hz_values.push(pitch::midi_to_hz(shs_midi));
                    } else if shs_ratio >= 1.25 {
                        // 歪み・デスボ・スクリーム等は通常バケットを汚染しない参考値として保持
                        shs_fallback_midis_by_emo
                            .entry(emo.clone())
                            .or_default()
                            .push(shs_midi);
                    }
                }
            }
            if let Some(feat) = extract_audio_features(&samples, header.sample_rate as f64, frq_hint)
            {
                // .frq が無い WAV かつ SHS で高信頼ピッチが取れなかった場合のみ、
                // 周期性・調波性が十分ある高信頼フレームに限り音域統計へ採用する
                if frq_hint.is_none()
                    && shs_est.map(|(_, r)| r >= 2.2) != Some(true)
                    && feat.estimated_f0 > 40.0
                    && feat.estimated_f0 < 1600.0
                    && feat.periodicity >= 0.45
                    && feat.hnr_approx >= 0.30
                {
                    bucket.hz_values.push(feat.estimated_f0);
                    let midi = hz_to_midi(feat.estimated_f0);
                    if (40.0..=90.0).contains(&midi) {
                        measured_midis_by_emo
                            .entry(emo.clone())
                            .or_default()
                            .push(midi);
                    }
                }
                bucket.features.push(feat);
                bucket.sampled_wavs += 1;
                sampled_wav_count += 1;
            }
        }
    }

    // 実測値（.frq の安定フレーム または 高信頼SHS/DSP）が十分にあるバケットでは、
    // フォルダ名ズレや歪み参考値を混ぜない。
    // 実測値が足りない特殊発声（デスボ・スクリーム等）では SHS 参考値を優先し、
    // それも無い場合のみテキスト由来フォールバックへ落とす。
    for (emo, bucket) in &mut buckets {
        let measured = measured_midis_by_emo.remove(emo).unwrap_or_default();
        if measured.len() >= 5 {
            bucket.midi_values = measured;
        } else if let Some(mut shs_fb) = shs_fallback_midis_by_emo.remove(emo) {
            let mut combined = measured;
            combined.append(&mut shs_fb);
            bucket.midi_values = combined;
        } else {
            let mut combined = measured;
            if let Some(mut text_midis) = text_midis_by_emo.remove(emo) {
                combined.append(&mut text_midis);
            }
            bucket.midi_values = combined;
        }
    }

    BucketCollectionResult {
        buckets,
        sampled_wav_count,
        anomalies,
        warnings,
    }
}

pub fn analyze_voice_pack(input: &AnalysisInput) -> AnalysisOutput {
    let refs: Vec<FileEntryRef<'_>> = input
        .files
        .iter()
        .map(|f| FileEntryRef {
            path: f.path.as_str(),
            bytes: f.bytes.as_slice(),
            header_only: f.header_only,
        })
        .collect();
    analyze_voice_pack_refs(
        &refs,
        input.selected_emotion.as_deref(),
        input.wav_sample_limit_per_emotion,
    )
}

pub fn analyze_voice_pack_refs(
    files: &[FileEntryRef<'_>],
    selected_emotion: Option<&str>,
    wav_sample_limit_per_emotion: usize,
) -> AnalysisOutput {
    let mut index = collect_pack_index(files);

    let collected = {
        let ctx = BankContext {
            bank_roots: &index.bank_roots,
            main_bank_dir: index.main_bank_dir.as_deref(),
            subbank_labels: &index.subbank_labels,
            subbank_rules: &index.subbank_rules,
            prefix_rules: &index.prefix_rules,
            root_folder_name: index.root_folder_name.as_deref(),
        };
        collect_emotion_buckets(files, wav_sample_limit_per_emotion, &index, &ctx)
    };
    index.anomalies.extend(collected.anomalies);
    index.warnings.extend(collected.warnings);
    let buckets = collected.buckets;
    let sampled_wav_count = collected.sampled_wav_count;

    let resolved_name = index
        .singer_name
        .or(index.root_folder_name)
        .unwrap_or_else(|| "Unnamed Singer".to_string());

    let summary = Some(AnalysisSummary {
        total_wav_count: index.total_wav_count,
        sampled_wav_count,
        total_frq_count: index.total_frq_count,
        total_oto_entries: index.oto_entries.len(),
        encoding_fallbacks: index.encoding_fallbacks,
    });

    if buckets.is_empty() {
        index
            .warnings
            .push("解析対象のWAV / oto.ini が見つかりませんでした".to_string());
        let default_bipolar = BipolarBars::default();
        let default_radar = RadarMetrics::default();
        return AnalysisOutput {
            singer_name: resolved_name,
            emotions: Vec::new(),
            classification: classify_voice(&default_bipolar, &default_radar),
            anomalies: index.anomalies,
            warnings: index.warnings,
            main_image_path: index.main_image_path,
            summary,
        };
    }

    // prefix.map 由来の音階レンジも補強
    let prefix_midis: Vec<f64> = index
        .prefix_rules
        .iter()
        .filter_map(|r| parse_note_name(&r.note))
        .collect();

    let emotions: Vec<EmotionSummary> = buckets
        .into_iter()
        .map(|(name, bucket)| summarize_emotion(name, bucket, &prefix_midis))
        .collect();

    // 選択表情があればそのスコアを、なければ全表情平均で分類
    let selected = selected_emotion
        .and_then(|sel| emotions.iter().find(|e| e.name == sel));
    let (base_bipolar, base_radar) = if let Some(emo) = selected {
        (emo.bipolar, emo.radar)
    } else {
        let bipolars: Vec<BipolarBars> = emotions.iter().map(|e| e.bipolar).collect();
        let radars: Vec<RadarMetrics> = emotions.iter().map(|e| e.radar).collect();
        (average_bipolar(&bipolars), average_radar(&radars))
    };

    AnalysisOutput {
        singer_name: resolved_name,
        emotions,
        classification: classify_voice(&base_bipolar, &base_radar),
        anomalies: index.anomalies,
        warnings: index.warnings,
        main_image_path: index.main_image_path,
        summary,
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

    #[test]
    fn test_folder_note_fallback_not_mixed_when_frq_present() {
        let mut files = Vec::new();
        let mut oto = String::new();
        // F4フォルダ内に実測C4(261.6Hz)の.frq付きWAVが6本
        let frq_pairs: Vec<(f64, f64)> = (0..12).map(|_| (261.63, 10.0)).collect();
        let frq_bytes = make_frq_bytes(&frq_pairs);
        let wav_bytes = make_wav_bytes(44100, 16, 1, 261.63, 4096);
        for i in 0..6 {
            let name = format!("v{i}.wav");
            oto.push_str(&format!("{name}=- あ{i},10,50,-100,20,5\n"));
            files.push(FileEntryInput {
                path: format!("Singer/F4/{name}"),
                bytes: wav_bytes.clone(),
                header_only: true,
            });
            files.push(FileEntryInput {
                path: format!("Singer/F4/v{i}_wav.frq"),
                bytes: frq_bytes.clone(),
                header_only: false,
            });
        }
        // .frqなしのotoエントリが混在（従来は親フォルダF4=65.0が混入していた）
        for i in 6..12 {
            oto.push_str(&format!("nofrq{i}.wav=- い{i},10,50,-100,20,5\n"));
        }
        files.push(FileEntryInput {
            path: "Singer/F4/oto.ini".to_string(),
            bytes: oto.into_bytes(),
            header_only: false,
        });

        let out = analyze_voice_pack(&AnalysisInput {
            files,
            selected_emotion: None,
            wav_sample_limit_per_emotion: 3,
        });
        assert_eq!(out.emotions.len(), 1);
        let emo = &out.emotions[0];
        assert!(
            emo.min_midi >= 59.5 && emo.max_midi <= 61.0,
            "expected C4-only range without F4 folder fallback, got {}..{}",
            emo.min_midi,
            emo.max_midi
        );
    }

    #[test]
    fn test_unstable_scream_frq_excluded_from_pitch_range() {
        let mut files = Vec::new();
        let mut oto = String::new();
        // 安定したC4(261.6Hz)の.frq付きWAVが6本
        let stable_pairs: Vec<(f64, f64)> = (0..12).map(|_| (261.63, 10.0)).collect();
        let stable_frq = make_frq_bytes(&stable_pairs);
        // デスボ/スクリーム風にF0がG2〜F5で激しくジャンプする不安定な.frq付きWAVが2本
        let scream_pairs: Vec<(f64, f64)> = (0..12)
            .map(|i| {
                let f = if i % 2 == 0 { 98.0 } else { 698.46 };
                (f, 10.0)
            })
            .collect();
        let scream_frq = make_frq_bytes(&scream_pairs);
        let wav_bytes = make_wav_bytes(44100, 16, 1, 261.63, 4096);

        for i in 0..6 {
            let name = format!("s{i}.wav");
            oto.push_str(&format!("{name}=- あ{i},10,50,-100,20,5\n"));
            files.push(FileEntryInput {
                path: format!("Singer/Main/{name}"),
                bytes: wav_bytes.clone(),
                header_only: true,
            });
            files.push(FileEntryInput {
                path: format!("Singer/Main/s{i}_wav.frq"),
                bytes: stable_frq.clone(),
                header_only: false,
            });
        }
        for i in 0..2 {
            let name = format!("g{i}.wav");
            oto.push_str(&format!("{name}=- が{i},10,50,-100,20,5\n"));
            files.push(FileEntryInput {
                path: format!("Singer/Main/{name}"),
                bytes: wav_bytes.clone(),
                header_only: true,
            });
            files.push(FileEntryInput {
                path: format!("Singer/Main/g{i}_wav.frq"),
                bytes: scream_frq.clone(),
                header_only: false,
            });
        }
        files.push(FileEntryInput {
            path: "Singer/Main/oto.ini".to_string(),
            bytes: oto.into_bytes(),
            header_only: false,
        });

        let out = analyze_voice_pack(&AnalysisInput {
            files,
            selected_emotion: None,
            wav_sample_limit_per_emotion: 3,
        });
        assert_eq!(out.emotions.len(), 1);
        let emo = &out.emotions[0];
        assert!(
            emo.min_midi >= 59.5 && emo.max_midi <= 61.0,
            "unstable scream FRQ should not widen range, got {}..{}",
            emo.min_midi,
            emo.max_midi
        );
    }
}
