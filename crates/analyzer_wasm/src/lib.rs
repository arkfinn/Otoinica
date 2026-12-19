use analyzer_core::model::{AnalysisInput, FileEntryInput, DEFAULT_SAMPLE_LIMIT};
use serde::Deserialize;
use wasm_bindgen::prelude::*;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct FileSpan {
    path: String,
    offset: usize,
    length: usize,
    #[serde(default)]
    header_only: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct BinaryMeta {
    files: Vec<FileSpan>,
    #[serde(default)]
    selected_emotion: Option<String>,
    #[serde(default = "default_sample_limit")]
    wav_sample_limit_per_emotion: usize,
}

fn default_sample_limit() -> usize {
    DEFAULT_SAMPLE_LIMIT
}

fn to_js_err(prefix: &str, err: impl std::fmt::Display) -> JsValue {
    JsValue::from_str(&format!("{}: {}", prefix, err))
}

fn serialize_output(output: &analyzer_core::model::AnalysisOutput) -> Result<String, JsValue> {
    serde_json::to_string(output).map_err(|e| to_js_err("出力JSONの生成に失敗しました", e))
}

/// 入力JSON（AnalysisInput）を受け取り、解析結果JSON（AnalysisOutput）を返す。
#[wasm_bindgen]
pub fn analyze_voice_pack(input_json: &str) -> Result<String, JsValue> {
    let input: AnalysisInput = serde_json::from_str(input_json)
        .map_err(|e| to_js_err("入力JSONのパースに失敗しました", e))?;
    let output = analyzer_core::analyze_voice_pack(&input);
    serialize_output(&output)
}

/// WorkerからUint8Arrayを直接渡す場合の高速エントリ（JSON文字列を返す）。
#[wasm_bindgen]
pub fn analyze_voice_pack_bin(meta_json: &str, flat_bytes: &[u8]) -> Result<String, JsValue> {
    let meta: BinaryMeta = serde_json::from_str(meta_json)
        .map_err(|e| to_js_err("メタJSONのパースに失敗しました", e))?;

    let mut files = Vec::with_capacity(meta.files.len());
    for span in meta.files {
        let end = span.offset.saturating_add(span.length);
        if end > flat_bytes.len() {
            return Err(to_js_err("ファイル境界が範囲外です", &span.path));
        }
        files.push(FileEntryInput {
            path: span.path,
            bytes: flat_bytes[span.offset..end].to_vec(),
            header_only: span.header_only,
        });
    }

    let input = AnalysisInput {
        files,
        selected_emotion: meta.selected_emotion,
        wav_sample_limit_per_emotion: meta.wav_sample_limit_per_emotion,
    };
    let output = analyzer_core::analyze_voice_pack(&input);
    serialize_output(&output)
}
