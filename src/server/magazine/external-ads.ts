// 推しサーチ MAGAZINE：推し活サービスのアフィリエイト管理（DB）に登録された広告を、記事の広告ブロック用の情報にまとめる（サーバー専用）。
//
// - 広告を出してよいかの判定は既存の src/lib/oshikatsu-affiliate/（core.ts の pickPublicAdCreative・getAdStatus、
//   constants.ts の OSHIKATSU_AD_BLOCKED、ad-tag.ts の checkAdTag）をそのまま使う。マガジン独自の判定・登録は作らない
// - サービス名・紹介文は推し活サービスの比較ページのデータ（src/lib/oshikatsu-services/*.ts）を使う（公式サイトで確認済みの内容）。
//   比較ページに無いサービスは管理画面の登録名だけ
// - 公開ページ用（getPublicExternalAds）は例外を投げない（DB障害時は広告なし＝ブロックを出さない）。
//   1分だけキャッシュする（記事の表示ごとに DB を読まない。管理画面で無効にしたときも1分以内に反映される）
// - 管理画面用（getAdminExternalAdCatalog）は未承認・停止中も含めて状態つきで返す（広告タグは返さない）
import 'server-only';
import { unstable_cache } from 'next/cache';
import { listOshikatsuAffiliateServicesOrThrow, getPublicOshikatsuAdsByKind } from '@/lib/oshikatsu-affiliate/store';
import { pickPublicAdCreative } from '@/lib/oshikatsu-affiliate/core';
import { checkAdTag } from '@/lib/oshikatsu-affiliate/ad-tag';
import { OSHIKATSU_ASPS, OSHIKATSU_CATEGORY_PAGE_PATHS, PARTNERSHIP_STATUSES, adBlockedReason } from '@/lib/oshikatsu-affiliate/constants';
import { OSHIKATSU_CATEGORIES, type OshikatsuCategoryId } from '@/lib/oshikatsu-services/categories';
import { OSHIKATSU_SERVICE_LINKS } from '@/lib/oshikatsu-services/links';
import { GOODS_MAKING_SERVICES } from '@/lib/oshikatsu-services/goods-making';
import { BUYBACK_SERVICES } from '@/lib/oshikatsu-services/goods-buyback';
import { FASHION_SERVICES } from '@/lib/oshikatsu-services/fashion-rental';
import { bannerFitsMagazine, isVodAdKey, vodCreativeIdFromKey, type ExternalAdInfo, type ExternalAdKind, type ExternalAdStatus } from '@/lib/magazine/affiliates';
import { getAllAffiliateProgramsOrThrow } from '@/lib/affiliate-store';
import { buildVodAdCatalog } from '@/lib/magazine/vod-ads';

export const EXTERNAL_ADS_REVALIDATE_SECONDS = 60;

/** 比較ページのデータから、サービス名・紹介文・ジャンル・比較ページへのリンクを作る */
export function externalAdProfile(
  key: string,
  registeredName: string,
  category: string,
): Pick<ExternalAdInfo, 'key' | 'name' | 'description' | 'categoryLabel' | 'guidePath' | 'guideLabel'> {
  const buyback = BUYBACK_SERVICES.find((s) => s.id === key);
  const fashion = FASHION_SERVICES.find((s) => s.id === key);
  const making = GOODS_MAKING_SERVICES.find((s) => s.id === key);
  const linkName = (OSHIKATSU_SERVICE_LINKS as Record<string, { serviceName: string } | undefined>)[key]?.serviceName;
  const name = buyback?.name ?? fashion?.name ?? linkName ?? registeredName;
  const description = buyback?.summary ?? fashion?.summary ?? making?.catchCopy ?? '';
  const cat = OSHIKATSU_CATEGORIES.find((c) => c.id === category);
  const guidePath = OSHIKATSU_CATEGORY_PAGE_PATHS[category as OshikatsuCategoryId] ?? null;
  return {
    key,
    name,
    description,
    categoryLabel: cat?.name ?? '',
    guidePath,
    guideLabel: guidePath && cat ? `${cat.name}サービスを比較する` : null,
  };
}

async function loadPublicExternalAds(keys: string[]): Promise<Record<string, ExternalAdInfo>> {
  // バナーは縮小せずに本文に入る幅のものだけ（バナーの縮小表示はしない）
  const ads = await getPublicOshikatsuAdsByKind(keys, (c) => c.kind !== 'banner' || bannerFitsMagazine(c.adHtml));
  const out: Record<string, ExternalAdInfo> = {};
  for (const [key, a] of Object.entries(ads)) {
    const tags: Partial<Record<ExternalAdKind, string>> = {};
    if (a.byKind.text) tags.text = a.byKind.text.adHtml;
    if (a.byKind.banner) tags.banner = a.byKind.banner.adHtml;
    out[key] = {
      ...externalAdProfile(key, a.serviceName, a.category),
      status: 'live',
      statusNote: null,
      kinds: { text: !!tags.text, banner: !!tags.banner },
      tags,
    };
  }
  return out;
}

const cachedPublicExternalAds = unstable_cache(loadPublicExternalAds, ['magazine-external-ads-v1'], {
  revalidate: EXTERNAL_ADS_REVALIDATE_SECONDS,
});

// ── VOD のアフィリエイト管理の素材（Task 254・判定は src/lib/magazine/vod-ads.ts）────────────────────────
/** 公開ページ用：指定した素材のうち、表示できるもの（広告コードつき）だけ */
async function loadPublicVodAds(creativeIds: number[]): Promise<Record<string, ExternalAdInfo>> {
  const wanted = new Set(creativeIds);
  const programs = await getAllAffiliateProgramsOrThrow();
  const narrowed = programs.map((p) => ({ ...p, creatives: p.creatives.filter((c) => wanted.has(c.id)) }));
  const out: Record<string, ExternalAdInfo> = {};
  for (const info of buildVodAdCatalog(narrowed, { now: Date.now(), withTag: true })) {
    if (info.status === 'live' && info.tags) out[info.key] = info;
  }
  return out;
}

const cachedPublicVodAds = unstable_cache(loadPublicVodAds, ['magazine-vod-ads-v1'], {
  revalidate: EXTERNAL_ADS_REVALIDATE_SECONDS,
});

/**
 * 公開ページ用：記事で使われている DB の広告のうち、表示できるもの（承認済み・有効・安全確認済み・停止中でない）だけ。
 * 表示できない広告は結果に含めない（＝ブロックを出さない）。例外は投げない。
 */
export async function getPublicExternalAds(keys: readonly string[]): Promise<Record<string, ExternalAdInfo>> {
  if (keys.length === 0) return {};
  const unique = [...new Set(keys)].sort();
  const oshikatsuKeys = unique.filter((k) => !isVodAdKey(k));
  const vodIds = unique.map(vodCreativeIdFromKey).filter((id): id is number => id !== null).sort((a, b) => a - b);
  // 片方の DB 障害で、もう片方の広告まで消さない
  const [oshikatsu, vod] = await Promise.all([
    oshikatsuKeys.length === 0
      ? {}
      : cachedPublicExternalAds(oshikatsuKeys).catch((err) => {
          console.error('[magazine] getPublicExternalAds failed:', String(err));
          return {};
        }),
    vodIds.length === 0
      ? {}
      : cachedPublicVodAds(vodIds).catch((err) => {
          console.error('[magazine] getPublicExternalAds (vod) failed:', String(err));
          return {};
        }),
  ]);
  return { ...oshikatsu, ...vod };
}

/** 管理画面（エディター・プレビュー・公開前チェック）用：登録されている全サービスを状態つきで（広告タグは含めない） */
export async function getAdminExternalAdCatalog(): Promise<{ ok: boolean; ads: ExternalAdInfo[] }> {
  try {
    const services = await listOshikatsuAffiliateServicesOrThrow();
    const ads = services.map((s): ExternalAdInfo => {
      const blocked = adBlockedReason(s.serviceKey);
      const usable = (kind: ExternalAdKind) =>
        s.creatives.some((c) => c.kind === kind && c.isActive && checkAdTag(s.aspId, c.adHtml).ok && (kind !== 'banner' || bannerFitsMagazine(c.adHtml)));
      // 表示されない理由は、運営者が次に何をすればよいか分かる順に（停止中 → 未承認 → 広告無効 → 素材なし）。
      // 表示してよいかの最終判定は公開ページ側（getPublicOshikatsuAdsByKind）で、既存の pickPublicAdCreative を使う
      let status: ExternalAdStatus;
      let statusNote: string | null = null;
      if (blocked) {
        status = 'blocked';
        statusNote = blocked;
      } else if (s.partnershipStatus !== 'approved') {
        status = 'not_approved';
        const partnership = PARTNERSHIP_STATUSES.find((x) => x.id === s.partnershipStatus)?.label ?? s.partnershipStatus;
        statusNote = s.aspId === 'none' ? `${partnership}・${OSHIKATSU_ASPS.find((a) => a.id === 'none')?.label ?? 'ASPなし'}` : partnership;
      } else if (!s.isAdEnabled) {
        status = 'disabled';
      } else {
        status = pickPublicAdCreative(s, s.creatives) ? 'live' : 'no_creative';
      }
      return {
        ...externalAdProfile(s.serviceKey, s.serviceName, s.category),
        status,
        statusNote,
        kinds: { text: usable('text'), banner: usable('banner') },
      };
    });
    // VOD のアフィリエイト管理の素材（マガジンの掲載位置つきのもの。広告コードは渡さない）
    const vodPrograms = await getAllAffiliateProgramsOrThrow();
    ads.push(...buildVodAdCatalog(vodPrograms, { now: Date.now() }));
    return { ok: true, ads };
  } catch (err) {
    console.error('[magazine] getAdminExternalAdCatalog failed:', String(err));
    return { ok: false, ads: [] };
  }
}

/** 管理画面用の一覧をキーで引ける形に */
export function catalogByKey(ads: readonly ExternalAdInfo[]): Record<string, ExternalAdInfo> {
  return Object.fromEntries(ads.map((a) => [a.key, a]));
}
