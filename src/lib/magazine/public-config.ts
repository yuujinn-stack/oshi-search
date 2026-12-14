// 推しサーチ MAGAZINE：公開ページの設定（純粋関数・DB非依存）。
//
// 公開の切り替え: MAGAZINE_PUBLIC_ENABLED が 'true' のときだけ、公開ページ（/magazine 配下）・サイトマップ・
// フッター等の導線を出す。未設定なら公開ページは 404、導線とサイトマップには何も出さない
// （main に入っても、本番で有効にするまでは既存サイトに一切出ない）。
// サーバー側の環境変数のため、変更後は再デプロイが必要（フッター等のビルド時に決まる部分を含む）。

export const MAGAZINE_PATH = '/magazine';
export const MAGAZINE_NAME = '推しサーチ MAGAZINE';
export const MAGAZINE_TAGLINE = '推し活をもっと楽しく、もっと確かに。';
export const SITE_ORIGIN = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://oshi-search.jp';

export function isMagazinePublic(): boolean {
  return process.env.MAGAZINE_PUBLIC_ENABLED === 'true';
}

export function magazineArticlePath(slug: string): string {
  return `${MAGAZINE_PATH}/${encodeURIComponent(slug)}`;
}

export function magazineCategoryPath(slug: string): string {
  return `${MAGAZINE_PATH}/category/${encodeURIComponent(slug)}`;
}

export function absoluteUrl(path: string): string {
  return `${SITE_ORIGIN}${path}`;
}

/** 応援広告カテゴリーのスラッグ（既存の /support-ads ガイドとの役割分担に使う） */
export const SUPPORT_ADS_CATEGORY_SLUG = 'support-ads';
