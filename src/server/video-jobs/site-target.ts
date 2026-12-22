import 'server-only';
import { checkRakutenCampaignState } from '@/lib/sale-video/rakuten-campaign';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '@/db/client';
import { videoGenerationJobs, works as worksTable } from '@/db/schema';
import { getAllPersonsMerged } from '@/lib/persons';
import { getAllPersonMetas } from '@/lib/person-meta';
import { getAllMembershipRecords } from '@/lib/group-membership-store';
import { buildGroupRoster, currentMemberships, groupMembershipRecords, listGroupNames, personsInGroup, resolvePersonMemberships } from '@/lib/group-membership';
import { LIVE_ARCHIVE_GROUPS } from '@/lib/live-archive/catalog';
import { hasLiveArchive, isVideoLiveItem, liveArchiveGroupOf, liveArchiveGroupsForPerson, liveHistoryGroupsForPerson, type LiveArchiveEntry } from '@/lib/live-archive/core';
import { loadLiveArchive, loadLiveArchiveCounts } from '@/lib/live-archive/data';
import { checkSaleVideoState, pickSaleVideo } from '@/lib/sale-video/core';
import { getAllGroupMetas } from '@/lib/group-meta';
import { groupHrefByName } from '@/lib/group-slug';
import { getPublicWorkById, getPublishedWorks } from '@/lib/work-store';
import { getWorkPublicUrl } from '@/lib/work-url';
import { getAllPhotobookItems } from '@/lib/photobook-store';
import { BUDGET_OPTIONS, USE_OPTIONS } from '@/lib/oshi-shopping/params';
import { OSHI_VOD_MAX_PERSONS } from '@/lib/oshi-vod/params';
import { VOD_PAGE_PROVIDERS, getTopPersonsForVodProvider, getVodProviderWorkCounts } from '@/lib/vod-page';
import {
  siteMaxSecondsFor,
  SITE_TEMPLATE_SPECS,
  allocateSiteSlots,
  buildSitePlan,
  diffSiteProductManifest,
  siteProductManifestOf,
  type LiveHistoryPick,
  LIVE_HISTORY_HIDE_PRICE,
  LIVE_HISTORY_LAYOUT,
  LIVE_HISTORY_MAX_PICKS,
  LIVE_HISTORY_PR_LABEL,
  LIVE_HISTORY_RAKUTEN_IMAGE_RIGHTS,
  LIVE_HISTORY_SCREEN_IMAGE_RIGHTS,
  LIVE_HISTORY_SCREEN_STYLE,
  liveVideoPitchOf,
  LIVE_HISTORY_SHOW_PRICE,
  LIVE_HISTORY_SHOW_PRODUCT_IMAGES,
  isGoodsPickTemplateId,
  isGoodsDiscoveryTemplateId,
  isGoodsTemplateId,
  isSuperSaleTemplateId,
  isLiveHistoryTemplateId,
  liveFormatsLabel,
  liveVideoImageUrl,
  isSaleSiteTemplateId,
  isSiteTemplateId,
  pickLiveHistoryPreferring,
  siteCtaOf,
  type SiteSelection,
  type SiteTarget,
  type SiteTemplateId,
} from '@/lib/video-site-reel';
import { parseOshiSiteInput, type OshiSiteTemplateInput } from '@/lib/video-template-input';
import { isVideoTargetNameFor } from './sonkamo-target';
import { VideoJobError } from './job-store';
import { liveIntroducible, purchaseExcludedSummary } from '@/lib/goods-pick/purchase';
import { booksKeyOf, checkPurchasable, loadStockIndex, purchaseKeyOf, recheckSiteTargetPurchase, type StockIndex } from './purchase-check';

/** 過去のライブ映像の商品データのカテゴリ（src/lib/live-archive/data.ts と同じ） */
const LIVE_CATEGORY = 'Blu-ray・DVD' as const;

// サイト誘導リール（10種類）の対象。撮影するページのパスは公開サイトと同じ関数でDBの人物・グループ・作品・配信サービスから作る
// （管理画面から送られたパスは使わない。再生成でも作り直す）。台本の区間（見出し・手順）もここで作り直し、画面で確認した台本と合うかを確かめる。
// 実際の画面に対象が表示されるか（候補・メンバー数・出演者・診断結果など）は、Worker が撮影のときに確かめる（合わなければ理由つきで中止）。

const personPath = (name: string) => `/person/${encodeURIComponent(name)}`;

async function publicPersonNames(): Promise<Set<string>> {
  return new Set((await getAllPersonsMerged()).map((p) => p.name));
}

/** グループページのメンバー欄に表示される人数・人物（グループページと同じ判定: 卒業・脱退メンバーがいるグループは現役メンバーだけ） */
export async function loadGroupShownMembers(groupName: string): Promise<{ members: string[]; pagePath: string } | null> {
  const [persons, records, metas, personMetaMap] = await Promise.all([getAllPersonsMerged(), getAllMembershipRecords(), getAllGroupMetas(), getAllPersonMetas()]);
  const byPerson = groupMembershipRecords(records);
  if (!listGroupNames(persons, byPerson).includes(groupName)) return null;
  return shownMembersOf(groupName, persons, byPerson, metas, personMetaMap);
}

type ShownMembersData = {
  persons: Awaited<ReturnType<typeof getAllPersonsMerged>>;
  byPerson: ReturnType<typeof groupMembershipRecords>;
  metas: Awaited<ReturnType<typeof getAllGroupMetas>>;
  personMetaMap: Awaited<ReturnType<typeof getAllPersonMetas>>;
};

/** loadGroupShownMembers の判定（読み込み済みのデータから。複数グループをまとめて扱うとき用） */
function shownMembersOf(
  groupName: string,
  persons: ShownMembersData['persons'],
  byPerson: ShownMembersData['byPerson'],
  metas: ShownMembersData['metas'],
  personMetaMap: ShownMembersData['personMetaMap'],
): { members: string[]; pagePath: string } {
  const members = personsInGroup(groupName, persons, byPerson);
  const roster = buildGroupRoster(groupName, members, personMetaMap, byPerson);
  const membershipByName = new Map(roster.members.map((e) => [e.person.name, e.membership]));
  const status = (name: string) => membershipByName.get(name)?.status ?? 'active';
  const active = members.filter((m) => status(m.name) === 'active' || status(m.name) === 'hiatus');
  const formerInGroup = members.filter((m) => ['graduated', 'withdrawn', 'retired'].includes(status(m.name)));
  const formerFromOther = buildGroupRoster(groupName, persons.filter((p) => !membershipByName.has(p.name)), personMetaMap, byPerson).formerFromList;
  const hasStatusData = members.some((m) => membershipByName.get(m.name)?.status);
  const shown = hasStatusData && formerInGroup.length + formerFromOther.length > 0 ? active : members;
  return { members: shown.map((m) => m.name), pagePath: groupHrefByName(groupName, metas) };
}

/** 作品から出演者を探す: 人物の公開作品のうち、推しサーチに出演者が2人以上登録された作品 */
export async function loadSiteCastWorks(personName: string): Promise<Array<{ workId: string; title: string; year: number | null; pagePath: string; cast: string[] }>> {
  const [published, names] = await Promise.all([getPublishedWorks(personName), publicPersonNames()]);
  const ids = [...new Set(published.map((w) => w.id))];
  if (ids.length === 0) return [];
  const rows = await db
    .select({ id: worksTable.id, personName: worksTable.personName })
    .from(worksTable)
    .where(and(inArray(worksTable.id, ids), eq(worksTable.status, 'auto_published'), eq(worksTable.deleted, false)));
  const cast = new Map<string, Set<string>>();
  for (const r of rows) if (names.has(r.personName)) (cast.get(r.id) ?? cast.set(r.id, new Set()).get(r.id)!).add(r.personName);
  const out = [];
  const seen = new Set<string>();
  for (const w of published) {
    const c = cast.get(w.id);
    const pagePath = getWorkPublicUrl({ workId: w.id, canonicalWorkId: w.canonicalWorkId });
    if (!c || c.size < 2 || !c.has(personName) || !pagePath || seen.has(w.id)) continue;
    // 統合先の作品ページは別の作品IDの出演者を表示するため、統合されていない作品だけを使う
    if (w.canonicalWorkId && w.canonicalWorkId !== w.id) continue;
    seen.add(w.id);
    out.push({ workId: w.id, title: w.title, year: w.releaseYear ?? null, pagePath, cast: [...c] });
  }
  return out;
}

/** 写真集の一覧に掲載中の写真集がある人物（写真集の一覧の人物の絞り込みと同じ代表人物名） */
export async function loadSitePhotobookPersons(): Promise<Array<{ name: string; count: number }>> {
  // 写真集の一覧の公開分（getPublishedPhotobookItems と同じ条件。管理画面からまれに呼ぶだけのためキャッシュを通さない）
  const items = (await getAllPhotobookItems()).filter((i) => i.published);
  const count = new Map<string, number>();
  for (const it of items) count.set(it.personName, (count.get(it.personName) ?? 0) + 1);
  return [...count].map(([name, n]) => ({ name, count: n })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ja'));
}

/** 配信サービスから探す: トップページの一覧に出るサービス（作品が1件以上）と、各サービスのページの「配信作品から人物を探す」の人物 */
export async function loadSiteProviders(): Promise<Array<{ slug: string; name: string; workCount: number }>> {
  const counts = await getVodProviderWorkCounts();
  return VOD_PAGE_PROVIDERS.map((p) => ({ slug: p.urlSlug, name: p.displayName, workCount: counts.get(p.normalizedSlug) ?? 0 })).filter((p) => p.workCount > 0);
}

export async function loadSiteProviderPersons(slug: string): Promise<Array<{ name: string; workCount: number }>> {
  const p = VOD_PAGE_PROVIDERS.find((x) => x.urlSlug === slug);
  if (!p) return [];
  // サービスのページと同じ件数（12人）
  return (await getTopPersonsForVodProvider(p.normalizedSlug, 12)).map((x) => ({ name: x.name, workCount: x.workCount }));
}

// ─── 期間限定セールのリール（A・B: 過去のライブ映像のコーナー / C: お買い物診断の予算はセールの設定の値） ───

export type LiveCorner = { groupName: string; listPath: string; entries: LiveArchiveEntry[]; memberNames: string[] };

/**
 * 動画の対象グループの範囲。
 * - 'sale'：期間限定セールのリール（site_bf_live）。従来どおり catalog.ts LIVE_ARCHIVE_GROUPS のグループだけ
 * - 'history'：ライブDVD・Blu-ray紹介（site_live_history）。掲載リストに公演があるすべてのグループ（2026-12-22 全グループ対応。グループ名をコードに持たない）
 */
export type LiveVideoScope = 'sale' | 'history';

const inLiveVideoScope = (groupName: string, scope: LiveVideoScope) => (scope === 'history' ? hasLiveArchive(groupName) : !!liveArchiveGroupOf(groupName));

/** グループの過去のライブ映像の公演（グループページ・一覧ページと同じメンバーの商品データ。発売日の古い順）。対象外・掲載0件は null */
async function loadGroupLiveEntries(groupName: string, nowMs: number, scope: LiveVideoScope = 'sale'): Promise<LiveCorner | null> {
  if (!inLiveVideoScope(groupName, scope)) return null;
  const [persons, records, metas] = await Promise.all([getAllPersonsMerged(), getAllMembershipRecords(), getAllGroupMetas()]);
  const memberNames = personsInGroup(groupName, persons, groupMembershipRecords(records)).map((p) => p.name);
  // 動画の作品選定：サイト専用の公演・盤（siteOnly・SITE_EXTRA_VARIANTS）は使わない（サイト側の追加で動画の内容を変えない）
  const entries = await loadLiveArchive(groupName, memberNames, nowMs, 'video');
  if (entries.length === 0) return null;
  return { groupName, listPath: `${groupHrefByName(groupName, metas)}/live`, entries, memberNames };
}

/** グループの過去のライブ映像（グループページ・一覧ページと同じメンバーの商品データ）。対象外・掲載0件は null */
async function loadGroupLiveArchive(groupName: string, nowMs: number): Promise<{ groupName: string; listPath: string; performances: number } | null> {
  const c = await loadGroupLiveEntries(groupName, nowMs);
  return c ? { groupName: c.groupName, listPath: c.listPath, performances: c.entries.length } : null;
}

/**
 * 人物・グループのページに出る過去のライブ映像のコーナー（#live-archive）の公演。
 * 人物は人物ページと同じ判定（現在の所属グループのうち特集の対象で、掲載がある最初のグループ）。無ければ null
 */
/** 人物・グループの過去のライブ映像のコーナー（販売状況の再確認 goods-stock-recheck.ts でも使う。scope は上の LiveVideoScope） */
export async function loadLiveCorner(kind: 'person' | 'group', name: string, nowMs: number, scope: LiveVideoScope = 'sale'): Promise<LiveCorner | null> {
  if (kind === 'group') return loadGroupLiveEntries(name, nowMs, scope);
  const [persons, records, personMetas] = await Promise.all([getAllPersonsMerged(), getAllMembershipRecords(), getAllPersonMetas()]);
  const person = persons.find((p) => p.name === name);
  if (!person) return null;
  const recordsByPerson = groupMembershipRecords(records);
  const current = currentMemberships(resolvePersonMemberships(person, personMetas[name] ?? undefined, recordsByPerson.get(name) ?? []));
  const groups = scope === 'history' ? liveHistoryGroupsForPerson(current.map((m) => m.groupName)) : liveArchiveGroupsForPerson(current.map((m) => m.groupName));
  for (const g of groups) {
    const live = await loadGroupLiveEntries(g, nowMs, scope);
    if (live) return live;
  }
  return null;
}

/**
 * 人物・グループのページに出る過去のライブ映像のコーナー（#live-archive）。
 * 人物は人物ページと同じ判定（現在の所属グループのうち特集の対象で、掲載がある最初のグループ）。無ければ null
 */
export async function loadSaleLiveTarget(kind: 'person' | 'group', name: string, nowMs = Date.now()): Promise<{ groupName: string; listPath: string; performances: number } | null> {
  const c = await loadLiveCorner(kind, name, nowMs);
  return c ? { groupName: c.groupName, listPath: c.listPath, performances: c.entries.length } : null;
}

/** 管理画面の選択肢: 過去のライブ映像のコーナーがあるグループと、その現在のメンバー（実際に使えるかは台本の生成時に確かめる） */
export async function loadSaleLiveCandidates(nowMs = Date.now()): Promise<{ groups: Array<{ name: string; performances: number }>; persons: Array<{ name: string; groupName: string }> }> {
  const groups: Array<{ name: string; performances: number }> = [];
  const persons: Array<{ name: string; groupName: string }> = [];
  for (const g of LIVE_ARCHIVE_GROUPS) {
    const live = await loadGroupLiveArchive(g.groupName, nowMs);
    if (!live) continue;
    groups.push({ name: g.groupName, performances: live.performances });
    const shown = await loadGroupShownMembers(g.groupName);
    for (const m of shown?.members ?? []) if (!persons.some((p) => p.name === m)) persons.push({ name: m, groupName: g.groupName });
  }
  return { groups, persons };
}

/**
 * ライブDVD・Blu-ray紹介の管理画面の選択肢（2026-12-22 全グループ対応）:
 * - groups：推しサーチに登録されているすべてのグループ（DB の所属から。グループ名をコードに持たない＝今後登録したグループも自動で入る）と、
 *   動画で紹介できる掲載公演数（掲載リスト×商品データ。0 のグループは選べるが、台本の生成時に「登録されていません」で止まる）
 * - persons：掲載公演が1つ以上あるグループの、グループページに表示されるメンバー
 * 実際に使えるか（販売状況等）は台本の生成時に確かめる
 */
export async function loadLiveHistoryCandidates(nowMs = Date.now()): Promise<{ groups: Array<{ name: string; performances: number }>; persons: Array<{ name: string; groupName: string }> }> {
  const [persons, records, metas, personMetaMap] = await Promise.all([getAllPersonsMerged(), getAllMembershipRecords(), getAllGroupMetas(), getAllPersonMetas()]);
  const byPerson = groupMembershipRecords(records);
  const names = [...listGroupNames(persons, byPerson)].sort((a, b) => a.localeCompare(b, 'ja'));
  const counts = await loadLiveArchiveCounts(names, nowMs, 'video');
  const groups = names.map((name) => ({ name, performances: counts.get(name) ?? 0 }));
  const out: Array<{ name: string; groupName: string }> = [];
  for (const g of groups) {
    if (g.performances === 0) continue;
    for (const m of shownMembersOf(g.name, persons, byPerson, metas, personMetaMap).members) if (!out.some((p) => p.name === m)) out.push({ name: m, groupName: g.name });
  }
  return { groups, persons: out };
}

/** ライブDVD・Blu-ray紹介で、選んだ対象にライブ映像が無いときの案内（管理画面のエラー表示） */
export const LIVE_HISTORY_NO_ITEMS_MESSAGE = 'このグループのライブDVD・Blu-rayは登録されていません';

/** 管理画面の表示: いま使うセール（開催前・開催中）。無ければ null（台本を作れない） */
export function loadSaleVideoStatus(nowMs = Date.now()) {
  const v = pickSaleVideo(nowMs);
  if (!v) return null;
  return { ...v.state, shoppingBudget: v.config.shoppingBudget, shoppingBudgetLabel: BUDGET_OPTIONS.find((b) => b.value === v.config.shoppingBudget)?.label ?? null };
}

export const SITE_SHOPPING_OPTIONS = { uses: USE_OPTIONS.map((u) => ({ value: u.value, label: u.label })), budgets: BUDGET_OPTIONS.map((b) => ({ value: b.value, label: b.label })) };

/** 管理画面で選んだ対象をDBで確かめ、撮影するページの正式なパスを付ける。足りない・合わないときは理由つきで拒否する */
export async function resolveSiteTarget(
  templateId: SiteTemplateId,
  sel: SiteSelection,
  nowMs = Date.now(),
  /** 販売状況を自動で再確認したときに呼ぶ（管理画面の表示用。推しグッズ5選・発見3選・楽天スーパーSALE・ライブDVD・Blu-ray紹介） */
  opts: { onStockRecheck?: (note: import('./goods-target').StockRecheckNote) => void } = {},
): Promise<SiteTarget> {
  const spec = SITE_TEMPLATE_SPECS[templateId];
  const name = sel.name;
  // ライブDVD・Blu-ray紹介は正式名に "/" を含むグループ（DISH//）も扱う（ファイル名・識別子は slug・ジョブIDで、名前は使わない）
  if (!name || !isVideoTargetNameFor(templateId, name)) throw new VideoJobError(`動画生成で扱えない名前です（/ や \\ を含む名前は未対応）: ${name}`, 400);
  if (spec.target === 'person' && sel.kind !== 'person') throw new VideoJobError('このテンプレートは人物を選んでください。', 400);
  if (isSaleSiteTemplateId(templateId)) return resolveSaleSiteTarget(templateId, sel, nowMs);
  if (isLiveHistoryTemplateId(templateId)) return resolveLiveHistoryTarget(sel, nowMs, opts);
  // 推しグッズ5選（A案）: 商品の候補・選定は goods-target.ts（循環の読み込みを避けるため使うときに読む）
  if (isGoodsTemplateId(templateId)) return (await import('./goods-target')).resolveGoodsPickTarget(sel, templateId, nowMs, opts);
  if (spec.target === 'group' && sel.kind !== 'group') throw new VideoJobError('このテンプレートはグループを選んでください。', 400);
  const names = await publicPersonNames();
  const needPerson = (n: string) => {
    if (!names.has(n)) throw new VideoJobError(`登録されていない人物です: ${n}`, 400);
    return { name: n, pagePath: personPath(n) };
  };

  if (sel.kind === 'group') {
    const g = await loadGroupShownMembers(name);
    if (!g) throw new VideoJobError(`公開中のグループではありません: ${name}`, 400);
    if (g.members.length === 0) throw new VideoJobError(`${name}にはメンバーが登録されていません。`, 400);
    // サブスク診断はグループのメンバーを全員選ぶ（サイトの上限は12人）
    if (templateId === 'site_subscription_diagnosis' && g.members.length > OSHI_VOD_MAX_PERSONS) {
      throw new VideoJobError(`${name}はメンバーが${g.members.length}人のため、サブスク診断で全員を選べません（${OSHI_VOD_MAX_PERSONS}人まで）。人物を選んでください。`, 400);
    }
    const target: SiteTarget = { kind: 'group', name, pagePath: g.pagePath };
    if (templateId === 'site_group_member_search') {
      if (!sel.member) throw new VideoJobError('紹介するメンバーを選んでください。', 400);
      if (!g.members.includes(sel.member)) throw new VideoJobError(`${sel.member}は${name}のページのメンバー欄に表示されるメンバーではありません。`, 400);
      target.member = needPerson(sel.member);
      target.memberCount = g.members.length;
    }
    return target;
  }

  const target: SiteTarget = { kind: 'person', ...needPerson(name) };
  switch (templateId) {
    case 'site_work_cast_search': {
      if (!sel.workId || !sel.toPerson) throw new VideoJobError('作品と、作品ページから開く出演者を選んでください。', 400);
      const work = (await loadSiteCastWorks(name)).find((w) => w.workId === sel.workId);
      if (!work) throw new VideoJobError(`${name}の公開作品のうち、推しサーチに出演者が2人以上登録された作品ではありません。`, 400);
      if (sel.toPerson === name || !work.cast.includes(sel.toPerson)) throw new VideoJobError(`${sel.toPerson}は「${work.title}」の出演者（当サイト登録）ではありません。`, 400);
      const publicWork = await getPublicWorkById(work.workId);
      if (!publicWork) throw new VideoJobError(`作品「${work.title}」のページが公開されていません。`, 400);
      target.work = { id: work.workId, title: work.title, pagePath: work.pagePath, from: { name, pagePath: target.pagePath }, to: needPerson(sel.toPerson) };
      break;
    }
    case 'site_three_person_search': {
      const ps = sel.persons ?? [];
      if (ps.length < 2 || ps.length > 3 || ps[0] !== name || new Set(ps).size !== ps.length) throw new VideoJobError('人物を2〜3人（重複なし）選んでください。', 400);
      target.persons = ps.map(needPerson);
      break;
    }
    case 'site_shopping_diagnosis': {
      const use = USE_OPTIONS.find((u) => u.value === sel.use);
      const budget = BUDGET_OPTIONS.find((b) => b.value === sel.budget);
      if (!use || !budget) throw new VideoJobError('お買い物診断の用途と予算を選んでください。', 400);
      target.shopping = { use: use.value, useLabel: use.label, budget: budget.value, budgetLabel: budget.label };
      break;
    }
    case 'site_photobook_search': {
      if (!(await loadSitePhotobookPersons()).some((p) => p.name === name)) throw new VideoJobError(`${name}は写真集の一覧に掲載中の写真集がありません。`, 400);
      break;
    }
    case 'site_fan_card_demo': {
      const ids = sel.workIds ?? [];
      if (ids.length < 1 || ids.length > 3) throw new VideoJobError('おすすめ作品を1〜3件選んでください。', 400);
      const { loadOshiCardPerson } = await import('@/lib/oshi-card/data');
      const { resolveOshiCardWorks } = await import('@/lib/oshi-card/core');
      const person = await loadOshiCardPerson(name);
      if (!person) throw new VideoJobError(`推し布教カードで選べない人物です: ${name}`, 400);
      const r = resolveOshiCardWorks(ids, person.candidates);
      if (r.invalidIds.length > 0 || r.works.length !== ids.length) throw new VideoJobError(`${name}の推し布教カードで選べない作品が含まれています。`, 400);
      target.card = { workIds: ids, variant: sel.variant === 'cute' ? 'cute' : 'cool' };
      break;
    }
    case 'site_vod_service_search': {
      const p = VOD_PAGE_PROVIDERS.find((x) => x.urlSlug === sel.provider);
      if (!p) throw new VideoJobError('配信サービスを選んでください。', 400);
      if (!(await loadSiteProviders()).some((x) => x.slug === p.urlSlug)) throw new VideoJobError(`${p.displayName}はトップページの配信サービスの一覧に出ていません。`, 400);
      if (!(await loadSiteProviderPersons(p.urlSlug)).some((x) => x.name === name)) throw new VideoJobError(`${name}は${p.displayName}のページの「配信作品から人物を探す」に表示されていません。`, 400);
      target.provider = { slug: p.urlSlug, name: p.displayName, pagePath: `/vod/${p.urlSlug}` };
      break;
    }
    default:
      break;
  }
  return target;
}

/** 期間限定セールのリール: セール（開催前・開催中）・対象のページ・過去のライブ映像のコーナー・お買い物診断の選択肢を確かめる */
async function resolveSaleSiteTarget(templateId: SiteTemplateId, sel: SiteSelection, nowMs: number): Promise<SiteTarget> {
  const sale = pickSaleVideo(nowMs);
  if (!sale) throw new VideoJobError('開催前・開催中のセールがありません（終了したセールの動画は作成できません）。', 400);
  const name = sel.name;
  let target: SiteTarget;
  if (sel.kind === 'group') {
    const g = await loadGroupShownMembers(name);
    if (!g) throw new VideoJobError(`公開中のグループではありません: ${name}`, 400);
    target = { kind: 'group', name, pagePath: g.pagePath };
  } else {
    if (!(await publicPersonNames()).has(name)) throw new VideoJobError(`登録されていない人物です: ${name}`, 400);
    target = { kind: 'person', name, pagePath: personPath(name) };
  }
  target.sale = sale.state;
  if (templateId === 'site_bf_shopping') {
    const use = USE_OPTIONS.find((u) => u.value === sel.use);
    const budget = BUDGET_OPTIONS.find((b) => b.value === sale.config.shoppingBudget);
    if (!use) throw new VideoJobError('お買い物診断の用途を選んでください。', 400);
    if (!budget) throw new VideoJobError('セールの設定の予算がお買い物診断の選択肢にありません。', 500);
    if (sel.budget && sel.budget !== budget.value) throw new VideoJobError(`予算は「${budget.label}」です（セールの設定）。`, 400);
    target.shopping = { use: use.value, useLabel: use.label, budget: budget.value, budgetLabel: budget.label };
    return target;
  }
  const live = await loadSaleLiveTarget(target.kind, name, nowMs);
  if (!live) {
    throw new VideoJobError(
      `${name}のページには過去のライブ映像のコーナーがありません（対象は過去のライブ映像特集のグループ ${LIVE_ARCHIVE_GROUPS.map((g) => g.groupName).join('・')} と、その現在のメンバーで、掲載中のライブ映像があるもの）。`,
      400,
    );
  }
  target.live = live;
  return target;
}

/**
 * 常設の歴代ライブ映像紹介（D案）: site_bf_live と同じ対象の確認（過去のライブ映像のコーナーがある人物・グループ）。セール期間の制限なし。
 * 紹介する公演は推しサーチに掲載中の公演（一覧ページと同じ）から、発売日の古い順・重複なしで最大4公演
 */
async function resolveLiveHistoryTarget(sel: SiteSelection, nowMs: number, opts: { onStockRecheck?: (note: import('./goods-target').StockRecheckNote) => void } = {}): Promise<SiteTarget> {
  const name = sel.name;
  let target: SiteTarget;
  if (sel.kind === 'group') {
    const g = await loadGroupShownMembers(name);
    if (!g) throw new VideoJobError(`公開中のグループではありません: ${name}`, 400);
    target = { kind: 'group', name, pagePath: g.pagePath };
  } else {
    if (!(await publicPersonNames()).has(name)) throw new VideoJobError(`登録されていない人物です: ${name}`, 400);
    target = { kind: 'person', name, pagePath: personPath(name) };
  }
  let corner = await loadLiveCorner(target.kind, name, nowMs, 'history');
  // 販売状況の自動再確認（2026-12-18）: 販売形態すべてが購入できると確認できた公演が紹介の上限（4公演・掲載が少なければその数）に満たなければ、
  // 未確認・期限切れの販売形態を楽天APIで確認し直す（購入できると確認できた公演を優先する既存の選び方のため。未確認の公演も従来どおり紹介する）
  if (corner) {
    const { recheckGoodsStock } = await import('./goods-stock-recheck');
    const { AUTO_RECHECK_BUDGET_MS, AUTO_RECHECK_MAX_CALLS } = await import('./goods-target');
    const r = await recheckGoodsStock({ kind: target.kind, name, scope: 'live' }, { need: Math.min(LIVE_HISTORY_MAX_PICKS, corner.entries.length), maxCalls: AUTO_RECHECK_MAX_CALLS, budgetMs: AUTO_RECHECK_BUDGET_MS });
    if (r && (r.attempted > 0 || r.fromCache > 0)) {
      opts.onStockRecheck?.({ attempted: r.attempted, fromCache: r.fromCache, nowAvailable: r.nowAvailable, failed: r.failed, stoppedBy: r.stoppedBy, available: r.after.stats.available });
      corner = await loadLiveCorner(target.kind, name, nowMs, 'history');
    }
  }
  // 商品のまとまり＝一覧ページの公演（掲載リスト×商品データ。商品番号で結び付いた盤だけ）。価格は表示する設定のときだけ入れる
  const toPick = (e: LiveArchiveEntry, items: LiveArchiveEntry['items']): LiveHistoryPick => ({
    id: e.id,
    title: e.title,
    releaseDate: e.releaseDate,
    ...(e.recorded ? { recorded: e.recorded } : {}),
    // 盤は掲載リストの値のまま（完全生産限定盤 等も。盤の明記が無い商品は省略＝推測で補わない）
    items: items.filter(isVideoLiveItem).map((i) => ({
      format: i.format,
      ...(i.edition ? { edition: i.edition } : {}),
      ...(i.spec ? { spec: i.spec } : {}),
      ...(LIVE_HISTORY_SHOW_PRICE && i.price != null ? { price: i.price, ...(i.priceDateLabel ? { priceDateLabel: i.priceDateLabel } : {}) } : {}),
      productNumber: i.productNumber,
    })),
    // 商品画像は使う設定で、楽天の画像の利用許諾を確認済み（unverified 以外）のときだけ（一覧ページの代表画像を元のサイズで）
    // imageOf: 代表画像がどの販売形態の画像か（一覧ページと同じ代表画像＝その盤の商品画像。画像と紹介する販売形態を一致させる）
    // 代表画像の販売形態が購入できず除いた場合は画像を使わない
    ...(() => {
      if (!(LIVE_HISTORY_SHOW_PRODUCT_IMAGES && LIVE_HISTORY_RAKUTEN_IMAGE_RIGHTS !== 'unverified' && liveVideoImageUrl(e.imageUrl))) return {};
      const it = items.filter(isVideoLiveItem).find((i) => i.imageUrl && i.imageUrl === e.imageUrl);
      if (!it) return {};
      return { imageUrl: liveVideoImageUrl(e.imageUrl)!, imageRights: LIVE_HISTORY_RAKUTEN_IMAGE_RIGHTS, imageOf: { format: it.format, ...(it.edition ? { edition: it.edition } : {}) } };
    })(),
  });
  // 販売状況（2026-12-05 変更。D案は過去のライブ映像を発掘・紹介する動画）: 一覧ページと同じメンバーの商品データに保存された販売状況
  // （価格・在庫の定期更新の結果）を読み、在庫切れ・販売終了・リンク切れ・商品情報の不一致・取り寄せ・予約と確認できた販売形態だけを外す。
  // 未確認・確認が古い販売形態は紹介する（購入できるとは扱わない＝purchaseStatus は unconfirmed・purchaseCheckedAt は入れない）。
  // 購入できると確認できた公演を優先し、同じ優先度の中は発売日の古い順。楽天APIは呼ばない・販売状況の DB の値は変えない
  type Item = LiveArchiveEntry['items'][number];
  const keyOfItem = (i: Item) => purchaseKeyOf(i.href, i.productId);
  const stock = corner ? await loadStockIndex(corner.memberNames, LIVE_CATEGORY) : new Map();
  const results = checkPurchasable(corner ? corner.entries.flatMap((e) => e.items.map(keyOfItem)) : [], stock);
  const statusOf = (i: Item) => results.get(keyOfItem(i))?.status ?? 'unconfirmed';
  const excluded = corner ? corner.entries.flatMap((e) => e.items.filter((i) => !liveIntroducible(statusOf(i))).map((i) => ({ key: keyOfItem(i), status: statusOf(i) as Exclude<ReturnType<typeof statusOf>, 'available'> }))) : [];
  const list = corner ? corner.entries.map((e) => ({ e, items: e.items.filter((i) => liveIntroducible(statusOf(i))) })).filter((x) => x.items.length > 0) : [];
  const itemsOf = (id: string) => list.find((x) => x.e.id === id)?.items ?? [];
  const chosen = pickLiveHistoryPreferring(
    list.map((x) => toPick(x.e, x.items)),
    (p) => itemsOf(p.id).some((i) => statusOf(i) === 'available'),
  );
  // 実画面型だけ: 紹介する公演のカードのジャケット画像を撮影画面の中で表示する（LIVE_HISTORY_SCREEN_IMAGE_RIGHTS。imageUrl は入れない＝ダウンロード・加工しない）
  const screenImageRights = LIVE_HISTORY_LAYOUT === 'screen' ? LIVE_HISTORY_SCREEN_IMAGE_RIGHTS : null;
  const screenStyle2 = LIVE_HISTORY_LAYOUT === 'screen' && LIVE_HISTORY_SCREEN_STYLE === 2;
  const picks: LiveHistoryPick[] = chosen.map((p) => {
    const items = itemsOf(p.id);
    const allAvailable = items.length > 0 && items.every((i) => statusOf(i) === 'available');
    return {
      ...p,
      ...(screenImageRights && !p.imageRights ? { imageRights: screenImageRights } : {}),
      // 実画面型 v2: 公式で確認した公演紹介の札（台本の読み上げと同じ videoPitches）
      ...(screenStyle2 && liveVideoPitchOf(p) ? { pitch: { chips: liveVideoPitchOf(p)!.chips, fan: liveVideoPitchOf(p)!.fan } } : {}),
      purchaseStatus: allAvailable ? 'available' : 'unconfirmed',
      // 楽天で販売状況を確認した日時（すべて購入できると確認できた公演だけ。販売形態のうち最も古いもの＝確認期限の判定が甘くならないように）
      ...(allAvailable ? { purchaseCheckedAt: items.map((i) => results.get(keyOfItem(i))!.checkedAt).sort()[0] } : {}),
    };
  });
  if (corner && picks.length === 0 && excluded.length > 0) {
    throw new VideoJobError(`${name}の過去のライブ映像は、在庫切れ・販売終了などと確認できた商品だけのため紹介できません（${purchaseExcludedSummary(excluded)}）。`, 400);
  }
  if (!corner || picks.length === 0) {
    // 掲載リスト×商品データにライブ映像が無い（登録されていない商品・確認できない情報で動画を作らない）
    throw new VideoJobError(
      target.kind === 'group'
        ? `${LIVE_HISTORY_NO_ITEMS_MESSAGE}（${name}）。動画は作成できません。`
        : `${name}の所属グループのライブDVD・Blu-rayは登録されていません。動画は作成できません。`,
      400,
    );
  }
  target.live = { groupName: corner.groupName, listPath: corner.listPath, performances: corner.entries.length };
  target.liveHistory = { picks, showProductImages: LIVE_HISTORY_SHOW_PRODUCT_IMAGES || !!screenImageRights, hidePrice: LIVE_HISTORY_HIDE_PRICE, showPrice: LIVE_HISTORY_SHOW_PRICE, prLabel: LIVE_HISTORY_PR_LABEL, layout: LIVE_HISTORY_LAYOUT, ...(screenStyle2 ? { screenStyle: 2 as const } : {}) };
  return target;
}

/** ジョブ作成: 対象をDBで確かめて区間・リンクを作り直し、画面で確認した台本が区間と合うかを確かめる */
export async function resolveSiteJobInput(templateId: string, personName: string, input: OshiSiteTemplateInput, nowMs = Date.now()): Promise<OshiSiteTemplateInput> {
  if (!isSiteTemplateId(templateId)) throw new VideoJobError(`サイト誘導リールのテンプレートではありません: ${templateId}`, 400);
  if (input.siteSelection.name !== personName) throw new VideoJobError('ジョブの名前と選んだ対象が違います（管理画面を再読み込みしてください）。', 400);
  const target = await resolveSiteTarget(templateId, input.siteSelection, nowMs);
  // 紹介する商品の確定情報（台本・区間の照合より先に。販売状況が変わって商品が変わったときに、その理由で止める）: 台本の生成時に確定した商品（画面から受け取った確定情報）と、いまサーバーで確かめた商品が同じでなければ止める
  // （購入できなくなった等で商品が変わった台本でジョブを作らない。別の商品に自動で差し替えない）
  const manifest = siteProductManifestOf(templateId, target);
  if (manifest) {
    if (!input.productManifest) throw new VideoJobError('紹介する商品の確定情報がありません。「台本を生成」で作り直してください。', 400);
    const diff = diffSiteProductManifest(input.productManifest, manifest);
    if (diff) {
      throw new VideoJobError(`台本の生成後に紹介する商品が変わりました（${diff}）。販売状況が変わった可能性があります。別の商品には自動で差し替えません。「台本を生成」で作り直してください。`, 400);
    }
  }
  // 区間（見出し・手順）は読みに関係なく決まる。台本（字幕・読み）は画面で確認したもの
  const plan = buildSitePlan({ templateId, target, cta: input.cta.key, readings: { fixed: {}, registered: {} } });
  if (!plan.ok) throw new VideoJobError(`生成できません: ${plan.missing.join(' / ')}`, 400);
  const lines = input.lines;
  if (lines.length !== plan.segments.length || lines.some((l, i) => l.id !== plan.segments[i].id)) {
    throw new VideoJobError('台本が区間の構成と合いません（対象を変えたあとは「台本を生成」で作り直してください）。', 400);
  }
  const cta = siteCtaOf(templateId, input.cta.key, target.sale, target.liveHistory, target.superSale);
  if (!cta) throw new VideoJobError('締めの言葉の指定がテンプレートと合いません（台本を作り直してください）。', 400);
  if (lines[lines.length - 1].text !== cta.text) throw new VideoJobError(`締めの台本は「${cta.text}」のままにしてください（締めの言葉は1つ）。`, 400);
  // セールのリール: 冒頭の文はいまの開催状態の文（開催前に作った「始まります」の台本を開催中に使わない）
  // （冒頭の2文＝大きなセール名・テンプレートごとの一言。開催中の B は「前に」→「の間に」）
  if (isSaleSiteTemplateId(templateId)) {
    for (const i of [0, 1]) {
      if (lines[i].text !== plan.lines[i].text) throw new VideoJobError(`冒頭の台本は「${plan.lines[i].text}」にしてください（セールの設定・開催状態に合わせた文。台本を作り直してください）。`, 400);
    }
  }
  // 楽天スーパーSALE: 冒頭・ポイントの訴求の文はいまの開催状態の文（開催前に作った「12月4日20時から」の台本を開催中に使わない）。
  // ポイントの訴求は公式で確認した設定の文から変えない（手動の修正で倍率・条件を変えない）
  if (isSuperSaleTemplateId(templateId)) {
    const ss = target.superSale;
    if (!ss) throw new VideoJobError('楽天のキャンペーンの情報がありません（台本を作り直してください）。', 400);
    const c = checkRakutenCampaignState(ss, nowMs);
    if (!c.ok) throw new VideoJobError(c.reason, 400);
    if (lines[1].text !== plan.lines[1].text) throw new VideoJobError(`ポイントの訴求の台本は「${plan.lines[1].text}」のままにしてください（公式で確認した設定・開催状態の文）。`, 400);
    if (!lines[0].text.includes(target.name)) throw new VideoJobError(`冒頭の台本には「${target.name}」を入れてください。`, 400);
  }
  // ライブDVD・Blu-ray紹介: 冒頭の「ライブ{形式}N選」の N・形式は実際に紹介する商品に合わせる（掲載が変わったら台本を作り直す）
  if (isLiveHistoryTemplateId(templateId)) {
    const picks = target.liveHistory?.picks ?? [];
    // 実画面型 v2: 読み上げは「ライブN選」まで（形式は画面の3行目。画面の文字はサーバーが作り直すので手で変えられない）
    if (target.liveHistory?.screenStyle === 2 && !lines[0].text.includes(`ライブ${picks.length}選`)) {
      throw new VideoJobError(`冒頭の台本に「ライブ${picks.length}選」を入れてください（紹介する商品の数が変わった場合は台本を作り直してください）。`, 400);
    }
    const label = `ライブ${liveFormatsLabel(picks).text}${picks.length}選`;
    if (target.liveHistory?.screenStyle !== 2 && !lines[0].text.includes(label)) throw new VideoJobError(`冒頭の台本に「${label}」を入れてください（紹介する商品の数・形式が変わった場合は台本を作り直してください）。`, 400);
  }
  // 推しグッズ5選: 冒頭の「推しグッズN選」の N は実際に紹介する商品の数
  if (isGoodsPickTemplateId(templateId)) {
    const label = `推しグッズ${target.goodsPick?.picks.length ?? 0}選`;
    if (!lines[0].text.includes(label)) throw new VideoJobError(`冒頭の台本に「${label}」を入れてください（紹介する商品の数が変わった場合は台本を作り直してください）。`, 400);
  }
  // 推しグッズ発見3選: 冒頭の「推しグッズ発見3選」の 3 は実際に紹介する商品の数
  if (isGoodsDiscoveryTemplateId(templateId)) {
    const label = `推しグッズ発見${target.goodsDiscovery?.picks.length ?? 0}選`;
    if (!lines[0].text.includes(label)) throw new VideoJobError(`冒頭の台本に「${label}」を入れてください（紹介する商品の数が変わった場合は台本を作り直してください）。`, 400);
  }
  const slots = allocateSiteSlots(plan.segments, lines, templateId);
  const total = slots.reduce((a, b) => a + b, 0);
  const maxSeconds = siteMaxSecondsFor(templateId);
  if (total > maxSeconds + 1e-9) throw new VideoJobError(`台本が長すぎます（見積もり ${total.toFixed(1)}秒。${maxSeconds}秒までです）。文を短くしてください。`, 400);
  return {
    ...input,
    ...(manifest ? { productManifest: manifest } : {}),
    cta: { key: input.cta.key, text: cta.text },
    templateId,
    siteTarget: target,
    segments: plan.segments.map((s, i) => ({ ...s, slotSeconds: slots[i] })),
    title: plan.title,
    links: plan.links,
    resolvedAt: new Date(nowMs).toISOString(),
  };
}

/**
 * 台本の確定後の最終確認の前に、紹介する商品（確定した商品だけ）のうち販売状況が未確認・期限切れのものを楽天APIで確認し直す。
 * 在庫なし等と確認できた商品は確認し直さない（最終確認で理由を付けて止まる）。対象が見つからない・確認できない場合は何もしない（最終確認がそのまま判定する）
 */
export async function recheckSiteTargetPicks(templateId: string, target: SiteTarget): Promise<void> {
  const live = isLiveHistoryTemplateId(templateId);
  const goods = target.goodsDiscovery ?? target.goodsPick;
  const keys = live
    ? (target.liveHistory?.picks ?? []).flatMap((p) => p.items.flatMap((i) => (i.productNumber ? [booksKeyOf(i.productNumber)] : [])))
    : (goods?.picks ?? []).map((p) => purchaseKeyOf(p.url, p.id));
  if (keys.length === 0) return;
  try {
    const { recheckGoodsStock } = await import('./goods-stock-recheck');
    await recheckGoodsStock(
      { kind: target.kind === 'group' ? 'group' : 'person', name: target.name, scope: live ? 'live' : 'goods' },
      { onlyKeys: new Set(keys), maxCalls: keys.length, budgetMs: 45_000, remember: false },
    );
  } catch (e) {
    console.error('[site-target] 紹介する商品の販売状況の再確認に失敗（最終確認は保存済みの販売状況で行う）:', String(e).slice(0, 200));
  }
}

/**
 * 最終確認用の販売状況の索引（選定と同じ範囲の人物の商品データを DB から読み直す。楽天APIは呼ばない）。
 * ライブDVD・Blu-ray紹介: 紹介するグループ（target.live.groupName）のメンバーの「Blu-ray・DVD」。推しグッズ: 人物、またはグループページに表示されるメンバー
 */
export async function loadSiteTargetStock(templateId: string, target: SiteTarget): Promise<StockIndex> {
  if (isLiveHistoryTemplateId(templateId)) {
    const groupName = target.live?.groupName;
    if (!groupName) return new Map();
    const [persons, records] = await Promise.all([getAllPersonsMerged(), getAllMembershipRecords()]);
    return loadStockIndex(personsInGroup(groupName, persons, groupMembershipRecords(records)).map((p) => p.name), LIVE_CATEGORY);
  }
  if (target.kind === 'group') return loadStockIndex((await loadGroupShownMembers(target.name))?.members ?? []);
  return loadStockIndex([target.name]);
}

/**
 * CapCut 音声付きのジョブ: 元の音声なし動画のジョブ（完了・同じテンプレート・同じ対象・音声なし）を確かめ、対象・区間・台本を元のジョブから付け直す
 * （音声は元のジョブの台本を読み上げたもの。画面からの値は使わない）
 */
export async function applySiteAudioSource(templateId: string, personName: string, input: OshiSiteTemplateInput): Promise<OshiSiteTemplateInput> {
  const audio = input.audio;
  if (!audio) return input;
  if (!isSiteTemplateId(templateId)) throw new VideoJobError('CapCut 音声を付けられるのはサイト誘導リールだけです。', 400);
  const [source] = await db.select().from(videoGenerationJobs).where(eq(videoGenerationJobs.id, audio.sourceJobId));
  if (!source) throw new VideoJobError('元の動画のジョブが見つかりません。', 400);
  if (source.templateId !== templateId || source.status !== 'completed' || source.narrationMode !== 'none') {
    throw new VideoJobError('CapCut 音声は、同じテンプレートの完了した音声なし動画にだけ付けられます。', 400);
  }
  if (source.personName !== personName) throw new VideoJobError(`元の動画（${source.personName}）と違う対象の音声は付けられません。`, 400);
  // スクリーンショットの取得だけのジョブ（動画なし）には音声を付けない
  if ((source.templateInput as { capturePreview?: unknown } | null)?.capturePreview === true) throw new VideoJobError('スクリーンショットの取得だけのジョブには音声を付けられません。音声なし動画のジョブを選んでください。', 400);
  // セールのリール: 終了後・開催状態が変わった後は、音声付きの動画も作らない（元の動画の告知文が今の状態と合わない）
  const sourceSale = (source.templateInput as { siteTarget?: SiteTarget } | null)?.siteTarget?.sale;
  if (isSuperSaleTemplateId(templateId)) {
    const ss = (source.templateInput as { siteTarget?: SiteTarget } | null)?.siteTarget?.superSale;
    if (!ss) throw new VideoJobError('元の動画のジョブに楽天のキャンペーンの情報がありません（作り直してください）。', 400);
    const c = checkRakutenCampaignState(ss, Date.now());
    if (!c.ok) throw new VideoJobError(c.reason, 400);
  }
  if (isSaleSiteTemplateId(templateId)) {
    if (!sourceSale) throw new VideoJobError('元の動画のジョブにセールの情報がありません（作り直してください）。', 400);
    const c = checkSaleVideoState(sourceSale, Date.now());
    if (!c.ok) throw new VideoJobError(c.reason, 400);
  }
  let sourceInput: OshiSiteTemplateInput;
  try {
    sourceInput = parseOshiSiteInput(source.templateInput);
  } catch {
    throw new VideoJobError('元の動画のジョブの入力を読み取れません。', 400);
  }
  const raw = (source.templateInput ?? {}) as Partial<OshiSiteTemplateInput>;
  if (!raw.siteTarget || !Array.isArray(raw.segments) || raw.segments.length !== sourceInput.lines.length) throw new VideoJobError('元の動画のジョブに区間の情報がありません（作り直してください）。', 400);
  // ライブDVD・Blu-ray紹介・推しグッズ5選・発見3選: 音声は元のジョブの台本（確定した商品）を読んだもの。
  // 確定情報と元のジョブの商品が同じことを確かめ、商品の販売状況を DB から読み直して確かめる（購入できなければ差し替えずに止める。楽天APIは呼ばない）
  let siteTarget = raw.siteTarget;
  const manifest = siteProductManifestOf(templateId, siteTarget);
  if (manifest) {
    if (!sourceInput.productManifest) throw new VideoJobError('元の動画のジョブに紹介する商品の確定情報がありません（台本を生成し直して作り直してください）。', 400);
    const diff = diffSiteProductManifest(sourceInput.productManifest, manifest);
    if (diff) throw new VideoJobError(`元の動画のジョブの商品と確定情報が合いません（${diff}）。作り直してください。`, 400);
    // 紹介する商品のうち販売状況が未確認・期限切れのものだけ、楽天APIで確認し直してから最終確認する（2026-12-18。差し替えはしない）
    await recheckSiteTargetPicks(templateId, siteTarget);
    siteTarget = recheckSiteTargetPurchase(templateId, siteTarget, await loadSiteTargetStock(templateId, siteTarget));
  }
  return {
    ...sourceInput,
    cta: raw.cta ?? sourceInput.cta,
    templateId,
    siteTarget,
    segments: raw.segments,
    title: raw.title,
    links: raw.links,
    resolvedAt: raw.resolvedAt,
    audio: { sourceJobId: audio.sourceJobId, wavUrl: audio.wavUrl, srtUrl: audio.srtUrl, sourceOutDir: null },
  };
}
