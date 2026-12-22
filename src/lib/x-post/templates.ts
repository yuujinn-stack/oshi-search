/**
 * X投稿文の作成（テンプレート方式・純粋関数のみ）。
 *
 * - 有料AI APIは使わない。DB・Redis・外部サービスにもアクセスしない
 * - 人物名・グループ名は前後の空白を除くだけで、記号・全角半角は一切変換しない
 *   （差し込みは文字列連結で行い、String.replace の `$&` 等の特殊パターンの影響を受けない）
 * - Xへの自動投稿は行わない（管理画面でコピーして手動で投稿する）
 */

export const X_DEFAULT_URL = 'https://oshi-search.jp/';

/** X の上限（重み付き文字数）。日本語などは1文字=2、URLは一律23 */
export const X_MAX_WEIGHTED = 280;
const X_URL_WEIGHT = 23;

export type XTemplateId = 'A' | 'B' | 'C' | 'D' | 'E';
export type XTiming = 'none' | 'before' | 'during' | 'after';
export type XTemplateMode = 'single' | 'rotate' | 'all';

export const X_TIMINGS: { id: XTiming; label: string }[] = [
  { id: 'none', label: '指定なし' },
  { id: 'before', label: '放送前' },
  { id: 'during', label: '放送中' },
  { id: 'after', label: '放送後' },
];

export const X_TEMPLATE_MODES: { id: XTemplateMode; label: string }[] = [
  { id: 'single', label: '指定したテンプレートで生成' },
  { id: 'rotate', label: '5種類のテンプレートを順番に使用' },
  { id: 'all', label: '全テンプレートを生成' },
];

interface TemplateDef {
  id: XTemplateId;
  label: string;
  /** 冒頭の1文（タイミング別）。none は after と同じ（仕様どおりの基本文） */
  lead: Record<Exclude<XTiming, 'none'>, (p: string, n: string) => string>;
  /** 本文の段落（タイミング別に差し替える段落があれば override） */
  body: string[];
  bodyBefore?: string[];
}

const TEMPLATES: TemplateDef[] = [
  {
    id: 'A',
    label: 'A：新規ファン向け',
    lead: {
      after: (p, n) => '「' + p + '」で' + n + 'が気になった方へ！',
      during: (p, n) => '「' + p + '」を見て、今' + n + 'が気になっている方へ！',
      before: (p, n) => '「' + p + '」に出演する' + n + 'が気になる方へ！',
    },
    body: [
      '過去の出演作品や配信先、関連グッズなどをまとめて探せる「推しサーチ」というサイトがあります。',
      'これから推しをもっと知りたい方におすすめです！',
    ],
    bodyBefore: [
      '過去の出演作品や配信先、関連グッズなどをまとめて探せる「推しサーチ」というサイトがあります。',
      '放送前の予習にもおすすめです！',
    ],
  },
  {
    id: 'B',
    label: 'B：沼落ち向け',
    lead: {
      after: (p, n) => '「' + p + '」を見て' + n + 'が気になり始めた方へ。',
      during: (p, n) => '「' + p + '」を見ていて' + n + 'が気になり始めた方へ。',
      before: (p, n) => '「' + p + '」に出演する' + n + 'が気になり始めている方へ。',
    },
    body: [
      '過去の出演作品から関連グッズまで、まとめて探せるサイトがあります。',
      '本格的に沼に入る前に、ぜひチェックしてみてください！',
    ],
  },
  {
    id: 'C',
    label: 'C：短文型',
    lead: {
      after: (p, n) => '「' + p + '」で' + n + 'が気になった方へ！',
      during: (p, n) => '「' + p + '」で今' + n + 'が気になっている方へ！',
      before: (p, n) => '「' + p + '」に出演する' + n + 'が気になる方へ！',
    },
    body: ['出演作品・配信先・関連グッズをまとめて探すなら推しサーチ！'],
  },
  {
    id: 'D',
    label: 'D：利便性訴求型',
    lead: {
      after: (p, n) => '「' + p + '」で' + n + 'が気になったけど、何から調べればいいか分からない方へ。',
      during: (p, n) => '「' + p + '」で' + n + 'が気になっているけど、何から調べればいいか分からない方へ。',
      before: (p, n) => '「' + p + '」に出演する' + n + 'が気になるけど、何から調べればいいか分からない方へ。',
    },
    body: ['出演作品や視聴できる配信サービス、関連グッズなどを一つのサイトで探せます。'],
  },
  {
    id: 'E',
    label: 'E：既存ファンから新規ファンへの拡散型',
    lead: {
      after: (p, n) => '「' + p + '」をきっかけに' + n + 'が気になった方に知ってほしいサイト。',
      during: (p, n) => '「' + p + '」を見て今' + n + 'が気になっている方に知ってほしいサイト。',
      before: (p, n) => '「' + p + '」の放送前に、' + n + 'が気になっている方に知ってほしいサイト。',
    },
    body: [
      '出演作品・配信先・関連グッズなどをまとめて探せる「推しサーチ」です。',
      '新しくファンになった方にも届きますように！',
    ],
    bodyBefore: [
      '出演作品・配信先・関連グッズなどをまとめて探せる「推しサーチ」です。',
      'これからファンになる方にも届きますように！',
    ],
  },
];

export const X_TEMPLATE_IDS: XTemplateId[] = TEMPLATES.map((t) => t.id);
export const X_TEMPLATES: { id: XTemplateId; label: string }[] = TEMPLATES.map((t) => ({ id: t.id, label: t.label }));

export function xTemplateLabel(id: XTemplateId): string {
  return TEMPLATES.find((t) => t.id === id)?.label ?? id;
}

/** 前後の空白だけを除く（記号・全角半角は変換しない） */
export function cleanName(raw: string): string {
  return raw.trim();
}

/**
 * 番組名：前後の空白を除き、全体が「」『』で囲まれていれば1組だけ外す（テンプレート側で「」を付けるため）。
 * 中身の記号は変換しない。
 */
export function cleanProgram(raw: string): string {
  const t = raw.trim();
  const m = /^「(.+)」$/.exec(t) ?? /^『(.+)』$/.exec(t);
  return m ? m[1].trim() : t;
}

/**
 * ハッシュタグ：空白・改行・読点・カンマで区切り、# が無ければ付ける。重複は除く。
 * タグの中身（記号など）は変換しない。
 */
export function parseHashtags(raw: string): string[] {
  const out: string[] = [];
  for (const part of raw.split(/[\s、,，]+/)) {
    if (!part) continue;
    const tag = part.startsWith('#') || part.startsWith('＃') ? '#' + part.slice(1) : '#' + part;
    if (tag === '#') continue;
    if (!out.includes(tag)) out.push(tag);
  }
  return out;
}

export function isValidUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export interface XPostInput {
  name: string;
  program: string;
  templateId: XTemplateId;
  timing?: XTiming;
  url?: string;
  hashtags?: string[];
}

/** 投稿文を作る。name・program は呼び出し側で clean 済みを想定（ここでも空白は除く） */
export function buildXPost(input: XPostInput): string {
  const def = TEMPLATES.find((t) => t.id === input.templateId);
  if (!def) throw new Error(`unknown template: ${input.templateId}`);
  const name = cleanName(input.name);
  const program = cleanProgram(input.program);
  const timing = input.timing ?? 'none';
  const leadKey = timing === 'none' ? 'after' : timing;
  const body = timing === 'before' && def.bodyBefore ? def.bodyBefore : def.body;
  const url = (input.url ?? '').trim() || X_DEFAULT_URL;

  const paragraphs = [def.lead[leadKey](program, name), ...body, url];
  const tags = input.hashtags ?? [];
  if (tags.length > 0) paragraphs.push(tags.join(' '));
  return paragraphs.join('\n\n');
}

/**
 * X の重み付き文字数（twitter-text の v3 設定に準拠した簡易版）。
 * - URL（http(s)://〜 の ASCII 部分）は長さに関係なく23
 * - U+0000–U+10FF, U+2000–U+200D, U+2010–U+201F, U+2032–U+2037 は1、それ以外（日本語・絵文字など）は2
 * - 改行は1
 */
export function countXWeighted(text: string): number {
  let total = 0;
  const urlRe = /https?:\/\/[\x21-\x7E]+/g;
  let last = 0;
  for (const m of text.matchAll(urlRe)) {
    total += weighPlain(text.slice(last, m.index));
    total += X_URL_WEIGHT;
    last = (m.index ?? 0) + m[0].length;
  }
  total += weighPlain(text.slice(last));
  return total;
}

function weighPlain(s: string): number {
  let n = 0;
  for (const ch of s.normalize('NFC')) {
    const cp = ch.codePointAt(0) ?? 0;
    const light =
      (cp >= 0x0000 && cp <= 0x10ff) ||
      (cp >= 0x2000 && cp <= 0x200d) ||
      (cp >= 0x2010 && cp <= 0x201f) ||
      (cp >= 0x2032 && cp <= 0x2037);
    n += light ? 1 : 2;
  }
  return n;
}

/** 見た目の文字数（コードポイント数） */
export function countChars(text: string): number {
  return Array.from(text).length;
}

// ─── 一括作成 ─────────────────────────────────────────────────────────────────

export interface XBulkTarget {
  name: string;
  program: string;
  url?: string;
}

export interface XParseIssue {
  line: number;
  text: string;
  reason: string;
}

export interface XParseResult {
  targets: XBulkTarget[];
  issues: XParseIssue[];
  /** 空行の数（エラーではない） */
  blankLines: number;
}

/** 同一番組：1行に1名。空行・重複（完全一致）は除く。行の中身は分割しない（名前の記号を壊さない） */
export function parseSameProgramNames(raw: string, program: string): XParseResult {
  const targets: XBulkTarget[] = [];
  const issues: XParseIssue[] = [];
  let blankLines = 0;
  const seen = new Set<string>();
  raw.split(/\r?\n/).forEach((line, i) => {
    const name = cleanName(line);
    if (!name) {
      blankLines++;
      return;
    }
    if (seen.has(name)) {
      issues.push({ line: i + 1, text: line, reason: '重複のため除外' });
      return;
    }
    seen.add(name);
    targets.push({ name, program: cleanProgram(program) });
  });
  return { targets, issues, blankLines };
}

/**
 * 異なる番組：「名前｜番組名」または「名前｜番組名｜URL」。区切りは全角｜・半角|・タブ。
 * 名前・番組名が空の行、URL が不正な行はエラー。名前＋番組名＋URL が同じ行は重複として除く。
 */
export function parseMultiProgramLines(raw: string): XParseResult {
  const targets: XBulkTarget[] = [];
  const issues: XParseIssue[] = [];
  let blankLines = 0;
  const seen = new Set<string>();
  raw.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) {
      blankLines++;
      return;
    }
    const cols = line.split(/[｜|\t]/);
    const name = cleanName(cols[0] ?? '');
    const program = cleanProgram(cols[1] ?? '');
    const url = (cols[2] ?? '').trim();
    if (cols.length > 3 && cols.slice(3).some((c) => c.trim())) {
      issues.push({ line: i + 1, text: line, reason: '区切りが多すぎます（名前｜番組名｜URL）' });
      return;
    }
    if (!name || !program) {
      issues.push({ line: i + 1, text: line, reason: !name ? '人物名・グループ名が空です' : '番組名が空です（名前｜番組名 の形式）' });
      return;
    }
    if (url && !isValidUrl(url)) {
      issues.push({ line: i + 1, text: line, reason: 'URL が正しくありません（http(s):// で始めてください）' });
      return;
    }
    const key = `${name}\u0000${program}\u0000${url}`;
    if (seen.has(key)) {
      issues.push({ line: i + 1, text: line, reason: '重複のため除外' });
      return;
    }
    seen.add(key);
    targets.push(url ? { name, program, url } : { name, program });
  });
  return { targets, issues, blankLines };
}

export interface XPlannedPost {
  name: string;
  program: string;
  url: string;
  templateId: XTemplateId;
}

/** 対象 × テンプレートの組み合わせを決める */
export function planPosts(
  targets: XBulkTarget[],
  mode: XTemplateMode,
  templateId: XTemplateId,
  defaultUrl: string,
  rotateStart = 0,
): XPlannedPost[] {
  const out: XPlannedPost[] = [];
  targets.forEach((t, i) => {
    const url = (t.url ?? '').trim() || defaultUrl.trim() || X_DEFAULT_URL;
    const ids: XTemplateId[] =
      mode === 'all'
        ? X_TEMPLATE_IDS
        : mode === 'rotate'
          ? [X_TEMPLATE_IDS[(rotateStart + i) % X_TEMPLATE_IDS.length]]
          : [templateId];
    for (const id of ids) out.push({ name: t.name, program: t.program, url, templateId: id });
  });
  return out;
}
