use std::fmt;

use serde::{Deserialize, Serialize};

pub const DEFAULT_SAMPLE_LIMIT: usize = 3;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileEntryInput {
    pub path: String,
    pub bytes: Vec<u8>,
    #[serde(default)]
    pub header_only: bool,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalysisInput {
    pub files: Vec<FileEntryInput>,
    #[serde(default)]
    pub selected_emotion: Option<String>,
    #[serde(default = "default_sample_limit")]
    pub wav_sample_limit_per_emotion: usize,
}

fn default_sample_limit() -> usize {
    DEFAULT_SAMPLE_LIMIT
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BipolarBars {
    pub pitch_band: f64,
    pub texture: f64, // -1.0 (エアリー/息) ..= 1.0 (ソリッド/芯)
    #[serde(default)]
    pub clarity: f64, // -1.0 (ハスキー/ざらつき) ..= 1.0 (クリア/澄み)
    pub brightness: f64,
    pub attack: f64,
}

impl Default for BipolarBars {
    fn default() -> Self {
        Self {
            pitch_band: 0.0,
            texture: 0.0,
            clarity: 0.0,
            brightness: 0.0,
            attack: 0.0,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RadarMetrics {
    pub power: f64,
    pub quirk: f64,
    pub high_range_fit: f64,
    pub low_range_fit: f64,
    pub expression_span: f64,
}

impl Default for RadarMetrics {
    fn default() -> Self {
        Self {
            power: 0.5,
            quirk: 0.3,
            high_range_fit: 0.5,
            low_range_fit: 0.5,
            expression_span: 0.3,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum GroupCode {
    L,
    G,
    F,
    B,
    M,
}

impl GroupCode {
    pub fn as_str(self) -> &'static str {
        match self {
            GroupCode::L => "L",
            GroupCode::G => "G",
            GroupCode::F => "F",
            GroupCode::B => "B",
            GroupCode::M => "M",
        }
    }
}

impl fmt::Display for GroupCode {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct TypeCode {
    pub group: GroupCode,
    pub style: u8,
}

impl TypeCode {
    pub fn format_code(self) -> String {
        self.to_string()
    }
}

impl fmt::Display for TypeCode {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}{}", self.group, self.style)
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClassificationResult {
    pub primary: String,
    pub secondary: String,
    pub confidence: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AnomalySeverity {
    Warn,
    Error,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum AnomalyCode {
    #[serde(rename = "DUP_ALIAS")]
    DupAlias,
    #[serde(rename = "MISSING_FILE")]
    MissingFile,
    #[serde(rename = "WAV_MISMATCH")]
    WavMismatch,
    #[serde(rename = "FRQ_OCTAVE")]
    FrqOctave,
    #[serde(rename = "FRQ_JUMP")]
    FrqJump,
    #[serde(rename = "FRQ_SILENCE")]
    FrqSilence,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnomalyItem {
    pub severity: AnomalySeverity,
    pub code: AnomalyCode,
    pub path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub alias: Option<String>,
    pub detail: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmotionSummary {
    pub name: String,
    pub min_midi: f64,
    pub max_midi: f64,
    pub median_hz: f64,
    pub entry_count: usize,
    pub bipolar: BipolarBars,
    pub radar: RadarMetrics,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub recommended_range: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalysisSummary {
    pub total_wav_count: usize,
    pub sampled_wav_count: usize,
    pub total_frq_count: usize,
    pub total_oto_entries: usize,
    pub encoding_fallbacks: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalysisOutput {
    pub singer_name: String,
    pub emotions: Vec<EmotionSummary>,
    pub classification: ClassificationResult,
    pub anomalies: Vec<AnomalyItem>,
    pub warnings: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub main_image_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub summary: Option<AnalysisSummary>,
}
