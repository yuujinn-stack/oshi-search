// 推しサーチ MAGAZINE：開発中の確認データの削除（開発用DB と Blob の magazine-dev/ だけ）。
//   npx dotenv -e .env.local -- npx tsx scripts/magazine/cleanup-dev.ts          … 件数の確認だけ
//   npx dotenv -e .env.local -- npx tsx scripts/magazine/cleanup-dev.ts --apply  … 削除する
// - db-guard で開発用DBであることを確認する（本番エンドポイントなら何もしない）
// - Blob は magazine-dev/ 配下だけを消す（本番用の magazine/ や他機能のファイルには触れない）
// - DB は記事・画像・履歴・転送の行を消す（カテゴリー・著者は残す）
import { neon } from '@neondatabase/serverless';
import { list, del } from '@vercel/blob';
import { assertMagazineDbWritable, assertMagazineDevDb } from '../../src/lib/magazine/db-guard';

const PREFIX = 'magazine-dev/';

async function main() {
  assertMagazineDevDb(); // 登録済みの開発用DBだけ（本番・ほかの DB には実行しない）
  const info = assertMagazineDbWritable();
  if (info.isProductionEndpoint) throw new Error('本番DBでは実行しません');
  const apply = process.argv.includes('--apply');
  const urls: string[] = [];
  let cursor: string | undefined;
  do {
    const r = await list({ prefix: PREFIX, cursor, limit: 1000 });
    for (const b of r.blobs) {
      if (!b.pathname.startsWith(PREFIX)) throw new Error(`想定外のパス: ${b.pathname}`);
      urls.push(b.url);
    }
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  const sql = neon(process.env.DATABASE_URL!);
  const counts: Record<string, number> = {};
  for (const t of ['magazine_articles', 'magazine_media', 'magazine_article_revisions', 'magazine_slug_redirects']) {
    const [r] = await sql.query(`SELECT COUNT(*)::int AS n FROM ${t}`);
    counts[t] = r.n;
  }
  console.log(`[magazine:cleanup-dev] 接続先: ${info.host} / Blob(${PREFIX}): ${urls.length} 件 / DB: ${JSON.stringify(counts)}`);
  if (!apply) return console.log('[magazine:cleanup-dev] 確認のみ（--apply で削除）');
  if (urls.length) await del(urls);
  await sql.transaction([
    sql`DELETE FROM magazine_article_revisions`,
    sql`DELETE FROM magazine_slug_redirects`,
    sql`DELETE FROM magazine_articles`,
    sql`DELETE FROM magazine_media`,
  ]);
  console.log('[magazine:cleanup-dev] 削除しました');
}

main().catch((err) => {
  console.error(`[magazine:cleanup-dev] 停止: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
