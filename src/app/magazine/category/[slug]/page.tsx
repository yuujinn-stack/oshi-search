import type { Metadata } from 'next';
import CategoryListing, { categoryListingMetadata } from '@/components/magazine/public/CategoryListing';

// 推しサーチ MAGAZINE カテゴリー別の記事一覧（1ページ目）。表示中でないカテゴリーは 404、記事が0件のカテゴリーは noindex。
// 25件目以降は /magazine/category/[slug]/page/[n]。
export const revalidate = 3600;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return categoryListingMetadata((await params).slug, 1);
}

export default async function MagazineCategoryPage({ params }: Props) {
  return <CategoryListing slug={(await params).slug} page={1} />;
}
