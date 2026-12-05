// 動画で紹介する商品の「いま購入できるか」の判定（純粋関数）。楽天APIは呼ばない。
//
// D案（site_live_history）・A案（site_goods_pick）・B案（site_goods_discovery）は、推しサーチ全体の価格・在庫の定期更新
// （src/lib/price-refresh.ts）が商品データに保存した販売状況（stockStatus・stockCheckedAt）だけで判定する
// （動画専用の楽天APIへの問い合わせはしない。src/server/video-jobs/purchase-check.ts）。
//   - available   … 販売状況が available で、確認から VIDEO_PURCHASE_MAX_AGE_DAYS 日以内（初期 7日）
//   - backorder / preorder … メーカー取り寄せ・予約受付中（購入はできるが在庫ありではないため、紹介しない）
//   - sold_out    … 品切れ・販売終了・販売不可能（unavailable）
//   - not_found   … 楽天で見つからない（リンク切れ）
//   - mismatched  … 同じ商品番号・商品コードの商品が無い（商品情報の不一致）
//   - stale       … 購入できると確認したが、確認から期限の日数を超えた（期限切れ）
//   - unconfirmed … 販売状況が記録されていない・確認できなかった（unknown）（不明。Redis の一時データの有無では判断しない）
// available 以外はすべて除外する（確認できない商品を「たぶん買える」と扱わない）。
// 除外した商品の代わりは、元の選定の関数で残りの商品から選び直す（台本の生成前だけ。台本の確定後は差し替えずに止める）。
import type { StockStatus } from '@/types/rakuten';

export type PurchaseStatus = 'available' | 'backorder' | 'preorder' | 'sold_out' | 'not_found' | 'mismatched' | 'stale' | 'unconfirmed';
/** checkedAt は楽天APIで販売状況を確認した日時（価格の定期更新が保存した日時。推測しない） */
export type PurchaseCheck = { status: PurchaseStatus; checkedAt: string };

export const PURCHASE_STATUS_LABEL: Record<Exclude<PurchaseStatus, 'available'>, string> = {
  backorder: 'メーカー取り寄せ（在庫なし）',
  preorder: '予約受付中（発売前）',
  sold_out: '販売終了・在庫切れ',
  not_found: 'リンク切れ（楽天で見つからない）',
  mismatched: '商品情報の不一致',
  stale: '販売状況の確認が古い（期限切れ）',
  unconfirmed: '販売状況が不明（未確認）',
};

/** 商品コードが分からない商品のキー（商品IDで照合する） */
export const NO_KEY_PREFIX = 'nokey:';

/** 販売状況の確認期限（日）の初期値 */
export const VIDEO_PURCHASE_MAX_AGE_DAYS_DEFAULT = 7;
/** 販売状況の確認期限（日）。環境変数 VIDEO_PURCHASE_MAX_AGE_DAYS（1〜30の整数）。不正・未設定は 7 */
export function purchaseMaxAgeDays(env: Record<string, string | undefined> = process.env): number {
  const raw = (env.VIDEO_PURCHASE_MAX_AGE_DAYS ?? '').trim();
  const n = Number(raw);
  return raw && Number.isInteger(n) && n >= 1 && n <= 30 ? n : VIDEO_PURCHASE_MAX_AGE_DAYS_DEFAULT;
}

/** 商品データに保存された販売状況 */
export type StoredStock = { status: StockStatus; checkedAt: number };
const STOCK_STATUS_SET: ReadonlySet<string> = new Set(['available', 'backorder', 'preorder', 'unavailable', 'unknown', 'not_found', 'mismatched']);
const DAY_MS = 24 * 60 * 60 * 1000;
/** 時計のずれの許容（これより未来の確認日時は不正として扱う） */
const FUTURE_SKEW_MS = 10 * 60 * 1000;

/** 商品データの項目から販売状況を読む（形が正しくなければ undefined＝不明） */
export function storedStockOf(item: { stockStatus?: unknown; stockCheckedAt?: unknown }): StoredStock | undefined {
  const at = item.stockCheckedAt;
  if (typeof item.stockStatus !== 'string' || !STOCK_STATUS_SET.has(item.stockStatus)) return undefined;
  if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0) return undefined;
  return { status: item.stockStatus as StockStatus, checkedAt: at };
}

/** 同じ商品の2つの販売状況のうち新しい方（同じ商品が複数の人物に保存されているため） */
export function newerStock(a: StoredStock | undefined, b: StoredStock | undefined): StoredStock | undefined {
  if (!a) return b;
  if (!b) return a;
  return b.checkedAt > a.checkedAt ? b : a;
}

/** 保存された販売状況 → 購入できるか（確認期限は日数） */
export function purchaseCheckOfStock(stock: StoredStock | undefined, nowMs: number, maxAgeDays: number): PurchaseCheck {
  if (!stock || stock.checkedAt > nowMs + FUTURE_SKEW_MS) return { status: 'unconfirmed', checkedAt: '' };
  const checkedAt = new Date(stock.checkedAt).toISOString();
  switch (stock.status) {
    case 'available':
      return { status: nowMs - stock.checkedAt <= maxAgeDays * DAY_MS ? 'available' : 'stale', checkedAt };
    case 'backorder':
      return { status: 'backorder', checkedAt };
    case 'preorder':
      return { status: 'preorder', checkedAt };
    case 'unavailable':
      return { status: 'sold_out', checkedAt };
    case 'unknown':
      return { status: 'unconfirmed', checkedAt };
    case 'not_found':
      return { status: 'not_found', checkedAt };
    case 'mismatched':
      return { status: 'mismatched', checkedAt };
  }
}

export type PurchaseSelection<P> = {
  picks: P[];
  /** 確認した商品（キー→結果） */
  results: Map<string, PurchaseCheck>;
  /** 除外した商品のキーと理由 */
  excluded: Array<{ key: string; status: Exclude<PurchaseStatus, 'available'> }>;
};

/**
 * 選ぶ → 選んだ商品のうち未確認のものを確認 → 購入できない商品を除いて選び直す、を全商品が確認済みになるまで繰り返す。
 * check は保存済みの販売状況を引くだけ（楽天APIは呼ばない）。確認の回数は maxChecks まで（超えた分は unconfirmed として除外する）。
 * pick(usable) は usable(key) が true の商品だけで選ぶ関数（未確認か、購入できると確認済みの商品）
 */
export async function selectWithPurchaseCheck<P>(opts: {
  pick: (usable: (key: string) => boolean) => P[];
  keysOf: (p: P) => string[];
  check: (keys: string[]) => Promise<Map<string, PurchaseCheck>>;
  maxChecks: number;
  now?: () => Date;
}): Promise<PurchaseSelection<P>> {
  const results = new Map<string, PurchaseCheck>();
  const now = opts.now ?? (() => new Date());
  let checked = 0;
  const usable = (key: string) => {
    const r = results.get(key);
    return !r || r.status === 'available';
  };
  // 毎回少なくとも1件は結果が増えるので、商品の数だけ回せば必ず終わる（念のため上限も置く）
  for (let round = 0; round < 1000; round++) {
    const picks = opts.pick(usable);
    const need = [...new Set(picks.flatMap(opts.keysOf))].filter((k) => !results.has(k));
    if (need.length === 0) {
      const excluded = [...results].flatMap(([key, r]) => (r.status === 'available' ? [] : [{ key, status: r.status }]));
      return { picks, results, excluded };
    }
    const budget = Math.max(0, opts.maxChecks - checked);
    const ask = need.filter((k) => !k.startsWith(NO_KEY_PREFIX)).slice(0, budget);
    const got = ask.length ? await opts.check(ask) : new Map<string, PurchaseCheck>();
    checked += ask.length;
    const at = now().toISOString();
    for (const k of need) results.set(k, got.get(k) ?? { status: 'unconfirmed', checkedAt: at });
  }
  throw new Error('購入可能かの確認が終わりませんでした');
}

/** 除外の内訳（管理画面のエラー・ログ用。例「販売終了・在庫切れ 1件・購入可能か確認できない 2件」） */
export function purchaseExcludedSummary(excluded: PurchaseSelection<unknown>['excluded']): string {
  const order: Array<Exclude<PurchaseStatus, 'available'>> = ['sold_out', 'backorder', 'preorder', 'not_found', 'mismatched', 'stale', 'unconfirmed'];
  return order
    .map((s) => [s, excluded.filter((e) => e.status === s).length] as const)
    .filter(([, n]) => n > 0)
    .map(([s, n]) => `${PURCHASE_STATUS_LABEL[s]} ${n}件`)
    .join('・');
}

// ── ライブDVD・Blu-ray紹介（D案）: 過去のライブ映像を「発掘・紹介する」動画の販売状況の扱い（2026-12-05 決定） ──
// D案は購入できる商品だけを紹介する動画ではないため、推しサーチに掲載中のライブ映像は販売状況が未確認でも紹介する。
// - 紹介から外す: 在庫切れ・販売終了（sold_out）・リンク切れ・商品情報の不一致・メーカー取り寄せ・予約受付中（＝購入できないと確認できたもの）
// - 紹介する: 購入できると確認済み（available）・未確認（unconfirmed）・確認が古い（stale）。未確認・期限切れを「購入できる」とは扱わない
// - 購入できると確認できた公演を優先する（同じ優先度の中は発売日の古い順）
// - 販売状況の DB の値は変えない（読むだけ。楽天APIは呼ばない）

/** D案の紹介から外す販売状況（購入できないと確認できたもの） */
export const LIVE_EXCLUDED_PURCHASE_STATUSES: ReadonlySet<PurchaseStatus> = new Set<PurchaseStatus>(['sold_out', 'not_found', 'mismatched', 'backorder', 'preorder']);

/** D案で紹介できる販売状況か（未確認・期限切れも紹介する。購入できないと確認できたものだけ外す） */
export function liveIntroducible(status: PurchaseStatus): boolean {
  return !LIVE_EXCLUDED_PURCHASE_STATUSES.has(status);
}

/** D案の公演の販売状況の表示（available = 公演の販売形態すべてが購入できると確認済み・unconfirmed = 未確認を含む） */
export type LivePurchaseStatus = 'available' | 'unconfirmed';
