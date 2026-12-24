import 'server-only';
// 推しサーチ MAGAZINE：管理画面用の読み書き（記事・カテゴリー・著者・画像・履歴）。
// - 書き込みは必ず assertMagazineDbWritable()（本番DBへの誤書き込み防止）を通す
// - 記事の更新は lock_version による楽観ロック（別のタブ・別の人の保存を上書きしない）
// - 記事の更新・スラッグ変更の記録・履歴の保存は db.batch（1つのトランザクション）でまとめて行う
// - 公開中・公開したことがある記事の更新後は revalidateMagazine() で公開ページのキャッシュを作り直す
import { and, asc, desc, eq, ilike, isNull, ne, or, sql, count } from 'drizzle-orm';
import { db } from '@/db/client';
import {
  magazineArticleRevisions,
  magazineArticles,
  magazineAuthors,
  magazineCategories,
  magazineMedia,
  magazineSlugRedirects,
} from '@/db/schema';
import { assertMagazineDbWritable } from './db-guard';
import { CONTENT_SCHEMA_VERSION, emptyDoc, validateArticleContent } from './content-schema';
import { externalAdKeys, externalAdWarnings } from './affiliates';
import { catalogByKey, getAdminExternalAdCatalog } from '@/server/magazine/external-ads';
import {
  checkPublishReadiness,
  newDraftSlug,
  type ArticlePatch,
  type ArticleStatus,
  type CategoryInput,
  type PublishCheckResult,
} from './article-input';
import { revalidateMagazine } from './revalidate';

export const MAGAZINE_REVISION_KEEP = 30;
export const DEFAULT_AUTHOR_SLUG = 'editorial';

export type MagazineArticleRow = typeof magazineArticles.$inferSelect;
export type MagazineCategoryRow = typeof magazineCategories.$inferSelect;
export type MagazineAuthorRow = typeof magazineAuthors.$inferSelect;
export type MagazineMediaRow = typeof magazineMedia.$inferSelect;

export class MagazineConflictError extends Error {
  constructor(message = 'ほかの画面で先に保存されています。再読み込みしてから編集してください') {
    super(message);
    this.name = 'MagazineConflictError';
  }
}
export class MagazineInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MagazineInputError';
  }
}

/** 一意制約違反か（Drizzle は元のエラーを cause に包むため、cause もたどる） */
export function isUniqueViolation(err: unknown): boolean {
  for (let e: unknown = err, i = 0; e && i < 5; e = (e as { cause?: unknown }).cause, i++) {
    const code = (e as { code?: unknown }).code;
    if (code === '23505') return true;
    if (String((e as { message?: unknown }).message ?? '').includes('duplicate key')) return true;
  }
  return false;
}

// ── 記事 ────────────────────────────────────────────────────────────────────
export interface AdminArticleListItem {
  id: number;
  slug: string;
  title: string;
  status: string;
  categoryId: number | null;
  publishedAt: Date | null;
  contentUpdatedAt: Date | null;
  updatedAt: Date;
  isFeatured: boolean;
  source: string;
  eyecatchUrl: string | null;
  textLength: number;
  /** 本文の広告ブロックの数 */
  adCount: number;
}

export async function listArticlesAdmin(filter: { status?: string; categoryId?: number; q?: string } = {}): Promise<AdminArticleListItem[]> {
  const conds = [isNull(magazineArticles.deletedAt)];
  if (filter.status) conds.push(eq(magazineArticles.status, filter.status));
  if (filter.categoryId) conds.push(eq(magazineArticles.categoryId, filter.categoryId));
  if (filter.q) {
    const like = `%${filter.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    conds.push(or(ilike(magazineArticles.title, like), ilike(magazineArticles.slug, like))!);
  }
  return db
    .select({
      id: magazineArticles.id,
      slug: magazineArticles.slug,
      title: magazineArticles.title,
      status: magazineArticles.status,
      categoryId: magazineArticles.categoryId,
      publishedAt: magazineArticles.publishedAt,
      contentUpdatedAt: magazineArticles.contentUpdatedAt,
      updatedAt: magazineArticles.updatedAt,
      isFeatured: magazineArticles.isFeatured,
      source: magazineArticles.source,
      eyecatchUrl: magazineArticles.eyecatchUrl,
      textLength: sql<number>`char_length(${magazineArticles.contentText})`.mapWith(Number),
      adCount: sql<number>`(SELECT COUNT(*) FROM jsonb_array_elements(CASE WHEN jsonb_typeof(${magazineArticles.contentJson}->'content') = 'array' THEN ${magazineArticles.contentJson}->'content' ELSE '[]'::jsonb END) AS e WHERE e->>'type' = 'mzAffiliate')`.mapWith(Number),
    })
    .from(magazineArticles)
    .where(and(...conds))
    .orderBy(desc(magazineArticles.updatedAt))
    .limit(500);
}

export async function getArticleAdmin(id: number): Promise<MagazineArticleRow | null> {
  const [row] = await db
    .select()
    .from(magazineArticles)
    .where(and(eq(magazineArticles.id, id), isNull(magazineArticles.deletedAt)));
  return row ?? null;
}

async function defaultAuthorId(): Promise<number | null> {
  const [a] = await db.select({ id: magazineAuthors.id }).from(magazineAuthors).where(eq(magazineAuthors.slug, DEFAULT_AUTHOR_SLUG));
  return a?.id ?? null;
}

export async function createArticle(input: { title?: string; categoryId?: number | null; source?: 'manual' | 'markdown' | 'ai' } = {}): Promise<MagazineArticleRow> {
  assertMagazineDbWritable();
  const authorId = await defaultAuthorId();
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const [row] = await db
        .insert(magazineArticles)
        .values({
          slug: newDraftSlug(),
          title: input.title?.trim().slice(0, 120) ?? '',
          contentJson: emptyDoc(),
          contentSchemaVersion: CONTENT_SCHEMA_VERSION,
          contentText: '',
          status: 'draft',
          categoryId: input.categoryId ?? null,
          authorId,
          source: input.source ?? 'manual',
        })
        .returning();
      return row;
    } catch (err) {
      if (!isUniqueViolation(err) || attempt === 2) throw err;
    }
  }
  throw new Error('記事を作成できませんでした');
}

/** スラッグがほかの記事（現在のスラッグ・旧スラッグ）で使われていないか */
async function assertSlugAvailable(articleId: number, slug: string): Promise<void> {
  const [other] = await db
    .select({ id: magazineArticles.id })
    .from(magazineArticles)
    .where(and(eq(magazineArticles.slug, slug), ne(magazineArticles.id, articleId)));
  if (other) throw new MagazineInputError(`スラッグ「${slug}」はほかの記事で使われています`);
  const [redirect] = await db
    .select({ articleId: magazineSlugRedirects.articleId })
    .from(magazineSlugRedirects)
    .where(eq(magazineSlugRedirects.oldSlug, slug));
  if (redirect && redirect.articleId !== articleId) {
    throw new MagazineInputError(`スラッグ「${slug}」はほかの記事の旧URLとして転送に使われています`);
  }
}

async function assertCategoryExists(id: number | null | undefined): Promise<void> {
  if (!id) return;
  const [c] = await db.select({ id: magazineCategories.id }).from(magazineCategories).where(eq(magazineCategories.id, id));
  if (!c) throw new MagazineInputError('カテゴリーが見つかりません');
}

/**
 * 記事を更新する（楽観ロック）。履歴を1件保存し、公開したことがある記事のスラッグ変更は旧スラッグを転送用に記録する。
 * @returns 更新後の行
 */
export async function updateArticle(
  id: number,
  lockVersion: number,
  patch: ArticlePatch,
  options: {
    bumpContentUpdatedAt?: boolean;
    revisionNote?: string;
    /** 自動保存（公開中の記事には書き込まない・履歴は10分に1件まで） */
    autosave?: boolean;
    /** アイキャッチから OGP 画像の URL を決める（undefined は変更なし）。Blob への書き込みを伴うため呼び出し側（API）から渡す */
    resolveOgImage?: (current: MagazineArticleRow, patch: ArticlePatch) => Promise<string | null | undefined>;
  } = {},
): Promise<MagazineArticleRow> {
  assertMagazineDbWritable();
  const current = await getArticleAdmin(id);
  if (!current) throw new MagazineInputError('記事が見つかりません');
  if (current.lockVersion !== lockVersion) throw new MagazineConflictError();
  if (options.autosave && current.status === 'published') {
    throw new MagazineInputError('公開中の記事は自動保存しません。「更新を保存」で保存してください');
  }

  const slugChanged = patch.slug !== undefined && patch.slug !== current.slug;
  if (slugChanged) await assertSlugAvailable(id, patch.slug!);
  if (patch.categoryId !== undefined) await assertCategoryExists(patch.categoryId);

  const now = new Date();
  const wasPublic = current.publishedAt !== null; // 一度でも公開した記事（URL が外部に出ている可能性がある）
  const set: Partial<typeof magazineArticles.$inferInsert> = {
    ...patch,
    lockVersion: lockVersion + 1,
    updatedAt: now,
  };
  if (patch.contentJson) set.contentSchemaVersion = CONTENT_SCHEMA_VERSION;
  if (options.bumpContentUpdatedAt && current.status === 'published' && !options.autosave) set.contentUpdatedAt = now;
  if (options.resolveOgImage) {
    const og = await options.resolveOgImage(current, patch);
    if (og !== undefined) set.ogImageUrl = og;
  }

  const updateQ = db
    .update(magazineArticles)
    .set(set)
    .where(and(
      eq(magazineArticles.id, id),
      eq(magazineArticles.lockVersion, lockVersion),
      isNull(magazineArticles.deletedAt),
      // 自動保存は、保存の直前に公開された記事にも書き込まない（公開中の記事を意図せず更新しない）
      ...(options.autosave ? [ne(magazineArticles.status, 'published')] : []),
    ))
    .returning();
  // 以降の文は「この更新が成功したとき（lock_version が +1 になったとき）」だけ効くように条件を付ける
  const updatedCond = sql`EXISTS (SELECT 1 FROM magazine_articles WHERE id = ${id} AND lock_version = ${lockVersion + 1})`;
  const contentForRevision = patch.contentJson ?? current.contentJson;
  const titleForRevision = patch.title ?? current.title;
  // 自動保存は、直近10分に履歴が無いときだけ履歴を残す（数秒ごとの保存で履歴30件が埋まらないように）
  const autosaveCond = options.autosave
    ? sql`AND NOT EXISTS (SELECT 1 FROM magazine_article_revisions WHERE article_id = ${id} AND saved_at > NOW() - INTERVAL '10 minutes')`
    : sql``;
  const revisionQ = db.execute(sql`
    INSERT INTO magazine_article_revisions (article_id, title, content_json, lock_version, note)
    SELECT ${id}, ${titleForRevision}, ${JSON.stringify(contentForRevision)}::jsonb, ${lockVersion + 1}, ${options.revisionNote ?? (options.autosave ? '自動保存' : null)}
    WHERE ${updatedCond} ${autosaveCond}`);
  const pruneQ = db.execute(sql`
    DELETE FROM magazine_article_revisions
    WHERE article_id = ${id} AND id NOT IN (
      SELECT id FROM magazine_article_revisions WHERE article_id = ${id} ORDER BY saved_at DESC, id DESC LIMIT ${MAGAZINE_REVISION_KEEP}
    )`);

  let results: unknown[];
  try {
    if (slugChanged) {
      const redirectQ = wasPublic
        ? db.execute(sql`
            INSERT INTO magazine_slug_redirects (old_slug, article_id)
            SELECT ${current.slug}, ${id} WHERE ${updatedCond}
            ON CONFLICT (old_slug) DO UPDATE SET article_id = EXCLUDED.article_id, created_at = NOW()`)
        : db.execute(sql`SELECT 1`);
      // 自分の旧スラッグに戻した場合は、その転送記録を消す（転送のループを作らない）
      const cleanupQ = db.execute(sql`DELETE FROM magazine_slug_redirects WHERE old_slug = ${patch.slug!} AND article_id = ${id}`);
      results = await db.batch([updateQ, redirectQ, cleanupQ, revisionQ, pruneQ]);
    } else {
      results = await db.batch([updateQ, revisionQ, pruneQ]);
    }
  } catch (err) {
    if (isUniqueViolation(err)) throw new MagazineInputError('スラッグがほかの記事と重複しています');
    throw err;
  }
  const [updated] = results[0] as MagazineArticleRow[];
  if (!updated) {
    if (options.autosave) throw new MagazineConflictError('記事が公開されたか、ほかの画面で先に保存されたため、自動保存を止めました。再読み込みしてください');
    throw new MagazineConflictError();
  }

  if (wasPublic) revalidateMagazine([current.slug, updated.slug]);
  return updated;
}

export async function getPublishCheck(row: MagazineArticleRow): Promise<PublishCheckResult> {
  const check = checkPublishReadiness({
    title: row.title,
    slug: row.slug,
    categoryId: row.categoryId,
    contentJson: row.contentJson,
    metaDescription: row.metaDescription,
    seoTitle: row.seoTitle,
    eyecatchUrl: row.eyecatchUrl,
    eyecatchAlt: row.eyecatchAlt,
  });
  // 推し活サービスのアフィリエイト管理（DB）の広告：本番で表示されないブロックを警告する（公開は止めない。承認・有効化されると自動で表示される）
  const v = validateArticleContent(row.contentJson);
  if (v.ok && externalAdKeys(v.doc.content).length > 0) {
    const catalog = await getAdminExternalAdCatalog();
    if (!catalog.ok) {
      check.warnings.push('推し活サービスの広告の登録状況を確認できませんでした（DB を読み取れません）');
    } else {
      check.warnings.push(...externalAdWarnings(v.doc.content, catalogByKey(catalog.ads)));
    }
  }
  return check;
}

/** 公開する（下書き・非公開 → 公開）。公開前チェックのエラーがあれば公開しない */
export async function publishArticle(id: number, lockVersion: number): Promise<{ row: MagazineArticleRow; check: PublishCheckResult }> {
  assertMagazineDbWritable();
  const current = await getArticleAdmin(id);
  if (!current) throw new MagazineInputError('記事が見つかりません');
  if (current.lockVersion !== lockVersion) throw new MagazineConflictError();
  const check = await getPublishCheck(current);
  if (check.errors.length > 0) throw new MagazineInputError(`公開できません:\n${check.errors.join('\n')}`);
  const now = new Date();
  const [row] = await db
    .update(magazineArticles)
    .set({
      status: 'published' satisfies ArticleStatus,
      publishedAt: current.publishedAt ?? now,
      contentUpdatedAt: current.contentUpdatedAt ?? now,
      lockVersion: lockVersion + 1,
      updatedAt: now,
    })
    .where(and(eq(magazineArticles.id, id), eq(magazineArticles.lockVersion, lockVersion), isNull(magazineArticles.deletedAt)))
    .returning();
  if (!row) throw new MagazineConflictError();
  revalidateMagazine([row.slug]);
  return { row, check };
}

/** 非公開にする（公開 → 非公開）。公開ページ・一覧・サイトマップから外れる */
export async function unpublishArticle(id: number, lockVersion: number): Promise<MagazineArticleRow> {
  assertMagazineDbWritable();
  const [row] = await db
    .update(magazineArticles)
    .set({ status: 'private' satisfies ArticleStatus, lockVersion: lockVersion + 1, updatedAt: new Date() })
    .where(and(
      eq(magazineArticles.id, id),
      eq(magazineArticles.lockVersion, lockVersion),
      eq(magazineArticles.status, 'published'),
      isNull(magazineArticles.deletedAt),
    ))
    .returning();
  if (!row) throw new MagazineConflictError('公開中の記事が見つからないか、ほかの画面で先に変更されています');
  revalidateMagazine([row.slug]);
  return row;
}

/** 削除（論理削除）。公開中の記事は先に非公開にする必要がある */
export async function deleteArticle(id: number, lockVersion: number): Promise<void> {
  assertMagazineDbWritable();
  const current = await getArticleAdmin(id);
  if (!current) throw new MagazineInputError('記事が見つかりません');
  if (current.status === 'published') throw new MagazineInputError('公開中の記事は削除できません。先に非公開にしてください');
  const [row] = await db
    .update(magazineArticles)
    .set({ deletedAt: new Date(), lockVersion: lockVersion + 1, updatedAt: new Date() })
    .where(and(eq(magazineArticles.id, id), eq(magazineArticles.lockVersion, lockVersion)))
    .returning({ id: magazineArticles.id });
  if (!row) throw new MagazineConflictError();
  if (current.publishedAt) revalidateMagazine([current.slug]);
}

export async function listRevisions(articleId: number) {
  return db
    .select({
      id: magazineArticleRevisions.id,
      title: magazineArticleRevisions.title,
      lockVersion: magazineArticleRevisions.lockVersion,
      note: magazineArticleRevisions.note,
      savedAt: magazineArticleRevisions.savedAt,
    })
    .from(magazineArticleRevisions)
    .where(eq(magazineArticleRevisions.articleId, articleId))
    .orderBy(desc(magazineArticleRevisions.savedAt), desc(magazineArticleRevisions.id));
}

export async function getRevision(articleId: number, revisionId: number) {
  const [r] = await db
    .select()
    .from(magazineArticleRevisions)
    .where(and(eq(magazineArticleRevisions.articleId, articleId), eq(magazineArticleRevisions.id, revisionId)));
  return r ?? null;
}

// ── カテゴリー ────────────────────────────────────────────────────────────────
export async function listCategoriesAdmin() {
  const rows = await db.select().from(magazineCategories).orderBy(asc(magazineCategories.sortOrder), asc(magazineCategories.id));
  const counts = await db
    .select({ categoryId: magazineArticles.categoryId, n: count() })
    .from(magazineArticles)
    .where(isNull(magazineArticles.deletedAt))
    .groupBy(magazineArticles.categoryId);
  const byId = new Map(counts.map((c) => [c.categoryId, Number(c.n)]));
  return rows.map((r) => ({ ...r, articleCount: byId.get(r.id) ?? 0 }));
}

export async function createCategory(input: CategoryInput): Promise<MagazineCategoryRow> {
  assertMagazineDbWritable();
  try {
    const [row] = await db.insert(magazineCategories).values(input).returning();
    revalidateMagazine();
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) throw new MagazineInputError(`スラッグ「${input.slug}」はすでに使われています`);
    throw err;
  }
}

export async function updateCategory(id: number, input: CategoryInput): Promise<MagazineCategoryRow> {
  assertMagazineDbWritable();
  try {
    const [row] = await db
      .update(magazineCategories)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(magazineCategories.id, id))
      .returning();
    if (!row) throw new MagazineInputError('カテゴリーが見つかりません');
    revalidateMagazine();
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) throw new MagazineInputError(`スラッグ「${input.slug}」はすでに使われています`);
    throw err;
  }
}

/** 記事が1件も無い（削除済みを除く）カテゴリーだけ削除できる */
export async function deleteCategory(id: number): Promise<void> {
  assertMagazineDbWritable();
  const [{ n }] = await db
    .select({ n: count() })
    .from(magazineArticles)
    .where(and(eq(magazineArticles.categoryId, id), isNull(magazineArticles.deletedAt)));
  if (Number(n) > 0) throw new MagazineInputError(`このカテゴリーには記事が ${n} 件あります。記事のカテゴリーを変えてから削除してください`);
  await db.delete(magazineCategories).where(eq(magazineCategories.id, id));
  revalidateMagazine();
}

// ── 著者 ────────────────────────────────────────────────────────────────────
export async function listAuthors(): Promise<MagazineAuthorRow[]> {
  return db.select().from(magazineAuthors).orderBy(asc(magazineAuthors.id));
}

// ── 画像 ────────────────────────────────────────────────────────────────────
export async function insertMedia(values: typeof magazineMedia.$inferInsert): Promise<MagazineMediaRow> {
  assertMagazineDbWritable();
  const [row] = await db.insert(magazineMedia).values(values).returning();
  return row;
}

export async function listMedia(limit = 60): Promise<MagazineMediaRow[]> {
  return db
    .select()
    .from(magazineMedia)
    .where(isNull(magazineMedia.deletedAt))
    .orderBy(desc(magazineMedia.createdAt))
    .limit(Math.min(200, Math.max(1, limit)));
}

export async function updateMediaText(id: number, alt: string, caption: string | null): Promise<MagazineMediaRow> {
  assertMagazineDbWritable();
  const [row] = await db
    .update(magazineMedia)
    .set({ alt: alt.slice(0, 200), caption: caption?.slice(0, 300) ?? null })
    .where(and(eq(magazineMedia.id, id), isNull(magazineMedia.deletedAt)))
    .returning();
  if (!row) throw new MagazineInputError('画像が見つかりません');
  return row;
}

/** 画像のファイル名（各サイズ共通の部分）。本文・履歴の JSON にこの文字列が含まれていれば「使われている」とみなす */
export function mediaUsageKey(pathname: string): string {
  const m = /^(.+)-\d+\.webp$/.exec(pathname);
  return m ? m[1] : pathname;
}

export interface MediaUsage {
  articles: { id: number; title: string; status: string; deleted: boolean; asEyecatch: boolean }[];
  revisionCount: number;
}

/**
 * 画像がどの記事（削除済みの記事を含む）・保存履歴で使われているか。
 * 本文・アイキャッチ・OGP・保存履歴の JSON を、画像のファイル名で探す（記事の JSON の画像 URL はこの文字列を必ず含む）。
 */
export async function getMediaUsage(rows: Pick<MagazineMediaRow, 'id' | 'pathname'>[]): Promise<Map<number, MediaUsage>> {
  const out = new Map<number, MediaUsage>(rows.map((r) => [r.id, { articles: [], revisionCount: 0 }]));
  if (rows.length === 0) return out;
  const keys = rows.map((r) => mediaUsageKey(r.pathname));
  const ids = rows.map((r) => r.id);
  const keyArr = sql`ARRAY[${sql.join(keys.map((k) => sql`${k}`), sql`, `)}]::text[]`;
  const idArr = sql`ARRAY[${sql.join(ids.map((i) => sql`${i}`), sql`, `)}]::int[]`;
  const [articleHits, revisionHits] = await Promise.all([
    db.execute(sql`
      SELECT k.media_id, a.id, a.title, a.status, (a.deleted_at IS NOT NULL) AS deleted, (a.eyecatch_media_id = k.media_id) AS as_eyecatch
      FROM unnest(${keyArr}, ${idArr}) AS k(key, media_id)
      JOIN magazine_articles a ON a.eyecatch_media_id = k.media_id
        OR position(k.key in a.content_json::text) > 0
        OR position(k.key in coalesce(a.eyecatch_url, '')) > 0
      ORDER BY a.id`),
    db.execute(sql`
      SELECT k.media_id, COUNT(r.id)::int AS n
      FROM unnest(${keyArr}, ${idArr}) AS k(key, media_id)
      JOIN magazine_article_revisions r ON position(k.key in r.content_json::text) > 0
      GROUP BY k.media_id`),
  ]);
  for (const h of articleHits.rows as { media_id: number; id: number; title: string; status: string; deleted: boolean; as_eyecatch: boolean }[]) {
    out.get(Number(h.media_id))?.articles.push({ id: Number(h.id), title: h.title, status: h.status, deleted: !!h.deleted, asEyecatch: !!h.as_eyecatch });
  }
  for (const h of revisionHits.rows as { media_id: number; n: number }[]) {
    const u = out.get(Number(h.media_id));
    if (u) u.revisionCount = Number(h.n);
  }
  return out;
}

export async function getMedia(id: number): Promise<MagazineMediaRow | null> {
  const [row] = await db.select().from(magazineMedia).where(and(eq(magazineMedia.id, id), isNull(magazineMedia.deletedAt)));
  return row ?? null;
}

/**
 * 画像を削除済みにする（記事・削除済みの記事・保存履歴のどこからも使われていないときだけ）。
 * Blob のファイルの削除は呼び出し側（API）が、この環境の保存先にあるものだけを行う。
 */
export async function markMediaDeleted(id: number): Promise<MagazineMediaRow> {
  assertMagazineDbWritable();
  const row = await getMedia(id);
  if (!row) throw new MagazineInputError('画像が見つかりません');
  const usage = (await getMediaUsage([row])).get(id)!;
  if (usage.articles.length > 0 || usage.revisionCount > 0) {
    const parts = [
      usage.articles.length > 0 ? `記事 ${usage.articles.length} 件（${usage.articles.map((a) => `ID ${a.id}${a.deleted ? '・削除済み' : ''}`).join('、')}）` : '',
      usage.revisionCount > 0 ? `保存履歴 ${usage.revisionCount} 件` : '',
    ].filter(Boolean);
    throw new MagazineInputError(`この画像は使われているため削除できません：${parts.join('・')}`);
  }
  const [updated] = await db
    .update(magazineMedia)
    .set({ deletedAt: new Date() })
    .where(and(eq(magazineMedia.id, id), isNull(magazineMedia.deletedAt)))
    .returning();
  if (!updated) throw new MagazineInputError('画像が見つかりません');
  return updated;
}
