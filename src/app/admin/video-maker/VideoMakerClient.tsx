'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { countScriptStatuses, countWorkBuckets, groupUnresolvedReadings, staleFirst3Works } from '@/lib/video-first3-script';
import {
  buildReadingChatGptPrompt,
  buildUnregisteredReadingRows,
  createStoredZip,
  readingFileTimestamp,
  readingRowsToCsv,
  type ReadingImportRow,
} from '@/lib/reading-csv';
import type { PersonOption } from '@/components/admin/PersonCombobox';
import { matchesQuery } from '@/lib/person-group-filter';
import PersonMultiSelect from '../instagram-schedule/PersonMultiSelect';
import First3WorkSlots, { type First3SlotWork } from './First3WorkSlots';
import VodCompareTrioPicker, { EMPTY_TRIO, completeTrio, type TrioCapcutCheck, type TrioSlots } from './VodCompareTrioPicker';
import { OSHI_CARD_SELECTION_INPUT_KIND, OSHI_FOLLOW_INPUT_KIND, OSHI_MEDIA_INPUT_KIND, OSHI_REGISTERED_INPUT_KIND, OSHI_SITE_INPUT_KIND, OSHI_SONKAMO_INPUT_KIND, OSHI_VOD_COMPARE_INPUT_KIND } from '@/lib/video-template-input';
import SiteReelPicker, { EMPTY_SITE_PICK, sitePickReady, siteTemplateInput, type SitePick } from './SiteReelPicker';
import MediaReelPicker, { EMPTY_MEDIA_PICK, effectiveMediaGroup, mediaPickReady, mediaTemplateInput, type MediaPick } from './MediaReelPicker';
import { MEDIA_JOB_NAME, MEDIA_SECTION_TITLE, MEDIA_TEMPLATE_CATEGORY, isMediaGroupTemplateId, isMediaTemplateId, parseMediaScriptReport } from '@/lib/video-media-reel';
import { SALE_SITE_SECTION_TITLE, SUPERSALE_SECTION_TITLE, isSuperSaleTemplateId, SITE_CTA_OPTIONS, SITE_TEMPLATE_CATEGORY, defaultSiteCtaKey, isSaleSiteTemplateId, isSiteTemplateId, siteMaxSecondsFor, type SiteLinks, type SiteTarget } from '@/lib/video-site-reel';
import RegisteredGroupsPicker, { EMPTY_REGISTERED_PICK, registeredPickReady, registeredTemplateInput, type RegisteredPick } from './RegisteredGroupsPicker';
import { REGISTERED_TEMPLATE_CATEGORY, REGISTERED_TEMPLATE_SPECS, isRegisteredTemplateId, type RegisteredCounts, type RegisteredSegment } from '@/lib/video-registered-groups';
import FollowReelPicker, { EMPTY_FOLLOW_PICK, followPickReady, followTemplateInput, type FollowPick } from './FollowReelPicker';
import { isFollowTemplateId, parseFollowScriptReport, type FollowScene } from '@/lib/video-follow-reel';
import { unknownTemplateForThisScreen } from './template-support';
import CopyButton from './CopyButton';
import SonkamoCapcutAudio from './SonkamoCapcutAudio';
import { CaptureShots, capturePreviewOf } from './SiteCapturePreview';
import FollowCapcutAutoStatus from './FollowCapcutAutoStatus';
import type { CapcutAutoEvent } from '@/lib/video-capcut-auto-status';
import OshiShortTargetPicker, { EMPTY_OSHI_SHORT_PICK, type OshiShortPick } from './OshiShortTargetPicker';
import { OSHI_SHORT_GROUP_INPUT } from '@/lib/video-oshi-short-group';
import SonkamoTargetPicker, { EMPTY_SONKAMO_PICK, sonkamoPickReady, type SonkamoGroupOption, type SonkamoPick } from './SonkamoTargetPicker';
import { parseSonkamoScriptTemplate } from '@/lib/video-sonkamo-script';
import OshiCardWorkPicker, { EMPTY_OSHI_CARD_PICK, type OshiCardPick } from './OshiCardWorkPicker';
import { countHashtags, validateCaption, INSTAGRAM_CAPTION_MAX_LENGTH, INSTAGRAM_HASHTAG_MAX_COUNT } from '@/lib/instagram-caption-rules';
import { HOURLY_TIME_OPTIONS } from '@/lib/instagram-post-times';
import { addDaysJst, formatJst as formatJstDateTime, jstWallClockToUtcDate, nowJstParts } from '@/lib/jst-time';
import { getStatusLabel, getStatusStyle } from '@/lib/instagram-schedule-status';
import { captionGroupName, getInstagramCaption, resolveJobPostTexts, type CaptionPerson } from '@/lib/video-instagram-caption';
import { detectWorkerStall } from '@/lib/video-worker-stall';
import SnsOutputPicker, { resolveSnsSubmission } from './SnsOutputPicker';
import SnsOutputsSection from './SnsOutputsSection';
import { parseCapcutPaceWarning, type CapcutPaceWarning } from '@/lib/video-capcut-warning';
import { alignDiagnosticsOfResult } from '@/lib/video-capcut-align-diagnostics';
import AlignDiagnosticsPanel from './AlignDiagnosticsPanel';
import { hasLinkWording, TIKTOK_CAPTION_CTA } from '@/lib/video-tiktok-caption';
import {
  DEFAULT_SNS_CTA,
  DEFAULT_SNS_OUTPUT_CHOICE,
  parseSnsCtaSettings,
  type SnsCtaAudioReport,
  type SnsCtaCapability,
  type SnsCtaSettings,
  type SnsOutputChoice,
} from '@/lib/video-sns-output';

/**
 * /admin/video-maker のクライアント部分。
 * テンプレート・対応ナレーション方式はWorkerが報告した内容（正本はoshi-video-makerのVIDEO_TEMPLATE_REGISTRY）
 * だけを表示し、ここには定義を持たない。待機中・実行中のジョブがある間だけ5秒ごとに状態を更新する。
 */

type NarrationMode = 'none' | 'auto' | 'capcut';

interface WorkerTemplate {
  templateId: string;
  name: string;
  description: string;
  version: number;
  narrationModes: string[];
  /** テンプレート共通のCapCut音声を使うテンプレートだけ（readyなら全人物でCapCut生成できる） */
  sharedCapcut?: { ready: boolean; durationSeconds: number | null; message: string };
  /** 人物3人で1本を作るテンプレートだけ（推しでサブスク比較）。このときだけ3人選択の画面を出す */
  templateInputKind?: string;
  /** 推し活で損してるかも？だけ: 台本の雛形（Worker の報告。parseSonkamoScriptTemplate で読む） */
  scriptTemplate?: unknown;
  /** フォロー獲得リールだけ: 固定辞書の読み（Worker の報告。parseFollowScriptReport で読む） */
  followScript?: unknown;
  /** 推しサーチ総合紹介動画だけ: 台本（Worker の報告。parseMediaScriptReport で読む） */
  mediaScript?: unknown;
  /** SNS別CTA（TikTok 版など CTA の差し替え）に対応するナレーション方式（報告の無い古い Worker は Instagram 版だけ） */
  snsCta?: SnsCtaCapability;
  /** 推し紹介 ショートV1だけ: グループ単位のジョブにも対応する（報告の無い古い Worker は人物単位だけ） */
  groupTarget?: boolean;
}

interface WorkerInfo {
  workerId: string;
  lastSeenAt: string;
  online: boolean;
  version: string | null;
  templates: WorkerTemplate[];
  persons: string[];
  capcutStore: CapcutStoreReport | null;
  capcutPrepareRequests: Array<{ personName: string; personSlug: string; requestedAt: string }>;
}

type CapcutStatus = 'ready' | 'stale' | 'missing' | 'check_failed';

interface CapcutEntry {
  personName: string;
  personSlug: string;
  templateId: string;
  status: CapcutStatus;
  message: string;
  scriptText: string | null;
  /** CapCut音声生成用の読み台本（古いWorkerの報告には無い） */
  speechScriptText?: string | null;
  /** 読みが辞書に無く、正式表記のまま残した固有名詞 */
  unresolvedReadings?: Array<{ kind: 'person' | 'work' | 'service' | 'other'; text: string }>;
  scriptHash: string | null;
  savedScriptHash: string | null;
  duration: number | null;
  updatedAt: string | null;
  fileBaseName: string;
  /** まず見る3作だけ: 台本の準備状態（CapCut音声の状態 status とは別） */
  scriptStatus?: ScriptStatus;
  scriptError?: string | null;
  selectedAt?: string | null;
  /** まず見る3作だけ: 直近の「再選定」の結果（変えられなかった場合はその理由） */
  reselectNote?: { at: string; changed: boolean; message: string } | null;
  /** まず見る3作だけ: 台本に使っている3作品（古いWorkerの報告には無い） */
  works?: First3SlotWork[] | null;
  /** まず見る3作だけ: 作品不足のとき、動画に使える異なる作品の数（0〜2） */
  eligibleCount?: number | null;
  /** まず見る3作だけ: 管理画面で除外した作品 */
  excludedWorks?: Array<{ id: string; title: string; kind?: 'exclude' | 'vod_check' }>;
  /** まず見る3作だけ: 1作品だけ変更した3作品 */
  fixedWorks?: boolean;
  /** まず見る3作だけ: 完成動画が現在の台本に対応しているか（古いWorkerの報告には無い） */
  videoStatus?: 'current' | 'outdated' | 'none';
}

// まず見る3作: 完成動画の状態（CapCut音声の状態とは別。音声が「使用可能」になったら生成できる）
const VIDEO_STATUS_VIEW: Record<'current' | 'outdated' | 'none', { label: string; cls: string }> = {
  current: { label: '動画: 🟢 現在の台本で生成済み', cls: 'bg-emerald-50 text-emerald-700' },
  outdated: { label: '動画: 🟡 作品変更後は未生成（音声が使用可能になったら再生成）', cls: 'bg-amber-50 text-amber-700' },
  none: { label: '動画: ⚪ 未生成', cls: 'bg-gray-100 text-gray-600' },
};

interface CapcutStoreReport {
  inboxDir: string;
  reportedAt: string;
  /** SNS別CTAのナレーション（全テンプレート共通の CapCut 音声）の保存状況 */
  snsCtaAudio?: SnsCtaAudioReport;
  entries: CapcutEntry[];
  prepareFailures?: Array<{ personName: string; message: string; at: string }>;
  /** まず見る3作: 全人物の台本準備で選定した、entries に含まれない人物（台本だけ） */
  scriptOnlyEntries?: CapcutEntry[];
  /** 推し紹介 ショートV1のグループ版: 素材取得済みのグループの CapCut 保存済み音声（人物の一覧とは別） */
  groupEntries?: CapcutEntry[];
  first3Queue?: {
    status: 'idle' | 'running' | 'done' | 'stopped' | 'failed';
    requestedAt: string | null;
    total: number;
    processed: number;
    reselectPending: number;
    counts: { selected: number; insufficient: number; skipped: number; errors: number };
    message: string | null;
    updatedAt: string;
  };
  /** フォロー獲得リールの CapCut 音声の自動取り込み（受信フォルダ）の最近の出来事 */
  jobAudioEvents?: Array<CapcutAutoEvent & { fileBase: string; jobKey: string; sourceJobId: string | null }>;
  inboxPath?: string;
}

// まず見る3作: 台本の準備状態（台本完成でも、CapCut音声が無ければCapCutの状態は「音声なし」のまま）
type ScriptStatus = 'ready_script' | 'needs_reading' | 'insufficient_works' | 'pending' | 'error';
const SCRIPT_STATUS_VIEW: Record<ScriptStatus, { icon: string; label: string; cls: string }> = {
  ready_script: { icon: '🟢', label: '台本完成', cls: 'bg-emerald-50 text-emerald-700' },
  needs_reading: { icon: '🟡', label: '読み確認待ち', cls: 'bg-amber-50 text-amber-700' },
  insufficient_works: { icon: '⚪', label: '作品不足', cls: 'bg-gray-100 text-gray-600' },
  error: { icon: '🔴', label: 'エラー', cls: 'bg-red-50 text-red-700' },
  pending: { icon: '⏳', label: '未準備', cls: 'bg-gray-50 text-gray-500' },
};
type ScriptFilter = 'all' | ScriptStatus;
const SCRIPT_FILTERS: Array<{ key: ScriptFilter; label: string }> = [
  { key: 'all', label: 'すべて' },
  { key: 'needs_reading', label: '読み未登録だけ' },
  { key: 'ready_script', label: '台本完成だけ' },
  { key: 'insufficient_works', label: '作品不足だけ' },
  { key: 'error', label: 'エラーだけ' },
];
const READING_KIND_LABEL = { person: '人物名', work: '作品名', service: '配信サービス名', other: 'その他' } as const;
const QUEUE_STATUS_LABEL = { idle: '未実行', running: '準備中', done: '完了', stopped: '停止', failed: '停止（エラー）' } as const;

/** 動画のInstagramリール予約（instagram_post_schedules、media_type='REEL'）。statusは既存の予約投稿と同じ */
interface ReelSchedule {
  id: number;
  status: string;
  scheduledAt: string;
  caption: string;
  mediaId: string | null;
  permalink: string | null;
  publishedAt: string | null;
  attempts: number;
  errorMessage: string | null;
}

interface VideoJob {
  id: string;
  batchId: string | null;
  retryOfJobId: string | null;
  personName: string;
  personSlug: string | null;
  templateId: string;
  /** テンプレート固有の入力（推しでサブスク比較: 3人のslug。従来のテンプレートは null） */
  templateInput?: {
    personSlugs?: string[];
    workIds?: string[];
    variant?: string;
    target?: 'person' | 'group';
    memberName?: string | null;
    /** 推し活で損してるかも？の音声付きジョブ: 元の音声なし動画のジョブ */
    audio?: { sourceJobId?: string } | null;
    /** フォロー獲得リール: 人物/グループ・動画タイトル・シーン・出典 */
    targetType?: 'person' | 'group';
    title?: string;
    scenes?: FollowScene[];
    sourceUrls?: string[];
    sourceCheckedAt?: string | null;
    /** 登録グループ紹介: 区間（グループ名・ページ）・件数・ストーリーズのリンクスタンプの推奨URL */
    templateCategory?: string;
    segments?: RegisteredSegment[];
    counts?: RegisteredCounts;
    shownGroups?: string[];
    storyLinkUrl?: string | null;
    /** サイト誘導リール: 対象（DBで確かめた名前・正式なパス）・締めの言葉・推奨リンク */
    siteSelection?: { name?: string } | null;
    siteTarget?: SiteTarget;
    cta?: { key?: string; text?: string };
    links?: SiteLinks;
    /** 推しサーチ総合紹介動画: グループ版のグループ名（一般版は null） */
    groupName?: string | null;
    /** スクリーンショットの取得だけのジョブ（ライブDVD・Blu-ray紹介の実画面型。動画なし） */
    capturePreview?: boolean;
  } | null;
  narrationMode: NarrationMode;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
  attempts: number;
  progressStep: number | null;
  progressTotal: number | null;
  progressLabel: string | null;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  errorStep: string | null;
  errorMessage: string | null;
  videoUrl: string | null;
  videoSizeBytes: number | null;
  durationSec: number | null;
  qaStatus: 'PASS' | 'FAIL' | null;
  qaWarnings: string[] | null;
  postTexts: Record<string, string | null> | null;
  narrationScript: string | null;
  result: Record<string, unknown> | null;
}

const NARRATION_LABELS: Record<NarrationMode, string> = {
  auto: '自動ナレーション',
  capcut: 'CapCut保存済み音声',
  none: '音声なし（あとから追加）',
};
const NARRATION_ORDER: NarrationMode[] = ['auto', 'capcut', 'none'];

const CAPCUT_STATUS_VIEW: Record<CapcutStatus, { icon: string; label: string; cls: string }> = {
  ready: { icon: '🟢', label: '使用可能', cls: 'bg-emerald-50 text-emerald-700' },
  stale: { icon: '🟡', label: '台本変更あり・再作成必要', cls: 'bg-amber-50 text-amber-700' },
  missing: { icon: '🔴', label: '音声なし', cls: 'bg-red-50 text-red-700' },
  check_failed: { icon: '⚠️', label: '取り込みチェック失敗', cls: 'bg-orange-50 text-orange-700' },
};

type CapcutFilter = 'all' | 'todo' | 'redo' | 'ready';
const CAPCUT_FILTERS: Array<{ key: CapcutFilter; label: string }> = [
  { key: 'all', label: 'すべて' },
  { key: 'todo', label: '作成待ち' },
  { key: 'redo', label: '録り直し' },
  { key: 'ready', label: '準備済み' },
];
function capcutFilterOf(status: CapcutStatus): CapcutFilter {
  if (status === 'ready') return 'ready';
  return status === 'missing' ? 'todo' : 'redo';
}
/** 音声生成用台本をコピーできるか（読み未登録の語が残っている間は、誤読を防ぐためコピーできない） */
function canCopySpeechScript(entry: CapcutEntry): boolean {
  return !!entry.speechScriptText && (entry.unresolvedReadings?.length ?? 0) === 0;
}
/** まず見る3作「次の音声なし人物」の対象: 台本完成で音声用台本をコピーでき、CapCut音声がまだ無い人物 */
function isNextRecordingTarget(entry: CapcutEntry): boolean {
  return entry.status === 'missing' && entry.scriptStatus === 'ready_script' && canCopySpeechScript(entry);
}
// まず見る3作: 人物一覧の状態の絞り込み（既存の CapCut状態・台本状態の絞り込みを組み合わせて切り替える）
const FIRST3_LIST_FILTERS: Array<{ key: string; label: string; capcut: CapcutFilter; script: ScriptFilter }> = [
  { key: 'all', label: 'すべて', capcut: 'all', script: 'all' },
  { key: 'todo', label: '音声なし', capcut: 'todo', script: 'all' },
  { key: 'ready', label: '使用可能', capcut: 'ready', script: 'all' },
  { key: 'needs_reading', label: '読み確認待ち', capcut: 'all', script: 'needs_reading' },
  { key: 'insufficient_works', label: '作品不足', capcut: 'all', script: 'insufficient_works' },
];

const STATUS_VIEW: Record<VideoJob['status'], { label: string; cls: string }> = {
  queued: { label: '待機中', cls: 'bg-gray-100 text-gray-600' },
  processing: { label: '生成中', cls: 'bg-violet-100 text-violet-700' },
  completed: { label: '完了', cls: 'bg-emerald-100 text-emerald-700' },
  failed: { label: '失敗', cls: 'bg-red-100 text-red-700' },
  cancelled: { label: 'キャンセル', cls: 'bg-gray-100 text-gray-400' },
};

const POST_TEXT_TABS: Array<{ key: string; label: string }> = [
  { key: 'default', label: '投稿文' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'tiktok', label: 'TikTok' },
  { key: 'threads', label: 'Threads' },
  { key: 'x', label: 'X' },
];

function formatJst(iso: string | null): string {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `HTTP ${res.status}`);
  return data as T;
}

export default function VideoMakerClient({
  persons,
  readingCandidates = {},
  personSlugByName = {},
  groups = [],
  groupsError = null,
  appBuild = null,
}: {
  /** 登録済みグループを取得できなかったときの理由（推しサーチ総合紹介動画のグループ選択に表示する） */
  groupsError?: string | null;
  persons: PersonOption[];
  /** この画面を配信した版（Vercel のコミット）。API が返す版と違えば、開いたあとにデプロイされた（画面のコードが古い） */
  appBuild?: string | null;
  /** 推し活で損してるかも？: 選べるグループ（公開サイトのグループ一覧と同じ）とメンバー */
  groups?: SonkamoGroupOption[];
  /** 人物名 → 推しサーチDBの人物slug（推しでサブスク比較の3人選択で内部値に使う） */
  personSlugByName?: Record<string, string>;
  /** まず見る3作: 人物名の読みの候補（人物登録データの別名。未確認のため自動では使わない） */
  readingCandidates?: Record<string, string[]>;
}) {
  const [worker, setWorker] = useState<WorkerInfo | null>(null);
  const [jobs, setJobs] = useState<VideoJob[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedNames, setSelectedNames] = useState<string[]>([]);
  // 推し紹介 ショートV1: 人物単位／グループ単位（Worker が groupTarget を報告したテンプレートだけ）
  const [shortPick, setShortPick] = useState<OshiShortPick>(EMPTY_OSHI_SHORT_PICK);
  // 推しでサブスク比較（人物3人で1本）の選択（人物1〜3のslug）
  const [trioSlots, setTrioSlots] = useState<TrioSlots>(EMPTY_TRIO);
  // 選んだ3人で共通CapCut音声を使えるか（3人の診断結果を確認できるまでは null）
  const [trioCapcut, setTrioCapcut] = useState<TrioCapcutCheck | null>(null);
  // 推し布教カード紹介（人物1人＋おすすめ作品1〜3件＋デザイン）の選択
  const [cardPick, setCardPick] = useState<OshiCardPick>(EMPTY_OSHI_CARD_PICK);
  // 推し活で損してるかも？（人物 または グループ・敬称・ナレーション原稿）の選択
  const [sonkamoPick, setSonkamoPick] = useState<SonkamoPick>(EMPTY_SONKAMO_PICK);
  // フォロー獲得リール（人物 または グループ・作品・確認済みの事実・台本）の選択。テンプレートごとに選び直す
  const [followPick, setFollowPick] = useState<FollowPick>(EMPTY_FOLLOW_PICK);
  // 登録グループ紹介（除外・表示順・台本）の選択。テンプレートごとに選び直す
  const [registeredPick, setRegisteredPick] = useState<RegisteredPick>(EMPTY_REGISTERED_PICK);
  // サイト誘導リール（対象・締めの言葉・台本）の選択。テンプレートごとに選び直す
  const [sitePick, setSitePick] = useState<SitePick>(EMPTY_SITE_PICK);
  // 推しサーチ総合紹介動画（グループ版のグループ）の選択。テンプレートごとに選び直す
  const [mediaPick, setMediaPick] = useState<MediaPick>(EMPTY_MEDIA_PICK);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [narrationMode, setNarrationMode] = useState<NarrationMode | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [serverBuild, setServerBuild] = useState<string | null>(null);
  const [openJobId, setOpenJobId] = useState<string | null>(null);
  const [reelSchedules, setReelSchedules] = useState<Record<string, ReelSchedule>>({});
  const [reelAutopublishEnabled, setReelAutopublishEnabled] = useState(false);
  const [capcutFilter, setCapcutFilter] = useState<CapcutFilter>('all');
  const [capcutSelectedOnly, setCapcutSelectedOnly] = useState(false);
  // 一括生成で除外される人物の一覧は、押したときだけ展開する（人数が多くてもページを縦長にしない）
  const [showCapcutExcluded, setShowCapcutExcluded] = useState(false);
  // まず見る3作: 人物一覧の検索と、詳細を表示する人物（personSlug。URLの ?person= と同じ）
  const [capcutQuery, setCapcutQuery] = useState('');
  const [capcutPick, setCapcutPick] = useState<string | null>(null);
  const capcutDetailRef = useRef<HTMLDivElement>(null);
  const [preparing, setPreparing] = useState(false);
  // まず見る3作: 台本準備・読みの登録
  const [scriptFilter, setScriptFilter] = useState<ScriptFilter>('all');
  const [readingInputs, setReadingInputs] = useState<Record<string, string>>({});
  const [readingBusy, setReadingBusy] = useState<string | null>(null);
  const [registeredTexts, setRegisteredTexts] = useState<Set<string>>(new Set());
  const [scriptRequestBusy, setScriptRequestBusy] = useState(false);
  // 読み未登録の一覧は使用人数の多い順に少しずつ表示する（多数あっても画面を埋めない）
  const [readingLimit, setReadingLimit] = useState(20);
  // まず見る3作: 読み未登録のCSV往復（書き出し → ChatGPT → 一括登録）
  const [readingCsvName, setReadingCsvName] = useState<string | null>(null);
  const [readingCsvNote, setReadingCsvNote] = useState<string | null>(null);
  const [readingImport, setReadingImport] = useState<{
    fileName: string;
    csv: string;
    counts: Record<'approved' | 'needs_review' | 'skip_duplicate' | 'error', number>;
    approved: ReadingImportRow[];
    needsReview: ReadingImportRow[];
    skipped: ReadingImportRow[];
    errors: ReadingImportRow[];
    result?: { registered: number; skipped: number; needsReview: number; errors: number };
  } | null>(null);
  const [readingImportBusy, setReadingImportBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await fetchJson<{
        jobs: VideoJob[];
        worker: WorkerInfo | null;
        reelSchedules?: Record<string, ReelSchedule>;
        reelAutopublishEnabled?: boolean;
        appBuild?: string | null;
      }>('/api/admin/video-jobs');
      setServerBuild(data.appBuild ?? null);
      setJobs(data.jobs);
      setWorker(data.worker);
      setReelSchedules(data.reelSchedules ?? {});
      setReelAutopublishEnabled(!!data.reelAutopublishEnabled);
      setLoadError(null);
    } catch (err) {
      setLoadError(String(err instanceof Error ? err.message : err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // 画面が表示されている間は5分ごとに「使用中」を知らせ、Workerのジョブ確認を15秒ごとに保つ（非表示・閉じた後は送らない）
  useEffect(() => {
    const ping = () => {
      if (document.visibilityState === 'visible') void fetch('/api/admin/video-jobs/activity', { method: 'POST' }).catch(() => {});
    };
    const timer = setInterval(ping, 5 * 60_000);
    document.addEventListener('visibilitychange', ping);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', ping);
    };
  }, []);

  // 待機中・生成中のジョブがある間だけ定期更新する
  const hasActive = jobs.some((j) => j.status === 'queued' || j.status === 'processing');
  useEffect(() => {
    if (!hasActive) return;
    const timer = setInterval(() => void load(), 5000);
    return () => clearInterval(timer);
  }, [hasActive, load]);

  // 待機中のジョブを Worker が取得していない（停止・ロックの取り残し等）ことを知らせる。5秒ごとの更新で再判定される
  const workerStall = detectWorkerStall(worker ? worker.online : null, jobs, Date.now());

  const templates = useMemo(() => worker?.templates ?? [], [worker]);
  const template = templates.find((t) => t.templateId === templateId) ?? null;
  const trioMode = template?.templateInputKind === OSHI_VOD_COMPARE_INPUT_KIND;
  const trio = completeTrio(trioSlots);
  const cardMode = template?.templateInputKind === OSHI_CARD_SELECTION_INPUT_KIND;
  const cardReady = !!cardPick.personName && cardPick.workIds.length > 0;
  const sonkamoMode = template?.templateInputKind === OSHI_SONKAMO_INPUT_KIND;
  const sonkamoTemplate = useMemo(() => (sonkamoMode ? parseSonkamoScriptTemplate(template?.scriptTemplate) : null), [sonkamoMode, template]);
  const sonkamoReady = sonkamoPickReady(sonkamoPick);
  const followMode = template?.templateInputKind === OSHI_FOLLOW_INPUT_KIND && isFollowTemplateId(template.templateId);
  const followReady = followMode && followPickReady(followPick, template!.templateId);
  // 固定辞書の読みは報告を小さくするため1つのテンプレートにだけ付く（全テンプレートの分をまとめる）
  const followFixedReadings = useMemo(
    () => Object.assign({}, ...templates.map((t) => parseFollowScriptReport(t.followScript)?.fixedReadings ?? {})) as Record<string, string>,
    [templates],
  );
  useEffect(() => {
    setFollowPick(EMPTY_FOLLOW_PICK);
    setRegisteredPick(EMPTY_REGISTERED_PICK);
    setSitePick(EMPTY_SITE_PICK);
    setMediaPick(EMPTY_MEDIA_PICK);
    // 前のテンプレートで登録したときのメッセージを残さない（別のテンプレートのジョブと誤解しないため）
    setMessage(null);
  }, [templateId]);
  const registeredMode = template?.templateInputKind === OSHI_REGISTERED_INPUT_KIND && isRegisteredTemplateId(template.templateId);
  const siteMode = template?.templateInputKind === OSHI_SITE_INPUT_KIND && isSiteTemplateId(template.templateId);
  const siteReady = siteMode && sitePickReady(sitePick, template!.templateId);
  const mediaMode = template?.templateInputKind === OSHI_MEDIA_INPUT_KIND && isMediaTemplateId(template.templateId);
  const mediaSelectionMode = mediaMode ? parseMediaScriptReport(template!.mediaScript)?.selectionMode ?? null : null;
  const mediaReady = mediaMode && mediaPickReady(mediaPick, parseMediaScriptReport(template!.mediaScript), groups);
  // この画面のコードが知らない入力の種類のテンプレート（開いたあとにデプロイ・Worker が更新された）。人物選択に落とさず、再読み込みを求める
  // 入力の種類は知っていても、テンプレートID をこの画面のコードが知らない場合（例: 開いたままの古い画面に新しいサイト誘導リールが届いた）も同じ扱い。
  // 古い画面のままだと人物選択に落ち、ジョブ登録で「対象を選んで台本を生成してから」と拒否されていた（2026-12-02）
  const unsupportedTemplate = !!template?.templateInputKind && unknownTemplateForThisScreen(template.templateInputKind, template.templateId);
  // 画面を開いたあとに新しい版がデプロイされた（ローカルなど版が分からないときは比べない）
  const staleBuild = !!appBuild && !!serverBuild && appBuild !== serverBuild;
  const registeredReady = registeredMode && registeredPickReady(registeredPick, template!.templateId as Parameters<typeof registeredPickReady>[1]);
  const nameBySlug = useMemo(() => new Map(Object.entries(personSlugByName).map(([n, s]) => [s, n])), [personSlugByName]);

  // CapCut保存済み音声: Workerが報告した状態（正本はMac上の保存音声と台本）。CapCut対応テンプレートでだけ表示する
  // テンプレート共通のCapCut音声を使うテンプレートは、人物ごとの音声状態（作成待ち・ready等）を扱わない
  const sharedCapcut = template?.sharedCapcut ?? null;
  // 推し活で損してるかも？の CapCut 音声は、完了した音声なし動画のジョブごとに付ける（人物ごとの保存済み音声は扱わない）
  const capcutSupported = !!template?.narrationModes.includes('capcut') && !sharedCapcut && !sonkamoMode && !followMode && !registeredMode && !siteMode && !mediaMode;
  const capcutEntries = useMemo(
    () =>
      capcutSupported && template
        ? [...(worker?.capcutStore?.entries ?? []), ...(worker?.capcutStore?.scriptOnlyEntries ?? [])].filter((e) => e.templateId === template.templateId)
        : [],
    [capcutSupported, template, worker],
  );
  const capcutByName = useMemo(() => new Map(capcutEntries.map((e) => [e.personName, e])), [capcutEntries]);
  const capcutCounts = useMemo(() => {
    const c: Record<CapcutFilter, number> = { all: capcutEntries.length, todo: 0, redo: 0, ready: 0 };
    for (const e of capcutEntries) c[capcutFilterOf(e.status)]++;
    return c;
  }, [capcutEntries]);
  // 管理画面で選択中の人物を先頭に（選択順）。続けてそれ以外の人物
  const selectedSet = useMemo(() => new Set(selectedNames), [selectedNames]);
  const orderedCapcut = useMemo(
    () => [
      ...selectedNames.map((n) => capcutByName.get(n)).filter((e): e is CapcutEntry => !!e),
      ...capcutEntries.filter((e) => !selectedSet.has(e.personName)),
    ],
    [selectedNames, selectedSet, capcutByName, capcutEntries],
  );
  // 次に作る1件: 録り直し（台本変更・チェック失敗）を優先し、次に音声なし（選択中の人物があればその中から）
  const nextPool = orderedCapcut.some((e) => selectedSet.has(e.personName) && e.status !== 'ready')
    ? orderedCapcut.filter((e) => selectedSet.has(e.personName))
    : orderedCapcut;
  const nextCapcut = nextPool.find((e) => capcutFilterOf(e.status) === 'redo') ?? nextPool.find((e) => e.status === 'missing') ?? null;
  const visibleCapcut = orderedCapcut.filter(
    (e) =>
      (capcutFilter === 'all' || capcutFilterOf(e.status) === capcutFilter) &&
      (scriptFilter === 'all' || e.scriptStatus === scriptFilter) &&
      (!capcutSelectedOnly || selectedSet.has(e.personName)),
  );
  // まず見る3作: 台本の準備状態の集計と、読み未登録の語（人物ごとではなく語ごとに1件）
  const hasScriptStatus = capcutEntries.some((e) => e.scriptStatus);
  const scriptCounts = useMemo(() => countScriptStatuses(capcutEntries), [capcutEntries]);
  const workBuckets = useMemo(() => countWorkBuckets(capcutEntries), [capcutEntries]);
  // 選定中の3作品に、配信の確認から90日以上たった作品がある人物
  const staleCheckCount = useMemo(() => capcutEntries.filter((e) => e.scriptStatus && staleFirst3Works(e.works).length > 0).length, [capcutEntries]);
  const unresolvedGroups = useMemo(() => groupUnresolvedReadings(capcutEntries), [capcutEntries]);
  const first3Queue = worker?.capcutStore?.first3Queue;
  // まず見る3作: 人物一覧（上の絞り込み＋人物名・グループ名の検索）と、選択中の1人の詳細（詳細は1人分だけ描画する）
  const personByName = useMemo(() => new Map(persons.map((p) => [p.name, p])), [persons]);
  const capcutList = capcutQuery.trim()
    ? visibleCapcut.filter((e) => matchesQuery(personByName.get(e.personName) ?? { name: e.personName }, capcutQuery))
    : visibleCapcut;
  const pickedCapcut = capcutEntries.find((e) => e.personSlug === capcutPick) ?? null;
  const pickedIndex = pickedCapcut ? capcutList.indexOf(pickedCapcut) : -1;
  const prevCapcut = pickedIndex > 0 ? capcutList[pickedIndex - 1] : null;
  const nextTarget = capcutList.slice(pickedIndex + 1).find(isNextRecordingTarget) ?? null;
  // 初期選択: URLの ?person= → 次に音声を作る人物（台本完成・音声なし） → 既存の「次に作成」 → 一覧の先頭
  useEffect(() => {
    if (!hasScriptStatus || capcutEntries.length === 0 || capcutEntries.some((e) => e.personSlug === capcutPick)) return;
    const fromUrl = new URLSearchParams(window.location.search).get('person');
    const initial =
      capcutEntries.find((e) => e.personSlug === fromUrl) ??
      orderedCapcut.find(isNextRecordingTarget) ??
      nextCapcut ??
      orderedCapcut[0];
    if (initial) setCapcutPick(initial.personSlug);
  }, [hasScriptStatus, capcutEntries, capcutPick, orderedCapcut, nextCapcut]);
  const pickCapcut = (slug: string) => {
    setCapcutPick(slug);
    const url = new URL(window.location.href);
    url.searchParams.set('person', slug);
    window.history.replaceState(null, '', url);
    // スマホ（1列表示）では一覧の下の詳細へ移動する
    if (window.matchMedia('(max-width: 767px)').matches) capcutDetailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  // Workerがまだ素材（人物ページ）を持っておらず台本を作れない選択中の人物（PERSON_REGISTRY未登録の人物など）
  const prepareRequested = new Set((worker?.capcutPrepareRequests ?? []).map((r) => r.personName));
  const prepareFailure = new Map((worker?.capcutStore?.prepareFailures ?? []).map((f) => [f.personName, f.message]));
  const unpreparedSelected = capcutSupported ? selectedNames.filter((n) => !capcutByName.has(n)) : [];
  const unpreparedNotRequested = unpreparedSelected.filter((n) => !prepareRequested.has(n));
  const unpreparedLabel = (n: string) =>
    prepareRequested.has(n) ? '⏳ 台本を準備中（Workerが人物ページを取得しています）' : prepareFailure.has(n) ? `⚠️ 台本の準備に失敗: ${prepareFailure.get(n)}` : '台本未準備';

  async function preparePersons(names: string[]) {
    setPreparing(true);
    try {
      await fetchJson('/api/admin/video-jobs/capcut-prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personNames: names }),
      });
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setPreparing(false);
    }
  }

  // まず見る3作: 台本準備をWorkerへ依頼する（動画は生成しない）
  async function requestScripts(action: 'prepare_all' | 'stop' | 'reselect', personNames: string[] = []) {
    if (action === 'reselect' && !window.confirm(`${personNames.join('、')} の3作品を選び直します。CapCut音声を作成済みの場合は録り直しになることがあります。よろしいですか？`)) return;
    setScriptRequestBusy(true);
    try {
      const res = await fetchJson<{ alreadyPending?: boolean }>('/api/admin/video-jobs/first3-prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, personNames }),
      });
      setMessage({
        kind: 'ok',
        text:
          action === 'prepare_all'
            ? '全人物の台本準備をWorkerへ依頼しました（動画は生成しません。進捗はこの画面に表示されます）。'
            : action === 'stop'
              ? '台本準備の停止をWorkerへ依頼しました。'
              : res.alreadyPending
                ? '前回の再選定の依頼がまだWorkerで処理されていません。処理が終わり台本が更新されてから、もう一度押してください。'
                : '再選定をWorkerへ依頼しました（Workerが選び直すと、3作品・正式台本・音声生成用台本がこの画面で更新されます）。',
      });
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setScriptRequestBusy(false);
    }
  }

  // まず見る3作: 1作品だけ変更をWorkerへ依頼する（残りの2作品は変わらない）
  async function requestReplace(entry: CapcutEntry, slot: 1 | 2 | 3, workId: string | null) {
    const target = entry.works?.[slot - 1]?.title ?? `${slot}作目`;
    const audioNote = entry.status !== 'missing' ? '\n\n保存済みのCapCut音声があります。台本が変わるため音声の録り直しが必要になります（保存済みの音声・完成動画は削除されません）。' : '';
    const how = workId === null ? 'おすすめ作品に自動変更' : '選んだ作品に変更';
    if (!window.confirm(`${entry.personName} の${slot}作目「${target}」を${how}します。ほかの2作品は変わりません。${audioNote}\n\nよろしいですか？`)) return;
    setScriptRequestBusy(true);
    try {
      const res = await fetchJson<{ alreadyPending?: boolean }>('/api/admin/video-jobs/first3-prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'replace_one', personName: entry.personName, slot, workId }),
      });
      setMessage({
        kind: 'ok',
        text: res.alreadyPending
          ? '同じ変更の依頼がまだWorkerで処理されていません。処理が終わり台本が更新されてから、もう一度押してください。'
          : `${slot}作目の変更をWorkerへ依頼しました（Workerが変更すると、3作品・正式台本・音声生成用台本がこの画面で更新されます）。`,
      });
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setScriptRequestBusy(false);
    }
  }

  // まず見る3作: その枠の作品を除外して自動変更する／除外を解除する（Workerへの依頼）
  async function requestExclusion(
    entry: CapcutEntry,
    req: { action: 'exclude_one' | 'vodcheck_one'; slot: 1 | 2 | 3 } | { action: 'unexclude'; workId: string; title: string },
  ) {
    const audioNote = entry.status !== 'missing' ? '\n\n保存済みのCapCut音声があります。台本が変わるため音声の録り直しが必要になります（保存済みの音声・完成動画は削除されません）。' : '';
    const text =
      req.action !== 'unexclude'
        ? `${entry.personName} の${req.slot}作目「${entry.works?.[req.slot - 1]?.title ?? ''}」を${req.action === 'vodcheck_one' ? '配信確認待ちにし' : '除外し'}、おすすめ作品に自動変更します。解除するまで、この人物の選定・変更の候補にしません（ほかの人物には影響しません。代わりの作品が無ければ変更しません）。${audioNote}\n\nよろしいですか？`
        : `${entry.personName} の「${req.title}」の除外・配信確認待ちを解除します（3作品は変わりません。次の選定・変更から候補に戻ります）。よろしいですか？`;
    if (!window.confirm(text)) return;
    setScriptRequestBusy(true);
    try {
      const res = await fetchJson<{ alreadyPending?: boolean }>('/api/admin/video-jobs/first3-prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req.action !== 'unexclude' ? { action: req.action, personName: entry.personName, slot: req.slot } : { action: req.action, personName: entry.personName, workId: req.workId }),
      });
      setMessage({
        kind: 'ok',
        text: res.alreadyPending
          ? '同じ依頼がまだWorkerで処理されていません。処理が終わってから、もう一度押してください。'
          : req.action !== 'unexclude'
            ? `${req.slot}作目の${req.action === 'vodcheck_one' ? '配信確認待ち' : '除外'}と変更をWorkerへ依頼しました（Workerが変更すると、3作品・正式台本・音声生成用台本がこの画面で更新されます）。`
            : '解除をWorkerへ依頼しました。',
      });
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setScriptRequestBusy(false);
    }
  }

  // まず見る3作: 選定中の作品の動画用の表示名を設定・解除する（正式名称は変えない）
  async function requestVideoTitle(entry: CapcutEntry, slot: 1 | 2 | 3, workId: string, videoTitle: string | null) {
    const formal = entry.works?.[slot - 1]?.title ?? '';
    const audioNote = entry.status !== 'missing' ? '\n\n保存済みのCapCut音声があります。ナレーションが変わるため音声の録り直しが必要になります（保存済みの音声・完成動画は削除されません）。' : '';
    const text = videoTitle
      ? `${entry.personName} の${slot}作目を、動画では「${videoTitle}」と表示・ナレーションします（正式名称「${formal}」は変わらず、作品カードにも小さく表示します）。${audioNote}\n\nよろしいですか？`
      : `${entry.personName} の${slot}作目の動画用の表示名を解除し、正式名称「${formal}」に戻します。${audioNote}\n\nよろしいですか？`;
    if (!window.confirm(text)) return;
    setScriptRequestBusy(true);
    try {
      const res = await fetchJson<{ alreadyPending?: boolean }>('/api/admin/video-jobs/first3-prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'video_title', personName: entry.personName, workId, videoTitle }),
      });
      setMessage({
        kind: 'ok',
        text: res.alreadyPending
          ? '同じ依頼がまだWorkerで処理されていません。処理が終わってから、もう一度押してください。'
          : '動画用の表示名をWorkerへ依頼しました（正式台本・音声生成用台本がこの画面で更新されます）。',
      });
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setScriptRequestBusy(false);
    }
  }

  // まず見る3作: 読みを登録する（推定で自動確定はしない。入力して「登録」した読みだけを保存する）
  // ── 読み未登録のCSV往復 ──
  // 行・件数はWorkerの最新の報告から作る（サーバー側の取り込み検証と同じ関数）
  const unregisteredRows = useMemo(() => buildUnregisteredReadingRows(worker?.capcutStore), [worker]);

  function downloadFile(name: string, data: BlobPart, type: string) {
    const url = URL.createObjectURL(new Blob([data], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportReadingCsv() {
    const name = `unregistered-readings-${readingFileTimestamp(new Date())}.csv`;
    downloadFile(name, readingRowsToCsv(unregisteredRows), 'text/csv;charset=utf-8');
    setReadingCsvName(name);
    setReadingCsvNote(`${name}（${unregisteredRows.length}件）を書き出しました。`);
  }

  async function copyReadingPrompt() {
    const name = readingCsvName ?? `unregistered-readings-${readingFileTimestamp(new Date())}.csv`;
    try {
      await navigator.clipboard.writeText(buildReadingChatGptPrompt(unregisteredRows, name));
      setReadingCsvNote(`ChatGPT用プロンプトをコピーしました（対象CSV: ${name}・${unregisteredRows.length}件）。`);
    } catch {
      setReadingCsvNote('クリップボードへコピーできませんでした（ブラウザの許可を確認してください）。');
    }
  }

  function exportReadingSet() {
    const ts = readingFileTimestamp(new Date());
    const enc = new TextEncoder();
    const zip = createStoredZip([
      { name: 'unregistered-readings.csv', data: enc.encode(readingRowsToCsv(unregisteredRows)) },
      { name: 'chatgpt-prompt.txt', data: enc.encode(buildReadingChatGptPrompt(unregisteredRows, 'unregistered-readings.csv')) },
    ]);
    downloadFile(`reading-review-${ts}.zip`, zip.slice().buffer, 'application/zip');
    setReadingCsvNote(`reading-review-${ts}.zip（CSV ${unregisteredRows.length}件＋ChatGPT用プロンプト）を書き出しました。`);
  }

  async function previewReadingCsv(file: File) {
    setReadingImportBusy(true);
    setReadingImport(null);
    try {
      const csv = await file.text();
      const data = await fetchJson<NonNullable<typeof readingImport>>('/api/admin/video-jobs/pronunciation-readings/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv, commit: false }),
      });
      setReadingImport({ ...data, fileName: file.name, csv });
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setReadingImportBusy(false);
    }
  }

  async function commitReadingCsv() {
    if (!readingImport) return;
    if (!window.confirm(`approvedの${readingImport.counts.approved}件を登録します（登録済みの語は上書きしません）。よろしいですか？`)) return;
    setReadingImportBusy(true);
    try {
      const data = await fetchJson<NonNullable<typeof readingImport>>('/api/admin/video-jobs/pronunciation-readings/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv: readingImport.csv, commit: true }),
      });
      setReadingImport({ ...data, fileName: readingImport.fileName, csv: readingImport.csv });
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setReadingImportBusy(false);
    }
  }

  async function registerReading(text: string) {
    const reading = (readingInputs[text] ?? '').trim();
    if (!reading) return;
    setReadingBusy(text);
    try {
      await fetchJson('/api/admin/video-jobs/pronunciation-readings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceText: text, reading }),
      });
      setRegisteredTexts((prev) => new Set(prev).add(text));
      setMessage({ kind: 'ok', text: `「${text}」の読みを登録しました。Workerが反映すると、この語を使う人物の読み台本が更新されます。` });
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setReadingBusy(null);
    }
  }

  // CapCut対応テンプレートを開いている間は、MacでCapCut音声を受信フォルダに置いた結果が反映されるよう10秒ごとに更新する
  useEffect(() => {
    if (!capcutSupported || hasActive) return;
    const timer = setInterval(() => void load(), 10_000);
    return () => clearInterval(timer);
  }, [capcutSupported, hasActive, load]);

  // テンプレートが決まったら、対応している方式だけを選べるようにする（非対応の選択は自動で外す）
  useEffect(() => {
    if (!templateId && templates.length > 0) setTemplateId(templates[0].templateId);
  }, [templateId, templates]);
  useEffect(() => {
    if (!template) return;
    // 推し活で損してるかも？: 作成フォームでは CapCut を選ばない（CapCut 音声は完成した音声なし動画の「詳細」から付ける）
    // フォロー獲得リールも同じ（音声なしで作り、完成した動画の「詳細」から CapCut 音声を付ける）
    // 登録グループ紹介のリールも同じ（ストーリーズは音声なしだけ）
    const selectable = (m: NarrationMode) => template.narrationModes.includes(m) && !((sonkamoMode || followMode || registeredMode || siteMode || mediaMode) && m === 'capcut');
    if (!narrationMode || !selectable(narrationMode)) {
      setNarrationMode((NARRATION_ORDER.find(selectable) as NarrationMode) ?? null);
    }
  }, [template, narrationMode, sonkamoMode, followMode, registeredMode, siteMode, mediaMode]);
  // 推しでサブスク比較: 選んだ3人の診断結果が共通CapCut音声の台本と一致しない場合は、CapCutを選べない（音声なしへ切り替える）。
  // 判定はサーバー（プレビューAPI）。ジョブ作成APIでも必ず再確認する
  const trioCapcutBlocked = trioMode && !!trioCapcut && !trioCapcut.compatible;
  useEffect(() => {
    if (trioCapcutBlocked && narrationMode === 'capcut') setNarrationMode('none');
  }, [trioCapcutBlocked, narrationMode]);

  const templateName = (id: string) => templates.find((t) => t.templateId === id)?.name ?? id;

  // 出力先SNS（初期値は両方）と SNS別CTA設定（保存済みの設定を読み込み、画面で編集した内容で生成する）
  const [snsChoice, setSnsChoice] = useState<SnsOutputChoice>(DEFAULT_SNS_OUTPUT_CHOICE);
  const [snsSettings, setSnsSettings] = useState<SnsCtaSettings>(DEFAULT_SNS_CTA);
  const [snsSavedSettings, setSnsSavedSettings] = useState<SnsCtaSettings>(DEFAULT_SNS_CTA);
  const [snsStorage, setSnsStorage] = useState(true);
  const [snsScope, setSnsScope] = useState<'production' | 'preview' | 'local' | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/video-jobs/sns-cta-settings', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { settings?: unknown; storage?: boolean; scope?: 'production' | 'preview' | 'local' } | null) => {
        if (cancelled || !data) return;
        try {
          const loaded = parseSnsCtaSettings(data.settings);
          setSnsSettings(loaded);
          setSnsSavedSettings(loaded);
        } catch {
          // 読めない設定は使わない（既定値のまま）
        }
        setSnsStorage(data.storage !== false);
        setSnsScope(data.scope ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  const snsSubmission = resolveSnsSubmission({ capability: template?.snsCta, narrationMode, choice: snsChoice, settings: snsSettings });
  // ジョブ作成 API に一緒に送る出力先SNSの指定（古い Worker・未対応の組み合わせでは送らない）
  const snsBody = snsSubmission.snsOutput ? { snsOutput: snsSubmission.snsOutput } : {};

  // CapCut保存済み音声で生成するとき: 対象（選択中の人物。未選択ならこのテンプレートの全人物）のうちreadyだけを生成し、残りは理由付きで除外
  const capcutTargets = selectedNames.length > 0 ? selectedNames : capcutEntries.map((e) => e.personName);
  const capcutReadyTargets = capcutTargets.filter((n) => capcutByName.get(n)?.status === 'ready');
  const capcutExcluded = capcutTargets
    .filter((n) => capcutByName.get(n)?.status !== 'ready')
    .map((n) => {
      const e = capcutByName.get(n);
      return { name: n, reason: e ? `${CAPCUT_STATUS_VIEW[e.status].icon} ${CAPCUT_STATUS_VIEW[e.status].label}` : unpreparedLabel(n) };
    });
  const capcutMode = narrationMode === 'capcut';
  // 共通音声のテンプレートは、選択した人物全員を生成できる（人物ごとのready判定なし）
  const selectedNotReady = capcutMode && !sharedCapcut ? selectedNames.filter((n) => capcutByName.get(n)?.status !== 'ready') : [];
  // 推し紹介 ショートV1のグループ単位: グループ1つで1本（CapCut はグループの保存済み音声が使用可能なときだけ）
  const shortGroupMode = !!template?.groupTarget && !template.templateInputKind && shortPick.target === 'group';
  const shortGroupCapcut = shortGroupMode && template
    ? (worker?.capcutStore?.groupEntries ?? []).find((e) => e.templateId === template.templateId && e.personName === shortPick.group) ?? null
    : null;
  const shortGroupReady = shortGroupMode && !!shortPick.group && (!capcutMode || shortGroupCapcut?.status === 'ready');

  async function submitShortGroup() {
    if (!template || !narrationMode || !shortGroupReady) return;
    setSubmitting(true);
    setMessage(null);
    try {
      await fetchJson<{ jobs: VideoJob[] }>('/api/admin/video-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personNames: [shortPick.group], templateId: template.templateId, narrationMode, ...snsBody, templateInput: OSHI_SHORT_GROUP_INPUT }),
      });
      setMessage({ kind: 'ok', text: `${shortPick.group}（グループ単位）のジョブを登録しました。Workerが順番に生成します。` });
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setSubmitting(false);
    }
  }

  // 推しでサブスク比較: 3人（slug・選択順）で1ジョブだけ作る
  async function submitTrio() {
    if (!template || !narrationMode || !trio) return;
    setSubmitting(true);
    setMessage(null);
    try {
      await fetchJson<{ jobs: VideoJob[] }>('/api/admin/video-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateId: template.templateId, narrationMode, ...snsBody, templateInput: { version: 1, personSlugs: trio } }),
      });
      setMessage({ kind: 'ok', text: '1件のジョブを登録しました（3人で1本）。Workerが順番に生成します。' });
      setTrioSlots(EMPTY_TRIO);
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setSubmitting(false);
    }
  }

  // 推し布教カード紹介: 人物1人・作品（選んだ順）・デザインで1ジョブだけ作る
  async function submitCard() {
    if (!template || !narrationMode || !cardReady) return;
    setSubmitting(true);
    setMessage(null);
    try {
      await fetchJson<{ jobs: VideoJob[] }>('/api/admin/video-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personNames: [cardPick.personName],
          templateId: template.templateId,
          narrationMode,
          ...snsBody,
          templateInput: { version: 1, workIds: cardPick.workIds, variant: cardPick.variant },
        }),
      });
      setMessage({ kind: 'ok', text: '1件のジョブを登録しました。Workerが順番に生成します。' });
      setCardPick((prev) => ({ ...EMPTY_OSHI_CARD_PICK, variant: prev.variant }));
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setSubmitting(false);
    }
  }

  // 推し活で損してるかも？: グループ紹介はグループ1つで1本、人物紹介は1人につき1本（選んだ順に1件ずつ登録。各ジョブに確認した原稿を付ける）
  async function submitSonkamo() {
    if (!template || !narrationMode || !sonkamoReady) return;
    setSubmitting(true);
    setMessage(null);
    let created = 0;
    try {
      for (const name of sonkamoPick.names) {
        await fetchJson<{ jobs: VideoJob[] }>('/api/admin/video-jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personNames: [name],
            templateId: template.templateId,
            narrationMode,
            ...snsBody,
            templateInput: { version: 1, target: sonkamoPick.target, honorific: sonkamoPick.honorific, memberName: null, lines: sonkamoPick.scripts[name] },
          }),
        });
        created++;
      }
      setMessage({ kind: 'ok', text: `${created}件のジョブを登録しました（${sonkamoPick.target === 'group' ? 'グループ紹介' : '人物紹介'}）。Workerが順番に生成します。` });
      setSonkamoPick((prev) => ({ ...EMPTY_SONKAMO_PICK, target: prev.target }));
      await load();
    } catch (err) {
      const rest = created > 0 ? `（${created}件は登録済み）` : '';
      setMessage({ kind: 'error', text: `${String(err instanceof Error ? err.message : err)}${rest}` });
      if (created > 0) await load();
    } finally {
      setSubmitting(false);
    }
  }

  // フォロー獲得リール: 人物 または グループ1つで1本（シーンはサーバーがDBから作り直す）
  async function submitFollow() {
    if (!template || !narrationMode || !followReady) return;
    setSubmitting(true);
    setMessage(null);
    try {
      await fetchJson<{ jobs: VideoJob[] }>('/api/admin/video-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personNames: [followPick.name], templateId: template.templateId, narrationMode, ...snsBody, templateInput: followTemplateInput(followPick) }),
      });
      setMessage({ kind: 'ok', text: `1件のジョブを登録しました（${followPick.targetType === 'group' ? 'グループ' : '人物'}: ${followPick.name}）。Workerが順番に生成します。` });
      setFollowPick((prev) => ({ ...EMPTY_FOLLOW_PICK, targetType: prev.targetType }));
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setSubmitting(false);
    }
  }

  // 登録グループ紹介: 推しサーチ全体の動画を1本（グループ名・件数はサーバーが現在の登録データから作り直す）
  async function submitRegistered() {
    if (!template || !narrationMode || !registeredReady || !isRegisteredTemplateId(template.templateId)) return;
    setSubmitting(true);
    setMessage(null);
    try {
      await fetchJson<{ jobs: VideoJob[] }>('/api/admin/video-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personNames: [], templateId: template.templateId, narrationMode, ...snsBody, templateInput: registeredTemplateInput(registeredPick, template.templateId) }),
      });
      setMessage({ kind: 'ok', text: `1件のジョブを登録しました（${template.name}）。Workerが順番に生成します。` });
      setRegisteredPick(EMPTY_REGISTERED_PICK);
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setSubmitting(false);
    }
  }

  // サイト誘導リール: 主な対象1つで1本（撮影するページのパス・区間はサーバーがDBで確かめて作り直す）
  // 推しサーチ総合紹介動画: 1本（一般版は「推しサーチ」、グループ版は選んだグループ。グループの確認はサーバーでも行う）
  async function submitMedia() {
    if (!template || !narrationMode || !mediaReady || !mediaSelectionMode) return;
    setSubmitting(true);
    setMessage(null);
    const target = mediaSelectionMode === 'group' ? effectiveMediaGroup(mediaPick, parseMediaScriptReport(template.mediaScript), groups) : MEDIA_JOB_NAME;
    try {
      await fetchJson<{ jobs: VideoJob[] }>('/api/admin/video-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personNames: [target], templateId: template.templateId, narrationMode, ...snsBody, templateInput: mediaTemplateInput(target, mediaSelectionMode) }),
      });
      setMessage({ kind: 'ok', text: `1件のジョブを登録しました（${template.name}・${target}）。Workerが推しサーチの画面を操作・撮影して生成します。` });
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setSubmitting(false);
    }
  }

  async function submitSite() {
    if (!template || !narrationMode || !siteReady) return;
    setSubmitting(true);
    setMessage(null);
    try {
      await fetchJson<{ jobs: VideoJob[] }>('/api/admin/video-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personNames: [sitePick.selection.name], templateId: template.templateId, narrationMode, ...snsBody, templateInput: siteTemplateInput(sitePick, template.templateId) }),
      });
      setMessage({ kind: 'ok', text: `1件のジョブを登録しました（${template.name}・${sitePick.selection.name}）。Workerが推しサーチの画面を操作・撮影して生成します。` });
      setSitePick(EMPTY_SITE_PICK);
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setSubmitting(false);
    }
  }

  async function submit(names: string[] = selectedNames) {
    if (!template || !narrationMode || names.length === 0) return;
    setSubmitting(true);
    setMessage(null);
    try {
      const data = await fetchJson<{ jobs: VideoJob[] }>('/api/admin/video-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personNames: names, templateId: template.templateId, narrationMode, ...snsBody }),
      });
      setMessage({ kind: 'ok', text: `${data.jobs.length}件のジョブを登録しました。Workerが順番に生成します。` });
      setSelectedNames([]);
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setSubmitting(false);
    }
  }

  async function jobAction(id: string, action: 'cancel' | 'retry' | 'continue-warning') {
    try {
      await fetchJson(`/api/admin/video-jobs/${id}/${action}`, { method: 'POST' });
      await load();
    } catch (err) {
      alert(String(err instanceof Error ? err.message : err));
    }
  }

  return (
    <div className="space-y-6">
      {/* Workerの状態 */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 flex items-center justify-between flex-wrap gap-2">
        <div className="text-sm">
          <span className="font-bold text-slate-700 mr-2">動画生成Worker</span>
          {worker ? (
            worker.online ? (
              <span className="text-emerald-700">🟢 オンライン</span>
            ) : (
              <span className="text-red-600">🔴 オフライン（最終確認 {formatJst(worker.lastSeenAt)}）</span>
            )
          ) : (
            <span className="text-gray-500">未接続（Mac上で npm run worker を起動してください）</span>
          )}
          {worker?.version && <span className="ml-2 text-xs text-gray-400">v{worker.version}</span>}
        </div>
        <button type="button" onClick={() => void load()} className="text-xs text-gray-500 hover:text-violet-600">
          ↻ 更新
        </button>
      </div>
      {workerStall && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3 space-y-1">
          {workerStall.kind === 'offline' ? (
            <p className="font-bold">
              ⚠️ Workerが停止しているため、待機中のジョブ{workerStall.queuedCount}件（最古 {formatJst(workerStall.oldestQueuedAt)} 作成）が生成されません。
            </p>
          ) : (
            <p className="font-bold">
              ⚠️ Workerはオンラインですが、待機中のジョブ{workerStall.queuedCount}件を{Math.floor(workerStall.waitedMs / 60_000)}
              分以上取得していません（最古 {formatJst(workerStall.oldestQueuedAt)} 作成）。
            </p>
          )}
          <p className="text-xs text-red-600">
            Macの ~/Library/Logs/oshi-video-maker/worker.log の「待機:」「失敗しました」の行を確認してください。
            Workerの再起動: launchctl kickstart -k gui/$(id -u)/jp.oshi-search.video-worker（待機中のジョブは消えません）
          </p>
        </div>
      )}
      {loadError && <div className="text-sm text-red-600 bg-red-50 rounded-lg p-3">読み込みに失敗しました: {loadError}</div>}

      {/* 作成フォーム */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-5">
        <section>
          <h2 className="text-sm font-bold text-slate-700 mb-2">1. テンプレート</h2>
          {templates.length === 0 ? (
            <p className="text-sm text-gray-500">Workerからテンプレート情報がまだ届いていません。</p>
          ) : (
            <>
            <div className="grid gap-2 sm:grid-cols-2">
              {templates.filter((t) => !isMediaListTemplate(t) && !isSaleListTemplate(t) && !isSuperSaleListTemplate(t)).map((t) => (
                <label
                  key={t.templateId}
                  className={`cursor-pointer rounded-lg border p-3 text-sm ${
                    templateId === t.templateId ? 'border-violet-500 bg-violet-50' : 'border-gray-200 hover:border-violet-300'
                  }`}
                >
                  <input type="radio" name="vm-template" className="mr-2" checked={templateId === t.templateId} onChange={() => setTemplateId(t.templateId)} />
                  <span className="font-bold text-slate-800">{t.name}</span>
                  <span className="block text-xs text-gray-500 mt-1">{t.description}</span>
                </label>
              ))}
            </div>
            {/* 期間限定セール（楽天ブラックフライデー）のリール3種類: 既存のテンプレートの下に分けて並べる（選び方は同じ） */}
            {templates.some(isSaleListTemplate) && (
              <div className="mt-4">
                <h3 className="text-sm font-bold text-slate-700 mb-1">{SALE_SITE_SECTION_TITLE}</h3>
                <p className="text-xs text-gray-500 mb-2">セールの開催前・開催中だけ作れます（終了後は作成できません）。A・B は過去のライブ映像のコーナーがある人物・グループ、C は人物を選びます。音声なしで作り、完成した動画の「詳細」から CapCut の WAV・SRT を取り込めます。</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {templates.filter(isSaleListTemplate).map((t) => (
                    <label
                      key={t.templateId}
                      className={`cursor-pointer rounded-lg border p-3 text-sm ${
                        templateId === t.templateId ? 'border-red-500 bg-red-50' : 'border-gray-200 hover:border-red-300'
                      }`}
                    >
                      <input type="radio" name="vm-template" className="mr-2" checked={templateId === t.templateId} onChange={() => setTemplateId(t.templateId)} />
                      <span className="font-bold text-slate-800">{t.name}</span>
                      <span className="block text-xs text-gray-500 mt-1">{t.description}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            {/* 楽天市場のキャンペーン（楽天スーパーSALE 推し活商品紹介）: 既存のテンプレートの下に分けて並べる（選び方は推しグッズ5選と同じ） */}
            {templates.some(isSuperSaleListTemplate) && (
              <div className="mt-4">
                <h3 className="text-sm font-bold text-slate-700 mb-1">{SUPERSALE_SECTION_TITLE}</h3>
                <p className="text-xs text-gray-500 mb-2">グループ・人物を選ぶと、登録済みで購入可能と確認できた商品を自動で選びます（手動で変更可）。イベントの開催前・開催中だけ作れます（終了後は作成できません）。音声なしで作り、完成した動画の「詳細」から CapCut の WAV・SRT を取り込めます。</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {templates.filter(isSuperSaleListTemplate).map((t) => (
                    <label
                      key={t.templateId}
                      className={`cursor-pointer rounded-lg border p-3 text-sm ${
                        templateId === t.templateId ? 'border-red-500 bg-red-50' : 'border-gray-200 hover:border-red-300'
                      }`}
                    >
                      <input type="radio" name="vm-template" className="mr-2" checked={templateId === t.templateId} onChange={() => setTemplateId(t.templateId)} />
                      <span className="font-bold text-slate-800">{t.name}</span>
                      <span className="block text-xs text-gray-500 mt-1">{t.description}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            {/* 推しサーチ総合紹介動画（10種類）: 既存のテンプレートの下に分けて並べる（選び方は同じ） */}
            {templates.some(isMediaListTemplate) && (
              <div className="mt-4">
                <h3 className="text-sm font-bold text-slate-700 mb-1">{MEDIA_SECTION_TITLE}</h3>
                <p className="text-xs text-gray-500 mb-2">人物の選択は不要です。グループ版（2種類）はグループを選びます。音声なしで作り、完成した動画の「詳細」から CapCut の WAV・SRT を取り込めます。</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {templates.filter(isMediaListTemplate).map((t) => (
                    <label
                      key={t.templateId}
                      className={`cursor-pointer rounded-lg border p-3 text-sm ${
                        templateId === t.templateId ? 'border-violet-500 bg-violet-50' : 'border-gray-200 hover:border-violet-300'
                      }`}
                    >
                      <input type="radio" name="vm-template" className="mr-2" checked={templateId === t.templateId} onChange={() => setTemplateId(t.templateId)} />
                      <span className="font-bold text-slate-800">{t.name}</span>
                      <span className="ml-1 text-[10px] text-gray-400">{t.templateId}</span>
                      <span className="block text-xs text-gray-500 mt-1">{t.description}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            </>
          )}
        </section>

        <section>
          <h2 className="text-sm font-bold text-slate-700 mb-2">2. ナレーション方式</h2>
          <div className="flex flex-wrap gap-4 text-sm">
            {NARRATION_ORDER.map((m) => {
              // 推しでサブスク比較: 選んだ3人が共通CapCut音声を使えない場合は CapCut を選べない（音声なしは常に選べる）
              const blockedForTrio = m === 'capcut' && trioCapcutBlocked;
              // 推し活で損してるかも？: ここでは音声なしで作り、CapCut 音声は完成した動画の「詳細」から付ける
              const supported = !!template?.narrationModes.includes(m) && !blockedForTrio && !((sonkamoMode || followMode || registeredMode || siteMode || mediaMode) && m === 'capcut');
              const title = supported ? '' : blockedForTrio ? trioCapcut?.reason ?? '' : 'このテンプレート・Workerでは選択できません';
              return (
                <label key={m} className={supported ? 'cursor-pointer' : 'text-gray-300 cursor-not-allowed'} title={title}>
                  <input type="radio" name="vm-narration" className="mr-1" disabled={!supported} checked={narrationMode === m} onChange={() => setNarrationMode(m)} />
                  {NARRATION_LABELS[m]}
                </label>
              );
            })}
          </div>
          {trioMode && template?.narrationModes.includes('capcut') && trioCapcutBlocked && (
            <p className="text-xs text-amber-700 bg-amber-50 rounded p-2 mt-2">⚠ {trioCapcut?.reason}</p>
          )}
          {trioMode && template?.narrationModes.includes('capcut') && !trio && (
            <p className="text-xs text-gray-500 mt-2">
              CapCutナレーションは、3人を選んだあと、診断結果が保存済みの共通CapCut音声の台本と一致する場合だけ使えます。
            </p>
          )}
        </section>

        {template && (
          <section>
            <h2 className="text-sm font-bold text-slate-700 mb-2">出力先SNS</h2>
            <SnsOutputPicker
              capability={template.snsCta}
              narrationMode={narrationMode}
              choice={snsChoice}
              onChoice={setSnsChoice}
              settings={snsSettings}
              onSettings={setSnsSettings}
              savedSettings={snsSavedSettings}
              onSaved={setSnsSavedSettings}
              storage={snsStorage}
              scope={snsScope}
              audio={worker?.capcutStore?.snsCtaAudio}
            />
          </section>
        )}

        {trioMode ? (
        <section>
          <h2 className="text-sm font-bold text-slate-700 mb-2">3. 人物（3人を選択）</h2>
          <VodCompareTrioPicker
            templateId={template?.templateId}
            persons={persons}
            slugByName={personSlugByName}
            value={trioSlots}
            onChange={setTrioSlots}
            onCapcutCheck={setTrioCapcut}
          />
        </section>
        ) : mediaMode && template ? (
        <section>
          <h2 className="text-sm font-bold text-slate-700 mb-2">3. {mediaSelectionMode === 'group' ? 'グループ・' : ''}台本（表示・コピー）</h2>
          <MediaReelPicker mediaScript={template.mediaScript} groups={groups} groupsStatus={groupsError ? 'error' : 'ready'} groupsError={groupsError} fixedReadings={followFixedReadings} value={mediaPick} onChange={setMediaPick} />
        </section>
        ) : siteMode && template ? (
        <section>
          <h2 className="text-sm font-bold text-slate-700 mb-2">3. 対象・締めの言葉・台本、投稿文とリンク</h2>
          <SiteReelPicker
            templateId={template.templateId as Parameters<typeof SiteReelPicker>[0]['templateId']}
            persons={persons}
            groups={groups}
            fixedReadings={followFixedReadings}
            value={sitePick}
            onChange={setSitePick}
          />
        </section>
        ) : registeredMode && template ? (
        <section>
          <h2 className="text-sm font-bold text-slate-700 mb-2">3. 登録グループ（表示・除外・表示順）、{REGISTERED_TEMPLATE_SPECS[template.templateId as keyof typeof REGISTERED_TEMPLATE_SPECS].kind === 'reel' ? '台本' : 'プレビュー'}</h2>
          <RegisteredGroupsPicker templateId={template.templateId as Parameters<typeof RegisteredGroupsPicker>[0]['templateId']} value={registeredPick} onChange={setRegisteredPick} />
        </section>
        ) : followMode && template ? (
        <section>
          <h2 className="text-sm font-bold text-slate-700 mb-2">3. 人物・グループ、作品・確認済みの情報、台本</h2>
          <FollowReelPicker
            templateId={template.templateId as Parameters<typeof FollowReelPicker>[0]['templateId']}
            persons={persons}
            groups={groups}
            fixedReadings={followFixedReadings}
            value={followPick}
            onChange={setFollowPick}
          />
        </section>
        ) : sonkamoMode ? (
        <section>
          <h2 className="text-sm font-bold text-slate-700 mb-2">3. グループ紹介／人物紹介とナレーション原稿</h2>
          <SonkamoTargetPicker template={sonkamoTemplate} persons={persons} groups={groups} value={sonkamoPick} onChange={setSonkamoPick} />
        </section>
        ) : unsupportedTemplate ? (
        <section>
          <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded p-3">
            このテンプレートは今開いている画面では選択欄を表示できません（画面を開いたあとに更新されました）。
            <button type="button" onClick={() => window.location.reload()} className="ml-2 underline font-bold">ページを再読み込み</button>
          </p>
        </section>
        ) : cardMode ? (
        <section>
          <h2 className="text-sm font-bold text-slate-700 mb-2">3. 人物・おすすめ作品・デザイン</h2>
          <OshiCardWorkPicker persons={persons} value={cardPick} onChange={setCardPick} />
        </section>
        ) : (
        <section>
          <h2 className="text-sm font-bold text-slate-700 mb-2">3. {template?.groupTarget ? '人物（複数選択可）またはグループ' : '人物（複数選択可）'}</h2>
          {template?.groupTarget && (
            <OshiShortTargetPicker groups={groups} value={shortPick} onChange={setShortPick} capcutMode={capcutMode} groupCapcut={shortGroupCapcut} />
          )}
          {!shortGroupMode && (
          <PersonMultiSelect
            persons={persons}
            postedPersonNames={new Set()}
            selected={selectedNames}
            onChange={setSelectedNames}
            showPersonPostedBadge={false}
            selectionOrderNote="この順番で1本ずつ生成されます"
          />
          )}
          {!shortGroupMode && selectedNotReady.length > 0 && (
            <p className="text-xs text-amber-700 bg-amber-50 rounded p-2 mt-2">
              ⚠ CapCut保存済み音声がreadyではない人物が含まれているため、このままでは生成できません:{' '}
              {selectedNotReady.join('、')}（「使用可能な人物だけまとめて生成」を使うと除外して生成できます）
            </p>
          )}
        </section>
        )}

        <div className="flex items-center gap-3 flex-wrap">
          {staleBuild || unsupportedTemplate ? (
          <button type="button" onClick={() => window.location.reload()} className="px-5 py-2 rounded-lg bg-amber-500 text-white text-sm font-bold">
            管理画面が更新されました。再読み込みしてから生成してください
          </button>
          ) : trioMode ? (
          <button
            type="button"
            // CapCut（共通音声）は、選んだ3人の適合をサーバーで確認できるまで生成できない
            disabled={submitting || !template || !narrationMode || !trio || (capcutMode && trioCapcut?.compatible !== true)}
            onClick={() => void submitTrio()}
            className="px-5 py-2 rounded-lg bg-violet-600 text-white text-sm font-bold disabled:bg-gray-300"
          >
            {submitting
              ? '登録中...'
              : !trio
                ? '3人選ぶと生成できます'
                : capcutMode && !trioCapcut
                  ? 'CapCut音声を使えるか確認中...'
                  : '生成する（3人で1本）'}
          </button>
          ) : mediaMode ? (
          <button
            type="button"
            disabled={submitting || !template || !narrationMode || !mediaReady}
            onClick={() => void submitMedia()}
            className="px-5 py-2 rounded-lg bg-violet-600 text-white text-sm font-bold disabled:bg-gray-300"
          >
            {submitting
              ? '登録中...'
              : !mediaSelectionMode
                ? '台本が届くと生成できます'
                : !mediaReady
                  ? 'グループを選ぶと生成できます'
                  : '生成する（音声なし動画・1本）'}
          </button>
          ) : siteMode ? (
          <button
            type="button"
            disabled={submitting || !template || !narrationMode || !siteReady}
            onClick={() => void submitSite()}
            className="px-5 py-2 rounded-lg bg-violet-600 text-white text-sm font-bold disabled:bg-gray-300"
          >
            {submitting ? '登録中...' : !sitePick.selection.name ? '対象を選ぶと生成できます' : !siteReady ? '台本を生成すると生成できます' : '生成する（音声なし動画・1本）'}
          </button>
          ) : registeredMode ? (
          <button
            type="button"
            disabled={submitting || !template || !narrationMode || !registeredReady}
            onClick={() => void submitRegistered()}
            className="px-5 py-2 rounded-lg bg-violet-600 text-white text-sm font-bold disabled:bg-gray-300"
          >
            {submitting
              ? '登録中...'
              : !registeredReady
                ? REGISTERED_TEMPLATE_SPECS[template!.templateId as keyof typeof REGISTERED_TEMPLATE_SPECS].kind === 'reel'
                  ? '台本を生成すると生成できます'
                  : 'プレビューを作成すると生成できます'
                : '生成する（音声なし動画・1本）'}
          </button>
          ) : followMode ? (
          <button
            type="button"
            disabled={submitting || !template || !narrationMode || !followReady}
            onClick={() => void submitFollow()}
            className="px-5 py-2 rounded-lg bg-violet-600 text-white text-sm font-bold disabled:bg-gray-300"
          >
            {submitting ? '登録中...' : !followPick.name ? '人物かグループを選ぶと生成できます' : !followReady ? '台本を生成すると生成できます' : '生成する（音声なし動画・1本）'}
          </button>
          ) : sonkamoMode ? (
          <button
            type="button"
            disabled={submitting || !template || !narrationMode || !sonkamoReady}
            onClick={() => void submitSonkamo()}
            className="px-5 py-2 rounded-lg bg-violet-600 text-white text-sm font-bold disabled:bg-gray-300"
          >
            {submitting
              ? '登録中...'
              : sonkamoPick.names.length === 0
                ? (sonkamoPick.target === 'group' ? 'グループを選ぶと生成できます' : '人物を選ぶと生成できます')
                : !sonkamoReady
                  ? 'ナレーション原稿を生成すると生成できます'
                  : sonkamoPick.target === 'group'
                    ? '生成する（グループ全体で1本）'
                    : `生成する（${sonkamoPick.names.length}人・1人1本）`}
          </button>
          ) : cardMode ? (
          <button
            type="button"
            disabled={submitting || !template || !narrationMode || !cardReady}
            onClick={() => void submitCard()}
            className="px-5 py-2 rounded-lg bg-violet-600 text-white text-sm font-bold disabled:bg-gray-300"
          >
            {submitting ? '登録中...' : !cardReady ? '人物と作品を選ぶと生成できます' : `生成する（${cardPick.workIds.length}作品）`}
          </button>
          ) : shortGroupMode ? (
          <button
            type="button"
            disabled={submitting || !template || !narrationMode || !shortGroupReady}
            onClick={() => void submitShortGroup()}
            className="px-5 py-2 rounded-lg bg-violet-600 text-white text-sm font-bold disabled:bg-gray-300"
          >
            {submitting
              ? '登録中...'
              : !shortPick.group
                ? 'グループを選ぶと生成できます'
                : !shortGroupReady
                  ? 'CapCut保存済み音声が使用可能になると生成できます'
                  : '生成する（グループ全体で1本）'}
          </button>
          ) : (
          <button
            type="button"
            disabled={submitting || !template || !narrationMode || selectedNames.length === 0 || selectedNotReady.length > 0}
            onClick={() => void submit()}
            className="px-5 py-2 rounded-lg bg-violet-600 text-white text-sm font-bold disabled:bg-gray-300"
          >
            {submitting ? '登録中...' : `生成する（${selectedNames.length}件）`}
          </button>
          )}
          {capcutMode && !sharedCapcut && !staleBuild && !unsupportedTemplate && !shortGroupMode && (
            <button
              type="button"
              disabled={submitting || capcutReadyTargets.length === 0}
              onClick={() => void submit(capcutReadyTargets)}
              className="px-5 py-2 rounded-lg border border-violet-600 text-violet-700 text-sm font-bold disabled:border-gray-300 disabled:text-gray-400"
            >
              {`使用可能な人物だけまとめて生成（${capcutReadyTargets.length}件）`}
            </button>
          )}
          {message && <span className={`text-sm ${message.kind === 'ok' ? 'text-emerald-700' : 'text-red-600'}`}>{message.text}</span>}
        </div>
        {capcutMode && sharedCapcut && !trioMode && (
          <p className="text-xs text-gray-600">
            🎙 共通音声を使用（人物ごとの録音は不要
            {sharedCapcut.durationSeconds ? `・${sharedCapcut.durationSeconds.toFixed(1)}秒` : ''}）
          </p>
        )}
        {capcutMode && sharedCapcut && trioMode && (
          <p className="text-xs text-gray-600">
            🎙 保存済みのテンプレート共通CapCut音声を使用
            {sharedCapcut.durationSeconds ? `（${sharedCapcut.durationSeconds.toFixed(1)}秒）` : ''}：{sharedCapcut.message}
          </p>
        )}
        {capcutMode && !sharedCapcut && (
          <div className="text-xs text-gray-600 space-y-1">
            <p>
              対象: {selectedNames.length > 0 ? '選択中の人物' : 'このテンプレートの全人物'}
              {capcutReadyTargets.length > 0 && <>／生成する人物: {capcutReadyTargets.join('、')}</>}
            </p>
            {capcutExcluded.length > 0 && (
              <div className="space-y-1">
                <p className="font-bold text-gray-700">除外される人物：{capcutExcluded.length}人</p>
                <button
                  type="button"
                  aria-expanded={showCapcutExcluded}
                  onClick={() => setShowCapcutExcluded((v) => !v)}
                  className="px-3 py-1 rounded border border-gray-300 text-gray-600 hover:bg-gray-50"
                >
                  {showCapcutExcluded ? `除外人物を閉じる（${capcutExcluded.length}人）` : `除外人物を表示（${capcutExcluded.length}人）`}
                </button>
                {showCapcutExcluded && (
                  <ul className="list-disc ml-5 max-h-[360px] overflow-y-auto rounded border border-gray-200 bg-gray-50/50 py-1 pr-2">
                    {capcutExcluded.map((x) => (
                      <li key={x.name}>
                        {x.name}: {x.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* CapCut音声作成待ち（CapCut対応テンプレートのみ） */}
      {capcutSupported && template && (
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-sm font-bold text-slate-700">CapCut音声作成待ち（{template.name}）</h2>
            <span className="text-xs text-gray-400">
              {worker?.capcutStore ? `Worker報告 ${formatJst(worker.capcutStore.reportedAt)}・10秒ごとに自動更新` : 'Workerからの報告待ち'}
            </span>
          </div>
          <div className="flex gap-3 text-sm flex-wrap">
            <span className="rounded-lg bg-red-50 text-red-700 px-3 py-1">作成待ち {capcutCounts.todo}</span>
            <span className="rounded-lg bg-amber-50 text-amber-700 px-3 py-1">録り直し {capcutCounts.redo}</span>
            <span className="rounded-lg bg-emerald-50 text-emerald-700 px-3 py-1">準備済み {capcutCounts.ready}</span>
          </div>
          <details className="text-xs text-gray-600">
            <summary className="cursor-pointer">作り方（CapCutでの作業は手動です）</summary>
            <ol className="list-decimal ml-5 mt-1 space-y-0.5">
              <li>カードの「音声用台本をコピー」で読み台本をコピーし、CapCutでナレーション音声と字幕を作成する</li>
              <li>音声（WAV）と字幕（SRT）を、カードのファイル名で書き出す（例: ファイル名.wav / ファイル名.srt）</li>
              <li>
                Macの受信フォルダ（{worker?.capcutStore?.inboxDir ?? 'assets/audio-capcut/_inbox'}）に2つのファイルを置く
              </li>
              <li>Workerが自動で取り込み・チェックし、数十秒後にこの画面が 🟢 使用可能 になります</li>
            </ol>
          </details>
          {hasScriptStatus && (
            <div className="rounded-lg border border-sky-200 bg-sky-50/40 p-3 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-slate-700">台本準備状況（CapCut音声の状態とは別）</h3>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={scriptRequestBusy || first3Queue?.status === 'running'}
                    onClick={() => void requestScripts('prepare_all')}
                    className="text-xs px-3 py-1 rounded border border-sky-600 text-sky-700 font-bold disabled:opacity-50"
                  >
                    全人物の台本を準備
                  </button>
                  {first3Queue?.status === 'running' && (
                    <button
                      type="button"
                      disabled={scriptRequestBusy}
                      onClick={() => void requestScripts('stop')}
                      className="text-xs px-3 py-1 rounded border border-gray-400 text-gray-600 disabled:opacity-50"
                    >
                      停止
                    </button>
                  )}
                </div>
              </div>
              <div className="flex gap-2 text-sm flex-wrap">
                {(['ready_script', 'needs_reading', 'insufficient_works', 'error', 'pending'] as ScriptStatus[]).map((k) => (
                  <span key={k} className={`rounded-lg px-3 py-1 ${SCRIPT_STATUS_VIEW[k].cls}`}>
                    {SCRIPT_STATUS_VIEW[k].icon} {SCRIPT_STATUS_VIEW[k].label} {scriptCounts[k]}人
                  </span>
                ))}
              </div>
              <p className="text-xs text-gray-600">
                動画に使える作品数: 3作品以上 {workBuckets.three}人・2作品 {workBuckets.two}人・1作品 {workBuckets.one}人・0作品 {workBuckets.zero}人
                {workBuckets.unknown > 0 ? `・未選定など ${workBuckets.unknown}人` : ''}
                {staleCheckCount > 0 && <span className="ml-1 font-bold text-amber-700">・⚠ 配信の再確認が必要 {staleCheckCount}人</span>}
                <span className="block text-gray-500">
                  ドラマ・映画（見放題）を優先し、足りない人物だけ本人が出演する番組・ライブ等（見放題・無料。ゲスト出演・レンタルだけの作品は除く）で補います。
                </span>
              </p>
              {first3Queue && first3Queue.status !== 'idle' && (
                <p className="text-xs text-gray-600">
                  全人物の台本準備: {QUEUE_STATUS_LABEL[first3Queue.status]}（{first3Queue.processed}/{first3Queue.total}人・選定{' '}
                  {first3Queue.counts.selected}・作品不足 {first3Queue.counts.insufficient}・skip {first3Queue.counts.skipped}・エラー{' '}
                  {first3Queue.counts.errors}
                  {first3Queue.reselectPending > 0 ? `・再選定待ち ${first3Queue.reselectPending}` : ''}）
                  {first3Queue.message ? ` ${first3Queue.message}` : ''}
                </p>
              )}
              <details open={unresolvedGroups.length > 0} className="text-sm">
                <summary className="cursor-pointer text-xs font-bold text-amber-800">読み未登録 {unresolvedGroups.length}件（語ごとにまとめて表示）</summary>
                <div className="mt-2 rounded border border-amber-200 bg-white p-2 space-y-2 text-xs">
                  <p className="text-gray-600">
                    CSVでまとめて登録: 書き出したCSVとプロンプトをChatGPTへ渡し、読みを入れたCSVを「読みCSVを一括登録」で取り込みます（approvedの行だけ登録）。
                  </p>
                  <div className="flex gap-2 flex-wrap items-center">
                    <button type="button" disabled={unregisteredRows.length === 0} onClick={exportReadingCsv} className="px-3 py-1 rounded border border-amber-600 text-amber-800 font-bold disabled:opacity-50">
                      未登録読みCSVを書き出す
                    </button>
                    <button type="button" disabled={unregisteredRows.length === 0} onClick={() => void copyReadingPrompt()} className="px-3 py-1 rounded border border-amber-600 text-amber-800 font-bold disabled:opacity-50">
                      ChatGPT用プロンプトをコピー
                    </button>
                    <button type="button" disabled={unregisteredRows.length === 0} onClick={exportReadingSet} className="px-3 py-1 rounded border border-amber-600 text-amber-800 font-bold disabled:opacity-50">
                      ChatGPT用セットを書き出す
                    </button>
                    <label className={`px-3 py-1 rounded bg-amber-600 text-white font-bold ${readingImportBusy ? 'opacity-50' : 'cursor-pointer'}`}>
                      読みCSVを一括登録
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        className="hidden"
                        disabled={readingImportBusy}
                        onChange={(ev) => {
                          const f = ev.target.files?.[0];
                          ev.target.value = '';
                          if (f) void previewReadingCsv(f);
                        }}
                      />
                    </label>
                  </div>
                  {readingCsvNote && <p className="text-emerald-700">{readingCsvNote}</p>}
                  {readingImportBusy && <p className="text-gray-500">処理中...</p>}
                  {readingImport && (
                    <div className="rounded border border-gray-200 p-2 space-y-2">
                      <p className="font-bold text-slate-700">
                        {readingImport.result ? '一括登録の結果' : '取り込みプレビュー（まだ登録していません）'}：{readingImport.fileName}
                      </p>
                      <div className="flex gap-2 flex-wrap">
                        <span className="rounded bg-emerald-50 text-emerald-700 px-2 py-0.5">登録予定 {readingImport.counts.approved}件</span>
                        <span className="rounded bg-amber-50 text-amber-700 px-2 py-0.5">要確認 {readingImport.counts.needs_review}件</span>
                        <span className="rounded bg-gray-100 text-gray-600 px-2 py-0.5">登録済みでskip {readingImport.counts.skip_duplicate}件</span>
                        <span className="rounded bg-red-50 text-red-700 px-2 py-0.5">エラー {readingImport.counts.error}件</span>
                      </div>
                      {readingImport.result ? (
                        <p className="text-emerald-700">
                          登録 {readingImport.result.registered}件・skip {readingImport.result.skipped}件・要確認（未登録のまま）{readingImport.result.needsReview}件・エラー{' '}
                          {readingImport.result.errors}件。Workerが反映すると読み台本が更新されます（未登録の人物の台本は「全人物の台本を準備」でも更新されます）。
                        </p>
                      ) : (
                        <button
                          type="button"
                          disabled={readingImportBusy || readingImport.counts.approved === 0}
                          onClick={() => void commitReadingCsv()}
                          className="px-3 py-1 rounded bg-emerald-600 text-white font-bold disabled:opacity-50"
                        >
                          approvedのみ一括登録（{readingImport.counts.approved}件）
                        </button>
                      )}
                      {(
                        [
                          ['登録予定（一部）', readingImport.approved],
                          ['要確認（一部・登録しません）', readingImport.needsReview],
                          ['登録済みでskip（一部）', readingImport.skipped],
                          ['エラー（一部）', readingImport.errors],
                        ] as Array<[string, ReadingImportRow[]]>
                      )
                        .filter(([, rows]) => rows.length > 0)
                        .map(([label, rows]) => (
                          <details key={label}>
                            <summary className="cursor-pointer text-gray-700">{label}</summary>
                            <ul className="ml-4 list-disc">
                              {rows.map((r) => (
                                <li key={`${r.line}-${r.id}`}>
                                  {r.line}行目 {r.sourceText}
                                  {r.reading ? ` → ${r.reading}` : ''}
                                  {r.confidence ? `（${r.confidence}）` : ''}
                                  {r.reason ? ` ※${r.reason}` : ''}
                                </li>
                              ))}
                            </ul>
                          </details>
                        ))}
                    </div>
                  )}
                </div>
                {unresolvedGroups.length === 0 ? (
                  <p className="text-xs text-gray-500 mt-2">読み未登録の語はありません。</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {unresolvedGroups.slice(0, readingLimit).map((g) => (
                      <li key={g.text} className="rounded border border-amber-200 bg-white p-2 space-y-1">
                        <div className="text-xs">
                          <span className="text-amber-700 mr-1">{READING_KIND_LABEL[g.kind]}：</span>
                          <span className="font-bold text-slate-800">{g.text}</span>
                          <span className="ml-2 text-gray-500">
                            使用人物 {g.persons.length}人（{g.persons.slice(0, 3).join('、')}
                            {g.persons.length > 3 ? ` ほか${g.persons.length - 3}人` : ''}）
                          </span>
                        </div>
                        <div className="flex gap-2 items-center">
                          <input
                            type="text"
                            value={readingInputs[g.text] ?? ''}
                            onChange={(ev) => setReadingInputs((prev) => ({ ...prev, [g.text]: ev.target.value }))}
                            placeholder="読みをひらがな・カタカナで入力（確認してから登録）"
                            className="flex-1 text-xs border border-gray-300 rounded px-2 py-1"
                          />
                          <button
                            type="button"
                            disabled={readingBusy !== null || !(readingInputs[g.text] ?? '').trim()}
                            onClick={() => void registerReading(g.text)}
                            className="text-xs px-3 py-1 rounded bg-amber-600 text-white font-bold disabled:opacity-50"
                          >
                            {readingBusy === g.text ? '登録中...' : '登録'}
                          </button>
                        </div>
                        {g.kind === 'person' && (readingCandidates[g.text]?.length ?? 0) > 0 && (
                          <div className="flex gap-1 flex-wrap items-center text-xs">
                            <span className="text-gray-500">候補（人物登録データの別名・未確認。選んで確認してから登録）:</span>
                            {readingCandidates[g.text].map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setReadingInputs((prev) => ({ ...prev, [g.text]: c }))}
                                className="px-2 py-0.5 rounded border border-gray-300 text-gray-700 hover:bg-gray-50"
                              >
                                {c}
                              </button>
                            ))}
                          </div>
                        )}
                        {registeredTexts.has(g.text) && <p className="text-xs text-emerald-700">登録済み・Workerの反映待ち</p>}
                      </li>
                    ))}
                    {unresolvedGroups.length > readingLimit && (
                      <li>
                        <button
                          type="button"
                          onClick={() => setReadingLimit((n) => n + 50)}
                          className="text-xs px-3 py-1 rounded border border-gray-300 text-gray-600"
                        >
                          さらに表示（残り{unresolvedGroups.length - readingLimit}件）
                        </button>
                      </li>
                    )}
                  </ul>
                )}
              </details>
              <div className="flex gap-2 text-xs flex-wrap">
                {SCRIPT_FILTERS.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setScriptFilter(f.key)}
                    className={`px-3 py-1 rounded-full border ${scriptFilter === f.key ? 'border-sky-600 bg-sky-50 text-sky-700' : 'border-gray-200 text-gray-600'}`}
                  >
                    {f.label}（{scriptCounts[f.key]}）
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex gap-2 text-xs flex-wrap items-center">
            {selectedNames.length > 0 && (
              <label className="mr-2 cursor-pointer text-gray-600">
                <input type="checkbox" className="mr-1" checked={capcutSelectedOnly} onChange={(e) => setCapcutSelectedOnly(e.target.checked)} />
                選択中の人物のみ
              </label>
            )}
            {CAPCUT_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setCapcutFilter(f.key)}
                className={`px-3 py-1 rounded-full border ${capcutFilter === f.key ? 'border-violet-500 bg-violet-50 text-violet-700' : 'border-gray-200 text-gray-600'}`}
              >
                {f.label}（{capcutCounts[f.key]}）
              </button>
            ))}
          </div>
          {unpreparedSelected.length > 0 && (
            <div className="rounded-lg border border-dashed border-violet-300 bg-violet-50/40 p-3 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs text-gray-600">選択中で、まだ台本を作れない人物（人物ページの取得が必要です）</span>
                {unpreparedNotRequested.length > 0 && (
                  <button
                    type="button"
                    disabled={preparing}
                    onClick={() => void preparePersons(unpreparedNotRequested)}
                    className="text-xs px-3 py-1 rounded border border-violet-500 text-violet-700 font-bold disabled:opacity-50"
                  >
                    {preparing ? '依頼中...' : `台本を準備（${unpreparedNotRequested.length}人）`}
                  </button>
                )}
              </div>
              <ul className="space-y-1">
                {unpreparedSelected.map((n) => (
                  <li key={n} className="text-xs">
                    <span className="font-bold text-slate-800 mr-2">{n}</span>
                    <span className="text-gray-600">{unpreparedLabel(n)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {capcutEntries.length === 0 ? (
            <p className="text-sm text-gray-500">Workerからこのテンプレートの音声状態がまだ届いていません。</p>
          ) : hasScriptStatus ? (
            <div className="grid gap-3 md:grid-cols-[minmax(220px,280px)_1fr] items-start">
              <div className="rounded-lg border border-gray-200 p-2 space-y-2">
                <input
                  type="search"
                  value={capcutQuery}
                  onChange={(ev) => setCapcutQuery(ev.target.value)}
                  placeholder="🔍 人物名・グループ名で検索"
                  className="w-full text-sm border border-gray-300 rounded px-2 py-1"
                />
                <div className="flex gap-1 flex-wrap text-xs">
                  {FIRST3_LIST_FILTERS.map((f) => {
                    const active = capcutFilter === f.capcut && scriptFilter === f.script;
                    const count = f.script !== 'all' ? scriptCounts[f.script] : capcutCounts[f.capcut];
                    return (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => {
                          setCapcutFilter(f.capcut);
                          setScriptFilter(f.script);
                        }}
                        className={`px-2 py-0.5 rounded-full border ${active ? 'border-violet-500 bg-violet-50 text-violet-700' : 'border-gray-200 text-gray-600'}`}
                      >
                        {f.label} {count}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-gray-400">{capcutList.length}人を表示</p>
                {capcutList.length === 0 ? (
                  <p className="text-sm text-gray-500 px-1">該当する人物はいません。</p>
                ) : (
                  <ul className="max-h-[50vh] md:max-h-[calc(100vh-14rem)] overflow-y-auto space-y-1 pr-1">
                    {capcutList.map((e) => {
                      const sv = e.scriptStatus ? SCRIPT_STATUS_VIEW[e.scriptStatus] : null;
                      const cv = CAPCUT_STATUS_VIEW[e.status];
                      const p = personByName.get(e.personName);
                      const picked = e.personSlug === capcutPick;
                      return (
                        <li key={`${e.personSlug}-${e.templateId}`}>
                          <button
                            type="button"
                            aria-current={picked ? 'true' : undefined}
                            onClick={() => pickCapcut(e.personSlug)}
                            className={`w-full text-left rounded border px-2 py-1 ${picked ? 'border-violet-500 bg-violet-50' : 'border-transparent hover:bg-gray-50'}`}
                          >
                            <span className="block text-sm font-bold text-slate-800 truncate">
                              {e.personName}
                              {nextCapcut === e && <span className="ml-1 text-[10px] font-bold text-violet-700">次に作成</span>}
                            </span>
                            {(p?.currentGroupName || p?.group) && <span className="block text-[10px] text-gray-400 truncate">{p.currentGroupName || p.group}</span>}
                            <span className="block text-[11px] text-gray-600">
                              {sv && <>{sv.icon} {sv.label}　</>}
                              {cv.icon} {cv.label}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <div ref={capcutDetailRef} className="md:sticky md:top-20 md:max-h-[calc(100vh-6rem)] md:overflow-y-auto space-y-2 scroll-mt-20">
                {pickedCapcut ? (
                  <>
                    <CapcutCard
                      entry={pickedCapcut}
                      templateName={template.name}
                      groupName={personByName.get(pickedCapcut.personName)?.currentGroupName || personByName.get(pickedCapcut.personName)?.group}
                      isNext={nextCapcut === pickedCapcut}
                      onReselect={pickedCapcut.scriptStatus ? () => void requestScripts('reselect', [pickedCapcut.personName]) : undefined}
                      onReplace={pickedCapcut.scriptStatus ? (slot, workId) => requestReplace(pickedCapcut, slot, workId) : undefined}
                      onExclude={(slot, kind) => requestExclusion(pickedCapcut, { action: kind === 'vod_check' ? 'vodcheck_one' : 'exclude_one', slot })}
                      onUnexclude={(workId, title) => requestExclusion(pickedCapcut, { action: 'unexclude', workId, title })}
                      onVideoTitle={(slot, workId, v) => requestVideoTitle(pickedCapcut, slot, workId, v)}
                      busy={scriptRequestBusy}
                    />
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        disabled={!prevCapcut}
                        onClick={() => prevCapcut && pickCapcut(prevCapcut.personSlug)}
                        className="px-3 py-1 rounded border border-gray-300 text-gray-600 disabled:opacity-50"
                      >
                        ← 前の人物
                      </button>
                      {nextTarget ? (
                        <button
                          type="button"
                          onClick={() => pickCapcut(nextTarget.personSlug)}
                          className="px-3 py-1 rounded border border-violet-500 text-violet-700 font-bold"
                        >
                          次の音声なし人物（{nextTarget.personName}）→
                        </button>
                      ) : (
                        <span className="text-gray-500">次の対象はいません（一覧のこの人物より後に、台本完成で音声なしの人物はいません）</span>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-gray-500">一覧から人物を選んでください。</p>
                )}
              </div>
            </div>
          ) : visibleCapcut.length === 0 ? (
            <p className="text-sm text-gray-500">該当する人物はいません。</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {visibleCapcut.map((e) => (
                <CapcutCard
                  key={`${e.personSlug}-${e.templateId}`}
                  entry={e}
                  templateName={template.name}
                  isNext={nextCapcut === e}
                  onReselect={e.scriptStatus ? () => void requestScripts('reselect', [e.personName]) : undefined}
                  onReplace={e.scriptStatus ? (slot, workId) => requestReplace(e, slot, workId) : undefined}
                  onExclude={(slot, kind) => requestExclusion(e, { action: kind === 'vod_check' ? 'vodcheck_one' : 'exclude_one', slot })}
                  onUnexclude={(workId, title) => requestExclusion(e, { action: 'unexclude', workId, title })}
                  onVideoTitle={(slot, workId, v) => requestVideoTitle(e, slot, workId, v)}
                  busy={scriptRequestBusy}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* 生成履歴 */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h2 className="text-sm font-bold text-slate-700 mb-3">生成履歴</h2>
        {jobs.length === 0 ? (
          <p className="text-sm text-gray-500">まだジョブはありません。</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {jobs.map((job) => {
              const view = STATUS_VIEW[job.status];
              const open = openJobId === job.id;
              // CapCut 音声の警告（読み上げの速さ）で止まったジョブ: 確認すれば同じ内容のまま続けられる
              const paceWarning = job.status === 'failed' ? parseCapcutPaceWarning(job.errorMessage) : null;
              return (
                <div key={job.id} className="py-3">
                  <div className="flex items-center gap-3 flex-wrap text-sm">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${view.cls}`}>{view.label}</span>
                    {paceWarning && <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">⚠ 警告の確認待ち</span>}
                    <span className="font-bold text-slate-800">
                      {job.templateInput?.personSlugs?.length
                        ? job.templateInput.personSlugs.map((s) => nameBySlug.get(s) ?? s).join('・')
                        : job.personName}
                    </span>
                    {(job.templateInput?.target ?? job.templateInput?.targetType) && (
                      <span className={`text-xs px-1.5 py-0.5 rounded ${(job.templateInput?.target ?? job.templateInput?.targetType) === 'group' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800'}`}>
                        {(job.templateInput?.target ?? job.templateInput?.targetType) === 'group' ? 'グループ' : '人物'}
                      </span>
                    )}
                    <span className="text-gray-600">{templateName(job.templateId)}</span>
                    {job.templateInput?.capturePreview ? (
                      <span className="text-xs px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">スクリーンショット取得（動画なし）</span>
                    ) : (
                      <span className="text-xs text-gray-500">{NARRATION_LABELS[job.narrationMode] ?? job.narrationMode}</span>
                    )}
                    {job.status === 'processing' && (
                      <span className="text-xs text-violet-700">
                        {job.progressStep && job.progressTotal ? `STEP ${job.progressStep}/${job.progressTotal} ` : ''}
                        {job.progressLabel ?? ''}
                      </span>
                    )}
                    <span className="text-xs text-gray-400 ml-auto">{formatJst(job.createdAt)}</span>
                    {job.status === 'queued' && (
                      <button type="button" onClick={() => void jobAction(job.id, 'cancel')} className="text-xs text-gray-500 hover:text-red-600">
                        キャンセル
                      </button>
                    )}
                    {(job.status === 'completed' || job.status === 'failed') && (
                      <button type="button" onClick={() => setOpenJobId(open ? null : job.id)} className="text-xs text-violet-600 hover:underline">
                        {open ? '閉じる' : '詳細'}
                      </button>
                    )}
                  </div>
                  {open && job.status === 'completed' && job.templateInput?.capturePreview && (
                    <div className="mt-3">
                      {capturePreviewOf(job.result) ? <CaptureShots preview={capturePreviewOf(job.result)!} /> : <p className="text-xs text-gray-500">撮影結果がありません。</p>}
                    </div>
                  )}
                  {open && job.status === 'completed' && !job.templateInput?.capturePreview && (
                    <CompletedDetail
                      job={job}
                      captionPerson={{ name: job.personName, groupName: captionGroupName(personByName.get(job.personName)), kind: isMediaGroupTemplateId(job.templateId) ? 'group' : 'person' }}
                      onRetry={() => void jobAction(job.id, 'retry')}
                      reelSchedule={reelSchedules[job.id] ?? null}
                      reelAutopublishEnabled={reelAutopublishEnabled}
                      onReelChanged={() => void load()}
                      allJobs={jobs}
                      capcutAuto={{
                        inboxDir: worker?.capcutStore?.inboxPath ?? (worker?.capcutStore?.inboxDir ? `oshi-video-maker/${worker.capcutStore.inboxDir}` : null),
                        events: (worker?.capcutStore?.jobAudioEvents ?? []).filter((e) => (e.sourceJobId ? e.sourceJobId === job.id : e.jobKey === job.id.slice(0, 8))),
                        workerOnline: !!worker?.online,
                      }}
                    />
                  )}
                  {open && job.status === 'failed' && (paceWarning ? (
                    <CapcutPaceWarningPanel
                      job={job}
                      warning={paceWarning}
                      onContinue={() => {
                        if (!confirm(`警告（${paceWarning.items.map((x) => `${x.id} 速さの比 ${x.ratio.toFixed(2)}`).join('・')}）を確認しました。\n同じ台本・音声・商品・撮影画面のまま生成を続けますか？`)) return;
                        void jobAction(job.id, 'continue-warning');
                      }}
                      onRetry={() => void jobAction(job.id, 'retry')}
                    />
                  ) : (
                    <div className="mt-3 text-sm bg-red-50 rounded-lg p-3 space-y-2">
                      <div>
                        <span className="font-bold text-red-700">失敗STEP：</span>
                        {job.errorStep ?? '(不明)'}
                      </div>
                      <div className="text-red-700 whitespace-pre-wrap break-words">{job.errorMessage}</div>
                      {alignDiagnosticsOfResult(job.result) && <AlignDiagnosticsPanel diagnostics={alignDiagnosticsOfResult(job.result)!} />}
                      <button type="button" onClick={() => void jobAction(job.id, 'retry')} className="px-3 py-1 rounded bg-violet-600 text-white text-xs font-bold">
                        再生成
                      </button>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/** CapCut 音声の警告（読み上げの速さだけの不一致）で止まったジョブ: 警告の内容・パート・速さの比と「警告を確認して生成を続ける」 */
function CapcutPaceWarningPanel({ job, warning, onContinue, onRetry }: { job: VideoJob; warning: CapcutPaceWarning; onContinue: () => void; onRetry: () => void }) {
  return (
    <div className="mt-3 text-sm bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2">
      <div>
        <span className="font-bold text-amber-800">警告で停止：</span>
        {job.errorStep ?? '(不明)'}
      </div>
      <table className="text-xs">
        <thead>
          <tr className="text-amber-800">
            <th className="text-left pr-4 font-bold">対象パート</th>
            <th className="text-left font-bold">速さの比（他の文の中央値=1・0.72未満で警告）</th>
          </tr>
        </thead>
        <tbody>
          {warning.items.map((x) => (
            <tr key={x.id}>
              <td className="pr-4 font-mono">{x.id}</td>
              <td className="font-mono">{x.ratio.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="text-amber-900 whitespace-pre-wrap break-words text-xs">{warning.text}</div>
      <p className="text-xs text-gray-600">
        読み上げの時間・速さの差だけによる警告です（英語の作品名・数字・記号の読み、間の取り方でも起こります）。
        CapCut の音声がこのパートの台本どおりか聞いて確認してください。続けると、このジョブの台本・音声・商品・撮影画面のまま生成します（台本の作り直し・商品の再取得はしません）。
        音声ファイルの不足・破損・パートの欠落などのエラーは、続けても通常どおり止まります。
      </p>
      <div className="flex gap-2 flex-wrap">
        <button type="button" onClick={onContinue} className="px-3 py-1 rounded bg-amber-600 text-white text-xs font-bold">
          警告を確認して生成を続ける
        </button>
        <button type="button" onClick={onRetry} className="px-3 py-1 rounded bg-white border border-violet-300 text-violet-700 text-xs">
          再生成
        </button>
      </div>
    </div>
  );
}

function CapcutCard({
  entry,
  templateName,
  groupName,
  isNext,
  onReselect,
  onReplace,
  onExclude,
  onUnexclude,
  onVideoTitle,
  busy = false,
}: {
  entry: CapcutEntry;
  templateName: string;
  /** まず見る3作の人物詳細だけ: グループ名 */
  groupName?: string;
  isNext: boolean;
  /** まず見る3作: 3作品の再選定を依頼する */
  onReselect?: () => void;
  /** まず見る3作: 1作品だけ変更を依頼する */
  onReplace?: (slot: 1 | 2 | 3, workId: string | null) => Promise<void>;
  /** まず見る3作: その枠の作品を除外（または配信確認待ちに）して自動変更 */
  onExclude?: (slot: 1 | 2 | 3, kind: 'exclude' | 'vod_check') => Promise<void>;
  /** まず見る3作: 除外を解除 */
  onUnexclude?: (workId: string, title: string) => Promise<void>;
  /** まず見る3作: 動画用の表示名（null=解除） */
  onVideoTitle?: (slot: 1 | 2 | 3, workId: string, videoTitle: string | null) => Promise<void>;
  busy?: boolean;
}) {
  const view = CAPCUT_STATUS_VIEW[entry.status];
  const scriptView = entry.scriptStatus ? SCRIPT_STATUS_VIEW[entry.scriptStatus] : null;
  return (
    <div className={`rounded-lg border p-3 space-y-2 text-sm ${isNext ? 'border-violet-500 ring-2 ring-violet-200' : 'border-gray-200'}`}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <span className="font-bold text-slate-800">{entry.personName}</span>
          {groupName && <span className="ml-2 text-xs text-gray-500">{groupName}</span>}
          <span className="ml-2 text-xs text-gray-500">{templateName}</span>
          {isNext && <span className="ml-2 text-xs font-bold text-violet-700">← 次に作成</span>}
        </div>
        <span className={`text-xs rounded px-2 py-0.5 ${view.cls}`}>
          {view.icon} {view.label}
        </span>
      </div>
      {entry.status !== 'ready' && entry.status !== 'missing' && <p className="text-xs text-gray-600">{entry.message}</p>}
      {entry.videoStatus && (
        <p className={`text-xs rounded px-2 py-0.5 inline-block ${VIDEO_STATUS_VIEW[entry.videoStatus].cls}`}>{VIDEO_STATUS_VIEW[entry.videoStatus].label}</p>
      )}
      {entry.reselectNote && (
        <p className={`text-xs rounded px-2 py-1 ${entry.reselectNote.changed ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
          {entry.reselectNote.changed ? '再選定' : '⚠ 再選定'}
          {entry.reselectNote.at ? `（${formatJst(entry.reselectNote.at)}）` : ''}: {entry.reselectNote.message}
        </p>
      )}
      {scriptView && (
        <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
          <span className={`rounded px-2 py-0.5 ${scriptView.cls}`}>
            台本: {scriptView.icon} {scriptView.label}
            {entry.selectedAt ? `（3作品の選定 ${formatJst(entry.selectedAt)}）` : ''}
          </span>
          {onReselect && entry.scriptStatus !== 'pending' && (
            <button type="button" onClick={onReselect} disabled={busy} className="px-2 py-0.5 rounded border border-gray-300 text-gray-600 disabled:opacity-50">
              3作品まとめて再選定
            </button>
          )}
        </div>
      )}
      {onReplace && entry.works && entry.works.length === 3 && (
        <First3WorkSlots
          // 人物を切り替えたら作り直す（前の人物の候補一覧・検索・開いている枠を残さない）
          key={entry.personName}
          personName={entry.personName}
          works={entry.works}
          fixedWorks={!!entry.fixedWorks}
          hasSavedAudio={entry.status !== 'missing'}
          busy={busy}
          onReplace={onReplace}
          excludedWorks={entry.excludedWorks ?? []}
          onExclude={onExclude}
          onUnexclude={onUnexclude}
          onVideoTitle={onVideoTitle}
        />
      )}
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-bold text-gray-600">正式台本（表示・字幕と同じ表記）</span>
          {entry.scriptText && <CopyButton text={entry.scriptText} label="正式台本をコピー" />}
        </div>
        <pre className="whitespace-pre-wrap text-xs bg-gray-50 rounded p-2 text-slate-700">
          {entry.scriptText ?? (entry.scriptError ? `（台本を作成できません: ${entry.scriptError}）` : '（台本を作成できませんでした）')}
        </pre>
      </div>
      {entry.speechScriptText && (
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-bold text-violet-700">音声生成用台本（読み）← CapCutにはこちらを貼る</span>
            {/* 読みが未登録の語が残っている間は、誤読を防ぐためコピーできない(辞書に1件追加すれば解消) */}
            <CopyButton
              text={entry.speechScriptText}
              label="音声用台本をコピー"
              primary
              disabled={!canCopySpeechScript(entry)}
              disabledTitle="読み未登録の語があるためコピーできません"
            />
          </div>
          <pre className="whitespace-pre-wrap text-xs bg-violet-50 rounded p-2 text-slate-700">{entry.speechScriptText}</pre>
          {entry.unresolvedReadings && entry.unresolvedReadings.length > 0 && (
            <div className="text-xs text-amber-800 bg-amber-50 rounded p-2 mt-1">
              <p className="font-bold">⚠ 読み未登録（読み辞書に登録するまで「音声用台本をコピー」は使えません）</p>
              <ul className="list-disc ml-5">
                {entry.unresolvedReadings.map((u) => (
                  <li key={`${u.kind}:${u.text}`}>
                    ⚠ 読み未登録：{u.text}
                    <span className="text-amber-600">
                      （{u.kind === 'person' ? '人物名' : u.kind === 'work' ? '作品名' : u.kind === 'service' ? '配信サービス名' : 'その他'}）
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        <code className="text-xs bg-gray-50 rounded px-2 py-0.5 break-all">{entry.fileBaseName}</code>
        <CopyButton text={entry.fileBaseName} label="ファイル名をコピー" />
      </div>
      <p className="text-xs text-gray-500">
        更新 {formatJst(entry.updatedAt)}
        {entry.status === 'ready' && entry.duration != null && <>／長さ {entry.duration.toFixed(1)}秒</>}
      </p>
    </div>
  );
}

export function CompletedDetail({
  job,
  captionPerson,
  onRetry,
  reelSchedule,
  reelAutopublishEnabled,
  onReelChanged,
  allJobs = [],
  capcutAuto,
}: {
  job: VideoJob;
  /** フォロー獲得リール: CapCut 音声の自動取り込み（Worker の受信フォルダ・このジョブの出来事） */
  capcutAuto?: { inboxDir: string | null; events: CapcutAutoEvent[]; workerOnline: boolean };
  /** 推し活で損してるかも？: この動画から作った音声付きのジョブを探すため（生成履歴の全件） */
  allJobs?: VideoJob[];
  /** Instagram投稿文に差し込む人物（ジョブの人物名と、人物データのグループ名） */
  captionPerson: CaptionPerson;
  onRetry: () => void;
  reelSchedule: ReelSchedule | null;
  reelAutopublishEnabled: boolean;
  onReelChanged: () => void;
}) {
  // TikTok タブだけ TikTok 用投稿文（プロフィールのリンク前提の文言を使わない）。他のタブは Worker が作った文章のまま。
  // ただし管理画面の Instagram 投稿文を優先するテンプレート（OSHI_GROUP_09）は、投稿文・Instagram タブを新しい文面にする（resolveJobPostTexts）
  const postTexts = useMemo(
    () => resolveJobPostTexts(job.templateId, job.postTexts, captionPerson),
    [job.templateId, job.postTexts, captionPerson.name, captionPerson.groupName, captionPerson.kind], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // 最初に表示するタブは、投稿文がある最初のタブ（投稿文 → Instagram → TikTok → Threads → X の順）
  const [tab, setTab] = useState(() => POST_TEXT_TABS.find((t) => postTexts[t.key])?.key ?? 'default');
  // 投稿前に手で直せる（この画面の中だけ。保存はしない）。コピーは編集後の文章
  const [edits, setEdits] = useState<Record<string, string>>({});
  const text = edits[tab] ?? postTexts[tab] ?? '';
  const result = job.result ?? {};
  const igReel = result.instagramReelVideo as { url?: unknown; qaStatus?: unknown; durationSec?: unknown } | undefined;
  const igReelUrl = igReel?.qaStatus === 'PASS' && typeof igReel.url === 'string' ? igReel.url : null;
  return (
    <>
    <div className="mt-3 grid gap-4 md:grid-cols-[240px_1fr]">
      <div>
        {job.videoUrl && <video src={job.videoUrl} controls playsInline className="w-full rounded-lg bg-black aspect-[9/16]" />}
        <div className="flex gap-3 mt-2 text-xs">
          {job.videoUrl && (
            <a href={`${job.videoUrl}?download=1`} className="text-violet-600 hover:underline">
              ⬇ ダウンロード
            </a>
          )}
          <button type="button" onClick={onRetry} className="text-gray-500 hover:text-violet-600">
            再生成
          </button>
        </div>
      </div>
      <div className="space-y-3 text-sm">
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          <span className="text-gray-500">QA</span>
          <span className={job.qaStatus === 'PASS' ? 'text-emerald-700 font-bold' : 'text-red-600 font-bold'}>
            {job.qaStatus ?? '-'}
            {job.qaWarnings && job.qaWarnings.length > 0 ? `（警告${job.qaWarnings.length}件）` : ''}
          </span>
          <span className="text-gray-500">動画尺</span>
          <span>{job.durationSec != null ? `${job.durationSec.toFixed(1)}秒` : '-'}</span>
          <span className="text-gray-500">サイズ</span>
          <span>{job.videoSizeBytes != null ? `${(job.videoSizeBytes / 1024 / 1024).toFixed(1)}MB` : '-'}</span>
          <span className="text-gray-500">作品数 / 代表作品</span>
          <span>
            {String(result.workCount ?? '-')} / {String(result.representativeWorkTitle ?? '-')}
          </span>
          <span className="text-gray-500">配信サービス</span>
          <span>{Array.isArray(result.vodServicesUsed) ? (result.vodServicesUsed as string[]).join(' / ') : '-'}</span>
        </div>
        {job.qaWarnings && job.qaWarnings.length > 0 && (
          <ul className="text-xs text-amber-700 bg-amber-50 rounded p-2 list-disc pl-5">
            {job.qaWarnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
        <div>
          <div className="flex gap-2 mb-1">
            {POST_TEXT_TABS.filter((t) => postTexts[t.key]).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`text-xs px-2 py-0.5 rounded ${tab === t.key ? 'bg-violet-600 text-white' : 'bg-gray-100 text-gray-600'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <textarea
            value={text}
            onChange={(e) => setEdits((prev) => ({ ...prev, [tab]: e.target.value }))}
            className="w-full h-32 text-xs border border-gray-200 rounded p-2"
            aria-label="投稿文（編集してからコピーできます）"
          />
          {tab === 'tiktok' && (
            <p className={`text-[11px] ${hasLinkWording(text) ? 'text-red-600' : 'text-gray-500'}`}>
              {hasLinkWording(text)
                ? '⚠ TikTok はプロフィールにリンクを置けないため、「プロフィールのリンクから」・URL などの文言は使わないでください。'
                : `TikTok 用: プロフィールのリンク前提の文言を使わず、「${TIKTOK_CAPTION_CTA}」で案内しています。`}
            </p>
          )}
          <div className="flex gap-3">
            <button type="button" onClick={() => void navigator.clipboard.writeText(text)} className="text-xs text-violet-600 hover:underline">
              コピー
            </button>
            {edits[tab] !== undefined && edits[tab] !== (postTexts[tab] ?? '') && (
              <button
                type="button"
                onClick={() => setEdits((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => k !== tab)))}
                className="text-xs text-gray-500 hover:text-violet-600"
              >
                元に戻す
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
    <SnsOutputsSection job={job} />
    {job.templateInput?.workIds && <OshiCardJobOutputs job={job} />}
    {job.templateInput?.target && <SonkamoJobOutputs job={job} />}
    {job.templateInput?.target && job.narrationMode === 'none' && (
      <SonkamoCapcutAudio
        job={job}
        voicedJobs={allJobs.filter((j) => j.templateInput?.audio?.sourceJobId === job.id)}
        onCreated={onReelChanged}
      />
    )}
    {job.templateInput?.targetType && <FollowJobOutputs job={job} />}
    {job.templateInput?.templateCategory === MEDIA_TEMPLATE_CATEGORY && <MediaJobOutputs job={job} />}
    {job.templateInput?.templateCategory === MEDIA_TEMPLATE_CATEGORY && job.narrationMode === 'none' && job.status === 'completed' && isMediaTemplateId(job.templateId) && (
      <>
        <FollowCapcutAutoStatus
          job={job}
          voicedJobs={allJobs.filter((j) => j.templateInput?.audio?.sourceJobId === job.id)}
          events={capcutAuto?.events ?? []}
          inboxDir={capcutAuto?.inboxDir ?? null}
          workerOnline={capcutAuto?.workerOnline ?? false}
        />
        {/* 予備: 自動取り込みが使えないときの手動の取り込み（グループ名・撮影データは元のジョブから付け直す） */}
        <details className="mt-2 text-xs" open>
          <summary className="cursor-pointer text-gray-600">WAV・SRT を取り込んで音声付き動画を作る</summary>
          <SonkamoCapcutAudio
            job={job}
            voicedJobs={allJobs.filter((j) => j.templateInput?.audio?.sourceJobId === job.id)}
            onCreated={onReelChanged}
            endingNote="最後の読み上げの約1秒後にサイト名を残して終わります。30秒まで"
            buildTemplateInput={(audio) => ({ version: 1, templateCategory: MEDIA_TEMPLATE_CATEGORY, groupName: null, audio })}
          />
        </details>
      </>
    )}
    {job.templateInput?.templateCategory === SITE_TEMPLATE_CATEGORY && <SiteJobOutputs job={job} />}
    {job.templateInput?.templateCategory === SITE_TEMPLATE_CATEGORY && job.narrationMode === 'none' && job.status === 'completed' && isSiteTemplateId(job.templateId) && (
      <>
        <FollowCapcutAutoStatus
          job={job}
          voicedJobs={allJobs.filter((j) => j.templateInput?.audio?.sourceJobId === job.id)}
          events={capcutAuto?.events ?? []}
          inboxDir={capcutAuto?.inboxDir ?? null}
          workerOnline={capcutAuto?.workerOnline ?? false}
        />
        {/* 予備: 自動取り込みが使えないときの手動の取り込み（対象・区間・台本は元のジョブから付け直す） */}
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer text-gray-600">手動で WAV・SRT を取り込む（予備）</summary>
          <SonkamoCapcutAudio
            job={job}
            voicedJobs={allJobs.filter((j) => j.templateInput?.audio?.sourceJobId === job.id)}
            onCreated={onReelChanged}
            endingNote={`最後の読み上げの約1秒後に終わります。${siteMaxSecondsFor(job.templateId)}秒まで`}
            buildTemplateInput={(audio) => ({ version: 1, templateCategory: SITE_TEMPLATE_CATEGORY, siteSelection: { kind: 'person', name: job.personName }, cta: { key: defaultSiteCtaKey(job.templateId) }, lines: [], audio })}
          />
        </details>
      </>
    )}
    {job.templateInput?.templateCategory === REGISTERED_TEMPLATE_CATEGORY && <RegisteredJobOutputs job={job} />}
    {job.templateInput?.templateCategory === REGISTERED_TEMPLATE_CATEGORY && job.narrationMode === 'none' && job.status === 'completed' && isRegisteredTemplateId(job.templateId) && REGISTERED_TEMPLATE_SPECS[job.templateId].kind === 'reel' && (
      <>
        <FollowCapcutAutoStatus
          job={job}
          voicedJobs={allJobs.filter((j) => j.templateInput?.audio?.sourceJobId === job.id)}
          events={capcutAuto?.events ?? []}
          inboxDir={capcutAuto?.inboxDir ?? null}
          workerOnline={capcutAuto?.workerOnline ?? false}
        />
        {/* 予備: 自動取り込みが使えないときの手動の取り込み（区間・台本は元のジョブから付け直す） */}
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer text-gray-600">手動で WAV・SRT を取り込む（予備）</summary>
          <SonkamoCapcutAudio
            job={job}
            voicedJobs={allJobs.filter((j) => j.templateInput?.audio?.sourceJobId === job.id)}
            onCreated={onReelChanged}
            endingNote="最後の読み上げの約1秒後に終わります（15秒に満たない場合は締めを長めに表示して15秒）。21秒まで"
            buildTemplateInput={(audio) => ({ version: 1, templateCategory: REGISTERED_TEMPLATE_CATEGORY, selection: { order: null, excluded: [] }, lines: [], audio })}
          />
        </details>
      </>
    )}
    {job.templateInput?.targetType && job.narrationMode === 'none' && job.status === 'completed' && (
      <>
        <FollowCapcutAutoStatus
          job={job}
          voicedJobs={allJobs.filter((j) => j.templateInput?.audio?.sourceJobId === job.id)}
          events={capcutAuto?.events ?? []}
          inboxDir={capcutAuto?.inboxDir ?? null}
          workerOnline={capcutAuto?.workerOnline ?? false}
        />
        {/* 予備: 自動取り込みが使えないとき（Worker の受信フォルダに書き出せない等）の手動の取り込み */}
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer text-gray-600">手動で WAV・SRT を取り込む（予備）</summary>
          <SonkamoCapcutAudio
            job={job}
            voicedJobs={allJobs.filter((j) => j.templateInput?.audio?.sourceJobId === job.id)}
            onCreated={onReelChanged}
            endingNote="最後の読み上げの約1秒後に終わります（15秒に満たない場合は締めを長めに表示して15秒）。21秒まで"
            buildTemplateInput={(audio) => ({ version: 1, targetType: job.templateInput?.targetType ?? 'person', selectedWorkIds: [], facts: [], periodStart: null, pickWorkId: null, lines: null, audio })}
          />
        </details>
      </>
    )}
    <InstagramCaptionSection templateId={job.templateId} person={captionPerson} />
    {igReelUrl && (
      <InstagramReelSection
        job={job}
        videoUrl={igReelUrl}
        initialCaption={postTexts.instagram ?? ''}
        schedule={reelSchedule}
        autopublishEnabled={reelAutopublishEnabled}
        onChanged={onReelChanged}
      />
    )}
    </>
  );
}

/** 推し布教カード紹介: 選んだ作品・デザイン、ナレーション台本のコピー、CapCut取り込み用SRTのダウンロード */
function OshiCardJobOutputs({ job }: { job: VideoJob }) {
  const card = (job.result?.oshiCard ?? null) as { workTitles?: string[]; variant?: string; cardUrl?: string } | null;
  const srt = typeof job.result?.narrationSrt === 'string' ? job.result.narrationSrt : null;
  const [copied, setCopied] = useState(false);
  const variant = card?.variant ?? job.templateInput?.variant;
  const downloadSrt = () => {
    if (!srt) return;
    const url = URL.createObjectURL(new Blob([srt], { type: 'application/x-subrip;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `oshi-card-intro_${job.personName}.srt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="mt-3 border-t border-gray-100 pt-3 space-y-2 text-xs">
      <div className="grid grid-cols-[110px_1fr] gap-x-4 gap-y-1">
        <span className="text-gray-500">おすすめ作品</span>
        <span>{card?.workTitles?.length ? card.workTitles.map((t, i) => `${i + 1}. ${t}`).join(' / ') : `${job.templateInput?.workIds?.length ?? 0}件`}</span>
        <span className="text-gray-500">デザイン</span>
        <span>{variant === 'cute' ? 'デコ' : 'ノーマル'}</span>
        {card?.cardUrl && (
          <>
            <span className="text-gray-500">共有URL</span>
            <a href={card.cardUrl} target="_blank" rel="noopener noreferrer" className="text-violet-600 hover:underline break-all">
              {card.cardUrl}
            </a>
          </>
        )}
      </div>
      {job.narrationScript && (
        <div>
          <p className="text-gray-500 mb-1">ナレーション台本</p>
          <pre className="whitespace-pre-wrap bg-gray-50 rounded p-2 text-slate-700">{job.narrationScript}</pre>
        </div>
      )}
      <div className="flex gap-3">
        {job.narrationScript && (
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(job.narrationScript ?? '').then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              });
            }}
            className="text-violet-600 hover:underline"
          >
            {copied ? 'コピーしました' : '台本をコピー'}
          </button>
        )}
        {srt && (
          <button type="button" onClick={downloadSrt} className="text-violet-600 hover:underline">
            ⬇ SRTをダウンロード
          </button>
        )}
      </div>
    </div>
  );
}

/** 推しサーチ総合紹介動画（10種類）として一覧の別セクションに並べるテンプレート（このコードが知っている入力の種類・ID のときだけ） */
function isSaleListTemplate(t: WorkerTemplate): boolean {
  return t.templateInputKind === OSHI_SITE_INPUT_KIND && isSaleSiteTemplateId(t.templateId);
}

function isSuperSaleListTemplate(t: WorkerTemplate): boolean {
  return t.templateInputKind === OSHI_SITE_INPUT_KIND && isSuperSaleTemplateId(t.templateId);
}

function isMediaListTemplate(t: WorkerTemplate): boolean {
  return t.templateInputKind === OSHI_MEDIA_INPUT_KIND && isMediaTemplateId(t.templateId);
}

/** 推しサーチ総合紹介動画: タイトル・対象・開いたページ・不足素材、読み台本・台本・SRT（MP4 は上の共通のダウンロード） */
function MediaJobOutputs({ job }: { job: VideoJob }) {
  const input = job.templateInput;
  const info = (job.result?.media ?? null) as { title?: string; cta?: string; pageUrls?: string[]; missingMaterials?: unknown[]; unresolvedReadings?: string[] } | null;
  const capcut = (job.result?.capcut ?? null) as { warnings?: string[] } | null;
  const srt = typeof job.result?.narrationSrt === 'string' ? job.result.narrationSrt : null;
  const kana = typeof job.result?.narrationKana === 'string' ? job.result.narrationKana : null;
  const missing = Array.isArray(info?.missingMaterials) ? info!.missingMaterials.length : 0;
  const download = (text: string, name: string, type: string) => {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="mt-3 border-t border-gray-100 pt-3 space-y-2 text-xs">
      <div className="grid grid-cols-[130px_1fr] gap-x-4 gap-y-1">
        <span className="text-gray-500">動画タイトル</span>
        <span className="flex items-center gap-2">
          <span className="font-bold text-slate-800">{info?.title ?? '-'}</span>
          {info?.title && <CopyButton text={info.title} label="コピー" />}
        </span>
        <span className="text-gray-500">対象</span>
        <span>{input?.groupName ? `グループ版: ${input.groupName}` : '一般向け'}</span>
        <span className="text-gray-500">形式</span>
        <span>{job.narrationMode === 'capcut' ? `リール・CapCut ナレーション（元の音声なし動画のジョブ ${input?.audio?.sourceJobId?.slice(0, 8) ?? '-'}）` : 'リール（音声なし）'}</span>
        {info?.cta && (
          <>
            <span className="text-gray-500">締めの言葉（CTA）</span>
            <span>{info.cta}</span>
          </>
        )}
        {info?.pageUrls && info.pageUrls.length > 0 && (
          <>
            <span className="text-gray-500">撮影したページ</span>
            <span className="break-all">{info.pageUrls.map((u) => decodeURI(u)).join(' → ')}</span>
          </>
        )}
      </div>
      {missing > 0 && <p className="text-amber-700 bg-amber-50 rounded p-2">⚠ 撮影できなかった画面が{missing}件あります（動画では「イメージ表示」と明記した代替表示です）。</p>}
      {info?.unresolvedReadings && info.unresolvedReadings.length > 0 && <p className="text-amber-700 bg-amber-50 rounded p-2">⚠ 読み未登録: {info.unresolvedReadings.join('・')}（読み台本を確認してください）</p>}
      {kana && (
        <div>
          <p className="text-violet-700 font-bold mb-1">音声生成用台本（ひらがな）← CapCutにはこちらを貼る</p>
          <pre className="whitespace-pre-wrap bg-violet-50 rounded p-2 text-slate-700">{kana}</pre>
        </div>
      )}
      <div className="flex gap-3 flex-wrap">
        {job.narrationScript && <CopyButton text={job.narrationScript} label="台本をコピー" />}
        {kana && <CopyButton text={kana} label="読み台本をコピー" primary />}
        {srt && (
          <button type="button" onClick={() => download(srt, `${job.templateId}.srt`, 'application/x-subrip;charset=utf-8')} className="text-violet-600 hover:underline">
            ⬇ SRTをダウンロード
          </button>
        )}
      </div>
      {capcut?.warnings && capcut.warnings.length > 0 && <p className="text-amber-700 bg-amber-50 rounded p-2">⚠ {capcut.warnings.join(' / ')}</p>}
    </div>
  );
}

/** サイト誘導リール: タイトル・投稿文案・推奨リンク（UTM付き）・締めの言葉・開いたページ、台本・SRT */
function SiteJobOutputs({ job }: { job: VideoJob }) {
  const input = job.templateInput;
  const info = (job.result?.site ?? null) as { pageUrls?: string[]; capturedAt?: string; facts?: Record<string, unknown> } | null;
  const capcut = (job.result?.capcut ?? null) as { warnings?: string[] } | null;
  const srt = typeof job.result?.narrationSrt === 'string' ? job.result.narrationSrt : null;
  const kana = typeof job.result?.narrationKana === 'string' ? job.result.narrationKana : null;
  const caption = job.postTexts?.default ?? null;
  const links = input?.links;
  const download = (text: string, name: string, type: string) => {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="mt-3 border-t border-gray-100 pt-3 space-y-2 text-xs">
      <div className="grid grid-cols-[130px_1fr] gap-x-4 gap-y-1">
        <span className="text-gray-500">動画タイトル</span>
        <span className="flex items-center gap-2">
          <span className="font-bold text-slate-800">{input?.title ?? '-'}</span>
          {input?.title && <CopyButton text={input.title} label="コピー" />}
        </span>
        <span className="text-gray-500">形式</span>
        <span>{job.narrationMode === 'capcut' ? `リール・CapCut ナレーション（元の音声なし動画のジョブ ${input?.audio?.sourceJobId?.slice(0, 8) ?? '-'}）` : 'リール（音声なし）'}</span>
        <span className="text-gray-500">締めの言葉（CTA）</span>
        <span>{input?.cta?.text ?? (input?.cta?.key === 'try' ? SITE_CTA_OPTIONS.try.text : SITE_CTA_OPTIONS.profile.text)}</span>
        {links && (
          <>
            <span className="text-gray-500">推奨リンク先URL</span>
            <span className="flex items-center gap-2 flex-wrap">
              <code className="bg-gray-50 border border-gray-200 rounded px-1.5 break-all">{decodeURI(links.pageUrl)}</code>
              <CopyButton text={links.pageUrl} label="URLをコピー" />
            </span>
            <span className="text-gray-500">UTM付きリンク</span>
            <span className="flex items-center gap-2 flex-wrap">
              <code className="bg-gray-50 border border-gray-200 rounded px-1.5 break-all">{decodeURI(links.utmUrl)}</code>
              <CopyButton text={links.utmUrl} label="コピー" primary />
            </span>
            <span className="text-gray-500">プロフィールのリンク用</span>
            <span className="flex items-center gap-2 flex-wrap">
              <code className="bg-gray-50 border border-gray-200 rounded px-1.5 break-all">{links.profileUrl}</code>
              <CopyButton text={links.profileUrl} label="コピー" />
            </span>
          </>
        )}
        {info?.pageUrls && info.pageUrls.length > 0 && (
          <>
            <span className="text-gray-500">撮影したページ</span>
            <span className="break-all">{info.pageUrls.join(' → ')}</span>
          </>
        )}
      </div>
      {caption && (
        <div>
          <p className="text-gray-500 mb-1">Instagram 投稿文案</p>
          <pre className="whitespace-pre-wrap bg-gray-50 border border-gray-200 rounded p-2 text-slate-700">{caption}</pre>
          <CopyButton text={caption} label="投稿文をコピー" />
        </div>
      )}
      {kana && (
        <div>
          <p className="text-violet-700 font-bold mb-1">音声生成用台本（ひらがな）← CapCutにはこちらを貼る</p>
          <pre className="whitespace-pre-wrap bg-violet-50 rounded p-2 text-slate-700">{kana}</pre>
        </div>
      )}
      <div className="flex gap-3 flex-wrap">
        {job.narrationScript && <CopyButton text={job.narrationScript} label="台本をコピー" />}
        {kana && <CopyButton text={kana} label="音声用台本をコピー" primary />}
        {srt && (
          <button type="button" onClick={() => download(srt, `${job.templateId}.srt`, 'application/x-subrip;charset=utf-8')} className="text-violet-600 hover:underline">
            ⬇ SRTをダウンロード
          </button>
        )}
      </div>
      {capcut?.warnings && capcut.warnings.length > 0 && <p className="text-amber-700 bg-amber-50 rounded p-2">⚠ {capcut.warnings.join(' / ')}</p>}
    </div>
  );
}

/** 登録グループ紹介: タイトル・件数・一覧に出したグループ・撮影した実画面、ストーリーズのリンクスタンプの推奨URL、台本・SRT（リール） */
function RegisteredJobOutputs({ job }: { job: VideoJob }) {
  const input = job.templateInput;
  const info = (job.result?.registered ?? null) as { screens?: Array<{ kind: string; pageUrl: string; capturedAt: string; chips: string[] }> } | null;
  const capcut = (job.result?.capcut ?? null) as { audioSeconds?: number; warnings?: string[] } | null;
  const srt = typeof job.result?.narrationSrt === 'string' ? job.result.narrationSrt : null;
  const kana = typeof job.result?.narrationKana === 'string' ? job.result.narrationKana : null;
  const story = isRegisteredTemplateId(job.templateId) && REGISTERED_TEMPLATE_SPECS[job.templateId].kind === 'story';
  const download = (text: string, name: string, type: string) => {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const pages = (input?.segments ?? []).flatMap((s) => s.pages ?? []);
  return (
    <div className="mt-3 border-t border-gray-100 pt-3 space-y-2 text-xs">
      <div className="grid grid-cols-[130px_1fr] gap-x-4 gap-y-1">
        <span className="text-gray-500">動画タイトル</span>
        <span className="flex items-center gap-2">
          <span className="font-bold text-slate-800">{input?.title ?? '-'}</span>
          {input?.title && <CopyButton text={input.title} label="コピー" />}
        </span>
        <span className="text-gray-500">形式</span>
        <span>{story ? 'ストーリーズ（音声なし）' : job.narrationMode === 'capcut' ? `リール・CapCut ナレーション（元の音声なし動画のジョブ ${input?.audio?.sourceJobId?.slice(0, 8) ?? '-'}）` : 'リール（音声なし）'}</span>
        {input?.counts && (
          <>
            <span className="text-gray-500">登録状況（生成時）</span>
            <span>
              人物 {input.counts.persons}人・グループ {input.counts.groups}組
              {input.counts.shown > 0 ? `・この動画の一覧 ${input.counts.shown}組${input.counts.excluded > 0 ? `（除外 ${input.counts.excluded}組）` : ''}` : ''}
            </span>
          </>
        )}
        {story && input?.storyLinkUrl && (
          <>
            <span className="text-gray-500">リンクスタンプ（推奨）</span>
            <span className="flex items-center gap-2 flex-wrap">
              <code className="bg-gray-50 border border-gray-200 rounded px-1.5">{input.storyLinkUrl}</code>
              <CopyButton text={input.storyLinkUrl} label="URLをコピー" primary />
              <span className="text-gray-500">Instagram でストーリーズを投稿するときに手動で付けてください</span>
            </span>
          </>
        )}
        {info?.screens && info.screens.length > 0 && (
          <>
            <span className="text-gray-500">撮影した実画面</span>
            <span>
              {info.screens.map((sc) => `トップページ「グループで探す」（${sc.kind === 'male' ? '男性アイドル' : sc.kind === 'female' ? '女性アイドル' : 'すべて'}・${sc.chips.length}件）`).join('、')}
            </span>
          </>
        )}
      </div>
      {pages.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer text-gray-600">動画に出したグループ（{pages.length}ページ）</summary>
          <ol className="list-decimal ml-5 mt-1 space-y-0.5 text-gray-600">
            {pages.map((p, i) => (
              <li key={i}>
                {p.heading}（{p.count}組{p.parts > 1 ? `・${p.part}/${p.parts}` : ''}）: {p.items.map((it) => it.name).join('・')}
              </li>
            ))}
          </ol>
        </details>
      )}
      {kana && (
        <div>
          <p className="text-violet-700 font-bold mb-1">音声生成用台本（ひらがな）← CapCutにはこちらを貼る</p>
          <pre className="whitespace-pre-wrap bg-violet-50 rounded p-2 text-slate-700">{kana}</pre>
        </div>
      )}
      <div className="flex gap-3 flex-wrap">
        {job.narrationScript && <CopyButton text={job.narrationScript} label="台本をコピー" />}
        {kana && <CopyButton text={kana} label="音声用台本をコピー" primary />}
        {srt && (
          <button type="button" onClick={() => download(srt, `${job.templateId}.srt`, 'application/x-subrip;charset=utf-8')} className="text-violet-600 hover:underline">
            ⬇ SRTをダウンロード
          </button>
        )}
      </div>
      {capcut?.warnings && capcut.warnings.length > 0 && <p className="text-amber-700 bg-amber-50 rounded p-2">⚠ {capcut.warnings.join(' / ')}</p>}
    </div>
  );
}

/** フォロー獲得リール: タイトル・動画に出した事実（シーン）・出典、台本・読み台本のコピー、SRTのダウンロード */
function FollowJobOutputs({ job }: { job: VideoJob }) {
  const input = job.templateInput;
  const capcut = (job.result?.capcut ?? null) as { audioSeconds?: number; method?: string; warnings?: string[] } | null;
  const srt = typeof job.result?.narrationSrt === 'string' ? job.result.narrationSrt : null;
  const kana = typeof job.result?.narrationKana === 'string' ? job.result.narrationKana : null;
  const download = (text: string, name: string, type: string) => {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const base = `${job.templateId}_${job.personName}`;
  return (
    <div className="mt-3 border-t border-gray-100 pt-3 space-y-2 text-xs">
      <div className="grid grid-cols-[110px_1fr] gap-x-4 gap-y-1">
        <span className="text-gray-500">動画タイトル</span>
        <span className="flex items-center gap-2">
          <span className="font-bold text-slate-800">{input?.title ?? '-'}</span>
          {input?.title && <CopyButton text={input.title} label="コピー" />}
        </span>
        <span className="text-gray-500">対象</span>
        <span>
          {job.personName}（{input?.targetType === 'group' ? 'グループ' : '人物'}）
        </span>
        {job.narrationMode === 'capcut' && (
          <>
            <span className="text-gray-500">音声</span>
            <span>
              CapCut ナレーション（元の音声なし動画のジョブ {input?.audio?.sourceJobId?.slice(0, 8) ?? '-'}）
              {capcut?.audioSeconds ? `・音声 ${capcut.audioSeconds.toFixed(1)}秒に合わせてシーンを調整` : ''}
            </span>
          </>
        )}
        {input?.sourceUrls && input.sourceUrls.length > 0 && (
          <>
            <span className="text-gray-500">出典（確認済み）</span>
            <span className="space-y-0.5">
              {input.sourceUrls.map((u) => (
                <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="block text-violet-600 hover:underline break-all">
                  {u}
                </a>
              ))}
              {input.sourceCheckedAt && <span className="text-gray-500">確認日時 {input.sourceCheckedAt.replace('T', ' ')}</span>}
            </span>
          </>
        )}
      </div>
      {input?.scenes && (
        <details className="text-xs">
          <summary className="cursor-pointer text-gray-600">動画に出した内容（シーン {input.scenes.length}）</summary>
          <ol className="list-decimal ml-5 mt-1 space-y-0.5 text-gray-600">
            {input.scenes.map((sc) => (
              <li key={sc.id}>
                {[sc.label, sc.title, ...(sc.lines ?? [])].filter(Boolean).join(' ／ ')}
                {sc.bars ? ` ／ ${sc.bars.map((b) => `${b.label} ${b.count}`).join('・')}` : ''}
                {sc.note ? `（${sc.note}）` : ''}
              </li>
            ))}
          </ol>
        </details>
      )}
      {job.narrationScript && (
        <div>
          <p className="text-gray-500 mb-1">ナレーション台本（字幕）</p>
          <pre className="whitespace-pre-wrap bg-gray-50 rounded p-2 text-slate-700">{job.narrationScript}</pre>
        </div>
      )}
      {kana && (
        <div>
          <p className="text-violet-700 font-bold mb-1">音声生成用台本（読み）← CapCutにはこちらを貼る</p>
          <pre className="whitespace-pre-wrap bg-violet-50 rounded p-2 text-slate-700">{kana}</pre>
        </div>
      )}
      <div className="flex gap-3 flex-wrap">
        {job.narrationScript && <CopyButton text={job.narrationScript} label="台本をコピー" />}
        {kana && <CopyButton text={kana} label="音声用台本をコピー" primary />}
        {srt && (
          <button type="button" onClick={() => download(srt, `${base}.srt`, 'application/x-subrip;charset=utf-8')} className="text-violet-600 hover:underline">
            ⬇ SRTをダウンロード
          </button>
        )}
      </div>
      {capcut?.warnings && capcut.warnings.length > 0 && <p className="text-amber-700 bg-amber-50 rounded p-2">⚠ {capcut.warnings.join(' / ')}</p>}
    </div>
  );
}

/** 推し活で損してるかも？: タイトル・撮影した内容、字幕の台本・音声用の読み台本のコピー、SRTのダウンロード */
function SonkamoJobOutputs({ job }: { job: VideoJob }) {
  const info = (job.result?.sonkamo ?? null) as {
    title?: string;
    target?: string;
    memberName?: string | null;
    memberCount?: number | null;
    worksPerson?: string;
    worksScope?: 'person' | 'groupMembers';
    worksCount?: number | null;
    vodServices?: Array<{ name: string; count: number }>;
    goodsCount?: number | null;
    pageUrl?: string;
    unresolvedReadings?: Array<{ text: string }>;
    overlongLines?: Array<{ id: string; estimate: number; slot: number }>;
  } | null;
  const capcut = (job.result?.capcut ?? null) as { audioSeconds?: number; method?: string; warnings?: string[] } | null;
  const srt = typeof job.result?.narrationSrt === 'string' ? job.result.narrationSrt : null;
  const kana = typeof job.result?.narrationKana === 'string' ? job.result.narrationKana : null;
  const download = (text: string, name: string, type: string) => {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const base = `oshi-sonkamo_${job.personName}`;
  return (
    <div className="mt-3 border-t border-gray-100 pt-3 space-y-2 text-xs">
      <div className="grid grid-cols-[110px_1fr] gap-x-4 gap-y-1">
        <span className="text-gray-500">動画タイトル</span>
        <span className="flex items-center gap-2">
          <span className="font-bold text-slate-800">{info?.title ?? '-'}</span>
          {info?.title && <CopyButton text={info.title} label="コピー" />}
        </span>
        <span className="text-gray-500">対象</span>
        <span>
          {job.personName}（{(info?.target ?? job.templateInput?.target) === 'group' ? 'グループ紹介' : '人物紹介'}）
          {info?.memberCount ? ` ／ メンバー ${info.memberCount}人` : ''}
          {info?.memberName ? ` ／ 紹介したメンバー: ${info.memberName}` : ''}
        </span>
        {job.narrationMode === 'capcut' && (
          <>
            <span className="text-gray-500">音声</span>
            <span>
              CapCut ナレーション（元の音声なし動画のジョブ {job.templateInput?.audio?.sourceJobId?.slice(0, 8) ?? '-'}）
              {capcut?.audioSeconds ? `・音声 ${capcut.audioSeconds.toFixed(1)}秒に合わせてシーンを調整` : ''}
            </span>
          </>
        )}
        <span className="text-gray-500">出演作品</span>
        <span>
          {info?.worksScope === 'groupMembers'
            ? `${job.personName}のメンバーの出演作品（配信中）${info.worksCount ?? '-'}件`
            : info?.worksPerson
              ? `${info.worksPerson} ${info.worksCount ?? '-'}件`
              : '-'}
        </span>
        <span className="text-gray-500">配信サービス</span>
        <span>{info?.vodServices?.length ? info.vodServices.map((s) => `${s.name} ${s.count}件`).join(' / ') : '-'}</span>
        <span className="text-gray-500">関連商品</span>
        <span>{info?.goodsCount != null ? `${info.goodsCount}件` : '-'}</span>
        {info?.pageUrl && (
          <>
            <span className="text-gray-500">撮影したページ</span>
            <a href={info.pageUrl} target="_blank" rel="noopener noreferrer" className="text-violet-600 hover:underline break-all">
              {info.pageUrl}
            </a>
          </>
        )}
      </div>
      {info?.unresolvedReadings && info.unresolvedReadings.length > 0 && (
        <p className="text-amber-700 bg-amber-50 rounded p-2">
          ⚠ 読み未登録: {info.unresolvedReadings.map((u) => u.text).join('・')}（読みを登録してから、原稿を作り直して再生成してください）
        </p>
      )}
      {job.narrationScript && (
        <div>
          <p className="text-gray-500 mb-1">ナレーション台本（字幕）</p>
          <pre className="whitespace-pre-wrap bg-gray-50 rounded p-2 text-slate-700">{job.narrationScript}</pre>
        </div>
      )}
      {kana && (
        <div>
          <p className="text-violet-700 font-bold mb-1">音声生成用台本（読み）← CapCutにはこちらを貼る</p>
          <pre className="whitespace-pre-wrap bg-violet-50 rounded p-2 text-slate-700">{kana}</pre>
        </div>
      )}
      <div className="flex gap-3 flex-wrap">
        {job.narrationScript && <CopyButton text={job.narrationScript} label="台本をコピー" />}
        {kana && <CopyButton text={kana} label="音声用台本をコピー" primary />}
        {srt && (
          <button type="button" onClick={() => download(srt, `${base}.srt`, 'application/x-subrip;charset=utf-8')} className="text-violet-600 hover:underline">
            ⬇ SRTをダウンロード
          </button>
        )}
        {kana && (
          <button type="button" onClick={() => download(kana, `${base}_読み.txt`, 'text/plain;charset=utf-8')} className="text-violet-600 hover:underline">
            ⬇ 読み台本をダウンロード
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Instagram投稿文（テンプレートごとの投稿文に人物名・グループ名を差し込んだもの。src/lib/video-instagram-caption.ts）。
 * 画面の中だけで編集してコピーできる（保存はしない。再読み込みで初期の投稿文に戻る）。投稿文が未設定のテンプレートは出さない
 */
function InstagramCaptionSection({ templateId, person }: { templateId: string; person: CaptionPerson }) {
  const initial = useMemo(() => getInstagramCaption(templateId, person), [templateId, person.name, person.groupName, person.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const [text, setText] = useState(initial ?? '');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(t);
  }, [copied]);
  if (initial === null) return null;
  const problem = validateCaption(text);

  async function copy() {
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // クリップボードAPIが使えない環境（古いブラウザ等）は、選択してコピーする
      const el = areaRef.current;
      if (el) {
        el.focus();
        el.select();
        el.setSelectionRange(0, el.value.length);
      }
      const ok = typeof document.execCommand === 'function' && document.execCommand('copy');
      if (ok) setCopied(true);
      else setCopyError(true);
    }
  }

  return (
    <div className="mt-4 rounded-lg border border-gray-200 p-3 min-w-0">
      <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
        <h3 className="text-sm font-bold text-slate-700">Instagram投稿文</h3>
        <span className={`text-xs ${problem ? 'text-red-600' : 'text-gray-400'}`}>
          {text.length.toLocaleString()} / {INSTAGRAM_CAPTION_MAX_LENGTH.toLocaleString()}文字・ハッシュタグ {countHashtags(text)} / {INSTAGRAM_HASHTAG_MAX_COUNT}
        </span>
      </div>
      <textarea
        ref={areaRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="block w-full max-w-full box-border h-72 text-sm leading-relaxed border border-gray-200 rounded p-2 resize-y"
        aria-label="Instagram投稿文（編集してからコピーできます）"
      />
      {problem && <p className="mt-1 text-xs text-red-600">{problem}</p>}
      <div className="mt-2 flex items-center gap-3 flex-wrap">
        <button
          type="button"
          onClick={() => void copy()}
          aria-live="polite"
          className={`w-full sm:w-auto text-sm px-4 py-2 rounded font-bold border ${
            copied ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-violet-500 bg-violet-600 text-white hover:bg-violet-700'
          }`}
        >
          {copied ? 'コピーしました ✓' : '投稿文をコピー'}
        </button>
        {text !== initial && (
          <button type="button" onClick={() => setText(initial)} className="text-xs text-gray-500 hover:text-violet-600">
            元の投稿文に戻す
          </button>
        )}
        {copyError && <span className="text-xs text-red-600">コピーできませんでした。投稿文を選択してコピーしてください。</span>}
      </div>
    </div>
  );
}

/** 未投稿のうちキャンセルできる状態（既存のInstagram予約のキャンセルと同じ条件） */
const REEL_CANCELLABLE = new Set(['draft', 'scheduled', 'failed', 'needs_review']);

/**
 * Instagramリールの予約（Phase R2）。ig-reel.mp4（Instagram仕様QA PASS）をプレビューし、投稿文（post_texts.instagram）を
 * 確認・編集して、既存の予約投稿と同じルール（未来・JSTの毎時0分・空き枠のみ）で予約する。
 * 予約はサーバー側（/api/admin/video-jobs/[id]/instagram-reel）でジョブから動画URL等を取り直して検証・保存する。
 * キャンセルは既存のInstagram予約のキャンセルAPIをそのまま使う。
 */
function InstagramReelSection({
  job,
  videoUrl,
  initialCaption,
  schedule,
  autopublishEnabled,
  onChanged,
}: {
  job: VideoJob;
  videoUrl: string;
  /** 投稿文の初期値（投稿文タブの Instagram と同じ。ほとんどのテンプレートは post_texts.instagram そのもの） */
  initialCaption: string;
  schedule: ReelSchedule | null;
  autopublishEnabled: boolean;
  onChanged: () => void;
}) {
  const active = schedule && schedule.status !== 'cancelled' ? schedule : null;
  const [caption, setCaption] = useState(initialCaption);
  const [date, setDate] = useState(() => addDaysJst(nowJstParts().date, 1));
  const [time, setTime] = useState('20:00');
  const [confirmed, setConfirmed] = useState(false);
  const [occupied, setOccupied] = useState<Set<string> | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // 既存予約（カルーセル・リール）で埋まっている時間枠。予約フォームを表示するときだけ取得する
  useEffect(() => {
    if (active) return;
    let cancelled = false;
    void fetchJson<{ occupied: string[] }>('/api/admin/instagram-schedule/occupied-slots?days=120')
      .then((d) => !cancelled && setOccupied(new Set(d.occupied)))
      .catch(() => !cancelled && setOccupied(new Set()));
    return () => {
      cancelled = true;
    };
  }, [active]);

  const scheduledAt = useMemo(() => {
    try {
      return jstWallClockToUtcDate(date, time);
    } catch {
      return null;
    }
  }, [date, time]);
  const captionError = validateCaption(caption);
  const isFuture = !!scheduledAt && scheduledAt.getTime() > Date.now();
  const isTaken = !!scheduledAt && !!occupied?.has(scheduledAt.toISOString());
  const timeError = !scheduledAt ? '日時を選んでください' : !isFuture ? '過去の日時は予約できません' : isTaken ? 'この時間には既に予約があります' : null;
  const canSubmit = !busy && !captionError && !timeError && occupied !== null && confirmed;

  async function submit() {
    if (!scheduledAt || !canSubmit) return;
    setBusy(true);
    setMessage(null);
    try {
      await fetchJson(`/api/admin/video-jobs/${job.id}/instagram-reel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caption, scheduledAt: scheduledAt.toISOString() }),
      });
      setMessage({ kind: 'ok', text: 'Instagramリールを予約しました。' });
      setConfirmed(false);
      onChanged();
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setBusy(false);
    }
  }

  async function cancel(id: number) {
    if (!confirm('このリール予約をキャンセルしますか？')) return;
    setBusy(true);
    setMessage(null);
    try {
      await fetchJson(`/api/admin/instagram-schedule/${id}/cancel`, { method: 'POST' });
      setMessage({ kind: 'ok', text: '予約をキャンセルしました。' });
      onChanged();
    } catch (err) {
      setMessage({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-4 border-t border-gray-200 pt-4">
      <div className="flex items-center gap-2 flex-wrap mb-3">
        <h3 className="text-sm font-bold text-slate-700">Instagramリール</h3>
        <span
          className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${
            active ? getStatusStyle(active.status) : 'bg-gray-100 text-gray-600'
          }`}
        >
          {active ? getStatusLabel(active.status) : '未予約'}
        </span>
        <span className="text-xs text-emerald-700">✅ 動画準備完了</span>
        <span className="text-xs text-emerald-700">✅ Instagram仕様 QA PASS</span>
      </div>
      {!autopublishEnabled && (
        <p className="text-xs text-amber-700 bg-amber-50 rounded p-2 mb-3">
          リールの自動投稿は現在OFFです。予約しても、予定日時になってもInstagramへは投稿されません。
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-[240px_1fr]">
        <video src={videoUrl} controls playsInline className="w-full rounded-lg bg-black aspect-[9/16]" />
        {active ? (
          <div className="space-y-2 text-sm">
            <p>
              <span className="text-gray-500 mr-2">予約日時</span>
              {formatJstDateTime(active.scheduledAt)}（JST）
            </p>
            {active.status === 'published' && (
              <p className="text-emerald-700">
                投稿済み{active.publishedAt ? `（${formatJstDateTime(active.publishedAt)}）` : ''}
                {active.permalink && (
                  <a href={active.permalink} target="_blank" rel="noopener noreferrer" className="ml-2 text-violet-600 hover:underline">
                    Instagramで開く ↗
                  </a>
                )}
              </p>
            )}
            {active.status === 'failed' && active.errorMessage && (
              <p className="text-xs text-red-600">
                {active.errorMessage}（試行{active.attempts}回）
              </p>
            )}
            {active.status === 'needs_review' && (
              <p className="text-xs text-orange-700">
                ⚠️ Instagram側の状態確認が必要です（Instagram予約一覧で確認してください）。
              </p>
            )}
            <div>
              <span className="text-xs text-gray-500">投稿文</span>
              <pre className="whitespace-pre-wrap text-xs bg-gray-50 rounded p-2 text-slate-700 max-h-40 overflow-auto">{active.caption}</pre>
            </div>
            {REEL_CANCELLABLE.has(active.status) && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void cancel(active.id)}
                className="text-xs px-3 py-1 rounded-md bg-gray-100 hover:bg-gray-200 text-gray-600 disabled:opacity-50"
              >
                予約をキャンセル
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            {schedule?.status === 'cancelled' && <p className="text-xs text-gray-500">前回の予約はキャンセル済みです。</p>}
            <div>
              <label className="text-xs text-gray-500" htmlFor={`reel-caption-${job.id}`}>
                投稿文（Instagram）
              </label>
              <textarea
                id={`reel-caption-${job.id}`}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="w-full h-36 text-xs border border-gray-200 rounded p-2"
              />
              <p className={`text-xs ${captionError ? 'text-red-600' : 'text-gray-500'}`}>
                {caption.length}/{INSTAGRAM_CAPTION_MAX_LENGTH}文字・ハッシュタグ{countHashtags(caption)}/{INSTAGRAM_HASHTAG_MAX_COUNT}
                {captionError ? `（${captionError}）` : ''}
              </p>
            </div>
            <div>
              <span className="text-xs text-gray-500 block mb-1">投稿日時（JST・1時間単位）</span>
              <div className="flex gap-2 items-center flex-wrap">
                <input
                  type="date"
                  value={date}
                  min={nowJstParts().date}
                  onChange={(e) => setDate(e.target.value)}
                  className="border border-gray-200 rounded px-2 py-1 text-sm"
                  aria-label="投稿日"
                />
                <select value={time} onChange={(e) => setTime(e.target.value)} className="border border-gray-200 rounded px-2 py-1 text-sm" aria-label="投稿時刻">
                  {HOURLY_TIME_OPTIONS.map((t) => {
                    let taken = false;
                    try {
                      taken = !!occupied?.has(jstWallClockToUtcDate(date, t).toISOString());
                    } catch {
                      taken = false;
                    }
                    return (
                      <option key={t} value={t}>
                        {t}
                        {taken ? '（予約あり）' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
              {timeError && <p className="text-xs text-red-600 mt-1">{timeError}</p>}
            </div>
            <label className="flex items-start gap-2 text-sm cursor-pointer">
              <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
              <span>動画・投稿文・投稿日時の内容を確認しました（予約するとInstagramで公開される予定になります）</span>
            </label>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => void submit()}
              className="px-5 py-2 rounded-lg bg-violet-600 text-white text-sm font-bold disabled:bg-gray-300"
            >
              {busy ? '予約中...' : 'リールを予約'}
            </button>
          </div>
        )}
      </div>
      {message && <p className={`text-sm mt-2 ${message.kind === 'ok' ? 'text-emerald-700' : 'text-red-600'}`}>{message.text}</p>}
    </section>
  );
}
