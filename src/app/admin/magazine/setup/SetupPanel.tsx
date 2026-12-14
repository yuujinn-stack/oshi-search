'use client';
// 推しサーチ MAGAZINE：専用テーブルの状態の表示と作成ボタン。実行前に、接続先・実行する SQL を表示して確認を求める。
import { useCallback, useEffect, useState } from 'react';

interface Status {
  target: { vercelEnv: string | null; endpointId: string | null; isProductionEndpoint: boolean; writable: boolean };
  tables?: { table: string; exists: boolean; rows: number | null }[] | null;
  statements?: string[];
  results?: { statement: string; ok: boolean; error?: string }[];
  error?: string;
}

export default function SetupPanel() {
  const [st, setSt] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch('/api/admin/magazine/db-setup')
      .then((r) => r.json())
      .then(setSt)
      .catch(() => setMsg('状態を読み込めませんでした'));
  }, []);
  useEffect(load, [load]);

  async function run() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch('/api/admin/magazine/db-setup', { method: 'POST' });
      const d = (await r.json()) as Status;
      setSt((s) => ({ ...(s ?? d), ...d, statements: s?.statements }));
      setMsg(r.ok ? 'マガジンのテーブルを作成しました（すでにあるものはそのまま）' : (d.error ?? '失敗しました'));
    } catch {
      setMsg('失敗しました');
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }

  if (!st) return <p className="text-sm text-slate-500">読み込み中…</p>;
  const missing = st.tables?.filter((t) => !t.exists).length ?? null;
  return (
    <div className="space-y-4 text-sm">
      <section className="p-3 border rounded bg-white space-y-1">
        <h2 className="font-bold">接続先</h2>
        <p>
          実行環境：<b>{st.target.vercelEnv ?? 'ローカル'}</b> ／ DB：<b className="font-mono">{st.target.endpointId ?? '不明'}</b>
          {st.target.isProductionEndpoint ? <span className="ml-2 px-1.5 rounded bg-red-600 text-white text-xs font-bold">本番DB</span> : <span className="ml-2 px-1.5 rounded bg-green-600 text-white text-xs font-bold">開発用DB</span>}
        </p>
        {!st.target.writable && <p className="text-red-700">この実行環境からは、この DB にテーブルを作成できません。</p>}
      </section>
      <section className="p-3 border rounded bg-white">
        <h2 className="font-bold mb-2">マガジンのテーブル</h2>
        {st.error && <p className="text-red-700">{st.error}</p>}
        <table className="text-xs">
          <tbody>
            {st.tables?.map((t) => (
              <tr key={t.table}>
                <td className="pr-4 font-mono">{t.table}</td>
                <td className={t.exists ? 'text-green-700' : 'text-amber-700'}>{t.exists ? `作成済み（${t.rows} 行）` : '未作成'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="p-3 border rounded bg-white space-y-2">
        <h2 className="font-bold">実行する SQL（追加のみ・何度実行しても同じ結果）</h2>
        <p className="text-xs text-slate-600">CREATE TABLE / CREATE INDEX は IF NOT EXISTS、著者の初期行は ON CONFLICT DO NOTHING。DROP・DELETE・UPDATE・ALTER は含みません。既存のテーブル・データには触れません。</p>
        <details>
          <summary className="cursor-pointer text-xs text-blue-700">SQL を表示（{st.statements?.length ?? 0} 文）</summary>
          <pre className="mt-2 max-h-80 overflow-auto bg-slate-50 p-2 text-[11px] whitespace-pre-wrap">{st.statements?.join(';\n\n')}</pre>
        </details>
        <label className="flex items-start gap-2 text-xs">
          <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-0.5" />
          <span>
            接続先（{st.target.endpointId ?? '不明'}・{st.target.isProductionEndpoint ? '本番DB' : '開発用DB'}）と、実行する SQL を確認しました
          </span>
        </label>
        <button type="button" disabled={!confirm || busy || !st.target.writable} onClick={() => void run()} className="px-4 py-2 rounded bg-slate-900 text-white font-bold disabled:opacity-40">
          {busy ? '実行中…' : missing ? `マガジンのテーブルを作成する（未作成 ${missing}）` : 'マガジンのテーブルを作成する（すべて作成済み・実行しても変化なし）'}
        </button>
        {msg && <p className="text-xs">{msg}</p>}
        {st.results && (
          <ul className="text-[11px] font-mono">
            {st.results.map((r, i) => (
              <li key={i} className={r.ok ? 'text-green-700' : 'text-red-700'}>{r.ok ? '✓' : '✕'} {r.statement}</li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
