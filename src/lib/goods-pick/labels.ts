// 動画「推しグッズ5選」（A案）の種類の名前・読み・件数・優先順位（純粋なデータ。'use client' の画面からも読む）
export const GOODS_PICK_MAX = 5;
export const GOODS_PICK_MIN = 3;

/**
 * 動画に出す商品の種類（確認できる根拠だけで分ける）。
 * カレンダー・雑誌は商品名の明示的な語（「カレンダー」「◯月号」「Vol.」「増刊」「表紙版」等）があるときだけ。映画とドラマは区別できないため「映像作品」
 */
export type GoodsCategory = 'CD・アルバム' | 'ライブDVD・Blu-ray' | '映像作品（DVD・Blu-ray）' | '写真集' | 'カレンダー' | '書籍・雑誌' | '関連グッズ';
export const GOODS_CATEGORY_KANA: Record<GoodsCategory, string> = {
  'CD・アルバム': 'しーでぃー、あるばむ',
  'ライブDVD・Blu-ray': 'らいぶでぃーぶいでぃー、ぶるーれい',
  '映像作品（DVD・Blu-ray）': 'えいぞうさくひん',
  写真集: 'しゃしんしゅう',
  カレンダー: 'かれんだー',
  '書籍・雑誌': 'しょせき、ざっし',
  関連グッズ: 'かんれんぐっず',
};
export const isGoodsCategory = (v: unknown): v is GoodsCategory => typeof v === 'string' && Object.prototype.hasOwnProperty.call(GOODS_CATEGORY_KANA, v);

/**
 * 自動選定の種類の優先順位（上ほど先）。並べ替えるだけで調整できる。
 * ただし関連の強さ（グループ/本人の作品か）と信頼性（正規流通を確認できるか）が先で、この順はその次に効く
 */
export const GOODS_CATEGORY_PRIORITY: readonly GoodsCategory[] = [
  'ライブDVD・Blu-ray',
  'CD・アルバム',
  '写真集',
  '映像作品（DVD・Blu-ray）',
  'カレンダー',
  '書籍・雑誌',
  '関連グッズ',
];

/** 読み上げられる特徴（商品名に明示された語から作ったものだけ。先頭の語が一致したときだけ読む） */
const FEATURE_NARRATION: ReadonlyArray<{ text: string; kana: string }> = [
  { text: '初回限定盤', kana: 'しょかいげんていばん' },
  { text: '初回盤', kana: 'しょかいばん' },
  { text: 'フォトブック付き', kana: 'ふぉとぶっくつき' },
  { text: '限定カバー', kana: 'げんていかばー' },
  { text: '新装版', kana: 'しんそうばん' },
];

/** 特徴の文の先頭の語の読み（例「初回盤A・2CD＋Blu-ray」→ 初回盤）。読みを用意していない語なら null（読まない） */
export function goodsFeatureNarration(feature: string | null | undefined): { text: string; kana: string } | null {
  if (!feature) return null;
  const head = feature.split('・')[0];
  return FEATURE_NARRATION.find((f) => head === f.text || (head.startsWith(f.text) && /^[A-Z]?$/.test(head.slice(f.text.length)))) ?? null;
}

/** 推しグッズ発見3選（B案）で紹介する商品の数（3件ちょうど。足りなければ作らない） */
export const GOODS_DISCOVERY_COUNT = 3;

/**
 * 推しグッズ発見3選（B案）の種類の優先順位（上ほど先。並べ替えるだけで調整できる）。
 * A案（ライブ映像・CD が先）と分け、写真集・書籍・出演作品の映像など見落としやすい種類を先にする。関連の強さ・信頼性・公式性はこの順より先
 */
export const GOODS_DISCOVERY_CATEGORY_PRIORITY: readonly GoodsCategory[] = [
  '写真集',
  '書籍・雑誌',
  '映像作品（DVD・Blu-ray）',
  'CD・アルバム',
  'カレンダー',
  '関連グッズ',
  'ライブDVD・Blu-ray',
];
