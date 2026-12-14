import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ArticleRenderer, { linkRel } from '@/components/magazine/ArticleRenderer';
import { validateArticleContent, type MzDoc } from '@/lib/magazine/content-schema';

const IMG = 'https://abc123xyz.public.blob.vercel-storage.com/magazine-dev/2026/12/uuid-1280.webp';

function render(raw: unknown): string {
  const r = validateArticleContent(raw, { newHeadingId: () => 'h-fixed1' });
  if (!r.ok) throw new Error(r.errors.join('\n'));
  return renderToStaticMarkup(<ArticleRenderer doc={r.doc} />);
}

describe('ArticleRenderer', () => {
  test('文字は HTML として解釈されない（エスケープされる）', () => {
    const html = render({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '<img src=x onerror=alert(1)><script>alert(1)</script>' }] }] });
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;script&gt;');
  });

  test('見出し・装飾・リンクの rel', () => {
    const html = render({
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '見出し' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: '内部', marks: [{ type: 'link', attrs: { href: '/support-ads' } }] },
            { type: 'text', text: '外部', marks: [{ type: 'link', attrs: { href: 'https://example.com', target: '_blank' } }] },
            { type: 'text', text: '赤', marks: [{ type: 'textStyle', attrs: { color: '#dc2626' } }, { type: 'highlight', attrs: { color: '#fef08a' } }, { type: 'bold' }] },
          ],
        },
      ],
    });
    expect(html).toContain('<h2 id="h-fixed1" class="mz-h2">見出し</h2>');
    expect(html).toContain('<a href="/support-ads">内部</a>');
    expect(html).toContain('<a href="https://example.com" rel="noopener noreferrer" target="_blank">外部</a>');
    expect(html).toContain('class="mz-c-red"');
    expect(html).toContain('class="mz-mk mz-mk-yellow"');
    expect(html).not.toContain('style=');
  });

  test('画像・表・ボックス・吹き出し', () => {
    const html = render({
      type: 'doc',
      content: [
        { type: 'mzImage', attrs: { src: IMG, width: 1280, height: 720, alt: '駅広告', caption: '出典: 公式', variants: [{ w: 640, url: IMG }, { w: 1280, url: IMG }] } },
        { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: '項目' }] }] }] }] },
        { type: 'mzBox', attrs: { variant: 'caution' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: '注意文' }] }] },
        { type: 'mzBalloon', attrs: { preset: 'fan', name: 'ファン', position: 'right' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'セリフ' }] }] },
      ],
    });
    expect(html).toContain('alt="駅広告"');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('640w');
    expect(html).toContain('<figcaption>出典: 公式</figcaption>');
    expect(html).toContain('class="mz-table-wrap"');
    expect(html).toContain('<th scope="col">');
    expect(html).toContain('mz-box mz-box--caution');
    expect(html).toContain('>注意</p>');
    expect(html).toContain('mz-balloon mz-balloon--right');
    expect(html).toContain('ファン');
  });

  test('検証を通っていない doc が渡っても、危険な URL は描画しない', () => {
    const unsafe = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] }] },
        { type: 'mzImage', attrs: { src: 'https://evil.com/x.png', alt: '' } },
        { type: 'script', content: [] },
      ],
    } as MzDoc;
    const html = renderToStaticMarkup(<ArticleRenderer doc={unsafe} />);
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('evil.com');
    expect(html).not.toContain('script');
  });

  test('linkRel', () => {
    expect(linkRel('/x')).toBeUndefined();
    expect(linkRel('https://h.accesstrade.net/sp/cc?rk=1')).toBe('sponsored nofollow noopener noreferrer');
    expect(linkRel('https://hb.afl.rakuten.co.jp/x')).toBe('sponsored nofollow noopener noreferrer');
    expect(linkRel('https://www.rakuten.co.jp/')).toBe('noopener noreferrer');
  });
});

// ── 広告ブロック（Phase 1C）────────────────────────────────────────────────────
import { ACCESSTRADE_OSHI_AD_BANNER_HTML, ACCESSTRADE_OSHI_AD_TEXT_LINK_HTML } from '@/components/affiliate/oshi-ad-link';
import { afterEach, vi } from 'vitest';

describe('ArticleRenderer の広告ブロック', () => {
  afterEach(() => vi.unstubAllEnvs());
  const doc = (format: string, label: string | null = null) => ({
    type: 'doc',
    content: [
      { type: 'mzAffiliate', attrs: { service: 'oshi_ad', format, label } },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '見出し' }] },
      { type: 'paragraph', content: [{ type: 'text', text: '本文' }] },
      { type: 'mzAffiliate', attrs: { service: 'oshi_ad', format: 'banner' } },
    ],
  });
  const renderWith = (raw: unknown, props: { preview?: boolean } = {}) => {
    const r = validateArticleContent(raw, { newHeadingId: () => 'h-fixed1' });
    if (!r.ok) throw new Error(r.errors.join('\n'));
    return renderToStaticMarkup(<ArticleRenderer doc={r.doc} articleSlug="test-a" {...props} />);
  };

  test('本番・フラグ有効：承認済みのリンクコードを改変せずに埋め込み、PR 表記を付ける', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_OSHI_AD_ENABLED', 'true');
    const html = renderWith(doc('card', '推しアドで渋谷の枠を探す'));
    expect(html.split(ACCESSTRADE_OSHI_AD_BANNER_HTML).length - 1).toBe(2); // カード＋末尾のバナー
    expect(html).toContain('class="mz-aff__pr');
    expect(html).toContain('aria-label="広告（PR）：推しアド"');
    expect(html).not.toContain('推しアドで渋谷の枠を探す'); // 記事ごとの文言は広告の近くに出さない（規約の確認が取れるまで）
    expect(html).toContain('料金・空き状況・申込条件は、公式サイトで必ず確認してください。');
    expect(html).not.toMatch(/accesstrade\.net[^"]*(&amp;|&|\?)(utm_|article|slug)/); // 独自パラメータを足していない
  });

  test('管理画面のプレビュー：ダミー表示で、広告サーバーの URL を一切含まない', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_OSHI_AD_ENABLED', 'true');
    const html = renderWith(doc('button', '今すぐ見る'), { preview: true });
    expect(html).not.toContain('accesstrade');
    expect(html).toContain('確認用のダミー表示');
    expect(html).toContain('#推しアド'); // テキストリンクのダミーは広告素材の文言のまま
    expect(html).not.toContain('今すぐ見る');
  });

  test('本番・フラグ有効：テキストリンクは取得した SSL リンクコードをそのまま埋め込む（文言・表示計測の img を含む・装飾なし）', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_OSHI_AD_ENABLED', 'true');
    const html = renderWith(doc('button', '今すぐ見る'));
    expect(html).toContain(ACCESSTRADE_OSHI_AD_TEXT_LINK_HTML);
    expect(html.split('0100q70q00ovvr').length - 1).toBe(2); // cc と rr の2か所だけ（そのほかに足していない）
    expect(html).not.toContain('今すぐ見る');
    expect(html).toContain('class="mz-aff mz-aff--button"');
    expect(html).toMatch(/class="mz-aff__pr mz-aff__pr--corner">PR</);
    expect(html.split(ACCESSTRADE_OSHI_AD_BANNER_HTML).length - 1).toBe(1); // 末尾のバナーは従来どおり
  });

  test('Vercel の Preview：テキストリンクもダミー（広告サーバーに接続しない）', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.stubEnv('NEXT_PUBLIC_OSHI_AD_ENABLED', 'true');
    const html = renderWith(doc('button'));
    expect(html).not.toContain('accesstrade');
    expect(html).toContain('mz-aff__textlink--mock');
  });

  test('本番でフラグが無効なら広告ブロックは何も出さない（本文はそのまま）', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_OSHI_AD_ENABLED', '');
    const html = renderWith(doc('card'));
    expect(html).not.toContain('mz-aff');
    expect(html).not.toContain('accesstrade');
    expect(html).toContain('本文');
  });

  test('開発環境（next dev）はダミー表示', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_OSHI_AD_ENABLED', 'true');
    const html = renderWith(doc('banner'));
    expect(html).not.toContain('accesstrade');
    expect(html).toContain('mz-aff__creative--mock');
  });
});
