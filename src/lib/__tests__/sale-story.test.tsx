import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RakutenItem } from '@/types/rakuten';

// 商品の読み込み（DB）はモック。sectionsOf はグループページと同じ選び方の結果を返す関数
const mock = vi.hoisted(() => ({ sections: [] as { label: string; products: unknown[] }[], fetched: [] as string[] }));
vi.mock('@/server/story-maker/goods-data', () => ({
  sectionsOf: async (t: { name: string }) => ({ name: t.name, sections: mock.sections }),
  fetchImageAsDataUrl: async (url: string) => { mock.fetched.push(url); return 'data:image/png;base64,AAAA'; },
  StoryGoodsError: class extends Error { constructor(m: string, readonly status: number) { super(m); } },
}));

import {
  CORNER_EVENTS,
  SALE_PALETTES,
  SALE_STORY_EVENTS,
  SALE_STORY_NOTE,
  SALE_STORY_SAFE_BOTTOM,
  SALE_STORY_SAFE_TOP,
  SALE_STORY_STICKER,
  SALE_STORY_TEMPLATES,
  findSaleStoryTemplate,
} from '@/lib/sale-story/config';
import {
  buildSaleStoryUrl,
  buildSaleStoryUtm,
  fillSaleCopy,
  forbiddenSaleWords,
  formatSaleEndLabel,
  hasBonusTag,
  isoToJstLocalInput,
  jstLocalInputToIso,
  pickSaleStoryProducts,
  saleKindLabelOf,
  saleStatusBadge,
  saleStatusOf,
  saleStoryFileName,
  type SaleStoryCandidate,
} from '@/lib/sale-story/core';
import { loadSaleStoryCandidates, loadSaleStoryImages } from '@/server/sale-story/goods';
import { SaleStorySlide, layoutProducts, type SaleStorySlideData } from '@/app/admin/sale-story/SaleStorySlide';

const SUPERSALE_END = '2026-12-11T01:59:59.999+09:00';
const SUPERSALE_START = '2026-12-04T20:00:00+09:00';

function cand(p: Partial<SaleStoryCandidate> & { productId: string }): SaleStoryCandidate {
  return { title: p.productId, kind: 'cd', sectionLabel: 'CD', owner: 'G', ownerType: 'group', thumbUrl: 'https://img/x.jpg', pageUrl: null, purchase: 'available', rank: 0, ...p };
}

describe('テンプレート・イベント設定', () => {
  it('5種類のテンプレート名が指定どおり', () => {
    expect(SALE_STORY_TEMPLATES.map((t) => t.name)).toEqual([
      'rakuten_sale_general_story',
      'rakuten_sale_group_story',
      'rakuten_sale_collection_story',
      'rakuten_sale_reward_story',
      'rakuten_sale_lastchance_story',
    ]);
  });
  it('楽天スーパーSALE はトップの特設コーナー（SALE_CORNERS）の公式日時を使い、赤・白・ゴールド', () => {
    const ss = CORNER_EVENTS.find((e) => e.id === 'rakuten-supersale-2026-12')!;
    expect(ss.saleName).toBe('楽天スーパーSALE');
    expect(ss.startsAt).toBe(SUPERSALE_START);
    expect(ss.endsAt).toBe(SUPERSALE_END);
    expect(ss.paletteId).toBe('red-gold');
  });
  it('お買い物マラソン・ブラックフライデー・大感謝祭・その他・通常時を選べる（日時は入力）', () => {
    const ids = SALE_STORY_EVENTS.map((e) => e.id);
    for (const id of ['rakuten-marathon', 'rakuten-blackfriday', 'rakuten-kanshasai', 'rakuten-campaign', 'regular']) expect(ids).toContain(id);
    expect(SALE_STORY_EVENTS.find((e) => e.id === 'regular')!.saleName).toBe('');
  });
  it('テンプレートの初期文言に禁止表現（割引率・価格・全品など）が無い', () => {
    for (const t of SALE_STORY_TEMPLATES) {
      const text = `${fillSaleCopy(t.catchCopy, { group: 'Snow Man', sale: '楽天スーパーSALE' })}\n${fillSaleCopy(t.subCopy, { group: 'Snow Man', sale: '楽天スーパーSALE' })}`;
      expect(forbiddenSaleWords(text), t.id).toEqual([]);
    }
  });
});

describe('日時・状態', () => {
  it('終了日時は曜日つき・秒以下は切り捨て（01:59:59.999 は 1:59）', () => {
    expect(formatSaleEndLabel(SUPERSALE_END)).toBe('12/11(金) 午前1:59まで');
    expect(formatSaleEndLabel('2027-01-16T13:05:00+09:00')).toBe('1/16(土) 午後1:05まで');
  });
  it('開催前・開催中・終了・日時なし・通常時', () => {
    const at = (iso: string) => Date.parse(iso);
    expect(saleStatusOf('楽天スーパーSALE', SUPERSALE_START, SUPERSALE_END, at('2026-12-04T19:59:00+09:00'))).toBe('upcoming');
    expect(saleStatusOf('楽天スーパーSALE', SUPERSALE_START, SUPERSALE_END, at('2026-12-06T12:00:00+09:00'))).toBe('active');
    expect(saleStatusOf('楽天スーパーSALE', SUPERSALE_START, SUPERSALE_END, at('2026-12-11T01:59:30+09:00'))).toBe('active');
    expect(saleStatusOf('楽天スーパーSALE', SUPERSALE_START, SUPERSALE_END, at('2026-12-11T02:00:00+09:00'))).toBe('ended');
    expect(saleStatusOf('楽天お買い物マラソン', null, null, 0)).toBe('no-dates');
    expect(saleStatusOf('  ', null, null, 0)).toBe('no-sale');
    expect(saleStatusBadge('active', SUPERSALE_START)).toBe('開催中！');
    expect(saleStatusBadge('upcoming', SUPERSALE_START)).toBe('12/4(金) 午後8:00スタート');
  });
  it('datetime-local の値（日本時間）と ISO の変換', () => {
    expect(isoToJstLocalInput(SUPERSALE_START)).toBe('2026-12-04T20:00');
    expect(jstLocalInputToIso('2027-01-16T01:59')).toBe('2027-01-16T01:59:00+09:00');
    expect(jstLocalInputToIso('')).toBeNull();
  });
});

describe('禁止表現', () => {
  it('割引率・OFF・割引・半額・全品・価格・ポイント倍率を検出する', () => {
    expect(forbiddenSaleWords('全品50%OFF')).toEqual(expect.arrayContaining(['割引率（◯%）', '「OFF」', '「全品・すべての商品」']));
    expect(forbiddenSaleWords('今だけ半額')).toContain('「半額・激安・最安」');
    expect(forbiddenSaleWords('3,980円')).toContain('価格（◯円）');
    expect(forbiddenSaleWords('ポイント10倍')).toContain('ポイント倍率');
    expect(forbiddenSaleWords('すべての商品がお得')).toContain('「全品・すべての商品」');
  });
  it('普通の文・英単語（OFFICIAL 等）は誤検出しない', () => {
    expect(forbiddenSaleWords('推しの過去のライブDVD、全部持ってる？')).toEqual([]);
    expect(forbiddenSaleWords('OFFICIAL グッズをチェック')).toEqual([]);
  });
});

describe('商品の自動選定', () => {
  const general = findSaleStoryTemplate('general')!;
  const collection = findSaleStoryTemplate('collection')!;
  const group = findSaleStoryTemplate('group')!;

  it('グッズ（公式か判断できない楽天市場の出品）は自動では選ばない', () => {
    const picked = pickSaleStoryProducts(group, [{ owner: 'G', candidates: [
      cand({ productId: 'g1', kind: 'goods', rank: 0 }),
      cand({ productId: 'c1', kind: 'cd', rank: 0 }),
      cand({ productId: 'p1', kind: 'photobook', title: '写真集A', rank: 0 }),
      cand({ productId: 'v1', kind: 'video', title: 'ドラマ Blu-ray', rank: 0 }),
    ] }], 5);
    expect(picked.map((c) => c.productId)).toEqual(['p1', 'c1', 'v1']);
  });
  it('購入できると確認済みを先に・特典表記のない出品を先に・同じ作品の盤違いは1つ', () => {
    const picked = pickSaleStoryProducts(group, [{ owner: 'G', candidates: [
      cand({ productId: 'a', title: '【先着特典】PROT.30 (初回盤A)', purchase: 'available', rank: 0 }),
      cand({ productId: 'b', title: 'PROT.30 (通常盤)', purchase: 'available', rank: 1 }),
      cand({ productId: 'c', title: 'ALBUM X', purchase: 'unconfirmed', rank: 2 }),
      cand({ productId: 'd', title: 'ALBUM Y', purchase: 'available', rank: 3 }),
    ] }], 3);
    expect(picked.map((c) => c.productId)).toEqual(['b', 'd', 'c']);
  });
  it('画像の無い商品は選ばない', () => {
    const picked = pickSaleStoryProducts(group, [{ owner: 'G', candidates: [cand({ productId: 'x', thumbUrl: null }), cand({ productId: 'y', title: 'Y' })] }], 3);
    expect(picked.map((c) => c.productId)).toEqual(['y']);
  });
  it('全体告知型は各グループから1件ずつ（種類はグループごとにずらす）', () => {
    const pool = (owner: string) => ({ owner, candidates: [
      cand({ productId: `${owner}-p`, owner, kind: 'photobook', title: `${owner} 写真集` }),
      cand({ productId: `${owner}-c`, owner, kind: 'cd', title: `${owner} CD` }),
      cand({ productId: `${owner}-v`, owner, kind: 'video', title: `${owner} Blu-ray` }),
    ] });
    const picked = pickSaleStoryProducts(general, [pool('A'), pool('B'), pool('C'), pool('D')], 4);
    expect(picked.map((c) => c.owner)).toEqual(['A', 'B', 'C', 'D']);
    expect(picked.map((c) => c.kind)).toEqual(['photobook', 'cd', 'video', 'photobook']);
  });
  it('過去の商品発見型は映像（ライブを先）→ CD の順、雑誌は最後', () => {
    const picked = pickSaleStoryProducts(collection, [{ owner: 'G', candidates: [
      cand({ productId: 'm', kind: 'photobook', title: 'BARFOUT! 2026年5月号', rank: 0 }),
      cand({ productId: 'd', kind: 'video', title: 'ドラマ Blu-ray BOX', rank: 0 }),
      cand({ productId: 'l', kind: 'video', title: 'LIVE TOUR 2024 Blu-ray', rank: 5 }),
      cand({ productId: 'c', kind: 'cd', title: 'Album', rank: 0 }),
    ] }], 4);
    expect(picked.map((c) => c.productId)).toEqual(['l', 'c', 'd', 'm']);
  });
  it('種類のラベル（ライブ映像・雑誌・写真集・カレンダー）', () => {
    expect(saleKindLabelOf({ kind: 'video', title: 'Snow Man LIVE TOUR 2023' })).toBe('ライブ映像');
    expect(saleKindLabelOf({ kind: 'video', title: '火喰鳥を、喰う Blu-ray' })).toBe('DVD・Blu-ray');
    expect(saleKindLabelOf({ kind: 'photobook', title: 'BARFOUT! 2026年5月号' })).toBe('雑誌');
    expect(saleKindLabelOf({ kind: 'photobook', title: 'LOVE with Snow Man ラウール Solo Photo Report' })).toBe('写真集');
    expect(saleKindLabelOf({ kind: 'photobook', title: '佐野勇斗カレンダー2026.4-2027.3' })).toBe('カレンダー');
    expect(hasBonusTag('PROT.30 (通常盤) (特典なし)')).toBe(false);
  });
});

describe('誘導先URL・ファイル名', () => {
  it('UTM 付きのグループページ／推しサーチ以外は null', () => {
    const utm = buildSaleStoryUtm('rakuten_sale_group_story', 'rakuten-supersale-2026-12', 'snow-man');
    expect(buildSaleStoryUrl('/groups/snow-man', utm)).toBe(
      'https://oshi-search.jp/groups/snow-man?utm_source=instagram&utm_medium=social&utm_campaign=rakuten_sale_group_story&utm_content=rakuten-supersale-2026-12_snow-man',
    );
    expect(buildSaleStoryUrl('https://example.com/', utm)).toBeNull();
  });
  it('ファイル名は テンプレート名_対象_日付（日本時間）', () => {
    expect(saleStoryFileName('rakuten_sale_general_story', 'multi', Date.parse('2026-12-06T23:30:00+09:00'))).toBe('rakuten_sale_general_story_multi_20261206.png');
  });
});

describe('商品の配置（layoutProducts）', () => {
  const styles = ['card', 'bordered', 'shelf', 'polaroid', 'compact'] as const;
  const aspectSets = [[1, 1, 1], [0.7, 1, 1.6], [1, 1, 1, 1], [0.7, 0.7, 1.4, 1], [1, 0.7, 1.5, 1, 0.8], [3, 0.2, 1, 1, 1]];
  it('枠の中に収まり、重ならず、画像の縦横比を保つ', () => {
    for (const style of styles) {
      for (const aspects of aspectSets) {
        const W = 936, H = 420;
        const boxes = layoutProducts(aspects, W, H, style, 20);
        expect(boxes).toHaveLength(aspects.length);
        boxes.forEach((b, i) => {
          expect(b.x).toBeGreaterThanOrEqual(-0.5);
          expect(b.x + b.cardW).toBeLessThanOrEqual(W + 0.5);
          expect(b.y).toBeGreaterThanOrEqual(-0.5);
          expect(b.y + b.cardH).toBeLessThanOrEqual(H + 0.5);
          const a = Math.min(1.9, Math.max(0.55, aspects[i]));
          expect(Math.abs(b.imgW / b.imgH - a)).toBeLessThan(0.02 + 1 / b.imgH);
          for (const o of boxes.slice(i + 1)) {
            const overlap = b.x < o.x + o.cardW && o.x < b.x + b.cardW && b.y < o.y + o.cardH && o.y < b.y + b.cardH;
            expect(overlap, `${style} ${aspects}`).toBe(false);
          }
        });
      }
    }
  });
});

describe('描画（SaleStorySlide）', () => {
  const base = (templateId: SaleStorySlideData['templateId']): SaleStorySlideData => ({
    templateId,
    palette: SALE_PALETTES['red-gold'].palette,
    saleName: '楽天スーパーSALE',
    badge: '開催中！',
    end: { date: '12/11(金)', time: '午前1:59' },
    catchCopy: fillSaleCopy(findSaleStoryTemplate(templateId)!.catchCopy, { group: 'Snow Man', sale: '楽天スーパーSALE' }),
    subCopy: fillSaleCopy(findSaleStoryTemplate(templateId)!.subCopy, { group: 'Snow Man', sale: '楽天スーパーSALE' }),
    groupName: 'Snow Man',
    products: [0.7, 1, 1.5].map((aspect, i) => ({ imageSrc: `data:image/png;base64,${i}`, kindLabel: 'CD・アルバム', owner: 'Snow Man', aspect })),
    showOwner: false,
    note: SALE_STORY_NOTE,
  });
  for (const t of SALE_STORY_TEMPLATES) {
    it(`${t.name}: PR・セール名・終了日時・注記・誘導文があり、価格・割引率・ガイドは入らない`, () => {
      const html = renderToStaticMarkup(<SaleStorySlide data={base(t.id)} showGuide={false} />);
      expect(html).toContain('data-story-frame');
      expect(html).toContain('>PR<');
      expect(html).toContain('楽天スーパーSALE');
      expect(html).toContain('12/11(金)');
      expect(html).toContain(SALE_STORY_NOTE);
      expect(html).toContain('今すぐ推しの商品をチェック');
      expect(html).toContain('推しの名前から関連商品をまとめて探せる！');
      expect(html).toContain('推しサーチ');
      const text = html.replace(/<[^>]*>/g, ' ');
      expect(text).not.toMatch(/[0-9]+\s*[%％]|円|OFF|全品/);
      expect(html).not.toContain('リンクスタンプをここに置く');
      expect(html.match(/<img /g)).toHaveLength(3);
      expect(html).toContain('object-fit:contain');
    });
  }
  it('ガイドは showGuide のときだけ（スタンプの位置・上下のUI）', () => {
    const html = renderToStaticMarkup(<SaleStorySlide data={base('general')} showGuide />);
    expect(html).toContain('リンクスタンプをここに置く');
    expect(SALE_STORY_STICKER.top).toBeGreaterThan(1472);
    expect(SALE_STORY_STICKER.bottom).toBeLessThanOrEqual(SALE_STORY_SAFE_BOTTOM);
    expect(SALE_STORY_SAFE_TOP).toBe(250);
  });
  it('セール名称が空（通常時）はセールの帯・終了日時を出さない', () => {
    const html = renderToStaticMarkup(<SaleStorySlide data={{ ...base('general'), saleName: '', end: null }} showGuide={false} />);
    expect(html).toContain('PICK UP');
    expect(html).not.toContain('開催中');
  });
  it('グループ特化型はグループ名を大きく、「ファン、」を続ける', () => {
    const html = renderToStaticMarkup(<SaleStorySlide data={base('group')} showGuide={false} />);
    expect(html).toContain('Snow Man<span');
    expect(html).toContain('ファン、');
    expect(html).toContain('買い逃している商品ない？');
  });
});

describe('商品の候補（サーバー）', () => {
  const item = (id: string, extra: Partial<RakutenItem> = {}): RakutenItem => ({
    id, title: id, price: 1000, reviewCount: 0, reviewAverage: 0, imageUrl: `https://thumbnail.image.rakuten.co.jp/${id}.jpg`,
    itemUrl: `https://books.rakuten.co.jp/rb/${id}/`, affiliateUrl: '', category: 'CD', relevanceScore: 80, ...extra,
  });
  beforeEach(() => { mock.fetched = []; });

  it('販売終了・予約・取り寄せ・期限切れのカレンダーは除き、確認済みは available', async () => {
    const now = Date.parse('2026-12-06T12:00:00+09:00');
    mock.sections = [
      { label: '本・写真集', products: [item('cal', { title: '推しカレンダー2025', category: '写真集' }), item('pb', { title: '写真集', category: '写真集' })] },
      { label: 'CD', products: [
        item('ok', { stockStatus: 'available', stockCheckedAt: now - 86400_000 }),
        item('sold', { stockStatus: 'unavailable', stockCheckedAt: now - 86400_000 }),
        item('pre', { stockStatus: 'preorder', stockCheckedAt: now - 86400_000 }),
        item('back', { stockStatus: 'backorder', stockCheckedAt: now - 86400_000 }),
        item('old', { stockStatus: 'available', stockCheckedAt: now - 30 * 86400_000 }),
      ] },
    ];
    const r = await loadSaleStoryCandidates({ type: 'group', name: 'G' }, now);
    // 並びはセクション内の順位の小さい順（自動選定で確認済みを先にする）
    expect(r.candidates.map((c) => [c.productId, c.purchase])).toEqual([
      ['ok', 'available'],
      ['pb', 'unconfirmed'],
      ['old', 'unconfirmed'],
    ]);
    expect(r.excludedByStock).toBe(3);
  });
  it('画像は対象の候補にある商品だけ取得する（任意のIDは null）', async () => {
    mock.sections = [{ label: 'CD', products: [item('a')] }];
    const r = await loadSaleStoryImages({ type: 'group', name: 'G' }, ['a', 'zzz']);
    expect(r).toEqual([{ productId: 'a', imageSrc: 'data:image/png;base64,AAAA' }, { productId: 'zzz', imageSrc: null }]);
    expect(mock.fetched).toHaveLength(1);
  });
});
