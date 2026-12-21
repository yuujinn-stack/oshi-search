// 商品確認管理画面（/admin/product-check）の人物一覧：グループ・期別・所属状態の絞り込み（純粋関数）。
//
// - 所属状態は「選択したグループに対する所属状態」（src/lib/group-membership.ts の resolvePersonMemberships の結果）。
//   person_meta.careerStatus（芸能活動全体の状態）は使わない。
// - グループ未選択時は、各人物の登録グループ（persons.group_name）に対する所属状態で判定する。
// - 分類は既存の値の対応付けのみ。active → 現役、graduated / withdrawn → 卒業・脱退、
//   それ以外（hiatus / retired / unknown / 状態未登録）→ その他・未設定。推測による分類はしない。
// - 期別は person_meta.generation の値をそのまま使う（表記の統一・推測はしない）。
//   選択肢は選択中グループの所属者が持つ値から動的に作る。
import type { ResolvedMembership } from '@/lib/group-membership';

export type MembershipFilter = 'all' | 'active' | 'former' | 'other';

export const MEMBERSHIP_FILTER_LABELS: Record<MembershipFilter, string> = {
  all: '全メンバー',
  active: '現役',
  former: '卒業・脱退',
  other: 'その他・未設定',
};

/** 期別フィルター：'' = 全期、GENERATION_NONE = 期別未設定、それ以外は generation の値そのもの */
export const GENERATION_ALL = '';
export const GENERATION_NONE = '__none__';

export interface FilterablePerson {
  name: string;
  group: string;
  generation?: string;
  memberships?: ResolvedMembership[];
}

/** グループ G との所属（former_list ＝ formerGroupNames だけの関係は含めない。グループページの所属者と同じ） */
export function membershipFor(p: FilterablePerson, groupName: string): ResolvedMembership | undefined {
  if (!groupName) return undefined;
  const m = p.memberships?.find((x) => x.groupName === groupName);
  if (m) return m.source === 'former_list' ? undefined : m;
  // 所属情報が渡されていない場合は従来どおり persons.group で判定（状態は不明扱い）
  if (!p.memberships && p.group === groupName) return { groupName, status: null, source: 'registered' };
  return undefined;
}

/** グループ G の所属者（現在・過去）か */
export function isInGroup(p: FilterablePerson, groupName: string): boolean {
  if (!groupName) return true;
  return p.group === groupName || !!membershipFor(p, groupName);
}

/** 判定の基準にするグループ（選択中のグループ。未選択なら登録グループ） */
function baseGroup(p: FilterablePerson, groupFilter: string): string {
  return groupFilter || p.group;
}

export function membershipCategory(p: FilterablePerson, groupFilter: string): Exclude<MembershipFilter, 'all'> {
  const status = membershipFor(p, baseGroup(p, groupFilter))?.status ?? null;
  if (status === 'active') return 'active';
  if (status === 'graduated' || status === 'withdrawn') return 'former';
  return 'other';
}

export function generationKey(p: FilterablePerson): string {
  const g = p.generation?.trim();
  return g ? g : GENERATION_NONE;
}

export interface GenerationOption {
  value: string;
  label: string;
  count: number;
}

function leadingNumber(s: string): number | null {
  const m = s.normalize('NFKC').match(/\d+/);
  return m ? Number(m[0]) : null;
}

function compareGeneration(a: string, b: string): number {
  const na = leadingNumber(a);
  const nb = leadingNumber(b);
  if (na !== null && nb !== null && na !== nb) return na - nb;
  if (na !== null && nb === null) return -1;
  if (na === null && nb !== null) return 1;
  return a.localeCompare(b, 'ja');
}

/**
 * 選択中グループの期別の選択肢（件数はグループ内の人数）。
 * グループ未選択、または所属者に期別の値が1件も無い場合は [] を返す（期別フィルターは無効）。
 */
export function generationOptions(persons: FilterablePerson[], groupFilter: string): GenerationOption[] {
  if (!groupFilter) return [];
  const counts = new Map<string, number>();
  for (const p of persons) {
    if (!isInGroup(p, groupFilter)) continue;
    const k = generationKey(p);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const values = [...counts.keys()].filter((k) => k !== GENERATION_NONE).sort(compareGeneration);
  if (values.length === 0) return [];
  const options = values.map((v) => ({ value: v, label: v, count: counts.get(v)! }));
  const none = counts.get(GENERATION_NONE);
  if (none) options.push({ value: GENERATION_NONE, label: '期別未設定', count: none });
  return options;
}

/** 所属状態の各区分の人数（グループ・期別を適用した後の人数。その他・未設定は0人なら選択肢に出さない） */
export function membershipCounts(
  persons: FilterablePerson[],
  groupFilter: string,
): Record<Exclude<MembershipFilter, 'all'>, number> {
  const counts = { active: 0, former: 0, other: 0 };
  for (const p of persons) counts[membershipCategory(p, groupFilter)]++;
  return counts;
}

export interface GroupFilters {
  group: string;
  generation: string;
  membership: MembershipFilter;
}

export function applyGroupFilters<P extends FilterablePerson>(persons: P[], f: GroupFilters): P[] {
  let list = persons;
  if (f.group) list = list.filter((p) => isInGroup(p, f.group));
  if (f.group && f.generation !== GENERATION_ALL) list = list.filter((p) => generationKey(p) === f.generation);
  if (f.membership !== 'all') list = list.filter((p) => membershipCategory(p, f.group) === f.membership);
  return list;
}

/** グループの選択肢：登録グループ ＋ 所属履歴の行にだけあるグループ（former_list は含めない） */
export function groupOptions(persons: FilterablePerson[]): string[] {
  const set = new Set<string>();
  for (const p of persons) {
    if (p.group) set.add(p.group);
    for (const m of p.memberships ?? []) if (m.source !== 'former_list' && m.groupName) set.add(m.groupName);
  }
  return [...set].sort();
}
