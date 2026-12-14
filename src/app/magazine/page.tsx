import type { Metadata } from 'next';
import { getPublicCategories, getPublishedSummaries } from '@/lib/magazine/public-store';
import { arrangeTop } from '@/lib/magazine/public-core';
import { MAGAZINE_NAME, MAGAZINE_PATH, absoluteUrl, magazineCategoryPath } from '@/lib/magazine/public-config';
import { breadcrumbJsonLd } from '@/lib/magazine/seo';
import Masthead from '@/components/magazine/public/Masthead';
import ArticleCard from '@/components/magazine/public/ArticleCard';
import GuideCallout from '@/components/magazine/public/GuideCallout';
import JsonLd from '@/components/magazine/public/JsonLd';

// 推しサーチ MAGAZINE トップ。リクエストごとに組み立てる（記事の一覧は unstable_cache・タグ magazine で1時間キャッシュし、
// 公開・非公開・更新時に revalidateMagazine() で即時に作り直す）。Vercel のページキャッシュの反映待ちの間に
// 非公開にした記事が一覧に残らないよう、ページ全体はキャッシュしない（記事ページと同じ方針）。
export const dynamic = 'force-dynamic';

const TITLE = `${MAGAZINE_NAME}｜推し活をもっと楽しむWebマガジン`;
const DESCRIPTION = '応援広告（センイル広告）や推し活サービスの選び方など、推し活に役立つ情報を推しサーチ編集部が調べてお届けするWebマガジンです。';

export async function generateMetadata(): Promise<Metadata> {
  const all = await getPublishedSummaries();
  const url = absoluteUrl(MAGAZINE_PATH);
  return {
    title: { absolute: TITLE },
    description: DESCRIPTION,
    alternates: { canonical: url },
    openGraph: { title: TITLE, description: DESCRIPTION, url, type: 'website', siteName: '推しサーチ', locale: 'ja_JP' },
    twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
    // 公開記事が1件も無いうちは検索エンジンに登録しない
    ...(all.some((a) => !a.noindex) ? {} : { robots: { index: false, follow: true } }),
  };
}

const secLabel = (label: string) => ({ ['--graphic-sec-label' as string]: `'${label}'` });

export default async function MagazineTopPage() {
  const [all, categories] = await Promise.all([getPublishedSummaries(), getPublicCategories()]);
  const { hero, subs, latest } = arrangeTop(all);
  const withArticles = categories.filter((c) => c.articleCount > 0);

  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: 'ホーム', path: '/' }, { name: MAGAZINE_NAME, path: MAGAZINE_PATH }])} />
      <Masthead variant="hero" categories={categories} />

      <div className="mz-wrap mz-top">
        {!hero ? (
          <div className="mz-empty">
            <p className="mz-empty__title">最初の記事を準備しています</p>
            <p>公開までのあいだは、推しサーチのガイドやサービス比較をご覧ください。</p>
          </div>
        ) : (
          <section className="mz-section mz-featured" style={secLabel('FEATURED')} aria-labelledby="mz-featured-h">
            <h2 id="mz-featured-h" className="mz-section__title">{subs.length > 0 || hero.isFeatured ? '注目の特集' : '最新の記事'}</h2>
            <div className={`mz-featured__grid${subs.length > 0 ? ' has-subs' : ''}`}>
              <ArticleCard a={hero} variant="hero" eager />
              {subs.length > 0 && (
                <div className="mz-featured__subs">
                  {subs.map((a) => (
                    <ArticleCard key={a.id} a={a} variant="row" />
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {latest.length > 0 && (
          <section className="mz-section" style={secLabel('LATEST')} aria-labelledby="mz-latest-h">
            <h2 id="mz-latest-h" className="mz-section__title">新着記事</h2>
            <div className="mz-grid">
              {latest.map((a) => (
                <ArticleCard key={a.id} a={a} variant="grid" />
              ))}
            </div>
          </section>
        )}

        {withArticles.length > 0 && (
          <section className="mz-section" style={secLabel('CATEGORY')} aria-labelledby="mz-cat-h">
            <h2 id="mz-cat-h" className="mz-section__title">カテゴリーから探す</h2>
            <ul className="mz-cats">
              {withArticles.map((c) => (
                <li key={c.id}>
                  <a href={magazineCategoryPath(c.slug)} className="mz-cats__item">
                    <span className="mz-cats__name">{c.name}</span>
                    {c.description && <span className="mz-cats__desc">{c.description}</span>}
                    <span className="mz-cats__count">{c.articleCount} 記事 →</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mz-section" style={secLabel('OSHI SEARCH')} aria-labelledby="mz-more-h">
          <h2 id="mz-more-h" className="mz-section__title">推しサーチでできること</h2>
          <GuideCallout />
          <ul className="mz-links">
            <li><a href="/">推しの写真集・グッズ・出演作品を探す<span aria-hidden="true">→</span></a></li>
            <li><a href="/oshikatsu">推し活サービスを比較する<span aria-hidden="true">→</span></a></li>
            <li><a href="/oshi-vod">推しに合うサブスク診断<span aria-hidden="true">→</span></a></li>
          </ul>
        </section>
      </div>
    </>
  );
}
