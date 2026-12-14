// 推しサーチ MAGAZINE のテーブル定義（DDL）の唯一の正本。
// - 本番: /admin/db-init（src/app/api/admin/db-init/route.ts）がこの配列を CREATE_STATEMENTS の後ろで実行する
// - 開発: scripts/magazine/db-setup.ts が db-guard で接続先を確認してから実行する
// - 記録: drizzle/0026_magazine.sql に同じ文を置く（src/lib/__tests__/magazine-ddl.test.ts で一致を確認）
// すべて CREATE ... IF NOT EXISTS / INSERT ... ON CONFLICT DO NOTHING のみ（既存テーブル・既存データには触れない）。
// Drizzle の定義は src/db/schema.ts の magazine* を参照。

export const MAGAZINE_TABLE_NAMES = [
  'magazine_categories',
  'magazine_authors',
  'magazine_media',
  'magazine_articles',
  'magazine_slug_redirects',
  'magazine_article_revisions',
] as const;

export const MAGAZINE_DDL: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS magazine_categories (
  id               SERIAL PRIMARY KEY,
  slug             TEXT NOT NULL,
  name             TEXT NOT NULL,
  description      TEXT,
  seo_title        TEXT,
  meta_description TEXT,
  sort_order       INTEGER NOT NULL DEFAULT 0,
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS mzc_slug_idx ON magazine_categories (slug)`,

  `CREATE TABLE IF NOT EXISTS magazine_authors (
  id         SERIAL PRIMARY KEY,
  slug       TEXT NOT NULL,
  name       TEXT NOT NULL,
  role       TEXT,
  bio        TEXT,
  avatar_url TEXT,
  same_as    JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS mza_slug_idx ON magazine_authors (slug)`,
  `INSERT INTO magazine_authors (slug, name, role, bio) VALUES ('editorial', '推しサーチ編集部', '編集部', '推し活に役立つ情報を、公式情報の確認をもとにお届けします。') ON CONFLICT (slug) DO NOTHING`,

  `CREATE TABLE IF NOT EXISTS magazine_media (
  id                SERIAL PRIMARY KEY,
  pathname          TEXT NOT NULL,
  url               TEXT NOT NULL,
  variants          JSONB NOT NULL DEFAULT '[]',
  width             INTEGER NOT NULL,
  height            INTEGER NOT NULL,
  bytes             INTEGER NOT NULL,
  mime              TEXT NOT NULL,
  alt               TEXT NOT NULL DEFAULT '',
  caption           TEXT,
  original_filename TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at        TIMESTAMPTZ
)`,
  `CREATE INDEX IF NOT EXISTS mzm_created_at_idx ON magazine_media (created_at)`,

  `CREATE TABLE IF NOT EXISTS magazine_articles (
  id                     SERIAL PRIMARY KEY,
  slug                   TEXT NOT NULL,
  title                  TEXT NOT NULL DEFAULT '',
  seo_title              TEXT,
  meta_description       TEXT,
  excerpt                TEXT,
  content_json           JSONB NOT NULL,
  content_schema_version INTEGER NOT NULL DEFAULT 1,
  content_text           TEXT NOT NULL DEFAULT '',
  status                 TEXT NOT NULL DEFAULT 'draft',
  published_at           TIMESTAMPTZ,
  content_updated_at     TIMESTAMPTZ,
  scheduled_at           TIMESTAMPTZ,
  category_id            INTEGER,
  author_id              INTEGER,
  eyecatch_media_id      INTEGER,
  eyecatch_url           TEXT,
  eyecatch_alt           TEXT,
  og_image_url           TEXT,
  is_featured            BOOLEAN NOT NULL DEFAULT FALSE,
  featured_order         INTEGER,
  noindex                BOOLEAN NOT NULL DEFAULT FALSE,
  primary_keyword        TEXT,
  source                 TEXT NOT NULL DEFAULT 'manual',
  ai_meta                JSONB,
  lock_version           INTEGER NOT NULL DEFAULT 1,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at             TIMESTAMPTZ
)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS mzar_slug_idx ON magazine_articles (slug)`,
  `CREATE INDEX IF NOT EXISTS mzar_status_published_idx ON magazine_articles (status, published_at)`,
  `CREATE INDEX IF NOT EXISTS mzar_category_idx ON magazine_articles (category_id)`,

  `CREATE TABLE IF NOT EXISTS magazine_slug_redirects (
  old_slug   TEXT PRIMARY KEY,
  article_id INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`,
  `CREATE INDEX IF NOT EXISTS mzsr_article_idx ON magazine_slug_redirects (article_id)`,

  `CREATE TABLE IF NOT EXISTS magazine_article_revisions (
  id           SERIAL PRIMARY KEY,
  article_id   INTEGER NOT NULL,
  title        TEXT NOT NULL,
  content_json JSONB NOT NULL,
  lock_version INTEGER NOT NULL,
  note         TEXT,
  saved_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
)`,
  `CREATE INDEX IF NOT EXISTS mzrv_article_idx ON magazine_article_revisions (article_id, saved_at)`,
];
