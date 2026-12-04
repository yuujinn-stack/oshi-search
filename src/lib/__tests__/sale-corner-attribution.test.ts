import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentSaleAttribution, parseSaleAttribution, rememberSaleCornerClick } from '@/lib/sale-corner/attribution';

describe('特設コーナー経由の目印（sale_id）', () => {
  it('検証: 期限内の正しい id だけ', () => {
    const v = (o: unknown) => JSON.stringify(o);
    expect(parseSaleAttribution(v({ id: 'rakuten-supersale-2026-12', until: 2000 }), 1000)).toBe('rakuten-supersale-2026-12');
    expect(parseSaleAttribution(v({ id: 'rakuten-supersale-2026-12', until: 1000 }), 1000)).toBeNull();
    expect(parseSaleAttribution(v({ id: 'Bad ID<', until: 2000 }), 1000)).toBeNull();
    expect(parseSaleAttribution(v({ id: 'x', until: '2000' }), 1000)).toBeNull();
    expect(parseSaleAttribution('{', 1000)).toBeNull();
    expect(parseSaleAttribution(null, 1000)).toBeNull();
  });

  describe('sessionStorage', () => {
    const store = new Map<string, string>();
    beforeEach(() => {
      store.clear();
      vi.stubGlobal('window', {
        sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } },
      });
    });
    afterEach(() => vi.unstubAllGlobals());

    it('コーナーのクリックで保存し、セール終了までは付ける', () => {
      expect(currentSaleAttribution(1000)).toBeUndefined();
      rememberSaleCornerClick('rakuten-supersale-2026-12', 5000);
      expect(currentSaleAttribution(4999)).toBe('rakuten-supersale-2026-12');
      expect(currentSaleAttribution(5000)).toBeUndefined();
    });

    it('保存できない環境でも例外を出さない', () => {
      vi.stubGlobal('window', { sessionStorage: { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } } });
      expect(() => rememberSaleCornerClick('a', 5000)).not.toThrow();
      expect(currentSaleAttribution(1000)).toBeUndefined();
    });
  });
});
