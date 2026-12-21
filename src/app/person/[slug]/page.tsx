import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPersonWithConfigMerged, getAllPersonsMerged } from '@/lib/persons';
import { getAllStoredProductsOrThrow, type StoredCategoryData } from '@/lib/product-store';
import { getAllVerdictsOrThrow } from '@/lib/judgment-store';
import { getPublishedWorksOrThrow } from '@/lib/work-store';
import { getDisplayWorkType } from '@/lib/work-display-type';
import { getPersonMeta } from '@/lib/person-meta';
import { getAllGroupMetas } from '@/lib/group-meta';
import { groupHref, groupHrefByName } from '@/lib/group-slug';
import { getAllMembershipRecords, getMembershipRecordsForPerson } from '@/lib/group-membership-store';
import {
  careerStatusLabel,
  currentMemberships,
  displayGroupOf,
  groupMembershipRecords,
  hasExplicitMemberships,
  pastMemberships,
  personsInGroup,
  resolvePersonMemberships,
  type ResolvedMembership,
} from '@/lib/group-membership';
import { isConfirmedVodAvailability, normalizeProviderName, getVodProviderDisplayInfo } from '@/lib/vod-dedup';
import { getWorkPublicUrl } from '@/lib/work-url';
import { getInactiveProviderSlugs } from '@/lib/provider-store';
// VOD フィルタ（「今すぐ見られる」判定）は src/lib/vod-availability.ts の共通関数を使う
import { getStreamingProviders } from '@/lib/vod-availability';
import ProductTabList, { type ProductWithSection } from '@/components/ProductTabList';
import { countProductsByTab } from '@/lib/product-tabs';
import PersonCard from '@/components/PersonCard';
import WorksSection from '@/components/WorksSection';
import ProviderLogo from '@/components/ProviderLogo';
import PageViewTracker from '@/components/site/PageViewTracker';
import AffiliateSlot from '@/components/site/AffiliateSlot';
import OshiAdBanner from '@/components/affiliate/OshiAdBanner';
import PersonHero from '@/components/site/PersonHero';
import PersonQuickNav from '@/components/site/PersonQuickNav';
import StreamingNowSection from '@/components/site/StreamingNowSection';
import WorkD1Visual from '@/components/work-visual/WorkD1Visual';
import { getWorkImageDisplayMode } from '@/lib/site-settings';
import { resolveWorkVisualFromUrl } from '@/lib/work-image-display';
import FeaturedProductsSection from '@/components/site/FeaturedProductsSection';
import OshiVodEntryCta from '@/components/oshi-vod/OshiVodEntryCta';
import { buildOshiVodWithPath } from '@/lib/oshi-vod/params';
import OshiShoppingEntryCta from '@/components/oshi-shopping/OshiShoppingEntryCta';
import { buildOshiShoppingStartPath } from '@/lib/oshi-shopping/params';
import OshiCardEntryCta from '@/components/oshi-card/OshiCardEntryCta';
import { buildOshiCardEditPath } from '@/lib/oshi-card/params';
import type { ProductCategory, ApiResult, RakutenItem } from '@/types/rakuten';
import type { PersonMeta } from '@/app/api/admin/person-meta/route';
import { getGroupHeroGradient } from '@/lib/groupHeroGradient';
import { getAllDisplayOrders } from '@/lib/product-order-store';
import {
  sortProductsByPerson,
  calcDisplayTier,
  calcDisplayScore,
  type PersonDisplayContext,
} from '@/lib/product-display-score';
import {
  classifyProductForDisplay,
  dedupeProducts,
  demoteBulkResaleSets,
  isBulkResaleSet,
  isUsedListing,
  REVIEW_SECTION_LABEL,
} from '@/lib/product-curation';
import type { WorkRecord } from '@/types/work';
import { buildHeroBadgeTitles, buildInfoGenreList, normalizeTag } from '@/lib/person-display-tags';
import { ACTIVITY_LABEL } from '@/lib/person-badges';
import { Space_Grotesk, Space_Mono, Noto_Sans_JP } from 'next/font/google';
import PrNotice from '@/components/site/PrNotice';
import PersonLiveArchiveSection from '@/components/live-archive/PersonLiveArchiveSection';
import BuybackEntryCta from '@/components/oshikatsu/BuybackEntryCta';
import FashionEntryCta from '@/components/oshikatsu/FashionEntryCta';
import { filterByTenure, liveArchiveTenuresForPerson, pickSpreadPerformances } from '@/lib/live-archive/core';
import { loadLiveArchive } from '@/lib/live-archive/data';
import { loadPublicCampaigns } from '@/lib/rakuten-campaign/data';
import { liveArchiveCampaigns, pageCampaignOf, withoutCampaign } from '@/lib/rakuten-campaign/core';
import { SALE_CORNERS } from '@/lib/sale-corner/config';
import { saleAffiliateFor } from '@/lib/sale-corner/core';
import RakutenCampaignBanner from '@/components/site/RakutenCampaignBanner';
import './person-graphic.css';

// 人物ページのデザイン「C. Graphic Pop」用フォント（person-graphic.css の --pp-* を上書き）。
// next/font でビルド時にセルフホスト。日本語Webフォントは極太（900）の人物名・見出し・ロゴ用のみ
// （本文は既存のフォントスタック。トップページと同じ軽量化方針）。
const graphicDisplayFont = Space_Grotesk({ subsets: ['latin'], weight: ['700'], display: 'swap' });
const graphicMonoFont = Space_Mono({ subsets: ['latin'], weight: ['400', '700'], display: 'swap' });
const graphicJpFont = Noto_Sans_JP({ subsets: ['latin'], weight: ['900'], display: 'swap', preload: false });
const PERSON_GRAPHIC_FONT_VARS_CSS = `html:not([data-proto]):has(.oshi-person-graphic){--pp-display:${graphicDisplayFont.style.fontFamily},system-ui,sans-serif;--pp-jp:${graphicJpFont.style.fontFamily},'Hiragino Sans',system-ui,sans-serif;--pp-mono:${graphicMonoFont.style.fontFamily},ui-monospace,monospace;}`;

// ─── 商品ソート（既存ロジック・変更禁止） ─────────────────────────────────────
// ─ 中古カテゴリ商品（'中古'カテゴリ）をティア＋スコア順にソート ──────────────
// 本人名入り → 期別 → グループ → その他 の順。
// これらはすでに「新品」セクションの後に表示されるため tier 3-6 内でのソートになる。
function sortUsedProducts(products: RakutenItem[], ctx: PersonDisplayContext): RakutenItem[] {
  return [...products].sort((a, b) => {
    const ta = calcDisplayTier(a, ctx);
    const tb = calcDisplayTier(b, ctx);
    if (ta !== tb) return ta - tb;
    const sa = calcDisplayScore(a, ctx);
    const sb = calcDisplayScore(b, ctx);
    if (sb !== sa) return sb - sa;
    const aImg = a.imageUrl ? 0 : 1;
    const bImg = b.imageUrl ? 0 : 1;
    if (aImg !== bImg) return aImg - bImg;
    return (b.reviewCount * (b.reviewAverage || 0)) - (a.reviewCount * (a.reviewAverage || 0));
  });
}

// ─ 新品商品をティア優先でソート（savedOrder は同一ティア内のみ優先） ──────────
// 【中古】タイトルの商品が savedOrder に保存されていても、ティア 3+ に分類されるため
// ティア 0-2（通常新品）の下に必ず来る。
function applyDisplayOrder(
  products: RakutenItem[],
  savedOrder: string[],
  ctx: PersonDisplayContext,
): RakutenItem[] {
  // 1. tier 別にグループ化
  const tierMap = new Map<number, RakutenItem[]>();
  for (const p of products) {
    const t = calcDisplayTier(p, ctx);
    if (!tierMap.has(t)) tierMap.set(t, []);
    tierMap.get(t)!.push(p);
  }

  // 2. 各 tier を tier 昇順に並べ、tier 内は savedOrder → スコア降順
  const result: RakutenItem[] = [];
  for (const tier of [...tierMap.keys()].sort((a, b) => a - b)) {
    const group = tierMap.get(tier)!;
    if (savedOrder.length === 0) {
      group.sort((a, b) => calcDisplayScore(b, ctx) - calcDisplayScore(a, ctx));
      result.push(...group);
    } else {
      const added = new Set<string>();
      const inOrder: RakutenItem[] = [];
      for (const id of savedOrder) {
        const p = group.find((x) => x.id === id);
        if (p && !added.has(p.id)) { inOrder.push(p); added.add(p.id); }
      }
      const rest = group
        .filter((p) => !added.has(p.id))
        .sort((a, b) => calcDisplayScore(b, ctx) - calcDisplayScore(a, ctx));
      result.push(...inOrder, ...rest);
    }
  }
  return result;
}

// ─── 商品のセクション振り分け ─────────────────────────────────────────────
// 判定は src/lib/product-curation.ts の classifyProductForDisplay（取得元API＋商品名の明示的な語）。
// 判断できない商品は削除せず「その他」へ（関連商品ピックアップには出さない）。

// ─── 表示セクション定義 ───────────────────────────────────────────────────────
const DISPLAY_SECTIONS: Array<{
  label: string;
  icon: string;
  sources: ProductCategory[]; // hasAnyData 判定 & 並び順キーに使用
}> = [
  { label: '写真集・書籍', icon: '📷', sources: ['写真集', '本・雑誌'] },
  { label: 'CD', icon: '💿', sources: ['CD'] },
  { label: 'Blu-ray・DVD', icon: '📀', sources: ['Blu-ray・DVD'] },
  { label: 'グッズ', icon: '🎁', sources: ['グッズ'] },
  { label: REVIEW_SECTION_LABEL, icon: '📦', sources: [] },
];

interface Props { params: Promise<{ slug: string }> }

export const dynamic = 'force-dynamic';

// カテゴリ群のいずれかに「明示的にunrelated/deleted判定されていない」商品が
// 1件でもあれば true（未判定・自動承認・related等は候補として扱う）。
// AI判定の詳細スコアリングは複製せず、既に明確に却下された商品だけを除外する
// 簡易版（generateMetadataでの存在有無チェック専用）。
function hasUsableProducts(
  categories: ProductCategory[],
  storedData: Partial<Record<ProductCategory, StoredCategoryData>>,
  verdicts: Record<string, { verdict: string }>,
): boolean {
  for (const cat of categories) {
    for (const p of storedData[cat]?.products ?? []) {
      const v = verdicts[p.id]?.verdict;
      if (v === 'unrelated' || v === 'deleted') continue;
      return true;
    }
  }
  return false;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const name = decodeURIComponent(slug);
  const person = await getPersonWithConfigMerged(name);
  if (!person) return {};
  // 所属履歴がある人物は現在の所属グループを表示する（脱退済みのグループをタイトルに出さない）
  const displayGroup = displayGroupOf(person, await getMembershipRecordsForPerson(person.name));
  const groupText = displayGroup ? `（${displayGroup}）` : '';
  const siteOrigin = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://oshi-search.jp';

  // title/descriptionは実際に存在するデータだけから条件分岐で組み立てる。
  // いずれもcache()済みの既存取得関数のため、ページ本体側の同一呼び出しと実クエリは
  // 共有され、metadata生成のためだけに新しいDBクエリ・楽天API呼び出しは発生しない。
  const [works, storedData, verdicts] = await Promise.all([
    getPublishedWorksOrThrow(person.name).catch(() => []),
    getAllStoredProductsOrThrow(person.name).catch(() => ({})),
    getAllVerdictsOrThrow(person.name).catch(() => ({})),
  ]);
  const hasMovie = works.some((w) => getDisplayWorkType(w) === 'movie');
  const hasDrama = works.some((w) => getDisplayWorkType(w) === 'drama');
  const hasVod = works.some((w) => (w.vodProviders ?? []).some((p) => isConfirmedVodAvailability(p)));
  // カテゴリ単位で実在確認する（DBカテゴリ名とmetadata上の語句を一致させるため、
  // '写真集'カテゴリと'本・雑誌'カテゴリをまとめて「写真集」と呼ばないようにする）。
  const hasPhotobook = hasUsableProducts(['写真集'], storedData, verdicts);
  const hasMagazine = hasUsableProducts(['本・雑誌'], storedData, verdicts);
  const hasCdOrBd = hasUsableProducts(['CD', 'Blu-ray・DVD'], storedData, verdicts);
  const hasGoods = hasUsableProducts(['グッズ'], storedData, verdicts);
  const hasUsedOnly = hasUsableProducts(['中古'], storedData, verdicts);
  // titleでは「写真集」以外の商品カテゴリ（本・雑誌/CD/Blu-ray/グッズ/中古）をまとめて
  // 「関連商品」と表現する（カテゴリごとに個別の語を並べてキーワード詰め込みにしない）。
  const hasOtherProducts = hasMagazine || hasCdOrBd || hasGoods || hasUsedOnly;

  const workTopic =
    hasMovie && hasDrama ? '出演ドラマ・映画'
    : hasDrama ? '出演ドラマ'
    : hasMovie ? '出演映画'
    : works.length > 0 ? '出演作品'
    : null;

  // タイトルの優先順位: 人物名 → 所属グループ → 出演作品・配信先 → 写真集・関連商品
  // （実データに応じて各clauseを条件分岐し、存在しない情報は書かない）
  const workAndVodClause = [workTopic, hasVod ? '配信先' : null].filter((v): v is string => !!v).join('・');
  const productClause = [hasPhotobook ? '写真集' : null, hasOtherProducts ? '関連商品' : null]
    .filter((v): v is string => !!v).join('・');
  const titleClauses = [workAndVodClause, productClause].filter((c) => c.length > 0);
  const title = titleClauses.length > 0
    ? `${person.name}${groupText}の${titleClauses.join('｜')}`
    : `${person.name}${groupText}`;

  // descriptionは種別を正確に判定できるものだけ具体的な語（写真集/本・雑誌/CD・Blu-ray/グッズ）を
  // 使い、単独では種別を断定しにくい中古のみの場合だけ「関連商品」にフォールバックする。
  const descProductWords: string[] = [];
  if (hasPhotobook) descProductWords.push('写真集');
  if (hasMagazine) descProductWords.push('本・雑誌');
  if (hasCdOrBd) descProductWords.push('CD・Blu-ray');
  if (hasGoods) descProductWords.push('グッズ');
  if (hasUsedOnly && descProductWords.length === 0) descProductWords.push('関連商品');
  const descProductClause = descProductWords.join('・');

  // 2文目以降は「も」で前文とつなげるが、1文目には必ず人物名を含める
  // （商品データが無く出演作品文だけになる場合に、人物名の無い文で始まらないようにする）。
  const descSentences: string[] = [];
  if (descProductClause) {
    descSentences.push(`${person.name}の${descProductClause}を楽天で検索。`);
  }
  if (workAndVodClause) {
    descSentences.push(
      descSentences.length > 0
        ? `${workAndVodClause}もまとめて確認。`
        : `${person.name}の${workAndVodClause}をまとめて確認。`,
    );
  }
  const description = descSentences.length > 0
    ? descSentences.join('')
    : `${person.name}${groupText}の情報をまとめて紹介。`;

  return {
    title,
    description,
    alternates: {
      canonical: `${siteOrigin}/person/${encodeURIComponent(name)}`,
    },
    openGraph: { title, description, type: 'profile' },
  };
}

export default async function PersonPage({ params }: Props) {
  const { slug } = await params;
  const name = decodeURIComponent(slug);
  const person = await getPersonWithConfigMerged(name);
  if (!person) notFound();

  const [allPersons, membershipRecords] = await Promise.all([getAllPersonsMerged(), getAllMembershipRecords()]);
  const recordsByPerson = groupMembershipRecords(membershipRecords);
  const personRecords = recordsByPerson.get(person.name) ?? [];
  // 所属履歴（person_group_memberships）の行がある人物だけ、グループごとの所属状態で表示する。
  // 行が無い人物は従来どおり persons.group + person_meta の表示（displayGroup = person.group）。
  const explicitMembership = hasExplicitMemberships(personRecords);
  const displayGroup = displayGroupOf(person, personRecords);

  const [storedResult, verdictsResult, worksResult, personMetaResult, groupMetasResult, displayOrdersResult, terminatedSlugs, imageModeResult] =
    await Promise.allSettled([
      getAllStoredProductsOrThrow(person.name),
      getAllVerdictsOrThrow(person.name),
      getPublishedWorksOrThrow(person.name),
      getPersonMeta(person.name),
      getAllGroupMetas(),
      getAllDisplayOrders(person.name),
      getInactiveProviderSlugs(),
      // 作品画像の表示方式（D-1共通デザイン／従来画像表示）。失敗時は従来画像表示
      getWorkImageDisplayMode(),
    ]);
  const imageMode = imageModeResult.status === 'fulfilled' ? imageModeResult.value : 'legacy';

  const storedData: Partial<Record<ProductCategory, StoredCategoryData>> =
    storedResult.status === 'fulfilled' ? storedResult.value : {};
  const verdicts = verdictsResult.status === 'fulfilled' ? verdictsResult.value : {};
  const publishedWorks = worksResult.status === 'fulfilled' ? worksResult.value : [];
  const personMeta = personMetaResult.status === 'fulfilled' ? personMetaResult.value : null;
  const allGroupMetas = groupMetasResult.status === 'fulfilled' ? groupMetasResult.value : [];
  const groupMeta = displayGroup ? (allGroupMetas.find((g) => g.groupName === displayGroup) ?? null) : null;

  // ── 所属（現在・過去）と関連メンバー ──────────────────────────────────────
  const memberships: ResolvedMembership[] = resolvePersonMemberships(person, personMeta ?? undefined, personRecords);
  const currentGroups = currentMemberships(memberships);
  const pastGroups = pastMemberships(memberships);
  // 関連メンバーは現在の所属グループを先に、過去の所属グループ（formerGroupNames だけのものは除く）を後に。
  // 所属履歴の行が無い人物は persons.group の1グループだけ（従来と同じ）。
  const relatedGroups: { groupName: string; isPast: boolean; persons: typeof allPersons }[] = [];
  {
    const shown = new Set<string>([person.name]);
    for (const m of [...currentGroups, ...pastGroups]) {
      if (m.source === 'former_list') continue;
      const ps = personsInGroup(m.groupName, allPersons, recordsByPerson)
        .filter((p) => !shown.has(p.name))
        .slice(0, 4);
      ps.forEach((p) => shown.add(p.name));
      if (ps.length > 0) relatedGroups.push({ groupName: m.groupName, isPast: !currentGroups.includes(m), persons: ps });
    }
  }
  const membershipGroupHref = (g: string) => groupHrefByName(g, allGroupMetas);
  // 過去のライブ映像のコーナー：所属グループ（現在・卒業/脱退。掲載リストに公演が登録されているグループ）ごと。
  // 在籍期間に行われた公演だけを出す（src/lib/live-archive/core.ts isInTenure。在籍していない時期の公演を本人に結びつけない）
  const liveArchiveTenures = liveArchiveTenuresForPerson(memberships, person.name);
  const liveArchiveGroups = liveArchiveTenures.map((t) => t.groupName);
  // 「〇〇の過去ライブ映像を発掘」コーナー：所属グループのメンバーの商品データから、確認済みの公演を3つまで（読めなければ出さない）
  // 楽天のイベント情報（管理画面 /admin/rakuten-events で公開・公式確認済み・未終了のもの。読めなければ出さない）。
  // ページの案内（楽天市場の買いまわり・開催中の1件）とライブ映像特集の枠で共有する
  const campaignsNow = Date.now();
  const publicCampaignsPromise = loadPublicCampaigns(campaignsNow);
  const liveArchives = await Promise.all(liveArchiveTenures.map(async ({ groupName: g, tenure }) => {
    const memberNames = personsInGroup(g, allPersons, recordsByPerson).map((p) => p.name);
    const entries = await loadLiveArchive(g, memberNames, Date.now()).catch((err) => {
      const e = err as { name?: string; code?: string } | null;
      console.error('[live-archive] person corner unavailable:', e?.name ?? 'Error', e?.code ?? '');
      return [];
    });
    return { groupName: g, entries: pickSpreadPerformances(filterByTenure(entries, tenure), 3) };
  }));
  const publicCampaignList = await publicCampaignsPromise;
  const pageCampaign = pageCampaignOf(publicCampaignList, campaignsNow);
  const pageCampaignAffiliate = pageCampaign ? saleAffiliateFor(pageCampaign.officialUrl, SALE_CORNERS, campaignsNow) : null;
  // 同じイベントを1ページに2回出さない（ページの案内に出したものはライブ映像特集の枠から外す）
  const liveCampaigns = liveArchiveGroups.length ? withoutCampaign(liveArchiveCampaigns(publicCampaignList, campaignsNow), pageCampaign) : [];
  const displayOrders = displayOrdersResult.status === 'fulfilled' ? displayOrdersResult.value : {};
  const inactiveSlugs: Set<string> = terminatedSlugs.status === 'fulfilled' ? terminatedSlugs.value : new Set();
  const redisError =
    storedResult.status === 'rejected' ||
    worksResult.status === 'rejected' ||
    verdictsResult.status === 'rejected';

  // ── 公開対象（verdict=related）の商品を収集 ────────────────────────────
  // ① 全カテゴリの関連商品を収集（公開条件 verdict=related は従来どおり）
  //    楽天市場カテゴリに混ざった【中古】出品は中古として扱う
  // ② 重複除去（新品・中古それぞれ。ID重複は従来どおり先勝ち＋実URL・同名出品の重複も除く）
  // ③ classifyProductForDisplay でセクション振り分け
  const NEW_PRODUCT_CATS: ProductCategory[] = ['写真集', '本・雑誌', 'Blu-ray・DVD', 'グッズ', 'CD'];

  const newCandidates: RakutenItem[] = [];
  const usedCandidates: RakutenItem[] = [];
  const sourceCatOf = new Map<RakutenItem, ProductCategory>();
  let anyDataFetched = false;

  for (const cat of [...NEW_PRODUCT_CATS, '中古' as const]) {
    const catData = storedData[cat];
    if (!catData) continue;
    if (cat !== '中古') anyDataFetched = true;
    if (!Array.isArray(catData.products)) continue;
    for (const p of catData.products) {
      const v = verdicts[p.id];
      if (!v || v.verdict !== 'related') continue;
      sourceCatOf.set(p, cat);
      if (cat === '中古' || isUsedListing(p.title)) usedCandidates.push(p);
      else newCandidates.push(p);
    }
  }

  const sectionProductLookup: Record<string, RakutenItem[]> = {};
  const sectionUsedLookup: Record<string, RakutenItem[]> = {};
  for (const [list, lookup] of [
    [dedupeProducts(newCandidates), sectionProductLookup],
    [dedupeProducts(usedCandidates), sectionUsedLookup],
  ] as const) {
    for (const p of list) {
      const { section } = classifyProductForDisplay(p.title, sourceCatOf.get(p) ?? p.category, p.itemUrl);
      (lookup[section] ??= []).push(p);
    }
  }

  // 人物コンテキスト（表示スコア計算用）
  // aliases は3文字未満を除外（短い別名の誤爆対策）
  const personCtx: PersonDisplayContext = {
    name: person.name,
    groupName: person.group ?? '',
    aliases: (person.config.aliases ?? []).filter((a) => a.length >= 3),
    generation: personMeta?.generation ?? '',
  };

  // ── セクション別商品 ──────────────────────────────────────────────────────
  const sectionResults = DISPLAY_SECTIONS.map(({ label, icon, sources }) => {
    const newProducts = sectionProductLookup[label] ?? [];
    const hasAnyData = newProducts.length > 0 ||
      anyDataFetched ||
      sources.some((cat) => !!storedData[cat]);

    const savedOrder = sources.flatMap((cat) => displayOrders[cat] ?? []);
    // まとめ買い出品（【10枚セット】等）は削除せず、各セクションの末尾へ
    const sortedNew  = demoteBulkResaleSets(applyDisplayOrder(newProducts, savedOrder, personCtx));
    const sortedUsed = sortUsedProducts(sectionUsedLookup[label] ?? [], personCtx);

    const newResult: ApiResult = !hasAnyData
      ? { status: 'no_data' as const }
      : sortedNew.length > 0
      ? { status: 'ok' as const, products: sortedNew }
      : { status: 'empty' as const };
    return { label, icon, newResult, usedProducts: sortedUsed };
  });

  // 関連商品ピックアップ（おすすめ表示）用: 「その他」（種類を判断できない商品）と
  // まとめ買い出品を除く。並び順は上の sectionResults と同じ（関連度の高い順）。
  const featuredSectionResults = sectionResults
    .filter((s) => s.label !== REVIEW_SECTION_LABEL)
    .map((s) => ({
      ...s,
      newResult: s.newResult.status === 'ok'
        ? { status: 'ok' as const, products: s.newResult.products.filter((p) => !isBulkResaleSet(p.title)) }
        : s.newResult,
    }));

  // ── 全商品フラット化（ProductTabList 用）─────────────────────────────────
  // フィルタ済み sectionResults を再利用する（公開条件・verdict ロジックは変更しない）
  const allProductItems: ProductWithSection[] = sectionResults.flatMap(
    ({ label, newResult, usedProducts: su }) => [
      ...(newResult.status === 'ok'
        ? newResult.products.map((p) => ({ product: p, sectionLabel: label, isUsed: false }))
        : []),
      ...su.map((p) => ({ product: p, sectionLabel: label, isUsed: true })),
    ],
  );

  // ── VOD データ ──
  // WorksSection（クライアント）へ渡す前に終了済みサービスを除去しておく
  const publishedWorksForClient = inactiveSlugs.size > 0
    ? publishedWorks.map((w) => ({
        ...w,
        vodProviders: (w.vodProviders ?? []).filter(
          (p) => !inactiveSlugs.has(normalizeProviderName(p.providerName ?? '')),
        ),
      }))
    : publishedWorks;

  const streamingWorks = publishedWorks.filter((w) => getStreamingProviders(w, inactiveSlugs).length > 0);
  const providerWorkMap = new Map<string, { logoPath?: string; works: WorkRecord[] }>();
  for (const work of streamingWorks) {
    for (const p of getStreamingProviders(work, inactiveSlugs)) {
      const providerKey = normalizeProviderName(p.providerName);
      if (!providerWorkMap.has(providerKey)) {
        providerWorkMap.set(providerKey, { logoPath: p.logoPath, works: [] });
      }
      providerWorkMap.get(providerKey)!.works.push(work);
    }
  }
  const providerGroups = [...providerWorkMap.entries()].sort(([a], [b]) => a.localeCompare(b, 'ja'));

  // ── Stats ──
  let totalProductCount = 0;
  for (const { newResult, usedProducts: su } of sectionResults) {
    if (newResult.status === 'ok') totalProductCount += newResult.products.length;
    totalProductCount += su.length;
  }
  const hasProducts = totalProductCount > 0;
  const hasWorks   = publishedWorks.length > 0;
  const hasVod     = streamingWorks.length > 0;

  // groupPagePath はJSON-LD・プロフィール・パンくず等、複数箇所で使うため先に計算する
  // （groupMeta・displayGroup のみに依存し、以降の値には依存しないため安全に前倒しできる）
  const groupPagePath = displayGroup
    ? (groupMeta ? groupHref(groupMeta) : `/groups/${encodeURIComponent(displayGroup)}`)
    : null;

  // ── プロフィール情報行（クイックナビでの表示要否を先に判定する必要があるため
  //    レンダリング前に計算しておく。中身のロジック自体は変更していない） ──────
  const profileInfoRows: { label: string; value: ReactNode }[] = [];
  if (explicitMembership) {
    // 所属履歴がある人物：現在の所属と過去の所属（脱退・卒業はそのグループの履歴の中で表示）を分けて出す
    if (currentGroups.length > 0) {
      profileInfoRows.push({
        label: '所属',
        value: (
          <>
            {currentGroups.map((m, i) => (
              <span key={m.groupName}>
                {i > 0 && ' / '}
                <Link href={membershipGroupHref(m.groupName)} className="theme-text-link">{m.groupName}</Link>
                {m.status === 'hiatus' && '（活動休止中）'}
              </span>
            ))}
          </>
        ),
      });
    }
    if (personMeta?.generation) {
      profileInfoRows.push({ label: '期別', value: personMeta.generation });
    }
    const careerLabel = careerStatusLabel(personMeta?.careerStatus, memberships);
    if (careerLabel) {
      profileInfoRows.push({ label: '活動状況', value: careerLabel });
    }
    if (person.config.reading) {
      profileInfoRows.push({ label: '読み', value: person.config.reading });
    }
    const genres = buildInfoGenreList({
      genre: person.genre,
      primaryGenre: personMeta?.primaryGenre,
      genres: personMeta?.genres,
    });
    if (genres.length > 0) {
      profileInfoRows.push({ label: 'ジャンル', value: genres.join(' / ') });
    }
    if (personMeta?.titles && personMeta.titles.length > 0) {
      profileInfoRows.push({ label: '肩書き', value: personMeta.titles.join(' / ') });
    }
    if (personMeta?.publicRoles && personMeta.publicRoles.length > 0) {
      profileInfoRows.push({ label: '役職', value: personMeta.publicRoles.join(' / ') });
    }
    const currentJoined = currentGroups.filter((m) => m.joinedAt);
    if (currentJoined.length > 0) {
      profileInfoRows.push({
        label: '加入日',
        value: currentJoined.map((m) => (currentGroups.length > 1 ? `${m.groupName} ${m.joinedAt}` : m.joinedAt)).join(' / '),
      });
    }
    const pastWithStatus = pastGroups.filter((m) => m.source !== 'former_list');
    const pastNamesOnly = pastGroups.filter((m) => m.source === 'former_list').map((m) => m.groupName);
    if (pastWithStatus.length > 0 || pastNamesOnly.length > 0) {
      profileInfoRows.push({
        label: '過去所属',
        value: (
          <>
            {pastWithStatus.map((m) => (
              <span key={m.groupName} className="block">
                <Link href={membershipGroupHref(m.groupName)} className="theme-text-link">{m.groupName}</Link>
                {m.status && m.status !== 'unknown' && `（${ACTIVITY_LABEL[m.status]}）`}
                {m.leftAt && ` ${m.status === 'withdrawn' ? '脱退日' : m.status === 'retired' ? '引退日' : '卒業日'}：${m.leftAt}`}
              </span>
            ))}
            {pastNamesOnly.length > 0 && <span className="block">{pastNamesOnly.join(' / ')}</span>}
          </>
        ),
      });
    }
    if (person.config.aliases && person.config.aliases.length > 0) {
      profileInfoRows.push({ label: '別名・愛称', value: person.config.aliases.join(' / ') });
    }
    if (personMeta?.awards && personMeta.awards.length > 0) {
      profileInfoRows.push({ label: '受賞歴', value: personMeta.awards.join(' / ') });
    }
    if (personMeta?.membershipNote) {
      profileInfoRows.push({ label: '備考', value: personMeta.membershipNote });
    }
  } else {
    const groupLink = personMeta?.currentGroupName || person.group || null;
    if (groupLink) {
      const href = groupLink === person.group && groupPagePath
        ? groupPagePath
        : `/groups/${encodeURIComponent(groupLink)}`;
      profileInfoRows.push({
        label: '所属',
        value: <Link href={href} className="theme-text-link">{groupLink}</Link>,
      });
    }

    if (personMeta?.generation) {
      profileInfoRows.push({ label: '期別', value: personMeta.generation });
    }

    if (personMeta?.activityStatus && personMeta.activityStatus !== 'unknown') {
      profileInfoRows.push({ label: '活動状況', value: ACTIVITY_LABEL[personMeta.activityStatus] });
    }

    if (person.config.reading) {
      profileInfoRows.push({ label: '読み', value: person.config.reading });
    }

    const genres = buildInfoGenreList({
      genre: person.genre,
      primaryGenre: personMeta?.primaryGenre,
      genres: personMeta?.genres,
    });
    if (genres.length > 0) {
      profileInfoRows.push({ label: 'ジャンル', value: genres.join(' / ') });
    }

    if (personMeta?.titles && personMeta.titles.length > 0) {
      profileInfoRows.push({ label: '肩書き', value: personMeta.titles.join(' / ') });
    }

    if (personMeta?.publicRoles && personMeta.publicRoles.length > 0) {
      profileInfoRows.push({ label: '役職', value: personMeta.publicRoles.join(' / ') });
    }

    if (personMeta?.joinedAt) {
      profileInfoRows.push({ label: '加入日', value: personMeta.joinedAt.slice(0, 7) });
    }

    if (personMeta?.leftAt) {
      const statusLabel = personMeta.activityStatus === 'withdrawn' ? '脱退日' : '卒業日';
      profileInfoRows.push({ label: statusLabel, value: personMeta.leftAt.slice(0, 7) });
    }

    if (personMeta?.formerGroupNames && personMeta.formerGroupNames.length > 0) {
      profileInfoRows.push({ label: '旧所属', value: personMeta.formerGroupNames.join(' / ') });
    }

    if (person.config.aliases && person.config.aliases.length > 0) {
      profileInfoRows.push({ label: '別名・愛称', value: person.config.aliases.join(' / ') });
    }

    if (personMeta?.awards && personMeta.awards.length > 0) {
      profileInfoRows.push({ label: '受賞歴', value: personMeta.awards.join(' / ') });
    }

    if (personMeta?.membershipNote) {
      profileInfoRows.push({ label: '備考', value: personMeta.membershipNote });
    }
  }
  const hasProfileInfo = profileInfoRows.length > 0;

  // ── FAQ ──
  // 所属の質問は現在の所属だけを「メンバー」と答え、脱退・卒業したグループは「元メンバー」として答える
  // （src/lib/group-membership.ts の所属状態。所属履歴の行が無い人物は persons.group + activityStatus）。
  const leftLabel = (m: ResolvedMembership) =>
    m.status === 'withdrawn' ? '脱退' : m.status === 'retired' ? '引退' : '卒業';
  const pastSentence = (ms: ResolvedMembership[]) => {
    const parts = ms
      .filter((m) => m.source !== 'former_list')
      .map((m) => `${m.groupName}${m.leftAt ? `（${m.leftAt}${leftLabel(m)}）` : ''}`);
    return parts.length > 0 ? `以前は${parts.join('・')}に所属していました。` : '';
  };
  const currentNames = currentGroups.map((m) => m.groupName);
  const registeredPast = pastGroups.find((m) => m.source !== 'former_list');
  const membershipFaq = currentNames.length > 0
    ? {
        q: `${person.name}は${currentNames.join('・')}のメンバーですか？`,
        a: `${person.name}は${currentNames.join('・')}のメンバーです。${
          personMeta?.generation && currentGroups.some((m) => m.groupName === person.group) ? `${personMeta.generation}所属。` : ''
        }${pastSentence(pastGroups)}グループページでは全メンバーや関連情報をご確認いただけます。`,
      }
    : registeredPast
    ? {
        q: `${person.name}は${registeredPast.groupName}のメンバーですか？`,
        a: `${person.name}は${registeredPast.groupName}の元メンバーです${
          registeredPast.leftAt ? `（${registeredPast.leftAt}${leftLabel(registeredPast)}）` : `（${leftLabel(registeredPast)}）`
        }。${pastSentence(pastGroups.filter((m) => m !== registeredPast))}グループページでは全メンバーや関連情報をご確認いただけます。`,
      }
    : {
        q: `${person.name}は${person.group || 'どのグループ'}のメンバーですか？`,
        a: `${person.name}はソロアーティストです。`,
      };
  const topProviders = providerGroups.slice(0, 3).map(([n]) => getVodProviderDisplayInfo(n).displayName);
  const faqItems = [
    {
      q: `${person.name}の写真集・グッズはどこで買えますか？`,
      a: hasProducts
        ? `楽天市場・楽天ブックスで${totalProductCount}件の関連商品を掲載中です。写真集・CD・Blu-ray・グッズなど、このページからまとめてご確認いただけます。`
        : '楽天市場・楽天ブックスで関連商品をご確認ください。',
    },
    {
      q: `${person.name}の出演作品はどこで見られますか？`,
      a: hasVod
        ? `${streamingWorks.length}件の作品が配信中です。${topProviders.length > 0 ? `${topProviders.join('・')}などで視聴できます。` : ''}このページの「配信情報」セクションでご確認ください。`
        : hasWorks
        ? `出演作品を${publishedWorks.length}件掲載しています。各VODサービスでご確認ください。`
        : '配信情報は現在確認中です。',
    },
    membershipFaq,
  ];

  // ── JSON-LD ──
  const siteOrigin = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://oshi-search.jp';
  const personUrl  = `${siteOrigin}/person/${encodeURIComponent(person.name)}`;
  // JSON-LD description は、プロフィール欄（profileInfoRows）と同じ実データ（役職・
  // ジャンル・所属）だけから機械的に組み立てる。存在しない情報は生成しない。
  const jsonLdGenres = buildInfoGenreList({
    genre: person.genre,
    primaryGenre: personMeta?.primaryGenre,
    genres: personMeta?.genres,
  });
  const personDescriptionParts = [
    personMeta?.publicRoles?.length ? personMeta.publicRoles.join('・') : null,
    jsonLdGenres.length > 0 ? jsonLdGenres.join('・') : null,
    currentNames.length > 0 ? `${currentNames.join('・')}所属` : registeredPast ? `元${registeredPast.groupName}` : null,
  ].filter((v): v is string => !!v);
  // memberOf は現在の所属だけ。脱退・卒業したグループは alumniOf（元メンバー）として出す
  const orgOf = (g: string) => ({ '@type': 'Organization', name: g, url: `${siteOrigin}${membershipGroupHref(g)}` });
  const memberOfOrgs = currentNames.map(orgOf);
  const alumniOfOrgs = pastGroups.filter((m) => m.source !== 'former_list').map((m) => orgOf(m.groupName));
  const personJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: person.name,
    url: personUrl,
    ...(personDescriptionParts.length > 0 && { description: personDescriptionParts.join(' / ') }),
    ...(personMeta?.publicRoles?.length && { jobTitle: personMeta.publicRoles.join(' / ') }),
    ...(personMeta?.awards?.length && { award: personMeta.awards }),
    ...(memberOfOrgs.length > 0 ? { memberOf: memberOfOrgs.length === 1 ? memberOfOrgs[0] : memberOfOrgs } : {}),
    ...(alumniOfOrgs.length > 0 ? { alumniOf: alumniOfOrgs.length === 1 ? alumniOfOrgs[0] : alumniOfOrgs } : {}),
  };
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'ホーム', item: siteOrigin },
      ...(displayGroup && groupPagePath
        ? [{ '@type': 'ListItem', position: 2, name: displayGroup, item: `${siteOrigin}${groupPagePath}` }]
        : []),
      { '@type': 'ListItem', position: displayGroup ? 3 : 2, name: person.name, item: personUrl },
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

  const heroBackground = getGroupHeroGradient(displayGroup, person.genre);

  // ── ファーストビューの数字サマリー（配信中を最優先に表示） ──────────────────
  const heroStats = [
    { label: '配信中',     value: streamingWorks.length,  unit: '件', href: '#streaming-now' },
    { label: '出演作品',   value: publishedWorks.length,  unit: '件', href: '#works' },
    { label: '関連商品',   value: totalProductCount,      unit: '件', href: '#products' },
    { label: '配信サービス', value: providerWorkMap.size, unit: '社', href: '#vod' },
  ];

  // ── 数字付きクイックナビ（実際にそのセクションが表示される場合のみ掲載） ──────
  const quickNavItems = [
    hasVod && { label: '今すぐ見る', icon: '▶', count: streamingWorks.length, href: '#streaming-now' },
    hasWorks && { label: '出演作品', icon: '🎬', count: publishedWorks.length, href: '#works' },
    hasProducts && { label: '商品', icon: '🛍', count: totalProductCount, href: '#products' },
    hasProfileInfo && { label: 'プロフィール', icon: '👤', count: null, href: '#profile' },
  ].filter((v): v is { label: string; icon: string; count: number | null; href: string } => !!v);

  return (
    <>
      {/* ─── JSON-LD ─── */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      {/* ─── 閲覧数記録（30分以内は重複カウントしない） ─── */}
      <PageViewTracker entity="person" slug={name} />

      {/* oshi-person-graphic: 人物ページのデザイン「C. Graphic Pop」（./person-graphic.css）の適用範囲 */}
      <style dangerouslySetInnerHTML={{ __html: PERSON_GRAPHIC_FONT_VARS_CSS }} />
      <div className="page-bg oshi-person-graphic">

        {/* PR表記（ファーストビュー）。パンくずの上に置く（デザインCSSの `nav:first-of-type + div` がヒーローを指すため、パンくずとヒーローの間には挟まない） */}
        <PrNotice className="max-w-4xl mx-auto px-4 pt-3" />

        {/* ─── パンくず ─── */}
        <nav aria-label="パンくずリスト" className="breadcrumb-bar">
          <div className="max-w-4xl mx-auto px-4 py-2.5 flex items-center gap-1.5 text-xs flex-wrap" style={{ color: 'var(--ds-muted)' }}>
            <Link href="/" className="theme-text-link">ホーム</Link>
            <span style={{ opacity: 0.4 }}>›</span>
            <Link href={`/genre/${encodeURIComponent(person.genre)}`} className="theme-text-link">
              {person.genre}
            </Link>
            {displayGroup && groupPagePath && (
              <>
                <span style={{ opacity: 0.4 }}>›</span>
                <Link href={groupPagePath} className="theme-text-link">
                  {displayGroup}
                </Link>
              </>
            )}
            <span style={{ opacity: 0.4 }}>›</span>
            <span className="font-medium" style={{ color: 'var(--ds-text)' }}>{person.name}</span>
          </div>
        </nav>

        {/* ─── ファーストビュー ─── */}
        <PersonHero
          person={person}
          personMeta={personMeta}
          groupMeta={groupMeta}
          affiliation={explicitMembership ? {
            current: currentGroups.map((m) => ({ groupName: m.groupName, href: membershipGroupHref(m.groupName) })),
            past: pastGroups.map((m) => ({ groupName: m.groupName, status: m.status, leftAt: m.leftAt })),
            careerLabel: careerStatusLabel(personMeta?.careerStatus, memberships),
          } : undefined}
          groupPagePath={groupPagePath}
          heroBackground={heroBackground}
          stats={heroStats}
        />

        {/* ─── 数字付きクイックナビ ─── */}
        {quickNavItems.length > 0 && <PersonQuickNav items={quickNavItems} />}

        {/* ─── メインコンテンツ ─── */}
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-10">

          {/* ━━━ 今すぐ見られる作品 ━━━ */}
          <StreamingNowSection works={streamingWorks} terminatedSlugs={inactiveSlugs} imageMode={imageMode} />

          {/* ━━━ #推しアド（AccessTrade） ━━━ */}
          <OshiAdBanner personName={person.name} />

          {/* ━━━ VODサービス比較 ━━━ */}
          {providerGroups.length > 0 && (
            <section id="vod" aria-labelledby="vod-heading">
              <div className="flex items-center gap-2 mb-4">
                <h2 id="vod-heading" className="text-base font-bold" style={{ color: 'var(--ds-text)' }}>▶ 配信中の出演作品</h2>
                <span className="text-xs font-semibold bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                  🟢 {streamingWorks.length}件
                </span>
              </div>

              <div className="space-y-2.5">
                {providerGroups.map(([providerName, { logoPath, works: pWorks }]) => {
                  const pInfo = getVodProviderDisplayInfo(providerName);
                  return (
                  <details
                    key={providerName}
                    className="theme-card overflow-hidden"
                  >
                    <summary className="flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors [list-style:none] [&::-webkit-details-marker]:hidden" style={{ background: 'var(--ds-surface)' }}>
                      <ProviderLogo providerName={providerName} logoPath={logoPath} size="md" />
                      <h3 className="m-0 font-semibold text-sm flex-1" style={{ color: 'var(--ds-text)' }}>
                        {pInfo.displayName}
                        {pInfo.badgeLabel && (
                          <span className="ml-1.5 text-[10px] font-semibold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full align-middle">
                            {pInfo.badgeLabel}
                          </span>
                        )}
                      </h3>
                      <span className="text-xs text-green-600 bg-green-50 px-2 py-0.5 rounded-full flex-shrink-0">
                        {pWorks.length}件
                      </span>
                    </summary>
                    <div className="px-4 py-3" style={{ borderTop: '1px solid var(--ds-border)' }}>
                      {/* サービス比較後に外部VODへ進むCTA。既存のAffiliateSlotをそのまま再利用し、
                          「今すぐ見られる作品」の各作品CTAと同じ work_provider スロットを参照する
                          （このスロットに実際のアフィリエイト登録があるサービスのみ表示される。
                          未登録サービスは何も表示されず、既存のfallbackも生成しない）。 */}
                      <AffiliateSlot vodService={normalizeProviderName(providerName)} slotKey="work_provider" className="mb-3" />
                      <div className="space-y-2">
                        {pWorks.slice(0, 8).map((work) => (
                          <Link
                            key={work.id}
                            href={getWorkPublicUrl({ workId: work.id, canonicalWorkId: work.canonicalWorkId, personName: work.personName }) ?? '#'}
                            className="flex items-center gap-2 py-1 transition-colors group theme-text-link"
                            style={{ color: 'var(--ds-text)', textDecoration: 'none' }}
                          >
                            {resolveWorkVisualFromUrl(work.posterUrl, imageMode).kind === 'd1' ? (
                              // D-1 表示中（横に作品名があるため、作品名を描かない小さな D-1）
                              <span className="block w-8 flex-shrink-0">
                                <WorkD1Visual title={work.title} variant="compact" />
                              </span>
                            ) : work.posterUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={work.posterUrl}
                                alt={work.title}
                                className="w-8 h-12 object-cover rounded flex-shrink-0"
                                loading="lazy"
                              />
                            ) : (
                              <div className="w-8 h-12 rounded flex items-center justify-center text-sm flex-shrink-0" style={{ background: 'var(--ds-primary-soft)', color: 'var(--ds-muted)' }}>
                                🎬
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-medium line-clamp-2 leading-tight transition-colors" style={{ color: 'var(--ds-text)' }}>
                                {work.title}
                              </p>
                              {work.releaseYear && (
                                <p className="text-[10px] mt-0.5" style={{ color: 'var(--ds-muted)' }}>{work.releaseYear}年</p>
                              )}
                            </div>
                          </Link>
                        ))}
                        {pWorks.length > 8 && (
                          <p className="text-xs text-center pt-1" style={{ color: 'var(--ds-muted)' }}>他 {pWorks.length - 8}件</p>
                        )}
                      </div>
                    </div>
                  </details>
                  );
                })}
              </div>
              {/* 推しに合うサブスク診断への導線（現在確認できる配信作品がある人物のみ＝このセクション内に置く）。
                  この人物を選択済みの状態で /oshi-vod を開く。 */}
              <OshiVodEntryCta
                href={buildOshiVodWithPath([person.name])}
                title="この人を含めてサブスク診断"
                description={`${person.name}と他の推しの出演作品が一番見られるサービスは？`}
                style={{ marginTop: '16px' }}
              />
            </section>
          )}

          {/* ━━━ 所属グループの過去ライブ映像（在籍期間に行われた公演で、確認済みの商品がある場合だけ） ━━━ */}
          {liveArchives.filter((a) => a.entries.length > 0).map((a, i) => (
            <PersonLiveArchiveSection
              key={a.groupName}
              id={i === 0 ? 'live-archive' : `live-archive-${i + 1}`}
              groupName={a.groupName}
              entries={a.entries}
              listHref={`${membershipGroupHref(a.groupName)}/live`}
              // 同じキャンペーンを1ページに何度も出さない（複数の対象グループに所属していても最初のコーナーだけ）
              campaigns={i === 0 ? liveCampaigns : []}
            />
          ))}

          {/* ━━━ 楽天キャンペーン開催中の案内（管理画面で公開した楽天市場の買いまわり。終了後は出さない）。
              出演作・配信サービス・ライブ映像の後、関連商品の直前に置く ━━━ */}
          {pageCampaign && (
            <RakutenCampaignBanner
              campaign={pageCampaign}
              affiliate={pageCampaignAffiliate}
              pageType="person"
              pageId={name}
              style={{ marginBottom: '24px' }}
            />
          )}

          {/* ━━━ 関連商品ピックアップ（プレビュー） ━━━ */}
          <FeaturedProductsSection
            sectionResults={featuredSectionResults}
            personSlug={name}
            totalProductCount={totalProductCount}
            categoryCounts={countProductsByTab(allProductItems)}
          />

          {/* 推し活お買い物診断への導線（関連商品がある人物のみ）。この人物を選択済みの状態で /oshi-shopping を開く */}
          {hasProducts && (
            <OshiShoppingEntryCta
              href={buildOshiShoppingStartPath(person.name)}
              title="この推しのアイテムを診断"
              description={`用途と予算を選ぶだけで、${person.name}の関連商品と推し活グッズを提案`}
              style={{ marginBottom: '32px' }}
            />
          )}

          {/* ━━━ 関連商品 ━━━ */}
          <section id="products" aria-labelledby="products-heading">
            <div className="flex items-center gap-2 mb-5">
              <h2 id="products-heading" className="text-base font-bold" style={{ color: 'var(--ds-text)' }}>🛍 関連商品</h2>
              {hasProducts && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ background: 'var(--ds-primary-soft)', color: 'var(--ds-primary)' }}>
                  {totalProductCount}件
                </span>
              )}
            </div>

            {/* カテゴリタブ + ソート付き商品一覧 */}
            {sectionResults.every((r) => r.newResult.status === 'no_data' && r.usedProducts.length === 0) ? (
              <p
                className="text-sm rounded-xl border px-4 py-4"
                style={{
                  color: 'var(--ds-muted)',
                  background: 'var(--ds-surface)',
                  borderColor: 'var(--ds-border)',
                }}
              >
                {redisError
                  ? '商品情報を一時的に取得できません。データは保持されています。時間をおいて再度お試しください。'
                  : '関連商品は現在取得中です。しばらくお待ちください。'}
              </p>
            ) : (
              <ProductTabList items={allProductItems} personSlug={name} />
            )}
          </section>

          {/* ━━━ グッズの整理・買取サービスを探す（推し活グッズ買取サービス比較への案内。現在の所属グループで絞り込んで開く） ━━━ */}
          <BuybackEntryCta groupNames={currentGroups.map((m) => m.groupName)} placement="person_page" />

          {/* ━━━ ライブ参戦服を探す（ファッションレンタル比較への控えめな案内。服と人物を結びつける情報は出さない） ━━━ */}
          <FashionEntryCta placement="person_page" />

          {/* ━━━ 出演作品 ━━━ */}
          {publishedWorks.length > 0 ? (
            <section id="works" aria-labelledby="works-heading">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <h2 id="works-heading" className="text-base font-bold" style={{ color: 'var(--ds-text)' }}>🎬 出演作品</h2>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ background: 'var(--ds-primary-soft)', color: 'var(--ds-primary)' }}>
                    {publishedWorks.length}件
                  </span>
                </div>
                {hasVod && (
                  <a href="#vod" className="text-xs text-green-600 font-medium hover:underline flex items-center gap-1">
                    ▶ 配信中を見る
                  </a>
                )}
              </div>
              <WorksSection works={publishedWorksForClient} imageMode={imageMode} />
              {/* 推し布教カードへの導線（出演作品がある人物のみ＝このセクション内に置く）。この人物を選択済みで /oshi-card を開く */}
              <OshiCardEntryCta
                href={buildOshiCardEditPath(person.name, { from: 'person' })}
                title="この推しの布教カードを作る"
                description={`${person.name}のおすすめ作品を選んで、SNSでシェアできるカードに`}
                style={{ marginTop: '16px' }}
              />
            </section>
          ) : redisError ? (
            <section id="works">
              <div className="flex items-center gap-2 mb-4">
                <h2 className="text-base font-bold" style={{ color: 'var(--ds-text)' }}>🎬 出演作品</h2>
              </div>
              <p
                className="text-sm rounded-xl border px-4 py-4"
                style={{ color: 'var(--ds-muted)', background: 'var(--ds-surface)', borderColor: 'var(--ds-border)' }}
              >
                作品情報を一時的に取得できません。データは保持されています。時間をおいて再度お試しください。
              </p>
            </section>
          ) : null}

          {/* ━━━ プロフィール ━━━ */}
          {hasProfileInfo && (
            <section id="profile" aria-labelledby="profile-heading">
              <h2 id="profile-heading" className="text-base font-bold mb-4" style={{ color: 'var(--ds-text)' }}>プロフィール</h2>
              <div className="theme-card overflow-hidden">
                <dl className="divide-y" style={{ borderColor: 'var(--ds-border)' }}>
                  {profileInfoRows.map(({ label, value }) => (
                    <div
                      key={label}
                      className="grid grid-cols-[7rem_1fr] sm:grid-cols-[9rem_1fr] gap-3 px-4 py-3"
                      style={{ background: 'var(--ds-surface)' }}
                    >
                      <dt className="text-xs font-semibold self-start pt-0.5" style={{ color: 'var(--ds-muted)' }}>
                        {label}
                      </dt>
                      <dd className="text-sm font-medium" style={{ color: 'var(--ds-text)' }}>
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>
          )}

          {/* ━━━ 関連メンバー（現在の所属グループ → 過去の所属グループ） ━━━ */}
          {relatedGroups.map((rg) => (
            <section key={rg.groupName}>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold" style={{ color: 'var(--ds-text)' }}>
                  {rg.groupName} のメンバー
                  {rg.isPast && explicitMembership && (
                    <span className="ml-2 text-xs font-medium" style={{ color: 'var(--ds-muted)' }}>過去の所属</span>
                  )}
                </h2>
                <Link
                  href={rg.groupName === displayGroup && groupPagePath ? groupPagePath : membershipGroupHref(rg.groupName)}
                  className="theme-text-link text-sm font-medium"
                  style={{ textDecoration: 'none' }}
                >
                  グループページへ →
                </Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {rg.persons.map((p) => (
                  <PersonCard key={p.name} person={p} />
                ))}
              </div>
            </section>
          ))}

          {/* ━━━ FAQ ━━━ */}
          <section>
            <h2 className="text-base font-bold mb-4" style={{ color: 'var(--ds-text)' }}>よくある質問</h2>
            <div className="space-y-2">
              {faqItems.map(({ q, a }) => (
                <details
                  key={q}
                  className="theme-card overflow-hidden"
                >
                  <summary className="flex items-center gap-3 px-4 py-3.5 cursor-pointer transition-colors [list-style:none] [&::-webkit-details-marker]:hidden" style={{ background: 'var(--ds-surface)' }}>
                    <span className="font-black text-sm w-5 text-center flex-shrink-0" style={{ color: 'var(--ds-primary)' }}>Q</span>
                    <span className="font-semibold text-sm flex-1" style={{ color: 'var(--ds-text)' }}>{q}</span>
                    <span className="text-xs flex-shrink-0" style={{ color: 'var(--ds-muted)' }}>›</span>
                  </summary>
                  <div className="px-4 py-3.5" style={{ borderTop: '1px solid var(--ds-border)' }}>
                    <div className="flex gap-3">
                      <span className="text-emerald-500 font-black text-sm w-5 text-center flex-shrink-0">A</span>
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
