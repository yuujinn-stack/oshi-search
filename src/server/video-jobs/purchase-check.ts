import 'server-only';
import { getAllStoredProductsOrThrow, getStoredCategoryRow, productIdentityKey } from '@/lib/product-store';
import {
  liveIntroducible,
  NO_KEY_PREFIX,
  PURCHASE_STATUS_LABEL,
  newerStock,
  purchaseCheckOfStock,
  purchaseMaxAgeDays,
  storedStockOf,
  type PurchaseCheck,
  type StoredStock,
} from '@/lib/goods-pick/purchase';
import { LIVE_HISTORY_TEMPLATE_ID, type SiteTarget } from '@/lib/video-site-reel';
import type { RakutenItem } from '@/types/rakuten';
import type { ProductCategory } from '@/types/person';
import { VideoJobError } from './job-store';

// 動画で紹介する商品が「いま購入できるか」を、推しサーチの商品データに保存された販売状況だけで判定する（サーバー専用）。
// - 楽天APIは一切呼ばない（動画専用の問い合わせはしない）。販売状況は推しサーチ全体の価格・在庫の定期更新
//   （src/lib/price-refresh.ts・GitHub Actions price-refresh）が保存したもの（stockStatus・stockCheckedAt）
// - DB は読み取りのみ。Redis の一時データ（期限3日の確認結果）が消えても「購入できる」とは判断しない（DB に記録が無ければ不明）
// - 同じ商品が複数の人物（グループのメンバー等）に保存されているときは、いちばん新しい確認結果を使う
// - 確認期限は VIDEO_PURCHASE_MAX_AGE_DAYS（初期 7日）

/** 商品キー → いちばん新しい販売状況 */
export type StockIndex = Map<string, StoredStock>;

/** 商品URL（アフィリエイトURL可）から照合のキーを作る（楽天の商品番号・店舗と商品コード）。分からなければ商品IDで照合する */
export function purchaseKeyOf(url: string, id: string): string {
  return productIdentityKey({ itemUrl: url, affiliateUrl: url }) || `${NO_KEY_PREFIX}${id}`;
}

/** 楽天ブックスの商品番号の照合キー（ライブDVD・Blu-ray紹介の販売形態） */
export function booksKeyOf(productNumber: string): string {
  return `books:${productNumber}`;
}

/** 保存済みの商品から販売状況の索引を作る（純粋関数。商品キーと商品IDの両方で引ける） */
export function stockIndexOfItems(items: readonly RakutenItem[], into: StockIndex = new Map()): StockIndex {
  for (const item of items) {
    const st = storedStockOf(item);
    if (!st) continue;
    const keys = [productIdentityKey(item), `${NO_KEY_PREFIX}${item.id}`].filter(Boolean);
    for (const k of keys) into.set(k, newerStock(into.get(k), st)!);
  }
  return into;
}

/** 商品キー → その商品を保存している人物・カテゴリ・商品（販売状況の再確認で、どの行に結果を保存するかに使う） */
export type StockOwner = { person: string; category: ProductCategory; item: RakutenItem };
export type OwnerIndex = Map<string, StockOwner>;

/**
 * 保存済みの商品から商品キー → 保存先の索引を作る（純粋関数。キーは stockIndexOfItems と同じ）。
 * 同じ商品が複数の人物・カテゴリにあるときは最初に見つけたものを使う（販売状況の判定は最も新しい確認結果を使うため、1か所に保存すれば足りる）
 */
export function ownerIndexOfItems(person: string, category: ProductCategory, items: readonly RakutenItem[], into: OwnerIndex = new Map()): OwnerIndex {
  for (const item of items) {
    const keys = [productIdentityKey(item), `${NO_KEY_PREFIX}${item.id}`].filter(Boolean);
    for (const k of keys) if (!into.has(k)) into.set(k, { person, category, item });
  }
  return into;
}

/**
 * 人物（グループはメンバー）の保存済みの商品から販売状況の索引を作る（DB の読み取りのみ。1人ずつ順に読む）。
 * category を指定したらそのカテゴリの行だけ読む（ライブDVD・Blu-ray紹介は「Blu-ray・DVD」だけ）
 */
export async function loadStockIndex(personNames: readonly string[], category?: ProductCategory): Promise<StockIndex> {
  const index: StockIndex = new Map();
  for (const name of [...new Set(personNames)]) {
    if (category) {
      const row = await getStoredCategoryRow(name, category);
      stockIndexOfItems(row?.items ?? [], index);
      continue;
    }
    const stored = await getAllStoredProductsOrThrow(name);
    for (const row of Object.values(stored)) stockIndexOfItems(row?.products ?? [], index);
  }
  return index;
}

/** キーごとの判定（保存済みの販売状況を引くだけ。楽天APIは呼ばない） */
export function checkPurchasable(
  keys: readonly string[],
  stock: StockIndex,
  opts: { nowMs?: number; maxAgeDays?: number } = {},
): Map<string, PurchaseCheck> {
  const nowMs = opts.nowMs ?? Date.now();
  const maxAgeDays = opts.maxAgeDays ?? purchaseMaxAgeDays();
  return new Map(keys.map((k) => [k, purchaseCheckOfStock(stock.get(k), nowMs, maxAgeDays)]));
}

/**
 * 音声付きの生成前の最終確認（ライブDVD・Blu-ray紹介・推しグッズ5選・発見3選）。確定した商品だけを、DB を読み直した販売状況で確かめ、
 * 1つでも購入できると確認できなければ理由を付けて止める（別の商品に差し替えない）。
 * 購入できれば、各商品の確認日時（purchaseCheckedAt＝楽天で販売状況を確認した日時。D案は販売形態のうち最も古いもの）と、
 * この最終確認の日時（purchaseRecheckedAt）を付けた対象を返す
 */
export function recheckSiteTargetPurchase(templateId: string, target: SiteTarget, stock: StockIndex, opts: { nowMs?: number; maxAgeDays?: number } = {}): SiteTarget {
  const nowMs = opts.nowMs ?? Date.now();
  const live = templateId === LIVE_HISTORY_TEMPLATE_ID;
  const goods = target.goodsDiscovery ?? target.goodsPick;
  type Row = { label: string; key: string; pickId: string };
  const rows: Row[] = live
    ? (target.liveHistory?.picks ?? []).flatMap((p) =>
        p.items.map((i) => ({ label: `${p.title}（${i.format} ${i.edition}）`, key: i.productNumber ? booksKeyOf(i.productNumber) : `${NO_KEY_PREFIX}${p.id}`, pickId: p.id })),
      )
    : (goods?.picks ?? []).map((p) => ({ label: p.title, key: purchaseKeyOf(p.url, p.id), pickId: p.id }));
  if (rows.length === 0) throw new VideoJobError('紹介する商品の情報がありません（台本を生成し直してください）。', 400);
  const res = checkPurchasable(rows.map((r) => r.key), stock, { nowMs, maxAgeDays: opts.maxAgeDays });
  // D案（過去のライブ映像を発掘・紹介する動画）: 在庫切れ・販売終了等と確認できた販売形態があるときだけ止める（未確認・期限切れは止めない。
  // 購入できるとは扱わない＝purchaseStatus は unconfirmed）。A案・B案は従来どおり、すべて購入できると確認できなければ止める
  const statusOf = (key: string) => res.get(key)?.status ?? 'unconfirmed';
  const bad = rows.filter((r) => (live ? !liveIntroducible(statusOf(r.key)) : statusOf(r.key) !== 'available'));
  if (bad.length > 0) {
    const why = bad.map((r) => {
      const st = statusOf(r.key);
      return `「${r.label.slice(0, 50)}」（${st === 'available' ? '' : PURCHASE_STATUS_LABEL[st]}）`;
    });
    throw new VideoJobError(
      live
        ? `音声付きの動画を作る前の最終確認で、在庫切れ・販売終了などと確認された商品がありました: ${why.join('・')}。別の商品には差し替えずに止めました。台本を生成し直して、新しい台本で音声を作り直してください。`
        : `音声付きの動画を作る前の最終確認で、いま購入できると確認できない商品がありました: ${why.join('・')}。別の商品には差し替えずに止めました。台本を生成し直して、新しい台本で音声を作り直してください。`,
      400,
    );
  }
  const checkedOf = (pickId: string) => rows.filter((r) => r.pickId === pickId).map((r) => res.get(r.key)!.checkedAt).sort()[0];
  const at = new Date(nowMs).toISOString();
  if (live && target.liveHistory) {
    return {
      ...target,
      liveHistory: {
        ...target.liveHistory,
        picks: target.liveHistory.picks.map((p) => {
          // 公演の販売形態すべてが購入できると確認できたときだけ確認日時を付ける（未確認を含む公演は unconfirmed・確認日時なし）
          const allAvailable = rows.filter((r) => r.pickId === p.id).every((r) => statusOf(r.key) === 'available');
          const rest = { ...p };
          delete rest.purchaseCheckedAt;
          return { ...rest, purchaseStatus: allAvailable ? ('available' as const) : ('unconfirmed' as const), ...(allAvailable ? { purchaseCheckedAt: checkedOf(p.id) } : {}), purchaseRecheckedAt: at };
        }),
      },
    };
  }
  if (target.goodsDiscovery) return { ...target, goodsDiscovery: { ...target.goodsDiscovery, picks: target.goodsDiscovery.picks.map((p) => ({ ...p, purchaseCheckedAt: checkedOf(p.id), purchaseRecheckedAt: at })) } };
  if (target.goodsPick) return { ...target, goodsPick: { ...target.goodsPick, picks: target.goodsPick.picks.map((p) => ({ ...p, purchaseCheckedAt: checkedOf(p.id), purchaseRecheckedAt: at })) } };
  return target;
}
