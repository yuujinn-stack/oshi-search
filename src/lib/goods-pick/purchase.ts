// 動画で紹介する商品の「いま購入できるか」の確認（純粋関数。API の呼び出しは注入する）。
//
// D案（site_live_history）・A案（site_goods_pick）・B案（site_goods_discovery）で、ジョブ作成時に選んだ商品だけを楽天の公式APIで確認し、
// 購入できると確認できた商品だけを紹介する（src/server/video-jobs/purchase-check.ts）。
//   - available   … 楽天の商品データで在庫あり（availability=1）・価格あり
//   - sold_out    … 商品は見つかったが品切れ・販売終了等（availability≠1 か価格なし）
//   - not_found   … 商品番号が一致する商品が無い（リンク切れ・商品情報の不一致）
//   - unconfirmed … 確認できない（商品コードが分からない・APIの混雑/制限/エラー・確認の上限）
// available 以外はすべて除外する（確認できない商品を「たぶん買える」と扱わない）。
// 除外した商品の代わりは、元の選定の関数で残りの商品から選び直す（関係の弱い商品で埋める処理は元の関数のまま無い）。

export type PurchaseStatus = 'available' | 'sold_out' | 'not_found' | 'unconfirmed';
export type PurchaseCheck = { status: PurchaseStatus; checkedAt: string };

export const PURCHASE_STATUS_LABEL: Record<Exclude<PurchaseStatus, 'available'>, string> = {
  sold_out: '販売終了・在庫切れ',
  not_found: 'リンク切れ・商品情報の不一致',
  unconfirmed: '購入可能か確認できない',
};

/** 商品コードが分からない商品のキー（API では確認しない＝unconfirmed） */
export const NO_KEY_PREFIX = 'nokey:';

/** 楽天の確認結果（src/lib/rakuten-event/item-check.ts の ItemCheckResult と同じ形の必要な部分だけ） */
export type PurchaseApiResult =
  | { code: 'ok'; info: { availability: number; itemPrice: number | null } }
  | { code: string };

export function purchaseStatusOf(r: PurchaseApiResult | undefined): PurchaseStatus {
  if (!r) return 'unconfirmed';
  if (r.code === 'ok' && 'info' in r) {
    const price = Number(r.info.itemPrice);
    return r.info.availability === 1 && Number.isFinite(price) && price > 0 ? 'available' : 'sold_out';
  }
  return r.code === 'not_found' ? 'not_found' : 'unconfirmed';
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
 * 確認の回数は maxChecks まで（超えた分は unconfirmed として除外する＝大量に API を呼ばない）。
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
  const order: Array<Exclude<PurchaseStatus, 'available'>> = ['sold_out', 'not_found', 'unconfirmed'];
  return order
    .map((s) => [s, excluded.filter((e) => e.status === s).length] as const)
    .filter(([, n]) => n > 0)
    .map(([s, n]) => `${PURCHASE_STATUS_LABEL[s]} ${n}件`)
    .join('・');
}
