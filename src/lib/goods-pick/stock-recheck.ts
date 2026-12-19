// 動画で紹介する商品の「販売状況の再確認」の計画と集計（純粋関数。楽天API・DB は使わない）。
//
// 実際の再確認（楽天APIで1件ずつ確認して商品データに保存する）は src/server/video-jobs/goods-stock-recheck.ts。
// 確認そのものは価格・在庫の定期更新と同じ関数（src/lib/price-refresh.ts の lookupPricesByCode）を使う。
//
// 方針（2026-12-18）:
// - 販売状況が不明（未確認）・確認期限切れの商品だけを、関連の強い順に再確認する（期限を延ばして「購入できる」とは扱わない）
// - 必要な件数に達したら止める（それ以上は楽天APIを呼ばない）
// - 「確認できなかった（unknown）」と記録されたばかりの商品・在庫なしと確認されたばかりの商品は、すぐには再確認しない
// - リンク切れ・商品情報の不一致は再確認しても変わらないため対象外
import { NO_KEY_PREFIX, purchaseCheckOfStock, type PurchaseCheck, type PurchaseStatus, type StoredStock } from './purchase';

const DAY_MS = 24 * 60 * 60 * 1000;
/** 「確認できなかった（unknown）」と記録されてから再確認しない時間 */
export const UNKNOWN_RECHECK_COOLDOWN_MS = DAY_MS;

/** 管理画面に出す販売状況の件数 */
export interface GoodsStockStats {
  /** 推しサーチに掲載中の関連商品（このテンプレートで選べる範囲。重複なし） */
  registered: number;
  /** 購入できると確認済み（確認期限内） */
  available: number;
  /** 販売状況が不明（未確認・確認できなかった） */
  unconfirmed: number;
  /** 確認期限切れ */
  stale: number;
  /** 在庫なし（メーカー取り寄せ・予約受付中・品切れ・販売終了） */
  outOfStock: number;
  /** リンク切れ・商品情報の不一致 */
  broken: number;
  /** 最も新しい確認日時（ISO。確認の記録が無ければ null） */
  lastCheckedAt: string | null;
}

const OUT_OF_STOCK: ReadonlySet<PurchaseStatus> = new Set<PurchaseStatus>(['backorder', 'preorder', 'sold_out']);
const BROKEN: ReadonlySet<PurchaseStatus> = new Set<PurchaseStatus>(['not_found', 'mismatched']);

/** 商品キーごとの判定（保存済みの販売状況から。純粋関数） */
export function statusesOf(keys: readonly string[], stock: ReadonlyMap<string, StoredStock>, nowMs: number, maxAgeDays: number): Map<string, PurchaseCheck> {
  return new Map(keys.map((k) => [k, purchaseCheckOfStock(stock.get(k), nowMs, maxAgeDays)]));
}

/** 件数の集計（同じキーは1件として数える） */
export function goodsStockStats(keys: readonly string[], status: ReadonlyMap<string, PurchaseCheck>): GoodsStockStats {
  const uniq = [...new Set(keys)];
  const st = (k: string) => status.get(k)?.status ?? 'unconfirmed';
  const at = uniq.map((k) => status.get(k)?.checkedAt ?? '').filter(Boolean).sort();
  return {
    registered: uniq.length,
    available: uniq.filter((k) => st(k) === 'available').length,
    unconfirmed: uniq.filter((k) => st(k) === 'unconfirmed').length,
    stale: uniq.filter((k) => st(k) === 'stale').length,
    outOfStock: uniq.filter((k) => OUT_OF_STOCK.has(st(k))).length,
    broken: uniq.filter((k) => BROKEN.has(st(k))).length,
    lastCheckedAt: at.length ? at[at.length - 1] : null,
  };
}

export type RecheckReason = 'unconfirmed' | 'stale' | 'expiring' | 'old_out_of_stock';

export interface RecheckPlanItem {
  key: string;
  reason: RecheckReason;
}

/**
 * 再確認する商品の順番を決める（keys は関連の強い順）。
 *   1. 未確認・確認期限切れ（関連の強い順）
 *   2. （refreshBeforeMs を指定したときだけ）購入できると確認済みだが、確認から refreshBeforeMs を過ぎて期限が近いもの
 *   3. 在庫なし（取り寄せ・予約・品切れ）と確認されてから確認期限の日数を過ぎたもの（再入荷の確認）
 * 確認できなかった（unknown）と記録されて UNKNOWN_RECHECK_COOLDOWN_MS 以内の商品・リンク切れ・不一致・商品コードの無い商品は入れない。
 * onlyKeys を渡すとそのキーだけ（台本の確定後の最終確認で、紹介する商品だけを確かめる）
 */
export function planStockRecheck(
  keys: readonly string[],
  stock: ReadonlyMap<string, StoredStock>,
  opts: { nowMs: number; maxAgeDays: number; refreshBeforeMs?: number; onlyKeys?: ReadonlySet<string>; checkable?: (key: string) => boolean },
): RecheckPlanItem[] {
  const tiers: RecheckPlanItem[][] = [[], [], []];
  const seen = new Set<string>();
  for (const key of keys) {
    if (seen.has(key)) continue;
    seen.add(key);
    if (opts.onlyKeys && !opts.onlyKeys.has(key)) continue;
    if (key.startsWith(NO_KEY_PREFIX)) continue;
    if (opts.checkable && !opts.checkable(key)) continue;
    const s = stock.get(key);
    const r = purchaseCheckOfStock(s, opts.nowMs, opts.maxAgeDays);
    const age = s ? opts.nowMs - s.checkedAt : Infinity;
    if (r.status === 'unconfirmed') {
      // unknown（確認したが販売状況が分からなかった）と記録されたばかりなら、すぐには聞き直さない
      if (s && s.status === 'unknown' && age < UNKNOWN_RECHECK_COOLDOWN_MS) continue;
      tiers[0].push({ key, reason: 'unconfirmed' });
    } else if (r.status === 'stale') {
      tiers[0].push({ key, reason: 'stale' });
    } else if (r.status === 'available') {
      if (opts.refreshBeforeMs !== undefined && age > opts.refreshBeforeMs) tiers[1].push({ key, reason: 'expiring' });
    } else if (OUT_OF_STOCK.has(r.status)) {
      if (age > opts.maxAgeDays * DAY_MS) tiers[2].push({ key, reason: 'old_out_of_stock' });
    }
  }
  return tiers.flat();
}

/** 購入できると確認済みで、確認から freshWithinMs 以内の商品の数（必要な件数に達したかの判定） */
export function countFreshAvailable(keys: readonly string[], stock: ReadonlyMap<string, StoredStock>, opts: { nowMs: number; maxAgeDays: number; freshWithinMs?: number }): number {
  let n = 0;
  for (const key of new Set(keys)) {
    const s = stock.get(key);
    if (purchaseCheckOfStock(s, opts.nowMs, opts.maxAgeDays).status !== 'available') continue;
    if (opts.freshWithinMs !== undefined && s && opts.nowMs - s.checkedAt > opts.freshWithinMs) continue;
    n++;
  }
  return n;
}

/** 再確認の止まった理由（管理画面の表示） */
export type RecheckStop = 'enough' | 'done' | 'max_calls' | 'deadline' | 'rate_limited' | 'gate' | 'upstream_errors' | 'config_missing' | 'locked';

export const RECHECK_STOP_LABEL: Record<RecheckStop, string> = {
  enough: '必要な件数の購入可能な商品を確認できたため、残りは確認していません',
  done: '再確認できる商品をすべて確認しました',
  max_calls: '1回に確認する件数の上限に達しました（続きを確認できます）',
  deadline: '1回の処理時間の上限に達しました（続きを確認できます）',
  rate_limited: '楽天APIの利用制限（429）を受けたため止めました。時間をおいてから再確認してください（在庫なしとは記録していません）',
  gate: '楽天APIを他の処理（価格・在庫の定期更新など）が使用中のため止めました。少し待ってから再確認してください',
  upstream_errors: '楽天APIのエラー・通信エラーが続いたため止めました（在庫なしとは記録していません）',
  config_missing: '楽天APIの設定がありません',
  locked: '同じ対象の再確認がすでに実行中です',
};
