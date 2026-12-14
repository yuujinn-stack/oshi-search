import { listArticlesAdmin, listCategoriesAdmin } from '@/lib/magazine/admin-store';
import { ARTICLE_STATUSES, STATUS_LABEL, type ArticleStatus } from '@/lib/magazine/article-input';
import RedisErrorBanner from '@/components/admin/RedisErrorBanner';
import MagazineAdminNav from './MagazineAdminNav';
import NewArticleButton from './NewArticleButton';

// 推しサーチ MAGAZINE：記事一覧（管理画面）。認証は src/proxy.ts（/admin/*）。
export const dynamic = 'force-dynamic';

function fmt(d: Date | null): string {
  return d ? d.toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }) : '—';
}

const STATUS_STYLE: Record<ArticleStatus, string> = {
  draft: 'bg-slate-200 text-slate-700',
  published: 'bg-green-600 text-white',
  private: 'bg-amber-200 text-amber-900',
};

export default async function MagazineAdminPage({ searchParams }: { searchParams: Promise<{ status?: string; category?: string; q?: string }> }) {
  const sp = await searchParams;
  const status = ARTICLE_STATUSES.find((s) => s === sp.status);
  const categoryId = Number(sp.category) > 0 ? Number(sp.category) : undefined;
  const q = (sp.q ?? '').trim().slice(0, 100);

  let articles: Awaited<ReturnType<typeof listArticlesAdmin>>;
  let categories: Awaited<ReturnType<typeof listCategoriesAdmin>>;
  try {
    [articles, categories] = await Promise.all([listArticlesAdmin({ status, categoryId, q: q || undefined }), listCategoriesAdmin()]);
  } catch (err) {
    return <RedisErrorBanner detail={`マガジンのテーブルを読み込めません（/admin/db-init が未実行の可能性があります）: ${String(err).slice(0, 200)}`} />;
  }
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { status, category: categoryId ? String(categoryId) : undefined, q: q || undefined, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `?${s}` : '';
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      <MagazineAdminNav current="articles" />
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <NewArticleButton />
        <NewArticleButton fromMarkdown />
        <div className="flex gap-1 ml-2 text-sm">
          <a href={`/admin/magazine${qs({ status: undefined })}`} className={`px-2 py-1 rounded ${!status ? 'bg-slate-800 text-white' : 'hover:bg-slate-200'}`}>すべて</a>
          {ARTICLE_STATUSES.map((s) => (
            <a key={s} href={`/admin/magazine${qs({ status: s })}`} className={`px-2 py-1 rounded ${status === s ? 'bg-slate-800 text-white' : 'hover:bg-slate-200'}`}>
              {STATUS_LABEL[s]}
            </a>
          ))}
        </div>
        <form className="flex gap-1 ml-auto text-sm" action="/admin/magazine">
          {status && <input type="hidden" name="status" value={status} />}
          <select name="category" defaultValue={categoryId ?? ''} className="border rounded px-1 py-1">
            <option value="">全カテゴリー</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <input name="q" defaultValue={q} placeholder="タイトル・スラッグ" className="border rounded px-2 py-1 w-44" />
          <button className="px-3 py-1 border rounded bg-white">絞り込み</button>
        </form>
      </div>

      {articles.length === 0 ? (
        <p className="text-sm text-slate-500 py-10 text-center">記事はまだありません。「＋ 新規記事」から作成できます。</p>
      ) : (
        <div className="overflow-x-auto border rounded bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-100 text-left text-xs text-slate-600">
              <tr>
                <th className="px-3 py-2">状態</th>
                <th className="px-3 py-2">タイトル</th>
                <th className="px-3 py-2">カテゴリー</th>
                <th className="px-3 py-2 text-right">文字数</th>
                <th className="px-3 py-2">広告</th>
                <th className="px-3 py-2">公開日</th>
                <th className="px-3 py-2">最終保存</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {articles.map((a) => (
                <tr key={a.id} className="hover:bg-orange-50">
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${STATUS_STYLE[a.status as ArticleStatus] ?? ''}`}>{STATUS_LABEL[a.status as ArticleStatus] ?? a.status}</span>
                    {a.isFeatured && <span className="ml-1 text-xs text-orange-700">★特集</span>}
                  </td>
                  <td className="px-3 py-2">
                    <a href={`/admin/magazine/${a.id}`} className="font-bold text-blue-800 hover:underline">{a.title || '（無題）'}</a>
                    <div className="text-xs text-slate-400 font-mono">
                      {a.status === 'published' ? (
                        <a href={`/magazine/${a.slug}`} target="_blank" rel="noopener" className="hover:underline">/magazine/{a.slug} ↗</a>
                      ) : (
                        `/magazine/${a.slug}`
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">{a.categoryId ? catName.get(a.categoryId) ?? '（削除済み）' : <span className="text-red-600">未設定</span>}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{a.textLength.toLocaleString()}</td>
                  <td className="px-3 py-2 whitespace-nowrap text-xs">{a.adCount > 0 ? <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 font-bold">PR {a.adCount}</span> : <span className="text-slate-400">なし</span>}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmt(a.publishedAt)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{a.updatedAt.toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
