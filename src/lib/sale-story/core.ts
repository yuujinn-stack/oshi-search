// セール告知ストーリーズの純粋関数（日時の表示・文言の確認・商品の自動選定・誘導先URL・ファイル名）。
// DB・ブラウザに依存しない（'use client' からも、サーバーからも import 可）。

import { sanitizeUtmValue } from '@/lib/story-maker/utm';
import {
  SALE_STORY_PRODUCTS_MAX,
  SALE_STORY_PRODUCTS_MIN,
  SALE_STORY_SITE_ORIGIN,
  type SaleGoodsKind,
  type SaleStoryTemplate,
} from './config';

// ── 日時（日本時間。実行環境のタイムゾーンに依存しない） ─────────────────

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

interface JstParts { year: number; month: number; day: number; hour: number; minute: number; weekday: string }

export function jstParts(iso: string): JstParts | null {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms + 9 * 3600_000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), weekday: WEEKDAYS[d.getUTCDay()] };
}

/** 「12/11(金)」「午前1:59」（秒以下は切り捨て。01:59:59.999 は 1:59） */
export function formatSaleDateTime(iso: string): { date: string; time: string } | null {
  const p = jstParts(iso);
  if (!p) return null;
  const ampm = p.hour < 12 ? '午前' : '午後';
  const h12 = p.hour % 12 === 0 ? (p.hour === 0 ? 0 : 12) : p.hour % 12;
  return { date: `${p.month}/${p.day}(${p.weekday})`, time: `${ampm}${h12}:${String(p.minute).padStart(2, '0')}` };
}

/** 「12/11(金) 午前1:59まで」 */
export function formatSaleEndLabel(iso: string): string | null {
  const f = formatSaleDateTime(iso);
  return f ? `${f.date} ${f.time}まで` : null;
}

/** <input type="datetime-local"> の値（日本時間）⇔ ISO（+09:00） */
export function isoToJstLocalInput(iso: string | null): string {
  if (!iso) return '';
  const p = jstParts(iso);
  if (!p) return '';
  const z = (n: number) => String(n).padStart(2, '0');
  return `${p.year}-${z(p.month)}-${z(p.day)}T${z(p.hour)}:${z(p.minute)}`;
}
export function jstLocalInputToIso(value: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+09:00`;
  return Number.isFinite(Date.parse(iso)) ? iso : null;
}

export type SaleStatus = 'no-sale' | 'no-dates' | 'upcoming' | 'active' | 'ended';

/** セール名称が空なら通常の商品紹介（no-sale）。終了日時が無ければ no-dates */
export function saleStatusOf(saleName: string, startsAt: string | null, endsAt: string | null, nowMs: number): SaleStatus {
  if (!saleName.trim()) return 'no-sale';
  const end = endsAt ? Date.parse(endsAt) : NaN;
  if (!Number.isFinite(end)) return 'no-dates';
  if (nowMs >= end) return 'ended';
  const start = startsAt ? Date.parse(startsAt) : NaN;
  if (Number.isFinite(start) && nowMs < start) return 'upcoming';
  return 'active';
}

/** 帯の文言（開催中！／12/4(金) 午後8:00スタート） */
export function saleStatusBadge(status: SaleStatus, startsAt: string | null): string {
  if (status === 'upcoming' && startsAt) {
    const f = formatSaleDateTime(startsAt);
    return f ? `${f.date} ${f.time}スタート` : '開催予定';
  }
  return '開催中！';
}

// ── 文言 ────────────────────────────────────────────────────

/** {group}・{sale} を置き換える（グループ未指定なら「推し」） */
export function fillSaleCopy(text: string, vars: { group?: string | null; sale?: string | null }): string {
  return text
    .replace(/\{group\}/g, vars.group?.trim() || '推し')
    .replace(/\{sale\}/g, vars.sale?.trim() || 'セール');
}

/**
 * 画像に入れない表現（推しサーチで確認していない割引・価格・セール対象の断定）。
 * 見つかった語を返す（空なら問題なし）。管理画面で警告し、保存を止める。
 */
const FORBIDDEN_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /[0-9０-９]+\s*[%％]/, label: '割引率（◯%）' },
  { re: /\bOFF\b|[0-9]\s*オフ|オフ価格/i, label: '「OFF」' },
  { re: /割引|値引|値下げ/, label: '「割引・値引き・値下げ」' },
  { re: /半額|激安|最安/, label: '「半額・激安・最安」' },
  { re: /全品|全商品|すべての商品|全部セール/, label: '「全品・すべての商品」' },
  { re: /[0-9０-９,，]+\s*円|¥|￥/, label: '価格（◯円）' },
  { re: /ポイント\s*[0-9０-９]+\s*倍|[0-9０-９]+\s*倍/, label: 'ポイント倍率' },
];
export function forbiddenSaleWords(text: string): string[] {
  const t = text.normalize('NFKC');
  return FORBIDDEN_PATTERNS.filter((p) => p.re.test(t)).map((p) => p.label);
}

// ── 商品の候補と自動選定 ─────────────────────────────────────────

/**
 * 販売状況（価格・在庫の定期更新が保存した値。src/lib/goods-pick/purchase.ts）
 * - available … 購入できると確認済み（期限内）
 * - unconfirmed … 未確認・確認が古い（販売終了・予約・取り寄せ・リンク切れと分かっている商品は候補に入れない）
 */
export type SalePurchase = 'available' | 'unconfirmed';

export interface SaleStoryCandidate {
  productId: string;
  /** 商品名（管理画面の確認用。画像には描かない） */
  title: string;
  kind: SaleGoodsKind;
  /** グループページの見出し（本・写真集 / CD / Blu-ray・DVD / グッズ） */
  sectionLabel: string;
  /** どのグループ・人物の商品か */
  owner: string;
  ownerType: 'group' | 'person';
  /** 商品画像（https。管理画面の一覧用。画像に描くときはサーバーで data: URL にする） */
  thumbUrl: string | null;
  /** 楽天の商品ページ（管理画面の確認用） */
  pageUrl: string | null;
  purchase: SalePurchase;
  /** サイトの並び順（小さいほど上） */
  rank: number;
}

/** グループページ・人物ページの見出し → 種類 */
export function saleKindOfSection(label: string): SaleGoodsKind | null {
  if (/写真集|書籍|本/.test(label)) return 'photobook';
  if (label === 'CD') return 'cd';
  if (/Blu-ray|DVD/.test(label)) return 'video';
  if (label === 'グッズ') return 'goods';
  return null;
}

/** 種類のラベルの選択肢（管理画面で手動で直せる） */
export const SALE_KIND_LABEL_OPTIONS = ['写真集', '雑誌', 'カレンダー', 'CD・アルバム', 'ライブ映像', 'DVD・Blu-ray', 'グッズ'] as const;

export const SALE_KIND_LABEL: Record<SaleGoodsKind, string> = {
  photobook: '写真集・本',
  cd: 'CD・アルバム',
  video: 'DVD・Blu-ray',
  goods: 'グッズ',
};

const SITE_KIND_ORDER: SaleGoodsKind[] = ['photobook', 'cd', 'video', 'goods'];

/** ライブ映像らしい商品名（過去の商品発見型でライブDVDを先にする） */
export function isLiveVideoTitle(title: string): boolean {
  return /\bLIVE\b|ライブ|\bTOUR\b|ツアー|コンサート|\bCONCERT\b|ドーム|アリーナ|\bDOME\b|\bARENA\b/i.test(title.normalize('NFKC'));
}

/** 同じ作品の盤違い（初回盤・通常盤・特典違い）をまとめるためのキー */
export function saleWorkKey(title: string): string {
  return title
    .normalize('NFKC')
    .replace(/【[^】]*】|\[[^\]]*\]|［[^］]*］|〔[^〕]*〕|\([^)]*\)|（[^）]*）|<[^>]*>|＜[^＞]*＞/g, ' ')
    .replace(/(初回|通常|限定|特典|先着|予約|盤|仕様|Blu-ray|DVD|CD|BD|\+|＋|-|―|‐)/gi, ' ')
    .replace(/\s+/g, '')
    .toLowerCase()
    .slice(0, 14);
}

/**
 * 特典付き・限定配送などの出品（【先着特典】【楽天ブックス限定…】）。商品画像が特典の告知や文字だけの画像のことが多いため、
 * 同じ条件なら特典表記のない出品を先にする（同じ作品の盤違いは1つだけ選ぶため、通常の出品の画像が使われる）。
 */
export function hasBonusTag(title: string): boolean {
  return /【[^】]*(特典|限定|配送|セット)[^】]*】|\(特典(?!なし)[^)]*\)/.test(title.normalize('NFKC'));
}

/** 写真集・本の中では、雑誌より写真集・フォトブック・カレンダーを先にする（推しのグッズとして見せやすい） */
export function isPhotobookTitle(title: string): boolean {
  const t = title.normalize('NFKC');
  if (/写真集|フォトブック|PHOTO ?BOOK|カレンダー|CALENDAR/i.test(t)) return true;
  // 雑誌（◯月号・Vol.・表紙・増刊）は写真集として扱わない
  return !/月号|増刊|表紙|\bcover\b|\bVOLUME\s*\d|\bvol\.?\s*\d|\bNo\.\s*\d|[+＋]\s*Vol/i.test(t);
}

/**
 * 自動選定で使う種類。グッズ（楽天市場の出品）はファンの手作り・転売品が混ざり公式か判断できないため、自動では選ばない
 * （管理画面の候補から手動で追加はできる）。
 */
export const SALE_AUTO_KINDS: readonly SaleGoodsKind[] = ['photobook', 'cd', 'video'];

function orderedForTemplate(candidates: SaleStoryCandidate[], template: SaleStoryTemplate, rotate = 0): SaleStoryCandidate[] {
  // 種類の指定が無いテンプレートで複数グループのときは、グループごとに先頭の種類をずらす（全員が写真集にならないように）
  const base = (template.kindPriority ?? SITE_KIND_ORDER).filter((k) => SALE_AUTO_KINDS.includes(k));
  const shift = template.kindPriority ? 0 : rotate % base.length;
  const priority = [...base.slice(shift), ...base.slice(0, shift)];
  const others = template.fillOtherKinds ? SALE_AUTO_KINDS.filter((k) => !priority.includes(k)) : [];
  const magazines: SaleStoryCandidate[] = [];
  const byKind = new Map<SaleGoodsKind, SaleStoryCandidate[]>();
  for (const k of [...priority, ...others]) {
    const list = candidates
      .filter((c) => c.kind === k && c.thumbUrl)
      .sort((a, b) =>
        // 購入できると確認済みを先に → （過去の商品発見型）ライブ映像を先に → サイトの並び順
        Number(b.purchase === 'available') - Number(a.purchase === 'available')
        || Number(hasBonusTag(a.title)) - Number(hasBonusTag(b.title))
        || (template.id === 'collection' && k === 'video' ? Number(isLiveVideoTitle(b.title)) - Number(isLiveVideoTitle(a.title)) : 0)
        || a.rank - b.rank);
    if (k === 'photobook') {
      // 雑誌（表紙・特集）は写真集・CD・映像のあと
      magazines.push(...list.filter((c) => !isPhotobookTitle(c.title)));
      byKind.set(k, list.filter((c) => isPhotobookTitle(c.title)));
    } else {
      byKind.set(k, list);
    }
  }
  const out: SaleStoryCandidate[] = [];
  const roundRobin = (kinds: SaleGoodsKind[]) => {
    for (let round = 0; ; round++) {
      let any = false;
      for (const k of kinds) {
        const c = byKind.get(k)?.[round];
        if (c) { out.push(c); any = true; }
      }
      if (!any) break;
    }
  };
  roundRobin(priority);
  roundRobin(others);
  out.push(...magazines);
  return out;
}

/** 画像の下に出す種類（映像はライブ映像かどうかで分ける。商品名から分からない場合は DVD・Blu-ray） */
export function saleKindLabelOf(c: Pick<SaleStoryCandidate, 'kind' | 'title'>): string {
  if (c.kind === 'video' && isLiveVideoTitle(c.title)) return 'ライブ映像';
  if (c.kind === 'photobook' && !isPhotobookTitle(c.title)) return '雑誌';
  if (c.kind === 'photobook' && /カレンダー|CALENDAR/i.test(c.title)) return 'カレンダー';
  if (c.kind === 'photobook') return '写真集';
  return SALE_KIND_LABEL[c.kind];
}

export function clampProductCount(n: number): number {
  if (!Number.isFinite(n)) return SALE_STORY_PRODUCTS_MIN;
  return Math.min(SALE_STORY_PRODUCTS_MAX, Math.max(SALE_STORY_PRODUCTS_MIN, Math.round(n)));
}

/**
 * 自動選定。
 * - 画像のある商品だけ（画像が主役のため）
 * - 同じ作品の盤違いは1つだけ
 * - 全体告知型（複数グループ）は、グループの順に1件ずつ（1周目で全グループから1件 → 2周目…）
 * - それ以外はテンプレートの種類の優先順に1件ずつ
 */
export function pickSaleStoryProducts(
  template: SaleStoryTemplate,
  pools: { owner: string; candidates: SaleStoryCandidate[] }[],
  count: number,
): SaleStoryCandidate[] {
  const max = clampProductCount(count);
  const ordered = pools.map((p, i) => orderedForTemplate(p.candidates, template, pools.length > 1 ? i : 0));
  const picked: SaleStoryCandidate[] = [];
  const seenId = new Set<string>();
  const seenWork = new Set<string>();
  const take = (c: SaleStoryCandidate) => {
    const wk = `${c.owner}:${saleWorkKey(c.title)}`;
    if (seenId.has(c.productId) || seenWork.has(wk)) return false;
    seenId.add(c.productId);
    seenWork.add(wk);
    picked.push(c);
    return true;
  };
  if (pools.length > 1) {
    const cursor = ordered.map(() => 0);
    while (picked.length < max) {
      let progressed = false;
      for (let g = 0; g < ordered.length && picked.length < max; g++) {
        while (cursor[g] < ordered[g].length) {
          const c = ordered[g][cursor[g]++];
          if (take(c)) { progressed = true; break; }
        }
      }
      if (!progressed) break;
    }
  } else {
    for (const c of ordered[0] ?? []) {
      if (picked.length >= max) break;
      take(c);
    }
  }
  return picked;
}

// ── 誘導先URL・ファイル名 ──────────────────────────────────────────

export interface SaleStoryUtm { source: string; medium: string; campaign: string; content: string }

export function buildSaleStoryUtm(templateName: string, eventId: string, targetKey: string): SaleStoryUtm {
  return {
    source: 'instagram',
    medium: 'social',
    campaign: sanitizeUtmValue(templateName) || 'sale_story',
    content: [sanitizeUtmValue(eventId), sanitizeUtmValue(targetKey) || 'all'].filter(Boolean).join('_'),
  };
}

/** パス（/groups/snowman）または推しサーチの完全URLに UTM を付ける。推しサーチ以外のURLは null */
export function buildSaleStoryUrl(pathOrUrl: string, utm: SaleStoryUtm, origin = SALE_STORY_SITE_ORIGIN): string | null {
  let url: URL;
  try {
    url = new URL(pathOrUrl.trim() || '/', origin);
  } catch {
    return null;
  }
  if (url.origin !== new URL(origin).origin) return null;
  url.searchParams.set('utm_source', utm.source);
  url.searchParams.set('utm_medium', utm.medium);
  url.searchParams.set('utm_campaign', utm.campaign);
  url.searchParams.set('utm_content', utm.content);
  return url.toString();
}

/** rakuten_sale_group_story_snowman_20261206.png */
export function saleStoryFileName(templateName: string, targetKey: string, nowMs: number): string {
  const p = jstParts(new Date(nowMs).toISOString())!;
  const ymd = `${p.year}${String(p.month).padStart(2, '0')}${String(p.day).padStart(2, '0')}`;
  return `${sanitizeUtmValue(templateName) || 'sale_story'}_${sanitizeUtmValue(targetKey) || 'all'}_${ymd}.png`;
}

// ── 文字サイズの見積もり ───────────────────────────────────────────

/** 表示幅の見積もり（全角1・英大文字/数字0.7・英小文字0.58・記号0.45・空白0.33。太字のゴシックで少し広めに見積もる） */
export function textUnits(text: string): number {
  return Array.from(text).reduce((n, ch) => n + (
    ch === ' ' ? 0.33
      : /[A-Z0-9]/.test(ch) ? 0.7
        : /[a-z]/.test(ch) ? 0.58
          : /[\x21-\x7e]/.test(ch) ? 0.45
            : 1), 0);
}

/** 各行が maxWidth に収まる文字サイズ（base を上限、min を下限） */
export function fitLinesFontSize(lines: string[], maxWidth: number, base: number, min: number): number {
  const widest = Math.max(0, ...lines.map(textUnits));
  if (widest === 0) return base;
  return Math.max(min, Math.min(base, Math.floor(maxWidth / widest)));
}
