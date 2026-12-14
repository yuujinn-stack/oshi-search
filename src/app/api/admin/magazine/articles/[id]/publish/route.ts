import { NextRequest, NextResponse } from 'next/server';
import { getPublishCheck, publishArticle, unpublishArticle } from '@/lib/magazine/admin-store';
import { magazineErrorResponse, parseId, readJson } from '@/server/magazine/api';

// 推しサーチ MAGAZINE：公開・非公開の切り替え。公開前チェックのエラーがあれば公開しない。認証・CSRF は src/proxy.ts。
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return NextResponse.json({ error: '記事IDが不正です' }, { status: 400 });
  try {
    const body = (await readJson(req)) as { action?: unknown; lockVersion?: unknown } | null;
    if (typeof body?.lockVersion !== 'number') return NextResponse.json({ error: 'lockVersion がありません' }, { status: 400 });
    if (body.action === 'publish') {
      const { row, check } = await publishArticle(id, body.lockVersion);
      return NextResponse.json({ article: row, publishCheck: check });
    }
    if (body.action === 'unpublish') {
      const row = await unpublishArticle(id, body.lockVersion);
      return NextResponse.json({ article: row, publishCheck: await getPublishCheck(row) });
    }
    return NextResponse.json({ error: 'action は publish か unpublish です' }, { status: 400 });
  } catch (err) {
    return magazineErrorResponse(err, 'publish article');
  }
}
