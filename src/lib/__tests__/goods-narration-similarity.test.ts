import { describe, expect, it } from 'vitest';
import { chooseDistinctNarrations, isSimilarNarration, isStrongSimilarNarration, narrationKey } from '@/lib/goods-pick/narration-similarity';
import { goodsPickShortfall } from '@/lib/goods-pick/shortfall';
import type { GoodsPickCandidate } from '@/lib/goods-pick/core';
import { buildSitePlan, defaultSiteCtaKey, type GoodsPickItem, type SiteTarget } from '@/lib/video-site-reel';

// 推しグッズ5選・発見3選: 似た紹介文を続けない（narration-similarity.ts）・自動選定が上限に満たない理由（shortfall.ts）
// 2026-12-24 なにわ男子 推しグッズ4選の CapCut 音声で、「なにわ男子のBlu-ray付きのCD」→「Blu-ray付きのCD」と続き、
// 自動字幕が2回目の「付きのシーディー」を書き起こさず対応付けが止まった（03-second 0.38）ケースの再発防止

const P = (text: string, kana: string) => ({ text, kana });

describe('似た紹介文の判定', () => {
  it('片方がもう片方に含まれる文・同じ表記・同じ読みは似た文', () => {
    expect(isSimilarNarration(P('なにわ男子のBlu-ray付きのCD', 'なにわだんしのぶるーれいつきのしーでぃー'), P('Blu-ray付きのCD', 'ぶるーれいつきのしーでぃー'))).toBe(true);
    expect(isSimilarNarration(P('写真集', 'しゃしんしゅう'), P('写真集', 'しゃしんしゅう'))).toBe(true);
    expect(isSimilarNarration(P('CD・アルバム', 'しーでぃー・あるばむ'), P('ＣＤアルバム', 'シーディーアルバム'))).toBe(true);
  });
  it('形式だけが違う同じ作品の紹介（Blu-ray BOX と DVD-BOX）は読みがほとんど同じなので似た文', () => {
    expect(
      isSimilarNarration(
        P('なにわ男子全員出演ドラマのBlu-ray BOX', 'なにわだんしぜんいんしゅつえんどらまのぶるーれいぼっくす'),
        P('なにわ男子全員出演ドラマのDVD-BOX', 'なにわだんしぜんいんしゅつえんどらまのでぃーぶいでぃーぼっくす'),
      ),
    ).toBe(true);
  });
  it('種類の違う紹介（Blu-ray付きのCD と DVD付きのCD・写真集と映像作品）は似た文としない', () => {
    expect(isSimilarNarration(P('Blu-ray付きのCD', 'ぶるーれいつきのしーでぃー'), P('DVD付きのCD', 'でぃーぶいでぃーつきのしーでぃー'))).toBe(false);
    expect(isSimilarNarration(P('写真集', 'しゃしんしゅう'), P('映像作品', 'えいぞうさくひん'))).toBe(false);
    expect(isSimilarNarration(P('なにわ男子のCD・アルバム', 'なにわだんしのしーでぃー・あるばむ'), P('なにわ男子のBlu-ray付きのCD', 'なにわだんしのぶるーれいつきのしーでぃー'))).toBe(false);
  });
  it('読みの比較は記号・空白・カタカナ/ひらがなの違いを無視する', () => {
    expect(narrationKey('ブルーレイ、つきの　シーディー！')).toBe('ぶるーれいつきのしーでぃー');
  });
  it('強く似た文（同じ・片方に含まれる）と、読みがほとんど同じだけの文を分ける', () => {
    expect(isStrongSimilarNarration(P('なにわ男子のBlu-ray付きのCD', 'なにわだんしのぶるーれいつきのしーでぃー'), P('Blu-ray付きのCD', 'ぶるーれいつきのしーでぃー'))).toBe(true);
    expect(
      isStrongSimilarNarration(
        P('なにわ男子全員出演ドラマのBlu-ray BOX', 'なにわだんしぜんいんしゅつえんどらまのぶるーれいぼっくす'),
        P('なにわ男子全員出演ドラマのDVD-BOX', 'なにわだんしぜんいんしゅつえんどらまのでぃーぶいでぃーぼっくす'),
      ),
    ).toBe(false);
  });
});

const O = (text: string, kana: string, level: 1 | 2 | 3) => ({ text, kana, level });

describe('紹介文の組み合わせの選び方（chooseDistinctNarrations）', () => {
  it('似た文が無ければ、各商品の最初の候補（情報の一番多い文）のまま', () => {
    expect(chooseDistinctNarrations([[O('ソロ写真集', 'そろしゃしんしゅう', 2), O('写真集', 'しゃしんしゅう', 1)], [O('DVD付きのCD', 'でぃーぶいでぃーつきのしーでぃー', 2), O('CD・アルバム', 'しーでぃー、あるばむ', 1)]])).toEqual([0, 0]);
  });
  it('片方に含まれる文が続くときは、情報の少ない方を替える（曲名つきの文を残し、先の商品を名前つきの同じ情報の文に替える）', () => {
    const first = [O('DVD付きのCD', 'でぃーぶいでぃーつきのしーでぃー', 2), O('乃木坂46のDVD付きのCD', 'のぎざかふぉーてぃーしっくすのでぃーぶいでぃーつきのしーでぃー', 2), O('CD・アルバム', 'しーでぃー、あるばむ', 1)];
    const second = [O('「ガールズルール」、DVD付きのCD', 'がーるずるーる、でぃーぶいでぃーつきのしーでぃー', 2), O('DVD付きのCD', 'でぃーぶいでぃーつきのしーでぃー', 2), O('CD・アルバム', 'しーでぃー、あるばむ', 1)];
    expect(chooseDistinctNarrations([first, second])).toEqual([1, 0]);
  });
  it('なにわ男子の構成: どちらも同じ「Blu-ray付きのCD」しか無ければ、種類の名前は最終手段として片方だけ', () => {
    const a = [O('なにわ男子のBlu-ray付きのCD', 'なにわだんしのぶるーれいつきのしーでぃー', 2), O('Blu-ray付きのCD', 'ぶるーれいつきのしーでぃー', 2), O('なにわ男子のCD・アルバム', 'なにわだんしのしーでぃー、あるばむ', 1), O('CD・アルバム', 'しーでぃー、あるばむ', 1)];
    const r = chooseDistinctNarrations([a, a]);
    expect(r[0]).toBe(0);
    expect(a[r[1]].level).toBe(1);
  });
  it('読みがほとんど同じだけの文（公式の特徴どうし）は、情報を減らしてまでは避けない', () => {
    const a = [O('7枚目のシングル、2022年7月発売', 'ななまいめのしんぐる、にせんにじゅうにねんしちがつはつばい', 3), O('CD・アルバム', 'しーでぃー、あるばむ', 1)];
    const b = [O('6枚目のシングル、2022年3月発売', 'ろくまいめのしんぐる、にせんにじゅうにねんさんがつはつばい', 3), O('CD・アルバム', 'しーでぃー、あるばむ', 1)];
    expect(chooseDistinctNarrations([a, b])).toEqual([0, 0]);
    // 同じ情報量の別の文があればそちらで避ける
    const b2 = [b[0], O('Snow ManのDVD付きのCD', 'すのーまんのでぃーぶいでぃーつきのしーでぃー', 2), O('2022年のドラマ', 'にせんにじゅうにねんのどらま', 3)];
    expect(chooseDistinctNarrations([a, b2])).toEqual([0, 2]);
  });
  it('曲名どうしの読みが近くても（「なにもの」「ピース」）、曲名は外さない', () => {
    const a = [O('「なにもの」、DVD付きのCD', 'なにもの、でぃーぶいでぃーつきのしーでぃー', 2), O('Number_iのDVD付きのCD', 'なんばーあいのでぃーぶいでぃーつきのしーでぃー', 2)];
    const b = [O('「ピース」、DVD付きのCD', 'ぴーす、でぃーぶいでぃーつきのしーでぃー', 2), O('King & PrinceのDVD付きのCD', 'きんぐあんどぷりんすのでぃーぶいでぃーつきのしーでぃー', 2)];
    expect(chooseDistinctNarrations([a, b])).toEqual([0, 0]);
  });
});

const goodsTarget = (name: string, picks: GoodsPickItem[]): SiteTarget => ({
  kind: 'group',
  name,
  pagePath: `/groups/${encodeURIComponent(name)}`,
  goodsPick: { picks, showProductImages: false, showPrice: false, prLabel: 'PR｜楽天アフィリエイト広告を含みます', layout: 'fullscreen' },
});

describe('推しグッズ5選の台本: 似た文を続けない', () => {
  // なにわ男子 推しグッズ4選（2026-12-24 ジョブ 5aece72b）と同じ構成: CD＋Blu-ray のCD 2件・同じドラマの Blu-ray BOX と DVD-BOX
  const work = { kind: 'tv' as const, year: null, cast: ['大橋和也', '長尾謙杜'], castAll: true };
  const picks: GoodsPickItem[] = [
    { id: 'n1', title: '【先着特典】Moonlit (初回限定盤2 CD＋Blu-ray)(お月さま型 むぎゅっと缶バッジ)', category: 'CD・アルバム', url: 'https://books.rakuten.co.jp/rb/18788649/', relation: 'グループの作品' },
    { id: 'n2', title: 'HARD WORK (初回限定盤1 CD＋Blu-ray)', category: 'CD・アルバム', url: 'https://books.rakuten.co.jp/rb/18500508/', relation: 'グループの作品' },
    { id: 'n3', title: '【先着特典】メンズ校 Blu-ray BOX（5枚組）【Blu-ray】', category: '映像作品（DVD・Blu-ray）', url: 'https://books.rakuten.co.jp/rb/16529396/', relation: 'グループの作品', work },
    { id: 'n4', title: '【先着特典】メンズ校 DVD BOX（5枚組）', category: '映像作品（DVD・Blu-ray）', url: 'https://books.rakuten.co.jp/rb/16529397/', relation: 'グループの作品', work },
  ];
  const readings = { fixed: { なにわ男子: 'なにわだんし' }, registered: {} };

  it('なにわ男子の構成: 2件目のCDは「Blu-ray付きのCD」にせず、続く2文が似ていない', () => {
    const plan = buildSitePlan({ templateId: 'site_goods_pick', target: goodsTarget('なにわ男子', picks), cta: 'goods', readings });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    const steps = plan.lines.slice(1, -1);
    expect(steps[0].text).toBe('なにわ男子のBlu-ray付きのCD');
    expect(steps[1].text).not.toBe('Blu-ray付きのCD');
    const bodies = steps.map((l) => ({ text: l.text.replace(/^最後は、/, ''), kana: l.kana.replace(/^さいごは、/, '') }));
    for (let i = 1; i < bodies.length; i++) expect(isSimilarNarration(bodies[i - 1], bodies[i]), `${bodies[i - 1].text} / ${bodies[i].text}`).toBe(false);
    // 確認済みの情報（商品名に明記された語・種類・作品データの出演）だけ。商品名・推測の言葉は読まない
    for (const l of steps) expect(l.text).not.toMatch(/Moonlit|HARD WORK|メンズ校|初回限定|特典/);
  });
  it('似た文が無い構成（種類が全部違う）は従来と同じ台本', () => {
    const various: GoodsPickItem[] = (['CD・アルバム', '写真集', '映像作品（DVD・Blu-ray）', '書籍・雑誌'] as const).map((category, i) => ({ id: `v${i}`, title: `商品${i + 1}`, category, url: `https://books.rakuten.co.jp/rb/${i}/` }));
    const plan = buildSitePlan({ templateId: 'site_goods_pick', target: { ...goodsTarget('M!LK', various), kind: 'person', name: '佐野勇斗', pagePath: '/person/x' }, cta: 'goods', readings: { fixed: { 佐野勇斗: 'さのはやと' }, registered: {} } });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.lines.slice(1, -1).map((l) => l.text)).toEqual(['CD・アルバム', '写真集', '映像作品', '最後は、書籍・雑誌']);
  });
});

describe('自動選定が上限に満たない理由', () => {
  let n = 0;
  const cand = (over: Partial<GoodsPickCandidate>): GoodsPickCandidate =>
    ({ id: `c${++n}`, title: `商品${n}`, category: 'CD・アルバム', url: `https://books.rakuten.co.jp/rb/${n}/`, trust: 'verified', official: 'official', strength: 'strong', member: null, ...over }) as GoodsPickCandidate;
  const rules = { perCategory: 2, memberItems: 2, onePerMember: true };

  it('上限まで選べていれば null', () => {
    const all = Array.from({ length: 5 }, () => cand({}));
    expect(goodsPickShortfall(all, () => 'available', all, 5, rules)).toBeNull();
  });
  it('なにわ男子の構成: 種類ごとの上限・販売状況の除外・自動選定の対象外を、件数つきで説明する', () => {
    const cds = Array.from({ length: 7 }, () => cand({ category: 'CD・アルバム' }));
    const videos = Array.from({ length: 2 }, () => cand({ category: '映像作品（DVD・Blu-ray）' }));
    const mags = Array.from({ length: 3 }, () => cand({ category: '書籍・雑誌', strength: 'member', member: '道枝駿佑' }));
    const photos = Array.from({ length: 2 }, () => cand({ category: '写真集', strength: 'member', trust: 'unverified' as GoodsPickCandidate['trust'] }));
    const all = [...cds, ...videos, ...mags, ...photos];
    const status = (c: GoodsPickCandidate) => (mags.includes(c) ? (c === mags[0] ? 'stale' : 'unconfirmed') : 'available');
    const auto = [cds[0], cds[1], videos[0], videos[1]];
    const r = goodsPickShortfall(all, status, auto, 5, rules);
    expect(r).not.toBeNull();
    expect(r!.picked).toBe(4);
    expect(r!.max).toBe(5);
    expect(r!.reasons[0]).toBe('購入できると確認済みで、自動選定の対象になる商品は9件です（CD・アルバム 7件・映像作品（DVD・Blu-ray） 2件）。');
    expect(r!.reasons).toContain('「CD・アルバム」は同じ種類から2件までのため、残りの5件は選んでいません。');
    expect(r!.reasons.some((x) => x.startsWith('購入できると確認できないため選べない商品が3件あります（販売状況の確認が古い（期限切れ） 1件・販売状況が不明（未確認） 2件。種類: 書籍・雑誌 3件）'))).toBe(true);
    expect(r!.reasons.some((x) => x.startsWith('購入できる商品のうち2件は自動選定の対象外です（正規流通を確認できない 2件。種類: 写真集 2件）'))).toBe(true);
  });
  it('メンバー個人の商品の上限で選ばなかった商品', () => {
    const groupItems = [cand({ category: 'CD・アルバム' }), cand({ category: '写真集' })];
    const members = [cand({ category: '書籍・雑誌', strength: 'member', member: 'A' }), cand({ category: 'カレンダー', strength: 'member', member: 'B' }), cand({ category: '関連グッズ', strength: 'member', member: 'C' })];
    const r = goodsPickShortfall([...groupItems, ...members], () => 'available', [...groupItems, members[0], members[1]], 5, rules);
    expect(r!.picked).toBe(4);
    expect(r!.reasons).toContain('メンバー個人の商品は合計2件まで（1人1件）のため、1件は選んでいません。');
    // 種類ごとの上限・販売状況・対象外に当たらなければ、その理由は出さない
    expect(r!.reasons).toHaveLength(2);
  });
});

describe('推しグッズ発見3選: 区別して紹介できない商品があるとき（2026-12-25 日向坂46・櫻坂46のメンバー25人で落ちていた不具合）', () => {
  // 正源司陽子さんの自動選定と同じ構成: 特徴の登録が無い映像作品2件（紹介文は「映像作品」だけ）＋CD
  const picks: GoodsPickItem[] = [
    { id: 'd1', title: '〜日向坂で会いましょう〜加藤史帆のバーベキューで会いましょう(初回仕様限定盤)【Blu-ray】', category: '映像作品（DVD・Blu-ray）', url: 'https://books.rakuten.co.jp/rb/1/' },
    { id: 'd2', title: '〜日向坂で会いましょう〜金村美玖のオードリーに合いましょう(初回仕様限定盤)【Blu-ray】', category: '映像作品（DVD・Blu-ray）', url: 'https://books.rakuten.co.jp/rb/2/' },
    { id: 'd3', title: '月と星が踊るMidnight (初回仕様限定盤 TYPE-A CD＋Blu-ray)', category: 'CD・アルバム', url: 'https://books.rakuten.co.jp/rb/3/' },
  ];
  const target = (items: GoodsPickItem[]): SiteTarget => ({ kind: 'person', name: '正源司陽子', pagePath: '/person/x', goodsDiscovery: { ...goodsTarget('x', items).goodsPick! } }) as SiteTarget;
  const readings = { fixed: { 正源司陽子: 'しょうげんじようこ' }, registered: {} };

  it('落ちずに、作れない理由（どの商品が・なぜ）を返す', () => {
    const plan = buildSitePlan({ templateId: 'site_goods_discovery', target: target(picks), cta: defaultSiteCtaKey('site_goods_discovery'), readings });
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.missing).toHaveLength(1);
    expect(plan.missing[0]).toMatch(/^1件目「〜日向坂で会いましょう〜加藤史帆のバーベキューで会いましょう.*」と2件目「.*」は、確認できた情報.*区別できず、どちらも「映像作品」になります。/);
    expect(plan.missing[0]).toMatch(/別の種類の商品に替えるか、商品の特徴/);
  });
  it('区別できる商品にすれば作れる（同じ文は読まない）', () => {
    const plan = buildSitePlan({ templateId: 'site_goods_discovery', target: target([picks[0], { ...picks[2] }, { id: 'p1', title: '写真集', category: '写真集', url: 'https://books.rakuten.co.jp/rb/4/' }]), cta: defaultSiteCtaKey('site_goods_discovery'), readings });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    const steps = plan.lines.slice(1, -1).map((l) => l.text);
    expect(steps).toEqual(['まずは、映像作品', '次は、Blu-ray付きのCD', '最後は、写真集']);
  });
});
