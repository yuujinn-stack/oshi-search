import { describe, expect, it } from 'vitest';
import { NO_KEY_PREFIX, purchaseExcludedSummary, purchaseStatusOf, selectWithPurchaseCheck, type PurchaseCheck, type PurchaseStatus } from '@/lib/goods-pick/purchase';

const AT = '2026-11-27T01:00:00.000Z';

describe('purchaseStatusOf（楽天の確認結果 → 購入できるか）', () => {
  it('在庫あり・価格ありだけ available。品切れ・価格なしは sold_out、該当なしは not_found、それ以外は unconfirmed', () => {
    expect(purchaseStatusOf({ code: 'ok', info: { availability: 1, itemPrice: 3850 } })).toBe('available');
    expect(purchaseStatusOf({ code: 'ok', info: { availability: 0, itemPrice: null } })).toBe('sold_out');
    expect(purchaseStatusOf({ code: 'ok', info: { availability: 1, itemPrice: null } })).toBe('sold_out');
    expect(purchaseStatusOf({ code: 'not_found' })).toBe('not_found');
    for (const code of ['busy', 'cooldown', 'rate_limited', 'unavailable', 'config_missing', 'error', 'skipped', 'no_item_code']) expect(purchaseStatusOf({ code })).toBe('unconfirmed');
    expect(purchaseStatusOf(undefined)).toBe('unconfirmed');
  });
});

describe('selectWithPurchaseCheck（選ぶ → 確認 → 除いて選び直す）', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'f'];
  const status: Record<string, PurchaseStatus> = { a: 'available', b: 'sold_out', c: 'available', d: 'not_found', e: 'available', f: 'available' };
  const makeCheck = (log: string[][]) => async (keys: string[]) => {
    log.push(keys);
    return new Map<string, PurchaseCheck>(keys.map((k) => [k, { status: status[k], checkedAt: AT }]));
  };
  const pick3 = (usable: (k: string) => boolean) => items.filter(usable).slice(0, 3);

  it('購入できない商品を除いて、次の商品で選び直す（確認するのは選んだ商品だけ・同じ商品は2回確認しない）', async () => {
    const log: string[][] = [];
    const r = await selectWithPurchaseCheck({ pick: pick3, keysOf: (k) => [k], check: makeCheck(log), maxChecks: 20 });
    expect(r.picks).toEqual(['a', 'c', 'e']);
    expect(log).toEqual([['a', 'b', 'c'], ['d'], ['e']]);
    expect(r.excluded).toEqual([{ key: 'b', status: 'sold_out' }, { key: 'd', status: 'not_found' }]);
    expect(purchaseExcludedSummary(r.excluded)).toBe('販売終了・在庫切れ 1件・リンク切れ・商品情報の不一致 1件');
  });

  it('確認の上限を超えた商品は確認せずに除外（unconfirmed）。足りなければ足りないまま（関係の無い商品で埋めない）', async () => {
    const log: string[][] = [];
    const r = await selectWithPurchaseCheck({ pick: pick3, keysOf: (k) => [k], check: makeCheck(log), maxChecks: 3 });
    expect(log.flat()).toEqual(['a', 'b', 'c']);
    expect(r.picks).toEqual(['a', 'c']);
    expect(r.excluded.filter((x) => x.status === 'unconfirmed').map((x) => x.key)).toEqual(['d', 'e', 'f']);
  });

  it('商品コードが分からない商品・API が結果を返さなかった商品は unconfirmed で除外', async () => {
    const keys = [`${NO_KEY_PREFIX}x`, 'a', 'c', 'e'];
    const r = await selectWithPurchaseCheck({
      pick: (u) => keys.filter(u).slice(0, 2),
      keysOf: (k) => [k],
      check: async (ks) => new Map(ks.filter((k) => k !== 'a').map((k) => [k, { status: 'available' as const, checkedAt: AT }])),
      maxChecks: 20,
    });
    expect(r.picks).toEqual(['c', 'e']);
    expect(r.excluded.map((x) => [x.key, x.status])).toEqual([[`${NO_KEY_PREFIX}x`, 'unconfirmed'], ['a', 'unconfirmed']]);
  });

  it('1つの紹介に複数の商品（D案の公演の販売形態）: 購入できない販売形態だけを除き、全部除いた公演は選ばない', async () => {
    const perf: Record<string, string[]> = { p1: ['a', 'b'], p2: ['d'], p3: ['e', 'f'] };
    const r = await selectWithPurchaseCheck({
      pick: (u) => Object.entries(perf).map(([id, ks]) => ({ id, keys: ks.filter(u) })).filter((x) => x.keys.length > 0).slice(0, 2),
      keysOf: (x) => x.keys,
      check: makeCheck([]),
      maxChecks: 20,
    });
    expect(r.picks).toEqual([{ id: 'p1', keys: ['a'] }, { id: 'p3', keys: ['e', 'f'] }]);
  });
});

describe('紹介する商品の確定情報（siteProductManifestOf・diffSiteProductManifest）', () => {
  it('推しグッズは商品ID・商品名・種類、ライブは販売形態の商品番号まで比べる。違えば内容を返す', async () => {
    const { siteProductManifestOf, diffSiteProductManifest } = await import('@/lib/video-site-reel');
    const goods = (titles: string[]) =>
      ({ kind: 'group', name: 'M!LK', pagePath: '/groups/M!LK', goodsDiscovery: { picks: titles.map((t, i) => ({ id: `id${i}`, title: t, category: '写真集', url: `https://books.rakuten.co.jp/rb/${i}/` })), showProductImages: false, showPrice: false, prLabel: 'PR', layout: 'fullscreen', theme: 'pink' } }) as never;
    const a = siteProductManifestOf('site_goods_discovery', goods(['A', 'B', 'C']))!;
    expect(a.items.map((x) => x.title)).toEqual(['A', 'B', 'C']);
    expect(diffSiteProductManifest(a, siteProductManifestOf('site_goods_discovery', goods(['A', 'B', 'C']))!)).toBeNull();
    expect(diffSiteProductManifest(a, siteProductManifestOf('site_goods_discovery', goods(['A', 'X', 'C']))!)).toMatch(/2件目「B」→「X」/);
    const live = (nums: string[]) =>
      ({ kind: 'group', name: 'M!LK', pagePath: '/groups/M!LK', liveHistory: { picks: [{ id: 'p', title: 'LIVE', releaseDate: '2020-01-01', items: nums.map((n) => ({ format: 'DVD', edition: '通常盤', productNumber: n })) }], showProductImages: false, hidePrice: true, showPrice: false, prLabel: 'PR', layout: 'fullscreen' } }) as never;
    const l = siteProductManifestOf('site_live_history', live(['2', '1']))!;
    expect(l.items[0].productNumbers).toEqual(['1', '2']);
    expect(diffSiteProductManifest(l, siteProductManifestOf('site_live_history', live(['1']))!)).toMatch(/販売形態/);
    expect(siteProductManifestOf('site_person_search', live(['1']))).toBeNull();
  });
});
