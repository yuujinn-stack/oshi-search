import { NextRequest, NextResponse } from 'next/server';
import { deleteArticle, getArticleAdmin, getPublishCheck, updateArticle } from '@/lib/magazine/admin-store';
import { parseArticleUpdate } from '@/lib/magazine/article-input';
import { magazineErrorResponse, parseId, readJson } from '@/server/magazine/api';
import { resolveOgImageForPatch } from '@/server/magazine/og-image';

// 推しサーチ MAGAZINE：記事の取得・保存（楽観ロック）・削除（論理削除）。認証・CSRF は src/proxy.ts。
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const id = parseId((await params).id);
  if (!id) return NextResponse.json({ error: '記事IDが不正です' }, { status: 400 });
  try {
    const row = await getArticleAdmin(id);
    if (!row) return NextResponse.json({ error: '記事が見つかりません' }, { status: 404 });
    return NextResponse.json({ article: row, publishCheck: await getPublishCheck(row) });
  } catch (err) {
    return magazineErrorResponse(err, 'get article');
  }
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const id = parseId((await params).id);
  if (!id) return NextResponse.json({ error: '記事IDが不正です' }, { status: 400 });
  try {
    const parsed = parseArticleUpdate(await readJson(req));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const warnings: string[] = [];
    const row = await updateArticle(id, parsed.value.lockVersion, parsed.value.patch, {
      bumpContentUpdatedAt: parsed.value.bumpContentUpdatedAt,
      autosave: parsed.value.autosave,
      resolveOgImage: (current, patch) => resolveOgImageForPatch(current, patch, warnings, { autosave: parsed.value.autosave }),
    });
    return NextResponse.json({ article: row, publishCheck: await getPublishCheck(row), warnings });
  } catch (err) {
    return magazineErrorResponse(err, 'update article');
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const id = parseId((await params).id);
  if (!id) return NextResponse.json({ error: '記事IDが不正です' }, { status: 400 });
  try {
    const body = (await readJson(req)) as { lockVersion?: unknown } | null;
    if (typeof body?.lockVersion !== 'number') return NextResponse.json({ error: 'lockVersion がありません' }, { status: 400 });
    await deleteArticle(id, body.lockVersion);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return magazineErrorResponse(err, 'delete article');
  }
}
