import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const calls: string[][] = [];
let stock: Record<string, { availability: number; itemPrice: number | null } | 'not_found'> = {};
vi.mock('@/lib/rakuten-event/item-check', () => ({
  apiCheckKey: (x: { itemUrl?: string }) => {
    const m = /\/rb\/(\d+)/.exec(x.itemUrl ?? '');
    return m ? `book:${m[1]}` : null;
  },
  checkRakutenItems: async (items: Array<{ key: string }>) => {
    calls.push(items.map((i) => i.key));
    return items.map((i) => {
      const s = stock[i.key];
      return !s ? { code: i.key === 'book:4' ? 'error' : 'busy' } : s === 'not_found' ? { code: 'not_found' } : { code: 'ok', info: s };
    });
  },
}));
vi.mock('../job-store', () => ({ VideoJobError: class VideoJobError extends Error {} }));

const { checkPurchasable, clearPurchaseMemo, recheckSiteTargetPurchase } = await import('../purchase-check');

const T = (n: string) => ({ key: `book:${n}`, title: `商品${n}`, url: `https://books.rakuten.co.jp/rb/${n}/` });

describe('checkPurchasable（重複の問い合わせを減らす）・recheckSiteTargetPurchase（最終確認）', () => {
  beforeEach(() => {
    calls.length = 0;
    clearPurchaseMemo();
    stock = { 'book:1': { availability: 1, itemPrice: 1000 }, 'book:2': { availability: 0, itemPrice: null }, 'book:3': 'not_found' };
  });

  it('10分以内に確認できた商品は問い合わせ直さない。確認できなかった商品・10分を過ぎた商品は問い合わせる', async () => {
    let now = 1_000_000;
    const a = await checkPurchasable([T('1'), T('2'), T('4')], { now: () => now });
    expect([...a.values()].map((x) => x.status)).toEqual(['available', 'sold_out', 'unconfirmed']);
    now += 5 * 60 * 1000;
    await checkPurchasable([T('1'), T('2'), T('4')], { now: () => now });
    expect(calls).toEqual([['book:1', 'book:2', 'book:4'], ['book:4']]);
    now += 6 * 60 * 1000;
    await checkPurchasable([T('1')], { now: () => now });
    expect(calls.at(-1)).toEqual(['book:1']);
  });

  it('最終確認は使い回さずに必ず問い合わせ、購入できなければ差し替えずに理由付きで止める', async () => {
    await checkPurchasable([T('1')]);
    const picks = (nums: string[]) => nums.map((n) => ({ id: n, title: `商品${n}`, category: '写真集', url: `https://books.rakuten.co.jp/rb/${n}/` }));
    const target = (nums: string[]) => ({ kind: 'person', name: 'X', pagePath: '/person/X', goodsPick: { picks: picks(nums), showProductImages: false, showPrice: false, prLabel: 'PR', layout: 'fullscreen' } }) as never;
    const ok = (await recheckSiteTargetPurchase('site_goods_pick', target(['1']))) as { goodsPick: { picks: Array<{ purchaseRecheckedAt?: string }> } };
    expect(ok.goodsPick.picks[0].purchaseRecheckedAt).toBeTruthy();
    expect(calls.at(-1)).toEqual(['book:1']);
    await expect(recheckSiteTargetPurchase('site_goods_pick', target(['1', '2', '3']))).rejects.toThrow(/販売終了・在庫切れ.*リンク切れ・商品情報の不一致.*差し替えずに止めました/);
  });

  it('ライブは販売形態ごとに商品番号で確認する', async () => {
    const t = { kind: 'group', name: 'G', pagePath: '/groups/G', liveHistory: { picks: [{ id: 'p', title: 'LIVE', releaseDate: '2020-01-01', items: [{ format: 'DVD', edition: '通常盤', productNumber: '1' }] }], showProductImages: false, hidePrice: true, showPrice: false, prLabel: 'PR', layout: 'fullscreen' } } as never;
    const r = (await recheckSiteTargetPurchase('site_live_history', t)) as { liveHistory: { picks: Array<{ purchaseRecheckedAt?: string }> } };
    expect(calls.at(-1)).toEqual(['book:1']);
    expect(r.liveHistory.picks[0].purchaseRecheckedAt).toBeTruthy();
  });
});

describe('楽天APIが止まったとき', () => {
  it('混雑・利用制限（429）などは、商品を除外して選び直さずに理由を付けて止める', async () => {
    clearPurchaseMemo();
    stock = {};
    await expect(checkPurchasable([T('9')])).rejects.toThrow(/楽天APIが混雑中.*時間をおいて/);
  });
});
