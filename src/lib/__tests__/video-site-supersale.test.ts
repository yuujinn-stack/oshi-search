import { describe, expect, it } from 'vitest';
import {
  RAKUTEN_CAMPAIGN_VIDEOS,
  campaignConfigProblem,
  campaignUntilLabel,
  checkRakutenCampaignState,
  pickRakutenCampaign,
} from '@/lib/sale-video/rakuten-campaign';
import {
  SUPERSALE_TEMPLATE_ID,
  allocateSiteSlots,
  buildSitePlan,
  buildSiteCaption,
  defaultSiteCtaKey,
  siteMaxSecondsFor,
  superSaleCategoryWords,
  type GoodsPickItem,
  type SiteTarget,
} from '@/lib/video-site-reel';

const BEFORE = Date.parse('2026-12-04T13:00:00+09:00');
const DURING = Date.parse('2026-12-05T12:00:00+09:00');
const AFTER = Date.parse('2026-12-11T01:59:00+09:00');

const pick = (id: string, title: string, category: GoodsPickItem['category']): GoodsPickItem => ({ id, title, category, url: `https://books.rakuten.co.jp/rb/${id}/`, relation: 'グループの作品', purchaseCheckedAt: '2026-12-01T00:00:00Z' });
const target = (now: number, picks: GoodsPickItem[]): SiteTarget => ({
  kind: 'group',
  name: 'Snow Man',
  pagePath: '/groups/snow-man',
  goodsPick: { picks, showProductImages: false, showPrice: false, prLabel: 'PR｜楽天アフィリエイト広告を含みます', layout: 'fullscreen' },
  superSale: pickRakutenCampaign(now),
});
const readings = { fixed: { 'Snow Man': 'すのーまん' }, registered: {} };
const PICKS = [pick('1', 'Snow Man LIVE TOUR 2021 Mania', 'ライブDVD・Blu-ray'), pick('2', 'ブラザービート (初回盤A CD＋DVD)', 'CD・アルバム'), pick('3', '映画「おそ松さん」 DVD通常版', '映像作品（DVD・Blu-ray）')];

describe('楽天スーパーSALE のイベント設定', () => {
  it('設定は公式で確認した日時・URL・条件を持つ', () => {
    for (const c of RAKUTEN_CAMPAIGN_VIDEOS) expect(campaignConfigProblem(c)).toBeNull();
    const c = RAKUTEN_CAMPAIGN_VIDEOS.find((x) => x.id === 'rakuten-supersale-2026-12')!;
    expect(c.startsAt).toBe('2026-12-04T20:00:00+09:00');
    expect(c.endsAt).toBe('2026-12-11T01:59:00+09:00');
    expect(c.conditions).toEqual(['要エントリー', '1ショップ税込1,000円以上などの条件あり']);
  });
  it('開催前・開催中・終了後で切り替わり、終了後は使わない', () => {
    expect(pickRakutenCampaign(BEFORE)?.phase).toBe('upcoming');
    expect(pickRakutenCampaign(BEFORE)?.badge).toBe('12/4 20:00 START');
    expect(pickRakutenCampaign(DURING)?.phase).toBe('active');
    expect(pickRakutenCampaign(DURING)?.badge).toBe('開催中 12/11 1:59まで');
    expect(pickRakutenCampaign(AFTER)).toBeNull();
    expect(campaignUntilLabel('2026-12-11T01:59:00+09:00')).toBe('12/11 午前1:59まで');
  });
  it('開催前に作った情報は開催開始後・終了後に使えない', () => {
    const s = pickRakutenCampaign(BEFORE)!;
    expect(checkRakutenCampaignState(s, BEFORE).ok).toBe(true);
    expect(checkRakutenCampaignState(s, DURING).ok).toBe(false);
    expect(checkRakutenCampaignState(pickRakutenCampaign(DURING)!, AFTER).ok).toBe(false);
    // 設定（日時・訴求）が変わったら作り直し
    expect(checkRakutenCampaignState({ ...s, appeal: { ...s.appeal, number: '20' } }, BEFORE).ok).toBe(false);
  });
});

describe('楽天スーパーSALE の台本', () => {
  it('開催前: 冒頭に名前・イベント名と開始日時の帯、ポイントは「もうすぐ」、条件は同じ画面', () => {
    const plan = buildSitePlan({ templateId: SUPERSALE_TEMPLATE_ID, target: target(BEFORE, PICKS), cta: defaultSiteCtaKey(SUPERSALE_TEMPLATE_ID), readings });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.segments.map((s) => s.id)).toEqual(['01-hook', '02-points', '03-search', '04-first', '05-second', '06-third', '07-cta']);
    expect(plan.lines[0].text).toBe('Snow Man推し、楽天スーパーSALEで何買う？');
    expect(plan.lines[1].text).toBe('もうすぐ、買いまわりでポイント最大10倍！');
    expect(plan.segments[1].sub).toContain('要エントリー');
    expect(plan.segments[6].title).not.toContain('今がお得');
    expect(plan.unresolved).toEqual([]);
    expect(plan.totalSeconds).toBeLessThanOrEqual(siteMaxSecondsFor(SUPERSALE_TEMPLATE_ID));
    // 読みはひらがなだけ
    for (const l of plan.lines) expect(l.kana).not.toMatch(/[A-Za-z0-9一-龥]/);
    // 商品の文に値引き・SALE の語を入れない
    for (const l of plan.lines.slice(2, -1)) expect(l.text).not.toMatch(/SALE|セール|割引|値引|半額|お得/);
  });
  it('開催中: 「今なら」・締めは「今がお得！」', () => {
    const plan = buildSitePlan({ templateId: SUPERSALE_TEMPLATE_ID, target: target(DURING, PICKS), cta: 'supersale', readings });
    expect(plan.ok && plan.lines[1].text).toBe('今なら買いまわりでポイント最大10倍！');
    expect(plan.ok && plan.segments[plan.segments.length - 1].title).toContain('今がお得');
  });
  it('終了後・商品が1件だけのときは作らない（存在しない商品で埋めない）', () => {
    expect(buildSitePlan({ templateId: SUPERSALE_TEMPLATE_ID, target: target(AFTER, PICKS), cta: 'supersale', readings }).ok).toBe(false);
    expect(buildSitePlan({ templateId: SUPERSALE_TEMPLATE_ID, target: target(BEFORE, PICKS.slice(0, 1)), cta: 'supersale', readings }).ok).toBe(false);
    const two = buildSitePlan({ templateId: SUPERSALE_TEMPLATE_ID, target: target(BEFORE, PICKS.slice(0, 2)), cta: 'supersale', readings });
    expect(two.ok && two.segments.length).toBe(6);
  });
  it('種類の言葉は紹介する商品の種類だけ（ライブ映像2件なら歴代ライブ映像）', () => {
    expect(superSaleCategoryWords(PICKS).map((w) => w.text)).toEqual(['ライブ映像', 'CD']);
    expect(superSaleCategoryWords([PICKS[0], { category: 'ライブDVD・Blu-ray' }, { category: '写真集' }]).map((w) => w.text)).toEqual(['歴代ライブ映像', '写真集']);
  });
  it('区間の長さ: 商品は1つ2.9秒以上・締め3.8秒以上', () => {
    const plan = buildSitePlan({ templateId: SUPERSALE_TEMPLATE_ID, target: target(BEFORE, PICKS), cta: 'supersale', readings });
    if (!plan.ok) throw new Error('plan');
    const slots = allocateSiteSlots(plan.segments, plan.lines, SUPERSALE_TEMPLATE_ID);
    expect(Math.min(...slots.slice(3, 6))).toBeGreaterThanOrEqual(2.9);
    expect(slots[6]).toBeGreaterThanOrEqual(3.8);
  });
});

describe('楽天スーパーSALE の投稿文', () => {
  it('PR 表記・開催期間・条件・誘導・「すべての商品がセール価格ではない」を入れ、価格は書かない', () => {
    const t = target(BEFORE, PICKS);
    const c = buildSiteCaption({ templateId: SUPERSALE_TEMPLATE_ID, title: 't', target: t, cta: 'supersale' });
    expect(c.startsWith('【PR・アフィリエイト広告を含みます】')).toBe(true);
    expect(c).toContain('12/4 20:00〜12/11 1:59（日本時間）');
    expect(c).toContain('エントリー');
    expect(c).toContain('プロフィールのリンクから推しサーチへ');
    expect(c).toContain('すべての商品がセール価格になるわけではありません');
    expect(c).toContain('#SnowMan');
    expect(c).not.toMatch(/[¥￥]\s?\d|\d+円(?!以上)/);
    expect(c).not.toContain('特典なし');
  });
});
