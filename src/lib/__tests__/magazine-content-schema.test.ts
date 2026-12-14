import { describe, expect, test } from 'vitest';
import {
  CONTENT_LIMITS,
  extractHeadings,
  extractPlainText,
  isAllowedImageUrl,
  isAllowedLinkHref,
  validateArticleContent,
  type MzDoc,
} from '@/lib/magazine/content-schema';

const IMG = 'https://abc123xyz.public.blob.vercel-storage.com/magazine-dev/2026/12/uuid-1280.webp';
const p = (text: string, marks?: unknown[]) => ({ type: 'paragraph', content: [{ type: 'text', text, ...(marks ? { marks } : {}) }] });
const doc = (...content: unknown[]) => ({ type: 'doc', content });
let seq = 0;
const ids = () => `h-test${String(++seq).padStart(4, '0')}`;

describe('URL の許可判定', () => {
  test('リンク: http/https・サイト内パス・アンカーだけ', () => {
    for (const ok of ['https://example.com/a?b=1', 'http://example.com', '/person/%E5%90%8D', '/magazine/x#h-abcd', '#h-abcd1234']) {
      expect(isAllowedLinkHref(ok)).toBe(true);
    }
    for (const ng of [
      'javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'data:text/html,<script>', 'vbscript:x',
      '//evil.example.com', '/\\evil.example.com', 'https://user:pass@example.com', 'mailto:a@b.c', '', 'java\nscript:alert(1)',
      'https://exa mple.com', 'x'.repeat(CONTENT_LIMITS.maxUrlLength + 1),
    ]) {
      expect(isAllowedLinkHref(ng), ng).toBe(false);
    }
  });

  test('画像: マガジン用の Blob の public URL だけ', () => {
    expect(isAllowedImageUrl(IMG)).toBe(true);
    expect(isAllowedImageUrl(IMG.replace('magazine-dev', 'magazine'))).toBe(true);
    for (const ng of [
      'https://abc.public.blob.vercel-storage.com/ig-posts/a.webp', // 別用途のフォルダ
      'http://abc.public.blob.vercel-storage.com/magazine/a.webp',
      'https://evil.com/magazine/a.webp',
      'https://abc.public.blob.vercel-storage.com.evil.com/magazine/a.webp',
      `${IMG}?x=1`,
      'data:image/png;base64,AAAA',
      'javascript:alert(1)',
    ]) {
      expect(isAllowedImageUrl(ng), ng).toBe(false);
    }
  });
});

describe('validateArticleContent', () => {
  test('通常の記事を受け付け、見出しに id を付ける', () => {
    const r = validateArticleContent(
      doc(
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '見出し' }] },
        p('本文', [{ type: 'bold' }, { type: 'link', attrs: { href: '/support-ads', target: '_blank', rel: 'x', class: 'y' } }]),
        { type: 'bulletList', content: [{ type: 'listItem', content: [p('a')] }] },
        { type: 'mzBox', attrs: { variant: 'caution', title: '注意' }, content: [p('気をつけて')] },
        { type: 'mzBalloon', attrs: { preset: 'fan', position: 'right' }, content: [p('こんにちは')] },
        { type: 'mzImage', attrs: { src: IMG, width: 1280, height: 720, alt: '説明', variants: [{ w: 640, url: IMG }, { w: 1280, url: IMG }] } },
        {
          type: 'table',
          content: [
            { type: 'tableRow', content: [{ type: 'tableHeader', attrs: { colspan: 1, rowspan: 1, colwidth: null }, content: [p('項目')] }] },
            { type: 'tableRow', content: [{ type: 'tableCell', content: [p('値')] }] },
          ],
        },
      ),
      { newHeadingId: ids },
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const h = r.doc.content[0];
    expect(h.attrs?.id).toMatch(/^h-/);
    // link の rel・class は捨て、href と target だけ残す
    const link = r.doc.content[1].content![0].marks!.find((m) => m.type === 'link');
    expect(link?.attrs).toEqual({ href: '/support-ads', target: '_blank' });
    expect(extractHeadings(r.doc)).toEqual([{ id: h.attrs?.id, level: 2, text: '見出し' }]);
    expect(extractPlainText(r.doc)).toContain('気をつけて');
  });

  test('既存の見出し id は保ち、重複した id は付け直す', () => {
    const hd = (id: string) => ({ type: 'heading', attrs: { level: 3, id }, content: [{ type: 'text', text: 't' }] });
    const r = validateArticleContent(doc(hd('h-keep1'), hd('h-keep1'), hd('<script>')), { newHeadingId: ids });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const got = r.doc.content.map((n) => n.attrs?.id);
    expect(got[0]).toBe('h-keep1');
    expect(new Set(got).size).toBe(3);
    expect(got.every((x) => /^h-[a-z0-9]{4,16}$/.test(String(x)))).toBe(true);
  });

  test('スクリプト・HTML 由来の不正なノードやマークはエラー', () => {
    const cases: unknown[] = [
      doc({ type: 'script', content: [{ type: 'text', text: 'alert(1)' }] }),
      doc({ type: 'iframe', attrs: { src: 'https://evil.com' } }),
      doc({ type: 'codeBlock', content: [{ type: 'text', text: 'x' }] }),
      doc({ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'H1' }] }),
      doc(p('x', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }])),
      doc(p('x', [{ type: 'link', attrs: { href: 'data:text/html;base64,PHNjcmlwdD4=' } }])),
      doc(p('x', [{ type: 'onclick' }])),
      doc({ type: 'mzImage', attrs: { src: 'https://evil.com/x.png', width: 1, height: 1, alt: 'a' } }),
      doc({ type: 'mzImage', attrs: { src: IMG, width: 1, height: 1, variants: [{ w: 10, url: 'javascript:alert(1)' }] } }),
      doc({ type: 'mzBox', attrs: { variant: '"><script>' }, content: [p('x')] }),
      doc({ type: 'mzBox', attrs: { variant: 'point' }, content: [{ type: 'heading', attrs: { level: 2 }, content: [] }] }),
      doc({ type: 'paragraph', content: [{ type: 'paragraph' }] }),
      doc({ type: 'paragraph', content: [{ type: 'text', text: '' }] }),
      doc({ type: 'horizontalRule', content: [p('x')] }),
      doc({ type: '__proto__' }),
      doc({ type: 'constructor' }),
      doc(p('x', [{ type: 'toString' }])),
      { type: 'paragraph' },
      'string',
      null,
      [],
    ];
    for (const c of cases) {
      const r = validateArticleContent(c, { newHeadingId: ids });
      expect(r.ok, JSON.stringify(c).slice(0, 120)).toBe(false);
    }
  });

  test('パレット外の文字色・マーカーは装飾だけ外す（任意の CSS を入れない）', () => {
    const r = validateArticleContent(
      doc(p('x', [{ type: 'textStyle', attrs: { color: 'red; background:url(javascript:alert(1))' } }, { type: 'highlight', attrs: { color: '#123456' } }, { type: 'bold' }])),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.doc.content[0].content![0].marks).toEqual([{ type: 'bold' }]);
  });

  test('知らない属性は捨てる', () => {
    const r = validateArticleContent(doc({ type: 'paragraph', attrs: { style: 'x', onclick: 'y' }, content: [{ type: 'text', text: 'a' }] }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.doc.content[0].attrs).toBeUndefined();
  });

  test('入れ子の深さ・サイズ・ノード数の上限', () => {
    let deep: unknown = p('x');
    for (let i = 0; i < CONTENT_LIMITS.maxDepth + 2; i++) deep = { type: 'blockquote', content: [{ type: 'bulletList', content: [{ type: 'listItem', content: [p('a'), deep] }] }] };
    expect(validateArticleContent(doc(deep)).ok).toBe(false);

    expect(validateArticleContent(doc(p('x'.repeat(CONTENT_LIMITS.maxBytes)))).ok).toBe(false);

    const many = Array.from({ length: CONTENT_LIMITS.maxNodes }, () => p('a'));
    const r = validateArticleContent(doc(...many));
    expect(r.ok).toBe(false);
  });

  test('循環参照でも落ちない', () => {
    const a: Record<string, unknown> = { type: 'doc', content: [] };
    (a.content as unknown[]).push(a);
    expect(validateArticleContent(a).ok).toBe(false);
  });

  test('検証済みの結果は再検証しても同じ（保存のたびに変わらない）', () => {
    const r1 = validateArticleContent(doc({ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'A' }] }, p('b')));
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    const r2 = validateArticleContent(JSON.parse(JSON.stringify(r1.doc)));
    expect(r2.ok && r2.doc).toEqual(r1.doc as MzDoc);
  });
});
