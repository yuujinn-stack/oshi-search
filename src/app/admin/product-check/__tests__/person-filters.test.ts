import { describe, it, expect } from 'vitest';
import { resolvePersonMemberships, type MembershipRecord } from '@/lib/group-membership';
import type { ActivityStatus } from '@/types/person';
import {
  applyGroupFilters,
  generationOptions,
  groupOptions,
  membershipCategory,
  membershipCounts,
  GENERATION_ALL,
  GENERATION_NONE,
  type FilterablePerson,
} from '../person-filters';

function person(
  name: string,
  group: string,
  opts: { generation?: string; status?: ActivityStatus; former?: string[]; records?: Omit<MembershipRecord, 'personName'>[] } = {},
): FilterablePerson {
  const records = opts.records?.map((r) => ({ ...r, personName: name }));
  return {
    name,
    group,
    generation: opts.generation,
    memberships: resolvePersonMemberships(
      { name, group },
      { activityStatus: opts.status, formerGroupNames: opts.former },
      records,
    ),
  };
}

const persons: FilterablePerson[] = [
  person('A', '乃木坂46', { generation: '4期生', status: 'active' }),
  person('B', '乃木坂46', { generation: '4期生', status: 'graduated' }),
  person('C', '乃木坂46', { generation: '1期生', status: 'graduated' }),
  person('D', '乃木坂46', { generation: '10期生', status: 'active' }),
  person('E', '乃木坂46', { status: 'active' }), // 期別未設定
  person('F', '乃木坂46', { generation: '2期生', status: 'hiatus' }),
  person('G', '櫻坂46', { generation: '1期生', status: 'active', former: ['欅坂46'] }),
  person('H', '櫻坂46', { generation: '2期生', status: 'withdrawn' }),
  person('I', 'Snow Man', {}), // 期別・状態なし
  // 登録グループは X、所属履歴で 乃木坂46 を卒業・X で現役
  person('J', 'X', {
    generation: '3期生',
    records: [
      { groupName: '乃木坂46', activityStatus: 'graduated', joinedAt: null, leftAt: null },
      { groupName: 'X', activityStatus: 'active', joinedAt: null, leftAt: null },
    ],
  }),
];

const names = (list: FilterablePerson[]) => list.map((p) => p.name).sort();

describe('generationOptions', () => {
  it('選択中グループの期別から数値順に作り、未設定を最後に付ける', () => {
    expect(generationOptions(persons, '乃木坂46').map((o) => [o.value, o.count])).toEqual([
      ['1期生', 1], ['2期生', 1], ['3期生', 1], ['4期生', 2], ['10期生', 1], [GENERATION_NONE, 1],
    ]);
  });
  it('グループ未選択・期別の登録が無いグループは []', () => {
    expect(generationOptions(persons, '')).toEqual([]);
    expect(generationOptions(persons, 'Snow Man')).toEqual([]);
  });
  it('formerGroupNames だけの関係は所属者に含めない', () => {
    expect(generationOptions(persons, '欅坂46')).toEqual([]);
  });
});

describe('membershipCategory', () => {
  it('選択したグループに対する所属状態で判定する', () => {
    const j = persons.find((p) => p.name === 'J')!;
    expect(membershipCategory(j, '乃木坂46')).toBe('former');
    expect(membershipCategory(j, 'X')).toBe('active');
    expect(membershipCategory(j, '')).toBe('active'); // 未選択は登録グループ基準
  });
  it('休止中・状態未登録はその他・未設定（推測しない）', () => {
    expect(membershipCategory(persons.find((p) => p.name === 'F')!, '乃木坂46')).toBe('other');
    expect(membershipCategory(persons.find((p) => p.name === 'I')!, '')).toBe('other');
  });
});

describe('applyGroupFilters', () => {
  const f = (group: string, generation: string, membership: 'all' | 'active' | 'former' | 'other') =>
    names(applyGroupFilters(persons, { group, generation, membership }));

  it('乃木坂46 × 4期生 × 現役', () => expect(f('乃木坂46', '4期生', 'active')).toEqual(['A']));
  it('乃木坂46 × 1期生 × 卒業・脱退', () => expect(f('乃木坂46', '1期生', 'former')).toEqual(['C']));
  it('乃木坂46 × 全期 × 卒業・脱退（所属履歴の行のみの人物を含む）', () =>
    expect(f('乃木坂46', GENERATION_ALL, 'former')).toEqual(['B', 'C', 'J']));
  it('乃木坂46 × 期別未設定', () => expect(f('乃木坂46', GENERATION_NONE, 'all')).toEqual(['E']));
  it('櫻坂46 × 卒業・脱退（脱退を含む）', () => expect(f('櫻坂46', GENERATION_ALL, 'former')).toEqual(['H']));
  it('全グループ × 現役（登録グループ基準）', () => expect(f('', GENERATION_ALL, 'active')).toEqual(['A', 'D', 'E', 'G', 'J']));
  it('初期状態は全員', () => expect(f('', GENERATION_ALL, 'all')).toHaveLength(persons.length));
});

describe('membershipCounts / groupOptions', () => {
  it('件数', () => {
    expect(membershipCounts(applyGroupFilters(persons, { group: '乃木坂46', generation: GENERATION_ALL, membership: 'all' }), '乃木坂46'))
      .toEqual({ active: 3, former: 3, other: 1 });
  });
  it('グループの選択肢に所属履歴の行のグループを含め、formerGroupNames は含めない', () => {
    expect(groupOptions(persons)).toEqual(['Snow Man', 'X', '乃木坂46', '櫻坂46']);
  });
});
