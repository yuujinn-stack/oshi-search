import 'server-only';
import { getPersonWithConfigMerged } from '@/lib/persons';
import { getPersonMeta } from '@/lib/person-meta';
import { getAllStoredProductsOrThrow } from '@/lib/product-store';
import { getAllVerdictsOrThrow } from '@/lib/judgment-store';
import { knownUnavailableIds, pendingPriceReviewIds } from '@/lib/oshi-shopping/data';
import type { PersonDisplayContext } from '@/lib/product-display-score';
import { GOODS_PICK_CANDIDATES_MAX, GOODS_PICK_MAX, GOODS_PICK_MIN, autoPickGoods, goodsCandidateList, goodsCandidatesOf, manualPickGoods, rankGoodsCandidates, type GoodsPickCandidate } from '@/lib/goods-pick/core';
import { autoPickDiscovery, rankDiscoveryCandidates } from '@/lib/goods-pick/discovery';
import { GOODS_DISCOVERY_COUNT } from '@/lib/goods-pick/labels';
import {
  LIVE_HISTORY_LAYOUT,
  LIVE_HISTORY_PR_LABEL,
  LIVE_HISTORY_RAKUTEN_IMAGE_RIGHTS,
  LIVE_HISTORY_SHOW_PRICE,
  LIVE_HISTORY_SHOW_PRODUCT_IMAGES,
  liveVideoImageUrl,
  isGoodsDiscoveryTemplateId,
  type SiteSelection,
  type SiteTarget,
} from '@/lib/video-site-reel';
import { VideoJobError } from './job-store';
import { loadGroupShownMembers } from './site-target';
import { purchaseExcludedSummary, PURCHASE_STATUS_LABEL, selectWithPurchaseCheck } from '@/lib/goods-pick/purchase';
import { checkPurchasable, purchaseKeyOf } from './purchase-check';

/** 購入可能かの確認（楽天API）の回数の上限（1回の対象の確認あたり。選び直しの分も含む。checkRakutenItems の1回の上限と同じ） */
const GOODS_PURCHASE_MAX_CHECKS = { pick: 20, discovery: 20 } as const;

// 動画「推しグッズ5選」（A案）・「推しグッズ発見3選」（B案。mode='discovery'）の候補の読み込み（サーバー専用。DB は読み取りのみ。楽天APIは呼ばない）。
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
export type GoodsMode = 'pick' | 'discovery';

/** 自動選定を購入できると確認できた商品だけで行う（除外した商品を除いて選び直す）。確認の結果も返す */
async function confirmedAutoPick(ranked: readonly GoodsPickCandidate[], discovery: boolean) {
  const keyOf = (c: GoodsPickCandidate) => purchaseKeyOf(c.url, c.id);
  const byKey = new Map<string, GoodsPickCandidate>();
  for (const c of ranked) if (!byKey.has(keyOf(c))) byKey.set(keyOf(c), c);
  return selectWithPurchaseCheck({
    pick: (usable) => {
      const ok = ranked.filter((c) => usable(keyOf(c)));
      return discovery ? autoPickDiscovery(ok) : autoPickGoods(ok);
    },
    keysOf: (c) => [keyOf(c)],
    check: (keys) => checkPurchasable(keys.map((k) => ({ key: k, title: byKey.get(k)?.title ?? '', url: byKey.get(k)?.url ?? '' }))),
    maxChecks: GOODS_PURCHASE_MAX_CHECKS[discovery ? 'discovery' : 'pick'],
  });
}

/**
 * 管理画面の候補の読み込み: 自動選定（autoIds）は購入できると確認できた商品だけ（台本の生成で購入できない商品が選ばれていて止まらないように）。
 * 購入できないと分かった商品は候補からも外す（手動でも選べない）。確認の結果はこのサーバーの処理の中で10分使い回す（台本の生成・ジョブ作成で同じ商品を問い合わせ直さない）
 */
export async function loadGoodsCandidatesConfirmed(kind: 'person' | 'group', name: string, mode: GoodsMode = 'pick') {
  const loaded = await loadGoodsCandidates(kind, name, mode);
  if (!loaded) return null;
  const checked = await confirmedAutoPick(loaded.ranked, mode === 'discovery');
  const gone = new Set(checked.excluded.filter((x) => x.status !== 'unconfirmed').map((x) => x.key));
  const candidates = loaded.candidates.filter((c) => !gone.has(purchaseKeyOf(c.url, c.id)));
  return { candidates, auto: checked.picks, excludedSummary: purchaseExcludedSummary(checked.excluded) };
}

export async function loadGoodsCandidates(kind: 'person' | 'group', name: string, mode: GoodsMode = 'pick'): Promise<{ candidates: GoodsPickCandidate[]; auto: GoodsPickCandidate[]; ranked: GoodsPickCandidate[] } | null> {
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
  if (mode === 'discovery') {
    // B案: 候補は B案の並び（見落としやすい種類・A案で選ばれない商品が先）。自動選定は3件
    const order = rankDiscoveryCandidates(ranked);
    const auto = autoPickDiscovery(ranked);
    return { candidates: goodsCandidateList(order, auto, GOODS_PICK_CANDIDATES_MAX), auto, ranked };
  }
  const auto = autoPickGoods(ranked);
  return { candidates: goodsCandidateList(ranked, auto, GOODS_PICK_CANDIDATES_MAX), auto, ranked };
}

/**
 * ジョブ作成・台本の生成: 対象（登録済みの人物・公開中のグループ）を確かめ、紹介する商品（手動の選択があればその順、無ければ自動選定）を決める。
 * 3件に満たなければ作らない（関係の無い商品で埋めない）。画像・価格は D案と同じ設定（利用許諾を確認できた画像だけ・価格は初期 OFF）
 */
export async function resolveGoodsPickTarget(sel: SiteSelection, templateId: string = 'site_goods_pick'): Promise<SiteTarget> {
  const name = sel.name;
  const discovery = isGoodsDiscoveryTemplateId(templateId);
  const range = discovery ? { min: GOODS_DISCOVERY_COUNT, max: GOODS_DISCOVERY_COUNT } : { min: GOODS_PICK_MIN, max: GOODS_PICK_MAX };
  let target: SiteTarget;
  if (sel.kind === 'group') {
    const g = await loadGroupShownMembers(name);
    if (!g) throw new VideoJobError(`公開中のグループではありません: ${name}`, 400);
    target = { kind: 'group', name, pagePath: g.pagePath };
  } else {
    if (!(await getPersonWithConfigMerged(name))) throw new VideoJobError(`登録されていない人物です: ${name}`, 400);
    target = { kind: 'person', name, pagePath: `/person/${encodeURIComponent(name)}` };
  }
  const loaded = await loadGoodsCandidates(sel.kind, name, discovery ? 'discovery' : 'pick');
  if (!loaded) throw new VideoJobError(`登録されていない人物・グループです: ${name}`, 400);
  // 購入可能かの確認: 選んだ商品だけ楽天の公式APIで確認し、販売終了・在庫切れ・リンク切れ・商品情報の不一致・確認できない商品は紹介しない。
  // 自動選定は除外した商品を除いて選び直す（元の選定の関数のまま。関係の弱い商品では埋めない）。手動の選択は差し替えずに止める
  const keyOf = (c: GoodsPickCandidate) => purchaseKeyOf(c.url, c.id);
  const byKey = new Map<string, GoodsPickCandidate>();
  for (const c of [...loaded.ranked, ...loaded.candidates]) if (!byKey.has(keyOf(c))) byKey.set(keyOf(c), c);
  const check = (keys: string[]) => checkPurchasable(keys.map((k) => ({ key: k, title: byKey.get(k)?.title ?? '', url: byKey.get(k)?.url ?? '' })));
  let picks: GoodsPickCandidate[];
  let checked: Awaited<ReturnType<typeof selectWithPurchaseCheck<GoodsPickCandidate>>>;
  if (sel.productIds && sel.productIds.length > 0) {
    const m = manualPickGoods(loaded.candidates, sel.productIds, range);
    if (!m.ok) throw new VideoJobError(`選んだ商品を使えません: ${m.reason}（候補を読み込み直してください）`, 400);
    const manual = m.picks;
    checked = await selectWithPurchaseCheck({ pick: () => manual, keysOf: (c) => [keyOf(c)], check, maxChecks: manual.length });
    const bad = manual.filter((c) => checked.results.get(keyOf(c))?.status !== 'available');
    if (bad.length > 0) {
      const why = bad.map((c) => {
        const st = checked.results.get(keyOf(c))?.status ?? 'unconfirmed';
        return `「${c.title.slice(0, 40)}」（${st === 'available' ? '' : PURCHASE_STATUS_LABEL[st]}）`;
      });
      throw new VideoJobError(`選んだ商品のうち、いま購入できると確認できない商品があります: ${why.join('・')}。候補を読み込み直して選び直してください。`, 400);
    }
    picks = manual;
  } else {
    checked = await confirmedAutoPick(loaded.ranked, discovery);
    picks = checked.picks;
  }
  const excludedNote = checked.excluded.length ? `。購入可能か確認して除外: ${purchaseExcludedSummary(checked.excluded)}` : '';
  if (picks.length < range.min) {
    throw new VideoJobError(`${name}の推しサーチに掲載中で自動選定できる関連商品が${picks.length}件のため作れません（${range.min}件${discovery ? '' : '以上'}必要。関係の無い商品・公式性を確認できない商品で埋めません${excludedNote}）。`, 400);
  }
  const checkedAtOf = (c: GoodsPickCandidate) => checked.results.get(keyOf(c))!.checkedAt;
  const useImages = LIVE_HISTORY_SHOW_PRODUCT_IMAGES && LIVE_HISTORY_RAKUTEN_IMAGE_RIGHTS !== 'unverified';
  const goods = {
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
        purchaseCheckedAt: checkedAtOf(c),
      };
    }),
    showProductImages: LIVE_HISTORY_SHOW_PRODUCT_IMAGES,
    showPrice: LIVE_HISTORY_SHOW_PRICE,
    prLabel: LIVE_HISTORY_PR_LABEL,
    layout: LIVE_HISTORY_LAYOUT,
  };
  // B案は配色だけ別（淡いピンク系）。画像の利用許諾・価格・PR 表記・レイアウトの設定は A案・D案と共通。
  // メンバー個人の商品はメンバー名を付ける（台本の読み上げで使う。Worker は読まない）
  if (discovery) {
    goods.picks = goods.picks.map((p, i) => (picks[i].member ? { ...p, member: picks[i].member! } : p));
    target.goodsDiscovery = { ...goods, theme: 'pink' };
  }
  else target.goodsPick = goods;
  return target;
}
