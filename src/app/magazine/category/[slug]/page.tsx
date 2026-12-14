import type { Metadata } from 'next';
import CategoryListing, { categoryListingMetadata } from '@/components/magazine/public/CategoryListing';

// 推しサーチ MAGAZINE カテゴリー別の記事一覧（1ページ目）。表示中でないカテゴリーは 404、記事が0件のカテゴリーは noindex。
// 25件目以降は /magazine/category/[slug]/page/[n]。
// リクエストごとに組み立てる（記事の一覧は unstable_cache のタグで即時更新）。404 になったページの古いキャッシュが
// Vercel に残らないように ISR にしない（記事ページと同じ理由。src/app/magazine/[slug]/page.tsx）
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return categoryListingMetadata((await params).slug, 1);
}

export default async function MagazineCategoryPage({ params }: Props) {
  return <CategoryListing slug={(await params).slug} page={1} />;
}
