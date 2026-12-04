import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { pageCampaignOf, publicCampaigns, withoutCampaign, type CampaignSource, type PublicCampaign } from '@/lib/rakuten-campaign/core';
import { campaignBannerClickEvent, campaignBannerLink } from '@/lib/rakuten-campaign/banner';
import { saleAffiliateFor } from '@/lib/sale-corner/core';
import { SALE_CORNERS, type SaleCornerConfig } from '@/lib/sale-corner/config';
import RakutenCampaignBanner from '@/components/site/RakutenCampaignBanner';

const jst = (s: string) => Date.parse(`${s}+09:00`);
const NOW = jst('2026-12-05T12:00:00');
const OFFICIAL = 'https://event.rakuten.co.jp/campaign/supersale/';
const ENTRY = 'https://oubo.rakuten.co.jp/apply/ic/supersale/20261204tlgym/pointup';

const src = (over: Partial<CampaignSource> = {}): CampaignSource => ({
  id: 21, name: '楽天スーパーSALE', eventType: 'super_sale',
  startsAt: jst('2026-12-04T20:00:00'), endsAt: jst('2026-12-11T01:59:59'),
  officialUrl: OFFICIAL, entryUrl: ENTRY, lastCheckedAt: jst('2026-12-04T22:00:00'), visibility: 'published',
  entryRequired: 'required', conditions: '1ショップ1,000円（税込）以上', ...over,
});
const ss = publicCampaigns([src()], NOW)[0];

const PAGE_AFF = `https://hb.afl.rakuten.co.jp/hgc/test.id/?pc=${encodeURIComponent(OFFICIAL)}`;
const ssConfig = SALE_CORNERS.find((c) => c.id === 'rakuten-supersale-2026-12')!;
const withAff: SaleCornerConfig[] = [{ ...ssConfig, affiliateUrl: PAGE_AFF }];

describe('人物・グループページに出すキャンペーン', () => {
  it('公式URLを持つ（アフィリエイト設定との照合用）', () => {
    expect(ss.officialUrl).toBe(OFFICIAL);
    expect(ss.url).toBe(ENTRY);
  });
  it('楽天市場の買いまわり（SS・マラソン・BF）の開催中だけ・1件', () => {
    expect(pageCampaignOf([ss], NOW)?.id).toBe(21);
    const list = publicCampaigns([
      src(),
      src({ id: 22, eventType: 'books_media', name: 'ブックス', officialUrl: 'https://books.rakuten.co.jp/event/dvd/', entryUrl: null }),
      src({ id: 23, eventType: 'five_zero', officialUrl: 'https://event.rakuten.co.jp/campaign/card/pointday/', entryUrl: null }),
    ], NOW);
    expect(pageCampaignOf(list.filter((c) => c.id !== 21), NOW)).toBeNull();
    expect(pageCampaignOf(list, NOW)?.id).toBe(21);
  });
  it('開始前・終了後・非公開・公式確認なしは出さない', () => {
    expect(pageCampaignOf([ss], jst('2026-12-04T19:59:59'))).toBeNull();
    expect(pageCampaignOf([ss], jst('2026-12-11T01:59:59'))).toBeNull();
    expect(publicCampaigns([src({ visibility: 'hidden' })], NOW)).toEqual([]);
    expect(publicCampaigns([src({ lastCheckedAt: null })], NOW)).toEqual([]);
  });
  it('ページの案内に出したイベントはライブ映像特集の枠から外す', () => {
    const other = { ...ss, id: 99, url: 'https://books.rakuten.co.jp/event/dvd/' } as PublicCampaign;
    expect(withoutCampaign([ss, other], ss).map((c) => c.id)).toEqual([99]);
    expect(withoutCampaign([{ ...ss, id: 5 }], ss)).toEqual([]); // 同じリンク先も外す
    expect(withoutCampaign([ss], null)).toEqual([ss]);
  });
});

describe('アフィリエイトリンクの照合（特設コーナー設定の affiliateUrl）', () => {
  it('実際の設定: スーパーSALE は発行済みのリンクを使う', () => {
    expect(saleAffiliateFor(OFFICIAL, SALE_CORNERS, NOW)).toEqual({ url: ssConfig.affiliateUrl, saleId: 'rakuten-supersale-2026-12' });
    expect(saleAffiliateFor(OFFICIAL, SALE_CORNERS, jst('2026-12-11T02:00:00'))).toBeNull();
  });
  it('公式URLが同じ・期間内・有効なリンクだけ', () => {
    expect(saleAffiliateFor(OFFICIAL, withAff, NOW)).toEqual({ url: PAGE_AFF, saleId: 'rakuten-supersale-2026-12' });
    expect(saleAffiliateFor('https://event.rakuten.co.jp/campaign/supersale', withAff, NOW)?.url).toBe(PAGE_AFF); // 末尾の / の違い
    expect(saleAffiliateFor('https://event.rakuten.co.jp/campaign/point-up/marathon/', withAff, NOW)).toBeNull();
    expect(saleAffiliateFor(OFFICIAL, withAff, jst('2026-12-11T02:00:00'))).toBeNull();
    expect(saleAffiliateFor(OFFICIAL, [{ ...ssConfig, affiliateUrl: 'https://example.com/' }], NOW)).toBeNull();
    expect(saleAffiliateFor(OFFICIAL, [{ ...ssConfig, affiliateUrl: undefined }], NOW)).toBeNull();
  });
});

describe('ボタンのリンクと GA4', () => {
  it('アフィリエイト → sponsored・sale_id', () => {
    const link = campaignBannerLink(ss, { url: PAGE_AFF, saleId: 'rakuten-supersale-2026-12' });
    expect(link).toMatchObject({ href: PAGE_AFF, linkType: 'affiliate', label: '楽天スーパーSALE会場・エントリー', rel: 'noopener noreferrer sponsored' });
    expect(campaignBannerClickEvent(ss, link, 'group', 'sixtones')).toEqual(['rakuten_campaign_click', {
      rakuten_event_id: 21, campaign_status: 'active', campaign_kind: 'market_kaimawari', link_type: 'affiliate',
      placement: 'group_campaign_banner', group_id: 'sixtones', sale_id: 'rakuten-supersale-2026-12',
    }]);
  });
  it('アフィリエイト無し → 管理画面のエントリーURL（無ければ公式URL）', () => {
    expect(campaignBannerLink(ss, null)).toMatchObject({ href: ENTRY, linkType: 'entry', rel: 'noopener noreferrer' });
    const noEntry = publicCampaigns([src({ entryUrl: null })], NOW)[0];
    expect(campaignBannerLink(noEntry, null)).toMatchObject({ href: OFFICIAL, linkType: 'official' });
    const [, p] = campaignBannerClickEvent(ss, campaignBannerLink(ss, null), 'person', '京本大我');
    expect(p).toMatchObject({ link_type: 'entry', placement: 'person_campaign_banner', person_name: '京本大我' });
    expect(p).not.toHaveProperty('sale_id');
    expect(p).not.toHaveProperty('campaign_id');
  });
});

describe('案内の描画', () => {
  const render = (aff: { url: string; saleId: string } | null) =>
    renderToString(createElement(RakutenCampaignBanner, { campaign: ss, affiliate: aff, pageType: 'person', pageId: 'x' }));
  it('アフィリエイトのときは PR 表記と sponsored', () => {
    const html = render({ url: PAGE_AFF, saleId: 'rakuten-supersale-2026-12' });
    expect(html).toContain('>PR<');
    expect(html).toContain(`href="${PAGE_AFF.replace(/&/g, '&amp;')}"`);
    expect(html).toContain('rel="noopener noreferrer sponsored"');
    expect(html).toContain('楽天スーパーSALE会場・エントリー');
    expect(html).toContain('12月11日(金)01:59まで');
  });
  it('公式リンクのときは PR なし・倍率や対象商品を書かない', () => {
    const html = render(null);
    expect(html).not.toContain('>PR<');
    expect(html).toContain(`href="${ENTRY}"`);
    for (const ng of ['最大', '10倍', '%', '％', '割引', '最安', 'セール価格']) expect(html).not.toContain(ng);
    expect(html).toContain('確認していません');
    expect(html.match(/target="_blank"/g)).toHaveLength(1);
  });
});

describe('ページへの配置（関連商品の直前・配信／ライブ映像の後）', () => {
  const read = (f: string) => readFileSync(f, 'utf8');
  it('人物ページ', () => {
    const page = read('src/app/person/[slug]/page.tsx');
    const at = page.indexOf('<RakutenCampaignBanner');
    expect(at).toBeGreaterThan(page.indexOf('<PersonLiveArchiveSection'));
    expect(at).toBeGreaterThan(page.indexOf('id="vod"'));
    expect(at).toBeLessThan(page.indexOf('<FeaturedProductsSection'));
    expect(page.match(/<RakutenCampaignBanner/g)).toHaveLength(1);
  });
  it('グループページ', () => {
    const page = read('src/app/groups/[groupSlug]/page.tsx');
    const at = page.indexOf('<RakutenCampaignBanner');
    expect(at).toBeGreaterThan(page.indexOf('<LiveArchiveBrowser'));
    expect(at).toBeLessThan(page.indexOf('6. 関連商品'));
    expect(page.match(/<RakutenCampaignBanner/g)).toHaveLength(1);
  });
});
