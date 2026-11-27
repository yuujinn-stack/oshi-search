import 'server-only';
import { apiCheckKey, checkRakutenItems } from '@/lib/rakuten-event/item-check';
import { NO_KEY_PREFIX, PURCHASE_STATUS_LABEL, purchaseStatusOf, type PurchaseCheck } from '@/lib/goods-pick/purchase';
import { LIVE_HISTORY_TEMPLATE_ID, type SiteTarget } from '@/lib/video-site-reel';
import { VideoJobError } from './job-store';

// 動画で紹介する商品が「いま購入できるか」を楽天の公式APIで確認する（サーバー専用）。
// - 選んだ商品だけ（1回の確認は呼び出し側の上限まで。楽天APIの共通の使用権を通し、1秒1回を守る＝既存の checkRakutenItems のまま）
// - 楽天のキャッシュ（Redis）には書かない・商品データにも保存しない（cache: null）
// - 同じ管理操作の流れ（候補の読み込み → 台本の生成 → ジョブ作成）で同じ商品を何度も問い合わせないよう、
//   このサーバーの処理の中だけで10分間、確認できた結果（購入できる・できない・該当なし）を使い回す（外部には保存しない）。
//   音声付きの生成前の最終確認（fresh）は使い回さず必ず問い合わせる
// - 楽天ブックスの商品は商品番号の完全一致で確認（一致しなければ not_found＝リンク切れ・商品情報の不一致）

export type PurchaseTarget = { key: string; title: string; url: string };

const MEMO_TTL_MS = 10 * 60 * 1000;
/** 楽天APIの呼び出しそのものが止まった結果（商品ごとの結果ではない） */
const API_STOP_CODES = new Set(['busy', 'cooldown', 'rate_limited', 'unavailable', 'config_missing', 'skipped']);
const API_STOP_LABEL: Record<string, string> = {
  busy: '混雑中',
  cooldown: '利用制限の待ち時間中',
  rate_limited: '利用制限中（429）',
  unavailable: '呼び出し制御を使えない状態',
  config_missing: '設定されていない環境',
  skipped: '途中で止まった状態',
};
const MEMO_MAX = 500;
const memo = new Map<string, { check: PurchaseCheck; at: number }>();

/** テスト用: 使い回しの記録を消す */
export function clearPurchaseMemo(): void {
  memo.clear();
}

/** 商品URL（アフィリエイトURL可）から確認のキーを作る。分からなければ確認しないキー（unconfirmed になる） */
export function purchaseKeyOf(url: string, id: string): string {
  return apiCheckKey({ itemUrl: url, affiliateUrl: url }) ?? `${NO_KEY_PREFIX}${id}`;
}

/** targets のキーごとの結果。確認しなかった・できなかったものは unconfirmed。fresh=true は使い回さない */
export async function checkPurchasable(targets: readonly PurchaseTarget[], opts: { fresh?: boolean; now?: () => number } = {}): Promise<Map<string, PurchaseCheck>> {
  const now = opts.now ?? Date.now;
  const out = new Map<string, PurchaseCheck>();
  const t0 = now();
  if (!opts.fresh) {
    for (const t of targets) {
      const m = memo.get(t.key);
      if (m && t0 - m.at <= MEMO_TTL_MS) out.set(t.key, m.check);
    }
  }
  const list = targets.filter((t, i) => !out.has(t.key) && !t.key.startsWith(NO_KEY_PREFIX) && targets.findIndex((x) => x.key === t.key) === i);
  const results = list.length ? await checkRakutenItems(list.map((t) => ({ key: t.key, title: t.title, itemUrl: t.url, affiliateUrl: t.url })), { cache: null }) : [];
  // 楽天APIが混雑・利用制限・停止中・設定なし: 商品を「確認できない」で除いて選び直し続けない（関係の無い除外・選び直しを増やさない）。理由を付けて止める
  const stop = results.find((r) => API_STOP_CODES.has(r.code));
  if (stop) {
    throw new VideoJobError(`楽天APIが${API_STOP_LABEL[stop.code] ?? '使えない状態'}のため、商品をいま購入できるか確認できませんでした。時間をおいてやり直してください（確認できない商品を紹介する動画は作りません）。`, 503);
  }
  const at = new Date(now()).toISOString();
  list.forEach((t, i) => {
    const check: PurchaseCheck = { status: purchaseStatusOf(results[i]), checkedAt: at };
    out.set(t.key, check);
    // 確認できなかった結果（混雑・制限・エラー）は使い回さない
    if (check.status !== 'unconfirmed') {
      if (memo.size >= MEMO_MAX) memo.delete(memo.keys().next().value!);
      memo.set(t.key, { check, at: now() });
    }
  });
  for (const t of targets) if (!out.has(t.key)) out.set(t.key, { status: 'unconfirmed', checkedAt: at });
  return out;
}

/**
 * 音声付きの生成前の最終確認（ライブDVD・Blu-ray紹介・推しグッズ5選・発見3選）。確定した商品だけを必ず問い合わせ直し（使い回さない）、
 * 1つでも購入できなければ理由を付けて止める（別の商品に差し替えない）。購入できれば確認日時（purchaseRecheckedAt）を付けた対象を返す
 */
export async function recheckSiteTargetPurchase(templateId: string, target: SiteTarget): Promise<SiteTarget> {
  const live = templateId === LIVE_HISTORY_TEMPLATE_ID;
  const goods = target.goodsDiscovery ?? target.goodsPick;
  type Row = { label: string; key: string; title: string; url: string };
  const rows: Row[] = live
    ? (target.liveHistory?.picks ?? []).flatMap((p) =>
        p.items.map((i) => {
          const n = i.productNumber ?? '';
          return { label: `${p.title}（${i.format} ${i.edition}）`, key: n ? `book:${n}` : `${NO_KEY_PREFIX}${p.id}`, title: p.title, url: n ? `https://books.rakuten.co.jp/rb/${n}/` : '' };
        }),
      )
    : (goods?.picks ?? []).map((p) => ({ label: p.title, key: purchaseKeyOf(p.url, p.id), title: p.title, url: p.url }));
  if (rows.length === 0) throw new VideoJobError('紹介する商品の情報がありません（台本を生成し直してください）。', 400);
  const res = await checkPurchasable(rows, { fresh: true });
  const bad = rows.filter((r) => res.get(r.key)?.status !== 'available');
  if (bad.length > 0) {
    const why = bad.map((r) => {
      const st = res.get(r.key)?.status ?? 'unconfirmed';
      return `「${r.label.slice(0, 50)}」（${st === 'available' ? '' : PURCHASE_STATUS_LABEL[st]}）`;
    });
    throw new VideoJobError(
      `音声付きの動画を作る前の最終確認で、いま購入できると確認できない商品がありました: ${why.join('・')}。別の商品には差し替えずに止めました。台本を生成し直して、新しい台本で音声を作り直してください。`,
      400,
    );
  }
  const at = [...res.values()].map((r) => r.checkedAt).sort().at(-1)!;
  if (live && target.liveHistory) return { ...target, liveHistory: { ...target.liveHistory, picks: target.liveHistory.picks.map((p) => ({ ...p, purchaseRecheckedAt: at })) } };
  if (target.goodsDiscovery) return { ...target, goodsDiscovery: { ...target.goodsDiscovery, picks: target.goodsDiscovery.picks.map((p) => ({ ...p, purchaseRecheckedAt: at })) } };
  if (target.goodsPick) return { ...target, goodsPick: { ...target.goodsPick, picks: target.goodsPick.picks.map((p) => ({ ...p, purchaseRecheckedAt: at })) } };
  return target;
}
