import { NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { MAGAZINE_DDL, MAGAZINE_TABLE_NAMES } from '@/lib/magazine/ddl';
import { assertMagazineDbWritable, checkMagazineDbTarget, MagazineDbGuardError } from '@/lib/magazine/db-guard';

// 推しサーチ MAGAZINE 専用テーブルの作成（マガジンのテーブルだけ。既存の /admin/db-init の他の処理は実行しない）。
// 認証・CSRF は src/proxy.ts（/api/admin/*）。
// - GET … 接続先（エンドポイントIDだけ）・各テーブルの有無と行数・実行予定の SQL（変更なし）
// - POST … src/lib/magazine/ddl.ts の MAGAZINE_DDL を順に実行（CREATE ... IF NOT EXISTS と著者の初期行の INSERT ... ON CONFLICT DO NOTHING のみ。
//          DROP・DELETE・UPDATE・ALTER は含まない。何度実行しても同じ結果）
// 本番DB へは本番デプロイからだけ実行できる（db-guard）。Preview・ローカルは登録済みの開発用DBだけ。
export const dynamic = 'force-dynamic';

async function tableStatus() {
  const r = await db.execute(sql`SELECT tablename::text AS t FROM pg_tables WHERE schemaname = 'public' AND tablename LIKE 'magazine\\_%'`);
  const existing = new Set((r.rows as { t: string }[]).map((x) => x.t));
  const out: { table: string; exists: boolean; rows: number | null }[] = [];
  for (const t of MAGAZINE_TABLE_NAMES) {
    if (!existing.has(t)) {
      out.push({ table: t, exists: false, rows: null });
      continue;
    }
    const c = await db.execute(sql.raw(`SELECT COUNT(*)::int AS n FROM ${t}`));
    out.push({ table: t, exists: true, rows: Number((c.rows[0] as { n: number }).n) });
  }
  return out;
}

function target() {
  const info = checkMagazineDbTarget(process.env.DATABASE_URL, process.env.VERCEL_ENV);
  return { vercelEnv: process.env.VERCEL_ENV ?? null, endpointId: info.endpointId, isProductionEndpoint: info.isProductionEndpoint, writable: info.ok };
}

export async function GET() {
  try {
    return NextResponse.json({ target: target(), tables: await tableStatus(), statements: MAGAZINE_DDL });
  } catch (err) {
    console.error('[magazine] db-setup GET:', err instanceof Error ? err.message : String(err));
    return NextResponse.json({ target: target(), error: 'テーブルの状態を読み取れませんでした' }, { status: 500 });
  }
}

export async function POST() {
  try {
    assertMagazineDbWritable();
  } catch (err) {
    if (err instanceof MagazineDbGuardError) return NextResponse.json({ error: err.message, target: target() }, { status: 503 });
    throw err;
  }
  const results: { statement: string; ok: boolean; error?: string }[] = [];
  for (const stmt of MAGAZINE_DDL) {
    try {
      await db.execute(sql.raw(stmt));
      results.push({ statement: stmt.split('\n')[0].slice(0, 120), ok: true });
    } catch (e) {
      // 詳細はログにだけ残す（接続情報などを画面に出さない）
      console.error('[magazine] db-setup POST:', e instanceof Error ? e.message : String(e));
      results.push({ statement: stmt.split('\n')[0].slice(0, 120), ok: false, error: '実行に失敗しました（ログを確認してください）' });
      break; // 以降の文は実行しない（途中の状態を把握しやすくする）
    }
  }
  const ok = results.every((r) => r.ok);
  return NextResponse.json({ ok, target: target(), results, tables: await tableStatus().catch(() => null) }, { status: ok ? 200 : 500 });
}
