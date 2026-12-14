import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const summaries = vi.fn();
const categories = vi.fn();
vi.mock('@/lib/magazine/public-store', async () => {
  const actual = await vi.importActual<typeof import('@/lib/magazine/public-store')>('@/lib/magazine/public-store');
  return { ...actual, getPublishedSummaries: () => summaries(), getPublicCategories: () => categories() };
});
vi.mock('@/db/client', () => ({ db: {}, neonSql: {} }));
const { getMagazineSitemapEntries } = await import('@/lib/magazine/sitemap');

afterEach(() => {
  vi.unstubAllEnvs();
  summaries.mockReset();
  categories.mockReset();
});

describe('getMagazineSitemapEntries', () => {
  test('公開設定でなければ DB を読まずに空', async () => {
    vi.stubEnv('MAGAZINE_PUBLIC_ENABLED', '');
    expect(await getMagazineSitemapEntries()).toEqual([]);
    expect(summaries).not.toHaveBeenCalled();
  });

  test('読み取りに失敗しても例外を出さず空（既存のサイトマップを守る）・エラーはログに残す', async () => {
    vi.stubEnv('MAGAZINE_PUBLIC_ENABLED', 'true');
    summaries.mockRejectedValue(new Error('relation "magazine_articles" does not exist'));
    categories.mockResolvedValue([]);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await getMagazineSitemapEntries()).toEqual([]);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  test('公開設定なら記事を入れる', async () => {
    vi.stubEnv('MAGAZINE_PUBLIC_ENABLED', 'true');
    summaries.mockResolvedValue([
      { id: 1, slug: 'a', categoryId: null, noindex: false, publishedAt: '2026-12-01T00:00:00.000Z', contentUpdatedAt: '2026-12-01T00:00:00.000Z' },
    ]);
    categories.mockResolvedValue([]);
    const urls = (await getMagazineSitemapEntries()).map((e) => e.url);
    expect(urls).toEqual(['https://oshi-search.jp/magazine', 'https://oshi-search.jp/magazine/a']);
  });
});
