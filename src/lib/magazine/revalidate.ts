// 推しサーチ MAGAZINE：公開ページのキャッシュの再生成（記事の公開・非公開・公開中の記事の更新・カテゴリー変更のとき）。
// 公開ページは、記事の読み取りに次のタグを付けてキャッシュする（src/lib/magazine/public-store.ts）:
//   MAGAZINE_CACHE_TAG                 … トップ・カテゴリー一覧・関連記事・サイトマップなど一覧系すべて
//   magazineArticleTag(slug)           … 記事詳細（旧スラッグのリダイレクト判定を含む）
// データのタグに加えて、ページ自体（ISR）も作り直す:
//   /magazine 配下すべて（layout 単位）・/magazine/sitemap.xml（マガジン専用のサイトマップ）・/support-ads（応援広告の新着記事を表示）
// 既存の /sitemap.xml は作り直さない（マガジンの項目を含まないため。人物・作品などの重い読み取りを走らせない）
// 非公開にした記事は、この再生成で古いキャッシュからも見られなくなる。
// Next.js のリクエスト外（スクリプト・テスト）では何もしない（既存の public-listing-cache.ts と同じ扱い）。
import { revalidatePath, revalidateTag } from 'next/cache';

export const MAGAZINE_CACHE_TAG = 'magazine';
export const MAGAZINE_REVALIDATE_SECONDS = 3600;

export function magazineArticleTag(slug: string): string {
  return `magazine-article:${slug}`;
}

export function revalidateMagazine(slugs: readonly (string | null | undefined)[] = []): void {
  try {
    revalidateTag(MAGAZINE_CACHE_TAG, { expire: 0 });
    for (const s of new Set(slugs.filter((x): x is string => !!x))) {
      revalidateTag(magazineArticleTag(s), { expire: 0 });
    }
    revalidatePath('/magazine', 'layout');
    revalidatePath('/magazine/sitemap.xml');
    revalidatePath('/support-ads');
  } catch {
    // リクエスト外など、再検証できない場面では何もしない
  }
}
