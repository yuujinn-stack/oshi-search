'use client';
// 新しい記事（下書き）を作って編集画面を開く。「Markdown から作成」は、作成後に Markdown の取り込み画面を開く。
import { useState } from 'react';

export default function NewArticleButton({ fromMarkdown = false }: { fromMarkdown?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function create() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/magazine/articles', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fromMarkdown ? { source: 'markdown' } : {}) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? `作成できませんでした（${res.status}）`);
      window.location.href = `/admin/magazine/${d.id}${fromMarkdown ? '?import=markdown' : ''}`;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={create}
        disabled={busy}
        className={`px-3 py-2 rounded font-bold text-sm disabled:opacity-50 ${fromMarkdown ? 'border border-orange-600 text-orange-700 bg-white' : 'bg-orange-600 text-white'}`}
      >
        {busy ? '作成中…' : fromMarkdown ? 'Markdown から作成' : '＋ 新規記事'}
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
