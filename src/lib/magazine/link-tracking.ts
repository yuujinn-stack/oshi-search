// 推しサーチ MAGAZINE：記事ページのリンクのクリック計測（GA4 magazine_link_click）の分類（純粋関数・クライアントでも使える）。
//
// - 記事から人物・作品・商品・応援広告ガイドなど、サイト内のどこへ移ったかを link_type で分ける
// - 広告（ASP）のリンクは対象外（広告ブロックが affiliate_click を送るため、二重に数えない）
// - ページ内の #見出し（目次）とシェアボタンは対象外
// - link_path はサイト内のパスだけ（クエリ・# は送らない）。外部リンクはドメインだけ
import { isAffiliateHost } from './affiliates';

export type MagazineLinkType =
  | 'person'
  | 'work'
  | 'group'
  | 'product'
  | 'vod'
  | 'support_ads_guide'
  | 'magazine_article'
  | 'magazine_category'
  | 'magazine_top'
  | 'site_other'
  | 'external';

export interface ClassifiedLink {
  linkType: MagazineLinkType;
  /** サイト内はパス、外部はドメイン（100文字まで） */
  linkPath: string;
}

const SITE_HOSTS = ['oshi-search.jp', 'www.oshi-search.jp'];

function classifyPath(path: string): MagazineLinkType {
  if (path === '/support-ads' || path.startsWith('/support-ads/')) return 'support_ads_guide';
  if (path.startsWith('/person/')) return 'person';
  if (path.startsWith('/work/')) return 'work';
  if (path.startsWith('/groups/') || path.startsWith('/group/') || path === '/groups') return 'group';
  if (path === '/photobooks' || path.startsWith('/photobooks/') || path.startsWith('/oshi-shopping') || path.startsWith('/oshikatsu')) return 'product';
  if (path === '/vod' || path.startsWith('/vod/') || path.startsWith('/oshi-vod')) return 'vod';
  if (path === '/magazine' || path === '/magazine/') return 'magazine_top';
  if (path.startsWith('/magazine/category/')) return 'magazine_category';
  if (path.startsWith('/magazine/')) return 'magazine_article';
  return 'site_other';
}

/**
 * クリックされたリンクを分類する。計測しないリンク（ページ内アンカー・広告・http/https 以外）は null。
 * @param currentOrigin いま表示しているページのオリジン（サイト内リンクの判定に使う）
 */
export function classifyMagazineLink(href: string | null | undefined, currentOrigin: string): ClassifiedLink | null {
  if (!href || href.startsWith('#')) return null;
  let u: URL;
  try {
    u = new URL(href, currentOrigin);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (isAffiliateHost(u.hostname)) return null;
  const internal = u.origin === currentOrigin || SITE_HOSTS.includes(u.hostname);
  if (!internal) return { linkType: 'external', linkPath: u.hostname.slice(0, 100) };
  const path = u.pathname.replace(/\/+$/, '') || '/';
  return { linkType: classifyPath(path), linkPath: path.slice(0, 100) };
}
