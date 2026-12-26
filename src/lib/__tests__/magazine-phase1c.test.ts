import { afterEach, describe, expect, test, vi } from 'vitest';
import { ACCESSTRADE_OSHI_AD_BANNER_HTML } from '@/components/affiliate/oshi-ad-link';
import {
  MAGAZINE_AFFILIATES,
  affiliateDisplayMode,
  affiliatePlacements,
  getAffiliateService,
  hasAffiliateBlocks,
  isAffiliateUrl,
  parseAccessTradeTextLink,
  GA_AD_FORMAT,
} from '@/lib/magazine/affiliates';
import { normalizeCssColor, paletteMarkerColor, paletteTextColor, validateArticleContent } from '@/lib/magazine/content-schema';
import { classifyMagazineLink } from '@/lib/magazine/link-tracking';
import { listPagePath, paginate } from '@/lib/magazine/public-core';
import { parseArticleUpdate } from '@/lib/magazine/article-input';

afterEach(() => vi.unstubAllEnvs());

describe('広告の一覧（affiliates.ts）', () => {
  test('推しアドは既存の承認済みリンクコードをそのまま使う（改変しない）', () => {
    const s = getAffiliateService('oshi_ad')!;
    expect(s.bannerHtml).toBe(ACCESSTRADE_OSHI_AD_BANNER_HTML);
    expect(s.bannerHtml).toContain('https://h.accesstrade.net/sp/cc?rk=0100q6rn00ovvr');
    expect(s.gaAffiliateName).toBe('oshi_ad'); // 既存の人物ページ・/support-ads と同じ値
    // カードの文言に料金・数値の条件を書いていない（変わりやすい情報は公式サイトで確認してもらう）
    const text = [s.tagline, s.description, ...s.points, s.defaultButtonLabel].join('');
    expect(text).not.toMatch(/[0-9０-９]+\s*円|無料|最安|割引/);
  });

  test('キーは一意', () => {
    expect(new Set(MAGAZINE_AFFILIATES.map((a) => a.key)).size).toBe(MAGAZINE_AFFILIATES.length);
  });

  test('ASP の URL の判定', () => {
    expect(isAffiliateUrl('https://h.accesstrade.net/sp/cc?rk=1')).toBe(true);
    expect(isAffiliateUrl('https://px.a8.net/svt/ejp?a8mat=1')).toBe(true);
    expect(isAffiliateUrl('https://hb.afl.rakuten.co.jp/x')).toBe(true);
    expect(isAffiliateUrl('https://example.com/accesstrade.net')).toBe(false);
    expect(isAffiliateUrl('/support-ads')).toBe(false);
  });

  test('推しアドのテキストリンク：取得した SSL リンクコードを1文字も変えずに登録している', () => {
    const s = getAffiliateService('oshi_ad')!;
    expect(s.textLinkHtml).toBe(
      '<a href="https://h.accesstrade.net/sp/cc?rk=0100q70q00ovvr" rel="nofollow" referrerpolicy="no-referrer-when-downgrade">#推しアド<img src="https://h.accesstrade.net/sp/rr?rk=0100q70q00ovvr" width="1" height="1" border="0" alt=""></a>',
    );
    expect(s.textLinkCustomLabelAllowed).toBe(false); // 規約の確認が取れるまで文言は変えない
    expect(parseAccessTradeTextLink(s.textLinkHtml)).toEqual({
      href: 'https://h.accesstrade.net/sp/cc?rk=0100q70q00ovvr',
      impressionSrc: 'https://h.accesstrade.net/sp/rr?rk=0100q70q00ovvr',
      text: '#推しアド',
      rk: '0100q70q00ovvr',
    });
    // バナーとは別の素材（rk が違う）
    expect(s.bannerHtml).not.toContain('0100q70q00ovvr');
  });

  test('テキストリンクのコードの確認：img が a の外の形も読める・rk の食い違いや不審なコードは null', () => {
    const outside = '<a href="https://h.accesstrade.net/sp/cc?rk=0100abcd00xyz" rel="nofollow">推しアド</a><img src="https://h.accesstrade.net/sp/rr?rk=0100abcd00xyz" width="1" height="1" alt="" />';
    expect(parseAccessTradeTextLink(outside)?.text).toBe('推しアド');
    expect(parseAccessTradeTextLink('<a href="https://h.accesstrade.net/sp/cc?rk=aaa">x</a><img src="https://h.accesstrade.net/sp/rr?rk=bbb">')).toBeNull();
    expect(parseAccessTradeTextLink('<a href="https://h.accesstrade.net/sp/cc?rk=aaa" onclick="x()">x<img src="https://h.accesstrade.net/sp/rr?rk=aaa"></a>')).toBeNull();
    expect(parseAccessTradeTextLink('<a href="https://h.accesstrade.net/sp/cc?rk=aaa">x</a>')).toBeNull(); // 表示計測が無い
    expect(parseAccessTradeTextLink(null)).toBeNull();
    expect(parseAccessTradeTextLink('<a href="https://evil.example/cc?rk=1">x</a>')).toBeNull();
  });

  test('GA4 の ad_format：card / text / banner / compact', () => {
    expect(GA_AD_FORMAT).toEqual({ card: 'card', button: 'text', banner: 'banner', compact: 'compact' });
  });

  test('掲載位置：最初の H2 より前は記事冒頭、後ろに本文が無ければ記事末尾、それ以外は本文中', () => {
    const p = (type: string, extra: Record<string, unknown> = {}) => ({ type, ...extra });
    const content = [
      p('mzAffiliate'),
      p('paragraph', { content: [{ type: 'text', text: '導入' }] }),
      p('heading', { attrs: { level: 2 } }),
      p('paragraph', { content: [{ type: 'text', text: '本文' }] }),
      p('mzAffiliate'),
      p('paragraph', { content: [{ type: 'text', text: 'まとめ' }] }),
      p('horizontalRule'),
      p('mzAffiliate'),
      p('paragraph'),
    ];
    const m = affiliatePlacements(content);
    expect([...m.entries()]).toEqual([
      [0, 'magazine_article_top'],
      [4, 'magazine_article_body'],
      [7, 'magazine_article_bottom'],
    ]);
  });

  test('H2 が無い記事：最初の文章より前だけが冒頭', () => {
    const content = [
      { type: 'paragraph', content: [{ type: 'text', text: 'a' }] },
      { type: 'mzAffiliate', attrs: { service: 'oshi_ad' } },
      { type: 'paragraph', content: [{ type: 'text', text: 'b' }] },
    ];
    expect(affiliatePlacements(content).get(1)).toBe('magazine_article_body');
    expect(affiliatePlacements([{ type: 'mzAffiliate' }]).get(0)).toBe('magazine_article_top');
    expect(hasAffiliateBlocks(content)).toBe(true);
    expect(hasAffiliateBlocks([{ type: 'mzAffiliate', attrs: { service: 'unknown' } }])).toBe(false);
  });

  test('表示方法：プレビューは常にダミー、本番はフラグ次第、開発はダミー、それ以外は非表示', () => {
    const on = { isEnabled: () => true };
    const off = { isEnabled: () => false };
    expect(affiliateDisplayMode(on, { preview: true, nodeEnv: 'production' })).toBe('mock');
    expect(affiliateDisplayMode(on, { nodeEnv: 'production' })).toBe('live');
    expect(affiliateDisplayMode(off, { nodeEnv: 'production' })).toBeNull();
    expect(affiliateDisplayMode(on, { nodeEnv: 'development' })).toBe('mock');
    expect(affiliateDisplayMode(on, { nodeEnv: 'test' })).toBeNull();
    // Vercel の Preview はフラグに関係なくダミー（本物の広告コード・計測を出さない）
    expect(affiliateDisplayMode(on, { nodeEnv: 'production', vercelEnv: 'preview' })).toBe('mock');
    expect(affiliateDisplayMode(off, { nodeEnv: 'production', vercelEnv: 'preview' })).toBe('mock');
    expect(affiliateDisplayMode(on, { nodeEnv: 'production', vercelEnv: 'production' })).toBe('live');
  });
});

describe('本文の検証：広告ブロック・広告リンク', () => {
  const doc = (content: unknown[]) => ({ type: 'doc', content });

  test('登録済みの広告・形式だけ保存でき、知らない属性（リンクコードなど）は捨てる', () => {
    const r = validateArticleContent(doc([{ type: 'mzAffiliate', attrs: { service: 'oshi_ad', format: 'button', label: ' 枠を探す ', html: '<script>' } }]));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.doc.content[0]).toEqual({ type: 'mzAffiliate', attrs: { service: 'oshi_ad', format: 'button', label: '枠を探す' } });
  });

  test('知らない広告・形式・長すぎる文言はエラー', () => {
    // 推し活サービスのアフィリエイト管理（DB）のサービスキーの形（英小文字・数字・_）は、未登録でも保存できる（表示は DB で承認・有効なときだけ。
    // magazine-external-ads.test.tsx）。それ以外の形はエラー
    for (const service of ['Evil', 'evil<script>', 'x', 'javascript:alert(1)', '']) {
      expect(validateArticleContent(doc([{ type: 'mzAffiliate', attrs: { service, format: 'card' } }])).ok).toBe(false);
    }
    expect(validateArticleContent(doc([{ type: 'mzAffiliate', attrs: { service: 'oshi_ad', format: 'popup' } }])).ok).toBe(false);
    expect(validateArticleContent(doc([{ type: 'mzAffiliate', attrs: { service: 'oshi_ad', format: 'card', label: 'あ'.repeat(41) } }])).ok).toBe(false);
  });

  test('広告ブロックは本文の最上位だけ（ボックスの中には置けない）', () => {
    const r = validateArticleContent(doc([{ type: 'mzBox', attrs: { variant: 'point' }, content: [{ type: 'mzAffiliate', attrs: { service: 'oshi_ad', format: 'card' } }] }]));
    expect(r.ok).toBe(false);
  });

  test('本文に ASP のリンクを直接貼るとエラー（広告ブロックを使う）', () => {
    const r = validateArticleContent(doc([{ type: 'paragraph', content: [{ type: 'text', text: '広告', marks: [{ type: 'link', attrs: { href: 'https://h.accesstrade.net/sp/cc?rk=x' } }] }] }]));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toContain('広告ブロック');
  });
});

describe('貼り付けた色のパレットへの正規化', () => {
  test('rgb()・#rgb・#rrggbb を読み、パレットの色だけを残す', () => {
    expect(normalizeCssColor('rgb(220, 38, 38)')).toBe('#dc2626');
    expect(normalizeCssColor('#ABC')).toBe('#aabbcc');
    expect(normalizeCssColor('rgba(0,0,0,0.5)')).toBeNull();
    expect(normalizeCssColor('red')).toBeNull();
    expect(paletteTextColor('rgb(220, 38, 38)')).toBe('#dc2626');
    expect(paletteTextColor('#DC2626')).toBe('#dc2626');
    expect(paletteTextColor('rgb(1, 2, 3)')).toBeNull();
    expect(paletteTextColor('expression(alert(1))')).toBeNull();
    expect(paletteMarkerColor('rgb(254, 240, 138)')).toBe('#fef08a');
    expect(paletteMarkerColor('yellow')).toBeNull();
  });
});

describe('記事ページのリンクの分類（GA4 magazine_link_click）', () => {
  const origin = 'https://oshi-search.jp';
  test('サイト内のページの種類', () => {
    expect(classifyMagazineLink('/person/meguro-ren', origin)).toEqual({ linkType: 'person', linkPath: '/person/meguro-ren' });
    expect(classifyMagazineLink('/work/123?x=1#a', origin)).toEqual({ linkType: 'work', linkPath: '/work/123' });
    expect(classifyMagazineLink('/support-ads', origin)?.linkType).toBe('support_ads_guide');
    expect(classifyMagazineLink('/photobooks', origin)?.linkType).toBe('product');
    expect(classifyMagazineLink('/oshikatsu/goods-making', origin)?.linkType).toBe('product');
    expect(classifyMagazineLink('/vod/netflix', origin)?.linkType).toBe('vod');
    expect(classifyMagazineLink('/groups/snow-man', origin)?.linkType).toBe('group');
    expect(classifyMagazineLink('/magazine/abc', origin)?.linkType).toBe('magazine_article');
    expect(classifyMagazineLink('/magazine/category/x', origin)?.linkType).toBe('magazine_category');
    expect(classifyMagazineLink('/magazine', origin)?.linkType).toBe('magazine_top');
    expect(classifyMagazineLink('https://oshi-search.jp/person/a', 'http://localhost:3000')?.linkType).toBe('person');
  });
  test('外部はドメインだけ、広告・アンカー・javascript: は対象外', () => {
    expect(classifyMagazineLink('https://example.com/path?q=secret', origin)).toEqual({ linkType: 'external', linkPath: 'example.com' });
    expect(classifyMagazineLink('https://h.accesstrade.net/sp/cc?rk=1', origin)).toBeNull();
    expect(classifyMagazineLink('#h-abc', origin)).toBeNull();
    expect(classifyMagazineLink('javascript:alert(1)', origin)).toBeNull();
    expect(classifyMagazineLink(null, origin)).toBeNull();
  });
});

describe('一覧のページ分け', () => {
  test('24件ずつ・範囲外は null・1ページ目は0件でも返す', () => {
    const items = Array.from({ length: 50 }, (_, i) => i);
    expect(paginate(items, 1)?.items).toHaveLength(24);
    expect(paginate(items, 3)).toEqual({ items: [48, 49], page: 3, totalPages: 3 });
    expect(paginate(items, 4)).toBeNull();
    expect(paginate(items, 0)).toBeNull();
    expect(paginate([], 1)).toEqual({ items: [], page: 1, totalPages: 1 });
    expect(listPagePath('/magazine/category/a', 1)).toBe('/magazine/category/a');
    expect(listPagePath('/magazine/category/a', 2)).toBe('/magazine/category/a/page/2');
  });
});

describe('自動保存の指定', () => {
  test('autosave は true のときだけ有効', () => {
    const a = parseArticleUpdate({ lockVersion: 3, title: 'x', autosave: true });
    const b = parseArticleUpdate({ lockVersion: 3, title: 'x', autosave: 'yes' });
    expect(a.ok && a.value.autosave).toBe(true);
    expect(b.ok && b.value.autosave).toBe(false);
  });
});
