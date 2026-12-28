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

// ── 推し活サービスのアフィリエイト管理（DB）に登録された広告（買取王子・JUSTY・推しトク・駿河屋など）────────
//
// 方針（2026-12-24 ユーザー判断）
// - 広告の登録情報は既存の「推し活サービスのアフィリエイト管理」（/admin/affiliates?tab=oshikatsu・
//   oshikatsu_affiliate_services / oshikatsu_affiliate_creatives）をそのまま使う。マガジン側に別の登録は作らない
// - 記事の JSON に保存するのはサービスキー（例 'justy'）と表示形式だけ。広告タグは保存しない
// - 公開ページに出すのは「承認済み・広告有効・広告タグが安全確認（checkAdTag）に通る・サイト側で停止していない
//   （OSHIKATSU_AD_BLOCKED：推しトク・駿河屋）」サービスだけ（判定は既存の src/lib/oshikatsu-affiliate/ のものを使う）。
//   表示できないときはブロックごと出さない（公式サイトへの通常リンクにも置き換えない）
// - 広告タグは改変せずにそのまま表示する。文言の変更・ボタン化・バナーの縮小表示はしない
//   （DB のサービスには推しアドの ctaButtonAllowed / bannerThumbAllowed にあたる許可の仕組みがないため、常に「タグのまま」）
// - 未承認・停止中のサービスもエディターで選べる（警告を表示。承認・有効化されると公開ページに自動で出る）
// - 推しアド（MAGAZINE_AFFILIATES）はこれまでどおりコードで管理し、ここの仕組みとは混ぜない

/** DB のサービスキーの形（src/lib/oshikatsu-affiliate/constants.ts の SERVICE_KEY_RE と同じ。データの大きいモジュールを読み込まないよう複製し、テストで一致を確認する） */
export const EXTERNAL_AD_KEY_RE = /^[a-z][a-z0-9_]{1,49}$/;

// ── VOD のアフィリエイト管理（affiliate_programs / affiliate_creatives）の素材（Task 254）──────────────
// - 記事には素材（affiliate_creatives.id）を「vod-<素材ID>」のキーで保存する（同じ VOD サービスでも、記事用の素材を選べる）
// - 選べる・表示するのは、掲載位置「マガジン記事の広告ブロック」（MAGAZINE_ARTICLE_SLOT_KEY）を付けた素材だけ
//   （作品・人物ページなどの掲載位置の設定は読むだけで変えない）
// - 広告コードは ad-tag.ts の安全確認（checkAdTagAnyAsp）に通るものだけ、改変せずにそのまま表示する
// - 推し活サービスのキー（EXTERNAL_AD_KEY_RE：英小文字・数字・_）にはハイフンが無いため、キーが重ならない
export const VOD_AD_KEY_RE = /^vod-([1-9][0-9]{0,9})$/;

export function vodAdKey(creativeId: number): string {
  return `vod-${creativeId}`;
}

/** VOD の素材のキーなら素材ID、そうでなければ null */
export function vodCreativeIdFromKey(key: unknown): number | null {
  if (typeof key !== 'string') return null;
  const m = VOD_AD_KEY_RE.exec(key);
  return m ? Number(m[1]) : null;
}

export function isVodAdKey(key: unknown): key is string {
  return vodCreativeIdFromKey(key) !== null;
}

/** 推しアドなどコードで管理する広告ではなく、DB に登録された広告のキーか（推し活サービス・VOD の素材。形だけを確認。登録の有無は DB で確認する） */
export function isExternalAdKey(key: unknown): key is string {
  return typeof key === 'string' && getAffiliateService(key) === null && (EXTERNAL_AD_KEY_RE.test(key) || VOD_AD_KEY_RE.test(key));
}

export type ExternalAdKind = 'text' | 'banner';

/**
 * 表示形式ごとに使う広告素材の種類（左から優先）。該当する素材が無ければブロックを出さない。
 * - テキストリンク：テキスト素材 / バナー：バナー素材 / サービス紹介カード：バナー → テキスト
 * - コンパクトカード：テキスト素材だけ（バナーの縮小表示はしない）
 */
export const EXTERNAL_AD_KINDS_FOR_FORMAT: Record<AffiliateFormat, readonly ExternalAdKind[]> = {
  button: ['text'],
  banner: ['banner'],
  card: ['banner', 'text'],
  compact: ['text'],
};

/** 公開ページで表示できるか（管理画面の状態）。live のときだけ表示する */
export type ExternalAdStatus = 'live' | 'disabled' | 'not_approved' | 'no_creative' | 'blocked' | 'missing';

export const EXTERNAL_AD_STATUS_LABEL: Record<ExternalAdStatus, string> = {
  live: '掲載中',
  disabled: '広告無効',
  not_approved: '未承認',
  no_creative: '表示できる広告素材なし',
  blocked: 'サイトの方針で停止中',
  missing: '未登録',
};

/** DB に登録された広告の、記事での表示に使う情報（サーバー側で作って ArticleRenderer に渡す） */
export interface ExternalAdInfo {
  key: string;
  /** どの管理画面の広告か（未指定は推し活サービス）。エディターの広告の一覧の見出し・警告文に使う */
  source?: 'oshikatsu' | 'vod';
  /** GA4 affiliate_click の affiliate_name（未指定ならキー）。VOD の素材は vod_<サービス> */
  gaAffiliateName?: string;
  /** 管理画面（エディターの広告の一覧）での表示名（未指定なら name）。VOD の素材は「サービス名｜素材名」 */
  adminLabel?: string;
  /** サービス名（推し活サービスのページのデータ → 管理画面の登録名の順） */
  name: string;
  /** 短い説明（推し活サービスの比較ページの紹介文。無ければ空） */
  description: string;
  /** ジャンル名（例「グッズ買取」） */
  categoryLabel: string;
  /** サイト内の比較ページ（広告ではない） */
  guidePath: string | null;
  guideLabel: string | null;
  status: ExternalAdStatus;
  /** 停止中の理由など（管理画面の表示用） */
  statusNote: string | null;
  /** 公開ページで表示できる素材の種類 */
  kinds: Readonly<Record<ExternalAdKind, boolean>>;
  /** 本番の表示に使う広告タグ（ASP が発行したものそのまま）。管理画面・Preview・開発環境では渡さない */
  tags?: Partial<Record<ExternalAdKind, string>>;
}

/**
 * マガジンで使えるバナーの最大の幅（px）。広告の枠の内側の幅は、幅375px のスマホでバナー形式 305px・サービス紹介カード 303px
 * （DB のバナーのときは左右の余白なし）のため、これより広いバナーは縮小しないと入らない。
 * バナーの縮小表示は規約の許可を確認していないため、タグの画像の幅（width 属性）がこれ以下のバナー（300×250 など）だけを使う（タグは変えない）。
 * 幅375px 未満の画面では、はみ出し防止のため画面の幅に合わせて縮む（推しアドのバナーと同じ）。
 */
export const EXTERNAL_BANNER_MAX_WIDTH = 300;

/** 広告タグの中の広告画像（計測用の 1×1 画像を除く）の幅。読み取れなければ null（タグは変更しない） */
export function bannerWidthFromTag(html: string): number | null {
  let max: number | null = null;
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const w = /\swidth\s*=\s*["']?(\d{1,4})["']?/i.exec(m[0]);
    const h = /\sheight\s*=\s*["']?(\d{1,4})["']?/i.exec(m[0]);
    if (!w) continue;
    const width = Number(w[1]);
    if (width === 1 && h && Number(h[1]) === 1) continue;
    max = Math.max(max ?? 0, width);
  }
  return max;
}

/** マガジンで縮小せずに表示できるバナーか（幅が読み取れて、EXTERNAL_BANNER_MAX_WIDTH 以下） */
export function bannerFitsMagazine(html: string): boolean {
  const w = bannerWidthFromTag(html);
  return w !== null && w <= EXTERNAL_BANNER_MAX_WIDTH;
}

/** この表示形式で使う素材の種類（表示できるものが無ければ null） */
export function externalAdKindFor(info: Pick<ExternalAdInfo, 'kinds'>, format: AffiliateFormat): ExternalAdKind | null {
  return EXTERNAL_AD_KINDS_FOR_FORMAT[format].find((k) => info.kinds[k]) ?? null;
}

const KIND_LABEL: Record<ExternalAdKind, string> = { text: 'テキスト', banner: 'バナー' };

/** 公開ページに表示されない理由（表示される場合は null）。エディター・公開前チェック・プレビューの警告に使う */
export function externalAdProblem(info: ExternalAdInfo | undefined, format: AffiliateFormat): string | null {
  if (!info || info.status === 'missing') {
    return info?.source === 'vod'
      ? 'VODのアフィリエイト管理に、掲載位置「マガジン記事の広告ブロック」の素材として登録されていません'
      : 'アフィリエイト管理に登録されていない広告です';
  }
  if (info.status === 'blocked') return `サイトの方針で広告を止めています${info.statusNote ? `（${info.statusNote}）` : ''}`;
  if (info.status === 'disabled') return `管理画面で広告が無効になっています${info.statusNote ? `（${info.statusNote}）` : ''}`;
  if (info.status === 'not_approved') return `ASP の提携が承認されていません${info.statusNote ? `（${info.statusNote}）` : ''}`;
  if (info.status === 'no_creative' || !externalAdKindFor(info, format)) {
    const need = EXTERNAL_AD_KINDS_FOR_FORMAT[format].map((k) => (k === 'banner' ? `バナー（幅${EXTERNAL_BANNER_MAX_WIDTH}px以下）` : KIND_LABEL[k])).join('または');
    if (info.source === 'vod') {
      // VOD の素材は1つの広告コード（テキスト or バナー）。形式が合わない・安全確認に通らないときは理由を添える
      return `この表示形式に使える広告コード（${need}）ではありません${info.statusNote ? `（${info.statusNote}）` : ''}`;
    }
    return `この表示形式に使える広告素材（${need}）が登録されていません`;
  }
  return null;
}

type ResolvedAdBlock =
  | { kind: 'builtin'; service: MagazineAffiliateService; format: AffiliateFormat; mode: 'live' | 'mock' }
  | {
      kind: 'external';
      info: ExternalAdInfo;
      format: AffiliateFormat;
      mode: 'live' | 'mock';
      /** live のときの広告タグ（改変しない） */
      html: string | null;
      /** 管理画面のプレビューで表示する「本番では表示されません」の理由 */
      problem: string | null;
    };

/**
 * 広告ブロック1つを、この環境でどう表示するか決める（表示しないなら null）。公開ページ・管理画面のプレビュー・PR 表記の判定で共通に使う。
 * DB の広告：
 * - 管理画面のプレビュー … 常にダミー表示（表示されない理由があれば添える）
 * - 開発環境・Vercel の Preview … 本番で表示される条件を満たすときだけダミー表示
 * - 本番 … 承認済み・有効・安全確認済みの素材があるときだけ、その広告タグをそのまま表示
 */
export function resolveAdBlock(
  attrs: Record<string, unknown> | undefined,
  opts: { preview?: boolean; externalAds?: Readonly<Record<string, ExternalAdInfo>>; nodeEnv?: string; vercelEnv?: string } = {},
): ResolvedAdBlock | null {
  const format = attrs?.format;
  if (!isAffiliateFormat(format)) return null;
  const builtin = getAffiliateService(attrs?.service);
  if (builtin) {
    const mode = affiliateDisplayMode(builtin, opts);
    return mode ? { kind: 'builtin', service: builtin, format, mode } : null;
  }
  const key = attrs?.service;
  if (!isExternalAdKey(key)) return null;
  const info = opts.externalAds?.[key];
  const problem = externalAdProblem(info ?? missingExternalAd(key), format);
  const mode = affiliateDisplayMode({ isEnabled: () => true }, opts);
  if (!mode) return null;
  if (mode === 'mock') {
    if (opts.preview) {
      return { kind: 'external', info: info ?? missingExternalAd(key), format, mode, html: null, problem };
    }
    return info && !problem ? { kind: 'external', info, format, mode, html: null, problem: null } : null;
  }
  if (!info || problem) return null;
  const k = externalAdKindFor(info, format);
  const html = k ? info.tags?.[k] ?? null : null;
  return html ? { kind: 'external', info, format, mode, html, problem: null } : null;
}

/** 登録が見つからない広告（管理画面のプレビュー用） */
export function missingExternalAd(key: string): ExternalAdInfo {
  return {
    key,
    source: isVodAdKey(key) ? 'vod' : 'oshikatsu',
    name: key,
    description: '',
    categoryLabel: '',
    guidePath: null,
    guideLabel: null,
    status: 'missing',
    statusNote: null,
    kinds: { text: false, banner: false },
  };
}

/** 本文の DB の広告のサービスキー（重複なし） */
export function externalAdKeys(content: readonly TopNode[]): string[] {
  const keys = new Set<string>();
  for (const n of content) {
    if (n.type === 'mzAffiliate' && isExternalAdKey(n.attrs?.service)) keys.add(n.attrs.service as string);
  }
  return [...keys];
}

/** 公開前チェックの警告：本番で表示されない DB の広告ブロック（同じ広告・形式は1回だけ） */
export function externalAdWarnings(content: readonly TopNode[], catalog: Readonly<Record<string, ExternalAdInfo>>): string[] {
  const out = new Set<string>();
  for (const n of content) {
    if (n.type !== 'mzAffiliate' || !isExternalAdKey(n.attrs?.service) || !isAffiliateFormat(n.attrs?.format)) continue;
    const key = n.attrs.service as string;
    const format = n.attrs.format as AffiliateFormat;
    const problem = externalAdProblem(catalog[key] ?? missingExternalAd(key), format);
    if (!problem) continue;
    const formatLabel = AFFILIATE_FORMATS.find((f) => f.key === format)?.label ?? format;
    out.add(`広告ブロック「${catalog[key]?.adminLabel ?? catalog[key]?.name ?? key}｜${formatLabel}」は公開ページに表示されません：${problem}`);
  }
  return [...out];
}
