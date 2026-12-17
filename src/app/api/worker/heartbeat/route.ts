import { NextRequest } from 'next/server';
import {
  touchVideoJobHeartbeat,
  upsertWorkerHeartbeat,
  type CapcutStoreEntry,
  type CapcutJobAudioEvent,
  type CapcutStoreReport,
  type CapcutStoreStatus,
  type First3QueueProgress,
  type First3ScriptStatus,
  type WorkerTemplateInfo,
} from '@/server/video-jobs/job-store';
import { listPendingScriptRequests, listPronunciationReadings, markScriptRequestsHandled } from '@/server/video-jobs/script-prep-store';
import { parseSharedCapcutRequirement } from '@/lib/oshi-vod/video-feature';
import { handleWorkerRequest, num, parseJobId, str } from '@/server/video-jobs/worker-route';
import { isTemplateInputKind } from '@/lib/video-template-input';
import { parseSonkamoScriptTemplate } from '@/lib/video-sonkamo-script';
import { parseSnsCtaAudioReport, parseSnsCtaCapability } from '@/lib/video-sns-output';
import { parseFollowScriptReport } from '@/lib/video-follow-reel';
import { parseMediaScriptReport } from '@/lib/video-media-reel';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const capcutStatuses = new Set<CapcutStoreStatus>(['ready', 'stale', 'missing', 'check_failed']);
const scriptStatuses = new Set<First3ScriptStatus>(['ready_script', 'needs_reading', 'insufficient_works', 'pending', 'error']);
const queueStatuses = new Set<First3QueueProgress['status']>(['idle', 'running', 'done', 'stopped', 'failed']);

/** Workerから届いた人物×テンプレートの状態（型・長さを検証する） */
function sanitizeEntries(raw: unknown[]): CapcutStoreEntry[] {
  return raw
    .slice(0, 2000)
    .map((e) => e as Record<string, unknown>)
    .filter((e) => typeof e.personName === 'string' && typeof e.templateId === 'string' && capcutStatuses.has(e.status as CapcutStoreStatus))
    .map((e) => ({
      personName: str(e.personName, 100)!,
      personSlug: str(e.personSlug, 100) ?? '',
      templateId: str(e.templateId, 100)!,
      status: e.status as CapcutStoreStatus,
      message: str(e.message, 500) ?? '',
      scriptText: str(e.scriptText, 3000),
      speechScriptText: str(e.speechScriptText, 3000),
      unresolvedReadings: (Array.isArray(e.unresolvedReadings) ? e.unresolvedReadings : [])
        .slice(0, 20)
        .map((u) => u as Record<string, unknown>)
        .filter((u) => (u.kind === 'person' || u.kind === 'work' || u.kind === 'service' || u.kind === 'other') && typeof u.text === 'string')
        .map((u) => ({ kind: u.kind as 'person' | 'work' | 'service' | 'other', text: str(u.text, 200)! })),
      scriptHash: str(e.scriptHash, 64),
      savedScriptHash: str(e.savedScriptHash, 64),
      duration: num(e.duration),
      updatedAt: str(e.updatedAt, 40),
      fileBaseName: str(e.fileBaseName, 200) ?? '',
      ...(scriptStatuses.has(e.scriptStatus as First3ScriptStatus)
        ? {
            scriptStatus: e.scriptStatus as First3ScriptStatus,
            scriptError: str(e.scriptError, 500),
            selectedAt: str(e.selectedAt, 40),
            reselectNote: sanitizeReselectNote(e.reselectNote),
            works: sanitizeFirst3Works(e.works),
            fixedWorks: e.fixedWorks === true,
            eligibleCount: typeof e.eligibleCount === 'number' && e.eligibleCount >= 0 && e.eligibleCount < 3 ? Math.floor(e.eligibleCount) : null,
            excludedWorks: (Array.isArray(e.excludedWorks) ? e.excludedWorks : [])
              .slice(0, 100)
              .map((w) => w as Record<string, unknown>)
              .filter((w) => typeof w.id === 'string' && typeof w.title === 'string')
              .map((w) => ({ id: str(w.id, 200)!, title: str(w.title, 200)!, kind: w.kind === 'vod_check' ? ('vod_check' as const) : ('exclude' as const) })),
            ...(e.videoStatus === 'current' || e.videoStatus === 'outdated' || e.videoStatus === 'none' ? { videoStatus: e.videoStatus } : {}),
          }
        : {}),
    }));
}

/** まず見る3作: 直近の「再選定」の結果 */
function sanitizeReselectNote(raw: unknown): { at: string; changed: boolean; message: string } | null {
  const n = raw as Record<string, unknown> | null | undefined;
  if (!n || typeof n.changed !== 'boolean' || typeof n.message !== 'string') return null;
  return { at: str(n.at, 40) ?? '', changed: n.changed, message: str(n.message, 300)! };
}

/** まず見る3作: 台本に使っている3作品 */
function sanitizeFirst3Works(raw: unknown): Array<{ id: string | null; title: string; kind: string | null; year: number | null }> | null {
  if (!Array.isArray(raw) || raw.length !== 3) return null;
  const works = raw.map((w) => w as Record<string, unknown>).filter((w) => typeof w.title === 'string');
  if (works.length !== 3) return null;
  const ACCESS = new Set(['見放題', '無料', '広告付き無料']);
  return works.map((w) => ({
    id: str(w.id, 200),
    title: str(w.title, 200)!,
    kind: str(w.kind, 20),
    year: num(w.year),
    reason: str(w.reason, 300),
    access: typeof w.access === 'string' && ACCESS.has(w.access) ? (w.access as '見放題' | '無料' | '広告付き無料') : null,
    services: (Array.isArray(w.services) ? w.services : []).filter((x): x is string => typeof x === 'string').slice(0, 10).map((x) => x.slice(0, 100)),
    checkedAt: str(w.checkedAt, 40),
    extra: w.extra === true,
    videoTitle: str(w.videoTitle, 100),
    titleTooLong: w.titleTooLong === true,
  }));
}

/** まず見る3作の台本準備キューの進捗 */
function sanitizeQueue(raw: unknown): First3QueueProgress | undefined {
  const q = raw as Record<string, unknown> | undefined;
  if (!q || !queueStatuses.has(q.status as First3QueueProgress['status'])) return undefined;
  const c = (q.counts ?? {}) as Record<string, unknown>;
  return {
    status: q.status as First3QueueProgress['status'],
    requestedAt: str(q.requestedAt, 40),
    total: num(q.total) ?? 0,
    processed: num(q.processed) ?? 0,
    reselectPending: num(q.reselectPending) ?? 0,
    counts: { selected: num(c.selected) ?? 0, insufficient: num(c.insufficient) ?? 0, skipped: num(c.skipped) ?? 0, errors: num(c.errors) ?? 0 },
    message: str(q.message, 300),
    updatedAt: str(q.updatedAt, 40) ?? new Date().toISOString(),
  };
}

/**
 * Workerの生存報告。テンプレート一覧（正本はoshi-video-makerのVIDEO_TEMPLATE_REGISTRY）と
 * 対応人物名を毎回まとめて受け取り、video_workersへ保存する。実行中ジョブがあればそのheartbeatも更新する。
 */
const JOB_AUDIO_STATUSES = new Set(['detected', 'attached', 'error']);
const JOB_ID_RE = /^[0-9a-f-]{36}$/;
/** フォロー獲得リールの CapCut 音声の自動取り込みの出来事（型・長さを検証。最大30件） */
function sanitizeJobAudioEvents(raw: unknown[]): CapcutJobAudioEvent[] {
  return raw
    .slice(0, 30)
    .map((e) => (e ?? {}) as Record<string, unknown>)
    .filter((e) => typeof e.fileBase === 'string' && typeof e.jobKey === 'string' && JOB_AUDIO_STATUSES.has(String(e.status)))
    .map((e) => ({
      fileBase: str(e.fileBase, 200)!,
      jobKey: str(e.jobKey, 20)!,
      sourceJobId: typeof e.sourceJobId === 'string' && JOB_ID_RE.test(e.sourceJobId) ? e.sourceJobId : null,
      status: e.status as CapcutJobAudioEvent['status'],
      message: str(e.message, 500) ?? '',
      voicedJobId: typeof e.voicedJobId === 'string' && JOB_ID_RE.test(e.voicedJobId) ? e.voicedJobId : null,
      at: str(e.at, 40) ?? new Date().toISOString(),
    }));
}

export async function POST(req: NextRequest) {
  return handleWorkerRequest(req, async ({ workerId, body }) => {
    // テンプレートは現在49種類（推しサーチ総合紹介動画の10種類を含む）。上限で一覧の末尾が黙って落ちないよう余裕を持たせる
    const templates: WorkerTemplateInfo[] = (Array.isArray(body.templates) ? body.templates : [])
      .slice(0, 100)
      .map((t) => t as Record<string, unknown>)
      .filter((t) => typeof t.templateId === 'string')
      .map((t) => ({
        templateId: str(t.templateId, 100)!,
        name: str(t.name, 200) ?? String(t.templateId),
        description: str(t.description, 500) ?? '',
        version: num(t.version) ?? 1,
        aspectRatio: str(t.aspectRatio, 20) ?? undefined,
        narrationModes: (Array.isArray(t.narrationModes) ? t.narrationModes : [])
          .filter((m): m is string => m === 'none' || m === 'auto' || m === 'capcut'),
        // テンプレート共通のCapCut音声（送られてきたテンプレートだけ）
        ...(t.sharedCapcut && typeof t.sharedCapcut === 'object'
          ? {
              sharedCapcut: {
                ready: (t.sharedCapcut as Record<string, unknown>).ready === true,
                durationSeconds: num((t.sharedCapcut as Record<string, unknown>).durationSeconds),
                message: str((t.sharedCapcut as Record<string, unknown>).message, 300) ?? '',
                // 共通音声を使える条件（推しでサブスク比較だけ。知らない種別・不正な値は保存しない＝条件不明として扱う）
                ...(parseSharedCapcutRequirement((t.sharedCapcut as Record<string, unknown>).requires)
                  ? { requires: parseSharedCapcutRequirement((t.sharedCapcut as Record<string, unknown>).requires)! }
                  : {}),
              },
            }
          : {}),
        // 複数人物を1本の動画にするテンプレートだけ（推しサーチが知っている種別のみ受け付ける）
        ...(isTemplateInputKind(t.templateInputKind) ? { templateInputKind: t.templateInputKind } : {}),
        // 推し活で損してるかも？だけ: 台本の雛形（形が違えば保存しない＝管理画面では原稿を作れない）
        ...(parseSonkamoScriptTemplate(t.scriptTemplate) ? { scriptTemplate: parseSonkamoScriptTemplate(t.scriptTemplate)! } : {}),
        // フォロー獲得リールだけ: 固定辞書の読みなど（形が違えば保存しない）
        ...(parseFollowScriptReport(t.followScript) ? { followScript: parseFollowScriptReport(t.followScript)! } : {}),
        // 推しサーチ総合紹介動画だけ: 台本（形が違う・テンプレートIDが合わなければ保存しない＝管理画面では台本を表示できない）
        ...(parseMediaScriptReport(t.mediaScript)?.templateId === t.templateId ? { mediaScript: parseMediaScriptReport(t.mediaScript)! } : {}),
        // SNS別CTA（TikTok 版など CTA の差し替え）に対応するナレーション方式（形が違えば保存しない＝未対応として扱う）
        ...(parseSnsCtaCapability(t.snsCta) ? { snsCta: parseSnsCtaCapability(t.snsCta)! } : {}),
        // スクリーンショットの取得だけのジョブに対応（ライブDVD・Blu-ray紹介の実画面型。報告した Worker だけ）
        ...(t.capturePreview === true ? { capturePreview: true } : {}),
        ...(t.groupTarget === true ? { groupTarget: true } : {}),
      }));
    const persons = (Array.isArray(body.persons) ? body.persons : [])
      .filter((p): p is string => typeof p === 'string')
      .slice(0, 1000)
      .map((p) => p.slice(0, 100));
    // CapCut保存済み音声の状態（送られてきたときだけ。型・長さを検証して保存）
    let capcutStore: CapcutStoreReport | undefined;
    const rawCapcut = body.capcutStore as Record<string, unknown> | undefined;
    if (rawCapcut && Array.isArray(rawCapcut.entries)) {
      capcutStore = {
        inboxDir: str(rawCapcut.inboxDir, 200) ?? '',
        reportedAt: str(rawCapcut.reportedAt, 40) ?? new Date().toISOString(),
        entries: sanitizeEntries(rawCapcut.entries),
        prepareFailures: (Array.isArray(rawCapcut.prepareFailures) ? rawCapcut.prepareFailures : [])
          .slice(0, 100)
          .map((f) => f as Record<string, unknown>)
          .filter((f) => typeof f.personName === 'string')
          .map((f) => ({
            personName: str(f.personName, 100)!,
            message: str(f.message, 500) ?? '',
            at: str(f.at, 40) ?? new Date().toISOString(),
          })),
        ...(Array.isArray(rawCapcut.scriptOnlyEntries) ? { scriptOnlyEntries: sanitizeEntries(rawCapcut.scriptOnlyEntries) } : {}),
        ...(Array.isArray(rawCapcut.groupEntries) ? { groupEntries: sanitizeEntries(rawCapcut.groupEntries) } : {}),
        ...(sanitizeQueue(rawCapcut.first3Queue) ? { first3Queue: sanitizeQueue(rawCapcut.first3Queue) } : {}),
        ...(Array.isArray(rawCapcut.jobAudioEvents) ? { jobAudioEvents: sanitizeJobAudioEvents(rawCapcut.jobAudioEvents) } : {}),
        ...(typeof rawCapcut.inboxPath === 'string' && rawCapcut.inboxPath.startsWith('/') ? { inboxPath: str(rawCapcut.inboxPath, 500)! } : {}),
        // SNS別CTAのナレーション（全テンプレート共通の CapCut 音声）の保存状況
        ...(parseSnsCtaAudioReport(rawCapcut.snsCtaAudio) ? { snsCtaAudio: parseSnsCtaAudioReport(rawCapcut.snsCtaAudio)! } : {}),
      };
    }
    const capcutPrepareRequests = await upsertWorkerHeartbeat({ workerId, version: str(body.version, 50), templates, persons, capcutStore });
    if (typeof body.currentJobId === 'string') {
      await touchVideoJobHeartbeat(parseJobId(body.currentJobId), workerId);
    }
    // まず見る3作の台本準備: Workerが処理した依頼を処理済みにし、未処理の依頼と（版が変わっていれば）登録済みの読みを返す
    if (Array.isArray(body.handledScriptRequestIds)) {
      await markScriptRequestsHandled(body.handledScriptRequestIds.filter((id): id is number => typeof id === 'number'));
    }
    const scriptRequests = await listPendingScriptRequests();
    const readings = typeof body.readingsVersion === 'string' ? await listPronunciationReadings() : null;
    const pronunciationReadings =
      readings && readings.version !== body.readingsVersion
        ? { version: readings.version, readings: readings.readings.map((r) => ({ sourceText: r.sourceText, reading: r.reading })) }
        : undefined;
    // 管理画面から依頼されたCapCut台本の準備（Workerが人物ページを取得する）
    return { ok: true, capcutPrepareRequests, scriptRequests, ...(pronunciationReadings ? { pronunciationReadings } : {}) };
  });
}
