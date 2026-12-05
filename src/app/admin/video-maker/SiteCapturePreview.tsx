'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

// ライブDVD・Blu-ray紹介（実画面型・2026-12-05）: 推しサーチの公開ページのスクリーンショットの取得（管理画面の台本の確認用）。
// 「スクリーンショットの取得だけのジョブ」（template_input.capturePreview）を作り、Worker（自宅Mac）が公開ページを撮影して画像をアップロードする。
// 動画は作らない。撮影の仕組み・条件（価格を隠す・許諾のある商品カードのジャケット画像だけ表示・要素の範囲だけ）は動画の生成と同じ。
// Vercel の本番環境ではブラウザの撮影をしない（ブラウザの実行環境が無く、追加の費用がかかるため）。

export type CaptureShot = { url: string; group: 'search' | 'performance'; label: string; sourceUrl: string | null; width: number | null; height: number | null };
export type CapturePreview = { version: 1; capturedAt: string; shots: CaptureShot[]; pageUrls: string[]; notes: string[] };

type JobLite = {
  id: string;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
  progressLabel: string | null;
  errorStep: string | null;
  errorMessage: string | null;
  createdAt: string;
  result: Record<string, unknown> | null;
};

/** ジョブの結果から撮影結果を読む（形が違えば null） */
export function capturePreviewOf(result: Record<string, unknown> | null | undefined): CapturePreview | null {
  const p = result?.capturePreview as CapturePreview | undefined;
  return p && Array.isArray(p.shots) ? p : null;
}

/** 撮影した画像の一覧（検索演出・公演ごとの商品カード）と撮影元の URL */
export function CaptureShots({ preview }: { preview: CapturePreview }) {
  const groups: Array<{ key: CaptureShot['group']; title: string }> = [
    { key: 'search', title: '冒頭の検索演出（トップページの検索 → 対象のページ → ライブ映像のコーナー → 特集ページ）' },
    { key: 'performance', title: '公演ごとの商品カード（動画の公演の区間に使う画面）' },
  ];
  return (
    <div className="space-y-3 text-xs">
      {groups.map((g) => {
        const list = preview.shots.filter((s) => s.group === g.key);
        if (list.length === 0) return null;
        return (
          <div key={g.key}>
            <p className="font-bold text-slate-700 mb-1">{g.title}</p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {list.map((s) => (
                <figure key={s.url} className="shrink-0 w-36">
                  <a href={s.url} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.url} alt={s.label} className="w-36 max-h-64 object-contain object-top rounded border border-gray-200 bg-gray-50" />
                  </a>
                  <figcaption className="mt-0.5 text-[11px] text-gray-600 leading-tight">{s.label}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        );
      })}
      {preview.pageUrls.length > 0 && (
        <div>
          <p className="font-bold text-slate-700">撮影元のURL</p>
          <ul className="list-disc ml-5">
            {preview.pageUrls.map((u) => (
              <li key={u}>
                <a href={u} target="_blank" rel="noreferrer" className="text-violet-700 hover:underline break-all">
                  {decodeURI(u)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {preview.notes.length > 0 && (
        <ul className="text-gray-500 list-disc ml-5">
          {preview.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      <p className="text-gray-400">撮影 {new Date(preview.capturedAt).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}（日本時間）</p>
    </div>
  );
}

/**
 * 台本の画面の「スクリーンショット」欄: 台本を生成したら自動で取得を依頼し（同じ公演の組み合わせでは1回だけ）、結果・失敗の原因を表示する。
 * 「再取得」でいつでも撮り直せる（新しいジョブを作る。前の結果は生成履歴に残る）
 */
export function SiteCapturePanel({
  templateId,
  personName,
  autoKey,
  buildInput,
  disabled,
}: {
  templateId: string;
  personName: string;
  /** 自動取得の単位（対象と紹介する公演の組み合わせ。これが変わったときだけ自動で依頼する）。null なら自動で依頼しない */
  autoKey: string | null;
  /** ジョブに送るテンプレート固有の入力（台本・確定した商品。capturePreview は この関数の外で付ける） */
  buildInput: () => Record<string, unknown>;
  disabled?: boolean;
}) {
  const [job, setJob] = useState<JobLite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const started = useRef<Set<string>>(new Set());

  const start = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/video-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personNames: [personName], templateId, narrationMode: 'none', templateInput: { ...buildInput(), capturePreview: true } }),
      });
      const data = (await res.json().catch(() => ({}))) as { jobs?: JobLite[]; error?: string };
      if (!res.ok || !data.jobs?.[0]) throw new Error(data.error ?? `HTTP ${res.status}`);
      setJob(data.jobs[0]);
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  }, [personName, templateId, buildInput]);

  // 台本を生成したら自動で取得（同じ対象・公演の組み合わせでは1回だけ）
  useEffect(() => {
    if (!autoKey || disabled || started.current.has(autoKey)) return;
    started.current.add(autoKey);
    setJob(null);
    void start();
  }, [autoKey, disabled, start]);

  // 待機中・撮影中は4秒ごとに状態を読み直す
  useEffect(() => {
    if (!job || (job.status !== 'queued' && job.status !== 'processing')) return;
    const t = setTimeout(async () => {
      try {
        const res = await fetch('/api/admin/video-jobs', { cache: 'no-store' });
        const data = (await res.json().catch(() => ({}))) as { jobs?: JobLite[] };
        const next = data.jobs?.find((j) => j.id === job.id);
        if (next) setJob(next);
      } catch {
        // 次の読み直しで再試行（取得の依頼は作り直さない）
      }
    }, 4000);
    return () => clearTimeout(t);
  }, [job]);

  const preview = job?.status === 'completed' ? capturePreviewOf(job.result) : null;
  return (
    <div className="rounded border border-gray-200 p-2 space-y-2 text-xs">
      <div className="flex items-center gap-3 flex-wrap">
        <p className="font-bold text-slate-700">スクリーンショット（推しサーチの公開ページ・自動取得）</p>
        <button type="button" disabled={busy || disabled || job?.status === 'queued' || job?.status === 'processing'} onClick={() => void start()} className="px-2 py-0.5 rounded border border-violet-600 text-violet-700 disabled:opacity-40">
          {job ? '再取得' : '取得'}
        </button>
        {job && (job.status === 'queued' || job.status === 'processing') && (
          <span className="text-violet-700">{job.status === 'queued' ? 'Worker の取得を待っています…' : `撮影中…${job.progressLabel ? `（${job.progressLabel}）` : ''}`}</span>
        )}
      </div>
      <p className="text-gray-500">
        自宅の Worker（Mac）がスマートフォン表示で撮影します（価格は隠す・紹介する公演の商品カードのジャケット画像は表示のまま・それ以外の画像は隠す・要素の範囲だけ）。動画の生成でも同じ条件で撮り直します。手動のアップロードは不要です。
      </p>
      {error && <p className="text-red-600">取得を依頼できませんでした: {error}</p>}
      {job?.status === 'failed' && (
        <div className="bg-red-50 rounded p-2 text-red-700">
          <p className="font-bold">撮影に失敗しました（{job.errorStep ?? '原因の場所は不明'}）</p>
          <p className="whitespace-pre-wrap break-words">{job.errorMessage}</p>
        </div>
      )}
      {job?.status === 'cancelled' && <p className="text-gray-500">取得はキャンセルされました。</p>}
      {preview && <CaptureShots preview={preview} />}
    </div>
  );
}
