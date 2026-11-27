import 'server-only';
import { apiCheckKey, checkRakutenItems } from '@/lib/rakuten-event/item-check';
import { NO_KEY_PREFIX, purchaseStatusOf, type PurchaseCheck } from '@/lib/goods-pick/purchase';

// 動画で紹介する商品が「いま購入できるか」を楽天の公式APIで確認する（サーバー専用）。
// - 選んだ商品だけ（1回の確認は呼び出し側の上限まで。楽天APIの共通の使用権を通し、1秒1回を守る＝既存の checkRakutenItems のまま）
// - 結果はキャッシュに書かない・商品データにも保存しない（cache: null。古い確認結果を使わない）
// - 楽天ブックスの商品は商品番号の完全一致で確認（一致しなければ not_found＝リンク切れ・商品情報の不一致）

export type PurchaseTarget = { key: string; title: string; url: string };

/** 商品URL（アフィリエイトURL可）から確認のキーを作る。分からなければ確認しないキー（unconfirmed になる） */
export function purchaseKeyOf(url: string, id: string): string {
  return apiCheckKey({ itemUrl: url, affiliateUrl: url }) ?? `${NO_KEY_PREFIX}${id}`;
}

/** targets のキーごとの結果。確認しなかった・できなかったものは unconfirmed */
export async function checkPurchasable(targets: readonly PurchaseTarget[]): Promise<Map<string, PurchaseCheck>> {
  const out = new Map<string, PurchaseCheck>();
  const list = targets.filter((t, i) => !t.key.startsWith(NO_KEY_PREFIX) && targets.findIndex((x) => x.key === t.key) === i);
  const results = list.length ? await checkRakutenItems(list.map((t) => ({ key: t.key, title: t.title, itemUrl: t.url, affiliateUrl: t.url })), { cache: null }) : [];
  const at = new Date().toISOString();
  list.forEach((t, i) => out.set(t.key, { status: purchaseStatusOf(results[i]), checkedAt: at }));
  for (const t of targets) if (!out.has(t.key)) out.set(t.key, { status: 'unconfirmed', checkedAt: at });
  return out;
}
