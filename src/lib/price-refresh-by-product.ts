// 商品単位の価格・販売状況の確認（価格の分割自動更新の「商品単位モード」。GitHub Actions price-refresh から呼ぶ）。
//
// 同じ楽天の商品が多くの人物に保存されている（2026-12-20 時点で、コード指定できる公開中の商品 38,731 行が 8,967 種類）。
// 人物ごとの確認（price-refresh-runner の (B) コード指定）では同じ商品を人物の数だけ確認していたため、
// 商品コード（楽天ブックスの商品番号・楽天市場の店舗コード:商品ID）ごとに楽天APIを1回だけ呼び、その結果を
// 同じ商品コードを保存しているすべての人物の商品データに反映する。
//
// - 確認・反映は従来と同じ関数（lookupPricesByCode → applyPriceUpdates）。商品コードの完全一致だけを同じ商品とみなす
//   （別の店舗・別の版の商品は商品コードが違うため混同しない）。保存直前に最新の行を読み直し、同じIDで同一性キーも一致する商品だけ
//   価格・販売状況の項目を更新する（商品・人物との紐づけ・アフィリエイトURL・判定は変えない。前回の価格から30%以上の変動は確認待ち）。
// - 楽天APIの 429・エラー・通信エラーでは何も記録しない（在庫切れとは記録しない）。429 は1回、エラーは3回続いたらその回を終える。
// - 共有キャッシュ（price-lookup:*、3日）を使う。動画の販売状況の再確認などで確認済みの商品は楽天APIを呼ばない。
// - 優先順位（planProductRefresh）：動画で使う人物の商品・人物ページの上位の商品（商品名に人物名を含む＝人物ページで先に並ぶ）を先に、
//   未確認・確認期限切れを先に。優先度の低い商品も、最後の確認から LONG_UNCHECKED_DAYS 日を過ぎたら優先して確認する（永久に残らない）。
// - 保存の直前・直後に、保存した人物の「価格以外」の指紋（price-refresh-runner と同じ）を比べ、変わっていたら自動停止する。
// - 実行ロック・自動停止の印は人物単位の実行と共通（同時に2つ動かない）。
import { neonSql } from '@/db/client';
import { getRedis } from '@/lib/redis';
import { productIdentityKey } from '@/lib/product-store';
import { lookupCodeOf, lookupPricesByCode, type LookupCache, type LookupCandidate, type LookupResult, type LookupReview } from '@/lib/price-refresh';
import {
  MAX_CONSECUTIVE_FAILURES,
  fingerprintDiff,
  type HaltInfo,
  type PersonFingerprint,
  type RefreshStateStore,
  type TimedPriceReview,
} from '@/lib/price-refresh-runner';
import { countDbRead } from '@/lib/price-refresh-io';
import type { RakutenItem, StockStatus } from '@/types/rakuten';
import type { ProductCategory } from '@/types/person';

const DAY_MS = 24 * 60 * 60 * 1000;

/** 確認の期限（動画・公開画面で「購入可能」とみなす期間。src/lib/goods-pick/purchase.ts の既定 7日と同じ） */
export const CHECK_MAX_AGE_DAYS = 7;
/** 優先する商品は、期限の何日前から確認し直すか（期限切れになる前に確認する） */
export const PRIORITY_REFRESH_BEFORE_DAYS = 2;
/** 購入できないと確認済み（品切れ・見つからない・別の商品）で優先度の低い商品の確認の間隔 */
export const NOT_PURCHASABLE_INTERVAL_DAYS = 30;
/** 優先度に関係なく、最後の確認からこの日数を過ぎた商品は優先して確認する（優先度の低い商品が永久に更新されないことを防ぐ） */
export const LONG_UNCHECKED_DAYS = 30;
/** この期間内に確認済みの人物の行には反映しない（保存の回数を減らす。共有キャッシュと同じ考え方） */
export const HOLDER_FRESH_MS = DAY_MS;
/** 1回の確認（保存）でまとめる商品コードの数 */
export const BATCH_CODES = 100;
/** 共有キャッシュの結果を使う期限（price-refresh-runner の lookupFreshMs と同じ3日） */
export const LOOKUP_CACHE_MAX_AGE_MS = 3 * DAY_MS;
/** 動画の販売状況の再確認の「よく使う対象」（src/server/video-jobs/goods-stock-recheck.ts の WATCH_KEY と同じ。読み取りだけ） */
export const VIDEO_WATCH_KEY = 'goods-stock-recheck:watch';
/** よく使う対象として扱う期間（goods-stock-recheck.ts の WATCH_KEEP_MS と同じ30日） */
export const VIDEO_WATCH_KEEP_MS = 30 * DAY_MS;

/** 商品単位の直近の実行の要約・確認状況・実行の履歴（管理画面 /admin/price-refresh の表示用） */
export const BY_PRODUCT_LAST_RUN_KEY = 'price-refresh:by-product:last-run';
export const BY_PRODUCT_COVERAGE_KEY = 'price-refresh:by-product:coverage';
export const RUN_HISTORY_KEY = 'price-refresh:run-history';
/** 実行の履歴の件数（1日4回×約15日） */
export const RUN_HISTORY_MAX = 60;

const PURCHASABLE: ReadonlySet<string> = new Set(['available', 'backorder', 'preorder']);
const NOT_PURCHASABLE: ReadonlySet<string> = new Set(['unavailable', 'not_found', 'mismatched']);

/** 商品コードを保存している人物の商品（索引の1行。価格・販売状況の確認に必要な項目だけ） */
export interface ProductHolder {
  person: string;
  category: ProductCategory;
  item: Pick<RakutenItem, 'id' | 'itemUrl' | 'affiliateUrl' | 'itemCode' | 'priceFetchedAt' | 'stockCheckedAt' | 'stockStatus'>;
  /** 商品名に人物名を含む（人物ページで本人の商品として先に並ぶ。src/lib/product-display-score.ts の本人名入り） */
  named: boolean;
}

export interface ProductEntry {
  code: string;
  holders: ProductHolder[];
}

export interface ProductIndex {
  entries: ProductEntry[];
  /** 公開中（判定 related）の商品の行数（コード指定できない行も含む） */
  relatedRows: number;
  /** コード指定できる行 */
  lookupRows: number;
}

/** 索引を作る（純粋関数）。商品コードが同じ行をまとめる（コードが分からない行は含めない＝推測しない） */
export function buildProductIndex(holders: readonly ProductHolder[], relatedRows = holders.length): ProductIndex {
  const byCode = new Map<string, ProductHolder[]>();
  let lookupRows = 0;
  for (const h of holders) {
    const code = lookupCodeOf(h.item);
    if (!code) continue;
    lookupRows++;
    const list = byCode.get(code);
    if (list) list.push(h); else byCode.set(code, [h]);
  }
  return { entries: [...byCode].map(([code, hs]) => ({ code, holders: hs })), relatedRows, lookupRows };
}

/**
 * カテゴリ検索だけで更新する商品（コード指定できず、楽天の同一性キーはある公開中の商品）の、人物 → カテゴリ → 件数（純粋関数）。
 * 商品単位の確認と同じ lookupCodeOf で分けるため、どちらにも入らない商品は「楽天の商品を特定できない」商品だけ（従来も更新できない）
 */
export function searchOnlyTargetsOf(holders: readonly ProductHolder[]): Map<string, Partial<Record<ProductCategory, number>>> {
  const out = new Map<string, Partial<Record<ProductCategory, number>>>();
  for (const h of holders) {
    if (lookupCodeOf(h.item) || !productIdentityKey(h.item)) continue;
    const m = out.get(h.person) ?? {};
    m[h.category] = (m[h.category] ?? 0) + 1;
    out.set(h.person, m);
  }
  return out;
}

/** 行の最後の確認日時（価格の取得・販売状況の確認の新しい方。無ければ null＝未確認） */
export function holderCheckedAt(h: Pick<ProductHolder, 'item'>): number | null {
  const a = typeof h.item.priceFetchedAt === 'number' ? h.item.priceFetchedAt : 0;
  const b = typeof h.item.stockCheckedAt === 'number' ? h.item.stockCheckedAt : 0;
  const t = Math.max(a, b);
  return t > 0 ? t : null;
}

/** 優先の理由（管理画面・ログの表示用） */
export type ProductPriorityReason =
  | 'video_unconfirmed'   // 動画で使う人物の商品：未確認・期限切れ
  | 'video_expiring'      // 動画で使う人物の商品：期限が近い
  | 'page_unconfirmed'    // 人物ページの上位の商品：未確認・期限切れ
  | 'long_unchecked'      // 優先度に関係なく、長期間（LONG_UNCHECKED_DAYS 日以上）確認していない
  | 'unconfirmed'         // 一度も確認していない
  | 'page_expiring'       // 人物ページの上位の商品：期限が近い
  | 'expired'             // 確認期限切れ
  | 'not_purchasable';    // 購入できないと確認済み（間隔を延ばして確認し直す）

export const PRIORITY_REASON_LABEL: Record<ProductPriorityReason, string> = {
  video_unconfirmed: '動画で使う商品（未確認・期限切れ）',
  video_expiring: '動画で使う商品（期限が近い）',
  page_unconfirmed: '人物ページの上位の商品（未確認・期限切れ）',
  long_unchecked: `${LONG_UNCHECKED_DAYS}日以上確認していない商品`,
  unconfirmed: '未確認の商品',
  page_expiring: '人物ページの上位の商品（期限が近い）',
  expired: '確認期限切れの商品',
  not_purchasable: `購入できないと確認済みの商品（${NOT_PURCHASABLE_INTERVAL_DAYS}日ごと）`,
};

const REASON_ORDER: ProductPriorityReason[] = ['video_unconfirmed', 'video_expiring', 'page_unconfirmed', 'long_unchecked', 'unconfirmed', 'page_expiring', 'expired', 'not_purchasable'];

export interface PlannedProduct {
  code: string;
  reason: ProductPriorityReason;
  /** 保存している人物の中で最も古い確認日時（null＝未確認の行がある） */
  oldestCheckedAt: number | null;
  /** 反映先（直近 HOLDER_FRESH_MS 以内に確認済みの行は除く） */
  holders: ProductHolder[];
}

export interface PlanOptions {
  nowMs: number;
  /** 動画で使う人物（よく使う対象のメンバー・優先する人物） */
  videoPersons?: ReadonlySet<string>;
  maxAgeDays?: number;
}

/**
 * 確認する商品と順番（純粋関数）。確認が必要な商品だけを、優先の理由の順 → 古い順（未確認が先）→ 保存している人数の多い順に並べる。
 * - 動画で使う人物・人物ページの上位の商品は、期限（7日）の2日前から確認し直す
 * - それ以外は、未確認・期限切れになったら確認する
 * - 購入できないと確認済みの商品（優先度の低いもの）は30日ごと
 * - どの商品も、最後の確認から30日を過ぎたら優先度に関係なく先に確認する
 */
export function planProductRefresh(index: ProductIndex, opts: PlanOptions): PlannedProduct[] {
  const maxAgeMs = (opts.maxAgeDays ?? CHECK_MAX_AGE_DAYS) * DAY_MS;
  const expiringMs = Math.max(1, (opts.maxAgeDays ?? CHECK_MAX_AGE_DAYS) - PRIORITY_REFRESH_BEFORE_DAYS) * DAY_MS;
  const out: PlannedProduct[] = [];
  for (const e of index.entries) {
    const times = e.holders.map(holderCheckedAt);
    const oldest = times.some((t) => t === null) ? null : Math.min(...(times as number[]));
    const age = oldest === null ? Infinity : opts.nowMs - oldest;
    const video = !!opts.videoPersons?.size && e.holders.some((h) => opts.videoPersons!.has(h.person));
    const page = e.holders.some((h) => h.named);
    const stale = oldest === null || age >= maxAgeMs;
    const notPurchasable = oldest !== null && e.holders.every((h) => NOT_PURCHASABLE.has(String(h.item.stockStatus ?? '')));
    let reason: ProductPriorityReason | null = null;
    if (video && stale) reason = 'video_unconfirmed';
    else if (video && age >= expiringMs) reason = 'video_expiring';
    else if (page && stale && !notPurchasable) reason = 'page_unconfirmed';
    else if (age !== Infinity && age >= LONG_UNCHECKED_DAYS * DAY_MS) reason = 'long_unchecked';
    else if (oldest === null) reason = 'unconfirmed';
    else if (page && age >= expiringMs && !notPurchasable) reason = 'page_expiring';
    else if (notPurchasable) reason = age >= NOT_PURCHASABLE_INTERVAL_DAYS * DAY_MS ? 'not_purchasable' : null;
    else if (stale) reason = 'expired';
    if (!reason) continue;
    const holders = e.holders.filter((h) => { const t = holderCheckedAt(h); return t === null || opts.nowMs - t >= HOLDER_FRESH_MS; });
    if (holders.length === 0) continue;
    out.push({ code: e.code, reason, oldestCheckedAt: oldest, holders });
  }
  const rank = new Map(REASON_ORDER.map((r, i) => [r, i]));
  return out.sort((a, b) =>
    rank.get(a.reason)! - rank.get(b.reason)!
    || (a.oldestCheckedAt ?? 0) - (b.oldestCheckedAt ?? 0)
    || b.holders.length - a.holders.length
    || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
}

/** 確認の枠のうち、優先度に関係なく「最後の確認が最も古い商品（未確認が先）」に回す割合（4件に1件） */
export const FAIR_SHARE_EVERY = 4;

/**
 * 優先順の一覧に、古い順の一覧を一定の割合（FAIR_SHARE_EVERY 件に1件）で差し込む（純粋関数）。
 * 優先度の高い商品が多くても、1回の実行の枠の 1/FAIR_SHARE_EVERY は優先度の低い未確認・長期間未確認の商品に使われる
 * （優先度の高い商品だけで枠を使い切って、ほかの商品が更新されないままにならない）。
 */
export function interleaveFairShare(plan: readonly PlannedProduct[], every = FAIR_SHARE_EVERY): PlannedProduct[] {
  const byAge = [...plan].sort((a, b) =>
    (a.oldestCheckedAt ?? 0) - (b.oldestCheckedAt ?? 0) || b.holders.length - a.holders.length || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
  const used = new Set<string>();
  const out: PlannedProduct[] = [];
  let i = 0, j = 0;
  const nextFrom = (list: readonly PlannedProduct[], k: number): [PlannedProduct | undefined, number] => {
    while (k < list.length && used.has(list[k].code)) k++;
    return [list[k], k];
  };
  while (out.length < plan.length) {
    let p: PlannedProduct | undefined;
    if (every > 0 && (out.length + 1) % every === 0) [p, j] = nextFrom(byAge, j);
    if (!p) [p, i] = nextFrom(plan, i);
    if (!p) [p, j] = nextFrom(byAge, j);
    if (!p) break;
    used.add(p.code);
    out.push(p);
  }
  return out;
}

/** 商品単位の確認状況（管理画面の表示用） */
export interface ProductCoverage {
  at: number;
  /** コード指定できる商品の種類 */
  products: number;
  /** そのうち、保存しているすべての人物の行が期限（7日）以内に確認済み */
  confirmed: number;
  /** 一度も確認していない行がある */
  unconfirmed: number;
  /** 確認済みだが期限切れの行がある（未確認の行は無い） */
  expired: number;
  /** 期限内に確認済みのうち、購入できると確認できた（すべての行が購入可能） */
  purchasable: number;
  /** 動画で使う人物の商品の種類と、そのうち期限内に確認済みの数 */
  video: { products: number; confirmed: number };
  /** 人物ページの上位の商品の種類と、そのうち期限内に確認済みの数 */
  page: { products: number; confirmed: number };
  /** 公開中の商品の行（人物×商品）と、コード指定できる行（残りはカテゴリ検索でだけ更新できる） */
  relatedRows: number;
  lookupRows: number;
  /** 同じ商品を複数の人物が保存している分（行 − 種類）＝商品単位にして減る確認の数 */
  duplicateRows: number;
  /** 次に確認する商品の数（理由ごと） */
  due: Partial<Record<ProductPriorityReason, number>>;
}

/** 確認状況を数える（純粋関数） */
export function coverageOf(index: ProductIndex, plan: readonly PlannedProduct[], opts: PlanOptions): ProductCoverage {
  const maxAgeMs = (opts.maxAgeDays ?? CHECK_MAX_AGE_DAYS) * DAY_MS;
  const c: ProductCoverage = {
    at: opts.nowMs, products: index.entries.length, confirmed: 0, unconfirmed: 0, expired: 0, purchasable: 0,
    video: { products: 0, confirmed: 0 }, page: { products: 0, confirmed: 0 },
    relatedRows: index.relatedRows, lookupRows: index.lookupRows, duplicateRows: index.lookupRows - index.entries.length, due: {},
  };
  for (const e of index.entries) {
    const times = e.holders.map(holderCheckedAt);
    const never = times.some((t) => t === null);
    const fresh = !never && times.every((t) => opts.nowMs - (t as number) < maxAgeMs);
    if (fresh) c.confirmed++; else if (never) c.unconfirmed++; else c.expired++;
    if (fresh && e.holders.every((h) => PURCHASABLE.has(String(h.item.stockStatus ?? '')))) c.purchasable++;
    if (opts.videoPersons?.size && e.holders.some((h) => opts.videoPersons!.has(h.person))) { c.video.products++; if (fresh) c.video.confirmed++; }
    if (e.holders.some((h) => h.named)) { c.page.products++; if (fresh) c.page.confirmed++; }
  }
  for (const p of plan) c.due[p.reason] = (c.due[p.reason] ?? 0) + 1;
  return c;
}

// ── DB の読み取り ─────────────────────────────────────────────────────────────

/**
 * 索引の行を DB から読む（読み取りのみ）。公開中（判定 related）の商品すべて（コード指定できるかは lookupCodeOf で決める。
 * SQL の近似で絞ると、どちらの更新にも入らない商品ができるため絞らない）。商品名は読まない（転送量を抑える。
 * 楽天ブックスの検索語は確認する商品だけ後で読む）。人物名を含むかは DB 側で判定する。
 */
export async function loadProductHolders(): Promise<{ holders: ProductHolder[]; relatedRows: number }> {
  const rows = (await neonSql`
    SELECT p.person_name AS p, p.category AS c,
      json_build_array(t.e->'id', t.e->'itemUrl', t.e->'affiliateUrl', t.e->'itemCode', t.e->'priceFetchedAt', t.e->'stockCheckedAt', t.e->'stockStatus',
        strpos(replace(replace(coalesce(t.e->>'title', ''), ' ', ''), '　', ''), replace(replace(p.person_name, ' ', ''), '　', '')) > 0) AS e
    FROM products p CROSS JOIN LATERAL jsonb_array_elements(p.items) AS t(e)
    JOIN verdicts v ON v.person_name = p.person_name AND v.product_id = t.e->>'id' AND v.verdict = 'related'`) as { p: string; c: ProductCategory; e: unknown[] }[];
  countDbRead(0, rows);
  const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
  const num = (v: unknown) => (typeof v === 'number' ? v : undefined);
  const holders = rows.map(({ p, c, e }) => ({
    person: p,
    category: c,
    item: {
      id: String(e[0] ?? ''),
      itemUrl: str(e[1]) ?? '',
      affiliateUrl: str(e[2]) ?? '',
      itemCode: str(e[3]),
      priceFetchedAt: num(e[4]),
      stockCheckedAt: num(e[5]),
      stockStatus: str(e[6]) as StockStatus | undefined,
    },
    named: e[7] === true,
  } satisfies ProductHolder));
  return { holders, relatedRows: holders.length };
}

/** 確認する商品の商品名（楽天ブックスの検索語に使う）を読む。キーは JSON [人物, カテゴリ, 商品ID] */
export async function loadHolderTitles(holders: readonly ProductHolder[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (holders.length === 0) return out;
  const rows = (await neonSql.query(
    `SELECT u.person, u.category, u.id, t.e->>'title' AS title
     FROM unnest($1::text[], $2::text[], $3::text[]) AS u(person, category, id)
     JOIN products p ON p.person_name = u.person AND p.category = u.category
     CROSS JOIN LATERAL jsonb_array_elements(p.items) AS t(e)
     WHERE t.e->>'id' = u.id`,
    [holders.map((h) => h.person), holders.map((h) => h.category), holders.map((h) => h.item.id)],
  )) as { person: string; category: string; id: string; title: string | null }[];
  countDbRead(0, rows);
  for (const r of rows) if (r.title) out.set(JSON.stringify([r.person, r.category, r.id]), r.title);
  return out;
}

/** 複数の人物の「価格以外」の指紋（price-refresh-runner の fingerprintFromDb と同じ計算を、人物をまとめて1回で） */
export async function fingerprintsFromDb(persons: readonly string[]): Promise<Map<string, PersonFingerprint>> {
  const out = new Map<string, PersonFingerprint>();
  if (persons.length === 0) return out;
  const prows = (await neonSql.query(
    `SELECT p.person_name AS person, p.category, count(t.e)::int AS n,
       md5(coalesce(string_agg((t.e - ARRAY['price','priceFetchedAt','stockStatus','stockCheckedAt'])::text, '|' ORDER BY t.i), '')) AS h
     FROM products p LEFT JOIN LATERAL jsonb_array_elements(p.items) WITH ORDINALITY AS t(e, i) ON true
     WHERE p.person_name = ANY($1::text[])
     GROUP BY p.person_name, p.category`,
    [persons],
  )) as { person: string; category: string; n: number; h: string }[];
  const vrows = (await neonSql.query(
    `SELECT person_name AS person, count(*)::int AS n,
       md5(coalesce(string_agg(product_id || ':' || verdict || ':' || score::text || ':' || source || ':' || coalesce(reason, '') || ':' || coalesce(prompt_version, ''), '|' ORDER BY product_id), '')) AS h
     FROM verdicts WHERE person_name = ANY($1::text[]) GROUP BY person_name`,
    [persons],
  )) as { person: string; n: number; h: string }[];
  for (const p of persons) out.set(p, { products: {}, verdicts: { count: 0, hash: md5Empty } });
  for (const r of prows) out.get(r.person)!.products[r.category] = { count: r.n, hash: r.h };
  for (const r of vrows) out.get(r.person)!.verdicts = { count: r.n, hash: r.h };
  return out;
}
// 判定が1件も無い人物の verdicts のハッシュ（fingerprintFromDb は md5('') を返す）
const md5Empty = 'd41d8cd98f00b204e9800998ecf8427e';

// ── 実行 ─────────────────────────────────────────────────────────────────────

export interface ByProductRunOptions {
  /** 新しい作業を始めてよい期限（epoch ms） */
  deadline: number;
  /** 楽天APIの回数の上限（この実行の商品単位の分） */
  maxApiCalls: number;
  store: RefreshStateStore;
  cache: LookupCache | null;
  now?: () => number;
  videoPersons?: ReadonlySet<string>;
  /** 手動テスト用：この商品コードだけ確認する（優先順位・確認の間隔は無視） */
  onlyCodes?: readonly string[];
  maxConsecutiveFailures?: number;
  /** 読み込んだ索引の行（カテゴリ検索だけの実行の対象 searchOnlyTargetsOf を作るため。DB を2回読まない） */
  onHolders?: (holders: readonly ProductHolder[]) => void;
  /** テスト用 */
  loadHolders?: () => Promise<{ holders: ProductHolder[]; relatedRows: number }>;
  loadTitles?: (holders: readonly ProductHolder[]) => Promise<Map<string, string>>;
  fingerprints?: (persons: readonly string[]) => Promise<Map<string, PersonFingerprint>>;
  lookup?: typeof lookupPricesByCode;
  leaseYieldMs?: number;
}

export interface ByProductRunSummary {
  status: 'ok' | 'locked' | 'halted' | 'config_missing';
  stoppedBy: 'all_done' | 'max_api_calls' | 'deadline' | 'rate_limited' | 'upstream_errors' | 'gate' | 'config_missing' | 'locked' | 'halted';
  /** 確認する必要があった商品（種類） */
  due: number;
  /** この実行で確認に回した商品（種類） */
  planned: number;
  /** 楽天APIを呼んだ回数 */
  apiCalls: number;
  /** 共有キャッシュ・同じ商品の他の人物の分（楽天APIは呼んでいない） */
  fromCache: number;
  /** 確認できた商品（種類） */
  resolvedProducts: number;
  /** 価格を反映した行（人物×商品） */
  appliedItems: number;
  /** 販売状況を記録した行 */
  stockItems: number;
  /** 保存した商品データの行（人物×カテゴリ） */
  rowsWritten: number;
  /** 反映先の人物（延べではなく人数） */
  persons: number;
  notFound: number;
  mismatched: number;
  unavailable: number;
  failed: number;
  priceReviews: number;
  /** 確認に回した商品の理由ごとの数 */
  byReason: Partial<Record<ProductPriorityReason, number>>;
  coverage?: ProductCoverage;
  halt?: HaltInfo;
  errors?: string[];
}

function emptySummary(status: ByProductRunSummary['status'], stoppedBy: ByProductRunSummary['stoppedBy']): ByProductRunSummary {
  return { status, stoppedBy, due: 0, planned: 0, apiCalls: 0, fromCache: 0, resolvedProducts: 0, appliedItems: 0, stockItems: 0, rowsWritten: 0, persons: 0, notFound: 0, mismatched: 0, unavailable: 0, failed: 0, priceReviews: 0, byReason: {} };
}

const holderKey = (h: ProductHolder) => JSON.stringify([h.person, h.category, h.item.id]);

/**
 * 商品単位の確認を、期限・楽天APIの回数の上限まで優先順に進める。続きは次回（確認できた商品は確認日時が新しくなり、次回は対象外）。
 * 実行ロック・自動停止の印は人物単位の実行（runPriceRefreshBatch）と共通。
 */
export async function runProductRefresh(opts: ByProductRunOptions): Promise<ByProductRunSummary> {
  const now = opts.now ?? (() => Date.now());
  const store = opts.store;
  const existingHalt = await store.getHalt();
  if (existingHalt) return { ...emptySummary('halted', 'halted'), halt: existingHalt };
  const owner = `price-refresh-by-product:${now()}:${Math.random().toString(36).slice(2)}`;
  if (!(await store.acquireLock(owner, Math.max(60_000, opts.deadline - now()) + 5 * 60_000))) return emptySummary('locked', 'locked');
  try {
    return await runInner(opts, now);
  } finally {
    await store.releaseLock(owner);
  }
}

async function runInner(opts: ByProductRunOptions, now: () => number): Promise<ByProductRunSummary> {
  const sum = emptySummary('ok', 'all_done');
  const nowMs = now();
  const loaded = await (opts.loadHolders ?? loadProductHolders)();
  opts.onHolders?.(loaded.holders);
  const index = buildProductIndex(loaded.holders, loaded.relatedRows);
  const planOpts: PlanOptions = { nowMs, videoPersons: opts.videoPersons };
  const prioritized = planProductRefresh(index, planOpts);
  sum.coverage = coverageOf(index, prioritized, planOpts);
  // 枠の 1/4 は優先度に関係なく最も古い商品（未確認が先）に回す
  let plan = interleaveFairShare(prioritized);
  if (opts.onlyCodes?.length) {
    const only = new Set(opts.onlyCodes);
    // 手動テスト：指定した商品コードだけ（確認の間隔は無視。反映先は保存しているすべての人物）
    plan = index.entries.filter((e) => only.has(e.code)).map((e) => ({ code: e.code, reason: 'unconfirmed' as const, oldestCheckedAt: null, holders: e.holders }));
  }
  sum.due = plan.length;
  const lookup = opts.lookup ?? lookupPricesByCode;
  const loadTitles = opts.loadTitles ?? loadHolderTitles;
  const fingerprints = opts.fingerprints ?? fingerprintsFromDb;
  const persons = new Set<string>();
  const reviewsByPerson = new Map<string, TimedPriceReview[]>();
  let pos = 0;
  while (pos < plan.length) {
    const room = opts.maxApiCalls - sum.apiCalls;
    if (room <= 0) { sum.stoppedBy = 'max_api_calls'; break; }
    if (now() >= opts.deadline) { sum.stoppedBy = 'deadline'; break; }
    // 1回にまとめる商品コードの数は、楽天APIの残りの回数まで（1商品コードにつき最大1回）
    const batch = plan.slice(pos, pos + Math.min(BATCH_CODES, room));
    pos += batch.length;
    for (const p of batch) sum.byReason[p.reason] = (sum.byReason[p.reason] ?? 0) + 1;
    sum.planned += batch.length;
    // 楽天ブックスの検索語に使う商品名（商品コードごとに保存している最初の行）
    const titles = await loadTitles(batch.map((p) => p.holders[0]));
    const candidates: LookupCandidate[] = batch.flatMap((p) => p.holders.map((h, i) => ({
      person: h.person,
      category: h.category,
      code: p.code,
      item: { ...h.item, ...(i === 0 ? { title: titles.get(holderKey(h)) ?? '' } : { title: '' }) } as RakutenItem,
    })));
    let haltInfo: HaltInfo | undefined;
    let before = new Map<string, PersonFingerprint>();
    const r: LookupResult = await lookup('', candidates, {
      deadline: opts.deadline,
      now,
      cache: opts.cache ?? undefined,
      cacheMaxAgeMs: LOOKUP_CACHE_MAX_AGE_MS,
      maxConsecutiveFailures: opts.maxConsecutiveFailures ?? MAX_CONSECUTIVE_FAILURES,
      ...(opts.leaseYieldMs !== undefined ? { leaseYieldMs: opts.leaseYieldMs } : {}),
      // 保存の直前・直後に、保存する人物の「価格以外」（判定・商品件数・ID・商品名・URL・アフィリエイトURL・並び）を比べる
      beforeApply: async (rows) => { before = await fingerprints([...new Set(rows.map((x) => x.person))]); },
      afterApply: async (rows) => {
        const ps = [...new Set(rows.map((x) => x.person))];
        const after = await fingerprints(ps);
        for (const p of ps) {
          const diff = fingerprintDiff(before.get(p) ?? { products: {}, verdicts: { count: 0, hash: md5Empty } }, after.get(p) ?? { products: {}, verdicts: { count: 0, hash: md5Empty } });
          if (diff.length) { haltInfo = { at: now(), person: p, reasons: [`商品単位の確認: ${diff[0]}`, ...diff.slice(1)] }; break; }
        }
      },
    });
    sum.apiCalls += r.attempted;
    sum.fromCache += r.fromCache;
    sum.appliedItems += r.applied;
    sum.stockItems += r.stockApplied ?? 0;
    sum.rowsWritten += r.rowsWritten ?? 0;
    sum.notFound += r.notFound;
    sum.mismatched += r.mismatched;
    sum.unavailable += r.unavailable ?? 0;
    sum.failed += r.failed;
    sum.resolvedProducts += r.resolvedCodes?.length ?? 0;
    const resolved = new Set(r.resolvedCodes ?? []);
    for (const p of batch) if (resolved.has(p.code)) for (const h of p.holders) persons.add(h.person);
    for (const x of r.reviews as LookupReview[]) {
      const person = x.person;
      if (!person) continue;
      const { person: _p, ...rest } = x;
      void _p;
      const list = reviewsByPerson.get(person) ?? [];
      list.push({ ...rest, fetchedAt: now() });
      reviewsByPerson.set(person, list);
      sum.priceReviews++;
    }
    if (haltInfo) {
      await opts.store.setHalt(haltInfo);
      sum.status = 'halted';
      sum.stoppedBy = 'halted';
      sum.halt = haltInfo;
      break;
    }
    if (r.stoppedBy === 'config_missing') { sum.status = 'config_missing'; sum.stoppedBy = 'config_missing'; break; }
    if (r.stoppedBy === 'rate_limited' || r.stoppedBy === 'upstream_errors' || r.stoppedBy === 'gate' || r.stoppedBy === 'deadline') {
      sum.stoppedBy = r.stoppedBy;
      if (r.errors) sum.errors = r.errors;
      break;
    }
  }
  sum.persons = persons.size;
  // 確認待ちを受け取り箱に残す（管理画面が DB に取り込む。人物ごと）
  for (const [person, list] of reviewsByPerson) {
    if (opts.store.addReviews) await opts.store.addReviews(person, list).catch(() => {});
  }
  return sum;
}

// ── 表示用の記録（Redis） ────────────────────────────────────────────────────

/** 実行の履歴の1件（管理画面の「楽天APIの回数」「定期更新の結果」の表示用） */
export interface RunHistoryEntry {
  at: number;
  /** by-product＝商品単位＋カテゴリ検索 / by-person＝従来の人物単位 */
  mode: 'by-product' | 'by-person';
  status: string;
  stoppedBy: string;
  /** 楽天APIの回数（商品単位・人物単位〔カテゴリ検索とコード指定〕） */
  productApiCalls: number;
  personApiCalls: number;
  /** 商品単位：確認できた商品の種類・価格を反映した行・販売状況を記録した行 */
  products?: number;
  appliedItems?: number;
  stockItems?: number;
  /** 人物単位：処理した人物・価格を更新した商品 */
  persons?: number;
  updated?: number;
  priceReviews?: number;
}

/** 実行の要約を記録（失敗しても価格更新の結果は変わらない） */
export async function recordByProductRun(summary: ByProductRunSummary | null, history: RunHistoryEntry): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  try {
    const pipe = redis.pipeline();
    if (summary && summary.status !== 'locked') {
      pipe.set(BY_PRODUCT_LAST_RUN_KEY, JSON.stringify({ ...summary, coverage: undefined, finishedAt: history.at }));
      if (summary.coverage) pipe.set(BY_PRODUCT_COVERAGE_KEY, JSON.stringify(summary.coverage));
    }
    pipe.lpush(RUN_HISTORY_KEY, JSON.stringify(history));
    pipe.ltrim(RUN_HISTORY_KEY, 0, RUN_HISTORY_MAX - 1);
    await pipe.exec();
  } catch { /* 表示用 */ }
}

/** 動画で使う人物：動画の販売状況の再確認の「よく使う対象」（直近30日。読み取りだけ）のメンバーと、優先する人物 */
export async function loadVideoPersons(
  nowMs: number,
  groupMembers: (group: string) => Promise<string[]>,
  extra: readonly string[] = [],
): Promise<Set<string>> {
  const out = new Set(extra);
  const redis = getRedis();
  if (!redis) return out;
  const members = (await redis.zrange<string[]>(VIDEO_WATCH_KEY, nowMs - VIDEO_WATCH_KEEP_MS, '+inf', { byScore: true })) ?? [];
  for (const m of members) {
    try {
      const [, kind, name] = (typeof m === 'string' ? JSON.parse(m) : m) as unknown[];
      if (typeof name !== 'string' || !name) continue;
      if (kind === 'person') out.add(name);
      else if (kind === 'group') for (const p of await groupMembers(name)) out.add(p);
    } catch { /* 壊れた値は無視 */ }
  }
  return out;
}
