// 動画「推しグッズ5選」（A案・site_goods_pick）の商品選定（純粋関数。DB・API 非依存）。
//
// 推しサーチに保存済みの関連商品（verdict=related の新品）から、人物ページ・推し活お買い物診断と同じ公開条件・分類・重複除去・並び順で選ぶ。
//   - 除外 … お買い物診断の personItemExcludeReason（中古・まとめ買い・「その他」・公式を名乗る商品名・手作り/名入れ品・価格なし・楽天以外のリンク）
//            ＋ 判定が不確かな商品ID（旧IDの重複）・価格の確認待ち・販売終了の確認済み
//   - 分類 … classifyProductForDisplay（取得元API＋商品名の明示的な語）。商品名から種類を推測しない:
//            ライブDVD・Blu-ray は過去のライブ映像特集の掲載リスト（公式で確認済みの楽天ブックスの商品番号）にあるものだけ。
//            それ以外の映像は「映像作品（DVD・Blu-ray）」（映画・ドラマかは確認できないため分けない）。本・雑誌は「書籍・雑誌」
//   - 並び順 … calcDisplayTier（本人名入り → 期別 → グループ）→ calcDisplayScore。グループが対象のときはグループの作品を先に
//   - 重複 … dedupeProducts（同じ商品名）＋ 同じ公演のライブ映像の別の盤は1つにまとめる
// 種類が偏らないよう、まず種類ごとの先頭を1件ずつ、そのあと並び順のまま（同じ種類は最大2件）。最大5件。足りなくても関係の無い商品で埋めない。
// 既存のお買い物診断（最大4件）の選定処理は変えない（このファイルは別の関数）。
import type { ProductCategory, RakutenItem } from '@/types/rakuten';
import { classifyProductForDisplay, dedupeProducts, type DisplaySectionLabel } from '@/lib/product-curation';
import { calcDisplayScore, calcDisplayTier, type PersonDisplayContext } from '@/lib/product-display-score';
import { ambiguousProductIds, personItemExcludeReason } from '@/lib/oshi-shopping/core';
import { booksProductNumberOf } from '@/lib/live-archive/core';
import { LIVE_PERFORMANCES, type LiveEdition, type LiveFormat } from '@/lib/live-archive/catalog';

import { GOODS_PICK_MAX, GOODS_PICK_MIN, type GoodsCategory } from './labels';
export { GOODS_PICK_MAX, GOODS_PICK_MIN, GOODS_CATEGORY_KANA, type GoodsCategory } from './labels';
const GOODS_PICK_MAX_PER_CATEGORY = 2;
/** 管理画面で選べる候補の数（自動選定の外も含めて、手動で差し替えられるように） */
export const GOODS_PICK_CANDIDATES_MAX = 15;

/** 種類の並び（1巡目に種類ごとの先頭を取る順） */
const CATEGORY_ORDER: GoodsCategory[] = ['写真集', 'CD・アルバム', 'ライブDVD・Blu-ray', '関連グッズ', '映像作品（DVD・Blu-ray）', '書籍・雑誌'];

const NEW_PRODUCT_CATS: ProductCategory[] = ['写真集', '本・雑誌', 'Blu-ray・DVD', 'グッズ', 'CD'];

export type GoodsRelation = '本人名入り' | '期別の作品' | 'グループの作品';

/** ライブ映像特集の掲載リスト: 楽天ブックスの商品番号 → 公演・盤（公式で確認済み） */
const LIVE_BY_NUMBER: Map<string, { performanceId: string; title: string; releaseDate: string; format: LiveFormat; edition: LiveEdition; spec?: string }> = new Map(
  LIVE_PERFORMANCES.flatMap((p) => p.variants.map((v) => [v.productNumber, { performanceId: p.id, title: p.title, releaseDate: p.releaseDate, format: v.format, edition: v.edition, ...(v.spec ? { spec: v.spec } : {}) }] as const)),
);

/** 動画に出す商品（Worker への入力にも使う形）。取得できない情報は持たない（推測で補わない） */
export interface GoodsPickCandidate {
  id: string;
  title: string;
  category: GoodsCategory;
  /** 商品ページ（楽天。アフィリエイトURLがあればそれ） */
  url: string;
  /** 商品データの画像（楽天）。動画に使うかは利用許諾で決める */
  imageUrl: string | null;
  /** 発売日 YYYY-MM-DD（ライブ映像特集の掲載リストで確認できた場合だけ） */
  releaseDate: string | null;
  /** 販売形態（ライブ映像特集の掲載リストの盤。確認できた場合だけ。例「Blu-ray 通常盤」） */
  edition: string | null;
  /** 関連の種類（人物ページと同じ並び順の判定で分かる場合だけ） */
  relation: GoodsRelation | null;
  /** 保存中の価格（価格を出す設定のときだけ使う） */
  price: number;
}

export interface GoodsSelectInput {
  storedData: Partial<Record<ProductCategory, { products: RakutenItem[] }>>;
  verdicts: Record<string, { verdict: string } | undefined>;
  ctx: PersonDisplayContext;
  priceReviewIds?: ReadonlySet<string>;
  unavailableIds?: ReadonlySet<string>;
}

function relationOf(tier: number): GoodsRelation | null {
  if (tier === 0) return '本人名入り';
  if (tier === 1) return '期別の作品';
  if (tier === 2) return 'グループの作品';
  return null;
}

function categoryOf(section: DisplaySectionLabel, sourceCat: ProductCategory, live: boolean): GoodsCategory | null {
  if (live) return 'ライブDVD・Blu-ray';
  if (section === 'CD') return 'CD・アルバム';
  if (section === 'Blu-ray・DVD') return '映像作品（DVD・Blu-ray）';
  if (section === 'グッズ') return '関連グッズ';
  if (section === '写真集・書籍') return sourceCat === '写真集' ? '写真集' : '書籍・雑誌';
  return null;
}

type Ranked = GoodsPickCandidate & { tier: number; score: number; liveKey: string | null };

/** 1人分の候補（公開条件・除外・分類・並び順の値つき） */
export function goodsCandidatesOf(input: GoodsSelectInput): Ranked[] {
  const { storedData, verdicts, ctx } = input;
  const ambiguous = ambiguousProductIds(storedData);
  const sourceCatOf = new Map<RakutenItem, ProductCategory>();
  const raw: RakutenItem[] = [];
  for (const cat of NEW_PRODUCT_CATS) {
    for (const p of storedData[cat]?.products ?? []) {
      if (verdicts[p.id]?.verdict !== 'related') continue;
      if (ambiguous.has(p.id) || input.priceReviewIds?.has(p.id) || input.unavailableIds?.has(p.id)) continue;
      sourceCatOf.set(p, cat);
      raw.push(p);
    }
  }
  const out: Ranked[] = [];
  for (const p of dedupeProducts(raw)) {
    const sourceCat = sourceCatOf.get(p) ?? p.category;
    const { section } = classifyProductForDisplay(p.title, sourceCat, p.itemUrl);
    if (personItemExcludeReason(p, section)) continue;
    const num = section === 'Blu-ray・DVD' ? booksProductNumberOf(p) : null;
    const live = num ? LIVE_BY_NUMBER.get(num) ?? null : null;
    const category = categoryOf(section, sourceCat, !!live);
    if (!category) continue;
    const tier = calcDisplayTier(p, ctx);
    out.push({
      id: p.id,
      title: live ? live.title : p.title,
      category,
      url: p.affiliateUrl || p.itemUrl,
      imageUrl: p.imageUrl || null,
      releaseDate: live ? live.releaseDate : null,
      edition: live ? `${live.format} ${live.edition}${live.spec ? `（${live.spec}）` : ''}` : null,
      relation: relationOf(tier),
      price: Number(p.price) || 0,
      tier,
      score: calcDisplayScore(p, ctx),
      liveKey: live ? live.performanceId : null,
    });
  }
  return out;
}

/**
 * 候補を並べる（重複をまとめた順）。groupTarget のときはグループの作品 → 本人名入り → 期別の順。
 * 同じ公演のライブ映像の別の盤は先頭の1つだけ。同じ商品ID・同じ商品ページは1つだけ
 */
export function rankGoodsCandidates(list: readonly Ranked[], groupTarget: boolean): GoodsPickCandidate[] {
  const rank = (t: number) => (groupTarget ? (t === 2 ? 0 : t === 0 ? 1 : t === 1 ? 2 : 3) : t);
  const sorted = [...list].sort((a, b) => rank(a.tier) - rank(b.tier) || b.score - a.score || a.id.localeCompare(b.id));
  const seenId = new Set<string>();
  const seenUrl = new Set<string>();
  const seenLive = new Set<string>();
  const out: GoodsPickCandidate[] = [];
  for (const c of sorted) {
    if (seenId.has(c.id) || (c.url && seenUrl.has(c.url)) || (c.liveKey && seenLive.has(c.liveKey))) continue;
    seenId.add(c.id);
    if (c.url) seenUrl.add(c.url);
    if (c.liveKey) seenLive.add(c.liveKey);
    const { tier: _t, score: _s, liveKey: _l, ...rest } = c;
    void _t; void _s; void _l;
    out.push(rest);
  }
  return out;
}

/** 自動選定: 種類ごとの先頭を1件ずつ → 残りを並び順のまま（同じ種類は最大2件）。最大 max 件。足りなければ足りないまま */
export function autoPickGoods(ranked: readonly GoodsPickCandidate[], max = GOODS_PICK_MAX): GoodsPickCandidate[] {
  const out: GoodsPickCandidate[] = [];
  const per = new Map<GoodsCategory, number>();
  const take = (c: GoodsPickCandidate) => {
    out.push(c);
    per.set(c.category, (per.get(c.category) ?? 0) + 1);
  };
  for (const cat of CATEGORY_ORDER) {
    if (out.length >= max) break;
    const c = ranked.find((x) => x.category === cat);
    if (c) take(c);
  }
  for (const c of ranked) {
    if (out.length >= max) break;
    if (out.includes(c) || (per.get(c.category) ?? 0) >= GOODS_PICK_MAX_PER_CATEGORY) continue;
    take(c);
  }
  // 並び順は候補の並び（関連の強い順）に戻す
  return ranked.filter((c) => out.includes(c));
}

/**
 * 手動選択: 候補の ID を選んだ順で。候補に無い ID・重複・数の範囲外は理由を返す（推測で補わない）
 */
export function manualPickGoods(ranked: readonly GoodsPickCandidate[], ids: readonly string[]): { ok: true; picks: GoodsPickCandidate[] } | { ok: false; reason: string } {
  if (new Set(ids).size !== ids.length) return { ok: false, reason: '同じ商品が重複しています' };
  if (ids.length < GOODS_PICK_MIN || ids.length > GOODS_PICK_MAX) return { ok: false, reason: `商品は${GOODS_PICK_MIN}〜${GOODS_PICK_MAX}件選んでください` };
  const byId = new Map(ranked.map((c) => [c.id, c]));
  const picks: GoodsPickCandidate[] = [];
  for (const id of ids) {
    const c = byId.get(id);
    if (!c) return { ok: false, reason: `候補に無い商品です（掲載の条件を満たさない・データが更新された可能性）: ${id}` };
    picks.push(c);
  }
  return { ok: true, picks };
}
