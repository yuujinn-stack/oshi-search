import type { Metadata } from 'next';
import { getAllPersonsMerged } from '@/lib/persons';
import { getAllMembershipRecords } from '@/lib/group-membership-store';
import { groupMembershipRecords, listGroupNames } from '@/lib/group-membership';
import { LogoutButton } from '@/components/admin/LogoutButton';
import XPostClient, { type NameSuggestion } from './XPostClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  robots: { index: false, follow: false, noarchive: true },
};

/**
 * X投稿作成（テンプレート方式・コピーして手動投稿）。
 * 人物・グループ名の読み取りだけを行い、DB・既存データは変更しない。Xへの自動投稿はしない。
 * 認証は src/proxy.ts（/admin/:path*）。Instagram投稿作成（/admin/instagram-post）とは独立。
 */
export default async function XPostPage() {
  // 候補の取得に失敗しても自由入力で作成できるようにする
  let suggestions: NameSuggestion[] = [];
  let loadError = '';
  try {
    const persons = await getAllPersonsMerged();
    const seen = new Set<string>();
    for (const p of persons) {
      if (!p.name || seen.has(p.name)) continue;
      seen.add(p.name);
      suggestions.push({ name: p.name, kind: 'person', sub: p.group || undefined });
    }
    try {
      const records = await getAllMembershipRecords();
      for (const g of listGroupNames(persons, groupMembershipRecords(records))) {
        if (seen.has(g)) continue;
        seen.add(g);
        suggestions.push({ name: g, kind: 'group' });
      }
    } catch (err) {
      console.warn('[x-post] groups unavailable:', String(err));
    }
  } catch (err) {
    suggestions = [];
    loadError = String(err);
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex items-start justify-between mb-4">
        <div>
          <a href="/admin/instagram" className="text-xs text-violet-600 hover:text-violet-700 font-semibold">← Instagram管理へ戻る</a>
          <h1 className="text-2xl font-black text-slate-800 mt-1">X投稿作成</h1>
          <p className="text-sm text-gray-500 mt-1">
            番組を見て人物・グループが気になった人を推しサーチへ誘導する投稿文を、テンプレートから作ります。Xへの投稿は、コピーしてXアプリ・Webで行ってください。
          </p>
        </div>
        <div className="flex items-center gap-3 mt-1 flex-wrap text-xs">
          <LogoutButton className="text-gray-400 hover:text-red-500" />
        </div>
      </div>

      {/* Instagram投稿作成 ⇄ X投稿作成 の切り替え（Instagram側の画面は変更しない） */}
      <nav className="flex gap-1 border-b border-gray-200 mb-6 text-sm" aria-label="投稿作成の切り替え">
        <a href="/admin/instagram-post" className="px-4 py-2 -mb-px border-b-2 border-transparent text-gray-500 hover:text-violet-600">
          📸 Instagram投稿作成
        </a>
        <span className="px-4 py-2 -mb-px border-b-2 border-violet-600 font-bold text-violet-700" aria-current="page">
          𝕏 X投稿作成
        </span>
      </nav>

      {loadError && (
        <p className="mb-4 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          人物・グループの候補を読み込めませんでした（自由入力で作成できます）：{loadError.slice(0, 200)}
        </p>
      )}

      <XPostClient suggestions={suggestions} />
    </div>
  );
}
