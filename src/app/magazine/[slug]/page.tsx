import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { getPublicCategories, getPublishedArticle, getPublishedSummaries, getRedirectTarget } from '@/lib/magazine/public-store';
import { extractHeadings, validateArticleContent } from '@/lib/magazine/content-schema';
import { formatDateJa, isUpdatedOnDifferentDay, pickRelated } from '@/lib/magazine/public-core';
import {
  MAGAZINE_NAME,
  MAGAZINE_PATH,
  SUPPORT_ADS_CATEGORY_SLUG,
  absoluteUrl,
  magazineArticlePath,
  magazineCategoryPath,
} from '@/lib/magazine/public-config';
import { articleJsonLd, breadcrumbJsonLd, type Crumb } from '@/lib/magazine/seo';
import ArticleRenderer from '@/components/magazine/ArticleRenderer';
import Masthead from '@/components/magazine/public/Masthead';
import Breadcrumbs from '@/components/magazine/public/Breadcrumbs';
import JsonLd from '@/components/magazine/public/JsonLd';
import Thumb from '@/components/magazine/public/Thumb';
import Toc from '@/components/magazine/public/Toc';
import ShareButtons from '@/components/magazine/public/ShareButtons';
import AuthorBox from '@/components/magazine/public/AuthorBox';
import ArticleCard from '@/components/magazine/public/ArticleCard';
import ArticleLinkTracker from '@/components/magazine/public/ArticleLinkTracker';
import { externalAdKeys, resolveAdBlock, type ExternalAdInfo } from '@/lib/magazine/affiliates';
import { getPublicExternalAds } from '@/server/magazine/external-ads';
import GuideCallout from '@/components/magazine/public/GuideCallout';

// 推しサーチ MAGAZINE 記事ページ。本文はサーバーで HTML に描画する（検索エンジンがそのまま読める）。
// ページはリクエストごとに組み立てる（force-dynamic）。記事のデータは unstable_cache（タグ magazine・magazine-article:{slug}）に
// 1時間キャッシュし、公開・非公開・更新時に revalidateMagazine() で即時に作り直す（DB の読み取りは増えない）。
// ISR（ページ全体のキャッシュ）にしない理由（2026-12-14 Vercel の Preview で確認）：記事を非公開にして 404 を返しても、
// Vercel のキャッシュには 404 が書き戻されず、公開中だったときのページが STALE/HIT として出続けることがあった。
// 公開中でない記事は 404。公開後にスラッグを変えた記事の旧URLは 308 で新URLへ転送する。
export const dynamic = 'force-dynamic';

const SLUG_RE = /^[a-z0-9-]{1,80}$/;
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (!SLUG_RE.test(slug)) return {};
  const a = await getPublishedArticle(slug);
  if (!a) return { robots: { index: false, follow: false } };
  const url = absoluteUrl(magazineArticlePath(a.slug));
  const title = a.seoTitle || a.title;
  const description = a.metaDescription || a.excerpt;
  // SNS 用は 1200×630 の JPEG（アイキャッチから作成。src/server/magazine/og-image.ts）。無い記事は本文用の WebP
  const images = a.ogImageUrl
    ? [{ url: a.ogImageUrl, width: 1200, height: 630, alt: a.eyecatch?.alt ?? a.title, type: 'image/jpeg' }]
    : a.eyecatch
      ? [{ url: a.eyecatch.url, width: a.eyecatch.width ?? undefined, height: a.eyecatch.height ?? undefined, alt: a.eyecatch.alt }]
      : undefined;
  return {
    title: { absolute: `${title} | ${MAGAZINE_NAME}` },
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'article',
      title,
      description,
      url,
      siteName: '推しサーチ',
      locale: 'ja_JP',
      publishedTime: a.publishedAt,
      modifiedTime: a.contentUpdatedAt,
      ...(a.categoryName ? { section: a.categoryName } : {}),
      ...(images ? { images } : {}),
    },
    twitter: { card: images ? 'summary_large_image' : 'summary', title, description, ...(images ? { images: images.map((i) => i.url) } : {}) },
    ...(a.noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

const cssString = (s: string) => `'${s.replace(/['"\\\n\r]/g, '')}'`;

/** 記事に、この環境で表示される広告ブロックがあるか（PR 表記を出すかどうか。表示しない DB の広告は数えない） */
function showsAffiliate(
  content: { type: string; attrs?: Record<string, unknown> }[],
  externalAds: Readonly<Record<string, ExternalAdInfo>>,
): boolean {
  return content.some((n) => n.type === 'mzAffiliate' && resolveAdBlock(n.attrs, { externalAds }) !== null);
}

export default async function MagazineArticlePage({ params }: Props) {
  const { slug } = await params;
  if (!SLUG_RE.test(slug)) notFound();
  const a = await getPublishedArticle(slug);
  if (!a) {
    const to = await getRedirectTarget(slug);
    if (to) permanentRedirect(magazineArticlePath(to));
    notFound();
  }
  const v = validateArticleContent(a.contentJson);
  if (!v.ok) throw new Error(`記事 ${a.id} の本文を描画できません: ${v.errors[0]}`);

  const [all, categories] = await Promise.all([getPublishedSummaries(), getPublicCategories()]);
  const related = pickRelated(all, a);
  const latest = all.filter((x) => x.id !== a.id).slice(0, 4);
  const toc = extractHeadings(v.doc);
  const path = magazineArticlePath(a.slug);
  const url = absoluteUrl(path);
  const crumbs: Crumb[] = [
    { name: 'ホーム', path: '/' },
    { name: MAGAZINE_NAME, path: MAGAZINE_PATH },
    ...(a.categorySlug && a.categoryName ? [{ name: a.categoryName, path: magazineCategoryPath(a.categorySlug) }] : []),
    { name: a.title, path },
  ];
  const updated = isUpdatedOnDifferentDay(a.publishedAt, a.contentUpdatedAt);
  const isSupportAds = a.categorySlug === SUPPORT_ADS_CATEGORY_SLUG;
  // 推し活サービスのアフィリエイト管理（DB）の広告：表示できるもの（承認済み・有効・安全確認済み）だけ。例外は投げない
  const externalAds = await getPublicExternalAds(externalAdKeys(v.doc.content));
  const hasPr = showsAffiliate(v.doc.content, externalAds);

  return (
    <>
      <JsonLd
        data={articleJsonLd({
          path,
          headline: a.seoTitle || a.title,
          description: a.metaDescription || a.excerpt,
          imageUrl: a.ogImageUrl ?? a.eyecatch?.url ?? null,
          publishedAt: a.publishedAt,
          modifiedAt: a.contentUpdatedAt,
          authorName: a.author?.name ?? '推しサーチ編集部',
          authorIsOrganization: !a.author || a.author.slug === 'editorial',
          categoryName: a.categoryName,
        })}
      />
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <Masthead variant="compact" categories={categories} currentCategorySlug={a.categorySlug} />

      <ArticleLinkTracker articleSlug={a.slug}>
      <div className="mz-wrap" data-mz-area="breadcrumbs">
        <Breadcrumbs items={crumbs} />
      </div>

      <div className="mz-post-layout">
        <article className="mz-post">
          <header className="mz-post__header">
            {a.categoryName && a.categorySlug && (
              <a href={magazineCategoryPath(a.categorySlug)} className="mz-post__cat">{a.categoryName}</a>
            )}
            <h1 className="mz-post__title" style={{ ['--graphic-page-label' as string]: cssString(`MAGAZINE${a.categoryName ? ` / ${a.categoryName}` : ''}`) }}>
              {a.title}
            </h1>
            <div className="mz-post__meta">
              <span>
                <span className="mz-post__meta-label">公開日</span>
                <time dateTime={a.publishedAt}>{formatDateJa(a.publishedAt)}</time>
              </span>
              {updated && (
                <span>
                  <span className="mz-post__meta-label">更新日</span>
                  <time dateTime={a.contentUpdatedAt}>{formatDateJa(a.contentUpdatedAt)}</time>
                </span>
              )}
              <span>約{a.readingMinutes}分で読めます</span>
              {a.author && <span>{a.author.name}</span>}
            </div>
            {hasPr && (
              <p className="mz-post__pr">
                <span className="mz-post__pr-badge">PR</span>
                この記事には広告（アフィリエイトリンク）が含まれます。広告経由のお申し込みで、推しサーチに紹介料が支払われることがあります。
              </p>
            )}
          </header>

          {a.eyecatch && <Thumb eyecatch={a.eyecatch} label={a.categoryName} sizes="(max-width: 760px) 100vw, 720px" eager className="mz-post__eyecatch" />}

          <div data-mz-area="body" style={{ display: 'contents' }}>
            <ArticleRenderer doc={v.doc} className="mz-post__body" articleSlug={a.slug} beforeFirstH2={<Toc entries={toc} />} externalAds={externalAds} />
          </div>

          {isSupportAds && (
            <div className="mz-post__guide" data-mz-area="guide">
              <p className="mz-post__guide-lead">応援広告の基本（費用・許可・流れ）は、こちらのガイドにまとめています。</p>
              <GuideCallout />
            </div>
          )}

          <ShareButtons url={url} title={a.title} />
          {a.author && (
            <div data-mz-area="author" style={{ display: 'contents' }}>
              <AuthorBox author={a.author} />
            </div>
          )}
        </article>

        <aside className="mz-sidebar" aria-label="サイドバー" data-mz-area="sidebar">
          {latest.length > 0 && (
            <div className="mz-sidebar__box">
              <p className="mz-sidebar__head">新着記事</p>
              {latest.map((x) => (
                <ArticleCard key={x.id} a={x} variant="mini" />
              ))}
            </div>
          )}
          {/* 目次だけを画面に追従させる（追従部分が画面より高くならないように） */}
          <div className="mz-sidebar__sticky">
            <Toc entries={toc} compact />
          </div>
        </aside>
      </div>

      <div className="mz-wrap">
        {related.length > 0 && (
          <section className="mz-section" style={{ ['--graphic-sec-label' as string]: "'RELATED'" }} aria-labelledby="mz-related-h" data-mz-area="related">
            <h2 id="mz-related-h" className="mz-section__title">あわせて読みたい</h2>
            <div className="mz-grid mz-grid--related">
              {related.map((x) => (
                <ArticleCard key={x.id} a={x} variant="grid" />
              ))}
            </div>
          </section>
        )}
        <p className="mz-backlinks" data-mz-area="backlinks">
          {a.categorySlug && a.categoryName && <a href={magazineCategoryPath(a.categorySlug)}>{a.categoryName}の記事一覧</a>}
          <a href={MAGAZINE_PATH}>マガジンのトップへ</a>
        </p>
      </div>
      </ArticleLinkTracker>
    </>
  );
}
