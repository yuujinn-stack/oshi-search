// 推しサーチ MAGAZINE：スマホの UI 改善（Task 231）— 表の列数による表示・目次・コンパクトカード・リンクボタン
import { afterEach, describe, expect, test, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ArticleRenderer, { WIDE_TABLE_COLUMNS, tableColumnCount } from '@/components/magazine/ArticleRenderer';
import Toc, { tocItems } from '@/components/magazine/public/Toc';
import { isInternalHref, validateArticleContent } from '@/lib/magazine/content-schema';
import { GA_AD_FORMAT, MAGAZINE_AFFILIATES, compactCtaButton, getAffiliateService } from '@/lib/magazine/affiliates';
import { ACCESSTRADE_OSHI_AD_BANNER_HTML, ACCESSTRADE_OSHI_AD_TEXT_LINK_HTML } from '@/components/affiliate/oshi-ad-link';

function render(raw: unknown, props: { preview?: boolean } = {}): string {
  const r = validateArticleContent(raw, { newHeadingId: () => 'h-fixed1' });
  if (!r.ok) throw new Error(r.errors.join('\n'));
  return renderToStaticMarkup(<ArticleRenderer doc={r.doc} articleSlug="test-a" {...props} />);
}

const cell = (type: 'tableHeader' | 'tableCell', text: string) => ({ type, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
const table = (cols: number) => ({
  type: 'table',
  content: [
    { type: 'tableRow', content: Array.from({ length: cols }, (_, i) => cell('tableHeader', `見出し${i + 1}`)) },
    { type: 'tableRow', content: Array.from({ length: cols }, (_, i) => cell('tableCell', `内容${i + 1}`)) },
  ],
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('表：3列までは画面幅に収め、4列以上だけ横スクロール', () => {
  test('列数（colspan を含む）', () => {
    expect(tableColumnCount(table(2))).toBe(2);
    const spanned = { type: 'table', content: [{ type: 'tableRow', content: [{ ...cell('tableHeader', 'a'), attrs: { colspan: 3 } }, cell('tableHeader', 'b')] }] };
    expect(tableColumnCount(spanned)).toBe(4);
    expect(WIDE_TABLE_COLUMNS).toBe(4);
  });

  test.each([2, 3])('%i列：横スクロールの案内・スクロール領域の属性を出さない', (cols) => {
    const html = render({ type: 'doc', content: [table(cols)] });
    expect(html).toContain('class="mz-table-block"');
    expect(html).not.toContain('mz-table-block--wide');
    expect(html).not.toContain('表は横にスクロールできます');
    expect(html).not.toContain('role="region"');
  });

  test('4列：横スクロールの案内とキーボードで操作できるスクロール領域', () => {
    const html = render({ type: 'doc', content: [table(4)] });
    expect(html).toContain('mz-table-block--wide');
    expect(html).toContain('表は横にスクロールできます');
    expect(html).toContain('role="region"');
    expect(html).toContain('tabindex="0"');
  });
});

describe('目次：H2 だけ・番号は 01, 02', () => {
  const entries = [
    { id: 'h-aaaa', level: 2 as const, text: '一つ目' },
    { id: 'h-bbbb', level: 3 as const, text: '小見出し' },
    { id: 'h-cccc', level: 2 as const, text: '二つ目' },
    { id: 'h-dddd', level: 4 as const, text: '細目' },
  ];
  test('H3・H4 は出さない', () => {
    expect(tocItems(entries).map((e) => e.id)).toEqual(['h-aaaa', 'h-cccc']);
  });
  test('番号は自前の 01, 02 だけ・リンク先は見出しの ID・初期状態は CSS 任せ（auto）', () => {
    const html = renderToStaticMarkup(<Toc entries={entries} />);
    expect(html).toContain('data-open="auto"');
    expect(html).toContain('href="#h-aaaa"');
    expect(html).toContain('<span class="mz-toc__num">01</span>');
    expect(html).toContain('<span class="mz-toc__num">02</span>');
    expect(html).not.toContain('小見出し');
    expect(html).not.toContain('<details');
    expect(html).toContain('aria-controls=');
  });
  test('H2 が1つ以下なら目次を出さない', () => {
    expect(renderToStaticMarkup(<Toc entries={[entries[0], entries[1]]} />)).toBe('');
  });
});

describe('リンクボタン（mzButton）', () => {
  const btn = (attrs: Record<string, unknown>) => ({ type: 'doc', content: [{ type: 'mzButton', attrs }] });

  test('サイト内リンク：rel・target なし', () => {
    const html = render(btn({ label: '応援広告の始め方を見る', href: '/support-ads', variant: 'orange' }));
    expect(html).toContain('<a href="/support-ads" class="mz-btn mz-btn--orange"><span>応援広告の始め方を見る</span></a>');
    expect(html).toContain('data-mz-area="link_button"');
    expect(isInternalHref('https://oshi-search.jp/support-ads')).toBe(true);
  });

  test('外部リンク・新しいタブ：noopener noreferrer・target=_blank・新しいタブの案内', () => {
    const html = render(btn({ label: '公式サイト', href: 'https://example.com/a', variant: 'outline', newTab: true }));
    expect(html).toContain('href="https://example.com/a" class="mz-btn mz-btn--outline" rel="noopener noreferrer" target="_blank"');
    expect(html).toContain('（新しいタブで開きます）');
  });

  test('広告・PR のリンク：rel に sponsored nofollow・PR 表記', () => {
    const html = render(btn({ label: '詳しく見る', href: 'https://example.com/pr', variant: 'ink', sponsored: true }));
    expect(html).toContain('rel="sponsored nofollow noopener noreferrer"');
    expect(html).toContain('<span class="mz-btn__pr">PR</span>');
  });

  test('表示形式が不正なら orange・余計な属性は保存しない', () => {
    const r = validateArticleContent(btn({ label: 'x', href: '/a', variant: 'red', onclick: 'alert(1)' }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.doc.content[0].attrs).toEqual({ label: 'x', href: '/a', variant: 'orange', newTab: false, sponsored: false });
  });

  test.each([
    [{ label: '', href: '/a' }, 'ボタンの文言'],
    [{ label: 'a'.repeat(41), href: '/a' }, '40文字以内'],
    [{ label: 'x', href: 'javascript:alert(1)' }, 'リンク先が使えません'],
    [{ label: 'x', href: '' }, 'リンク先が使えません'],
    [{ label: 'x', href: 'https://h.accesstrade.net/sp/cc?rk=0100q70q00ovvr' }, '広告（ASP）のリンクはボタンに使えません'],
    [{ label: 'x', href: 'https://px.a8.net/svt/ejp?a8mat=1' }, '広告（ASP）のリンクはボタンに使えません'],
  ])('保存できない：%o', (attrs, msg) => {
    const r = validateArticleContent(btn(attrs));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join('\n')).toContain(msg);
  });

  test('本文の最上位にだけ置ける（ボックスの中は不可）', () => {
    const r = validateArticleContent({ type: 'doc', content: [{ type: 'mzBox', attrs: { variant: 'point' }, content: [{ type: 'mzButton', attrs: { label: 'x', href: '/a' } }] }] });
    expect(r.ok).toBe(false);
  });
});

describe('コンパクトカード（format compact）', () => {
  const doc = (label: string | null) => ({
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: '導入' }] },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '見出し' }] },
      { type: 'paragraph', content: [{ type: 'text', text: '本文' }] },
      { type: 'mzAffiliate', attrs: { service: 'oshi_ad', format: 'compact', label } },
      { type: 'paragraph', content: [{ type: 'text', text: '続き' }] },
    ],
  });
  const live = () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_OSHI_AD_ENABLED', 'true');
  };

  test('GA4 の ad_format は compact', () => {
    expect(GA_AD_FORMAT.compact).toBe('compact');
  });

  test('許可前（推しアドは ctaButtonAllowed=false・bannerThumbAllowed=false）：画像なし・ボタンにせず、承認済みのテキストリンクのコードをそのまま', () => {
    live();
    expect(getAffiliateService('oshi_ad')?.ctaButtonAllowed).toBe(false);
    expect(getAffiliateService('oshi_ad')?.bannerThumbAllowed).toBe(false);
    const html = render(doc('推しアドで枠を探す'));
    expect(html).toContain('mz-aff--compact');
    expect(html).not.toContain('mz-aff__thumb'); // バナーの縮小表示は許可が確認できるまで出さない
    expect(html).not.toContain('rk=0100q6rn00ovvr'); // バナーのコード自体を出さない
    expect(html).toContain(ACCESSTRADE_OSHI_AD_TEXT_LINK_HTML);
    expect(html).not.toContain('mz-aff__btn');
    expect(html).not.toContain('推しアドで枠を探す'); // 文言の変更は許可が確認できるまで出さない
    expect(html).toContain('<span class="mz-aff__pr">PR</span>');
  });

  test('許可後（ctaButtonAllowed=true）：文言を変えたオレンジのボタン。リンク先・表示計測はテキストリンクのもの（URL に何も足さない）', () => {
    live();
    const svc = MAGAZINE_AFFILIATES[0] as { ctaButtonAllowed: boolean };
    svc.ctaButtonAllowed = true;
    try {
      const cta = compactCtaButton(getAffiliateService('oshi_ad')!);
      expect(cta).toEqual({ href: 'https://h.accesstrade.net/sp/cc?rk=0100q70q00ovvr', impressionSrc: 'https://h.accesstrade.net/sp/rr?rk=0100q70q00ovvr' });
      const html = render(doc('推しアドで枠を探す'));
      expect(html).toContain('<a href="https://h.accesstrade.net/sp/cc?rk=0100q70q00ovvr" rel="sponsored nofollow" referrerPolicy="no-referrer-when-downgrade" class="mz-aff__btn">推しアドで枠を探す');
      expect(html).toContain('src="https://h.accesstrade.net/sp/rr?rk=0100q70q00ovvr"');
      expect(html).not.toContain('mz-aff__thumb'); // ボタンの許可と画像の許可は別
      // 空の文言はサービスの既定の文言
      expect(render(doc(null))).toContain('推しアドで掲載枠を探す');
    } finally {
      svc.ctaButtonAllowed = false;
    }
  });

  test('縮小表示の許可後（bannerThumbAllowed=true）：承認済みのバナーのコードをそのまま小さな画像として表示', () => {
    live();
    const svc = MAGAZINE_AFFILIATES[0] as { bannerThumbAllowed: boolean };
    svc.bannerThumbAllowed = true;
    try {
      const html = render(doc(null));
      expect(html).toContain('mz-aff__thumb');
      expect(html).toContain(ACCESSTRADE_OSHI_AD_BANNER_HTML);
      expect(html).toContain(ACCESSTRADE_OSHI_AD_TEXT_LINK_HTML);
    } finally {
      svc.bannerThumbAllowed = false;
    }
  });

  test('管理画面のプレビュー：ダミー表示で、広告サーバーの URL を一切含まない', () => {
    live();
    const html = render(doc('推しアドで枠を探す'), { preview: true });
    expect(html).toContain('mz-aff--compact');
    expect(html).not.toContain('accesstrade');
    expect(html).toContain('#推しアド');
    expect(html).not.toContain('mz-aff__thumb'); // Preview でも本番と同じく、許可前は画像なし
  });
});

describe('エディターのスキーマとサーバー側の検証が一致する（リンクボタン・コンパクトカード）', () => {
  test('エディターで作れる形がそのまま保存できる', async () => {
    const { getSchema } = await import('@tiptap/core');
    const { Node: PmNode } = await import('@tiptap/pm/model');
    const { magazineEditorExtensions } = await import('@/components/admin/magazine-editor/extensions');
    const schema = getSchema(magazineEditorExtensions());
    expect(schema.nodes.mzButton).toBeDefined();
    const json = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: '本文' }] },
        { type: 'mzButton', attrs: { label: '応援広告の始め方を見る', href: '/support-ads', variant: 'ink', newTab: true, sponsored: false } },
        { type: 'mzAffiliate', attrs: { service: 'oshi_ad', format: 'compact', label: '推しアドで探す' } },
      ],
    };
    const node = PmNode.fromJSON(schema, json);
    node.check();
    const r = validateArticleContent(node.toJSON());
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.doc.content[1].attrs).toEqual({ label: '応援広告の始め方を見る', href: '/support-ads', variant: 'ink', newTab: true, sponsored: false });
      expect(r.doc.content[2].attrs).toEqual({ service: 'oshi_ad', format: 'compact', label: '推しアドで探す' });
    }
    // 挿入した直後（文言・URL が空）は保存できず、理由を表示する
    const blank = PmNode.fromJSON(schema, { type: 'doc', content: [{ type: 'mzButton' }] });
    const rb = validateArticleContent(blank.toJSON());
    expect(rb.ok).toBe(false);
  });
});
