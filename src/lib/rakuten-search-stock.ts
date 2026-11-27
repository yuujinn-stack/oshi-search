// 楽天の検索結果の販売状況（価格更新専用モード src/lib/price-refresh.ts が使う。商品データには入れない＝保存されない）。
// 楽天ブックス（書籍・DVD・CD）: 品切れ・販売終了も含めて検索するため（outOfStockFlag=1）、結果の availability で区別する
//   1 在庫あり・2 3〜7日で発送・3 3〜9日で発送・4 メーカー取り寄せ・5 予約受付中 → 購入できる。6（メーカーに在庫確認）・空（品切れ・販売終了）→ 購入できない
// 楽天市場: 結果の availability（1 販売可能・0 販売不可能）。項目が無ければ記録しない（不明のまま）
// 商品オブジェクトは作り直さない（WeakMap）ため、新商品の発見・保存の処理には一切影響しない。
export type SearchStock = 'available' | 'unavailable';
const searchStock = new WeakMap<object, SearchStock>();
export const BOOKS_PURCHASABLE_AVAILABILITY: ReadonlySet<string> = new Set(['1', '2', '3', '4', '5']);
/** 楽天ブックスの在庫状況と価格から、購入できるか（純粋関数） */
export function booksStockOf(availability: unknown, price: unknown): SearchStock {
  const p = Number(price);
  return BOOKS_PURCHASABLE_AVAILABILITY.has(String(availability ?? '')) && Number.isInteger(p) && p > 0 ? 'available' : 'unavailable';
}
/** 楽天市場の販売可能フラグと価格から、購入できるか。フラグが無ければ undefined（不明。推測しない） */
export function ichibaStockOf(availability: unknown, price: unknown): SearchStock | undefined {
  if (availability === undefined || availability === null || availability === '') return undefined;
  return Number(availability) === 1 && Number(price) > 0 ? 'available' : 'unavailable';
}
export function markStock<T extends object>(item: T, stock: SearchStock | undefined): T {
  if (stock) searchStock.set(item, stock);
  return item;
}
/** 検索結果の商品の販売状況（その検索で確認できたものだけ。保存済みの商品・確認できなかったものは undefined） */
export function searchStockOf(item: object): SearchStock | undefined {
  return searchStock.get(item);
}

