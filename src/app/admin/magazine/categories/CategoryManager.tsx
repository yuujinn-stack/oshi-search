'use client';
// 推しサーチ MAGAZINE：カテゴリーの追加・編集・削除（記事が無いカテゴリーだけ削除できる）。
import { useState } from 'react';

interface Category {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  seoTitle: string | null;
  metaDescription: string | null;
  sortOrder: number;
  isActive: boolean;
  articleCount: number;
}

type Draft = Omit<Category, 'id' | 'articleCount'>;

const EMPTY: Draft = { slug: '', name: '', description: null, seoTitle: null, metaDescription: null, sortOrder: 0, isActive: true };

function Form({ value, onChange }: { value: Draft; onChange: (d: Draft) => void }) {
  const f = <K extends keyof Draft>(k: K, v: Draft[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="grid gap-2 sm:grid-cols-2 text-sm">
      <label className="block">
        <span className="block text-xs font-bold mb-1">カテゴリー名</span>
        <input value={value.name} onChange={(e) => f('name', e.target.value)} maxLength={40} className="w-full border rounded px-2 py-1" />
      </label>
      <label className="block">
        <span className="block text-xs font-bold mb-1">スラッグ（/magazine/category/〜）</span>
        <input value={value.slug} onChange={(e) => f('slug', e.target.value.trim().toLowerCase())} maxLength={80} className="w-full border rounded px-2 py-1 font-mono" placeholder="support-ads" />
      </label>
      <label className="block sm:col-span-2">
        <span className="block text-xs font-bold mb-1">説明（カテゴリーページの冒頭に表示）</span>
        <textarea value={value.description ?? ''} onChange={(e) => f('description', e.target.value || null)} maxLength={400} rows={2} className="w-full border rounded px-2 py-1" />
      </label>
      <label className="block">
        <span className="block text-xs font-bold mb-1">SEOタイトル（任意）</span>
        <input value={value.seoTitle ?? ''} onChange={(e) => f('seoTitle', e.target.value || null)} maxLength={70} className="w-full border rounded px-2 py-1" />
      </label>
      <label className="block">
        <span className="block text-xs font-bold mb-1">並び順（小さいほど先）</span>
        <input type="number" value={value.sortOrder} onChange={(e) => f('sortOrder', Number(e.target.value) || 0)} className="w-24 border rounded px-2 py-1" />
      </label>
      <label className="block sm:col-span-2">
        <span className="block text-xs font-bold mb-1">メタディスクリプション（任意）</span>
        <textarea value={value.metaDescription ?? ''} onChange={(e) => f('metaDescription', e.target.value || null)} maxLength={160} rows={2} className="w-full border rounded px-2 py-1" />
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={value.isActive} onChange={(e) => f('isActive', e.target.checked)} />
        <span>公開ページに表示する</span>
      </label>
    </div>
  );
}

export default function CategoryManager({ initial }: { initial: Category[] }) {
  const [items, setItems] = useState(initial);
  const [adding, setAdding] = useState<Draft | null>(null);
  const [editing, setEditing] = useState<{ id: number; draft: Draft } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function call(url: string, method: string, body?: unknown) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? `失敗しました（${res.status}）`);
      const list = await fetch('/api/admin/magazine/categories').then((r) => r.json());
      setItems(list.items);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {error && <p className="p-3 text-sm bg-red-50 text-red-800 border border-red-300 rounded whitespace-pre-wrap">{error}</p>}
      {adding ? (
        <div className="p-4 border rounded bg-white space-y-3">
          <h2 className="font-bold">カテゴリーを追加</h2>
          <Form value={adding} onChange={setAdding} />
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={async () => (await call('/api/admin/magazine/categories', 'POST', adding)) && setAdding(null)} className="px-3 py-1.5 rounded bg-slate-900 text-white text-sm font-bold disabled:opacity-50">追加する</button>
            <button type="button" onClick={() => setAdding(null)} className="px-3 py-1.5 rounded border text-sm">やめる</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setAdding({ ...EMPTY })} className="px-3 py-2 rounded bg-orange-600 text-white text-sm font-bold">＋ カテゴリーを追加</button>
      )}

      <ul className="divide-y border rounded bg-white">
        {items.length === 0 && <li className="p-4 text-sm text-slate-500">カテゴリーはまだありません。</li>}
        {items.map((c) =>
          editing?.id === c.id ? (
            <li key={c.id} className="p-4 space-y-3 bg-orange-50">
              <Form value={editing.draft} onChange={(draft) => setEditing({ id: c.id, draft })} />
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={async () => (await call(`/api/admin/magazine/categories/${c.id}`, 'PATCH', editing.draft)) && setEditing(null)} className="px-3 py-1.5 rounded bg-slate-900 text-white text-sm font-bold disabled:opacity-50">保存</button>
                <button type="button" onClick={() => setEditing(null)} className="px-3 py-1.5 rounded border text-sm">やめる</button>
              </div>
            </li>
          ) : (
            <li key={c.id} className="p-3 flex flex-wrap items-center gap-3 text-sm">
              <span className="font-bold">{c.name}</span>
              <span className="font-mono text-xs text-slate-500">/magazine/category/{c.slug}</span>
              {!c.isActive && <span className="text-xs px-1.5 rounded bg-slate-200">非表示</span>}
              <span className="text-xs text-slate-500">記事 {c.articleCount} 件 ・ 並び順 {c.sortOrder}</span>
              <span className="ml-auto flex gap-2">
                <button type="button" onClick={() => setEditing({ id: c.id, draft: { slug: c.slug, name: c.name, description: c.description, seoTitle: c.seoTitle, metaDescription: c.metaDescription, sortOrder: c.sortOrder, isActive: c.isActive } })} className="px-2 py-1 border rounded text-xs">編集</button>
                <button
                  type="button"
                  disabled={busy || c.articleCount > 0}
                  title={c.articleCount > 0 ? '記事があるカテゴリーは削除できません' : undefined}
                  onClick={() => window.confirm(`「${c.name}」を削除しますか？`) && void call(`/api/admin/magazine/categories/${c.id}`, 'DELETE')}
                  className="px-2 py-1 border rounded text-xs text-red-700 disabled:opacity-40"
                >
                  削除
                </button>
              </span>
            </li>
          ),
        )}
      </ul>
      <p className="text-xs text-slate-500">カテゴリーページの URL は /magazine/category/（スラッグ）です。記事があるカテゴリーのスラッグを変えると URL が変わり、旧 URL は転送されないため、公開後は変えないでください。記事が0件のカテゴリーは公開ページのナビ・トップ・サイトマップに出ません。</p>
    </div>
  );
}
