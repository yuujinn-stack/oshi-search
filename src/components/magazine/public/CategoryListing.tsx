// 推しサーチ MAGAZINE：カテゴリー別の記事一覧（1ページ目 /magazine/category/[slug] と 2ページ目以降 /magazine/category/[slug]/page/[n] で共通）。
// 記事が増えても1ページの HTML が大きくならないよう、24件ずつに分ける。各ページの canonical は自分自身（ページ分けの推奨どおり）。
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicCategories, getPublishedSummaries } from '@/lib/magazine/public-store';
import { MAGAZINE_NAME, MAGAZINE_PATH, SUPPORT_ADS_CATEGORY_SLUG, absoluteUrl, magazineCategoryPath } from '@/lib/magazine/public-config';
import { listPagePath, paginate } from '@/lib/magazine/public-core';
import { breadcrumbJsonLd, type Crumb } from '@/lib/magazine/seo';
import Masthead from './Masthead';
import Breadcrumbs from './Breadcrumbs';
import JsonLd from './JsonLd';
import ArticleCard from './ArticleCard';
import GuideCallout from './GuideCallout';

const SLUG_RE = /^[a-z0-9-]{1,80}$/;

async function loadCategory(slug: string) {
  if (!SLUG_RE.test(slug)) return null;
  const categories = await getPublicCategories();
  const category = categories.find((c) => c.slug === slug);
  return category ? { category, categories } : null;
}

/** ページ番号の文字列を読む（2ページ目以降のルート用。"1"・先頭0・数字以外は null） */
export function parsePageParam(raw: string): number | null {
  return /^[2-9]$|^[1-9]\d{1,3}$/.test(raw) ? Number(raw) : null;
}

export async function categoryListingMetadata(slug: string, page: number): Promise<Metadata> {
  const r = await loadCategory(slug);
  if (!r) return { robots: { index: false, follow: false } };
  const { category } = r;
  const base = category.seoTitle || `${category.name}の記事一覧`;
  const title = page > 1 ? `${base}（${page}ページ目）` : base;
  const description = category.metaDescription || category.description || `${MAGAZINE_NAME}の「${category.name}」の記事一覧です。`;
  const url = absoluteUrl(listPagePath(magazineCategoryPath(category.slug), page));
  return {
    title: { absolute: `${title} | ${MAGAZINE_NAME}` },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'website', siteName: '推しサーチ', locale: 'ja_JP' },
    ...(category.articleCount === 0 ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function CategoryListing({ slug, page }: { slug: string; page: number }) {
  const r = await loadCategory(slug);
  if (!r) notFound();
  const { category, categories } = r;
  const all = (await getPublishedSummaries()).filter((a) => a.categoryId === category.id);
  const pg = paginate(all, page);
  if (!pg) notFound();
  const basePath = magazineCategoryPath(category.slug);
  const path = listPagePath(basePath, page);
  const crumbs: Crumb[] = [
    { name: 'ホーム', path: '/' },
    { name: MAGAZINE_NAME, path: MAGAZINE_PATH },
    { name: category.name, path: basePath },
    ...(page > 1 ? [{ name: `${page}ページ目`, path }] : []),
  ];
  return (
    <>
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <Masthead variant="compact" categories={categories} currentCategorySlug={category.slug} />
      <div className="mz-wrap">
        <Breadcrumbs items={crumbs} />
        <header className="mz-cathead">
          <h1 className="mz-cathead__title" style={{ ['--graphic-page-label' as string]: "'MAGAZINE / CATEGORY'" }}>
            {category.name}
            {page > 1 && <span className="mz-cathead__page">（{page}ページ目）</span>}
          </h1>
          {category.description && page === 1 && <p className="mz-cathead__desc">{category.description}</p>}
          <p className="mz-cathead__count">{all.length} 記事</p>
        </header>
        {category.slug === SUPPORT_ADS_CATEGORY_SLUG && page === 1 && <GuideCallout />}
        {all.length === 0 ? (
          <div className="mz-empty">
            <p className="mz-empty__title">このカテゴリーの記事を準備しています</p>
            <p><a href={MAGAZINE_PATH}>マガジンのトップへ</a></p>
          </div>
        ) : (
          <div className="mz-list">
            {pg.items.map((a, i) => (
              <ArticleCard key={a.id} a={a} variant={i === 0 && page === 1 ? 'hero' : 'grid'} headingLevel={2} eager={i === 0} />
            ))}
          </div>
        )}
        {pg.totalPages > 1 && (
          <nav className="mz-pager" aria-label="ページ送り">
            {page > 1 ? <a href={listPagePath(basePath, page - 1)} rel="prev" className="mz-pager__step">← 前へ</a> : <span className="mz-pager__step is-disabled">← 前へ</span>}
            <ol className="mz-pager__nums">
              {Array.from({ length: pg.totalPages }, (_, i) => i + 1).map((n) => (
                <li key={n}>
                  {n === page ? (
                    <span aria-current="page" className="mz-pager__num is-current">{n}</span>
                  ) : (
                    <a href={listPagePath(basePath, n)} className="mz-pager__num">{n}</a>
                  )}
                </li>
              ))}
            </ol>
            {page < pg.totalPages ? <a href={listPagePath(basePath, page + 1)} rel="next" className="mz-pager__step">次へ →</a> : <span className="mz-pager__step is-disabled">次へ →</span>}
          </nav>
        )}
      </div>
    </>
  );
}
