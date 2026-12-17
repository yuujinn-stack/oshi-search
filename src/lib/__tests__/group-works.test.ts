import { describe, expect, it } from 'vitest';
import { canonicalWorkKey, dedupeWorksByCanonicalId } from '../group-works';
import type { WorkRecord } from '@/types/work';

const w = (id: string, personName: string, canonicalWorkId?: string): WorkRecord =>
  ({ id, personName, canonicalWorkId, title: id, normalizedTitle: id, type: 'tv', source: 'csv' } as unknown as WorkRecord);

describe('canonicalWorkKey', () => {
  it('統合元は統合先の作品ID、それ以外は自分の作品ID（空白だけの統合先は無視）', () => {
    expect(canonicalWorkKey(w('csv-a', 'A', 'tmdb-1'))).toBe('tmdb-1');
    expect(canonicalWorkKey(w('tmdb-1', 'B'))).toBe('tmdb-1');
    expect(canonicalWorkKey(w('csv-b', 'C', '  '))).toBe('csv-b');
  });
});

describe('dedupeWorksByCanonicalId（グループページの出演作品）', () => {
  it('同じ作品が統合元・統合先の別IDで複数のメンバーに登録されていても1件。統合先の行を残す', () => {
    const out = dedupeWorksByCanonicalId([
      w('csv-otameshi', '五百城茉央', 'tmdb-tv-120718'),
      w('csv-otameshi', '奥田いろは', 'tmdb-tv-120718'),
      w('tmdb-tv-120718', '渡辺みり愛'),
      w('csv-x', '奥田いろは'),
    ]);
    expect(out.map((r) => r.id)).toEqual(['tmdb-tv-120718', 'csv-x']);
    expect(out.find((r) => r.id === 'tmdb-tv-120718')?.personName).toBe('渡辺みり愛');
  });
  it('統合先の行がメンバーに無いときは最初の統合元の行を残す・統合の無い作品は従来どおり作品IDで1件', () => {
    const out = dedupeWorksByCanonicalId([
      w('csv-a1', 'A', 'tmdb-9'),
      w('csv-a2', 'B', 'tmdb-9'),
      w('csv-b', 'A'),
      w('csv-b', 'B'),
    ]);
    expect(out.map((r) => r.id)).toEqual(['csv-a1', 'csv-b']);
  });
  it('重複が無ければ件数・順番は変わらない', () => {
    const list = [w('1', 'A'), w('2', 'A'), w('3', 'B')];
    expect(dedupeWorksByCanonicalId(list)).toEqual(list);
  });
});
