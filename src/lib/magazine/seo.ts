// 推しサーチ MAGAZINE：構造化データ（JSON-LD）の生成と安全なシリアライズ（純粋関数）。
import { absoluteUrl, MAGAZINE_NAME, MAGAZINE_PATH, SITE_ORIGIN } from './public-config';

/**
 * <script type="application/ld+json"> に入れる文字列。
 * 記事タイトル等に「</script>」や「<!--」が含まれてもスクリプトの外に出ないよう、< > & と
 * 改行扱いになる U+2028/U+2029 を \u エスケープする（JSON としての意味は変わらない）。
 */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export interface Crumb {
  name: string;
  path: string;
}

export function breadcrumbJsonLd(crumbs: Crumb[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: absoluteUrl(c.path) })),
  };
}

export const PUBLISHER = {
  '@type': 'Organization',
  name: '推しサーチ',
  url: SITE_ORIGIN,
  logo: { '@type': 'ImageObject', url: absoluteUrl('/icon.png') },
} as const;

export function articleJsonLd(a: {
  path: string;
  headline: string;
  description: string;
  imageUrl: string | null;
  publishedAt: string;
  modifiedAt: string;
  authorName: string;
  authorIsOrganization: boolean;
  categoryName: string | null;
}) {
  const url = absoluteUrl(a.path);
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: a.headline.slice(0, 110),
    description: a.description,
    ...(a.imageUrl ? { image: [a.imageUrl] } : {}),
    datePublished: a.publishedAt,
    dateModified: a.modifiedAt,
    author: a.authorIsOrganization
      ? { '@type': 'Organization', name: a.authorName, url: absoluteUrl('/editorial-policy') }
      : { '@type': 'Person', name: a.authorName },
    publisher: PUBLISHER,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    url,
    ...(a.categoryName ? { articleSection: a.categoryName } : {}),
    isPartOf: { '@type': 'Blog', name: MAGAZINE_NAME, url: absoluteUrl(MAGAZINE_PATH) },
    inLanguage: 'ja',
  };
}
