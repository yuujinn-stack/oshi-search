import { NextRequest, NextResponse } from 'next/server';
import { createCategory, listCategoriesAdmin } from '@/lib/magazine/admin-store';
import { parseCategoryInput } from '@/lib/magazine/article-input';
import { magazineErrorResponse, readJson } from '@/server/magazine/api';

// 推しサーチ MAGAZINE：カテゴリーの一覧・追加。認証・CSRF は src/proxy.ts。
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json({ items: await listCategoriesAdmin() });
  } catch (err) {
    return magazineErrorResponse(err, 'list categories');
  }
}

export async function POST(req: NextRequest) {
  try {
    const parsed = parseCategoryInput(await readJson(req));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    return NextResponse.json({ category: await createCategory(parsed.value) }, { status: 201 });
  } catch (err) {
    return magazineErrorResponse(err, 'create category');
  }
}
