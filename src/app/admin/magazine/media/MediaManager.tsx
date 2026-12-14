'use client';
// 推しサーチ MAGAZINE：アップロード済み画像の一覧・代替テキスト（alt）とキャプションの修正・削除。
// - ここで直す alt・キャプションは「画像の既定値」（これから本文に入れるとき・アイキャッチに選ぶときに使う）。
//   すでに記事に入れた画像の alt・キャプションは、各記事の編集画面の画像の下の欄で直す（記事ごとに文脈が違うため）
// - 削除は、記事（削除済みの記事を含む）・保存履歴のどこからも使われていない画像だけ。サーバー側でも同じ確認をする
import { useCallback, useEffect, useState } from 'react';

interface Usage {
  articles: { id: number; title: string; status: string; deleted: boolean; asEyecatch: boolean }[];
  revisionCount: number;
}
interface Item {
  id: number;
  url: string;
  variants: { w: number; url: string }[];
  width: number;
  height: number;
  bytes: number;
  alt: string;
  caption: string | null;
  originalFilename: string | null;
  createdAt: string;
  usage?: Usage;
}

const STATUS: Record<string, string> = { draft: '下書き', published: '公開中', private: '非公開' };

function Row({ item, onChanged, onDeleted }: { item: Item; onChanged: (m: Item) => void; onDeleted: (id: number) => void }) {
  const [alt, setAlt] = useState(item.alt);
  const [caption, setCaption] = useState(item.caption ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = alt !== item.alt || caption !== (item.caption ?? '');
  const used = (item.usage?.articles.length ?? 0) > 0 || (item.usage?.revisionCount ?? 0) > 0;

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/magazine/media/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alt, caption }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? `失敗しました（${res.status}）`);
      onChanged({ ...item, alt: d.media.alt, caption: d.media.caption });
      setMsg({ ok: true, text: '保存しました' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm('この画像を削除しますか？（保存先のファイルも削除され、元に戻せません）')) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/magazine/media/${item.id}`, { method: 'DELETE' });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? `失敗しました（${res.status}）`);
      if (d.warning) window.alert(d.warning);
      onDeleted(item.id);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
      setBusy(false);
    }
  }

  return (
    <li className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)] p-3 border border-slate-300 rounded bg-white">
      <a href={item.url} target="_blank" rel="noopener" className="block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.variants[0]?.url ?? item.url} alt={item.alt} className="w-full aspect-video object-contain bg-slate-100 border rounded" loading="lazy" />
      </a>
      <div className="min-w-0 space-y-2 text-sm">
        <p className="text-xs text-slate-500 break-all">
          ID {item.id} ・ {item.width}×{item.height} ・ {Math.round(item.bytes / 1024)}KB ・ {item.originalFilename ?? '（元のファイル名なし）'} ・{' '}
          {new Date(item.createdAt).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' })}
        </p>
        <label className="block">
          <span className="block text-xs font-bold mb-0.5">
            代替テキスト（alt）{!alt.trim() && <span className="ml-1 text-red-600">未設定</span>}
          </span>
          <input value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={200} className="w-full border rounded px-2 py-1" />
        </label>
        <label className="block">
          <span className="block text-xs font-bold mb-0.5">キャプション（任意）</span>
          <input value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={300} className="w-full border rounded px-2 py-1" />
        </label>
        <div className="text-xs">
          {item.usage === undefined ? null : used ? (
            <div className="text-slate-700">
              <span className="font-bold">使用中：</span>
              {item.usage.articles.map((a) => (
                <a key={a.id} href={`/admin/magazine/${a.id}`} className="inline-block mr-2 text-blue-700 underline">
                  {a.title || '（無題）'}（{a.deleted ? '削除済み' : (STATUS[a.status] ?? a.status)}{a.asEyecatch ? '・アイキャッチ' : ''}）
                </a>
              ))}
              {item.usage.revisionCount > 0 && <span className="text-slate-500">保存履歴 {item.usage.revisionCount} 件</span>}
            </div>
          ) : (
            <span className="text-slate-500">どの記事・保存履歴でも使われていません</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={busy || !changed} onClick={() => void save()} className="px-3 py-1 rounded bg-slate-900 text-white font-bold disabled:opacity-40">
            保存
          </button>
          <button
            type="button"
            disabled={busy || used}
            onClick={() => void remove()}
            className="px-3 py-1 rounded border border-red-400 text-red-700 disabled:opacity-40"
            title={used ? '使われている画像は削除できません' : undefined}
          >
            削除
          </button>
          {msg && <span className={msg.ok ? 'text-green-700 text-xs' : 'text-red-700 text-xs whitespace-pre-wrap'}>{msg.text}</span>}
        </div>
      </div>
    </li>
  );
}

export default function MediaManager() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'unused' | 'noalt'>('all');

  const load = useCallback(() => {
    fetch('/api/admin/magazine/media?limit=200&usage=1')
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error ?? `読み込めませんでした（${r.status}）`);
        setItems(d.items);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);
  useEffect(load, [load]);

  const shown = (items ?? []).filter((m) => {
    if (filter === 'unused') return (m.usage?.articles.length ?? 0) === 0 && (m.usage?.revisionCount ?? 0) === 0;
    if (filter === 'noalt') return !m.alt.trim();
    return true;
  });

  return (
    <div className="space-y-3">
      <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600 space-y-1">
        <p>ここで直す代替テキスト・キャプションは、これから本文に入れるとき・アイキャッチに選ぶときの既定値です。すでに記事に入れた画像は、記事の編集画面（画像の下の欄）で直してください。</p>
        <p>削除できるのは、どの記事（削除済みの記事を含む）・保存履歴でも使われていない画像だけです。この環境の保存先のファイルだけを削除します。</p>
      </div>
      <div className="flex gap-2 text-sm">
        {(
          [
            ['all', 'すべて'],
            ['unused', '使われていない画像'],
            ['noalt', 'alt 未設定'],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} className={`px-3 py-1 rounded border ${filter === k ? 'bg-slate-900 text-white' : 'bg-white'}`}>
            {label}
          </button>
        ))}
        <span className="ml-auto text-xs text-slate-500 self-center">{items ? `${shown.length} / ${items.length} 件` : ''}</span>
      </div>
      {error && <p className="text-red-700 text-sm">{error}</p>}
      {items === null && !error && <p className="text-sm text-slate-500">読み込み中…</p>}
      <ul className="space-y-3">
        {shown.map((m) => (
          <Row
            key={m.id}
            item={m}
            onChanged={(u) => setItems((xs) => xs?.map((x) => (x.id === u.id ? u : x)) ?? null)}
            onDeleted={(id) => setItems((xs) => xs?.filter((x) => x.id !== id) ?? null)}
          />
        ))}
      </ul>
    </div>
  );
}
