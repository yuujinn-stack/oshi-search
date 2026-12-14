import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CategoryListing, { categoryListingMetadata, parsePageParam } from '@/components/magazine/public/CategoryListing';

// 推しサーチ MAGAZINE カテゴリー別の記事一覧（2ページ目以降）。範囲外・不正なページ番号は 404。
export const revalidate = 3600;
export const dynamicParams = true;
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string; page: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await params;
  const page = parsePageParam(p.page);
  if (!page) return { robots: { index: false, follow: false } };
  return categoryListingMetadata(p.slug, page);
}

export default async function MagazineCategoryPagedPage({ params }: Props) {
  const p = await params;
  const page = parsePageParam(p.page);
  if (!page) notFound();
  return <CategoryListing slug={p.slug} page={page} />;
}
