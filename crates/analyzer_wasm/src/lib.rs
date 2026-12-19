use analyzer_core::model::AnalysisInput;
use wasm_bindgen::prelude::*;

/// 入力JSON（AnalysisInput）を受け取り、解析結果JSON（AnalysisOutput）を返す。
#[wasm_bindgen]
pub fn analyze_voice_pack(input_json: &str) -> Result<String, JsValue> {
    let input: AnalysisInput = serde_json::from_str(input_json)
        .map_err(|e| JsValue::from_str(&format!("入力JSONのパースに失敗しました: {}", e)))?;
    let output = analyzer_core::analyze_voice_pack(&input);
    serde_json::to_string(&output)
        .map_err(|e| JsValue::from_str(&format!("出力JSONの生成に失敗しました: {}", e)))
}

/// WorkerからUint8Arrayを直接渡す場合の高速エントリ（JSON文字列を返す）。
#[wasm_bindgen]
pub fn analyze_voice_pack_bin(meta_json: &str, flat_bytes: &[u8]) -> Result<String, JsValue> {
    #[derive(serde::Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct FileSpan {
        path: String,
        offset: usize,
        length: usize,
        #[serde(default)]
        header_only: bool,
    }

    #[derive(serde::Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct BinaryMeta {
        files: Vec<FileSpan>,
        #[serde(default)]
        selected_emotion: Option<String>,
        #[serde(default = "default_limit")]
        wav_sample_limit_per_emotion: usize,
    }

    fn default_limit() -> usize {
        3
    }

    let meta: BinaryMeta = serde_json::from_str(meta_json)
        .map_err(|e| JsValue::from_str(&format!("メタJSONのパースに失敗しました: {}", e)))?;

    let mut files = Vec::with_capacity(meta.files.len());
    for span in meta.files {
        let end = span.offset.saturating_add(span.length);
        if end > flat_bytes.len() {
            return Err(JsValue::from_str(&format!(
                "ファイル境界が範囲外です: {}",
                span.path
            )));
        }
        files.push(analyzer_core::model::FileEntryInput {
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
    serde_json::to_string(&output)
        .map_err(|e| JsValue::from_str(&format!("出力JSONの生成に失敗しました: {}", e)))
}
