import 'server-only';
import { randomUUID } from 'node:crypto';
import { and, desc, eq, lt, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { videoGenerationJobs, videoWorkers } from '@/db/schema';
import { personVideoSlug } from './person-slug';
import { isOshiShortGroupInput } from '@/lib/video-oshi-short-group';
import { buildCapcutWarningAck, parseCapcutPaceWarning } from '@/lib/video-capcut-warning';
import {
  OSHI_VOD_COMPARE_INPUT_KIND,
  isOshiMediaInput,
  parseTemplateInput,
  TemplateInputError,
  type TemplateInputKind,
  type VideoTemplateInput,
} from '@/lib/video-template-input';
import { checkVodCompareSharedCapcut, type SharedCapcutRequirement } from '@/lib/oshi-vod/video-feature';
import type { FollowScriptReport } from '@/lib/video-follow-reel';
import type { MediaScriptReport } from '@/lib/video-media-reel';
import type { SonkamoScriptTemplate } from '@/lib/video-sonkamo-script';
import {
  parseSnsOutputRequest,
  SNS_TARGET_LABELS,
  SnsOutputError,
  splitSnsOutput,
  type SnsCtaAudioReport,
  type SnsCtaCapability,
  type SnsOutputRequest,
} from '@/lib/video-sns-output';

/**
 * 動画生成ジョブ（video_generation_jobs）とWorker情報（video_workers）の読み書き。
 * - 管理画面（/api/admin/video-jobs）: 作成・一覧・キャンセル・再生成
 * - Worker（/api/worker/*）: 取得(claim)・進捗・完了・失敗・生存報告
 * Workerは自分が取得したジョブ（worker_id一致・status=processing）にしか書き込めない。
 */

export type VideoJobStatus = 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
export type VideoJob = typeof videoGenerationJobs.$inferSelect;

/** Workerが報告するテンプレート情報（正本はoshi-video-makerのVIDEO_TEMPLATE_REGISTRY） */
export interface WorkerTemplateInfo {
  templateId: string;
  name: string;
  description: string;
  version: number;
  aspectRatio?: string;
  /** このWorkerが今実際に生成できるナレーション方式（registryの対応方式のうち、Worker実装済みのもの） */
  narrationModes: string[];
  /**
   * テンプレート共通のCapCut音声を使うテンプレートだけ（推し活あるある等。ナレーションに人物名を含まない）。
   * readyなら全人物でCapCut生成でき、人物ごとのCapCut保存済み音声は要求しない。
   * requires: 共通音声を使える条件（推しでサブスク比較だけ。診断結果の台本の種類がこれと一致する3人だけCapCutを許可する）
   */
  sharedCapcut?: { ready: boolean; durationSeconds: number | null; message: string; requires?: SharedCapcutRequirement };
  /**
   * 複数人物を1本の動画にするテンプレートだけ（推しでサブスク比較: 人物3人）。ジョブ作成時にテンプレート固有の入力
   * （template_input）を必須にし、この種別で検証する。省略時は従来どおり1ジョブ=1人物（template_inputはNULL）。
   */
  templateInputKind?: TemplateInputKind;
  /** 推し活で損してるかも？だけ: 台本の雛形（管理画面がナレーション原稿を作って編集できるようにする。正本は oshi-video-maker） */
  scriptTemplate?: SonkamoScriptTemplate;
  /** フォロー獲得リールだけ: 台本の読みに使う oshi-video-maker の固定辞書など（正本は oshi-video-maker） */
  followScript?: FollowScriptReport;
  /** 推しサーチ総合紹介動画だけ: 台本（字幕・読み・画面の文字。管理画面の表示・コピー用。正本は oshi-video-maker） */
  mediaScript?: MediaScriptReport;
  /** SNS別CTA（TikTok 版など CTA の差し替え）に対応するナレーション方式。報告の無い古い Worker は未対応（Instagram 版だけ） */
  snsCta?: SnsCtaCapability;
  /** スクリーンショットの取得だけのジョブ（template_input.capturePreview）に対応する（ライブDVD・Blu-ray紹介の実画面型）。報告の無い Worker では作らない */
  capturePreview?: boolean;
  /** 推し紹介 ショートV1だけ: グループ単位のジョブ（テンプレート固有入力 { version: 1, oshiShortTarget: 'group' }）に対応する。報告の無い Worker では作らない */
  groupTarget?: boolean;
}

export interface WorkerInfo {
  workerId: string;
  lastSeenAt: Date;
  online: boolean;
  version: string | null;
  templates: WorkerTemplateInfo[];
  /** Workerが対応付けできる人物名（oshi-video-makerのPERSON_REGISTRY由来） */
  persons: string[];
  /** CapCut保存済み音声の状態（Worker報告。未報告ならnull） */
  capcutStore: CapcutStoreReport | null;
  /** 管理画面から依頼した、Worker未取得人物のCapCut台本準備（Workerが処理すると消える） */
  capcutPrepareRequests: CapcutPrepareRequest[];
}

/** CapCut台本の準備依頼（Workerが推しサーチの人物ページを取得し、台本を作れるようにする） */
export interface CapcutPrepareRequest {
  personName: string;
  personSlug: string;
  requestedAt: string;
}
export interface CapcutPrepareFailure {
  personName: string;
  message: string;
  at: string;
}
export const MAX_CAPCUT_PREPARE_REQUESTS = 20;

/** CapCut保存済み音声の状態（正本はoshi-video-makerのcapcutStore。ここでは報告された内容を保存・表示するだけ） */
export type CapcutStoreStatus = 'ready' | 'stale' | 'missing' | 'check_failed';
export interface CapcutStoreEntry {
  personName: string;
  personSlug: string;
  templateId: string;
  status: CapcutStoreStatus;
  message: string;
  /** 正式台本（表示・字幕と同じ表記。scriptHashの基準） */
  scriptText: string | null;
  /** CapCut音声生成用の読み台本（正式台本から作る。古いWorkerの報告には無い） */
  speechScriptText?: string | null;
  /** 読み辞書に無く、読み台本でも正式表記のまま残した人物名・作品名・配信サービス名 */
  unresolvedReadings?: Array<{ kind: 'person' | 'work' | 'service' | 'other'; text: string }>;
  scriptHash: string | null;
  savedScriptHash: string | null;
  duration: number | null;
  updatedAt: string | null;
  fileBaseName: string;
  /**
   * まず見る3作 ショートV1だけ: 台本の準備状態（CapCut音声の状態 status とは別。台本完成でも音声が無ければ status は missing）
   * ready_script=台本完成 / needs_reading=読み確認待ち / insufficient_works=作品不足 / pending=未準備 / error=エラー
   */
  scriptStatus?: First3ScriptStatus;
  /** 台本を作れない理由（作品不足・エラー） */
  scriptError?: string | null;
  /** 3作品を選んだ日時 */
  selectedAt?: string | null;
  /** 直近の「再選定」の結果（変えられなかった場合はその理由） */
  reselectNote?: { at: string; changed: boolean; message: string } | null;
  /** 台本に使っている3作品（1作品だけ変更の画面用。reason=選ばれた理由） */
  works?: Array<{
    id: string | null;
    title: string;
    kind: string | null;
    year: number | null;
    reason?: string | null;
    /** 見放題 / 無料 / 広告付き無料 のどれで見られるか（見放題を優先） */
    access?: '見放題' | '無料' | '広告付き無料' | null;
    services?: string[];
    /** 作品ページの「確認: ○○」（配信情報を確認した日。現在も見られることの保証ではない） */
    checkedAt?: string | null;
    /** 本人が出演する番組・ライブ等（追加の候補）から選んだ作品 */
    extra?: boolean;
    /** 動画用の表示名（設定した場合だけ。title は正式名称） */
    videoTitle?: string | null;
    /** 動画で使う作品名が作品カードで2行に収まらない（ナレーションも長くなる） */
    titleTooLong?: boolean;
  }> | null;
  /** 作品不足のとき、動画に使える異なる作品の数（0〜2）。3作品以上なら null */
  eligibleCount?: number | null;
  /** 管理画面で除外した作品 */
  excludedWorks?: Array<{ id: string; title: string; kind?: 'exclude' | 'vod_check' }>;
  /** 1作品だけ変更した3作品（生成時もこの3作品。自動では選び直さない） */
  fixedWorks?: boolean;
  /** 完成動画が現在の台本に対応しているか（current=現在の3作品で生成済み / outdated=作品変更後は未生成 / none=未生成） */
  videoStatus?: 'current' | 'outdated' | 'none';
}
export type First3ScriptStatus = 'ready_script' | 'needs_reading' | 'insufficient_works' | 'pending' | 'error';
/** まず見る3作: Workerの台本準備キュー（全人物の台本準備）の進捗 */
export interface First3QueueProgress {
  status: 'idle' | 'running' | 'done' | 'stopped' | 'failed';
  requestedAt: string | null;
  total: number;
  processed: number;
  reselectPending: number;
  counts: { selected: number; insufficient: number; skipped: number; errors: number };
  message: string | null;
  updatedAt: string;
}
export interface CapcutStoreReport {
  inboxDir: string;
  reportedAt: string;
  entries: CapcutStoreEntry[];
  /** 台本準備に失敗した人物（理由を管理画面に表示する） */
  prepareFailures?: CapcutPrepareFailure[];
  /**
   * まず見る3作: 全人物の台本準備で3作品を選定した、entries に含まれない人物（台本だけの報告）。
   * 他テンプレートの状態・「台本を準備」の依頼の判定には使わない（entries の意味は従来どおり）。
   */
  scriptOnlyEntries?: CapcutStoreEntry[];
  /** 推し紹介 ショートV1のグループ版: 素材取得済みのグループの CapCut 保存済み音声（personName はグループ名）。人物の一覧（entries）とは別 */
  groupEntries?: CapcutStoreEntry[];
  first3Queue?: First3QueueProgress;
  /** フォロー獲得リールの CapCut 音声の自動取り込み（受信フォルダ）の最近の出来事（新しい順。管理画面の「詳細」に表示する） */
  jobAudioEvents?: CapcutJobAudioEvent[];
  /** 受信フォルダの絶対パス（自動取り込みが有効な Worker だけ。管理画面で CapCut の保存先としてコピーする） */
  inboxPath?: string;
  /** SNS別CTAのナレーション（全テンプレート共通の CapCut 音声）の保存状況と受信フォルダ */
  snsCtaAudio?: SnsCtaAudioReport;
}

/**
 * Worker が受信フォルダで見つけた「{人物slug}__{templateId}__{ジョブIDの先頭8桁}」の WAV・SRT の処理状況。
 * detected=見つけてアップロード中、attached=音声付き動画のジョブを作成済み、error=取り込めなかった（ファイルは _inbox/_failed へ）
 */
export interface CapcutJobAudioEvent {
  fileBase: string;
  jobKey: string;
  sourceJobId: string | null;
  status: 'detected' | 'attached' | 'error';
  message: string;
  voicedJobId: string | null;
  at: string;
}

export class VideoJobError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/**
 * 最終確認がこの時間以内ならオンライン扱い。Workerはジョブ確認（待機中は最長60秒ごと）のたびに最終確認時刻を更新し、
 * 生成中・確認できない間も75秒以上連絡が途絶えたら生存報告を送る（旧Workerは30秒ごとの生存報告）
 */
export const WORKER_ONLINE_WINDOW_MS = 150_000;
/** processingのまま進捗報告がこの時間途絶えたジョブは失敗扱いにする（Macのスリープ等） */
export const STALE_PROCESSING_MS = 15 * 60_000;
export const MAX_PERSONS_PER_REQUEST = 20;
export const MAX_QUEUED_JOBS = 50;
const NARRATION_MODES = new Set(['none', 'auto', 'capcut']);

// ── Worker情報 ────────────────────────────────────────────────────────────────

function toWorkerInfo(row: typeof videoWorkers.$inferSelect): WorkerInfo {
  return {
    workerId: row.workerId,
    lastSeenAt: row.lastSeenAt,
    online: Date.now() - row.lastSeenAt.getTime() <= WORKER_ONLINE_WINDOW_MS,
    version: row.version,
    templates: (row.templates ?? []) as WorkerTemplateInfo[],
    persons: (row.persons ?? []) as string[],
    capcutStore: (row.capcutStore ?? null) as CapcutStoreReport | null,
    capcutPrepareRequests: (Array.isArray(row.capcutPrepareRequests) ? row.capcutPrepareRequests : []) as CapcutPrepareRequest[],
  };
}

/** 最後に生存報告したWorker（Phase AはWorker 1台想定）。未接続ならnull */
export async function getLatestWorker(): Promise<WorkerInfo | null> {
  const rows = await db.select().from(videoWorkers).orderBy(desc(videoWorkers.lastSeenAt)).limit(1);
  return rows[0] ? toWorkerInfo(rows[0]) : null;
}

export async function upsertWorkerHeartbeat(input: {
  workerId: string;
  version: string | null;
  templates: WorkerTemplateInfo[];
  persons: string[];
  /** 送られてきた場合だけ更新する（省略時は前回の報告を維持） */
  capcutStore?: CapcutStoreReport;
}): Promise<CapcutPrepareRequest[]> {
  const now = new Date();
  const capcut = input.capcutStore ? { capcutStore: input.capcutStore } : {};
  const [row] = await db
    .insert(videoWorkers)
    .values({ workerId: input.workerId, lastSeenAt: now, version: input.version, templates: input.templates, persons: input.persons, updatedAt: now, ...capcut })
    .onConflictDoUpdate({
      target: videoWorkers.workerId,
      set: { lastSeenAt: now, version: input.version, templates: input.templates, persons: input.persons, updatedAt: now, ...capcut },
    })
    .returning({ capcutPrepareRequests: videoWorkers.capcutPrepareRequests });
  const requests = (Array.isArray(row?.capcutPrepareRequests) ? row.capcutPrepareRequests : []) as CapcutPrepareRequest[];
  if (!input.capcutStore || requests.length === 0) return requests;
  // 台本準備が済んだ（状態一覧に載った）人物と、依頼後に失敗が報告された人物の依頼を消す
  const prepared = new Set(input.capcutStore.entries.map((e) => e.personName));
  const failedAt = new Map((input.capcutStore.prepareFailures ?? []).map((f) => [f.personName, f.at]));
  const remaining = requests.filter((r) => !prepared.has(r.personName) && !((failedAt.get(r.personName) ?? '') >= r.requestedAt));
  if (remaining.length !== requests.length) {
    await db.update(videoWorkers).set({ capcutPrepareRequests: remaining }).where(eq(videoWorkers.workerId, input.workerId));
  }
  return remaining;
}

/**
 * CapCut台本の準備を依頼する（Workerがまだ素材を持っていない人物だけ）。人物は推しサーチの登録人物であることを
 * 呼び出し側で確認済み。slugは人物名から決まる値を付け、Worker側でも検証する。
 */
export async function requestCapcutPrepare(personNames: string[]): Promise<CapcutPrepareRequest[]> {
  const worker = await getLatestWorker();
  if (!worker) throw new VideoJobError('動画生成Workerがまだ接続していません。', 409);
  const known = new Set((worker.capcutStore?.entries ?? []).map((e) => e.personName));
  const current = worker.capcutPrepareRequests;
  const requestedAt = new Date().toISOString();
  const added = personNames
    .filter((name) => !known.has(name) && !current.some((r) => r.personName === name))
    .map((personName) => ({ personName, personSlug: personVideoSlug(personName), requestedAt }));
  // 失敗後の再依頼は、既存の依頼を新しい時刻で置き換える
  const retried = current.map((r) => (personNames.includes(r.personName) && !known.has(r.personName) ? { ...r, requestedAt } : r));
  const next = [...retried, ...added];
  if (next.length > MAX_CAPCUT_PREPARE_REQUESTS) {
    throw new VideoJobError(`台本準備の依頼は同時に${MAX_CAPCUT_PREPARE_REQUESTS}人までです。準備が終わってから追加してください。`, 429);
  }
  await db.update(videoWorkers).set({ capcutPrepareRequests: next }).where(eq(videoWorkers.workerId, worker.workerId));
  return next;
}

export function capcutStatusLabel(status: CapcutStoreStatus): string {
  switch (status) {
    case 'ready': return '使用可能';
    case 'stale': return '台本変更あり・再作成が必要';
    case 'missing': return '音声なし';
    case 'check_failed': return '取り込みチェック失敗';
  }
}

// ── 管理画面向け ──────────────────────────────────────────────────────────────

/** 進捗報告が途絶えたprocessingジョブを失敗にする（一覧取得時に実行。次のジョブはそのまま処理できる） */
export async function failStaleProcessingJobs(): Promise<void> {
  const threshold = new Date(Date.now() - STALE_PROCESSING_MS);
  await db
    .update(videoGenerationJobs)
    .set({
      status: 'failed',
      errorStep: 'Worker応答なし',
      errorMessage: `Workerからの進捗報告が${STALE_PROCESSING_MS / 60_000}分以上ありません（Macのスリープ・Worker停止等）。`,
      completedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(and(eq(videoGenerationJobs.status, 'processing'), lt(videoGenerationJobs.heartbeatAt, threshold)));
}

export async function listVideoJobs(limit = 100): Promise<VideoJob[]> {
  return db.select().from(videoGenerationJobs).orderBy(desc(videoGenerationJobs.createdAt)).limit(limit);
}

/**
 * ジョブ作成。テンプレート・ナレーション方式は「Workerが報告した能力」で検証する
 * （oshi-search側にテンプレート定義を持たない）。人物はoshi-searchの登録人物であることを呼び出し側で確認済み。
 */
export async function createVideoJobs(input: {
  personNames: string[];
  templateId: string;
  narrationMode: string;
  retryOfJobId?: string | null;
  /** テンプレート固有の入力（templateInputKind を持つテンプレートだけ。それ以外は指定不可） */
  templateInput?: unknown;
  /**
   * 出力先SNSとSNS別のCTA設定（src/lib/video-sns-output.ts）。省略時は template_input に保存済みの指定（再生成）、
   * 音声付き動画（template_input.audio）なら元の音声なし動画のジョブの指定を引き継ぐ。どれも無ければ従来どおり Instagram 版だけ
   */
  snsOutput?: unknown;
}): Promise<VideoJob[]> {
  if (input.personNames.length === 0) throw new VideoJobError('人物が選択されていません。', 400);
  if (input.personNames.length > MAX_PERSONS_PER_REQUEST) {
    throw new VideoJobError(`一度に依頼できるのは${MAX_PERSONS_PER_REQUEST}人までです。`, 400);
  }
  if (!NARRATION_MODES.has(input.narrationMode)) throw new VideoJobError('不正なナレーション方式です。', 400);

  const worker = await getLatestWorker();
  if (!worker) throw new VideoJobError('動画生成Workerがまだ接続していないため、テンプレート情報がありません。', 409);
  const template = worker.templates.find((t) => t.templateId === input.templateId);
  if (!template) throw new VideoJobError(`Workerが対応していないテンプレートです: ${input.templateId}`, 400);
  if (!template.narrationModes.includes(input.narrationMode)) {
    throw new VideoJobError(`「${template.name}」はこのナレーション方式に対応していません。`, 400);
  }
  // 出力先SNSの指定は template_input とは別に扱う（テンプレート固有の入力の検証・作り直しには渡さない）
  const split = splitSnsOutput(input.templateInput);
  const snsOutput = await resolveSnsOutput(template, input.narrationMode, input.snsOutput !== undefined ? input.snsOutput : split.snsOutput, split.templateInput);
  // 推し紹介 ショートV1のグループ版: 公開中のグループ1つ・ジョブ1件（テンプレート固有入力はそのまま保存する。他の入力の検証には渡さない）
  const oshiShortGroup = isOshiShortGroupInput(split.templateInput);
  if (oshiShortGroup) {
    if (!template.groupTarget) throw new VideoJobError(`動画生成Workerが「${template.name}」のグループ版に対応していません（Worker を更新してください）。`, 409);
    if (input.personNames.length !== 1) throw new VideoJobError('グループを1つだけ選んでください。', 400);
    const { listSonkamoGroups } = await import('./sonkamo-target');
    if (!(await listSonkamoGroups()).some((g) => g.name === input.personNames[0])) {
      throw new VideoJobError(`公開中のグループではありません: ${input.personNames[0]}`, 400);
    }
  }
  let templateInput = oshiShortGroup ? null : resolveJobTemplateInput(template, input.personNames, split.templateInput);
  // 推し活で損してるかも？: 人物・グループが公開中かを確かめ、撮影するページのパスをDBから付ける（再生成でも作り直す）
  if (templateInput && 'target' in templateInput && !('siteSelection' in templateInput)) {
    const { resolveSonkamoTarget, applySonkamoAudioSource } = await import('./sonkamo-target');
    templateInput = await resolveSonkamoTarget(input.personNames[0], templateInput);
    // CapCut 音声付き: 元の音声なし動画のジョブに付けた WAV・SRT が必須（音声なしの方式では受け付けない）
    if (input.narrationMode === 'capcut' && !templateInput.audio) {
      throw new VideoJobError('音声付きの動画は、完了した音声なし動画に CapCut の WAV・SRT を付けて作ってください。', 400);
    }
    if (input.narrationMode !== 'capcut' && templateInput.audio) throw new VideoJobError('CapCut 音声を付けたジョブは CapCut 方式だけで作れます。', 400);
    templateInput = await applySonkamoAudioSource(input.personNames[0], templateInput);
  }
  // フォロー獲得リール: 人物・グループと選んだ作品・確認済みの事実をDBで確かめ、シーンを作り直す（再生成でも作り直す）。
  // CapCut 音声付きは、元の音声なし動画のジョブからシーンと台本を付け直す
  if (templateInput && 'targetType' in templateInput) {
    if (input.narrationMode === 'capcut' && !templateInput.audio) {
      throw new VideoJobError('音声付きの動画は、完了した音声なし動画に CapCut の WAV・SRT を付けて作ってください。', 400);
    }
    if (input.narrationMode !== 'capcut' && templateInput.audio) throw new VideoJobError('CapCut 音声を付けたジョブは CapCut 方式だけで作れます。', 400);
    const { resolveFollowJobInput, applyFollowAudioSource } = await import('./follow-target');
    templateInput = templateInput.audio
      ? await applyFollowAudioSource(template.templateId, input.personNames[0], templateInput)
      : await resolveFollowJobInput(template.templateId, input.personNames[0], templateInput);
  }
  // 登録グループ紹介: 現在の登録グループ（トップページと同じ一覧）から区間を作り直す（再生成でも作り直す）。
  // CapCut 音声付き（リールだけ）は、元の音声なし動画のジョブから区間と台本を付け直す
  if (templateInput && 'selection' in templateInput) {
    if (input.narrationMode === 'capcut' && !templateInput.audio) {
      throw new VideoJobError('音声付きの動画は、完了した音声なし動画に CapCut の WAV・SRT を付けて作ってください。', 400);
    }
    if (input.narrationMode !== 'capcut' && templateInput.audio) throw new VideoJobError('CapCut 音声を付けたジョブは CapCut 方式だけで作れます。', 400);
    const { resolveRegisteredJobInput, applyRegisteredAudioSource } = await import('./registered-target');
    templateInput = templateInput.audio
      ? await applyRegisteredAudioSource(template.templateId, input.personNames[0], templateInput)
      : await resolveRegisteredJobInput(template.templateId, input.personNames[0], templateInput);
  }
  // サイト誘導リール: 対象をDBで確かめ、撮影するページの正式なパス・区間・リンクを作り直す（再生成でも作り直す）。
  // CapCut 音声付きは、元の音声なし動画のジョブから対象・区間・台本を付け直す
  if (templateInput && 'siteSelection' in templateInput) {
    if (input.narrationMode === 'capcut' && !templateInput.audio) {
      throw new VideoJobError('音声付きの動画は、完了した音声なし動画に CapCut の WAV・SRT を付けて作ってください。', 400);
    }
    if (input.narrationMode !== 'capcut' && templateInput.audio) throw new VideoJobError('CapCut 音声を付けたジョブは CapCut 方式だけで作れます。', 400);
    // スクリーンショットの取得だけのジョブ: 対応を報告した Worker・ライブDVD・Blu-ray紹介・音声なしだけ（動画は作らない）
    if (templateInput.capturePreview) {
      if (!template.capturePreview) throw new VideoJobError('動画生成Workerがスクリーンショットの取得に対応していません（Worker を更新してください）。', 409);
      if (template.templateId !== 'site_live_history') throw new VideoJobError('スクリーンショットの取得はライブDVD・Blu-ray紹介だけです。', 400);
      if (input.narrationMode !== 'none') throw new VideoJobError('スクリーンショットの取得は音声なしで依頼してください。', 400);
    }
    const { resolveSiteJobInput, applySiteAudioSource } = await import('./site-target');
    templateInput = templateInput.audio
      ? await applySiteAudioSource(template.templateId, input.personNames[0], templateInput)
      : await resolveSiteJobInput(template.templateId, input.personNames[0], templateInput);
  }
  // 推しサーチ総合紹介動画: テンプレートと対象（グループ版はグループ）を確かめる（再生成でも確かめ直す）。
  // CapCut 音声付きは、元の音声なし動画のジョブからグループ名と撮影データの場所を付け直す
  if (isOshiMediaInput(templateInput)) {
    if (input.narrationMode === 'capcut' && !templateInput.audio) {
      throw new VideoJobError('音声付きの動画は、完了した音声なし動画に CapCut の WAV・SRT を付けて作ってください。', 400);
    }
    if (input.narrationMode !== 'capcut' && templateInput.audio) throw new VideoJobError('CapCut 音声を付けたジョブは CapCut 方式だけで作れます。', 400);
    const { resolveMediaJobInput, applyMediaAudioSource } = await import('./media-target');
    templateInput = templateInput.audio
      ? await applyMediaAudioSource(template.templateId, input.personNames[0], templateInput)
      : await resolveMediaJobInput(template.templateId, input.personNames[0], templateInput);
  }
  // CapCut保存済み音声: Workerが報告した状態がreadyの人物だけ受け付ける（フロントだけに任せない）。
  // 実際に生成する直前にもWorker側で再確認する。
  // テンプレート共通のCapCut音声が使えるテンプレートは、人物ごとのready判定をしない（共通音声が無ければ生成しない）
  if (input.narrationMode === 'capcut' && template.sharedCapcut && !template.sharedCapcut.ready) {
    throw new VideoJobError(`テンプレート共通のCapCut音声が使えないため生成できません: ${template.sharedCapcut.message}`, 400);
  }
  // 推しでサブスク比較: 共通CapCut音声は、3人の診断結果の台本の種類がWorker報告の利用条件（requires）と一致する場合だけ使える。
  // 画面を通さずにAPIを呼んでも、再生成でも、ここで必ず確かめる（不一致・条件不明なら作らない）。Worker側でも生成直前に台本ハッシュで再確認する
  if (input.narrationMode === 'capcut' && template.templateInputKind === OSHI_VOD_COMPARE_INPUT_KIND && templateInput && 'personSlugs' in templateInput) {
    const { loadOshiVodVideoDiagnosis } = await import('@/server/oshi-vod/video-diagnosis');
    const diagnosis = await loadOshiVodVideoDiagnosis(templateInput);
    const check = checkVodCompareSharedCapcut(template, diagnosis);
    if (!check.ok) throw new VideoJobError(check.reason, 400);
  }
  // 推し布教カード紹介: 選んだ作品がその人物の公開作品（布教カードの候補）にあるかを確かめる。再生成でも必ず確かめる
  if (templateInput && 'workIds' in templateInput) {
    await assertOshiCardWorks(input.personNames[0], templateInput.workIds);
  }
  // 生成ジョブごとに CapCut 音声を付けるテンプレート（推し活で損してるかも？・フォロー獲得リール・登録グループ紹介）は、人物ごとの保存済み音声を確かめない
  const perJobAudio = !!templateInput && ('target' in templateInput || 'targetType' in templateInput || 'selection' in templateInput || 'siteSelection' in templateInput || isOshiMediaInput(templateInput)) && !!templateInput.audio;
  if (input.narrationMode === 'capcut' && !template.sharedCapcut && !perJobAudio) {
    const notReady = input.personNames
      .map((name) => {
        // グループ版はグループの CapCut 保存済み音声（groupEntries）だけを見る（同名の人物と取り違えない）
        const entry = (oshiShortGroup ? worker.capcutStore?.groupEntries ?? [] : [...(worker.capcutStore?.entries ?? []), ...(worker.capcutStore?.scriptOnlyEntries ?? [])])
          .find((e) => e.personName === name && e.templateId === template.templateId);
        return entry?.status === 'ready' ? null : `${name}（${entry ? capcutStatusLabel(entry.status) : 'Worker未対応・状態不明'}）`;
      })
      .filter((x): x is string => x !== null);
    if (notReady.length > 0) {
      throw new VideoJobError(`CapCut保存済み音声がreadyではないため生成できません: ${notReady.join('、')}`, 400);
    }
  }

  const [{ queued }] = await db
    .select({ queued: sql<number>`count(*)::int` })
    .from(videoGenerationJobs)
    .where(eq(videoGenerationJobs.status, 'queued'));
  if (queued + input.personNames.length > MAX_QUEUED_JOBS) {
    throw new VideoJobError(`待機中のジョブが多すぎます（上限${MAX_QUEUED_JOBS}件）。`, 429);
  }

  const batchId = input.personNames.length > 1 ? `vb_${randomUUID()}` : null;
  const now = Date.now();
  // 選択した順に1本ずつ処理されるよう、作成時刻を1msずつずらす（Workerはcreated_atの古い順に取得する）
  const rows = input.personNames.map((personName, i) => ({
    id: randomUUID(),
    batchId,
    retryOfJobId: input.retryOfJobId ?? null,
    personName,
    // 推しサーチDBで確認済みの人物のslug（PERSON_REGISTRY登録済みの人物はWorker側でregistryのslugが優先される）
    personSlug: personVideoSlug(personName),
    templateId: template.templateId,
    templateVersion: template.version,
    narrationMode: input.narrationMode,
    // 従来のテンプレートは列に触れない（NULLのまま）。出力先SNSの指定は template_input の snsOutput に保存する
    ...(templateInput || snsOutput || oshiShortGroup
      ? {
          templateInput: {
            ...(oshiShortGroup ? { version: 1, oshiShortTarget: 'group' } : {}),
            ...(splitSnsOutput(templateInput).templateInput ?? {}),
            ...(snsOutput ? { snsOutput } : {}),
          },
        }
      : {}),
    status: 'queued' as const,
    createdAt: new Date(now + i),
    updatedAt: new Date(now + i),
  }));
  return db.insert(videoGenerationJobs).values(rows).returning();
}

/**
 * テンプレート固有の入力を検証する。templateInputKind を持つテンプレートは入力必須・1ジョブ（person_name は人物1）、
 * 持たないテンプレートは入力を受け付けない（従来どおり template_input は NULL）。
 */
export function resolveJobTemplateInput(
  template: Pick<WorkerTemplateInfo, 'name' | 'templateInputKind'>,
  personNames: string[],
  raw: unknown,
): VideoTemplateInput | null {
  if (!template.templateInputKind) {
    if (raw !== undefined && raw !== null) throw new VideoJobError(`「${template.name}」はテンプレート固有の入力を受け付けません。`, 400);
    return null;
  }
  let parsed: VideoTemplateInput;
  try {
    parsed = parseTemplateInput(template.templateInputKind, raw);
  } catch (err) {
    if (err instanceof TemplateInputError) throw new VideoJobError(err.message, 400);
    throw err;
  }
  // 推し布教カード紹介・推し活で損してるかも？: 人物（またはグループ）1つ・ジョブ1件
  // （作品が人物の公開作品か・人物/グループが公開中かは createVideoJobs で確認する）
  if (!('personSlugs' in parsed)) {
    if (personNames.length !== 1) throw new VideoJobError(`「${template.name}」は人物を1人だけ選んでください。`, 400);
    return parsed;
  }
  if (personNames.length !== 1 || personVideoSlug(personNames[0]) !== parsed.personSlugs[0]) {
    throw new VideoJobError(`「${template.name}」は選択した人物1を代表としてジョブを1件だけ作成します。`, 400);
  }
  return parsed;
}

/** 推し布教カード紹介: 人物が布教カードで選べる公開人物で、作品がすべてその人物の候補にあること */
async function assertOshiCardWorks(personName: string, workIds: string[]): Promise<void> {
  const { loadOshiCardPerson } = await import('@/lib/oshi-card/data');
  const { resolveOshiCardWorks } = await import('@/lib/oshi-card/core');
  const person = await loadOshiCardPerson(personName);
  if (!person) throw new VideoJobError(`推し布教カードで選べない人物です: ${personName}`, 400);
  const { works, invalidIds } = resolveOshiCardWorks(workIds, person.candidates);
  if (invalidIds.length > 0 || works.length !== workIds.length) {
    throw new VideoJobError(`${personName}の公開作品にない作品が含まれています: ${invalidIds.join(', ')}`, 400);
  }
}

/** queuedのジョブだけキャンセルできる（Phase Aでは実行中ジョブの中断は行わない） */
export async function cancelVideoJob(id: string): Promise<VideoJob> {
  const rows = await db
    .update(videoGenerationJobs)
    .set({ status: 'cancelled', completedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(videoGenerationJobs.id, id), eq(videoGenerationJobs.status, 'queued')))
    .returning();
  if (rows[0]) return rows[0];
  const exists = await db.select({ status: videoGenerationJobs.status }).from(videoGenerationJobs).where(eq(videoGenerationJobs.id, id));
  if (!exists[0]) throw new VideoJobError('ジョブが見つかりません。', 404);
  throw new VideoJobError('待機中（queued）のジョブだけキャンセルできます。', 409);
}

/**
 * 出力先SNSの指定を検証する。CTA を差し替える SNS（TikTok 版など）は、Worker がそのテンプレート・ナレーション方式で
 * 対応を報告している場合だけ受け付ける（未対応なら「Instagramのみ」にするよう理由を返す）。
 * 指定が無く、音声付き動画（template_input.audio.sourceJobId）なら元のジョブの指定を引き継ぐ
 */
async function resolveSnsOutput(
  template: WorkerTemplateInfo,
  narrationMode: string,
  raw: unknown,
  templateInput: Record<string, unknown> | null,
): Promise<SnsOutputRequest | null> {
  let value = raw;
  const sourceJobId = (templateInput?.audio as { sourceJobId?: unknown } | undefined)?.sourceJobId;
  if (value === undefined && typeof sourceJobId === 'string' && /^[0-9a-f-]{36}$/.test(sourceJobId)) {
    const [source] = await db.select({ templateInput: videoGenerationJobs.templateInput }).from(videoGenerationJobs).where(eq(videoGenerationJobs.id, sourceJobId));
    value = splitSnsOutput(source?.templateInput).snsOutput;
  }
  let request: SnsOutputRequest | null;
  try {
    request = parseSnsOutputRequest(value);
  } catch (err) {
    if (err instanceof SnsOutputError) throw new VideoJobError(err.message, 400);
    throw err;
  }
  if (!request) return null;
  const unsupported = request.targets.filter((t) => request.cta[t].mode === 'search' && !template.snsCta?.modes.includes(narrationMode));
  if (unsupported.length > 0) {
    const reason = template.snsCta?.reason ?? (template.snsCta ? 'このナレーション方式は未対応です。' : 'Worker が SNS別CTA に対応していません（Worker の更新・再起動が必要です）。');
    throw new VideoJobError(
      `「${template.name}」は${unsupported.map((t) => SNS_TARGET_LABELS[t]).join('・')}版（CTAの差し替え）に未対応です: ${reason} 出力先SNSを変えてください。`,
      400,
    );
  }
  return request;
}

/** 再生成: 元ジョブは書き換えず、同じ依頼内容の新しいジョブを作る */
export async function retryVideoJob(id: string): Promise<VideoJob> {
  const rows = await db.select().from(videoGenerationJobs).where(eq(videoGenerationJobs.id, id));
  const source = rows[0];
  if (!source) throw new VideoJobError('ジョブが見つかりません。', 404);
  if (source.status !== 'failed' && source.status !== 'cancelled' && source.status !== 'completed') {
    throw new VideoJobError('完了・失敗・キャンセル済みのジョブだけ再生成できます。', 409);
  }
  const [job] = await createVideoJobs({
    personNames: [source.personName],
    templateId: source.templateId,
    narrationMode: source.narrationMode,
    retryOfJobId: source.id,
    // テンプレート固有の入力（人物3人等）は元ジョブの値をそのまま引き継ぐ（順番・人数を変えない）
    templateInput: source.templateInput ?? null,
  });
  return job;
}

/**
 * 警告を確認して生成を続ける（CapCut 保存済み音声の読み上げの速さの警告で止まったジョブだけ。src/lib/video-capcut-warning.ts）。
 * 元ジョブは書き換えず、元ジョブの入力（台本・音声・商品の選択・出力先SNS）をそのまま複製して確認した警告（capcutWarningAck）を付けた
 * 新しいジョブを作る。再生成（retryVideoJob）と違い、台本の作り直し・商品や販売状況の再取得はしない（内容を変えない）。
 * Worker は確認した警告（同じパート・同じ速さの比）だけを解除し、それ以外の確認は通常どおり行う。撮影画面は警告で止まった生成のものを使う。
 * （再生成は applySiteAudioSource で入力を作り直すため、確認した警告は引き継がれない）
 */
export async function continueVideoJobAfterWarning(id: string): Promise<VideoJob> {
  const rows = await db.select().from(videoGenerationJobs).where(eq(videoGenerationJobs.id, id));
  const source = rows[0];
  if (!source) throw new VideoJobError('ジョブが見つかりません。', 404);
  if (source.status !== 'failed') throw new VideoJobError('警告で止まったジョブだけ続けられます。', 409);
  const warning = parseCapcutPaceWarning(source.errorMessage);
  if (!warning) throw new VideoJobError('このジョブは確認して続けられる警告で止まっていません（再生成するか、原因を解消してください）。', 409);
  const input = source.templateInput as Record<string, unknown> | null;
  if (source.narrationMode !== 'capcut' || !input || typeof input !== 'object' || !('siteSelection' in input) || !input.audio) {
    throw new VideoJobError('警告を確認して続けられるのは、CapCut 音声付きのジョブだけです。', 400);
  }
  const [{ queued }] = await db
    .select({ queued: sql<number>`count(*)::int` })
    .from(videoGenerationJobs)
    .where(eq(videoGenerationJobs.status, 'queued'));
  if (queued + 1 > MAX_QUEUED_JOBS) throw new VideoJobError(`待機中のジョブが多すぎます（上限${MAX_QUEUED_JOBS}件）。`, 429);
  const now = new Date();
  const [job] = await db
    .insert(videoGenerationJobs)
    .values({
      id: randomUUID(),
      batchId: null,
      retryOfJobId: source.id,
      personName: source.personName,
      personSlug: source.personSlug,
      templateId: source.templateId,
      templateVersion: source.templateVersion,
      narrationMode: source.narrationMode,
      templateInput: { ...input, capcutWarningAck: buildCapcutWarningAck(source.id, warning, now) },
      status: 'queued' as const,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  return job;
}

// ── Worker向け ───────────────────────────────────────────────────────────────

/**
 * 最も古いqueuedジョブを1件だけ取得してprocessingにする。
 * 1本の条件付きUPDATE（サブクエリでFOR UPDATE SKIP LOCKED）で行うため、複数Workerが同時に呼んでも
 * 同じジョブを二重に取得しない（drizzle-orm/neon-httpはトランザクション非対応のため単一文で実現）。
 */
export async function claimNextVideoJob(workerId: string): Promise<VideoJob | null> {
  const now = new Date();
  const rows = await db
    .update(videoGenerationJobs)
    .set({
      status: 'processing',
      workerId,
      startedAt: now,
      heartbeatAt: now,
      updatedAt: now,
      attempts: sql`${videoGenerationJobs.attempts} + 1`,
      progressStep: null,
      progressTotal: null,
      progressLabel: '取得済み',
    })
    .where(
      and(
        eq(videoGenerationJobs.status, 'queued'),
        eq(
          videoGenerationJobs.id,
          sql`(SELECT id FROM video_generation_jobs WHERE status = 'queued' ORDER BY created_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED)`,
        ),
      ),
    )
    .returning();
  return rows[0] ?? null;
}

/** 自分が実行中のジョブだけ更新できる条件 */
function ownedProcessing(id: string, workerId: string) {
  return and(eq(videoGenerationJobs.id, id), eq(videoGenerationJobs.workerId, workerId), eq(videoGenerationJobs.status, 'processing'));
}

async function updateOwned(id: string, workerId: string, values: Partial<typeof videoGenerationJobs.$inferInsert>): Promise<VideoJob> {
  const rows = await db
    .update(videoGenerationJobs)
    .set({ ...values, heartbeatAt: new Date(), updatedAt: new Date() })
    .where(ownedProcessing(id, workerId))
    .returning();
  if (!rows[0]) throw new VideoJobError('このWorkerが実行中のジョブではありません。', 409);
  return rows[0];
}

export async function reportVideoJobProgress(
  id: string,
  workerId: string,
  progress: { step: number | null; total: number | null; label: string | null; personSlug?: string | null },
): Promise<VideoJob> {
  return updateOwned(id, workerId, {
    progressStep: progress.step,
    progressTotal: progress.total,
    progressLabel: progress.label,
    ...(progress.personSlug ? { personSlug: progress.personSlug } : {}),
  });
}

/** アップロード許可を出す前に、このジョブ専用の保存先パスを確定させてDBに記録する */
export async function assignVideoPathname(id: string, workerId: string, pathname: string): Promise<VideoJob> {
  return updateOwned(id, workerId, { videoPathname: pathname });
}

export async function getOwnedProcessingJob(id: string, workerId: string): Promise<VideoJob | null> {
  const rows = await db.select().from(videoGenerationJobs).where(ownedProcessing(id, workerId));
  return rows[0] ?? null;
}

export async function completeVideoJob(
  id: string,
  workerId: string,
  values: Pick<
    typeof videoGenerationJobs.$inferInsert,
    | 'videoUrl'
    | 'videoSizeBytes'
    | 'durationSec'
    | 'qaStatus'
    | 'qaWarnings'
    | 'qaReport'
    | 'postTexts'
    | 'narrationScript'
    | 'result'
    | 'workerExportDir'
    | 'personSlug'
  >,
): Promise<VideoJob> {
  return updateOwned(id, workerId, {
    ...values,
    status: 'completed',
    completedAt: new Date(),
    progressLabel: '完了',
    errorStep: null,
    errorMessage: null,
  });
}

export async function failVideoJob(
  id: string,
  workerId: string,
  error: { step: string; message: string; personSlug?: string | null; workerExportDir?: string | null; result?: Record<string, unknown> | null },
): Promise<VideoJob> {
  return updateOwned(id, workerId, {
    status: 'failed',
    completedAt: new Date(),
    errorStep: error.step,
    errorMessage: error.message,
    // 失敗の原因の確認用の情報（CapCut 音声の対応付けの失敗だけ。src/lib/video-capcut-align-diagnostics.ts）
    ...(error.result ? { result: error.result } : {}),
    ...(error.personSlug ? { personSlug: error.personSlug } : {}),
    ...(error.workerExportDir ? { workerExportDir: error.workerExportDir } : {}),
  });
}

/** Workerの生存報告に合わせて、実行中ジョブのheartbeat_atも更新する（長いレンダリング中の誤判定防止） */
export async function touchVideoJobHeartbeat(id: string, workerId: string): Promise<void> {
  await db
    .update(videoGenerationJobs)
    .set({ heartbeatAt: new Date() })
    .where(ownedProcessing(id, workerId));
}
