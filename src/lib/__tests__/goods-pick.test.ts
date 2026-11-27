import { describe, expect, it } from 'vitest';
import type { RakutenItem } from '@/types/rakuten';
import { GOODS_PICK_MAX, autoPickGoods, goodsCandidateList, goodsCandidatesOf, goodsFeatureOf, goodsWorkKey, isPastCalendar, manualPickGoods, rankGoodsCandidates, type GoodsPickCandidate } from '@/lib/goods-pick/core';
import { GOODS_CATEGORY_KANA, GOODS_CATEGORY_PRIORITY, goodsFeatureNarration } from '@/lib/goods-pick/labels';
import {
  GOODS_PICK_CTA,
  GOODS_PICK_SPEECH,
  SITE_MAX_SECONDS,
  SITE_TEMPLATE_IDS,
  SITE_TEMPLATE_SPECS,
  buildSiteCaption,
  buildSitePlan,
  defaultSiteCtaKey,
  estimateSiteSeconds,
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

// 本人が著者の写真集（公式性を確認できる）
const PHOTO = item({ title: '佐野勇斗 1st写真集', category: '写真集', author: '佐野勇斗' });
const CD = item({ title: 'M!LK シングル', category: 'CD', id: 'cd-1' });
const LIVE_BD = item({ title: 'M!LK LIVE 2022 NEXT WINNER【Blu-ray】', category: 'Blu-ray・DVD', id: 'dv-17114929', itemUrl: 'https://books.rakuten.co.jp/rb/17114929/' });
const LIVE_DVD_SAME = item({ title: 'M!LK LIVE 2022 NEXT WINNER（通常盤）【DVD】', category: 'Blu-ray・DVD', id: 'dv-17114931', itemUrl: 'https://books.rakuten.co.jp/rb/17114931/' });
const MOVIE = item({ title: '映画 佐野勇斗 主演【Blu-ray】', category: 'Blu-ray・DVD', id: 'dv-5555' });
const BOOK = item({ title: '佐野勇斗 表紙 雑誌', category: '本・雑誌' });
// 楽天ブックス（正規流通）のグッズ。楽天市場のほかの店のグッズは公式か確認できないため候補に出さない
const GOODS = item({ title: '佐野勇斗 アクリルスタンド', category: 'グッズ', id: 'bk-goods1', author: '佐野勇斗' });
const SHOP_GOODS = item({ title: '佐野勇斗 アクリルスタンド B', category: 'グッズ', id: 'ic-shop:goods1', itemUrl: 'https://item.rakuten.co.jp/shop/goods1/', shopName: 'どこかの店' });

describe('商品の候補（公開条件・除外・種類の分け方）', () => {
  it('related の新品だけ。中古・公式を名乗る商品名・手作り品・楽天以外・無関係・楽天ブックス以外の店のグッズは除く', () => {
    const used = item({ title: '【中古】佐野勇斗 写真集', category: '写真集' });
    const official = item({ title: '佐野勇斗 公式グッズ タオル', category: 'グッズ', itemUrl: 'https://item.rakuten.co.jp/shop/x/' });
    const fan = item({ title: '佐野勇斗 名入れ うちわ', category: 'グッズ', itemUrl: 'https://item.rakuten.co.jp/shop/y/' });
    const notRakuten = item({ title: '佐野勇斗 写真集 B', category: '写真集', itemUrl: 'https://example.com/a' });
    const unrelated = item({ title: '別の人 写真集', category: '写真集' });
    const list = goodsCandidatesOf(input({ 写真集: [PHOTO, used, notRakuten, unrelated], グッズ: [official, fan, GOODS, SHOP_GOODS] }, [unrelated.id]));
    const ids = list.map((c) => c.id);
    expect(ids).toContain(PHOTO.id);
    expect(ids).toContain(GOODS.id);
    for (const x of [used, official, fan, notRakuten, unrelated, SHOP_GOODS]) expect(ids).not.toContain(x.id);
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
  it('読み上げが短すぎる商品だけ確認できた名前を補う（B案と同じ方法・GOODS_PICK_SPEECH）。長い文・関連が分からない商品はそのまま。画面の長さは同じ', () => {
    const t = target(5);
    const picks = t.goodsPick!.picks.map((p, i) => (i === 4 ? { ...p, relation: '本人名入り' as const } : i === 1 ? { ...p, relation: 'グループの作品' as const } : p));
    const padded = { ...t, goodsPick: { ...t.goodsPick!, picks } };
    const plan = buildSitePlan({ templateId: 'site_goods_pick', target: padded, cta: 'goods', readings });
    const base = buildSitePlan({ templateId: 'site_goods_pick', target: t, cta: 'goods', readings });
    if (!plan.ok || !base.ok) throw new Error('plan');
    expect(plan.lines[5]).toMatchObject({ text: '最後は、佐野勇斗の書籍・雑誌', kana: 'さいごは、さのはやとのしょせき、ざっし' });
    expect(estimateSiteSeconds(plan.lines[5].kana)).toBeGreaterThanOrEqual(GOODS_PICK_SPEECH.min);
    expect(estimateSiteSeconds(plan.lines[5].kana)).toBeLessThanOrEqual(GOODS_PICK_SPEECH.max);
    // 人物が対象のときグループの作品は名前を補わない（推測しない）。関連が無い商品もそのまま
    expect(plan.lines[2].text).toBe('2つ目は、CD・アルバム');
    expect(plan.lines.slice(1, 5).map((l) => l.text)).toEqual(base.lines.slice(1, 5).map((l) => l.text));
    expect(plan.segments.map((s) => s.slotSeconds)).toEqual(base.segments.map((s) => s.slotSeconds));
    expect(plan.totalSeconds).toBeLessThanOrEqual(SITE_MAX_SECONDS);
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

describe('A案の改善（同じ作品のまとめ・信頼性・関連の強さ・優先順位・特徴）', () => {
  const g = (title: string, over: Partial<RakutenItem> = {}) => item({ title, ...over });
  it('同じ作品の名前: 盤・形式・特典・セット・販売ページ違いはまとめ、別の作品・別の年・別の巻はまとめない', () => {
    const k = goodsWorkKey;
    // Snow Man の Mania（初回盤/通常盤・DVD/Blu-ray・セット・特典）
    expect(k('【先着特典】Snow Man LIVE TOUR 2021 Mania(初回盤DVD)(スノインザボックスケース)')).toBe(k('Snow Man LIVE TOUR 2021 Mania'));
    expect(k('【先着特典】Snow Man LIVE TOUR 2021 Mania(通常盤Blu-ray)【Blu-ray】(A5サイズ スノマニアクリアファイル)')).toBe(k('Snow Man LIVE TOUR 2021 Mania'));
    expect(k('Snow Man LIVE TOUR 2021 Mania(初回盤＋通常盤 Blu-rayセット)【Blu-ray】')).toBe(k('Snow Man LIVE TOUR 2021 Mania'));
    // M!LK の写真集（特典付き・アクセント記号の違い）
    expect(k('【楽天ブックス限定特典】M!LK PHOTOBOOK　M!LK à la mode(メンバー集合ポストカード)')).toBe(k('M!LK PHOTOBOOK　M!LK a la mode'));
    // 盤の後ろの特典の名前・両A面の順番違い
    expect(k('【先着特典】Snow Mania S1 (初回盤A 2CD＋Blu-ray)(Snow Man CATALOGUE 2020-2025)')).toBe(k('Snow Mania S1 (通常盤)'));
    expect(k('BREAKOUT / 君は僕のもの (初回盤A CD＋DVD) (特典なし)')).toBe(k('君は僕のもの / BREAKOUT (初回盤B CD＋DVD) (特典なし)'));
    // まとめない: 別の年・別の巻・続編・別の作品
    expect(k('佐野勇斗カレンダー（2018．04-2019．03）')).not.toBe(k('佐野勇斗カレンダー（2024）'));
    expect(k('Snow Man 目黒蓮 Photo Story')).not.toBe(k('Snow Man 目黒蓮 Photo Story 2'));
    expect(k('Eye-Ai 2023年12月号【表紙:京本大我(SixTONES)】')).not.toBe(k('Eye-Ai 2024年8月号【表紙:田中樹(SixTONES)】'));
    expect(k('Snow Man LIVE TOUR 2021 Mania')).not.toBe(k('Snow Man LIVE TOUR 2022 Labo.'));
  });
  it('同じ作品は1件にまとめ、代表は掲載リストの盤 → 単品（セットでない）。まとめた数を残す', () => {
    const set = g('M!LK LIVE 2022 NEXT WINNER(初回盤＋通常盤 Blu-rayセット)【Blu-ray】', { category: 'Blu-ray・DVD', id: 'dv-9001' });
    const ranked = rankGoodsCandidates(goodsCandidatesOf(input({ 'Blu-ray・DVD': [set, LIVE_BD, LIVE_DVD_SAME] })), true);
    expect(ranked).toHaveLength(1);
    expect(ranked[0]).toMatchObject({ id: LIVE_BD.id, category: 'ライブDVD・Blu-ray', variants: 3 });
    const a = g('【楽天ブックス限定特典】M!LK PHOTOBOOK　M!LK à la mode(メンバー集合ポストカード)');
    const b = g('M!LK PHOTOBOOK　M!LK a la mode');
    expect(rankGoodsCandidates(goodsCandidatesOf(input({ 写真集: [a, b] })), true)).toHaveLength(1);
    // 公式の複数形態セットしか無い作品は一律に除外しない（セットのまま候補に残る）
    const onlySet = g('LOVE TRIGGER / We’ll go together (初回盤A＋初回盤B＋通常盤セット)', { category: 'CD', id: 'cd-9002', artistName: 'M!LK' });
    expect(rankGoodsCandidates(goodsCandidatesOf(input({ CD: [onlySet] })), true).map((c) => c.id)).toEqual(['cd-9002']);
  });
  it('信頼性: 楽天ブックス以外の店の CD・映像・本は候補（手動）には残すが自動選定しない', () => {
    const shopCd = g('M!LK アルバム', { category: 'CD', id: 'ic-shop:cd1', itemUrl: 'https://item.rakuten.co.jp/shop/cd1/', shopName: 'どこかの店' });
    const ranked = rankGoodsCandidates(goodsCandidatesOf(input({ CD: [shopCd, CD], 写真集: [PHOTO] })), false);
    expect(ranked.find((c) => c.id === shopCd.id)).toMatchObject({ trust: 'unverified' });
    expect(autoPickGoods(ranked).map((c) => c.id)).not.toContain(shopCd.id);
  });
  it('関連の強さ: グループが対象ならメンバー個人の商品は後ろ・合計2件・1人1件。名前の無い商品は自動選定しない。アーティスト名がグループならグループの作品', () => {
    const group = (title: string, over: Partial<RakutenItem> = {}) => g(title, over);
    const groupCd = group('LOVE ENG!NE (通常盤)(＜佐野勇斗デザイン絵柄＞オリジナルステッカー)', { category: 'CD', id: 'cd-9101', artistName: 'M!LK' });
    const groupPhoto = group('M!LK PHOTOBOOK 2', {});
    const sanoPhoto = group('佐野勇斗 写真集 X');
    const sanoCal = group('佐野勇斗カレンダー 2026.4-2027.3', { category: 'グッズ' });
    const noName = group('ある映画【Blu-ray】', { category: 'Blu-ray・DVD', id: 'dv-9102' });
    const list = goodsCandidatesOf(input({ CD: [groupCd], 写真集: [groupPhoto, sanoPhoto], グッズ: [sanoCal], 'Blu-ray・DVD': [noName] }));
    const ranked = rankGoodsCandidates(list, true);
    expect(ranked.find((c) => c.id === groupCd.id)).toMatchObject({ relation: 'グループの作品', strength: 'strong' });
    expect(ranked.find((c) => c.id === noName.id)).toMatchObject({ strength: 'weak' });
    const picks = autoPickGoods(ranked);
    expect(picks.map((c) => c.id)).not.toContain(noName.id);
    expect(picks.filter((c) => c.strength === 'member').length).toBeLessThanOrEqual(1); // 同じメンバー（佐野勇斗）は1件
    // 並びはグループの作品が先
    expect(ranked.findIndex((c) => c.id === groupPhoto.id)).toBeLessThan(ranked.findIndex((c) => c.id === sanoPhoto.id));
    // 空白入りの本人名（「目黒 蓮」）も本人名入り
    const meguro = { name: '目黒蓮', groupName: 'Snow Man', aliases: [], generation: '' };
    const mag = g('BARFOUT! 2023年3月号 Volume 330　目黒 蓮（Snow Man）');
    const r2 = rankGoodsCandidates(goodsCandidatesOf({ ...input({ 写真集: [mag] }), ctx: meguro }), true);
    expect(r2[0]).toMatchObject({ relation: '本人名入り', strength: 'member', category: '書籍・雑誌' });
  });
  it('種類: カレンダー・雑誌は商品名の明示的な語のときだけ。過去の年のカレンダーは外す。優先順位は1か所の配列', () => {
    expect(GOODS_CATEGORY_PRIORITY.slice(0, 3)).toEqual(['ライブDVD・Blu-ray', 'CD・アルバム', '写真集']);
    const now = new Date('2026-11-26T00:00:00+09:00');
    expect(isPastCalendar('佐野勇斗カレンダー（2018．04-2019．03）', now)).toBe(true);
    // 期間が明記されたものは終わりの年月で判定（2026.3 終わり → 2026年11月には期限切れ）
    expect(isPastCalendar('佐野勇斗カレンダー 2025.4-2026.3（通常版）', now)).toBe(true);
    expect(isPastCalendar('【楽天ブックス限定特典】佐野勇斗カレンダー2026.4-2027.3（通常版）', now)).toBe(false);
    expect(isPastCalendar('佐野勇斗カレンダー 2026.4-2026.11', now)).toBe(false);
    expect(isPastCalendar('佐野勇斗カレンダー 2023.04-2024.03', now)).toBe(true);
    expect(isPastCalendar('佐野勇斗カレンダー（2026）', now)).toBe(false);
    expect(isPastCalendar('佐野勇斗カレンダー', now)).toBe(false);
    const cal = g('佐野勇斗カレンダー 2026.4-2027.3', { category: 'グッズ' });
    const oldCal = g('佐野勇斗カレンダー（2018．04-2019．03）', { category: 'グッズ' });
    const mag = g('Eye-Ai 2024年8月号【表紙:佐野勇斗】');
    const photoVol = g('佐野勇斗写真集 Vol.2');
    const list = goodsCandidatesOf({ ...input({ グッズ: [cal, oldCal], 写真集: [mag, photoVol] }), now });
    const by = Object.fromEntries(list.map((c) => [c.id, c]));
    expect(by[cal.id].category).toBe('カレンダー');
    expect(by[oldCal.id]).toBeUndefined();
    expect(by[mag.id].category).toBe('書籍・雑誌');
    expect(by[photoVol.id].category).toBe('写真集');
  });
  it('優先順位: 同じ強さなら ライブ → CD → 写真集 の順。種類を散らすために関連の弱い商品を選ばない', () => {
    const live = LIVE_BD;
    const cd = g('M!LK シングル2', { category: 'CD', id: 'cd-9201', artistName: 'M!LK' });
    const photo = g('M!LK 写真集 3', { author: 'M!LK' });
    const weakGoods = g('ある雑貨', { category: 'グッズ', id: 'bk-9202' });
    const ranked = rankGoodsCandidates(goodsCandidatesOf(input({ 'Blu-ray・DVD': [live], CD: [cd], 写真集: [photo], グッズ: [weakGoods] })), true);
    expect(ranked.slice(0, 3).map((c) => c.category)).toEqual(['ライブDVD・Blu-ray', 'CD・アルバム', '写真集']);
    const picks = autoPickGoods(ranked);
    expect(picks.map((c) => c.id)).not.toContain(weakGoods.id);
    expect(picks).toHaveLength(3); // 3件のまま（埋めない）
  });
  it('特徴: 商品名に明示された語だけ（初回盤・枚数・CD＋映像・フォトブック付き）。セットは決めない。読み上げは用意した語だけ', () => {
    expect(goodsFeatureOf('Snow Man ASIA TOUR 2D.2D.(DVD4枚組 初回盤)')).toBe('初回盤・DVD4枚組');
    expect(goodsFeatureOf('MILESixTONES -Best Tracks- (初回盤A 2CD＋Blu-ray)')).toBe('初回盤A・2CD＋Blu-ray');
    expect(goodsFeatureOf('Juvenilizm-青春主義ー (初回限定盤 CD＋フォトブック)')).toBe('初回限定盤・フォトブック付き');
    expect(goodsFeatureOf('M!LK PHOTOBOOK')).toBeNull();
    expect(goodsFeatureOf('X (初回盤A＋初回盤B＋通常盤セット)')).toBeNull();
    expect(goodsFeatureNarration('初回盤A・2CD＋Blu-ray')).toEqual({ text: '初回盤', kana: 'しょかいばん' });
    expect(goodsFeatureNarration('初回限定盤・フォトブック付き')).toEqual({ text: '初回限定盤', kana: 'しょかいげんていばん' });
    expect(goodsFeatureNarration('通常盤')).toBeNull();
    expect(goodsFeatureNarration('DVD4枚組')).toBeNull();
  });
  it('販売終了の確認済み（Redis の値から作る unavailableIds）・価格の確認待ちの商品は候補・自動選定に出さない（Redis が無いときは空で従来どおり）', () => {
    const ended = g('M!LK 写真集 販売終了');
    const review = g('M!LK 写真集 確認待ち');
    const base = input({ 写真集: [PHOTO, ended, review] });
    const ids = goodsCandidatesOf({ ...base, unavailableIds: new Set([ended.id]), priceReviewIds: new Set([review.id]) }).map((c) => c.id);
    expect(ids).toEqual([PHOTO.id]);
    expect(goodsCandidatesOf({ ...base, unavailableIds: new Set() }).map((c) => c.id)).toHaveLength(3);
  });
  it('管理画面の候補: 自動選定を必ず含み、1つの種類で埋まらない（種類ごとに4件まで）', () => {
    const cds = Array.from({ length: 12 }, (_, i) => g(`M!LK シングル${i + 10}`, { category: 'CD', id: `cd-93${i}`, artistName: 'M!LK' }));
    const photos = Array.from({ length: 3 }, (_, i) => g(`M!LK 写真集 ${i + 10}`));
    const ranked = rankGoodsCandidates(goodsCandidatesOf(input({ CD: cds, 写真集: photos })), true);
    const auto = autoPickGoods(ranked);
    const list = goodsCandidateList(ranked, auto, 8);
    for (const a of auto) expect(list).toContain(a);
    expect(list.filter((c) => c.category === '写真集')).toHaveLength(3);
    expect(list).toHaveLength(8);
  });
  it('台本: 確認できた特徴は最大2件まで読む（尺を24秒以内に）', () => {
    const picks: GoodsPickItem[] = (['CD・アルバム', 'CD・アルバム', '写真集', '映像作品（DVD・Blu-ray）', '書籍・雑誌'] as const).map((category, i) => ({
      id: `f${i}`,
      title: `商品${i + 1}`,
      category,
      url: `https://books.rakuten.co.jp/rb/${i}/`,
      ...(i !== 2 ? { feature: '初回盤A・2CD＋Blu-ray' } : {}),
    }));
    const t: SiteTarget = { kind: 'person', name: '佐野勇斗', pagePath: '/person/x', goodsPick: { picks, showProductImages: false, showPrice: false, prLabel: 'PR｜楽天アフィリエイト広告を含みます', layout: 'fullscreen' } };
    const plan = buildSitePlan({ templateId: 'site_goods_pick', target: t, cta: 'goods', readings: { fixed: { 佐野勇斗: 'さのはやと' }, registered: {} } });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    const steps = plan.lines.slice(1, -1).map((l) => l.text);
    expect(steps[0]).toBe('1つ目は、初回盤のCD・アルバム');
    expect(steps[1]).toBe('2つ目は、初回盤のCD・アルバム');
    expect(steps[3]).toBe('4つ目は、映像作品（DVD・Blu-ray）');
    expect(plan.lines[1].kana).toBe('ひとつめは、しょかいばんのしーでぃー、あるばむ');
    expect(plan.totalSeconds).toBeLessThanOrEqual(SITE_MAX_SECONDS);
  });
});
