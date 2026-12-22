import { describe, expect, it } from 'vitest';
import {
  LIVE_HISTORY_CTA_SUB,
  LIVE_HISTORY_HIDE_PRICE,
  LIVE_HISTORY_LAYOUT,
  LIVE_HISTORY_MAX_PICKS,
  LIVE_HISTORY_PR_LABEL,
  LIVE_HISTORY_RAKUTEN_IMAGE_RIGHTS,
  LIVE_HISTORY_SHOW_PRICE,
  LIVE_HISTORY_SHOW_PRODUCT_IMAGES,
  LIVE_HISTORY_TEMPLATE_ID,
  SALE_SITE_TEMPLATE_IDS,
  SITE_MAX_SECONDS,
  SITE_TEMPLATE_IDS,
  SITE_TEMPLATE_SPECS,
  buildSiteCaption,
  buildSiteLinks,
  buildSitePlan,
  defaultSiteCtaKey,
  isLiveHistoryTemplateId,
  isSaleSiteTemplateId,
  liveFeatureOf,
  liveFeatureShortOf,
  buildLiveHistoryCaption,
  liveRecordedNarration,
  liveFormatsLabel,
  liveHistoryCta,
  liveItemLabel,
  liveOrderLabel,
  liveVideoImageUrl,
  liveYearKana,
  pickLiveHistory,
  siteCtaOf,
  siteStepsFor,
  usesLiveCornerTarget,
  type LiveHistoryItem,
  type LiveHistoryPick,
  type SiteTarget,
} from '@/lib/video-site-reel';
import { LIVE_ARCHIVE_GROUPS, LIVE_PERFORMANCES } from '@/lib/live-archive/catalog';
import { parseOshiSiteInput } from '@/lib/video-template-input';

// ライブDVD・Blu-ray紹介（D案・site_live_history）

const readings = { fixed: { 'M!LK': 'みるく', 'Snow Man': 'すのーまん', 目黒蓮: 'めぐろれん' }, registered: {} };
const FORBIDDEN = ['セール', '割引', 'ブラックフライデー', 'ポイント', 'お得', '最安', '¥', '円', '歴代ライブ映像'];

const BD_FIRST: LiveHistoryItem = { format: 'Blu-ray', edition: '初回限定盤', spec: 'PHOTOBOOK付き' };
const BD: LiveHistoryItem = { format: 'Blu-ray', edition: '通常盤' };
const DVD: LiveHistoryItem = { format: 'DVD', edition: '通常盤' };
const P = (id: string, title: string, releaseDate: string, items: LiveHistoryItem[] = [BD_FIRST, BD, DVD], recorded?: string): LiveHistoryPick => ({ id, title, releaseDate, items, ...(recorded ? { recorded } : {}) });
const FOUR = [
  P('a', 'LIVE 2019', '2019-05-01', [BD_FIRST, BD, DVD], '2019年1月1日公演'),
  P('b', 'LIVE 2020', '2020-06-01', [{ format: 'Blu-ray', edition: '初回限定盤', spec: '2枚組・Photobook付き' }, BD, { format: 'DVD', edition: '通常盤', spec: '2枚組' }]),
  P('c', 'LIVE 2023「HERO」', '2023-12-31', [{ format: 'Blu-ray', edition: '初回限定盤', spec: '2枚組・Photobook付き' }, { format: 'DVD', edition: '初回限定盤', spec: '3枚組・Photobook付き' }, BD, DVD]),
  P('d', 'LIVE 2024', '2024-04-10', [DVD]),
];

function target(kind: 'person' | 'group', name: string, groupName: string, picks: LiveHistoryPick[]): SiteTarget {
  return {
    kind,
    name,
    pagePath: kind === 'group' ? '/groups/snowman' : `/person/${encodeURIComponent(name)}`,
    live: { groupName, listPath: '/groups/snowman/live', performances: picks.length + 1 },
    liveHistory: { picks, showProductImages: LIVE_HISTORY_SHOW_PRODUCT_IMAGES, hidePrice: LIVE_HISTORY_HIDE_PRICE, showPrice: LIVE_HISTORY_SHOW_PRICE, prLabel: LIVE_HISTORY_PR_LABEL, layout: LIVE_HISTORY_LAYOUT },
  };
}

describe('テンプレートの登録', () => {
  it('site_live_history はサイト誘導リールの ID で、セールのリールには含めない。管理画面の名前は「ライブDVD・Blu-ray紹介」', () => {
    expect(SITE_TEMPLATE_IDS).toContain(LIVE_HISTORY_TEMPLATE_ID);
    expect(isLiveHistoryTemplateId('site_live_history')).toBe(true);
    expect(isLiveHistoryTemplateId('site_bf_live')).toBe(false);
    expect(isSaleSiteTemplateId(LIVE_HISTORY_TEMPLATE_ID)).toBe(false);
    expect(SALE_SITE_TEMPLATE_IDS).toEqual(['site_bf_goods', 'site_bf_live', 'site_bf_shopping']);
    expect(SITE_TEMPLATE_SPECS.site_live_history.name).toBe('ライブDVD・Blu-ray紹介');
  });
  it('対象の選び方はセールの A・B と同じ（過去のライブ映像のコーナー）', () => {
    expect(usesLiveCornerTarget('site_live_history')).toBe(true);
    expect(usesLiveCornerTarget('site_bf_live')).toBe(true);
    expect(usesLiveCornerTarget('site_bf_goods')).toBe(true);
    expect(usesLiveCornerTarget('site_bf_shopping')).toBe(false);
    expect(usesLiveCornerTarget('site_person_search')).toBe(false);
  });
  it('初期設定: 楽天の商品画像なし・価格なし（撮影時に隠す）・PR 表記', () => {
    expect(LIVE_HISTORY_SHOW_PRODUCT_IMAGES).toBe(false);
    expect(LIVE_HISTORY_SHOW_PRICE).toBe(false);
    expect(LIVE_HISTORY_HIDE_PRICE).toBe(true);
    expect(LIVE_HISTORY_PR_LABEL).toBe('PR｜楽天アフィリエイト広告を含みます');
    expect(LIVE_HISTORY_MAX_PICKS).toBe(4);
  });
});

describe('pickLiveHistory（公演ごとにまとめる・発売日の古い順・重複なし・最大4）', () => {
  it('発売日の古い順に最大4つ。販売形態・収録公演も持つ', () => {
    const picks = pickLiveHistory([...FOUR].reverse().concat(P('e', 'LIVE 2025', '2025-01-01')));
    expect(picks.map((p) => p.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(picks[0].items).toHaveLength(3);
    expect(picks[0].recorded).toBe('2019年1月1日公演');
    expect(picks[1].recorded).toBeUndefined();
  });
  it('同じ公演（同じ id・同じ公演名）は1回だけ。販売形態が無い公演は使わない', () => {
    const picks = pickLiveHistory([P('a', 'LIVE 2019', '2019-05-01'), P('a', 'LIVE 2019', '2019-05-01'), P('x', 'ＬＩＶＥ  2019', '2019-08-01'), P('n', 'NO ITEMS', '2019-09-01', []), P('b', 'LIVE 2020', '2020-06-01')]);
    expect(picks.map((p) => p.id)).toEqual(['a', 'b']);
  });
  it('価格は入力にあるときだけ持つ（表示しない設定のときは site-target が入れない）', () => {
    const picks = pickLiveHistory([P('a', 'LIVE', '2019-05-01', [{ ...DVD, price: 5000, priceDateLabel: '11/1時点' }])]);
    expect(picks[0].items[0]).toEqual({ format: 'DVD', edition: '通常盤', price: 5000, priceDateLabel: '11/1時点' });
    expect(pickLiveHistory([P('a', 'LIVE', '2019-05-01', [DVD])])[0].items[0].price).toBeUndefined();
  });
  it('掲載リストの3グループ: 最大4つ（M!LK は3つ）・古い順・重複なし・盤はすべて公演にまとまる', () => {
    for (const g of LIVE_ARCHIVE_GROUPS) {
      const perfs = LIVE_PERFORMANCES.filter((p) => p.groupName === g.groupName);
      const picks = pickLiveHistory(perfs.map((p) => ({ id: p.id, title: p.title, releaseDate: p.releaseDate, items: p.variants.map((v) => ({ format: v.format, edition: v.edition, ...(v.spec ? { spec: v.spec } : {}) })) })));
      expect(picks).toHaveLength(Math.min(4, perfs.length));
      expect(new Set(picks.map((p) => p.id)).size).toBe(picks.length);
      expect([...picks].sort((a, b) => a.releaseDate.localeCompare(b.releaseDate)).map((p) => p.id)).toEqual(picks.map((p) => p.id));
    }
  });
});

describe('形式の表記・特徴', () => {
  it('実際の商品構成で「DVD・Blu-ray」「DVD」「Blu-ray」', () => {
    expect(liveFormatsLabel(FOUR).text).toBe('DVD・Blu-ray');
    expect(liveFormatsLabel([P('x', 'X', '2020-01-01', [DVD])]).text).toBe('DVD');
    expect(liveFormatsLabel([P('x', 'X', '2020-01-01', [BD, BD_FIRST])]).text).toBe('Blu-ray');
  });
  it('特徴の登録が無い作品: 販売形態は読まず、収録公演 → フォトブック → 枚組 → 発売年の順（確認済みの情報だけ・同じ種類を続けない）', () => {
    const used = new Set<string>();
    const f = FOUR.map((p) => {
      const x = liveFeatureOf(p, used);
      used.add(x.kind);
      return x.text;
    });
    expect(f).toEqual(['2019年1月1日の公演を収録', '初回限定盤はフォトブック付き', '初回限定盤はディスク3枚組', '2024年に発売されたライブ映像']);
    for (const t of f) expect(t).not.toMatch(/Blu-rayとDVD|種類から選べる|DVDの|Blu-rayの/);
    expect(liveFeatureOf(P('x', 'X', '2020-01-01', [DVD]), new Set()).kana).toBe('にせんにじゅうねんにはつばいされたらいぶえいぞう');
  });
  it('収録公演の読み: 日付・読みを確かめた会場だけ。読めない会場は使わない', () => {
    expect(liveRecordedNarration('2024年4月22日 東京ドーム公演')).toEqual({ text: '2024年4月22日の東京ドーム公演を収録', kana: 'にせんにじゅうよねんしがつにじゅうににちのとうきょうどーむこうえんをしゅうろく' });
    expect(liveRecordedNarration('東京ドーム公演')?.text).toBe('東京ドーム公演を収録');
    expect(liveRecordedNarration('2022年2月13日公演')?.kana).toBe('にせんにじゅうにねんにがつじゅうさんにちのこうえんをしゅうろく');
    expect(liveRecordedNarration('2023年7月2日 バンテリンドーム ナゴヤ公演')).toBeNull();
    expect(liveRecordedNarration(undefined)).toBeNull();
  });
  it('文は紹介する（購入できる）販売形態と一致: 購入できない初回限定盤の特徴は言わない', () => {
    const normal = liveFeatureOf(P('n', 'N', '2020-01-01', [BD, DVD]), new Set());
    expect(normal.text).not.toMatch(/フォトブック|枚組/);
    expect(normal.text).toBe('2020年に発売されたライブ映像');
  });
  it('並び順「01/03」・販売形態の表記はサイトと同じ', () => {
    expect(liveOrderLabel(1, 3)).toBe('01/03');
    expect(liveItemLabel(BD_FIRST)).toBe('Blu-ray 初回限定盤（PHOTOBOOK付き）');
    expect(liveItemLabel(DVD)).toBe('DVD 通常盤');
  });
});

describe('台本・区間', () => {
  it('4つ（実画面型）: 冒頭「{名前}を最近好きになった人、過去のライブもチェックしてる？…ライブDVD・Blu-ray4選！」→ 商品4区間 → 締め', () => {
    const plan = buildSitePlan({ templateId: 'site_live_history', target: target('group', 'Snow Man', 'Snow Man', FOUR), cta: 'live', readings });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.segments.map((s) => s.id)).toEqual(['01-hook', '02-first', '03-second', '04-third', '05-fourth', '06-cta']);
    expect(plan.segments.every((s) => /^\d{2}-[a-z]+$/.test(s.id))).toBe(true);
    // 4公演は上限（32秒）に近いため、冒頭の読み上げから「推しサーチで探した、」を外す（3公演は付ける。下の M!LK）
    expect(plan.lines[0].text).toBe('Snow Manを最近好きになった人、過去のライブもチェックしてる？ライブDVD・Blu-ray4選！');
    expect(plan.lines[0].kana).toBe('すのーまんをさいきんすきになったひと、かこのらいぶもちぇっくしてる？らいぶでぃーぶいでぃー、ぶるーれいよんせん！');
    expect(plan.segments[0].title).toBe('Snow Manを\n最近好きになった人\n過去のライブもチェックしてる？\nライブDVD・Blu-ray 4選');
    expect(plan.segments.slice(1, 5).map((s) => s.label)).toEqual(['① LIVE 2019', '② LIVE 2020', '③ LIVE 2023「HERO」', '④ LIVE 2024']);
    expect(plan.segments[1].sub).toBe('2019年5月1日発売');
    expect(plan.lines[1]).toMatchObject({ text: '1本目、2019年1月1日の公演を収録', kana: 'いっぽんめ、にせんじゅうくねんいちがつついたちのこうえんをしゅうろく' });
    expect(plan.lines[4].text.startsWith('最後の1本、')).toBe(true);
    // 発売年を読むだけの台本にしない
    for (const l of plan.lines.slice(1, 5)) expect(l.text).not.toMatch(/^\D*\d{4}年発売$/);
    expect(plan.lines[5].text).toBe('気になったDVD・Blu-rayは、推しサーチでチェック！');
    expect(plan.title).toBe('Snow Man推し必見！ライブDVD・Blu-ray 4選');
    expect(plan.unresolved).toEqual([]);
    // 実画面型: 1公演5〜7秒・4公演でも32秒まで
    expect(plan.totalSeconds).toBeLessThanOrEqual(32);
    for (const s of plan.segments.filter((x) => x.kind === 'step')) {
      expect(s.slotSeconds).toBeGreaterThanOrEqual(5);
      expect(s.slotSeconds).toBeLessThanOrEqual(7);
    }
  });
  it('3つ（M!LK）は「3選」で、最後は「最後の1本、…」。約30秒（3公演）', () => {
    const plan = buildSitePlan({ templateId: 'site_live_history', target: target('group', 'M!LK', 'M!LK', FOUR.slice(0, 3)), cta: 'live', readings });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.lines[0].text).toBe('M!LKを最近好きになった人、過去のライブもチェックしてる？推しサーチで探した、ライブDVD・Blu-ray3選！');
    expect(plan.lines[0].kana).toContain('さんせん');
    expect(plan.segments.map((s) => s.id)).toEqual(['01-hook', '02-first', '03-second', '04-third', '05-cta']);
    expect(plan.lines[3].text).toBe('最後の1本、初回限定盤はディスク3枚組');
    expect(plan.totalSeconds).toBeGreaterThanOrEqual(24);
    expect(plan.totalSeconds).toBeLessThanOrEqual(31);
  });
  it('全画面型（fullscreen・2026-12-03 版）に戻すと、冒頭は従来の「{名前}推し必見！」', () => {
    const t = target('group', 'M!LK', 'M!LK', FOUR.slice(0, 3));
    const plan = buildSitePlan({ templateId: 'site_live_history', target: { ...t, liveHistory: { ...t.liveHistory!, layout: 'fullscreen' } }, cta: 'live', readings });
    if (!plan.ok) throw new Error('plan');
    expect(plan.lines[0].text).toBe('M!LK推し必見！ライブDVD・Blu-ray3選！');
    expect(plan.segments[0].title).toBe('M!LK推し必見！\nライブDVD・Blu-ray 3選\nあなたは何本持ってる？');
  });
  it('DVD だけの商品構成なら「ライブDVD」・締めも「気になったDVDは」', () => {
    const picks = [P('x', 'X', '2020-01-01', [DVD]), P('y', 'Y', '2021-01-01', [{ format: 'DVD', edition: '初回盤', spec: '2枚組' }, DVD])];
    const plan = buildSitePlan({ templateId: 'site_live_history', target: target('group', 'M!LK', 'M!LK', picks), cta: 'live', readings });
    if (!plan.ok) throw new Error('plan');
    expect(plan.segments[0].title).toContain('ライブDVD 2選');
    expect(plan.lines[plan.lines.length - 1].text).toBe('気になったDVDは、推しサーチでチェック！');
  });
  it('人物を選んだときは冒頭にグループ名を添える', () => {
    const plan = buildSitePlan({ templateId: 'site_live_history', target: target('person', '目黒蓮', 'Snow Man', FOUR), cta: 'live', readings });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.lines[0].text).toBe('目黒蓮を最近好きになった人、過去のライブもチェックしてる？ライブDVD・Blu-ray4選！');
    expect(plan.segments[0].sub).toBe('Snow Man');
  });
  it('セール・割引・価格・歴代紹介の文言を台本に入れない', () => {
    const plan = buildSitePlan({ templateId: 'site_live_history', target: target('group', 'Snow Man', 'Snow Man', FOUR), cta: 'live', readings });
    if (!plan.ok) throw new Error('plan');
    const all = [...plan.lines.flatMap((l) => [l.text, l.kana]), ...plan.segments.flatMap((s) => [s.title ?? '', s.sub ?? '', s.note ?? '', s.label ?? ''])].join('\n');
    for (const w of FORBIDDEN) expect(all).not.toContain(w);
  });
  it('紹介する商品が無いときは作らない', () => {
    const t = target('group', 'Snow Man', 'Snow Man', []);
    expect(buildSitePlan({ templateId: 'site_live_history', target: t, cta: 'live', readings }).ok).toBe(false);
    expect(buildSitePlan({ templateId: 'site_live_history', target: { ...t, live: null, liveHistory: null }, cta: 'live', readings }).ok).toBe(false);
  });
  it('区間の数は紹介する商品の数（1〜4）', () => {
    expect(siteStepsFor('site_live_history', 4)).toEqual(['first', 'second', 'third', 'fourth']);
    expect(siteStepsFor('site_live_history', 3)).toEqual(['first', 'second', 'third']);
    expect(siteStepsFor('site_live_history', 9)).toHaveLength(4);
    expect(siteStepsFor('site_live_history', 0)).toHaveLength(1);
  });
});

describe('締め・リンク・投稿文', () => {
  it('Instagram の締め: 「気になったDVD・Blu-rayは／推しサーチで商品・購入先を／チェック！」+「プロフィールのリンクから／チェック！」', () => {
    const plan = buildSitePlan({ templateId: 'site_live_history', target: target('group', 'Snow Man', 'Snow Man', FOUR), cta: 'live', readings });
    if (!plan.ok) throw new Error('plan');
    const last = plan.segments[plan.segments.length - 1];
    expect(last.title).toBe('気になったDVD・Blu-rayは\n推しサーチで商品・購入先を\nチェック！');
    expect(last.sub).toBe(LIVE_HISTORY_CTA_SUB);
    expect(last.sub).toBe('プロフィールのリンクから\nチェック！');
  });
  it('締めは固定の文だけ（profile/try/sale は使わない）。ほかのテンプレートは live を使えない', () => {
    expect(defaultSiteCtaKey('site_live_history')).toBe('live');
    expect(defaultSiteCtaKey('site_bf_live')).toBe('sale');
    expect(defaultSiteCtaKey('site_person_search')).toBe('profile');
    expect(siteCtaOf('site_live_history', 'live', null, { picks: FOUR })?.text).toBe(liveHistoryCta().text);
    expect(siteCtaOf('site_live_history', 'profile')).toBeNull();
    expect(siteCtaOf('site_live_history', 'sale')).toBeNull();
    expect(siteCtaOf('site_person_search', 'live')).toBeNull();
    expect(siteCtaOf('site_bf_live', 'live')).toBeNull();
    expect(buildSitePlan({ templateId: 'site_live_history', target: target('group', 'Snow Man', 'Snow Man', FOUR), cta: 'profile', readings }).ok).toBe(false);
  });
  it('推奨リンク先はグループのライブ映像の商品一覧ページ（UTM はサイト誘導リールと同じ）', () => {
    const links = buildSiteLinks('site_live_history', target('group', 'Snow Man', 'Snow Man', FOUR));
    expect(links.pageUrl).toBe('https://oshi-search.jp/groups/snowman/live');
    expect(links.utmUrl).toContain('utm_campaign=site_referral');
    expect(links.utmUrl).toContain('utm_content=site_live_history');
  });
  it('投稿文: 先頭に PR 表記、商品名・発売日・販売形態、セール・価格の文言なし', () => {
    const caption = buildSiteCaption({ templateId: 'site_live_history', title: 'Snow Man推し必見！ライブDVD・Blu-ray 4選', target: target('group', 'Snow Man', 'Snow Man', FOUR), cta: 'live' });
    expect(caption.split('\n')[0]).toBe('PR｜楽天アフィリエイト広告を含みます');
    expect(caption).toContain('01/04 LIVE 2019（2019年5月1日発売）');
    expect(caption).toContain('Blu-ray 初回限定盤（PHOTOBOOK付き）／Blu-ray 通常盤／DVD 通常盤');
    expect(caption).toContain('推しサーチで商品・購入先をチェック！');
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

describe('発売年の読み（残している関数）', () => {
  it('2000〜2099年', () => {
    expect(liveYearKana(2019)).toBe('にせんじゅうくねん');
    expect(liveYearKana(2024)).toBe('にせんにじゅうよねん');
    expect(liveYearKana(1999)).toBeNull();
  });
});

describe('商品画像（使う設定のときだけ）', () => {
  it('楽天の画像サーバーの https の URL だけ・サイズ指定を外す', () => {
    expect(liveVideoImageUrl('https://thumbnail.image.rakuten.co.jp/@0_mall/book/cabinet/1843/4988002921843_1_2.jpg?_ex=200x200')).toBe('https://thumbnail.image.rakuten.co.jp/@0_mall/book/cabinet/1843/4988002921843_1_2.jpg');
    expect(liveVideoImageUrl('http://thumbnail.image.rakuten.co.jp/a.jpg')).toBeNull();
    expect(liveVideoImageUrl('https://example.com/a.jpg')).toBeNull();
    expect(liveVideoImageUrl('')).toBeNull();
  });
  it('初期設定では画像を使わない（楽天の画像の利用許諾は未確認）', () => {
    expect(LIVE_HISTORY_SHOW_PRODUCT_IMAGES).toBe(false);
    expect(LIVE_HISTORY_RAKUTEN_IMAGE_RIGHTS).toBe('unverified');
    expect(pickLiveHistory([P('a', 'LIVE', '2019-05-01')])[0].imageUrl).toBeUndefined();
  });
  it('実画面型だけ: 公開ページの商品カードのジャケット画像を撮影画面の中で表示（2026-12-05。画像のダウンロード・加工はしない）。A案・B案の共通設定は変えない', async () => {
    const { LIVE_HISTORY_SCREEN_IMAGE_RIGHTS } = await import('../video-site-reel');
    expect(LIVE_HISTORY_SCREEN_IMAGE_RIGHTS).toBe('display');
    // A案・B案が使う共通の設定は従来どおり（画像を使わない）
    expect(LIVE_HISTORY_SHOW_PRODUCT_IMAGES).toBe(false);
    expect(LIVE_HISTORY_RAKUTEN_IMAGE_RIGHTS).toBe('unverified');
  });
});

describe('画像の利用許諾の区分', () => {
  it('許諾のある画像だけ URL と区分を一緒に持つ（区分の無い画像は使わない）', () => {
    const withRights = pickLiveHistory([{ ...P('a', 'LIVE', '2019-05-01'), imageUrl: 'https://thumbnail.image.rakuten.co.jp/a.jpg', imageRights: 'display' }]);
    expect(withRights[0]).toMatchObject({ imageUrl: 'https://thumbnail.image.rakuten.co.jp/a.jpg', imageRights: 'display' });
    const noRights = pickLiveHistory([{ ...P('a', 'LIVE', '2019-05-01'), imageUrl: 'https://thumbnail.image.rakuten.co.jp/a.jpg' }]);
    expect(noRights[0].imageUrl).toBeUndefined();
  });
});

describe('レイアウトの設定（画像の有無とは別）・画像と販売形態の一致', () => {
  it('標準は実画面型（2026-12-05〜。推しサーチの公開ページのスクリーンショットが主役）', () => {
    expect(LIVE_HISTORY_LAYOUT).toBe('screen');
  });
  it('imageOf は紹介する販売形態にある盤だけ持つ', () => {
    const base = { ...P('a', 'LIVE', '2019-05-01'), imageUrl: 'https://thumbnail.image.rakuten.co.jp/a.jpg', imageRights: 'display' as const };
    expect(pickLiveHistory([{ ...base, imageOf: { format: 'Blu-ray', edition: '通常盤' } }])[0].imageOf).toEqual({ format: 'Blu-ray', edition: '通常盤' });
    expect(pickLiveHistory([{ ...base, imageOf: { format: 'DVD', edition: '初回限定盤' } }])[0].imageOf).toBeUndefined();
  });
});

describe('長さの上限（2026-12-02 決定）', () => {
  it('D案（ライブDVD・Blu-ray紹介）だけ32秒・目安22〜31秒（2026-12-05 実画面型）、A案（推しグッズ5選）だけ30秒（2026-12-03 決定）。ほかのサイト誘導リールは24秒・目安15〜20秒のまま', async () => {
    const { siteMaxSecondsFor, siteTargetSecondsFor } = await import('../video-site-reel');
    expect(SITE_MAX_SECONDS).toBe(24);
    expect(siteMaxSecondsFor(LIVE_HISTORY_TEMPLATE_ID)).toBe(32);
    expect(siteTargetSecondsFor(LIVE_HISTORY_TEMPLATE_ID)).toEqual({ min: 22, max: 31 });
    expect(siteMaxSecondsFor('site_goods_pick')).toBe(30);
    expect(siteTargetSecondsFor('site_goods_pick')).toEqual({ min: 17, max: 28 });
    // 楽天スーパーSALE 推し活商品紹介は上限32秒（2026-12-04 変更。CapCut の読み上げに合わせて延ばす）・目安は18〜22秒程度のまま
    expect(siteMaxSecondsFor('oshi-rakuten-supersale-v1')).toBe(32);
    expect(siteTargetSecondsFor('oshi-rakuten-supersale-v1')).toEqual({ min: 17, max: 22 });
    for (const id of SITE_TEMPLATE_IDS.filter((x) => x !== LIVE_HISTORY_TEMPLATE_ID && x !== 'site_goods_pick' && x !== 'oshi-rakuten-supersale-v1')) {
      expect(siteMaxSecondsFor(id), id).toBe(24);
      expect(siteTargetSecondsFor(id), id).toEqual({ min: 15, max: 20 });
    }
  });
});

describe('作品ならではの特徴（掲載リストの highlights）', () => {
  it('登録した特徴は24文字以内・読みはひらがなだけ・盤を限る特徴は文にその盤を書く', async () => {
    const { LIVE_PERFORMANCES } = await import('../live-archive/catalog');
    const { nonReadableParts } = await import('../video-sonkamo-script');
    const withH = LIVE_PERFORMANCES.filter((p) => p.highlights?.length);
    expect(withH.length).toBeGreaterThan(0);
    for (const p of withH) {
      expect(p.highlightsCheckedAt, p.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      for (const h of p.highlights!) {
        expect(h.text.length, h.text).toBeLessThanOrEqual(24);
        expect(nonReadableParts(h.kana), h.kana).toEqual([]);
        for (const e of h.editions ?? []) expect(h.text.startsWith(`${e}は`), h.text).toBe(true);
      }
    }
  });

  it('Snow Man: 作品ごとに違う特徴を読む。紹介する盤に無い盤だけの特徴は読まない。登録の無い作品は従来どおり', async () => {
    const { liveHighlightOf } = await import('../video-site-reel');
    const FIRST_BD: LiveHistoryItem = { format: 'Blu-ray', edition: '初回盤' };
    expect(liveHighlightOf({ id: 'snowman-2021-mania', items: [BD, DVD] })?.text).toBe('通常盤はマルチアングル映像5曲を収録');
    expect(liveHighlightOf({ id: 'snowman-2021-mania', items: [FIRST_BD] })?.text).toBe('初回盤はツアーのドキュメンタリーを収録');
    expect(liveHighlightOf({ id: 'snowman-2022-labo', items: [FIRST_BD, BD] })?.text).toBe('初回盤は都市限定曲7曲とドキュメンタリー');
    expect(liveHighlightOf({ id: 'snowman-2022-labo', items: [BD, DVD] })?.text).toBe('通常盤はツアー初日と最終日のダイジェスト');
    expect(liveHighlightOf({ id: 'snowman-2023-idome', items: [DVD] })?.text).toBe('初のドームツアーを映像化');
    expect(liveHighlightOf({ id: 'snowman-2024-rays', items: [FIRST_BD] })?.text).toBe('自身初の5大ドームツアー、全35曲');
    expect(liveHighlightOf({ id: 'snowman-2021-mania', items: [{ format: 'DVD', edition: '初回限定盤' }] })).toBeNull();
    expect(liveHighlightOf({ id: 'a', items: [BD] })).toBeNull();
  });
});

describe('販売状況の扱い（2026-12-05: 過去のライブ映像を発掘・紹介する動画）', () => {
  it('在庫切れ・販売終了・リンク切れ・不一致・取り寄せ・予約だけ外し、未確認・期限切れは紹介する', async () => {
    const { liveIntroducible } = await import('../goods-pick/purchase');
    expect(liveIntroducible('available')).toBe(true);
    expect(liveIntroducible('unconfirmed')).toBe(true);
    expect(liveIntroducible('stale')).toBe(true);
    for (const st of ['sold_out', 'not_found', 'mismatched', 'backorder', 'preorder'] as const) expect(liveIntroducible(st), st).toBe(false);
  });
  it('購入できると確認できた公演を優先し、選んだ公演は発売日の古い順', async () => {
    const { pickLiveHistoryPreferring } = await import('../video-site-reel');
    const six = [P('a', 'A', '2018-01-01'), P('b', 'B', '2019-01-01'), P('c', 'C', '2020-01-01'), P('d', 'D', '2021-01-01'), P('e', 'E', '2022-01-01'), P('f', 'F', '2023-01-01')];
    // 購入できると確認できたのは E・F だけ → E・F を先に入れ、残り2つは未確認の古い順（A・B）
    expect(pickLiveHistoryPreferring(six, (p) => p.id === 'e' || p.id === 'f').map((p) => p.id)).toEqual(['a', 'b', 'e', 'f']);
    // 全部未確認でも選べる（未確認しかない場合も作れる）
    expect(pickLiveHistoryPreferring(six.slice(0, 3), () => false).map((p) => p.id)).toEqual(['a', 'b', 'c']);
    // 同じ公演名は1回だけ
    expect(pickLiveHistoryPreferring([P('a', 'A', '2018-01-01'), P('a2', 'A', '2018-02-01')], () => false)).toHaveLength(1);
  });
});

describe('スクリーンショットの取得だけのジョブ（2026-12-05・実画面型の管理画面の確認用）', () => {
  const base = {
    version: 1,
    siteSelection: { kind: 'group', name: 'M!LK' },
    cta: { key: 'live' },
    lines: [
      { id: '01-hook', text: 'a', kana: 'あ' },
      { id: '02-first', text: 'b', kana: 'い' },
      { id: '03-cta', text: 'c', kana: 'う' },
    ],
  };
  it('capturePreview: true だけ受け付け、音声とは一緒にしない', () => {
    expect(parseOshiSiteInput({ ...base, capturePreview: true }).capturePreview).toBe(true);
    expect(parseOshiSiteInput(base).capturePreview).toBeUndefined();
    expect(parseOshiSiteInput({ ...base, capturePreview: false }).capturePreview).toBeUndefined();
    expect(() => parseOshiSiteInput({ ...base, capturePreview: 'yes' })).toThrow(/スクリーンショット/);
    expect(() => parseOshiSiteInput({ ...base, capturePreview: true, audio: { sourceJobId: '00000000-0000-0000-0000-000000000000', wavUrl: 'https://x.public.blob.vercel-storage.com/a.wav', srtUrl: 'https://x.public.blob.vercel-storage.com/a.srt' } })).toThrow();
  });
});

describe('実画面型 v2（2026-12-05 改善案）: 短い冒頭・公演の魅力/特典/おすすめ', () => {
  it('公演紹介は公式で確認した videoPitches だけ・盤の条件が合うときだけ使う', async () => {
    const { liveVideoPitchOf, LIVE_HISTORY_SCREEN_STYLE, LIVE_HISTORY_SCREEN_V2_TIMING } = await import('../video-site-reel');
    expect(LIVE_HISTORY_SCREEN_STYLE).toBe(2);
    expect(LIVE_HISTORY_SCREEN_V2_TIMING.hookMax).toBeLessThanOrEqual(5.6);
    const items = (edition: '初回限定盤' | '通常盤') => [{ format: 'Blu-ray' as const, edition }];
    expect(liveVideoPitchOf({ id: 'milk-2022-next-winner', items: items('初回限定盤') })?.fan).toBe('写真も見たい人に');
    // 初回限定盤を紹介しないときは、初回限定盤の特典の文を使わない（盤を限らない文になる）
    expect(liveVideoPitchOf({ id: 'milk-2022-next-winner', items: items('通常盤') })?.fan).toBe('曲をたっぷり楽しみたい人に');
    expect(liveVideoPitchOf({ id: 'milk-2024-hero', items: items('通常盤') })?.chips).toContain('通常盤 メンバー5人のマルチアングル映像');
    expect(liveVideoPitchOf({ id: 'no-such', items: items('通常盤') })).toBeNull();
  });
  it('登録の確認: 公演は掲載リストにある・公式URL・確認日・根拠・読みはひらがな・長さ・盤の条件', async () => {
    const { LIVE_PERFORMANCES } = await import('../live-archive/catalog');
    const { LIVE_VIDEO_PITCHES } = await import('../live-archive/video-pitches');
    const { estimateSiteSeconds } = await import('../video-site-reel');
    const ids = new Set<string>();
    for (const e of LIVE_VIDEO_PITCHES) {
      const perf = LIVE_PERFORMANCES.find((p) => p.id === e.performanceId);
      expect(perf, e.performanceId).toBeTruthy();
      expect(ids.has(e.performanceId), `重複 ${e.performanceId}`).toBe(false);
      ids.add(e.performanceId);
      expect(e.sourceUrls.length).toBeGreaterThan(0);
      // 公式ページ（掲載リストの確認元と同じサイト）
      const hosts = [perf!.sourceUrl, perf!.highlightSourceUrl].filter(Boolean).map((u) => new URL(u!).host);
      for (const u of e.sourceUrls) expect(hosts, u).toContain(new URL(u).host);
      expect(e.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.evidence.length).toBeGreaterThan(0);
      expect(e.pitches.length).toBeGreaterThan(0);
      const editions = new Set(perf!.variants.map((v) => v.edition));
      for (const v of e.pitches) {
        expect(v.kana, v.text).toMatch(/^[\p{Script=Hiragana}ー、。！]+$/u);
        expect(v.short.kana, v.short.text).toMatch(/^[\p{Script=Hiragana}ー、。！]+$/u);
        expect(v.chips.length).toBeGreaterThan(0);
        expect(v.chips.length).toBeLessThanOrEqual(2);
        // 札の幅（全角1・半角0.6）。28文字ぶんまで（画面の幅に収まる大きさ）
        for (const c of v.chips) expect(Array.from(c).reduce((w, ch) => w + (/[\x20-\x7E]/.test(ch) ? 0.6 : 1), 0), c).toBeLessThanOrEqual(28);
        expect(Array.from(v.fan).length, v.fan).toBeLessThanOrEqual(16);
        for (const ed of v.editions ?? []) expect(editions.has(ed), `${e.performanceId} ${ed}`).toBe(true);
        // 盤を限った特典の文は、その盤の名前を含む（紹介する盤と一致させる）
        if (v.editions) expect(v.editions.some((ed) => v.text.includes(ed)), v.text).toBe(true);
        // 長さ（CapCut の実際の読み上げ＝見積もり×1.25。2026-12-05 の音声で確認）: 3公演までの文（「1本目、」込み）は見積もり5.1秒まで・
        // 4公演の短い文（「ラスト、」込み）は3.65秒まで（冒頭・締めと合わせて31秒以内。読み上げを急がせない）
        expect(estimateSiteSeconds(`いっぽんめ、${v.kana}`), v.text).toBeLessThanOrEqual(5.1);
        expect(estimateSiteSeconds(`らすと、${v.short.kana}`), v.short.text).toBeLessThanOrEqual(3.65);
      }
    }
    // M!LK・Snow Man・SixTONES の掲載中の公演はすべて登録済み
    for (const p of LIVE_PERFORMANCES.filter((x) => ['M!LK', 'Snow Man', 'SixTONES'].includes(x.groupName))) expect(ids.has(p.id), p.id).toBe(true);
  });
});


// ── 全グループ対応（2026-12-22）─────────────────────────────────────────
import { hasLiveArchive, isVideoLiveItem, liveHistoryGroupsForPerson } from '@/lib/live-archive/core';
import { LIVE_ARCHIVE_PERFORMANCES } from '@/lib/live-archive/catalog-groups';

describe('ライブDVD・Blu-ray紹介の全グループ対応', () => {
  const v2Target = (name: string, picks: LiveHistoryPick[]): SiteTarget => {
    const t = target('group', name, name, picks);
    return { ...t, liveHistory: { ...t.liveHistory!, layout: 'screen', screenStyle: 2 } };
  };

  it('対象グループは掲載リストから決まる（グループ名をコードに持たない）。人物は現在の所属のうち公演があるグループだけ', () => {
    for (const g of ['乃木坂46', '櫻坂46', '日向坂46', '＝LOVE', 'FANTASTICS', 'M!LK', 'Snow Man', 'SixTONES']) expect(hasLiveArchive(g)).toBe(true);
    expect(hasLiveArchive('存在しないグループ')).toBe(false);
    expect(liveHistoryGroupsForPerson(['存在しないグループ', '日向坂46', '日向坂46', '乃木坂46'])).toEqual(['日向坂46', '乃木坂46']);
  });

  it('動画で扱う商品は掲載リストの盤すべて（完全生産限定盤 等・盤の明記なしも除かない）', () => {
    const base = { productId: 'x', productNumber: '1', href: 'https://books.rakuten.co.jp/rb/1/', imageUrl: '', price: null, priceDateLabel: null };
    expect(isVideoLiveItem({ ...base, format: 'Blu-ray', edition: '完全生産限定盤' })).toBe(true);
    expect(isVideoLiveItem({ ...base, format: 'DVD' })).toBe(true);
    const editions = new Set(LIVE_ARCHIVE_PERFORMANCES.flatMap((p) => p.variants.map((v) => v.edition ?? null)));
    expect(editions.has('完全生産限定盤')).toBe(true);
    expect(editions.has(null)).toBe(true);
  });

  it('盤の明記が無い商品は形式だけを表示し、「〇〇盤は」と読まない。完全生産限定盤 等の読みはひらがな', () => {
    expect(liveItemLabel({ format: 'DVD' })).toBe('DVD');
    expect(liveItemLabel({ format: 'Blu-ray', spec: 'DAY1' })).toBe('Blu-ray（DAY1）');
    expect(liveItemLabel({ format: 'Blu-ray', edition: '完全生産限定盤', spec: 'DAY1 & DAY2' })).toBe('Blu-ray 完全生産限定盤（DAY1 & DAY2）');
    const noEdition = liveFeatureOf({ items: [{ format: 'DVD', spec: '3枚組・Photobook付き' }], releaseDate: '2020-01-29' }, new Set());
    expect(noEdition.kind).toBe('release');
    const limited = liveFeatureOf({ items: [{ format: 'Blu-ray', edition: '完全生産限定盤', spec: '3枚組' }, { format: 'DVD' }], releaseDate: '2021-03-24' }, new Set());
    expect(limited).toEqual({ kind: 'discs', text: '完全生産限定盤はディスク3枚組', kana: 'かんぜんせいさんげんていばんはでぃすくさんまいぐみ' });
  });

  it('上限（32秒）に近いときだけ、公演紹介の登録が無い公演の文を短くする（確認済みの事実だけ）', () => {
    expect(liveFeatureShortOf({ kind: 'release', text: '', kana: '' }, { releaseDate: '2017-03-22' })).toEqual({ text: '2017年発売のライブ映像', kana: 'にせんじゅうななねんはつばいのらいぶえいぞう' });
    expect(liveFeatureShortOf({ kind: 'recorded', text: '', kana: '' }, { releaseDate: '2020-01-15', recorded: '2019年7月21日 横浜アリーナ公演' })).toEqual({ text: '横浜アリーナ公演を収録', kana: 'よこはまありーなこうえんをしゅうろく' });
    expect(liveFeatureShortOf({ kind: 'recorded', text: '', kana: '' }, { releaseDate: '2022-02-16', recorded: '2021年11月5日公演' })).toBeNull();
    const four = ['2018-12-12', '2020-01-15', '2021-02-24', '2022-01-12'].map((d, i) => P(`kp-${i}`, `LIVE ${d}`, d, [{ format: 'Blu-ray', edition: '初回限定盤' }, { format: 'DVD', edition: '通常盤' }]));
    const t = v2Target('King & Prince', four);
    const plan = buildSitePlan({ templateId: 'site_live_history', target: t, cta: 'live', readings: { fixed: {}, registered: {} } });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    const total = plan.segments.length;
    expect(total).toBe(6);
    // 4公演では「N本目、」を読まず、最後は「ラスト、」（公演紹介の札がある公演と同じ）
    expect(plan.lines[4].text.startsWith('ラスト、')).toBe(true);
    expect(plan.lines.slice(1, 4).every((l) => !/本目、/.test(l.text))).toBe(true);
  });

  it('投稿文のグループ名のタグは、タグに使えない記号が残る名前（＝LOVE・BE:FIRST）では付けない。従来のグループは同じ', () => {
    const one = [P('x', 'LIVE', '2020-01-01', [DVD])];
    expect(buildLiveHistoryCaption('t', target('group', '＝LOVE', '＝LOVE', one))).not.toMatch(/#＝|#=/);
    expect(buildLiveHistoryCaption('t', target('group', 'BE:FIRST', 'BE:FIRST', one))).not.toMatch(/#BE:?FIRST/);
    expect(buildLiveHistoryCaption('t', target('group', 'M!LK', 'M!LK', one))).toMatch(/ #MLK$/);
    expect(buildLiveHistoryCaption('t', target('group', 'Snow Man', 'Snow Man', one))).toMatch(/ #SnowMan$/);
    expect(buildLiveHistoryCaption('t', target('group', 'King & Prince', 'King & Prince', one))).toMatch(/ #KingPrince$/);
  });

  it('管理画面の説明文は3グループに限定しない', () => {
    expect(SITE_TEMPLATE_SPECS.site_live_history.guide).not.toMatch(/M!LK・Snow Man・SixTONES/);
    expect(SITE_TEMPLATE_SPECS.site_live_history.guide).toMatch(/すべてのグループ/);
  });
});
