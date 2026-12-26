// 推しサーチ MAGAZINE：記事本文（Tiptap / ProseMirror の JSON）の検証と正規化（純粋関数・DB非依存・クライアントでも使える）。
//
// 方針（XSS・不正データ対策の中心）:
// - 許可リスト方式。知らないノード・マーク・子要素の組み合わせは「エラー」（保存しない）
// - 属性は、ノードごとに決めた項目だけを検証して取り出す。知らない属性は捨てる（Tiptap が既定で付ける属性を含む）
// - URL は http/https・サイト内の相対パス・ページ内アンカーだけ。画像はマガジン用の Vercel Blob の URL だけ
// - 文字色・マーカーは決められたパレットの値だけ（任意の CSS は入らない）
// - 入力サイズ・ノード数・ネストの深さ・1テキストの長さに上限を設ける
// 公開ページ・プレビューは、この検証を通った JSON を React で描画する（HTML 文字列を差し込まない）。
// ノードを増やすとき（推しアドのボタン・人物カード等）は NODE_SPECS と BLOCK_TYPES に追加し、レンダラーとエディターにも足す。
// - 広告（ASP）のリンクは本文に直接貼れない。広告ブロック（mzAffiliate・src/lib/magazine/affiliates.ts の一覧のみ）で入れる
import { AFFILIATE_FORMATS, AFFILIATE_LABEL_MAX, getAffiliateService, isAffiliateUrl, isExternalAdKey } from './affiliates';

export const CONTENT_SCHEMA_VERSION = 1;

export const CONTENT_LIMITS = {
  maxBytes: 600_000,
  maxDepth: 16,
  maxNodes: 20_000,
  maxTextNodeLength: 20_000,
  maxTotalText: 200_000,
  maxUrlLength: 2_000,
} as const;

// ── パレット（エディターのボタンと同じ値。描画時はクラス名に変換する）──────────
export const TEXT_COLORS = [
  { key: 'red', label: '赤', value: '#dc2626' },
  { key: 'pink', label: 'ピンク', value: '#db2777' },
  { key: 'blue', label: '青', value: '#2563eb' },
  { key: 'green', label: '緑', value: '#15803d' },
  { key: 'orange', label: 'オレンジ', value: '#c2410c' },
] as const;

export const MARKER_COLORS = [
  { key: 'yellow', label: '黄', value: '#fef08a' },
  { key: 'pink', label: 'ピンク', value: '#fbcfe8' },
  { key: 'blue', label: '水色', value: '#bae6fd' },
] as const;

export const BOX_VARIANTS = [
  { key: 'point', label: 'ポイント' },
  { key: 'caution', label: '注意' },
  { key: 'info', label: '補足' },
  { key: 'good', label: 'メリット' },
  { key: 'bad', label: 'デメリット' },
] as const;
export type BoxVariant = (typeof BOX_VARIANTS)[number]['key'];

export const BALLOON_PRESETS = [
  { key: 'editor', label: '編集部', defaultName: '編集部' },
  { key: 'fan', label: '推し活ファン', defaultName: '推し活ファン' },
  { key: 'beginner', label: 'はじめての人', defaultName: 'はじめての人' },
] as const;
export type BalloonPreset = (typeof BALLOON_PRESETS)[number]['key'];

/** リンクボタン（mzButton）の表示形式 */
export const BUTTON_VARIANTS = [
  { key: 'orange', label: 'オレンジ' },
  { key: 'ink', label: '黒' },
  { key: 'outline', label: 'アウトライン' },
] as const;
export type ButtonVariant = (typeof BUTTON_VARIANTS)[number]['key'];
export const BUTTON_LABEL_MAX = 40;

/** リンクボタンのリンク先として使えるか（本文のリンクとして許可された URL で、広告（ASP）の URL ではない） */
export function isAffiliateFreeButtonHref(href: unknown): href is string {
  return isAllowedLinkHref(href) && !isAffiliateUrl(href);
}

/** リンクボタンのリンク先が、サイト内（/〜・#〜・https://oshi-search.jp/〜）か */
export function isInternalHref(href: string): boolean {
  if (href.startsWith('/') || href.startsWith('#')) return true;
  try {
    return new URL(href).origin === 'https://oshi-search.jp';
  } catch {
    return false;
  }
}

export function textColorKey(value: unknown): string | null {
  return TEXT_COLORS.find((c) => c.value === value)?.key ?? null;
}
export function markerColorKey(value: unknown): string | null {
  return MARKER_COLORS.find((c) => c.value === value)?.key ?? null;
}

/** CSS の色（#rgb・#rrggbb・rgb()/rgba()）を #rrggbb（小文字）にする。読めなければ null */
export function normalizeCssColor(css: unknown): string | null {
  if (typeof css !== 'string') return null;
  const s = css.trim().toLowerCase();
  let m = /^#([0-9a-f]{3})$/.exec(s);
  if (m) return `#${m[1].split('').map((c) => c + c).join('')}`;
  m = /^#([0-9a-f]{6})$/.exec(s);
  if (m) return `#${m[1]}`;
  m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(s);
  if (m) {
    if (m[4] !== undefined && Number(m[4]) < 1) return null; // 半透明の色はパレットに合わない
    const hex = [m[1], m[2], m[3]].map((v) => Math.min(255, Number(v)).toString(16).padStart(2, '0')).join('');
    return `#${hex}`;
  }
  return null;
}

/** 貼り付けた文字色をパレットの値にする（パレット外は null＝色を付けない） */
export function paletteTextColor(css: unknown): string | null {
  const hex = normalizeCssColor(css);
  return hex && textColorKey(hex) ? hex : null;
}

/** 貼り付けたマーカーの色をパレットの値にする（パレット外は null＝既定の黄色） */
export function paletteMarkerColor(css: unknown): string | null {
  const hex = normalizeCssColor(css);
  return hex && markerColorKey(hex) ? hex : null;
}

// ── 型 ──────────────────────────────────────────────────────────────────────
export interface MzMark {
  type: string;
  attrs?: Record<string, unknown>;
}
export interface MzNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: MzNode[];
  marks?: MzMark[];
  text?: string;
}
export interface MzDoc extends MzNode {
  type: 'doc';
  content: MzNode[];
}

export type ValidateResult =
  | { ok: true; doc: MzDoc; stats: { nodes: number; textLength: number } }
  | { ok: false; errors: string[] };

// ── URL ─────────────────────────────────────────────────────────────────────
const ANCHOR_RE = /^#[A-Za-z0-9_-]{1,80}$/;
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARS_RE = /[\u0000-\u001f\u007f\s\\]/;

/** 本文のリンクとして許可する URL か（http/https・サイト内の相対パス・ページ内アンカー） */
export function isAllowedLinkHref(href: unknown): href is string {
  if (typeof href !== 'string' || href.length === 0 || href.length > CONTENT_LIMITS.maxUrlLength) return false;
  if (UNSAFE_CHARS_RE.test(href)) return false;
  if (ANCHOR_RE.test(href)) return true;
  if (href.startsWith('/')) {
    if (href.startsWith('//')) return false;
    try {
      const u = new URL(href, 'https://oshi-search.jp');
      return u.origin === 'https://oshi-search.jp';
    } catch {
      return false;
    }
  }
  try {
    const u = new URL(href);
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname.length > 0 && !u.username && !u.password;
  } catch {
    return false;
  }
}

const BLOB_HOST_RE = /^[a-z0-9]+\.public\.blob\.vercel-storage\.com$/;
export const MAGAZINE_BLOB_PREFIXES = ['magazine', 'magazine-dev'] as const;

/** 記事に載せてよい画像 URL か（マガジン用の Vercel Blob の public URL だけ） */
export function isAllowedImageUrl(url: unknown): url is string {
  if (typeof url !== 'string' || url.length > CONTENT_LIMITS.maxUrlLength || UNSAFE_CHARS_RE.test(url)) return false;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !BLOB_HOST_RE.test(u.hostname) || u.search || u.hash) return false;
    return MAGAZINE_BLOB_PREFIXES.some((p) => u.pathname.startsWith(`/${p}/`));
  } catch {
    return false;
  }
}

// ── 属性の検証ヘルパー ────────────────────────────────────────────────────────
type AttrCheck = (attrs: Record<string, unknown>, errors: string[], path: string) => Record<string, unknown> | undefined;

function optString(v: unknown, max: number, errors: string[], path: string): string | null {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string') {
    errors.push(`${path}: 文字列ではありません`);
    return null;
  }
  if (v.length > max) errors.push(`${path}: ${max}文字以内にしてください`);
  return v;
}

function intIn(v: unknown, min: number, max: number): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null;
}

const HEADING_ID_RE = /^h-[a-z0-9]{4,16}$/;

// ── ノードの定義 ──────────────────────────────────────────────────────────────
const INLINE_TYPES = ['text', 'hardBreak'] as const;
const LIST_TYPES = ['bulletList', 'orderedList'] as const;
export const BLOCK_TYPES = [
  'paragraph', 'heading', 'bulletList', 'orderedList', 'blockquote', 'horizontalRule',
  'mzImage', 'table', 'mzBox', 'mzBalloon', 'mzAffiliate', 'mzButton',
] as const;
const CELL_CHILDREN = ['paragraph', ...LIST_TYPES] as const;

interface NodeSpec {
  /** 許可する子ノードの種類。undefined は子を持たない（葉） */
  children?: readonly string[];
  /** 子が1つ以上必要か */
  requireChildren?: boolean;
  attrs?: AttrCheck;
}

const NODE_SPECS: Record<string, NodeSpec> = {
  doc: { children: BLOCK_TYPES },
  paragraph: { children: INLINE_TYPES },
  heading: {
    children: INLINE_TYPES,
    attrs: (a, errors, path) => {
      const level = intIn(a.level, 2, 4);
      if (level === null) errors.push(`${path}.level: 見出しは H2〜H4 だけ使えます`);
      const id = typeof a.id === 'string' && HEADING_ID_RE.test(a.id) ? a.id : null;
      return { level: level ?? 2, id };
    },
  },
  bulletList: { children: ['listItem'], requireChildren: true },
  orderedList: {
    children: ['listItem'],
    requireChildren: true,
    attrs: (a) => ({ start: intIn(a.start, 1, 9999) ?? 1 }),
  },
  listItem: { children: ['paragraph', ...LIST_TYPES], requireChildren: true },
  blockquote: { children: ['paragraph', ...LIST_TYPES], requireChildren: true },
  horizontalRule: {},
  hardBreak: {},
  mzImage: {
    attrs: (a, errors, path) => {
      if (!isAllowedImageUrl(a.src)) errors.push(`${path}.src: マガジンにアップロードした画像だけ使えます`);
      const width = intIn(a.width, 1, 10_000);
      const height = intIn(a.height, 1, 10_000);
      if (width === null || height === null) errors.push(`${path}: 画像の幅・高さがありません`);
      const variants: { w: number; url: string }[] = [];
      if (a.variants !== undefined && a.variants !== null) {
        if (!Array.isArray(a.variants) || a.variants.length > 6) {
          errors.push(`${path}.variants: 形式が不正です`);
        } else {
          for (const v of a.variants) {
            const w = intIn((v as { w?: unknown })?.w, 1, 10_000);
            const url = (v as { url?: unknown })?.url;
            if (w === null || !isAllowedImageUrl(url)) {
              errors.push(`${path}.variants: 形式が不正です`);
              break;
            }
            variants.push({ w, url });
          }
        }
      }
      return {
        src: a.src,
        width,
        height,
        variants,
        alt: optString(a.alt, 200, errors, `${path}.alt`) ?? '',
        caption: optString(a.caption, 300, errors, `${path}.caption`),
        mediaId: intIn(a.mediaId, 1, 2 ** 31 - 1),
      };
    },
  },
  table: { children: ['tableRow'], requireChildren: true },
  tableRow: { children: ['tableHeader', 'tableCell'], requireChildren: true },
  tableHeader: {
    children: CELL_CHILDREN,
    requireChildren: true,
    attrs: (a) => ({ colspan: intIn(a.colspan, 1, 20) ?? 1, rowspan: intIn(a.rowspan, 1, 100) ?? 1 }),
  },
  tableCell: {
    children: CELL_CHILDREN,
    requireChildren: true,
    attrs: (a) => ({ colspan: intIn(a.colspan, 1, 20) ?? 1, rowspan: intIn(a.rowspan, 1, 100) ?? 1 }),
  },
  mzBox: {
    children: ['paragraph', ...LIST_TYPES, 'mzImage'],
    requireChildren: true,
    attrs: (a, errors, path) => {
      const variant = BOX_VARIANTS.find((v) => v.key === a.variant)?.key;
      if (!variant) errors.push(`${path}.variant: ボックスの種類が不正です`);
      return { variant: variant ?? 'point', title: optString(a.title, 60, errors, `${path}.title`) };
    },
  },
  mzBalloon: {
    children: ['paragraph'],
    requireChildren: true,
    attrs: (a, errors, path) => {
      const preset = BALLOON_PRESETS.find((p) => p.key === a.preset);
      if (!preset) errors.push(`${path}.preset: 吹き出しの人物が不正です`);
      const position = a.position === 'right' ? 'right' : 'left';
      return { preset: preset?.key ?? 'editor', name: optString(a.name, 20, errors, `${path}.name`), position };
    },
  },
  // 広告ブロック（本文の最上位にだけ置ける。リンクコードは保存せず、サービスのキーだけを保存する）
  // サービスは推しアドなどコードで管理する広告か、推し活サービスのアフィリエイト管理（DB）のサービスキー。
  // DB の登録・承認の有無はここでは見ない（未承認・停止中も保存できる。公開ページでは表示できるものだけ出し、公開前チェックで警告する）
  mzAffiliate: {
    attrs: (a, errors, path) => {
      const builtin = getAffiliateService(a.service);
      const service = builtin ? { key: builtin.key } : isExternalAdKey(a.service) ? { key: a.service } : null;
      if (!service) errors.push(`${path}.service: 登録されていない広告です`);
      const format = AFFILIATE_FORMATS.find((f) => f.key === a.format)?.key;
      if (!format) errors.push(`${path}.format: 広告の表示形式が不正です`);
      const label = optString(a.label, AFFILIATE_LABEL_MAX, errors, `${path}.label`);
      return { service: service?.key ?? '', format: format ?? 'card', label: label?.trim() || null };
    },
  },
  // リンクボタン（本文の最上位にだけ置ける）。広告（ASP）の URL は使えない（広告ブロックを使う）。
  // 内部/外部はリンク先から判定する（保存しない）。sponsored は「広告・PR」のリンク（rel に sponsored nofollow を付ける）
  mzButton: {
    attrs: (a, errors, path) => {
      const label = typeof a.label === 'string' ? a.label.trim() : '';
      if (!label) errors.push(`${path}.label: ボタンの文言を入れてください`);
      else if (label.length > BUTTON_LABEL_MAX) errors.push(`${path}.label: ボタンの文言は${BUTTON_LABEL_MAX}文字以内にしてください`);
      const href = typeof a.href === 'string' ? a.href.trim() : '';
      if (!isAllowedLinkHref(href)) errors.push(`${path}.href: ボタンのリンク先が使えません（https://〜・/ で始まるサイト内のパス・#見出し だけ）`);
      else if (isAffiliateUrl(href)) errors.push(`${path}.href: 広告（ASP）のリンクはボタンに使えません。「＋ブロックを追加」の広告ブロックを使ってください`);
      const variant = BUTTON_VARIANTS.find((v) => v.key === a.variant)?.key ?? 'orange';
      return { label, href, variant, newTab: a.newTab === true, sponsored: a.sponsored === true };
    },
  },
  text: {},
};

// ── マークの定義 ──────────────────────────────────────────────────────────────
type MarkCheck = (attrs: Record<string, unknown>, errors: string[], path: string) => Record<string, unknown> | undefined | null;

const MARK_SPECS: Record<string, MarkCheck> = {
  bold: () => undefined,
  italic: () => undefined,
  underline: () => undefined,
  strike: () => undefined,
  link: (a, errors, path) => {
    if (!isAllowedLinkHref(a.href)) {
      errors.push(`${path}.href: 使えないリンク先です（http/https・サイト内のパス・#見出し だけ）`);
      return null;
    }
    if (isAffiliateUrl(a.href)) {
      errors.push(`${path}.href: 広告（ASP）のリンクは本文に直接貼れません。「＋ブロックを追加」の広告ブロックを使ってください`);
      return null;
    }
    return { href: a.href, target: a.target === '_blank' ? '_blank' : null };
  },
  // 文字色。パレット以外の色は捨てる（色が無くなったマークは外す）
  textStyle: (a) => {
    const key = textColorKey(a.color);
    return key ? { color: a.color } : null;
  },
  highlight: (a) => {
    const key = markerColorKey(a.color ?? MARKER_COLORS[0].value);
    return key ? { color: a.color ?? MARKER_COLORS[0].value } : null;
  },
};

// ── 検証本体 ────────────────────────────────────────────────────────────────
interface WalkState {
  errors: string[];
  nodes: number;
  textLength: number;
  usedHeadingIds: Set<string>;
  newId: () => string;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function walk(raw: unknown, allowed: readonly string[], depth: number, path: string, st: WalkState): MzNode | null {
  if (st.errors.length > 50) return null;
  if (depth > CONTENT_LIMITS.maxDepth) {
    st.errors.push(`${path}: 入れ子が深すぎます（${CONTENT_LIMITS.maxDepth}段まで）`);
    return null;
  }
  if (!isPlainObject(raw) || typeof raw.type !== 'string') {
    st.errors.push(`${path}: ノードの形式が不正です`);
    return null;
  }
  const type = raw.type;
  const spec = Object.prototype.hasOwnProperty.call(NODE_SPECS, type) ? NODE_SPECS[type] : undefined;
  if (!spec) {
    st.errors.push(`${path}: 使えないブロック（${type.slice(0, 40)}）です`);
    return null;
  }
  if (!allowed.includes(type)) {
    st.errors.push(`${path}: ${type} はここには置けません`);
    return null;
  }
  st.nodes += 1;
  if (st.nodes > CONTENT_LIMITS.maxNodes) {
    st.errors.push(`本文が大きすぎます（要素数 ${CONTENT_LIMITS.maxNodes} まで）`);
    return null;
  }

  const out: MzNode = { type };

  if (type === 'text') {
    if (typeof raw.text !== 'string' || raw.text.length === 0) {
      st.errors.push(`${path}: 文字がありません`);
      return null;
    }
    if (raw.text.length > CONTENT_LIMITS.maxTextNodeLength) st.errors.push(`${path}: 1つの文章が長すぎます`);
    st.textLength += raw.text.length;
    out.text = raw.text;
    const marks = walkMarks(raw.marks, path, st);
    if (marks.length > 0) out.marks = marks;
    return out;
  }

  if (spec.attrs) {
    const attrs = spec.attrs(isPlainObject(raw.attrs) ? raw.attrs : {}, st.errors, `${path}.attrs`);
    if (attrs) out.attrs = attrs;
  }

  if (type === 'heading' && out.attrs) {
    let id = out.attrs.id as string | null;
    if (!id || st.usedHeadingIds.has(id)) {
      do id = st.newId(); while (st.usedHeadingIds.has(id));
    }
    st.usedHeadingIds.add(id);
    out.attrs.id = id;
  }

  if (spec.children) {
    const rawChildren = raw.content;
    if (rawChildren !== undefined && !Array.isArray(rawChildren)) {
      st.errors.push(`${path}.content: 形式が不正です`);
      return null;
    }
    const children: MzNode[] = [];
    (rawChildren ?? []).forEach((c, i) => {
      const n = walk(c, spec.children!, depth + 1, `${path}.content[${i}]`, st);
      if (n) children.push(n);
    });
    if (spec.requireChildren && children.length === 0) {
      st.errors.push(`${path}: 中身が空です`);
    }
    if (children.length > 0) out.content = children;
  } else if (Array.isArray(raw.content) && raw.content.length > 0) {
    st.errors.push(`${path}: ${type} には中身を入れられません`);
  }
  return out;
}

function walkMarks(raw: unknown, path: string, st: WalkState): MzMark[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > 10) {
    st.errors.push(`${path}.marks: 形式が不正です`);
    return [];
  }
  const marks: MzMark[] = [];
  const seen = new Set<string>();
  raw.forEach((m, i) => {
    if (!isPlainObject(m) || typeof m.type !== 'string') {
      st.errors.push(`${path}.marks[${i}]: 形式が不正です`);
      return;
    }
    const check = Object.prototype.hasOwnProperty.call(MARK_SPECS, m.type) ? MARK_SPECS[m.type] : undefined;
    if (!check) {
      st.errors.push(`${path}.marks[${i}]: 使えない装飾（${m.type.slice(0, 40)}）です`);
      return;
    }
    if (seen.has(m.type)) return;
    const attrs = check(isPlainObject(m.attrs) ? m.attrs : {}, st.errors, `${path}.marks[${i}].attrs`);
    if (attrs === null) return; // 無効になった装飾（パレット外の色など）は外す
    seen.add(m.type);
    marks.push(attrs ? { type: m.type, attrs } : { type: m.type });
  });
  return marks;
}

export function newHeadingId(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return `h-${Array.from(bytes, (b) => (b % 36).toString(36)).join('')}`;
}

/**
 * 記事本文を検証し、正規化した JSON を返す。
 * - 見出しには安定した id（h-xxxx）を付ける（目次・アンカーが編集でずれないように、既存の id は保つ）
 * - 知らない属性は捨て、パレット外の色の装飾は外す
 */
export function validateArticleContent(input: unknown, options: { newHeadingId?: () => string } = {}): ValidateResult {
  let size: number;
  try {
    size = JSON.stringify(input)?.length ?? 0;
  } catch {
    return { ok: false, errors: ['本文を読み取れません'] };
  }
  if (size > CONTENT_LIMITS.maxBytes) {
    return { ok: false, errors: [`本文が大きすぎます（${Math.round(CONTENT_LIMITS.maxBytes / 1000)}KB まで）`] };
  }
  if (!isPlainObject(input) || input.type !== 'doc') {
    return { ok: false, errors: ['本文の形式が不正です（doc ではありません）'] };
  }
  const st: WalkState = {
    errors: [],
    nodes: 0,
    textLength: 0,
    usedHeadingIds: new Set(),
    newId: options.newHeadingId ?? newHeadingId,
  };
  const doc = walk(input, ['doc'], 0, 'doc', st);
  if (st.textLength > CONTENT_LIMITS.maxTotalText) st.errors.push(`本文が長すぎます（${CONTENT_LIMITS.maxTotalText}文字まで）`);
  if (!doc || st.errors.length > 0) return { ok: false, errors: st.errors.slice(0, 50) };
  return { ok: true, doc: { type: 'doc', content: doc.content ?? [] }, stats: { nodes: st.nodes, textLength: st.textLength } };
}

export function emptyDoc(): MzDoc {
  return { type: 'doc', content: [{ type: 'paragraph' }] };
}

// ── 本文からの抽出（検証済みの doc に対して使う）────────────────────────────────
function nodeText(n: MzNode): string {
  if (n.type === 'text') return n.text ?? '';
  if (n.type === 'hardBreak') return '\n';
  return (n.content ?? []).map(nodeText).join('');
}

/** 検索・文字数用のプレーンテキスト（ブロックごとに改行） */
export function extractPlainText(doc: MzDoc): string {
  const parts: string[] = [];
  const visit = (n: MzNode) => {
    if (n.type === 'paragraph' || n.type === 'heading') {
      const t = nodeText(n).trim();
      if (t) parts.push(t);
      return;
    }
    if (n.type === 'mzImage') {
      const cap = typeof n.attrs?.caption === 'string' ? n.attrs.caption : '';
      if (cap) parts.push(cap);
      return;
    }
    (n.content ?? []).forEach(visit);
  };
  visit(doc);
  return parts.join('\n');
}

export interface TocEntry {
  id: string;
  level: 2 | 3 | 4;
  text: string;
}

/** 目次用の見出し一覧（本文の最上位の見出しだけ。ボックス内などは含めない） */
export function extractHeadings(doc: MzDoc): TocEntry[] {
  return doc.content
    .filter((n) => n.type === 'heading')
    .map((n) => ({ id: String(n.attrs?.id ?? ''), level: (n.attrs?.level ?? 2) as 2 | 3 | 4, text: nodeText(n).trim() }))
    .filter((h) => h.id && h.text);
}

/** 本文中の画像（alt の確認用） */
export function collectImages(doc: MzDoc): { src: string; alt: string }[] {
  const out: { src: string; alt: string }[] = [];
  const visit = (n: MzNode) => {
    if (n.type === 'mzImage') out.push({ src: String(n.attrs?.src ?? ''), alt: String(n.attrs?.alt ?? '') });
    (n.content ?? []).forEach(visit);
  };
  visit(doc);
  return out;
}

/** 日本語の読了時間の目安（1分あたり 500 文字・最低1分） */
export function readingMinutes(plainText: string): number {
  return Math.max(1, Math.round(plainText.replace(/\s/g, '').length / 500));
}
