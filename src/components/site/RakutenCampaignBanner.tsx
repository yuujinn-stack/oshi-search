'use client';

// 人物・グループページの「楽天キャンペーン開催中」案内（1件だけ）。
// - 出すイベントはサーバーで決める（src/lib/rakuten-campaign/core.ts pageCampaignOf：管理画面 /admin/rakuten-events で公開・
//   公式確認済み・開催中の、楽天市場の買いまわり〔スーパーSALE・マラソン・BF〕）
// - リンクは特設コーナー設定の楽天アフィリエイトのページ用リンク（src/lib/sale-corner/config.ts affiliateUrl。公式URLが同じものだけ）、
//   無ければ管理画面のエントリー／公式URL（src/lib/rakuten-campaign/banner.ts）。アフィリエイトのときは PR を表示し rel に sponsored
// - 開いたままでも終了時刻ちょうど（と1分ごと・タブに戻ったとき）に端末の時刻で確認し直し、終了後は何も出さない
// - 商品ごとのポイント倍率・対象かどうか・値下げ・在庫は書かない。楽天の画像・ロゴは使わない
// - クリックは既存の GA4 rakuten_campaign_click（placement=person_campaign_banner / group_campaign_banner）。1クリック1イベント
// - ページのセクション番号CSSに影響しないよう <aside> で描画する
import { useEffect, useState, type MouseEvent } from 'react';
import { sendGaEvent } from '@/lib/ga-event';
import { campaignBannerClickEvent, campaignBannerLink, type CampaignBannerPageType } from '@/lib/rakuten-campaign/banner';
import { campaignEndLabel, shortConditions, statusAt, type PublicCampaign } from '@/lib/rakuten-campaign/core';

/** setTimeout の上限（約24.8日）を超えないようにする */
const MAX_TIMEOUT_MS = 2_000_000_000;
const RAKUTEN_RED = '#BF0000';

export default function RakutenCampaignBanner({ campaign, affiliate, pageType, pageId, className, style }: {
  campaign: PublicCampaign;
  affiliate: { url: string; saleId: string } | null;
  pageType: CampaignBannerPageType;
  /** GA4 用（人物名・グループの slug） */
  pageId: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (timer) clearTimeout(timer);
      if (campaign.endsAt > t) timer = setTimeout(tick, Math.min(campaign.endsAt - t + 50, MAX_TIMEOUT_MS));
    };
    tick();
    const interval = setInterval(tick, 60_000);
    const onVisible = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      if (timer) clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [campaign.endsAt]);

  // 表示前（サーバーの描画とそろえる間）はサーバーの判定のまま、表示後は端末の時刻で判定し直す
  if (now !== null && statusAt(campaign, now) !== 'active') return null;

  const link = campaignBannerLink(campaign, affiliate);
  const cond = shortConditions(campaign);
  const track = () => sendGaEvent(...campaignBannerClickEvent(campaign, link, pageType, pageId));

  return (
    <aside
      aria-label="楽天のキャンペーン情報"
      data-rakuten-event-id={campaign.id}
      className={className}
      style={{
        background: 'var(--ds-surface)', border: '1px solid var(--ds-border)', borderLeft: `4px solid ${RAKUTEN_RED}`,
        borderRadius: 'var(--ds-radius)', padding: '12px 14px', ...style,
      }}
    >
      <div className="flex flex-wrap items-center" style={{ gap: 6 }}>
        {link.linkType === 'affiliate' && (
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ border: '1px solid var(--ds-muted)', color: 'var(--ds-muted)' }}>PR</span>
        )}
        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ background: RAKUTEN_RED, color: '#FFFFFF' }}>開催中</span>
        <span className="text-[11px]" style={{ color: 'var(--ds-muted)' }}>{campaignEndLabel(campaign)}（日本時間）</span>
      </div>
      <p className="mt-1.5 text-[15px] font-bold leading-snug break-words" style={{ color: 'var(--ds-text)' }}>{campaign.name}</p>
      {cond && <p className="mt-0.5 text-[11px] break-words" style={{ color: 'var(--ds-muted)' }}>参加条件：{cond}</p>}
      <a
        href={link.href}
        target="_blank"
        rel={link.rel}
        onClick={track}
        onAuxClick={(e: MouseEvent) => { if (e.button === 1) track(); }}
        className="mt-2.5 flex items-center justify-between gap-3 px-3 hover:opacity-90 transition-opacity"
        style={{ minHeight: 44, background: RAKUTEN_RED, color: '#FFFFFF', borderRadius: 'var(--ds-radius)', textDecoration: 'none' }}
      >
        <span className="text-[13px] font-bold break-words">{link.label}</span>
        <span aria-hidden="true" className="shrink-0 text-[13px] font-bold">↗</span>
      </a>
      <p className="mt-1.5 text-[10px] leading-relaxed" style={{ color: 'var(--ds-muted)' }}>
        楽天のページが新しいタブで開きます。参加条件・ポイントの詳細は楽天の公式ページでご確認ください。このページの商品がキャンペーンの対象かどうか、ポイント倍率・価格・在庫は確認していません。
      </p>
    </aside>
  );
}
