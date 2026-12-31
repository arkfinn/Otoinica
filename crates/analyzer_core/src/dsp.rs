use std::f64::consts::PI;
use std::sync::OnceLock;

pub use crate::wav::decode_wav_mono;

const N_FFT: usize = 2048;
const N_FFT_SHS: usize = 4096;

fn hann_window_2048() -> &'static [f64; N_FFT] {
    static HANN: OnceLock<[f64; N_FFT]> = OnceLock::new();
    HANN.get_or_init(|| {
        let mut w = [0.0_f64; N_FFT];
        let denom = (N_FFT - 1) as f64;
        for (i, slot) in w.iter_mut().enumerate() {
            *slot = 0.5 * (1.0 - (2.0 * PI * i as f64 / denom).cos());
        }
        w
    })
}

fn hann_window_4096() -> &'static [f64; N_FFT_SHS] {
    static HANN: OnceLock<[f64; N_FFT_SHS]> = OnceLock::new();
    HANN.get_or_init(|| {
        let mut w = [0.0_f64; N_FFT_SHS];
        let denom = (N_FFT_SHS - 1) as f64;
        for (i, slot) in w.iter_mut().enumerate() {
            *slot = 0.5 * (1.0 - (2.0 * PI * i as f64 / denom).cos());
        }
        w
    })
}

fn interp_mag_peak(mag: &[f64], bin_hz: f64, hz: f64) -> f64 {
    let pos = hz / bin_hz;
    if pos < 0.0 || pos >= (mag.len() - 1) as f64 {
        return 0.0;
    }
    let idx = pos.floor() as usize;
    let frac = pos - idx as f64;
    let m0 = mag[idx];
    let m1 = mag[idx + 1];
    let m_prev = if idx > 0 { mag[idx - 1] } else { m0 };
    let base = m0 * (1.0 - frac) + m1 * frac;
    base.max(m_prev * 0.7).max(m0 * 0.85).max(m1 * 0.85)
}

/// 周波数領域 SHS (Subharmonic Summation) によるピッチ推定。
/// サブハーモニクスや歪み倍音で時間領域の自己相関 / .frq が破綻しやすい
/// デスボ・スクリーム・ささやき声でも比較的安定した MIDI 候補とピーク顕著度比を返す。
///
/// 戻り値: `Some((median_midi, median_shs_ratio))`
/// - `median_shs_ratio`: 通常歌唱は概ね 4〜13、有声ささやきは 3 前後、歪み/デスボ系は 1.4〜1.6 付近。
pub fn estimate_f0_shs(samples: &[f64], sample_rate: f64) -> Option<(f64, f64)> {
    if samples.len() < N_FFT_SHS || sample_rate <= 0.0 {
        return None;
    }
    let hann = hann_window_4096();
    let max_pos = samples.len() - N_FFT_SHS;
    let n_slots = 12usize;
    let mut rms_max = 0.0_f64;
    let mut candidates = Vec::with_capacity(n_slots);
    for s in 0..n_slots {
        let pos = if n_slots > 1 {
            max_pos * s / (n_slots - 1)
        } else {
            0
        };
        let slice = &samples[pos..pos + N_FFT_SHS];
        let rms = (slice.iter().map(|x| x * x).sum::<f64>() / N_FFT_SHS as f64).sqrt();
        rms_max = rms_max.max(rms);
        candidates.push((pos, rms));
    }
    if rms_max < 1e-4 {
        return None;
    }

    let bin_hz = sample_rate / N_FFT_SHS as f64;
    let half = N_FFT_SHS / 2;

    // MIDI 40 (E2≈82.4Hz) 〜 79 (G5≈784Hz) を 0.5 半音刻みで走査
    const CAND_COUNT: usize = 79;
    let mut cand_f0 = [0.0_f64; CAND_COUNT];
    for (idx, slot) in cand_f0.iter_mut().enumerate() {
        let cm = 40.0 + idx as f64 * 0.5;
        *slot = 440.0 * 2.0_f64.powf((cm - 69.0) / 12.0);
    }

    let mut frame_midis = Vec::with_capacity(n_slots);
    let mut frame_ratios = Vec::with_capacity(n_slots);
    let mut re = vec![0.0_f64; N_FFT_SHS];
    let mut im = vec![0.0_f64; N_FFT_SHS];
    let mut mag = vec![0.0_f64; half];
    let mut scores = [0.0_f64; CAND_COUNT];

    for (pos, rms) in candidates {
        if rms < rms_max * 0.35 {
            continue;
        }
        for i in 0..N_FFT_SHS {
            re[i] = samples[pos + i] * hann[i];
            im[i] = 0.0;
        }
        fft_in_place(&mut re, &mut im);
        let mut mag_max = 1e-9_f64;
        for k in 0..half {
            let v = (re[k] * re[k] + im[k] * im[k]).sqrt();
            mag[k] = v;
            if v > mag_max {
                mag_max = v;
            }
        }
        // 正規化＋対数圧縮で単一突出フォルマントを抑える
        for v in &mut mag {
            *v = (1.0 + (*v / mag_max) * 20.0).ln();
        }

        let mut best_score = -1.0_f64;
        let mut best_midi = 0.0_f64;
        for (idx, &f0) in cand_f0.iter().enumerate() {
            let mut sum = 0.0_f64;
            let mut w = 1.0_f64;
            for h in 1..=8 {
                let hf = f0 * h as f64;
                if hf >= sample_rate * 0.45 {
                    break;
                }
                sum += w * interp_mag_peak(&mag, bin_hz, hf);
                w *= 0.84;
            }
            scores[idx] = sum;
            if sum > best_score {
                best_score = sum;
                best_midi = 40.0 + idx as f64 * 0.5;
            }
        }
        let mut s_copy = scores;
        let med_score = crate::pitch::median(&mut s_copy).max(1e-9);
        frame_midis.push(best_midi);
        frame_ratios.push(best_score / med_score);
    }
    if frame_midis.is_empty() {
        return None;
    }
    Some((
        crate::pitch::median(&mut frame_midis),
        crate::pitch::median(&mut frame_ratios),
    ))
}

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
    let energy: f64 = frame.iter().map(|s| s * s).sum();
    if energy < 1e-8 {
        return (0.0, 0.0);
    }

    // 4x サブサンプリングで粗探索してから近傍のみフルレート精査し、
    // O(N^2) の計算量を約1/16に削減しつつ同等の精度を保つ。
    let (best_lag, best_corr) = if frame.len() >= 512 && (max_lag - min_lag) >= 32 {
        const DECIM: usize = 4;
        let ds_len = frame.len() / DECIM;
        let mut ds = [0.0_f64; 512];
        let usable = ds_len.min(ds.len());
        let mut ds_energy = 0.0_f64;
        for (i, slot) in ds.iter_mut().take(usable).enumerate() {
            let v = frame[i * DECIM];
            *slot = v;
            ds_energy += v * v;
        }

        let ds_min = (min_lag / DECIM).max(2);
        let ds_max = (max_lag / DECIM).min(usable.saturating_sub(1));
        let mut coarse_lag = 0usize;
        let mut coarse_corr = 0.0_f64;
        if ds_energy > 1e-9 && ds_min < ds_max {
            for lag in ds_min..=ds_max {
                let mut corr = 0.0_f64;
                let count = usable - lag;
                for i in 0..count {
                    corr += ds[i] * ds[i + lag];
                }
                let norm_corr = corr / ds_energy;
                if norm_corr > coarse_corr {
                    coarse_corr = norm_corr;
                    coarse_lag = lag;
                }
            }
        }

        if coarse_lag == 0 {
            (0usize, coarse_corr)
        } else {
            let center = coarse_lag * DECIM;
            let refine_start = center.saturating_sub(DECIM + 2).max(min_lag);
            let refine_end = center.saturating_add(DECIM + 2).min(max_lag);

            let mut best_lag = 0usize;
            let mut best_corr = 0.0_f64;
            for lag in refine_start..=refine_end {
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
            (best_lag, best_corr)
        }
    } else {
        let mut best_lag = 0usize;
        let mut best_corr = 0.0_f64;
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
        (best_lag, best_corr)
    };

    if best_lag > 0 && best_corr > 0.25 {
        (sample_rate / best_lag as f64, best_corr.clamp(0.0, 1.0))
    } else {
        (0.0, best_corr.clamp(0.0, 1.0))
    }
}

struct EnvelopeStats {
    env: Vec<f64>,
    env_hop: usize,
    rms_peak: f64,
    rms_mean: f64,
}

fn compute_rms_envelope(samples: &[f64], sample_rate: f64) -> Option<EnvelopeStats> {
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

    Some(EnvelopeStats {
        env,
        env_hop,
        rms_peak,
        rms_mean,
    })
}

/// 局所オンセット最大勾配（連続音の複数モーラや前無音・後ピークに影響されない真の立ち上がり速度）
/// 有声レベル（peakの15%以上）へ向かう急激なRMS増加（dB/ms換算相当）の最大値からキレのある立ち上がりを評価する。
fn compute_attack_slope(env: &[f64], rms_peak: f64, env_hop: usize, sample_rate: f64) -> f64 {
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
                    best_slope_db_per_ms = best_slope_db_per_ms.max(slope);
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
    ((onset_slope - 0.10) / 1.10 * 2.0 - 1.0).clamp(-1.0, 1.0)
}

struct SpectrumSummary {
    avg_mag: Vec<f64>,
    f0_estimates: Vec<f64>,
    corr_estimates: Vec<f64>,
}

fn compute_average_spectrum(
    samples: &[f64],
    sample_rate: f64,
    frq_f0_hint: Option<f64>,
    rms_peak: f64,
    n_fft: usize,
) -> SpectrumSummary {
    let hop = 512usize;
    let hann = hann_window_2048();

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
                // 低相関フレーム（囁き・息ノイズ等）の偽ピッチ混入を防ぐ
                if frq_f0_hint.is_none() && corr >= 0.45 && est > 65.0 && est < 1200.0 {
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

    SpectrumSummary {
        avg_mag,
        f0_estimates,
        corr_estimates,
    }
}

struct BandMetrics {
    spectral_centroid_hz: f64,
    spectral_tilt_db: f64,
    spectral_flatness: f64,
    body_ratio_fallback_db: f64,
    high_harmonic_ratio: f64,
    total_e: f64,
}

fn compute_band_metrics(avg_mag: &[f64], bin_hz: f64) -> BandMetrics {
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

    BandMetrics {
        spectral_centroid_hz,
        spectral_tilt_db,
        spectral_flatness,
        body_ratio_fallback_db,
        high_harmonic_ratio,
        total_e,
    }
}

fn local_peak_mag(avg_mag: &[f64], bin_hz: f64, freq_hz: f64) -> f64 {
    let center_bin = (freq_hz / bin_hz).round() as isize;
    let half_bins = avg_mag.len();
    let mut best = 0.0_f64;
    for delta in -1..=1 {
        let b = center_bin + delta;
        if b >= 0 && (b as usize) < half_bins {
            best = best.max(avg_mag[b as usize]);
        }
    }
    best
}

fn compute_body_ratio_db(
    avg_mag: &[f64],
    bin_hz: f64,
    estimated_f0: f64,
    sample_rate: f64,
    fallback_db: f64,
) -> f64 {
    // 収録音階(F0)による帯域跨ぎを避けるため、F0が取れる場合は
    // H4-H8（中高域倍音） / H2-H3（低次倍音）の相対dB比を使う。
    if estimated_f0 <= 55.0 || estimated_f0 * 4.0 >= sample_rate * 0.45 {
        return fallback_db - 10.0;
    }
    let h2 = local_peak_mag(avg_mag, bin_hz, estimated_f0 * 2.0);
    let h3 = local_peak_mag(avg_mag, bin_hz, estimated_f0 * 3.0);
    let low_harm_e = h2 * h2 + h3 * h3;
    let mut upper_harm_e = 0.0_f64;
    for h in 4..=8 {
        let f = estimated_f0 * h as f64;
        if f < sample_rate * 0.45 {
            let m = local_peak_mag(avg_mag, bin_hz, f);
            upper_harm_e += m * m;
        }
    }
    if low_harm_e > 1e-18 && upper_harm_e > 1e-18 {
        (10.0 * (upper_harm_e / low_harm_e).log10()).clamp(-30.0, 20.0)
    } else {
        fallback_db - 10.0
    }
}

fn compute_hnr_approx(
    avg_mag: &[f64],
    bin_hz: f64,
    estimated_f0: f64,
    total_e: f64,
    spectral_flatness: f64,
    periodicity: f64,
) -> f64 {
    if estimated_f0 <= 50.0 || total_e <= 1e-12 {
        // F0が取れない場合: 周期性の低さとスペクトル平坦度で素直にざらつき寄りへ
        return ((1.0 - spectral_flatness * 4.0) * 0.45 + periodicity * 0.35).clamp(0.05, 0.55);
    }
    let half_bins = avg_mag.len();
    let mut harmonic_e = 0.0_f64;
    let max_harm = (4500.0 / estimated_f0).floor() as usize;
    for h in 1..=max_harm.min(24) {
        let center_bin = (estimated_f0 * h as f64 / bin_hz).round() as isize;
        if center_bin >= 0 && (center_bin as usize) < half_bins {
            let best_m = local_peak_mag(avg_mag, bin_hz, estimated_f0 * h as f64);
            harmonic_e += best_m * best_m;
        }
    }
    (harmonic_e / total_e).clamp(0.0, 1.0)
}

pub fn extract_audio_features(
    samples: &[f64],
    sample_rate: f64,
    frq_f0_hint: Option<f64>,
) -> Option<AudioFeatures> {
    if samples.len() < 256 || sample_rate <= 0.0 {
        return None;
    }
    let n_fft = N_FFT;

    let env_stats = compute_rms_envelope(samples, sample_rate)?;
    let attack_slope = compute_attack_slope(
        &env_stats.env,
        env_stats.rms_peak,
        env_stats.env_hop,
        sample_rate,
    );
    let SpectrumSummary {
        avg_mag,
        mut f0_estimates,
        corr_estimates,
    } = compute_average_spectrum(samples, sample_rate, frq_f0_hint, env_stats.rms_peak, n_fft);
    let rms_mean = env_stats.rms_mean;
    let rms_peak = env_stats.rms_peak;

    let bin_hz = sample_rate / n_fft as f64;
    let bands = compute_band_metrics(&avg_mag, bin_hz);

    let periodicity = if !corr_estimates.is_empty() {
        corr_estimates.iter().sum::<f64>() / corr_estimates.len() as f64
    } else {
        0.5
    };

    let estimated_f0 = if let Some(hint) = frq_f0_hint {
        hint
    } else if !f0_estimates.is_empty() {
        f0_estimates.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
        f0_estimates[f0_estimates.len() / 2]
    } else {
        0.0
    };

    // H1 - H2 (dB): 正に大きいほど基音優位（息・エアリー）、負〜小さいほど第2倍音優位（芯・ソリッド）
    let h1_h2_db = if estimated_f0 > 55.0 && estimated_f0 * 2.0 < sample_rate * 0.45 {
        let h1 = local_peak_mag(&avg_mag, bin_hz, estimated_f0).max(1e-9);
        let h2 = local_peak_mag(&avg_mag, bin_hz, estimated_f0 * 2.0).max(1e-9);
        (20.0 * (h1 / h2).log10()).clamp(-20.0, 24.0)
    } else {
        6.0
    };

    let body_ratio_db = compute_body_ratio_db(
        &avg_mag,
        bin_hz,
        estimated_f0,
        sample_rate,
        bands.body_ratio_fallback_db,
    );
    let hnr_approx = compute_hnr_approx(
        &avg_mag,
        bin_hz,
        estimated_f0,
        bands.total_e,
        bands.spectral_flatness,
        periodicity,
    );

    Some(AudioFeatures {
        estimated_f0,
        spectral_centroid_hz: bands.spectral_centroid_hz,
        spectral_tilt_db: bands.spectral_tilt_db,
        hnr_approx,
        h1_h2_db,
        spectral_flatness: bands.spectral_flatness,
        periodicity,
        attack_slope,
        rms_mean,
        rms_peak,
        high_harmonic_ratio: bands.high_harmonic_ratio,
        body_ratio_db,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn synth_harmonic(freq_hz: f64, sr: f64, len: usize) -> Vec<f64> {
        (0..len)
            .map(|i| {
                let t = i as f64 / sr;
                0.5 * (2.0 * PI * freq_hz * t).sin()
                    + 0.3 * (2.0 * PI * freq_hz * 2.0 * t).sin()
                    + 0.2 * (2.0 * PI * freq_hz * 3.0 * t).sin()
                    + 0.1 * (2.0 * PI * freq_hz * 4.0 * t).sin()
            })
            .collect()
    }

    #[test]
    fn shs_recovers_harmonic_pitch_with_high_ratio() {
        let a3 = synth_harmonic(220.0, 44100.0, 8192);
        let (midi, ratio) = estimate_f0_shs(&a3, 44100.0).expect("shs should succeed");
        assert!((midi - 57.0).abs() <= 1.0, "expected A3 (57), got {midi}");
        assert!(ratio >= 2.2, "expected high harmonic ratio, got {ratio}");

        let a4 = synth_harmonic(440.0, 44100.0, 8192);
        let (midi4, ratio4) = estimate_f0_shs(&a4, 44100.0).expect("shs should succeed");
        assert!((midi4 - 69.0).abs() <= 1.0, "expected A4 (69), got {midi4}");
        assert!(ratio4 >= 2.2, "expected high harmonic ratio, got {ratio4}");
    }
}
