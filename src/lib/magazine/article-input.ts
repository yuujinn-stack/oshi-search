// 推しサーチ MAGAZINE：記事・カテゴリーの入力検証と公開前チェック（純粋関数・DB非依存・クライアントでも使える）。
import {
  collectImages,
  extractHeadings,
  extractPlainText,
  isAllowedImageUrl,
  validateArticleContent,
  type MzDoc,
} from './content-schema';

export const ARTICLE_STATUSES = ['draft', 'published', 'private'] as const;
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];

export const STATUS_LABEL: Record<ArticleStatus, string> = {
  draft: '下書き',
  published: '公開中',
  private: '非公開',
};

export const FIELD_LIMITS = {
  title: 120,
  seoTitle: 70,
  metaDescription: 160,
  excerpt: 300,
  primaryKeyword: 60,
  eyecatchAlt: 200,
  slugMin: 3,
  slugMax: 80,
  categoryName: 40,
  categoryDescription: 400,
} as const;

/** 検索結果で見切れにくい目安（全角） */
export const SEO_TITLE_RECOMMENDED = 32;
export const META_DESCRIPTION_RECOMMENDED = { min: 70, max: 120 } as const;

/** 下書きの仮スラッグの接頭辞。公開前に本来のスラッグへの変更を求める */
export const DRAFT_SLUG_PREFIX = 'draft-';

/** /magazine/{slug} と衝突する公開ページ・将来のパス */
export const RESERVED_SLUGS = new Set([
  'category', 'categories', 'search', 'author', 'authors', 'tag', 'tags', 'page', 'feed', 'rss', 'sitemap',
  'preview', 'api', 'admin', 'new', 'edit', 'magazine', 'index', 'top', 'latest', 'featured', 'ranking',
]);

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugError(slug: unknown): string | null {
  if (typeof slug !== 'string' || slug.length === 0) return 'スラッグを入力してください';
  if (slug.length < FIELD_LIMITS.slugMin || slug.length > FIELD_LIMITS.slugMax) {
    return `スラッグは${FIELD_LIMITS.slugMin}〜${FIELD_LIMITS.slugMax}文字にしてください`;
  }
  if (!SLUG_RE.test(slug)) return 'スラッグは半角英小文字・数字・ハイフンだけ使えます（先頭・末尾・連続のハイフンは不可）';
  if (RESERVED_SLUGS.has(slug)) return `「${slug}」はサイトで使うため、スラッグにできません`;
  return null;
}

export function newDraftSlug(): string {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return DRAFT_SLUG_PREFIX + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

// ── 記事の更新入力 ─────────────────────────────────────────────────────────────
export interface ArticlePatch {
  title?: string;
  slug?: string;
  seoTitle?: string | null;
  metaDescription?: string | null;
  excerpt?: string | null;
  contentJson?: MzDoc;
  contentText?: string;
  categoryId?: number | null;
  authorId?: number | null;
  eyecatchMediaId?: number | null;
  eyecatchUrl?: string | null;
  eyecatchAlt?: string | null;
  isFeatured?: boolean;
  featuredOrder?: number | null;
  noindex?: boolean;
  primaryKeyword?: string | null;
}

export interface ParsedArticleUpdate {
  lockVersion: number;
  patch: ArticlePatch;
  /** 公開中の記事で、表示用の「更新日」を今にするか */
  bumpContentUpdatedAt: boolean;
  /** 編集画面の自動保存（公開中の記事には書き込まない） */
  autosave: boolean;
}

type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

function optText(body: Record<string, unknown>, key: string, max: number, errors: string[], label: string): string | null | undefined {
  if (!(key in body)) return undefined;
  const v = body[key];
  if (v === null || v === '') return null;
  if (typeof v !== 'string') {
    errors.push(`${label}の形式が不正です`);
    return undefined;
  }
  const t = v.trim();
  if (t.length > max) errors.push(`${label}は${max}文字以内にしてください`);
  return t === '' ? null : t;
}

function optId(body: Record<string, unknown>, key: string, errors: string[], label: string): number | null | undefined {
  if (!(key in body)) return undefined;
  const v = body[key];
  if (v === null || v === '') return null;
  if (typeof v === 'number' && Number.isInteger(v) && v > 0 && v < 2 ** 31) return v;
  errors.push(`${label}が不正です`);
  return undefined;
}

export function parseArticleUpdate(body: unknown): Parsed<ParsedArticleUpdate> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return { ok: false, error: '入力の形式が不正です' };
  const b = body as Record<string, unknown>;
  if (typeof b.lockVersion !== 'number' || !Number.isInteger(b.lockVersion) || b.lockVersion < 1) {
    return { ok: false, error: 'lockVersion がありません（画面を再読み込みしてください）' };
  }
  const errors: string[] = [];
  const patch: ArticlePatch = {};

  if ('title' in b) {
    const t = optText(b, 'title', FIELD_LIMITS.title, errors, 'タイトル');
    patch.title = t ?? '';
  }
  if ('slug' in b) {
    const err = slugError(b.slug);
    // 仮スラッグ（draft-xxxxxxxxxx）はそのまま保存できる
    if (err && !(typeof b.slug === 'string' && /^draft-[0-9a-f]{10}$/.test(b.slug))) errors.push(err);
    else patch.slug = b.slug as string;
  }
  const seoTitle = optText(b, 'seoTitle', FIELD_LIMITS.seoTitle, errors, 'SEOタイトル');
  if (seoTitle !== undefined) patch.seoTitle = seoTitle;
  const md = optText(b, 'metaDescription', FIELD_LIMITS.metaDescription, errors, 'メタディスクリプション');
  if (md !== undefined) patch.metaDescription = md;
  const ex = optText(b, 'excerpt', FIELD_LIMITS.excerpt, errors, '抜粋');
  if (ex !== undefined) patch.excerpt = ex;
  const kw = optText(b, 'primaryKeyword', FIELD_LIMITS.primaryKeyword, errors, '狙うキーワード');
  if (kw !== undefined) patch.primaryKeyword = kw;
  const alt = optText(b, 'eyecatchAlt', FIELD_LIMITS.eyecatchAlt, errors, 'アイキャッチの代替テキスト');
  if (alt !== undefined) patch.eyecatchAlt = alt;

  if ('eyecatchUrl' in b) {
    if (b.eyecatchUrl === null || b.eyecatchUrl === '') patch.eyecatchUrl = null;
    else if (isAllowedImageUrl(b.eyecatchUrl)) patch.eyecatchUrl = b.eyecatchUrl;
    else errors.push('アイキャッチはマガジンにアップロードした画像だけ使えます');
  }
  const cat = optId(b, 'categoryId', errors, 'カテゴリー');
  if (cat !== undefined) patch.categoryId = cat;
  const author = optId(b, 'authorId', errors, '著者');
  if (author !== undefined) patch.authorId = author;
  const media = optId(b, 'eyecatchMediaId', errors, 'アイキャッチ画像');
  if (media !== undefined) patch.eyecatchMediaId = media;

  for (const key of ['isFeatured', 'noindex'] as const) {
    if (key in b) {
      if (typeof b[key] !== 'boolean') errors.push(`${key} の形式が不正です`);
      else patch[key] = b[key] as boolean;
    }
  }
  if ('featuredOrder' in b) {
    const v = b.featuredOrder;
    if (v === null || v === '') patch.featuredOrder = null;
    else if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 999) patch.featuredOrder = v;
    else errors.push('特集の並び順は0〜999の整数にしてください');
  }

  if ('contentJson' in b) {
    const r = validateArticleContent(b.contentJson);
    if (!r.ok) errors.push(...r.errors.map((e) => `本文: ${e}`));
    else {
      patch.contentJson = r.doc;
      patch.contentText = extractPlainText(r.doc);
    }
  }

  if (errors.length > 0) return { ok: false, error: errors.slice(0, 20).join('\n') };
  return { ok: true, value: { lockVersion: b.lockVersion, patch, bumpContentUpdatedAt: b.bumpContentUpdatedAt === true, autosave: b.autosave === true } };
}

// ── 公開前チェック ────────────────────────────────────────────────────────────
export interface PublishCheckInput {
  title: string;
  slug: string;
  categoryId: number | null;
  contentJson: unknown;
  metaDescription: string | null;
  seoTitle: string | null;
  eyecatchUrl: string | null;
  eyecatchAlt: string | null;
}

export interface PublishCheckResult {
  /** 公開できない理由 */
  errors: string[];
  /** 公開はできるが直したほうがよい点 */
  warnings: string[];
}

export function checkPublishReadiness(a: PublishCheckInput): PublishCheckResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!a.title.trim()) errors.push('タイトルがありません');
  if (a.slug.startsWith(DRAFT_SLUG_PREFIX)) errors.push('スラッグが仮のままです（記事の内容が分かる英語のスラッグにしてください）');
  else {
    const se = slugError(a.slug);
    if (se) errors.push(se);
  }
  if (!a.categoryId) errors.push('カテゴリーを選んでください');

  const r = validateArticleContent(a.contentJson);
  if (!r.ok) {
    errors.push('本文に保存できない内容があります');
  } else {
    const text = extractPlainText(r.doc);
    if (text.replace(/\s/g, '').length < 100) errors.push('本文が短すぎます（100文字以上）');
    const missingAlt = collectImages(r.doc).filter((img) => !img.alt.trim()).length;
    if (missingAlt > 0) errors.push(`本文の画像 ${missingAlt} 枚に代替テキスト（alt）がありません`);
    if (extractHeadings(r.doc).filter((h) => h.level === 2).length === 0) warnings.push('H2 見出しがありません（目次が作られません）');
  }

  if (a.eyecatchUrl && !a.eyecatchAlt?.trim()) errors.push('アイキャッチ画像の代替テキスト（alt）がありません');
  if (!a.eyecatchUrl) warnings.push('アイキャッチ画像がありません');
  if (!a.metaDescription) warnings.push('メタディスクリプションがありません（本文の冒頭が使われます）');
  else if (a.metaDescription.length < META_DESCRIPTION_RECOMMENDED.min || a.metaDescription.length > META_DESCRIPTION_RECOMMENDED.max) {
    warnings.push(`メタディスクリプションは${META_DESCRIPTION_RECOMMENDED.min}〜${META_DESCRIPTION_RECOMMENDED.max}文字が目安です（現在 ${a.metaDescription.length} 文字）`);
  }
  const shownTitle = a.seoTitle || a.title;
  if (shownTitle.length > SEO_TITLE_RECOMMENDED) warnings.push(`検索結果のタイトルが${SEO_TITLE_RECOMMENDED}文字を超えています（${shownTitle.length} 文字）`);
  return { errors, warnings };
}

// ── カテゴリー ────────────────────────────────────────────────────────────────
export interface CategoryInput {
  slug: string;
  name: string;
  description: string | null;
  seoTitle: string | null;
  metaDescription: string | null;
  sortOrder: number;
  isActive: boolean;
}

export function parseCategoryInput(body: unknown): Parsed<CategoryInput> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return { ok: false, error: '入力の形式が不正です' };
  const b = body as Record<string, unknown>;
  const errors: string[] = [];
  const se = slugError(b.slug);
  if (se) errors.push(se);
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  if (!name) errors.push('カテゴリー名を入力してください');
  if (name.length > FIELD_LIMITS.categoryName) errors.push(`カテゴリー名は${FIELD_LIMITS.categoryName}文字以内にしてください`);
  const description = optText(b, 'description', FIELD_LIMITS.categoryDescription, errors, '説明') ?? null;
  const seoTitle = optText(b, 'seoTitle', FIELD_LIMITS.seoTitle, errors, 'SEOタイトル') ?? null;
  const metaDescription = optText(b, 'metaDescription', FIELD_LIMITS.metaDescription, errors, 'メタディスクリプション') ?? null;
  const sortOrder = typeof b.sortOrder === 'number' && Number.isInteger(b.sortOrder) ? Math.max(0, Math.min(9999, b.sortOrder)) : 0;
  const isActive = b.isActive !== false;
  if (errors.length > 0) return { ok: false, error: errors.join('\n') };
  return { ok: true, value: { slug: b.slug as string, name, description, seoTitle, metaDescription, sortOrder, isActive } };
}
