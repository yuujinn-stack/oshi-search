import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { checkMagazineDbTarget } from '@/lib/magazine/db-guard';

// 推しサーチ MAGAZINE：実行時の DB 接続先の確認（管理者専用・認証と CSRF は src/proxy.ts）。
// Preview（feat/magazine）が開発用DBに繋がっていることを確かめるために使う。
// 返すのはエンドポイントID・実行環境・ブランチ・マガジンのテーブルの有無だけ（接続文字列・ユーザー名・パスワードは返さない）。
export const dynamic = 'force-dynamic';

export async function GET() {
  const info = checkMagazineDbTarget(process.env.DATABASE_URL, process.env.VERCEL_ENV);
  let magazineTables: boolean | null = null;
  let articleCount: number | null = null;
  try {
    const r = await db.execute(sql`SELECT to_regclass('public.magazine_articles') IS NOT NULL AS ok`);
    magazineTables = Boolean((r.rows[0] as { ok?: boolean } | undefined)?.ok);
    if (magazineTables) {
      const c = await db.execute(sql`SELECT COUNT(*)::int AS n FROM magazine_articles`);
      articleCount = Number((c.rows[0] as { n?: number } | undefined)?.n ?? 0);
    }
  } catch {
    // 接続できない場合も、接続先の識別情報は返す
  }
  return NextResponse.json({
    vercelEnv: process.env.VERCEL_ENV ?? null,
    gitBranch: process.env.VERCEL_GIT_COMMIT_REF ?? null,
    endpointId: info.endpointId,
    isProductionEndpoint: info.isProductionEndpoint,
    magazinePublic: process.env.MAGAZINE_PUBLIC_ENABLED === 'true',
    magazineTables,
    articleCount,
  });
}
