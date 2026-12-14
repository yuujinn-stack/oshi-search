import { listCategoriesAdmin } from '@/lib/magazine/admin-store';
import RedisErrorBanner from '@/components/admin/RedisErrorBanner';
import MagazineAdminNav from '../MagazineAdminNav';
import CategoryManager from './CategoryManager';

// 推しサーチ MAGAZINE：カテゴリー管理。認証は src/proxy.ts（/admin/*）。
export const dynamic = 'force-dynamic';

export default async function MagazineCategoriesPage() {
  let categories: Awaited<ReturnType<typeof listCategoriesAdmin>>;
  try {
    categories = await listCategoriesAdmin();
  } catch (err) {
    return <RedisErrorBanner detail={`マガジンのテーブルを読み込めません: ${String(err).slice(0, 200)}`} />;
  }
  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <MagazineAdminNav current="categories" />
      <CategoryManager
        initial={categories.map((c) => ({
          id: c.id,
          slug: c.slug,
          name: c.name,
          description: c.description,
          seoTitle: c.seoTitle,
          metaDescription: c.metaDescription,
          sortOrder: c.sortOrder,
          isActive: c.isActive,
          articleCount: c.articleCount,
        }))}
      />
    </div>
  );
}
