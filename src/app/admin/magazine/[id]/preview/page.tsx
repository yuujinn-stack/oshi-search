import { notFound } from 'next/navigation';
import { getArticleAdmin, getPublishCheck, listAuthors, listCategoriesAdmin } from '@/lib/magazine/admin-store';
import { extractHeadings, extractPlainText, readingMinutes, validateArticleContent } from '@/lib/magazine/content-schema';
import { STATUS_LABEL, type ArticleStatus } from '@/lib/magazine/article-input';
import ArticleRenderer from '@/components/magazine/ArticleRenderer';
import { externalAdKeys } from '@/lib/magazine/affiliates';
import { catalogByKey, getAdminExternalAdCatalog } from '@/server/magazine/external-ads';
import '@/components/magazine/magazine-article.css';

// 推しサーチ MAGAZINE：記事のプレビュー（保存済みの内容）。
// 管理画面の中（/admin/*）なので、ログインが必要・noindex（src/app/admin/layout.tsx）・robots.txt でも除外。
// 公開ページと同じ ArticleRenderer で描画する。広告ブロックはダミー表示（運営者の閲覧で広告の表示・クリックを計測させない）。
export const dynamic = 'force-dynamic';

function fmt(d: Date | null): string {
  return d ? d.toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'long', day: 'numeric' }) : '';
}

export default async function MagazinePreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const raw = (await params).id;
  const id = /^\d{1,9}$/.test(raw) ? Number(raw) : 0;
  if (!id) notFound();
  const row = await getArticleAdmin(id);
  if (!row) notFound();
  const [categories, authors, check] = await Promise.all([listCategoriesAdmin(), listAuthors(), getPublishCheck(row)]);
  const v = validateArticleContent(row.contentJson);
  // 推し活サービスのアフィリエイト管理（DB）の広告：状態つきで渡し、本番で表示されないものは理由を添えてダミー表示する
  const externalAds = v.ok && externalAdKeys(v.doc.content).length > 0 ? catalogByKey((await getAdminExternalAdCatalog()).ads) : {};
  const category = categories.find((c) => c.id === row.categoryId);
  const author = authors.find((a) => a.id === row.authorId);
  const toc = v.ok ? extractHeadings(v.doc) : [];
  const minutes = v.ok ? readingMinutes(extractPlainText(v.doc)) : 0;

  return (
    <div className="bg-[#F4F4F1] min-h-screen pb-16">
      <div className="sticky top-0 z-10 bg-amber-300 text-amber-950 text-sm px-4 py-2 flex flex-wrap gap-3 items-center">
        <b>プレビュー（{STATUS_LABEL[row.status as ArticleStatus] ?? row.status}）</b>
        <span>公開ページではありません。保存済みの内容を表示しています。</span>
        <a href={`/admin/magazine/${row.id}`} className="underline ml-auto">編集に戻る</a>
      </div>
      {(check.errors.length > 0 || check.warnings.length > 0) && (
        <div className="max-w-[760px] mx-auto mt-4 px-4 text-xs">
          {check.errors.map((e) => <p key={e} className="text-red-700">✕ {e}</p>)}
          {check.warnings.map((w) => <p key={w} className="text-amber-700">△ {w}</p>)}
        </div>
      )}
      <article className="max-w-[760px] mx-auto mt-4 bg-white px-4 sm:px-10 py-8 border border-[#D9D8D1]">
        <p className="text-xs text-slate-500 mb-2">{category?.name ?? 'カテゴリー未設定'}</p>
        <h1 className="text-[24px] sm:text-[30px] leading-snug font-black text-[#0A0A0A] mb-3">{row.title || '（無題）'}</h1>
        <p className="text-xs text-slate-500 mb-5">
          {row.publishedAt ? `公開日 ${fmt(row.publishedAt)}` : '未公開'}
          {row.contentUpdatedAt && row.publishedAt && row.contentUpdatedAt.getTime() !== row.publishedAt.getTime() ? ` ・ 更新日 ${fmt(row.contentUpdatedAt)}` : ''}
          {author ? ` ・ ${author.name}` : ''}
          {minutes ? ` ・ 約${minutes}分で読めます` : ''}
        </p>
        {row.eyecatchUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.eyecatchUrl} alt={row.eyecatchAlt ?? ''} className="w-full aspect-[1200/630] object-cover border border-[#D9D8D1] mb-6" />
        )}
        {toc.length > 0 && (
          <nav aria-label="目次" className="mb-8 border-2 border-[#0A0A0A] p-4">
            <p className="font-black mb-2">目次</p>
            <ol className="text-sm space-y-1">
              {toc.map((h) => (
                <li key={h.id} style={{ paddingLeft: (h.level - 2) * 16 }}>
                  <a href={`#${h.id}`} className="text-blue-800 hover:underline">{h.text}</a>
                </li>
              ))}
            </ol>
          </nav>
        )}
        {v.ok ? <ArticleRenderer doc={v.doc} articleSlug={row.slug} preview externalAds={externalAds} /> : <p className="text-red-700">本文を表示できません: {v.errors[0]}</p>}
      </article>
    </div>
  );
}
