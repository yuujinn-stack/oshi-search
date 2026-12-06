'use client';

/**
 * セール告知ストーリーズの作成画面。
 * ① イベント（セール名称・期間・配色）→ ② テンプレート → ③ グループ → ④ 商品（自動選定・差し替え・アップロード）
 * → ⑤ 文言 → ⑥ 誘導先URL → プレビュー → PNG 保存。
 * 画像はブラウザで作る（story-maker の png-export を再利用）。DB・Redis への書き込みはない。
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  SALE_PALETTES,
  SALE_STORY_EVENTS,
  SALE_STORY_NOTE,
  SALE_STORY_NOTE_REGULAR,
  SALE_STORY_PRODUCTS_DEFAULT,
  SALE_STORY_PRODUCTS_MAX,
  SALE_STORY_PRODUCTS_MIN,
  SALE_STORY_TEMPLATES,
  findSaleStoryEvent,
  findSaleStoryTemplate,
  type SalePaletteId,
  type SaleStoryTemplateId,
} from '@/lib/sale-story/config';
import {
  SALE_KIND_LABEL_OPTIONS,
  buildSaleStoryUrl,
  isLiveVideoTitle,
  saleKindLabelOf,
  buildSaleStoryUtm,
  fillSaleCopy,
  forbiddenSaleWords,
  formatSaleDateTime,
  isoToJstLocalInput,
  jstLocalInputToIso,
  pickSaleStoryProducts,
  saleStatusBadge,
  saleStatusOf,
  saleStoryFileName,
  type SaleStoryCandidate,
} from '@/lib/sale-story/core';
import { suggestTargetKey } from '@/lib/story-maker/utm';
import { downloadBlob, renderStoryElementPng } from '../story-maker/png-export';
import { SaleStoryScaled, SaleStorySlide, type SaleStorySlideData } from './SaleStorySlide';

export interface SaleGroupChoice {
  name: string;
  pagePath: string;
  slug?: string;
}

interface SelectedProduct {
  key: string;
  /** 候補から選んだ商品（アップロードは null） */
  candidate: SaleStoryCandidate | null;
  imageSrc: string | null;
  kindLabel: string;
  owner: string;
  title: string;
  /** 画像の縦横比（幅/高さ）。画像を読み込んで測る */
  aspect?: number;
  loading?: boolean;
}

type CandidatePool = { owner: string; candidates: SaleStoryCandidate[]; totalOnSite: number; excludedByStock: number; error?: string };

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

/** 過去の商品発見型でライブ映像が無いときの文言（実際の商品に合わせる） */
const COLLECTION_NO_LIVE_COPY = '推しの過去の映像・アルバム、\n全部持ってる？';
const COLLECTION_NO_LIVE_SUB = '映像作品・アルバムを見返そう';

function measureAspect(src: string): Promise<number | undefined> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : undefined);
    img.onerror = () => resolve(undefined);
    img.src = src;
  });
}

async function fetchJson<T>(url: string, timeoutMs = 25_000): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof body?.error === 'string' ? body.error : `読み込みに失敗しました（${res.status}）`);
  return body as T;
}

const goodsUrl = (owner: string, extra = '') => `/api/admin/sale-story/goods?type=group&name=${encodeURIComponent(owner)}${extra}`;

async function fetchImages(owner: string, ids: string[]): Promise<Map<string, string | null>> {
  const body = await fetchJson<{ images: { productId: string; imageSrc: string | null }[] }>(goodsUrl(owner, `&mode=images&ids=${ids.map(encodeURIComponent).join(',')}`));
  return new Map(body.images.map((x) => [x.productId, x.imageSrc]));
}

export default function SaleStoryClient({ groups, serverNow }: { groups: SaleGroupChoice[]; serverNow: number }) {
  const groupNames = useMemo(() => new Set(groups.map((g) => g.name)), [groups]);
  const firstEvent = SALE_STORY_EVENTS.find((e) => e.endsAt && Date.parse(e.endsAt) > serverNow) ?? SALE_STORY_EVENTS[0];

  // ① イベント
  const [eventId, setEventId] = useState(firstEvent.id);
  const [saleName, setSaleName] = useState(firstEvent.saleName);
  const [startsAt, setStartsAt] = useState<string | null>(firstEvent.startsAt);
  const [endsAt, setEndsAt] = useState<string | null>(firstEvent.endsAt);
  const [paletteId, setPaletteId] = useState<SalePaletteId>(firstEvent.paletteId);
  // ② テンプレート
  const [templateId, setTemplateId] = useState<SaleStoryTemplateId>('general');
  const template = findSaleStoryTemplate(templateId)!;
  // ③ グループ
  const [group, setGroup] = useState('');
  const [multiGroups, setMultiGroups] = useState<string[]>(() => firstEvent.groups.filter((g) => groupNames.has(g)).slice(0, 5));
  const [multiInput, setMultiInput] = useState('');
  // ④ 商品
  const [count, setCount] = useState(findSaleStoryTemplate('general')?.defaultCount ?? SALE_STORY_PRODUCTS_DEFAULT);
  const [pools, setPools] = useState<CandidatePool[]>([]);
  const [selected, setSelected] = useState<SelectedProduct[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [goodsError, setGoodsError] = useState<string | null>(null);
  // ⑤ 文言（null は初期値のまま）
  const [catchEdit, setCatchEdit] = useState<string | null>(null);
  const [subEdit, setSubEdit] = useState<string | null>(null);
  // ⑥ 誘導先
  const [urlEdit, setUrlEdit] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // プレビュー・保存
  const [showGuide, setShowGuide] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [overflow, setOverflow] = useState<string[]>([]);
  const previewRef = useRef<HTMLDivElement>(null);
  // 文字幅はブラウザのフォントで測るため、プレビューはマウント後に描く（サーバーの描画と食い違わないように）
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // サーバーの時刻から進める（PCの時計に頼らない）
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const start = performance.now();
    const id = setInterval(() => setNow(serverNow + (performance.now() - start)), 30_000);
    return () => clearInterval(id);
  }, [serverNow]);

  const event = findSaleStoryEvent(eventId)!;
  const palette = SALE_PALETTES[paletteId].palette;
  const status = saleStatusOf(saleName, startsAt, endsAt, now);
  const isSale = status !== 'no-sale';
  const endFmt = isSale && endsAt ? formatSaleDateTime(endsAt) : null;

  const groupChoice = groups.find((g) => g.name === group) ?? null;
  const usesMulti = template.groupMode === 'multi' || (template.groupMode === 'optional' && !groupChoice);
  const owners = template.groupMode === 'required' ? (groupChoice ? [groupChoice.name] : []) : usesMulti ? multiGroups : [groupChoice!.name];
  const copyGroup = template.groupMode === 'multi' ? null : groupChoice?.name ?? null;
  const catchCopy = catchEdit ?? fillSaleCopy(template.catchCopy, { group: copyGroup, sale: saleName });
  const subCopy = subEdit ?? fillSaleCopy(template.subCopy, { group: copyGroup, sale: saleName });

  const applyEvent = (id: string) => {
    const e = findSaleStoryEvent(id);
    if (!e) return;
    setEventId(id);
    setSaleName(e.saleName);
    setStartsAt(e.startsAt);
    setEndsAt(e.endsAt);
    setPaletteId(e.paletteId);
    setCatchEdit(null);
    setSubEdit(null);
  };
  const applyTemplate = (id: SaleStoryTemplateId) => {
    setTemplateId(id);
    setCount(findSaleStoryTemplate(id)?.defaultCount ?? SALE_STORY_PRODUCTS_DEFAULT);
    setCatchEdit(null);
    setSubEdit(null);
  };

  // 対象（テンプレート・グループ）を変えたら、前の対象の商品は外す（別の推しの商品で保存しない）
  const ownersKey = `${templateId}|${owners.join('\u0001')}`;
  const prevOwnersKey = useRef(ownersKey);
  useEffect(() => {
    if (prevOwnersKey.current === ownersKey) return;
    prevOwnersKey.current = ownersKey;
    setSelected((cur) => cur.filter((s) => !s.candidate || owners.includes(s.candidate.owner)));
    setPools((cur) => cur.filter((p) => owners.includes(p.owner)));
  }, [ownersKey, owners]);

  async function loadPools(): Promise<CandidatePool[]> {
    const have = new Map(pools.map((p) => [p.owner, p]));
    const result = await Promise.all(owners.map(async (owner): Promise<CandidatePool> => {
      const cached = have.get(owner);
      if (cached && !cached.error) return cached;
      try {
        const body = await fetchJson<{ candidates: SaleStoryCandidate[]; totalOnSite: number; excludedByStock: number }>(goodsUrl(owner));
        return { owner, candidates: body.candidates, totalOnSite: body.totalOnSite, excludedByStock: body.excludedByStock };
      } catch (err) {
        return { owner, candidates: [], totalOnSite: 0, excludedByStock: 0, error: err instanceof Error ? err.message : String(err) };
      }
    }));
    setPools(result);
    return result;
  }

  async function autoPick() {
    if (owners.length === 0) {
      setGoodsError(template.groupMode === 'required' ? 'グループを選んでください。' : 'グループを1つ以上選んでください。');
      return;
    }
    setGoodsError(null);
    setSaveMsg(null);
    try {
      setBusy('商品の候補を読み込んでいます…');
      const loaded = await loadPools();
      const usable = loaded.filter((p) => p.candidates.length > 0);
      const picked = pickSaleStoryProducts(template, usable, count);
      if (picked.length < SALE_STORY_PRODUCTS_MIN) {
        setGoodsError(`掲載できる商品が${picked.length}件しかありません（${SALE_STORY_PRODUCTS_MIN}件以上必要）。グループを追加・変更してください。${loaded.filter((p) => p.error).map((p) => `\n${p.owner}: ${p.error}`).join('')}`);
      }
      setBusy('商品画像を取得しています…');
      const byOwner = new Map<string, string[]>();
      for (const c of picked) byOwner.set(c.owner, [...(byOwner.get(c.owner) ?? []), c.productId]);
      const images = new Map<string, string | null>();
      await Promise.all([...byOwner].map(async ([owner, ids]) => {
        const m = await fetchImages(owner, ids);
        m.forEach((v, k) => images.set(`${owner}\u0001${k}`, v));
      }));
      setSelected(picked.map((c) => ({
        key: `${c.owner}\u0001${c.productId}`,
        candidate: c,
        imageSrc: images.get(`${c.owner}\u0001${c.productId}`) ?? null,
        kindLabel: saleKindLabelOf(c),
        owner: c.owner,
        title: c.title,
      })));
      const failed = picked.filter((c) => !images.get(`${c.owner}\u0001${c.productId}`)).length;
      if (failed > 0) setGoodsError(`${failed}件の商品画像を取得できませんでした。候補から差し替えるか、画像をアップロードしてください。`);
    } catch (err) {
      setGoodsError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  async function addCandidate(c: SaleStoryCandidate) {
    const key = `${c.owner}\u0001${c.productId}`;
    if (selected.some((s) => s.key === key) || selected.length >= SALE_STORY_PRODUCTS_MAX) return;
    setSelected((cur) => [...cur, { key, candidate: c, imageSrc: null, kindLabel: saleKindLabelOf(c), owner: c.owner, title: c.title, loading: true }]);
    try {
      const m = await fetchImages(c.owner, [c.productId]);
      setSelected((cur) => cur.map((s) => (s.key === key ? { ...s, imageSrc: m.get(c.productId) ?? null, loading: false } : s)));
    } catch (err) {
      setGoodsError(err instanceof Error ? err.message : String(err));
      setSelected((cur) => cur.map((s) => (s.key === key ? { ...s, loading: false } : s)));
    }
  }

  function uploadImage(file: File) {
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > MAX_UPLOAD_BYTES) {
      setGoodsError('PNG・JPEG・WebP・GIF（4MBまで）の画像を選んでください。');
      return;
    }
    if (selected.length >= SALE_STORY_PRODUCTS_MAX) return;
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result);
      setSelected((cur) => [...cur, { key: `upload:${Date.now()}`, candidate: null, imageSrc: src, kindLabel: 'グッズ', owner: copyGroup ?? '', title: file.name }]);
    };
    reader.readAsDataURL(file);
  }

  const move = (i: number, d: -1 | 1) => setSelected((cur) => {
    const j = i + d;
    if (j < 0 || j >= cur.length) return cur;
    const next = [...cur];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });

  // 画像の縦横比を測る（配置の計算に使う。プレビューと PNG で同じ値を使う）
  useEffect(() => {
    const pending = selected.filter((s) => s.imageSrc && s.aspect === undefined);
    if (pending.length === 0) return;
    let alive = true;
    Promise.all(pending.map(async (s) => [s.key, await measureAspect(s.imageSrc!)] as const)).then((pairs) => {
      if (!alive) return;
      const m = new Map(pairs);
      setSelected((cur) => cur.map((s) => (m.has(s.key) ? { ...s, aspect: m.get(s.key) ?? 1 } : s)));
    });
    return () => { alive = false; };
  }, [selected]);

  // 描画データ
  const slideData: SaleStorySlideData = {
    templateId,
    palette,
    saleName: isSale ? saleName.trim() : '',
    badge: saleStatusBadge(status, startsAt),
    end: endFmt,
    catchCopy,
    subCopy,
    groupName: groupChoice?.name ?? '',
    products: selected.map((s) => ({ imageSrc: s.imageSrc, kindLabel: s.kindLabel, owner: s.owner, aspect: s.aspect })),
    showOwner: usesMulti && new Set(selected.map((s) => s.owner)).size > 1,
    note: isSale ? SALE_STORY_NOTE : SALE_STORY_NOTE_REGULAR,
  };

  // 誘導先URL（グループを選んでいればグループページ、なければトップ）
  const targetKey = groupChoice && !usesMulti ? suggestTargetKey({ type: 'group', name: groupChoice.name, pagePath: groupChoice.pagePath, slug: groupChoice.slug }) : 'multi';
  const basePath = groupChoice && !usesMulti ? groupChoice.pagePath : '/';
  const utm = buildSaleStoryUtm(template.name, eventId, targetKey);
  const linkUrl = buildSaleStoryUrl(urlEdit ?? basePath, utm);
  const fileName = saleStoryFileName(template.name, targetKey, now);

  // はみ出しの確認（プレビューの DOM で）
  const overflowKey = JSON.stringify([slideData.catchCopy, slideData.subCopy, slideData.saleName, slideData.badge, slideData.groupName, templateId, selected.map((s) => `${s.kindLabel}:${s.aspect}`), showGuide, mounted]);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const root = previewRef.current;
      if (!root) return;
      const bad = Array.from(root.querySelectorAll<HTMLElement>('[data-fit-area]'))
        .filter((el) => el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2)
        .map((el) => el.dataset.fitArea ?? '');
      setOverflow(bad);
    });
    return () => cancelAnimationFrame(id);
  }, [overflowKey]);

  const FIT_LABEL: Record<string, string> = { catch: 'キャッチコピー', sub: 'サブコピー', sale: 'セール名称', group: 'グループ名', note: '注記', feature: '説明', cta: '誘導文', end: '終了日時' };

  // 保存できない理由
  const problems: string[] = [];
  if (status === 'ended') problems.push('セールは終了しています（終了日時を過ぎた画像は保存できません）。');
  if (status === 'no-dates') problems.push('セールの終了日時を入力してください（楽天の公式ページで確認した日時）。');
  if (template.requiresEnd && !endFmt) problems.push('終了間近型は終了日時が必要です。');
  if (template.groupMode === 'required' && !groupChoice) problems.push('グループを選んでください。');
  if (selected.length < SALE_STORY_PRODUCTS_MIN) problems.push(`商品を${SALE_STORY_PRODUCTS_MIN}件以上選んでください（現在 ${selected.length}件）。`);
  if (selected.some((s) => !s.imageSrc)) problems.push('画像のない商品があります。差し替えるか外してください。');
  if (selected.some((s) => s.imageSrc && s.aspect === undefined)) problems.push('商品画像を読み込んでいます…');
  const forbidden = forbiddenSaleWords(`${catchCopy}\n${subCopy}\n${saleName}`);
  if (forbidden.length > 0) problems.push(`画像に入れない表現があります：${forbidden.join('・')}（推しサーチでは割引・価格・セール対象を確認していないため）。`);
  if (overflow.length > 0) problems.push(`文字が枠からはみ出しています：${overflow.map((k) => FIT_LABEL[k] ?? k).join('・')}。文言を短くしてください。`);
  if (!linkUrl) problems.push('誘導先URLは推しサーチ（https://oshi-search.jp）のURLにしてください。');

  const warnings: string[] = [];
  if (status === 'upcoming') warnings.push('セールはまだ開催前です（帯は「◯/◯ ◯:◯◯スタート」になります）。');
  if (templateId === 'lastchance' && endsAt && Date.parse(endsAt) - now > 48 * 3600_000) {
    warnings.push(`終了まで約${Math.floor((Date.parse(endsAt) - now) / 86400_000)}日あります。「まもなく終了」は終了の前日〜当日の投稿をおすすめします。`);
  }
  if (selected.some((s) => s.candidate?.purchase === 'unconfirmed')) warnings.push('販売状況が未確認の商品が含まれます（一覧の「未確認」）。楽天の商品ページで販売中か確認してください。');
  const collectionNoLive = templateId === 'collection' && selected.length > 0 && !selected.some((s) => s.candidate && s.candidate.kind === 'video' && isLiveVideoTitle(s.candidate.title)) && /ライブ/.test(catchCopy);
  if (collectionNoLive) warnings.push('選んだ商品にライブ映像がありません（推しサーチに掲載中のライブ映像が無いか、販売終了）。キャッチコピーを実際の商品に合わせてください。');
  if (selected.some((s) => s.kindLabel === 'グッズ')) warnings.push('グッズは公式商品か確認してから使ってください（楽天市場の出品にはファンの手作り品・転売品が混ざります）。');
  if (!event.fromSaleCorner && isSale) warnings.push('このイベントの日時は自動では確認されていません。楽天の公式ページで確認した日時を入力してください。');

  async function savePng() {
    if (problems.length > 0) return;
    setSaving(true);
    setSaveMsg(null);
    try {
      const blob = await renderStoryElementPng(<SaleStorySlide data={slideData} showGuide={false} />);
      downloadBlob(blob, fileName);
      setSaveMsg(`保存しました：${fileName}`);
    } catch (err) {
      setSaveMsg(`保存できませんでした：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  }

  async function copyUrl() {
    if (!linkUrl) return;
    try {
      await navigator.clipboard.writeText(linkUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const section = 'bg-white rounded-xl border border-gray-200 p-4 space-y-3';
  const h2 = 'text-sm font-black text-slate-800';
  const input = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px] gap-6 items-start">
      <div className="space-y-4">
        {/* ① イベント */}
        <section className={section}>
          <h2 className={h2}>① イベント（セール名称・期間・配色）</h2>
          <select className={input} value={eventId} onChange={(e) => applyEvent(e.target.value)} data-testid="event">
            {SALE_STORY_EVENTS.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
          </select>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="text-xs text-gray-600 space-y-1 block">
              <span>セール名称（空欄＝通常の商品紹介）</span>
              <input className={input} value={saleName} onChange={(e) => setSaleName(e.target.value)} data-testid="sale-name" />
            </label>
            <label className="text-xs text-gray-600 space-y-1 block">
              <span>開始日時（日本時間）</span>
              <input type="datetime-local" className={input} value={isoToJstLocalInput(startsAt)} onChange={(e) => setStartsAt(jstLocalInputToIso(e.target.value))} />
            </label>
            <label className="text-xs text-gray-600 space-y-1 block">
              <span>終了日時（日本時間）</span>
              <input type="datetime-local" className={input} value={isoToJstLocalInput(endsAt)} onChange={(e) => setEndsAt(jstLocalInputToIso(e.target.value))} data-testid="ends-at" />
            </label>
          </div>
          <label className="text-xs text-gray-600 space-y-1 block">
            <span>配色</span>
            <select className={input} value={paletteId} onChange={(e) => setPaletteId(e.target.value as SalePaletteId)}>
              {Object.entries(SALE_PALETTES).map(([id, p]) => <option key={id} value={id}>{p.label}</option>)}
            </select>
          </label>
          <p className="text-xs text-gray-500">
            状態：<b>{{ 'no-sale': '通常の商品紹介（セール表記なし）', 'no-dates': '日時未入力', upcoming: '開催前', active: '開催中', ended: '終了' }[status]}</b>
            {event.officialUrl && <> ／ <a className="text-violet-600 underline" href={event.officialUrl} target="_blank" rel="noreferrer">楽天の公式ページ</a></>}
            {event.officialCheckedAt && <>（日時は {event.officialCheckedAt} に公式で確認済み）</>}
          </p>
        </section>

        {/* ② テンプレート */}
        <section className={section}>
          <h2 className={h2}>② テンプレート</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
            {SALE_STORY_TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => applyTemplate(t.id)}
                data-testid={`template-${t.id}`}
                className={`text-left rounded-lg border px-3 py-2 ${t.id === templateId ? 'border-red-500 bg-red-50 ring-2 ring-red-200' : 'border-gray-200 hover:border-gray-400'}`}
              >
                <div className="text-sm font-bold text-slate-800">{t.label}</div>
                <div className="text-[11px] text-gray-500">{t.description}</div>
                <div className="text-[10px] text-gray-400 font-mono mt-1">{t.name}</div>
              </button>
            ))}
          </div>
        </section>

        {/* ③ グループ */}
        <section className={section}>
          <h2 className={h2}>③ グループ{template.groupMode === 'required' ? '（必須）' : template.groupMode === 'multi' ? '（複数・最大5）' : '（任意。未選択なら複数グループから）'}</h2>
          {template.groupMode !== 'multi' && (
            <div className="flex gap-2 items-center">
              <input className={input} list="sale-story-groups" placeholder="グループ名（例: Snow Man）" value={group} onChange={(e) => setGroup(e.target.value)} data-testid="group" />
              {group && <button type="button" className="text-xs text-gray-500 underline shrink-0" onClick={() => setGroup('')}>クリア</button>}
            </div>
          )}
          {group && !groupChoice && <p className="text-xs text-red-600">「{group}」は推しサーチのグループに見つかりません。</p>}
          {usesMulti && (
            <div className="space-y-2">
              {template.groupMode !== 'multi' && <p className="text-xs text-gray-500">グループ未選択のため、次のグループから1件ずつ選びます。</p>}
              <div className="flex flex-wrap gap-2">
                {multiGroups.map((g) => (
                  <span key={g} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">
                    {g}
                    <button type="button" aria-label={`${g}を外す`} className="text-gray-400 hover:text-red-500" onClick={() => setMultiGroups((cur) => cur.filter((x) => x !== g))}>✕</button>
                  </span>
                ))}
              </div>
              {multiGroups.length < 5 && (
                <div className="flex gap-2">
                  <input className={input} list="sale-story-groups" placeholder="グループを追加" value={multiInput} onChange={(e) => setMultiInput(e.target.value)} data-testid="multi-group" />
                  <button
                    type="button"
                    className="shrink-0 rounded-lg bg-slate-700 text-white text-xs px-3"
                    onClick={() => {
                      if (groupNames.has(multiInput) && !multiGroups.includes(multiInput)) setMultiGroups((cur) => [...cur, multiInput].slice(0, 5));
                      setMultiInput('');
                    }}
                  >追加</button>
                </div>
              )}
            </div>
          )}
          <datalist id="sale-story-groups">
            {groups.map((g) => <option key={g.name} value={g.name} />)}
          </datalist>
        </section>

        {/* ④ 商品 */}
        <section className={section}>
          <h2 className={h2}>④ 商品画像（推しサーチに掲載中の商品）</h2>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs text-gray-600">件数
              <select className="ml-2 rounded border border-gray-300 px-2 py-1 text-sm" value={count} onChange={(e) => setCount(Number(e.target.value))} data-testid="count">
                {[3, 4, 5].map((n) => <option key={n} value={n}>{n}件</option>)}
              </select>
            </label>
            <button type="button" onClick={autoPick} disabled={!!busy} data-testid="auto-pick" className="rounded-lg bg-red-600 text-white text-sm font-bold px-4 py-2 disabled:opacity-50">
              ✨ 商品を自動選定
            </button>
            <label className="text-xs text-violet-700 underline cursor-pointer">
              画像をアップロードして追加
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadImage(f); e.target.value = ''; }} />
            </label>
          </div>
          {busy && <p className="text-xs text-gray-500">{busy}</p>}
          {goodsError && <p className="text-xs text-red-600 whitespace-pre-line" data-testid="goods-error">{goodsError}</p>}
          <p className="text-[11px] text-gray-500">
            グループページと同じ選び方（公開中の関連商品）。価格・在庫の定期更新で販売終了・予約受付中・取り寄せと分かっている商品は除き、購入できると確認済みの商品を先に選びます。楽天APIは呼びません。
          </p>
          {selected.length > 0 && (
            <ol className="space-y-2" data-testid="selected">
              {selected.map((s, i) => (
                <li key={s.key} className="flex items-center gap-3 rounded-lg border border-gray-200 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {s.imageSrc ? <img src={s.imageSrc} alt="" className="w-14 h-14 object-contain bg-gray-50 rounded" /> : <div className="w-14 h-14 rounded bg-gray-100 text-[10px] text-gray-400 flex items-center justify-center">{s.loading ? '取得中' : '画像なし'}</div>}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-800 truncate">{s.title}</div>
                    <div className="text-[11px] text-gray-500 flex flex-wrap gap-2 items-center">
                      <span>{s.owner || '—'}</span>
                      <select className="rounded border border-gray-200 px-1" value={s.kindLabel} onChange={(e) => setSelected((cur) => cur.map((x) => (x.key === s.key ? { ...x, kindLabel: e.target.value } : x)))}>
                        {[...new Set<string>([...SALE_KIND_LABEL_OPTIONS, s.kindLabel])].map((l) => <option key={l} value={l}>{l}</option>)}
                      </select>
                      {s.candidate && <span className={s.candidate.purchase === 'available' ? 'text-emerald-600' : 'text-amber-600'}>{s.candidate.purchase === 'available' ? '販売中（確認済み）' : '未確認'}</span>}
                      {s.candidate?.pageUrl && <a className="text-violet-600 underline" href={s.candidate.pageUrl} target="_blank" rel="noreferrer">商品ページ</a>}
                    </div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <button type="button" className="text-xs px-2 py-1 rounded border" onClick={() => move(i, -1)} disabled={i === 0}>↑</button>
                    <button type="button" className="text-xs px-2 py-1 rounded border" onClick={() => move(i, 1)} disabled={i === selected.length - 1}>↓</button>
                    <button type="button" className="text-xs px-2 py-1 rounded border text-red-600" onClick={() => setSelected((cur) => cur.filter((x) => x.key !== s.key))}>外す</button>
                  </div>
                </li>
              ))}
            </ol>
          )}
          {pools.some((p) => p.candidates.length > 0) && (
            <details className="rounded-lg border border-gray-200 p-2">
              <summary className="text-xs font-semibold text-slate-700 cursor-pointer">候補から差し替える（{pools.reduce((n, p) => n + p.candidates.length, 0)}件）</summary>
              {pools.map((p) => (
                <div key={p.owner} className="mt-2">
                  <div className="text-[11px] text-gray-500 mb-1">{p.owner}：候補 {p.candidates.length}件（公開中 {p.totalOnSite}件・販売終了等で除外 {p.excludedByStock}件）{p.error && <span className="text-red-600"> {p.error}</span>}</div>
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {p.candidates.filter((c) => c.thumbUrl).map((c) => {
                      const used = selected.some((s) => s.key === `${c.owner}\u0001${c.productId}`);
                      return (
                        <button key={c.productId} type="button" title={c.title} disabled={used || selected.length >= SALE_STORY_PRODUCTS_MAX} onClick={() => addCandidate(c)} className={`rounded border p-1 text-left ${used ? 'border-red-400 opacity-50' : 'border-gray-200 hover:border-red-400'}`}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={c.thumbUrl!} alt="" className="w-full aspect-square object-contain bg-gray-50" loading="lazy" referrerPolicy="no-referrer" />
                          <div className="text-[10px] text-gray-500 truncate">{saleKindLabelOf(c)}{c.purchase === 'available' ? '' : '・未確認'}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </details>
          )}
        </section>

        {/* ⑤ 文言 */}
        <section className={section}>
          <h2 className={h2}>⑤ 文言</h2>
          <label className="text-xs text-gray-600 space-y-1 block">
            <span>キャッチコピー（改行で行を分ける）</span>
            <textarea className={input} rows={2} value={catchCopy} onChange={(e) => setCatchEdit(e.target.value)} data-testid="catch" />
          </label>
          <label className="text-xs text-gray-600 space-y-1 block">
            <span>サブコピー（空欄なら表示しない）</span>
            <textarea className={input} rows={2} value={subCopy} onChange={(e) => setSubEdit(e.target.value)} data-testid="sub" />
          </label>
          {(catchEdit !== null || subEdit !== null) && (
            <button type="button" className="text-xs text-violet-700 underline" onClick={() => { setCatchEdit(null); setSubEdit(null); }}>テンプレートの文言に戻す</button>
          )}
          <p className="text-[11px] text-gray-500">価格・割引率・「全品」などは入れられません。下部の「{SALE_STORY_NOTE}」は自動で入ります。</p>
        </section>

        {/* ⑥ 誘導先URL */}
        <section className={section}>
          <h2 className={h2}>⑥ 誘導先URL（リンクスタンプに貼る）</h2>
          <label className="text-xs text-gray-600 space-y-1 block">
            <span>ページ（パスまたは推しサーチのURL。UTM は自動で付きます）</span>
            <input className={input} value={urlEdit ?? basePath} onChange={(e) => setUrlEdit(e.target.value)} data-testid="url-base" />
          </label>
          <div className="flex items-center gap-2">
            <code className="flex-1 min-w-0 break-all rounded bg-slate-50 border border-gray-200 px-2 py-1 text-[11px]" data-testid="link-url">{linkUrl ?? '（推しサーチ以外のURLは使えません）'}</code>
            <button type="button" onClick={copyUrl} disabled={!linkUrl} className="shrink-0 rounded-lg bg-slate-800 text-white text-xs font-bold px-3 py-2 disabled:opacity-40">{copied ? 'コピーしました' : 'URLをコピー'}</button>
          </div>
          {urlEdit !== null && <button type="button" className="text-xs text-violet-700 underline" onClick={() => setUrlEdit(null)}>自動のURLに戻す</button>}
        </section>
      </div>

      {/* プレビュー・保存 */}
      <div className="lg:sticky lg:top-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-slate-800">プレビュー（1080×1920）</h2>
          <label className="text-xs text-gray-600 flex items-center gap-1">
            <input type="checkbox" checked={showGuide} onChange={(e) => setShowGuide(e.target.checked)} /> ガイドを表示（保存画像には入りません）
          </label>
        </div>
        <div ref={previewRef} data-testid="preview">
          <SaleStoryScaled width={400}>
            {mounted ? <SaleStorySlide data={slideData} showGuide={showGuide} /> : null}
          </SaleStoryScaled>
        </div>
        {problems.length > 0 && (
          <ul className="text-xs text-red-600 space-y-1" data-testid="problems">{problems.map((p) => <li key={p}>・{p}</li>)}</ul>
        )}
        {warnings.length > 0 && (
          <ul className="text-xs text-amber-700 space-y-1" data-testid="warnings">{warnings.map((p) => <li key={p}>・{p}</li>)}</ul>
        )}
        {collectionNoLive && (
          <button type="button" data-testid="collection-copy" className="text-xs text-violet-700 underline" onClick={() => { setCatchEdit(COLLECTION_NO_LIVE_COPY); if (/ライブ/.test(subCopy)) setSubEdit(COLLECTION_NO_LIVE_SUB); }}>
            キャッチコピーを「{COLLECTION_NO_LIVE_COPY.replace('\n', '')}」にする
          </button>
        )}
        <button type="button" onClick={savePng} disabled={problems.length > 0 || saving} data-testid="save" className="w-full rounded-lg bg-red-600 text-white font-bold py-3 disabled:opacity-40">
          {saving ? '作成中…' : 'PNGで保存（1080×1920）'}
        </button>
        <p className="text-[11px] text-gray-500 break-all">ファイル名：{fileName}</p>
        {saveMsg && <p className="text-xs text-slate-700" data-testid="save-msg">{saveMsg}</p>}
        <p className="text-[11px] text-gray-500">投稿のとき：画像をストーリーズに載せ、点線の位置にリンクスタンプを置いて、上の誘導先URLを貼ってください。</p>
      </div>
    </div>
  );
}
