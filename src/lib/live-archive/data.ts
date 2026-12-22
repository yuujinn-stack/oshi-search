// 過去のライブ映像発掘特集のデータ取得（サーバー専用）。
// 商品は既存の products（人物×保存カテゴリ）の「Blu-ray・DVD」行を読むだけ（書き込み・楽天APIの呼び出しはしない）。
// 楽天のキャンペーンは楽天イベント管理のテーブルを読むだけ。テーブルが無い・読めないときは枠を出さない。
import 'server-only';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '@/db/client';
import { products as productsTable } from '@/db/schema';
import { withPriceFreshness } from '@/lib/price-freshness';
import { getAllPersonsMerged } from '@/lib/persons';
import { getAllMembershipRecords } from '@/lib/group-membership-store';
import { groupMembershipRecords, personsInGroup } from '@/lib/group-membership';
import { listPublishedOpenEvents, neonEventDb } from '@/lib/rakuten-event/store';
import { liveArchiveCampaigns, publicCampaigns, type PublicCampaign } from '@/lib/rakuten-campaign/core';
import type { StoredCategoryData } from '@/lib/product-store';
import type { ProductCategory } from '@/types/person';
import type { RakutenItem } from '@/types/rakuten';
import { buildLiveArchive, hasLiveArchive, indexByBooksNumber, type LiveArchiveEntry, type LiveArchiveUse } from './core';

/** 掲載リストの商品はすべて楽天ブックスの DVD 検索で取得した「Blu-ray・DVD」カテゴリにある */
const LIVE_CATEGORY: ProductCategory = 'Blu-ray・DVD';

function withFreshness(items: RakutenItem[], nowMs: number): RakutenItem[] {
  return items.map((p) => withPriceFreshness(p, nowMs));
}

/** グループページ用：ページで読み込み済みのメンバーの商品データから作る（追加のDB読み取りなし） */
export function liveArchiveFromStored(
  groupName: string,
  storedList: Array<Partial<Record<ProductCategory, StoredCategoryData>>>,
  nowMs: number,
): LiveArchiveEntry[] {
  if (!hasLiveArchive(groupName)) return [];
  const items = storedList.flatMap((s) => s[LIVE_CATEGORY]?.products ?? []);
  return buildLiveArchive(groupName, indexByBooksNumber(withFreshness(items, nowMs)));
}

/**
 * 一覧ページ用：メンバーの「Blu-ray・DVD」行だけを読む。
 * use は掲載リストの使い道（既定 'site'。動画の作品選定は 'video'＝サイト専用の公演・盤を使わない）
 */
export async function loadLiveArchive(groupName: string, memberNames: string[], nowMs: number, use: LiveArchiveUse = 'site'): Promise<LiveArchiveEntry[]> {
  if (!hasLiveArchive(groupName) || memberNames.length === 0) return [];
  const rows = await db.select({ items: productsTable.items }).from(productsTable)
    .where(and(inArray(productsTable.personName, memberNames), eq(productsTable.category, LIVE_CATEGORY)));
  const items = rows.flatMap((r) => (Array.isArray(r.items) ? (r.items as RakutenItem[]) : []));
  return buildLiveArchive(groupName, indexByBooksNumber(withFreshness(items, nowMs)), use);
}

/**
 * グループごとの掲載公演数（表示できる商品が1件以上ある公演の数）。メンバーの決め方は一覧ページと同じ（現在・過去の所属を含む）。
 * 掲載リストに公演が無いグループは 0。DB はまとめて1回だけ読む。use は掲載リストの使い道（動画の作品選定は 'video'）。
 * 読めないときは例外（呼ぶ側で扱う）
 */
export async function loadLiveArchiveCounts(groupNames: string[], nowMs: number, use: LiveArchiveUse = 'site'): Promise<Map<string, number>> {
  const out = new Map<string, number>([...new Set(groupNames)].map((g) => [g, 0]));
  const targets = [...out.keys()].filter(hasLiveArchive);
  if (targets.length === 0) return out;
  const [persons, records] = await Promise.all([getAllPersonsMerged(), getAllMembershipRecords()]);
  const groupRecords = groupMembershipRecords(records);
  const membersOf = new Map(targets.map((g) => [g, personsInGroup(g, persons, groupRecords).map((p) => p.name)]));
  const allNames = [...new Set([...membersOf.values()].flat())];
  if (allNames.length === 0) return out;
  const rows = await db.select({ personName: productsTable.personName, items: productsTable.items }).from(productsTable)
    .where(and(inArray(productsTable.personName, allNames), eq(productsTable.category, LIVE_CATEGORY)));
  const itemsOf = new Map(rows.map((r) => [r.personName, Array.isArray(r.items) ? (r.items as RakutenItem[]) : []]));
  for (const [g, names] of membersOf) {
    const items = names.flatMap((n) => itemsOf.get(n) ?? []);
    out.set(g, buildLiveArchive(g, indexByBooksNumber(withFreshness(items, nowMs)), use).length);
  }
  return out;
}

/**
 * 一覧ページ（/groups/<slug>/live）へのリンクを出してよいグループ：掲載リストに公演があり、かつ表示できる商品が1件以上あるグループだけ。
 * サイトマップ・トップのセールコーナーで使う（商品の無いグループの空ページにリンクしない）。
 * メンバーの決め方は一覧ページと同じ（現在・過去の所属を含む）。読めないときは空（リンクを出さない側）。
 */
export async function loadLiveArchiveGroupsWithItems(groupNames: string[], nowMs: number): Promise<Set<string>> {
  try {
    const counts = await loadLiveArchiveCounts(groupNames, nowMs);
    return new Set([...counts].filter(([, n]) => n > 0).map(([g]) => g));
  } catch (err) {
    const e = err as { name?: string; code?: string } | null;
    console.error('[live-archive] group list unavailable:', e?.name ?? 'Error', e?.code ?? '');
    return new Set();
  }
}

/**
 * 特集に出す楽天のキャンペーン（管理画面で公開・公式確認済み・開催中で、楽天市場の買いまわり／楽天ブックスのDVD・Blu-ray関連のもの。
 * src/lib/rakuten-campaign/core.ts liveArchiveCampaigns）。読めないときは空（通常のライブ映像コーナーだけになる）
 */
export async function loadLiveArchiveCampaigns(nowMs: number): Promise<PublicCampaign[]> {
  try {
    return liveArchiveCampaigns(publicCampaigns(await listPublishedOpenEvents(neonEventDb()), nowMs), nowMs);
  } catch (err) {
    const e = err as { name?: string; code?: string } | null;
    console.error('[live-archive] campaigns unavailable:', e?.name ?? 'Error', e?.code ?? '');
    return [];
  }
}
