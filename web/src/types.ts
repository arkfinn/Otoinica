export interface FileEntryInput {
  path: string;
  bytes: Uint8Array;
  headerOnly?: boolean;
}

export interface AnalysisInput {
  files: FileEntryInput[];
  selectedEmotion?: string;
  wavSampleLimitPerEmotion: number;
}

export interface BipolarBars {
  pitchBand: number;  // -1.0 (低音) ..= 1.0 (高音)
  texture: number;    // -1.0 (エアリー/息) ..= 1.0 (ソリッド/芯)
  clarity: number;    // -1.0 (ハスキー/ざらつき) ..= 1.0 (クリア/澄み)
  brightness: number; // -1.0 (ダーク) ..= 1.0 (ブライト)
  attack: number;     // -1.0 (なめらか) ..= 1.0 (はきはき/鋭い)
}

export interface RadarMetrics {
  power: number;          // 0.0 ..= 1.0
  quirk: number;          // 0.0 ..= 1.0
  highRangeFit: number;   // 0.0 ..= 1.0
  lowRangeFit: number;    // 0.0 ..= 1.0
  expressionSpan: number; // 0.0 ..= 1.0
}

export type GroupCode = "L" | "G" | "F" | "B" | "M";
export type StyleType = 1 | 2 | 3 | 4;
export type TypeCodeString = `${GroupCode}${StyleType}`;

export interface ClassificationResult {
  primary: TypeCodeString;
  secondary: TypeCodeString;
  confidence: number; // 0.0 ..= 1.0
}

export type AnomalyCode =
  | "DUP_ALIAS"
  | "MISSING_FILE"
  | "WAV_MISMATCH"
  | "FRQ_OCTAVE"
  | "FRQ_JUMP"
  | "FRQ_SILENCE";

export interface AnomalyItem {
  severity: "warn" | "error";
  code: AnomalyCode;
  path: string;
  alias?: string;
  detail: string;
}

export interface EmotionSummary {
  name: string;
  minMidi: number;
  maxMidi: number;
  medianHz: number;
  entryCount: number;
  bipolar: BipolarBars;
  radar: RadarMetrics;
  recommendedRange?: string;
}

export interface AnalysisSummary {
  totalWavCount: number;
  sampledWavCount: number;
  totalFrqCount: number;
  totalOtoEntries: number;
  encodingFallbacks: string[];
}

export interface AnalysisOutput {
  singerName: string;
  emotions: EmotionSummary[];
  classification: ClassificationResult;
  anomalies: AnomalyItem[];
  warnings: string[];
  mainImagePath?: string;
  summary?: AnalysisSummary;
}

export interface ExtractedPalette {
  primaryColor: string;
  secondaryColor: string;
  tertiaryColor: string;
  accentColor: string;
  secondaryAccentColor: string;
  bgColor: string;
  inkColor: string;
  mutedInkColor: string;
  surfaceColor: string;
  borderColor: string;
}

export type CardTheme = "light" | "dark";

export interface ManualAdjustments {
  bipolar: BipolarBars;
  radar: RadarMetrics;
}

export type WorkerRequest =
  | {
      type: "analyze";
      files: File[];
      selectedEmotion?: string;
      wavSampleLimitPerEmotion: number;
    }
  | {
      type: "analyzeZip";
      zipFile: File;
      selectedEmotion?: string;
      wavSampleLimitPerEmotion: number;
    };

export type WorkerResponse =
  | { type: "progress"; stage: string; current?: number; total?: number }
  | {
      type: "result";
      output: AnalysisOutput;
      elapsedMs: number;
      imageFiles?: File[];
    }
  | { type: "error"; message: string };
