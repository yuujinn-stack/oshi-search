import type { WorkRecord } from '@/types/work';

/**
 * 作品の重複判定に使うキー（統合済みの正規作品ID）。
 * work_aliases に統合元として登録されている作品は統合先の作品ID、それ以外は自分の作品ID。
 * 作品ページへのリンク（getWorkPublicUrl）と同じ決め方。
 */
export function canonicalWorkKey(work: Pick<WorkRecord, 'id' | 'canonicalWorkId'>): string {
  return work.canonicalWorkId?.trim() || work.id;
}

/**
 * グループページ用: メンバー全員の出演作品を、統合済みの正規作品IDで重複を除いて1つにまとめる。
 * - 同じ作品が別の作品ID（統合元・統合先）で複数のメンバーに登録されていても1件にする（人物ページ・作品ページのリンクと同じ単位）
 * - 統合先（正規）の作品の行が含まれていればそれを残す（作品ページに表示される作品と同じデータ）。無ければ最初に出てきた行
 * - 並びは最初に出てきた順（呼び出し側で並べ替える）。データベースの作品・統合の登録は変更しない
 */
export function dedupeWorksByCanonicalId(works: Iterable<WorkRecord>): WorkRecord[] {
  const byKey = new Map<string, WorkRecord>();
  for (const w of works) {
    const key = canonicalWorkKey(w);
    const kept = byKey.get(key);
    if (!kept || (kept.id !== key && w.id === key)) byKey.set(key, w);
  }
  return [...byKey.values()];
}
