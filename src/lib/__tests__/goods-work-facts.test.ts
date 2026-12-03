import { describe, expect, it } from 'vitest';
import { goodsVideoWorkName, matchGoodsWork, type GoodsWorkRow } from '../goods-pick/work-facts';
import { goodsNarrationOptions, goodsNarrationRichness, goodsReadableName, goodsWorkNarrations } from '../goods-pick/narration';
import { nonReadableParts } from '../video-sonkamo-script';

const SNOW = ['岩本照', '深澤辰哉', 'ラウール', '渡辺翔太', '向井康二', '阿部亮平', '目黒蓮', '宮舘涼太', '佐久間大介'];
const rows: GoodsWorkRow[] = [
  ...SNOW.map((p) => ({ id: '1', personName: p, title: '映画 おそ松さん', type: 'movie', releaseYear: 2022 })),
  { id: '2', personName: '向井康二', title: '映画 おそ松さん 人類クズ化計画!!!!!?', type: 'movie', releaseYear: 2026 },
  { id: '3', personName: '目黒蓮', title: 'silent', type: 'tv', releaseYear: 2022 },
  { id: '4', personName: '目黒蓮', title: 'トリリオンゲーム', type: 'tv', releaseYear: 2023 },
  { id: '5', personName: '目黒蓮', title: '劇場版 トリリオンゲーム', type: 'movie', releaseYear: 2025 },
];

describe('推しグッズの映像作品と作品データの結びつけ（推測しない）', () => {
  it('商品名から作品名を取り出す', () => {
    expect(goodsVideoWorkName('映画「おそ松さん」 DVD通常版')).toMatchObject({ name: 'おそ松さん', movieOnly: true });
    expect(goodsVideoWorkName('【先着特典】silent -ディレクターズカット版ー Blu-ray BOX【Blu-ray】(抽選キャンペーン応募シリアルコード(後日配信))')?.name).toBe('silent');
    expect(goodsVideoWorkName('【先着特典】劇場版『トリリオンゲーム』 豪華版【Blu-ray】')).toMatchObject({ name: 'トリリオンゲーム', movieOnly: true });
  });

  it('作品名が完全に一致する公開中の作品だけ。続編・別の種類は結びつけない', () => {
    expect(matchGoodsWork('映画「おそ松さん」 DVD通常版', rows, SNOW, true)).toEqual({ kind: 'movie', year: 2022, cast: SNOW, castAll: true });
    expect(matchGoodsWork('映画「おそ松さん」 超豪華コンプリートBOX【Blu-ray】', rows, ['目黒蓮'], false)).toEqual({ kind: 'movie', year: 2022, cast: ['目黒蓮'], castAll: false });
    expect(matchGoodsWork('映画「おそ松さん 人類クズ化計画!!!!!?」 DVD', rows, SNOW, true)).toEqual({ kind: 'movie', year: 2026, cast: ['向井康二'], castAll: false });
    expect(matchGoodsWork('silent -ディレクターズカット版ー Blu-ray BOX', rows, ['目黒蓮'], false)).toMatchObject({ kind: 'tv', year: 2022 });
    // 「劇場版」とあれば映画だけ。無ければドラマと映画の両方に一致するので結びつけない
    expect(matchGoodsWork('劇場版『トリリオンゲーム』 豪華版【Blu-ray】', rows, ['目黒蓮'], false)).toMatchObject({ kind: 'movie', year: 2025 });
    expect(matchGoodsWork('トリリオンゲーム Blu-ray BOX', rows, ['目黒蓮'], false)).toBeNull();
    // 対象が出演していない・前方一致だけ
    expect(matchGoodsWork('映画「おそ松さん」 DVD通常版', rows, ['渡邉美穂'], false)).toBeNull();
    expect(matchGoodsWork('映画「おそ松」 DVD', rows, SNOW, true)).toBeNull();
  });

  it('年の違う同じ名前の作品は結びつけない', () => {
    const r = [...rows, { id: '9', personName: '目黒蓮', title: 'silent', type: 'tv', releaseYear: 2010 }];
    expect(matchGoodsWork('silent Blu-ray BOX', r, ['目黒蓮'], false)).toBeNull();
  });

  it('紹介文: 出演と公開年（24文字以内・ひらがなの読み）。登録した特徴があればそちらが先', () => {
    const cast = { text: 'Snow Man全員出演', kana: 'すのーまんぜんいんしゅつえん' };
    expect(goodsWorkNarrations({ kind: 'movie', year: 2022 }, cast, '映画「おそ松さん」 DVD通常版').map((o) => o.text)).toEqual(['Snow Man全員出演、2022年公開の映画', 'Snow Man全員出演の映画']);
    expect(goodsWorkNarrations({ kind: 'movie', year: 2022 }, cast, '映画「おそ松さん」 超豪華コンプリートBOX【Blu-ray】')[0].text).toBe('Snow Man全員出演映画のコンプリートBOX');
    const meguro = goodsWorkNarrations({ kind: 'tv', year: 2022 }, { text: '目黒蓮出演', kana: 'めぐろれんしゅつえん' }, 'silent -ディレクターズカット版ー Blu-ray BOX');
    expect(meguro[0].text).toBe('目黒蓮出演ドラマのBlu-ray BOX');
    for (const o of meguro) {
      expect(o.text.length).toBeLessThanOrEqual(24);
      expect(nonReadableParts(o.kana), o.kana).toEqual([]);
    }
    const item = { id: 'dv-18221363', title: 'x', category: '映像作品（DVD・Blu-ray）' as const, work: { kind: 'movie' as const, year: 2022 } };
    expect(goodsNarrationOptions(item, null, { cast })[0].text).toBe('自身初の5大ドームツアー、全35曲');
    expect(goodsNarrationOptions({ ...item, id: 'dv-1' }, null, { cast })[0].text).toBe('Snow Man全員出演、2022年公開の映画');
    expect(goodsNarrationRichness({ id: 'dv-1', title: '映画「x」 DVD', category: '映像作品（DVD・Blu-ray）', work: { cast: ['目黒蓮'] } })).toBe(2);
  });

  it('CDの名前は読みがあるときだけ（読みの判定は呼び出し側）', () => {
    expect(goodsReadableName('ブラザービート (初回盤A CD＋DVD) (特典なし)', 'CD・アルバム')).toBe('ブラザービート');
    expect(goodsReadableName('映画「おそ松さん」 DVD通常版', '映像作品（DVD・Blu-ray）')).toBeNull();
    const o = goodsNarrationOptions({ id: 'cd-1', title: 'ブラザービート (初回盤A CD＋DVD) (特典なし)', category: 'CD・アルバム', feature: '初回盤A・CD＋DVD' }, null, { named: { text: 'ブラザービート', kana: 'ぶらざーびーと' } });
    expect(o[0]).toMatchObject({ text: '「ブラザービート」、DVD付きのCD', level: 2 });
    expect(nonReadableParts(o[0].kana)).toEqual([]);
  });
});
