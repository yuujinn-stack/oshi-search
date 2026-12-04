// 期間限定 楽天セール特設コーナーからの流入の目印（クライアント専用・sessionStorage）。
//
// 特設コーナーの導線（グループページ・ライブ映像・お買い物診断）をクリックしたら、そのタブのセッションに
// { sale_id, until=セール終了日時 } を残す。その後の楽天商品リンクのクリック（既存の GA4 affiliate_click）に
// sale_id を付けて送り、キャンペーン別に「コーナー経由の商品クリック」を集計できるようにする。
// - 新しいイベントは送らない（affiliate_click のパラメータが1つ増えるだけ。1クリック1イベントのまま）
// - セール終了後・別タブ・ブラウザを閉じた後は付かない。保存できない環境（プライベートモード等）では何もしない
// - 個人を特定する情報は保存しない

const KEY = 'oshi_sale_corner_attr';

/** 保存する値の検証（sale_id は設定の id と同じ英数字・ハイフン） */
export function parseSaleAttribution(raw: string | null, nowMs: number): string | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { id?: unknown; until?: unknown };
    if (typeof v.id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(v.id)) return null;
    if (typeof v.until !== 'number' || !Number.isFinite(v.until) || nowMs >= v.until) return null;
    return v.id;
  } catch {
    return null;
  }
}

export function rememberSaleCornerClick(saleId: string, untilMs: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ id: saleId, until: untilMs }));
  } catch {
    // 保存できなくても画面操作は妨げない
  }
}

/** 現在のセッションがセール特設コーナー経由なら sale_id。無ければ undefined */
export function currentSaleAttribution(nowMs: number = Date.now()): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    return parseSaleAttribution(window.sessionStorage.getItem(KEY), nowMs) ?? undefined;
  } catch {
    return undefined;
  }
}
