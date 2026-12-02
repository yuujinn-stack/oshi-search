import { describe, expect, it } from 'vitest';
import { goodsNarrationOptions, goodsNarrationRichness, goodsRegisteredHighlight, goodsTitlePhrase } from '../goods-pick/narration';
import { GOODS_HIGHLIGHTS } from '../goods-pick/highlights';
import { nonReadableParts } from '../video-sonkamo-script';

describe('推しグッズ（A案・B案）の商品ごとの紹介文', () => {
  it('商品名に明記された語から、種類ごとの言葉（実際の商品名）', () => {
    expect(goodsTitlePhrase('Love with Snow Man 目黒蓮 Solo Photo Report', '写真集')?.text).toBe('ソロ写真集');
    expect(goodsTitlePhrase('新装版Snow Manソロコレクション目黒蓮', '写真集')?.text).toBe('新装版のソロ写真集');
    expect(goodsTitlePhrase('Snow Man 目黒蓮 Photo Story 2', '写真集')?.text).toBe('フォトストーリーの写真集');
    expect(goodsTitlePhrase('BARFOUT! バァフアウト! 2025年2月号 FEBRUARY 2025 VOLUME 353　目黒 蓮（Snow Man）', '書籍・雑誌')).toEqual({ text: '2025年2月号の雑誌', kana: 'にせんにじゅうごねんにがつごうのざっし' });
    expect(goodsTitlePhrase('RAYS (初回盤A CD＋2DVD) (特典なし)', 'CD・アルバム')?.text).toBe('DVD2枚付きのCD');
    expect(goodsTitlePhrase('音故知新 (初回盤A CD＋Blu-ray) (特典なし)', 'CD・アルバム')?.text).toBe('Blu-ray付きのCD');
    expect(goodsTitlePhrase('THE BEST 2020 - 2025 (通常盤) (特典なし)', 'CD・アルバム')?.text).toBe('ベストアルバム');
    expect(goodsTitlePhrase('RAYS (通常盤) (特典なし)', 'CD・アルバム')).toBeNull();
    expect(goodsTitlePhrase('【先着特典】silent -ディレクターズカット版ー Blu-ray BOX【Blu-ray】(抽選キャンペーン応募シリアルコード(後日配信))', '映像作品（DVD・Blu-ray）')?.text).toBe('ディレクターズカット版のBlu-ray BOX');
    expect(goodsTitlePhrase('【先着特典】劇場版『トリリオンゲーム』 豪華版【Blu-ray】', '映像作品（DVD・Blu-ray）')?.text).toBe('劇場版の豪華版');
    expect(goodsTitlePhrase('Snow Man 2026.4-2027.3 オフィシャルカレンダー', 'カレンダー')?.text).toBe('2026年4月始まりのカレンダー');
    expect(goodsTitlePhrase('【即納】 新品 Snow Man RAYS 2024 ペンライト 公式グッズ', '関連グッズ')?.text).toBe('ペンライト');
  });

  it('読みはひらがなだけ', () => {
    const titles: Array<[string, Parameters<typeof goodsTitlePhrase>[1]]> = [
      ['新装版 ソロ', '写真集'], ['2024年11月号', '書籍・雑誌'], ['CD＋Blu-ray', 'CD・アルバム'], ['CD＋2DVD', 'CD・アルバム'], ['THE BEST CD＋DVD', 'CD・アルバム'],
      ['劇場版 豪華版 DVD-BOX', '映像作品（DVD・Blu-ray）'], ['2025.4-2026.3 カレンダー', 'カレンダー'], ['アクスタ', '関連グッズ'], ['CD フォトブック付', 'CD・アルバム'],
    ];
    for (const [t, c] of titles) {
      const p = goodsTitlePhrase(t, c);
      expect(p, t).not.toBeNull();
      expect(nonReadableParts(p!.kana), p!.kana).toEqual([]);
    }
  });

  it('候補は情報の多い順（登録した特徴 → 名前＋語 → 語 → 名前＋種類 → 種類）。ライブ映像は掲載リストの特徴（その盤に当てはまるもの）', () => {
    expect(goodsNarrationOptions({ id: 'x', title: 'Solo Photo', category: '写真集' }, { text: '目黒蓮', kana: 'めぐろれん' }).map((o) => o.text)).toEqual(['目黒蓮のソロ写真集', 'ソロ写真集', '目黒蓮の写真集', '写真集']);
    // Snow Man「RAYS」の初回盤 Blu-ray（掲載リストの商品番号）
    expect(goodsRegisteredHighlight('dv-18221363')?.text).toBe('自身初の5大ドームツアー、全35曲');
    // Mania の通常盤は通常盤の特徴
    expect(goodsRegisteredHighlight('dv-17091151')?.text).toBe('通常盤はマルチアングル映像5曲を収録');
    expect(goodsRegisteredHighlight('dv-0')).toBeNull();
  });

  it('紹介できる特徴の多さ（自動選定の優先）: 登録 2・商品名の語 1・なし 0', () => {
    expect(goodsNarrationRichness({ id: 'dv-18221363', title: 'x', category: 'ライブDVD・Blu-ray' })).toBe(2);
    expect(goodsNarrationRichness({ id: 'a', title: 'Solo Photo', category: '写真集' })).toBe(1);
    expect(goodsNarrationRichness({ id: 'a', title: '写真集', category: '写真集' })).toBe(0);
  });

  it('商品の特徴の登録は、出典URL・確認日・24文字以内・ひらがなの読み', () => {
    for (const [id, h] of Object.entries(GOODS_HIGHLIGHTS)) {
      expect(h.sourceUrl, id).toMatch(/^https:\/\//);
      expect(h.checkedAt, id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(h.text.length, id).toBeLessThanOrEqual(24);
      expect(nonReadableParts(h.kana), id).toEqual([]);
    }
  });
});
