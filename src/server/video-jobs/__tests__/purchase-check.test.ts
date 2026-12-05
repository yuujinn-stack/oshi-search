import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RakutenItem } from '@/types/rakuten';

// 動画の紹介商品の購入可能の判定（src/server/video-jobs/purchase-check.ts）: 保存済みの販売状況だけで判定し、楽天APIは一切呼ばない。
vi.mock('server-only', () => ({}));
const api = vi.hoisted(() => ({ calls: 0 }));
// 楽天APIの経路（呼ばれたら数える。呼ばれてはいけない）
vi.mock('@/lib/rakuten-event/item-check', () => ({ checkRakutenItems: async () => { api.calls++; return []; }, apiCheckKey: () => null }));
vi.mock('@/lib/rakuten-api-gate', () => ({ rakutenApiFetch: async () => { api.calls++; throw new Error('no api'); }, withRakutenApiSession: async () => { api.calls++; throw new Error('no api'); } }));
const store = vi.hoisted(() => ({ byPerson: {} as Record<string, Partial<Record<string, RakutenItem[]>>>, reads: [] as string[] }));
vi.mock('@/lib/product-store', async () => {
  const link = await vi.importActual<typeof import('@/lib/rakuten-affiliate-link')>('@/lib/rakuten-affiliate-link');
  return {
    productIdentityKey: (item: { itemUrl?: string; affiliateUrl?: string }) => link.productKeyString(link.productKeyOfLink(item.itemUrl) ?? link.productKeyOfLink(item.affiliateUrl)),
    getAllStoredProductsOrThrow: async (name: string) => {
      store.reads.push(`${name}:*`);
      return Object.fromEntries(Object.entries(store.byPerson[name] ?? {}).map(([c, items]) => [c, { products: items }]));
    },
    getStoredCategoryRow: async (name: string, category: string) => {
      store.reads.push(`${name}:${category}`);
      const items = store.byPerson[name]?.[category];
      return items ? { items, fetchedAt: 0 } : null;
    },
  };
});
vi.mock('../job-store', () => ({ VideoJobError: class VideoJobError extends Error {} }));

const fetchSpy = vi.fn(async () => { api.calls++; throw new Error('no network'); });
vi.stubGlobal('fetch', fetchSpy);
afterAll(() => { vi.unstubAllGlobals(); });

const { booksKeyOf, checkPurchasable, loadStockIndex, purchaseKeyOf, recheckSiteTargetPurchase, stockIndexOfItems } = await import('../purchase-check');

const NOW = Date.UTC(2026, 10, 27, 3);
const DAY = 86_400_000;
const book = (n: string, stock?: Pick<RakutenItem, 'stockStatus' | 'stockCheckedAt'>): RakutenItem => ({
  id: `bk-${n}`, title: `商品${n}`, price: 1000, reviewCount: 0, reviewAverage: 0, imageUrl: '', itemUrl: `https://books.rakuten.co.jp/rb/${n}/`,
  affiliateUrl: `https://hb.afl.rakuten.co.jp/hgc/x/?pc=${encodeURIComponent(`https://books.rakuten.co.jp/rb/${n}/`)}`, category: '写真集', relevanceScore: 0, ...stock,
});
const ok = (days: number) => ({ stockStatus: 'available' as const, stockCheckedAt: NOW - days * DAY });

beforeEach(() => {
  api.calls = 0;
  store.reads.length = 0;
  store.byPerson = {
    // 1 在庫あり（2日前）・2 在庫切れ・3 見つからない・4 不一致・5 在庫あり（8日前＝期限切れ）・6 記録なし（価格の取得日時だけ）
    A: { 写真集: [book('1', ok(2)), book('2', { stockStatus: 'unavailable', stockCheckedAt: NOW - DAY }), book('3', { stockStatus: 'not_found', stockCheckedAt: NOW - DAY }), book('4', { stockStatus: 'mismatched', stockCheckedAt: NOW - DAY }), book('5', ok(8)), { ...book('6'), priceFetchedAt: NOW - DAY }] },
    // 同じ商品7: メンバーBは10日前に在庫あり、メンバーCは1日前に在庫切れ → 新しい在庫切れを使う。商品8: Bは期限切れ、Cは1日前に在庫あり
    B: { CD: [book('7', ok(10)), book('8', ok(9))] },
    C: { CD: [book('7', { stockStatus: 'unavailable', stockCheckedAt: NOW - DAY }), book('8', ok(1))] },
  };
});

describe('購入可能の判定（保存済みの販売状況だけ・楽天APIなし）', () => {
  it('在庫あり7日以内だけ available。在庫切れ・見つからない・不一致・期限切れ・記録なし（価格の取得日時だけ）はそれぞれの理由で除外', async () => {
    const stock = await loadStockIndex(['A']);
    const keys = ['1', '2', '3', '4', '5', '6'].map((n) => purchaseKeyOf(book(n).affiliateUrl, `bk-${n}`));
    const r = checkPurchasable(keys, stock, { nowMs: NOW, maxAgeDays: 7 });
    expect(keys.map((k) => r.get(k)!.status)).toEqual(['available', 'sold_out', 'not_found', 'mismatched', 'stale', 'unconfirmed']);
    expect(r.get(keys[0])!.checkedAt).toBe(new Date(NOW - 2 * DAY).toISOString());
    // 確認期限を延ばせば（設定）8日前の結果も使える
    expect(checkPurchasable([keys[4]], stock, { nowMs: NOW, maxAgeDays: 10 }).get(keys[4])!.status).toBe('available');
    expect(api.calls).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('同じ商品が複数のメンバーに保存されていれば新しい結果を使う（新しい在庫切れを優先・新しい在庫ありで期限内に）', async () => {
    const stock = await loadStockIndex(['B', 'C']);
    const r = checkPurchasable([booksKeyOf('7'), booksKeyOf('8')], stock, { nowMs: NOW, maxAgeDays: 7 });
    expect(r.get(booksKeyOf('7'))!.status).toBe('sold_out');
    expect(r.get(booksKeyOf('8'))!.status).toBe('available');
  });

  it('カテゴリを指定したらその行だけ読む（D案は「Blu-ray・DVD」）。商品コードの無い商品は商品IDで照合', async () => {
    store.byPerson.D = { 'Blu-ray・DVD': [{ ...book('9', ok(1)), itemUrl: '', affiliateUrl: '', id: 'mn-x' }] };
    const stock = await loadStockIndex(['D'], 'Blu-ray・DVD');
    expect(store.reads).toEqual(['D:Blu-ray・DVD']);
    expect(checkPurchasable([purchaseKeyOf('', 'mn-x')], stock, { nowMs: NOW }).get(purchaseKeyOf('', 'mn-x'))!.status).toBe('available');
    expect(stockIndexOfItems([book('10')]).size).toBe(0);
  });
});

describe('音声を付ける前の最終確認（DB を読み直した販売状況。差し替えずに止める）', () => {
  const goodsTarget = (ns: string[]) => ({ kind: 'person', name: 'A', pagePath: '/person/A', goodsPick: { picks: ns.map((n) => ({ id: `bk-${n}`, title: `商品${n}`, category: '写真集', url: book(n).affiliateUrl })), showProductImages: false, showPrice: false, prLabel: 'PR', layout: 'x' } }) as never;

  it('推しグッズ: 全商品が購入できれば、楽天で確認した日時（purchaseCheckedAt）と最終確認の日時（purchaseRecheckedAt）を付ける', async () => {
    const stock = await loadStockIndex(['A']);
    const r = recheckSiteTargetPurchase('site_goods_pick', goodsTarget(['1']), stock, { nowMs: NOW, maxAgeDays: 7 }) as { goodsPick: { picks: Array<{ purchaseCheckedAt?: string; purchaseRecheckedAt?: string }> } };
    expect(r.goodsPick.picks[0]).toMatchObject({ purchaseCheckedAt: new Date(NOW - 2 * DAY).toISOString(), purchaseRecheckedAt: new Date(NOW).toISOString() });
    expect(api.calls).toBe(0);
  });

  it('1つでも購入できると確認できなければ、理由（在庫切れ・期限切れ・不明）を付けて止める', async () => {
    const stock = await loadStockIndex(['A']);
    expect(() => recheckSiteTargetPurchase('site_goods_pick', goodsTarget(['1', '2', '5', '6']), stock, { nowMs: NOW, maxAgeDays: 7 }))
      .toThrow(/販売終了・在庫切れ.*期限切れ.*販売状況が不明.*差し替えずに止めました/);
  });

  it('ライブDVD・Blu-ray（2026-12-05〜）: 販売形態ごとに確かめ、すべて購入できれば確認日時（最も古いもの）・available。未確認を含めば止めずに unconfirmed（確認日時なし）。在庫切れ・販売終了と確認できたら止める', async () => {
    store.byPerson.M = { 'Blu-ray・DVD': [book('11', ok(1)), book('12', ok(3)), book('14', { stockStatus: 'unavailable', stockCheckedAt: NOW - DAY })] };
    const stock = await loadStockIndex(['M'], 'Blu-ray・DVD');
    const live = (nums: string[]) => ({ kind: 'group', name: 'G', pagePath: '/g', liveHistory: { picks: [{ id: 'p1', title: '公演', releaseDate: '2024-01-01', purchaseCheckedAt: 'old', items: nums.map((n) => ({ format: 'Blu-ray', edition: `盤${n}`, productNumber: n })) }] } }) as never;
    type R = { liveHistory: { picks: Array<{ purchaseCheckedAt?: string; purchaseStatus?: string; purchaseRecheckedAt?: string }> } };
    const r = recheckSiteTargetPurchase('site_live_history', live(['11', '12']), stock, { nowMs: NOW }) as R;
    expect(r.liveHistory.picks[0].purchaseCheckedAt).toBe(new Date(NOW - 3 * DAY).toISOString());
    expect(r.liveHistory.picks[0].purchaseStatus).toBe('available');
    const u = recheckSiteTargetPurchase('site_live_history', live(['11', '13']), stock, { nowMs: NOW }) as R;
    expect(u.liveHistory.picks[0].purchaseStatus).toBe('unconfirmed');
    expect(u.liveHistory.picks[0].purchaseCheckedAt).toBeUndefined();
    expect(u.liveHistory.picks[0].purchaseRecheckedAt).toBe(new Date(NOW).toISOString());
    expect(() => recheckSiteTargetPurchase('site_live_history', live(['11', '14']), stock, { nowMs: NOW })).toThrow(/在庫切れ・販売終了などと確認.*盤14/);
    expect(api.calls).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
