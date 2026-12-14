import 'server-only';
// 推しサーチ MAGAZINE：公開ページ用の読み取り（キャッシュ付き）。
//
// - 公開中の条件は SQL で必ず付ける: status='published' AND published_at <= now() AND deleted_at IS NULL
//   （下書き・非公開・削除済みはどの公開ページ・サイトマップにも出ない）
// - unstable_cache（1時間）＋タグ。公開・非公開・公開中の記事の更新時に revalidateMagazine() で即時に作り直す
//   （src/lib/magazine/revalidate.ts）。JSON で保存されるため日時は ISO 文字列で返す
// - DB の読み取りに失敗したとき:
//   ・ビルド中（テーブル未作成など）… 空として扱い、ビルドを止めない
//   ・実行中 … 例外を投げる（ISR は直前の正常なページを出し続け、空のページを1時間キャッシュしない）
//   サイトマップ・/support-ads の関連記事は readMagazineSafely() で常に空にして既存ページを守る
import { unstable_cache } from 'next/cache';
import { and, asc, desc, eq, isNull, lte, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { magazineArticles, magazineAuthors, magazineCategories, magazineMedia, magazineSlugRedirects } from '@/db/schema';
import { MAGAZINE_CACHE_TAG, MAGAZINE_REVALIDATE_SECONDS, magazineArticleTag } from './revalidate';
import { makeExcerpt, type PublicArticleSummary, type PublicCategory, type PublicEyecatch } from './public-core';
import { isAllowedImageUrl, readingMinutes } from './content-schema';

function isBuildPhase(): boolean {
  return process.env.NEXT_PHASE === 'phase-production-build';
}

async function readOrBuildFallback<T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (isBuildPhase()) {
      console.warn(`[magazine] ${label}: ビルド中は空として扱います（${err instanceof Error ? err.message.slice(0, 120) : String(err)}）`);
      return fallback;
    }
    throw err;
  }
}

/** 失敗しても既存ページを壊さない読み取り（サイトマップ・既存ページの関連記事用）。エラーはログに残す */
export async function readMagazineSafely<T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    console.error(`[magazine] ${label} の読み取りに失敗（既存ページは空として表示を続けます）:`, err instanceof Error ? err.message : String(err));
    return fallback;
  }
}

const publishedCond = () =>
  and(eq(magazineArticles.status, 'published'), lte(magazineArticles.publishedAt, sql`now()`), isNull(magazineArticles.deletedAt));

function toEyecatch(url: string | null, alt: string | null, media: { width: number | null; height: number | null; variants: unknown } | null): PublicEyecatch | null {
  if (!url) return null;
  const variants = Array.isArray(media?.variants) ? (media.variants as { w: number; url: string }[]) : [];
  return { url, alt: alt ?? '', width: media?.width ?? null, height: media?.height ?? null, variants };
}

async function loadPublishedSummaries(): Promise<PublicArticleSummary[]> {
  const rows = await db
    .select({
      id: magazineArticles.id,
      slug: magazineArticles.slug,
      title: magazineArticles.title,
      excerpt: magazineArticles.excerpt,
      head: sql<string>`left(${magazineArticles.contentText}, 300)`,
      textLength: sql<number>`char_length(${magazineArticles.contentText})`.mapWith(Number),
      categoryId: magazineArticles.categoryId,
      categorySlug: magazineCategories.slug,
      categoryName: magazineCategories.name,
      categoryActive: magazineCategories.isActive,
      publishedAt: magazineArticles.publishedAt,
      contentUpdatedAt: magazineArticles.contentUpdatedAt,
      isFeatured: magazineArticles.isFeatured,
      featuredOrder: magazineArticles.featuredOrder,
      noindex: magazineArticles.noindex,
      eyecatchUrl: magazineArticles.eyecatchUrl,
      eyecatchAlt: magazineArticles.eyecatchAlt,
      mediaWidth: magazineMedia.width,
      mediaHeight: magazineMedia.height,
      mediaVariants: magazineMedia.variants,
    })
    .from(magazineArticles)
    .leftJoin(magazineCategories, eq(magazineCategories.id, magazineArticles.categoryId))
    .leftJoin(magazineMedia, eq(magazineMedia.id, magazineArticles.eyecatchMediaId))
    .where(publishedCond())
    .orderBy(desc(magazineArticles.publishedAt), desc(magazineArticles.id))
    .limit(1000);
  return rows.map((r) => {
    const publishedAt = r.publishedAt!.toISOString();
    return {
      id: r.id,
      slug: r.slug,
      title: r.title,
      excerpt: makeExcerpt(r.excerpt, r.head),
      categoryId: r.categoryActive ? r.categoryId : null,
      categorySlug: r.categoryActive ? r.categorySlug : null,
      categoryName: r.categoryActive ? r.categoryName : null,
      publishedAt,
      contentUpdatedAt: r.contentUpdatedAt?.toISOString() ?? publishedAt,
      isFeatured: r.isFeatured,
      featuredOrder: r.featuredOrder,
      noindex: r.noindex,
      readingMinutes: Math.max(1, Math.round(r.textLength / 500)),
      eyecatch: toEyecatch(r.eyecatchUrl, r.eyecatchAlt, r.mediaWidth ? { width: r.mediaWidth, height: r.mediaHeight, variants: r.mediaVariants } : null),
    };
  });
}

const cachedSummaries = unstable_cache(loadPublishedSummaries, ['magazine-published-summaries-v1'], {
  revalidate: MAGAZINE_REVALIDATE_SECONDS,
  tags: [MAGAZINE_CACHE_TAG],
});

/** 公開中の記事の一覧（本文なし・新しい順） */
export function getPublishedSummaries(): Promise<PublicArticleSummary[]> {
  return readOrBuildFallback('公開記事の一覧', cachedSummaries, []);
}

async function loadPublicCategories(): Promise<PublicCategory[]> {
  const rows = await db
    .select({
      id: magazineCategories.id,
      slug: magazineCategories.slug,
      name: magazineCategories.name,
      description: magazineCategories.description,
      seoTitle: magazineCategories.seoTitle,
      metaDescription: magazineCategories.metaDescription,
      // 相関サブクエリ。列はテーブル名つきで書く（Drizzle の列参照は "id" だけになり、内側の a.id と解釈されるため）
      articleCount: sql<number>`(
        SELECT COUNT(*) FROM magazine_articles a
        WHERE a.category_id = magazine_categories.id AND a.status = 'published' AND a.published_at <= now() AND a.deleted_at IS NULL
      )`.mapWith(Number),
    })
    .from(magazineCategories)
    .where(eq(magazineCategories.isActive, true))
    .orderBy(asc(magazineCategories.sortOrder), asc(magazineCategories.id));
  return rows;
}

const cachedCategories = unstable_cache(loadPublicCategories, ['magazine-public-categories-v1'], {
  revalidate: MAGAZINE_REVALIDATE_SECONDS,
  tags: [MAGAZINE_CACHE_TAG],
});

/** 表示中のカテゴリー（公開中の記事数つき。記事0件のカテゴリーも含むので、表示側で絞る） */
export function getPublicCategories(): Promise<PublicCategory[]> {
  return readOrBuildFallback('カテゴリー', cachedCategories, []);
}

export interface PublicArticle {
  id: number;
  slug: string;
  title: string;
  seoTitle: string | null;
  metaDescription: string | null;
  excerpt: string;
  contentJson: unknown;
  categoryId: number | null;
  categorySlug: string | null;
  categoryName: string | null;
  publishedAt: string;
  contentUpdatedAt: string;
  noindex: boolean;
  readingMinutes: number;
  eyecatch: PublicEyecatch | null;
  /** SNS 用の 1200×630 JPEG（アイキャッチから作成）。無ければ null */
  ogImageUrl: string | null;
  author: { name: string; role: string | null; bio: string | null; slug: string } | null;
}

async function loadPublishedArticle(slug: string): Promise<PublicArticle | null> {
  const [r] = await db
    .select({
      a: magazineArticles,
      categorySlug: magazineCategories.slug,
      categoryName: magazineCategories.name,
      categoryActive: magazineCategories.isActive,
      authorName: magazineAuthors.name,
      authorRole: magazineAuthors.role,
      authorBio: magazineAuthors.bio,
      authorSlug: magazineAuthors.slug,
      mediaWidth: magazineMedia.width,
      mediaHeight: magazineMedia.height,
      mediaVariants: magazineMedia.variants,
    })
    .from(magazineArticles)
    .leftJoin(magazineCategories, eq(magazineCategories.id, magazineArticles.categoryId))
    .leftJoin(magazineAuthors, eq(magazineAuthors.id, magazineArticles.authorId))
    .leftJoin(magazineMedia, eq(magazineMedia.id, magazineArticles.eyecatchMediaId))
    .where(and(eq(magazineArticles.slug, slug), publishedCond()));
  if (!r) return null;
  const a = r.a;
  const publishedAt = a.publishedAt!.toISOString();
  return {
    id: a.id,
    slug: a.slug,
    title: a.title,
    seoTitle: a.seoTitle,
    metaDescription: a.metaDescription,
    excerpt: makeExcerpt(a.excerpt, a.contentText, 120),
    contentJson: a.contentJson,
    categoryId: r.categoryActive ? a.categoryId : null,
    categorySlug: r.categoryActive ? r.categorySlug : null,
    categoryName: r.categoryActive ? r.categoryName : null,
    publishedAt,
    contentUpdatedAt: a.contentUpdatedAt?.toISOString() ?? publishedAt,
    noindex: a.noindex,
    readingMinutes: readingMinutes(a.contentText),
    eyecatch: toEyecatch(a.eyecatchUrl, a.eyecatchAlt, r.mediaWidth ? { width: r.mediaWidth, height: r.mediaHeight, variants: r.mediaVariants } : null),
    ogImageUrl: a.ogImageUrl && isAllowedImageUrl(a.ogImageUrl) ? a.ogImageUrl : null,
    author: r.authorName ? { name: r.authorName, role: r.authorRole, bio: r.authorBio, slug: r.authorSlug ?? '' } : null,
  };
}

/** 公開中の記事（スラッグ指定）。無ければ null */
export function getPublishedArticle(slug: string): Promise<PublicArticle | null> {
  const cached = unstable_cache(() => loadPublishedArticle(slug), ['magazine-article-v2', slug], {
    revalidate: MAGAZINE_REVALIDATE_SECONDS,
    tags: [MAGAZINE_CACHE_TAG, magazineArticleTag(slug)],
  });
  return readOrBuildFallback('記事', cached, null);
}

async function loadRedirectTarget(oldSlug: string): Promise<string | null> {
  const [r] = await db
    .select({ slug: magazineArticles.slug })
    .from(magazineSlugRedirects)
    .innerJoin(magazineArticles, eq(magazineArticles.id, magazineSlugRedirects.articleId))
    .where(and(eq(magazineSlugRedirects.oldSlug, oldSlug), publishedCond()));
  return r && r.slug !== oldSlug ? r.slug : null;
}

/** 旧スラッグの転送先（転送先の記事が公開中のときだけ） */
export function getRedirectTarget(oldSlug: string): Promise<string | null> {
  const cached = unstable_cache(() => loadRedirectTarget(oldSlug), ['magazine-redirect-v1', oldSlug], {
    revalidate: MAGAZINE_REVALIDATE_SECONDS,
    tags: [MAGAZINE_CACHE_TAG, magazineArticleTag(oldSlug)],
  });
  return readOrBuildFallback('旧スラッグ', cached, null);
}
