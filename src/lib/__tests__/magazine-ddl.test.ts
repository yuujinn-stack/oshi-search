import { describe, expect, test } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { MAGAZINE_DDL, MAGAZINE_TABLE_NAMES } from '@/lib/magazine/ddl';

describe('magazine DDL', () => {
  test('drizzle/0026_magazine.sql と同じ文を持つ', () => {
    const file = readFileSync(path.resolve(__dirname, '../../../drizzle/0026_magazine.sql'), 'utf8');
    for (const stmt of MAGAZINE_DDL) expect(file).toContain(`${stmt};`);
  });

  test('既存テーブルを変更・削除する文を含まない（追加だけ）', () => {
    for (const stmt of MAGAZINE_DDL) {
      expect(stmt).toMatch(/^(CREATE (UNIQUE )?(TABLE|INDEX) IF NOT EXISTS|INSERT INTO magazine_authors [\s\S]* ON CONFLICT \(slug\) DO NOTHING$)/);
      expect(stmt).not.toMatch(/\b(DROP|ALTER|TRUNCATE|DELETE|UPDATE)\b/i);
    }
  });

  test('作成するテーブルはすべて magazine_ で始まる', () => {
    const created = MAGAZINE_DDL.map((s) => s.match(/CREATE TABLE IF NOT EXISTS (\w+)/)?.[1]).filter(Boolean);
    expect(created).toEqual([...MAGAZINE_TABLE_NAMES]);
    for (const n of created) expect(n).toMatch(/^magazine_/);
  });
});
