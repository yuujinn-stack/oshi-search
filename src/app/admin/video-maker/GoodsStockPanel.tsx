'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import PersonRakutenFetchButton from '@/app/admin/product-check/PersonRakutenFetchButton';

// 動画生成（商品紹介系のテンプレート）: 対象の人物・グループの商品の販売状況の件数と「商品の販売状況を再確認」ボタン。
// 再確認は /api/admin/video-jobs/goods-stock を、続きがある間くり返し呼ぶ（1回は最大10件・約10〜20秒）。
// 終わったら onUpdated で商品の候補を読み直す（ページの再読み込みなし）。
// 再確認しても足りなければ、既存の「楽天再取得」（商品の確認画面と同じ。関連・公式性の判定・重複の防止もそのまま）で関連商品を追加取得できる。

type Stats = { registered: number; available: number; unconfirmed: number; stale: number; outOfStock: number; broken: number; lastCheckedAt: string | null };
type Summary = { stats: Stats; recheckable: number; uncheckable: number; satisfied: number; people: string[] };
type RecheckResult = { attempted: number; fromCache?: number; nowAvailable: number; failed: number; outcomes: Record<string, number>; stoppedBy: string; before: Summary; after: Summary; reached: boolean };

const OUTCOME_LABEL: Record<string, string> = {
  backorder: 'メーカー取り寄せ',
  preorder: '予約受付中',
  sold_out: '品切れ・販売終了',
  not_found: 'リンク切れ',
  mismatched: '商品情報の不一致',
  stale: '確認できず（期限切れのまま）',
  unconfirmed: '確認できず（不明のまま）',
};

/** 1回の再確認ボタンで続けて呼ぶ回数の上限（念のため） */
const MAX_ROUNDS = 20;

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '記録なし';

export default function GoodsStockPanel({
  kind,
  name,
  scope,
  mode,
  minNeeded,
  unitLabel = '商品',
  onUpdated,
}: {
  kind: 'person' | 'group';
  name: string;
  scope: 'goods' | 'live';
  mode?: 'pick' | 'discovery' | 'supersale';
  /** テンプレートの必要件数（足りないときに追加取得を案内する） */
  minNeeded: number;
  unitLabel?: string;
  onUpdated?: () => void;
}) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ checked: number; available: number; failed: number; round: number } | null>(null);
  const [result, setResult] = useState<{ text: string; kind: 'ok' | 'warn' | 'error'; details: string } | null>(null);
  const cancelRef = useRef(false);
  const query = `target=${kind}&name=${encodeURIComponent(name)}&scope=${scope}${mode ? `&mode=${mode}` : ''}`;

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch(`/api/admin/video-jobs/goods-stock?${query}`, { cache: 'no-store' });
      const d = (await res.json().catch(() => ({}))) as { summary?: Summary; error?: string };
      if (!res.ok || !d.summary) throw new Error(d.error ?? `HTTP ${res.status}`);
      setSummary(d.summary);
    } catch (err) {
      setSummary(null);
      setLoadError(String(err instanceof Error ? err.message : err));
    }
  }, [query]);

  useEffect(() => {
    setSummary(null);
    setResult(null);
    setProgress(null);
    if (name) void load();
  }, [name, load]);

  async function recheck() {
    if (running) return;
    cancelRef.current = false;
    setRunning(true);
    setResult(null);
    let checked = 0;
    let cached = 0;
    let nowAvailable = 0;
    let failed = 0;
    const outcomes: Record<string, number> = {};
    let last: { stopLabel: string; result: RecheckResult } | null = null;
    let error: string | null = null;
    try {
      for (let round = 1; round <= MAX_ROUNDS; round++) {
        setProgress({ checked, available: nowAvailable, failed, round });
        const res = await fetch('/api/admin/video-jobs/goods-stock', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target: kind, name, scope, mode }),
        });
        const d = (await res.json().catch(() => ({}))) as { result?: RecheckResult; more?: boolean; stopLabel?: string; error?: string };
        if (!res.ok || !d.result) throw new Error(d.error ?? `HTTP ${res.status}`);
        checked += d.result.attempted;
        cached += d.result.fromCache ?? 0;
        nowAvailable += d.result.nowAvailable;
        failed += d.result.failed;
        for (const [k, v] of Object.entries(d.result.outcomes)) outcomes[k] = (outcomes[k] ?? 0) + v;
        last = { stopLabel: d.stopLabel ?? '', result: d.result };
        setSummary(d.result.after);
        setProgress({ checked, available: nowAvailable, failed, round });
        if (!d.more || cancelRef.current) break;
      }
    } catch (err) {
      error = String(err instanceof Error ? err.message : err);
    } finally {
      setRunning(false);
    }
    const details = Object.entries(outcomes)
      .map(([k, v]) => `${OUTCOME_LABEL[k] ?? k} ${v}件`)
      .join('・');
    if (error) setResult({ kind: 'error', text: `再確認でエラーが発生しました: ${error}（確認できた分は保存済み。楽天APIのエラーは在庫なしとして記録していません）`, details });
    else if (last) {
      const head = checked === 0 && last.result.stoppedBy === 'enough' ? '購入可能な商品は足りているため、楽天APIでの確認はしていません。' : `${checked}件を楽天で確認${cached ? `（ほかに、ほかの人物・定期更新で3日以内に楽天で確認済みの結果 ${cached}件を記録）` : ''}し、購入可能 ${nowAvailable}件${failed ? `・楽天APIのエラーで確認できず ${failed}件` : ''}。`;
      setResult({ kind: last.result.stoppedBy === 'rate_limited' || last.result.stoppedBy === 'upstream_errors' || last.result.stoppedBy === 'gate' ? 'warn' : 'ok', text: `${head}${cancelRef.current ? '（途中で止めました）' : last.stopLabel}`, details });
    }
    onUpdated?.();
  }

  if (!name) return null;
  const s = summary?.stats;
  const short = summary ? summary.satisfied < minNeeded : false;
  const noMoreToCheck = summary ? summary.recheckable === 0 : false;
  return (
    <div className="rounded border border-gray-200 bg-gray-50 p-2 space-y-1.5 text-xs text-gray-700">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold">商品の販売状況</span>
        <button
          type="button"
          onClick={() => void recheck()}
          disabled={running || !summary}
          className="px-2 py-1 rounded bg-blue-600 text-white font-medium disabled:opacity-50"
          title="販売状況が未確認・確認期限切れの商品を、関連の強い順に楽天で確認し直します（必要な件数を確認できたら止めます）"
        >
          {running ? '再確認中…' : '商品の販売状況を再確認'}
        </button>
        {running && (
          <button type="button" onClick={() => (cancelRef.current = true)} className="px-2 py-1 rounded border border-gray-300 bg-white">
            止める
          </button>
        )}
        <button type="button" onClick={() => void load()} disabled={running} className="px-2 py-1 rounded border border-gray-300 bg-white disabled:opacity-50">
          件数を読み直す
        </button>
      </div>
      {loadError && <p className="text-red-700">販売状況の件数を読み込めませんでした: {loadError}</p>}
      {!summary && !loadError && <p className="text-gray-500">販売状況の件数を読み込んでいます…</p>}
      {s && (
        <dl className="grid grid-cols-3 sm:grid-cols-7 gap-1">
          {[
            ['登録済み', s.registered],
            ['購入可能', s.available],
            ['未確認', s.unconfirmed],
            ['確認期限切れ', s.stale],
            ['在庫なし', s.outOfStock],
            ['リンク切れ等', s.broken],
          ].map(([label, n]) => (
            <div key={label as string} className="rounded bg-white border border-gray-200 px-1.5 py-1">
              <dt className="text-[10px] text-gray-500">{label}</dt>
              <dd className={`font-bold ${label === '購入可能' ? 'text-green-700' : ''}`}>{n}件</dd>
            </div>
          ))}
          <div className="rounded bg-white border border-gray-200 px-1.5 py-1 col-span-3 sm:col-span-1">
            <dt className="text-[10px] text-gray-500">最終確認</dt>
            <dd className="font-bold text-[11px]">{fmt(s.lastCheckedAt)}</dd>
          </div>
        </dl>
      )}
      {summary && (
        <p className="text-[11px] text-gray-500">
          {scope === 'live' ? '件数は販売形態（盤）の数。' : ''}再確認できる商品 {summary.recheckable}件
          {summary.uncheckable > 0 ? `（ほかに楽天の商品コードが分からず再確認できない ${summary.uncheckable}件）` : ''}。在庫なしは「メーカー取り寄せ・予約受付中・品切れ」。
          購入可能と判定するのは楽天で在庫ありと確認できた商品だけです（確認期限 7日）。
        </p>
      )}
      {progress && running && (
        <p className="text-blue-700">
          再確認中… {progress.checked}件を確認（購入可能 {progress.available}件{progress.failed ? `・エラー ${progress.failed}件` : ''}）／{progress.round}回目
        </p>
      )}
      {result && (
        <p className={result.kind === 'error' ? 'text-red-700' : result.kind === 'warn' ? 'text-amber-700' : 'text-green-700'}>
          {result.text}
          {result.details && <span className="block text-gray-600">確認結果の内訳: {result.details}</span>}
        </p>
      )}
      {summary && short && noMoreToCheck && !running && (
        <div className="rounded border border-amber-300 bg-amber-50 p-2 space-y-1">
          <p className="text-amber-800">
            販売状況を確認できる商品をすべて確認しても、購入可能な{unitLabel}が{minNeeded}件に足りません。
            推しサーチの既存の「楽天再取得」で関連商品を追加取得できます（商品の確認画面と同じ処理。関連性・公式性の判定と重複の防止はそのまま・AI判定の費用がかかります）。
            追加取得した商品は、そのあと「商品の販売状況を再確認」で販売状況を確認してください。
          </p>
          <div className="flex flex-wrap gap-2">
            {summary.people.map((p) => (
              <span key={p} className="flex items-center gap-1">
                <span>{p}</span>
                <PersonRakutenFetchButton personName={p} onDone={() => void load()} />
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
