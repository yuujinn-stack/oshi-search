import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  numeric,
  primaryKey,
  index,
  uniqueIndex,
  serial,
  doublePrecision,
  bigint,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// ── 人物 ──────────────────────────────────────────────────────────────────────
// imported:persons + persons:published + data/persons_master.json を統合
export const persons = pgTable('persons', {
  name:               text('name').primaryKey(),
  groupName:          text('group_name').notNull().default(''),
  genre:              text('genre').notNull().default('坂道'),
  aliases:            jsonb('aliases').$type<string[]>().notNull().default([]),
  tmdbPersonId:       integer('tmdb_person_id'),
  description:        text('description'),
  source:             text('source').notNull().default('static'), // 'static' | 'imported'
  dataFetchStatus:    text('data_fetch_status').notNull().default('not_started'),
  lastDataFetchedAt:  timestamp('last_data_fetched_at', { withTimezone: true }),
  dataFetchError:     text('data_fetch_error'),
  importedAt:         timestamp('imported_at', { withTimezone: true }),
  publishedAt:        timestamp('published_at', { withTimezone: true }), // NULL = 未公開
  config:             jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
  createdAt:          timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:          timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ── 人物メタ（admin:person-meta）────────────────────────────────────────────
export const personMeta = pgTable('person_meta', {
  personName:       text('person_name').primaryKey(),
  activityStatus:   text('activity_status'),
  generation:       text('generation'),
  titles:           jsonb('titles').$type<string[]>(),
  currentGroupName: text('current_group_name'),
  joinedAt:         text('joined_at'),
  leftAt:           text('left_at'),
  formerGroupNames: jsonb('former_group_names').$type<string[]>(),
  membershipNote:   text('membership_note'),
  primaryGenre:     text('primary_genre'),
  genres:           jsonb('genres').$type<string[]>(),
  publicRoles:      jsonb('public_roles').$type<string[]>(),
  awards:           jsonb('awards').$type<string[]>(),
  careerStatus:     text('career_status'),
  roleNote:         text('role_note'),
  memo:             text('memo'),
  priority:         text('priority'),
  // 性別（写真集機能用）。既存DBに性別情報が存在しないため新設。'female' | 'male' | null(未設定)。
  // 管理画面から手動設定する以外に値は入らない（AI推測・自動判定は一切行わない）。
  // 人物単位の上書き。未設定時は所属グループの groupMeta.gender にフォールバックする。
  gender:           text('gender'),
  updatedAt:        timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ── グループメタ（admin:groups）──────────────────────────────────────────────
export const groupMeta = pgTable('group_meta', {
  groupName:      text('group_name').primaryKey(),
  slug:           text('slug').notNull().default(''),
  activityStatus: text('activity_status').notNull().default('unknown'),
  formedAt:       text('formed_at'),
  endedAt:        text('ended_at'),
  renamedFrom:    text('renamed_from'),
  renamedTo:      text('renamed_to'),
  formerNames:    jsonb('former_names').$type<string[]>().notNull().default([]),
  officialSite:   text('official_site'),
  note:           text('note'),
  // 性別（写真集機能用）。'female' | 'male' | null(未設定)。管理画面からの手動設定のみで、
  // AI推測・グループ名からの自動推測は一切行わない（新設カラムのためデフォルトは全件null）。
  gender:         text('gender'),
  // トップページ「グループで探す」の分類。'femaleIdol' | 'maleIdol' | 'other' | null(未設定)。
  // 管理画面（/admin/groups）の分類の保存（PATCH /api/admin/groups）だけが書き込む。CSVインポート・自動作成・
  // グループ編集フォームの保存では変更しない。null のときは src/lib/home-group-category.ts の一覧（初期値）で判定する。
  homeCategory:   text('home_category'),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:      timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ── VOD配信サービス（vod:providers）─────────────────────────────────────────
export const vodProviders = pgTable('vod_providers', {
  slug:      text('slug').primaryKey(),
  name:      text('name').notNull(),
  logoUrl:   text('logo_url').notNull().default(''),
  isActive:  boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ── 出演作品（works:{personName}）────────────────────────────────────────────
// AIフィールドは ai_data JSONB、VODフィールドは vod_data JSONB にまとめる
// id は TMDb ベース（tmdb-movie-xxxxx）のため複数人が同一 id を持つ → PK は (person_name, id)
export const works = pgTable('works', {
  id:              text('id').notNull(),
  personName:      text('person_name').notNull(),
  title:           text('title').notNull(),
  originalTitle:   text('original_title'),
  normalizedTitle: text('normalized_title').notNull().default(''),
  type:            text('type').notNull(),
  tmdbId:          integer('tmdb_id'),
  source:          text('source').notNull(),
  releaseYear:     integer('release_year'),
  roleName:        text('role_name'),
  overview:        text('overview'),
  posterUrl:       text('poster_url'),
  manualImageUrl:  text('manual_image_url'),
  ogImageUrl:      text('og_image_url'),
  ogSourceUrl:     text('og_source_url'),
  ogImageFetchedAt: timestamp('og_image_fetched_at', { withTimezone: true }),
  ogImageStatus:   text('og_image_status'),
  ogImageError:    text('og_image_error'),
  confidenceScore: numeric('confidence_score').notNull().default('0'),
  status:          text('status').notNull().default('needs_review'),
  deleted:         boolean('deleted').notNull().default(false),
  deletedAt:       timestamp('deleted_at', { withTimezone: true }),
  deletedBy:       text('deleted_by'),
  checkedAt:       timestamp('checked_at', { withTimezone: true }),
  // aiDecision / aiSamePerson / aiReason / aiRelation 等
  aiData:          jsonb('ai_data').$type<Record<string, unknown>>().notNull().default({}),
  // vodProviders[] / vodStatus / vodUpdatedAt 等
  vodData:         jsonb('vod_data').$type<Record<string, unknown>>().notNull().default({}),
  createdAt:       timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:       timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.personName, t.id] }),
  index('works_status_idx').on(t.status),
]);

// ── 商品データ（products:{personName}）──────────────────────────────────────
// カテゴリ単位でバッチ取得。items = RakutenItem[]
export const products = pgTable('products', {
  personName: text('person_name').notNull(),
  category:   text('category').notNull(),
  fetchedAt:  timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
  items:      jsonb('items').$type<unknown[]>().notNull().default([]),
}, (t) => [
  primaryKey({ columns: [t.personName, t.category] }),
  index('products_person_name_idx').on(t.personName),
]);

// ── バッチ実行メタ（batch:meta）─────────────────────────────────────────────
// シングルトン行 (id=1) として保存
export const batchMeta = pgTable('batch_meta', {
  id:          integer('id').primaryKey().default(1),
  lastRunAt:   timestamp('last_run_at',  { withTimezone: true }).notNull(),
  personCount: integer('person_count').notNull().default(0),
  aiJudged:    integer('ai_judged').notNull().default(0),
  updatedAt:   timestamp('updated_at',   { withTimezone: true }).notNull().defaultNow(),
});

// ── インポート履歴（import:history）──────────────────────────────────────────
export const importHistory = pgTable('import_history', {
  historyId:    text('history_id').primaryKey(),
  importType:   text('import_type').notNull(),
  executedAt:   timestamp('executed_at',  { withTimezone: true }).notNull(),
  fileName:     text('file_name'),
  totalRows:    integer('total_rows').notNull().default(0),
  successCount: integer('success_count').notNull().default(0),
  skipCount:    integer('skip_count').notNull().default(0),
  errorCount:   integer('error_count').notNull().default(0),
  durationMs:   integer('duration_ms').notNull().default(0),
  status:       text('status').notNull(),
  rows:         jsonb('rows').$type<unknown[]>().notNull().default([]),
  csvContent:   text('csv_content'),
  createdAt:    timestamp('created_at',   { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('import_history_executed_at_idx').on(t.executedAt),
]);

// ── OpenAI使用ログ（openai:usage:YYYY-MM-DD）────────────────────────────────
export const openaiUsageLogs = pgTable('openai_usage_logs', {
  id:               serial('id').primaryKey(),
  loggedAt:         timestamp('logged_at',         { withTimezone: true }).notNull(),
  feature:          text('feature').notNull(),
  model:            text('model').notNull(),
  inputTokens:      integer('input_tokens').notNull().default(0),
  outputTokens:     integer('output_tokens').notNull().default(0),
  estimatedCostUsd: numeric('estimated_cost_usd', { precision: 10, scale: 6 }).notNull().default('0'),
  durationMs:       integer('duration_ms'),
  personName:       text('person_name'),
  success:          boolean('success').notNull().default(true),
  errorMessage:     text('error_message'),
}, (t) => [
  index('openai_usage_logs_logged_at_idx').on(t.loggedAt),
  index('openai_usage_logs_feature_idx').on(t.feature),
]);

// ── 商品表示順序（product-display-order:{personName}:{category}）──────────
export const productDisplayOrder = pgTable('product_display_order', {
  personName: text('person_name').notNull(),
  category:   text('category').notNull(),
  orderIds:   jsonb('order_ids').$type<string[]>().notNull().default([]),
  updatedAt:  timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.personName, t.category] }),
]);

// ── 重点配信確認フラグ（vod:intensive:persons）──────────────────────────────
export const vodIntensivePersons = pgTable('vod_intensive_persons', {
  personName: text('person_name').primaryKey(),
  enabledAt:  timestamp('enabled_at',  { withTimezone: true }).notNull().defaultNow(),
  updatedAt:  timestamp('updated_at',  { withTimezone: true }).notNull().defaultNow(),
});

// ── システム使用量スナップショット ─────────────────────────────────────────────
export const systemUsageSnapshots = pgTable('system_usage_snapshots', {
  id:          serial('id').primaryKey(),
  service:     text('service').notNull(),
  metric:      text('metric').notNull(),
  value:       numeric('value').notNull(),
  unit:        text('unit').notNull(),
  source:      text('source').notNull(),
  isEstimated: boolean('is_estimated').notNull().default(false),
  metadata:    jsonb('metadata').$type<Record<string, unknown>>(),
  recordedAt:  timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('sus_service_metric_recorded_idx').on(t.service, t.metric, t.recordedAt),
  index('sus_recorded_at_idx').on(t.recordedAt),
]);

// ── 一括実行ロック（batch_lock）─────────────────────────────────────────────
// product-check-bulk の同時実行を1セッションに制限するための lease テーブル
// expires_at < NOW() または status IN ('completed','failed') なら再取得可能
export const batchLock = pgTable('batch_lock', {
  lockKey:     text('lock_key').primaryKey(),
  ownerId:     text('owner_id').notNull(),
  status:      text('status').notNull().default('running'), // 'running' | 'completed' | 'failed'
  acquiredAt:  timestamp('acquired_at',  { withTimezone: true }).notNull(),
  heartbeatAt: timestamp('heartbeat_at', { withTimezone: true }).notNull(),
  expiresAt:   timestamp('expires_at',   { withTimezone: true }).notNull(),
});

// ── 価格の確認待ち（price_reviews）と承認・却下の履歴（price_review_logs）──────────
// drizzle/0020_price_reviews.sql。価格更新で前回の価格から30%以上変わる取得価格などを自動で反映せず、
// 管理画面 /admin/price-refresh で承認・却下する。1行＝人物・カテゴリ・商品ID・変更前の価格・取得した価格の組。
// status: 'pending' | 'approved' | 'rejected' | 'superseded' | 'stale'（src/lib/price-review-store.ts）
export const priceReviews = pgTable('price_reviews', {
  id:            serial('id').primaryKey(),
  personName:    text('person_name').notNull(),
  category:      text('category').notNull(),
  itemId:        text('item_id').notNull(),
  previousPrice: integer('previous_price').notNull(),
  fetchedPrice:  integer('fetched_price').notNull(),
  changeRate:    doublePrecision('change_rate'),
  reason:        text('reason').notNull(),
  fetchedAtMs:   bigint('fetched_at_ms', { mode: 'number' }).notNull(),
  itemIdentity:  jsonb('item_identity').$type<{ itemUrl: string | null; affiliateUrl: string | null; itemCode: string | null }>().notNull(),
  itemTitle:     text('item_title'),
  status:        text('status').notNull().default('pending'),
  firstSeenAt:   timestamp('first_seen_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:     timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  decidedBy:     text('decided_by'),
  decidedAt:     timestamp('decided_at', { withTimezone: true }),
}, (t) => [
  uniqueIndex('price_reviews_proposal_idx').on(t.personName, t.category, t.itemId, t.previousPrice, t.fetchedPrice),
  index('price_reviews_status_idx').on(t.status, t.fetchedAtMs),
]);

// 承認・却下の履歴（追記のみ）。action: 'approved' | 'rejected' | 'stale'
export const priceReviewLogs = pgTable('price_review_logs', {
  id:            serial('id').primaryKey(),
  reviewId:      integer('review_id').notNull(),
  personName:    text('person_name').notNull(),
  category:      text('category').notNull(),
  itemId:        text('item_id').notNull(),
  itemTitle:     text('item_title'),
  previousPrice: integer('previous_price').notNull(),
  fetchedPrice:  integer('fetched_price').notNull(),
  action:        text('action').notNull(),
  performedBy:   text('performed_by').notNull(),
  note:          text('note'),
  createdAt:     timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('price_review_logs_created_at_idx').on(t.createdAt),
]);

// ── ステータス変更履歴（work_status_history）──────────────────────────────────
export const workStatusHistory = pgTable('work_status_history', {
  id:             serial('id').primaryKey(),
  personName:     text('person_name').notNull(),
  workId:         text('work_id').notNull(),
  title:          text('title').notNull(),
  workSource:     text('work_source').notNull(),
  previousStatus: text('previous_status').notNull(),
  newStatus:      text('new_status').notNull(),
  changedBy:      text('changed_by').notNull(),
  reason:         text('reason'),
  idempotencyKey: text('idempotency_key'),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('wsh_person_work_idx').on(t.personName, t.workId),
  index('wsh_idempotency_idx').on(t.idempotencyKey),
  index('wsh_created_at_idx').on(t.createdAt),
]);

// ── 作品重複候補レビュー（work_dedup_reviews）────────────────────────────────
// 管理者が各重複候補グループに対して行った判定結果を永続化する。
// 作品統合・workId 変更・Redis 更新は行わない（レビュー結果の記録のみ）。
export const workDedupReviews = pgTable('work_dedup_reviews', {
  id:                      serial('id').primaryKey(),
  candidateGroupKey:       text('candidate_group_key').notNull().unique(),
  algorithmVersion:        text('algorithm_version').notNull(),
  candidateWorkIds:        jsonb('candidate_work_ids').$type<string[]>().notNull(),
  normalizedTitle:         text('normalized_title').notNull().default(''),
  detectedConfidence:      text('detected_confidence').notNull(),
  reviewStatus:            text('review_status').notNull().default('pending'),
  selectedCanonicalWorkId: text('selected_canonical_work_id'),
  reviewerNote:            text('reviewer_note'),
  reviewedBy:              text('reviewed_by'),
  reviewedAt:              timestamp('reviewed_at', { withTimezone: true }),
  appliedAt:               timestamp('applied_at',                { withTimezone: true }),
  appliedBy:               text('applied_by'),
  appliedCanonicalWorkId:  text('applied_canonical_work_id'),
  applyResult:             jsonb('apply_result').$type<Record<string, unknown>>(),
  createdAt:               timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:               timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('wdr_review_status_idx').on(t.reviewStatus),
  index('wdr_algorithm_version_idx').on(t.algorithmVersion),
  index('wdr_updated_at_idx').on(t.updatedAt),
  index('wdr_applied_at_idx').on(t.appliedAt),
]);

// ── AI/手動判定結果（verdicts:{personName}）──────────────────────────────────
export const verdicts = pgTable('verdicts', {
  personName:    text('person_name').notNull(),
  productId:     text('product_id').notNull(),
  verdict:       text('verdict').notNull(),
  score:         numeric('score').notNull().default('0'),
  source:        text('source').notNull(),
  reason:        text('reason'),
  promptVersion: text('prompt_version'),
  judgedAt:      timestamp('judged_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:     timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.personName, t.productId] }),
  index('verdicts_person_name_idx').on(t.personName),
]);

// ── 統合済みworkIdエイリアス（work_aliases）───────────────────────────────────
export const workAliases = pgTable('work_aliases', {
  aliasWorkId:     text('alias_work_id').primaryKey(),
  canonicalWorkId: text('canonical_work_id').notNull(),
  mergeGroupKey:   text('merge_group_key'),
  createdBy:       text('created_by'),
  createdAt:       timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('wa_canonical_work_id_idx').on(t.canonicalWorkId),
]);

// ── 統合実行ログ（work_merge_logs）──────────────────────────────────────────────
export const workMergeLogs = pgTable('work_merge_logs', {
  id:                   serial('id').primaryKey(),
  candidateGroupKey:    text('candidate_group_key').notNull(),
  canonicalWorkId:      text('canonical_work_id').notNull(),
  duplicateWorkIds:     jsonb('duplicate_work_ids').$type<string[]>().notNull(),
  personLinksMoved:     integer('person_links_moved').notNull().default(0),
  personLinksRemoved:   integer('person_links_removed').notNull().default(0),
  vodProvidersMerged:   integer('vod_providers_merged').notNull().default(0),
  aliasesCreated:       integer('aliases_created').notNull().default(0),
  redisClickMoved:      integer('redis_click_moved').notNull().default(0),
  redisKeysDeleted:     integer('redis_keys_deleted').notNull().default(0),
  redisError:           text('redis_error'),
  success:              boolean('success').notNull(),
  errorMessage:         text('error_message'),
  executedBy:           text('executed_by'),
  executedAt:           timestamp('executed_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('wml_candidate_group_key_idx').on(t.candidateGroupKey),
  index('wml_executed_at_idx').on(t.executedAt),
]);

// ── VOD再確認 監査ログ（vod_recheck_logs）──────────────────────────────────────
// /admin/vod-recheck からの手動操作（開始/完了/要確認/スキップ/メモ保存）を記録する。
// work_status_history と同じ「追記専用ログ」パターン（fire-and-forgetで挿入）。
export const vodRecheckLogs = pgTable('vod_recheck_logs', {
  id:                  serial('id').primaryKey(),
  personName:          text('person_name').notNull(),
  workId:              text('work_id').notNull(),
  action:              text('action').notNull(), // 'start' | 'complete' | 'needs_review' | 'skip' | 'note'
  performedBy:         text('performed_by').notNull(),
  note:                text('note'),
  updatedProviderCount: integer('updated_provider_count'),
  activeCountBefore:   integer('active_count_before'),
  activeCountAfter:    integer('active_count_after'),
  unknownCountBefore:  integer('unknown_count_before'),
  unknownCountAfter:   integer('unknown_count_after'),
  vodCheckStatusAfter: text('vod_check_status_after'),
  createdAt:           timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('vrl_person_work_idx').on(t.personName, t.workId),
  index('vrl_created_at_idx').on(t.createdAt),
]);

// ── 写真集 表示設定・例外設定（photobook_settings）──────────────────────────
// 商品本体は既存の products テーブル（personName, category='写真集', items JSONB）を
// single source of truth として利用し、このテーブルは「表示設定・例外設定」だけを持つ。
// 商品データの二重保存はしない。PK は verdicts テーブルと同じ (personName, productId) パターン。
export const photobookSettings = pgTable('photobook_settings', {
  personName:          text('person_name').notNull(),
  productId:           text('product_id').notNull(),
  // status='manual_include'の商品を products テーブルから引き当てるためのカテゴリ。
  // 自動判定(auto)の商品は常にcategory='写真集'から見つかるため未設定でよい。
  sourceCategory:      text('source_category'),
  // 'auto'（ルールベース自動判定） | 'manual_include'（手動追加） | 'manual_exclude'（手動除外）
  // manual_include / manual_exclude は auto より常に優先される。
  status:              text('status').notNull().default('auto'),
  // 写真集一覧・ホームへの公開可否（除外時とは別に一時非公開にしたい場合用）
  published:           boolean('published').notNull().default(true),
  // ホーム掲載状態: 'auto'（自動枠の対象） | 'pinned'（固定表示） | 'hidden'（ホームには出さない）
  homeState:           text('home_state').notNull().default('auto'),
  // homeState='pinned' のときの固定表示位置（0始まり）。pinned以外はnull。
  homePinnedPosition:  integer('home_pinned_position'),
  // 一覧・管理画面での手動並び順（小さいほど先頭）。未設定はnull（自動順）。
  sortOrder:           integer('sort_order'),
  // 重複判定の手動上書きキー。同じ値を持つ商品同士を「同一表紙」として1グループにまとめる。
  // 未設定時は自動計算キー（personName+正規化タイトル）を使う。
  dedupGroupOverride:  text('dedup_group_override'),
  // true の場合、同一重複グループ内で自動スコアより優先して代表商品として扱う
  forceRepresentative: boolean('force_representative').notNull().default(false),
  note:                text('note'),
  updatedBy:           text('updated_by'),
  createdAt:           timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:           timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.personName, t.productId] }),
  index('pbs_status_idx').on(t.status),
  index('pbs_home_state_idx').on(t.homeState),
]);

// ── VODアフィリエイト案件（affiliate_programs）────────────────────────────────
// 「作品がどのVODで配信されているか」（works.vod_data / vod_providers）とは完全に別概念。
// VODサービスごとのASPアフィリエイト提携情報のみを保持する。既存VOD配信情報・配信リンク
// 生成ロジックはこのテーブルの有無に一切影響されない（未提携・未登録は既存リンクへフォールバック）。
// vodService は normalizeProviderName()（src/lib/vod-dedup.ts）が返す正規化スラグと統一する
// （例: hulu, lemino, unext, disneyplus, dmmtv, fod, telasa, abema）。
export const affiliatePrograms = pgTable('affiliate_programs', {
  id:                    serial('id').primaryKey(),
  vodService:            text('vod_service').notNull(),
  aspName:               text('asp_name').notNull(),
  programName:           text('program_name').notNull(),
  // 'active' | 'paused' | 'pending' | 'ended'
  status:                text('status').notNull().default('active'),
  // 管理者用メモ（例: 広告コード改変禁止／画像素材のみ使用可）。公開ページには出さない。
  rulesNote:             text('rules_note'),
  directUrlAllowed:      boolean('direct_url_allowed').notNull().default(true),
  customCreativeAllowed: boolean('custom_creative_allowed').notNull().default(true),
  // false の場合、この案件に紐づく広告素材は公開ページへ一切表示しない（既存VODリンクは維持）。
  isActive:              boolean('is_active').notNull().default(true),
  createdAt:             timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:             timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('ap_vod_service_idx').on(t.vodService),
  index('ap_is_active_idx').on(t.isActive),
]);

// ── VODアフィリエイト広告素材（affiliate_creatives）───────────────────────────
// ASPごとに素材形式が異なるため、URL単体には限定しない。rawCode は ASP から提供された
// HTML広告コードをそのまま保存する（内部の href / img src / tracking parameter 等は
// 一切改変しない。改変禁止のASPが存在するため）。
export const affiliateCreatives = pgTable('affiliate_creatives', {
  id:             serial('id').primaryKey(),
  programId:      integer('program_id').notNull(),
  name:           text('name').notNull(),
  // 'raw_html' | 'direct_url' | 'banner' | 'text' | 'embed'
  type:           text('type').notNull(),
  rawCode:        text('raw_code'),
  destinationUrl: text('destination_url'),
  imageUrl:       text('image_url'),
  altText:        text('alt_text'),
  width:          integer('width'),
  height:         integer('height'),
  // 'all' | 'desktop' | 'mobile'
  device:         text('device').notNull().default('all'),
  priority:       integer('priority').notNull().default(0),
  isActive:       boolean('is_active').notNull().default(true),
  startsAt:       timestamp('starts_at', { withTimezone: true }),
  endsAt:         timestamp('ends_at', { withTimezone: true }),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:      timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('ac_program_id_idx').on(t.programId),
  index('ac_is_active_idx').on(t.isActive),
]);

// ── VODアフィリエイト掲載位置（affiliate_placements）──────────────────────────
// 1つの広告素材を複数の掲載箇所（slotKey）で使い回せるようにする中間テーブル。
// slotKey は文字列管理（初期値: work_provider / vod_hero / vod_mid / vod_bottom / person_vod）。
export const affiliatePlacements = pgTable('affiliate_placements', {
  id:         serial('id').primaryKey(),
  creativeId: integer('creative_id').notNull(),
  slotKey:    text('slot_key').notNull(),
  isActive:   boolean('is_active').notNull().default(true),
  createdAt:  timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:  timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('apl_creative_id_idx').on(t.creativeId),
  index('apl_slot_key_idx').on(t.slotKey),
]);

// ── Instagram投稿履歴（instagram_posts）────────────────────────────────────────
// 管理画面 /admin/instagram-post から実行した投稿の成功履歴のみを記録する
// （下書き・プレビュー段階のデータはDBに保存しない）。重複投稿の警告表示にも使う。
export const instagramPosts = pgTable('instagram_posts', {
  id:          serial('id').primaryKey(),
  personName:  text('person_name').notNull(),
  mediaId:     text('media_id').notNull(),
  imageUrls:   jsonb('image_urls').notNull().default([]),
  caption:     text('caption').notNull().default(''),
  publishedAt: timestamp('published_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('ip_person_name_idx').on(t.personName),
  index('ip_published_at_idx').on(t.publishedAt),
]);

// ── Instagram予約投稿（instagram_post_schedules）──────────────────────────────
// /admin/instagram-schedule から作成する予約の本体。「予約時に画像・キャプションを
// 完成させて保存」する方式のため、Cron実行時はここに保存済みのimageUrls/caption/hashtags
// をそのまま使ってInstagram APIへ公開するだけで、画像の再生成は一切行わない。
// 公開成功後の履歴（media_id等）は既存のinstagram_postsにもrecordInstagramPost経由で
// 記録される（instagram_postsは「実際に公開された投稿の履歴」、
// instagram_post_schedulesは「予約〜実行のライフサイクル管理」という役割分担）。
//
// status: draft(未予約の下書き・現状は未使用、将来の「予約せず保存」用に予約) |
//         scheduled(予約済み・Cron実行待ち) | processing(Cron実行中・二重実行防止用) |
//         published(投稿成功) | failed(投稿失敗) | cancelled(キャンセル済み)
//
// media_type: CAROUSEL（既存の画像カルーセル。既存行はすべてこれ）| REEL（動画生成ジョブのig-reel.mp4、Phase R1b）。
// REELはimage_urlsを使わず video_url（ig-reel.mp4のBlob URL）を使い、Instagram側の動画処理を複数回のCronに
// またがって待つため、作成したコンテナID（ig_container_id）を保存して次回のCronで再利用する。
// 同じ動画生成ジョブのREELはキャンセル以外で1件まで（部分ユニークインデックス）。
export const instagramPostSchedules = pgTable('instagram_post_schedules', {
  id:                  serial('id').primaryKey(),
  // persons.name（現状このプロジェクトに数値/UUIDの人物IDは存在しないため、
  // 人物名そのものをIDとして扱う。人物が改名・削除された後も予約履歴を残すため
  // personNameと分けて持つが、現時点では常に同じ値になる）。
  personId:            text('person_id').notNull(),
  personName:          text('person_name').notNull(),
  templateId:          text('template_id').notNull().default('default-person'),
  scheduledAt:         timestamp('scheduled_at', { withTimezone: true }).notNull(),
  status:              text('status').notNull().default('draft'),
  caption:             text('caption').notNull().default(''),
  hashtags:            text('hashtags').notNull().default(''),
  imageUrls:           jsonb('image_urls').$type<string[]>().notNull().default([]),
  mediaId:             text('media_id'),
  publishedAt:         timestamp('published_at', { withTimezone: true }),
  errorMessage:        text('error_message'),
  attempts:            integer('attempts').notNull().default(0),
  // Cron二重実行防止のロック用タイムスタンプ（status='processing'に遷移した時刻）
  processingStartedAt: timestamp('processing_started_at', { withTimezone: true }),
  createdAt:           timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:           timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  // ── Reel（Phase R1b。CAROUSELの行では常にNULL） ──
  mediaType:            text('media_type').notNull().default('CAROUSEL'),
  videoUrl:             text('video_url'),
  videoGenerationJobId: text('video_generation_job_id'),
  igContainerId:        text('ig_container_id'),
  containerCreatedAt:   timestamp('container_created_at', { withTimezone: true }),
  permalink:            text('permalink'),
}, (t) => [
  // Cronの「今すぐ公開すべき予約」抽出クエリ（status='scheduled' AND scheduled_at<=now()）に対応
  index('ips_status_scheduled_at_idx').on(t.status, t.scheduledAt),
  index('ips_person_id_idx').on(t.personId),
  uniqueIndex('ips_video_job_active_idx')
    .on(t.videoGenerationJobId)
    .where(sql`video_generation_job_id IS NOT NULL AND status <> 'cancelled'`),
]);

/**
 * Instagram予約がfailed/needs_reviewになったことを管理者へ知らせる「管理画面内通知」専用テーブル。
 * instagram_post_schedulesとは完全に独立しており、このテーブルへの書き込みが
 * 予約側のstatus等を変更することは一切ない（既読状態と投稿statusを分離するため）。
 *
 * eventKeyは `${scheduleId}:${status}:${attempts}` の形式（一意制約）。
 * 同じ予約・同じstatus・同じattemptsの組み合わせでは1件しか作られない（＝重複通知防止）。
 * 再試行の結果、再びfailed/needs_reviewになった場合はattemptsが増えるため、
 * 自然に新しいeventKey＝新しい通知として扱われる。
 */
export const instagramAdminNotifications = pgTable('instagram_admin_notifications', {
  id:         serial('id').primaryKey(),
  scheduleId: integer('schedule_id').notNull(),
  eventKey:   text('event_key').notNull(),
  status:     text('status').notNull(),
  isRead:     boolean('is_read').notNull().default(false),
  createdAt:  timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  readAt:     timestamp('read_at', { withTimezone: true }),
}, (t) => [
  uniqueIndex('ian_event_key_idx').on(t.eventKey),
  index('ian_schedule_id_idx').on(t.scheduleId),
  index('ian_is_read_idx').on(t.isRead),
]);

// ── 動画生成ジョブ（video_generation_jobs）────────────────────────────────────
// /admin/video-maker から作成し、自宅Mac等で動く oshi-video-maker Worker が
// /api/worker/video-jobs/* 経由で取得・進捗報告・完了報告する（WorkerはDBへ直接接続しない）。
// 動画本体（final.mp4）はVercel Blobに保存し、ここにはURL・QA・投稿文等の小さい情報だけを持つ。
//
// status: queued(待機) | processing(Workerが実行中) | completed(完了) | failed(失敗) | cancelled(キャンセル)
// Workerの取得は「1本の条件付きUPDATE（FOR UPDATE SKIP LOCKED）」で行い、同じジョブを二重に取得しない。
// 再生成は既存ジョブを書き換えず、新しいジョブを作って retry_of_job_id で元ジョブを参照する（履歴を残すため）。
export const videoGenerationJobs = pgTable('video_generation_jobs', {
  id:              text('id').primaryKey(),
  batchId:         text('batch_id'),
  retryOfJobId:    text('retry_of_job_id'),
  // 依頼内容（作成後は変更しない）。person_nameはpersons.name（このプロジェクトの人物ID）
  personName:      text('person_name').notNull(),
  // Workerが自身の人物対応表で解決したslug（取得時に記録）
  personSlug:      text('person_slug'),
  templateId:      text('template_id').notNull(),
  templateVersion: integer('template_version'),
  narrationMode:   text('narration_mode').notNull(), // 'none' | 'auto' | 'capcut'（作成時にWorker報告の対応方式で検証）
  // テンプレート固有の入力（drizzle/0018。複数人物のテンプレートだけ。従来のテンプレートはNULL）。
  // 推しでサブスク比較: {"version":1,"personSlugs":[3人のslug]}。person_name / person_slug には1人目を入れる
  templateInput:   jsonb('template_input').$type<Record<string, unknown>>(),
  status:          text('status').notNull().default('queued'),
  attempts:        integer('attempts').notNull().default(0),
  progressStep:    integer('progress_step'),
  progressTotal:   integer('progress_total'),
  progressLabel:   text('progress_label'),
  workerId:        text('worker_id'),
  heartbeatAt:     timestamp('heartbeat_at', { withTimezone: true }),
  createdAt:       timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  startedAt:       timestamp('started_at', { withTimezone: true }),
  completedAt:     timestamp('completed_at', { withTimezone: true }),
  updatedAt:       timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  errorStep:       text('error_step'),
  errorMessage:    text('error_message'),
  // 結果（completed時）
  videoUrl:        text('video_url'),
  videoPathname:   text('video_pathname'), // アップロード許可の発行時に確定させたBlobのパス
  videoSizeBytes:  integer('video_size_bytes'),
  durationSec:     doublePrecision('duration_sec'),
  qaStatus:        text('qa_status'), // 'PASS' | 'FAIL'
  qaWarnings:      jsonb('qa_warnings').$type<string[]>(),
  qaReport:        jsonb('qa_report').$type<Record<string, unknown>>(),
  postTexts:       jsonb('post_texts').$type<Record<string, string | null>>(),
  narrationScript: text('narration_script'),
  result:          jsonb('result').$type<Record<string, unknown>>(),
  workerExportDir: text('worker_export_dir'),
}, (t) => [
  index('vgj_status_created_at_idx').on(t.status, t.createdAt),
  index('vgj_batch_id_idx').on(t.batchId),
  index('vgj_person_name_idx').on(t.personName),
]);

// ── 動画生成Worker（video_workers）─────────────────────────────────────────────
// Workerが起動時・定期的に報告する生存情報と能力（テンプレート一覧・対応人物）。
// テンプレート定義の正本はoshi-video-maker側のVIDEO_TEMPLATE_REGISTRYであり、
// ここには「Workerが報告した最新の内容」だけを保存する（oshi-search側に定義をコピーしない）。
export const videoWorkers = pgTable('video_workers', {
  workerId:   text('worker_id').primaryKey(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull(),
  version:    text('version'),
  templates:  jsonb('templates').$type<unknown[]>().notNull().default([]),
  persons:    jsonb('persons').$type<unknown[]>().notNull().default([]),
  // CapCut保存済み音声（Mac上の assets/audio-capcut）の人物×テンプレート別の状態・現在の台本。
  // Workerが内容の変わったとき（＋10分ごと）だけ送ってくる。正本はoshi-video-maker側のcapcutStore。
  capcutStore: jsonb('capcut_store').$type<unknown>(),
  capcutPrepareRequests: jsonb('capcut_prepare_requests').$type<unknown>(),
  updatedAt:  timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ── 動画「まず見る3作 ショートV1」の台本準備（drizzle/0017_video_script_prep.sql）────────────────
// 管理画面から登録した読み（CapCut音声生成用の読み台本）。正本はこのテーブル。oshi-video-makerの固定辞書
// （pronunciationDictionary.ts）が優先され、ここは固定辞書に無い語にだけ使われる（Workerが生存報告の応答で受け取る）。
export const pronunciationReadings = pgTable('pronunciation_readings', {
  id:         serial('id').primaryKey(),
  sourceText: text('source_text').notNull(),
  reading:    text('reading').notNull(),
  createdAt:  timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:  timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('pronunciation_readings_source_text_idx').on(t.sourceText),
]);

// 管理画面からWorkerへの台本準備の依頼（全人物の台本準備・停止・再選定）。動画生成のジョブとは別。
export const videoScriptRequests = pgTable('video_script_requests', {
  id:          serial('id').primaryKey(),
  templateId:  text('template_id').notNull(),
  action:      text('action').notNull(), // 'prepare_all' | 'stop' | 'reselect'
  personName:  text('person_name'),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
  handledAt:   timestamp('handled_at', { withTimezone: true }),
}, (t) => [
  index('video_script_requests_pending_idx').on(t.handledAt, t.requestedAt),
]);

// ── 人物とグループの所属履歴（drizzle/0021_person_group_memberships.sql）──────────
// 人物（persons.name）とグループ（group_meta.group_name）の関連。グループごとに1行で、
// 過去所属と現在所属（同時期の複数所属を含む）を同時に保持する。activity_status は
// そのグループとの所属状態だけを表し、芸能活動全体の状態（person_meta.career_status）とは独立。
// joined_at / left_at が不明な場合は NULL のまま（推測で埋めない）。
// 行が無い人物は従来どおり persons.group_name + person_meta から所属を解釈する（src/lib/group-membership.ts）。
export const personGroupMemberships = pgTable('person_group_memberships', {
  id:             serial('id').primaryKey(),
  personName:     text('person_name').notNull(),
  groupName:      text('group_name').notNull(),
  activityStatus: text('activity_status').notNull(), // ActivityStatus（active / graduated / withdrawn / hiatus / retired / unknown）
  joinedAt:       text('joined_at'),
  leftAt:         text('left_at'),
  note:           text('note'),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:      timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('pgm_person_group_idx').on(t.personName, t.groupName),
  index('pgm_group_idx').on(t.groupName),
]);

// ── 楽天イベント管理（drizzle/0022_rakuten_events.sql・管理画面 /admin/rakuten-events）──────────
// イベントは手動登録。終了状態は保存せず ends_at と現在時刻で判定する（src/lib/rakuten-event/core.ts）。
// 商品は products.items の要素を 人物名・保存カテゴリ・商品ID で参照する（商品データは複製しない）。
export const rakutenEvents = pgTable('rakuten_events', {
  id:                serial('id').primaryKey(),
  name:              text('name').notNull(),
  eventType:         text('event_type').notNull(),
  startsAt:          timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt:            timestamp('ends_at', { withTimezone: true }).notNull(),
  officialUrl:       text('official_url'),
  entryRequired:     text('entry_required').notNull().default('unknown'), // required | not_required | unknown
  entryUrl:          text('entry_url'),
  conditions:        text('conditions'),
  benefit:           text('benefit'),
  benefitConditions: text('benefit_conditions'),
  lastCheckedAt:     timestamp('last_checked_at', { withTimezone: true }),
  visibility:        text('visibility').notNull().default('hidden'),      // published | hidden
  note:              text('note'),
  updatedBy:         text('updated_by'),
  createdAt:         timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:         timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('rakuten_events_ends_at_idx').on(t.endsAt),
]);

// check_status: confirmed | needs_check | excluded（excluded は手動でのみ設定）
// benefit_scope: item | shop | buyer_condition | event_general | unknown
export const rakutenEventProducts = pgTable('rakuten_event_products', {
  id:           serial('id').primaryKey(),
  eventId:      integer('event_id').notNull(),
  personName:   text('person_name').notNull(),
  category:     text('category').notNull(),
  productId:    text('product_id').notNull(),
  productTitle: text('product_title'),
  checkStatus:  text('check_status').notNull().default('needs_check'),
  benefitScope: text('benefit_scope').notNull().default('unknown'),
  benefitNote:  text('benefit_note'),
  sourceUrl:    text('source_url'),
  checkedAt:    timestamp('checked_at', { withTimezone: true }),
  checkedBy:    text('checked_by'),
  note:         text('note'),
  createdAt:    timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:    timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('rakuten_event_products_link_idx').on(t.eventId, t.personName, t.productId),
  index('rakuten_event_products_event_idx').on(t.eventId),
]);

// ── 推し活サービスのアフィリエイト案件（oshikatsu_affiliate_services）──────────
// グッズ制作・グッズ買取・ファッションレンタルなど推し活サービスのASP提携情報。
// VODアフィリエイト（affiliate_programs 等）とは別テーブル（VOD側の判定・表示には一切関与しない）。
// service_key は公開ページのサービス（例: cherish_palette, shimauma_plus）と結びつける識別子。
// program_id・note はASP内部の管理情報のため公開ページには出さない。
// 公開ページに広告タグを出すのは partnership_status='approved' かつ is_ad_enabled=true のときだけ
// （src/lib/oshikatsu-affiliate/core.ts）。初期状態は広告無効。
export const oshikatsuAffiliateServices = pgTable('oshikatsu_affiliate_services', {
  id:                serial('id').primaryKey(),
  serviceKey:        text('service_key').notNull(),
  serviceName:       text('service_name').notNull(),
  // goods_making | goods_buyback | fashion_rental
  category:          text('category').notNull(),
  // a8（src/lib/oshikatsu-affiliate/constants.ts の OSHIKATSU_ASPS）
  aspId:             text('asp_id').notNull(),
  programId:         text('program_id'),
  officialUrl:       text('official_url').notNull(),
  // pending | approved | rejected | ended
  partnershipStatus: text('partnership_status').notNull().default('pending'),
  isAdEnabled:       boolean('is_ad_enabled').notNull().default(false),
  note:              text('note'),
  // 提携状況・広告素材を最後に確認した日時（drizzle/0024 で追加。未確認は NULL）
  checkedAt:         timestamp('checked_at', { withTimezone: true }),
  createdAt:         timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:         timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('oas_service_key_idx').on(t.serviceKey),
  index('oas_category_idx').on(t.category),
]);

// ── 推し活サービスの広告素材（oshikatsu_affiliate_creatives）──────────────────
// ad_html は ASP が発行した広告HTMLタグをそのまま保存する（1文字も改変しない）。
// 保存時と表示時に src/lib/oshikatsu-affiliate/ad-tag.ts の checkAdTag で安全確認し、通らないタグは保存も表示もしない。
export const oshikatsuAffiliateCreatives = pgTable('oshikatsu_affiliate_creatives', {
  id:         serial('id').primaryKey(),
  serviceId:  integer('service_id').notNull(),
  name:       text('name').notNull(),
  // text | banner
  kind:       text('kind').notNull(),
  adHtml:     text('ad_html').notNull(),
  isActive:   boolean('is_active').notNull().default(true),
  sortOrder:  integer('sort_order').notNull().default(0),
  createdAt:  timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:  timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('oac_service_id_idx').on(t.serviceId),
]);

// ── サイト全体の表示設定（site_settings）────────────────────────────────────
// 管理画面から切り替える「サイト全体に1つだけの設定値」を key ごとに1行で持つ（drizzle/0025_site_settings.sql）。
// 現在の key: 'work_image_display'（作品画像の表示方式。value は 'd1' | 'legacy'。src/lib/site-settings.ts）。
// 行が無い・テーブルが未作成のときは各設定の既定値（従来どおりの表示）で動く。
export const siteSettings = pgTable('site_settings', {
  key:       text('key').primaryKey(),
  value:     text('value').notNull(),
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// ── 推しサーチ MAGAZINE（/magazine）──────────────────────────────────────────
// DDL の正本は src/lib/magazine/ddl.ts（drizzle/0026_magazine.sql と同じ内容）。ここは型付きクエリ用の定義。
// 記事本文は Tiptap（ProseMirror）の JSON（content_json）。保存前に src/lib/magazine/content-schema.ts で検証する。
// status: draft（下書き・未公開） | published（公開） | private（公開後に非公開へ戻したもの）
// published_at は初回公開日時（非公開にしても保持）。content_updated_at は表示用の「更新日」（誤字修正では変えない）。
export const magazineCategories = pgTable('magazine_categories', {
  id:              serial('id').primaryKey(),
  slug:            text('slug').notNull(),
  name:            text('name').notNull(),
  description:     text('description'),
  seoTitle:        text('seo_title'),
  metaDescription: text('meta_description'),
  sortOrder:       integer('sort_order').notNull().default(0),
  isActive:        boolean('is_active').notNull().default(true),
  createdAt:       timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:       timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('mzc_slug_idx').on(t.slug),
]);

export const magazineAuthors = pgTable('magazine_authors', {
  id:        serial('id').primaryKey(),
  slug:      text('slug').notNull(),
  name:      text('name').notNull(),
  role:      text('role'),
  bio:       text('bio'),
  avatarUrl: text('avatar_url'),
  sameAs:    jsonb('same_as').notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('mza_slug_idx').on(t.slug),
]);

// 画像は Vercel Blob（public）。公開URLを知っていれば誰でも見られるため、記事に載せる画像以外は置かない。
// variants: [{ w, url }]（WebP。幅の小さい順）。url は最大幅の版。
export const magazineMedia = pgTable('magazine_media', {
  id:               serial('id').primaryKey(),
  pathname:         text('pathname').notNull(),
  url:              text('url').notNull(),
  variants:         jsonb('variants').notNull().default([]),
  width:            integer('width').notNull(),
  height:           integer('height').notNull(),
  bytes:            integer('bytes').notNull(),
  mime:             text('mime').notNull(),
  alt:              text('alt').notNull().default(''),
  caption:          text('caption'),
  originalFilename: text('original_filename'),
  createdAt:        timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt:        timestamp('deleted_at', { withTimezone: true }),
}, (t) => [
  index('mzm_created_at_idx').on(t.createdAt),
]);

export const magazineArticles = pgTable('magazine_articles', {
  id:                   serial('id').primaryKey(),
  slug:                 text('slug').notNull(),
  title:                text('title').notNull().default(''),
  seoTitle:             text('seo_title'),
  metaDescription:      text('meta_description'),
  excerpt:              text('excerpt'),
  contentJson:          jsonb('content_json').notNull(),
  contentSchemaVersion: integer('content_schema_version').notNull().default(1),
  contentText:          text('content_text').notNull().default(''),
  status:               text('status').notNull().default('draft'),
  publishedAt:          timestamp('published_at', { withTimezone: true }),
  contentUpdatedAt:     timestamp('content_updated_at', { withTimezone: true }),
  scheduledAt:          timestamp('scheduled_at', { withTimezone: true }),
  categoryId:           integer('category_id'),
  authorId:             integer('author_id'),
  eyecatchMediaId:      integer('eyecatch_media_id'),
  eyecatchUrl:          text('eyecatch_url'),
  eyecatchAlt:          text('eyecatch_alt'),
  ogImageUrl:           text('og_image_url'),
  isFeatured:           boolean('is_featured').notNull().default(false),
  featuredOrder:        integer('featured_order'),
  noindex:              boolean('noindex').notNull().default(false),
  primaryKeyword:       text('primary_keyword'),
  source:               text('source').notNull().default('manual'),
  aiMeta:               jsonb('ai_meta'),
  lockVersion:          integer('lock_version').notNull().default(1),
  createdAt:            timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:            timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt:            timestamp('deleted_at', { withTimezone: true }),
}, (t) => [
  uniqueIndex('mzar_slug_idx').on(t.slug),
  index('mzar_status_published_idx').on(t.status, t.publishedAt),
  index('mzar_category_idx').on(t.categoryId),
]);

// 公開済み記事のスラッグを変えたときの旧スラッグ（公開ページは旧URLから新URLへ恒久リダイレクトする）
export const magazineSlugRedirects = pgTable('magazine_slug_redirects', {
  oldSlug:   text('old_slug').primaryKey(),
  articleId: integer('article_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('mzsr_article_idx').on(t.articleId),
]);

// 記事の保存履歴（保存のたびに1件。記事ごとに新しい順で MAGAZINE_REVISION_KEEP 件まで残す）
export const magazineArticleRevisions = pgTable('magazine_article_revisions', {
  id:          serial('id').primaryKey(),
  articleId:   integer('article_id').notNull(),
  title:       text('title').notNull(),
  contentJson: jsonb('content_json').notNull(),
  lockVersion: integer('lock_version').notNull(),
  note:        text('note'),
  savedAt:     timestamp('saved_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('mzrv_article_idx').on(t.articleId, t.savedAt),
]);
