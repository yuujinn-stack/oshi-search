import { NextRequest, NextResponse } from 'next/server';
import { createArticle, listArticlesAdmin } from '@/lib/magazine/admin-store';
import { magazineErrorResponse, readJson } from '@/server/magazine/api';
import { ARTICLE_STATUSES } from '@/lib/magazine/article-input';

// 推しサーチ MAGAZINE：記事の一覧・新規作成（下書き）。認証・CSRF は src/proxy.ts。
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const status = sp.get('status');
    const categoryId = Number(sp.get('categoryId'));
    const q = (sp.get('q') ?? '').trim().slice(0, 100);
    const items = await listArticlesAdmin({
      status: status && (ARTICLE_STATUSES as readonly string[]).includes(status) ? status : undefined,
      categoryId: Number.isInteger(categoryId) && categoryId > 0 ? categoryId : undefined,
      q: q || undefined,
    });
    return NextResponse.json({ items });
  } catch (err) {
    return magazineErrorResponse(err, 'list articles');
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await readJson(req)) as { title?: unknown; categoryId?: unknown; source?: unknown } | null;
    const title = typeof body?.title === 'string' ? body.title : undefined;
    const categoryId = typeof body?.categoryId === 'number' && Number.isInteger(body.categoryId) ? body.categoryId : null;
    const source = body?.source === 'markdown' ? 'markdown' : 'manual';
    const row = await createArticle({ title, categoryId, source });
    return NextResponse.json({ id: row.id }, { status: 201 });
  } catch (err) {
    return magazineErrorResponse(err, 'create article');
  }
}
