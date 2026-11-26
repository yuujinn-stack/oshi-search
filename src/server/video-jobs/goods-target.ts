import 'server-only';
import { getPersonWithConfigMerged } from '@/lib/persons';
import { getPersonMeta } from '@/lib/person-meta';
import { getAllStoredProductsOrThrow } from '@/lib/product-store';
import { getAllVerdictsOrThrow } from '@/lib/judgment-store';
import { knownUnavailableIds, pendingPriceReviewIds } from '@/lib/oshi-shopping/data';
import type { PersonDisplayContext } from '@/lib/product-display-score';
import { GOODS_PICK_CANDIDATES_MAX, GOODS_PICK_MIN, autoPickGoods, goodsCandidateList, goodsCandidatesOf, manualPickGoods, rankGoodsCandidates, type GoodsPickCandidate } from '@/lib/goods-pick/core';
import {
  LIVE_HISTORY_LAYOUT,
  LIVE_HISTORY_PR_LABEL,
  LIVE_HISTORY_RAKUTEN_IMAGE_RIGHTS,
  LIVE_HISTORY_SHOW_PRICE,
  LIVE_HISTORY_SHOW_PRODUCT_IMAGES,
  liveVideoImageUrl,
  type SiteSelection,
  type SiteTarget,
} from '@/lib/video-site-reel';
import { VideoJobError } from './job-store';
import { loadGroupShownMembers } from './site-target';

// 動画「推しグッズ5選」（A案）の候補の読み込み（サーバー専用。DB は読み取りのみ。楽天APIは呼ばない）。
// 人物: その人物の保存済みの関連商品。グループ: グループページに表示されるメンバー（現役）それぞれの関連商品をまとめる
// （グループの作品を先に並べる）。選定は src/lib/goods-pick/core.ts の純粋関数。

async function personContext(name: string): Promise<PersonDisplayContext | null> {
  const person = await getPersonWithConfigMerged(name);
  if (!person) return null;
  const meta = await getPersonMeta(person.name).catch(() => null);
  return { name: person.name, groupName: person.group ?? '', aliases: (person.config.aliases ?? []).filter((a) => a.length >= 3), generation: meta?.generation ?? '' };
}

async function personCandidates(name: string) {
  const ctx = await personContext(name);
  if (!ctx) return null;
  const [stored, verdicts] = await Promise.all([getAllStoredProductsOrThrow(ctx.name), getAllVerdictsOrThrow(ctx.name)]);
  const [priceReviewIds, unavailableIds] = await Promise.all([pendingPriceReviewIds(ctx.name), knownUnavailableIds(stored, verdicts)]);
  return goodsCandidatesOf({ storedData: stored, verdicts, ctx, priceReviewIds, unavailableIds });
}

/**
 * 候補（関連の強い順・重複なし。最大 GOODS_PICK_CANDIDATES_MAX 件）と自動選定（最大5件）。
 * 対象が登録されていなければ null。人数の多いグループでもメンバーを1人ずつ順に読む（並列で大量に読まない）
 */
export async function loadGoodsCandidates(kind: 'person' | 'group', name: string): Promise<{ candidates: GoodsPickCandidate[]; auto: GoodsPickCandidate[] } | null> {
  let list: Awaited<ReturnType<typeof personCandidates>> = [];
  if (kind === 'person') {
    list = await personCandidates(name);
    if (!list) return null;
  } else {
    const g = await loadGroupShownMembers(name);
    if (!g) return null;
    const all = [];
    for (const m of g.members) all.push(...((await personCandidates(m)) ?? []));
    list = all;
  }
  const ranked = rankGoodsCandidates(list ?? [], kind === 'group');
  const auto = autoPickGoods(ranked);
  return { candidates: goodsCandidateList(ranked, auto, GOODS_PICK_CANDIDATES_MAX), auto };
}

/**
 * ジョブ作成・台本の生成: 対象（登録済みの人物・公開中のグループ）を確かめ、紹介する商品（手動の選択があればその順、無ければ自動選定）を決める。
 * 3件に満たなければ作らない（関係の無い商品で埋めない）。画像・価格は D案と同じ設定（利用許諾を確認できた画像だけ・価格は初期 OFF）
 */
export async function resolveGoodsPickTarget(sel: SiteSelection): Promise<SiteTarget> {
  const name = sel.name;
  let target: SiteTarget;
  if (sel.kind === 'group') {
    const g = await loadGroupShownMembers(name);
    if (!g) throw new VideoJobError(`公開中のグループではありません: ${name}`, 400);
    target = { kind: 'group', name, pagePath: g.pagePath };
  } else {
    if (!(await getPersonWithConfigMerged(name))) throw new VideoJobError(`登録されていない人物です: ${name}`, 400);
    target = { kind: 'person', name, pagePath: `/person/${encodeURIComponent(name)}` };
  }
  const loaded = await loadGoodsCandidates(sel.kind, name);
  if (!loaded) throw new VideoJobError(`登録されていない人物・グループです: ${name}`, 400);
  let picks: GoodsPickCandidate[];
  if (sel.productIds && sel.productIds.length > 0) {
    const m = manualPickGoods(loaded.candidates, sel.productIds);
    if (!m.ok) throw new VideoJobError(`選んだ商品を使えません: ${m.reason}（候補を読み込み直してください）`, 400);
    picks = m.picks;
  } else picks = loaded.auto;
  if (picks.length < GOODS_PICK_MIN) {
    throw new VideoJobError(`${name}の推しサーチに掲載中の関連商品が${picks.length}件のため作れません（${GOODS_PICK_MIN}件以上必要。関係の無い商品で埋めません）。`, 400);
  }
  const useImages = LIVE_HISTORY_SHOW_PRODUCT_IMAGES && LIVE_HISTORY_RAKUTEN_IMAGE_RIGHTS !== 'unverified';
  target.goodsPick = {
    picks: picks.map((c) => {
      const img = useImages ? liveVideoImageUrl(c.imageUrl) : null;
      return {
        id: c.id,
        title: c.title,
        category: c.category,
        url: c.url,
        ...(c.releaseDate ? { releaseDate: c.releaseDate } : {}),
        ...(c.edition ? { edition: c.edition } : {}),
        ...(c.relation ? { relation: c.relation } : {}),
        ...(c.feature ? { feature: c.feature } : {}),
        ...(img ? { imageUrl: img, imageRights: LIVE_HISTORY_RAKUTEN_IMAGE_RIGHTS as 'display' | 'edit' } : {}),
        ...(LIVE_HISTORY_SHOW_PRICE && c.price > 0 ? { price: c.price } : {}),
      };
    }),
    showProductImages: LIVE_HISTORY_SHOW_PRODUCT_IMAGES,
    showPrice: LIVE_HISTORY_SHOW_PRICE,
    prLabel: LIVE_HISTORY_PR_LABEL,
    layout: LIVE_HISTORY_LAYOUT,
  };
  return target;
}
