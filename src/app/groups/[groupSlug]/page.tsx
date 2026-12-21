import GraphicPageStyles from '@/components/site/GraphicPageStyles';
import TrackedRakutenLink from '@/components/site/TrackedRakutenLink';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { getAllPersonsMerged } from '@/lib/persons';
import { getPublishedWorks } from '@/lib/work-store';
import { getAllStoredProducts, CATEGORIES } from '@/lib/product-store';
import { getAllVerdicts } from '@/lib/judgment-store';
import { normalizeProviderName, getVodProviderDisplayInfo } from '@/lib/vod-dedup';
import { getConfirmedProviders } from '@/lib/vod-availability';
import OshiVodEntryCta from '@/components/oshi-vod/OshiVodEntryCta';
import { buildOshiVodGroupPath, buildOshiVodWithPath } from '@/lib/oshi-vod/params';
import { canSelectWholeGroup } from '@/lib/oshi-vod/picker';
import { getWorkPublicUrl } from '@/lib/work-url';
import { dedupeWorksByCanonicalId } from '@/lib/group-works';
import { getInactiveProviderSlugs } from '@/lib/provider-store';
import { getAllPersonMetas } from '@/lib/person-meta';
import { getAllMembershipRecords } from '@/lib/group-membership-store';
import { buildGroupRoster, groupMembershipRecords, listGroupNames, personsInGroup } from '@/lib/group-membership';
import { getAllGroupMetasOrThrow, getAllGroupMetas } from '@/lib/group-meta';
import { getPublicGroupNote } from '@/lib/group-note';
import { groupHref, groupHrefByName, resolveGroupFromSlug, resolveGroupName, canonicalGroupSlug, SLUG_TO_GROUP_NAME } from '@/lib/group-slug';
import RedisErrorBanner from '@/components/admin/RedisErrorBanner';
import PersonCard from '@/components/PersonCard';
import MemberSection from '@/components/site/MemberSection';
import type { GroupMemberCardData } from '@/components/site/GroupMemberCard';
import WorkCard from '@/components/WorkCard';
import WorkD1Visual from '@/components/work-visual/WorkD1Visual';
import { getWorkImageDisplayMode } from '@/lib/site-settings';
import { resolveWorkVisualFromUrl, type WorkImageDisplayMode } from '@/lib/work-image-display';
import { getDisplayWorkType, DISPLAY_WORK_TYPE_LABEL } from '@/lib/work-display-type';
import ProviderLogo from '@/components/ProviderLogo';
import type { WorkRecord } from '@/types/work';
import type { RakutenItem } from '@/types/rakuten';
import type { ProductCategory, ActivityStatus } from '@/types/person';
import type { VodProvider } from '@/types/vod';
import type { PersonMeta } from '@/app/api/admin/person-meta/route';
import type { PersonWithConfig } from '@/types/person';
import type { GroupMeta } from '@/types/group';
import PageViewTracker from '@/components/site/PageViewTracker';
import { getGroupHeroGradient } from '@/lib/groupHeroGradient';
import PrNotice from '@/components/site/PrNotice';
import LiveArchiveBrowser from '@/components/live-archive/LiveArchiveBrowser';
import RakutenCampaignBox from '@/components/live-archive/RakutenCampaignBox';
import BuybackEntryCta from '@/components/oshikatsu/BuybackEntryCta';
import FashionEntryCta from '@/components/oshikatsu/FashionEntryCta';
import { hasLiveArchive } from '@/lib/live-archive/core';
import { liveArchiveFromStored } from '@/lib/live-archive/data';
import { loadPublicCampaigns } from '@/lib/rakuten-campaign/data';
import { liveArchiveCampaigns, pageCampaignOf, withoutCampaign } from '@/lib/rakuten-campaign/core';
import { SALE_CORNERS } from '@/lib/sale-corner/config';
import { saleAffiliateFor } from '@/lib/sale-corner/core';
import RakutenCampaignBanner from '@/components/site/RakutenCampaignBanner';

export const dynamic = 'force-dynamic';

interface Props {
  params: Promise<{ groupSlug: string }>;
}

// ─── 定数 ──────────────────────────────────────────────────────────────────────
const MAX_PRODUCTS_PER_SECTION = 12;
const MAX_WORKS_PER_PROVIDER = 6;
const MAX_WORKS_PER_DECADE = 12;
/** 「過去のライブ映像を探す」コーナーに出す公演数（残りは /groups/<slug>/live） */
const MAX_LIVE_ARCHIVE_ON_GROUP = 3;

// ─── 活動状態 ──────────────────────────────────────────────────────────────────
const ACTIVITY_LABEL: Record<ActivityStatus, string> = {
  active: '現役',
  graduated: '卒業',
  withdrawn: '脱退',
  hiatus: '休止中',
  retired: '引退',
  unknown: '不明',
};
const ACTIVITY_BADGE_CLS: Record<ActivityStatus, string> = {
  active: 'bg-green-100 text-green-700',
  graduated: 'bg-blue-100 text-blue-700',
  withdrawn: 'bg-red-100 text-red-600',
  hiatus: 'bg-amber-100 text-amber-700',
  retired: 'bg-gray-200 text-gray-500',
  unknown: 'bg-gray-100 text-gray-400',
};

type EnrichedMember = PersonWithConfig & {
  meta: PersonMeta;
  effectiveStatus: ActivityStatus;
  /** このグループとの所属の脱退・卒業日（所属履歴の行 → 無ければ person_meta.leftAt） */
  leftAt?: string;
};

function toCardData(m: EnrichedMember): GroupMemberCardData {
  return {
    name: m.name,
    group: m.group,
    genre: m.genre,
    generation: m.meta.generation,
    activityStatus: m.effectiveStatus,
    leftAt: m.leftAt,
  };
}

const GENRE_BADGE: Record<string, string> = {
  '坂道': 'bg-pink-100 text-pink-700',
  '芸人': 'bg-yellow-100 text-yellow-700',
  'テレビ': 'bg-blue-100 text-blue-700',
  'アーティスト': 'bg-purple-100 text-purple-700',
  '俳優': 'bg-green-100 text-green-700',
};

const PRODUCT_DISPLAY: Array<{
  label: string;
  icon: string;
  cats: ProductCategory[];
  usedKeywords: string[];
}> = [
  { label: '本・写真集', icon: '📷', cats: ['写真集', '本・雑誌'], usedKeywords: ['写真集', 'フォトブック', 'ムック'] },
  { label: 'CD',         icon: '💿', cats: ['CD'],           usedKeywords: ['CD', 'シングル', 'アルバム'] },
  { label: 'Blu-ray・DVD', icon: '📀', cats: ['Blu-ray・DVD'], usedKeywords: ['DVD', 'Blu-ray', 'ブルーレイ', 'ライブ', 'コンサート'] },
  { label: 'グッズ',     icon: '🎁', cats: ['グッズ'],        usedKeywords: ['グッズ', 'カレンダー', 'ポスター', 'トレカ'] },
];

// ─── ユーティリティ ────────────────────────────────────────────────────────────
// 公開してよい配信情報（src/lib/vod-availability.ts の共通関数。人物ページ等と同一判定）
function getPublicProviders(work: WorkRecord, terminatedSlugs: Set<string>): VodProvider[] {
  return getConfirmedProviders(work.vodProviders, terminatedSlugs);
}

// ─── 作品コンパクトリンク ──────────────────────────────────────────────────────
// imageMode: 作品画像の表示方式。D-1 表示中は横に作品名があるため、作品名を描かない小さな D-1（compact）
function CompactWorkLink({ work, imageMode = 'legacy' }: { work: WorkRecord; imageMode?: WorkImageDisplayMode }) {
  const href = getWorkPublicUrl({ workId: work.id, canonicalWorkId: work.canonicalWorkId, personName: work.personName }) ?? '#';
  return (
    <Link href={href} className="flex items-center gap-2 p-2 rounded-lg hover:bg-indigo-50 transition-colors group">
      {resolveWorkVisualFromUrl(work.posterUrl, imageMode).kind === 'd1' ? (
        <span className="block w-10 flex-shrink-0">
          <WorkD1Visual title={work.title} typeLabel={DISPLAY_WORK_TYPE_LABEL[getDisplayWorkType(work)]} variant="compact" />
        </span>
      ) : work.posterUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={work.posterUrl}
          alt={work.title}
          className="w-10 h-14 object-cover rounded-lg flex-shrink-0"
          loading="lazy"
        />
      ) : (
        <div className="w-10 h-14 bg-gray-100 rounded-lg flex items-center justify-center text-gray-300 text-base flex-shrink-0">
          🎬
        </div>
      )}
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-700 line-clamp-2 group-hover:text-indigo-600 transition-colors leading-tight">
          {work.title}
        </p>
        {work.releaseYear && (
          <p className="text-[10px] text-gray-400 mt-0.5">{work.releaseYear}年</p>
        )}
      </div>
    </Link>
  );
}

// ─── 商品カード ────────────────────────────────────────────────────────────────
function MiniProductCard({
  product,
  used,
  sectionLabel,
  position,
  groupName,
}: {
  product: RakutenItem;
  used?: boolean;
  sectionLabel: string;
  position: number;
  /** GA4 affiliate_click の group_name 用（表示・リンクには使わない） */
  groupName: string;
}) {
  const href = product.affiliateUrl || product.itemUrl;
  return (
    <TrackedRakutenLink
      // グループページでは人物を特定できないため、人物ページ由来の商品メタデータは上書きしない（クリック数のみ加算）
      track={{
        productId: product.id,
        personSlug: '',
        groupName,
        title: product.title,
        category: used ? '中古' : sectionLabel,
        imageUrl: product.imageUrl,
        affiliateUrl: href,
        pageType: 'group',
        placement: 'group_products',
        position,
        linkElement: 'card',
        saveMeta: false,
      }}
      href={href}
      target="_blank"
      rel="noopener noreferrer sponsored"
      className="mini-product-link overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all block"
      style={{
        background: 'var(--ds-surface)',
        border: `1px solid ${used ? '#fcd34d' : 'var(--ds-border)'}`,
        borderRadius: 'var(--ds-radius)',
      }}
    >
      {product.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={product.imageUrl}
          alt={product.title}
          className="w-full aspect-square object-contain p-1.5"
          style={{ background: '#f8f9fa' }}
          loading="lazy"
        />
      ) : (
        <div
          className="w-full aspect-square flex items-center justify-center text-2xl"
          style={{ background: '#f8f9fa', color: '#d1d5db' }}
        >
          🛒
        </div>
      )}
      <div className="p-2">
        {used && (
          <span className="text-[10px] text-amber-600 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full">
            中古
          </span>
        )}
        <p
          className="mini-product-name text-[11px] font-medium line-clamp-2 mt-1 transition-colors"
          style={{ color: 'var(--ds-text)' }}
        >
          {product.title.replace(/^【中古】\s*/, '')}
        </p>
        {product.price > 0 && (
          <p className="text-xs font-black mt-1" style={{ color: 'var(--ds-cta)' }}>
            ¥{product.price.toLocaleString()}
          </p>
        )}
      </div>
    </TrackedRakutenLink>
  );
}

// ─── 改名通知ページ ────────────────────────────────────────────────────────────
function RenameNoticePage({
  groupName,
  renamedTo,
  renamedToHref,
  endedAt,
}: {
  groupName: string;
  renamedTo: string;
  renamedToHref: string;
  endedAt?: string;
}) {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center">
        <div className="text-5xl mb-4">→</div>
        <h1 className="text-xl font-bold text-slate-800 mb-2">{groupName}</h1>
        <p className="text-gray-500 mb-1">
          このグループは <strong className="text-slate-700">{renamedTo}</strong> に改名されました
        </p>
        {endedAt && (
          <p className="text-sm text-gray-400 mb-6">{endedAt}</p>
        )}
        <Link
          href={renamedToHref}
          className="inline-block px-6 py-3 bg-indigo-600 text-white font-semibold rounded-xl hover:bg-indigo-700 transition-colors"
        >
          {renamedTo} のページへ →
        </Link>
      </div>
    </div>
  );
}

// ─── メタデータ ────────────────────────────────────────────────────────────────
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { groupSlug } = await params;
  const allGroupMetas = await getAllGroupMetas();
  const meta = resolveGroupFromSlug(groupSlug, allGroupMetas);
  // resolveGroupName: GroupMeta なし・slug 未設定でも固定マッピングでグループ名を解決
  const groupName = resolveGroupName(groupSlug, allGroupMetas) ?? decodeURIComponent(groupSlug);

  const [allPersons, membershipRecords] = await Promise.all([getAllPersonsMerged(), getAllMembershipRecords()]);
  // 所属履歴（person_group_memberships）にだけ所属があるグループ（移籍先など）も対象にする
  const memberCount = personsInGroup(groupName, allPersons, groupMembershipRecords(membershipRecords)).length;
  if (memberCount === 0) return {};

  const siteOrigin = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://oshi-search.jp';
  // meta なしでも: groupSlug が固定マッピングにあればそれが canonical slug、なければエンコード
  const slug = meta
    ? canonicalGroupSlug(meta)
    : (SLUG_TO_GROUP_NAME[groupSlug] ? groupSlug : encodeURIComponent(groupName));

  const title = `${groupName} | メンバー・出演作品・グッズ・配信情報まとめ`;
  const description = `${groupName}のメンバー${memberCount}人の出演作品・配信中作品・写真集・CD・Blu-ray・グッズをまとめて掲載。楽天で購入・VODで視聴できます。`;
  return {
    title,
    description,
    openGraph: { title, description, type: 'website' },
    alternates: {
      canonical: `${siteOrigin}/groups/${slug}`,
    },
  };
}

// ─── ページ ────────────────────────────────────────────────────────────────────
export default async function GroupsPage({ params }: Props) {
  const { groupSlug } = await params;

  // ── GroupMeta 取得 + メンバー取得 ──
  // 互いに依存しないため並列実行（直列だと group_meta 取得完了までメンバー取得が遅延していた）
  const [groupMetaResult, allPersons, membershipRecords] = await Promise.all([
    getAllGroupMetasOrThrow().then(
      (data) => ({ data, error: false }),
      () => ({ data: [] as GroupMeta[], error: true }),
    ),
    getAllPersonsMerged(),
    getAllMembershipRecords(),
  ]);
  const recordsByPerson = groupMembershipRecords(membershipRecords);
  const allGroupMetas = groupMetaResult.data;
  const groupMetaRedisError = groupMetaResult.error;

  // ── スラッグ解決 & canonical リダイレクト ──
  const resolvedMeta = resolveGroupFromSlug(groupSlug, allGroupMetas);

  if (resolvedMeta) {
    const canonical = canonicalGroupSlug(resolvedMeta);
    if (groupSlug !== canonical) {
      permanentRedirect(`/groups/${canonical}`);
    }
  }

  // resolveGroupName: GroupMeta.slug 未設定でも固定マッピングでグループ名を解決
  const groupName = resolvedMeta?.groupName
    ?? resolveGroupName(groupSlug, allGroupMetas)
    ?? decodeURIComponent(groupSlug);
  const groupMeta: GroupMeta | null = resolvedMeta ?? null;

  // ── メンバー抽出 ──
  // persons.group が このグループ、または所属履歴（person_group_memberships）にこのグループがある人物（現在・過去）
  const members = personsInGroup(groupName, allPersons, recordsByPerson);

  void groupMetaRedisError;

  if (members.length === 0) {
    if (groupMetaRedisError && !resolvedMeta) {
      return (
        <RedisErrorBanner
          title="グループ情報を一時的に取得できません"
          detail="Redisのリクエスト制限または接続エラーにより、グループの改名・解散情報を確認できませんでした。データは保持されています。"
        />
      );
    }
    const successorGroup = allGroupMetas.find(
      (g) => (g.formerNames ?? []).includes(groupName) || g.renamedFrom === groupName,
    );
    if (groupMeta?.activityStatus === 'renamed' && groupMeta.renamedTo) {
      return (
        <RenameNoticePage
          groupName={groupName}
          renamedTo={groupMeta.renamedTo}
          renamedToHref={groupHrefByName(groupMeta.renamedTo, allGroupMetas)}
          endedAt={groupMeta.endedAt}
        />
      );
    }
    if (successorGroup) {
      return (
        <RenameNoticePage
          groupName={groupName}
          renamedTo={successorGroup.groupName}
          renamedToHref={groupHref(successorGroup)}
        />
      );
    }
    notFound();
  }

  const genre = members[0]?.genre;

  // ── 全メンバーのデータ + PersonMeta + 終了済みVODスラグ を並列取得 ──
  // 楽天のイベント情報（管理画面 /admin/rakuten-events で公開・公式確認済み・未終了のもの）。ページの案内（楽天市場の買いまわり・
  // 開催中の1件）と、過去のライブ映像特集（掲載リストに公演が登録されているグループ。src/lib/live-archive/core.ts hasLiveArchive）のキャンペーン枠で共有する
  const liveArchiveGroup = hasLiveArchive(groupName);
  const campaignsNow = Date.now();
  const [memberDataList, personMetaMap, terminatedSlugs, publicCampaignList, imageMode] = await Promise.all([
    Promise.all(
      members.map(async (m) => {
        const [works, storedProducts, verdicts] = await Promise.all([
          getPublishedWorks(m.name),
          getAllStoredProducts(m.name),
          getAllVerdicts(m.name),
        ]);
        return { member: m, works, storedProducts, verdicts };
      }),
    ),
    getAllPersonMetas().catch(() => ({} as Record<string, PersonMeta>)),
    getInactiveProviderSlugs(),
    loadPublicCampaigns(campaignsNow),
    // 作品画像の表示方式（失敗時は従来画像表示。例外は投げない）
    getWorkImageDisplayMode(),
  ]);

  const pageCampaign = pageCampaignOf(publicCampaignList, campaignsNow);
  const pageCampaignAffiliate = pageCampaign ? saleAffiliateFor(pageCampaign.officialUrl, SALE_CORNERS, campaignsNow) : null;
  // 同じイベントを1ページに2回出さない（ページの案内に出したものはライブ映像特集の枠から外す）
  const liveCampaigns = liveArchiveGroup ? withoutCampaign(liveArchiveCampaigns(publicCampaignList, campaignsNow), pageCampaign) : [];

  // ── メンバー分類 ──────────────────────────────────────────────────────────────
  // 状態は「このグループとの所属」の状態（src/lib/group-membership.ts）。所属履歴の行が無い人物は
  // 従来どおり person_meta.activityStatus（persons.group についての状態）。
  const roster = buildGroupRoster(groupName, members, personMetaMap, recordsByPerson);
  const membershipByName = new Map(roster.members.map((e) => [e.person.name, e.membership]));
  const enrichedMembers: EnrichedMember[] = members.map((m) => {
    const meta = personMetaMap[m.name] ?? {};
    const membership = membershipByName.get(m.name);
    const effectiveStatus: ActivityStatus = membership?.status ?? 'active';
    return { ...m, meta, effectiveStatus, leftAt: membership?.leftAt };
  });

  // formerGroupNames にだけこのグループがある人物（従来の「他グループから来た元メンバー」）
  const formerMembersFromOther: EnrichedMember[] = buildGroupRoster(
    groupName,
    allPersons.filter((p) => !membershipByName.has(p.name)),
    personMetaMap,
    recordsByPerson,
  ).formerFromList.map(({ person: p }) => ({
    ...p,
    meta: personMetaMap[p.name] ?? {},
    effectiveStatus: (personMetaMap[p.name]?.activityStatus ?? 'unknown') as ActivityStatus,
    leftAt: personMetaMap[p.name]?.leftAt,
  }));

  const activeMembers = enrichedMembers.filter(
    (m) => m.effectiveStatus === 'active' || m.effectiveStatus === 'hiatus',
  );
  const formerMembersInGroup = enrichedMembers.filter((m) =>
    ['graduated', 'withdrawn', 'retired'].includes(m.effectiveStatus),
  );
  const allFormerMembers: EnrichedMember[] = [...formerMembersInGroup, ...formerMembersFromOther];

  const hasStatusData = members.some((m) => membershipByName.get(m.name)?.status);
  const hasGenerationData = [...enrichedMembers, ...formerMembersFromOther].some(
    (m) => m.meta.generation,
  );

  const generationMap = new Map<string, EnrichedMember[]>();
  for (const m of [...enrichedMembers, ...formerMembersFromOther]) {
    const gen = m.meta.generation ?? '未設定';
    if (!generationMap.has(gen)) generationMap.set(gen, []);
    generationMap.get(gen)!.push(m);
  }
  const generationGroups = [...generationMap.entries()].sort(([a], [b]) => {
    if (a === '未設定') return 1;
    if (b === '未設定') return -1;
    return parseInt(a) - parseInt(b);
  });

  const allTimeMembers: EnrichedMember[] = [...enrichedMembers, ...formerMembersFromOther];

  // ── 作品を統合済みの正規作品ID（work_aliases の統合先。人物ページ・作品ページのリンクと同じ単位）で重複排除 ──
  const allWorks = dedupeWorksByCanonicalId(memberDataList.flatMap(({ works }) => works)).sort(
    (a, b) => (b.releaseYear ?? 0) - (a.releaseYear ?? 0),
  );

  const workProviders = new Map<string, VodProvider[]>();
  for (const work of allWorks) {
    workProviders.set(work.id, getPublicProviders(work, terminatedSlugs));
  }

  const streamingWorks = allWorks.filter((w) =>
    (workProviders.get(w.id) ?? []).some((p) => ['flatrate', 'free', 'ads'].includes(p.type)),
  );

  // WorkCard（クライアント）へ渡す前に終了済みサービスを除去
  const streamingWorksForClient = terminatedSlugs.size > 0
    ? streamingWorks.map((w) => ({
        ...w,
        vodProviders: (w.vodProviders ?? []).filter(
          (p) => !terminatedSlugs.has(normalizeProviderName(p.providerName ?? '')),
        ),
      }))
    : streamingWorks;

  const decadeMap = new Map<string, WorkRecord[]>();
  for (const work of allWorks) {
    const year = work.releaseYear;
    const key = year ? `${Math.floor(year / 10) * 10}年代` : '年代不明';
    if (!decadeMap.has(key)) decadeMap.set(key, []);
    decadeMap.get(key)!.push(work);
  }
  const decades = [...decadeMap.entries()].sort(([a], [b]) => {
    if (a === '年代不明') return 1;
    if (b === '年代不明') return -1;
    return parseInt(b) - parseInt(a);
  });

  const movieWorks = allWorks.filter((w) => w.type === 'movie');
  const tvWorks = allWorks.filter((w) => w.type === 'tv');

  const providerWorkMap = new Map<string, { logoPath?: string; works: WorkRecord[] }>();
  for (const work of allWorks) {
    for (const p of workProviders.get(work.id) ?? []) {
      if (!['flatrate', 'free', 'ads'].includes(p.type)) continue;
      const providerKey = normalizeProviderName(p.providerName);
      if (!providerWorkMap.has(providerKey)) {
        providerWorkMap.set(providerKey, { logoPath: p.logoPath, works: [] });
      }
      providerWorkMap.get(providerKey)!.works.push(work);
    }
  }
  const providerGroups = [...providerWorkMap.entries()].sort(([a], [b]) =>
    a.localeCompare(b, 'ja'),
  );

  // ── 商品集約 ──
  const newProductMap = new Map<string, RakutenItem>();
  const usedProductMap = new Map<string, RakutenItem>();

  for (const { storedProducts, verdicts } of memberDataList) {
    for (const cat of CATEGORIES) {
      const catData = storedProducts[cat];
      if (!catData) continue;
      for (const p of catData.products) {
        const v = verdicts[p.id];
        if (!v || v.verdict !== 'related') continue;
        if (v.source !== 'manual' && v.score < 70) continue;
        if (p.isUsed || cat === '中古') {
          if (!usedProductMap.has(p.id)) usedProductMap.set(p.id, p);
        } else {
          if (!newProductMap.has(p.id)) newProductMap.set(p.id, p);
        }
      }
    }
  }

  const productSections = PRODUCT_DISPLAY.map(({ label, icon, cats, usedKeywords }) => {
    const newProducts = [...newProductMap.values()]
      .filter((p) => cats.includes(p.category))
      .sort((a, b) => b.relevanceScore - a.relevanceScore);

    const usedProducts = [...usedProductMap.values()]
      .filter((p) => {
        const t = p.title.replace(/^【中古】\s*/, '');
        return usedKeywords.some((kw) => t.includes(kw));
      })
      .sort((a, b) => b.relevanceScore - a.relevanceScore);

    return { label, icon, newProducts, usedProducts };
  });

  const totalProductCount = newProductMap.size + usedProductMap.size;

  // ── 過去のライブ映像（掲載リストの商品だけ。読み込み済みの商品データから作る） ──
  const liveEntries = liveArchiveGroup
    ? liveArchiveFromStored(groupName, memberDataList.map((d) => d.storedProducts), Date.now())
    : [];
  // 掲載リストに登録があっても、商品データで確認できる公演が無ければコーナーを出さない
  const showLiveArchive = liveEntries.length > 0;
  const groupPath = groupHrefByName(groupName, allGroupMetas);
  const groupGaId = resolvedMeta ? canonicalGroupSlug(resolvedMeta) : groupSlug;

  // ── 関連グループ ──
  const allGroups = listGroupNames(allPersons, recordsByPerson);
  const relatedGroupNames = allGroups.filter((g) => {
    if (g === groupName) return false;
    return personsInGroup(g, allPersons, recordsByPerson).some((p) => p.genre === genre);
  });

  // ── FAQ ──
  const topProviders = providerGroups.slice(0, 3).map(([name]) => getVodProviderDisplayInfo(name).displayName);
  const faqItems = [
    {
      q: `${groupName}のメンバーは何人ですか？`,
      a: hasStatusData && allFormerMembers.length > 0
        ? `現役メンバーは${activeMembers.length}人です。卒業・脱退メンバーを含めた歴代メンバーは${allTimeMembers.length}人います。`
        : `${members.length}人のメンバーが登録されています。`,
    },
    {
      q: `${groupName}はどこで視聴できますか？`,
      a: streamingWorks.length > 0
        ? `${streamingWorks.length}件の出演作品が配信中です。${topProviders.length > 0 ? `${topProviders.join('・')}などで視聴できます。` : ''}`
        : '現在、配信情報を確認中です。各VODサービスで検索してみてください。',
    },
    {
      q: `${groupName}の写真集・グッズはどこで買えますか？`,
      a: totalProductCount > 0
        ? `このページから楽天市場・楽天ブックスで${totalProductCount}件の関連商品を購入できます。写真集・CD・Blu-ray・グッズなどを掲載しています。`
        : '楽天市場・楽天ブックスで関連商品を検索できます。',
    },
  ];

  // ── JSON-LD ──
  const siteOrigin = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://oshi-search.jp';
  const slug = groupMeta
    ? canonicalGroupSlug(groupMeta)
    : (SLUG_TO_GROUP_NAME[groupSlug] ? groupSlug : encodeURIComponent(groupName));
  const groupUrl = `${siteOrigin}/groups/${slug}`;

  const formerNames = new Set(formerMembersInGroup.map((m) => m.name));
  const toPersonLd = (m: { name: string }) => ({
    '@type': 'Person',
    name: m.name,
    url: `${siteOrigin}/person/${encodeURIComponent(m.name)}`,
  });
  const orgJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: groupName,
    url: groupUrl,
    // member は現在のメンバーだけ。卒業・脱退したメンバーは alumni（元メンバーを現所属と誤認させない）
    member: members.filter((m) => !formerNames.has(m.name)).map(toPersonLd),
    ...(allFormerMembers.length > 0 ? { alumni: allFormerMembers.map(toPersonLd) } : {}),
  };

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'ホーム', item: siteOrigin },
      { '@type': 'ListItem', position: 2, name: groupName, item: groupUrl },
    ],
  };

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqItems.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  };

  const heroBackground = getGroupHeroGradient(groupName, genre);
  const badge = GENRE_BADGE[genre] ?? 'bg-gray-100 text-gray-600';

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <PageViewTracker entity="group" slug={groupSlug} />

      <div className="page-bg oshi-graphic-page oshi-graphic-page--group">
        <GraphicPageStyles />

        {/* PR表記（ファーストビュー）。パンくずの上に置く（デザインCSSの `nav:first-of-type + div` がヒーローを指すため、パンくずとヒーローの間には挟まない） */}
        <PrNotice className="max-w-4xl mx-auto px-4 pt-3" />

        {/* パンくずリスト */}
        <nav aria-label="パンくずリスト" className="breadcrumb-bar">
          <div className="max-w-4xl mx-auto px-4 py-2.5 flex items-center gap-1.5 text-xs" style={{ color: 'var(--ds-muted)' }}>
            <Link href="/" className="theme-text-link">ホーム</Link>
            <span style={{ opacity: 0.4 }}>›</span>
            <span className="font-medium" style={{ color: 'var(--ds-text)' }}>{groupName}</span>
          </div>
        </nav>

        {/* ヒーロー */}
        <div className="py-10 px-4" style={{ background: heroBackground }}>
          <div className="max-w-4xl mx-auto">
            <div className="flex items-center gap-4">
              <div aria-hidden="true" data-initial={groupName[0]} className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center text-white text-3xl font-black flex-shrink-0 select-none" />
              <div>
                <h1 className="text-3xl font-black text-white">{groupName}</h1>
                <span className={`inline-block mt-1.5 text-xs px-3 py-1 rounded-full font-bold ${badge}`}>
                  {genre}
                </span>
                {getPublicGroupNote(groupMeta?.note) && (
                  <p className="text-white/70 text-sm mt-2 leading-relaxed max-w-sm">
                    {getPublicGroupNote(groupMeta?.note)}
                  </p>
                )}
              </div>
            </div>

            {/* 統計バー */}
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                {
                  label: hasStatusData ? '現役メンバー' : 'メンバー',
                  value: hasStatusData ? activeMembers.length : members.length,
                  unit: '人',
                },
                {
                  label: '卒業・脱退',
                  value: hasStatusData ? allFormerMembers.length : 0,
                  unit: '人',
                  hidden: !hasStatusData,
                },
                { label: '出演作品', value: allWorks.length, unit: '件' },
                { label: '関連商品', value: totalProductCount, unit: '件' },
              ].map(({ label, value, unit, hidden }) => (
                hidden ? null :
                <div key={label} className="bg-white/15 backdrop-blur-sm rounded-xl px-3 py-2.5 text-center">
                  <p className="text-white/70 text-[11px]">{label}</p>
                  {value > 0 ? (
                    <p className="text-white font-black text-xl mt-0.5 leading-none">
                      {value.toLocaleString()}
                      <span className="text-sm font-medium ml-0.5">{unit}</span>
                    </p>
                  ) : (
                    <p className="text-white/50 text-sm mt-1">なし</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="max-w-4xl mx-auto px-4 py-8 space-y-10">

          {/* ━━━ 改名・解散バナー ━━━ */}
          {groupMeta?.activityStatus === 'renamed' && groupMeta.renamedTo && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 flex items-center gap-3 flex-wrap">
              <span className="text-blue-700 text-sm">
                このグループは <strong>{groupMeta.renamedTo}</strong> に改名されました
                {groupMeta.endedAt && ` （${groupMeta.endedAt}）`}
              </span>
              <Link
                href={groupHrefByName(groupMeta.renamedTo, allGroupMetas)}
                className="text-sm font-semibold text-blue-600 hover:underline ml-auto"
              >
                {groupMeta.renamedTo} のページへ →
              </Link>
            </div>
          )}
          {groupMeta?.activityStatus === 'disbanded' && (
            <div className="bg-gray-100 border border-gray-200 rounded-xl px-4 py-3">
              <span className="text-gray-600 text-sm">
                このグループは解散しました
                {groupMeta.endedAt && ` （${groupMeta.endedAt}）`}
              </span>
              {getPublicGroupNote(groupMeta.note) && (
                <span className="text-gray-400 text-xs ml-2">{getPublicGroupNote(groupMeta.note)}</span>
              )}
            </div>
          )}
          {groupMeta?.renamedFrom && (
            <div className="bg-white border border-gray-100 rounded-xl px-4 py-2.5 flex items-center gap-2 text-sm text-gray-500">
              <span className="text-gray-400 text-xs">旧グループ名:</span>
              <span className="font-medium text-slate-600">{groupMeta.renamedFrom}</span>
              {(groupMeta.formerNames ?? []).filter((n) => n !== groupMeta.renamedFrom).map((n) => (
                <span key={n} className="font-medium text-slate-600">/ {n}</span>
              ))}
            </div>
          )}

          {/* ━━━ 推しに合うサブスク診断への導線 ━━━
              現役メンバー（activeMembers：/oshi-vod の人物選択と同じ判定）が12人以下なら全員を選択済みで開く。
              12人を超える（または現役0人の）グループは自動選択せず、メンバーを選びやすい状態で開く。 */}
          {canSelectWholeGroup(activeMembers.length) ? (
            <OshiVodEntryCta
              href={buildOshiVodWithPath(activeMembers.map((m) => m.name))}
              title="このグループ全員でサブスク診断"
              description={`${groupName}の${activeMembers.length}人の出演作品が一番見られるサービスは？`}
            />
          ) : (
            <OshiVodEntryCta
              href={buildOshiVodGroupPath(groupName)}
              title="このグループから推しを選んで診断"
              description={`${groupName}のメンバーから推しを選んで、一番見られるサービスを診断`}
              buttonLabel="選ぶ"
            />
          )}

          {/* ━━━ 1. メンバー ━━━ */}
          <section className="space-y-8">

            {hasStatusData && allFormerMembers.length > 0 ? (
              <MemberSection
                title="現役メンバー"
                members={activeMembers.map(toCardData)}
              />
            ) : (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-base font-bold" style={{ color: 'var(--ds-text)' }}>メンバー一覧</h2>
                  <span className="text-xs" style={{ color: 'var(--ds-muted)' }}>{members.length}人</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {members.map((m) => (
                    // 所属履歴で他グループから加わった人物も、このグループのメンバーとして表示する
                    <PersonCard key={m.name} person={{ ...m, group: groupName }} />
                  ))}
                </div>
              </div>
            )}

            {allFormerMembers.length > 0 && (
              <MemberSection
                title="卒業・脱退メンバー"
                members={allFormerMembers.map(toCardData)}
              />
            )}

            {hasGenerationData && (
              <details className="theme-card overflow-hidden">
                <summary className="flex items-center justify-between px-4 py-3 cursor-pointer transition-colors [list-style:none] [&::-webkit-details-marker]:hidden" style={{ background: 'var(--ds-surface)' }}>
                  <span className="font-semibold text-sm" style={{ color: 'var(--ds-text)' }}>期別メンバー</span>
                  <span className="text-xs" style={{ color: 'var(--ds-muted)' }}>{generationGroups.length}期</span>
                </summary>
                <div className="p-4 space-y-4" style={{ borderTop: '1px solid var(--ds-border)' }}>
                  {generationGroups.map(([gen, genMembers]) => (
                    <div key={gen}>
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ background: 'var(--ds-primary-soft)', color: 'var(--ds-primary)' }}>
                          {gen}
                        </span>
                        <span className="text-xs" style={{ color: 'var(--ds-muted)' }}>{genMembers.length}人</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {genMembers.map((m) => (
                          <Link
                            key={m.name}
                            href={`/person/${encodeURIComponent(m.name)}`}
                            className="theme-group-chip flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors"
                            style={{ textDecoration: 'none' }}
                          >
                            {m.name}
                            {m.effectiveStatus !== 'active' && (
                              <span className={`text-[9px] px-1 py-0.5 rounded-full ${ACTIVITY_BADGE_CLS[m.effectiveStatus]}`}>
                                {ACTIVITY_LABEL[m.effectiveStatus]}
                              </span>
                            )}
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            )}

          </section>

          {/* ━━━ 2. 配信中の出演作品 ━━━ */}
          <section>
            <div className="flex items-center gap-3 mb-4">
              <h2 className="text-base font-bold" style={{ color: 'var(--ds-text)' }}>配信中の出演作品</h2>
              {streamingWorks.length > 0 && (
                <span className="text-xs font-semibold bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                  🟢 {streamingWorks.length}件
                </span>
              )}
            </div>
            {streamingWorks.length > 0 ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {streamingWorksForClient.slice(0, 12).map((work) => (
                    <WorkCard key={work.id} work={work} imageMode={imageMode} />
                  ))}
                </div>
                {streamingWorks.length > 12 && (
                  <p className="text-xs text-center mt-3" style={{ color: 'var(--ds-muted)' }}>
                    他 {streamingWorks.length - 12}件の配信中作品あり
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm px-4 py-3 rounded-xl" style={{ color: 'var(--ds-muted)', background: 'var(--ds-surface)', border: '1px solid var(--ds-border)' }}>
                現在、配信情報を確認中です
              </p>
            )}
          </section>

          {/* ━━━ 3. 年代別作品 ━━━ */}
          {allWorks.length > 0 && (
            <section>
              <h2 className="text-base font-bold mb-4" style={{ color: 'var(--ds-text)' }}>年代別作品</h2>
              <div className="space-y-2.5">
                {decades.map(([decade, works], idx) => (
                  <details
                    key={decade}
                    open={idx === 0}
                    className="theme-card overflow-hidden"
                  >
                    <summary className="flex items-center justify-between px-4 py-3 cursor-pointer transition-colors [list-style:none] [&::-webkit-details-marker]:hidden">
                      <span className="font-semibold text-sm" style={{ color: 'var(--ds-text)' }}>{decade}</span>
                      <span className="text-xs" style={{ color: 'var(--ds-muted)' }}>{works.length}件</span>
                    </summary>
                    <div className="p-4" style={{ borderTop: '1px solid var(--ds-border)' }}>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                        {works.slice(0, MAX_WORKS_PER_DECADE).map((work) => (
                          <CompactWorkLink key={work.id} work={work} imageMode={imageMode} />
                        ))}
                      </div>
                      {works.length > MAX_WORKS_PER_DECADE && (
                        <p className="text-xs text-center mt-2" style={{ color: 'var(--ds-muted)' }}>
                          他 {works.length - MAX_WORKS_PER_DECADE}件
                        </p>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            </section>
          )}

          {/* ━━━ 4. ジャンル別 ━━━ */}
          {allWorks.length > 0 && (
            <section>
              <h2 className="text-base font-bold mb-4" style={{ color: 'var(--ds-text)' }}>映画・ドラマ別</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { label: '映画', icon: '🎬', works: movieWorks },
                  { label: 'ドラマ・TV', icon: '📺', works: tvWorks },
                ].map(({ label, icon, works: typeWorks }) => (
                  <details
                    key={label}
                    className="theme-card overflow-hidden"
                  >
                    <summary className="flex items-center justify-between px-4 py-3 cursor-pointer transition-colors [list-style:none] [&::-webkit-details-marker]:hidden">
                      <span className="font-semibold text-sm" style={{ color: 'var(--ds-text)' }}>
                        {icon} {label}
                      </span>
                      <span className="text-xs" style={{ color: 'var(--ds-muted)' }}>{typeWorks.length}件</span>
                    </summary>
                    <div className="p-4" style={{ borderTop: '1px solid var(--ds-border)' }}>
                      {typeWorks.length > 0 ? (
                        <>
                          <div className="grid grid-cols-1 gap-1">
                            {typeWorks.slice(0, 10).map((work) => (
                              <CompactWorkLink key={work.id} work={work} imageMode={imageMode} />
                            ))}
                          </div>
                          {typeWorks.length > 10 && (
                            <p className="text-xs text-center mt-2" style={{ color: 'var(--ds-muted)' }}>
                              他 {typeWorks.length - 10}件
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="text-xs" style={{ color: 'var(--ds-muted)' }}>出演作品を整理中です</p>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            </section>
          )}

          {/* ━━━ 5. 配信サービス別作品 ━━━ */}
          {providerGroups.length > 0 && (
            <section>
              <h2 className="text-base font-bold mb-4" style={{ color: 'var(--ds-text)' }}>配信サービス別作品</h2>
              <div className="space-y-2.5">
                {providerGroups.map(([providerName, { logoPath, works: pWorks }]) => {
                  const pInfo = getVodProviderDisplayInfo(providerName);
                  return (
                  <details
                    key={providerName}
                    className="theme-card overflow-hidden"
                  >
                    <summary className="flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors [list-style:none] [&::-webkit-details-marker]:hidden">
                      <ProviderLogo
                        providerName={providerName}
                        logoPath={logoPath}
                        size="md"
                      />
                      <span className="font-semibold text-sm flex-1" style={{ color: 'var(--ds-text)' }}>
                        {pInfo.displayName}
                        {pInfo.badgeLabel && (
                          <span className="ml-1.5 text-[10px] font-semibold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full align-middle">
                            {pInfo.badgeLabel}
                          </span>
                        )}
                      </span>
                      <span className="text-xs text-green-600 bg-green-50 px-2 py-0.5 rounded-full">
                        {pWorks.length}件
                      </span>
                    </summary>
                    <div className="p-4" style={{ borderTop: '1px solid var(--ds-border)' }}>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                        {pWorks.slice(0, MAX_WORKS_PER_PROVIDER).map((work) => (
                          <CompactWorkLink key={work.id} work={work} imageMode={imageMode} />
                        ))}
                      </div>
                      {pWorks.length > MAX_WORKS_PER_PROVIDER && (
                        <p className="text-xs text-center mt-2" style={{ color: 'var(--ds-muted)' }}>
                          他 {pWorks.length - MAX_WORKS_PER_PROVIDER}件
                        </p>
                      )}
                    </div>
                  </details>
                  );
                })}
              </div>
            </section>
          )}

          {/* ━━━ 5.5 過去のライブ映像を探す（掲載リストに公演があり、商品データで確認できたグループのみ） ━━━ */}
          {showLiveArchive && (
            <section id="live-archive" aria-labelledby="live-archive-heading">
              <h2 id="live-archive-heading" className="text-base font-bold mb-1" style={{ color: 'var(--ds-text)' }}>過去のライブ映像を探す</h2>
              <p className="text-xs mb-4" style={{ color: 'var(--ds-muted)' }}>
                好きになる前のライブも、ライブDVD・Blu-rayで見られます。公演ごとにDVD／Blu-ray・初回盤／通常盤をまとめています。
              </p>
              <LiveArchiveBrowser
                groupName={groupName}
                groupId={groupGaId}
                entries={liveEntries}
                placement="group_page"
                limit={MAX_LIVE_ARCHIVE_ON_GROUP}
                moreHref={`${groupPath}/live`}
              />
              {liveCampaigns.length > 0 && (
                <div className="mt-4">
                  <RakutenCampaignBox campaigns={liveCampaigns} placement="group_live_archive" groupId={groupGaId} />
                </div>
              )}
            </section>
          )}

          {/* ━━━ ライブ参戦服を探す（ライブ映像コーナーの下。ファッションレンタル比較への控えめな案内） ━━━ */}
          <FashionEntryCta placement="group_page" />

          {/* ━━━ 楽天キャンペーン開催中の案内（管理画面で公開した楽天市場の買いまわり。終了後は出さない）。
              配信・ライブ映像の後、関連商品の直前に置く ━━━ */}
          {pageCampaign && (
            <RakutenCampaignBanner campaign={pageCampaign} affiliate={pageCampaignAffiliate} pageType="group" pageId={groupGaId} />
          )}

          {/* ━━━ 6. 関連商品 ━━━ */}
          <section>
            <h2 className="text-base font-bold mb-4" style={{ color: 'var(--ds-text)' }}>関連商品</h2>
            {productSections.some((s) => s.newProducts.length > 0 || s.usedProducts.length > 0) ? (
              <div className="space-y-7">
                {productSections.map(({ label, icon, newProducts, usedProducts }) => {
                  if (newProducts.length === 0 && usedProducts.length === 0) return null;
                  const totalCount = newProducts.length + usedProducts.length;
                  const maxNew = MAX_PRODUCTS_PER_SECTION;
                  const displayNew = newProducts.slice(0, maxNew);
                  const remaining = maxNew - displayNew.length;
                  const displayUsed = usedProducts.slice(0, remaining);
                  const displayed = displayNew.length + displayUsed.length;

                  return (
                    <div key={label}>
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="text-sm font-semibold" style={{ color: 'var(--ds-text)' }}>
                          {icon} {label}
                        </h3>
                        <span className="text-xs" style={{ color: 'var(--ds-muted)' }}>{totalCount}件</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                        {displayNew.map((p, i) => (
                          <MiniProductCard key={p.id} product={p} sectionLabel={label} position={i + 1} groupName={groupName} />
                        ))}
                        {displayUsed.map((p, i) => (
                          <MiniProductCard key={p.id} product={p} used sectionLabel={label} position={displayNew.length + i + 1} groupName={groupName} />
                        ))}
                      </div>
                      {totalCount > displayed && (
                        <p className="text-xs text-center mt-2" style={{ color: 'var(--ds-muted)' }}>
                          他 {totalCount - displayed}件
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm px-4 py-3 rounded-xl" style={{ color: 'var(--ds-muted)', background: 'var(--ds-surface)', border: '1px solid var(--ds-border)' }}>
                関連商品は確認中です
              </p>
            )}
          </section>

          {/* ━━━ グッズの整理・買取サービスを探す（推し活グッズ買取サービス比較への案内。このグループで絞り込んで開く） ━━━ */}
          <BuybackEntryCta groupNames={[groupName]} placement="group_page" />

          {/* ━━━ 7. 関連グループ ━━━ */}
          {relatedGroupNames.length > 0 && (
            <section>
              <h2 className="text-base font-bold mb-4" style={{ color: 'var(--ds-text)' }}>関連グループ</h2>
              <div className="flex flex-wrap gap-2.5">
                {relatedGroupNames.map((g) => (
                  <Link
                    key={g}
                    href={groupHrefByName(g, allGroupMetas)}
                    className="theme-group-chip flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium shadow-sm"
                    style={{ textDecoration: 'none', minHeight: '44px' }}
                  >
                    {g}
                    <span className="text-xs" style={{ color: 'var(--ds-muted)', opacity: 0.5 }}>›</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* ━━━ 8. FAQ ━━━ */}
          <section>
            <h2 className="text-base font-bold mb-4" style={{ color: 'var(--ds-text)' }}>よくある質問</h2>
            <div className="space-y-2">
              {faqItems.map(({ q, a }) => (
                <details
                  key={q}
                  className="theme-card overflow-hidden"
                >
                  <summary className="flex items-center gap-3 px-4 py-3.5 cursor-pointer transition-colors [list-style:none] [&::-webkit-details-marker]:hidden" style={{ background: 'var(--ds-surface)' }}>
                    <span className="font-black text-sm flex-shrink-0 w-5 text-center" style={{ color: 'var(--ds-primary)' }}>Q</span>
                    <span className="font-semibold text-sm flex-1" style={{ color: 'var(--ds-text)' }}>{q}</span>
                    <span className="text-xs flex-shrink-0" style={{ color: 'var(--ds-muted)' }}>›</span>
                  </summary>
                  <div className="px-4 py-3.5" style={{ borderTop: '1px solid var(--ds-border)' }}>
                    <div className="flex gap-3">
                      <span className="text-emerald-500 font-black text-sm flex-shrink-0 w-5 text-center">A</span>
                      <p className="text-sm leading-relaxed" style={{ color: 'var(--ds-muted)' }}>{a}</p>
                    </div>
                  </div>
                </details>
              ))}
            </div>
          </section>

        </div>
      </div>
    </>
  );
}
