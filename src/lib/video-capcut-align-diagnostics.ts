// CapCut 音声の字幕(SRT)と台本の対応付けに失敗したジョブの「原因の確認用の情報」（推しビデオメーカー /admin/video-maker）。
// Worker（oshi-video-maker の src/lib/capcutAlignDiagnostics.ts）が失敗の報告（errorDetail.alignDiagnostics）に付けて送り、
// 推しサーチは失敗したジョブの result.alignDiagnostics に保存する（DB の列は増やさない。失敗したジョブの result は空のため）。
// 管理画面は区分ごとの 台本・SRT字幕の原文・時刻・一致度 と、字幕が無いのに音声がある時間帯（字幕漏れの疑い）を表で出す。
// 対応付けの判定（一致度の基準0.5）は Worker 側のまま。ここでは表示するだけ（形が違う・大きすぎる情報は保存しない）。

export type AlignDiagnosticsScene = {
  id: string;
  script: string;
  kana: string;
  srt: string | null;
  cueIndices: number[];
  start: number | null;
  end: number | null;
  similarity: number | null;
};

export type AlignDiagnostics = {
  v: 1;
  threshold: number;
  method: 'mixed' | 'cues';
  scenes: AlignDiagnosticsScene[];
  missingCaptions: Array<{ start: number; end: number; sceneId: string | null }>;
  audioSeconds: number | null;
};

const SCENE_ID = /^\d{2}-[a-z0-9_-]{1,40}$/;
const MAX_SCENES = 20;
const MAX_TEXT = 400;
const MAX_SPANS = 30;

const num = (v: unknown, min: number, max: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null);
const text = (v: unknown): string | null => (typeof v === 'string' ? v.slice(0, MAX_TEXT) : null);

/** Worker が送った情報を検証する（形が違えば null＝保存しない・表示しない） */
export function parseAlignDiagnostics(raw: unknown): AlignDiagnostics | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (o.v !== 1 || !Array.isArray(o.scenes) || o.scenes.length === 0 || o.scenes.length > MAX_SCENES) return null;
  const threshold = num(o.threshold, 0, 1);
  if (threshold === null) return null;
  const scenes: AlignDiagnosticsScene[] = [];
  for (const x of o.scenes) {
    const y = (x ?? {}) as Record<string, unknown>;
    if (typeof y.id !== 'string' || !SCENE_ID.test(y.id)) return null;
    const script = text(y.script);
    const kana = text(y.kana);
    if (script === null || kana === null) return null;
    const cueIndices = Array.isArray(y.cueIndices) ? y.cueIndices.filter((i): i is number => Number.isInteger(i) && i >= 0 && i < 100000).slice(0, 200) : [];
    scenes.push({
      id: y.id,
      script,
      kana,
      srt: y.srt === null ? null : text(y.srt),
      cueIndices,
      start: num(y.start, 0, 3600),
      end: num(y.end, 0, 3600),
      similarity: num(y.similarity, 0, 1),
    });
  }
  const missingCaptions = (Array.isArray(o.missingCaptions) ? o.missingCaptions : [])
    .slice(0, MAX_SPANS)
    .map((x) => {
      const y = (x ?? {}) as Record<string, unknown>;
      const start = num(y.start, 0, 3600);
      const end = num(y.end, 0, 3600);
      if (start === null || end === null || end < start) return null;
      return { start, end, sceneId: typeof y.sceneId === 'string' && SCENE_ID.test(y.sceneId) ? y.sceneId : null };
    })
    .filter((x): x is { start: number; end: number; sceneId: string | null } => !!x);
  return { v: 1, threshold, method: o.method === 'mixed' ? 'mixed' : 'cues', scenes, missingCaptions, audioSeconds: num(o.audioSeconds, 0, 3600) };
}

/** 失敗したジョブの result から読む（無ければ null） */
export function alignDiagnosticsOfResult(result: Record<string, unknown> | null | undefined): AlignDiagnostics | null {
  return result ? parseAlignDiagnostics(result.alignDiagnostics) : null;
}
