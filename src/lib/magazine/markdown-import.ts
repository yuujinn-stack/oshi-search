// 推しサーチ MAGAZINE：Markdown（ChatGPT・Claude などで書いた記事）を、エディターの本文 JSON（Tiptap / ProseMirror）に変換する。
// 純粋関数・DB非依存（管理画面のブラウザで変換し、取り込んだ後は通常のエディターで編集する。保存時はサーバーでも検証する）。
//
// 安全のための方針
// - Markdown を HTML に変換しない。構文木（mdast）にしてから、許可したノードだけを本文 JSON に組み立てる
// - HTML（<script> などのタグ・コメント）は取り込まない。<br> だけは改行として扱う
// - リンクは本文と同じ規則（http/https・サイト内のパス・#見出し）。javascript: などの危険な URL・広告（ASP）の URL はリンクを外して文字だけ残す
// - 画像は取り込まない（画像はマガジンにアップロードしてから入れる）
// - 変換できない要素は黙って消さず、行番号つきの警告を返す
//
// 対応: 見出し（# は記事タイトル、##〜#### は H2〜H4）・段落・太字・斜体・取り消し線・箇条書き・番号付きリスト（入れ子）・
//       表（GFM。1行目は見出し行）・引用・リンク・区切り線
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmTableFromMarkdown } from 'mdast-util-gfm-table';
import { gfmTable } from 'micromark-extension-gfm-table';
import type { Nodes, Parents, PhrasingContent, RootContent, Definition } from 'mdast';
import { isAllowedLinkHref, newHeadingId, validateArticleContent, type MzDoc, type MzMark, type MzNode } from './content-schema';
import { isAffiliateUrl } from './affiliates';

export const MARKDOWN_MAX_CHARS = 200_000;
const MAX_WARNINGS = 100;

export interface MarkdownImportResult {
  ok: true;
  doc: MzDoc;
  /** 先頭の「# 見出し」（記事タイトルの候補）。無ければ null */
  title: string | null;
  warnings: string[];
  stats: { headings: number; paragraphs: number; lists: number; tables: number; links: number };
}
export interface MarkdownImportError {
  ok: false;
  errors: string[];
}

interface Ctx {
  warnings: string[];
  definitions: Map<string, Definition>;
  stats: MarkdownImportResult['stats'];
  newId: () => string;
}

function lineOf(n: { position?: { start: { line: number } } }): string {
  return n.position ? `${n.position.start.line}行目` : '';
}

function warn(ctx: Ctx, n: Nodes | null, message: string) {
  if (ctx.warnings.length >= MAX_WARNINGS) return;
  const where = n ? lineOf(n) : '';
  ctx.warnings.push(where ? `${where}: ${message}` : message);
}

function snippet(s: string, max = 40): string {
  const one = s.replace(/\s+/g, ' ').trim();
  return one.length > max ? `${one.slice(0, max)}…` : one;
}

function plainText(n: Nodes): string {
  if ('value' in n && typeof n.value === 'string') return n.value;
  if ('children' in n) return (n.children as Nodes[]).map(plainText).join('');
  return '';
}

function addMark(marks: MzMark[], m: MzMark): MzMark[] {
  return marks.some((x) => x.type === m.type) ? marks : [...marks, m];
}

function textNodes(text: string, marks: MzMark[]): MzNode[] {
  // 段落の中の改行は、本文でも改行（hardBreak）にする（1文ごとに改行して書かれた原稿の見た目を保つ）
  const out: MzNode[] = [];
  text.split('\n').forEach((part, i) => {
    if (i > 0) out.push({ type: 'hardBreak' });
    if (part) out.push(marks.length > 0 ? { type: 'text', text: part, marks } : { type: 'text', text: part });
  });
  return out;
}

function resolveLink(ctx: Ctx, n: Nodes, url: string): string | null {
  const href = url.trim();
  if (!isAllowedLinkHref(href)) {
    warn(ctx, n, `このリンク先は使えないため、文字だけ取り込みました（${snippet(href, 60)}）。使えるのは https://〜・/ で始まるサイト内のパス・#見出し です`);
    return null;
  }
  if (isAffiliateUrl(href)) {
    warn(ctx, n, `広告（ASP）のリンクは本文に直接入れられないため、文字だけ取り込みました（${snippet(href, 60)}）。広告は「＋ブロックを追加」の広告ブロックで入れてください`);
    return null;
  }
  return href;
}

function inline(ctx: Ctx, nodes: PhrasingContent[], marks: MzMark[]): MzNode[] {
  const out: MzNode[] = [];
  for (const n of nodes) {
    switch (n.type) {
      case 'text':
        out.push(...textNodes(n.value, marks));
        break;
      case 'strong':
        out.push(...inline(ctx, n.children, addMark(marks, { type: 'bold' })));
        break;
      case 'emphasis':
        out.push(...inline(ctx, n.children, addMark(marks, { type: 'italic' })));
        break;
      case 'delete':
        out.push(...inline(ctx, n.children, addMark(marks, { type: 'strike' })));
        break;
      case 'inlineCode':
        warn(ctx, n, `コード表記（\`${snippet(n.value, 30)}\`）は通常の文字として取り込みました`);
        out.push(...textNodes(n.value, marks));
        break;
      case 'break':
        out.push({ type: 'hardBreak' });
        break;
      case 'link': {
        const href = resolveLink(ctx, n, n.url);
        if (href) ctx.stats.links += 1;
        out.push(...inline(ctx, n.children, href ? addMark(marks.filter((m) => m.type !== 'link'), { type: 'link', attrs: { href } }) : marks));
        break;
      }
      case 'linkReference': {
        const def = ctx.definitions.get(n.identifier.toLowerCase());
        const href = def ? resolveLink(ctx, n, def.url) : null;
        if (href) ctx.stats.links += 1;
        out.push(...inline(ctx, n.children, href ? addMark(marks.filter((m) => m.type !== 'link'), { type: 'link', attrs: { href } }) : marks));
        break;
      }
      case 'image':
      case 'imageReference':
        warn(ctx, n, `画像は取り込めません（${n.alt ? `代替テキスト「${snippet(n.alt, 30)}」` : '代替テキストなし'}）。画像はエディターの「画像」からアップロードして入れてください`);
        break;
      case 'html':
        if (/^<br\s*\/?>$/i.test(n.value.trim())) out.push({ type: 'hardBreak' });
        else warn(ctx, n, `HTMLタグは取り込めません（${snippet(n.value)}）`);
        break;
      default:
        warn(ctx, n as Nodes, `この書式（${(n as Nodes).type}）は取り込めません`);
        out.push(...textNodes(plainText(n as Nodes), marks));
    }
  }
  return trimBreaks(out);
}

/** 段落の先頭・末尾の改行を落とす */
function trimBreaks(nodes: MzNode[]): MzNode[] {
  let s = 0;
  let e = nodes.length;
  while (s < e && nodes[s].type === 'hardBreak') s++;
  while (e > s && nodes[e - 1].type === 'hardBreak') e--;
  return nodes.slice(s, e);
}

function paragraph(content: MzNode[]): MzNode {
  return content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' };
}

/** 引用・リストの項目・表のセルなど「段落とリストだけ」を置ける場所のための変換 */
function simpleBlocks(ctx: Ctx, nodes: RootContent[], where: string): MzNode[] {
  const out: MzNode[] = [];
  for (const n of nodes) {
    switch (n.type) {
      case 'paragraph': {
        const c = inline(ctx, n.children, []);
        if (c.length > 0) out.push(paragraph(c));
        break;
      }
      case 'list':
        out.push(list(ctx, n));
        break;
      case 'heading':
        warn(ctx, n, `${where}の中の見出しは、太字の段落として取り込みました`);
        out.push(paragraph(inline(ctx, n.children, [{ type: 'bold' }])));
        break;
      case 'blockquote':
        warn(ctx, n, `${where}の中の引用は、引用の外に出して取り込みました`);
        out.push(...simpleBlocks(ctx, n.children, where));
        break;
      case 'code':
        warn(ctx, n, `コードブロックは通常の文字として取り込みました`);
        out.push(paragraph(textNodes(n.value, [])));
        break;
      case 'definition':
        break;
      case 'html':
        warn(ctx, n, `HTMLは取り込めません（${snippet(n.value)}）`);
        break;
      default:
        warn(ctx, n, `${where}の中の「${n.type}」は取り込めません`);
    }
  }
  return out;
}

function list(ctx: Ctx, n: Extract<RootContent, { type: 'list' }>): MzNode {
  ctx.stats.lists += 1;
  const items: MzNode[] = n.children.map((li) => {
    if (li.checked === true || li.checked === false) warn(ctx, li, 'チェックボックスは通常の箇条書きとして取り込みました');
    let content = simpleBlocks(ctx, li.children, 'リスト');
    // リストの項目は段落から始める（エディターの決まり）
    if (content.length === 0 || content[0].type !== 'paragraph') content = [{ type: 'paragraph' }, ...content];
    return { type: 'listItem', content };
  });
  if (n.ordered) {
    const start = typeof n.start === 'number' && n.start > 1 ? Math.min(n.start, 9999) : 1;
    return { type: 'orderedList', attrs: { start }, content: items };
  }
  return { type: 'bulletList', content: items };
}

function table(ctx: Ctx, n: Extract<RootContent, { type: 'table' }>): MzNode | null {
  const cols = Math.max(0, ...n.children.map((r) => r.children.length));
  if (cols === 0 || n.children.length === 0) return null;
  if (cols > 20) {
    warn(ctx, n, '列が20を超える表は取り込めません');
    return null;
  }
  ctx.stats.tables += 1;
  const rows: MzNode[] = n.children.map((r, ri) => {
    const cells: MzNode[] = [];
    for (let ci = 0; ci < cols; ci++) {
      const cell = r.children[ci];
      const c = cell ? inline(ctx, cell.children, []) : [];
      cells.push({ type: ri === 0 ? 'tableHeader' : 'tableCell', attrs: { colspan: 1, rowspan: 1 }, content: [paragraph(c)] });
    }
    return { type: 'tableRow', content: cells };
  });
  return { type: 'table', content: rows };
}

function heading(ctx: Ctx, n: Extract<RootContent, { type: 'heading' }>): MzNode {
  let level = n.depth;
  if (level === 1) {
    warn(ctx, n, '2つ目以降の「# 見出し」は H2 として取り込みました（# は記事タイトルに使います）');
    level = 2;
  } else if (level > 4) {
    warn(ctx, n, `H${n.depth} は使えないため H4 として取り込みました`);
    level = 4;
  }
  ctx.stats.headings += 1;
  return { type: 'heading', attrs: { level, id: ctx.newId() }, content: inline(ctx, n.children, []) };
}

/**
 * Markdown を本文 JSON に変換する。
 * @returns ok=true なら doc（検証済み）・タイトル候補・警告。変換後の検証に通らなければ ok=false
 */
export function markdownToDoc(markdown: string, options: { newHeadingId?: () => string } = {}): MarkdownImportResult | MarkdownImportError {
  if (typeof markdown !== 'string' || !markdown.trim()) return { ok: false, errors: ['Markdown が空です'] };
  if (markdown.length > MARKDOWN_MAX_CHARS) {
    return { ok: false, errors: [`Markdown が長すぎます（${MARKDOWN_MAX_CHARS.toLocaleString()}文字まで）`] };
  }
  const tree = fromMarkdown(markdown.replace(/\r\n?/g, '\n'), {
    extensions: [gfmTable()],
    mdastExtensions: [gfmTableFromMarkdown()],
  });
  const ctx: Ctx = {
    warnings: [],
    definitions: new Map(),
    stats: { headings: 0, paragraphs: 0, lists: 0, tables: 0, links: 0 },
    newId: options.newHeadingId ?? newHeadingId,
  };
  const visitDefs = (n: Nodes) => {
    if (n.type === 'definition') ctx.definitions.set(n.identifier.toLowerCase(), n);
    if ('children' in n) (n as Parents).children.forEach((c) => visitDefs(c as Nodes));
  };
  visitDefs(tree);

  let title: string | null = null;
  const content: MzNode[] = [];
  tree.children.forEach((n, i) => {
    switch (n.type) {
      case 'heading':
        if (n.depth === 1 && title === null && content.length === 0 && i === firstContentIndex(tree.children)) {
          title = plainText(n).replace(/\s+/g, ' ').trim().slice(0, 120) || null;
          return;
        }
        content.push(heading(ctx, n));
        return;
      case 'paragraph': {
        const c = inline(ctx, n.children, []);
        if (c.length > 0) {
          ctx.stats.paragraphs += 1;
          content.push(paragraph(c));
        }
        return;
      }
      case 'thematicBreak':
        content.push({ type: 'horizontalRule' });
        return;
      case 'blockquote': {
        const c = simpleBlocks(ctx, n.children, '引用');
        if (c.length > 0) content.push({ type: 'blockquote', content: c });
        return;
      }
      case 'list':
        content.push(list(ctx, n));
        return;
      case 'table': {
        const t = table(ctx, n);
        if (t) content.push(t);
        return;
      }
      case 'code':
        warn(ctx, n, 'コードブロックは通常の文字として取り込みました');
        content.push(paragraph(textNodes(n.value, [])));
        return;
      case 'html':
        warn(ctx, n, `HTMLは取り込めません（${snippet(n.value)}）`);
        return;
      case 'definition':
        return; // リンクの参照先の定義（本文には出さない）
      default:
        warn(ctx, n, `この要素（${n.type}）は取り込めません`);
    }
  });

  if (content.length === 0) content.push({ type: 'paragraph' });
  if (ctx.warnings.length >= MAX_WARNINGS) ctx.warnings.push(`警告が多いため、${MAX_WARNINGS}件までを表示しています`);

  const v = validateArticleContent({ type: 'doc', content }, { newHeadingId: ctx.newId });
  if (!v.ok) return { ok: false, errors: v.errors.map((e) => `取り込んだ本文を保存できません: ${e}`) };
  return { ok: true, doc: v.doc, title, warnings: ctx.warnings, stats: ctx.stats };
}

function firstContentIndex(children: RootContent[]): number {
  return children.findIndex((c) => c.type !== 'definition' && c.type !== 'html');
}
