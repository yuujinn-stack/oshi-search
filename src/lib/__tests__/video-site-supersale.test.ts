import { describe, expect, it } from 'vitest';
import {
  RAKUTEN_CAMPAIGN_VIDEOS,
  campaignConfigProblem,
  campaignUntilLabel,
  checkRakutenCampaignState,
  isCampaignPostable,
  pickRakutenCampaign,
} from '@/lib/sale-video/rakuten-campaign';
import {
  GOODS_PICK_LAYOUT,
  LIVE_HISTORY_LAYOUT,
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
  it('開催前でも開催中向け（台本・帯は開始の前後で同じ）。終了後は使わない', () => {
    const before = pickRakutenCampaign(BEFORE)!;
    const during = pickRakutenCampaign(DURING)!;
    expect(before.phase).toBe('active');
    expect(before).toEqual(during);
    expect(before.badge).toBe('12/11 午前1:59まで');
    expect(before.postableLabel).toBe('2026/12/4 20:00〜12/11 1:59');
    expect(isCampaignPostable(before, BEFORE)).toBe(false);
    expect(isCampaignPostable(before, DURING)).toBe(true);
    expect(pickRakutenCampaign(AFTER)).toBeNull();
    expect(campaignUntilLabel('2026-12-11T01:59:00+09:00')).toBe('12/11 午前1:59まで');
  });
  it('開催前に作ったジョブも開催中に使える（音声の取り込み）。終了後・設定の変更・旧い開催前版は使えない', () => {
    const s = pickRakutenCampaign(BEFORE)!;
    expect(checkRakutenCampaignState(s, BEFORE).ok).toBe(true);
    expect(checkRakutenCampaignState(s, DURING).ok).toBe(true);
    expect(checkRakutenCampaignState(s, AFTER).ok).toBe(false);
    expect(checkRakutenCampaignState({ ...s, appeal: { ...s.appeal, number: '20' } }, DURING).ok).toBe(false);
    expect(checkRakutenCampaignState({ ...s, phase: 'upcoming' }, DURING).ok).toBe(false);
  });
  it('DB（jsonb）でキーの順番が変わった設定でも同じと判定する。値の変更は作り直し', () => {
    const s = pickRakutenCampaign(BEFORE)!;
    // jsonb は保存時にキーを並べ替える（短いキーが先）。中身は同じ
    const stored = JSON.parse(JSON.stringify({ ...s, appeal: { lead: s.appeal.lead, number: s.appeal.number, prefix: s.appeal.prefix, suffix: s.appeal.suffix, narration: { kana: s.appeal.narration.kana, text: s.appeal.narration.text } } }));
    expect(checkRakutenCampaignState(stored, DURING).ok).toBe(true);
    expect(checkRakutenCampaignState({ ...stored, appeal: { ...stored.appeal, narration: { ...stored.appeal.narration, text: '買いまわりでポイント最大20倍！' } } }, DURING).ok).toBe(false);
    expect(checkRakutenCampaignState({ ...stored, appeal: { ...stored.appeal, suffix: '%' } }, DURING).ok).toBe(false);
    expect(checkRakutenCampaignState({ ...stored, conditions: ['要エントリー・購入金額などの条件あり'] }, DURING).ok).toBe(false);
    expect(checkRakutenCampaignState({ ...stored, startsAt: '2026-12-04T19:00:00+09:00' }, DURING).ok).toBe(false);
  });
});

describe('楽天スーパーSALE の台本', () => {
  it('開催前に作っても開催中向け: 冒頭「今がチャンス！」＋帯「開催中」・ポイント「今なら」・締め「今がお得！」、条件は同じ画面', () => {
    const plan = buildSitePlan({ templateId: SUPERSALE_TEMPLATE_ID, target: target(BEFORE, PICKS), cta: defaultSiteCtaKey(SUPERSALE_TEMPLATE_ID), readings });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.segments.map((s) => s.id)).toEqual(['01-hook', '02-points', '03-search', '04-first', '05-second', '06-third', '07-cta']);
    expect(plan.lines[0].text).toBe('Snow Man推し、推しグッズ買うなら今がチャンス！');
    expect(plan.segments[0].title).toBe('Snow Man推し\n推しグッズ買うなら\n今がチャンス！');
    expect(plan.segments[0].sub).toBe('楽天スーパーSALE開催中\n12/11 午前1:59まで');
    expect(plan.lines[1].text).toBe('今なら買いまわりでポイント最大10倍！');
    expect(plan.segments[1].sub).toBe('要エントリー\n1ショップ税込1,000円以上などの条件あり');
    expect(plan.segments[6].title).toBe('推し活するなら、\n今がお得！');
    expect(plan.segments[6].sub).toBe('プロフィールのリンクから\nチェック！');
    expect(plan.unresolved).toEqual([]);
    expect(plan.totalSeconds).toBeLessThanOrEqual(siteMaxSecondsFor(SUPERSALE_TEMPLATE_ID));
    for (const l of plan.lines) expect(l.kana).not.toMatch(/[A-Za-z0-9一-龥]/);
    for (const l of plan.lines.slice(2, -1)) expect(l.text).not.toMatch(/SALE|セール|割引|値引|半額|お得/);
    // 開始の前後で台本・テロップは同じ
    const during = buildSitePlan({ templateId: SUPERSALE_TEMPLATE_ID, target: target(DURING, PICKS), cta: 'supersale', readings });
    expect(during.ok && during.lines).toEqual(plan.lines);
    expect(during.ok && during.segments).toEqual(plan.segments);
    // 開催前向けの表現は使わない
    for (const x of [...plan.lines.map((l) => l.text), ...plan.segments.map((s) => `${s.title ?? ''}${s.sub ?? ''}`)]) expect(x).not.toMatch(/START|スタート|もうすぐ|何買う/);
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
  it('長さの上限は32秒（目安は18〜22秒のまま）。他のテンプレートの上限は変えない', () => {
    expect(siteMaxSecondsFor(SUPERSALE_TEMPLATE_ID)).toBe(32);
    expect(siteMaxSecondsFor('site_bf_goods')).toBe(24);
    expect(siteMaxSecondsFor('site_goods_discovery')).toBe(24);
    expect(siteMaxSecondsFor('site_goods_pick')).toBe(30);
    expect(siteMaxSecondsFor('site_live_history')).toBe(32);
    // 台本の見積もり（音声なし）は従来どおり目安の範囲（上限が延びても台本は長くしない）
    const plan = buildSitePlan({ templateId: SUPERSALE_TEMPLATE_ID, target: target(BEFORE, PICKS), cta: 'supersale', readings });
    expect(plan.ok && plan.totalSeconds).toBeLessThanOrEqual(24);
  });
  it('区間の長さ: 商品は1つ2.9秒以上・締め3.8秒以上', () => {
    const plan = buildSitePlan({ templateId: SUPERSALE_TEMPLATE_ID, target: target(BEFORE, PICKS), cta: 'supersale', readings });
    if (!plan.ok) throw new Error('plan');
    const slots = allocateSiteSlots(plan.segments, plan.lines, SUPERSALE_TEMPLATE_ID);
    expect(Math.min(...slots.slice(3, 6))).toBeGreaterThanOrEqual(2.9);
    expect(slots[6]).toBeGreaterThanOrEqual(3.8);
  });
});

describe('商品紹介（A案・B案・楽天スーパーSALE）のレイアウト', () => {
  it('D案の実画面型（screen）とは別の設定で、Worker が受け付ける fullscreen / card だけ', () => {
    // 2026-12-05: D案の LIVE_HISTORY_LAYOUT を screen にしたとき商品紹介も同じ値を使っていて、Worker が「レイアウトの指定が不正です」で止めた
    expect(LIVE_HISTORY_LAYOUT).toBe('screen');
    expect(GOODS_PICK_LAYOUT).toBe('fullscreen');
    expect(['fullscreen', 'card']).toContain(GOODS_PICK_LAYOUT);
  });
});

describe('楽天スーパーSALE の投稿文', () => {
  it('PR 表記・開催期間・条件・誘導・「すべての商品がセール価格ではない」を入れ、価格は書かない', () => {
    const t = target(BEFORE, PICKS);
    const c = buildSiteCaption({ templateId: SUPERSALE_TEMPLATE_ID, title: 't', target: t, cta: 'supersale' });
    expect(c.startsWith('【PR・アフィリエイト広告を含みます】')).toBe(true);
    expect(c).toContain('Snow Man推し、楽天スーパーSALE開催中！');
    expect(c).not.toMatch(/スタート|START|何買う/);
    expect(c).toContain('12/4 20:00〜12/11 1:59（日本時間）');
    expect(c).toContain('エントリー');
    expect(c).toContain('プロフィールのリンクから推しサーチへ');
    expect(c).toContain('すべての商品がセール価格になるわけではありません');
    expect(c).toContain('#SnowMan');
    expect(c).not.toMatch(/[¥￥]\s?\d|\d+円(?!以上)/);
    expect(c).not.toContain('特典なし');
  });
});
