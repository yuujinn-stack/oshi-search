import { NextRequest, NextResponse } from 'next/server';
import { listRevisions } from '@/lib/magazine/admin-store';
import { magazineErrorResponse, parseId } from '@/server/magazine/api';

// 推しサーチ MAGAZINE：記事の保存履歴の一覧。認証は src/proxy.ts。
export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return NextResponse.json({ error: '記事IDが不正です' }, { status: 400 });
  try {
    return NextResponse.json({ items: await listRevisions(id) });
  } catch (err) {
    return magazineErrorResponse(err, 'list revisions');
  }
}
