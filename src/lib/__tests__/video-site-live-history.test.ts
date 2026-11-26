import { describe, expect, it } from 'vitest';
import {
  LIVE_HISTORY_CTA,
  LIVE_HISTORY_HIDE_PRICE,
  LIVE_HISTORY_MAX_PICKS,
  LIVE_HISTORY_PR_LABEL,
  LIVE_HISTORY_SHOW_PRODUCT_IMAGES,
  LIVE_HISTORY_TEMPLATE_ID,
  SALE_SITE_TEMPLATE_IDS,
  SITE_MAX_SECONDS,
  SITE_TEMPLATE_IDS,
  buildSiteCaption,
  buildSiteLinks,
  buildSitePlan,
  defaultSiteCtaKey,
  isLiveHistoryTemplateId,
  isSaleSiteTemplateId,
  liveYearKana,
  pickLiveHistory,
  siteCtaOf,
  siteStepsFor,
  usesLiveCornerTarget,
  type LiveHistoryPick,
  type SiteTarget,
} from '@/lib/video-site-reel';
import { LIVE_ARCHIVE_GROUPS, LIVE_PERFORMANCES } from '@/lib/live-archive/catalog';
import { parseOshiSiteInput } from '@/lib/video-template-input';

// 常設の歴代ライブ映像紹介（D案・site_live_history）

const readings = { fixed: { 'M!LK': 'みるく', 'Snow Man': 'すのーまん', 目黒蓮: 'めぐろれん' }, registered: {} };
const FORBIDDEN = ['セール', '割引', 'ブラックフライデー', 'ポイント', 'お得', '最安', '¥', '円'];

const P = (id: string, title: string, releaseDate: string): LiveHistoryPick => ({ id, title, releaseDate });
const FOUR = [P('a', 'LIVE 2019', '2019-05-01'), P('b', 'LIVE 2020', '2020-06-01'), P('c', 'LIVE 2023', '2023-12-31'), P('d', 'LIVE 2024', '2024-04-10')];

function target(kind: 'person' | 'group', name: string, groupName: string, picks: LiveHistoryPick[]): SiteTarget {
  return {
    kind,
    name,
    pagePath: kind === 'group' ? '/groups/snowman' : `/person/${encodeURIComponent(name)}`,
    live: { groupName, listPath: '/groups/snowman/live', performances: picks.length + 1 },
    liveHistory: { picks, showProductImages: LIVE_HISTORY_SHOW_PRODUCT_IMAGES, hidePrice: LIVE_HISTORY_HIDE_PRICE, prLabel: LIVE_HISTORY_PR_LABEL },
  };
}

describe('テンプレートの登録', () => {
  it('site_live_history はサイト誘導リールの ID で、セールのリールには含めない', () => {
    expect(SITE_TEMPLATE_IDS).toContain(LIVE_HISTORY_TEMPLATE_ID);
    expect(isLiveHistoryTemplateId('site_live_history')).toBe(true);
    expect(isLiveHistoryTemplateId('site_bf_live')).toBe(false);
    expect(isSaleSiteTemplateId(LIVE_HISTORY_TEMPLATE_ID)).toBe(false);
    expect(SALE_SITE_TEMPLATE_IDS).toEqual(['site_bf_goods', 'site_bf_live', 'site_bf_shopping']);
  });
  it('対象の選び方はセールの A・B と同じ（過去のライブ映像のコーナー）', () => {
    expect(usesLiveCornerTarget('site_live_history')).toBe(true);
    expect(usesLiveCornerTarget('site_bf_live')).toBe(true);
    expect(usesLiveCornerTarget('site_bf_goods')).toBe(true);
    expect(usesLiveCornerTarget('site_bf_shopping')).toBe(false);
    expect(usesLiveCornerTarget('site_person_search')).toBe(false);
  });
  it('初期設定: 楽天の商品画像は使わない・撮影時に価格を隠す・PR 表記', () => {
    expect(LIVE_HISTORY_SHOW_PRODUCT_IMAGES).toBe(false);
    expect(LIVE_HISTORY_HIDE_PRICE).toBe(true);
    expect(LIVE_HISTORY_PR_LABEL).toBe('PR｜楽天アフィリエイト広告を含みます');
    expect(LIVE_HISTORY_MAX_PICKS).toBe(4);
  });
});

describe('pickLiveHistory（発売日の古い順・重複なし・最大4公演）', () => {
  it('発売日の古い順に最大4公演', () => {
    const picks = pickLiveHistory([...FOUR].reverse().concat(P('e', 'LIVE 2025', '2025-01-01')));
    expect(picks.map((p) => p.id)).toEqual(['a', 'b', 'c', 'd']);
  });
  it('3公演しかなければ3公演', () => {
    expect(pickLiveHistory(FOUR.slice(0, 3))).toHaveLength(3);
  });
  it('同じ公演（同じ id・同じ公演名）は1回だけ', () => {
    const picks = pickLiveHistory([P('a', 'LIVE 2019', '2019-05-01'), P('a', 'LIVE 2019', '2019-05-01'), P('x', 'ＬＩＶＥ  2019', '2019-08-01'), P('b', 'LIVE 2020', '2020-06-01')]);
    expect(picks.map((p) => p.id)).toEqual(['a', 'b']);
  });
  it('発売日が不正な公演・公演名が空の公演は使わない', () => {
    const picks = pickLiveHistory([P('a', 'LIVE', '2019/05/01'), P('b', ' ', '2020-06-01'), P('c', 'LIVE 2023', '2023-12-31')]);
    expect(picks.map((p) => p.id)).toEqual(['c']);
  });
  it('掲載リストの3グループ: 最大4公演（M!LK は3公演）で、古い順・重複なし', () => {
    for (const g of LIVE_ARCHIVE_GROUPS) {
      const perfs = LIVE_PERFORMANCES.filter((p) => p.groupName === g.groupName);
      const picks = pickLiveHistory(perfs.map((p) => ({ id: p.id, title: p.title, releaseDate: p.releaseDate })));
      expect(picks).toHaveLength(Math.min(4, perfs.length));
      expect(new Set(picks.map((p) => p.id)).size).toBe(picks.length);
      expect([...picks].sort((a, b) => a.releaseDate.localeCompare(b.releaseDate)).map((p) => p.id)).toEqual(picks.map((p) => p.id));
    }
    const milk = LIVE_PERFORMANCES.filter((p) => p.groupName === 'M!LK');
    expect(pickLiveHistory(milk)).toHaveLength(3);
  });
});

describe('台本・区間', () => {
  it('4公演: 冒頭「{名前}推し／歴代ライブ映像4選／あなたは何本持ってる？」→ 公演4区間 → 固定の締め', () => {
    const plan = buildSitePlan({ templateId: 'site_live_history', target: target('group', 'Snow Man', 'Snow Man', FOUR), cta: 'live', readings });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.segments.map((s) => s.id)).toEqual(['01-hook', '02-first', '03-second', '04-third', '05-fourth', '06-cta']);
    expect(plan.segments.every((s) => /^\d{2}-[a-z]+$/.test(s.id))).toBe(true);
    expect(plan.lines[0].text).toBe('Snow Man推しの歴代ライブ映像4選。あなたは何本持ってる？');
    expect(plan.lines[0].kana).toBe('すのーまんおしのれきだいらいぶえいぞうよんせん。あなたはなんぼんもってる？');
    expect(plan.segments[0].title).toBe('Snow Man推し\n歴代ライブ映像4選\nあなたは何本持ってる？');
    expect(plan.segments.slice(1, 5).map((s) => s.label)).toEqual(['① LIVE 2019', '② LIVE 2020', '③ LIVE 2023', '④ LIVE 2024']);
    expect(plan.segments[1].sub).toBe('2019年5月1日発売');
    expect(plan.lines[1]).toMatchObject({ text: 'まずは1本目、2019年発売', kana: 'まずはいっぽんめ、にせんじゅうくねんはつばい' });
    expect(plan.lines[4]).toMatchObject({ text: '最後は4本目、2024年発売', kana: 'さいごはよんほんめ、にせんにじゅうよねんはつばい' });
    expect(plan.lines[5].text).toBe(LIVE_HISTORY_CTA.text);
    expect(plan.lines[5].text).toBe('他のライブ映像もまとめてチェック！');
    // Instagram 版の締めの画面: 大きな文字の下に「プロフィールのリンクから／チェック！」
    expect(plan.segments[5].title).toBe('他のライブ映像も\nまとめてチェック！');
    expect(plan.segments[5].sub).toBe('プロフィールのリンクから\nチェック！');
    expect(plan.title).toBe('Snow Man推しの歴代ライブ映像4選');
    expect(plan.unresolved).toEqual([]);
    expect(plan.totalSeconds).toBeLessThanOrEqual(SITE_MAX_SECONDS);
    expect(plan.totalSeconds).toBeGreaterThanOrEqual(15);
  });
  it('3公演（M!LK）は「3選」で、最後は3本目', () => {
    const plan = buildSitePlan({ templateId: 'site_live_history', target: target('group', 'M!LK', 'M!LK', FOUR.slice(0, 3)), cta: 'live', readings });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.lines[0].text).toContain('歴代ライブ映像3選');
    expect(plan.lines[0].kana).toContain('さんせん');
    expect(plan.segments.map((s) => s.id)).toEqual(['01-hook', '02-first', '03-second', '04-third', '05-cta']);
    expect(plan.lines[3].text).toBe('最後は3本目、2023年発売');
  });
  it('人物を選んだときは冒頭にグループ名を添える', () => {
    const plan = buildSitePlan({ templateId: 'site_live_history', target: target('person', '目黒蓮', 'Snow Man', FOUR), cta: 'live', readings });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.lines[0].text).toBe('目黒蓮推しの歴代ライブ映像4選。あなたは何本持ってる？');
    expect(plan.segments[0].sub).toBe('Snow Man');
  });
  it('セール・割引・価格の文言を台本に入れない', () => {
    const plan = buildSitePlan({ templateId: 'site_live_history', target: target('group', 'Snow Man', 'Snow Man', FOUR), cta: 'live', readings });
    if (!plan.ok) throw new Error('plan');
    const all = [...plan.lines.flatMap((l) => [l.text, l.kana]), ...plan.segments.flatMap((s) => [s.title ?? '', s.sub ?? '', s.note ?? '', s.label ?? ''])].join('\n');
    for (const w of FORBIDDEN) expect(all).not.toContain(w);
  });
  it('紹介する公演が無いときは作らない', () => {
    const t = target('group', 'Snow Man', 'Snow Man', []);
    expect(buildSitePlan({ templateId: 'site_live_history', target: t, cta: 'live', readings }).ok).toBe(false);
    expect(buildSitePlan({ templateId: 'site_live_history', target: { ...t, live: null, liveHistory: null }, cta: 'live', readings }).ok).toBe(false);
  });
  it('区間の数は紹介する公演の数（1〜4）', () => {
    expect(siteStepsFor('site_live_history', 4)).toEqual(['first', 'second', 'third', 'fourth']);
    expect(siteStepsFor('site_live_history', 3)).toEqual(['first', 'second', 'third']);
    expect(siteStepsFor('site_live_history', 9)).toHaveLength(4);
    expect(siteStepsFor('site_live_history', 0)).toHaveLength(1);
  });
});

describe('締め・リンク・投稿文', () => {
  it('締めは固定の文だけ（profile/try/sale は使わない）。ほかのテンプレートは live を使えない', () => {
    expect(defaultSiteCtaKey('site_live_history')).toBe('live');
    expect(defaultSiteCtaKey('site_bf_live')).toBe('sale');
    expect(defaultSiteCtaKey('site_person_search')).toBe('profile');
    expect(siteCtaOf('site_live_history', 'live')?.text).toBe('他のライブ映像もまとめてチェック！');
    expect(siteCtaOf('site_live_history', 'profile')).toBeNull();
    expect(siteCtaOf('site_live_history', 'sale')).toBeNull();
    expect(siteCtaOf('site_person_search', 'live')).toBeNull();
    expect(siteCtaOf('site_bf_live', 'live')).toBeNull();
    expect(buildSitePlan({ templateId: 'site_live_history', target: target('group', 'Snow Man', 'Snow Man', FOUR), cta: 'profile', readings }).ok).toBe(false);
  });
  it('推奨リンク先はライブ映像の一覧ページ（UTM はサイト誘導リールと同じ）', () => {
    const links = buildSiteLinks('site_live_history', target('group', 'Snow Man', 'Snow Man', FOUR));
    expect(links.pageUrl).toBe('https://oshi-search.jp/groups/snowman/live');
    expect(links.utmUrl).toContain('utm_campaign=site_referral');
    expect(links.utmUrl).toContain('utm_content=site_live_history');
  });
  it('投稿文: 先頭に PR 表記、紹介した公演名・発売日、セール・価格の文言なし', () => {
    const caption = buildSiteCaption({ templateId: 'site_live_history', title: 'Snow Man推しの歴代ライブ映像4選', target: target('group', 'Snow Man', 'Snow Man', FOUR), cta: 'live' });
    expect(caption.split('\n')[0]).toBe('PR｜楽天アフィリエイト広告を含みます');
    expect(caption).toContain('1. LIVE 2019（2019年5月1日発売）');
    expect(caption).toContain('4. LIVE 2024（2024年4月10日発売）');
    expect(caption).toContain('#PR');
    expect(caption).toContain('#SnowMan');
    expect(caption).not.toMatch(/https?:\/\//);
    for (const w of FORBIDDEN) expect(caption).not.toContain(w);
  });
  it('入力の検証: 締めの種類 live と区間 ID を受け付ける', () => {
    const input = parseOshiSiteInput({
      version: 1,
      siteSelection: { kind: 'group', name: 'Snow Man' },
      cta: { key: 'live' },
      lines: [
        { id: '01-hook', text: 'a', kana: 'あ' },
        { id: '02-first', text: 'b', kana: 'い' },
        { id: '03-cta', text: 'c', kana: 'う' },
      ],
    });
    expect(input.cta.key).toBe('live');
  });
});

describe('発売年の読み', () => {
  it('2000〜2099年', () => {
    expect(liveYearKana(2000)).toBe('にせんねん');
    expect(liveYearKana(2019)).toBe('にせんじゅうくねん');
    expect(liveYearKana(2020)).toBe('にせんにじゅうねん');
    expect(liveYearKana(2023)).toBe('にせんにじゅうさんねん');
    expect(liveYearKana(2024)).toBe('にせんにじゅうよねん');
    expect(liveYearKana(1999)).toBeNull();
  });
});
