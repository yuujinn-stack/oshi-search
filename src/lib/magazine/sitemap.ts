import 'server-only';
// 推しサーチ MAGAZINE のサイトマップ項目（マガジン専用のサイトマップ src/app/magazine/sitemap.ts から呼ぶ）。
// - 公開設定（MAGAZINE_PUBLIC_ENABLED）でなければ空
// - 公開中・noindex でない記事、記事のあるカテゴリー、トップ（記事が1件以上のとき）だけ
// - 読み取りに失敗しても例外を外に出さない（既存のサイトマップを必ず出す）。エラーは console.error に残す
import { isMagazinePublic } from './public-config';
import { buildMagazineSitemap, type SitemapEntry } from './public-core';
import { getPublicCategories, getPublishedSummaries, readMagazineSafely } from './public-store';

export async function getMagazineSitemapEntries(): Promise<SitemapEntry[]> {
  if (!isMagazinePublic()) return [];
  return readMagazineSafely(
    'サイトマップ',
    async () => {
      const [all, categories] = await Promise.all([getPublishedSummaries(), getPublicCategories()]);
      return buildMagazineSitemap(all, categories);
    },
    [],
  );
}
