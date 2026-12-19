use std::f64::consts::PI;

use crate::parser::WavHeader;

#[derive(Debug, Clone)]
pub struct AudioFeatures {
    pub estimated_f0: f64,
    pub spectral_centroid_hz: f64,
    pub spectral_tilt_db: f64,
    pub hnr_approx: f64,
    pub h1_h2_db: f64,
    pub spectral_flatness: f64,
    pub periodicity: f64,
    pub attack_slope: f64,
    pub rms_mean: f64,
    pub rms_peak: f64,
    pub high_harmonic_ratio: f64,
    /// 低次倍音(H2-H3)に対する中高域倍音(H4-H8)のdB比（F0相対）。
    /// F0が取得できない場合は中高域フォルマント帯(700-2400Hz) / 低域胸鳴り帯(150-550Hz)のdB比へフォールバックする。
    /// 正に大きいほど軽快・抜け寄り（ライト）、負に大きいほど低次倍音が厚く丸みのある声質（リッチ）。
    pub body_ratio_db: f64,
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
            let sample = match (header.audio_format, header.bits_per_sample) {
                (1, 8) => (bytes[off] as f64 - 128.0) / 128.0,
                (1, 16) => {
                    let v = i16::from_le_bytes([bytes[off], bytes[off + 1]]);
                    v as f64 / 32768.0
                }
                (1, 24) => {
                    let b0 = bytes[off] as i32;
                    let b1 = (bytes[off + 1] as i32) << 8;
                    let b2 = (bytes[off + 2] as i32) << 16;
                    let raw = b0 | b1 | b2;
                    let signed = if raw & 0x80_0000 != 0 {
                        raw | !0xFF_FFFF
                    } else {
                        raw
                    };
                    signed as f64 / 8_388_608.0
                }
                (1, 32) => {
                    let v = i32::from_le_bytes([
                        bytes[off],
                        bytes[off + 1],
                        bytes[off + 2],
                        bytes[off + 3],
                    ]);
                    v as f64 / 2_147_483_648.0
                }
                (3, 32) => {
                    let v = f32::from_le_bytes([
                        bytes[off],
                        bytes[off + 1],
                        bytes[off + 2],
                        bytes[off + 3],
                    ]);
                    if v.is_finite() {
                        (v as f64).clamp(-1.0, 1.0)
                    } else {
                        0.0
                    }
                }
                _ => return None,
            };
            acc += sample;
        }
        out.push(acc / channels as f64);
    }
    Some(out)
}

/// In-place Radix-2 Cooley-Tukey FFT（nは2の累乗）
fn fft_in_place(re: &mut [f64], im: &mut [f64]) {
    let n = re.len();
    debug_assert!(n.is_power_of_two() && im.len() == n);

    // Bit-reversal permutation
    let mut j = 0usize;
    for i in 1..n {
        let mut bit = n >> 1;
        while j & bit != 0 {
            j ^= bit;
            bit >>= 1;
        }
        j ^= bit;
        if i < j {
            re.swap(i, j);
            im.swap(i, j);
        }
    }

    let mut len = 2usize;
    while len <= n {
        let ang = -2.0 * PI / len as f64;
        let wlen_re = ang.cos();
        let wlen_im = ang.sin();
        let half = len / 2;
        for start in (0..n).step_by(len) {
            let mut w_re = 1.0;
            let mut w_im = 0.0;
            for k in 0..half {
                let u_re = re[start + k];
                let u_im = im[start + k];
                let v_re = re[start + k + half] * w_re - im[start + k + half] * w_im;
                let v_im = re[start + k + half] * w_im + im[start + k + half] * w_re;
                re[start + k] = u_re + v_re;
                im[start + k] = u_im + v_im;
                re[start + k + half] = u_re - v_re;
                im[start + k + half] = u_im - v_im;
                let next_re = w_re * wlen_re - w_im * wlen_im;
                let next_im = w_re * wlen_im + w_im * wlen_re;
                w_re = next_re;
                w_im = next_im;
            }
        }
        len <<= 1;
    }
}

fn estimate_f0_autocorr(frame: &[f64], sample_rate: f64) -> (f64, f64) {
    let min_lag = (sample_rate / 1100.0).floor().max(8.0) as usize;
    let max_lag = (sample_rate / 70.0).ceil().min((frame.len() - 1) as f64) as usize;
    if min_lag >= max_lag {
        return (0.0, 0.0);
    }
    let mut best_lag = 0usize;
    let mut best_corr = 0.0_f64;
    let energy: f64 = frame.iter().map(|s| s * s).sum();
    if energy < 1e-8 {
        return (0.0, 0.0);
    }
    for lag in min_lag..=max_lag {
        let mut corr = 0.0_f64;
        let count = frame.len() - lag;
        for i in 0..count {
            corr += frame[i] * frame[i + lag];
        }
        let norm_corr = corr / energy;
        if norm_corr > best_corr {
            best_corr = norm_corr;
            best_lag = lag;
        }
    }
    if best_lag > 0 && best_corr > 0.25 {
        (sample_rate / best_lag as f64, best_corr.clamp(0.0, 1.0))
    } else {
        (0.0, best_corr.clamp(0.0, 1.0))
    }
}

pub fn extract_audio_features(
    samples: &[f64],
    sample_rate: f64,
    frq_f0_hint: Option<f64>,
) -> Option<AudioFeatures> {
    if samples.len() < 256 || sample_rate <= 0.0 {
        return None;
    }
    let n_fft = 2048usize;
    let hop = 512usize;
    let hann: Vec<f64> = (0..n_fft)
        .map(|i| 0.5 * (1.0 - (2.0 * PI * i as f64 / (n_fft - 1) as f64).cos()))
        .collect();

    // RMS包絡線
    let env_win = (sample_rate * 0.015).round().max(128.0) as usize;
    let env_hop = (env_win / 2).max(64);
    let mut env = Vec::new();
    let mut idx = 0usize;
    while idx + env_win <= samples.len() {
        let sq: f64 = samples[idx..idx + env_win].iter().map(|x| x * x).sum();
        env.push((sq / env_win as f64).sqrt());
        idx += env_hop;
    }
    if env.is_empty() {
        return None;
    }
    let rms_peak = env.iter().cloned().fold(0.0_f64, f64::max);
    let raw_rms_mean = env.iter().sum::<f64>() / env.len() as f64;
    if rms_peak < 1e-5 {
        return None;
    }

    // 前後の無音余白で音量が潰れないよう、有声（アクティブ）フレームのみの平均RMSを算出する
    let active_env_th = rms_peak * 0.25;
    let (active_sum, active_cnt) = env
        .iter()
        .filter(|&&v| v >= active_env_th)
        .fold((0.0_f64, 0usize), |(s, c), &v| (s + v, c + 1));
    let rms_mean = if active_cnt > 0 {
        active_sum / active_cnt as f64
    } else {
        raw_rms_mean
    };

    // 局所オンセット最大勾配（連続音の複数モーラや前無音・後ピークに影響されない真の立ち上がり速度）
    // 有声レベル（peakの15%以上）へ向かう急激なRMS増加（dB/ms換算相当）の最大値からキレのある立ち上がりを評価する
    let rise_floor = rms_peak * 0.05;
    let rise_valid_target = rms_peak * 0.22;
    let hop_ms = (env_hop as f64 / sample_rate) * 1000.0;
    let mut best_slope_db_per_ms = 0.0_f64;
    let mut slopes: Vec<f64> = Vec::new();
    let step_span = 2usize; // 約15ms窓
    if env.len() > step_span {
        for i in step_span..env.len() {
            let prev = env[i - step_span];
            let curr = env[i];
            if curr >= rise_valid_target && curr > prev * 1.12 {
                let p_safe = prev.max(rise_floor).max(1e-6);
                let db_diff = 20.0 * (curr / p_safe).log10();
                let dt_ms = (step_span as f64 * hop_ms).max(1.0);
                let slope = db_diff / dt_ms;
                if slope.is_finite() && slope > 0.0 {
                    slopes.push(slope);
                    if slope > best_slope_db_per_ms {
                        best_slope_db_per_ms = slope;
                    }
                }
            }
        }
    }
    let onset_slope = if !slopes.is_empty() {
        slopes.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
        let p90_idx = ((slopes.len() as f64 - 1.0) * 0.90).round() as usize;
        slopes[p90_idx.min(slopes.len() - 1)]
    } else {
        best_slope_db_per_ms
    };
    // 0.10 dB/ms 以下でなめらか(-1.0)、1.20 dB/ms 以上で鋭い(+1.0)
    let attack_slope = ((onset_slope - 0.10) / 1.10 * 2.0 - 1.0).clamp(-1.0, 1.0);

    // 有効フレームに対してFFTスペクトル平均を取る
    let active_threshold = rms_peak * 0.25;
    let half_bins = n_fft / 2;
    let mut avg_mag = vec![0.0_f64; half_bins];
    let mut frame_count = 0usize;
    let mut re = vec![0.0_f64; n_fft];
    let mut im = vec![0.0_f64; n_fft];
    let mut f0_estimates = Vec::new();
    let mut corr_estimates = Vec::new();

    let mut pos = 0usize;
    while pos + n_fft <= samples.len() && frame_count < 48 {
        let slice = &samples[pos..pos + n_fft];
        let sq: f64 = slice.iter().map(|x| x * x).sum();
        let rms = (sq / n_fft as f64).sqrt();
        if rms >= active_threshold {
            for i in 0..n_fft {
                re[i] = slice[i] * hann[i];
                im[i] = 0.0;
            }
            if corr_estimates.len() < 12 {
                let (est, corr) = estimate_f0_autocorr(slice, sample_rate);
                corr_estimates.push(corr);
                if frq_f0_hint.is_none() && est > 65.0 && est < 1200.0 {
                    f0_estimates.push(est);
                }
            }
            fft_in_place(&mut re, &mut im);
            for k in 0..half_bins {
                avg_mag[k] += (re[k] * re[k] + im[k] * im[k]).sqrt();
            }
            frame_count += 1;
        }
        pos += hop;
    }

    // 短いWAVでフルn_fftが足りない場合はゼロパディング1回で補う
    if frame_count == 0 {
        for i in 0..n_fft {
            re[i] = if i < samples.len() {
                samples[i] * (0.5 * (1.0 - (2.0 * PI * i as f64 / samples.len() as f64).cos()))
            } else {
                0.0
            };
            im[i] = 0.0;
        }
        let (est, corr) = estimate_f0_autocorr(samples, sample_rate);
        corr_estimates.push(corr);
        if frq_f0_hint.is_none() && est > 65.0 && est < 1200.0 {
            f0_estimates.push(est);
        }
        fft_in_place(&mut re, &mut im);
        for k in 0..half_bins {
            avg_mag[k] = (re[k] * re[k] + im[k] * im[k]).sqrt();
        }
        frame_count = 1;
    }

    for v in &mut avg_mag {
        *v /= frame_count as f64;
    }

    let bin_hz = sample_rate / n_fft as f64;
    let mut cent_num = 0.0_f64;
    let mut cent_den = 0.0_f64;
    let mut low_e = 0.0_f64;
    let mut high_e = 0.0_f64;
    let mut chest_e = 0.0_f64;
    let mut formant_e = 0.0_f64;
    let mut total_e = 0.0_f64;
    let mut high_harm_e = 0.0_f64;
    let mut sfm_log_sum = 0.0_f64;
    let mut sfm_lin_sum = 0.0_f64;
    let mut sfm_cnt = 0usize;

    for (k, &m) in avg_mag.iter().enumerate() {
        let freq = k as f64 * bin_hz;
        let power = m * m;
        if (80.0..=8000.0).contains(&freq) {
            total_e += power;
        }
        if (200.0..=5000.0).contains(&freq) {
            let p_safe = power.max(1e-18);
            sfm_log_sum += p_safe.ln();
            sfm_lin_sum += p_safe;
            sfm_cnt += 1;
        }
        if (500.0..=4500.0).contains(&freq) {
            // 振幅(m)重みにして、F1付近の強いピーク(m^2)に重心が引っ張られすぎないようにする
            cent_num += freq * m;
            cent_den += m;
        }
        if (200.0..=1000.0).contains(&freq) {
            low_e += power;
        }
        if (150.0..=550.0).contains(&freq) {
            chest_e += power;
        }
        if (700.0..=2400.0).contains(&freq) {
            formant_e += power;
        }
        if (2000.0..=6000.0).contains(&freq) {
            high_e += power;
        }
        if (1500.0..=5000.0).contains(&freq) {
            high_harm_e += power;
        }
    }

    let spectral_flatness = if sfm_cnt > 0 && sfm_lin_sum > 1e-18 {
        let geo = (sfm_log_sum / sfm_cnt as f64).exp();
        let arith = sfm_lin_sum / sfm_cnt as f64;
        (geo / arith).clamp(0.0, 1.0)
    } else {
        0.2
    };

    let periodicity = if !corr_estimates.is_empty() {
        corr_estimates.iter().sum::<f64>() / corr_estimates.len() as f64
    } else {
        0.5
    };

    let spectral_centroid_hz = if cent_den > 1e-12 {
        cent_num / cent_den
    } else {
        1800.0
    };
    let spectral_tilt_db = if low_e > 1e-12 && high_e > 1e-12 {
        10.0 * (high_e / low_e).log10()
    } else {
        -12.0
    };
    let body_ratio_fallback_db = if chest_e > 1e-12 && formant_e > 1e-12 {
        10.0 * (formant_e / chest_e).log10()
    } else {
        0.0
    };
    let high_harmonic_ratio = if total_e > 1e-12 {
        (high_harm_e / total_e).clamp(0.0, 1.0)
    } else {
        0.2
    };

    let estimated_f0 = if let Some(hint) = frq_f0_hint {
        hint
    } else if !f0_estimates.is_empty() {
        f0_estimates.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
        f0_estimates[f0_estimates.len() / 2]
    } else {
        0.0
    };

    // 狭帯域ピーク取得ヘルパー（H1/H2 と HNR で使用）
    let local_peak_mag = |freq_hz: f64| -> f64 {
        let center_bin = (freq_hz / bin_hz).round() as isize;
        let mut best = 0.0_f64;
        for delta in -1..=1 {
            let b = center_bin + delta;
            if b >= 0 && (b as usize) < half_bins {
                best = best.max(avg_mag[b as usize]);
            }
        }
        best
    };

    // H1 - H2 (dB): 正に大きいほど基音優位（息・エアリー）、負〜小さいほど第2倍音優位（芯・ソリッド）
    let h1_h2_db = if estimated_f0 > 55.0 && estimated_f0 * 2.0 < sample_rate * 0.45 {
        let h1 = local_peak_mag(estimated_f0).max(1e-9);
        let h2 = local_peak_mag(estimated_f0 * 2.0).max(1e-9);
        (20.0 * (h1 / h2).log10()).clamp(-20.0, 24.0)
    } else {
        6.0
    };

    // 声の厚み (body_ratio_db): 収録音階(F0)による帯域跨ぎを避けるため、
    // F0が取れる場合は H4-H8（中高域倍音） / H2-H3（低次倍音）の相対dB比を使う。
    // H1（息成分）を除外して texture 軸との干渉も抑える。
    let body_ratio_db = if estimated_f0 > 55.0 && estimated_f0 * 4.0 < sample_rate * 0.45 {
        let h2 = local_peak_mag(estimated_f0 * 2.0);
        let h3 = local_peak_mag(estimated_f0 * 3.0);
        let low_harm_e = h2 * h2 + h3 * h3;
        let mut upper_harm_e = 0.0_f64;
        for h in 4..=8 {
            let f = estimated_f0 * h as f64;
            if f < sample_rate * 0.45 {
                let m = local_peak_mag(f);
                upper_harm_e += m * m;
            }
        }
        if low_harm_e > 1e-18 && upper_harm_e > 1e-18 {
            (10.0 * (upper_harm_e / low_harm_e).log10()).clamp(-30.0, 20.0)
        } else {
            body_ratio_fallback_db - 10.0
        }
    } else {
        body_ratio_fallback_db - 10.0
    };

    // HNR近似: 推定F0整数倍の局所ピークビン（単一最大ビン中心）のみを調波エネルギーとして集計し、
    // F0不明時（ささやき・無声寄り）はクリアへ倒れないよう平坦度と周期性から控えめに算出する
    let hnr_approx = if estimated_f0 > 50.0 && total_e > 1e-12 {
        let mut harmonic_e = 0.0_f64;
        let max_harm = (4500.0 / estimated_f0).floor() as usize;
        for h in 1..=max_harm.min(24) {
            let center_bin = (estimated_f0 * h as f64 / bin_hz).round() as isize;
            if center_bin >= 0 && (center_bin as usize) < half_bins {
                let mut best_b = center_bin as usize;
                let mut best_m = avg_mag[best_b];
                for delta in [-1isize, 1isize] {
                    let b = center_bin + delta;
                    if b >= 0 && (b as usize) < half_bins && avg_mag[b as usize] > best_m {
                        best_m = avg_mag[b as usize];
                        best_b = b as usize;
                    }
                }
                harmonic_e += avg_mag[best_b] * avg_mag[best_b];
            }
        }
        (harmonic_e / total_e).clamp(0.0, 1.0)
    } else {
        // F0が取れない場合: 周期性の低さとスペクトル平坦度で素直にざらつき寄りへ
        ((1.0 - spectral_flatness * 4.0) * 0.45 + periodicity * 0.35).clamp(0.05, 0.55)
    };

    Some(AudioFeatures {
        estimated_f0,
        spectral_centroid_hz,
        spectral_tilt_db,
        hnr_approx,
        h1_h2_db,
        spectral_flatness,
        periodicity,
        attack_slope,
        rms_mean,
        rms_peak,
        high_harmonic_ratio,
        body_ratio_db,
    })
}
