// 推しサーチ MAGAZINE 管理画面の上部ナビ（記事一覧・画像・カテゴリー）。
export default function MagazineAdminNav({ current }: { current: 'articles' | 'media' | 'categories' | 'setup' }) {
  const item = (href: string, label: string, active: boolean) => (
    <a
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`px-3 py-1.5 text-sm rounded ${active ? 'bg-slate-900 text-white font-bold' : 'text-slate-700 hover:bg-slate-200'}`}
    >
      {label}
    </a>
  );
  return (
    <div className="flex flex-wrap items-center gap-2 mb-4">
      <h1 className="text-lg font-bold mr-3">📰 推しサーチ MAGAZINE</h1>
      {item('/admin/magazine', '記事一覧', current === 'articles')}
      {item('/admin/magazine/media', '画像', current === 'media')}
      {item('/admin/magazine/categories', 'カテゴリー', current === 'categories')}
      {item('/admin/magazine/setup', 'テーブル作成', current === 'setup')}
    </div>
  );
}
