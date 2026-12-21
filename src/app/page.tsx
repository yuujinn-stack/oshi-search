import Link from 'next/link';
import { unstable_cache } from 'next/cache';
import { getAllPersonsEnrichedWithGenres, getAllPersonsWithConfig } from '@/lib/persons';
import { getHomeRankingData, RANKING_DATA_CACHE_TAG } from '@/lib/ranking';
import type { HomeRankingData } from '@/lib/ranking';
import type { PersonCardData } from '@/lib/persons';
import { DEFAULT_GENRE_ORDER } from '@/lib/genre-utils';
import HeroSearchForm from '@/components/site/HeroSearchForm';
import type { SuggestionItem } from '@/types/search';
import { getAllGroupMetas } from '@/lib/group-meta';
import { groupHrefByName } from '@/lib/group-slug';
import { getAllMembershipRecords } from '@/lib/group-membership-store';
import { displayGroupOf, groupMembershipRecords, listGroupNames } from '@/lib/group-membership';
import type { GroupMeta } from '@/types/group';
import { getRenderableProductTitle } from '@/lib/product-image';
import { PUBLIC_LISTING_CACHE_TAG, PUBLIC_LISTING_REVALIDATE_SECONDS } from '@/lib/public-listing-cache';
import { stripPromoTags } from '@/lib/product-curation';
import TrackedRakutenLink from '@/components/site/TrackedRakutenLink';
import { VOD_PAGE_PROVIDERS, getVodProviderWorkCounts } from '@/lib/vod-page';
import { getPhotobookHomeItems } from '@/lib/photobook-store';
import PhotobookHomeSection from '@/components/site/PhotobookHomeSection';
import HomeGroupSection from '@/components/site/HomeGroupSection';
import { buildHomeCategoryOverrides, getHomeGroupCategory } from '@/lib/home-group-category';
import OshiVodEntryCta from '@/components/oshi-vod/OshiVodEntryCta';
import OshiShoppingEntryCta from '@/components/oshi-shopping/OshiShoppingEntryCta';
import OshikatsuServicesHomeSection from '@/components/oshikatsu/OshikatsuServicesHomeSection';
import OshiAdBanner from '@/components/affiliate/OshiAdBanner';
import { isOshiAdEnabled } from '@/components/affiliate/oshi-ad-link';
import OshiCardEntryCta from '@/components/oshi-card/OshiCardEntryCta';
import type { HomeGroupItem } from '@/components/site/HomeGroupSection';
import { Space_Grotesk, Space_Mono, Noto_Sans_JP } from 'next/font/google';
import PrNotice from '@/components/site/PrNotice';
import SaleCorner from '@/components/site/SaleCorner';
import { SALE_CORNERS } from '@/lib/sale-corner/config';
import { pickSaleCorner, saleCornerLinks, salePhaseAt } from '@/lib/sale-corner/core';
import { loadLiveArchiveGroupsWithItems } from '@/lib/live-archive/data';
import './home-graphic.css';

// トップページのデザイン「C. Graphic Pop」用フォント（home-graphic.css の --pc-* を上書き）。
// next/font でビルド時にセルフホストする（外部CDNへのリクエストなし）。
// 日本語Webフォント（Noto Sans JP）は極太見出し・ロゴ用の 900 のみ。本文は既存のフォントスタックを使う
// （本文用の太さまで読み込むと、ページ内の文字に応じて多数の分割フォントが読み込まれるため）。
const graphicDisplayFont = Space_Grotesk({ subsets: ['latin'], weight: ['700'], display: 'swap' });
const graphicMonoFont = Space_Mono({ subsets: ['latin'], weight: ['400', '700'], display: 'swap' });
const graphicJpFont = Noto_Sans_JP({ subsets: ['latin'], weight: ['900'], display: 'swap', preload: false });
const GRAPHIC_FONT_VARS_CSS = `html:not([data-proto]):has(.oshi-home-graphic){--pc-display:${graphicDisplayFont.style.fontFamily},system-ui,sans-serif;--pc-jp:${graphicJpFont.style.fontFamily},'Hiragino Sans',system-ui,sans-serif;--pc-mono:${graphicMonoFont.style.fontFamily},ui-monospace,monospace;}`;

// トップのデータは1時間 Vercel Data Cache でキャッシュする（Vercel の使用量削減のため 60秒→1時間）。
// 人物・人物メタ・グループ・作品・商品・判定・写真集設定を書き込むと src/lib/public-listing-cache.ts の
// revalidatePublicListings() で PUBLIC_LISTING_CACHE_TAG ごと即時に無効化されるため、管理画面の変更は速やかに反映される。
const getCachedEnrichedData = unstable_cache(
  getAllPersonsEnrichedWithGenres,
  ['home-enriched-data'],
  { revalidate: PUBLIC_LISTING_REVALIDATE_SECONDS, tags: [PUBLIC_LISTING_CACHE_TAG] },
);

// トップページで表示している「人気検索」「人気商品」だけを取得する軽量版。
// 「今人気の人物」「急上昇」「人気作品」「注目の人物」はトップページで表示しないため
// （src/components/site/HomeDiscoverySections.tsx に退避）、それらの集計処理は走らせない。
// キャッシュキーは旧 getRankingData() 用の 'home-ranking-data' と分けている（返却形が異なるため）。
// 管理画面の revalidateTag(RANKING_DATA_CACHE_TAG) による即時失効は引き続き有効。
const getCachedRankingData = unstable_cache(
  getHomeRankingData,
  ['home-ranking-lite-data'],
  { revalidate: PUBLIC_LISTING_REVALIDATE_SECONDS, tags: [RANKING_DATA_CACHE_TAG, PUBLIC_LISTING_CACHE_TAG] },
);

const getCachedGroupMetas = unstable_cache(
  getAllGroupMetas,
  ['home-group-metas'],
  { revalidate: PUBLIC_LISTING_REVALIDATE_SECONDS, tags: [PUBLIC_LISTING_CACHE_TAG] },
);

// 所属履歴（移籍先グループ等）。所属の保存時に revalidatePublicListings() で即時に無効化される
const getCachedMembershipRecords = unstable_cache(
  getAllMembershipRecords,
  ['home-group-memberships'],
  { revalidate: PUBLIC_LISTING_REVALIDATE_SECONDS, tags: [PUBLIC_LISTING_CACHE_TAG] },
);

// 「配信サービスから探す」の0件provider除外判定専用。トップページでは詳細な
// 人物・作品データまでは取得せず、この件数マップだけを使ってカード表示可否を決める
// （Section 42: 詳細データ取得は各VODページ側で行う）。
// unstable_cache()はJSONシリアライズを行うためMapをそのまま返せず、プレーンな
// オブジェクトに変換してからキャッシュする。
async function getVodProviderWorkCountsObject(): Promise<Record<string, number>> {
  const map = await getVodProviderWorkCounts();
  return Object.fromEntries(map);
}
const getCachedVodProviderWorkCounts = unstable_cache(
  getVodProviderWorkCountsObject,
  ['home-vod-provider-counts'],
  { revalidate: PUBLIC_LISTING_REVALIDATE_SECONDS, tags: [PUBLIC_LISTING_CACHE_TAG] },
);

const HOME_PHOTOBOOK_LIMIT = 8;

async function getHomePhotobookItems(): Promise<{ female: Awaited<ReturnType<typeof getPhotobookHomeItems>>; male: Awaited<ReturnType<typeof getPhotobookHomeItems>> }> {
  const [female, male] = await Promise.all([
    getPhotobookHomeItems('female', HOME_PHOTOBOOK_LIMIT),
    getPhotobookHomeItems('male', HOME_PHOTOBOOK_LIMIT),
  ]);
  return { female, male };
}
const getCachedHomePhotobookItems = unstable_cache(
  getHomePhotobookItems,
  ['home-photobook-items'],
  { revalidate: PUBLIC_LISTING_REVALIDATE_SECONDS, tags: ['photobook-home', PUBLIC_LISTING_CACHE_TAG] },
);

const EMPTY_RANKING: HomeRankingData = {
  popularSearches: [],
  popularProducts: [],
};

// 1時間ごとに作り直す（データ変更時は revalidatePublicListings() で即時に作り直す）。値は Next.js の制約で数値リテラル。
export const revalidate = 3600;

const GENRE_EMOJI: Record<string, string> = {
  '坂道': '🌸', 'アイドル': '⭐', '元アイドル': '🌟', 'タレント': '✨', 'バラエティ': '🎪', '芸人': '😄', 'テレビ': '📺',
  '女優': '🎭', '俳優': '🎬', '声優': '🎙️', 'モデル': '👗', 'グラビア': '📸',
  '歌手': '🎤', 'アーティスト': '🎵', 'バンド': '🎸', 'シンガーソングライター': '🎸',
  '作詞家': '✍️', '作曲家': '🎼', '編曲家': '🎵', '音楽プロデューサー': '🎬', 'DJ': '🎧',
  '作家': '📝', '小説家': '📚', '漫画家': '✏️', '脚本家': '📄', '映画監督': '🎥', '監督': '🎥', 'プロデューサー': '🎬', 'クリエイター': '💡',
  'スポーツ選手': '🏃', 'アスリート': '🏆', 'ダンサー': '💃', 'コーチ': '🏅',
  'アナウンサー': '📢', 'キャスター': '📺', 'コメンテーター': '💬',
  'YouTuber': '▶️', 'インフルエンサー': '📱', '実業家': '💼', '政治家': '🏛️', '研究者': '🔬', '文化人': '🎭', '芸能界引退': '🌙',
};

const GENRE_CATEGORIES: { label: string; icon: string; genres: string[] }[] = [
  { label: 'アイドル・芸能',    icon: '⭐', genres: ['坂道', 'アイドル', '元アイドル', 'タレント', 'バラエティ', '芸人', 'テレビ'] },
  { label: '俳優・女優・モデル', icon: '🎬', genres: ['俳優', '女優', '声優', 'モデル', 'グラビア'] },
  { label: '音楽',              icon: '🎵', genres: ['歌手', 'アーティスト', 'バンド', 'シンガーソングライター', '作詞家', '作曲家', '編曲家', '音楽プロデューサー', 'DJ'] },
  { label: '文化・クリエイター', icon: '✍️', genres: ['作家', '小説家', '漫画家', '脚本家', '映画監督', '監督', 'プロデューサー', 'クリエイター'] },
  { label: 'スポーツ',          icon: '🏃', genres: ['スポーツ選手', 'アスリート', 'ダンサー', 'コーチ'] },
  { label: '報道・メディア',     icon: '📢', genres: ['アナウンサー', 'キャスター', 'コメンテーター'] },
  { label: 'その他',            icon: '💡', genres: ['YouTuber', 'インフルエンサー', '実業家', '政治家', '研究者', '文化人', '芸能界引退'] },
];

// トップページ初期表示で出す主要ジャンル（既存データ上のジャンル名）。これ以外は
// 「すべてのジャンルを見る」（<details>）の中に表示する。
const HOME_PRIMARY_GENRES = ['アイドル', '俳優', '女優', 'タレント', '歌手', 'アーティスト', '声優', 'モデル', '芸人'];

function GenrePill({ genre }: { genre: string }) {
  return (
    <Link
      href={`/genre/${encodeURIComponent(genre)}`}
      className="theme-link-pill"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        padding: '6px 12px',
        borderRadius: '999px',
        fontWeight: 600,
        fontSize: '13px',
        textDecoration: 'none',
        minHeight: '34px',
      }}
    >
      <span aria-hidden="true">{GENRE_EMOJI[genre]}</span>
      <span>{genre}</span>
    </Link>
  );
}

// ─── ページ ──────────────────────────────────────────────────────────────────────
export default async function HomePage() {
  // Redis 失敗時も200を返すため allSettled を使用
  const [enrichedResult, rankingResult, groupMetasResult, vodCountsResult, photobookResult, membershipResult] = await Promise.allSettled([
    getCachedEnrichedData(),
    getCachedRankingData(),
    getCachedGroupMetas(),
    getCachedVodProviderWorkCounts(),
    getCachedHomePhotobookItems(),
    getCachedMembershipRecords(),
  ]);

  const { persons, genres: allGenres } = enrichedResult.status === 'fulfilled'
    ? enrichedResult.value
    : { persons: getAllPersonsWithConfig() as unknown as PersonCardData[], genres: Array.from(DEFAULT_GENRE_ORDER) };

  const ranking = rankingResult.status === 'fulfilled' ? rankingResult.value : EMPTY_RANKING;
  // DB取得に失敗した場合は安全側（0件扱い）でフォールバックし、カードを一切表示しない
  // （実在しない可能性のあるproviderへのリンクを誤って出さないため）。
  const vodProviderWorkCounts: Record<string, number> = vodCountsResult.status === 'fulfilled' ? vodCountsResult.value : {};
  const availableVodProviders = VOD_PAGE_PROVIDERS.filter((p) => (vodProviderWorkCounts[p.normalizedSlug] ?? 0) > 0);
  const groupMetaList: GroupMeta[] = groupMetasResult.status === 'fulfilled' ? groupMetasResult.value : [];

  if (enrichedResult.status === 'rejected') console.error('[page] enriched data failed:', enrichedResult.reason);
  if (rankingResult.status === 'rejected') console.error('[page] ranking data failed:', rankingResult.reason);
  if (photobookResult.status === 'rejected') console.error('[page] photobook data failed:', photobookResult.reason);

  const photobookFemale = photobookResult.status === 'fulfilled' ? photobookResult.value.female : [];
  const photobookMale = photobookResult.status === 'fulfilled' ? photobookResult.value.male : [];

  // persons.group に加え、所属履歴にだけ出てくるグループ（移籍先など）も一覧・検索候補に含める
  const recordsByPerson = groupMembershipRecords(membershipResult.status === 'fulfilled' ? membershipResult.value : []);
  const groups = listGroupNames(persons, recordsByPerson);

  const heroSuggestions: SuggestionItem[] = [
    ...groups.map((g) => ({ label: g, href: groupHrefByName(g, groupMetaList), type: 'group' as const })),
    ...persons.flatMap((p) => [
      { label: p.name, sublabel: displayGroupOf(p, recordsByPerson.get(p.name)) || undefined, href: `/person/${encodeURIComponent(p.name)}`, type: 'person' as const },
      ...(p.config.aliases ?? []).map((a) => ({
        label: a, sublabel: p.name, href: `/search?q=${encodeURIComponent(a)}`, type: 'alias' as const,
      })),
    ]),
  ];

  // 「今人気の人物」「急上昇」「人気作品」「注目の人物」はトップページでは表示しない
  // （src/components/site/HomeDiscoverySections.tsx に退避。データ取得も getHomeRankingData() で省略）。
  const { popularSearches, popularProducts } = ranking;

  // ジャンルを大分類カードに振り分け（実データにあるジャンルのみ表示、未分類は「その他」に追加）
  const genreSet = new Set(allGenres);
  const expandedCategories = GENRE_CATEGORIES.map((cat) => ({
    ...cat,
    genres: cat.genres.filter((g) => genreSet.has(g)),
  }));
  const categorizedGenres = new Set(expandedCategories.flatMap((c) => c.genres));
  const uncategorized = allGenres.filter((g) => !categorizedGenres.has(g));
  const visibleCategories = expandedCategories
    .map((cat) =>
      cat.label === 'その他'
        ? { ...cat, genres: [...cat.genres, ...uncategorized] }
        : cat
    )
    .filter((cat) => cat.genres.length > 0);
  const primaryGenres = HOME_PRIMARY_GENRES.filter((g) => genreSet.has(g));
  const primaryGenreSet = new Set(primaryGenres);
  const moreCategories = visibleCategories
    .map((cat) => ({ ...cat, genres: cat.genres.filter((g) => !primaryGenreSet.has(g)) }))
    .filter((cat) => cat.genres.length > 0);

  // 「グループで探す」用。絞り込み分類は 管理画面で保存した分類（group_meta.home_category）→
  // src/lib/home-group-category.ts の一覧 → 「その他」の順で決める（グループ名・メンバーからの推測はしない）
  const homeCategoryOverrides = buildHomeCategoryOverrides(groupMetaList);
  const homeGroups: HomeGroupItem[] = groups.map((g) => ({
    name: g,
    href: groupHrefByName(g, groupMetaList),
    category: getHomeGroupCategory(g, homeCategoryOverrides),
  }));

  // 期間限定の楽天セール特設コーナー（設定: src/lib/sale-corner/config.ts）。終了したものは選ばれない。
  // このページはキャッシュされるため、開始・終了の切り替えはクライアント（SaleCorner）でも端末の時刻で確認し直す。
  // グループのURLは「グループで探す」と同じ groupHrefByName で作り、トップに出ているグループだけを載せる。
  const renderedAt = Date.now();
  const saleCorner = pickSaleCorner(SALE_CORNERS, renderedAt);
  const saleCornerConfig = saleCorner ? SALE_CORNERS.find((c) => c.id === saleCorner.id) : undefined;
  // ライブ映像一覧へのリンクは、表示できる商品があるグループだけ（空ページにリンクしない）
  const saleGroups = saleCornerConfig ? saleCornerConfig.groups.filter((name) => groups.includes(name)) : [];
  const saleLiveGroups = saleGroups.length > 0 ? await loadLiveArchiveGroupsWithItems(saleGroups, renderedAt) : new Set<string>();
  const saleLinks = saleCornerConfig
    ? saleCornerLinks(saleGroups.map((name) => {
        const href = groupHrefByName(name, groupMetaList);
        return { groupName: name, groupHref: href, liveHref: saleLiveGroups.has(name) ? `${href}/live` : null };
      }))
    : [];

  const siteOrigin = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://oshi-search.jp';
  // サイト全体のWebSite/Organization JSON-LD。個別ページ（Person/Movie等）とは異なり
  // 特定コンテンツの主張ではなくサイト自体の識別情報のため、既存の検索機能（/search?q=）
  // のみを使い、実在しない機能・情報は追加しない。
  const websiteJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: '推しサーチ',
    url: siteOrigin,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${siteOrigin}/search?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
  const organizationJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: '推しサーチ',
    url: siteOrigin,
  };

  return (
    // oshi-home-graphic: トップページのデザイン「C. Graphic Pop」（src/app/home-graphic.css）の適用範囲
    <div className="oshi-home-graphic">
      <style dangerouslySetInnerHTML={{ __html: GRAPHIC_FONT_VARS_CSS }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }} />
      {/* PR表記（ファーストビュー）。ヒーロー（section:first-of-type）の外に置き、ヒーロー用のCSSを受けないようにする */}
      <PrNotice className="max-w-[1120px] mx-auto px-4 pt-4" />
      {/* ━━━ Hero（メインコピー＋検索） ━━━ */}
      {/* すでに推しがいるユーザーがすぐ検索できるよう、スマホでも検索欄がファーストビューに入る高さに抑える */}
      <section
        style={{
          background: 'linear-gradient(135deg, var(--ds-hero-from) 0%, var(--ds-hero-to) 100%)',
          // 下側はPCで「グループで探す」が早く見えるよう上側より控えめ（スマホ幅では従来どおり32px）
          padding: 'clamp(28px, 7vw, 80px) 16px clamp(32px, 5vw, 56px)',
        }}
      >
        <div style={{ maxWidth: '640px', margin: '0 auto', textAlign: 'center' }}>
          <h1 style={{
            fontSize: 'clamp(22px, 5vw, 38px)',
            fontWeight: 900,
            color: '#fff',
            marginBottom: '10px',
            letterSpacing: '-0.02em',
            lineHeight: 1.25,
          }}>
            {/* 語の途中（「まとめ／て」等）で折れないよう、自然な区切りごとに inline-block でまとめる */}
            <span style={{ display: 'inline-block' }}>推しの出演作・配信先・商品を</span>
            <span style={{ display: 'inline-block' }}>まとめてチェック</span>
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.78)', marginBottom: '20px', fontSize: '15px', lineHeight: 1.65 }}>
            推しの名前・グループ名から探す
          </p>
          {/* 「人気:」キーワードチップはトップページでは非表示（HeroSearchForm 内に固定リストとして残している） */}
          <HeroSearchForm suggestions={heroSuggestions} showPopularKeywords={false} />
        </div>
      </section>

      {/* ━━━ グループ・ジャンルから探す ━━━ */}
      <div style={{ maxWidth: '1152px', margin: '0 auto', padding: 'clamp(24px, 5vw, 48px) 16px' }}>

        {/* 期間限定の楽天セール特設コーナー（開始前は告知・開催中・終了後は非表示）。<aside> で描画。
            スマホでも見えるよう「グループで探す」の直前に置く（セクション番号CSS〔section:nth-of-type〕には影響しない） */}
        {saleCorner && (
          <SaleCorner
            corner={saleCorner}
            links={saleLinks}
            initialPhase={salePhaseAt(saleCorner, renderedAt)}
            style={{ marginBottom: '32px' }}
          />
        )}

        {/* グループで探す */}
        <HomeGroupSection groups={homeGroups} />

        {/* 推しに合うサブスク診断への導線（「グループで探す」の優先順位は維持し、その直後に置く）。
            既存のセクション番号CSS（section:nth-of-type）に影響しないよう <aside> で描画している。 */}
        <OshiVodEntryCta
          href="/oshi-vod"
          title="推しに合うサブスクを診断"
          description="推しを選ぶだけで、一番多く見られるサービスがわかる"
          note="無料・登録不要"
          className="home-oshivod-cta"
          style={{ marginBottom: '32px' }}
        />

        {/* 推し活お買い物診断への導線（サブスク診断の直後に同じ形で置く。<aside> で描画） */}
        <OshiShoppingEntryCta
          href="/oshi-shopping"
          title="推し活お買い物診断"
          description="推し・用途・予算を選ぶだけで、推しの関連商品と推し活グッズがわかる"
          note="無料・登録不要"
          className="home-oshishopping-cta"
          style={{ marginBottom: '32px' }}
        />

        {/* 推し布教カードへの導線（お買い物診断の直後に同じ形で置く。<aside> で描画） */}
        <OshiCardEntryCta
          href="/oshi-card?from=top"
          title="推し布教カードを作る"
          description="推しとおすすめ作品を選んで、SNSでシェアできるカードに"
          note="無料・登録不要"
          className="home-oshicard-cta"
          style={{ marginBottom: '32px' }}
        />

        {/* 推し活サービス（グッズ制作・グッズ買取・ファッションレンタル）。3つの機能カードの後、「ジャンルで探す」の前。
            <aside> で描画するため既存のセクション番号CSS（section:nth-of-type）には影響しない。 */}
        <OshikatsuServicesHomeSection />

        {/* #推しアド（AccessTrade）の既存広告カード。人物ページと同じ OshiAdBanner をそのまま再利用（リンクコード・文言・
            画像読込失敗時の非表示・NEXT_PUBLIC_OSHI_AD_ENABLED による表示条件は共通）。推し活サービスの直後・「ジャンルで探す」の前。
            計測は affiliate_click（page_type=home・placement=home_after_oshikatsu）。
            <aside> で描画するため既存のセクション番号CSS（section:nth-of-type）には影響しない。
            下の余白はバナー側（className）に付けるため、広告が非表示（環境変数未設定・画像読込失敗）のときは余白も出ない。 */}
        {isOshiAdEnabled() && (
          <aside aria-label="PR 応援広告" className="home-oshiad">
            <OshiAdBanner pageType="home" placement="home_after_oshikatsu" className="mb-8" />
          </aside>
        )}

        {/* ジャンルで探す（主要ジャンルのみ初期表示。残りは <details> で展開。リンクはすべてサーバーHTMLに含まれる） */}
        <section>
          <h2 className="section-heading" style={{ fontSize: '16px', fontWeight: 700, marginBottom: '12px' }}>ジャンルで探す</h2>
          {primaryGenres.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {primaryGenres.map((genre) => (
                <GenrePill key={genre} genre={genre} />
              ))}
            </div>
          )}
          {moreCategories.length > 0 && (
            <details className="home-genre-more" style={{ marginTop: '12px' }}>
              <summary className="theme-text-link">
                <span className="home-genre-more-open">すべてのジャンルを見る</span>
                <span className="home-genre-more-close">ジャンルを閉じる</span>
              </summary>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                gap: '12px',
                marginTop: '12px',
              }}>
                {moreCategories.map((cat) => (
                  <div
                    key={cat.label}
                    style={{
                      background: 'var(--ds-surface)',
                      border: '1px solid var(--ds-border)',
                      borderRadius: 'var(--ds-radius)',
                      padding: '14px 16px',
                    }}
                  >
                    <p style={{
                      fontSize: '12px',
                      fontWeight: 700,
                      color: 'var(--ds-muted)',
                      marginBottom: '10px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      letterSpacing: '0.02em',
                    }}>
                      <span aria-hidden="true">{cat.icon}</span>
                      {cat.label}
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {cat.genres.map((genre) => (
                        <GenrePill key={genre} genre={genre} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </details>
          )}
        </section>
      </div>

      {/* ━━━ 配信サービスから探す ━━━ */}
      {availableVodProviders.length > 0 && (
        <section style={{ background: 'var(--ds-bg)', borderBottom: '1px solid var(--ds-border)', paddingTop: '24px', paddingBottom: '32px' }}>
          <div style={{ maxWidth: '1152px', margin: '0 auto', padding: '0 16px' }}>
            <h2 className="section-heading" style={{ fontSize: '16px', fontWeight: 700, marginBottom: '4px' }}>配信サービスから探す</h2>
            <p style={{ fontSize: '12px', color: 'var(--ds-muted)', marginBottom: '16px' }}>
              気になる配信サービスから、推しの出演作品を探せます。
            </p>
            <div className="vod-provider-grid">
              {availableVodProviders.map((provider) => (
                <Link
                  key={provider.urlSlug}
                  href={`/vod/${provider.urlSlug}`}
                  className="theme-card vod-provider-card"
                >
                  <span className="vod-provider-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M10 8l6 4-6 4V8z" fill="currentColor" stroke="none" />
                    </svg>
                  </span>
                  <span className="vod-provider-text">
                    <span className="vod-provider-name">{provider.displayName}</span>
                    <span className="vod-provider-desc hidden sm:block">出演作品を人物から探す</span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ━━━ 🔍 人気検索 ━━━ */}
      {popularSearches.length > 0 && (
        <section style={{ background: 'var(--ds-surface)', borderBottom: '1px solid var(--ds-border)', paddingTop: '24px', paddingBottom: '32px' }}>
          <div style={{ maxWidth: '1152px', margin: '0 auto', padding: '0 16px' }}>
            <h2 className="section-heading" style={{ fontSize: '16px', fontWeight: 700, marginBottom: '16px' }}>🔍 人気検索</h2>
            <div
              className="scrollbar-none"
              style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}
            >
              {popularSearches.map(({ keyword }, i) => (
                <Link
                  key={keyword}
                  href={`/search?q=${encodeURIComponent(keyword)}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 14px',
                    borderRadius: '999px',
                    fontSize: '13px',
                    fontWeight: 600,
                    textDecoration: 'none',
                    border: '1.5px solid var(--ds-border)',
                    background: 'var(--ds-bg)',
                    color: 'var(--ds-text)',
                    transition: 'border-color 0.15s, color 0.15s',
                    minHeight: '36px',
                  }}
                  className="theme-search-chip"
                >
                  <span style={{ fontSize: '10px', color: 'var(--ds-muted)', fontWeight: 500, minWidth: '14px' }}>{i + 1}</span>
                  {keyword}
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ━━━ 🛍 人気商品 ━━━ */}
      {popularProducts.length > 0 && (
        <section style={{ background: 'var(--ds-surface)', borderBottom: '1px solid var(--ds-border)', paddingTop: '24px', paddingBottom: '32px' }}>
          <div style={{ maxWidth: '1152px', margin: '0 auto', padding: '0 16px' }}>
            <h2 className="section-heading" style={{ fontSize: '16px', fontWeight: 700, marginBottom: '16px' }}>🛍 人気商品</h2>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, 1fr)',
              gap: '10px',
            }}
              className="popular-products-grid"
            >
              {popularProducts.map((product, i) => {
                const href = product.affiliateUrl || (product.personSlug ? `/person/${encodeURIComponent(product.personSlug)}` : '/search');
                const isExternal = !!product.affiliateUrl;
                // 楽天商品名にHTMLエンティティ（&amp; 等）が未デコードのまま混入している
                // 場合があるため、表示直前でデコードする（DBの値は変更しない）
                // 取得時点のショップの宣伝タグ（【予約】【最安値】等）は表示時点で確認できないため表示しない
                const displayTitle = stripPromoTags(getRenderableProductTitle(product.title));
                return (
                  <TrackedRakutenLink
                    key={product.productId}
                    track={isExternal ? {
                      productId: product.productId,
                      personSlug: product.personSlug,
                      title: displayTitle,
                      category: product.category,
                      imageUrl: product.imageUrl,
                      affiliateUrl: href,
                      pageType: 'home',
                      placement: 'home_popular_products',
                      position: i + 1,
                      linkElement: 'card',
                    } : null}
                    href={href}
                    target={isExternal ? '_blank' : undefined}
                    rel={isExternal ? 'noopener noreferrer sponsored' : undefined}
                    className="theme-card"
                    style={{
                      display: 'flex',
                      gap: '10px',
                      alignItems: 'center',
                      padding: '10px',
                      textDecoration: 'none',
                      borderRadius: 'var(--ds-radius)',
                    }}
                  >
                    {/* 画像 */}
                    <div style={{
                      width: '52px',
                      height: '52px',
                      flexShrink: 0,
                      borderRadius: '8px',
                      overflow: 'hidden',
                      background: 'var(--ds-border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                      {product.imageUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={product.imageUrl}
                          alt={displayTitle}
                          loading="lazy"
                          style={{ width: '100%', height: '100%', objectFit: 'contain', padding: '2px' }}
                        />
                      ) : (
                        <span style={{ fontSize: '20px' }}>🛒</span>
                      )}
                    </div>
                    {/* テキスト */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{
                        fontSize: '12px',
                        fontWeight: 600,
                        color: 'var(--ds-text)',
                        lineHeight: 1.4,
                        overflow: 'hidden',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical' as const,
                        marginBottom: '3px',
                      }}>
                        {displayTitle}
                      </p>
                      <div style={{ display: 'flex', gap: '4px', alignItems: 'center', flexWrap: 'wrap' }}>
                        {product.personSlug && (
                          <span style={{ fontSize: '10px', color: 'var(--ds-muted)' }}>{product.personSlug}</span>
                        )}
                        {product.category && (
                          <span style={{
                            fontSize: '9px',
                            fontWeight: 600,
                            background: 'var(--ds-primary-soft)',
                            color: 'var(--ds-primary)',
                            borderRadius: '4px',
                            padding: '1px 5px',
                          }}>
                            {product.category}
                          </span>
                        )}
                      </div>
                      {isExternal && (
                        <span style={{ fontSize: '9px', color: 'var(--ds-cta)', fontWeight: 600, marginTop: '2px', display: 'block' }}>
                          楽天で見る →
                        </span>
                      )}
                    </div>
                  </TrackedRakutenLink>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ━━━ 📷 写真集を探す ━━━ */}
      {(photobookFemale.length > 0 || photobookMale.length > 0) && (
        <PhotobookHomeSection femaleItems={photobookFemale} maleItems={photobookMale} />
      )}

      {/* ━━━ スタッツバー（トップページでは優先度を下げ最下部に配置） ━━━ */}
      <div className="hero-stats-bar">
        <div className="hero-stat">
          <span className="hero-stat-num">{persons.length}</span>
          <span className="hero-stat-label">登録タレント</span>
        </div>
        <div className="hero-stat-divider" aria-hidden="true" />
        <div className="hero-stat">
          <span className="hero-stat-num">{groups.length}</span>
          <span className="hero-stat-label">グループ対応</span>
        </div>
        <div className="hero-stat-divider" aria-hidden="true" />
        <div className="hero-stat">
          <span className="hero-stat-num">楽天</span>
          <span className="hero-stat-label">関連商品もまとめてチェック</span>
        </div>
        <div className="hero-stat-divider" aria-hidden="true" />
        <div className="hero-stat">
          <span className="hero-stat-num">VOD</span>
          <span className="hero-stat-label">配信先をまとめて確認</span>
        </div>
      </div>
    </div>
  );
}
