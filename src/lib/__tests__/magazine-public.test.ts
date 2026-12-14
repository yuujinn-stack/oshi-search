import { describe, expect, test } from 'vitest';
import {
  arrangeTop,
  buildMagazineSitemap,
  formatDateJa,
  isUpdatedOnDifferentDay,
  makeExcerpt,
  pickRelated,
  type PublicArticleSummary,
  type PublicCategory,
} from '@/lib/magazine/public-core';
import { articleJsonLd, breadcrumbJsonLd, jsonLdString } from '@/lib/magazine/seo';

const art = (id: number, over: Partial<PublicArticleSummary> = {}): PublicArticleSummary => ({
  id,
  slug: `a-${id}`,
  title: `記事${id}`,
  excerpt: '',
  categoryId: 1,
  categorySlug: 'support-ads',
  categoryName: '応援広告',
  publishedAt: `2026-12-${String(id).padStart(2, '0')}T00:00:00.000Z`,
  contentUpdatedAt: `2026-12-${String(id).padStart(2, '0')}T00:00:00.000Z`,
  isFeatured: false,
  featuredOrder: null,
  noindex: false,
  readingMinutes: 3,
  eyecatch: null,
  ...over,
});
const cat = (id: number, slug: string): PublicCategory => ({ id, slug, name: slug, description: null, seoTitle: null, metaDescription: null, articleCount: 0 });

describe('arrangeTop', () => {
  test('特集の並び順が先・特集なしなら最新を大きく・重複しない', () => {
    const all = [art(1), art(2, { isFeatured: true, featuredOrder: 2 }), art(3, { isFeatured: true, featuredOrder: 1 }), art(4)];
    const r = arrangeTop(all);
    expect(r.hero?.id).toBe(3);
    // 特集の残り（2）＋新しい記事で3件まで埋める
    expect(r.subs.map((a) => a.id)).toEqual([2, 4, 1]);
    expect(r.latest.map((a) => a.id)).toEqual([]);
    const r2 = arrangeTop([art(1), art(5)]);
    expect(r2.hero?.id).toBe(5);
    expect(r2.latest.map((a) => a.id)).toEqual([1]);
    expect(arrangeTop([]).hero).toBeNull();
  });
});

describe('pickRelated', () => {
  test('同じカテゴリー優先・自分は除く・足りなければ他で埋める', () => {
    const all = [art(1), art(2, { categoryId: 2 }), art(3), art(4, { categoryId: 2 }), art(5)];
    expect(pickRelated(all, { id: 5, categoryId: 1 }, 3).map((a) => a.id)).toEqual([3, 1, 4]);
    expect(pickRelated([art(1)], { id: 1, categoryId: 1 })).toEqual([]);
  });
});

describe('buildMagazineSitemap', () => {
  test('noindex を除き、記事のあるカテゴリーとトップを入れる', () => {
    const entries = buildMagazineSitemap(
      [art(1), art(2, { noindex: true }), art(3, { categoryId: 2, contentUpdatedAt: '2026-12-20T00:00:00.000Z' })],
      [cat(1, 'support-ads'), cat(2, 'oshikatsu'), cat(9, 'empty')],
    );
    const urls = entries.map((e) => e.url);
    expect(urls).toContain('https://oshi-search.jp/magazine');
    expect(urls).toContain('https://oshi-search.jp/magazine/a-1');
    expect(urls).not.toContain('https://oshi-search.jp/magazine/a-2');
    expect(urls).toContain('https://oshi-search.jp/magazine/category/oshikatsu');
    expect(urls).not.toContain('https://oshi-search.jp/magazine/category/empty');
    expect(entries[0].lastModified?.toISOString()).toBe('2026-12-20T00:00:00.000Z');
  });
  test('公開記事が無ければ空（トップも入れない）', () => {
    expect(buildMagazineSitemap([art(1, { noindex: true })], [cat(1, 'x')])).toEqual([]);
  });
});

describe('表示用', () => {
  test('抜粋・日付', () => {
    expect(makeExcerpt(null, 'あ\n\nい  う', 10)).toBe('あ い う');
    expect(makeExcerpt('指定', '本文')).toBe('指定');
    expect(makeExcerpt(null, 'x'.repeat(20), 10)).toBe(`${'x'.repeat(10)}…`);
    expect(formatDateJa('2026-12-13T16:00:00.000Z')).toBe('2026.12.14');
    expect(isUpdatedOnDifferentDay('2026-12-13T01:00:00.000Z', '2026-12-13T05:00:00.000Z')).toBe(false);
    expect(isUpdatedOnDifferentDay('2026-12-13T01:00:00.000Z', '2026-12-20T05:00:00.000Z')).toBe(true);
  });
});

describe('JSON-LD', () => {
  test('</script> や改行文字を含んでもスクリプトの外に出ない', () => {
    const s = jsonLdString({ headline: '</script><script>alert(1)</script> & <!--    ' });
    expect(s).not.toMatch(/<\/script/i);
    expect(s).not.toContain('<');
    expect(s).not.toContain(' ');
    expect(JSON.parse(s).headline).toBe('</script><script>alert(1)</script> & <!--    ');
  });
  test('Article・BreadcrumbList の形', () => {
    const a = articleJsonLd({
      path: '/magazine/x',
      headline: 'タイトル',
      description: '説明',
      imageUrl: 'https://example.com/a.webp',
      publishedAt: '2026-12-13T00:00:00.000Z',
      modifiedAt: '2026-12-14T00:00:00.000Z',
      authorName: '推しサーチ編集部',
      authorIsOrganization: true,
      categoryName: '応援広告',
    });
    expect(a['@type']).toBe('BlogPosting');
    expect(a.mainEntityOfPage['@id']).toBe('https://oshi-search.jp/magazine/x');
    expect(a.author['@type']).toBe('Organization');
    expect(a.image).toEqual(['https://example.com/a.webp']);
    const b = breadcrumbJsonLd([{ name: 'ホーム', path: '/' }, { name: 'X', path: '/magazine' }]);
    expect(b.itemListElement[1]).toEqual({ '@type': 'ListItem', position: 2, name: 'X', item: 'https://oshi-search.jp/magazine' });
  });
});
