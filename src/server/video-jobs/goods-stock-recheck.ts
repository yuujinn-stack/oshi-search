import 'server-only';
import { getRedis } from '@/lib/redis';
import { getStoredCategoryRow } from '@/lib/product-store';
import { lookupCodeOf, lookupPricesByCode, type LookupCandidate } from '@/lib/price-refresh';
import { createRedisLookupCache, createRedisStateStore } from '@/lib/price-refresh-runner';
import { purchaseMaxAgeDays, type PurchaseStatus } from '@/lib/goods-pick/purchase';
import {
  countFreshAvailable,
  goodsStockStats,
  planStockRecheck,
  statusesOf,
  type GoodsStockStats,
  type RecheckPlanItem,
  type RecheckStop,
} from '@/lib/goods-pick/stock-recheck';
import { GOODS_PICK_MAX, autoPickGoods, isAutoPickable, type GoodsPickCandidate } from '@/lib/goods-pick/core';
import { autoPickDiscovery } from '@/lib/goods-pick/discovery';
import { GOODS_DISCOVERY_COUNT } from '@/lib/goods-pick/labels';
import { LIVE_HISTORY_MAX_PICKS, SUPERSALE_PICK_MAX } from '@/lib/video-site-reel';
import { ownerIndexOfItems, purchaseKeyOf, stockIndexOfItems, type OwnerIndex, type StockIndex } from './purchase-check';
import type { GoodsMode } from './goods-target';
import type { ProductCategory } from '@/types/person';

// 動画で紹介する商品の販売状況の再確認（サーバー専用）。
//
// 価格・在庫の定期更新（GitHub Actions price-refresh）は人物を順番に回るため、人物によっては確認期限（7日）を過ぎたままになる。
// 動画の対象（人物・グループ）に紐づく商品のうち、販売状況が不明・期限切れの商品を、関連の強い順に楽天APIで実際に確認し直して保存する。
// - 確認は定期更新と同じ関数（lookupPricesByCode。楽天ブックスは商品番号の完全一致、楽天市場は商品コードの完全一致）。
//   楽天APIのエラー・429・通信エラーでは何も記録しない（在庫なしと誤って記録しない）
// - 楽天APIの間隔・同時実行は共通の制御（rakuten-api-gate.ts）に従う。1回の呼び出しで確認する件数・時間に上限を置く
// - 必要な件数の購入可能な商品を確認できたら止める（不要な呼び出しをしない）
// - 同じ対象の再確認は同時に1つだけ（Redis のロック）
// - 保存するのは商品データの価格・販売状況の項目だけ（商品の追加・削除・判定・掲載状態・アフィリエイトURLは変えない）。
//   前回の価格から30%以上の変動は反映せず、定期更新と同じ確認待ち（/admin/price-refresh）に入れる
// - 再確認した対象は「よく使う対象」として記録し、定期の再確認（/api/cron/goods-stock-refresh）で期限が切れる前に確認し直す

/** 対象の範囲: goods＝推しグッズ5選・発見3選・楽天スーパーSALE（同じ候補）。live＝ライブDVD・Blu-ray紹介（過去のライブ映像のコーナー） */
export type StockScope = 'goods' | 'live';

export interface StockTarget {
  kind: 'person' | 'group';
  name: string;
  scope: StockScope;
  /** goods の並び（discovery は B案の並び）。件数の判定には影響しない */
  mode?: GoodsMode;
}

/** 対象の商品（関連の強い順のキー）と、保存済みの販売状況・保存先 */
interface Universe {
  keys: string[];
  stock: StockIndex;
  owners: OwnerIndex;
  people: string[];
  /** live だけ: 公演ごとの販売形態のキー（公演の販売形態がすべて購入できると確認できたかの判定用） */
  groups?: string[][];
  /** goods だけ: 候補（関連の強い順）と並び（自動選定で選べる件数の判定用） */
  candidates?: GoodsPickCandidate[];
  mode?: GoodsMode;
}

const keyOfCandidate = (c: GoodsPickCandidate) => purchaseKeyOf(c.url, c.id);

/** テンプレートの自動選定で選ぶ最大件数（推しグッズ5選 5件・発見3選 3件・楽天スーパーSALE 3件） */
export function goodsModeMax(mode: GoodsMode = 'pick'): number {
  return mode === 'discovery' ? GOODS_DISCOVERY_COUNT : mode === 'supersale' ? SUPERSALE_PICK_MAX : GOODS_PICK_MAX;
}

/** 購入可能な候補から、テンプレートの自動選定（種類のばらつき・メンバー個人の商品の上限・公式性等の既存の条件のまま）で選べる件数 */
export function autoPickCount(mode: GoodsMode, available: readonly GoodsPickCandidate[]): number {
  if (mode === 'discovery') return autoPickDiscovery(available).length;
  return autoPickGoods(available, goodsModeMax(mode)).length;
}

const LIVE_CATEGORY: ProductCategory = 'Blu-ray・DVD';

async function loadUniverse(t: StockTarget, nowMs: number): Promise<Universe | null> {
  if (t.scope === 'live') {
    const { loadLiveCorner } = await import('./site-target');
    // scope 'live' はライブDVD・Blu-ray紹介（全グループ対応。セールのリールは販売状況を使わない）
    const corner = await loadLiveCorner(t.kind, t.name, nowMs, 'history');
    if (!corner) return null;
    const stock: StockIndex = new Map();
    const owners: OwnerIndex = new Map();
    for (const person of [...new Set(corner.memberNames)]) {
      const row = await getStoredCategoryRow(person, LIVE_CATEGORY);
      stockIndexOfItems(row?.items ?? [], stock);
      ownerIndexOfItems(person, LIVE_CATEGORY, row?.items ?? [], owners);
    }
    const groups = corner.entries.map((e) => e.items.map((i) => purchaseKeyOf(i.href, i.productId)));
    return { keys: groups.flat(), stock, owners, people: corner.memberNames, groups };
  }
  const { loadGoodsCandidates } = await import('./goods-target');
  const owners: OwnerIndex = new Map();
  const loaded = await loadGoodsCandidates(t.kind, t.name, t.mode ?? 'pick', owners);
  if (!loaded) return null;
  // 確認の順: 自動選定に使える商品（正規流通・公式性・関連を確認できる）を先に、その中は関連の強い順（並べ替えは安定）
  const order = [...loaded.rankedAll].sort((a, b) => Number(!isAutoPickable(a)) - Number(!isAutoPickable(b)));
  return { keys: order.map(keyOfCandidate), stock: loaded.stock, owners, people: loaded.people, candidates: loaded.rankedAll, mode: t.mode ?? 'pick' };
}

/**
 * 必要件数の判定に使う数。goods＝購入可能と確認済みの候補からテンプレートの自動選定で選べる件数。
 * live＝販売形態がすべて購入可能と確認済みの公演の数
 */
function satisfiedCount(u: Universe, nowMs: number, maxAgeDays: number, freshWithinMs?: number): number {
  const fresh = (k: string) => countFreshAvailable([k], u.stock, { nowMs, maxAgeDays, freshWithinMs }) === 1;
  if (u.groups) return u.groups.filter((g) => g.length > 0 && g.every(fresh)).length;
  if (u.candidates) return autoPickCount(u.mode ?? 'pick', u.candidates.filter((c) => fresh(keyOfCandidate(c))));
  return countFreshAvailable(u.keys, u.stock, { nowMs, maxAgeDays, freshWithinMs });
}

/** 既定の必要件数: goods はテンプレートの自動選定の最大件数（5選は5件・発見3選は3件・スーパーSALE は3件）。live は紹介する公演の上限（4公演） */
export function defaultNeed(scope: StockScope, mode?: GoodsMode): number {
  return scope === 'live' ? LIVE_HISTORY_MAX_PICKS : goodsModeMax(mode);
}

export interface StockSummary {
  stats: GoodsStockStats;
  /** 再確認できる商品（未確認・期限切れ等で、楽天の商品番号・商品コードが分かるもの）の数 */
  recheckable: number;
  /** 未確認・期限切れのうち、楽天の商品番号・商品コードが分からず再確認できない数 */
  uncheckable: number;
  /** 必要件数の判定に使う数（goods＝購入可能な商品から自動選定で選べる件数・live＝すべての販売形態が購入可能な公演） */
  satisfied: number;
  /** 対象の人物（グループはメンバー）。関連商品の追加取得のボタンに使う */
  people: string[];
}

const checkableIn = (u: Universe) => (key: string) => {
  const o = u.owners.get(key);
  return !!o && !!lookupCodeOf(o.item);
};

function summarize(u: Universe, nowMs: number, maxAgeDays: number): StockSummary {
  const status = statusesOf(u.keys, u.stock, nowMs, maxAgeDays);
  const plan = planStockRecheck(u.keys, u.stock, { nowMs, maxAgeDays });
  const planAll = planStockRecheck(u.keys, u.stock, { nowMs, maxAgeDays, checkable: () => true });
  const stats = goodsStockStats(u.keys, status);
  return {
    stats,
    recheckable: plan.filter((p) => checkableIn(u)(p.key)).length,
    uncheckable: planAll.filter((p) => !checkableIn(u)(p.key) && (p.reason === 'unconfirmed' || p.reason === 'stale')).length,
    satisfied: satisfiedCount(u, nowMs, maxAgeDays),
    people: u.people,
  };
}

/** 管理画面の表示用: 対象の商品の販売状況の件数（DB の読み取りのみ。楽天APIは呼ばない）。対象が無ければ null */
export async function loadStockSummary(t: StockTarget, nowMs = Date.now()): Promise<StockSummary | null> {
  const u = await loadUniverse(t, nowMs);
  return u ? summarize(u, nowMs, purchaseMaxAgeDays()) : null;
}

export interface RecheckResult {
  /** 楽天APIで確認した件数 */
  attempted: number;
  /** 共有キャッシュ（期限内にほかの人物・定期更新で楽天APIで確認した結果）を記録した件数（楽天APIは呼んでいない） */
  fromCache: number;
  /** 確認した商品のうち、購入できると確認できた数 */
  nowAvailable: number;
  /** 確認した商品の結果の内訳（購入可能以外） */
  outcomes: Partial<Record<Exclude<PurchaseStatus, 'available'>, number>>;
  /** 楽天APIのエラー・通信エラーで確認できなかった数（販売状況は変えていない） */
  failed: number;
  stoppedBy: RecheckStop;
  before: StockSummary;
  after: StockSummary;
  /** 必要な件数に達したか */
  reached: boolean;
}

const LOCK_PREFIX = 'goods-stock-recheck:lock:';
/** 共有キャッシュの結果を使う期限（定期更新の lookupFreshMs と同じ3日） */
const LOOKUP_CACHE_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;
export const WATCH_KEY = 'goods-stock-recheck:watch';
/** よく使う対象として残す期間（これより前に使った対象は定期の再確認から外す） */
export const WATCH_KEEP_MS = 30 * 24 * 60 * 60 * 1000;

/** 対象の識別（よく使う対象・ロック。goods はテンプレートの並び mode も区別する） */
export const targetId = (t: StockTarget) => JSON.stringify(t.scope === 'goods' ? [t.scope, t.kind, t.name, t.mode ?? 'pick'] : [t.scope, t.kind, t.name]);

export function parseWatchMember(m: string): StockTarget | null {
  try {
    const [scope, kind, name, mode] = JSON.parse(m) as unknown[];
    if ((scope !== 'goods' && scope !== 'live') || (kind !== 'person' && kind !== 'group') || typeof name !== 'string' || !name) return null;
    if (scope === 'goods') return { scope, kind, name, mode: mode === 'discovery' || mode === 'supersale' ? mode : 'pick' };
    return { scope, kind, name };
  } catch {
    return null;
  }
}

/** よく使う対象として記録（定期の再確認の対象。失敗しても再確認は続ける） */
async function rememberTarget(t: StockTarget, nowMs: number): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  try {
    await redis.zadd(WATCH_KEY, { score: nowMs, member: targetId(t) });
  } catch (e) {
    console.error('[goods-stock-recheck] よく使う対象の記録に失敗:', String(e).slice(0, 200));
  }
}

/** よく使う対象（最近使った順）。期限を過ぎた対象は消す */
export async function watchedTargets(nowMs = Date.now()): Promise<StockTarget[]> {
  const redis = getRedis();
  if (!redis) return [];
  await redis.zremrangebyscore(WATCH_KEY, 0, nowMs - WATCH_KEEP_MS);
  const members = (await redis.zrange<string[]>(WATCH_KEY, 0, -1, { rev: true })) ?? [];
  return members.flatMap((m) => {
    const t = parseWatchMember(typeof m === 'string' ? m : JSON.stringify(m));
    return t ? [t] : [];
  });
}

async function acquireLock(t: StockTarget, owner: string, ttlMs: number): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return true; // ローカル等（Redis なし）は同時実行の制御なし（楽天APIの間隔の制御は別にある）
  return (await redis.set(LOCK_PREFIX + targetId(t), owner, { nx: true, px: ttlMs })) === 'OK';
}

async function releaseLock(t: StockTarget, owner: string): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  await redis.eval("if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0", [LOCK_PREFIX + targetId(t)], [owner]).catch(() => {});
}

/** 1回にまとめて楽天APIで確認する件数（必要件数に達したかをこの単位で確かめる） */
const RECHECK_BATCH = 5;

/**
 * 販売状況の再確認。未確認・期限切れの商品を関連の強い順に楽天APIで確認して保存し、必要な件数に達したら止める。
 *   need          … 必要な件数（goods＝購入可能な商品から自動選定で選べる件数・live＝すべての販売形態が購入可能な公演）。省略時は defaultNeed
 *   maxCalls      … この呼び出しで楽天APIを使う上限
 *   budgetMs      … この呼び出しの作業時間の上限
 *   onlyKeys      … このキーの商品だけ確認する（台本の確定後の最終確認）
 *   refreshBeforeMs … 購入可能と確認済みでも、確認からこの時間を過ぎたものは確認し直す（定期の再確認。期限切れになる前に）
 * 対象が無ければ null
 */
export async function recheckGoodsStock(
  t: StockTarget,
  opts: { need?: number; maxCalls: number; budgetMs: number; onlyKeys?: ReadonlySet<string>; refreshBeforeMs?: number; remember?: boolean; now?: () => number },
): Promise<RecheckResult | null> {
  const now = opts.now ?? (() => Date.now());
  const startMs = now();
  const deadline = startMs + opts.budgetMs;
  const maxAgeDays = purchaseMaxAgeDays();
  const need = opts.need ?? defaultNeed(t.scope, t.mode);
  const owner = `recheck-${startMs}-${Math.random().toString(36).slice(2)}`;
  const u = await loadUniverse(t, startMs);
  if (!u) return null;
  const before = summarize(u, startMs, maxAgeDays);
  const result = (stoppedBy: RecheckStop, extra: Partial<RecheckResult> = {}): RecheckResult => {
    const after = summarize(u, now(), maxAgeDays);
    return { attempted: 0, fromCache: 0, nowAvailable: 0, outcomes: {}, failed: 0, ...extra, stoppedBy, before, after, reached: satisfiedCount(u, now(), maxAgeDays, opts.refreshBeforeMs) >= need };
  };
  if (opts.remember !== false) await rememberTarget(t, startMs);
  if (!opts.onlyKeys && satisfiedCount(u, startMs, maxAgeDays, opts.refreshBeforeMs) >= need) return result('enough');
  const plan: RecheckPlanItem[] = planStockRecheck(u.keys, u.stock, { nowMs: startMs, maxAgeDays, refreshBeforeMs: opts.refreshBeforeMs, onlyKeys: opts.onlyKeys, checkable: checkableIn(u) });
  if (plan.length === 0) return result('done');
  if (!(await acquireLock(t, owner, opts.budgetMs + 60_000))) return result('locked');

  let attempted = 0;
  let fromCache = 0;
  let failed = 0;
  let stoppedBy: RecheckStop = 'done';
  const checkedKeys: string[] = [];
  const stateStore = createRedisStateStore();
  // 定期更新（GitHub Actions price-refresh）と同じ、コード指定の取得結果の共有キャッシュ（Redis・3日）。
  // 同じ商品が複数の人物に保存されている（グループのCDは全メンバーに保存・人物とグループの両方で再確認する）ため、
  // 期限内に誰かが楽天APIで確認した結果があれば API を呼ばずにその結果（確認日時もそのまま。期限は延ばさない）を記録する
  const lookupCache = createRedisLookupCache(LOOKUP_CACHE_MAX_AGE_MS);
  try {
    const queue = [...plan];
    while (queue.length > 0) {
      if (now() >= deadline) { stoppedBy = 'deadline'; break; }
      const room = opts.maxCalls - attempted;
      if (room <= 0) { stoppedBy = 'max_calls'; break; }
      const batch = queue.splice(0, Math.min(RECHECK_BATCH, room));
      // 保存している人物ごとにまとめて確認（同じ人物の複数カテゴリは1回の呼び出しで）
      const byPerson = new Map<string, LookupCandidate[]>();
      for (const p of batch) {
        const o = u.owners.get(p.key)!;
        const code = lookupCodeOf(o.item)!;
        (byPerson.get(o.person) ?? byPerson.set(o.person, []).get(o.person)!).push({ category: o.category, item: o.item, code });
      }
      const touched = new Set<string>();
      for (const [person, candidates] of byPerson) {
        const r = await lookupPricesByCode(person, candidates, { deadline, now, withStock: true, maxConsecutiveFailures: 3, ...(lookupCache ? { cache: lookupCache, cacheMaxAgeMs: LOOKUP_CACHE_MAX_AGE_MS } : {}) });
        attempted += r.attempted;
        fromCache += r.fromCache;
        failed += r.failed;
        for (const c of candidates) touched.add(JSON.stringify([person, c.category]));
        // 30%以上の価格変動は反映せず、定期更新と同じ確認待ちに入れる（管理画面 /admin/price-refresh）
        if (r.reviews.length && stateStore?.addReviews) await stateStore.addReviews(person, r.reviews.map((x) => ({ ...x, fetchedAt: now() }))).catch(() => {});
        if (r.stoppedBy !== 'done') {
          stoppedBy = r.stoppedBy === 'deadline' ? 'deadline' : r.stoppedBy;
          break;
        }
      }
      checkedKeys.push(...batch.map((p) => p.key));
      // 保存した結果を読み直して索引に反映（確認したカテゴリの行だけ）
      for (const tk of touched) {
        const [person, category] = JSON.parse(tk) as [string, ProductCategory];
        const row = await getStoredCategoryRow(person, category);
        stockIndexOfItems(row?.items ?? [], u.stock);
      }
      if (stoppedBy !== 'done') break;
      if (!opts.onlyKeys && satisfiedCount(u, now(), maxAgeDays, opts.refreshBeforeMs) >= need) { stoppedBy = 'enough'; break; }
    }
  } finally {
    await releaseLock(t, owner);
  }
  const endMs = now();
  const outcomes: RecheckResult['outcomes'] = {};
  let nowAvailable = 0;
  const statusNow = statusesOf(checkedKeys, u.stock, endMs, maxAgeDays);
  for (const k of new Set(checkedKeys)) {
    const st = statusNow.get(k)!.status;
    if (st === 'available') nowAvailable++;
    else outcomes[st] = (outcomes[st] ?? 0) + 1;
  }
  return result(stoppedBy, { attempted, fromCache, failed, nowAvailable, outcomes });
}
