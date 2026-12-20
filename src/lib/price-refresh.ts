// 価格更新専用モード：保存済みの楽天商品の価格・画像・商品情報を、楽天APIだけで更新する。
//
// - OpenAI API は一切使わない。このモジュールは AI 判定（src/lib/ai-judge.ts）・判定の保存（judgment-store）を
//   import しないため、呼び出し経路そのものが存在しない（OpenAI の設定が無い環境でも動く）。
// - 関連判定（verdicts）・掲載状態は変更しない。
// - 既存に無い商品は追加しない（新規商品の発見と AI 判定は src/lib/batch-processor.ts の別処理）。
// - 変更する DB の項目は products の items 内の price・priceFetchedAt（レビュー数・平均は並び順に使われるため変えない）と、
//   (A) で価格を更新したカテゴリ行の fetched_at（カテゴリを再検索した日時）だけ。
// - 楽天APIの呼び出し間隔・同時実行は共通の制御（src/lib/rakuten-api-gate.ts）に従う。
//
// 更新の方法は2つ：
//   (A) カテゴリ検索（refreshPersonPrices）… 人物のカテゴリを従来どおり検索し、結果に含まれた既存商品
//       （楽天の同一性キーが一致したもの）の価格の項目（price・priceFetchedAt）だけを更新。
//       商品名・画像・URL・アフィリエイトURL・ID・並び・件数は変えない（手動登録の商品も同じ）。
//       保存は既存行の UPDATE だけ（INSERT しない）。
//   (B) コード指定（lookupPricesByCode）… 楽天ブックスの商品番号（book:<番号>）または楽天市場APIの itemCode を
//       保存している商品を1件ずつ楽天市場商品検索APIで取得し、返ってきた itemCode が一致したときだけ価格の項目を更新。
//       (A) で検索結果に出ない商品も正確に更新できる。商品ページのURLだけでは楽天市場の itemCode が分からないため、
//       itemCode を保存していない楽天市場の商品（旧ID・手動登録の一部）は (A) でのみ更新する（推測しない）。
// どちらも、楽天の店舗コード・商品コード（楽天ブックスは商品番号）が既存と異なる場合は更新しない。
// 楽天APIのエラー・429・タイムアウト・0件・在庫切れで取得できない商品は変更しない（価格・取得日時とも）。
import { getProductsByCategory } from '@/lib/rakuten';
import { booksStockOf, ichibaStockOf, searchStockOf } from '@/lib/rakuten-search-stock';
import {
  CATEGORIES,
  applyPriceUpdates,
  getAllStoredProducts,
  getStoredCategoryRow,
  mergePriceFieldsOnly,
  productIdentityKey,
  savePriceOnlyItems,
  stockFieldsEnabled,
  type PriceReview,
  type PriceUpdate,
  type StockFields,
} from '@/lib/product-store';
import {
  RakutenApiBusyError,
  RakutenApiCooldownError,
  RakutenApiLeaseLostError,
  RakutenApiUnavailableError,
  currentRakutenApiSession,
  rakutenApiFetch,
  withRakutenApiSession,
} from '@/lib/rakuten-api-gate';
import { countDbRead } from '@/lib/price-refresh-io';
import { retryOnProductWriteConflict } from '@/lib/product-write-guard';
import type { RakutenItem, StockStatus } from '@/types/rakuten';
import type { PersonWithConfig, ProductCategory } from '@/types/person';

export type PriceRefreshStatus =
  | 'updated'          // 保存した（今回取得できた既存商品の価格等を更新）
  | 'no_existing'      // 保存済みの商品が無いカテゴリ（追加しないので何もしない）
  | 'no_eligible'      // 更新の対象（判定が related）の商品が無いカテゴリ（楽天APIを呼ばない）
  | 'no_results'       // 楽天の検索結果が0件（既存はそのまま）
  | 'fetch_failed'     // 楽天APIのエラー・429・タイムアウト（既存はそのまま）
  | 'config_missing'   // 楽天APIの認証情報なし
  | 'db_error';        // 保存に失敗（既存はそのまま）

export interface PriceRefreshCategoryResult {
  category: ProductCategory;
  status: PriceRefreshStatus;
  httpStatus?: number;
  /** 今回の検索結果に含まれ、価格等を更新した既存商品の数 */
  updated: number;
  /** 今回の検索結果に含まれず、変更しなかった既存商品の数 */
  notReturned: number;
  /** 既存に無いため追加しなかった商品の数（新規商品の発見処理で扱う） */
  newCandidates: number;
  /** IDやURLは一致したが楽天の商品コードが違うため更新しなかった数 */
  identityMismatches: number;
  /** 更新の対象外（判定が related でない）のため変更しなかった数 */
  notEligible: number;
  /** 前回の価格から30%以上の変動などで反映せず確認対象にした商品（変更しない） */
  reviews: PriceReview[];
  /** 販売状況の項目を更新した既存商品の数（PRICE_REFRESH_STOCK_FIELDS=1 のときだけ） */
  stockUpdated?: number;
}

export interface PriceRefreshResult {
  personName: string;
  categories: PriceRefreshCategoryResult[];
  updated: number;
  newCandidates: number;
  identityMismatches: number;
  fetchFailed: number;
  /** 期限（deadline）に達して処理しなかったカテゴリ（次回この続きから） */
  remaining: ProductCategory[];
  /** 楽天APIの認証情報が無い */
  configMissing: boolean;
  /** 確認対象にした商品（全カテゴリ） */
  reviews: PriceReview[];
}

/** カテゴリごとの商品数（items）と更新の対象（related）の数（eligible） */
export type CategorySummary = Partial<Record<ProductCategory, { items: number; eligible: number }>>;

const empty = (category: ProductCategory, status: PriceRefreshStatus, httpStatus?: number): PriceRefreshCategoryResult =>
  ({ category, status, httpStatus, updated: 0, notReturned: 0, newCandidates: 0, identityMismatches: 0, notEligible: 0, reviews: [] });

/**
 * (A) カテゴリ検索による価格更新。deadline（epoch ms）を過ぎたら次のカテゴリに進まず、残りを remaining で返す。
 */
export async function refreshPersonPrices(
  person: Pick<PersonWithConfig, 'name' | 'group' | 'config'>,
  categories: readonly ProductCategory[] = CATEGORIES,
  opts: {
    deadline?: number;
    now?: () => number;
    /** 保存済み商品の読み取り結果（カテゴリに商品があるかの判定だけに使う。summary も stored も無ければ読み取る） */
    stored?: Partial<Record<ProductCategory, { products: RakutenItem[] }>>;
    /**
     * カテゴリごとの商品数と、そのうち更新の対象（related）の数（DB 側で数えた軽い要約。price-refresh-runner が渡す）。
     * これがあれば人物の全商品は読まない
     */
    summary?: CategorySummary;
    /** 更新してよい商品ID（判定が related の商品）。省略時はすべて（price-refresh-runner は必ず渡す） */
    eligibleIds?: ReadonlySet<string>;
  } = {},
): Promise<PriceRefreshResult> {
  const now = opts.now ?? (() => Date.now());
  // カテゴリごとの商品数・対象数（要約があれば人物の全商品は読まない）
  let summary: CategorySummary;
  if (opts.summary) summary = opts.summary;
  else {
    const stored = opts.stored ?? await getAllStoredProducts(person.name);
    if (!opts.stored) countDbRead(Object.keys(stored).length, stored);
    summary = Object.fromEntries(Object.entries(stored).map(([c, v]) => [c, {
      items: v?.products.length ?? 0,
      eligible: opts.eligibleIds ? (v?.products ?? []).filter((p) => opts.eligibleIds!.has(p.id)).length : v?.products.length ?? 0,
    }])) as CategorySummary;
  }
  const results: PriceRefreshCategoryResult[] = [];
  const remaining: ProductCategory[] = [];
  let configMissing = false;

  for (const [i, category] of categories.entries()) {
    if (opts.deadline && now() >= opts.deadline) {
      remaining.push(...categories.slice(i));
      break;
    }
    const sc = summary[category];
    if ((sc?.items ?? 0) === 0) {
      results.push(empty(category, 'no_existing'));
      continue;
    }
    // 更新の対象（判定が related）の商品が無いカテゴリは楽天APIを呼ばない
    if (opts.eligibleIds && (sc?.eligible ?? 0) === 0) {
      results.push({ ...empty(category, 'no_eligible'), notEligible: sc!.items });
      continue;
    }
    // 1カテゴリ分の検索（複数ページ・複数キーワード）は、楽天APIの共通の使用権（src/lib/rakuten-api-gate.ts：
    // 1.1秒以上の間隔・429 が続いたら全経路で停止）の中で行う。rakuten.ts はこの使用権をそのまま使う
    const res = await withRakutenApiSession(
      { label: `price-search:${category}`, maxWaitMs: 60_000, onUnavailable: 'local' },
      () => getProductsByCategory(person.name, person.group, category, person.config, 'no-store'),
    );
    if (res.status === 'config_missing') {
      results.push(empty(category, 'config_missing'));
      configMissing = true;
      break; // 全カテゴリ同じ結果になる
    }
    if (res.status === 'upstream_error') { results.push(empty(category, 'fetch_failed', res.httpStatus)); continue; }
    if (res.status === 'error' || res.status === 'no_data') { results.push(empty(category, 'fetch_failed')); continue; }
    if (res.status === 'empty') { results.push(empty(category, 'no_results')); continue; }

    try {
      // 保存直前の最新の行に対して、価格の項目だけを反映（並び・件数・ID・商品名・URL・アフィリエイトURL等は不変）。
      // 読んでから保存するまでに別の更新（新商品の発見・管理画面の編集・価格の承認等）が入ったら、読み直して作り直す（上書きしない）
      const fetchedAt = now();
      const merged = await retryOnProductWriteConflict(async () => {
        const row = await getStoredCategoryRow(person.name, category);
        countDbRead(row ? 1 : 0, row?.items);
        if (!row || row.items.length === 0) return null;
        // 販売状況（PRICE_REFRESH_STOCK_FIELDS=1 のときだけ）：検索結果の在庫状況から、同じ検索で追加の楽天APIを使わずに記録する
        const m = mergePriceFieldsOnly(row.items, res.products, fetchedAt, { eligibleIds: opts.eligibleIds, ...(stockFieldsEnabled() ? { stockOf: searchStockOf } : {}) });
        if (m.updated > 0 || m.stockUpdated > 0) await savePriceOnlyItems(person.name, category, m.items, fetchedAt, row.items);
        return m;
      });
      if (!merged) { results.push(empty(category, 'no_existing')); continue; }
      results.push({
        category,
        status: 'updated',
        updated: merged.updated,
        notReturned: merged.notReturned + merged.unidentifiable,
        newCandidates: merged.newCandidates,
        identityMismatches: merged.identityMismatches,
        notEligible: merged.notEligible,
        reviews: merged.reviews.map((r) => ({ ...r, category })),
        ...(merged.stockUpdated > 0 ? { stockUpdated: merged.stockUpdated } : {}),
      });
    } catch (err) {
      console.error(`[price-refresh] 保存失敗 ${person.name}/${category}: ${err instanceof Error ? err.message : String(err)}`);
      results.push(empty(category, 'db_error'));
    }
  }

  const sum = (k: 'updated' | 'newCandidates' | 'identityMismatches') => results.reduce((n, r) => n + r[k], 0);
  return {
    personName: person.name,
    categories: results,
    updated: sum('updated'),
    newCandidates: sum('newCandidates'),
    identityMismatches: sum('identityMismatches'),
    fetchFailed: results.filter((r) => r.status === 'fetch_failed').length,
    remaining,
    configMissing,
    reviews: results.flatMap((r) => r.reviews),
  };
}

// ── (B) コード指定 ──────────────────────────────────────────────────────────────

const ICHIBA_ENDPOINT = 'https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701';
// 楽天市場APIの itemCode（店舗コード:数字の商品ID）。商品ページURLの商品コード（管理番号）とは別物
const API_ITEM_CODE_RE = /^[a-z0-9][a-z0-9_-]*:\d+$/i;

/** コード指定で取得できる商品なら、楽天市場商品検索APIに渡す itemCode を返す（分からなければ null。推測しない） */
export function lookupCodeOf(item: Pick<RakutenItem, 'itemUrl' | 'affiliateUrl' | 'itemCode'>): string | null {
  const key = productIdentityKey(item);
  if (key.startsWith('books:')) return `book:${key.slice('books:'.length)}`;
  const code = (item.itemCode ?? '').trim().toLowerCase();
  if (API_ITEM_CODE_RE.test(code) && key === `ichiba:${code.replace(':', '/')}`) return code;
  // 商品ページから同一性キーが取れない場合でも、楽天市場APIの itemCode があればそれで照合する
  if (API_ITEM_CODE_RE.test(code) && !key) return code;
  return null;
}

interface IchibaApiItem { itemCode?: string; itemPrice?: number }

// 楽天ブックスの商品は楽天市場商品検索APIの itemCode（book:<番号>）では取得できない（常に0件）。
// 楽天ブックス総合検索APIを商品名で検索し、結果の商品ページURLの商品番号が保存中の商品と完全に一致したものだけを使う
// （商品番号で直接検索するパラメータは無い。商品名が似ているだけの別の版・別の商品は採用しない）。
const BOOKS_TOTAL_ENDPOINT = 'https://openapi.rakuten.co.jp/services/api/BooksTotal/Search/20170404';
/**
 * 楽天ブックスで今購入できる在庫状況（availability）：1 在庫あり・2 3〜7日で発送・3 3〜9日で発送・4 メーカー取り寄せ・5 予約受付中。
 * 6（メーカーに在庫確認）と空（品切れ・販売終了）は購入できると確認できないため、価格を反映しない（保存中の価格のまま）。
 */
const BOOKS_PURCHASABLE = new Set(['1', '2', '3', '4', '5']);

interface BooksApiItem { itemUrl?: string; itemPrice?: number | string; availability?: number | string }

/** 楽天ブックス総合検索APIに渡す検索語（保存中の商品名から。【】[]（）の補足・記号を除き、最大4語・40文字。作れなければ null） */
export function booksSearchKeyword(title: string | undefined): string | null {
  const words = String(title ?? '')
    .replace(/【[^】]*】|\[[^\]]*\]|［[^］]*］|\([^)]*\)|（[^）]*）/g, ' ')
    .replace(/[「」『』〜～/／:：!！?？・,，.。、"“”'’<>＜＞|｜#＃*＊]/g, ' ')
    .split(/\s+/)
    // 1語は2文字以上（半角1文字・かな1文字は API の条件を満たさない）。漢字1文字は可
    .filter((w) => w.length >= 2 || /^[\u4e00-\u9fff]$/.test(w));
  const out: string[] = [];
  for (const w of words) {
    if (out.length >= 4 || [...out, w].join(' ').length > 40) break;
    out.push(w);
  }
  return out.length ? out.join(' ') : null;
}

export type BooksMatch =
  | { kind: 'found'; price: number }
  | { kind: 'not_found' }
  | { kind: 'mismatched' }
  | { kind: 'unavailable' };

/** 楽天ブックス総合検索APIの結果から、保存中の商品と商品番号が完全一致する商品を選ぶ（純粋関数） */
export function matchBooksResult(items: readonly BooksApiItem[], stored: Pick<RakutenItem, 'itemUrl' | 'affiliateUrl' | 'itemCode'>): BooksMatch {
  const key = productIdentityKey(stored);
  if (!key.startsWith('books:')) return { kind: 'mismatched' };
  if (items.length === 0) return { kind: 'not_found' };
  const hit = items.find((x) => productIdentityKey({ itemUrl: String(x.itemUrl ?? ''), affiliateUrl: '' }) === key);
  if (!hit) return { kind: 'mismatched' }; // 似た商品はあるが同じ商品番号は無い：採用しない
  const price = Number(hit.itemPrice);
  if (!BOOKS_PURCHASABLE.has(String(hit.availability ?? '')) || !(Number.isInteger(price) && price > 0)) return { kind: 'unavailable' };
  return { kind: 'found', price };
}

/**
 * 楽天ブックス総合検索APIの結果から、保存中の商品の販売状況を決める（純粋関数。価格の判定 matchBooksResult とは別）。
 * 0件 → not_found、同じ商品番号が無い → mismatched、一致した商品 → 在庫状況で区別（src/lib/rakuten-search-stock.ts。項目が無ければ unknown）
 */
export function booksStockFromResult(items: readonly BooksApiItem[], stored: Pick<RakutenItem, 'itemUrl' | 'affiliateUrl' | 'itemCode'>): StockStatus {
  const key = productIdentityKey(stored);
  if (items.length === 0) return 'not_found';
  const hit = items.find((x) => productIdentityKey({ itemUrl: String(x.itemUrl ?? ''), affiliateUrl: '' }) === key);
  if (!hit) return 'mismatched';
  return booksStockOf(hit.availability, hit.itemPrice) ?? 'unknown';
}

export interface LookupCandidate {
  category: ProductCategory;
  item: RakutenItem;
  code: string;
  /**
   * 保存先の人物（省略時は lookupPricesByCode の personName）。商品単位の確認（src/lib/price-refresh-by-product.ts）は、
   * 同じ商品コードを持つ複数の人物の商品をまとめて渡し、楽天APIは1回だけ呼んで全員に反映する
   */
  person?: string;
}

/** コード指定の候補から除く商品のキー（カテゴリと商品ID。同じ回のカテゴリ検索で確認待ちにした商品など） */
export function lookupExcludeKey(category: string, id: string): string {
  return JSON.stringify([category, id]);
}

/**
 * 更新の候補を選ぶ：コード指定で取得できる商品のうち、priceFetchedAt が freshMs 以内でないもの。
 * 取得日時が不明な商品を最優先、その後は古い順（日時は推測で補わない）。onlyIds を渡すとその商品だけ。
 * excludeKeys（lookupExcludeKey）の商品は候補にしない（上限の枠は他の商品に回る）。
 */
export function selectLookupCandidates(
  stored: Partial<Record<ProductCategory, { products: RakutenItem[] }>>,
  opts: { nowMs: number; freshMs: number; limit: number; onlyIds?: ReadonlySet<string>; excludeKeys?: ReadonlySet<string> },
): LookupCandidate[] {
  const list: LookupCandidate[] = [];
  for (const category of CATEGORIES) {
    for (const item of stored[category]?.products ?? []) {
      if (opts.onlyIds && !opts.onlyIds.has(item.id)) continue;
      if (opts.excludeKeys?.has(lookupExcludeKey(category, item.id))) continue;
      if (item.priceFetchedAt && opts.nowMs - item.priceFetchedAt < opts.freshMs) continue;
      const code = lookupCodeOf(item);
      if (code) list.push({ category, item, code });
    }
  }
  list.sort((a, b) => (a.item.priceFetchedAt ?? 0) - (b.item.priceFetchedAt ?? 0));
  return list.slice(0, opts.limit);
}

/**
 * コード指定の取得結果の共有キャッシュ（同じ商品が複数の人物に保存されているため。例：グループのCDは全メンバーに保存）。
 * 値は楽天APIから実際に取得した価格と取得日時。期限内に同じコードが出たら API を呼ばずにその値（取得日時もそのまま）を使う。
 */
export interface CachedLookup {
  itemCode: string;
  price: number;
  fetchedAt: number;
  /** 楽天ブックスで取得できなかった結果（見つからない・同じ商品番号が無い・購入できない）。price は 0。期限内は同じ商品の API を呼ばない */
  status?: 'not_found' | 'mismatched' | 'unavailable';
  /** 取得時に決めた販売状況（記録の無い古いキャッシュは販売状況を記録しない＝推測しない） */
  stock?: StockStatus;
}
export interface LookupCache {
  getMany(codes: readonly string[]): Promise<Map<string, CachedLookup>>;
  setMany(entries: readonly CachedLookup[]): Promise<void>;
}

export interface LookupResult {
  /** 楽天APIを呼んだ件数 */
  attempted: number;
  /** 共有キャッシュから使った件数（楽天APIは呼んでいない） */
  fromCache: number;
  applied: number;
  notFound: number;
  mismatched: number;
  failed: number;
  /** 楽天ブックスで同じ商品は見つかったが、品切れ・販売終了等で購入できると確認できず反映しなかった件数 */
  unavailable?: number;
  /** 販売状況の項目を更新した商品の数（PRICE_REFRESH_STOCK_FIELDS=1 のときだけ） */
  stockApplied?: number;
  stoppedBy: 'done' | 'deadline' | 'rate_limited' | 'gate' | 'config_missing' | 'upstream_errors';
  /** 前回の価格から30%以上の変動などで反映せず確認対象にした商品（変更しない）。person はその商品を保存している人物（候補に person を渡したとき） */
  reviews: LookupReview[];
  /** upstream_errors で止まったときの直近のエラー（HTTP ステータスまたは「通信エラー」） */
  errors?: string[];
  /** 保存した商品データの行（人物×カテゴリ）の数 */
  rowsWritten?: number;
  /** 楽天APIで確認できた商品コード（エラー・通信エラー・期限で確認できなかったコードは含まない） */
  resolvedCodes?: string[];
}

/** 確認待ち（保存している人物つき。人物は候補に person を渡したときだけ） */
export type LookupReview = PriceReview & { person?: string };

/** 保存の直前・直後に呼ぶ処理（商品単位の確認で、保存した人物の「価格以外」が変わっていないかを確かめる） */
export interface LookupApplyHooks {
  beforeApply?(rows: readonly { person: string; category: ProductCategory }[]): Promise<void>;
  afterApply?(rows: readonly { person: string; category: ProductCategory }[]): Promise<void>;
}

const GATE_ERRORS = [RakutenApiBusyError, RakutenApiCooldownError, RakutenApiLeaseLostError, RakutenApiUnavailableError];

/** コード指定で使用権を続けて持つ最大件数（これを超えたら返して取り直す） */
export const LOOKUP_CHUNK = 10;
/**
 * 使用権を返してから取り直すまでの間（ミリ秒）。返却後は呼び出しの間隔（1.1秒）の間だれも取れず、待っている側は0.5秒ごとに
 * 取りに来るため、それより長く空けて他の処理が先に取れるようにする。
 */
export const LEASE_YIELD_MS = 2_000;
const sleepMs = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** 楽天のエラー（503 等・通信エラー・保存失敗）がこの回数続いたら、その回の処理を終える（429 は1回で終える） */
export const DEFAULT_MAX_CONSECUTIVE_FAILURES = 3;

/**
 * (B) コード指定で価格を取得して反映する。1件ずつ・共通の呼び出し制御の1つの使用権でまとめて行う。
 * 429 を受けたら再試行せず全経路共通の停止を記録して終了。
 */
export async function lookupPricesByCode(
  personName: string,
  candidates: readonly LookupCandidate[],
  opts: {
    deadline?: number;
    now?: () => number;
    cache?: LookupCache;
    cacheMaxAgeMs?: number;
    maxConsecutiveFailures?: number;
    leaseYieldMs?: number;
    /**
     * 販売状況も記録するか（省略時は PRICE_REFRESH_STOCK_FIELDS=1 のときだけ）。動画の商品の販売状況の再確認
     * （src/server/video-jobs/goods-stock-recheck.ts。Vercel 上で動き GitHub の環境変数を読めない）は true を渡す
     */
    withStock?: boolean;
  } & LookupApplyHooks = {},
): Promise<LookupResult> {
  const now = opts.now ?? (() => Date.now());
  const result: LookupResult = { attempted: 0, fromCache: 0, applied: 0, notFound: 0, mismatched: 0, failed: 0, unavailable: 0, stoppedBy: 'done', reviews: [] };
  if (candidates.length === 0) return result;

  // 保存先（人物×カテゴリ）ごとの反映内容。候補に person があればその人物、無ければ personName
  const updatesByRow = new Map<string, { person: string; category: ProductCategory; updates: Map<string, PriceUpdate> }>();
  // 販売状況も記録するか（保護トリガーの更新後に PRICE_REFRESH_STOCK_FIELDS=1）
  const withStock = opts.withStock ?? stockFieldsEnabled();
  const setUpdate = (c: LookupCandidate, u: Omit<PriceUpdate, 'identityKey'>) => {
    if (u.price === undefined && !u.stock) return;
    const person = c.person ?? personName;
    const rowKey = JSON.stringify([person, c.category]);
    const row = updatesByRow.get(rowKey) ?? { person, category: c.category, updates: new Map<string, PriceUpdate>() };
    row.updates.set(c.item.id, { identityKey: productIdentityKey(c.item), ...u });
    updatesByRow.set(rowKey, row);
  };
  /** 価格を取得できた（購入できると確認できた）結果 */
  const addUpdate = (c: LookupCandidate, v: CachedLookup) =>
    setUpdate(c, { price: v.price, priceFetchedAt: v.fetchedAt, ...(withStock && v.stock ? { stock: { stockStatus: v.stock, stockCheckedAt: v.fetchedAt } } : {}) });
  /** 購入できると確認できなかった結果（価格は変えず、販売状況だけ記録する） */
  const addStockOnly = (c: LookupCandidate, stock: StockFields) => { if (withStock) setUpdate(c, { stock }); };
  const resolved = new Set<string>();

  // 共有キャッシュ（期限内・同じ itemCode・その商品の既存の取得日時より新しいものだけ使う）
  let pending: LookupCandidate[] = [...candidates];
  if (opts.cache) {
    try {
      const cached = await opts.cache.getMany([...new Set(pending.map((c) => c.code))]);
      const maxAge = opts.cacheMaxAgeMs ?? 3 * 24 * 60 * 60 * 1000;
      pending = pending.filter((c) => {
        const v = cached.get(c.code);
        if (!v || v.itemCode !== c.code || now() - v.fetchedAt > maxAge) return true;
        // 楽天ブックスで取得できなかった結果（期限内）：API を呼ばず、価格も変えない（販売状況はその結果を記録する）
        if (v.status && c.code.startsWith('book:')) {
          // 販売状況は取得時に決めたもの（古いキャッシュで「購入できない」の内訳が分からなければ記録しない）
          const st = v.stock ?? (v.status === 'unavailable' ? undefined : v.status);
          if (st && !(c.item.stockCheckedAt && c.item.stockCheckedAt >= v.fetchedAt)) addStockOnly(c, { stockStatus: st, stockCheckedAt: v.fetchedAt });
          result.fromCache++;
          resolved.add(c.code);
          return false;
        }
        if (!(v.price > 0)) return true;
        resolved.add(c.code);
        if (c.item.priceFetchedAt && c.item.priceFetchedAt >= v.fetchedAt) {
          if (v.stock && !(c.item.stockCheckedAt && c.item.stockCheckedAt >= v.fetchedAt)) addStockOnly(c, { stockStatus: v.stock, stockCheckedAt: v.fetchedAt });
          result.fromCache++;
          return false;
        }
        addUpdate(c, v);
        result.fromCache++;
        return false;
      });
    } catch {
      // キャッシュが使えなくても楽天APIで続行
    }
  }
  const fetchedNow: CachedLookup[] = [];
  // 同じ商品コードの候補（同じ人物の複数カテゴリ・商品単位の確認では複数の人物）は、楽天APIを1回だけ呼んで全員に同じ結果を反映する
  const pendingByCode = new Map<string, LookupCandidate[]>();
  for (const c of pending) {
    const list = pendingByCode.get(c.code);
    if (list) list.push(c); else pendingByCode.set(c.code, [c]);
  }
  const codes = [...pendingByCode.keys()];
  const appId = (process.env.RAKUTEN_APP_ID ?? '').trim();
  const accessKey = (process.env.RAKUTEN_ACCESS_KEY ?? '').trim();
  if (codes.length > 0 && (!appId || !accessKey)) return { ...result, stoppedBy: 'config_missing' };
  const origin = (process.env.NEXT_PUBLIC_SITE_URL ?? '').trim() || 'https://oshi-search.jp';

  const maxFailures = Math.max(1, opts.maxConsecutiveFailures ?? DEFAULT_MAX_CONSECUTIVE_FAILURES);
  let streak = 0;
  const recentErrors: string[] = [];
  // 楽天のエラーを数え、続いたら止める（この商品は変更しない）
  const failOnce = (label: string): boolean => {
    result.failed++;
    streak++;
    recentErrors.push(label);
    if (streak < maxFailures) return false;
    result.stoppedBy = 'upstream_errors';
    result.errors = recentErrors.slice(-maxFailures);
    return true;
  };
  // 楽天APIの共通の使用権は LOOKUP_CHUNK 件（楽天APIの呼び出し）ごとに返して取り直し、その間を少し空ける（価格更新の実行中でも、
  // 推し活お買い物診断・新商品の取得・管理画面などが使用権を取れるように。1人分のコード指定で使用権を持ち続けない）
  for (let start = 0; start < codes.length; start += LOOKUP_CHUNK) {
    if (result.stoppedBy !== 'done') break;
    if (start > 0) await sleepMs(opts.leaseYieldMs ?? LEASE_YIELD_MS);
    if (opts.deadline && now() >= opts.deadline) { result.stoppedBy = 'deadline'; break; }
    await withRakutenApiSession({ label: 'price-lookup', maxWaitMs: 60_000, onUnavailable: 'local' }, async () => {
    for (const code of codes.slice(start, start + LOOKUP_CHUNK)) {
      const group = pendingByCode.get(code)!;
      const c = group[0];
      // 同じコードの2件目以降は楽天APIを呼ばない（従来どおり fromCache に数える）
      const dup = group.length - 1;
      const applyAll = (v: CachedLookup) => { for (const g of group) addUpdate(g, v); result.fromCache += dup; resolved.add(code); };
      const stockAll = (st: StockFields) => { for (const g of group) addStockOnly(g, st); result.fromCache += dup; resolved.add(code); };
      if (opts.deadline && now() >= opts.deadline) { result.stoppedBy = 'deadline'; break; }
      const isBooks = code.startsWith('book:');
      let reqUrl: string;
      if (isBooks) {
        // 楽天ブックス：商品名で総合検索（品切れ・販売終了も含めて返させ、在庫状況で区別する）。検索語が作れなければ取得しない
        // （同じ商品番号の商品が複数あれば、検索語を作れる最初の商品名を使う。採用するのは商品番号が完全一致した商品だけ）
        const keyword = group.map((g) => booksSearchKeyword(g.item.title)).find((k) => !!k) ?? null;
        if (!keyword) { result.notFound++; result.fromCache += dup; continue; }
        reqUrl = `${BOOKS_TOTAL_ENDPOINT}?${new URLSearchParams({ applicationId: appId, accessKey, keyword, hits: '30', outOfStockFlag: '1', elements: 'itemUrl,itemPrice,availability' })}`;
      } else {
        reqUrl = `${ICHIBA_ENDPOINT}?${new URLSearchParams({ applicationId: appId, accessKey, itemCode: code, hits: '1' })}`;
      }
      result.attempted++;
      let res: Response;
      try {
        res = await rakutenApiFetch(reqUrl, { cache: 'no-store', headers: { Origin: origin, accessKey } },
          { label: 'price-lookup', maxWaitMs: 60_000, onUnavailable: 'local' });
      } catch (err) {
        if (GATE_ERRORS.some((E) => err instanceof E)) { result.stoppedBy = err instanceof RakutenApiCooldownError ? 'rate_limited' : 'gate'; result.failed++; break; }
        if (failOnce('通信エラー')) break;
        continue; // ネットワーク障害・タイムアウト：この商品は変更しない
      }
      if (res.status === 429) {
        await currentRakutenApiSession()?.reportRateLimited(res);
        result.failed++;
        result.stoppedBy = 'rate_limited';
        break;
      }
      if (!res.ok) { if (failOnce(String(res.status))) break; continue; } // 503 等：この商品は変更しない
      streak = 0;
      if (isBooks) {
        const data = (await res.json()) as { Items?: ({ Item?: BooksApiItem } & BooksApiItem)[] };
        const items = (data.Items ?? []).map((x) => x.Item ?? x);
        const m = matchBooksResult(items, c.item);
        // 販売状況（予約受付中・メーカー取り寄せは在庫ありと区別。価格の反映の判定とは別）
        const bookStock = booksStockFromResult(items, c.item);
        if (m.kind !== 'found') {
          if (m.kind === 'not_found') result.notFound++;
          else if (m.kind === 'mismatched') result.mismatched++;
          else result.unavailable = (result.unavailable ?? 0) + 1;
          // 取得できなかった結果も共有キャッシュに残す（期限内は他の人物の同じ商品で API を呼ばない。価格は変えない）
          const at = Date.now();
          fetchedNow.push({ itemCode: code, price: 0, fetchedAt: at, status: m.kind, stock: bookStock });
          stockAll({ stockStatus: bookStock, stockCheckedAt: at });
          continue;
        }
        const v: CachedLookup = { itemCode: code, price: m.price, fetchedAt: Date.now(), stock: bookStock };
        fetchedNow.push(v);
        applyAll(v);
        continue;
      }
      const data = (await res.json()) as { Items?: { Item: IchibaApiItem }[] };
      const it = data.Items?.[0]?.Item;
      // 楽天市場の商品コード指定の検索は販売可能な商品だけを返す（availability の既定 1）。返らなければ販売終了・在庫切れ・掲載終了
      const ichibaMiss = (kind: 'unavailable' | 'unknown' | 'mismatched') => stockAll({ stockStatus: kind, stockCheckedAt: Date.now() });
      if (!it) { result.notFound++; ichibaMiss('unavailable'); continue; } // 販売終了・在庫切れ等：価格は変更しない
      if ((it.itemCode ?? '').toLowerCase() !== code) { result.mismatched++; ichibaMiss('mismatched'); continue; }
      const ichibaStock = ichibaStockOf((it as { availability?: unknown }).availability, it.itemPrice);
      if (!(Number(it.itemPrice) > 0)) { result.mismatched++; ichibaMiss('unknown'); continue; } // 価格なし：販売状況を確認できない（品切れとは断定しない）
      if (ichibaStock === 'unavailable') { result.mismatched++; ichibaMiss('unavailable'); continue; }
      const v: CachedLookup = {
        itemCode: code,
        price: Number(it.itemPrice),
        fetchedAt: Date.now(),
        ...(ichibaStock ? { stock: ichibaStock } : {}),
      };
      fetchedNow.push(v);
      applyAll(v);
    }
    });
  }
  if (opts.cache && fetchedNow.length > 0) {
    try { await opts.cache.setMany(fetchedNow); } catch { /* 共有できなくても反映は続ける */ }
  }

  const rows = [...updatesByRow.values()];
  if (rows.length > 0) await opts.beforeApply?.(rows.map(({ person, category }) => ({ person, category })));
  let rowsWritten = 0;
  for (const { person, category, updates } of rows) {
    try {
      const r = await applyPriceUpdates(person, category, updates);
      result.applied += r.applied;
      if (r.applied > 0 || (r.stockApplied ?? 0) > 0) rowsWritten++;
      if (r.stockApplied) result.stockApplied = (result.stockApplied ?? 0) + r.stockApplied;
      result.reviews.push(...(person === personName ? r.reviews : r.reviews.map((x) => ({ ...x, person }))));
    } catch (err) {
      console.error(`[price-refresh] コード指定の保存失敗 ${person}/${category}: ${err instanceof Error ? err.message : String(err)}`);
      result.failed += updates.size;
    }
  }
  if (rows.length > 0) await opts.afterApply?.(rows.map(({ person, category }) => ({ person, category })));
  result.rowsWritten = rowsWritten;
  result.resolvedCodes = [...resolved];
  return result;
}
