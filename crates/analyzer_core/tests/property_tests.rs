use std::collections::HashSet;
use std::f64::consts::PI;

use analyzer_core::classify::{classify_voice, round1, round3};
use analyzer_core::dsp::{decode_wav_mono, extract_audio_features};
use analyzer_core::model::{
    AnalysisInput, AnomalyCode, BipolarBars, FileEntryInput, RadarMetrics,
};
use analyzer_core::parser::{
    check_missing_wavs, decode_text_auto, join_path, normalize_rel_path, parent_dir,
    parse_character_txt, parse_character_yaml, parse_oto_ini, parse_prefix_map, parse_wav_header,
    validate_wav_header, WavHeader,
};
use analyzer_core::pitch::{
    analyze_frq, extract_note_from_text, hz_to_midi, median, midi_to_hz, midi_to_note_name,
    parse_frq, parse_note_name, FrqData, FrqFrame,
};
use analyzer_core::analyze_voice_pack;
use proptest::prelude::*;

fn build_pcm_wav(
    audio_format: u16,
    sample_rate: u32,
    bits_per_sample: u16,
    channels: u16,
    samples_mono: &[f64],
) -> Vec<u8> {
    let bytes_per_sample = (bits_per_sample / 8) as usize;
    let block_align = channels * (bits_per_sample / 8);
    let byte_rate = sample_rate * block_align as u32;
    let data_len = samples_mono.len() * channels as usize * bytes_per_sample;

    let mut buf = Vec::with_capacity(44 + data_len);
    buf.extend_from_slice(b"RIFF");
    buf.extend_from_slice(&((36 + data_len) as u32).to_le_bytes());
    buf.extend_from_slice(b"WAVE");
    buf.extend_from_slice(b"fmt ");
    buf.extend_from_slice(&16u32.to_le_bytes());
    buf.extend_from_slice(&audio_format.to_le_bytes());
    buf.extend_from_slice(&channels.to_le_bytes());
    buf.extend_from_slice(&sample_rate.to_le_bytes());
    buf.extend_from_slice(&byte_rate.to_le_bytes());
    buf.extend_from_slice(&block_align.to_le_bytes());
    buf.extend_from_slice(&bits_per_sample.to_le_bytes());
    buf.extend_from_slice(b"data");
    buf.extend_from_slice(&(data_len as u32).to_le_bytes());

    for &s in samples_mono {
        let clamped = s.clamp(-1.0, 1.0);
        for _ in 0..channels {
            match (audio_format, bits_per_sample) {
                (1, 8) => {
                    let v = ((clamped * 127.0) + 128.0).round().clamp(0.0, 255.0) as u8;
                    buf.push(v);
                }
                (1, 16) => {
                    let v = (clamped * 32767.0).round().clamp(-32768.0, 32767.0) as i16;
                    buf.extend_from_slice(&v.to_le_bytes());
                }
                (1, 24) => {
                    let v = (clamped * 8_388_607.0).round().clamp(-8_388_608.0, 8_388_607.0) as i32;
                    let b = v.to_le_bytes();
                    buf.extend_from_slice(&[b[0], b[1], b[2]]);
                }
                (1, 32) => {
                    let v = (clamped * 2_147_483_000.0).round() as i32;
                    buf.extend_from_slice(&v.to_le_bytes());
                }
                (3, 32) => {
                    buf.extend_from_slice(&(clamped as f32).to_le_bytes());
                }
                _ => unreachable!(),
            }
        }
    }
    buf
}

fn build_frq_bytes(samples_per_frq: i32, average_f0: f64, pairs: &[(f64, f64)]) -> Vec<u8> {
    let mut buf = Vec::with_capacity(40 + pairs.len() * 16);
    buf.extend_from_slice(b"FREQ0003");
    buf.extend_from_slice(&samples_per_frq.to_le_bytes());
    buf.extend_from_slice(&average_f0.to_le_bytes());
    buf.extend_from_slice(&[0u8; 16]);
    buf.extend_from_slice(&(pairs.len() as i32).to_le_bytes());
    for &(f0, amp) in pairs {
        buf.extend_from_slice(&f0.to_le_bytes());
        buf.extend_from_slice(&amp.to_le_bytes());
    }
    buf
}

fn is_valid_type_code(code: &str) -> bool {
    let bytes = code.as_bytes();
    bytes.len() == 2
        && matches!(bytes[0], b'L' | b'G' | b'F' | b'B' | b'M')
        && matches!(bytes[1], b'1'..=b'4')
}

// =========================================================================
// Pitch properties
// =========================================================================

proptest! {
    #[test]
    fn prop_hz_midi_roundtrip(midi in 12.0_f64..120.0_f64) {
        let hz = midi_to_hz(midi);
        prop_assert!(hz.is_finite() && hz > 0.0);
        let back = hz_to_midi(hz);
        prop_assert!((back - midi).abs() < 1e-9, "midi={} hz={} back={}", midi, hz, back);
    }

    #[test]
    fn prop_hz_to_midi_invalid_inputs_return_zero(hz in prop_oneof![
        (-1e6_f64..=0.0_f64),
        Just(f64::NAN),
        Just(f64::INFINITY),
        Just(f64::NEG_INFINITY),
    ]) {
        prop_assert_eq!(hz_to_midi(hz), 0.0);
    }

    #[test]
    fn prop_midi_note_name_roundtrip(midi in 1i32..=127i32) {
        let name = midi_to_note_name(midi as f64);
        prop_assert_ne!(&name, "-");
        let parsed = parse_note_name(&name);
        prop_assert_eq!(parsed, Some(midi as f64), "midi={} name={}", midi, name);
    }

    #[test]
    fn prop_midi_to_note_name_invalid_inputs(midi in prop_oneof![
        (-1000.0_f64..=0.0_f64),
        Just(f64::NAN),
        Just(f64::INFINITY),
        Just(f64::NEG_INFINITY),
    ]) {
        prop_assert_eq!(midi_to_note_name(midi), "-");
    }

    #[test]
    fn prop_parse_note_name_never_panics_and_bounded(s in "\\PC*") {
        if let Some(midi) = parse_note_name(&s) {
            prop_assert!(midi.is_finite());
            // octave in -1..=9 (0..=120) + base (0..=11) + accidental (-1..=1)
            prop_assert!((-1.0..=132.0).contains(&midi), "s={:?} midi={}", s, midi);
        }
    }

    #[test]
    fn prop_parse_note_name_unicode_accidentals_match_ascii(
        note in prop::sample::select(vec!['C', 'D', 'E', 'F', 'G', 'A', 'B', 'c', 'd', 'e', 'f', 'g', 'a', 'b']),
        octave in -1i32..=9i32,
        is_sharp in any::<bool>(),
    ) {
        let (ascii, unicode) = if is_sharp { ("#", "♯") } else { ("b", "♭") };
        let ascii_str = format!("{}{}{}", note, ascii, octave);
        let unicode_str = format!("{}{}{}", note, unicode, octave);
        let parsed_ascii = parse_note_name(&ascii_str);
        let parsed_unicode = parse_note_name(&unicode_str);
        prop_assert!(parsed_ascii.is_some());
        prop_assert_eq!(parsed_unicode, parsed_ascii, "ascii={} unicode={}", ascii_str, unicode_str);
    }

    #[test]
    fn prop_extract_note_from_text_never_panics_and_in_range(s in "\\PC*") {
        if let Some(midi) = extract_note_from_text(&s) {
            prop_assert!(midi.is_finite());
            prop_assert!((36.0..=96.0).contains(&midi), "s={:?} midi={}", s, midi);
        }
    }

    #[test]
    fn prop_median_order_invariant_and_bounded(values in prop::collection::vec(-1e6_f64..1e6_f64, 1..64)) {
        let min_v = values.iter().cloned().fold(f64::INFINITY, f64::min);
        let max_v = values.iter().cloned().fold(f64::NEG_INFINITY, f64::max);

        let mut forward = values.clone();
        let mut reversed = values;
        reversed.reverse();

        let m1 = median(&mut forward);
        let m2 = median(&mut reversed);
        prop_assert_eq!(m1.to_bits(), m2.to_bits());
        prop_assert!(m1 >= min_v && m1 <= max_v, "m1={} min={} max={}", m1, min_v, max_v);
    }

    #[test]
    fn prop_parse_frq_never_panics_on_arbitrary_bytes(bytes in prop::collection::vec(any::<u8>(), 0..256)) {
        if let Ok(frq) = parse_frq(&bytes) {
            prop_assert!(frq.average_f0.is_finite() && frq.average_f0 >= 0.0);
            for frame in &frq.frames {
                prop_assert!(frame.f0.is_finite() && frame.f0 >= 0.0);
                prop_assert!(frame.amp.is_finite() && frame.amp >= 0.0);
            }
        }
    }

    #[test]
    fn prop_parse_frq_roundtrip_and_sanitizes(
        samples_per_frq in 1i32..4096i32,
        average_f0 in prop_oneof![0.0_f64..2000.0_f64, Just(f64::NAN), Just(-10.0)],
        pairs in prop::collection::vec(
            (
                prop_oneof![0.0_f64..3000.0_f64, Just(f64::NAN), Just(-1.0)],
                prop_oneof![0.0_f64..100.0_f64, Just(f64::NAN), Just(-1.0)],
            ),
            0..32
        )
    ) {
        let bytes = build_frq_bytes(samples_per_frq, average_f0, &pairs);
        let parsed = parse_frq(&bytes).expect("valid FRQ bytes should parse");
        prop_assert_eq!(parsed.samples_per_frq, samples_per_frq);
        prop_assert_eq!(parsed.frames.len(), pairs.len());
        let expected_avg = if average_f0.is_finite() && average_f0 > 0.0 { average_f0 } else { 0.0 };
        prop_assert_eq!(parsed.average_f0, expected_avg);
        for (got, &(f0, amp)) in parsed.frames.iter().zip(pairs.iter()) {
            let ef0 = if f0.is_finite() && f0 > 0.0 { f0 } else { 0.0 };
            let eamp = if amp.is_finite() && amp >= 0.0 { amp } else { 0.0 };
            prop_assert_eq!(got.f0, ef0);
            prop_assert_eq!(got.amp, eamp);
        }
    }

    #[test]
    fn prop_analyze_frq_bounds_and_finiteness(
        frames in prop::collection::vec(
            (0.0_f64..3000.0_f64, 0.0_f64..100.0_f64),
            0..64
        ),
        avg_f0 in 0.0_f64..2000.0_f64,
    ) {
        let data = FrqData {
            samples_per_frq: 256,
            average_f0: avg_f0,
            frames: frames.into_iter().map(|(f0, amp)| FrqFrame { f0, amp }).collect(),
        };
        let summary = analyze_frq("prop.frq", &data);
        prop_assert!(summary.median_f0.is_finite() && summary.median_f0 >= 0.0);
        prop_assert!(summary.voiced_ratio.is_finite() && (0.0..=1.0).contains(&summary.voiced_ratio));
        prop_assert!(summary.instability.is_finite() && (0.0..=1.0).contains(&summary.instability));
    }
}

// =========================================================================
// Parser properties
// =========================================================================

proptest! {
    #[test]
    fn prop_decode_text_auto_utf8_roundtrip(s in "\\PC*", with_bom in any::<bool>()) {
        let mut bytes = Vec::new();
        if with_bom {
            bytes.extend_from_slice(&[0xEF, 0xBB, 0xBF]);
        }
        bytes.extend_from_slice(s.as_bytes());
        let decoded = decode_text_auto(&bytes);
        prop_assert!(!decoded.used_shift_jis);
        prop_assert_eq!(decoded.text, s);
    }

    #[test]
    fn prop_decode_text_auto_never_panics(bytes in prop::collection::vec(any::<u8>(), 0..256)) {
        let _ = decode_text_auto(&bytes);
    }

    #[test]
    fn prop_normalize_rel_path_idempotent_and_clean(p in "[a-zA-Z0-9._/\\\\ -]{0,80}") {
        let once = normalize_rel_path(&p);
        let twice = normalize_rel_path(&once);
        prop_assert_eq!(&once, &twice);
        prop_assert!(!once.contains('\\'));
        prop_assert!(!once.starts_with('/'));
        prop_assert!(!once.ends_with('/'));
        prop_assert!(!once.contains("//"));
        for seg in once.split('/') {
            if !once.is_empty() {
                prop_assert!(!seg.is_empty() && seg != ".");
            }
        }
    }

    #[test]
    fn prop_join_path_and_parent_dir_consistent(
        dir_parts in prop::collection::vec("[a-zA-Z0-9_-]{1,8}", 0..4),
        file in "[a-zA-Z0-9_-]{1,8}\\.wav",
    ) {
        let dir = dir_parts.join("/");
        let joined = join_path(&dir, &file);
        prop_assert_eq!(parent_dir(&joined), dir);
        prop_assert!(joined.ends_with(&file));
    }

    #[test]
    fn prop_parse_oto_ini_never_panics_and_dup_alias_reported_once(
        aliases in prop::collection::vec("[a-zA-Z0-9あ-ん]{1,5}", 0..20)
    ) {
        let mut text = String::new();
        for (i, alias) in aliases.iter().enumerate() {
            text.push_str(&format!("file_{i}.wav={alias},10,20,-30,15,5\n"));
        }
        let (entries, anomalies) = parse_oto_ini("bank/oto.ini", &text);
        prop_assert_eq!(entries.len(), aliases.len());

        let mut dup_seen = HashSet::new();
        for anomaly in anomalies {
            prop_assert_eq!(anomaly.code, AnomalyCode::DupAlias);
            let a = anomaly.alias.expect("DUP_ALIAS must carry alias");
            prop_assert!(dup_seen.insert(a), "duplicate DUP_ALIAS emitted more than once");
        }
    }

    #[test]
    fn prop_check_missing_wavs_exact_and_deduped(
        wav_names in prop::collection::vec("[a-z]{1,4}\\.wav", 1..15),
        present_flags in prop::collection::vec(any::<bool>(), 15),
    ) {
        let mut text = String::new();
        let mut existing = HashSet::new();
        let mut expected_missing = HashSet::new();

        for (i, name) in wav_names.iter().enumerate() {
            text.push_str(&format!("{name}=a_{i},0,0,0,0,0\n"));
            let key = format!("sub/{name}").to_lowercase();
            if present_flags[i] {
                existing.insert(key);
            } else {
                expected_missing.insert(key);
            }
        }
        let (entries, _) = parse_oto_ini("sub/oto.ini", &text);
        let anomalies = check_missing_wavs(&entries, &existing);

        // existing にある WAV は絶対に MissingFile に出ないこと、かつ重複報告されないこと
        let mut reported = HashSet::new();
        for a in &anomalies {
            prop_assert_eq!(a.code, AnomalyCode::MissingFile);
            let fname = a.detail.split(": ").last().unwrap_or("");
            let key = format!("sub/{fname}").to_lowercase();
            prop_assert!(!existing.contains(&key));
            prop_assert!(reported.insert(key));
        }
        let truly_missing: HashSet<String> = expected_missing
            .into_iter()
            .filter(|k| !existing.contains(k))
            .collect();
        prop_assert_eq!(reported, truly_missing);
    }

    #[test]
    fn prop_parse_wav_header_never_panics(bytes in prop::collection::vec(any::<u8>(), 0..256)) {
        let _ = parse_wav_header(&bytes);
    }

    #[test]
    fn prop_parse_wav_header_roundtrip(
        sr in prop_oneof![Just(22050u32), Just(44100u32), Just(48000u32)],
        bits in prop_oneof![Just(8u16), Just(16u16), Just(24u16), Just(32u16)],
        ch in 1u16..=2u16,
        sample_count in 0usize..32usize,
    ) {
        let samples = vec![0.0; sample_count];
        let wav = build_pcm_wav(1, sr, bits, ch, &samples);
        let header = parse_wav_header(&wav).expect("valid wav header should parse");
        prop_assert_eq!(header.audio_format, 1);
        prop_assert_eq!(header.sample_rate, sr);
        prop_assert_eq!(header.bits_per_sample, bits);
        prop_assert_eq!(header.channels, ch);
        prop_assert_eq!(header.data_offset, 44);
        prop_assert_eq!(header.data_len, sample_count * ch as usize * (bits as usize / 8));
    }

    #[test]
    fn prop_validate_wav_header_contract(
        sr in prop_oneof![Just(22050u32), Just(44100u32), Just(48000u32), Just(96000u32)],
        bits in prop_oneof![Just(8u16), Just(16u16), Just(24u16), Just(32u16)],
        ch in 1u16..=4u16,
    ) {
        let header = WavHeader {
            audio_format: 1,
            channels: ch,
            sample_rate: sr,
            bits_per_sample: bits,
            data_offset: 44,
            data_len: 0,
        };
        let is_valid = (sr == 44100 || sr == 48000) && (bits == 16 || bits == 24) && ch == 1;
        let res = validate_wav_header("a.wav", &header);
        if is_valid {
            prop_assert!(res.is_none());
        } else {
            let item = res.expect("invalid header should produce WavMismatch");
            prop_assert_eq!(item.code, AnomalyCode::WavMismatch);
        }
    }

    #[test]
    fn prop_metadata_parsers_never_panics(text in "\\PC*") {
        let _ = parse_oto_ini("a/oto.ini", &text);
        let _ = parse_prefix_map(&text);
        let _ = parse_character_yaml(&text);
        let _ = parse_character_txt(&text);
    }
}

// =========================================================================
// Classify properties
// =========================================================================

proptest! {
    #[test]
    fn prop_classify_voice_always_valid_and_distinct(
        pitch_band in -5.0_f64..5.0_f64,
        texture in -5.0_f64..5.0_f64,
        clarity in -5.0_f64..5.0_f64,
        brightness in -5.0_f64..5.0_f64,
        attack in -5.0_f64..5.0_f64,
        power in -2.0_f64..3.0_f64,
        quirk in -2.0_f64..3.0_f64,
        high_range_fit in -2.0_f64..3.0_f64,
        low_range_fit in -2.0_f64..3.0_f64,
        expression_span in -2.0_f64..3.0_f64,
    ) {
        let bipolar = BipolarBars { pitch_band, texture, clarity, brightness, attack };
        let radar = RadarMetrics { power, quirk, high_range_fit, low_range_fit, expression_span };
        let result = classify_voice(&bipolar, &radar);

        prop_assert!(is_valid_type_code(&result.primary), "primary={}", result.primary);
        prop_assert!(is_valid_type_code(&result.secondary), "secondary={}", result.secondary);
        prop_assert_ne!(&result.primary, &result.secondary);
        prop_assert!(result.confidence.is_finite());
        prop_assert!((0.15..=0.98).contains(&result.confidence), "conf={}", result.confidence);
    }

    #[test]
    fn prop_round_functions_idempotent_and_safe(v in prop_oneof![
        -1e6_f64..1e6_f64,
        Just(f64::NAN),
        Just(f64::INFINITY),
        Just(f64::NEG_INFINITY),
    ]) {
        let r1 = round1(v);
        let r3 = round3(v);
        prop_assert!(r1.is_finite());
        prop_assert!(r3.is_finite());
        if !v.is_finite() {
            prop_assert_eq!(r1, 0.0);
            prop_assert_eq!(r3, 0.0);
        } else {
            prop_assert_eq!(round1(r1), r1);
            prop_assert_eq!(round3(r3), r3);
        }
    }
}

// =========================================================================
// DSP properties
// =========================================================================

proptest! {
    #![proptest_config(ProptestConfig::with_cases(48))]

    #[test]
    fn prop_decode_wav_mono_never_panics_on_bad_headers(
        bytes in prop::collection::vec(any::<u8>(), 0..128),
        audio_format in 0u16..5u16,
        channels in 0u16..4u16,
        bits_per_sample in prop_oneof![Just(0u16), Just(8u16), Just(12u16), Just(16u16), Just(24u16), Just(32u16)],
        data_offset in 0usize..160usize,
        data_len in 0usize..1024usize,
    ) {
        let header = WavHeader {
            audio_format,
            channels,
            sample_rate: 44100,
            bits_per_sample,
            data_offset,
            data_len,
        };
        if let Some(samples) = decode_wav_mono(&bytes, &header) {
            for s in samples {
                prop_assert!(s.is_finite());
            }
        }
    }

    #[test]
    fn prop_decode_wav_mono_pcm_and_float_bounds(
        (fmt, bits) in prop_oneof![
            Just((1u16, 8u16)),
            Just((1u16, 16u16)),
            Just((1u16, 24u16)),
            Just((1u16, 32u16)),
            Just((3u16, 32u16)),
        ],
        ch in 1u16..=2u16,
        samples in prop::collection::vec(-1.0_f64..=1.0_f64, 1..64),
    ) {
        let wav = build_pcm_wav(fmt, 44100, bits, ch, &samples);
        let header = parse_wav_header(&wav).expect("header valid");
        let decoded = decode_wav_mono(&wav, &header).expect("decode should succeed");
        prop_assert_eq!(decoded.len(), samples.len());
        let tol = match (fmt, bits) {
            (1, 8) => 0.02,
            _ => 0.001,
        };
        for (got, want) in decoded.iter().zip(samples.iter()) {
            prop_assert!(got.is_finite());
            prop_assert!((-1.0 - 1e-6..=1.0 + 1e-6).contains(got));
            prop_assert!((got - want).abs() <= tol, "fmt={} bits={} got={} want={}", fmt, bits, got, want);
        }
    }

    #[test]
    fn prop_extract_audio_features_bounds_and_amplitude_scaling(
        freq in 120.0_f64..700.0_f64,
        harm2 in 0.05_f64..0.5_f64,
        gain in 0.25_f64..0.9_f64,
    ) {
        let sr = 44100.0;
        let len = 8192usize;
        let make_wave = |amp: f64| -> Vec<f64> {
            (0..len)
                .map(|i| {
                    let t = i as f64 / sr;
                    let env = (t / 0.015).min(1.0);
                    amp * env * (0.7 * (2.0 * PI * freq * t).sin()
                        + harm2 * (2.0 * PI * freq * 2.0 * t).sin())
                })
                .collect()
        };

        let w_full = make_wave(gain);
        let w_half = make_wave(gain * 0.5);

        let f_full = extract_audio_features(&w_full, sr, None).expect("tone should extract");
        let f_half = extract_audio_features(&w_half, sr, None).expect("half tone should extract");

        for f in [&f_full, &f_half] {
            prop_assert!(f.estimated_f0.is_finite());
            prop_assert!(f.spectral_centroid_hz.is_finite());
            prop_assert!(f.spectral_tilt_db.is_finite());
            prop_assert!((0.0..=1.0).contains(&f.hnr_approx));
            prop_assert!((-20.0..=24.0).contains(&f.h1_h2_db));
            prop_assert!((0.0..=1.0).contains(&f.spectral_flatness));
            prop_assert!((0.0..=1.0).contains(&f.periodicity));
            prop_assert!((-1.0..=1.0).contains(&f.attack_slope));
            prop_assert!(f.rms_mean.is_finite() && f.rms_mean > 0.0);
            prop_assert!(f.rms_peak.is_finite() && f.rms_peak >= f.rms_mean);
            prop_assert!((0.0..=1.0).contains(&f.high_harmonic_ratio));
            prop_assert!((-30.0..=20.0).contains(&f.body_ratio_db));
        }

        // 音量を半分にすると RMS も約半分になる
        let ratio = f_half.rms_peak / f_full.rms_peak;
        prop_assert!((ratio - 0.5).abs() < 0.02, "rms ratio={}", ratio);
        // 音高とスペクトル特徴は音量スケールに対して概ね不変
        prop_assert!((f_full.spectral_centroid_hz - f_half.spectral_centroid_hz).abs() < 5.0);
        prop_assert!((f_full.spectral_flatness - f_half.spectral_flatness).abs() < 1e-4);
        prop_assert!((f_full.periodicity - f_half.periodicity).abs() < 1e-4);
    }
}

// =========================================================================
// End-to-end analyze_voice_pack fuzz resistance
// =========================================================================

proptest! {
    #![proptest_config(ProptestConfig::with_cases(32))]

    #[test]
    fn prop_analyze_voice_pack_never_panics_and_outputs_bounded(
        garbage_oto in prop::collection::vec(any::<u8>(), 0..128),
        garbage_wav in prop::collection::vec(any::<u8>(), 0..128),
        garbage_frq in prop::collection::vec(any::<u8>(), 0..128),
    ) {
        let input = AnalysisInput {
            files: vec![
                FileEntryInput {
                    path: "FuzzBank/oto.ini".to_string(),
                    bytes: garbage_oto,
                    header_only: false,
                },
                FileEntryInput {
                    path: "FuzzBank/a_A4.wav".to_string(),
                    bytes: garbage_wav,
                    header_only: false,
                },
                FileEntryInput {
                    path: "FuzzBank/a_A4_wav.frq".to_string(),
                    bytes: garbage_frq,
                    header_only: false,
                },
            ],
            selected_emotion: None,
            wav_sample_limit_per_emotion: 3,
        };
        let out = analyze_voice_pack(&input);
        prop_assert!(is_valid_type_code(&out.classification.primary));
        prop_assert!(is_valid_type_code(&out.classification.secondary));
        prop_assert_ne!(&out.classification.primary, &out.classification.secondary);
        prop_assert!((0.15..=0.98).contains(&out.classification.confidence));
        for emo in &out.emotions {
            prop_assert!((-1.0..=1.0).contains(&emo.bipolar.pitch_band));
            prop_assert!((-1.0..=1.0).contains(&emo.bipolar.texture));
            prop_assert!((-1.0..=1.0).contains(&emo.bipolar.clarity));
            prop_assert!((-1.0..=1.0).contains(&emo.bipolar.brightness));
            prop_assert!((-1.0..=1.0).contains(&emo.bipolar.attack));
            prop_assert!((0.0..=1.0).contains(&emo.radar.power));
            prop_assert!((0.0..=1.0).contains(&emo.radar.quirk));
            prop_assert!((0.0..=1.0).contains(&emo.radar.high_range_fit));
            prop_assert!((0.0..=1.0).contains(&emo.radar.low_range_fit));
            prop_assert!((0.0..=1.0).contains(&emo.radar.expression_span));
        }
    }
}
