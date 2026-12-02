// 動画「推しグッズ発見3選」（B案・site_goods_discovery）の商品選定（純粋関数。DB・API 非依存）。
//
// 商品の取得・公開条件・同じ作品のまとめ・信頼性（楽天ブックス）・公式性・関連の強さは A案（core.ts の rankGoodsCandidates）をそのまま使い、
// 選ぶ基準だけを分ける:
//   - A案 … 定番（ライブ映像・CD を先に）・関連の強さと人気（表示スコア）の順
//   - B案 … 見落としていた商品の発見。写真集・書籍/雑誌・出演作品の映像・確認できた特徴のある商品を先に、
//           A案で自動選定される商品はできるだけ避ける（ただし関連の弱い商品・公式性が不明な商品では埋めない）
// 「激レア」「入手困難」など確認できないことは台本にも投稿文にも書かない（この関数は並べ替えるだけ）。
import { goodsNarrationRichness } from './narration';
import { GOODS_DISCOVERY_CATEGORY_PRIORITY, GOODS_DISCOVERY_COUNT, type GoodsCategory } from './labels';
import { autoPickGoods, isAutoPickable, type GoodsPickCandidate } from './core';

const categoryRank = (c: GoodsCategory) => {
  const i = GOODS_DISCOVERY_CATEGORY_PRIORITY.indexOf(c);
  return i < 0 ? GOODS_DISCOVERY_CATEGORY_PRIORITY.length : i;
};

/**
 * B案の並び: 関連の強さ（strong → member）→ A案の自動選定に入っていない → B案の種類の優先順位 → 紹介できる特徴の多さ → 確認できた特徴がある → A案の並び（関連・人気）。
 * 自動選定に使えない商品（正規流通・公式性・関連が確認できない）は後ろ（手動の候補としては残す）
 */
export function rankDiscoveryCandidates(ranked: readonly GoodsPickCandidate[], aAuto: readonly GoodsPickCandidate[] = autoPickGoods(ranked)): GoodsPickCandidate[] {
  const inA = new Set(aAuto.map((c) => c.id));
  const pos = new Map(ranked.map((c, i) => [c.id, i]));
  const strength = (c: GoodsPickCandidate) => (c.strength === 'strong' ? 0 : c.strength === 'member' ? 1 : 2);
  return [...ranked].sort(
    (a, b) =>
      Number(!isAutoPickable(a)) - Number(!isAutoPickable(b)) ||
      strength(a) - strength(b) ||
      Number(inA.has(a.id)) - Number(inA.has(b.id)) ||
      categoryRank(a.category) - categoryRank(b.category) ||
      goodsNarrationRichness(b) - goodsNarrationRichness(a) ||
      Number(!(a.feature || a.edition)) - Number(!(b.feature || b.edition)) ||
      (pos.get(a.id) ?? 0) - (pos.get(b.id) ?? 0),
  );
}

/**
 * B案の自動選定（3件）: B案の並びで、できるだけ違う種類から1件ずつ → 足りなければ同じ種類も（同じ種類は最大2件）。
 * グループが対象のときメンバー個人の商品は1件まで。A案の商品は、ほかに使える商品が無いときだけ使う。
 * 3件に満たなければ足りないまま（候補不足。関連の弱い・公式性が不明な商品で埋めない）
 */
export function autoPickDiscovery(ranked: readonly GoodsPickCandidate[], count = GOODS_DISCOVERY_COUNT): GoodsPickCandidate[] {
  const order = rankDiscoveryCandidates(ranked).filter(isAutoPickable);
  const out: GoodsPickCandidate[] = [];
  const per = new Map<GoodsCategory, number>();
  let members = 0;
  const can = (c: GoodsPickCandidate, maxPer: number) => !out.includes(c) && (per.get(c.category) ?? 0) < maxPer && !(c.strength === 'member' && members >= 1);
  const take = (c: GoodsPickCandidate) => {
    out.push(c);
    per.set(c.category, (per.get(c.category) ?? 0) + 1);
    if (c.strength === 'member') members++;
  };
  for (const maxPer of [1, 2]) {
    for (const c of order) {
      if (out.length >= count) break;
      if (can(c, maxPer)) take(c);
    }
  }
  // 紹介の順は B案の並び（違う種類が続くように）
  return order.filter((c) => out.includes(c));
}
