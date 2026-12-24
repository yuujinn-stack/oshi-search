import { notFound } from 'next/navigation';
import { getArticleAdmin, getPublishCheck, listAuthors, listCategoriesAdmin } from '@/lib/magazine/admin-store';
import { validateArticleContent, emptyDoc } from '@/lib/magazine/content-schema';
import ArticleEditor, { type EditorArticle } from '@/components/admin/magazine-editor/ArticleEditor';
import type { ArticleStatus } from '@/lib/magazine/article-input';
import { getAdminExternalAdCatalog } from '@/server/magazine/external-ads';

// 推しサーチ MAGAZINE：記事の編集画面。認証は src/proxy.ts（/admin/*）。
export const dynamic = 'force-dynamic';

export default async function MagazineEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ import?: string }>;
}) {
  const raw = (await params).id;
  const id = /^\d{1,9}$/.test(raw) ? Number(raw) : 0;
  if (!id) notFound();
  const [row, categories, authors, adCatalog] = await Promise.all([getArticleAdmin(id), listCategoriesAdmin(), listAuthors(), getAdminExternalAdCatalog()]);
  if (!row) notFound();
  const v = validateArticleContent(row.contentJson);
  const initial: EditorArticle = {
    id: row.id,
    slug: row.slug,
    title: row.title,
    seoTitle: row.seoTitle,
    metaDescription: row.metaDescription,
    excerpt: row.excerpt,
    contentJson: v.ok ? v.doc : emptyDoc(),
    status: row.status as ArticleStatus,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    contentUpdatedAt: row.contentUpdatedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
    categoryId: row.categoryId,
    authorId: row.authorId,
    eyecatchMediaId: row.eyecatchMediaId,
    eyecatchUrl: row.eyecatchUrl,
    eyecatchAlt: row.eyecatchAlt,
    isFeatured: row.isFeatured,
    featuredOrder: row.featuredOrder,
    noindex: row.noindex,
    primaryKeyword: row.primaryKeyword,
    lockVersion: row.lockVersion,
    source: row.source,
  };
  return (
    <>
      {!v.ok && (
        <div className="max-w-7xl mx-auto px-3 pt-3 text-sm text-red-700">
          保存されている本文を読み込めませんでした（{v.errors[0]}）。保存履歴から以前の版を読み込んでください。
        </div>
      )}
      <ArticleEditor
        initial={initial}
        initialCheck={await getPublishCheck(row)}
        categories={categories.map((c) => ({ id: c.id, name: c.isActive ? c.name : `${c.name}（非表示）` }))}
        authors={authors.map((a) => ({ id: a.id, name: a.name }))}
        openImport={(await searchParams).import === 'markdown'}
        adCatalog={adCatalog.ads}
        adCatalogLoaded={adCatalog.ok}
      />
    </>
  );
}
