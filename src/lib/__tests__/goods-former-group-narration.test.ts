import { describe, expect, it } from 'vitest';
import { isCurrentGroupEra, isLiveOrMusicVideoTitle, matchGoodsWork, type GoodsMembershipRow, type GoodsWorkRow } from '../goods-pick/work-facts';
import { goodsCandidatesOf, rankGoodsCandidates } from '../goods-pick/core';
import { buildSitePlan, goodsDiscoveryWhoOf, type GoodsPickItem, type SiteTarget } from '../video-site-reel';
import type { RakutenItem } from '@/types/rakuten';

// Task 238 追加: 以前の所属グループの作品・ライブ映像を、現在のグループの作品・ドラマとして紹介しない
// 例: Number_i（平野紫耀・神宮寺勇太・岸優太）の候補に King & Prince 時代の商品が入る。作品データでは KP のライブ映像が type=tv

const NUMBER_I = ['岸優太', '平野紫耀', '神宮寺勇太'];
const KP_CONCERT = 'King & Prince First Concert Tour 2018';
const rows: GoodsWorkRow[] = [
  ...NUMBER_I.map((p) => ({ id: 'csv-tv-kp2018', personName: p, title: KP_CONCERT, type: 'tv', releaseYear: 2018 })),
  ...NUMBER_I.map((p) => ({ id: 'tv-kp-drama', personName: p, title: 'KPドラマ', type: 'tv', releaseYear: 2019 })),
  ...NUMBER_I.map((p) => ({ id: 'tv-ni-drama', personName: p, title: 'ナンバーアイドラマ', type: 'tv', releaseYear: 2025 })),
  ...NUMBER_I.map((p) => ({ id: 'tv-nodate', personName: p, title: '年不明ドラマ', type: 'tv', releaseYear: null })),
];
const memberships: GoodsMembershipRow[] = NUMBER_I.flatMap((p) => [
  { personName: p, groupName: 'King & Prince', joinedAt: '2018-01-17', leftAt: '2023-05-22' },
  { personName: p, groupName: 'Number_i', joinedAt: null, leftAt: null },
]);
const era = { targetGroup: 'Number_i', memberships };

describe('ライブ・コンサート映像を映画・ドラマとして紹介しない', () => {
  it('ライブ・ツアー・MV集の名前を判定する（分からないものは当てはまらない）', () => {
    expect(isLiveOrMusicVideoTitle('King & Prince First Concert Tour 2018(通常盤)【Blu-ray】')).toBe(true);
    expect(isLiveOrMusicVideoTitle('Snow Man LIVE TOUR 2022 Labo.')).toBe(true);
    expect(isLiveOrMusicVideoTitle('SixTONES Dome Tour 2024')).toBe(true);
    expect(isLiveOrMusicVideoTitle('ライブ映像 2023')).toBe(true);
    expect(isLiveOrMusicVideoTitle('Number_i Music Video Collection')).toBe(true);
    expect(isLiveOrMusicVideoTitle('silent -ディレクターズカット版ー Blu-ray BOX')).toBe(false);
    expect(isLiveOrMusicVideoTitle('映画「おそ松さん」 DVD通常版')).toBe(false);
    expect(isLiveOrMusicVideoTitle('オリバー')).toBe(false);
  });

  it('作品データで tv と登録されたライブ映像は、グループでも人物でも結びつけない', () => {
    expect(matchGoodsWork(`${KP_CONCERT}(通常盤)【Blu-ray】`, rows, NUMBER_I, true, era)).toBeNull();
    expect(matchGoodsWork(`${KP_CONCERT}(通常盤)【Blu-ray】`, rows, ['平野紫耀'], false)).toBeNull();
    // 商品名にライブの語が無くても、作品データの作品名がライブなら結びつけない
    const r2: GoodsWorkRow[] = [{ id: 'x', personName: '平野紫耀', title: 'ABC LIVE', type: 'tv', releaseYear: 2020 }];
    expect(matchGoodsWork('ABC【Blu-ray】', [...r2, { id: 'y', personName: '平野紫耀', title: 'ABC', type: 'tv', releaseYear: 2020 }], ['平野紫耀'], false)).toMatchObject({ kind: 'tv' });
    expect(matchGoodsWork('ABC LIVE【Blu-ray】', r2, ['平野紫耀'], false)).toBeNull();
  });
});

describe('「{グループ}全員出演」は現在のグループの時期の作品だけ', () => {
  it('所属履歴で判定する（以前のグループの時期・年不明・履歴を読めない → 断定しない）', () => {
    expect(isCurrentGroupEra(2025, NUMBER_I, memberships, 'Number_i')).toBe(true);
    expect(isCurrentGroupEra(2023, NUMBER_I, memberships, 'Number_i')).toBe(false);
    expect(isCurrentGroupEra(2019, NUMBER_I, memberships, 'Number_i')).toBe(false);
    expect(isCurrentGroupEra(null, NUMBER_I, memberships, 'Number_i')).toBe(false);
    expect(isCurrentGroupEra(2025, NUMBER_I, null, 'Number_i')).toBe(false);
    // ほかのグループの所属歴が無ければ従来どおり
    expect(isCurrentGroupEra(2010, ['目黒蓮'], [{ personName: '目黒蓮', groupName: 'Snow Man', joinedAt: null, leftAt: null }], 'Snow Man')).toBe(true);
    // 加入日があれば加入の年以降
    const j: GoodsMembershipRow[] = [{ personName: 'A', groupName: 'G', joinedAt: '2020-04-01', leftAt: null }];
    expect(isCurrentGroupEra(2019, ['A'], j, 'G')).toBe(false);
    expect(isCurrentGroupEra(2020, ['A'], j, 'G')).toBe(true);
  });

  it('以前のグループの時期のドラマは castAll にしない（出演の事実は残す）。現在の時期は castAll', () => {
    expect(matchGoodsWork('KPドラマ DVD-BOX', rows, NUMBER_I, true, era)).toEqual({ kind: 'tv', year: 2019, cast: NUMBER_I, castAll: false });
    expect(matchGoodsWork('ナンバーアイドラマ DVD-BOX', rows, NUMBER_I, true, era)).toEqual({ kind: 'tv', year: 2025, cast: NUMBER_I, castAll: true });
    expect(matchGoodsWork('年不明ドラマ DVD-BOX', rows, NUMBER_I, true, era)).toMatchObject({ castAll: false });
    // era を渡さない呼び出しは従来どおり
    expect(matchGoodsWork('KPドラマ DVD-BOX', rows, NUMBER_I, true)).toMatchObject({ castAll: true });
  });
});

describe('以前の所属グループの商品を現在のグループ名義で紹介しない（候補からは外さない）', () => {
  const kpCd: RakutenItem = {
    id: 'cd-kp1',
    title: 'halfmoon / moooove!! (初回限定盤A CD＋DVD) (特典なし)',
    price: 1800,
    reviewCount: 0,
    reviewAverage: 0,
    imageUrl: '',
    itemUrl: 'https://books.rakuten.co.jp/rb/1001/',
    affiliateUrl: '',
    category: 'CD',
    relevanceScore: 0,
    artistName: 'King & Prince',
  };

  it('候補にはグループの作品として残し、根拠のグループ名（creditGroup）を持つ', () => {
    // 人物データの所属グループ（persons.group_name）が King & Prince のまま
    const input = { storedData: { CD: { products: [kpCd] } }, verdicts: { [kpCd.id]: { verdict: 'related' } }, ctx: { name: '平野紫耀', groupName: 'King & Prince', aliases: [] }, now: new Date('2026-12-19') };
    const ranked = rankGoodsCandidates(goodsCandidatesOf(input as never), true);
    expect(ranked).toHaveLength(1);
    expect(ranked[0]).toMatchObject({ relation: 'グループの作品', creditGroup: 'King & Prince', strength: 'strong' });
  });

  it('紹介の名前: 対象と違うグループの作品はそのグループ名（対象のグループ名にしない）', () => {
    expect(goodsDiscoveryWhoOf({ relation: 'グループの作品', creditGroup: 'King & Prince' }, { kind: 'group', name: 'Number_i' })).toBe('King & Prince');
    expect(goodsDiscoveryWhoOf({ relation: 'グループの作品', creditGroup: 'Number_i' }, { kind: 'group', name: 'Number_i' })).toBe('Number_i');
    // 以前のジョブの入力（creditGroup 無し）は従来どおり
    expect(goodsDiscoveryWhoOf({ relation: 'グループの作品' }, { kind: 'group', name: 'Number_i' })).toBe('Number_i');
  });

  const picks: GoodsPickItem[] = [
    { id: 'cd-kp1', title: '愛し生きること / MAGIC WORD (初回限定盤A CD＋DVD) (特典なし)', category: 'CD・アルバム', url: 'https://books.rakuten.co.jp/rb/1/', relation: 'グループの作品', creditGroup: 'King & Prince', feature: '初回限定盤A・CD＋DVD' },
    { id: 'cd-kp2', title: 'halfmoon / moooove!! (初回限定盤A CD＋DVD) (特典なし)', category: 'CD・アルバム', url: 'https://books.rakuten.co.jp/rb/2/', relation: 'グループの作品', creditGroup: 'King & Prince', feature: '初回限定盤A・CD＋DVD' },
    // 以前は作品データ（type=tv）と結びついて「Number_i全員出演のドラマ」と読んでいた商品（今は work が付かない）
    { id: 'dv-kp3', title: `${KP_CONCERT}(通常盤)【Blu-ray】`, category: '映像作品（DVD・Blu-ray）', url: 'https://books.rakuten.co.jp/rb/3/', relation: 'グループの作品', creditGroup: 'King & Prince' },
  ];
  const target: SiteTarget = {
    kind: 'group',
    name: 'Number_i',
    pagePath: '/groups/Number_i',
    goodsDiscovery: { picks, showProductImages: false, showPrice: false, prLabel: 'PR｜楽天アフィリエイト広告を含みます', layout: 'fullscreen', theme: 'pink' },
  };

  it('推しグッズ発見3選: 「Number_iの〜」「ドラマ」と読まない。読みがあれば以前のグループ名で紹介する', () => {
    const withKp = buildSitePlan({ templateId: 'site_goods_discovery', target, cta: 'discovery', readings: { fixed: { Number_i: 'なんばーあい', 'King & Prince': 'きんぐあんどぷりんす' }, registered: {} } });
    if (!withKp.ok) throw new Error(JSON.stringify(withKp.missing));
    const items = withKp.lines.slice(1, 4).map((l) => l.text);
    for (const t of items) {
      expect(t).not.toContain('Number_i');
      expect(t).not.toContain('ドラマ');
      expect(t).not.toContain('全員出演');
    }
    expect(items.some((t) => t.includes('King & Prince'))).toBe(true);
    // 冒頭（テンプレートの文）は変えない
    expect(withKp.lines[0].text).toBe('Number_i推し、これ全部知ってる？推しグッズ発見3選！');

    // 以前のグループ名の読みが無ければ名前を付けない（読めない名前を読み上げない）
    const noKp = buildSitePlan({ templateId: 'site_goods_discovery', target, cta: 'discovery', readings: { fixed: { Number_i: 'なんばーあい' }, registered: {} } });
    if (!noKp.ok) throw new Error(JSON.stringify(noKp.missing));
    for (const l of noKp.lines.slice(1, 4)) {
      expect(l.text).not.toContain('Number_i');
      expect(l.text).not.toContain('King & Prince');
      expect(l.text).not.toContain('ドラマ');
    }
    expect(noKp.unresolved ?? []).not.toContain('King & Prince');
  });

  it('対象のグループ名義の作品は従来どおり「{グループ}の〜」', () => {
    const own = picks.map((p) => ({ ...p, creditGroup: 'Number_i' }));
    const plan = buildSitePlan({ templateId: 'site_goods_discovery', target: { ...target, goodsDiscovery: { ...target.goodsDiscovery!, picks: own } }, cta: 'discovery', readings: { fixed: { Number_i: 'なんばーあい' }, registered: {} } });
    if (!plan.ok) throw new Error('plan');
    expect(plan.lines.slice(1, 4).some((l) => l.text.includes('Number_iの'))).toBe(true);
  });
});
