// 推しグッズ5選・推しグッズ発見3選・楽天スーパーSALE: 自動選定の件数がテンプレートの上限に満たないときの理由（管理画面の表示用。純粋関数）。
//
// 選定そのもの（autoPickGoods・autoPickDiscovery）・販売状況の判定は変えない。選定の結果と候補・販売状況から、
// 「なぜ上限まで選べなかったか」を既存の条件の言葉で説明するだけ（推測の理由は書かない）。
// 例（2026-12-24 なにわ男子 推しグッズ4選）: 購入確認済みで自動選定の対象は CD・アルバム 7件と映像作品 2件 → 同じ種類は2件まで → 4件。
//   書籍・雑誌 11件は販売状況が未確認・確認が古いため対象外。

import { isAutoPickable, type GoodsPickCandidate } from './core';
import { PURCHASE_STATUS_LABEL, type PurchaseStatus } from './purchase';

export type GoodsShortfallRules = {
  /** 同じ種類の上限 */
  perCategory: number;
  /** メンバー個人の商品の合計の上限 */
  memberItems: number;
  /** メンバー個人の商品は1人1件か */
  onePerMember: boolean;
};

export type GoodsShortfall = {
  picked: number;
  max: number;
  /** 理由（管理画面にそのまま並べる文。該当するものだけ） */
  reasons: string[];
};

const STATUS_ORDER: Array<Exclude<PurchaseStatus, 'available'>> = ['sold_out', 'backorder', 'preorder', 'not_found', 'mismatched', 'stale', 'unconfirmed'];

const countBy = <T,>(items: readonly T[], key: (x: T) => string) => {
  const m = new Map<string, number>();
  for (const x of items) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
  return m;
};

/** 自動選定の対象外の理由（isAutoPickable の条件の言葉） */
function notAutoReason(c: GoodsPickCandidate): string {
  if (c.trust !== 'verified') return '正規流通を確認できない';
  if (c.official === 'unknown') return '公式性を確認できない';
  return '関連が弱い';
}

/**
 * 自動選定が上限に満たない理由。上限まで選べていれば null。
 * @param rankedAll 掲載中の関連商品すべて（関連の強い順）
 * @param statusOf 商品の販売状況（保存済みの判定。ここでは読むだけ）
 * @param auto 自動選定の結果
 */
export function goodsPickShortfall(
  rankedAll: readonly GoodsPickCandidate[],
  statusOf: (c: GoodsPickCandidate) => PurchaseStatus,
  auto: readonly GoodsPickCandidate[],
  max: number,
  rules: GoodsShortfallRules,
): GoodsShortfall | null {
  if (auto.length >= max) return null;
  const reasons: string[] = [];
  const available = rankedAll.filter((c) => statusOf(c) === 'available');
  const availAuto = available.filter(isAutoPickable);
  const pickedIds = new Set(auto.map((c) => c.id));
  const notPicked = availAuto.filter((c) => !pickedIds.has(c.id));

  // 1. 購入できると確認済みで、自動選定の対象になる商品の数
  const byCat = [...countBy(availAuto, (c) => c.category)].map(([cat, n]) => `${cat} ${n}件`).join('・');
  reasons.push(
    availAuto.length === 0
      ? '購入できると確認済みで、自動選定の対象になる商品がありません。'
      : `購入できると確認済みで、自動選定の対象になる商品は${availAuto.length}件です（${byCat}）。`,
  );

  // 2. 種類ごとの上限・メンバー個人の商品の上限で選ばなかった商品
  const perPicked = countBy(auto, (c) => c.category);
  const capped = [...countBy(notPicked, (c) => c.category)].filter(([cat]) => (perPicked.get(cat) ?? 0) >= rules.perCategory);
  for (const [cat, n] of capped) reasons.push(`「${cat}」は同じ種類から${rules.perCategory}件までのため、残りの${n}件は選んでいません。`);
  const cappedCats = new Set(capped.map(([cat]) => cat));
  const memberLeft = notPicked.filter((c) => c.strength === 'member' && !cappedCats.has(c.category));
  if (memberLeft.length > 0) {
    reasons.push(`メンバー個人の商品は合計${rules.memberItems}件まで${rules.onePerMember ? '（1人1件）' : ''}のため、${memberLeft.length}件は選んでいません。`);
  }

  // 3. 販売状況で除外した商品（自動選定の対象になる商品だけを数える）
  const blocked = rankedAll.filter((c) => isAutoPickable(c) && statusOf(c) !== 'available');
  if (blocked.length > 0) {
    const counts = countBy(blocked, (c) => statusOf(c));
    const detail = STATUS_ORDER.filter((s) => counts.get(s)).map((s) => `${PURCHASE_STATUS_LABEL[s]} ${counts.get(s)}件`).join('・');
    const cats = [...countBy(blocked, (c) => c.category)].map(([cat, n]) => `${cat} ${n}件`).join('・');
    reasons.push(`購入できると確認できないため選べない商品が${blocked.length}件あります（${detail}。種類: ${cats}）。`);
  }

  // 4. 購入できるが、自動選定の対象外の商品（正規流通・公式性・関連の強さの条件）
  const notAuto = available.filter((c) => !isAutoPickable(c));
  if (notAuto.length > 0) {
    const why = [...countBy(notAuto, notAutoReason)].map(([r, n]) => `${r} ${n}件`).join('・');
    const cats = [...countBy(notAuto, (c) => c.category)].map(([cat, n]) => `${cat} ${n}件`).join('・');
    reasons.push(`購入できる商品のうち${notAuto.length}件は自動選定の対象外です（${why}。種類: ${cats}）。`);
  }
  return { picked: auto.length, max, reasons };
}
