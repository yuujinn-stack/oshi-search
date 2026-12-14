'use client';
// 推しサーチ MAGAZINE：画像の選択（新しくアップロード・アップロード済みから選ぶ）。本文の画像とアイキャッチで共通。
// 画像は公開URL（Vercel Blob・public）になるため、記事に載せる画像以外はアップロードしない。
import { useEffect, useRef, useState } from 'react';

export interface MediaItem {
  id: number;
  url: string;
  variants: { w: number; url: string }[];
  width: number;
  height: number;
  alt: string;
  caption: string | null;
  originalFilename: string | null;
}

const MAX_BYTES = 4 * 1024 * 1024;
const ACCEPT = 'image/jpeg,image/png,image/webp';

interface Props {
  title: string;
  onSelect: (m: MediaItem) => void;
  onClose: () => void;
}

export default function MediaPicker({ title, onSelect, onClose }: Props) {
  const [tab, setTab] = useState<'upload' | 'library'>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState('');
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    dialogRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (tab !== 'library' || items) return;
    fetch('/api/admin/magazine/media?limit=120')
      .then((r) => r.json())
      .then((d) => setItems(Array.isArray(d.items) ? d.items : []))
      .catch(() => setError('画像の一覧を読み込めませんでした'));
  }, [tab, items]);

  async function upload() {
    setError(null);
    if (!file) return setError('ファイルを選んでください');
    if (!ACCEPT.split(',').includes(file.type)) return setError('JPEG・PNG・WebP だけアップロードできます');
    if (file.size > MAX_BYTES) return setError('画像は 4MB までです（大きい場合は縮小してください）');
    if (!alt.trim()) return setError('代替テキスト（alt）を入力してください');
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('alt', alt.trim());
      fd.append('caption', caption.trim());
      const res = await fetch('/api/admin/magazine/media', { method: 'POST', body: fd });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? `アップロードに失敗しました（${res.status}）`);
      onSelect(d.media as MediaItem);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-3xl max-h-[90vh] overflow-auto bg-white rounded shadow-xl outline-none">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <h2 className="font-bold">{title}</h2>
          <button type="button" onClick={onClose} className="text-slate-500 hover:text-slate-900 px-2" aria-label="閉じる">✕</button>
        </div>
        <div className="flex gap-1 px-4 pt-3">
          {(['upload', 'library'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 text-sm rounded-t border-b-2 ${tab === t ? 'border-orange-500 font-bold' : 'border-transparent text-slate-500'}`}
            >
              {t === 'upload' ? '新しくアップロード' : 'アップロード済みから選ぶ'}
            </button>
          ))}
        </div>
        <div className="p-4">
          {tab === 'upload' ? (
            <div className="space-y-3 text-sm">
              <p className="text-xs text-slate-500">
                JPEG・PNG・WebP（4MB・縦横8000pxまで）。WebP に変換し、位置情報などのメタデータは削除して保存します。
                保存した画像は公開URLになるため、記事に載せる画像だけをアップロードしてください。
              </p>
              <input type="file" accept={ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              <label className="block">
                <span className="block font-bold mb-1">代替テキスト（alt）<span className="text-red-600 ml-1">必須</span></span>
                <input value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={200} className="w-full border rounded px-2 py-1.5" placeholder="画像の内容を短く説明" />
              </label>
              <label className="block">
                <span className="block font-bold mb-1">キャプション（任意）</span>
                <input value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={300} className="w-full border rounded px-2 py-1.5" placeholder="画像の下に表示する説明・出典" />
              </label>
              <button type="button" disabled={busy} onClick={upload} className="px-4 py-2 rounded bg-slate-900 text-white font-bold disabled:opacity-50">
                {busy ? 'アップロード中…' : 'アップロードして使う'}
              </button>
            </div>
          ) : items === null ? (
            <p className="text-sm text-slate-500">読み込み中…</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-slate-500">まだ画像がありません。</p>
          ) : (
            <ul className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {items.map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => onSelect(m)} className="block w-full text-left border rounded overflow-hidden hover:ring-2 hover:ring-orange-400">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.variants[0]?.url ?? m.url} alt={m.alt} className="w-full aspect-video object-cover bg-slate-100" loading="lazy" />
                    <span className={`block px-2 py-1 text-xs truncate ${m.alt ? 'text-slate-600' : 'text-red-600'}`}>{m.alt || 'alt 未設定'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {error && <p className="mt-3 text-sm text-red-600 whitespace-pre-wrap">{error}</p>}
        </div>
      </div>
    </div>
  );
}
