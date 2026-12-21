'use client';

import { useMemo, useState, useCallback } from 'react';
import PersonProducts from './PersonProducts';
import PersonAiJudgeButton from './PersonAiJudgeButton';
import PersonRakutenFetchButton from './PersonRakutenFetchButton';
import type { PersonPriority, ActivityStatus } from '@/app/admin/work-check/work-check-types';
import type { PersonOption } from '@/components/admin/PersonCombobox';
import type { ResolvedMembership } from '@/lib/group-membership';
import {
  applyGroupFilters,
  generationOptions,
  groupOptions,
  membershipCounts,
  GENERATION_ALL,
  MEMBERSHIP_FILTER_LABELS,
  type MembershipFilter,
} from './person-filters';

const ACTIVITY_BADGE: Record<ActivityStatus, { label: string; cls: string }> = {
  active:    { label: '現役',   cls: 'bg-green-100 text-green-700' },
  graduated: { label: '卒業',   cls: 'bg-blue-100 text-blue-700' },
  withdrawn: { label: '脱退',   cls: 'bg-red-100 text-red-600' },
  hiatus:    { label: '休止中', cls: 'bg-amber-100 text-amber-700' },
  retired:   { label: '引退',   cls: 'bg-gray-200 text-gray-500' },
  unknown:   { label: '不明',   cls: 'bg-gray-100 text-gray-400' },
};

export interface PersonWithProductStats {
  name: string;
  group: string;
  genre?: string;
  aliases: string[];
  importedAt?: number;
  dataFetchStatus?: string;
  checkStatus: 'ok' | 'needs_fix' | 'unchecked';
  strictMode?: boolean;
  customKeywords?: string[];
  stats: {
    total: number;
    activeTotal: number;
    deleted: number;
    related: number;
    uncertain: number;
    unrelated: number;
    unclassified: number;
  };
  memo?: string;
  priority?: PersonPriority;
  activityStatus?: ActivityStatus;
  generation?: string;
  joinedAt?: string;
  leftAt?: string;
  currentGroupName?: string;
  formerGroupNames?: string[];
  membershipNote?: string;
  /** グループごとの所属（src/lib/group-membership.ts の resolvePersonMemberships） */
  memberships?: ResolvedMembership[];
}

const STATUS_BADGE: Record<string, string> = {
  ok: 'bg-green-100 text-green-700',
  needs_fix: 'bg-red-100 text-red-700',
  unchecked: 'bg-gray-100 text-gray-500',
};
const STATUS_LABEL: Record<string, string> = {
  ok: 'OK',
  needs_fix: '要修正',
  unchecked: '未確認',
};

const PRIORITY_BADGE: Record<PersonPriority, string> = {
  high: 'bg-red-100 text-red-700',
  normal: '',
  low: 'bg-gray-100 text-gray-500',
};
const PRIORITY_LABEL: Record<PersonPriority, string> = {
  high: '★ 優先',
  normal: '通常',
  low: '↓ 後回し',
};

const FETCH_STATUS_COLOR: Record<string, string> = {
  not_started: 'bg-gray-100 text-gray-500',
  queued: 'bg-yellow-100 text-yellow-700',
  processing: 'bg-blue-100 text-blue-700',
  completed: 'bg-green-100 text-green-700',
  partial_error: 'bg-orange-100 text-orange-700',
  failed: 'bg-red-100 text-red-700',
};
const FETCH_STATUS_LABEL: Record<string, string> = {
  not_started: '未取得',
  queued: '待機中',
  processing: '取得中',
  completed: '完了',
  partial_error: '一部失敗',
  failed: '失敗',
};

type SortKey =
  | 'importedAt_desc'
  | 'importedAt_asc'
  | 'name'
  | 'related_desc'
  | 'uncertain_desc'
  | 'total_desc';

const SORT_LABELS: Record<SortKey, string> = {
  importedAt_desc: '追加日（新しい順）',
  importedAt_asc: '追加日（古い順）',
  name: '名前順',
  related_desc: '採用商品数順',
  uncertain_desc: 'AI判定待ち順',
  total_desc: '取得商品数順',
};

type StatusFilter = 'all' | 'ok' | 'needs_fix' | 'unchecked';

function sortPersons(list: PersonWithProductStats[], sort: SortKey): PersonWithProductStats[] {
  return [...list].sort((a, b) => {
    switch (sort) {
      case 'importedAt_asc': return (a.importedAt ?? 0) - (b.importedAt ?? 0);
      case 'name': return a.name.localeCompare(b.name, 'ja');
      case 'related_desc': return b.stats.related - a.stats.related;
      case 'uncertain_desc': return b.stats.uncertain - a.stats.uncertain;
      case 'total_desc': return b.stats.total - a.stats.total;
      default: return (b.importedAt ?? 0) - (a.importedAt ?? 0); // importedAt_desc
    }
  });
}

const RECENT_DAYS = 30;

// ─── 人物カード（メモ・優先度・活動状態編集含む）──────────────────────────────
function PersonProductCard({ p, allPersons }: { p: PersonWithProductStats; allPersons: PersonOption[] }) {
  const [metaOpen, setMetaOpen] = useState(false);
  const [editMemo, setEditMemo] = useState(p.memo ?? '');
  const [editPriority, setEditPriority] = useState<PersonPriority>(p.priority ?? 'normal');
  const [currentMemo, setCurrentMemo] = useState(p.memo ?? '');
  const [currentPriority, setCurrentPriority] = useState<PersonPriority>(p.priority ?? 'normal');
  const [metaSaving, setMetaSaving] = useState(false);
  const [editActivityStatus, setEditActivityStatus] = useState<ActivityStatus | ''>(p.activityStatus ?? '');
  const [editGeneration, setEditGeneration] = useState(p.generation ?? '');
  const [editJoinedAt, setEditJoinedAt] = useState(p.joinedAt ?? '');
  const [editLeftAt, setEditLeftAt] = useState(p.leftAt ?? '');
  const [editCurrentGroupName, setEditCurrentGroupName] = useState(p.currentGroupName ?? '');
  const [editFormerGroupNames, setEditFormerGroupNames] = useState((p.formerGroupNames ?? []).join(', '));
  const [editMembershipNote, setEditMembershipNote] = useState(p.membershipNote ?? '');
  const [currentActivityStatus, setCurrentActivityStatus] = useState<ActivityStatus | ''>(p.activityStatus ?? '');
  const [currentGeneration, setCurrentGeneration] = useState(p.generation ?? '');

  // AI判定完了のたびにインクリメントし、下のPersonProductsパネルへ「自分のデータを再取得して」と伝える
  // （router.refresh()はpage.tsx側のstats propは更新するが、PersonProductsは独自にfetchしたclient state
  //   を持つため、それとは別にこの信号で明示的に再読み込みさせる）
  const [aiJudgeReloadSignal, setAiJudgeReloadSignal] = useState(0);
  const handleAiJudgeComplete = useCallback(() => {
    setAiJudgeReloadSignal((n) => n + 1);
  }, []);

  const handleMetaSave = useCallback(async () => {
    setMetaSaving(true);
    try {
      const formerArr = editFormerGroupNames
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await fetch('/api/admin/person-meta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personName: p.name,
          memo: editMemo,
          priority: editPriority,
          activityStatus: editActivityStatus || undefined,
          generation: editGeneration || undefined,
          joinedAt: editJoinedAt || undefined,
          leftAt: editLeftAt || undefined,
          currentGroupName: editCurrentGroupName || undefined,
          formerGroupNames: formerArr.length > 0 ? formerArr : undefined,
          membershipNote: editMembershipNote || undefined,
        }),
      });
      setCurrentMemo(editMemo);
      setCurrentPriority(editPriority);
      setCurrentActivityStatus(editActivityStatus);
      setCurrentGeneration(editGeneration);
      setMetaOpen(false);
    } finally {
      setMetaSaving(false);
    }
  }, [
    p.name, editMemo, editPriority, editActivityStatus, editGeneration,
    editJoinedAt, editLeftAt, editCurrentGroupName, editFormerGroupNames, editMembershipNote,
  ]);

  const status = p.checkStatus ?? 'unchecked';

  return (
    <div>
      {/* 人物ヘッダー */}
      <div className="px-4 py-2 bg-gray-50 border border-b-0 border-gray-200 rounded-t-xl">
        <div className="flex items-center gap-2 flex-wrap">
          {/* 名前・グループ・ジャンル */}
          <span className="font-medium text-slate-800 text-sm">{p.name}</span>
          {p.group && <span className="text-xs text-gray-400">{p.group}</span>}
          {p.genre && (
            <span className="text-xs px-1.5 py-0.5 bg-indigo-50 text-indigo-500 rounded-full">
              {p.genre}
            </span>
          )}

          {/* 活動状態バッジ */}
          {currentActivityStatus && currentActivityStatus !== 'unknown' && (
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${ACTIVITY_BADGE[currentActivityStatus].cls}`}>
              {ACTIVITY_BADGE[currentActivityStatus].label}
            </span>
          )}
          {/* 期別バッジ */}
          {currentGeneration && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-500 font-medium">
              {currentGeneration}
            </span>
          )}
          {/* 優先度バッジ */}
          {currentPriority !== 'normal' && (
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${PRIORITY_BADGE[currentPriority]}`}>
              {PRIORITY_LABEL[currentPriority]}
            </span>
          )}

          {/* 設定バッジ */}
          {p.strictMode && (
            <span className="text-xs px-1.5 py-0.5 bg-orange-100 text-orange-700 rounded-full">
              strict
            </span>
          )}
          {p.customKeywords && p.customKeywords.length > 0 && (
            <span className="text-xs text-indigo-500 truncate max-w-[120px]">
              +{p.customKeywords.join(', ')}
            </span>
          )}

          <div className="ml-auto flex items-center gap-1.5 flex-shrink-0 flex-wrap justify-end max-w-full">
            {/* クイック導線 */}
            <a
              href={`/admin/work-check?person=${encodeURIComponent(p.name)}`}
              className="text-[10px] text-indigo-400 hover:text-indigo-600 hover:underline whitespace-nowrap"
              title="出演作品管理へ"
            >
              作品管理
            </a>
            <a
              href={`/person/${encodeURIComponent(p.name)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] text-gray-400 hover:text-gray-600 hover:underline whitespace-nowrap"
              title="公開ページを新しいタブで開く"
            >
              公開ページ↗
            </a>

            {/* メモ・優先度編集ボタン */}
            <button
              onClick={() => setMetaOpen((v) => !v)}
              className="text-[10px] text-gray-400 hover:text-gray-600 px-1.5 py-0.5 rounded border border-gray-200 hover:border-gray-300 whitespace-nowrap"
            >
              {metaOpen ? '▲' : 'メモ/優先'}
            </button>

            <PersonRakutenFetchButton personName={p.name} />
            <PersonAiJudgeButton personName={p.name} onComplete={handleAiJudgeComplete} />
            <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_BADGE[status]}`}>
              {STATUS_LABEL[status]}
            </span>
          </div>
        </div>

        {/* 統計バー: activeTotal = related + uncertain + unrelated + unclassified が常に成立する */}
        {/* flex-wrap: スマートフォン幅でも横はみ出しせず複数行に折り返す */}
        {p.stats.total > 0 && (
          <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1 text-xs">
            <span className="text-gray-500">取得 {p.stats.activeTotal}件</span>
            <span className="text-green-600">related {p.stats.related}</span>
            <span className="text-yellow-600">uncertain {p.stats.uncertain}</span>
            <span className="text-red-500">unrelated {p.stats.unrelated}</span>
            {p.stats.unclassified > 0 && (
              <span className="text-gray-400">未判定 {p.stats.unclassified}</span>
            )}
            {p.stats.deleted > 0 && (
              <span className="text-gray-300" title="管理者が削除した商品数（上記の内訳には含まれません）">
                削除済み {p.stats.deleted}
              </span>
            )}
          </div>
        )}

        {/* メモ表示（編集非表示時） */}
        {currentMemo && !metaOpen && (
          <p className="text-[11px] text-gray-400 mt-0.5 truncate max-w-sm">{currentMemo}</p>
        )}

        {/* メモ・優先度・活動状態 編集フォーム */}
        {metaOpen && (
          <div className="mt-2 space-y-1.5">
            {/* 行1: 優先度・メモ */}
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={editPriority}
                onChange={(e) => setEditPriority(e.target.value as PersonPriority)}
                className="text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-slate-300"
              >
                <option value="high">★ 優先</option>
                <option value="normal">通常</option>
                <option value="low">↓ 後回し</option>
              </select>
              <input
                type="text"
                value={editMemo}
                onChange={(e) => setEditMemo(e.target.value)}
                placeholder="管理メモ..."
                className="flex-1 min-w-[140px] text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-slate-300"
              />
            </div>
            {/* 行2: 活動状態・期別・加入日・卒業日 */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1">
                <label className="text-xs text-gray-500 whitespace-nowrap">活動状態:</label>
                <select
                  value={editActivityStatus}
                  onChange={(e) => setEditActivityStatus(e.target.value as ActivityStatus | '')}
                  className="text-xs border border-gray-200 rounded px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-slate-300"
                >
                  <option value="">-</option>
                  <option value="active">現役</option>
                  <option value="graduated">卒業</option>
                  <option value="withdrawn">脱退</option>
                  <option value="hiatus">休止中</option>
                  <option value="retired">引退</option>
                  <option value="unknown">不明</option>
                </select>
              </div>
              <div className="flex items-center gap-1">
                <label className="text-xs text-gray-500 whitespace-nowrap">期別:</label>
                <input
                  type="text"
                  value={editGeneration}
                  onChange={(e) => setEditGeneration(e.target.value)}
                  placeholder="1期生"
                  className="w-20 text-xs border border-gray-200 rounded px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-slate-300"
                />
              </div>
              <div className="flex items-center gap-1">
                <label className="text-xs text-gray-500 whitespace-nowrap">加入日:</label>
                <input
                  type="text"
                  value={editJoinedAt}
                  onChange={(e) => setEditJoinedAt(e.target.value)}
                  placeholder="YYYY-MM-DD"
                  className="w-28 text-xs border border-gray-200 rounded px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-slate-300"
                />
              </div>
              <div className="flex items-center gap-1">
                <label className="text-xs text-gray-500 whitespace-nowrap">卒業日:</label>
                <input
                  type="text"
                  value={editLeftAt}
                  onChange={(e) => setEditLeftAt(e.target.value)}
                  placeholder="YYYY-MM-DD"
                  className="w-28 text-xs border border-gray-200 rounded px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-slate-300"
                />
              </div>
            </div>
            {/* 行3: グループ・備考・保存 */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1">
                <label className="text-xs text-gray-500 whitespace-nowrap">現在G:</label>
                <input
                  type="text"
                  value={editCurrentGroupName}
                  onChange={(e) => setEditCurrentGroupName(e.target.value)}
                  placeholder="現在グループ名"
                  className="w-28 text-xs border border-gray-200 rounded px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-slate-300"
                />
              </div>
              <div className="flex items-center gap-1">
                <label className="text-xs text-gray-500 whitespace-nowrap">過去G:</label>
                <input
                  type="text"
                  value={editFormerGroupNames}
                  onChange={(e) => setEditFormerGroupNames(e.target.value)}
                  placeholder="カンマ区切り"
                  className="w-32 text-xs border border-gray-200 rounded px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-slate-300"
                />
              </div>
              <input
                type="text"
                value={editMembershipNote}
                onChange={(e) => setEditMembershipNote(e.target.value)}
                placeholder="備考（例: 卒業予定、元欅坂46）"
                className="flex-1 min-w-32 text-xs border border-gray-200 rounded px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-slate-300"
              />
              <button
                onClick={handleMetaSave}
                disabled={metaSaving}
                className="text-xs px-3 py-1 bg-slate-700 text-white rounded hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                {metaSaving ? '保存中' : '保存'}
              </button>
              <button
                onClick={() => setMetaOpen(false)}
                className="text-xs px-2 py-1 bg-gray-100 text-gray-500 rounded hover:bg-gray-200"
              >
                キャンセル
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 商品パネル（既存コンポーネント） */}
      <PersonProducts
        personName={p.name}
        allPersons={allPersons}
        personGroup={p.group || undefined}
        reloadSignal={aiJudgeReloadSignal}
      />
    </div>
  );
}

// ─── メインセクション ─────────────────────────────────────────────────────────
interface Props {
  persons: PersonWithProductStats[];
}

export default function ProductCheckPersonSection({ persons }: Props) {
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [genreFilter, setGenreFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [generationFilter, setGenerationFilter] = useState(GENERATION_ALL);
  const [membershipFilter, setMembershipFilter] = useState<MembershipFilter>('all');
  const [sort, setSort] = useState<SortKey>('importedAt_desc');
  const [recentOpen, setRecentOpen] = useState(true);

  const groups = useMemo(() => groupOptions(persons), [persons]);
  // 期別の選択肢：選択中グループの所属者が持つ期別の値から動的に作る（無ければ [] ＝ 期別フィルター無効）
  const genOptions = useMemo(() => generationOptions(persons, groupFilter), [persons, groupFilter]);
  // 所属状態の人数（グループ・期別を適用した後）
  const memberCounts = useMemo(
    () => membershipCounts(
      applyGroupFilters(persons, { group: groupFilter, generation: generationFilter, membership: 'all' }),
      groupFilter,
    ),
    [persons, groupFilter, generationFilter],
  );
  const genres = useMemo(
    () => Array.from(new Set(persons.map((p) => p.genre).filter(Boolean) as string[])).sort(),
    [persons],
  );

  const recentPersons = useMemo(() => {
    const cutoff = Date.now() - RECENT_DAYS * 24 * 60 * 60 * 1000;
    return persons
      .filter((p) => (p.importedAt ?? 0) > cutoff)
      .sort((a, b) => (b.importedAt ?? 0) - (a.importedAt ?? 0))
      .slice(0, 8);
  }, [persons]);

  const filtered = useMemo(() => {
    let list = persons;

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.group.toLowerCase().includes(q) ||
          (p.genre ?? '').toLowerCase().includes(q) ||
          (p.aliases ?? []).some((a) => a.toLowerCase().includes(q)),
      );
    }

    list = applyGroupFilters(list, { group: groupFilter, generation: generationFilter, membership: membershipFilter });
    if (genreFilter) list = list.filter((p) => p.genre === genreFilter);
    if (statusFilter !== 'all') list = list.filter((p) => p.checkStatus === statusFilter);

    return sortPersons(list, sort);
  }, [persons, searchQuery, groupFilter, generationFilter, membershipFilter, genreFilter, statusFilter, sort]);

  const isFiltered =
    !!searchQuery.trim() || !!groupFilter || !!genreFilter || statusFilter !== 'all' ||
    generationFilter !== GENERATION_ALL || membershipFilter !== 'all';

  function clearAll() {
    setSearchQuery('');
    setGroupFilter('');
    setGenreFilter('');
    setStatusFilter('all');
    setGenerationFilter(GENERATION_ALL);
    setMembershipFilter('all');
  }

  // グループを変えたら期別はリセット（所属状態は区分がグループ共通のため保持）
  function changeGroup(g: string) {
    setGroupFilter(g);
    setGenerationFilter(GENERATION_ALL);
  }

  // ManualProductModal 用: 全人物の最低限データ（useMemo でメモ化）
  const allPersonsForModal = useMemo<PersonOption[]>(
    () => persons.map((p) => ({
      name: p.name,
      group: p.group || undefined,
      activityStatus: p.activityStatus,
      generation: p.generation,
      aliases: p.aliases,
      formerGroupNames: p.formerGroupNames,
      membershipNote: p.membershipNote,
    })),
    [persons],
  );

  // ダッシュボード集計
  const totalRelated = persons.reduce((sum, p) => sum + p.stats.related, 0);
  const totalUncertain = persons.reduce((sum, p) => sum + p.stats.uncertain, 0);
  const totalProducts = persons.reduce((sum, p) => sum + p.stats.activeTotal, 0);

  return (
    <div className="space-y-4">
      {/* ダッシュボードカード */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { label: '登録人物数', value: persons.length, color: 'text-slate-700', bg: 'bg-slate-50', border: 'border-slate-200' },
          { label: '取得商品総数', value: totalProducts, color: 'text-slate-700', bg: 'bg-slate-50', border: 'border-slate-200' },
          { label: 'related（採用）', value: totalRelated, color: 'text-green-700', bg: 'bg-green-50', border: 'border-green-200' },
          {
            label: 'AI判定待ち',
            value: totalUncertain,
            color: totalUncertain > 0 ? 'text-amber-700' : 'text-gray-400',
            bg: totalUncertain > 0 ? 'bg-amber-50' : 'bg-gray-50',
            border: totalUncertain > 0 ? 'border-amber-200' : 'border-gray-200',
          },
        ].map((card) => (
          <div key={card.label} className={`flex flex-col items-center p-2.5 rounded-lg border text-center ${card.bg} ${card.border}`}>
            <span className={`text-xl font-bold tabular-nums ${card.color}`}>{card.value}</span>
            <span className="text-[10px] text-gray-500 mt-0.5 leading-tight">{card.label}</span>
          </div>
        ))}
      </div>

      {/* 最近追加セクション */}
      {recentPersons.length > 0 && (
        <div className="border border-indigo-100 rounded-xl overflow-hidden">
          <button
            onClick={() => setRecentOpen((v) => !v)}
            className="w-full flex items-center justify-between px-4 py-2.5 bg-indigo-50 text-left"
          >
            <span className="text-xs font-semibold text-indigo-700">
              最近追加（{RECENT_DAYS}日以内）― {recentPersons.length}人
            </span>
            <span className="text-indigo-400 text-xs">{recentOpen ? '▲' : '▼'}</span>
          </button>
          {recentOpen && (
            <div className="px-4 py-3 bg-white flex flex-wrap gap-2">
              {recentPersons.map((p) => {
                const sk = p.dataFetchStatus ?? 'not_started';
                return (
                  <div
                    key={p.name}
                    className="flex items-center gap-1.5 border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs bg-gray-50"
                  >
                    <span className="font-medium text-slate-700">{p.name}</span>
                    {p.group && <span className="text-gray-400">{p.group}</span>}
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${FETCH_STATUS_COLOR[sk] ?? 'bg-gray-100 text-gray-500'}`}>
                      {FETCH_STATUS_LABEL[sk] ?? sk}
                    </span>
                    {p.importedAt && (
                      <span className="text-gray-400">
                        {new Date(p.importedAt).toLocaleDateString('ja-JP', { month: '2-digit', day: '2-digit' })}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 検索・フィルターバー */}
      <div className="space-y-2">
        {/* 行1: 検索・グループ・ジャンル・ソート */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* テキスト検索 */}
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="名前・グループ・別名・ジャンルで検索..."
              className="text-xs border border-gray-200 rounded-lg px-3 py-1.5 pl-7 w-56 focus:outline-none focus:ring-1 focus:ring-slate-300"
            />
            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-300 text-[10px]">🔍</span>
          </div>

          {/* グループフィルター */}
          <select
            value={groupFilter}
            onChange={(e) => changeGroup(e.target.value)}
            className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-slate-300"
          >
            <option value="">全グループ</option>
            {groups.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>

          {/* 期別フィルター（選択中グループに期別の登録がある場合だけ有効） */}
          <select
            value={generationFilter}
            onChange={(e) => setGenerationFilter(e.target.value)}
            disabled={genOptions.length === 0}
            title={
              !groupFilter
                ? 'グループを選択すると期別で絞り込めます'
                : genOptions.length === 0
                  ? 'このグループには期別の登録がありません'
                  : undefined
            }
            className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-slate-300 disabled:bg-gray-50 disabled:text-gray-300"
          >
            <option value={GENERATION_ALL}>{genOptions.length === 0 && groupFilter ? '期別なし' : '全期'}</option>
            {genOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}（{o.count}）</option>
            ))}
          </select>

          {/* ジャンルフィルター（ピル） */}
          {genres.length > 0 && (
            <div className="flex items-center gap-1 flex-wrap">
              {genres.map((g) => (
                <button
                  key={g}
                  onClick={() => setGenreFilter(genreFilter === g ? '' : g)}
                  className={`text-[11px] px-2 py-1 rounded-full transition-colors ${
                    genreFilter === g
                      ? 'bg-indigo-600 text-white'
                      : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          )}

          {/* ソート */}
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-slate-300 ml-auto"
          >
            {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
              <option key={key} value={key}>{SORT_LABELS[key]}</option>
            ))}
          </select>
        </div>

        {/* 行2: 所属状態フィルター（選択したグループに対する所属状態。未選択時は各人物の登録グループ） */}
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <span
            className="text-gray-400 shrink-0"
            title={groupFilter ? `${groupFilter} に対する所属状態` : 'グループ未選択時は各人物の登録グループに対する所属状態'}
          >
            所属状態{groupFilter ? '' : '（登録グループ）'}:
          </span>
          <div className="flex rounded-lg border border-gray-200 overflow-hidden">
            {(['all', 'active', 'former', 'other'] as MembershipFilter[])
              .filter((key) => key !== 'other' || memberCounts.other > 0 || membershipFilter === 'other')
              .map((key, i) => (
                <button
                  key={key}
                  onClick={() => setMembershipFilter(key)}
                  className={`px-2.5 py-1.5 text-[11px] ${i > 0 ? 'border-l border-gray-200' : ''} ${
                    membershipFilter === key
                      ? 'bg-slate-700 text-white font-medium'
                      : 'text-gray-500 hover:bg-gray-50'
                  }`}
                >
                  {MEMBERSHIP_FILTER_LABELS[key]}
                  {key !== 'all' && <span className="ml-1 tabular-nums opacity-70">{memberCounts[key]}</span>}
                </button>
              ))}
          </div>
        </div>

        {/* 行3: ステータスフィルター */}
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <span className="text-gray-400 shrink-0">確認状態:</span>
          <div className="flex rounded-lg border border-gray-200 overflow-hidden">
            {([
              { key: 'all' as StatusFilter, label: '全て' },
              { key: 'unchecked' as StatusFilter, label: STATUS_LABEL.unchecked },
              { key: 'needs_fix' as StatusFilter, label: STATUS_LABEL.needs_fix },
              { key: 'ok' as StatusFilter, label: STATUS_LABEL.ok },
            ]).map(({ key, label }, i) => (
              <button
                key={key}
                onClick={() => setStatusFilter(key)}
                className={`px-2.5 py-1.5 text-[11px] ${i > 0 ? 'border-l border-gray-200' : ''} ${
                  statusFilter === key
                    ? 'bg-slate-700 text-white font-medium'
                    : 'text-gray-500 hover:bg-gray-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {isFiltered && (
            <>
              <button
                onClick={clearAll}
                className="text-gray-400 hover:text-gray-600 px-2 py-0.5 rounded border border-gray-200 hover:border-gray-300"
              >
                クリア
              </button>
              <span className="text-gray-400 ml-auto shrink-0">
                {filtered.length} / {persons.length} 人
              </span>
            </>
          )}
        </div>
      </div>

      {/* 人物リスト */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-6">条件に一致する人物がいません</p>
        ) : (
          filtered.map((p) => <PersonProductCard key={p.name} p={p} allPersons={allPersonsForModal} />)
        )}
      </div>
    </div>
  );
}
