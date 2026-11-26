import { describe, expect, it } from 'vitest';
import type { RakutenItem } from '@/types/rakuten';
import { GOODS_PICK_MAX, autoPickGoods, goodsCandidatesOf, manualPickGoods, rankGoodsCandidates, type GoodsPickCandidate } from '@/lib/goods-pick/core';
import { GOODS_CATEGORY_KANA } from '@/lib/goods-pick/labels';
import {
  GOODS_PICK_CTA,
  SITE_MAX_SECONDS,
  SITE_TEMPLATE_IDS,
  SITE_TEMPLATE_SPECS,
  buildSiteCaption,
  buildSitePlan,
  defaultSiteCtaKey,
  isGoodsPickTemplateId,
  isSaleSiteTemplateId,
  siteCtaOf,
  siteStepsFor,
  type GoodsPickItem,
  type SiteTarget,
} from '@/lib/video-site-reel';
import { parseOshiSiteInput } from '@/lib/video-template-input';

// 推しグッズ5選（A案・site_goods_pick）のサイト側

const ctx = { name: '佐野勇斗', groupName: 'M!LK', aliases: [], generation: '' };
let n = 0;
const item = (over: Partial<RakutenItem> & { title: string }): RakutenItem => {
  n++;
  return {
    id: over.id ?? `bk-${1000 + n}`,
    price: 3000,
    reviewCount: 0,
    reviewAverage: 0,
    imageUrl: `https://thumbnail.image.rakuten.co.jp/@0_mall/book/cabinet/${n}.jpg?_ex=200x200`,
    itemUrl: over.itemUrl ?? `https://books.rakuten.co.jp/rb/${9000000 + n}/`,
    affiliateUrl: over.affiliateUrl ?? '',
    category: over.category ?? '写真集',
    relevanceScore: 0,
    ...over,
  };
};

function input(products: Partial<Record<RakutenItem['category'], RakutenItem[]>>, unrelated: string[] = []) {
  const storedData = Object.fromEntries(Object.entries(products).map(([k, v]) => [k, { products: v }])) as Parameters<typeof goodsCandidatesOf>[0]['storedData'];
  const verdicts: Record<string, { verdict: string }> = {};
  for (const list of Object.values(products)) for (const p of list ?? []) verdicts[p.id] = { verdict: unrelated.includes(p.id) ? 'unrelated' : 'related' };
  return { storedData, verdicts, ctx };
}

const PHOTO = item({ title: '佐野勇斗 1st写真集', category: '写真集' });
const CD = item({ title: 'M!LK シングル', category: 'CD', id: 'cd-1' });
const LIVE_BD = item({ title: 'M!LK LIVE 2022 NEXT WINNER【Blu-ray】', category: 'Blu-ray・DVD', id: 'dv-17114929', itemUrl: 'https://books.rakuten.co.jp/rb/17114929/' });
const LIVE_DVD_SAME = item({ title: 'M!LK LIVE 2022 NEXT WINNER（通常盤）【DVD】', category: 'Blu-ray・DVD', id: 'dv-17114931', itemUrl: 'https://books.rakuten.co.jp/rb/17114931/' });
const MOVIE = item({ title: '映画 佐野勇斗 主演【Blu-ray】', category: 'Blu-ray・DVD', id: 'dv-5555' });
const BOOK = item({ title: '佐野勇斗 表紙 雑誌', category: '本・雑誌' });
const GOODS = item({ title: '佐野勇斗 アクリルスタンド', category: 'グッズ', id: 'ic-shop:goods1', itemUrl: 'https://item.rakuten.co.jp/shop/goods1/' });

describe('商品の候補（公開条件・除外・種類の分け方）', () => {
  it('related の新品だけ。中古・公式を名乗る商品名・手作り品・楽天以外・無関係は除く', () => {
    const used = item({ title: '【中古】佐野勇斗 写真集', category: '写真集' });
    const official = item({ title: '佐野勇斗 公式グッズ タオル', category: 'グッズ', itemUrl: 'https://item.rakuten.co.jp/shop/x/' });
    const fan = item({ title: '佐野勇斗 名入れ うちわ', category: 'グッズ', itemUrl: 'https://item.rakuten.co.jp/shop/y/' });
    const notRakuten = item({ title: '佐野勇斗 写真集 B', category: '写真集', itemUrl: 'https://example.com/a' });
    const unrelated = item({ title: '別の人 写真集', category: '写真集' });
    const list = goodsCandidatesOf(input({ 写真集: [PHOTO, used, notRakuten, unrelated], グッズ: [official, fan, GOODS] }, [unrelated.id]));
    const ids = list.map((c) => c.id);
    expect(ids).toContain(PHOTO.id);
    expect(ids).toContain(GOODS.id);
    for (const x of [used, official, fan, notRakuten, unrelated]) expect(ids).not.toContain(x.id);
  });
  it('ライブDVD・Blu-ray は掲載リストの商品番号だけ（発売日・販売形態つき）。ほかの映像は「映像作品」。本・雑誌は「書籍・雑誌」', () => {
    const list = goodsCandidatesOf(input({ 写真集: [PHOTO], CD: [CD], 'Blu-ray・DVD': [LIVE_BD, MOVIE], '本・雑誌': [BOOK], グッズ: [GOODS] }));
    const by = Object.fromEntries(list.map((c) => [c.id, c]));
    expect(by[LIVE_BD.id]).toMatchObject({ category: 'ライブDVD・Blu-ray', title: 'M!LK LIVE 2022 NEXT WINNER', releaseDate: '2022-07-27', edition: 'Blu-ray 通常盤' });
    expect(by[MOVIE.id]).toMatchObject({ category: '映像作品（DVD・Blu-ray）', releaseDate: null, edition: null });
    expect(by[PHOTO.id].category).toBe('写真集');
    expect(by[BOOK.id].category).toBe('書籍・雑誌');
    expect(by[CD.id].category).toBe('CD・アルバム');
    expect(by[GOODS.id].category).toBe('関連グッズ');
    // 発売日は推測しない（ライブ映像特集以外は null）
    expect(by[PHOTO.id].releaseDate).toBeNull();
  });
});

describe('並び・重複・自動選定', () => {
  const all = () => goodsCandidatesOf(input({ 写真集: [PHOTO], CD: [CD], 'Blu-ray・DVD': [LIVE_BD, LIVE_DVD_SAME, MOVIE], '本・雑誌': [BOOK], グッズ: [GOODS] }));
  it('同じ公演のライブ映像の別の盤は1つだけ', () => {
    const ranked = rankGoodsCandidates(all(), false);
    expect(ranked.filter((c) => c.category === 'ライブDVD・Blu-ray')).toHaveLength(1);
    expect(new Set(ranked.map((c) => c.id)).size).toBe(ranked.length);
  });
  it('自動選定は最大5件・種類が偏らない（同じ種類は最大2件）', () => {
    const picks = autoPickGoods(rankGoodsCandidates(all(), false));
    expect(picks.length).toBeLessThanOrEqual(GOODS_PICK_MAX);
    expect(picks).toHaveLength(5);
    expect(new Set(picks.map((p) => p.category)).size).toBe(5);
  });
  it('候補が足りなくても関係の無い商品で埋めない', () => {
    const picks = autoPickGoods(rankGoodsCandidates(goodsCandidatesOf(input({ 写真集: [PHOTO], CD: [CD] })), false));
    expect(picks).toHaveLength(2);
  });
  it('グループが対象のときはグループの作品を先に', () => {
    const groupItem = item({ title: 'M!LK 写真集', category: '写真集' });
    const ranked = rankGoodsCandidates(goodsCandidatesOf(input({ 写真集: [PHOTO, groupItem] })), true);
    expect(ranked[0].id).toBe(groupItem.id);
  });
  it('手動選択: 候補の中から3〜5件・選んだ順。候補に無い・重複・数の範囲外は拒否', () => {
    const ranked = rankGoodsCandidates(all(), false);
    const ids = ranked.slice(0, 3).map((c) => c.id).reverse();
    const m = manualPickGoods(ranked, ids);
    expect(m.ok && m.picks.map((p) => p.id)).toEqual(ids);
    expect(manualPickGoods(ranked, [ids[0], ids[1]]).ok).toBe(false);
    expect(manualPickGoods(ranked, [ids[0], ids[0], ids[1]]).ok).toBe(false);
    expect(manualPickGoods(ranked, [...ids.slice(0, 2), 'no-such']).ok).toBe(false);
  });
});

const PICKS = (k: number): GoodsPickItem[] =>
  (['写真集', 'CD・アルバム', 'ライブDVD・Blu-ray', '関連グッズ', '書籍・雑誌'] as const).slice(0, k).map((category, i) => ({ id: `p${i}`, title: `商品${i + 1}`, category, url: `https://books.rakuten.co.jp/rb/${i}/` }));
const target = (k: number, kind: 'person' | 'group' = 'person'): SiteTarget => ({
  kind,
  name: kind === 'person' ? '佐野勇斗' : 'M!LK',
  pagePath: kind === 'person' ? '/person/x' : '/groups/M!LK',
  goodsPick: { picks: PICKS(k), showProductImages: false, showPrice: false, prLabel: 'PR｜楽天アフィリエイト広告を含みます', layout: 'fullscreen' },
});
const readings = { fixed: { 佐野勇斗: 'さのはやと', 'M!LK': 'みるく' }, registered: {} };

describe('テンプレート・台本', () => {
  it('site_goods_pick はサイト誘導リールの ID（既存と重複なし・セールではない）', () => {
    expect(SITE_TEMPLATE_IDS.filter((x) => x === 'site_goods_pick')).toHaveLength(1);
    expect(isGoodsPickTemplateId('site_goods_pick')).toBe(true);
    expect(isSaleSiteTemplateId('site_goods_pick')).toBe(false);
    expect(SITE_TEMPLATE_SPECS.site_goods_pick.name).toBe('推しグッズ5選');
    expect(siteStepsFor('site_goods_pick', 5)).toEqual(['first', 'second', 'third', 'fourth', 'fifth']);
    expect(siteStepsFor('site_goods_pick', 3)).toHaveLength(3);
  });
  it('5件: 冒頭「{名前}推し必見！／チェックしたい推しグッズ5選／あなたはいくつ持ってる？」→ 5区間 → 締め・24秒以内', () => {
    const plan = buildSitePlan({ templateId: 'site_goods_pick', target: target(5), cta: 'goods', readings });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.segments.map((s) => s.id)).toEqual(['01-hook', '02-first', '03-second', '04-third', '05-fourth', '06-fifth', '07-cta']);
    expect(plan.segments[0].title).toBe('佐野勇斗推し必見！\nチェックしたい推しグッズ5選\nあなたはいくつ持ってる？');
    expect(plan.lines[0]).toMatchObject({ text: '佐野勇斗推し必見！チェックしたい推しグッズ5選！', kana: 'さのはやとおしひっけん！ちぇっくしたいおしぐっずごせん！' });
    expect(plan.lines[1]).toMatchObject({ text: '1つ目は、写真集', kana: 'ひとつめは、しゃしんしゅう' });
    expect(plan.lines[5].text).toBe('最後は、書籍・雑誌');
    expect(plan.segments[1].label).toBe('① 商品1');
    expect(plan.lines[6].text).toBe('気になる推しグッズは、推しサーチでまとめてチェック！');
    expect(plan.segments[6]).toMatchObject({ title: '気になる推しグッズは\n推しサーチで\nまとめてチェック！', sub: 'プロフィールのリンクから\nチェック！' });
    expect(plan.title).toBe('佐野勇斗推し必見！チェックしたい推しグッズ5選');
    expect(plan.unresolved).toEqual([]);
    expect(plan.totalSeconds).toBeLessThanOrEqual(SITE_MAX_SECONDS);
  });
  it('3件は「3選」。2件・6件は作らない', () => {
    const p3 = buildSitePlan({ templateId: 'site_goods_pick', target: target(3, 'group'), cta: 'goods', readings });
    expect(p3.ok && p3.lines[0].text).toBe('M!LK推し必見！チェックしたい推しグッズ3選！');
    expect(buildSitePlan({ templateId: 'site_goods_pick', target: target(2), cta: 'goods', readings }).ok).toBe(false);
  });
  it('種類の読みはすべて定義済み', () => {
    for (const v of Object.values(GOODS_CATEGORY_KANA)) expect(v).toMatch(/^[ぁ-んー、]+$/);
  });
  it('締めは固定（goods だけ）。ほかのテンプレートは goods を使えない', () => {
    expect(defaultSiteCtaKey('site_goods_pick')).toBe('goods');
    expect(siteCtaOf('site_goods_pick', 'goods')).toEqual(GOODS_PICK_CTA);
    expect(siteCtaOf('site_goods_pick', 'profile')).toBeNull();
    expect(siteCtaOf('site_person_search', 'goods')).toBeNull();
    expect(siteCtaOf('site_live_history', 'goods')).toBeNull();
  });
  it('投稿文: 先頭に PR 表記・種類と商品名・URL とセール/価格の文言なし', () => {
    const c = buildSiteCaption({ templateId: 'site_goods_pick', title: '佐野勇斗推し必見！チェックしたい推しグッズ5選', target: target(5), cta: 'goods' });
    expect(c.split('\n')[0]).toBe('PR｜楽天アフィリエイト広告を含みます');
    expect(c).toContain('01/05【写真集】商品1');
    expect(c).toContain('#PR');
    expect(c).not.toMatch(/https?:\/\//);
    for (const w of ['セール', '割引', '¥', '円', '最安']) expect(c).not.toContain(w);
  });
  it('入力: 手動で選んだ商品ID（最大5件）を受け付ける', () => {
    const x = parseOshiSiteInput({ version: 1, siteSelection: { kind: 'person', name: '佐野勇斗', productIds: ['a', 'b', 'c'] }, cta: { key: 'goods' }, lines: [{ id: '01-hook', text: 'a', kana: 'あ' }, { id: '02-first', text: 'b', kana: 'い' }, { id: '03-cta', text: 'c', kana: 'う' }] });
    expect(x.siteSelection.productIds).toEqual(['a', 'b', 'c']);
    expect(x.cta.key).toBe('goods');
    expect(() => parseOshiSiteInput({ version: 1, siteSelection: { kind: 'person', name: '佐野勇斗', productIds: ['1', '2', '3', '4', '5', '6'] }, cta: { key: 'goods' }, lines: [] })).toThrow();
  });
});

// 型の確認用（自動選定の戻り値は候補と同じ形）
const _typecheck: GoodsPickCandidate[] = [];
void _typecheck;
