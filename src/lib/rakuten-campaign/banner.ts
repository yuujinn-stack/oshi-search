// 人物・グループページの楽天キャンペーン案内（RakutenCampaignBanner）の文言・リンク・GA4（純粋関数。DB・React 非依存）。
// GA4 は既存の rakuten_campaign_click（src/lib/live-archive/ga.ts rakutenCampaignClickEvent）と同じイベント・項目名で送り、
// placement で配置を、link_type（affiliate / entry / official）でリンクの種類を、sale_id で特設コーナーの設定と区別する。
import { rakutenCampaignClickEvent, type GaEvent } from '@/lib/live-archive/ga';
import type { PublicCampaign } from './core';

export type CampaignBannerPageType = 'person' | 'group';

export const CAMPAIGN_BANNER_PLACEMENT: Record<CampaignBannerPageType, string> = {
  person: 'person_campaign_banner',
  group: 'group_campaign_banner',
};

export interface CampaignBannerLink {
  href: string;
  linkType: 'affiliate' | 'entry' | 'official';
  /** 特設コーナーの設定 id（アフィリエイトリンクを使うときだけ） */
  saleId: string | null;
  label: string;
  rel: string;
}

/** ボタンのリンク：特設コーナーのアフィリエイトリンクがあればそれ、無ければ管理画面のエントリー／公式URL */
export function campaignBannerLink(c: Pick<PublicCampaign, 'name' | 'url' | 'isEntry'>, affiliate: { url: string; saleId: string } | null): CampaignBannerLink {
  if (affiliate) {
    return { href: affiliate.url, linkType: 'affiliate', saleId: affiliate.saleId, label: `${c.name}会場・エントリー`, rel: 'noopener noreferrer sponsored' };
  }
  return c.isEntry
    ? { href: c.url, linkType: 'entry', saleId: null, label: `${c.name}のエントリーページ`, rel: 'noopener noreferrer' }
    : { href: c.url, linkType: 'official', saleId: null, label: `${c.name}会場・エントリー`, rel: 'noopener noreferrer' };
}

export function campaignBannerClickEvent(
  c: Pick<PublicCampaign, 'id' | 'isEntry' | 'eventType'>,
  link: Pick<CampaignBannerLink, 'linkType' | 'saleId'>,
  pageType: CampaignBannerPageType,
  pageId: string,
): GaEvent {
  const [name, params] = rakutenCampaignClickEvent(c, 'active', CAMPAIGN_BANNER_PLACEMENT[pageType], pageType === 'group' ? pageId : undefined);
  return [name, {
    ...params,
    link_type: link.linkType,
    ...(pageType === 'person' ? { person_name: pageId.slice(0, 100) } : {}),
    ...(link.saleId ? { sale_id: link.saleId } : {}),
  }];
}
