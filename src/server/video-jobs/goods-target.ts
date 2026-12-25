import 'server-only';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '@/db/client';
import { personGroupMemberships, works as worksTable } from '@/db/schema';
import { matchGoodsWork, type GoodsMembershipRow, type GoodsWorkFact, type GoodsWorkRow } from '@/lib/goods-pick/work-facts';
import { getPersonWithConfigMerged } from '@/lib/persons';
import { getPersonMeta } from '@/lib/person-meta';
import { getAllStoredProductsOrThrow } from '@/lib/product-store';
import { getAllVerdictsOrThrow } from '@/lib/judgment-store';
import { knownUnavailableIds, pendingPriceReviewIds } from '@/lib/oshi-shopping/data';
import type { PersonDisplayContext } from '@/lib/product-display-score';
import type { ProductCategory } from '@/types/person';
import { GOODS_PICK_CANDIDATES_MAX, GOODS_PICK_MAX, GOODS_PICK_MAX_MEMBER_ITEMS, GOODS_PICK_MAX_PER_CATEGORY, GOODS_PICK_MIN, autoPickGoods, goodsCandidateList, goodsCandidatesOf, manualPickGoods, rankGoodsCandidates, type GoodsPickCandidate } from '@/lib/goods-pick/core';
import { autoPickDiscovery, rankDiscoveryCandidates } from '@/lib/goods-pick/discovery';
import { GOODS_DISCOVERY_COUNT } from '@/lib/goods-pick/labels';
import { goodsPickShortfall, type GoodsShortfall, type GoodsShortfallRules } from '@/lib/goods-pick/shortfall';
import {
  GOODS_PICK_LAYOUT,
  LIVE_HISTORY_PR_LABEL,
  LIVE_HISTORY_RAKUTEN_IMAGE_RIGHTS,
  LIVE_HISTORY_SHOW_PRICE,
  LIVE_HISTORY_SHOW_PRODUCT_IMAGES,
  liveVideoImageUrl,
  isGoodsDiscoveryTemplateId,
  isSuperSaleTemplateId,
  SUPERSALE_PICK_MAX,
  SUPERSALE_PICK_MIN,
  SUPERSALE_IMAGE_RIGHTS,
  type SiteSelection,
  type SiteTarget,
} from '@/lib/video-site-reel';
import { VideoJobError } from './job-store';
import { loadGroupShownMembers } from './site-target';
import { purchaseExcludedSummary, PURCHASE_STATUS_LABEL, type PurchaseCheck } from '@/lib/goods-pick/purchase';
import { pickRakutenCampaign } from '@/lib/sale-video/rakuten-campaign';
import { checkPurchasable, ownerIndexOfItems, purchaseKeyOf, stockIndexOfItems, type OwnerIndex, type StockIndex } from './purchase-check';

// 動画「推しグッズ5選」（A案）・「推しグッズ発見3選」（B案。mode='discovery'）の候補の読み込み（サーバー専用。DB は読み取りのみ。楽天APIは呼ばない）。
// 購入できるかは、候補と同じ保存済みの商品データの販売状況（価格・在庫の定期更新が保存）で判定する（src/server/video-jobs/purchase-check.ts）。
// 人物: その人物の保存済みの関連商品。グループ: グループページに表示されるメンバー（現役）それぞれの関連商品をまとめる
// （グループの作品を先に並べる）。選定は src/lib/goods-pick/core.ts の純粋関数。

async function personContext(name: string): Promise<PersonDisplayContext | null> {
  const person = await getPersonWithConfigMerged(name);
  if (!person) return null;
  const meta = await getPersonMeta(person.name).catch(() => null);
  return { name: person.name, groupName: person.group ?? '', aliases: (person.config.aliases ?? []).filter((a) => a.length >= 3), generation: meta?.generation ?? '' };
}

async function personCandidates(name: string, stock?: StockIndex, owners?: OwnerIndex) {
  const ctx = await personContext(name);
  if (!ctx) return null;
  const [stored, verdicts] = await Promise.all([getAllStoredProductsOrThrow(ctx.name), getAllVerdictsOrThrow(ctx.name)]);
  // 販売状況の索引（同じ読み込みの商品データから。追加の読み込み・楽天APIなし）
  if (stock) for (const row of Object.values(stored)) stockIndexOfItems(row?.products ?? [], stock);
  // 販売状況の再確認で使う、商品キー → 保存している人物・カテゴリ・商品（同じ読み込みから。owners を渡したときだけ）
  if (owners) for (const [category, row] of Object.entries(stored)) ownerIndexOfItems(ctx.name, category as ProductCategory, row?.products ?? [], owners);
  const [priceReviewIds, unavailableIds] = await Promise.all([pendingPriceReviewIds(ctx.name), knownUnavailableIds(stored, verdicts)]);
  return goodsCandidatesOf({ storedData: stored, verdicts, ctx, priceReviewIds, unavailableIds });
}

/**
 * 候補（関連の強い順・重複なし。最大 GOODS_PICK_CANDIDATES_MAX 件）と自動選定（最大5件）。
 * 対象が登録されていなければ null。人数の多いグループでもメンバーを1人ずつ順に読む（並列で大量に読まない）
 */
export type GoodsMode = 'pick' | 'discovery' | 'supersale';

/**
 * 管理画面の候補の読み込み: 候補・自動選定（autoIds）は購入できると確認できた商品だけ（台本の生成で購入できない商品が選ばれていて止まらないように）。
 * 購入できると確認できない商品（販売終了・在庫切れ・不一致・期限切れ・不明）は候補からも外す（手動でも選べない）。保存済みの販売状況だけで判定（楽天APIなし）
 */
export async function loadGoodsCandidatesConfirmed(kind: 'person' | 'group', name: string, mode: GoodsMode = 'pick') {
  const loaded = await loadGoodsCandidates(kind, name, mode);
  if (!loaded) return null;
  return { candidates: loaded.candidates, auto: loaded.auto, excludedSummary: purchaseExcludedSummary(loaded.excluded), shortfall: goodsShortfallOf(loaded, mode) };
}

/**
 * 自動選定がテンプレートの上限に満たないときの理由（管理画面の表示用。選定・販売状況の判定は変えず、結果を既存の条件の言葉で説明するだけ）。
 * 条件は autoPickGoods（推しグッズ5選・楽天スーパーSALE: 同じ種類2件・メンバー個人の商品は合計2件で1人1件）、
 * autoPickDiscovery（発見3選: 同じ種類2件・メンバー個人の商品1件）と同じ
 */
export function goodsShortfallOf(loaded: Pick<GoodsCandidatesLoaded, 'rankedAll' | 'status' | 'auto'>, mode: GoodsMode): GoodsShortfall | null {
  const max = mode === 'discovery' ? GOODS_DISCOVERY_COUNT : mode === 'supersale' ? SUPERSALE_PICK_MAX : GOODS_PICK_MAX;
  const rules: GoodsShortfallRules =
    mode === 'discovery' ? { perCategory: 2, memberItems: 1, onePerMember: false } : { perCategory: GOODS_PICK_MAX_PER_CATEGORY, memberItems: GOODS_PICK_MAX_MEMBER_ITEMS, onePerMember: true };
  return goodsPickShortfall(loaded.rankedAll, (c) => loaded.status.get(keyOfCandidate(c))?.status ?? 'unconfirmed', loaded.auto, max, rules);
}

type GoodsCandidatesLoaded = {
  /** 管理画面の候補（購入できると確認できた商品だけ） */
  candidates: GoodsPickCandidate[];
  /** 自動選定（購入できると確認できた商品だけで選ぶ） */
  auto: GoodsPickCandidate[];
  /** 購入できると確認できた商品（関連の強い順） */
  ranked: GoodsPickCandidate[];
  /** 掲載中の関連商品すべて（購入できるかに関係なく。手動の選択の理由の表示用） */
  rankedAll: GoodsPickCandidate[];
  /** 商品キーごとの判定 */
  status: Map<string, PurchaseCheck>;
  /** 除外した商品のキーと理由 */
  excluded: Array<{ key: string; status: Exclude<PurchaseCheck['status'], 'available'> }>;
};

const keyOfCandidate = (c: GoodsPickCandidate) => purchaseKeyOf(c.url, c.id);

/**
 * 映画・ドラマの映像作品の候補に、推しサーチの作品データ（公開中の出演作品）で確認できた出演・公開年を付ける（DB は読み取り1回。楽天APIなし）。
 * 結びつけ方は src/lib/goods-pick/work-facts.ts（作品名の完全一致だけ。推測しない）。読み込みに失敗したら付けない（台本は商品名の語で作る）
 */
async function attachWorkFacts(list: Array<{ title: string; category: string; work?: GoodsWorkFact }>, people: string[], groupTarget: string | null): Promise<void> {
  const videos = list.filter((c) => c.category === '映像作品（DVD・Blu-ray）');
  if (videos.length === 0 || people.length === 0) return;
  let rows: GoodsWorkRow[];
  try {
    rows = await db
      .select({ id: worksTable.id, personName: worksTable.personName, title: worksTable.title, type: worksTable.type, releaseYear: worksTable.releaseYear })
      .from(worksTable)
      .where(and(inArray(worksTable.personName, people), eq(worksTable.status, 'auto_published'), eq(worksTable.deleted, false), inArray(worksTable.type, ['movie', 'tv'])));
  } catch (e) {
    console.error('[goods-target] 作品データの読み込みに失敗（出演・公開年は付けない）:', String(e).slice(0, 200));
    return;
  }
  // グループが対象のとき: メンバーの所属履歴（「{グループ}全員出演」を現在のグループの時期の作品だけにする。読めなければ「全員出演」と言わない）
  let memberships: GoodsMembershipRow[] | null = null;
  if (groupTarget) {
    try {
      memberships = await db
        .select({ personName: personGroupMemberships.personName, groupName: personGroupMemberships.groupName, joinedAt: personGroupMemberships.joinedAt, leftAt: personGroupMemberships.leftAt })
        .from(personGroupMemberships)
        .where(inArray(personGroupMemberships.personName, people));
    } catch (e) {
      console.error('[goods-target] 所属履歴の読み込みに失敗（「全員出演」とは読まない）:', String(e).slice(0, 200));
    }
  }
  for (const c of videos) {
    const w = matchGoodsWork(c.title, rows, people, !!groupTarget, groupTarget ? { targetGroup: groupTarget, memberships } : undefined);
    if (w) c.work = w;
  }
}

export async function loadGoodsCandidates(
  kind: 'person' | 'group',
  name: string,
  mode: GoodsMode = 'pick',
  /** 販売状況の再確認（goods-stock-recheck.ts）用: 商品キー → 保存している人物・カテゴリ・商品を集める（任意） */
  owners?: OwnerIndex,
): Promise<(GoodsCandidatesLoaded & { people: string[]; stock: StockIndex }) | null> {
  let list: Awaited<ReturnType<typeof personCandidates>> = [];
  const stock: StockIndex = new Map();
  let people: string[] = [];
  if (kind === 'person') {
    list = await personCandidates(name, stock, owners);
    if (!list) return null;
    people = [name];
  } else {
    const g = await loadGroupShownMembers(name);
    if (!g) return null;
    const all = [];
    for (const m of g.members) all.push(...((await personCandidates(m, stock, owners)) ?? []));
    list = all;
    people = g.members;
  }
  await attachWorkFacts(list ?? [], people, kind === 'group' ? name : null);
  const rankedAll = rankGoodsCandidates(list ?? [], kind === 'group');
  // 購入可能かの確認: 保存済みの販売状況（価格・在庫の定期更新の結果）で、購入できると確認できた商品だけを選定の対象にする
  // （先に除く＝自動選定・候補の一覧・手動の選択が同じ商品の範囲になる。除いた商品の代わりは元の選定の関数が残りから選ぶ）
  const status = checkPurchasable(rankedAll.map(keyOfCandidate), stock);
  const ranked = rankedAll.filter((c) => status.get(keyOfCandidate(c))?.status === 'available');
  const excluded = [...status].flatMap(([key, r]) => (r.status === 'available' ? [] : [{ key, status: r.status }]));
  const base = { ranked, rankedAll, status, excluded, people, stock };
  if (mode === 'discovery') {
    // B案: 候補は B案の並び（見落としやすい種類・A案で選ばれない商品が先）。自動選定は3件
    const order = rankDiscoveryCandidates(ranked);
    const auto = autoPickDiscovery(ranked);
    return { ...base, candidates: goodsCandidateList(order, auto, GOODS_PICK_CANDIDATES_MAX), auto };
  }
  // 楽天スーパーSALE: A案と同じ並び・同じ自動選定（ライブ映像・CD を先に。同じ作品の盤違いは候補の時点で1つ）を3件まで
  const auto = autoPickGoods(ranked, mode === 'supersale' ? SUPERSALE_PICK_MAX : GOODS_PICK_MAX);
  return { ...base, candidates: goodsCandidateList(ranked, auto, GOODS_PICK_CANDIDATES_MAX), auto };
}

/**
 * ジョブ作成・台本の生成: 対象（登録済みの人物・公開中のグループ）を確かめ、紹介する商品（手動の選択があればその順、無ければ自動選定）を決める。
 * 3件に満たなければ作らない（関係の無い商品で埋めない）。画像・価格は D案と同じ設定（利用許諾を確認できた画像だけ・価格は初期 OFF）
 */
/** 台本の生成・ジョブ作成時の販売状況の自動再確認の上限（楽天APIの回数・作業時間） */
export const AUTO_RECHECK_MAX_CALLS = 30;
export const AUTO_RECHECK_BUDGET_MS = 60_000;

export type StockRecheckNote = { attempted: number; fromCache: number; nowAvailable: number; failed: number; stoppedBy: string; available: number };

export async function resolveGoodsPickTarget(
  sel: SiteSelection,
  templateId: string = 'site_goods_pick',
  nowMs = Date.now(),
  opts: { onStockRecheck?: (note: StockRecheckNote) => void } = {},
): Promise<SiteTarget> {
  const name = sel.name;
  const discovery = isGoodsDiscoveryTemplateId(templateId);
  const superSale = isSuperSaleTemplateId(templateId);
  const range = discovery ? { min: GOODS_DISCOVERY_COUNT, max: GOODS_DISCOVERY_COUNT } : superSale ? { min: SUPERSALE_PICK_MIN, max: SUPERSALE_PICK_MAX } : { min: GOODS_PICK_MIN, max: GOODS_PICK_MAX };
  // 楽天スーパーSALE: 確認済みのイベント設定（開催前・開催中）が無ければ、ポイント・日時を推測せず作らない（商品を読む前に止める）
  const campaign = superSale ? pickRakutenCampaign(nowMs) : null;
  if (superSale && !campaign) throw new VideoJobError('開催前・開催中の楽天のキャンペーンの設定がありません（終了後・未設定のため、この動画は作れません）。', 400);
  let target: SiteTarget;
  if (sel.kind === 'group') {
    const g = await loadGroupShownMembers(name);
    if (!g) throw new VideoJobError(`公開中のグループではありません: ${name}`, 400);
    target = { kind: 'group', name, pagePath: g.pagePath };
  } else {
    if (!(await getPersonWithConfigMerged(name))) throw new VideoJobError(`登録されていない人物です: ${name}`, 400);
    target = { kind: 'person', name, pagePath: `/person/${encodeURIComponent(name)}` };
  }
  const mode: GoodsMode = discovery ? 'discovery' : superSale ? 'supersale' : 'pick';
  let loaded = await loadGoodsCandidates(sel.kind, name, mode);
  if (!loaded) throw new VideoJobError(`登録されていない人物・グループです: ${name}`, 400);
  // 販売状況の自動再確認（2026-12-18）: 購入できると確認できた商品が足りない（自動選定）、または選んだ商品の販売状況が未確認・期限切れ（手動の選択）の
  // ときだけ、その商品を楽天APIで実際に確認し直してから選び直す（期限を延ばして「購入できる」とは扱わない。足りれば楽天APIは呼ばない）
  let recheckNote = '';
  {
    const manualIds = sel.productIds ?? [];
    const recheckKeys = manualIds.flatMap((id) => {
      const c = loaded!.rankedAll.find((x) => x.id === id);
      const st = c ? loaded!.status.get(keyOfCandidate(c))?.status : undefined;
      return c && (st === 'stale' || st === 'unconfirmed') ? [keyOfCandidate(c)] : [];
    });
    const needAuto = manualIds.length === 0 && loaded.auto.length < range.min;
    if (recheckKeys.length > 0 || needAuto) {
      const { recheckGoodsStock } = await import('./goods-stock-recheck');
      const r = await recheckGoodsStock(
        { kind: sel.kind, name, scope: 'goods', mode },
        recheckKeys.length > 0
          ? { onlyKeys: new Set(recheckKeys), maxCalls: recheckKeys.length, budgetMs: AUTO_RECHECK_BUDGET_MS }
          : { need: range.max, maxCalls: AUTO_RECHECK_MAX_CALLS, budgetMs: AUTO_RECHECK_BUDGET_MS },
      );
      if (r) {
        opts.onStockRecheck?.({ attempted: r.attempted, fromCache: r.fromCache, nowAvailable: r.nowAvailable, failed: r.failed, stoppedBy: r.stoppedBy, available: r.after.stats.available });
        const { RECHECK_STOP_LABEL } = await import('@/lib/goods-pick/stock-recheck');
        recheckNote = `。販売状況を楽天で再確認: ${r.attempted}件を確認${r.fromCache ? `（ほかに確認済みの結果 ${r.fromCache}件を記録）` : ''}し、購入可能 ${r.nowAvailable}件${r.failed ? `・楽天APIのエラーで確認できず ${r.failed}件` : ''}（${RECHECK_STOP_LABEL[r.stoppedBy]}）`;
        if (r.attempted > 0 || r.fromCache > 0) loaded = (await loadGoodsCandidates(sel.kind, name, mode))!;
        if (!loaded) throw new VideoJobError(`登録されていない人物・グループです: ${name}`, 400);
      }
    }
  }
  // 購入できると確認できた商品だけが候補（loadGoodsCandidates）。手動の選択に購入できない商品があれば、理由を付けて止める（差し替えない）
  let picks: GoodsPickCandidate[];
  if (sel.productIds && sel.productIds.length > 0) {
    const bad = sel.productIds.flatMap((id) => {
      const c = loaded.rankedAll.find((x) => x.id === id);
      const st = c ? loaded.status.get(keyOfCandidate(c))?.status : undefined;
      return c && st && st !== 'available' ? [`「${c.title.slice(0, 40)}」（${PURCHASE_STATUS_LABEL[st]}）`] : [];
    });
    if (bad.length > 0) throw new VideoJobError(`選んだ商品のうち、いま購入できると確認できない商品があります: ${bad.join('・')}。候補を読み込み直して選び直してください。`, 400);
    const m = manualPickGoods(loaded.candidates, sel.productIds, range);
    if (!m.ok) throw new VideoJobError(`選んだ商品を使えません: ${m.reason}（候補を読み込み直してください）`, 400);
    picks = m.picks;
  } else {
    picks = loaded.auto;
  }
  const excludedNote = loaded.excluded.length ? `。購入可能か確認して除外: ${purchaseExcludedSummary(loaded.excluded)}` : '';
  if (picks.length < range.min) {
    throw new VideoJobError(`${name}の推しサーチに掲載中で自動選定できる関連商品が${picks.length}件のため作れません（${range.min}件${range.min === range.max ? '' : '以上'}必要。関係の無い商品・公式性を確認できない商品で埋めません${excludedNote}${recheckNote}）。`, 400);
  }
  const checkedAtOf = (c: GoodsPickCandidate) => loaded.status.get(keyOfCandidate(c))!.checkedAt;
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
        ...(c.creditGroup ? { creditGroup: c.creditGroup } : {}),
        ...(c.feature ? { feature: c.feature } : {}),
        ...(c.work ? { work: c.work } : {}),
        ...(img ? { imageUrl: img, imageRights: LIVE_HISTORY_RAKUTEN_IMAGE_RIGHTS as 'display' | 'edit' } : {}),
        ...(LIVE_HISTORY_SHOW_PRICE && c.price > 0 ? { price: c.price } : {}),
        purchaseCheckedAt: checkedAtOf(c),
      };
    }),
    showProductImages: LIVE_HISTORY_SHOW_PRODUCT_IMAGES,
    showPrice: LIVE_HISTORY_SHOW_PRICE,
    prLabel: LIVE_HISTORY_PR_LABEL,
    layout: GOODS_PICK_LAYOUT,
  };
  // B案は配色だけ別（淡いピンク系）。画像の利用許諾・価格・PR 表記は A案・D案と共通。レイアウトは商品紹介専用の GOODS_PICK_LAYOUT（D案の実画面型とは別）。
  // メンバー個人の商品はメンバー名を付ける（台本の読み上げで使う。Worker は読まない）
  if (discovery) {
    goods.picks = goods.picks.map((p, i) => (picks[i].member ? { ...p, member: picks[i].member! } : p));
    target.goodsDiscovery = { ...goods, theme: 'pink' };
  }
  else if (superSale) {
    // 楽天スーパーSALE だけ: 推しサーチの商品掲載画面の商品画像を表示して撮影する（2026-12-04 ユーザーの判断。楽天・権利者の許諾は未確認のまま運用。
    // ほかのテンプレートは従来どおり画像を隠す）。画像は撮影画面の中だけで使い、画像のダウンロード・加工はしない（imageUrl は入れない）
    target.goodsPick = { ...goods, showProductImages: true, picks: goods.picks.map((p) => ({ ...p, imageRights: SUPERSALE_IMAGE_RIGHTS })) };
  } else target.goodsPick = goods;
  if (campaign) target.superSale = campaign;
  return target;
}
