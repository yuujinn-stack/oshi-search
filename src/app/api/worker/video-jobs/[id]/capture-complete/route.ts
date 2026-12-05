import { NextRequest } from 'next/server';
import { head } from '@vercel/blob';
import { completeVideoJob, getOwnedProcessingJob, VideoJobError } from '@/server/video-jobs/job-store';
import { handleWorkerRequest, num, parseJobId, str } from '@/server/video-jobs/worker-route';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** 1回の取得で保存する画像の上限（検索演出 約8枚 + 公演 最大4枚） */
const MAX_SHOTS = 20;

/**
 * スクリーンショットの取得だけのジョブ（ライブDVD・Blu-ray紹介の実画面型）の完了報告。動画は作らない。
 * 画像の URL は Worker の申告をそのまま信用せず、Blob を実際に確認（head）し、このジョブ専用の shot パス・image/png のものだけ保存する。
 * 撮影元の URL は推しサーチ本番（https://oshi-search.jp）のものだけ保存する
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handleWorkerRequest(req, async ({ workerId, body }) => {
    const jobId = parseJobId(id);
    const job = await getOwnedProcessingJob(jobId, workerId);
    if (!job) throw new VideoJobError('このWorkerが実行中のジョブではありません。', 409);
    if ((job.templateInput as { capturePreview?: unknown } | null)?.capturePreview !== true) throw new VideoJobError('スクリーンショットの取得のジョブではありません。', 400);
    const raw = Array.isArray(body.shots) ? body.shots.slice(0, MAX_SHOTS) : [];
    if (raw.length === 0) throw new VideoJobError('撮影した画像がありません。', 400);
    const expected = new RegExp(`^video-jobs/${jobId}/shot-[0-9a-f]{16}\\.png$`);
    const siteUrl = (v: unknown) => {
      const u = str(v, 1000);
      return u && /^https:\/\/oshi-search\.jp(\/|$)/.test(u) ? u : null;
    };
    const shots: Array<Record<string, unknown>> = [];
    for (const x of raw) {
      const r = (x ?? {}) as Record<string, unknown>;
      const url = str(r.url, 1000);
      if (!url) throw new VideoJobError('画像のURLがありません。', 400);
      const blob = await head(url).catch(() => null);
      if (!blob || !expected.test(blob.pathname) || blob.contentType !== 'image/png') throw new VideoJobError('アップロードされた画像を確認できませんでした。', 400);
      const group = r.group === 'search' || r.group === 'performance' ? r.group : null;
      if (!group) throw new VideoJobError('画像の種類が不正です。', 400);
      shots.push({
        url: blob.url,
        pathname: blob.pathname,
        sizeBytes: blob.size,
        group,
        label: str(r.label, 120) ?? '',
        sourceUrl: siteUrl(r.sourceUrl),
        width: num(r.width),
        height: num(r.height),
      });
    }
    const pageUrls = (Array.isArray(body.pageUrls) ? body.pageUrls : []).map(siteUrl).filter((u): u is string => !!u).slice(0, 20);
    const notes = (Array.isArray(body.notes) ? body.notes : []).map((n) => str(n, 300)).filter((n): n is string => !!n).slice(0, 20);
    const completed = await completeVideoJob(jobId, workerId, {
      videoUrl: null,
      videoSizeBytes: null,
      durationSec: null,
      qaStatus: null,
      qaWarnings: [],
      qaReport: null,
      postTexts: null,
      narrationScript: null,
      result: { capturePreview: { version: 1, capturedAt: new Date().toISOString(), shots, pageUrls, notes } },
      workerExportDir: null,
      personSlug: job.personSlug,
    });
    return { ok: true, jobId: completed.id, shots: shots.length };
  });
}
