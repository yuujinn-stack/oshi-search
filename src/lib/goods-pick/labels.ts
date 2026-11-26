// 動画「推しグッズ5選」（A案）の種類の名前・読み・件数（純粋なデータ。'use client' の画面からも読む）
export const GOODS_PICK_MAX = 5;
export const GOODS_PICK_MIN = 3;

/** 動画に出す商品の種類（確認できる根拠だけで分ける。映画・ドラマ・雑誌・書籍は商品データからは区別できないため分けない） */
export type GoodsCategory = 'CD・アルバム' | 'ライブDVD・Blu-ray' | '映像作品（DVD・Blu-ray）' | '写真集' | '書籍・雑誌' | '関連グッズ';
export const GOODS_CATEGORY_KANA: Record<GoodsCategory, string> = {
  'CD・アルバム': 'しーでぃー、あるばむ',
  'ライブDVD・Blu-ray': 'らいぶでぃーぶいでぃー、ぶるーれい',
  '映像作品（DVD・Blu-ray）': 'えいぞうさくひん',
  写真集: 'しゃしんしゅう',
  '書籍・雑誌': 'しょせき、ざっし',
  関連グッズ: 'かんれんぐっず',
};
export const isGoodsCategory = (v: unknown): v is GoodsCategory => typeof v === 'string' && Object.prototype.hasOwnProperty.call(GOODS_CATEGORY_KANA, v);
