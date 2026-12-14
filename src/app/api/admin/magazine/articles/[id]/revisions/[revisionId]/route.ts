import { NextRequest, NextResponse } from 'next/server';
import { getRevision } from '@/lib/magazine/admin-store';
import { magazineErrorResponse, parseId } from '@/server/magazine/api';

// 推しサーチ MAGAZINE：保存履歴の1件（エディターに読み込んで確認し、保存すると復元になる）。認証は src/proxy.ts。
export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string; revisionId: string }> }) {
  const p = await params;
  const id = parseId(p.id);
  const revisionId = parseId(p.revisionId);
  if (!id || !revisionId) return NextResponse.json({ error: 'IDが不正です' }, { status: 400 });
  try {
    const r = await getRevision(id, revisionId);
    if (!r) return NextResponse.json({ error: '履歴が見つかりません' }, { status: 404 });
    return NextResponse.json({ revision: r });
  } catch (err) {
    return magazineErrorResponse(err, 'get revision');
  }
}
