// 過去のライブ映像発掘特集の純粋関数（DB・API・React 非依存）。
// 掲載リスト（catalog.ts・catalog-groups.ts）と既存の商品データ（products.items の RakutenItem）を楽天ブックスの商品番号で結びつける。
// 商品名からライブ映像かどうかを推測することはしない（掲載リストにある商品番号だけ）。
import { isCurrentMembership, type ResolvedMembership } from '@/lib/group-membership';
import { productKeyOfLink } from '@/lib/rakuten-affiliate-link';
import type { RakutenItem } from '@/types/rakuten';
import {
  LIVE_ARCHIVE_GROUPS,
  type LiveArchiveEdition, type LiveArchiveGroup, type LiveArchivePerformance, type LiveFormat, type LivePerformedPeriod,
} from './catalog';
import { LIVE_ARCHIVE_PERFORMANCES, SITE_EXTRA_VARIANTS } from './catalog-groups';

export type LiveSort = 'old' | 'new';
export type LiveFormatFilter = 'all' | LiveFormat;

/** 表示用の商品（クライアントに渡す最小限の値。価格は price-freshness で古さを付けた後の値） */
export interface LiveArchiveItem {
  productId: string;
  productNumber: string;
  format: LiveFormat;
  /** 盤（商品名に明記されたものだけ。無ければ省略） */
  edition?: LiveArchiveEdition;
  spec?: string;
  /** 楽天アフィリエイトURL（無ければ商品ページURL）。既存の商品データの値 */
  href: string;
  imageUrl: string;
  /** 価格が表示できる（取得日時が分かり古くない）ときだけ。それ以外は null（「価格は楽天で確認」）。在庫は扱わない */
  price: number | null;
  priceDateLabel: string | null;
}

export interface LiveArchiveEntry extends LivePerformedPeriod {
  id: string;
  title: string;
  releaseDate: string;
  releaseYear: number;
  recorded?: string;
  sourceUrl: string;
  imageUrl: string;
  items: LiveArchiveItem[];
}

// ── 対象グループ ─────────────────────────────────────────────────────────
// サイト（グループページ・一覧ページ・人物ページ・サイトマップ・トップのセール枠）：掲載リストに公演が登録されているすべてのグループ。
// グループ名・IDの一覧をコードに持たない（新しいグループも公演を登録するだけで対象になる）。
// 動画（video-maker）：
// - ライブDVD・Blu-ray紹介（site_live_history）：サイトと同じく掲載リストに公演があるすべてのグループ（2026-12-22 全グループ対応。liveHistoryGroupsForPerson）。
//   作品選定は performancesOf(…, 'video')（サイト専用の公演・盤は使わない＝M!LK・Snow Man・SixTONES の動画の内容は従来どおり）
// - 期間限定セールのリール（site_bf_live）・推しグッズ等：従来どおり catalog.ts LIVE_ARCHIVE_GROUPS のグループだけ（liveArchiveGroupOf・liveArchiveGroupsForPerson）。

const ARCHIVE_GROUP_NAMES: ReadonlySet<string> = new Set(LIVE_ARCHIVE_PERFORMANCES.map((p) => p.groupName));

/** サイトの過去ライブ映像の対象か（掲載リストにそのグループの公演が1つ以上ある） */
export function hasLiveArchive(groupName: string): boolean {
  return ARCHIVE_GROUP_NAMES.has(groupName);
}

/** サイトの対象グループ（掲載リストの登録順・重複なし） */
export function liveArchiveGroupNames(): string[] {
  return [...ARCHIVE_GROUP_NAMES];
}

/** 公式の映像作品一覧のURL（登録があるグループだけ。無ければ null） */
export function liveArchiveOfficialListUrl(groupName: string): string | null {
  return LIVE_ARCHIVE_GROUPS.find((g) => g.groupName === groupName)?.officialListUrl ?? null;
}

/** 動画（video-maker）の対象グループ。サイトの判定には使わない（hasLiveArchive を使う） */
export function liveArchiveGroupOf(groupName: string): LiveArchiveGroup | null {
  return LIVE_ARCHIVE_GROUPS.find((g) => g.groupName === groupName) ?? null;
}

/** @deprecated サイトの判定は hasLiveArchive。動画の対象かどうかは liveArchiveGroupOf */
export function isLiveArchiveGroup(groupName: string): boolean {
  return liveArchiveGroupOf(groupName) !== null;
}

/**
 * 動画（video-maker）用：現在の所属グループのうち動画の対象グループだけを、渡された順・重複なしで返す。
 * サイトの人物ページは liveArchiveTenuresForPerson（卒業・脱退メンバーにも対応）を使う。
 */
export function liveArchiveGroupsForPerson(currentGroupNames: string[]): string[] {
  const out: string[] = [];
  for (const g of currentGroupNames) {
    if (isLiveArchiveGroup(g) && !out.includes(g)) out.push(g);
  }
  return out;
}

/**
 * ライブDVD・Blu-ray紹介（動画）用：現在の所属グループのうち掲載リストに公演があるグループだけを、渡された順・重複なしで返す。
 * グループ名をコードに持たない（掲載リストに公演を登録したグループは自動で対象になる）
 */
export function liveHistoryGroupsForPerson(currentGroupNames: string[]): string[] {
  const out: string[] = [];
  for (const g of currentGroupNames) {
    if (hasLiveArchive(g) && !out.includes(g)) out.push(g);
  }
  return out;
}

/**
 * 掲載リストの使い道。
 * - 'site'：サイトの掲載（グループページ・一覧ページ・人物ページ・サイトマップ）。すべての公演と、サイトだけで足した盤（SITE_EXTRA_VARIANTS）を使う
 * - 'video'：動画（video-maker）の作品選定。サイト専用の公演（siteOnly）と、サイトだけで足した盤を使わない
 *   （サイト側で公演・盤を追加しても、既存の動画の内容が変わらない）
 */
export type LiveArchiveUse = 'site' | 'video';

export function performancesOf(groupName: string, use: LiveArchiveUse = 'site'): LiveArchivePerformance[] {
  const perfs = LIVE_ARCHIVE_PERFORMANCES.filter((p) => p.groupName === groupName);
  if (use === 'video') return perfs.filter((p) => !p.siteOnly);
  return perfs.map((p) => {
    const extra = SITE_EXTRA_VARIANTS[p.id];
    return extra?.length ? { ...p, variants: [...p.variants, ...extra] } : p;
  });
}

// ── 人物ページ：在籍期間に行われた公演だけ ─────────────────────────────────
// 本人が出演していない公演を本人に結びつけないため、所属（src/lib/group-membership.ts の ResolvedMembership）の
// 加入日・脱退日と、公演の時期（掲載リストの performedFrom / performedTo。公式に明記されたものだけ）で絞る。
// 判定には発売日ではなく実際の公演時期だけを使う（発売日は公演より後のため、加入・脱退をまたぐと誤る）。
// - 現在のメンバー：加入日が分かる場合は、公演時期の終わりが加入日以後と分かる公演だけ（公演時期が分からない公演は出さない）。
//   加入日が分からない場合（結成メンバー等）はグループの公演として出す（カードはグループの公演であり、本人の出演を示すものではない旨を注記）。
// - 卒業・脱退メンバー：脱退日と公演時期が分かり、公演時期の終わりが脱退日以前、かつ加入日が分かる場合は公演時期の始まりが加入日以後のものだけ。
//   公演時期が分からない公演、脱退日が分からない所属、formerGroupNames だけの所属には出さない。

export interface LiveArchiveTenure {
  /** 人物名（掲載リストの absentMembers と照合する） */
  personName?: string;
  /** そのグループの元メンバー（卒業・脱退・引退） */
  former: boolean;
  joinedAt?: string;
  leftAt?: string;
}

const DATE_RE = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/;

/** "YYYY" / "YYYY-MM" / "YYYY-MM-DD" の期間の最初の日（形式が違えば null） */
export function periodStart(v: string | null | undefined): string | null {
  const m = v ? DATE_RE.exec(v.trim()) : null;
  if (!m) return null;
  return `${m[1]}-${m[2] ?? '01'}-${m[3] ?? '01'}`;
}

/** "YYYY" / "YYYY-MM" / "YYYY-MM-DD" の期間の最後の日（文字列比較用。月末は 31 日として扱う。形式が違えば null） */
export function periodEnd(v: string | null | undefined): string | null {
  const m = v ? DATE_RE.exec(v.trim()) : null;
  if (!m) return null;
  return `${m[1]}-${m[2] ?? '12'}-${m[3] ?? '31'}`;
}

/** 公演が在籍期間に行われたと言えるか（上の規則） */
export function isInTenure(
  perf: LivePerformedPeriod & { releaseDate?: string },
  tenure: LiveArchiveTenure,
): boolean {
  const from = periodStart(perf.performedFrom);
  const to = periodEnd(perf.performedTo ?? perf.performedFrom);
  const joined = periodEnd(tenure.joinedAt);
  if (!tenure.former) {
    const joinedStart = periodStart(tenure.joinedAt);
    if (!joinedStart) return true;
    // 加入日が分かる人には、公演時期が分からない公演は出さない（発売日では加入前の公演を除けない）
    return !!to && to >= joinedStart;
  }
  const left = periodStart(tenure.leftAt);
  if (!left || !from || !to) return false;
  if (to > left) return false;
  // 加入日が年・月までのときは、その期間の終わり以降に始まった公演だけ（加入前の公演を含めないため）
  if (joined) return !!from && from >= joined;
  return true;
}

const ABSENT_BY_ID: ReadonlyMap<string, readonly string[]> = new Map(
  LIVE_ARCHIVE_PERFORMANCES.filter((p) => p.absentMembers?.length).map((p) => [p.id, p.absentMembers!]),
);

/** 在籍期間に行われた公演だけ（掲載リストで本人が absentMembers の公演も除く） */
export function filterByTenure(entries: LiveArchiveEntry[], tenure: LiveArchiveTenure): LiveArchiveEntry[] {
  return entries.filter((e) => isInTenure(e, tenure) && !(tenure.personName && ABSENT_BY_ID.get(e.id)?.includes(tenure.personName)));
}

/**
 * 人物ページにコーナーを出すグループと在籍期間。現在の所属を先に、過去の所属（卒業・脱退）を後に、重複なし。
 * 掲載リストに公演があるグループだけ。formerGroupNames だけの所属（日付も状態も無い）は含めない。
 */
export function liveArchiveTenuresForPerson(memberships: ResolvedMembership[], personName?: string): Array<{ groupName: string; tenure: LiveArchiveTenure }> {
  const out: Array<{ groupName: string; tenure: LiveArchiveTenure }> = [];
  const ordered = [...memberships.filter(isCurrentMembership), ...memberships.filter((m) => !isCurrentMembership(m))];
  for (const m of ordered) {
    if (m.source === 'former_list') continue;
    if (!hasLiveArchive(m.groupName) || out.some((o) => o.groupName === m.groupName)) continue;
    out.push({
      groupName: m.groupName,
      tenure: {
        ...(personName ? { personName } : {}),
        former: !isCurrentMembership(m),
        ...(m.joinedAt ? { joinedAt: m.joinedAt } : {}),
        ...(m.leftAt ? { leftAt: m.leftAt } : {}),
      },
    });
  }
  return out;
}

/**
 * 動画（video-maker）が扱える商品か。全グループ対応（2026-12-22）で、掲載リストの盤はすべて扱う
 * （完全生産限定盤・初回生産限定盤 等・盤の明記なしも。動画の型 src/lib/video-site-reel.ts LiveHistoryItem の edition は LiveArchiveEdition・省略可）。
 * 掲載リストに無い商品は buildLiveArchive の時点で入らないため、ここで除くものは無い
 */
export function isVideoLiveItem(i: LiveArchiveItem): boolean {
  return i.format === 'DVD' || i.format === 'Blu-ray';
}

/** 楽天ブックスの商品番号（商品URL → アフィリエイトURLの遷移先 の順）。分からなければ null */
export function booksProductNumberOf(item: Pick<RakutenItem, 'itemUrl' | 'affiliateUrl'>): string | null {
  for (const url of [item.itemUrl, item.affiliateUrl]) {
    const key = productKeyOfLink(url);
    if (key?.source === 'books') return key.productNumber;
  }
  return null;
}

/** 商品データを楽天ブックスの商品番号で引けるようにする（同じ番号は最初の1件。中古・楽天市場の商品は対象外） */
export function indexByBooksNumber(items: Iterable<RakutenItem>): Map<string, RakutenItem> {
  const map = new Map<string, RakutenItem>();
  for (const item of items) {
    if (!item || item.isUsed) continue;
    const n = booksProductNumberOf(item);
    if (n && !map.has(n)) map.set(n, item);
  }
  return map;
}

// 盤の並び：限定盤・初回盤 → 通常盤・盤の明記なし
const editionOrder = (e: LiveArchiveEdition | undefined): number => (e === undefined || e === '通常盤' ? 1 : 0);
const FORMAT_ORDER: Record<LiveFormat, number> = { 'Blu-ray': 0, DVD: 1 };

/**
 * グループの掲載作品を作る。掲載リストの商品番号のうち、商品データにある商品だけを使う
 * （商品データに無い盤は出さない。1つも無い公演は出さない）。並びは発売日の古い順。
 */
export function buildLiveArchive(groupName: string, index: Map<string, RakutenItem>, use: LiveArchiveUse = 'site'): LiveArchiveEntry[] {
  const entries: LiveArchiveEntry[] = [];
  for (const perf of performancesOf(groupName, use)) {
    const items: LiveArchiveItem[] = [];
    for (const v of perf.variants) {
      const p = index.get(v.productNumber);
      if (!p) continue;
      const href = p.affiliateUrl || p.itemUrl;
      if (!href) continue;
      // 価格は「取得日時が分かり、古くない」ときだけ（取得日時不明の価格は、従来表示の設定でも出さない）
      const showPrice = !p.priceStale && p.price > 0 && !!p.priceDateLabel;
      items.push({
        productId: p.id,
        productNumber: v.productNumber,
        format: v.format,
        ...(v.edition ? { edition: v.edition } : {}),
        ...(v.spec ? { spec: v.spec } : {}),
        href,
        imageUrl: p.imageUrl ?? '',
        price: showPrice ? p.price : null,
        priceDateLabel: showPrice ? p.priceDateLabel ?? null : null,
      });
    }
    if (!items.length) continue;
    items.sort((a, b) => editionOrder(a.edition) - editionOrder(b.edition) || FORMAT_ORDER[a.format] - FORMAT_ORDER[b.format]);
    // 代表画像は通常盤を優先（初回盤の画像は特典の写り込みが多いため）。無ければ最初の画像
    const image = items.find((i) => i.edition === '通常盤' && i.imageUrl)?.imageUrl ?? items.find((i) => i.imageUrl)?.imageUrl ?? '';
    entries.push({
      id: perf.id,
      title: perf.title,
      releaseDate: perf.releaseDate,
      releaseYear: Number(perf.releaseDate.slice(0, 4)),
      ...(perf.recorded ? { recorded: perf.recorded } : {}),
      ...(perf.performedFrom ? { performedFrom: perf.performedFrom } : {}),
      ...(perf.performedTo ? { performedTo: perf.performedTo } : {}),
      sourceUrl: perf.sourceUrl,
      imageUrl: image,
      items,
    });
  }
  return sortEntries(entries, 'old');
}

export function sortEntries(entries: LiveArchiveEntry[], sort: LiveSort): LiveArchiveEntry[] {
  const sorted = [...entries].sort((a, b) => a.releaseDate.localeCompare(b.releaseDate) || a.id.localeCompare(b.id));
  return sort === 'new' ? sorted.reverse() : sorted;
}

/** 形式で絞り込む（該当する盤が無い公演は除く） */
export function filterEntries(entries: LiveArchiveEntry[], format: LiveFormatFilter): LiveArchiveEntry[] {
  if (format === 'all') return entries;
  return entries
    .map((e) => ({ ...e, items: e.items.filter((i) => i.format === format) }))
    .filter((e) => e.items.length > 0);
}

/** "2025-06-11" → "2025年6月11日" */
export function formatReleaseDate(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (m) return `${m[1]}年${Number(m[2])}月${Number(m[3])}日`;
  // 発売年しか確認できない作品（日付は作らない）
  return /^\d{4}$/.test(date) ? `${date}年` : '';
}

export function itemLabel(i: Pick<LiveArchiveItem, 'format' | 'edition' | 'spec'>): string {
  return `${i.format}${i.edition ? ` ${i.edition}` : ''}${i.spec ? `（${i.spec}）` : ''}`;
}

export function countItems(entries: LiveArchiveEntry[]): number {
  return entries.reduce((n, e) => n + e.items.length, 0);
}

/**
 * 人物ページのコーナーに出す公演を選ぶ（発売日の古い順の entries から）。
 * 公演数が上限以下ならすべて。多い場合は最古・最新を含めて発売時期が散らばるよう等間隔に選ぶ
 * （同じ公演の DVD／Blu-ray で枠を埋めない＝1公演1枠）。並びは古い順。
 */
export function pickSpreadPerformances(entries: LiveArchiveEntry[], max = 3): LiveArchiveEntry[] {
  const sorted = sortEntries(entries, 'old');
  if (max <= 0) return [];
  if (sorted.length <= max) return sorted;
  if (max === 1) return [sorted[sorted.length - 1]];
  const picked: LiveArchiveEntry[] = [];
  const used = new Set<number>();
  for (let i = 0; i < max; i++) {
    let idx = Math.round((i * (sorted.length - 1)) / (max - 1));
    while (used.has(idx) && idx < sorted.length - 1) idx++;
    used.add(idx);
    picked.push(sorted[idx]);
  }
  return picked;
}

/** 公演の代表リンク：形式ごとに1つ（通常盤 → 盤の明記も付記も無いもの → 最初の盤）。Blu-ray → DVD の順 */
export function formatLinksOf(entry: LiveArchiveEntry): LiveArchiveItem[] {
  const out: LiveArchiveItem[] = [];
  for (const format of ['Blu-ray', 'DVD'] as const) {
    const items = entry.items.filter((i) => i.format === format);
    const pick = items.find((i) => i.edition === '通常盤') ?? items.find((i) => !i.edition && !i.spec) ?? items[0];
    if (pick) out.push(pick);
  }
  return out;
}
