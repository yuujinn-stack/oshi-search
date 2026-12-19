import { describe, expect, it } from 'vitest';
import { countFreshAvailable, goodsStockStats, planStockRecheck, statusesOf, UNKNOWN_RECHECK_COOLDOWN_MS } from '@/lib/goods-pick/stock-recheck';
import type { StoredStock } from '@/lib/goods-pick/purchase';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 18, 3, 0, 0);
const at = (daysAgo: number) => NOW - daysAgo * DAY;

const stock = new Map<string, StoredStock>([
  ['books:1', { status: 'available', checkedAt: at(1) }], // 購入可能（期限内）
  ['books:2', { status: 'available', checkedAt: at(10) }], // 期限切れ
  // books:3 は記録なし（未確認）
  ['books:4', { status: 'backorder', checkedAt: at(2) }], // 取り寄せ（最近確認）
  ['books:5', { status: 'backorder', checkedAt: at(20) }], // 取り寄せ（確認が古い）
  ['books:6', { status: 'unknown', checkedAt: NOW - UNKNOWN_RECHECK_COOLDOWN_MS / 2 }], // 確認できなかった（直後）
  ['books:7', { status: 'unknown', checkedAt: at(3) }], // 確認できなかった（日数がたった）
  ['books:8', { status: 'not_found', checkedAt: at(30) }], // リンク切れ
  ['books:9', { status: 'available', checkedAt: at(6) }], // 期限の近い購入可能
]);
const keys = ['books:1', 'books:2', 'books:3', 'books:4', 'books:5', 'books:6', 'books:7', 'books:8', 'books:9', 'nokey:x'];

describe('planStockRecheck', () => {
  it('未確認・期限切れを関連の強い順に先に、古い在庫なしを後に。確認したばかりの不明・リンク切れ・商品コードなしは入れない', () => {
    const plan = planStockRecheck(keys, stock, { nowMs: NOW, maxAgeDays: 7 });
    expect(plan).toEqual([
      { key: 'books:2', reason: 'stale' },
      { key: 'books:3', reason: 'unconfirmed' },
      { key: 'books:7', reason: 'unconfirmed' },
      { key: 'books:5', reason: 'old_out_of_stock' },
    ]);
  });

  it('購入可能と確認済みの商品は、refreshBeforeMs を指定したときだけ期限の前に確認し直す', () => {
    const plan = planStockRecheck(keys, stock, { nowMs: NOW, maxAgeDays: 7, refreshBeforeMs: 5 * DAY });
    expect(plan.find((p) => p.key === 'books:9')).toEqual({ key: 'books:9', reason: 'expiring' });
    expect(plan.find((p) => p.key === 'books:1')).toBeUndefined();
    // 期限切れ・未確認が先
    expect(plan[0].reason).toBe('stale');
  });

  it('onlyKeys・checkable で絞る', () => {
    expect(planStockRecheck(keys, stock, { nowMs: NOW, maxAgeDays: 7, onlyKeys: new Set(['books:3', 'books:1']) })).toEqual([{ key: 'books:3', reason: 'unconfirmed' }]);
    expect(planStockRecheck(keys, stock, { nowMs: NOW, maxAgeDays: 7, checkable: (k) => k !== 'books:2' }).map((p) => p.key)).not.toContain('books:2');
  });

  it('同じキーは1回だけ', () => {
    expect(planStockRecheck(['books:3', 'books:3'], stock, { nowMs: NOW, maxAgeDays: 7 })).toHaveLength(1);
  });
});

describe('goodsStockStats・countFreshAvailable', () => {
  it('件数（在庫なし＝取り寄せ・予約・品切れ。リンク切れは別）と最終確認日時', () => {
    const s = goodsStockStats(keys, statusesOf(keys, stock, NOW, 7));
    expect(s).toEqual({
      registered: 10,
      available: 2,
      unconfirmed: 4, // books:3・6・7・nokey:x
      stale: 1,
      outOfStock: 2,
      broken: 1,
      lastCheckedAt: new Date(NOW - UNKNOWN_RECHECK_COOLDOWN_MS / 2).toISOString(),
    });
  });

  it('購入可能の数（freshWithinMs を指定すると、確認が古いものは数えない）', () => {
    expect(countFreshAvailable(keys, stock, { nowMs: NOW, maxAgeDays: 7 })).toBe(2);
    expect(countFreshAvailable(keys, stock, { nowMs: NOW, maxAgeDays: 7, freshWithinMs: 5 * DAY })).toBe(1);
  });

  it('記録の無い商品・期限切れは購入可能に数えない（期限を延ばさない）', () => {
    expect(countFreshAvailable(['books:2', 'books:3'], stock, { nowMs: NOW, maxAgeDays: 7 })).toBe(0);
  });
});
