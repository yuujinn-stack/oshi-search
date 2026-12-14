import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db, neonSql } from '@/db/client';
import { MAGAZINE_DDL, MAGAZINE_TABLE_NAMES } from '@/lib/magazine/ddl';
import { checkMagazineDbTarget } from '@/lib/magazine/db-guard';

export const dynamic = 'force-dynamic';

// ── CREATE TABLE IF NOT EXISTS ────────────────────────────────────────────────
const CREATE_STATEMENTS = [
  sql`CREATE TABLE IF NOT EXISTS persons (
    name                TEXT PRIMARY KEY,
    group_name          TEXT NOT NULL DEFAULT '',
    genre               TEXT NOT NULL DEFAULT '坂道',
    aliases             JSONB NOT NULL DEFAULT '[]',
    tmdb_person_id      INTEGER,
    description         TEXT,
    source              TEXT NOT NULL DEFAULT 'static',
    data_fetch_status   TEXT NOT NULL DEFAULT 'not_started',
    last_data_fetched_at TIMESTAMPTZ,
    data_fetch_error    TEXT,
    imported_at         TIMESTAMPTZ,
    published_at        TIMESTAMPTZ,
    config              JSONB NOT NULL DEFAULT '{}',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  sql`CREATE TABLE IF NOT EXISTS person_meta (
    person_name         TEXT PRIMARY KEY,
    activity_status     TEXT,
    generation          TEXT,
    titles              JSONB,
    current_group_name  TEXT,
    joined_at           TEXT,
    left_at             TEXT,
    former_group_names  JSONB,
    membership_note     TEXT,
    primary_genre       TEXT,
    genres              JSONB,
    public_roles        JSONB,
    awards              JSONB,
    career_status       TEXT,
    role_note           TEXT,
    memo                TEXT,
    priority            TEXT,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  sql`CREATE TABLE IF NOT EXISTS group_meta (
    group_name      TEXT PRIMARY KEY,
    slug            TEXT NOT NULL DEFAULT '',
    activity_status TEXT NOT NULL DEFAULT 'unknown',
    formed_at       TEXT,
    ended_at        TEXT,
    renamed_from    TEXT,
    renamed_to      TEXT,
    former_names    JSONB NOT NULL DEFAULT '[]',
    official_site   TEXT,
    note            TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  sql`CREATE TABLE IF NOT EXISTS vod_providers (
    slug       TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    logo_url   TEXT NOT NULL DEFAULT '',
    is_active  BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  sql`CREATE TABLE IF NOT EXISTS works (
    id               TEXT NOT NULL,
    person_name      TEXT NOT NULL,
    title            TEXT NOT NULL,
    original_title   TEXT,
    normalized_title TEXT NOT NULL DEFAULT '',
    type             TEXT NOT NULL,
    tmdb_id          INTEGER,
    source           TEXT NOT NULL,
    release_year     INTEGER,
    role_name        TEXT,
    overview         TEXT,
    poster_url       TEXT,
    confidence_score NUMERIC NOT NULL DEFAULT 0,
    status           TEXT NOT NULL DEFAULT 'needs_review',
    deleted          BOOLEAN NOT NULL DEFAULT FALSE,
    deleted_at       TIMESTAMPTZ,
    deleted_by       TEXT,
    checked_at       TIMESTAMPTZ,
    ai_data          JSONB NOT NULL DEFAULT '{}',
    vod_data         JSONB NOT NULL DEFAULT '{}',
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (person_name, id)
  )`,
  sql`CREATE INDEX IF NOT EXISTS works_status_idx ON works (status)`,
  sql`CREATE TABLE IF NOT EXISTS products (
    person_name TEXT NOT NULL,
    category    TEXT NOT NULL,
    fetched_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    items       JSONB NOT NULL DEFAULT '[]',
    PRIMARY KEY (person_name, category)
  )`,
  sql`CREATE INDEX IF NOT EXISTS products_person_name_idx ON products (person_name)`,
  sql`CREATE TABLE IF NOT EXISTS verdicts (
    person_name    TEXT NOT NULL,
    product_id     TEXT NOT NULL,
    verdict        TEXT NOT NULL,
    score          NUMERIC NOT NULL DEFAULT 0,
    source         TEXT NOT NULL,
    reason         TEXT,
    prompt_version TEXT,
    judged_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (person_name, product_id)
  )`,
  sql`CREATE INDEX IF NOT EXISTS verdicts_person_name_idx ON verdicts (person_name)`,
  sql`CREATE TABLE IF NOT EXISTS batch_lock (
    lock_key     TEXT PRIMARY KEY NOT NULL,
    owner_id     TEXT NOT NULL,
    status       TEXT NOT NULL DEFAULT 'running',
    acquired_at  TIMESTAMPTZ NOT NULL,
    heartbeat_at TIMESTAMPTZ NOT NULL,
    expires_at   TIMESTAMPTZ NOT NULL
  )`,
  // ── 価格の確認待ちと承認・却下の履歴（drizzle/0020_price_reviews.sql）──────
  sql`CREATE TABLE IF NOT EXISTS price_reviews (
    id             SERIAL PRIMARY KEY,
    person_name    TEXT NOT NULL,
    category       TEXT NOT NULL,
    item_id        TEXT NOT NULL,
    previous_price INTEGER NOT NULL,
    fetched_price  INTEGER NOT NULL,
    change_rate    DOUBLE PRECISION,
    reason         TEXT NOT NULL,
    fetched_at_ms  BIGINT NOT NULL,
    item_identity  JSONB NOT NULL,
    item_title     TEXT,
    status         TEXT NOT NULL DEFAULT 'pending',
    first_seen_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    decided_by     TEXT,
    decided_at     TIMESTAMPTZ
  )`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS price_reviews_proposal_idx ON price_reviews (person_name, category, item_id, previous_price, fetched_price)`,
  sql`CREATE INDEX IF NOT EXISTS price_reviews_status_idx ON price_reviews (status, fetched_at_ms)`,
  sql`CREATE TABLE IF NOT EXISTS price_review_logs (
    id             SERIAL PRIMARY KEY,
    review_id      INTEGER NOT NULL,
    person_name    TEXT NOT NULL,
    category       TEXT NOT NULL,
    item_id        TEXT NOT NULL,
    item_title     TEXT,
    previous_price INTEGER NOT NULL,
    fetched_price  INTEGER NOT NULL,
    action         TEXT NOT NULL,
    performed_by   TEXT NOT NULL,
    note           TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  sql`CREATE INDEX IF NOT EXISTS price_review_logs_created_at_idx ON price_review_logs (created_at)`,
  // ── 人物とグループの所属履歴（drizzle/0021_person_group_memberships.sql）──────
  sql`CREATE TABLE IF NOT EXISTS person_group_memberships (
    id              SERIAL PRIMARY KEY,
    person_name     TEXT NOT NULL,
    group_name      TEXT NOT NULL,
    activity_status TEXT NOT NULL,
    joined_at       TEXT,
    left_at         TEXT,
    note            TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS pgm_person_group_idx ON person_group_memberships (person_name, group_name)`,
  sql`CREATE INDEX IF NOT EXISTS pgm_group_idx ON person_group_memberships (group_name)`,
  sql`CREATE TABLE IF NOT EXISTS work_status_history (
    id               SERIAL PRIMARY KEY,
    person_name      TEXT NOT NULL,
    work_id          TEXT NOT NULL,
    title            TEXT NOT NULL,
    work_source      TEXT NOT NULL,
    previous_status  TEXT NOT NULL,
    new_status       TEXT NOT NULL,
    changed_by       TEXT NOT NULL,
    reason           TEXT,
    idempotency_key  TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  sql`CREATE INDEX IF NOT EXISTS wsh_person_work_idx ON work_status_history (person_name, work_id)`,
  sql`CREATE INDEX IF NOT EXISTS wsh_idempotency_idx ON work_status_history (idempotency_key)`,
  sql`CREATE INDEX IF NOT EXISTS wsh_created_at_idx ON work_status_history (created_at)`,
  sql`CREATE TABLE IF NOT EXISTS vod_recheck_logs (
    id                     SERIAL PRIMARY KEY,
    person_name            TEXT NOT NULL,
    work_id                TEXT NOT NULL,
    action                 TEXT NOT NULL,
    performed_by           TEXT NOT NULL,
    note                   TEXT,
    updated_provider_count INTEGER,
    active_count_before    INTEGER,
    active_count_after     INTEGER,
    unknown_count_before   INTEGER,
    unknown_count_after    INTEGER,
    vod_check_status_after TEXT,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  sql`CREATE INDEX IF NOT EXISTS vrl_person_work_idx ON vod_recheck_logs (person_name, work_id)`,
  sql`CREATE INDEX IF NOT EXISTS vrl_created_at_idx ON vod_recheck_logs (created_at)`,
  sql`CREATE TABLE IF NOT EXISTS photobook_settings (
    person_name            TEXT NOT NULL,
    product_id             TEXT NOT NULL,
    source_category        TEXT,
    status                 TEXT NOT NULL DEFAULT 'auto',
    published              BOOLEAN NOT NULL DEFAULT TRUE,
    home_state             TEXT NOT NULL DEFAULT 'auto',
    home_pinned_position   INTEGER,
    sort_order             INTEGER,
    dedup_group_override   TEXT,
    force_representative   BOOLEAN NOT NULL DEFAULT FALSE,
    note                   TEXT,
    updated_by             TEXT,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (person_name, product_id)
  )`,
  sql`CREATE INDEX IF NOT EXISTS pbs_status_idx ON photobook_settings (status)`,
  sql`CREATE INDEX IF NOT EXISTS pbs_home_state_idx ON photobook_settings (home_state)`,
  sql`CREATE TABLE IF NOT EXISTS affiliate_programs (
    id                       SERIAL PRIMARY KEY,
    vod_service              TEXT NOT NULL,
    asp_name                 TEXT NOT NULL,
    program_name             TEXT NOT NULL,
    status                   TEXT NOT NULL DEFAULT 'active',
    rules_note               TEXT,
    direct_url_allowed       BOOLEAN NOT NULL DEFAULT TRUE,
    custom_creative_allowed  BOOLEAN NOT NULL DEFAULT TRUE,
    is_active                BOOLEAN NOT NULL DEFAULT TRUE,
    created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  sql`CREATE INDEX IF NOT EXISTS ap_vod_service_idx ON affiliate_programs (vod_service)`,
  sql`CREATE INDEX IF NOT EXISTS ap_is_active_idx ON affiliate_programs (is_active)`,
  sql`CREATE TABLE IF NOT EXISTS affiliate_creatives (
    id               SERIAL PRIMARY KEY,
    program_id       INTEGER NOT NULL,
    name             TEXT NOT NULL,
    type             TEXT NOT NULL,
    raw_code         TEXT,
    destination_url  TEXT,
    image_url        TEXT,
    alt_text         TEXT,
    width            INTEGER,
    height           INTEGER,
    device           TEXT NOT NULL DEFAULT 'all',
    priority         INTEGER NOT NULL DEFAULT 0,
    is_active        BOOLEAN NOT NULL DEFAULT TRUE,
    starts_at        TIMESTAMPTZ,
    ends_at          TIMESTAMPTZ,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  sql`CREATE INDEX IF NOT EXISTS ac_program_id_idx ON affiliate_creatives (program_id)`,
  sql`CREATE INDEX IF NOT EXISTS ac_is_active_idx ON affiliate_creatives (is_active)`,
  sql`CREATE TABLE IF NOT EXISTS affiliate_placements (
    id           SERIAL PRIMARY KEY,
    creative_id  INTEGER NOT NULL,
    slot_key     TEXT NOT NULL,
    is_active    BOOLEAN NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  sql`CREATE INDEX IF NOT EXISTS apl_creative_id_idx ON affiliate_placements (creative_id)`,
  sql`CREATE INDEX IF NOT EXISTS apl_slot_key_idx ON affiliate_placements (slot_key)`,
  // ── 推し活サービスのアフィリエイト（drizzle/0023_oshikatsu_affiliates.sql）。VOD用の affiliate_* とは別テーブル ──
  sql`CREATE TABLE IF NOT EXISTS oshikatsu_affiliate_services (
    id                  SERIAL PRIMARY KEY,
    service_key         TEXT NOT NULL,
    service_name        TEXT NOT NULL,
    category            TEXT NOT NULL,
    asp_id              TEXT NOT NULL,
    program_id          TEXT,
    official_url        TEXT NOT NULL,
    partnership_status  TEXT NOT NULL DEFAULT 'pending',
    is_ad_enabled       BOOLEAN NOT NULL DEFAULT FALSE,
    note                TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS oas_service_key_idx ON oshikatsu_affiliate_services (service_key)`,
  sql`CREATE INDEX IF NOT EXISTS oas_category_idx ON oshikatsu_affiliate_services (category)`,
  sql`CREATE TABLE IF NOT EXISTS oshikatsu_affiliate_creatives (
    id          SERIAL PRIMARY KEY,
    service_id  INTEGER NOT NULL,
    name        TEXT NOT NULL,
    kind        TEXT NOT NULL,
    ad_html     TEXT NOT NULL,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order  INTEGER NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  sql`CREATE INDEX IF NOT EXISTS oac_service_id_idx ON oshikatsu_affiliate_creatives (service_id)`,
  // ── サイト全体の表示設定（drizzle/0025_site_settings.sql）。作品画像の表示方式など ──
  sql`CREATE TABLE IF NOT EXISTS site_settings (
    key         TEXT PRIMARY KEY,
    value       TEXT NOT NULL,
    updated_by  TEXT,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  sql`CREATE TABLE IF NOT EXISTS instagram_posts (
    id             SERIAL PRIMARY KEY,
    person_name    TEXT NOT NULL,
    media_id       TEXT NOT NULL,
    image_urls     JSONB NOT NULL DEFAULT '[]',
    caption        TEXT NOT NULL DEFAULT '',
    published_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  sql`CREATE INDEX IF NOT EXISTS ip_person_name_idx ON instagram_posts (person_name)`,
  sql`CREATE INDEX IF NOT EXISTS ip_published_at_idx ON instagram_posts (published_at)`,
  sql`CREATE TABLE IF NOT EXISTS instagram_post_schedules (
    id                     SERIAL PRIMARY KEY,
    person_id              TEXT NOT NULL,
    person_name            TEXT NOT NULL,
    template_id            TEXT NOT NULL DEFAULT 'default-person',
    scheduled_at           TIMESTAMPTZ NOT NULL,
    status                 TEXT NOT NULL DEFAULT 'draft',
    caption                TEXT NOT NULL DEFAULT '',
    hashtags               TEXT NOT NULL DEFAULT '',
    image_urls             JSONB NOT NULL DEFAULT '[]',
    media_id               TEXT,
    published_at           TIMESTAMPTZ,
    error_message          TEXT,
    attempts               INTEGER NOT NULL DEFAULT 0,
    processing_started_at  TIMESTAMPTZ,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  sql`CREATE INDEX IF NOT EXISTS ips_status_scheduled_at_idx ON instagram_post_schedules (status, scheduled_at)`,
  sql`CREATE INDEX IF NOT EXISTS ips_person_id_idx ON instagram_post_schedules (person_id)`,
  sql`CREATE TABLE IF NOT EXISTS instagram_admin_notifications (
    id           SERIAL PRIMARY KEY,
    schedule_id  INTEGER NOT NULL,
    event_key    TEXT NOT NULL,
    status       TEXT NOT NULL,
    is_read      BOOLEAN NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read_at      TIMESTAMPTZ
  )`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS ian_event_key_idx ON instagram_admin_notifications (event_key)`,
  sql`CREATE INDEX IF NOT EXISTS ian_schedule_id_idx ON instagram_admin_notifications (schedule_id)`,
  sql`CREATE INDEX IF NOT EXISTS ian_is_read_idx ON instagram_admin_notifications (is_read)`,
  // ── 動画生成（/admin/video-maker、drizzle/0013_video_generation_jobs.sql）──
  sql`CREATE TABLE IF NOT EXISTS video_generation_jobs (
  id                 TEXT PRIMARY KEY,
  batch_id           TEXT,
  retry_of_job_id    TEXT,
  person_name        TEXT NOT NULL,
  person_slug        TEXT,
  template_id        TEXT NOT NULL,
  template_version   INTEGER,
  narration_mode     TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'queued',
  attempts           INTEGER NOT NULL DEFAULT 0,
  progress_step      INTEGER,
  progress_total     INTEGER,
  progress_label     TEXT,
  worker_id          TEXT,
  heartbeat_at       TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at         TIMESTAMPTZ,
  completed_at       TIMESTAMPTZ,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  error_step         TEXT,
  error_message      TEXT,
  video_url          TEXT,
  video_pathname     TEXT,
  video_size_bytes   INTEGER,
  duration_sec       DOUBLE PRECISION,
  qa_status          TEXT,
  qa_warnings        JSONB,
  qa_report          JSONB,
  post_texts         JSONB,
  narration_script   TEXT,
  result             JSONB,
  worker_export_dir  TEXT
)`,
  sql`CREATE INDEX IF NOT EXISTS vgj_status_created_at_idx ON video_generation_jobs (status, created_at)`,
  sql`CREATE INDEX IF NOT EXISTS vgj_batch_id_idx ON video_generation_jobs (batch_id)`,
  sql`CREATE INDEX IF NOT EXISTS vgj_person_name_idx ON video_generation_jobs (person_name)`,
  sql`CREATE TABLE IF NOT EXISTS video_workers (
  worker_id     TEXT PRIMARY KEY,
  last_seen_at  TIMESTAMPTZ NOT NULL,
  version       TEXT,
  templates     JSONB NOT NULL DEFAULT '[]',
  persons       JSONB NOT NULL DEFAULT '[]',
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`,
  // ── 動画「まず見る3作」の台本準備（drizzle/0017_video_script_prep.sql）────────
  sql`CREATE TABLE IF NOT EXISTS pronunciation_readings (
    id           SERIAL PRIMARY KEY,
    source_text  TEXT NOT NULL,
    reading      TEXT NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS pronunciation_readings_source_text_idx ON pronunciation_readings (source_text)`,
  sql`CREATE TABLE IF NOT EXISTS video_script_requests (
    id            SERIAL PRIMARY KEY,
    template_id   TEXT NOT NULL,
    action        TEXT NOT NULL,
    person_name   TEXT,
    requested_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    handled_at    TIMESTAMPTZ
  )`,
  sql`CREATE INDEX IF NOT EXISTS video_script_requests_pending_idx ON video_script_requests (handled_at, requested_at)`,
];

// ── ALTER TABLE ADD COLUMN IF NOT EXISTS ─────────────────────────────────────
// 既存テーブルに後から追加されたカラムを安全に追加する。
// DROP / TRUNCATE / DELETE は一切使わない。既存データは変更しない。
// すべて NULLABLE または DEFAULT 付きのため既存行に影響なし。
const ALTER_STATEMENTS = [
  // ── persons ────────────────────────────────────────────────────────────────
  sql.raw(`ALTER TABLE persons ADD COLUMN IF NOT EXISTS group_name TEXT NOT NULL DEFAULT ''`),
  sql.raw(`ALTER TABLE persons ADD COLUMN IF NOT EXISTS genre TEXT NOT NULL DEFAULT '坂道'`),
  sql.raw(`ALTER TABLE persons ADD COLUMN IF NOT EXISTS aliases JSONB NOT NULL DEFAULT '[]'`),
  sql.raw(`ALTER TABLE persons ADD COLUMN IF NOT EXISTS tmdb_person_id INTEGER`),
  sql.raw(`ALTER TABLE persons ADD COLUMN IF NOT EXISTS description TEXT`),
  sql.raw(`ALTER TABLE persons ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'static'`),
  sql.raw(`ALTER TABLE persons ADD COLUMN IF NOT EXISTS data_fetch_status TEXT NOT NULL DEFAULT 'not_started'`),
  sql.raw(`ALTER TABLE persons ADD COLUMN IF NOT EXISTS last_data_fetched_at TIMESTAMPTZ`),
  sql.raw(`ALTER TABLE persons ADD COLUMN IF NOT EXISTS data_fetch_error TEXT`),
  sql.raw(`ALTER TABLE persons ADD COLUMN IF NOT EXISTS imported_at TIMESTAMPTZ`),
  sql.raw(`ALTER TABLE persons ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ`),
  sql.raw(`ALTER TABLE persons ADD COLUMN IF NOT EXISTS config JSONB NOT NULL DEFAULT '{}'`),
  sql.raw(`ALTER TABLE persons ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`),
  sql.raw(`ALTER TABLE persons ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`),

  // ── person_meta ────────────────────────────────────────────────────────────
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS activity_status TEXT`),
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS generation TEXT`),
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS titles JSONB`),
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS current_group_name TEXT`),
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS joined_at TEXT`),
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS left_at TEXT`),
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS former_group_names JSONB`),
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS membership_note TEXT`),
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS primary_genre TEXT`),
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS genres JSONB`),
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS public_roles JSONB`),
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS awards JSONB`),
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS career_status TEXT`),
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS role_note TEXT`),
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS memo TEXT`),
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS priority TEXT`),
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS gender TEXT`),
  sql.raw(`ALTER TABLE person_meta ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`),

  // ── group_meta ─────────────────────────────────────────────────────────────
  sql.raw(`ALTER TABLE group_meta ADD COLUMN IF NOT EXISTS slug TEXT NOT NULL DEFAULT ''`),
  sql.raw(`ALTER TABLE group_meta ADD COLUMN IF NOT EXISTS activity_status TEXT NOT NULL DEFAULT 'unknown'`),
  sql.raw(`ALTER TABLE group_meta ADD COLUMN IF NOT EXISTS formed_at TEXT`),
  sql.raw(`ALTER TABLE group_meta ADD COLUMN IF NOT EXISTS ended_at TEXT`),
  sql.raw(`ALTER TABLE group_meta ADD COLUMN IF NOT EXISTS renamed_from TEXT`),
  sql.raw(`ALTER TABLE group_meta ADD COLUMN IF NOT EXISTS renamed_to TEXT`),
  sql.raw(`ALTER TABLE group_meta ADD COLUMN IF NOT EXISTS former_names JSONB NOT NULL DEFAULT '[]'`),
  sql.raw(`ALTER TABLE group_meta ADD COLUMN IF NOT EXISTS official_site TEXT`),
  sql.raw(`ALTER TABLE group_meta ADD COLUMN IF NOT EXISTS note TEXT`),
  sql.raw(`ALTER TABLE group_meta ADD COLUMN IF NOT EXISTS gender TEXT`),
  // トップページ「グループで探す」の分類（管理画面で手動設定。既存行は NULL のまま＝従来の一覧で判定）
  sql.raw(`ALTER TABLE group_meta ADD COLUMN IF NOT EXISTS home_category TEXT`),
  sql.raw(`ALTER TABLE group_meta ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`),
  sql.raw(`ALTER TABLE group_meta ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`),

  // ── vod_providers ──────────────────────────────────────────────────────────
  sql.raw(`ALTER TABLE vod_providers ADD COLUMN IF NOT EXISTS name TEXT NOT NULL DEFAULT ''`),
  sql.raw(`ALTER TABLE vod_providers ADD COLUMN IF NOT EXISTS logo_url TEXT NOT NULL DEFAULT ''`),
  sql.raw(`ALTER TABLE vod_providers ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE`),
  sql.raw(`ALTER TABLE vod_providers ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`),
  sql.raw(`ALTER TABLE vod_providers ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`),

  // ── works ──────────────────────────────────────────────────────────────────
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS original_title TEXT`),
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS normalized_title TEXT NOT NULL DEFAULT ''`),
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS tmdb_id INTEGER`),
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS release_year INTEGER`),
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS role_name TEXT`),
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS overview TEXT`),
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS poster_url TEXT`),
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS manual_image_url TEXT`),
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS confidence_score NUMERIC NOT NULL DEFAULT 0`),
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'needs_review'`),
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS deleted BOOLEAN NOT NULL DEFAULT FALSE`),
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ`),
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS deleted_by TEXT`),
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS checked_at TIMESTAMPTZ`),
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS ai_data JSONB NOT NULL DEFAULT '{}'`),
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS vod_data JSONB NOT NULL DEFAULT '{}'`),
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`),
  sql.raw(`ALTER TABLE works ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`),

  // ── verdicts ───────────────────────────────────────────────────────────────
  sql.raw(`ALTER TABLE verdicts ADD COLUMN IF NOT EXISTS reason TEXT`),
  sql.raw(`ALTER TABLE verdicts ADD COLUMN IF NOT EXISTS prompt_version TEXT`),
  sql.raw(`ALTER TABLE verdicts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`),

  // ── video_workers（drizzle/0014_video_workers_capcut_store.sql）────────────
  sql.raw(`ALTER TABLE video_workers ADD COLUMN IF NOT EXISTS capcut_store JSONB`),
  sql.raw(`ALTER TABLE video_workers ADD COLUMN IF NOT EXISTS capcut_prepare_requests JSONB`),

  // ── video_generation_jobs（drizzle/0018_video_generation_jobs_template_input.sql）─
  sql.raw(`ALTER TABLE video_generation_jobs ADD COLUMN IF NOT EXISTS template_input JSONB`),

  // ── oshikatsu_affiliate_services（drizzle/0024_oshikatsu_affiliate_checked_at.sql）──
  sql.raw(`ALTER TABLE oshikatsu_affiliate_services ADD COLUMN IF NOT EXISTS checked_at TIMESTAMPTZ`),

  // ── instagram_post_schedules（drizzle/0016_instagram_post_schedules_reel.sql）─
  sql.raw(`ALTER TABLE instagram_post_schedules ADD COLUMN IF NOT EXISTS media_type TEXT NOT NULL DEFAULT 'CAROUSEL'`),
  sql.raw(`ALTER TABLE instagram_post_schedules ADD COLUMN IF NOT EXISTS video_url TEXT`),
  sql.raw(`ALTER TABLE instagram_post_schedules ADD COLUMN IF NOT EXISTS video_generation_job_id TEXT`),
  sql.raw(`ALTER TABLE instagram_post_schedules ADD COLUMN IF NOT EXISTS ig_container_id TEXT`),
  sql.raw(`ALTER TABLE instagram_post_schedules ADD COLUMN IF NOT EXISTS container_created_at TIMESTAMPTZ`),
  sql.raw(`ALTER TABLE instagram_post_schedules ADD COLUMN IF NOT EXISTS permalink TEXT`),
  sql.raw(`CREATE UNIQUE INDEX IF NOT EXISTS ips_video_job_active_idx ON instagram_post_schedules (video_generation_job_id) WHERE video_generation_job_id IS NOT NULL AND status <> 'cancelled'`),
];

const TABLE_NAMES = ['persons', 'person_meta', 'group_meta', 'vod_providers', 'works', 'products', 'verdicts', 'batch_lock', 'work_status_history', 'vod_recheck_logs', 'photobook_settings', 'affiliate_programs', 'affiliate_creatives', 'affiliate_placements', 'instagram_posts', 'instagram_post_schedules', 'instagram_admin_notifications', 'video_generation_jobs', 'video_workers', 'pronunciation_readings', 'video_script_requests'];

// 価格の確認待ち（drizzle/0020_price_reviews.sql）
TABLE_NAMES.push('price_reviews', 'price_review_logs');

// 人物とグループの所属履歴（drizzle/0021_person_group_memberships.sql）
TABLE_NAMES.push('person_group_memberships');

// 推し活サービスのアフィリエイト（drizzle/0023_oshikatsu_affiliates.sql）
TABLE_NAMES.push('oshikatsu_affiliate_services', 'oshikatsu_affiliate_creatives');

// サイト全体の表示設定（drizzle/0025_site_settings.sql）
TABLE_NAMES.push('site_settings');

// 推しサーチ MAGAZINE（drizzle/0026_magazine.sql・正本は src/lib/magazine/ddl.ts）
TABLE_NAMES.push(...MAGAZINE_TABLE_NAMES);

// drizzle/neon-http の db.execute() は fullResults: true で呼ばれるため
// 戻り値は { rows: Row[], fields: FieldDef[], ... } のオブジェクト。
// 直接配列として扱うと rows[0] が undefined になるため、.rows を明示的に取り出す。
type FullResult<T> = { rows: T[] };

async function getTableCounts(): Promise<Record<string, number | string>> {
  // neonSql で存在するテーブル名を先に取得する（array パラメータが使えるため安全）
  let existingTables: Set<string>;
  try {
    const rows = await neonSql`
      SELECT tablename::text AS tablename
      FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename = ANY(${TABLE_NAMES})
    `;
    existingTables = new Set(rows.map((r) => r.tablename as string));
  } catch {
    existingTables = new Set();
  }

  const counts: Record<string, number | string> = {};
  for (const t of TABLE_NAMES) {
    // テーブルが存在しない場合は「未作成」と表示
    if (!existingTables.has(t)) {
      counts[t] = '未作成';
      continue;
    }
    try {
      // db.execute() の戻り値から .rows を取り出して件数を取得する
      const result = await db.execute(sql.raw(`SELECT COUNT(*) AS cnt FROM ${t}`));
      const rows = (result as unknown as FullResult<{ cnt: string | number }>).rows;
      counts[t] = Number(rows?.[0]?.cnt ?? 0);
    } catch {
      counts[t] = 'エラー';
    }
  }
  return counts;
}

// information_schema から各テーブルの実カラム一覧を取得する
// neonSql を使うことで戻り値を直接配列として扱える
async function getExistingColumns(): Promise<Record<string, string[]>> {
  try {
    const rows = await neonSql`
      SELECT table_name::text, column_name::text
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = ANY(${TABLE_NAMES})
      ORDER BY table_name, ordinal_position
    `;
    const map: Record<string, string[]> = {};
    for (const r of rows) {
      const tableName = r.table_name as string;
      const columnName = r.column_name as string;
      if (!map[tableName]) map[tableName] = [];
      map[tableName].push(columnName);
    }
    return map;
  } catch {
    return {};
  }
}

export async function GET() {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: 'DATABASE_URL not set' }, { status: 500 });
  }
  const [counts, columns] = await Promise.all([getTableCounts(), getExistingColumns()]);
  return NextResponse.json({ counts, columns });
}

export async function POST() {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: 'DATABASE_URL not set' }, { status: 500 });
  }

  const createErrors: string[] = [];
  for (const stmt of CREATE_STATEMENTS) {
    try {
      await db.execute(stmt);
    } catch (e) {
      createErrors.push(String(e).slice(0, 120));
    }
  }

  // 推しサーチ MAGAZINE（CREATE ... IF NOT EXISTS と著者の初期行の INSERT ... ON CONFLICT DO NOTHING のみ）
  // Preview も本番DBを共有しているため、本番DBへは本番デプロイからだけ作成する（src/lib/magazine/db-guard.ts）
  const magazineTarget = checkMagazineDbTarget(process.env.DATABASE_URL, process.env.VERCEL_ENV);
  if (!magazineTarget.ok) {
    createErrors.push(`MAGAZINE: ${magazineTarget.reason}`);
  } else {
    for (const stmt of MAGAZINE_DDL) {
      try {
        await db.execute(sql.raw(stmt));
      } catch (e) {
        createErrors.push(String(e).slice(0, 120));
      }
    }
  }

  const alterErrors: string[] = [];
  for (const stmt of ALTER_STATEMENTS) {
    try {
      await db.execute(stmt);
    } catch (e) {
      // カラムが既に存在する場合は IF NOT EXISTS で無視されるため、ここに来るのは本当のエラーのみ
      alterErrors.push(String(e).slice(0, 120));
    }
  }

  const counts = await getTableCounts();
  return NextResponse.json({
    ok:           createErrors.length === 0 && alterErrors.length === 0,
    createErrors,
    alterErrors,
    counts,
  });
}
