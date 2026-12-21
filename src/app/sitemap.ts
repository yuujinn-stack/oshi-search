import type { MetadataRoute } from 'next';
import { getAllPersonsMerged, getAllGroupsMerged, getAllGenresMerged } from '@/lib/persons';
import { getAllGroupMetas } from '@/lib/group-meta';
import { groupHrefByName } from '@/lib/group-slug';
import { liveArchiveGroupNames } from '@/lib/live-archive/core';
import { loadLiveArchiveGroupsWithItems } from '@/lib/live-archive/data';
import { getAllPublishedWorkPersonMap, getAllPublishedWorkLastModified, getAllWorkAliasSourceIds } from '@/lib/work-store';
import { getWorkPublicUrl } from '@/lib/work-url';
import { VOD_PAGE_PROVIDERS, getVodProviderWorkCounts } from '@/lib/vod-page';

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://oshi-search.jp';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [persons, groups, genres, groupMetas, workPersonMap, vodProviderWorkCounts, workLastModified, aliasSourceIds] = await Promise.all([
    getAllPersonsMerged(),
    getAllGroupsMerged(),
    getAllGenresMerged(),
    getAllGroupMetas(),
    getAllPublishedWorkPersonMap(),
    getVodProviderWorkCounts(),
    getAllPublishedWorkLastModified(),
    getAllWorkAliasSourceIds(),
  ]);
  const groupMetaByName = new Map(groupMetas.map((g) => [g.groupName, g]));
  const liveGroupSet = await loadLiveArchiveGroupsWithItems(liveArchiveGroupNames().filter((g) => groups.includes(g)), Date.now());
  const liveGroupsWithItems = liveArchiveGroupNames().filter((g) => liveGroupSet.has(g));

  // 作品0件のVODサービスはsitemapへ含めない（トップページのカード表示条件と揃える）
  const sitemappedVodProviders = VOD_PAGE_PROVIDERS.filter(
    (p) => (vodProviderWorkCounts.get(p.normalizedSlug) ?? 0) > 0,
  );

  return [
    {
      url: BASE_URL,
      changeFrequency: 'daily',
      priority: 1,
    },
    // 推しに合うサブスク診断は本体ページのみ（人物の組み合わせ結果URLは noindex のため含めない）
    {
      url: `${BASE_URL}/oshi-vod`,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    },
    // 推し活お買い物診断も本体ページのみ（人物×用途×予算の結果URL・人物選択済みURLは noindex のため含めない）
    {
      url: `${BASE_URL}/oshi-shopping`,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    },
    // 推し布教カードも本体ページのみ（人物・作品の組み合わせのカードURL・作成画面のURLは noindex のため含めない）
    {
      url: `${BASE_URL}/oshi-card`,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    },
    // 応援広告ガイド（静的ページ。内容を更新したら lastModified も更新する）
    {
      url: `${BASE_URL}/support-ads`,
      lastModified: new Date('2026-10-16'),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    },
    // 推し活サービスの総合ページ（静的ページ。ジャンルを追加・公開したら lastModified も更新する）
    {
      url: `${BASE_URL}/oshikatsu`,
      lastModified: new Date('2026-11-04'),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    },
    // 推し活グッズ制作サービス比較（静的ページ。公式サイトの確認内容を更新したら lastModified も更新する）
    {
      url: `${BASE_URL}/oshikatsu/goods-making`,
      lastModified: new Date('2026-11-04'),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    },
    // 推し活グッズ買取サービス比較（静的ページ。公式サイトの確認内容を更新したら lastModified も更新する。?group= の絞り込みURLは含めない）
    {
      url: `${BASE_URL}/oshikatsu/goods-buyback`,
      lastModified: new Date('2026-11-06'),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    },
    // ライブ参戦服・ファッションレンタル比較（静的ページ。公式サイトの確認内容を更新したら lastModified も更新する。?purpose= の絞り込みURLは含めない）
    {
      url: `${BASE_URL}/oshikatsu/fashion-rental`,
      lastModified: new Date('2026-11-06'),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    },
    {
      url: `${BASE_URL}/about`,
      lastModified: new Date('2026-08-12'),
      changeFrequency: 'yearly' as const,
      priority: 0.4,
    },
    {
      url: `${BASE_URL}/editorial-policy`,
      lastModified: new Date('2026-08-12'),
      changeFrequency: 'yearly' as const,
      priority: 0.4,
    },
    {
      url: `${BASE_URL}/disclaimer`,
      lastModified: new Date('2026-07-10'),
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    },
    {
      url: `${BASE_URL}/privacy`,
      lastModified: new Date('2026-07-10'),
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    },
    {
      url: `${BASE_URL}/contact`,
      lastModified: new Date('2026-07-10'),
      changeFrequency: 'monthly' as const,
      priority: 0.4,
    },
    ...sitemappedVodProviders.map((provider) => ({
      url: `${BASE_URL}/vod/${provider.urlSlug}`,
      changeFrequency: 'daily' as const,
      priority: 0.7,
    })),
    ...groups.map((group) => {
      const updatedAt = groupMetaByName.get(group)?.updatedAt;
      return {
        url: `${BASE_URL}${groupHrefByName(group, groupMetas)}`,
        ...(updatedAt ? { lastModified: new Date(updatedAt) } : {}),
        changeFrequency: 'weekly' as const,
        priority: 0.9,
      };
    }),
    // 過去のライブ映像特集（掲載リストに公演があり、表示できる商品が1件以上あるグループのみ。空ページは載せない）
    ...liveGroupsWithItems.map((g) => ({
      url: `${BASE_URL}${groupHrefByName(g, groupMetas)}/live`,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    })),
    ...genres.map((genre) => ({
      url: `${BASE_URL}/genre/${encodeURIComponent(genre)}`,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    })),
    ...persons.map((person) => ({
      url: `${BASE_URL}/person/${encodeURIComponent(person.name)}`,
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
    // work_aliases に統合元として登録済みのworkId（正規URLへ308される旧URL）は
    // sitemapから除外する。canonical側のworkIdはworkPersonMapに含まれる限りそのまま残る。
    ...[...workPersonMap.keys()].filter((workId) => !aliasSourceIds.has(workId)).flatMap((workId) => {
      const url = getWorkPublicUrl({ workId });
      if (!url) return [];
      const updatedAt = workLastModified.get(workId);
      return [{
        url: `${BASE_URL}${url}`,
        ...(updatedAt ? { lastModified: new Date(updatedAt) } : {}),
        changeFrequency: 'weekly' as const,
        priority: 0.7,
      }];
    }),
  ];
}
