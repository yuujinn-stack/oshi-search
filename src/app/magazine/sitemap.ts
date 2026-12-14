import type { MetadataRoute } from 'next';
import { getMagazineSitemapEntries } from '@/lib/magazine/sitemap';

// 推しサーチ MAGAZINE 専用のサイトマップ（/magazine/sitemap.xml）。robots.txt から参照する（公開設定のときだけ）。
// 既存のサイトマップ（/sitemap.xml・デプロイ時に1回だけ作る）とは分けている：
//   マガジンの記事は公開・更新のたびに作り直す必要があるが、既存のサイトマップを作り直すと人物・作品などの重い読み取りが毎回走るため。
// 記事の一覧は公開ページと同じキャッシュ（unstable_cache・タグ magazine）を使うので、ここで新たな DB の読み取りはほぼ発生しない。
// 公開設定でないとき・読み取りに失敗したときは空のサイトマップを返す（エラーはログに残す）。
// リクエストごとに組み立てる（force-dynamic）。Vercel ではこのルートの ISR のコピーが記事の公開・非公開で作り直されず、
// 古いサイトマップが残ったため（2026-12-14 Preview で確認）。記事の一覧自体は unstable_cache（タグ magazine）を使うので、
// 公開・更新のたびに即時に新しくなり、DB の読み取りは1時間に1回＋公開・更新のときだけ。
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return getMagazineSitemapEntries();
}
