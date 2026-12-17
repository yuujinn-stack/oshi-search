// 推しサーチ MAGAZINE：記事に入れられる広告（アフィリエイト）の一覧と、広告ブロックの掲載位置の判定（純粋関数・クライアントでも使える）。
//
// 方針
// - 広告のリンクコードは ASP（AccessTrade など）の管理画面で発行された承認済みのコードを、一切改変せずに使う。
//   推しアドのバナーは既存の src/components/affiliate/oshi-ad-link.ts の定数をそのまま再利用する（人物ページ・/support-ads と同じコード）
// - 記事の本文に ASP の URL を直接貼ることはできない（content-schema.ts で弾く）。広告は必ずこの一覧の「広告ブロック」から入れる
// - 独自の計測パラメータは URL に足さない。クリックの計測は GA4（affiliate_click）だけで行う
// - 表示の可否は既存のフラグ（NEXT_PUBLIC_OSHI_AD_ENABLED、Production のみ true）に従う
//
// テキストリンクについて
//   ASP で発行した「テキストリンク」のSSLリンクコード（textLinkHtml）を、バナーと同じく文字列のまま描画する。
//   文言（推しアドは「#推しアド」）・リンク先・表示計測用の img を変えない。記事ごとの文言の差し替えやボタン風の装飾は、
//   ASP・広告主の規約で許可が確認できるまで行わない（記事 JSON の label は保存されていても表示には使わない）。
//   バナーのリンク先だけを抜き出して文字リンクを作ることはしない（表示計測が付かず、素材の改変になるため）。
//   記事 JSON のキーは互換のため 'button' のまま（管理画面・GA4 では「テキストリンク」＝ad_format 'text'）。
//
// コンパクトカード（format 'compact'・GA4 の ad_format 'compact'）
//   小さな広告画像（承認済みのバナーのコードをそのまま・縦横比を保って縮小）・サービス名・短い説明・CTA ボタン。
//   広告画像（バナーの縮小表示）は、サービスごとの bannerThumbAllowed が true のときだけ表示する（規約で縮小表示の
//   許可を確認できたら true にする）。false の間は画像なし（サービス名・説明・CTA だけ）で表示し、バナーのコードは出さない。
//   CTA ボタン（オレンジ・文言は記事ごとに管理画面で変更）は、テキストリンクの文言の変更とボタン装飾にあたるため、
//   サービスごとの ctaButtonAllowed が true のときだけ表示する（ASP・広告主の規約で許可を確認できたら true にする）。
//   false の間は、ボタンの位置に承認済みのテキストリンクのコードを装飾なしでそのまま表示する。
//   ボタンにするときも、リンク先・表示計測用の画像（1px）は承認済みのテキストリンクのものを使い、URL に何も足さない。
import { ACCESSTRADE_OSHI_AD_BANNER_HTML, ACCESSTRADE_OSHI_AD_TEXT_LINK_HTML, isOshiAdEnabled } from '@/components/affiliate/oshi-ad-link';

export const AFFILIATE_FORMATS = [
  { key: 'card', label: 'サービス紹介カード' },
  { key: 'button', label: 'テキストリンク' },
  { key: 'banner', label: 'バナーのみ' },
  { key: 'compact', label: 'コンパクトカード' },
] as const;
export type AffiliateFormat = (typeof AFFILIATE_FORMATS)[number]['key'];

/** GA4 affiliate_click の ad_format に送る値（記事 JSON のキーと分ける：'button' は現在テキストリンク） */
export const GA_AD_FORMAT: Record<AffiliateFormat, string> = { card: 'card', button: 'text', banner: 'banner', compact: 'compact' };

export const AFFILIATE_LABEL_MAX = 40;

export interface MagazineAffiliateService {
  /** 記事の JSON に保存するキー（変えない） */
  key: string;
  /** 管理画面・カードに出すサービス名 */
  name: string;
  /** GA4 affiliate_click の affiliate_name（既存の人物ページ・/support-ads と同じ値） */
  gaAffiliateName: string;
  aspName: string;
  /** カードの見出し・説明（公式サイトで確認済みの内容だけ。料金・条件など変わりやすいものは書かない） */
  tagline: string;
  description: string;
  points: readonly string[];
  notice: string;
  defaultButtonLabel: string;
  /** ASP で発行した承認済みのバナーコード（改変しない） */
  bannerHtml: string;
  /** ASP で発行した承認済みのテキストリンクのSSLリンクコード（改変せずそのまま描画）。未登録なら null（テキストリンク形式はバナーで表示） */
  textLinkHtml: string | null;
  /** 記事ごとに文言を変えてよいか（規約で許可が確認できたときだけ true にする。false の間は textLinkHtml の文言のまま） */
  textLinkCustomLabelAllowed: boolean;
  /**
   * コンパクトカードの CTA を、文言を変えられるオレンジのボタンにしてよいか（テキストリンクの文言変更・ボタン装飾。
   * ASP・広告主の規約で許可を確認できたときだけ true にする）。false の間はテキストリンクのコードをそのまま表示する
   */
  ctaButtonAllowed: boolean;
  /**
   * コンパクトカードに、承認済みのバナーを縮小して小さな広告画像として表示してよいか（ASP・広告主の規約で
   * 縮小表示の許可を確認できたときだけ true にする）。false の間はコンパクトカードに画像を出さない
   */
  bannerThumbAllowed: boolean;
  /** 関連する既存ガイド（サイト内。広告ではない） */
  guidePath: string | null;
  guideLabel: string | null;
  isEnabled: () => boolean;
}

export const MAGAZINE_AFFILIATES: readonly MagazineAffiliateService[] = [
  {
    key: 'oshi_ad',
    name: '推しアド',
    gaAffiliateName: 'oshi_ad',
    aspName: 'AccessTrade',
    // 既存の人物ページの広告カード・/support-ads の広告枠と同じ文言（2026-10-16 に公式サイトで確認済みの内容）
    tagline: '推しの特別な日を、応援広告でもっと特別に',
    description: '個人でも、ファン同士でも利用できる応援広告サービスです。',
    points: [
      '公式サイトの「掲載枠を探す」から、エリアや日程で枠を探せます',
      'Webで申し込めます（支払いはクレジットカードまたは銀行振込）',
    ],
    notice: '料金・空き状況・申込条件は、公式サイトで必ず確認してください。',
    defaultButtonLabel: '推しアドで掲載枠を探す',
    bannerHtml: ACCESSTRADE_OSHI_AD_BANNER_HTML,
    // 2026-12-14 取得（広告素材名「テキスト1」・素材ID 1222154）。文言「#推しアド」は変えない
    textLinkHtml: ACCESSTRADE_OSHI_AD_TEXT_LINK_HTML,
    textLinkCustomLabelAllowed: false,
    // 2026-12-16 時点：規約での許可は未確認（確認できたら true にする。これだけでコンパクトカードの CTA がボタンになる）
    ctaButtonAllowed: false,
    // 2026-12-17 時点：バナーの縮小表示の許可も未確認（確認できたら true にする。これだけでコンパクトカードに広告画像が出る）
    bannerThumbAllowed: false,
    guidePath: '/support-ads',
    guideLabel: '初めての応援広告｜費用・始め方を見る',
    isEnabled: isOshiAdEnabled,
  },
];

export function getAffiliateService(key: unknown): MagazineAffiliateService | null {
  return MAGAZINE_AFFILIATES.find((s) => s.key === key) ?? null;
}

export function isAffiliateFormat(v: unknown): v is AffiliateFormat {
  return AFFILIATE_FORMATS.some((f) => f.key === v);
}

/** ASP（アフィリエイト）のリンクのホスト。本文に直接は貼れない・貼られていたら rel に sponsored を付ける */
const ASP_HOST_RE = /(^|\.)(a8\.net|accesstrade\.net|afl\.rakuten\.co\.jp|moshimo\.com|valuecommerce\.com|valuecommerce\.ne\.jp|linksynergy\.com|affiliate-sp\.docomo\.ne\.jp)$/i;

export function isAffiliateHost(hostname: string): boolean {
  return ASP_HOST_RE.test(hostname);
}

export function isAffiliateUrl(href: string): boolean {
  try {
    const u = new URL(href);
    return isAffiliateHost(u.hostname);
  } catch {
    return false;
  }
}

/**
 * AccessTrade のテキストリンクのコード（<a href="https://h.accesstrade.net/sp/cc?rk=…">文言<img src="https://h.accesstrade.net/sp/rr?rk=…"></a>。
 * img が a の外にある形も可）から、リンク先・表示計測用の画像・文言を取り出す（確認用。描画はコードの文字列をそのまま使う）。
 * クリック用と表示計測用の rk が同じで、どちらも h.accesstrade.net の SSL の URL でなければ null。
 */
export function parseAccessTradeTextLink(html: string | null): { href: string; impressionSrc: string; text: string; rk: string } | null {
  if (!html) return null;
  const a = /<a\s[^>]*href="https:\/\/h\.accesstrade\.net\/sp\/cc\?rk=([0-9a-z]+)"[^>]*>([^<]*)/i.exec(html);
  const img = /<img\s[^>]*src="https:\/\/h\.accesstrade\.net\/sp\/rr\?rk=([0-9a-z]+)"/i.exec(html);
  if (!a || !img || a[1] !== img[1]) return null;
  if (/<script|on[a-z]+\s*=|javascript:/i.test(html)) return null;
  return {
    href: `https://h.accesstrade.net/sp/cc?rk=${a[1]}`,
    impressionSrc: `https://h.accesstrade.net/sp/rr?rk=${img[1]}`,
    text: a[2].trim(),
    rk: a[1],
  };
}

// ── 掲載位置（GA4 の placement）──────────────────────────────────────────────
export type AffiliatePlacement = 'magazine_article_top' | 'magazine_article_body' | 'magazine_article_bottom';

export const PLACEMENT_LABEL: Record<AffiliatePlacement, string> = {
  magazine_article_top: '記事冒頭',
  magazine_article_body: '本文中',
  magazine_article_bottom: '記事末尾',
};

interface TopNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: unknown[];
}

function isBlankParagraph(n: TopNode): boolean {
  if (n.type !== 'paragraph') return false;
  return (n.content ?? []).every((c) => {
    const t = c as { type?: string; text?: string };
    return t.type === 'text' && !t.text?.trim();
  });
}

/**
 * 本文の最上位のブロックごとに、広告ブロックの掲載位置を決める（記事の JSON には保存せず、表示・計測のたびに位置から決める）。
 * - 最初の H2 より前（H2 が無い記事では最初の文章より前）… 記事冒頭
 * - 後ろに広告・区切り線・空行しか無い … 記事末尾
 * - それ以外 … 本文中
 */
export function affiliatePlacements(content: readonly TopNode[]): Map<number, AffiliatePlacement> {
  const out = new Map<number, AffiliatePlacement>();
  const firstH2 = content.findIndex((n) => n.type === 'heading' && n.attrs?.level === 2);
  const isFiller = (n: TopNode) => n.type === 'mzAffiliate' || n.type === 'horizontalRule' || isBlankParagraph(n);
  const firstText = content.findIndex((n) => !isFiller(n));
  let lastText = -1;
  content.forEach((n, i) => {
    if (!isFiller(n)) lastText = i;
  });
  const topLimit = firstH2 !== -1 ? firstH2 : firstText;
  content.forEach((n, i) => {
    if (n.type !== 'mzAffiliate') return;
    if (topLimit === -1 || i < topLimit) out.set(i, 'magazine_article_top');
    else if (i > lastText) out.set(i, 'magazine_article_bottom');
    else out.set(i, 'magazine_article_body');
  });
  return out;
}

/** コンパクトカードの CTA をボタンで表示できるか（許可済み・テキストリンクのコードが正しい） */
export function compactCtaButton(service: Pick<MagazineAffiliateService, 'ctaButtonAllowed' | 'textLinkHtml'>): { href: string; impressionSrc: string } | null {
  if (!service.ctaButtonAllowed) return null;
  const t = parseAccessTradeTextLink(service.textLinkHtml);
  return t ? { href: t.href, impressionSrc: t.impressionSrc } : null;
}

/** 記事に、表示される広告ブロックが含まれるか（PR 表記の判定用） */
export function hasAffiliateBlocks(content: readonly TopNode[]): boolean {
  return content.some((n) => n.type === 'mzAffiliate' && getAffiliateService(n.attrs?.service) !== null);
}

/**
 * 広告ブロックの表示方法。
 * - 管理画面のプレビュー … 常にダミー表示（運営者の閲覧で表示・クリックの計測を発生させない）
 * - 本番ビルド（NODE_ENV=production）かつ広告のフラグが有効 … 本物のリンクコード
 * - 開発環境（next dev）・Vercel の Preview … ダミー表示（位置と見た目の確認用。広告サーバーへは接続しない）
 *   （Preview はサーバー側の VERCEL_ENV で判定する。広告のフラグは Production のみのため、Preview で本物は出ない）
 * - それ以外（フラグが無効の本番）… 表示しない
 */
export function affiliateDisplayMode(
  service: Pick<MagazineAffiliateService, 'isEnabled'>,
  opts: { preview?: boolean; nodeEnv?: string; vercelEnv?: string } = {},
): 'live' | 'mock' | null {
  if (opts.preview) return 'mock';
  const vercelEnv = opts.vercelEnv ?? (typeof process !== 'undefined' ? process.env.VERCEL_ENV : undefined);
  if (vercelEnv === 'preview') return 'mock';
  const env = opts.nodeEnv ?? process.env.NODE_ENV;
  if (env === 'production' && service.isEnabled()) return 'live';
  if (env === 'development') return 'mock';
  return null;
}
