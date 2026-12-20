// 価格・販売状況の4項目（price・priceFetchedAt・stockStatus・stockCheckedAt）だけのバックアップと復旧（Task 239）。
//
//   保存（読み取りのみ・全人物）:
//     npx dotenv -e .env.local -- npx tsx scripts/price-refresh/price-fields-backup.ts export ~/oshi-search-backups/<日付>/price-fields.json.gz
//     → 商品ごとに [商品ID, 楽天の同一性キー, price, priceFetchedAt, stockStatus, stockCheckedAt] を保存（商品名・URL は保存しない。Git に入れない）
//   復旧の確認（読み取りのみ・既定）:
//     npx dotenv -e .env.local -- npx tsx scripts/price-refresh/price-fields-backup.ts restore <file> [--since <ISO日時>]
//     → 保存時と4項目が違う商品の数を、人物×カテゴリごとに表示するだけ。--since を付けると、その日時以降に確認された商品だけ
//       （例：商品単位モードを有効にした日時）
//   復旧（書き込み。緊急時のみ・ユーザーの判断で）:
//     PRICE_REFRESH_RESTORE_CONFIRM=yes ... price-fields-backup.ts restore <file> --since <ISO日時> --apply
//     → 違いのある商品の4項目だけを保存時の値に戻す（商品の追加・削除・並び・商品名・URL・アフィリエイトURL・判定は変えない。
//       同じ商品IDで同一性キーも一致する商品だけ。保存直前に最新の行を読み直す＝他の更新を上書きしない）
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import type { RakutenItem } from '@/types/rakuten';
import type { ProductCategory } from '@/types/person';

type Entry = [id: string, key: string, price: unknown, priceFetchedAt: unknown, stockStatus: unknown, stockCheckedAt: unknown];
interface Backup { takenAt: string; rows: Record<string, Entry[]> }
const FIELDS = ['price', 'priceFetchedAt', 'stockStatus', 'stockCheckedAt'] as const;
const rowKey = (person: string, category: string) => JSON.stringify([person, category]);

async function exportBackup(file: string) {
  const { neonSql } = await import('@/db/client');
  const { productIdentityKey } = await import('@/lib/product-store');
  // 1回の応答の上限（64MB）を超えないよう、人物ごとに必要な項目だけを読む
  const persons = ((await neonSql`SELECT DISTINCT person_name FROM products ORDER BY person_name`) as { person_name: string }[]).map((r) => r.person_name);
  const out: Backup = { takenAt: new Date().toISOString(), rows: {} };
  let items = 0, rowCount = 0;
  for (const person of persons) {
    const rows = (await neonSql`
      SELECT p.category, coalesce(jsonb_agg(jsonb_build_object('id', t.e->'id', 'itemUrl', t.e->'itemUrl', 'affiliateUrl', t.e->'affiliateUrl', 'itemCode', t.e->'itemCode',
        'price', t.e->'price', 'priceFetchedAt', t.e->'priceFetchedAt', 'stockStatus', t.e->'stockStatus', 'stockCheckedAt', t.e->'stockCheckedAt') ORDER BY t.i)
        FILTER (WHERE t.e IS NOT NULL), '[]'::jsonb) AS items
      FROM products p LEFT JOIN LATERAL jsonb_array_elements(p.items) WITH ORDINALITY AS t(e, i) ON true
      WHERE p.person_name = ${person} GROUP BY p.category`) as { category: string; items: RakutenItem[] }[];
    for (const r of rows) {
      out.rows[rowKey(person, r.category)] = r.items.map((it) => [it.id, productIdentityKey(it), it.price, it.priceFetchedAt ?? null, it.stockStatus ?? null, it.stockCheckedAt ?? null]);
      items += r.items.length;
      rowCount++;
    }
  }
  const rows = { length: rowCount };
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, zlib.gzipSync(JSON.stringify(out)), { mode: 0o600 });
  console.log(JSON.stringify({ saved: file, rows: rows.length, items, takenAt: out.takenAt }));
}

async function restore(file: string, sinceIso: string | null, apply: boolean) {
  const backup = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8')) as Backup;
  const since = sinceIso ? Date.parse(sinceIso) : null;
  if (sinceIso && !Number.isFinite(since)) throw new Error(`--since の日時が読めません: ${sinceIso}`);
  if (apply && process.env.PRICE_REFRESH_RESTORE_CONFIRM !== 'yes') throw new Error('書き込むには PRICE_REFRESH_RESTORE_CONFIRM=yes が必要です');
  if (apply && since === null) throw new Error('書き込むときは --since（商品単位モードを有効にした日時など）を指定してください');
  const { getStoredCategoryRow, productIdentityKey } = await import('@/lib/product-store');
  const { updateProductItemsOnly } = await import('@/db/write');
  const { retryOnProductWriteConflict } = await import('@/lib/product-write-guard');
  let rowsChanged = 0, itemsChanged = 0;
  for (const [k, entries] of Object.entries(backup.rows)) {
    const [person, category] = JSON.parse(k) as [string, ProductCategory];
    const saved = new Map(entries.map((e) => [e[0], e]));
    const plan = (items: RakutenItem[]) => {
      let n = 0;
      const next = items.map((it) => {
        const e = saved.get(it.id);
        if (!e || e[1] !== productIdentityKey(it)) return it;
        const checked = Math.max(Number(it.priceFetchedAt) || 0, Number(it.stockCheckedAt) || 0);
        if (since !== null && checked < since) return it;
        const want = { price: e[2], priceFetchedAt: e[3], stockStatus: e[4], stockCheckedAt: e[5] } as Record<string, unknown>;
        if (FIELDS.every((f) => JSON.stringify((it as unknown as Record<string, unknown>)[f] ?? null) === JSON.stringify(want[f] ?? null))) return it;
        n++;
        const copy = { ...it } as Record<string, unknown>;
        for (const f of FIELDS) { if (want[f] === null || want[f] === undefined) delete copy[f]; else copy[f] = want[f]; }
        return copy as unknown as RakutenItem;
      });
      return { next, n };
    };
    const row = await getStoredCategoryRow(person, category);
    if (!row) continue;
    const { n } = plan(row.items);
    if (n === 0) continue;
    rowsChanged++; itemsChanged += n;
    console.log(JSON.stringify({ person, category, items: n }));
    if (apply) {
      await retryOnProductWriteConflict(async () => {
        const latest = await getStoredCategoryRow(person, category);
        if (!latest) return;
        const p = plan(latest.items);
        if (p.n > 0) await updateProductItemsOnly(person, category, p.next, latest.fetchedAt, { expectedItems: latest.items });
      });
    }
  }
  console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', backupTakenAt: backup.takenAt, since: sinceIso, rowsChanged, itemsChanged }));
}

const [cmd, file, ...rest] = process.argv.slice(2);
const sinceIdx = rest.indexOf('--since');
const run = cmd === 'export' && file ? exportBackup(file)
  : cmd === 'restore' && file ? restore(file, sinceIdx >= 0 ? rest[sinceIdx + 1] ?? null : null, rest.includes('--apply'))
  : Promise.reject(new Error('使い方: export <file> | restore <file> [--since <ISO>] [--apply]'));
run.then(() => process.exit(0), (e) => { console.error(String(e instanceof Error ? e.message : e)); process.exit(1); });
