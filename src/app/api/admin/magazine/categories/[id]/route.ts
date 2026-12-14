import { NextRequest, NextResponse } from 'next/server';
import { deleteCategory, updateCategory } from '@/lib/magazine/admin-store';
import { parseCategoryInput } from '@/lib/magazine/article-input';
import { magazineErrorResponse, parseId, readJson } from '@/server/magazine/api';

// 推しサーチ MAGAZINE：カテゴリーの更新・削除（記事が無いときだけ）。認証・CSRF は src/proxy.ts。
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const id = parseId((await params).id);
  if (!id) return NextResponse.json({ error: 'IDが不正です' }, { status: 400 });
  try {
    const parsed = parseCategoryInput(await readJson(req));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    return NextResponse.json({ category: await updateCategory(id, parsed.value) });
  } catch (err) {
    return magazineErrorResponse(err, 'update category');
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const id = parseId((await params).id);
  if (!id) return NextResponse.json({ error: 'IDが不正です' }, { status: 400 });
  try {
    await deleteCategory(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return magazineErrorResponse(err, 'delete category');
  }
}
