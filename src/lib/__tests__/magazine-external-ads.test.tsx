// 推しサーチ MAGAZINE：推し活サービスのアフィリエイト管理（DB）に登録された広告（買取王子・JUSTY など）を記事の広告ブロックで使う
// - 表示するのは「承認済み・広告有効・安全確認OK・サイト側で停止していない」ものだけ。表示できないときはブロックごと出さない
// - 広告タグは改変しない（文言変更・ボタン化・バナー縮小なし）
// - 推しアドの設定・許可フラグ、グッズ買取比較ページの表示は変えない
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { createRequire } from 'module';
import { NextRequest } from 'next/server';
import { renderToStaticMarkup } from 'react-dom/server';
import ArticleRenderer from '@/components/magazine/ArticleRenderer';
import { validateArticleContent } from '@/lib/magazine/content-schema';
import {
  EXTERNAL_AD_KEY_RE,
  EXTERNAL_BANNER_MAX_WIDTH,
  bannerFitsMagazine,
  bannerWidthFromTag,
  MAGAZINE_AFFILIATES,
  externalAdKeys,
  externalAdProblem,
  externalAdWarnings,
  isExternalAdKey,
  resolveAdBlock,
  type ExternalAdInfo,
} from '@/lib/magazine/affiliates';
import { SERVICE_KEY_RE } from '@/lib/oshikatsu-affiliate/constants';
import { ACCESSTRADE_OSHI_AD_BANNER_HTML } from '@/components/affiliate/oshi-ad-link';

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

// A8.net「通常広告」タグと同じ構造（a8mat 等の値は架空）
const A8_TEXT = `<a href="https://px.a8.net/svt/ejp?a8mat=TEST0000+000000+0000+000000" rel="nofollow">グッズを宅配買取に出す</a>
<img border="0" width="1" height="1" src="https://www13.a8.net/0.gif?a8mat=TEST0000+000000+0000+000000" alt="">`;
const A8_BANNER = `<a href="https://px.a8.net/svt/ejp?a8mat=TEST0000+000000+0000+111111" rel="nofollow">
<img border="0" width="300" height="250" alt="" src="https://www24.a8.net/svt/bgt?aid=000000000000&wid=001&eno=01&mid=s00000000000000&mc=1"></a>
<img border="0" width="1" height="1" src="https://www10.a8.net/0.gif?a8mat=TEST0000+000000+0000+111111" alt="">`;

const info = (over: Partial<ExternalAdInfo> = {}): ExternalAdInfo => ({
  key: 'justy',
  name: 'JUSTY',
  description: 'アイドル・アーティストグッズの宅配買取。',
  categoryLabel: 'グッズ買取',
  guidePath: '/oshikatsu/goods-buyback',
  guideLabel: 'グッズ買取サービスを比較する',
  status: 'live',
  statusNote: null,
  kinds: { text: true, banner: true },
  tags: { text: A8_TEXT, banner: A8_BANNER },
  ...over,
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
  return renderToStaticMarkup(<ArticleRenderer doc={r.doc} articleSlug="test-a" {...props} />);
}
const prod = () => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('VERCEL_ENV', 'production');
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('サービスキー・保存時の検証', () => {
  test('サービスキーの形は推し活アフィリエイト管理と同じ', () => {
    expect(EXTERNAL_AD_KEY_RE.source).toBe(SERVICE_KEY_RE.source);
    expect(EXTERNAL_AD_KEY_RE.flags).toBe(SERVICE_KEY_RE.flags);
  });

  test('推しアドはこれまでどおり（DB の広告としては扱わない）', () => {
    expect(isExternalAdKey('oshi_ad')).toBe(false);
    expect(MAGAZINE_AFFILIATES.map((s) => s.key)).toEqual(['oshi_ad']);
    const s = MAGAZINE_AFFILIATES[0];
    expect([s.textLinkCustomLabelAllowed, s.ctaButtonAllowed, s.bannerThumbAllowed]).toEqual([false, false, false]);
  });

  test('DB のサービスキーは未承認・未登録でも保存できる。形の違うキー・形式は保存できない', () => {
    for (const key of ['justy', 'kaitori_ouji', 'oshitoku', 'surugaya', 'not_registered_yet']) {
      const r = validateArticleContent(doc(key, 'card'));
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.doc.content[3].attrs).toEqual({ service: key, format: 'card', label: null });
    }
    expect(validateArticleContent(doc('JUSTY', 'card')).ok).toBe(false);
    expect(validateArticleContent(doc('x', 'card')).ok).toBe(false);
    expect(validateArticleContent(doc('justy<script>', 'card')).ok).toBe(false);
    expect(validateArticleContent(doc('justy', 'huge')).ok).toBe(false);
  });

  test('本文の DB の広告のキー（推しアドは含めない・重複なし）', () => {
    const d = doc('justy', 'card');
    d.content.push({ type: 'mzAffiliate', attrs: { service: 'justy', format: 'button', label: null } });
    d.content.push({ type: 'mzAffiliate', attrs: { service: 'oshi_ad', format: 'card', label: null } });
    expect(externalAdKeys(d.content)).toEqual(['justy']);
  });
});

describe('バナーの縮小表示をしない（幅300px以下のバナーだけ使う）', () => {
  test('タグの画像の幅を読み取る（計測用の1×1画像は除く・タグは変えない）', () => {
    expect(bannerWidthFromTag(A8_BANNER)).toBe(300);
    expect(bannerWidthFromTag(A8_TEXT)).toBeNull();
    expect(bannerFitsMagazine(A8_BANNER)).toBe(true);
    expect(bannerFitsMagazine(A8_BANNER.replace('width="300"', 'width="728"'))).toBe(false);
    expect(bannerFitsMagazine('<a href="https://px.a8.net/x"><img src="https://www24.a8.net/b.gif"></a>')).toBe(false); // 幅が分からないものは使わない
    expect(EXTERNAL_BANNER_MAX_WIDTH).toBe(300);
  });
});

describe('表示するかどうか（resolveAdBlock）', () => {
  const attrs = (format: string, service = 'justy') => ({ service, format, label: null });

  test('本番：表示できる広告だけ、表示形式に合う素材のタグをそのまま', () => {
    const o = { nodeEnv: 'production', vercelEnv: 'production', externalAds: { justy: info() } };
    expect(resolveAdBlock(attrs('button'), o)).toMatchObject({ kind: 'external', mode: 'live', html: A8_TEXT });
    expect(resolveAdBlock(attrs('banner'), o)).toMatchObject({ mode: 'live', html: A8_BANNER });
    expect(resolveAdBlock(attrs('card'), o)).toMatchObject({ mode: 'live', html: A8_BANNER }); // カードはバナー優先
    expect(resolveAdBlock(attrs('compact'), o)).toMatchObject({ mode: 'live', html: A8_TEXT }); // コンパクトはテキストだけ
  });

  test('本番：素材が足りない形式・未承認・停止中・未登録・一覧に無い広告は表示しない（ブロックごと出さない）', () => {
    const base = { nodeEnv: 'production', vercelEnv: 'production' };
    const bannerOnly = info({ kinds: { text: false, banner: true }, tags: { banner: A8_BANNER } });
    const textOnly = info({ kinds: { text: true, banner: false }, tags: { text: A8_TEXT } });
    expect(resolveAdBlock(attrs('compact'), { ...base, externalAds: { justy: bannerOnly } })).toBeNull(); // バナーの縮小表示はしない
    expect(resolveAdBlock(attrs('button'), { ...base, externalAds: { justy: bannerOnly } })).toBeNull();
    expect(resolveAdBlock(attrs('banner'), { ...base, externalAds: { justy: textOnly } })).toBeNull();
    expect(resolveAdBlock(attrs('card'), { ...base, externalAds: { justy: textOnly } })).toMatchObject({ html: A8_TEXT });
    for (const status of ['not_approved', 'disabled', 'no_creative', 'blocked', 'missing'] as const) {
      expect(resolveAdBlock(attrs('card'), { ...base, externalAds: { justy: info({ status }) } })).toBeNull();
    }
    expect(resolveAdBlock(attrs('card'), { ...base, externalAds: {} })).toBeNull();
    expect(resolveAdBlock(attrs('card'), base)).toBeNull();
    // タグが無い（本番の一覧に含まれていない）
    expect(resolveAdBlock(attrs('card'), { ...base, externalAds: { justy: info({ tags: undefined }) } })).toBeNull();
  });

  test('管理画面のプレビュー：常にダミー表示で、表示されない理由を添える', () => {
    const r = resolveAdBlock(attrs('card'), { preview: true, externalAds: { justy: info({ status: 'not_approved', tags: undefined }) } });
    expect(r).toMatchObject({ kind: 'external', mode: 'mock', html: null, problem: 'ASP の提携が承認されていません' });
    expect(resolveAdBlock(attrs('card', 'unknown_svc'), { preview: true })).toMatchObject({ mode: 'mock', problem: expect.stringContaining('登録されていない') });
    expect(resolveAdBlock(attrs('card'), { preview: true, externalAds: { justy: info() } })).toMatchObject({ mode: 'mock', html: null, problem: null });
  });

  test('Vercel の Preview・開発環境：本番で表示される条件を満たすときだけダミー表示', () => {
    for (const env of [{ vercelEnv: 'preview', nodeEnv: 'production' }, { nodeEnv: 'development' }]) {
      expect(resolveAdBlock(attrs('card'), { ...env, externalAds: { justy: info() } })).toMatchObject({ mode: 'mock', html: null });
      expect(resolveAdBlock(attrs('card'), { ...env, externalAds: { justy: info({ status: 'blocked' }) } })).toBeNull();
      expect(resolveAdBlock(attrs('compact'), { ...env, externalAds: { justy: info({ kinds: { text: false, banner: true } }) } })).toBeNull();
    }
  });

  test('推しアドの判定は変わらない', () => {
    expect(resolveAdBlock({ service: 'oshi_ad', format: 'card' }, { preview: true })).toMatchObject({ kind: 'builtin', mode: 'mock' });
    expect(resolveAdBlock({ service: 'oshi_ad', format: 'card' }, { nodeEnv: 'test' })).toBeNull();
  });

  test('表示されない理由の文言', () => {
    expect(externalAdProblem(undefined, 'card')).toContain('登録されていない');
    expect(externalAdProblem(info({ status: 'blocked', statusNote: '公式にアフィリエイト機能の復旧を確認できるまで広告を出さない' }), 'card')).toContain('復旧を確認');
    expect(externalAdProblem(info({ status: 'disabled' }), 'card')).toContain('無効');
    expect(externalAdProblem(info({ kinds: { text: false, banner: true } }), 'compact')).toContain('テキスト');
    expect(externalAdProblem(info(), 'card')).toBeNull();
  });

  test('公開前チェックの警告（同じ広告・形式は1回）', () => {
    const d = doc('justy', 'card');
    d.content.push({ type: 'mzAffiliate', attrs: { service: 'justy', format: 'card', label: null } });
    d.content.push({ type: 'mzAffiliate', attrs: { service: 'surugaya', format: 'button', label: null } });
    d.content.push({ type: 'mzAffiliate', attrs: { service: 'oshi_ad', format: 'card', label: null } });
    const w = externalAdWarnings(d.content, { justy: info({ status: 'not_approved' }), surugaya: info({ key: 'surugaya', name: '駿河屋', status: 'blocked' }) });
    expect(w).toEqual([
      '広告ブロック「JUSTY｜サービス紹介カード」は公開ページに表示されません：ASP の提携が承認されていません',
      '広告ブロック「駿河屋｜テキストリンク」は公開ページに表示されません：サイトの方針で広告を止めています',
    ]);
    expect(externalAdWarnings(doc('justy', 'card').content, { justy: info() })).toEqual([]);
  });
});

describe('記事の描画', () => {
  test('本番：広告タグを1文字も変えずに埋め込み、PR 表記・計測用の data-mz-area を付ける', () => {
    prod();
    for (const [format, tag, area] of [['card', A8_BANNER, 'affiliate_card'], ['button', A8_TEXT, 'affiliate'], ['banner', A8_BANNER, 'affiliate'], ['compact', A8_TEXT, 'affiliate_compact']] as const) {
      const html = render(doc('justy', format), { externalAds: { justy: info() } });
      expect(html).toContain(tag);
      expect(html).toContain('>PR</span>');
      expect(html).toContain(`data-mz-area="${area}"`);
      expect(html).toContain('aria-label="広告（PR）：JUSTY"');
      expect(html).not.toContain('mz-aff__thumb'); // 縮小表示なし
      expect(html).not.toContain('mz-aff__btn'); // ボタン化なし
      expect(html).not.toContain('--mock');
      expect(html).not.toContain('本番では表示されません');
    }
    const card = render(doc('justy', 'card'), { externalAds: { justy: info() } });
    expect(card).toContain('アイドル・アーティストグッズの宅配買取。');
    expect(card).toContain('href="/oshikatsu/goods-buyback"');
  });

  test('本番：表示できないときはブロックごと出さない（通常リンクにも置き換えない）', () => {
    prod();
    const cases: Record<string, ExternalAdInfo>[] = [{}, { justy: info({ status: 'not_approved', tags: undefined }) }];
    for (const ads of cases) {
      const html = render(doc('justy', 'card'), { externalAds: ads });
      expect(html).not.toContain('mz-aff');
      expect(html).not.toContain('a8.net');
      expect(html).not.toContain('JUSTY');
    }
    expect(render(doc('justy', 'card'))).not.toContain('mz-aff');
  });

  test('管理画面のプレビュー：ダミー表示（ASP の URL を含まない）と、表示されない理由', () => {
    prod();
    const html = render(doc('justy', 'card'), { preview: true, externalAds: { justy: info({ status: 'not_approved', tags: { text: A8_TEXT } }) } });
    expect(html).toContain('mz-aff__creative--mock');
    expect(html).toContain('本番では表示されません：ASP の提携が承認されていません');
    expect(html).not.toContain('a8.net');
  });

  test('推しアドのブロックの表示は変わらない', () => {
    prod();
    vi.stubEnv('NEXT_PUBLIC_OSHI_AD_ENABLED', 'true');
    const html = render(doc('oshi_ad', 'card'));
    expect(html).toContain(ACCESSTRADE_OSHI_AD_BANNER_HTML);
    expect(html).toContain('mz-aff--card');
  });
});

describe('エディターのスキーマとサーバー側の検証が一致する（DB の広告）', () => {
  test('エディターで選べる DB の広告がそのまま保存できる', async () => {
    const { getSchema } = await import('@tiptap/core');
    const { Node: PmNode } = await import('@tiptap/pm/model');
    const { magazineEditorExtensions } = await import('@/components/admin/magazine-editor/extensions');
    const schema = getSchema(magazineEditorExtensions({ adCatalog: [info({ tags: undefined })] }));
    const node = PmNode.fromJSON(schema, doc('justy', 'compact'));
    node.check();
    const r = validateArticleContent(node.toJSON());
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.doc.content[3].attrs).toEqual({ service: 'justy', format: 'compact', label: null });
  });
});

const req = (url: string, method: string, body?: unknown) =>
  new NextRequest(`http://localhost${url}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
const params = (id: number | string) => ({ params: Promise.resolve({ id: String(id) }) });

describe.skipIf(!hasPglite)('推し活アフィリエイト管理（分離DB・pglite）× マガジン', () => {
  type Pg = { query: (q: string, p?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };
  let pg: Pg;
  beforeAll(async () => {
    pg = ((await import('@/db/client')) as unknown as { __pg: Pg }).__pg;
    process.env.DATABASE_URL ??= 'postgres://isolated-test';
    const { POST } = await import('@/app/api/admin/db-init/route');
    const body = await (await POST()).json();
    expect(body.createErrors).toEqual([]);
    const list = await import('@/app/api/admin/oshikatsu-affiliates/route');
    await list.POST(req('/api/admin/oshikatsu-affiliates', 'POST', { presets: true }));
  });

  async function idOf(key: string): Promise<number> {
    return Number((await pg.query(`SELECT id FROM oshikatsu_affiliate_services WHERE service_key = $1`, [key])).rows[0].id);
  }
  async function addCreative(key: string, kind: 'text' | 'banner', adHtml: string) {
    const creatives = await import('@/app/api/admin/oshikatsu-affiliates/[id]/creatives/route');
    const res = await creatives.POST(req(`/api/admin/oshikatsu-affiliates/${await idOf(key)}/creatives`, 'POST', { name: `${key}-${kind}`, kind, adHtml }), params(await idOf(key)));
    expect(res.status).toBe(201);
  }
  async function setService(key: string, patch: Record<string, unknown>) {
    const one = await import('@/app/api/admin/oshikatsu-affiliates/[id]/route');
    const res = await one.PUT(req(`/api/admin/oshikatsu-affiliates/${await idOf(key)}`, "PUT", patch), params(await idOf(key)));
    expect(res.status).toBe(200);
  }

  test('初期状態（JUSTY 審査中・買取王子 ASP なし・推しトク/駿河屋 停止中）：公開用は空、管理用は状態つき', async () => {
    const { getPublicExternalAds, getAdminExternalAdCatalog } = await import('@/server/magazine/external-ads');
    const keys = ['kaitori_ouji', 'justy', 'oshitoku', 'surugaya'];
    expect(await getPublicExternalAds(keys)).toEqual({});
    const catalog = await getAdminExternalAdCatalog();
    expect(catalog.ok).toBe(true);
    const by = Object.fromEntries(catalog.ads.map((a) => [a.key, a]));
    expect(by.justy).toMatchObject({ name: 'JUSTY', categoryLabel: 'グッズ買取', status: 'not_approved', statusNote: '審査中', guidePath: '/oshikatsu/goods-buyback' });
    expect(by.kaitori_ouji).toMatchObject({ status: 'not_approved', statusNote: '未申請・ASPなし・未定' });
    expect(by.oshitoku).toMatchObject({ status: 'blocked', statusNote: expect.stringContaining('比較サイト') });
    expect(by.surugaya.status).toBe('blocked');
    expect(by.justy.description).toContain('宅配買取');
    for (const a of catalog.ads) expect(a.tags).toBeUndefined(); // 管理用には広告タグを含めない
  });

  test('JUSTY を承認・有効化し、テキストとバナーを登録すると表示される。無効にすると消える', async () => {
    const { getPublicExternalAds, getAdminExternalAdCatalog } = await import('@/server/magazine/external-ads');
    await addCreative('justy', 'text', A8_TEXT);
    expect(await getPublicExternalAds(['justy'])).toEqual({}); // 審査中・無効のまま
    await setService('justy', { partnershipStatus: 'approved' });
    expect(await getPublicExternalAds(['justy'])).toEqual({}); // 広告無効のまま
    expect((await getAdminExternalAdCatalog()).ads.find((a) => a.key === 'justy')?.status).toBe('disabled');
    await setService('justy', { isAdEnabled: true });
    let ads = await getPublicExternalAds(['justy']);
    expect(ads.justy).toMatchObject({ status: 'live', kinds: { text: true, banner: false }, tags: { text: A8_TEXT } });
    await addCreative('justy', 'banner', A8_BANNER);
    ads = await getPublicExternalAds(['justy']);
    expect(ads.justy.tags).toEqual({ text: A8_TEXT, banner: A8_BANNER }); // 1文字も変えない
    const catalog = await getAdminExternalAdCatalog();
    expect(catalog.ads.find((a) => a.key === 'justy')).toMatchObject({ status: 'live', kinds: { text: true, banner: true } });

    // 記事（本番）に出る
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VERCEL_ENV', 'production');
    expect(render(doc('justy', 'compact'), { externalAds: ads })).toContain(A8_TEXT);

    await setService('justy', { isAdEnabled: false });
    expect(await getPublicExternalAds(['justy'])).toEqual({});
  });

  test('幅の広いバナー（728×90）はマガジンでは使わない（縮小しない）。比較ページ用の関数の結果は変えない', async () => {
    const { getPublicExternalAds, getAdminExternalAdCatalog } = await import('@/server/magazine/external-ads');
    await setService('shimauma_plus', { partnershipStatus: 'approved', isAdEnabled: true });
    await addCreative('shimauma_plus', 'banner', A8_BANNER.replace('width="300" height="250"', 'width="728" height="90"'));
    expect(await getPublicExternalAds(['shimauma_plus'])).toEqual({});
    expect((await getAdminExternalAdCatalog()).ads.find((a) => a.key === 'shimauma_plus')).toMatchObject({ status: 'live', kinds: { text: false, banner: false } });
    const { getPublicOshikatsuAds } = await import('@/lib/oshikatsu-affiliate/store');
    expect(Object.keys(await getPublicOshikatsuAds(['shimauma_plus']))).toEqual(['shimauma_plus']); // グッズ制作比較ページは従来どおり
    await setService('shimauma_plus', { isAdEnabled: false });
  });

  test('推しトク・駿河屋は承認・有効・素材ありでも表示しない（停止設定を維持）', async () => {
    const { getPublicExternalAds, getAdminExternalAdCatalog } = await import('@/server/magazine/external-ads');
    for (const key of ['oshitoku', 'surugaya']) {
      await setService(key, { aspId: 'a8', partnershipStatus: 'approved', isAdEnabled: true });
      await addCreative(key, 'text', A8_TEXT);
    }
    expect(await getPublicExternalAds(['oshitoku', 'surugaya'])).toEqual({});
    const by = Object.fromEntries((await getAdminExternalAdCatalog()).ads.map((a) => [a.key, a]));
    expect([by.oshitoku.status, by.surugaya.status]).toEqual(['blocked', 'blocked']);
  });

  test('安全確認に通らないタグ（DB に直接入った場合も）は表示しない', async () => {
    const { getPublicExternalAds } = await import('@/server/magazine/external-ads');
    await setService('kaitori_ouji', { aspId: 'a8', partnershipStatus: 'approved', isAdEnabled: true });
    await pg.query(
      `INSERT INTO oshikatsu_affiliate_creatives (service_id, name, kind, ad_html) VALUES ($1, 'bad', 'text', $2)`,
      [await idOf('kaitori_ouji'), '<a href="https://evil.example.com/">x</a><script>alert(1)</script>'],
    );
    expect(await getPublicExternalAds(['kaitori_ouji'])).toEqual({});
  });

  test('グッズ買取比較ページ用の既存の関数は、これまでどおり1件だけ返す（仕様を変えていない）', async () => {
    const { getPublicOshikatsuAds } = await import('@/lib/oshikatsu-affiliate/store');
    await setService('justy', { isAdEnabled: true });
    const ads = await getPublicOshikatsuAds(['kaitori_ouji', 'justy', 'oshitoku', 'surugaya']);
    expect(Object.keys(ads)).toEqual(['justy']);
    expect(ads.justy.adHtml).toBe(A8_TEXT); // 表示順・登録順で先の素材（テキスト）
  });
});
