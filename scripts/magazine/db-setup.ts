// 推しサーチ MAGAZINE：開発用DB（Neon の開発用ブランチ）にマガジンのテーブルを作る。
//   npx dotenv -e .env.local -- npx tsx scripts/magazine/db-setup.ts            … テーブル作成のみ
//   npx dotenv -e .env.local -- npx tsx scripts/magazine/db-setup.ts --seed-dev … 開発確認用のカテゴリーも作る
// - 最初に db-guard で接続先を確認する（本番エンドポイントなら何もせずに終了）
// - 実行するのは src/lib/magazine/ddl.ts の CREATE ... IF NOT EXISTS / ON CONFLICT DO NOTHING だけ（何度実行しても同じ結果）
import { neon } from '@neondatabase/serverless';
import { assertMagazineDbWritable, assertMagazineDevDb } from '../../src/lib/magazine/db-guard';
import { MAGAZINE_DDL, MAGAZINE_TABLE_NAMES } from '../../src/lib/magazine/ddl';

const DEV_CATEGORIES = [
  { slug: 'support-ads', name: '応援広告', description: '推しの誕生日や記念日の応援広告（センイル広告）の事例・作り方・申し込みのコツ。', sortOrder: 10 },
  { slug: 'oshikatsu', name: '推し活', description: '推し活をもっと楽しむためのアイデアとサービスの選び方。', sortOrder: 20 },
];

async function main() {
  assertMagazineDevDb(); // 登録済みの開発用DBだけ（本番・ほかの DB には実行しない）
  const info = assertMagazineDbWritable();
  console.log(`[magazine:db-setup] 接続先: ${info.host}（${info.reason}）`);
  const sql = neon(process.env.DATABASE_URL!);
  for (const stmt of MAGAZINE_DDL) {
    await sql.query(stmt);
  }
  if (process.argv.includes('--seed-dev')) {
    for (const c of DEV_CATEGORIES) {
      await sql`INSERT INTO magazine_categories (slug, name, description, sort_order) VALUES (${c.slug}, ${c.name}, ${c.description}, ${c.sortOrder}) ON CONFLICT (slug) DO NOTHING`;
    }
  }
  for (const t of MAGAZINE_TABLE_NAMES) {
    const [r] = await sql.query(`SELECT COUNT(*)::int AS n FROM ${t}`);
    console.log(`[magazine:db-setup] ${t}: ${r.n} 行`);
  }
}

main().catch((err) => {
  console.error(`[magazine:db-setup] 停止: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
