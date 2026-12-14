import 'server-only';
// 推しサーチ MAGAZINE：管理 API の共通処理（エラーの HTTP 応答への変換・ID の読み取り）。
// 認証・CSRF（Origin 確認）は src/proxy.ts が /api/admin/* に対して行う。
import { NextResponse } from 'next/server';
import { MagazineDbGuardError } from '@/lib/magazine/db-guard';
import { MagazineConflictError, MagazineInputError } from '@/lib/magazine/admin-store';
import { MediaInputError } from './media';

export function magazineErrorResponse(err: unknown, label: string): NextResponse {
  if (err instanceof MagazineConflictError) return NextResponse.json({ error: err.message }, { status: 409 });
  if (err instanceof MagazineInputError || err instanceof MediaInputError) return NextResponse.json({ error: err.message }, { status: 400 });
  if (err instanceof MagazineDbGuardError) {
    console.error(`[magazine] ${label}: DB guard: ${err.message}`);
    return NextResponse.json({ error: `接続先のDBには書き込めません: ${err.message}` }, { status: 503 });
  }
  // 詳細（SQL・接続情報など）は画面に出さずにログにだけ残す
  console.error(`[magazine] ${label}:`, err instanceof Error ? err.message : String(err));
  return NextResponse.json({ error: '処理に失敗しました。時間をおいて再度お試しください' }, { status: 500 });
}

export function parseId(raw: string): number | null {
  if (!/^\d{1,9}$/.test(raw)) return null;
  const n = Number(raw);
  return n > 0 ? n : null;
}

export async function readJson(req: Request): Promise<unknown> {
  return req.json().catch(() => null);
}
