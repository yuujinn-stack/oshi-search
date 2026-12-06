import type { Metadata } from 'next';
import { getAllPersonsMerged } from '@/lib/persons';
import { getAllMembershipRecords } from '@/lib/group-membership-store';
import { groupMembershipRecords, listGroupNames } from '@/lib/group-membership';
import { getAllGroupMetas } from '@/lib/group-meta';
import { canonicalGroupSlug, groupHrefByName, isAsciiSlug } from '@/lib/group-slug';
import RedisErrorBanner from '@/components/admin/RedisErrorBanner';
import { LogoutButton } from '@/components/admin/LogoutButton';
import SaleStoryClient, { type SaleGroupChoice } from './SaleStoryClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  robots: { index: false, follow: false, noarchive: true },
};

/**
 * セール告知ストーリーズ（静止画 1枚・1080×1920 PNG）。グループの読み取りだけを行い、DB・既存データは変更しない。
 * 認証は src/proxy.ts（/admin/:path*）。動画生成（/admin/video-maker）・ストーリーズ作成（/admin/story-maker）とは別の画面。
 */
export default async function SaleStoryPage() {
  let groups: SaleGroupChoice[] = [];
  try {
    const [persons, records, groupMetas] = await Promise.all([getAllPersonsMerged(), getAllMembershipRecords(), getAllGroupMetas()]);
    const names = listGroupNames(persons, groupMembershipRecords(records));
    groups = names.map((name) => {
      const meta = groupMetas.find((m) => m.groupName === name);
      const slug = meta ? canonicalGroupSlug(meta) : '';
      return { name, pagePath: groupHrefByName(name, groupMetas), slug: isAsciiSlug(slug) ? slug : undefined };
    });
  } catch (err) {
    return <RedisErrorBanner detail={String(err)} />;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex items-start justify-between mb-6">
        <div>
          <a href="/admin/instagram" className="text-xs text-violet-600 hover:text-violet-700 font-semibold">← Instagram管理へ戻る</a>
          <h1 className="text-2xl font-black text-slate-800 mt-1">🛍️ セール告知ストーリーズ（静止画）</h1>
          <p className="text-sm text-gray-500 mt-1">
            楽天スーパーSALE などのセール期間に、1枚で完結するストーリーズ画像（1080×1920 PNG）と誘導先URLを作ります。リンクスタンプは Instagram アプリで置いてください。
          </p>
        </div>
        <div className="flex items-center gap-3 mt-1 flex-wrap text-xs">
          <LogoutButton className="text-gray-400 hover:text-red-500" />
        </div>
      </div>
      <SaleStoryClient groups={groups} serverNow={Date.now()} />
    </div>
  );
}
