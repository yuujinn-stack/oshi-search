import { NextRequest, NextResponse } from 'next/server';
import { markMediaDeleted, updateMediaText } from '@/lib/magazine/admin-store';
import { deleteMagazineMediaBlobs } from '@/server/magazine/media';
import { ogPathname } from '@/server/magazine/og-image';
import { magazineErrorResponse, parseId, readJson } from '@/server/magazine/api';

// 推しサーチ MAGAZINE：画像の代替テキスト・キャプションの更新と削除。認証・CSRF は src/proxy.ts。
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const id = parseId((await params).id);
  if (!id) return NextResponse.json({ error: 'IDが不正です' }, { status: 400 });
  try {
    const body = (await readJson(req)) as { alt?: unknown; caption?: unknown } | null;
    const alt = typeof body?.alt === 'string' ? body.alt.trim() : '';
    const caption = typeof body?.caption === 'string' && body.caption.trim() ? body.caption.trim() : null;
    return NextResponse.json({ media: await updateMediaText(id, alt, caption) });
  } catch (err) {
    return magazineErrorResponse(err, 'update media');
  }
}

/**
 * 画像の削除。記事（削除済みの記事を含む）・保存履歴のどこからも使われていないときだけ削除済みにし、
 * この環境の保存先（本番 magazine/・それ以外 magazine-dev/）にある Blob のファイルだけを消す。
 */
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const id = parseId((await params).id);
  if (!id) return NextResponse.json({ error: 'IDが不正です' }, { status: 400 });
  try {
    const row = await markMediaDeleted(id);
    let blobs = 0;
    let blobError: string | null = null;
    try {
      blobs = await deleteMagazineMediaBlobs(row, (mid) => ogPathname(mid));
    } catch (err) {
      console.error(`[magazine] 画像 ${id} の Blob の削除に失敗:`, err instanceof Error ? err.message : String(err));
      blobError = '一覧からは削除しましたが、保存先のファイルの削除に失敗しました（ログを確認してください）';
    }
    return NextResponse.json({ ok: true, deletedFiles: blobs, warning: blobError });
  } catch (err) {
    return magazineErrorResponse(err, 'delete media');
  }
}
