import { NextRequest, NextResponse } from 'next/server';
import { getMediaUsage, insertMedia, listMedia } from '@/lib/magazine/admin-store';
import { assertMagazineDbWritable } from '@/lib/magazine/db-guard';
import { MEDIA_MAX_BYTES, MediaInputError, processMagazineImage, uploadMagazineImage } from '@/server/magazine/media';
import { magazineErrorResponse } from '@/server/magazine/api';

// 推しサーチ MAGAZINE：記事画像の一覧・アップロード。認証・CSRF は src/proxy.ts。
// アップロードは multipart/form-data（file・alt・caption）。形式・容量・大きさの検証は src/server/magazine/media.ts。
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const limit = Number(req.nextUrl.searchParams.get('limit') ?? 60);
    const items = await listMedia(Number.isFinite(limit) ? limit : 60);
    if (req.nextUrl.searchParams.get('usage') !== '1') return NextResponse.json({ items });
    // 画像の管理画面用：どの記事・保存履歴で使われているか
    const usage = await getMediaUsage(items);
    return NextResponse.json({ items: items.map((m) => ({ ...m, usage: usage.get(m.id) })) });
  } catch (err) {
    return magazineErrorResponse(err, 'list media');
  }
}

export async function POST(req: NextRequest) {
  try {
    // DB に書けない接続先なら、Blob に保存する前に止める（使われない画像を作らない）
    assertMagazineDbWritable();
    const declared = Number(req.headers.get('content-length') ?? 0);
    if (declared > MEDIA_MAX_BYTES + 64 * 1024) throw new MediaInputError(`画像は ${MEDIA_MAX_BYTES / 1024 / 1024}MB までです`);
    const form = await req.formData().catch(() => null);
    const file = form?.get('file');
    if (!(file instanceof File)) throw new MediaInputError('ファイルを選んでください');
    if (file.size > MEDIA_MAX_BYTES) throw new MediaInputError(`画像は ${MEDIA_MAX_BYTES / 1024 / 1024}MB までです`);
    const alt = String(form?.get('alt') ?? '').trim().slice(0, 200);
    const caption = String(form?.get('caption') ?? '').trim().slice(0, 300) || null;

    const processed = await processMagazineImage(Buffer.from(await file.arrayBuffer()));
    const uploaded = await uploadMagazineImage(processed);
    const row = await insertMedia({
      pathname: uploaded.pathname,
      url: uploaded.url,
      variants: uploaded.variants,
      width: uploaded.width,
      height: uploaded.height,
      bytes: uploaded.bytes,
      mime: 'image/webp',
      alt,
      caption,
      originalFilename: file.name.slice(0, 200),
    });
    return NextResponse.json({ media: row }, { status: 201 });
  } catch (err) {
    return magazineErrorResponse(err, 'upload media');
  }
}
