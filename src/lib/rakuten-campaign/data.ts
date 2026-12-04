import 'server-only';
// 公開ページ用の楽天イベント（管理画面 /admin/rakuten-events で公開・公式確認済み・未終了のもの）を読む（サーバー専用）。
// 人物・グループページの案内とライブ映像特集の枠で1回の読み込みを共有する。読めないときは空（案内を出さないだけ）。
import { listPublishedOpenEvents, neonEventDb } from '@/lib/rakuten-event/store';
import { publicCampaigns, type PublicCampaign } from './core';

export async function loadPublicCampaigns(nowMs: number): Promise<PublicCampaign[]> {
  try {
    return publicCampaigns(await listPublishedOpenEvents(neonEventDb()), nowMs);
  } catch (err) {
    const e = err as { name?: string; code?: string } | null;
    console.error('[rakuten-campaign] campaigns unavailable:', e?.name ?? 'Error', e?.code ?? '');
    return [];
  }
}
