// 推しサーチ MAGAZINE：公開ページの並べ方・抜粋・サイトマップ（純粋関数・DB非依存・テスト対象）。
import { absoluteUrl, magazineArticlePath, magazineCategoryPath, MAGAZINE_PATH } from './public-config';

export interface PublicEyecatch {
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
  variants: { w: number; url: string }[];
}

export interface PublicArticleSummary {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  categoryId: number | null;
  categorySlug: string | null;
  categoryName: string | null;
  /** ISO 文字列（unstable_cache は JSON で保存するため Date は使わない） */
  publishedAt: string;
  contentUpdatedAt: string;
  isFeatured: boolean;
  featuredOrder: number | null;
  noindex: boolean;
  readingMinutes: number;
  eyecatch: PublicEyecatch | null;
}

export interface PublicCategory {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  seoTitle: string | null;
  metaDescription: string | null;
  articleCount: number;
}

/** 抜粋（指定が無ければ本文の冒頭）。改行・連続空白をまとめ、max 文字で「…」 */
export function makeExcerpt(explicit: string | null | undefined, plainText: string, max = 110): string {
  const src = (explicit?.trim() || plainText).replace(/\s+/g, ' ').trim();
  return src.length > max ? `${src.slice(0, max)}…` : src;
}

/** 新しい順（公開日→ID） */
export function sortByPublishedDesc(a: PublicArticleSummary, b: PublicArticleSummary): number {
  return b.publishedAt.localeCompare(a.publishedAt) || b.id - a.id;
}

/**
 * トップの構成。特集（並び順→新しい順）の先頭を大きく、残りの特集を横に。
 * 特集が無いときは最新の記事を大きく表示する。新着からは上に出した記事を除く。
 */
export function arrangeTop(all: PublicArticleSummary[], latestCount = 9) {
  const sorted = [...all].sort(sortByPublishedDesc);
  const featured = sorted
    .filter((a) => a.isFeatured)
    .sort((a, b) => (a.featuredOrder ?? 999) - (b.featuredOrder ?? 999) || sortByPublishedDesc(a, b));
  const hero = featured[0] ?? sorted[0] ?? null;
  const subs = featured.filter((a) => a.id !== hero?.id).slice(0, 3);
  // 特集が2件以上あるとき、右の列が3件に満たなければ新しい記事で埋める（大きな空白を作らない）
  if (subs.length > 0) {
    for (const a of sorted) {
      if (subs.length >= 3) break;
      if (a.id !== hero?.id && !subs.includes(a)) subs.push(a);
    }
  }
  const shown = new Set([hero?.id, ...subs.map((a) => a.id)]);
  const latest = sorted.filter((a) => !shown.has(a.id)).slice(0, latestCount);
  return { hero, subs, latest };
}

/** 関連記事：同じカテゴリーの新しい順 → 足りなければほかの新しい記事で埋める */
export function pickRelated(all: PublicArticleSummary[], current: { id: number; categoryId: number | null }, count = 4): PublicArticleSummary[] {
  const others = all.filter((a) => a.id !== current.id).sort(sortByPublishedDesc);
  const same = current.categoryId ? others.filter((a) => a.categoryId === current.categoryId) : [];
  const rest = others.filter((a) => !same.includes(a));
  return [...same, ...rest].slice(0, count);
}

export interface SitemapEntry {
  url: string;
  lastModified?: Date;
  changeFrequency: 'daily' | 'weekly' | 'monthly';
  priority: number;
}

/** サイトマップ：公開中で noindex でない記事・記事のあるカテゴリー・トップ（記事が1件以上のときだけ） */
export function buildMagazineSitemap(all: PublicArticleSummary[], categories: PublicCategory[]): SitemapEntry[] {
  const indexable = all.filter((a) => !a.noindex);
  if (indexable.length === 0) return [];
  const newest = indexable.reduce((m, a) => (a.contentUpdatedAt > m ? a.contentUpdatedAt : m), indexable[0].contentUpdatedAt);
  return [
    { url: absoluteUrl(MAGAZINE_PATH), lastModified: new Date(newest), changeFrequency: 'daily', priority: 0.7 },
    ...categories
      .filter((c) => indexable.some((a) => a.categoryId === c.id))
      .map((c) => ({ url: absoluteUrl(magazineCategoryPath(c.slug)), changeFrequency: 'weekly' as const, priority: 0.5 })),
    ...indexable.map((a) => ({
      url: absoluteUrl(magazineArticlePath(a.slug)),
      lastModified: new Date(a.contentUpdatedAt),
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    })),
  ];
}

/** 日付の表示（日本時間・YYYY.MM.DD） */
export function formatDateJa(iso: string): string {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}.${get('month')}.${get('day')}`;
}

/** 公開日と更新日が別の日か（同じ日なら更新日は出さない） */
export function isUpdatedOnDifferentDay(publishedAt: string, updatedAt: string): boolean {
  return formatDateJa(publishedAt) !== formatDateJa(updatedAt) && updatedAt > publishedAt;
}

/** srcset 文字列（幅の異なる版が2つ以上あるときだけ） */
export function srcSetOf(variants: { w: number; url: string }[]): string | undefined {
  return variants.length > 1 ? variants.map((v) => `${v.url} ${v.w}w`).join(', ') : undefined;
}

// ── 一覧のページ分け（カテゴリー別の記事一覧）──────────────────────────────────
export const LIST_PAGE_SIZE = 24;

/** 一覧の n ページ目を返す。範囲外は null（1ページ目は記事0件でも返す） */
export function paginate<T>(items: readonly T[], page: number, perPage = LIST_PAGE_SIZE): { items: T[]; page: number; totalPages: number } | null {
  const totalPages = Math.max(1, Math.ceil(items.length / perPage));
  if (!Number.isInteger(page) || page < 1 || page > totalPages) return null;
  return { items: items.slice((page - 1) * perPage, page * perPage), page, totalPages };
}

/** 一覧の n ページ目のパス（1ページ目は元のパス、2ページ目以降は /page/n） */
export function listPagePath(basePath: string, page: number): string {
  return page <= 1 ? basePath : `${basePath}/page/${page}`;
}
