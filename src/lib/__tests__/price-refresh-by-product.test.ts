import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { RakutenItem } from '@/types/rakuten';
import type { ProductCategory } from '@/types/person';

// 商品単位の価格・販売状況の確認（src/lib/price-refresh-by-product.ts）と、複数の人物の商品をまとめたコード指定（lookupPricesByCode）

// ── DB（products 行をメモリ上で再現。人物×カテゴリで区別する）──
const mem = vi.hoisted(() => ({ rows: new Map<string, RakutenItem[]>(), writes: 0 }));
const rowKey = (p: string, c: string) => `${p}\u0000${c}`;
vi.mock('@/db/client', () => ({ db: {}, neonSql: vi.fn() }));
vi.mock('@/lib/product-store', async () => {
  const actual = await vi.importActual<typeof import('../product-store')>('../product-store');
  return {
    ...actual,
    // 保存直前に最新の行を読み直し、同じIDで同一性キーも一致する商品だけ反映する（本物の applyPriceUpdatesToItems を使う）
    applyPriceUpdates: vi.fn(async (person: string, category: string, updates: ReadonlyMap<string, import('../product-store').PriceUpdate>) => {
      const items = mem.rows.get(rowKey(person, category));
      if (!items) return { applied: 0, skipped: updates.size, reviews: [] };
      const r = actual.applyPriceUpdatesToItems(items, updates);
      if (r.applied > 0 || r.stockApplied > 0) { mem.rows.set(rowKey(person, category), r.items); mem.writes++; }
      return { applied: r.applied, skipped: updates.size - r.applied, reviews: r.reviews.map((x) => ({ ...x, category })), stockApplied: r.stockApplied };
    }),
  };
});

import { lookupPricesByCode, type CachedLookup, type LookupCandidate } from '../price-refresh';
import { __resetRakutenApiGateForTests } from '../rakuten-api-gate';
import { createMemoryStateStore, type PersonFingerprint } from '../price-refresh-runner';
import {
  LONG_UNCHECKED_DAYS,
  NOT_PURCHASABLE_INTERVAL_DAYS,
  buildProductIndex,
  coverageOf,
  interleaveFairShare,
  searchOnlyTargetsOf,
  planProductRefresh,
  runProductRefresh,
  type ProductHolder,
} from '../price-refresh-by-product';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 20, 3);
const bookUrl = (n: string) => `https://books.rakuten.co.jp/rb/${n}/`;
const aff = (n: string) => `https://hb.afl.rakuten.co.jp/hgc/abc.def/?pc=${encodeURIComponent(bookUrl(n))}&m=x`;
function book(n: string, over: Partial<RakutenItem> = {}): RakutenItem {
  return { id: `bk-${n}`, title: `写真集 ${n}`, price: 2000, reviewCount: 0, reviewAverage: 0, imageUrl: '', itemUrl: bookUrl(n), affiliateUrl: aff(n), category: '写真集', relevanceScore: 0, ...over };
}
function ichiba(shop: string, code: string, over: Partial<RakutenItem> = {}): RakutenItem {
  return { id: `ic-${shop}-${code}`, title: `グッズ ${code}`, price: 1500, reviewCount: 0, reviewAverage: 0, imageUrl: '', itemUrl: `https://item.rakuten.co.jp/${shop}/${code}/`, affiliateUrl: '', itemCode: `${shop}:${code}`, category: 'グッズ', relevanceScore: 0, ...over };
}
const holder = (person: string, category: ProductCategory, item: RakutenItem, named = false): ProductHolder => ({ person, category, item, named });
const seed = (person: string, category: ProductCategory, items: RakutenItem[]) => mem.rows.set(rowKey(person, category), structuredClone(items));
const rowOf = (person: string, category: ProductCategory) => mem.rows.get(rowKey(person, category)) ?? [];
const booksRes = (n: string, price: number, availability: string) => ({ ok: true, status: 200, json: async () => ({ Items: [{ Item: { itemUrl: bookUrl(n), itemPrice: price, availability } }] }) });

describe('索引（商品コードごとにまとめる）', () => {
  it('同じ商品コードの行をまとめ、商品コードが分からない行は含めない（推測しない）', () => {
    const idx = buildProductIndex([
      holder('A', '写真集', book('1')),
      holder('B', '写真集', book('1', { id: 'other-id' })),
      holder('B', '本・雑誌', book('2')),
      holder('C', 'グッズ', { ...ichiba('shop', '9'), itemCode: undefined, itemUrl: 'https://example.com/x' }),
    ], 10);
    expect(idx.entries.map((e) => [e.code, e.holders.map((h) => h.person)])).toEqual([['book:1', ['A', 'B']], ['book:2', ['B']]]);
    expect(idx).toMatchObject({ relatedRows: 10, lookupRows: 3 });
  });

  it('別の店舗・別の版の商品は商品コードが違うため別の商品として扱う（商品名が同じでも混同しない）', () => {
    const idx = buildProductIndex([
      holder('A', 'グッズ', ichiba('shopa', '100', { title: '同じ名前' })),
      holder('B', 'グッズ', ichiba('shopb', '100', { title: '同じ名前' })),
      holder('C', '写真集', book('500', { title: '同じ名前 通常版' })),
      holder('D', '写真集', book('501', { title: '同じ名前 通常版' })),
    ]);
    expect(idx.entries.map((e) => e.code).sort()).toEqual(['book:500', 'book:501', 'shopa:100', 'shopb:100']);
  });
});

describe('カテゴリ検索だけで更新する商品（どちらの更新にも入らない商品を作らない）', () => {
  it('商品コードで確認できない楽天市場の商品は、アフィリエイトURLに book を含む店舗でもカテゴリ検索の対象。特定できない商品だけ対象外', () => {
    const shopUrl = 'https://item.rakuten.co.jp/bookoffonline/0012345678/';
    const noCode = { ...ichiba('bookoffonline', '0012345678'), itemCode: undefined, itemUrl: `https://hb.afl.rakuten.co.jp/hgc/x/?pc=${encodeURIComponent(shopUrl)}`, affiliateUrl: `https://hb.afl.rakuten.co.jp/hgc/x/?pc=${encodeURIComponent(shopUrl)}` };
    const holders = [
      holder('A', '中古', noCode),
      holder('A', '写真集', book('1')),                                   // 商品単位で確認
      holder('B', 'グッズ', ichiba('shop', '5')),                         // itemCode あり＝商品単位で確認
      holder('B', 'グッズ', { ...ichiba('shop', 'x'), itemCode: undefined }),
      holder('C', 'グッズ', { ...ichiba('shop', 'y'), itemCode: undefined, itemUrl: 'https://example.com/a', affiliateUrl: '' }), // 特定できない
    ];
    expect([...searchOnlyTargetsOf(holders)]).toEqual([['A', { 中古: 1 }], ['B', { グッズ: 1 }]]);
    const idx = buildProductIndex(holders);
    expect(idx.entries.map((e) => e.code).sort()).toEqual(['book:1', 'shop:5']);
  });
});

describe('確認の優先順位', () => {
  const at = (days: number) => NOW - days * DAY;
  const h = (person: string, n: string, checkedDaysAgo: number | null, over: Partial<ProductHolder> = {}, item: Partial<RakutenItem> = {}) =>
    holder(person, '写真集', book(n, { ...(checkedDaysAgo === null ? {} : { priceFetchedAt: at(checkedDaysAgo), stockCheckedAt: at(checkedDaysAgo), stockStatus: 'available' }), ...item }), over.named ?? false);

  it('動画で使う人物の商品 → 人物ページの上位 → 長期間未確認 → 未確認 → 期限切れ の順。期限内の商品は確認しない', () => {
    const idx = buildProductIndex([
      h('X', '1', 8),                       // 期限切れ
      h('X', '2', null),                    // 未確認
      h('X', '3', 2),                       // 期限内（確認しない）
      h('V', '4', 6),                       // 動画：期限が近い
      h('V', '5', null),                    // 動画：未確認
      h('X', '6', 9, { named: true }),      // 人物ページの上位：期限切れ
      h('X', '7', 6, { named: true }),      // 人物ページの上位：期限が近い
      h('X', '8', 40),                      // 長期間未確認
    ]);
    const plan = planProductRefresh(idx, { nowMs: NOW, videoPersons: new Set(['V']) });
    expect(plan.map((p) => [p.code, p.reason])).toEqual([
      ['book:5', 'video_unconfirmed'],
      ['book:4', 'video_expiring'],
      ['book:6', 'page_unconfirmed'],
      ['book:8', 'long_unchecked'],
      ['book:2', 'unconfirmed'],
      ['book:7', 'page_expiring'],
      ['book:1', 'expired'],
    ]);
  });

  it('同じ理由の中は古い順（未確認が先）→ 保存している人数の多い順', () => {
    const idx = buildProductIndex([h('A', '1', 10), h('A', '2', 12), h('A', '3', null), h('B', '3', null), h('A', '4', null)]);
    const plan = planProductRefresh(idx, { nowMs: NOW });
    expect(plan.map((p) => p.code)).toEqual(['book:3', 'book:4', 'book:2', 'book:1']);
  });

  it('保存している人物の中で1人でも未確認・期限切れなら確認する（最も古い行で判断）。直近1日以内に確認済みの行には反映しない', () => {
    const idx = buildProductIndex([h('A', '1', 0.5), h('B', '1', null)]);
    const plan = planProductRefresh(idx, { nowMs: NOW });
    expect(plan).toHaveLength(1);
    expect(plan[0].reason).toBe('unconfirmed');
    expect(plan[0].holders.map((x) => x.person)).toEqual(['B']);
  });

  it(`購入できないと確認済みの商品（優先度の低いもの）は${NOT_PURCHASABLE_INTERVAL_DAYS}日ごと。優先度の低い商品も ${LONG_UNCHECKED_DAYS}日を過ぎたら先に確認する（永久に残らない）`, () => {
    const sold = { stockStatus: 'unavailable' as const };
    const idx = buildProductIndex([
      h('A', '1', 10, {}, sold),
      h('A', '2', NOT_PURCHASABLE_INTERVAL_DAYS + 1, {}, sold),
      h('A', '3', 10),
    ]);
    const plan = planProductRefresh(idx, { nowMs: NOW });
    expect(plan.map((p) => [p.code, p.reason])).toEqual([['book:2', 'long_unchecked'], ['book:3', 'expired']]);
    // 動画で使う人物の商品は購入できないと確認済みでも期限どおり確認する
    const v = planProductRefresh(idx, { nowMs: NOW, videoPersons: new Set(['A']) });
    expect(v.map((p) => [p.code, p.reason])).toEqual([['book:2', 'video_unconfirmed'], ['book:1', 'video_unconfirmed'], ['book:3', 'video_unconfirmed']]);
  });

  it('確認状況の件数（確認率・未確認・期限切れ・動画・人物ページ）', () => {
    const idx = buildProductIndex([h('A', '1', 2), h('B', '1', 3), h('A', '2', null), h('A', '3', 9, { named: true }), h('V', '4', 1)], 9);
    const plan = planProductRefresh(idx, { nowMs: NOW, videoPersons: new Set(['V']) });
    expect(coverageOf(idx, plan, { nowMs: NOW, videoPersons: new Set(['V']) })).toMatchObject({
      products: 4, confirmed: 2, unconfirmed: 1, expired: 1, purchasable: 2,
      video: { products: 1, confirmed: 1 }, page: { products: 1, confirmed: 0 },
      relatedRows: 9, lookupRows: 5, duplicateRows: 1,
      due: { unconfirmed: 1, page_unconfirmed: 1 },
    });
  });
});

describe('優先度の低い商品の取り分（枠を優先度の高い商品だけで使い切らない）', () => {
  it('4件に1件は、優先度に関係なく最後の確認が最も古い商品（未確認が先）', () => {
    const mk = (code: string, oldest: number | null, reason: 'video_unconfirmed' | 'expired' | 'unconfirmed') => ({ code, reason, oldestCheckedAt: oldest, holders: [holder('A', '写真集', book(code))] });
    const plan = [
      ...Array.from({ length: 8 }, (_, i) => mk(`v${i}`, NOW - 8 * DAY, 'video_unconfirmed')),
      mk('old', NOW - 20 * DAY, 'expired'),
      mk('never', null, 'unconfirmed'),
    ];
    const out = interleaveFairShare(plan);
    expect(out.map((p) => p.code)).toEqual(['v0', 'v1', 'v2', 'never', 'v3', 'v4', 'v5', 'old', 'v6', 'v7']);
    expect(new Set(out.map((p) => p.code)).size).toBe(plan.length);
  });
});

describe('複数の人物の商品をまとめたコード指定（楽天APIは商品コードごとに1回）', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    __resetRakutenApiGateForTests();
    process.env.RAKUTEN_APP_ID = 'test-app'; process.env.RAKUTEN_ACCESS_KEY = 'test-key';
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    mem.rows.clear(); mem.writes = 0;
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  const cand = (person: string, category: ProductCategory, item: RakutenItem, code: string): LookupCandidate => ({ person, category, item, code });

  it('3人が保存している同じ商品は1回だけ確認し、全員の行に反映する（商品ID・URL・アフィリエイトURLは変えない）', async () => {
    const a = book('100', { price: 2000 });
    const b = book('100', { id: 'other', price: 2000, affiliateUrl: aff('100') + '&b=1' });
    seed('A', '写真集', [a]); seed('B', '本・雑誌', [b]); seed('C', '写真集', [a]);
    fetchMock.mockResolvedValueOnce(booksRes('100', 2200, '1'));
    const r = await lookupPricesByCode('', [cand('A', '写真集', a, 'book:100'), cand('B', '本・雑誌', b, 'book:100'), cand('C', '写真集', a, 'book:100')], { withStock: true, leaseYieldMs: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ attempted: 1, fromCache: 2, applied: 3, rowsWritten: 3, resolvedCodes: ['book:100'] });
    for (const [p, c, orig] of [['A', '写真集', a], ['B', '本・雑誌', b], ['C', '写真集', a]] as const) {
      const it = rowOf(p, c)[0];
      expect(it).toMatchObject({ id: orig.id, itemUrl: orig.itemUrl, affiliateUrl: orig.affiliateUrl, title: orig.title, price: 2200, stockStatus: 'available' });
    }
  });

  it('前回の価格から30%以上の変動は、人物ごとに反映せず確認待ちにする（保存している人物つき）', async () => {
    const a = book('200', { price: 1000 });
    const b = book('200', { price: 3000 });
    seed('A', '写真集', [a]); seed('B', '写真集', [b]);
    fetchMock.mockResolvedValueOnce(booksRes('200', 2900, '1'));
    const r = await lookupPricesByCode('', [cand('A', '写真集', a, 'book:200'), cand('B', '写真集', b, 'book:200')], { leaseYieldMs: 0 });
    expect(r.applied).toBe(1);
    expect(r.reviews).toEqual([expect.objectContaining({ person: 'A', id: a.id, previousPrice: 1000, fetchedPrice: 2900 })]);
    expect(rowOf('A', '写真集')[0].price).toBe(1000);
    expect(rowOf('B', '写真集')[0].price).toBe(2900);
  });

  it('429・通信エラーでは何も記録しない（在庫切れとは記録しない）', async () => {
    const a = book('300');
    seed('A', '写真集', [a]); seed('B', '写真集', [a]);
    fetchMock.mockRejectedValueOnce(new Error('network'));
    const r1 = await lookupPricesByCode('', [cand('A', '写真集', a, 'book:300'), cand('B', '写真集', a, 'book:300')], { withStock: true, leaseYieldMs: 0, maxConsecutiveFailures: 1 });
    expect(r1).toMatchObject({ attempted: 1, failed: 1, applied: 0, stoppedBy: 'upstream_errors', resolvedCodes: [] });
    expect(fetchMock).toHaveBeenCalledTimes(1); // 同じ商品のほかの人物の分で呼び直さない
    __resetRakutenApiGateForTests();
    fetchMock.mockResolvedValueOnce({ ok: false, status: 429, headers: new Headers(), json: async () => ({}) });
    const r2 = await lookupPricesByCode('', [cand('A', '写真集', a, 'book:300'), cand('B', '写真集', a, 'book:300')], { withStock: true, leaseYieldMs: 0 });
    expect(r2.stoppedBy).toBe('rate_limited');
    expect(rowOf('A', '写真集')[0]).toEqual(a);
    expect(rowOf('B', '写真集')[0]).toEqual(a);
    expect(mem.writes).toBe(0);
  });

  it('共有キャッシュにある商品は楽天APIを呼ばずに全員に反映する', async () => {
    const a = book('400');
    seed('A', '写真集', [a]); seed('B', '写真集', [a]);
    const cached: CachedLookup = { itemCode: 'book:400', price: 2100, fetchedAt: Date.now() - 1000, stock: 'available' };
    const cache = { getMany: async () => new Map([['book:400', cached]]), setMany: vi.fn() };
    const r = await lookupPricesByCode('', [cand('A', '写真集', a, 'book:400'), cand('B', '写真集', a, 'book:400')], { cache, withStock: true, leaseYieldMs: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(r).toMatchObject({ attempted: 0, fromCache: 2, applied: 2 });
    expect(rowOf('B', '写真集')[0]).toMatchObject({ price: 2100, priceFetchedAt: cached.fetchedAt, stockCheckedAt: cached.fetchedAt });
  });

  it('保存済みの記録の方が新しければ、古いキャッシュの結果で上書きしない（価格・販売状況それぞれ）', async () => {
    const t = Date.now();
    const a = book('600', { price: 2000, priceFetchedAt: t - 1000, stockStatus: 'unavailable', stockCheckedAt: t - 1000 });
    const b = book('600', { price: 2000, priceFetchedAt: t - 9 * DAY, stockStatus: 'unavailable', stockCheckedAt: t - 500 });
    seed('A', '写真集', [a]); seed('B', '写真集', [b]);
    const cached: CachedLookup = { itemCode: 'book:600', price: 2100, fetchedAt: t - 2 * DAY, stock: 'available' };
    const cache = { getMany: async () => new Map([['book:600', cached]]), setMany: vi.fn() };
    await lookupPricesByCode('', [cand('A', '写真集', a, 'book:600'), cand('B', '写真集', b, 'book:600')], { cache, withStock: true, leaseYieldMs: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(rowOf('A', '写真集')[0]).toEqual(a);
    // B: 価格はキャッシュの方が新しいので反映、販売状況は保存済み（品切れ・新しい）を残す
    expect(rowOf('B', '写真集')[0]).toMatchObject({ price: 2100, priceFetchedAt: cached.fetchedAt, stockStatus: 'unavailable', stockCheckedAt: t - 500 });
  });

  it('人物を指定しない従来の呼び出し（1人の人物）は従来どおり', async () => {
    const a = book('500');
    seed('P', '写真集', [a]); seed('P', '本・雑誌', [book('500', { id: 'p2' })]);
    fetchMock.mockResolvedValueOnce(booksRes('500', 2500, '1'));
    const r = await lookupPricesByCode('P', [{ category: '写真集', item: a, code: 'book:500' }, { category: '本・雑誌', item: book('500', { id: 'p2' }), code: 'book:500' }], { leaseYieldMs: 0 });
    expect(r).toMatchObject({ attempted: 1, fromCache: 1, applied: 2 });
    expect(r.reviews.every((x) => !('person' in x))).toBe(true);
  });
});

describe('商品単位の実行（runProductRefresh）', () => {
  const fp = (hash = 'h'): PersonFingerprint => ({ products: { 写真集: { count: 1, hash } }, verdicts: { count: 1, hash: 'v' } });
  const holders = (n: number, persons: string[]) => Array.from({ length: n }, (_, i) => persons.map((p) => holder(p, '写真集', book(String(1000 + i))))).flat();

  it('楽天APIの回数の上限まで優先順に確認し、反映先は保存しているすべての人物', async () => {
    const lookup = vi.fn(async (_p: string, cands: readonly LookupCandidate[], o: Parameters<typeof lookupPricesByCode>[2] = {}) => {
      const codes = [...new Set(cands.map((c) => c.code))];
      const rows = [...new Map(cands.map((c) => [`${c.person}|${c.category}`, { person: c.person!, category: c.category }])).values()];
      await o.beforeApply?.(rows); await o.afterApply?.(rows);
      return { attempted: codes.length, fromCache: cands.length - codes.length, applied: cands.length, notFound: 0, mismatched: 0, failed: 0, stoppedBy: 'done' as const, reviews: [], rowsWritten: rows.length, resolvedCodes: codes };
    });
    const store = createMemoryStateStore();
    const r = await runProductRefresh({
      deadline: Date.now() + 60_000, maxApiCalls: 3, store, cache: null, now: () => NOW,
      loadHolders: async () => ({ holders: holders(5, ['A', 'B']), relatedRows: 10 }),
      loadTitles: async () => new Map(), fingerprints: async (ps) => new Map(ps.map((p) => [p, fp()])), lookup: lookup as never,
    });
    expect(r).toMatchObject({ status: 'ok', stoppedBy: 'max_api_calls', due: 5, planned: 3, apiCalls: 3, resolvedProducts: 3, appliedItems: 6, persons: 2 });
    const cands = lookup.mock.calls[0][1] as LookupCandidate[];
    expect(new Set(cands.map((c) => c.code)).size).toBe(3);
    expect(cands.map((c) => c.person).sort()).toEqual(['A', 'A', 'A', 'B', 'B', 'B']);
  });

  it('保存の前後で「価格以外」が変わっていたら自動停止する', async () => {
    let n = 0;
    const lookup = vi.fn(async (_p: string, cands: readonly LookupCandidate[], o: Parameters<typeof lookupPricesByCode>[2] = {}) => {
      const rows = [{ person: cands[0].person!, category: cands[0].category }];
      await o.beforeApply?.(rows); await o.afterApply?.(rows);
      return { attempted: 1, fromCache: 0, applied: 1, notFound: 0, mismatched: 0, failed: 0, stoppedBy: 'done' as const, reviews: [] };
    });
    const store = createMemoryStateStore();
    const r = await runProductRefresh({
      deadline: Date.now() + 60_000, maxApiCalls: 10, store, cache: null, now: () => NOW,
      loadHolders: async () => ({ holders: holders(1, ['A']), relatedRows: 1 }),
      loadTitles: async () => new Map(), fingerprints: async (ps) => new Map(ps.map((p) => [p, fp(String(n++))])), lookup: lookup as never,
    });
    expect(r.status).toBe('halted');
    expect(store.halt?.person).toBe('A');
    expect(store.halt?.reasons[0]).toContain('商品単位の確認');
  });

  it('429 でその回を終える。自動停止中・実行中（ロック）なら何もしない', async () => {
    const lookup = vi.fn(async () => ({ attempted: 1, fromCache: 0, applied: 0, notFound: 0, mismatched: 0, failed: 1, stoppedBy: 'rate_limited' as const, reviews: [] }));
    const base = { deadline: Date.now() + 60_000, maxApiCalls: 500, cache: null, now: () => NOW, loadHolders: async () => ({ holders: holders(150, ['A']), relatedRows: 150 }), loadTitles: async () => new Map(), fingerprints: async () => new Map(), lookup: lookup as never };
    const r = await runProductRefresh({ ...base, store: createMemoryStateStore() });
    expect(r).toMatchObject({ status: 'ok', stoppedBy: 'rate_limited', apiCalls: 1 });
    expect(lookup).toHaveBeenCalledTimes(1);

    const halted = createMemoryStateStore();
    await halted.setHalt({ at: 1, person: 'X', reasons: ['x'] });
    expect(await runProductRefresh({ ...base, store: halted })).toMatchObject({ status: 'halted', apiCalls: 0 });
    const locked = createMemoryStateStore();
    await locked.acquireLock('other', 60_000);
    expect(await runProductRefresh({ ...base, store: locked })).toMatchObject({ status: 'locked', apiCalls: 0 });
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it('確認待ちは保存している人物ごとに受け取り箱へ入れる', async () => {
    const lookup = vi.fn(async () => ({ attempted: 1, fromCache: 1, applied: 0, notFound: 0, mismatched: 0, failed: 0, stoppedBy: 'done' as const, rowsWritten: 0, resolvedCodes: ['book:1000'],
      reviews: [{ person: 'B', category: '写真集', id: 'bk-1000', previousPrice: 1000, fetchedPrice: 2000, changeRate: 1, reason: 'price_change_30pct' as const }] }));
    const store = createMemoryStateStore();
    const r = await runProductRefresh({
      deadline: Date.now() + 60_000, maxApiCalls: 10, store, cache: null, now: () => NOW,
      loadHolders: async () => ({ holders: holders(1, ['A', 'B']), relatedRows: 2 }),
      loadTitles: async () => new Map(), fingerprints: async () => new Map(), lookup: lookup as never,
    });
    expect(r.priceReviews).toBe(1);
    expect(Object.values(store.reviewInbox)).toEqual([expect.objectContaining({ person: 'B', id: 'bk-1000', fetchedPrice: 2000 })]);
  });

  it('手動テスト（商品コードの指定）は指定した商品だけを、確認の間隔に関係なく確認する', async () => {
    const lookup = vi.fn(async (_p: string, cands: readonly LookupCandidate[]) => ({ attempted: 1, fromCache: 0, applied: cands.length, notFound: 0, mismatched: 0, failed: 0, stoppedBy: 'done' as const, reviews: [], resolvedCodes: [cands[0].code] }));
    const fresh = holder('A', '写真集', book('9', { priceFetchedAt: NOW - 1000, stockCheckedAt: NOW - 1000 }));
    const r = await runProductRefresh({
      deadline: Date.now() + 60_000, maxApiCalls: 1, store: createMemoryStateStore(), cache: null, now: () => NOW, onlyCodes: ['book:9'],
      loadHolders: async () => ({ holders: [fresh, ...holders(3, ['A'])], relatedRows: 4 }),
      loadTitles: async () => new Map(), fingerprints: async () => new Map(), lookup: lookup as never,
    });
    expect(r).toMatchObject({ planned: 1, apiCalls: 1 });
    expect((lookup.mock.calls[0][1] as LookupCandidate[]).map((c) => c.code)).toEqual(['book:9']);
  });
});
