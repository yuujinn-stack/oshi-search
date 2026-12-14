// 推しサーチ MAGAZINE：開発用DBの接続先確認（読み取りのみ）。
//   npx dotenv -e .env.local -- npx tsx scripts/magazine/check-db.ts
// 1. 接続先が本番エンドポイントでないことをガードで確認する（本番なら接続せずに終了）
// 2. 接続して、DB名・サーバー時刻・既存テーブル数・マガジンのテーブルの有無を表示する（書き込みはしない）
import { neon } from '@neondatabase/serverless';
import { assertMagazineDbWritable } from '../../src/lib/magazine/db-guard';

async function main() {
  const info = assertMagazineDbWritable();
  console.log(`[magazine:check-db] 接続先ホスト: ${info.host}（${info.reason}）`);
  const sql = neon(process.env.DATABASE_URL!);
  const [meta] = await sql`SELECT current_database() AS db, now() AS now`;
  const tables = await sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`;
  const names = tables.map((t) => String(t.table_name));
  console.log(`[magazine:check-db] DB: ${meta.db} / 時刻: ${meta.now}`);
  console.log(`[magazine:check-db] public のテーブル数: ${names.length}`);
  console.log(`[magazine:check-db] マガジンのテーブル: ${names.filter((n) => n.startsWith('magazine_')).join(', ') || '（まだ無い）'}`);
}

main().catch((err) => {
  console.error(`[magazine:check-db] 停止: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
