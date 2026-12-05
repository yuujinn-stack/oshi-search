import { NextRequest } from 'next/server';
import { randomBytes } from 'node:crypto';
import { generateClientTokenFromReadWriteToken } from '@vercel/blob/client';
import { assignVideoPathname, getOwnedProcessingJob, VideoJobError } from '@/server/video-jobs/job-store';
import { handleWorkerRequest, num, parseJobId } from '@/server/video-jobs/worker-route';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
const TOKEN_TTL_MS = 30 * 60_000;
const MAX_SHOT_BYTES = 15 * 1024 * 1024;

/**
 * final.mp4 をWorkerからVercel Blobへ直接アップロードするための一時許可（client token）を発行する。
 * 動画本体はこのAPIを通らない（Vercel関数のリクエストサイズ上限を避けるため）。
 * 許可は「このジョブ専用の1つのパス・video/mp4のみ・200MBまで・30分で失効・上書き不可」に限定し、
 * パスはサーバー側で決めてDBに記録する（完了報告時に一致を確認する）。BLOB_READ_WRITE_TOKEN自体は渡さない。
 *
 * kind='igReel' のときは、Instagram Reels向けの互換動画（ig-reel.mp4、Phase R1a）用に同じ条件の許可を
 * 「video-jobs/{jobId}/ig-reel-{乱数}.mp4」へ発行する。final.mp4のパス（video_pathname）は変更しない
 * （完了報告時に、このジョブ専用のig-reelパスであることを確認する）。
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handleWorkerRequest(req, async ({ workerId, body }) => {
    const jobId = parseJobId(id);
    const size = num(body.fileSizeBytes);
    if (size === null || size <= 0 || size > MAX_VIDEO_BYTES) {
      throw new VideoJobError(`動画サイズが不正です（上限${MAX_VIDEO_BYTES / 1024 / 1024}MB）。`, 400);
    }
    let pathname: string;
    // スクリーンショットの取得だけのジョブ（ライブDVD・Blu-ray紹介）: 撮影した画像1枚（PNG・15MBまで）。このジョブ専用のパス
    if (body.kind === 'shot') {
      if (size > MAX_SHOT_BYTES) throw new VideoJobError(`画像のサイズが大きすぎます（上限${MAX_SHOT_BYTES / 1024 / 1024}MB）。`, 400);
      const job = await getOwnedProcessingJob(jobId, workerId);
      if (!job) throw new VideoJobError('このWorkerが実行中のジョブではありません。', 409);
      if ((job.templateInput as { capturePreview?: unknown } | null)?.capturePreview !== true) throw new VideoJobError('スクリーンショットの取得のジョブではありません。', 400);
      const shotPath = `video-jobs/${jobId}/shot-${randomBytes(8).toString('hex')}.png`;
      const shotToken = await generateClientTokenFromReadWriteToken({
        pathname: shotPath,
        allowedContentTypes: ['image/png'],
        maximumSizeInBytes: MAX_SHOT_BYTES,
        validUntil: Date.now() + TOKEN_TTL_MS,
        addRandomSuffix: false,
        allowOverwrite: false,
      });
      return { pathname: shotPath, clientToken: shotToken };
    }
    if (body.kind === 'sns') {
      // SNS別の完成動画（CTA を差し替えた instagram.mp4 / tiktok.mp4）。final.mp4 のパス（video_pathname）は変更しない
      const sns = body.sns === 'instagram' || body.sns === 'tiktok' ? body.sns : null;
      if (!sns) throw new VideoJobError('SNSの指定が不正です。', 400);
      if (!(await getOwnedProcessingJob(jobId, workerId))) throw new VideoJobError('このWorkerが実行中のジョブではありません。', 409);
      pathname = `video-jobs/${jobId}/sns-${sns}-${randomBytes(8).toString('hex')}.mp4`;
    } else if (body.kind === 'igReel') {
      if (!(await getOwnedProcessingJob(jobId, workerId))) throw new VideoJobError('このWorkerが実行中のジョブではありません。', 409);
      pathname = `video-jobs/${jobId}/ig-reel-${randomBytes(8).toString('hex')}.mp4`;
    } else {
      pathname = `video-jobs/${jobId}/final-${randomBytes(8).toString('hex')}.mp4`;
      await assignVideoPathname(jobId, workerId, pathname);
    }
    const clientToken = await generateClientTokenFromReadWriteToken({
      pathname,
      allowedContentTypes: ['video/mp4'],
      maximumSizeInBytes: MAX_VIDEO_BYTES,
      validUntil: Date.now() + TOKEN_TTL_MS,
      addRandomSuffix: false,
      allowOverwrite: false,
    });
    return { pathname, clientToken };
  });
}
