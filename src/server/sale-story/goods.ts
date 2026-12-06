// セール告知ストーリーズ（/admin/sale-story）の商品候補と商品画像。DB は読むだけ（書き込み・楽天APIの呼び出しなし）。
//
// - 商品は既存のストーリーズ作成と同じ選び方（公開中のグループページ・人物ページの関連商品。src/server/story-maker/goods-data.ts の sectionsOf）。
// - 販売状況は価格・在庫の定期更新が保存した値（stockStatus・stockCheckedAt）だけで判定する（src/lib/goods-pick/purchase.ts。動画と同じ）。
//   販売終了・予約受付中・メーカー取り寄せ・リンク切れ・商品情報の不一致と分かっている商品は候補に入れない。
//   未確認・確認が古い商品は「未確認」として候補に残す（自動選定では確認済みを先に選ぶ）。
// - 期限の過ぎたカレンダー（商品名の年が今年より前）は入れない。
// - 商品画像はサーバーで取得して data: URL にする（既存の fetchImageAsDataUrl。https のみ・タイムアウト・サイズ上限・形式確認・短時間キャッシュ）。

import { fetchImageAsDataUrl, sectionsOf, StoryGoodsError } from '@/server/story-maker/goods-data';
import { getBestProductImageUrl } from '@/lib/product-image';
import { productPageUrlOf } from '@/lib/rakuten-event/core';
import { isPastCalendar } from '@/lib/goods-pick/core';
import { LIVE_EXCLUDED_PURCHASE_STATUSES, purchaseCheckOfStock, purchaseMaxAgeDays, storedStockOf } from '@/lib/goods-pick/purchase';
import { saleKindOfSection, type SaleStoryCandidate } from '@/lib/sale-story/core';
import { SALE_STORY_PRODUCTS_MAX } from '@/lib/sale-story/config';
import { storyGoodsTitle } from '@/lib/story-maker/goods-select';

export { StoryGoodsError as SaleStoryGoodsError };

/** 1つのグループ・人物から返す候補の上限（管理画面で差し替えに使う） */
export const SALE_STORY_CANDIDATES_MAX = 60;

export interface SaleStoryCandidatesResult {
  owner: string;
  ownerType: 'group' | 'person';
  candidates: SaleStoryCandidate[];
  /** サイトに出ている関連商品の件数 */
  totalOnSite: number;
  /** 販売終了・予約・取り寄せ等で除いた件数 */
  excludedByStock: number;
}

export async function loadSaleStoryCandidates(
  target: { type: 'person' | 'group'; name: string },
  nowMs: number = Date.now(),
): Promise<SaleStoryCandidatesResult> {
  const { name, sections } = await sectionsOf(target);
  const maxAge = purchaseMaxAgeDays();
  const now = new Date(nowMs);
  let excludedByStock = 0;
  const candidates: SaleStoryCandidate[] = [];
  for (const s of sections) {
    const kind = saleKindOfSection(s.label);
    if (!kind) continue;
    s.products.forEach((p, i) => {
      if (/カレンダー/.test(p.title) && isPastCalendar(p.title, now)) return;
      const check = purchaseCheckOfStock(storedStockOf(p), nowMs, maxAge);
      if (LIVE_EXCLUDED_PURCHASE_STATUSES.has(check.status)) { excludedByStock++; return; }
      const thumb = p.imageUrl ? getBestProductImageUrl(p.imageUrl) : '';
      candidates.push({
        productId: p.id,
        title: storyGoodsTitle(p.title),
        kind,
        sectionLabel: s.label,
        owner: name,
        ownerType: target.type,
        thumbUrl: /^https:\/\//.test(thumb) ? thumb : null,
        pageUrl: productPageUrlOf(p.itemUrl) ?? productPageUrlOf(p.affiliateUrl),
        purchase: check.status === 'available' ? 'available' : 'unconfirmed',
        rank: i,
      });
    });
  }
  const totalOnSite = sections.reduce((n, s) => n + s.products.length, 0);
  if (candidates.length === 0) {
    throw new StoryGoodsError(`「${name}」に掲載できる関連商品がありません（公開中 ${totalOnSite}件・販売終了/予約/取り寄せ等で除外 ${excludedByStock}件）。`, 404);
  }
  // セクションごとの上限で偏らないよう、セクション内の順位の小さい順に並べてから上限で切る
  candidates.sort((a, b) => a.rank - b.rank);
  return { owner: name, ownerType: target.type, candidates: candidates.slice(0, SALE_STORY_CANDIDATES_MAX), totalOnSite, excludedByStock };
}

/** 選んだ商品（最大5件）の商品画像を data: URL で。対象の候補に無いIDは null（任意のURLは取得しない） */
export async function loadSaleStoryImages(
  target: { type: 'person' | 'group'; name: string },
  productIds: string[],
  opts: { fetchImpl?: typeof fetch } = {},
): Promise<{ productId: string; imageSrc: string | null }[]> {
  const ids = Array.from(new Set(productIds)).slice(0, SALE_STORY_PRODUCTS_MAX);
  const { sections } = await sectionsOf(target);
  const byId = new Map(sections.flatMap((s) => s.products).map((p) => [p.id, p]));
  return Promise.all(ids.map(async (id) => {
    const p = byId.get(id);
    const imageSrc = p?.imageUrl ? await fetchImageAsDataUrl(getBestProductImageUrl(p.imageUrl), opts) : null;
    return { productId: id, imageSrc };
  }));
}
