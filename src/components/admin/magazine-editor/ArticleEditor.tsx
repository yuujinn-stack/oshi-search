'use client';
// 推しサーチ MAGAZINE：記事の編集画面（本文エディター＋公開・SEO 設定のサイドパネル）。
// - 保存は lockVersion つき（別の画面で先に保存されていたら上書きしない）
// - 保存前にブラウザでも本文を検証する（サーバーと同じ validateArticleContent）
// - Ctrl/⌘+S で保存。未保存のまま離れるときは確認する
// - 自動保存：下書き・非公開の記事だけ、編集が止まって数秒後にサーバーへ保存する（公開中の記事はサーバーへは自動保存しない。
//   サーバー側でも公開中の記事への自動保存を拒否する）。どの状態でも、未保存の内容はこのブラウザに控えを残し、次に開いたときに復元できる
// - 保存・自動保存・公開などのサーバーへの書き込みは1つずつ順番に行う（lockVersion の食い違いで衝突しないように）
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react';
import MarkdownImportDialog, { type ImportMode } from './MarkdownImportDialog';
import { AFFILIATE_FORMATS, EXTERNAL_AD_STATUS_LABEL, MAGAZINE_AFFILIATES, PLACEMENT_LABEL, affiliatePlacements, externalAdProblem, getAffiliateService, isAffiliateFormat, isExternalAdKey, type AffiliatePlacement, type ExternalAdInfo } from '@/lib/magazine/affiliates';
import { AdServiceOptions } from './nodes/MzAffiliate';
import { magazineEditorExtensions } from './extensions';
import Toolbar from './Toolbar';
import { insertBlock } from './insert-block';
import MediaPicker, { type MediaItem } from './MediaPicker';
import { validateArticleContent, type MzDoc } from '@/lib/magazine/content-schema';
import {
  DRAFT_SLUG_PREFIX,
  FIELD_LIMITS,
  META_DESCRIPTION_RECOMMENDED,
  SEO_TITLE_RECOMMENDED,
  STATUS_LABEL,
  slugError,
  type ArticleStatus,
  type PublishCheckResult,
} from '@/lib/magazine/article-input';
import './editor.css';
import '@/components/magazine/magazine-article.css';

export interface EditorArticle {
  id: number;
  slug: string;
  title: string;
  seoTitle: string | null;
  metaDescription: string | null;
  excerpt: string | null;
  contentJson: MzDoc;
  status: ArticleStatus;
  publishedAt: string | null;
  contentUpdatedAt: string | null;
  updatedAt: string;
  categoryId: number | null;
  authorId: number | null;
  eyecatchMediaId: number | null;
  eyecatchUrl: string | null;
  eyecatchAlt: string | null;
  isFeatured: boolean;
  featuredOrder: number | null;
  noindex: boolean;
  primaryKeyword: string | null;
  lockVersion: number;
  source: string;
}

interface Option {
  id: number;
  name: string;
}

interface Props {
  /** アフィリエイト管理（DB：推し活サービス・VOD配信）の広告（状態つき・広告タグなし） */
  adCatalog?: readonly ExternalAdInfo[];
  /** 一覧の読み込みに成功したか */
  adCatalogLoaded?: boolean;
  initial: EditorArticle;
  initialCheck: PublishCheckResult;
  categories: Option[];
  authors: Option[];
  /** 開いたときに Markdown の取り込み画面を出す（「Markdown から作成」から来たとき） */
  openImport?: boolean;
}

const AUTOSAVE_DELAY_MS = 4000;
const BACKUP_DELAY_MS = 1000;
const backupKey = (id: number) => `mz-editor-backup:${id}`;

interface LocalBackup {
  at: number;
  lockVersion: number;
  fields: Fields;
  contentJson: JSONContent;
}

interface AdBlockInfo {
  pos: number;
  service: string;
  format: string;
  label: string | null;
  placement: AffiliatePlacement | undefined;
}

type Fields = Pick<
  EditorArticle,
  'title' | 'slug' | 'seoTitle' | 'metaDescription' | 'excerpt' | 'categoryId' | 'authorId' | 'eyecatchMediaId' | 'eyecatchUrl' | 'eyecatchAlt' | 'isFeatured' | 'featuredOrder' | 'noindex' | 'primaryKeyword'
>;

function pickFields(a: EditorArticle): Fields {
  return {
    title: a.title,
    slug: a.slug,
    seoTitle: a.seoTitle,
    metaDescription: a.metaDescription,
    excerpt: a.excerpt,
    categoryId: a.categoryId,
    authorId: a.authorId,
    eyecatchMediaId: a.eyecatchMediaId,
    eyecatchUrl: a.eyecatchUrl,
    eyecatchAlt: a.eyecatchAlt,
    isFeatured: a.isFeatured,
    featuredOrder: a.featuredOrder,
    noindex: a.noindex,
    primaryKeyword: a.primaryKeyword,
  };
}

function isPublishedStatus(s: string): boolean {
  return s === 'published';
}

function fmt(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function toEditorArticle(a: Record<string, unknown>): EditorArticle {
  const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
  return { ...(a as unknown as EditorArticle), publishedAt: iso(a.publishedAt), contentUpdatedAt: iso(a.contentUpdatedAt), updatedAt: iso(a.updatedAt) ?? '' };
}

interface Revision {
  id: number;
  title: string;
  lockVersion: number;
  savedAt: string;
}

export default function ArticleEditor({ initial, initialCheck, categories, authors, openImport = false, adCatalog = [], adCatalogLoaded = true }: Props) {
  const [article, setArticle] = useState(initial);
  const [fields, setFields] = useState<Fields>(() => pickFields(initial));
  const [check, setCheck] = useState(initialCheck);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'warn' | 'error'; text: string } | null>(null);
  const [conflict, setConflict] = useState(false);
  const [bumpUpdated, setBumpUpdated] = useState(false);
  const [picker, setPicker] = useState<null | 'body' | 'eyecatch'>(null);
  const [revisions, setRevisions] = useState<Revision[] | null>(null);
  const [charCount, setCharCount] = useState(0);
  const [editTick, setEditTick] = useState(0);
  const [editorCreated, setEditorCreated] = useState(0);
  const [autoState, setAutoState] = useState<{ kind: 'idle' | 'saving' | 'saved' | 'error'; text?: string }>({ kind: 'idle' });
  const [importOpen, setImportOpen] = useState(openImport);
  const [backup, setBackup] = useState<LocalBackup | null>(null);
  const [adService, setAdService] = useState<string>(MAGAZINE_AFFILIATES[0]?.key ?? '');
  const [adFormat, setAdFormat] = useState<string>('card');

  // サーバーとのやり取りで使う最新の値（非同期の処理の途中でも古い値を使わないよう ref にも持つ）
  const lockRef = useRef(initial.lockVersion);
  const statusRef = useRef(initial.status);
  const conflictRef = useRef(false);
  const changeSeqRef = useRef(0);
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());

  const markChanged = useCallback(() => {
    changeSeqRef.current += 1;
    setDirty(true);
    setEditTick((t) => t + 1);
  }, []);

  const editor = useEditor({
    extensions: magazineEditorExtensions({ adCatalog, adCatalogLoaded }),
    content: initial.contentJson,
    immediatelyRender: false,
    editorProps: { attributes: { class: 'mz-article mz-editor-content', 'aria-label': '本文' } },
    onCreate: ({ editor: e }) => {
      setCharCount(e.storage.characterCount.characters());
      setEditorCreated((n) => n + 1);
    },
    onUpdate: ({ editor: e }) => {
      markChanged();
      setCharCount(e.storage.characterCount.characters());
    },
  });

  const set = <K extends keyof Fields>(k: K, v: Fields[K]) => {
    setFields((f) => ({ ...f, [k]: v }));
    markChanged();
  };

  useEffect(() => {
    statusRef.current = article.status;
  }, [article.status]);
  useEffect(() => {
    conflictRef.current = conflict;
  }, [conflict]);

  // 広告ブロックの一覧（サイドパネルの「広告（PR）」に表示する。位置から掲載場所を決める）
  // エディターの作成時（editorCreated）と本文の変更時（editTick）に数え直す。
  // useEditorState だと、エディターが後から作られたときに既存の記事の広告が一覧に出なかったため、明示的に数え直す。
  const adBlocks = useMemo((): AdBlockInfo[] => {
    if (!editor || editorCreated === 0) return [];
    const tops: { type: string; attrs?: Record<string, unknown>; content?: unknown[] }[] = [];
    const offsets: number[] = [];
    editor.state.doc.forEach((node, offset) => {
      const type = node.type.name;
      tops.push({
        type,
        attrs: node.attrs,
        content: type === 'paragraph' ? (node.textContent.trim() ? [{ type: 'text', text: node.textContent }] : []) : undefined,
      });
      offsets.push(offset);
    });
    const placements = affiliatePlacements(tops);
    return tops.flatMap((n, i) =>
      n.type === 'mzAffiliate'
        ? [{ pos: offsets[i], service: String(n.attrs?.service ?? ''), format: String(n.attrs?.format ?? ''), label: (n.attrs?.label as string | null) ?? null, placement: placements.get(i) }]
        : [],
    );
  }, [editor, editorCreated, editTick]);

  // ── このブラウザへの控え（未保存の内容）────────────────────────────────────
  const clearBackup = useCallback(() => {
    try {
      window.localStorage.removeItem(backupKey(initial.id));
    } catch {
      // 保存できない環境では何もしない
    }
  }, [initial.id]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(backupKey(initial.id));
      if (!raw) return;
      const b = JSON.parse(raw) as LocalBackup;
      const same = JSON.stringify(b?.contentJson) === JSON.stringify(initial.contentJson) && JSON.stringify(b?.fields) === JSON.stringify(pickFields(initial));
      // サーバーの内容が控えより新しい（ほかの画面で保存された）場合・中身が同じ場合は使わない
      if (b && b.lockVersion === initial.lockVersion && b.contentJson && !same) setBackup(b);
      else window.localStorage.removeItem(backupKey(initial.id));
    } catch {
      // 読めない控えは使わない
    }
  }, [initial]);

  useEffect(() => {
    if (!dirty || !editor) return;
    const t = window.setTimeout(() => {
      try {
        const b: LocalBackup = { at: Date.now(), lockVersion: lockRef.current, fields, contentJson: editor.getJSON() };
        window.localStorage.setItem(backupKey(initial.id), JSON.stringify(b));
      } catch {
        // 容量不足・プライベートブラウズなどでは控えを残さない
      }
    }, BACKUP_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [editTick, dirty, editor, fields, initial.id]);

  function restoreBackup() {
    if (!editor || !backup) return;
    editor.commands.setContent(backup.contentJson);
    setFields({ ...pickFields(initial), ...backup.fields });
    setBackup(null);
    markChanged();
    setMessage({ kind: 'ok', text: 'このブラウザに残っていた未保存の内容を復元しました。確認して保存してください' });
  }

  // 未保存のまま離れるときの確認
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  /** サーバーの応答を画面に反映する。keepLocal のときは入力欄を上書きしない（保存中に入力が続いた場合） */
  const applyServer = useCallback((d: { article: Record<string, unknown>; publishCheck: PublishCheckResult }, opts: { keepLocal?: boolean } = {}) => {
    const a = toEditorArticle(d.article);
    lockRef.current = a.lockVersion;
    statusRef.current = a.status;
    setArticle(a);
    if (!opts.keepLocal) setFields(pickFields(a));
    setCheck(d.publishCheck);
  }, []);

  /** サーバーへの書き込みを1つずつ順番に行う */
  const runExclusive = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    const p = queueRef.current.then(fn, fn);
    queueRef.current = p.catch(() => undefined);
    return p;
  }, []);

  const request = useCallback(async (url: string, init: RequestInit) => {
    const res = await fetch(url, { ...init, headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
    const d = await res.json().catch(() => ({}));
    if (res.status === 409) setConflict(true);
    if (!res.ok) throw new Error(d.error ?? `失敗しました（${res.status}）`);
    return d;
  }, []);

  const save = useCallback(
    (opts: { auto?: boolean } = {}): Promise<number | null> =>
      runExclusive(async () => {
        if (!editor) return null;
        const auto = !!opts.auto;
        // 公開中の記事・衝突中はサーバーへ自動保存しない
        if (auto && (statusRef.current === 'published' || conflictRef.current)) return null;
        if (!auto) setMessage(null);
        const seq = changeSeqRef.current;
        const v = validateArticleContent(editor.getJSON());
        if (!v.ok) {
          const text = `本文に保存できない内容があります:\n${v.errors.slice(0, 5).join('\n')}`;
          if (auto) setAutoState({ kind: 'error', text: '本文に保存できない内容があるため、自動保存していません' });
          else setMessage({ kind: 'error', text });
          return null;
        }
        const se = slugError(fields.slug);
        if (se && !fields.slug.startsWith(DRAFT_SLUG_PREFIX)) {
          if (auto) setAutoState({ kind: 'error', text: 'スラッグに直す点があるため、自動保存していません' });
          else setMessage({ kind: 'error', text: se });
          return null;
        }
        if (auto) setAutoState({ kind: 'saving' });
        else setBusy('save');
        try {
          const d = await request(`/api/admin/magazine/articles/${initial.id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              ...fields,
              contentJson: v.doc,
              lockVersion: lockRef.current,
              bumpContentUpdatedAt: auto ? false : bumpUpdated,
              autosave: auto,
            }),
          });
          // 保存の途中で入力が続いていたら、入力欄はそのまま（未保存のまま）にする
          const unchanged = changeSeqRef.current === seq;
          applyServer(d, { keepLocal: !unchanged });
          if (unchanged) {
            setDirty(false);
            clearBackup();
            setBackup(null);
          }
          const time = new Date().toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' });
          const warnings: string[] = Array.isArray(d.warnings) ? d.warnings : [];
          if (auto) {
            setAutoState({ kind: 'saved', text: `自動保存しました（${time}）` });
            if (warnings.length > 0) setMessage({ kind: 'warn', text: warnings.join('\n') });
          } else {
            setBumpUpdated(false);
            setAutoState({ kind: 'idle' });
            setMessage(
              warnings.length > 0
                ? { kind: 'warn', text: `保存しました（${fmt(new Date().toISOString())}）\n${warnings.join('\n')}` }
                : { kind: 'ok', text: `保存しました（${fmt(new Date().toISOString())}）` },
            );
          }
          return Number(d.article.lockVersion);
        } catch (e) {
          const text = e instanceof Error ? e.message : String(e);
          if (auto) setAutoState({ kind: 'error', text: `自動保存できませんでした：${text}` });
          else setMessage({ kind: 'error', text });
          return null;
        } finally {
          if (!auto) setBusy(null);
        }
      }),
    [editor, fields, initial.id, bumpUpdated, request, applyServer, runExclusive, clearBackup],
  );

  // 自動保存（下書き・非公開のみ）：編集が止まって数秒後
  useEffect(() => {
    if (!dirty || !editor || conflict || article.status === 'published') return;
    const t = window.setTimeout(() => void save({ auto: true }), AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [editTick, dirty, editor, conflict, article.status, save]);

  // Ctrl/⌘+S で保存
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!busy) void save();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [save, busy]);

  async function changeStatus(action: 'publish' | 'unpublish') {
    if (action === 'unpublish' && dirty) {
      setMessage({ kind: 'error', text: '未保存の変更があります。先に保存してください' });
      return;
    }
    if (action === 'unpublish' && !window.confirm('非公開にすると、公開ページ・一覧・サイトマップから外れます。よろしいですか？')) return;
    if (action === 'publish' && dirty) {
      const saved = await save();
      if (saved === null) return;
    }
    setBusy(action);
    setMessage(null);
    await runExclusive(async () => {
      try {
        const d = await request(`/api/admin/magazine/articles/${initial.id}/publish`, {
          method: 'POST',
          body: JSON.stringify({ action, lockVersion: lockRef.current }),
        });
        applyServer(d, { keepLocal: dirty });
        setMessage({ kind: 'ok', text: action === 'publish' ? '公開しました' : '非公開にしました' });
      } catch (e) {
        setMessage({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
      } finally {
        setBusy(null);
      }
    });
  }

  async function remove() {
    if (!window.confirm('この記事を削除しますか？（一覧から消えます。データは論理削除で残ります）')) return;
    setBusy('delete');
    try {
      await runExclusive(() =>
        request(`/api/admin/magazine/articles/${initial.id}`, { method: 'DELETE', body: JSON.stringify({ lockVersion: lockRef.current }) }),
      );
      setDirty(false);
      clearBackup();
      window.location.href = '/admin/magazine';
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
      setBusy(null);
    }
  }

  async function loadRevisions() {
    try {
      const d = await request(`/api/admin/magazine/articles/${article.id}/revisions`, { method: 'GET' });
      setRevisions(d.items);
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
    }
  }

  async function loadRevision(r: Revision) {
    if (!editor) return;
    if (!window.confirm(`${fmt(r.savedAt)} の版をエディターに読み込みます。保存すると、この版に戻ります。よろしいですか？`)) return;
    try {
      const d = await request(`/api/admin/magazine/articles/${article.id}/revisions/${r.id}`, { method: 'GET' });
      editor.commands.setContent(d.revision.contentJson);
      set('title', d.revision.title);
      markChanged();
      setMessage({ kind: 'ok', text: '過去の版を読み込みました。内容を確認して保存してください' });
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
    }
  }

  function applyImport(doc: MzDoc, mode: ImportMode, title: string | null) {
    if (!editor) return;
    if (mode === 'replace') editor.commands.setContent(doc);
    else if (mode === 'append') editor.chain().focus().insertContentAt(editor.state.doc.content.size, doc.content).run();
    else editor.chain().focus().insertContentAt(0, doc.content).run();
    if (title) setFields((f) => ({ ...f, title }));
    markChanged();
    setImportOpen(false);
    setMessage({ kind: 'ok', text: 'Markdown を取り込みました。内容を確認して保存してください（下書き・非公開の記事は自動保存されます）' });
  }

  function insertAd(where: 'top' | 'cursor' | 'bottom') {
    if (!editor || (!getAffiliateService(adService) && !isExternalAdKey(adService))) return;
    const node = { type: 'mzAffiliate', attrs: { service: adService, format: adFormat, label: null } };
    if (where === 'cursor') insertBlock(editor, node);
    else editor.chain().focus().insertContentAt(where === 'top' ? 0 : editor.state.doc.content.size, node).run();
  }

  function selectAd(pos: number) {
    if (!editor) return;
    editor.chain().focus().setNodeSelection(pos).scrollIntoView().run();
  }

  function onPicked(m: MediaItem) {
    if (picker === 'body' && editor) {
      insertBlock(editor, {
        type: 'mzImage',
        attrs: { src: m.url, width: m.width, height: m.height, variants: m.variants, alt: m.alt, caption: m.caption, mediaId: m.id },
      });
    } else if (picker === 'eyecatch') {
      setFields((f) => ({ ...f, eyecatchMediaId: m.id, eyecatchUrl: m.url, eyecatchAlt: f.eyecatchAlt || m.alt }));
      markChanged();
    }
    setPicker(null);
  }

  const isPublished = article.status === 'published';
  const shownTitle = fields.seoTitle || fields.title;
  const slugErr = fields.slug.startsWith(DRAFT_SLUG_PREFIX) ? null : slugError(fields.slug);
  const statusColor = useMemo(
    () => ({ draft: 'bg-slate-200 text-slate-700', published: 'bg-green-600 text-white', private: 'bg-amber-200 text-amber-900' })[article.status],
    [article.status],
  );

  return (
    <div className="max-w-7xl mx-auto px-3 py-4">
      <div className="flex flex-wrap items-center gap-3 mb-3 text-sm">
        <a href="/admin/magazine" className="text-blue-700 underline">← 記事一覧</a>
        <span className={`px-2 py-0.5 rounded text-xs font-bold ${statusColor}`}>{STATUS_LABEL[article.status]}</span>
        {dirty && <span className="text-xs text-orange-700 font-bold">未保存の変更があります</span>}
        <span
          className={`text-xs ${autoState.kind === 'error' ? 'text-red-700' : 'text-slate-500'}`}
          role="status"
          aria-live="polite"
          data-testid="autosave-status"
        >
          {isPublishedStatus(article.status)
            ? '公開中の記事は自動保存しません（「更新を保存」で反映。未保存の内容はこのブラウザに控えを残します）'
            : autoState.kind === 'saving'
              ? '自動保存中…'
              : autoState.text ?? '下書きは自動保存されます'}
        </span>
        <span className="text-xs text-slate-500">ID {article.id} ・ 最終保存 {fmt(article.updatedAt)}</span>
      </div>

      {conflict && (
        <div className="mb-3 p-3 border border-red-400 bg-red-50 text-sm text-red-800 rounded">
          ほかの画面で先に保存されています。このまま保存すると上書きになるため保存できません。
          内容を控えてから <button type="button" className="underline font-bold" onClick={() => window.location.reload()}>再読み込み</button> してください。
        </div>
      )}
      {backup && (
        <div className="mb-3 p-3 border border-blue-300 bg-blue-50 text-sm text-blue-900 rounded flex flex-wrap items-center gap-2">
          <span>このブラウザに、保存されていない編集内容が残っています（{fmt(new Date(backup.at).toISOString())}）。</span>
          <button type="button" onClick={restoreBackup} className="px-2 py-1 rounded bg-blue-700 text-white font-bold">復元する</button>
          <button
            type="button"
            onClick={() => {
              clearBackup();
              setBackup(null);
            }}
            className="px-2 py-1 rounded border border-blue-400 bg-white"
          >
            破棄する
          </button>
        </div>
      )}
      {message && (
        <div
          className={`mb-3 p-3 text-sm rounded whitespace-pre-wrap ${
            message.kind === 'ok'
              ? 'bg-green-50 text-green-800 border border-green-300'
              : message.kind === 'warn'
                ? 'bg-amber-50 text-amber-900 border border-amber-300'
                : 'bg-red-50 text-red-800 border border-red-300'
          }`}
          role="status"
        >
          {message.text}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* 本文 */}
        <div className="min-w-0">
          <input
            value={fields.title}
            onChange={(e) => set('title', e.target.value)}
            maxLength={FIELD_LIMITS.title}
            placeholder="記事タイトル"
            aria-label="記事タイトル"
            className="w-full text-2xl font-bold border-0 border-b-2 border-slate-300 focus:border-orange-500 outline-none px-1 py-2 mb-3 bg-transparent"
          />
          <div className="border border-slate-300 rounded bg-white">
            {editor && <Toolbar editor={editor} adCatalog={adCatalog} onInsertImage={() => setPicker('body')} onImportMarkdown={() => setImportOpen(true)} />}
            <div className="px-4 sm:px-8 py-6 mx-auto max-w-[760px]">
              <EditorContent editor={editor} />
            </div>
            <div className="px-3 py-1.5 border-t border-slate-200 text-xs text-slate-500 text-right">{charCount.toLocaleString()} 文字</div>
          </div>
        </div>

        {/* サイドパネル */}
        <aside className="space-y-4 text-sm">
          <section className="p-3 border border-slate-300 rounded bg-white space-y-2">
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!!busy} onClick={() => void save()} className="px-3 py-2 rounded bg-slate-900 text-white font-bold disabled:opacity-50">
                {busy === 'save' ? '保存中…' : isPublished ? '更新を保存' : '下書き保存'}
              </button>
              <a
                href={`/admin/magazine/${article.id}/preview`}
                target="_blank"
                rel="noopener"
                className="px-3 py-2 rounded border border-slate-400 bg-white"
                onClick={(e) => {
                  if (dirty && !window.confirm('プレビューは保存済みの内容を表示します。未保存の変更は反映されません。開きますか？')) e.preventDefault();
                }}
              >
                プレビュー
              </a>
              {isPublished ? (
                <button type="button" disabled={!!busy} onClick={() => void changeStatus('unpublish')} className="px-3 py-2 rounded border border-amber-500 text-amber-800 bg-amber-50 disabled:opacity-50">
                  非公開にする
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!!busy || check.errors.length > 0 && !dirty}
                  onClick={() => void changeStatus('publish')}
                  className="px-3 py-2 rounded bg-green-600 text-white font-bold disabled:opacity-50"
                  title={check.errors.length > 0 ? '公開前チェックのエラーを直してください' : undefined}
                >
                  {busy === 'publish' ? '公開中…' : article.status === 'private' ? '再公開する' : '公開する'}
                </button>
              )}
            </div>
            {isPublished && (
              <label className="flex items-start gap-2 text-xs">
                <input type="checkbox" checked={bumpUpdated} onChange={(e) => setBumpUpdated(e.target.checked)} className="mt-0.5" />
                <span>表示する「更新日」を今日にする（内容を見直したときだけ。誤字修正では付けない）</span>
              </label>
            )}
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs text-slate-600">
              <dt>公開日</dt><dd>{fmt(article.publishedAt)}</dd>
              <dt>更新日</dt><dd>{fmt(article.contentUpdatedAt)}</dd>
            </dl>
            {isPublished && (
              <p className="text-xs text-slate-500">
                公開ページ:{' '}
                <a href={`/magazine/${article.slug}`} target="_blank" rel="noopener" className="text-blue-700 underline">/magazine/{article.slug}</a>
              </p>
            )}
          </section>

          <section className="p-3 border border-slate-300 rounded bg-white">
            <h3 className="font-bold mb-2">公開前チェック</h3>
            {check.errors.length === 0 && check.warnings.length === 0 && <p className="text-green-700 text-xs">問題ありません</p>}
            <ul className="space-y-1 text-xs">
              {check.errors.map((e) => (
                <li key={e} className="text-red-700">✕ {e}</li>
              ))}
              {check.warnings.map((w) => (
                <li key={w} className="text-amber-700">△ {w}</li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] text-slate-400">保存した内容でチェックします</p>
          </section>

          <section className="p-3 border border-slate-300 rounded bg-white space-y-2" aria-labelledby="mz-ad-panel-h">
            <h3 id="mz-ad-panel-h" className="font-bold">広告（PR）</h3>
            <p className="text-[11px] text-slate-500">
              記事ごとに入れる場所を選べます（入れなければ広告は出ません）。広告を入れた記事には、記事の冒頭に PR 表記が自動で付きます。
              リンクコードは承認済みのものをそのまま使います。
            </p>
            {adBlocks.length === 0 ? (
              <p className="text-xs text-slate-500">この記事には広告がありません</p>
            ) : (
              <ul className="text-xs divide-y border rounded">
                {adBlocks.map((b) => (
                  <li key={b.pos} className="flex items-center gap-2 px-2 py-1">
                    <span className="shrink-0 px-1.5 rounded bg-orange-100 text-orange-800 font-bold">{b.placement ? PLACEMENT_LABEL[b.placement] : '—'}</span>
                    <span className="min-w-0 truncate">
                      {getAffiliateService(b.service)?.name ?? (() => { const c = adCatalog.find((x) => x.key === b.service); return c?.adminLabel ?? c?.name; })() ?? b.service}｜{AFFILIATE_FORMATS.find((f) => f.key === b.format)?.label ?? b.format}
                      {b.label && getAffiliateService(b.service) ? `｜「${b.label}」` : ''}
                      {isExternalAdKey(b.service) && isAffiliateFormat(b.format) && adCatalogLoaded && externalAdProblem(adCatalog.find((c) => c.key === b.service), b.format) && (
                        <span className="ml-1 px-1 rounded bg-red-100 text-red-700 font-bold" title={externalAdProblem(adCatalog.find((c) => c.key === b.service), b.format) ?? ''}>本番では非表示</span>
                      )}
                    </span>
                    <button type="button" onClick={() => selectAd(b.pos)} className="ml-auto shrink-0 underline text-blue-700">表示</button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2 items-center text-xs">
              <select value={adService} onChange={(e) => setAdService(e.target.value)} aria-label="広告" className="border rounded px-1 py-1 max-w-full">
                <AdServiceOptions catalog={adCatalog} />
              </select>
              <select value={adFormat} onChange={(e) => setAdFormat(e.target.value)} aria-label="広告の表示形式" className="border rounded px-1 py-1">
                {AFFILIATE_FORMATS.map((f) => (
                  <option key={f.key} value={f.key}>{f.label}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <button type="button" onClick={() => insertAd('top')} className="px-2 py-1 border rounded bg-white">記事冒頭に追加</button>
              <button type="button" onClick={() => insertAd('cursor')} className="px-2 py-1 border rounded bg-white">カーソル位置に追加</button>
              <button type="button" onClick={() => insertAd('bottom')} className="px-2 py-1 border rounded bg-white">記事末尾に追加</button>
            </div>
            {isExternalAdKey(adService) && (() => {
              const info = adCatalog.find((c) => c.key === adService);
              const problem = isAffiliateFormat(adFormat) ? externalAdProblem(info, adFormat) : null;
              return problem ? (
                <p className="text-[11px] text-red-700">
                  {info?.adminLabel ?? info?.name ?? adService}（{info ? EXTERNAL_AD_STATUS_LABEL[info.status] : '未登録'}）：{problem}。追加はできますが、公開ページには表示されません。
                </p>
              ) : null;
            })()}
            {!adCatalogLoaded && <p className="text-[11px] text-red-700">推し活サービス・動画配信サービスの広告の一覧を読み込めませんでした（推しアドだけ選べます）。</p>}
            <p className="text-[11px] text-slate-400">ボタンの文言は、本文の広告ブロックの欄で記事ごとに変えられます（推しアドのコンパクトカードのみ）。広告の登録は「アフィリエイト管理」で行います（推し活サービス：「推し活サービス」タブで承認・有効化・素材の登録／動画配信サービス：「VOD配信」タブで素材に掲載位置「マガジン記事の広告ブロック」を付ける）。</p>
          </section>

          <section className="p-3 border border-slate-300 rounded bg-white space-y-3">
            <h3 className="font-bold">基本設定</h3>
            <label className="block">
              <span className="block text-xs font-bold mb-1">URLスラッグ</span>
              <div className="flex items-center text-xs">
                <span className="text-slate-400 mr-1">/magazine/</span>
                <input value={fields.slug} onChange={(e) => set('slug', e.target.value.trim().toLowerCase())} maxLength={FIELD_LIMITS.slugMax} className="flex-1 min-w-0 border rounded px-2 py-1 font-mono" />
              </div>
              {slugErr && <span className="block text-xs text-red-700 mt-1">{slugErr}</span>}
              {fields.slug.startsWith(DRAFT_SLUG_PREFIX) && <span className="block text-xs text-amber-700 mt-1">仮のスラッグです。公開前に内容が分かる英語のスラッグ（例: senil-ad-shibuya-cost）にしてください</span>}
              {article.publishedAt && <span className="block text-[11px] text-slate-500 mt-1">公開後に変えると、旧URLは新URLへ自動で転送されます</span>}
            </label>
            <label className="block">
              <span className="block text-xs font-bold mb-1">カテゴリー</span>
              <select value={fields.categoryId ?? ''} onChange={(e) => set('categoryId', e.target.value ? Number(e.target.value) : null)} className="w-full border rounded px-2 py-1">
                <option value="">（未選択）</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block text-xs font-bold mb-1">著者</span>
              <select value={fields.authorId ?? ''} onChange={(e) => set('authorId', e.target.value ? Number(e.target.value) : null)} className="w-full border rounded px-2 py-1">
                <option value="">（未選択）</option>
                {authors.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={fields.isFeatured} onChange={(e) => set('isFeatured', e.target.checked)} />
                <span>特集記事</span>
              </label>
              {fields.isFeatured && (
                <label className="flex items-center gap-1 text-xs">
                  並び順
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={fields.featuredOrder ?? ''}
                    onChange={(e) => set('featuredOrder', e.target.value === '' ? null : Number(e.target.value))}
                    className="w-16 border rounded px-1 py-0.5"
                  />
                </label>
              )}
            </div>
          </section>

          <section className="p-3 border border-slate-300 rounded bg-white space-y-2">
            <h3 className="font-bold">アイキャッチ画像</h3>
            {fields.eyecatchUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={fields.eyecatchUrl} alt={fields.eyecatchAlt ?? ''} className="w-full aspect-[1200/630] object-cover border rounded bg-slate-100" />
            ) : (
              <div className="w-full aspect-[1200/630] border border-dashed rounded flex items-center justify-center text-xs text-slate-400">未設定（推奨 1200×630 以上）</div>
            )}
            <div className="flex gap-2">
              <button type="button" onClick={() => setPicker('eyecatch')} className="px-2 py-1 border rounded">{fields.eyecatchUrl ? '変更' : '選ぶ'}</button>
              {fields.eyecatchUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setFields((f) => ({ ...f, eyecatchUrl: null, eyecatchMediaId: null }));
                    markChanged();
                  }}
                  className="px-2 py-1 border rounded text-red-700"
                >
                  外す
                </button>
              )}
            </div>
            {fields.eyecatchUrl && (
              <label className="block">
                <span className="block text-xs font-bold mb-1">代替テキスト（alt）</span>
                <input value={fields.eyecatchAlt ?? ''} onChange={(e) => set('eyecatchAlt', e.target.value)} maxLength={FIELD_LIMITS.eyecatchAlt} className="w-full border rounded px-2 py-1" />
              </label>
            )}
          </section>

          <section className="p-3 border border-slate-300 rounded bg-white space-y-3">
            <h3 className="font-bold">SEO</h3>
            <label className="block">
              <span className="flex justify-between text-xs font-bold mb-1">
                <span>SEOタイトル（空なら記事タイトル）</span>
                <span className={shownTitle.length > SEO_TITLE_RECOMMENDED ? 'text-amber-700' : 'text-slate-400'}>{shownTitle.length}/{SEO_TITLE_RECOMMENDED}</span>
              </span>
              <input value={fields.seoTitle ?? ''} onChange={(e) => set('seoTitle', e.target.value || null)} maxLength={FIELD_LIMITS.seoTitle} className="w-full border rounded px-2 py-1" />
            </label>
            <label className="block">
              <span className="flex justify-between text-xs font-bold mb-1">
                <span>メタディスクリプション</span>
                <span
                  className={
                    (fields.metaDescription?.length ?? 0) < META_DESCRIPTION_RECOMMENDED.min || (fields.metaDescription?.length ?? 0) > META_DESCRIPTION_RECOMMENDED.max
                      ? 'text-amber-700'
                      : 'text-green-700'
                  }
                >
                  {fields.metaDescription?.length ?? 0}（{META_DESCRIPTION_RECOMMENDED.min}〜{META_DESCRIPTION_RECOMMENDED.max}）
                </span>
              </span>
              <textarea value={fields.metaDescription ?? ''} onChange={(e) => set('metaDescription', e.target.value || null)} maxLength={FIELD_LIMITS.metaDescription} rows={4} className="w-full border rounded px-2 py-1" />
            </label>
            <label className="block">
              <span className="block text-xs font-bold mb-1">抜粋（一覧のカードに表示・空なら本文の冒頭）</span>
              <textarea value={fields.excerpt ?? ''} onChange={(e) => set('excerpt', e.target.value || null)} maxLength={FIELD_LIMITS.excerpt} rows={3} className="w-full border rounded px-2 py-1" />
            </label>
            <label className="block">
              <span className="block text-xs font-bold mb-1">狙うキーワード（管理用）</span>
              <input value={fields.primaryKeyword ?? ''} onChange={(e) => set('primaryKeyword', e.target.value || null)} maxLength={FIELD_LIMITS.primaryKeyword} placeholder="例: センイル広告 渋谷 料金" className="w-full border rounded px-2 py-1" />
            </label>
            <label className="flex items-start gap-2 text-xs">
              <input type="checkbox" checked={fields.noindex} onChange={(e) => set('noindex', e.target.checked)} className="mt-0.5" />
              <span>検索エンジンに登録しない（noindex・サイトマップからも外す）</span>
            </label>
          </section>

          <section className="p-3 border border-slate-300 rounded bg-white">
            <h3 className="font-bold mb-2">保存履歴</h3>
            {revisions === null ? (
              <button type="button" onClick={() => void loadRevisions()} className="px-2 py-1 border rounded text-xs">履歴を表示</button>
            ) : revisions.length === 0 ? (
              <p className="text-xs text-slate-500">まだ履歴がありません</p>
            ) : (
              <ul className="max-h-48 overflow-auto text-xs divide-y">
                {revisions.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 py-1">
                    <span className="truncate">{fmt(r.savedAt)} ・ v{r.lockVersion}</span>
                    <button type="button" onClick={() => void loadRevision(r)} className="shrink-0 underline text-blue-700">読み込む</button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {!isPublished && (
            <button type="button" disabled={!!busy} onClick={() => void remove()} className="text-xs text-red-700 underline disabled:opacity-50">
              この記事を削除
            </button>
          )}
        </aside>
      </div>

      {importOpen && editor && (
        <MarkdownImportDialog
          hasContent={!editor.isEmpty}
          currentTitle={fields.title}
          onApply={applyImport}
          onClose={() => setImportOpen(false)}
        />
      )}
      {picker && (
        <MediaPicker title={picker === 'body' ? '本文に画像を挿入' : 'アイキャッチ画像を選ぶ'} onSelect={onPicked} onClose={() => setPicker(null)} />
      )}
    </div>
  );
}
