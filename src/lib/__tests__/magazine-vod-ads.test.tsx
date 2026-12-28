// 推しサーチ MAGAZINE：VOD のアフィリエイト管理に登録された広告素材を記事の広告ブロックで使う（Task 254）
// - 記事で選べる・表示するのは、掲載位置「マガジン記事の広告ブロック」（magazine_article）を付けた素材だけ
// - 広告コードは ad-tag.ts の安全確認（A8.net・アクセストレード・バリューコマース）に通るものだけ、1文字も変えずに表示する
// - 作品・人物ページなど既存の掲載位置の表示（resolveAffiliateSlot）は変わらない
// - 推し活サービスの ASP の選択肢・A8.net/アクセストレードのルールは変わらない
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { createRequire } from 'module';
import { NextRequest } from 'next/server';
import { renderToStaticMarkup } from 'react-dom/server';
import ArticleRenderer from '@/components/magazine/ArticleRenderer';
import { validateArticleContent } from '@/lib/magazine/content-schema';
import {
  EXTERNAL_AD_KEY_RE,
  externalAdKeys,
  externalAdProblem,
  isExternalAdKey,
  isVodAdKey,
  resolveAdBlock,
  vodAdKey,
  vodCreativeIdFromKey,
  type ExternalAdInfo,
} from '@/lib/magazine/affiliates';
import { buildVodAdInfo, type VodAdCreative, type VodAdProgram } from '@/lib/magazine/vod-ads';
import { ASP_TAG_RULES, checkAdTag, checkAdTagAnyAsp } from '@/lib/oshikatsu-affiliate/ad-tag';
import { OSHIKATSU_ASPS, isOshikatsuAspId } from '@/lib/oshikatsu-affiliate/constants';
import { KNOWN_SLOT_KEYS, MAGAZINE_ARTICLE_SLOT_KEY } from '@/lib/affiliate-constants';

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

// バリューコマースの広告コードと同じ構造（sid・pid は架空）
const VC_TEXT = '<a href="//ck.jp.ap.valuecommerce.com/servlet/referral?sid=1111111&pid=222222222" rel="nofollow"><img src="//ad.jp.ap.valuecommerce.com/servlet/gifbanner?sid=1111111&pid=222222222" height="1" width="1" border="0">U-NEXTの31日間無料トライアルを試す</a>';
const VC_BANNER = '<a href="//ck.jp.ap.valuecommerce.com/servlet/referral?sid=1111111&pid=333333333" rel="nofollow"><img src="//ad.jp.ap.valuecommerce.com/servlet/gifbanner?sid=1111111&pid=333333333" border="0" width="300" height="250"></a>';
const VC_WIDE = VC_BANNER.replace('width="300" height="250"', 'width="728" height="90"');
// 崩れたコード（servlet が壊れ、pid= が抜けている）
const VC_BROKEN = '<a href="//ck.jp.ap.valuecommerce.com/serpid=vlet/referral?sid=1111111&222222222" rel="nofollow"><img src="//ad.jp.ap.valuecommerce.com/servlet/gifbanner?sid=1111111&pid=222222222" height="1" width="1" border="0">U-NEXTの31日間無料トライアルを試す</a>';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('安全確認（ad-tag.ts）：バリューコマースのルール', () => {
  test('正しい広告コード（テキスト・バナー）は通る。タグは変えない', () => {
    for (const t of [VC_TEXT, VC_BANNER]) {
      const r = checkAdTag('valuecommerce', t);
      expect(r.errors).toEqual([]);
      expect(r.ok).toBe(true);
      expect(r.hasImpressionTag).toBe(true);
      expect(checkAdTagAnyAsp(t)).toMatchObject({ ok: true, aspId: 'valuecommerce' });
    }
  });

  test('崩れたコード・計測用の画像なし・sid/pid の不一致・別ドメイン・http・script などは通らない', () => {
    const bad = [
      VC_BROKEN,
      VC_TEXT.replace(/<img[^>]*>/, ''),
      VC_TEXT.replace('gifbanner?sid=1111111&pid=222222222', 'gifbanner?sid=1111111&pid=999999999'),
      VC_TEXT.replace('referral?sid=1111111&pid=222222222', 'referral?sid=1111111&pid=222222222&vc_url=https%3A%2F%2Fevil.example'),
      VC_TEXT.replace('//ck.jp.ap.valuecommerce.com', '//ck.jp.ap.valuecommerce.com.evil.example'),
      VC_TEXT.replace('//ck.jp.ap.valuecommerce.com', 'http://ck.jp.ap.valuecommerce.com'),
      VC_TEXT.replace('//ck.jp.ap.valuecommerce.com', '///ck.jp.ap.valuecommerce.com'),
      VC_TEXT + '<script>alert(1)</script>',
      VC_TEXT.replace('rel="nofollow"', 'rel="nofollow" onclick="x()"'),
      VC_TEXT.replace('rel="nofollow"', 'rel="nofollow" style="color:red"'),
      '<iframe src="https://ck.jp.ap.valuecommerce.com/"></iframe>',
      'https://ck.jp.ap.valuecommerce.com/servlet/referral?sid=1&pid=2',
      '',
    ];
    for (const t of bad) {
      expect(checkAdTag('valuecommerce', t).ok, t).toBe(false);
      expect(checkAdTagAnyAsp(t).ok, t).toBe(false);
    }
    expect(checkAdTagAnyAsp(VC_BROKEN).errors[0]).toContain('referral');
  });

  test('「//」で始まる URL は バリューコマースだけ。A8.net・アクセストレードのルールは変わらない', () => {
    const a8 = '<a href="//px.a8.net/svt/ejp?a8mat=X" rel="nofollow">x</a><img border="0" width="1" height="1" src="https://www13.a8.net/0.gif?a8mat=X" alt="">';
    expect(checkAdTag('a8', a8).ok).toBe(false);
    expect(checkAdTag('a8', a8.replace('//px', 'https://px')).ok).toBe(true);
    expect(ASP_TAG_RULES.a8?.allowSchemeRelative).toBeUndefined();
    expect(ASP_TAG_RULES.accesstrade?.allowSchemeRelative).toBeUndefined();
    expect(checkAdTag('a8', VC_TEXT).ok).toBe(false);
    expect(checkAdTag('accesstrade', VC_TEXT).ok).toBe(false);
  });

  test('推し活サービスの ASP の選択肢には足さない', () => {
    expect(OSHIKATSU_ASPS.map((a) => a.id)).toEqual(['a8', 'accesstrade', 'none']);
    expect(isOshikatsuAspId('valuecommerce')).toBe(false);
  });
});

describe('記事に保存するキー', () => {
  test('VOD の素材は vod-<素材ID>。推し活サービスのキーと重ならない', () => {
    expect(vodAdKey(12)).toBe('vod-12');
    expect(vodCreativeIdFromKey('vod-12')).toBe(12);
    for (const k of ['vod-0', 'vod-', 'vod-01', 'vod-1a', 'vod_12', 'VOD-1', 'vod-12345678901']) expect(isVodAdKey(k), k).toBe(false);
    expect(EXTERNAL_AD_KEY_RE.test('vod-12')).toBe(false);
    expect(isExternalAdKey('vod-12')).toBe(true);
    expect(isExternalAdKey('justy')).toBe(true);
    expect(isExternalAdKey('oshi_ad')).toBe(false);
  });

  test('保存時の検証：VOD の素材のキーは保存できる。形の違うキーは保存できない', () => {
    const ok = validateArticleContent(doc('vod-3', 'button'), { newHeadingId: () => 'h-fixed1' });
    expect(ok.ok).toBe(true);
    expect(externalAdKeys(ok.ok ? ok.doc.content : [])).toEqual(['vod-3']);
    for (const bad of ['vod-0', 'vod-x', 'vod:3']) {
      expect(validateArticleContent(doc(bad, 'button'), { newHeadingId: () => 'h-fixed1' }).ok, bad).toBe(false);
    }
  });

  test('掲載位置「マガジン記事の広告ブロック」を既存の一覧に追加（既存の掲載位置はそのまま）', () => {
    expect(MAGAZINE_ARTICLE_SLOT_KEY).toBe('magazine_article');
    expect(KNOWN_SLOT_KEYS).toEqual(['work_provider', 'vod_hero', 'vod_mid', 'vod_bottom', 'person_vod', 'oshi_vod_result', 'magazine_article']);
  });
});

const program = (over: Partial<VodAdProgram> = {}): VodAdProgram => ({ id: 3, vodService: 'unext', programName: 'U-NEXT訴求', status: 'active', isActive: true, ...over });
const creative = (over: Partial<VodAdCreative> = {}): VodAdCreative => ({
  id: 7,
  programId: 3,
  name: 'マガジン用テキスト',
  type: 'raw_html',
  rawCode: VC_TEXT,
  isActive: true,
  startsAt: null,
  endsAt: null,
  placements: [{ slotKey: MAGAZINE_ARTICLE_SLOT_KEY, isActive: true }],
  ...over,
});
const NOW = Date.UTC(2026, 11, 28);

describe('素材 → 記事の広告ブロック用の情報（buildVodAdInfo）', () => {
  test('表示できる素材：サービス名・テキスト/バナーの判定・広告コードはそのまま', () => {
    const t = buildVodAdInfo(program(), creative(), { now: NOW, withTag: true });
    expect(t).toMatchObject({
      key: 'vod-7',
      source: 'vod',
      gaAffiliateName: 'vod_unext',
      name: 'U-NEXT',
      adminLabel: 'U-NEXT｜マガジン用テキスト',
      categoryLabel: '動画配信',
      status: 'live',
      kinds: { text: true, banner: false },
      tags: { text: VC_TEXT },
    });
    const b = buildVodAdInfo(program(), creative({ rawCode: VC_BANNER }), { now: NOW, withTag: true });
    expect(b).toMatchObject({ status: 'live', kinds: { text: false, banner: true }, tags: { banner: VC_BANNER } });
    // 管理画面用には広告コードを入れない
    expect(buildVodAdInfo(program(), creative(), { now: NOW })?.tags).toBeUndefined();
  });

  test('マガジンの掲載位置が無い素材（作品・人物ページ用）は選べない', () => {
    const c = creative({ placements: [{ slotKey: 'work_provider', isActive: true }, { slotKey: 'person_vod', isActive: true }] });
    expect(buildVodAdInfo(program(), c, { now: NOW, withTag: true })).toBeNull();
  });

  test('案件・素材・掲載期間・掲載位置が止まっている、安全確認に通らない、幅の広いバナーは表示しない（理由つき）', () => {
    const cases: [VodAdProgram, VodAdCreative, string, string][] = [
      [program({ isActive: false }), creative(), 'disabled', '案件が無効'],
      [program({ status: 'paused' }), creative(), 'disabled', '案件が一時停止'],
      [program(), creative({ isActive: false }), 'disabled', '素材が無効'],
      [program(), creative({ startsAt: NOW + 1000 }), 'disabled', '掲載期間外'],
      [program(), creative({ endsAt: NOW - 1000 }), 'disabled', '掲載期間外'],
      [program(), creative({ placements: [{ slotKey: MAGAZINE_ARTICLE_SLOT_KEY, isActive: false }] }), 'disabled', '一時停止中'],
      [program(), creative({ rawCode: VC_BROKEN }), 'no_creative', '安全確認'],
      [program(), creative({ rawCode: '<a href="https://example.com/">x</a><script>x</script>' }), 'no_creative', '安全確認'],
      [program(), creative({ type: 'direct_url', rawCode: null }), 'no_creative', '安全確認'],
      [program(), creative({ rawCode: VC_WIDE }), 'no_creative', '728px'],
    ];
    for (const [p, c, status, note] of cases) {
      const i = buildVodAdInfo(p, c, { now: NOW, withTag: true });
      expect(i?.status, note).toBe(status);
      expect(i?.statusNote, note).toContain(note);
      expect(i?.tags, note).toBeUndefined();
      expect(i?.kinds).toEqual({ text: false, banner: false });
      expect(externalAdProblem(i!, 'button')).toBeTruthy();
    }
  });

  test('表示形式との組み合わせ：テキストの素材はテキストリンク・コンパクト・カード、バナーはバナー・カード', () => {
    const t = buildVodAdInfo(program(), creative(), { now: NOW })!;
    expect(externalAdProblem(t, 'button')).toBeNull();
    expect(externalAdProblem(t, 'compact')).toBeNull();
    expect(externalAdProblem(t, 'card')).toBeNull();
    expect(externalAdProblem(t, 'banner')).toContain('バナー');
    const b = buildVodAdInfo(program(), creative({ rawCode: VC_BANNER }), { now: NOW })!;
    expect(externalAdProblem(b, 'banner')).toBeNull();
    expect(externalAdProblem(b, 'card')).toBeNull();
    expect(externalAdProblem(b, 'button')).toContain('テキスト');
  });
});

const doc = (service: string, format: string) => ({
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: '導入' }] },
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '見出し' }] },
    { type: 'paragraph', content: [{ type: 'text', text: '本文' }] },
    { type: 'mzAffiliate', attrs: { service, format, label: null } },
    { type: 'paragraph', content: [{ type: 'text', text: '続き' }] },
  ],
});

function render(raw: unknown, props: { preview?: boolean; externalAds?: Record<string, ExternalAdInfo> } = {}): string {
  const r = validateArticleContent(raw, { newHeadingId: () => 'h-fixed1' });
  if (!r.ok) throw new Error(r.errors.join('\n'));
  return renderToStaticMarkup(<ArticleRenderer doc={r.doc} articleSlug="unext-attractions" {...props} />);
}

describe('記事の描画', () => {
  test('本番：広告コードを1文字も変えずに埋め込み、PR 表記を付ける', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VERCEL_ENV', 'production');
    const ads = { 'vod-7': buildVodAdInfo(program(), creative(), { now: NOW, withTag: true })! };
    for (const format of ['button', 'compact', 'card']) {
      const html = render(doc('vod-7', format), { externalAds: ads });
      // React はタグの文字列をそのまま innerHTML に入れる（& は &amp; にならない・// のまま）
      expect(html).toContain(VC_TEXT);
      expect(html).toContain('>PR</span>');
      expect(html).toContain('aria-label="広告（PR）：U-NEXT"');
      expect(html).not.toContain('--mock');
    }
    expect(render(doc('vod-7', 'card'), { externalAds: ads })).toContain('動画配信サービス');
    expect(resolveAdBlock({ service: 'vod-7', format: 'button' }, { externalAds: ads, nodeEnv: 'production', vercelEnv: 'production' })).toMatchObject({ kind: 'external', html: VC_TEXT });
  });

  test('本番：表示できない素材はブロックごと出さない（PR 表記の判定も null）', () => {
    const o = { nodeEnv: 'production', vercelEnv: 'production' };
    expect(resolveAdBlock({ service: 'vod-7', format: 'button' }, { ...o, externalAds: {} })).toBeNull();
    const off = { 'vod-7': buildVodAdInfo(program(), creative({ isActive: false }), { now: NOW, withTag: true })! };
    expect(resolveAdBlock({ service: 'vod-7', format: 'button' }, { ...o, externalAds: off })).toBeNull();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VERCEL_ENV', 'production');
    expect(render(doc('vod-7', 'button'), { externalAds: off })).not.toContain('mz-aff');
  });

  test('管理画面のプレビュー：ダミー表示（ASP の URL を含まない）と、表示されない理由', () => {
    const ads = { 'vod-7': buildVodAdInfo(program(), creative({ rawCode: VC_BROKEN }), { now: NOW })! };
    const html = render(doc('vod-7', 'button'), { preview: true, externalAds: ads });
    expect(html).toContain('--mock');
    expect(html).not.toContain('href="//ck.jp.ap.valuecommerce.com');
    expect(html).not.toContain('sid=1111111');
    expect(html).not.toMatch(/<a [^>]*valuecommerce|<img [^>]*valuecommerce/);
    expect(html).toContain('本番では表示されません');
    const missing = render(doc('vod-99', 'button'), { preview: true, externalAds: {} });
    expect(missing).toContain('マガジン記事の広告ブロック');
  });
});

const req = (url: string, method: string, body?: unknown) =>
  new NextRequest(`http://localhost${url}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
const params = (id: number | string) => ({ params: Promise.resolve({ id: String(id) }) });

describe.skipIf(!hasPglite)('VOD のアフィリエイト管理（分離DB・pglite）× マガジン', () => {
  let programId = 0;
  let siteCreativeId = 0;
  beforeAll(async () => {
    process.env.DATABASE_URL ??= 'postgres://isolated-test';
    const { POST } = await import('@/app/api/admin/db-init/route');
    const body = await (await POST()).json();
    expect(body.createErrors).toEqual([]);
    const programs = await import('@/app/api/admin/affiliates/route');
    const p = await programs.POST(req('/api/admin/affiliates', 'POST', { vodService: 'unext', aspName: 'バリューコマース', programName: 'U-NEXT訴求' }));
    expect(p.status).toBe(201);
    programId = (await p.json()).id;
    // 既存の作品・人物ページ用の素材（マガジンの掲載位置なし・安全確認に通らない自由な HTML でも既存どおり登録できる）
    siteCreativeId = await addCreative('U-NEXT自由テキスト', '<a href="https://example.com/x">U-NEXT</a>', 100);
    await addPlacement(siteCreativeId, 'work_provider', 201);
    await addPlacement(siteCreativeId, 'person_vod', 201);
  });

  async function addCreative(name: string, rawCode: string, priority = 0): Promise<number> {
    const creatives = await import('@/app/api/admin/affiliates/[id]/creatives/route');
    const res = await creatives.POST(req(`/api/admin/affiliates/${programId}/creatives`, 'POST', { name, type: 'raw_html', rawCode, priority, device: 'all', isActive: true }), params(programId));
    expect(res.status).toBe(201);
    return (await res.json()).id;
  }
  async function addPlacement(creativeId: number, slotKey: string, expectStatus: number) {
    const placements = await import('@/app/api/admin/affiliates/creatives/[id]/placements/route');
    const res = await placements.POST(req(`/api/admin/affiliates/creatives/${creativeId}/placements`, 'POST', { slotKey }), params(creativeId));
    expect(res.status).toBe(expectStatus);
    return res.json();
  }

  test('安全確認に通らない素材には、マガジンの掲載位置を付けられない（ほかの掲載位置は今までどおり）', async () => {
    const r = await addPlacement(siteCreativeId, MAGAZINE_ARTICLE_SLOT_KEY, 400);
    expect(r.error).toContain('マガジン記事に使えません');
    const broken = await addCreative('崩れたコード', VC_BROKEN);
    expect((await addPlacement(broken, MAGAZINE_ARTICLE_SLOT_KEY, 400)).error).toContain('referral');
    await addPlacement(broken, 'vod_bottom', 201);
  });

  test('マガジン専用の素材を追加すると記事で選べて表示される。作品・人物ページの表示は変わらない', async () => {
    const { getPublicExternalAds, getAdminExternalAdCatalog } = await import('@/server/magazine/external-ads');
    const { resolveAffiliateSlot } = await import('@/lib/affiliate-store');
    const before = {
      work: await resolveAffiliateSlot('unext', 'work_provider'),
      person: await resolveAffiliateSlot('unext', 'person_vod'),
    };
    expect(before.work.desktop?.id).toBe(siteCreativeId);

    const magazineId = await addCreative('マガジン用テキスト', VC_TEXT, 999); // 優先度を高くしても他の掲載位置には出ない
    await addPlacement(magazineId, MAGAZINE_ARTICLE_SLOT_KEY, 201);

    const catalog = await getAdminExternalAdCatalog();
    expect(catalog.ok).toBe(true);
    const vod = catalog.ads.filter((a) => a.source === 'vod');
    expect(vod.map((a) => a.key)).toEqual([vodAdKey(magazineId)]); // マガジンの掲載位置がある素材だけ
    expect(vod[0]).toMatchObject({ name: 'U-NEXT', adminLabel: 'U-NEXT｜マガジン用テキスト', status: 'live' });
    expect(vod[0].tags).toBeUndefined();

    const ads = await getPublicExternalAds([vodAdKey(magazineId), vodAdKey(siteCreativeId), 'vod-9999']);
    expect(Object.keys(ads)).toEqual([vodAdKey(magazineId)]);
    expect(ads[vodAdKey(magazineId)].tags).toEqual({ text: VC_TEXT }); // 1文字も変えない

    expect(await resolveAffiliateSlot('unext', 'work_provider')).toEqual(before.work);
    expect(await resolveAffiliateSlot('unext', 'person_vod')).toEqual(before.person);
    expect((await resolveAffiliateSlot('unext', MAGAZINE_ARTICLE_SLOT_KEY)).desktop?.id).toBe(magazineId);
  });

  test('素材を無効にすると記事から消える（推し活サービスの広告と一緒に読んでも互いに影響しない）', async () => {
    const { getPublicExternalAds } = await import('@/server/magazine/external-ads');
    const id = await addCreative('一時素材', VC_BANNER);
    await addPlacement(id, MAGAZINE_ARTICLE_SLOT_KEY, 201);
    expect(Object.keys(await getPublicExternalAds([vodAdKey(id), 'justy']))).toEqual([vodAdKey(id)]);
    const one = await import('@/app/api/admin/affiliates/creatives/[id]/route');
    const res = await one.PUT(req(`/api/admin/affiliates/creatives/${id}`, 'PUT', { name: '一時素材', type: 'raw_html', rawCode: VC_BANNER, device: 'all', priority: 0, isActive: false }), params(id));
    expect(res.status).toBe(200);
    expect(await getPublicExternalAds([vodAdKey(id)])).toEqual({});
  });
});
