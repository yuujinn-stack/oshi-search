// 推しグッズ5選（A案）・推しグッズ発見3選（B案）で読み上げる、商品ごとの特徴の登録（純粋なデータ。DB・API 非依存）。
//
// 登録の方針（推測しない）:
// - 公式ページ（出版社・レーベル・公式ショップ等）に書かれている内容だけ。sourceUrl に確認したページ、checkedAt に確認日を書く。
// - キーは推しサーチの商品ID（楽天ブックスは "bk-<番号>" / "dv-<番号>" 等、商品データの id のまま）。
// - text は字幕の1行に収まる24文字以内、kana はひらがなの読み。
// - ライブDVD・Blu-ray は src/lib/live-archive/catalog.ts の highlights を使う（ここには書かない）。
// - 価格・在庫・画像は書かない。

export interface GoodsHighlight {
  text: string;
  kana: string;
  /** 確認した公式ページ */
  sourceUrl: string;
  /** 確認日 YYYY-MM-DD */
  checkedAt: string;
}

export const GOODS_HIGHLIGHTS: Readonly<Record<string, GoodsHighlight>> = {};
