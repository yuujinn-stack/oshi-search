import { describe, expect, it } from 'vitest';
import type { RakutenItem } from '@/types/rakuten';
import { autoPickGoods, goodsCandidatesOf, goodsOfficialOf, isAutoPickable, manualPickGoods, rankGoodsCandidates } from '@/lib/goods-pick/core';
import { autoPickDiscovery, rankDiscoveryCandidates } from '@/lib/goods-pick/discovery';
import { GOODS_DISCOVERY_CATEGORY_PRIORITY, GOODS_DISCOVERY_COUNT } from '@/lib/goods-pick/labels';
import {
  GOODS_DISCOVERY_CTA,
  GOODS_DISCOVERY_SPEECH,
  SITE_TEMPLATE_IDS,
  estimateSiteSeconds,
  goodsDiscoveryWhoOf,
  buildSiteCaption,
  buildSitePlan,
  defaultSiteCtaKey,
  isGoodsTemplateId,
  isSaleSiteTemplateId,
  siteCtaOf,
  siteStepsFor,
  type GoodsPickItem,
  type SiteTarget,
} from '@/lib/video-site-reel';

// 推しグッズ発見3選（B案・site_goods_discovery）のサイト側と、A案・B案共通の公式性の確認

const ctx = { name: '佐野勇斗', groupName: 'M!LK', aliases: [], generation: '' };
let n = 0;
const item = (over: Partial<RakutenItem> & { title: string }): RakutenItem => {
  n++;
  return {
    id: over.id ?? `bk-${5000 + n}`,
    price: 3000,
    reviewCount: 0,
    reviewAverage: 0,
    imageUrl: '',
    itemUrl: over.itemUrl ?? `https://books.rakuten.co.jp/rb/${8000000 + n}/`,
    affiliateUrl: '',
    category: over.category ?? '写真集',
    relevanceScore: 0,
    ...over,
  };
};
function input(products: Partial<Record<RakutenItem['category'], RakutenItem[]>>) {
  const storedData = Object.fromEntries(Object.entries(products).map(([k, v]) => [k, { products: v }])) as Parameters<typeof goodsCandidatesOf>[0]['storedData'];
  const verdicts: Record<string, { verdict: string }> = {};
  for (const list of Object.values(products)) for (const p of list ?? []) verdicts[p.id] = { verdict: 'related' };
  return { storedData, verdicts, ctx, now: new Date('2026-11-26T00:00:00+09:00') };
}

describe('公式性（A案・B案共通）: 楽天ブックスで売られていることと公認は別', () => {
  it('写真集・カレンダー・グッズは著者名/アーティスト名が本人かグループのときだけ確認済み。CD・映像・雑誌は不要', () => {
    expect(goodsOfficialOf({ author: '佐野勇斗' }, '写真集', ctx)).toBe('confirmed');
    expect(goodsOfficialOf({ author: 'M！LK/アライ テツヤ' }, '写真集', ctx)).toBe('confirmed');
    expect(goodsOfficialOf({ author: '佐野 勇斗/アライ テツヤ' }, '写真集', ctx)).toBe('confirmed');
    expect(goodsOfficialOf({ author: 'アイドルLABO' }, '写真集', ctx)).toBe('unknown');
    expect(goodsOfficialOf({ author: '金子 健/Jr．倶楽部' }, '写真集', ctx)).toBe('unknown');
    expect(goodsOfficialOf({ author: '' }, 'カレンダー', ctx)).toBe('unknown');
    expect(goodsOfficialOf({}, 'CD・アルバム', ctx)).toBe('not_needed');
    expect(goodsOfficialOf({ author: 'ブラウンズブックス' }, '書籍・雑誌', ctx)).toBe('not_needed');
  });
  it('公式性を確認できない人物写真集は、楽天ブックスの商品でも A案・B案とも自動選定しない（候補＝手動には残す）', () => {
    const unofficial = item({ title: '佐野勇斗 お宝フォトBOOK', author: 'Jr．倶楽部' });
    const official = item({ title: '佐野勇斗写真集「Here, Now!」', author: '佐野勇斗' });
    const cd = item({ title: 'M!LK シングル', category: 'CD', id: 'cd-5901', artistName: 'M!LK' });
    const ranked = rankGoodsCandidates(goodsCandidatesOf(input({ 写真集: [unofficial, official], CD: [cd] })), false);
    const u = ranked.find((c) => c.id === unofficial.id)!;
    expect(u).toMatchObject({ trust: 'verified', official: 'unknown' });
    expect(isAutoPickable(u)).toBe(false);
    expect(autoPickGoods(ranked).map((c) => c.id)).not.toContain(unofficial.id);
    expect(autoPickDiscovery(ranked).map((c) => c.id)).not.toContain(unofficial.id);
    expect(autoPickGoods(ranked).map((c) => c.id)).toContain(official.id);
  });
});

describe('推しグッズ発見3選の商品選定（A案と基準を分ける）', () => {
  // M!LK（グループ）: CD 3枚・ライブ映像1・写真集2（公式）・書籍1・カレンダー（公式）
  // グループの候補はメンバー（ここでは佐野勇斗）ごとに読み込んでまとめる（goods-target.ts と同じ）
  const groupInput = (products: Partial<Record<RakutenItem['category'], RakutenItem[]>>) => input(products);
  const cds = [1, 2, 3].map((i) => item({ title: `M!LK シングル${i} (初回限定盤A CD＋Blu-ray)`, category: 'CD', id: `cd-61${i}`, artistName: 'M!LK' }));
  const live = item({ title: 'M!LK LIVE 2022 NEXT WINNER【Blu-ray】', category: 'Blu-ray・DVD', id: 'dv-17114929', itemUrl: 'https://books.rakuten.co.jp/rb/17114929/' });
  const photos = [1, 2].map((i) => item({ title: `M!LK 写真集 ${i}`, author: 'M!LK' }));
  const book = item({ title: 'Eye-Ai 2024年8月号【表紙:M!LK】', category: '写真集', author: 'Eye-Ai編集部' });
  const all = () => rankGoodsCandidates(goodsCandidatesOf(groupInput({ CD: cds, 'Blu-ray・DVD': [live], 写真集: [...photos, book] })), true);

  it('3件ちょうど・違う種類・A案の自動選定とできるだけ重ならない。B案の優先順位は写真集・書籍が先', () => {
    expect(GOODS_DISCOVERY_COUNT).toBe(3);
    expect(GOODS_DISCOVERY_CATEGORY_PRIORITY.slice(0, 2)).toEqual(['写真集', '書籍・雑誌']);
    const ranked = all();
    const a = autoPickGoods(ranked);
    const b = autoPickDiscovery(ranked);
    expect(b).toHaveLength(3);
    expect(new Set(b.map((c) => c.category)).size).toBe(3);
    const aIds = new Set(a.map((c) => c.id));
    // A案に入らなかった商品（CD の3枚目・雑誌）を先に選ぶ。3つ目の種類は A案と重なってもよい（関連の弱い商品では埋めない）
    expect(b.filter((c) => !aIds.has(c.id)).length).toBeGreaterThanOrEqual(2);
    expect(b.map((c) => c.id)).toContain(cds[2].id);
  });
  it('A案と重ならないことより関連・公式性が先: 関連の弱い商品・公式性が不明な商品では埋めない（3件未満は候補不足）', () => {
    const weak = item({ title: 'ある雑貨', category: 'グッズ', id: 'bk-6201' });
    const unofficial = item({ title: 'M!LK フォトレポート', author: 'アイドルLABO' });
    const ranked = rankGoodsCandidates(goodsCandidatesOf(groupInput({ CD: [cds[0]], 写真集: [unofficial], グッズ: [weak] })), true);
    const b = autoPickDiscovery(ranked);
    expect(b.map((c) => c.id)).toEqual([cds[0].id]); // 1件だけ（候補不足）
    // 並びでも使えない商品は後ろ（手動の候補には残る）
    const order = rankDiscoveryCandidates(ranked);
    expect(order[0].id).toBe(cds[0].id);
    expect(order.map((c) => c.id)).toContain(unofficial.id);
  });
  it('手動選択は3件ちょうど（候補の中から・選んだ順）', () => {
    const ranked = all();
    const ids = ranked.slice(0, 3).map((c) => c.id).reverse();
    const r = { min: GOODS_DISCOVERY_COUNT, max: GOODS_DISCOVERY_COUNT };
    const m = manualPickGoods(ranked, ids, r);
    expect(m.ok && m.picks.map((p) => p.id)).toEqual(ids);
    expect(manualPickGoods(ranked, ids.slice(0, 2), r).ok).toBe(false);
    expect(manualPickGoods(ranked, [...ids, ranked[3].id], r).ok).toBe(false);
  });
});

const PICKS: GoodsPickItem[] = [
  { id: 'd1', title: 'M!LK PHOTOBOOK', category: '写真集', url: 'https://books.rakuten.co.jp/rb/1/', feature: '限定カバー' },
  { id: 'd2', title: 'Time Capsule (初回限定盤 CD＋Blu-ray)', category: 'CD・アルバム', url: 'https://books.rakuten.co.jp/rb/2/', feature: '初回限定盤・CD＋Blu-ray' },
  { id: 'd3', title: '佐野勇斗カレンダー', category: 'カレンダー', url: 'https://books.rakuten.co.jp/rb/3/' },
];
const target = (picks = PICKS): SiteTarget => ({
  kind: 'group',
  name: 'M!LK',
  pagePath: '/groups/M!LK',
  goodsDiscovery: { picks, showProductImages: false, showPrice: false, prLabel: 'PR｜楽天アフィリエイト広告を含みます', layout: 'fullscreen', theme: 'pink' },
});
const readings = { fixed: { 'M!LK': 'みるく' }, registered: {} };

describe('推しグッズ発見3選のテンプレート・台本・投稿文', () => {
  it('テンプレートID は新規（重複なし）・常設（セールではない）・手順は3区間・締めは固定（discovery）', () => {
    expect(SITE_TEMPLATE_IDS.filter((id) => id === 'site_goods_discovery')).toHaveLength(1);
    expect(new Set(SITE_TEMPLATE_IDS).size).toBe(SITE_TEMPLATE_IDS.length);
    expect(isSaleSiteTemplateId('site_goods_discovery')).toBe(false);
    expect(isGoodsTemplateId('site_goods_discovery')).toBe(true);
    expect([...siteStepsFor('site_goods_discovery', 3)]).toEqual(['first', 'second', 'third']);
    expect(defaultSiteCtaKey('site_goods_discovery')).toBe('discovery');
    expect(siteCtaOf('site_goods_discovery', 'discovery')).toBe(GOODS_DISCOVERY_CTA);
    expect(siteCtaOf('site_goods_discovery', 'goods')).toBeNull();
    expect(siteCtaOf('site_goods_pick', 'discovery')).toBeNull();
    expect(siteCtaOf('site_person_search', 'discovery')).toBeNull();
  });
  it('冒頭の画面「{名前}推し／これ全部知ってる？／推しグッズ発見3選」・商品は種類と確認できた特徴・締めは Instagram の文・18〜20秒', () => {
    const plan = buildSitePlan({ templateId: 'site_goods_discovery', target: target(), cta: 'discovery', readings });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.segments.map((s) => s.id)).toEqual(['01-hook', '02-first', '03-second', '04-third', '05-cta']);
    expect(plan.segments[0].title).toBe('M!LK推し\nこれ全部知ってる？\n推しグッズ発見3選');
    expect(plan.lines[0].text).toBe('M!LK推し、これ全部知ってる？推しグッズ発見3選！');
    expect(plan.lines.slice(1, 4).map((l) => l.text)).toEqual(['まずは、限定カバーの写真集', '次は、Blu-ray付きのCD', '最後は、カレンダー']);
    for (const l of plan.lines) expect(l.kana).not.toMatch(/[一-龯A-Za-z0-9]/);
    expect(plan.segments[4]).toMatchObject({ title: '知らなかった推しグッズは\nあった？\n他のグッズもまとめてチェック！', sub: 'プロフィールのリンクから\nチェック！' });
    expect(plan.title).toBe('M!LK推し、これ全部知ってる？推しグッズ発見3選');
    expect(plan.totalSeconds).toBeGreaterThanOrEqual(18);
    expect(plan.totalSeconds).toBeLessThanOrEqual(20.5);
    // 商品名は画面だけ（小見出し）
    expect(plan.segments[1].label).toBe('① M!LK PHOTOBOOK');
  });
  it('確認できた名前を補った文（「〇〇の」）は、読み上げの目安に入るときに使う。画面の長さは同じ', () => {
    const picks: GoodsPickItem[] = [
      { ...PICKS[0], relation: 'グループの作品' },
      { ...PICKS[1], relation: 'グループの作品' },
      { ...PICKS[2], relation: '本人名入り', member: '山中柔太朗' },
    ];
    const r = { fixed: { 'M!LK': 'みるく', 山中柔太朗: 'やまなかじゅうたろう' }, registered: {} };
    const plan = buildSitePlan({ templateId: 'site_goods_discovery', target: target(picks), cta: 'discovery', readings: r });
    const base = buildSitePlan({ templateId: 'site_goods_discovery', target: target(), cta: 'discovery', readings: r });
    if (!plan.ok || !base.ok) throw new Error('plan');
    expect(plan.lines.slice(1, 4).map((l) => l.text)).toEqual(['まずは、M!LKの限定カバーの写真集', '次は、M!LKのBlu-ray付きのCD', '最後は、山中柔太朗のカレンダー']);
    expect(plan.lines[3].kana).toBe('さいごは、やまなかじゅうたろうのかれんだー');
    for (const l of plan.lines.slice(1, 4)) expect(estimateSiteSeconds(l.kana)).toBeLessThanOrEqual(GOODS_DISCOVERY_SPEECH.max);
    // 画面の長さ（区間）は補う前と同じ
    expect(plan.segments.map((s) => s.slotSeconds)).toEqual(base.segments.map((s) => s.slotSeconds));
    // 関連が分からない商品は補わない（推測しない）
    expect(base.lines[3].text).toBe('最後は、カレンダー');
    expect(goodsDiscoveryWhoOf({ relation: '期別の作品' }, { kind: 'group', name: 'M!LK' })).toBeNull();
    expect(goodsDiscoveryWhoOf({ relation: '本人名入り' }, { kind: 'person', name: '目黒蓮' })).toBe('目黒蓮');
  });
  it('登録した特徴（ライブ映像は掲載リストのその盤の特徴）は目安より少し長くても読む', () => {
    const picks: GoodsPickItem[] = [PICKS[0], PICKS[1], { id: 'dv-18221363', title: 'Snow Man Dome Tour 2024 RAYS', category: 'ライブDVD・Blu-ray', url: 'https://books.rakuten.co.jp/rb/18221363/' }];
    const plan = buildSitePlan({ templateId: 'site_goods_discovery', target: target(picks), cta: 'discovery', readings });
    if (!plan.ok) throw new Error('plan');
    expect(plan.lines[3].text).toBe('最後は、自身初の5大ドームツアー、全35曲');
    expect(plan.totalSeconds).toBeLessThanOrEqual(24);
  });
  it('3件でなければ作らない（候補不足）', () => {
    const plan = buildSitePlan({ templateId: 'site_goods_discovery', target: target(PICKS.slice(0, 2)), cta: 'discovery', readings });
    expect(plan.ok).toBe(false);
  });
  it('投稿文: 先頭に PR 表記・種類と商品名・締めの文。価格・セール・「激レア」等の断定なし', () => {
    const plan = buildSitePlan({ templateId: 'site_goods_discovery', target: target(), cta: 'discovery', readings });
    if (!plan.ok) throw new Error('plan');
    const c = buildSiteCaption({ templateId: 'site_goods_discovery', title: plan.title, target: target(), cta: 'discovery' });
    expect(c.split('\n')[0]).toBe('PR｜楽天アフィリエイト広告を含みます');
    expect(c).toContain('01/03【写真集】M!LK PHOTOBOOK');
    expect(c).toContain('知らなかった推しグッズはあった？他のグッズもまとめてチェック！');
    expect(c).toContain('#PR');
    for (const w of ['激レア', '入手困難', 'ファンでも知らない', 'セール', '¥', '円']) expect(c).not.toContain(w);
  });
});
