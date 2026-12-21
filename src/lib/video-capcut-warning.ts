// CapCut 保存済み音声の「警告」で止まったジョブ（推しビデオメーカー /admin/video-maker）。
// Worker（oshi-video-maker の src/compositions/site/capcutWarning.ts）は、読み上げの速さだけが他の文と違う場合
// （台本と音声の内容が違う可能性）を致命的なエラーではなく警告として止め、失敗の原因の末尾に機械用の印
// 〔pace-warning:{"v":1,"items":[{"id":"04-third","ratio":0.65}],"captureDir":"out/site/…"}〕 を付ける。
// 管理画面はこの印を読み、警告の内容・パート・速さの比を表示して「警告を確認して生成を続ける」を出す。
// 続けると、失敗したジョブの入力（台本・音声・商品）をそのまま複製し capcutWarningAck を付けた新しいジョブを作る
// （src/server/video-jobs/job-store.ts の continueVideoJobAfterWarning）。Worker は同じ警告だけを解除する。
// 音声の不足・破損・パートの欠落・対応付けの失敗は印が付かない（従来どおりのエラー。続行できない）。

export const CAPCUT_PACE_WARNING_TAG = 'pace-warning';
const MARKER = /\s*〔pace-warning:(\{[^〔〕]*\})〕\s*$/;
const ITEM_ID = /^\d{2}-[a-z0-9_-]+$/;
const CAPTURE_DIR = /^out\/site\/[A-Za-z0-9_-]+\/[0-9TZ-]+$/;

export type CapcutPaceWarning = {
  /** 速さの比が基準より低いパート（中央値=1） */
  items: Array<{ id: string; ratio: number }>;
  /** 警告で止まった生成の出力フォルダ（Worker の Mac 上。撮影画面を使い回す） */
  captureDir: string | null;
  /** 印を除いた、人が読む説明 */
  text: string;
};

export type CapcutWarningAck = {
  version: 1;
  kind: 'narration-pace';
  sourceJobId: string;
  items: Array<{ id: string; ratio: number }>;
  captureDir: string | null;
  acknowledgedAt: string;
};

/** 失敗の原因から警告を読む（印が無い・形が違えば null＝通常のエラー） */
export function parseCapcutPaceWarning(errorMessage: string | null | undefined): CapcutPaceWarning | null {
  if (!errorMessage) return null;
  const m = errorMessage.match(MARKER);
  if (!m) return null;
  let data: unknown;
  try {
    data = JSON.parse(m[1]);
  } catch {
    return null;
  }
  const o = (data ?? {}) as Record<string, unknown>;
  if (o.v !== 1 || !Array.isArray(o.items) || o.items.length === 0 || o.items.length > 10) return null;
  const items: CapcutPaceWarning['items'] = [];
  for (const x of o.items) {
    const y = (x ?? {}) as Record<string, unknown>;
    if (typeof y.id !== 'string' || !ITEM_ID.test(y.id) || typeof y.ratio !== 'number' || !Number.isFinite(y.ratio) || y.ratio < 0 || y.ratio > 5) return null;
    items.push({ id: y.id, ratio: y.ratio });
  }
  const captureDir = typeof o.captureDir === 'string' && CAPTURE_DIR.test(o.captureDir) ? o.captureDir : null;
  return { items, captureDir, text: errorMessage.slice(0, m.index).trim() };
}

export function buildCapcutWarningAck(sourceJobId: string, warning: CapcutPaceWarning, now = new Date()): CapcutWarningAck {
  return { version: 1, kind: 'narration-pace', sourceJobId, items: warning.items, captureDir: warning.captureDir, acknowledgedAt: now.toISOString() };
}
