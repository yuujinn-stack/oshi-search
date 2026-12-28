// 推し活サービスのアフィリエイト管理：アクセストレードの広告タグへの対応（Task 252）
// - アクセストレードの「SSLリンクコード」を、改変せずにそのまま登録・表示できる
// - 安全確認はアクセストレード専用のルール（h.accesstrade.net の /sp/cc・/sp/rr だけ、rk が一致、表示計測用の画像が必須）
// - A8.net のルールは変えない（referrerpolicy は今までどおり不可）。全ASP共通の決まり（script・on* 属性など）も緩めない
// - 未承認・無効・サイト側で停止中のサービスは、ASP に関係なく表示しない
// - 推しアド（oshi-ad-link.ts）の承認済みコードは参照するだけで変更しない
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { createRequire } from 'module';
import { NextRequest } from 'next/server';
import { renderToStaticMarkup } from 'react-dom/server';
import { ASP_TAG_RULES, aspTagRule, checkAdTag } from '@/lib/oshikatsu-affiliate/ad-tag';
import { OSHIKATSU_ASPS, OSHIKATSU_AFFILIATE_PRESETS, isOshikatsuAspId } from '@/lib/oshikatsu-affiliate/constants';
import { parseCreativeInput, parseServiceInput } from '@/lib/oshikatsu-affiliate/input';
import { pickPublicAdCreative } from '@/lib/oshikatsu-affiliate/core';
import { bannerFitsMagazine } from '@/lib/magazine/affiliates';
import { validateArticleContent } from '@/lib/magazine/content-schema';
import ArticleRenderer from '@/components/magazine/ArticleRenderer';
import OshikatsuAdTag from '@/components/oshikatsu/OshikatsuAdTag';
import { ACCESSTRADE_OSHI_AD_BANNER_HTML, ACCESSTRADE_OSHI_AD_TEXT_LINK_HTML } from '@/components/affiliate/oshi-ad-link';

const hasPglite = (() => {
  try {
    createRequire(import.meta.url).resolve('@electric-sql/pglite');
    return true;
  } catch {
    return false;
  }
})();

vi.mock('@/db/client', async () => {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const schema = await import('@/db/schema');
  const pg = new PGlite();
  const db = drizzle(pg, { schema });
  const neonSql = async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.reduce((acc, s, i) => acc + s + (i < values.length ? `$${i + 1}` : ''), '');
    return (await pg.query(text, values)).rows;
  };
  return { db, neonSql, __pg: pg };
});
vi.mock('server-only', () => ({}));
vi.mock('@/components/site/GraphicPageStyles', () => ({ default: () => null }));
vi.mock('next/cache', () => ({
  revalidatePath: () => {},
  revalidateTag: () => {},
  unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn,
}));

// アクセストレードの SSL リンクコードと同じ構造（rk の値は架空）
const AT_TEXT =
  '<a href="https://h.accesstrade.net/sp/cc?rk=0100test00aaaa" rel="nofollow" referrerpolicy="no-referrer-when-downgrade">【テスト】グッズをまとめて買取に出す<img src="https://h.accesstrade.net/sp/rr?rk=0100test00aaaa" width="1" height="1" border="0" alt=""></a>';
const AT_TEXT_PIXEL_OUTSIDE =
  '<a href="https://h.accesstrade.net/sp/cc?rk=0100test00aaaa" rel="nofollow" referrerpolicy="no-referrer-when-downgrade">【テスト】グッズをまとめて買取に出す</a><img src="https://h.accesstrade.net/sp/rr?rk=0100test00aaaa" width="1" height="1" border="0" alt="">';
const AT_BANNER =
  '<a href="https://h.accesstrade.net/sp/cc?rk=0100test00bbbb" rel="nofollow" referrerpolicy="no-referrer-when-downgrade"><img src="https://h.accesstrade.net/sp/rr?rk=0100test00bbbb" alt="【テスト】買取" border="0" width="300" height="250"></a>';
// A8.net「通常広告」タグと同じ構造（a8mat の値は架空）
const A8_TEXT = `<a href="https://px.a8.net/svt/ejp?a8mat=TEST0000+000000+0000+000000" rel="nofollow">グッズを宅配買取に出す</a>
<img border="0" width="1" height="1" src="https://www13.a8.net/0.gif?a8mat=TEST0000+000000+0000+000000" alt="">`;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('ASP の一覧', () => {
  test('アクセストレードを選べる。A8.net・ASPなしはそのまま', () => {
    expect(OSHIKATSU_ASPS.map((a) => a.id)).toEqual(['a8', 'accesstrade', 'none']);
    expect(isOshikatsuAspId('accesstrade')).toBe(true);
    expect(isOshikatsuAspId('AccessTrade')).toBe(false);
    expect(aspTagRule('none')).toBeNull();
  });
  test('初期案件（買取王子は ASP なし・未申請）は変えない', () => {
    expect(OSHIKATSU_AFFILIATE_PRESETS.find((p) => p.serviceKey === 'kaitori_ouji')).toMatchObject({ aspId: 'none', partnershipStatus: 'not_applied' });
  });
});

describe('アクセストレードのタグの安全確認（通るもの）', () => {
  test.each([
    ['テキストリンク（表示計測用の画像がリンクの中）', AT_TEXT, 1, 1],
    ['テキストリンク（表示計測用の画像がリンクの外）', AT_TEXT_PIXEL_OUTSIDE, 1, 1],
    ['バナー（画像が表示計測を兼ねる）', AT_BANNER, 1, 1],
    ['target="_blank" 付き', AT_TEXT.replace('rel="nofollow"', 'rel="nofollow" target="_blank"'), 1, 1],
  ])('%s', (_name, html, links, images) => {
    const r = checkAdTag('accesstrade', html);
    expect(r.errors).toEqual([]);
    expect(r).toMatchObject({ ok: true, linkCount: links, imageCount: images, hasImpressionTag: true });
  });

  test('推しアドの承認済みコード（実物の形）もアクセストレードのルールに通る（コードは参照するだけ）', () => {
    expect(checkAdTag('accesstrade', ACCESSTRADE_OSHI_AD_BANNER_HTML).ok).toBe(true);
    expect(checkAdTag('accesstrade', ACCESSTRADE_OSHI_AD_TEXT_LINK_HTML).ok).toBe(true);
  });

  test('バナーの幅が書かれていればマガジンのバナーに使える。幅が無いものは使わない（縮小しない）', () => {
    expect(bannerFitsMagazine(AT_BANNER)).toBe(true);
    const noWidth = AT_BANNER.replace(' width="300" height="250"', '');
    expect(checkAdTag('accesstrade', noWidth).ok).toBe(true);
    expect(bannerFitsMagazine(noWidth)).toBe(false);
  });
});

describe('アクセストレードのタグの安全確認（止めるもの）', () => {
  const rk = '0100test00aaaa';
  test.each([
    ['http のリンク', AT_TEXT.replace('href="https://', 'href="http://'), 'https'],
    ['http の画像', AT_TEXT.replace('src="https://', 'src="http://'), 'https'],
    ['よく似た偽のドメイン（サブドメイン）', AT_TEXT.replaceAll('h.accesstrade.net', 'h.accesstrade.net.evil.example'), '許可されていないドメイン'],
    ['よく似た偽のドメイン（前に付ける）', AT_TEXT.replaceAll('h.accesstrade.net', 'xh.accesstrade.net'), '許可されていないドメイン'],
    ['h. 以外のアクセストレードのドメイン', AT_TEXT.replaceAll('h.accesstrade.net', 'www.accesstrade.net'), '許可されていないドメイン'],
    ['cc 以外のリンクのパス', AT_TEXT.replace('/sp/cc?', '/sp/redirect?'), 'sp/cc'],
    ['rr 以外の画像のパス', AT_TEXT.replace('/sp/rr?', '/sp/img?'), 'sp/rr'],
    ['リンクに余分なパラメータ', AT_TEXT.replace(`cc?rk=${rk}`, `cc?rk=${rk}&url=https://evil.example`), 'sp/cc'],
    ['リンクに # 以降', AT_TEXT.replace(`cc?rk=${rk}`, `cc?rk=${rk}#x`), 'sp/cc'],
    ['rk に記号', AT_TEXT.replace(`cc?rk=${rk}`, 'cc?rk=0100%2Ftest'), 'sp/cc'],
    ['rk が一致しない（別の広告のコードを混ぜた）', AT_TEXT.replace(`rr?rk=${rk}`, 'rr?rk=0100test00zzzz'), 'rk が一致しません'],
    ['表示計測用の画像が無い', AT_TEXT.replace(/<img[^>]*>/, ''), '表示計測用の画像'],
    ['referrerpolicy のほかの値', AT_TEXT.replace('no-referrer-when-downgrade', 'unsafe-url'), 'referrerpolicy に許可されていない値'],
    ['img に referrerpolicy（a だけ許可）', AT_TEXT.replace('<img ', '<img referrerpolicy="no-referrer-when-downgrade" '), '許可されていない属性（referrerpolicy）'],
    ['onclick', AT_TEXT.replace('rel="nofollow"', 'rel="nofollow" onclick="x()"'), '許可されていない属性（onclick）'],
    ['script', `${AT_TEXT}<script>alert(1)</script>`, '<script>'],
    ['style 属性', AT_TEXT.replace('<img ', '<img style="display:none" '), '許可されていない属性（style）'],
    ['数値文字参照で URL を隠す（ドメイン部分）', AT_TEXT.replace('https://h.', 'https://&#104;.'), '&'],
    ['数値文字参照で URL を隠す（rk 部分）', AT_TEXT.replace(`cc?rk=${rk}`, `cc?rk=&#48;100test00aaaa`), '数値文字参照'],
    ['iframe', '<iframe src="https://h.accesstrade.net/sp/cc?rk=0100test00aaaa"></iframe>', '<iframe>'],
  ])('%s', (_name, html, msg) => {
    const r = checkAdTag('accesstrade', html);
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toContain(msg);
  });

  test('A8.net のタグをアクセストレードとして登録できない', () => {
    expect(checkAdTag('accesstrade', A8_TEXT).ok).toBe(false);
  });
  test('ASPなし（none）にはタグを登録できない', () => {
    expect(checkAdTag('none', AT_TEXT).ok).toBe(false);
  });
});

describe('A8.net のルールは変えない', () => {
  test('A8.net のタグは今までどおり通る', () => {
    expect(checkAdTag('a8', A8_TEXT)).toMatchObject({ ok: true, linkCount: 1, imageCount: 1, hasTrackingPixel: true, hasImpressionTag: true });
  });
  test('A8.net のタグに referrerpolicy を付けたものは今までどおり不可', () => {
    const r = checkAdTag('a8', A8_TEXT.replace('rel="nofollow"', 'rel="nofollow" referrerpolicy="no-referrer-when-downgrade"'));
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toContain('許可されていない属性（referrerpolicy）');
  });
  test('アクセストレードのタグを A8.net として登録できない', () => {
    expect(checkAdTag('a8', AT_TEXT).ok).toBe(false);
    expect(checkAdTag('a8', AT_BANNER).ok).toBe(false);
  });
  test('A8.net のルールに追加の属性・URL の形の確認は無い（従来の決まりのまま）', () => {
    expect(ASP_TAG_RULES.a8).toMatchObject({ impression: 'a8_pixel' });
    expect(ASP_TAG_RULES.a8?.extraAttrs).toBeUndefined();
    expect(ASP_TAG_RULES.a8?.linkUrl).toBeUndefined();
  });
});

describe('入力チェック（管理API）', () => {
  test('ASP にアクセストレードを選べる', () => {
    expect(parseServiceInput({ aspId: 'accesstrade' }, 'update')).toEqual({ ok: true, value: { aspId: 'accesstrade' } });
  });
  test('素材はそのサービスの ASP のルールで確認し、改変せずに保存する', () => {
    const ok = parseCreativeInput({ name: 'テキスト', kind: 'text', adHtml: AT_TEXT }, 'accesstrade', 'create');
    expect(ok.ok && ok.value.adHtml).toBe(AT_TEXT);
    const ng = parseCreativeInput({ name: 'テキスト', kind: 'text', adHtml: AT_TEXT }, 'a8', 'create');
    expect(ng.ok).toBe(false);
  });
  test('公開時の判定：アクセストレードのサービスでも承認済み・有効のときだけ', () => {
    const c = [{ id: 1, kind: 'text', adHtml: AT_TEXT, isActive: true, sortOrder: 0, createdAt: 1 }];
    expect(pickPublicAdCreative({ partnershipStatus: 'approved', isAdEnabled: true, aspId: 'accesstrade' }, c)?.adHtml).toBe(AT_TEXT);
    expect(pickPublicAdCreative({ partnershipStatus: 'pending', isAdEnabled: true, aspId: 'accesstrade' }, c)).toBeNull();
    expect(pickPublicAdCreative({ partnershipStatus: 'approved', isAdEnabled: false, aspId: 'accesstrade' }, c)).toBeNull();
    // ASP を A8.net に変えたら、アクセストレードのタグは表示しない
    expect(pickPublicAdCreative({ partnershipStatus: 'approved', isAdEnabled: true, aspId: 'a8' }, c)).toBeNull();
  });
});

describe('表示（タグを改変しない）', () => {
  test('比較ページの広告タグの部品は、アクセストレードのタグをそのまま出す', () => {
    const html = renderToStaticMarkup(<OshikatsuAdTag html={AT_TEXT} serviceId="kaitori_ouji" category="goods_buyback" placement="card_ad_tag" />);
    expect(html).toBe(`<div>${AT_TEXT}</div>`);
  });
});

const req = (url: string, method: string, body?: unknown) =>
  new NextRequest(`http://localhost${url}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
const params = (id: number | string) => ({ params: Promise.resolve({ id: String(id) }) });

const doc = (service: string, format: string) => ({
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: '導入' }] },
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '見出し' }] },
    { type: 'mzAffiliate', attrs: { service, format, label: null } },
  ],
});

describe.skipIf(!hasPglite)('アクセストレードのサービス（分離DB・pglite）：比較ページ・マガジン', () => {
  type Pg = { query: (q: string, p?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };
  let pg: Pg;
  beforeAll(async () => {
    pg = ((await import('@/db/client')) as unknown as { __pg: Pg }).__pg;
    process.env.DATABASE_URL ??= 'postgres://isolated-test';
    const { POST } = await import('@/app/api/admin/db-init/route');
    expect((await (await POST()).json()).createErrors).toEqual([]);
    const list = await import('@/app/api/admin/oshikatsu-affiliates/route');
    await list.POST(req('/api/admin/oshikatsu-affiliates', 'POST', { presets: true }));
  });

  async function idOf(key: string): Promise<number> {
    return Number((await pg.query(`SELECT id FROM oshikatsu_affiliate_services WHERE service_key = $1`, [key])).rows[0].id);
  }
  async function addCreative(key: string, kind: 'text' | 'banner', adHtml: string, expected = 201) {
    const creatives = await import('@/app/api/admin/oshikatsu-affiliates/[id]/creatives/route');
    const res = await creatives.POST(req(`/api/admin/oshikatsu-affiliates/${await idOf(key)}/creatives`, 'POST', { name: `${key}-${kind}`, kind, adHtml }), params(await idOf(key)));
    expect(res.status).toBe(expected);
  }
  async function setService(key: string, patch: Record<string, unknown>) {
    const one = await import('@/app/api/admin/oshikatsu-affiliates/[id]/route');
    const res = await one.PUT(req(`/api/admin/oshikatsu-affiliates/${await idOf(key)}`, 'PUT', patch), params(await idOf(key)));
    expect(res.status).toBe(200);
  }

  test('ASP なしのままではアクセストレードのタグを登録できない', async () => {
    await addCreative('kaitori_ouji', 'text', AT_TEXT, 400);
  });

  test('買取王子をアクセストレードにして素材を登録しても、承認・有効になるまで表示しない', async () => {
    const { getPublicOshikatsuAds } = await import('@/lib/oshikatsu-affiliate/store');
    const { getPublicExternalAds, getAdminExternalAdCatalog } = await import('@/server/magazine/external-ads');
    await setService('kaitori_ouji', { aspId: 'accesstrade', partnershipStatus: 'pending' });
    await addCreative('kaitori_ouji', 'text', AT_TEXT);
    await addCreative('kaitori_ouji', 'banner', AT_BANNER);
    await addCreative('kaitori_ouji', 'text', A8_TEXT, 400); // A8.net のタグは登録できない
    expect(await getPublicOshikatsuAds(['kaitori_ouji'])).toEqual({});
    expect(await getPublicExternalAds(['kaitori_ouji'])).toEqual({});
    expect((await getAdminExternalAdCatalog()).ads.find((a) => a.key === 'kaitori_ouji')).toMatchObject({ status: 'not_approved', statusNote: '審査中', kinds: { text: true, banner: true } });
    await setService('kaitori_ouji', { partnershipStatus: 'approved' });
    expect(await getPublicOshikatsuAds(['kaitori_ouji'])).toEqual({}); // 広告無効のまま
  });

  test('承認済み・有効にすると、比較ページとマガジンの両方にタグがそのまま出る。無効にすると消える', async () => {
    const { getPublicOshikatsuAds } = await import('@/lib/oshikatsu-affiliate/store');
    const { getPublicExternalAds } = await import('@/server/magazine/external-ads');
    await setService('kaitori_ouji', { isAdEnabled: true });
    expect((await getPublicOshikatsuAds(['kaitori_ouji'])).kaitori_ouji.adHtml).toBe(AT_TEXT); // 比較ページ（表示順・登録順で先の素材）
    const ads = await getPublicExternalAds(['kaitori_ouji']);
    expect(ads.kaitori_ouji).toMatchObject({ status: 'live', name: '買取王子', kinds: { text: true, banner: true }, tags: { text: AT_TEXT, banner: AT_BANNER } });

    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VERCEL_ENV', 'production');
    for (const [format, tag] of [['button', AT_TEXT], ['compact', AT_TEXT], ['banner', AT_BANNER], ['card', AT_BANNER]] as const) {
      const r = validateArticleContent(doc('kaitori_ouji', format), { newHeadingId: () => 'h-fixed1' });
      if (!r.ok) throw new Error(r.errors.join('\n'));
      const html = renderToStaticMarkup(<ArticleRenderer doc={r.doc} articleSlug="test-a" externalAds={ads} />);
      expect(html, format).toContain(tag);
      expect(html, format).toContain('PR');
    }

    await setService('kaitori_ouji', { isAdEnabled: false });
    expect(await getPublicOshikatsuAds(['kaitori_ouji'])).toEqual({});
    expect(await getPublicExternalAds(['kaitori_ouji'])).toEqual({});
  });

  test('ASP を A8.net に戻すと、登録済みのアクセストレードのタグは表示しない', async () => {
    const { getPublicOshikatsuAds } = await import('@/lib/oshikatsu-affiliate/store');
    await setService('kaitori_ouji', { aspId: 'a8', isAdEnabled: true });
    expect(await getPublicOshikatsuAds(['kaitori_ouji'])).toEqual({});
    await setService('kaitori_ouji', { aspId: 'accesstrade', isAdEnabled: false });
  });

  test('推しトク・駿河屋は、アクセストレードで承認・有効・素材ありでも表示しない', async () => {
    const { getPublicOshikatsuAds } = await import('@/lib/oshikatsu-affiliate/store');
    const { getPublicExternalAds } = await import('@/server/magazine/external-ads');
    for (const key of ['oshitoku', 'surugaya']) {
      await setService(key, { aspId: 'accesstrade', partnershipStatus: 'approved', isAdEnabled: true });
      await addCreative(key, 'text', AT_TEXT);
    }
    expect(await getPublicOshikatsuAds(['oshitoku', 'surugaya'])).toEqual({});
    expect(await getPublicExternalAds(['oshitoku', 'surugaya'])).toEqual({});
  });

  test('A8.net のサービス（JUSTY）は今までどおり', async () => {
    const { getPublicOshikatsuAds } = await import('@/lib/oshikatsu-affiliate/store');
    await setService('justy', { partnershipStatus: 'approved', isAdEnabled: true });
    await addCreative('justy', 'text', A8_TEXT);
    await addCreative('justy', 'text', AT_TEXT, 400);
    expect((await getPublicOshikatsuAds(['justy'])).justy.adHtml).toBe(A8_TEXT);
  });
});
