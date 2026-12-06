import { NextRequest, NextResponse } from 'next/server';
import { maskSecrets } from '@/lib/mask-secrets';
import { loadSaleStoryCandidates, loadSaleStoryImages, SaleStoryGoodsError } from '@/server/sale-story/goods';

export const dynamic = 'force-dynamic';

// 認証・CSRF（Origin）確認は src/proxy.ts（/api/admin/:path*）で行う。DB は読むだけ（楽天APIは呼ばない）。

/**
 * セール告知ストーリーズ（/admin/sale-story）の商品。
 * - GET ?type=group|person&name=... … 関連商品の候補（販売終了・予約・取り寄せ等を除く。画像は https のURL）
 * - GET ?type=group|person&name=...&mode=images&ids=ID1,ID2 … 選んだ商品（最大5件）の商品画像（data: URL）
 */
export async function GET(req: NextRequest) {
  const type = req.nextUrl.searchParams.get('type');
  const name = req.nextUrl.searchParams.get('name') ?? '';
  const mode = req.nextUrl.searchParams.get('mode');
  if (type !== 'person' && type !== 'group') return NextResponse.json({ error: 'グループまたは人物を選んでください。' }, { status: 400 });
  try {
    let result: unknown;
    if (mode === 'images') {
      const ids = (req.nextUrl.searchParams.get('ids') ?? '').split(',').map((s) => s.trim()).filter((s) => s && s.length <= 100);
      if (ids.length === 0) return NextResponse.json({ error: '商品を選んでください。' }, { status: 400 });
      result = { images: await loadSaleStoryImages({ type, name }, ids) };
    } else {
      result = await loadSaleStoryCandidates({ type, name });
    }
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    if (err instanceof SaleStoryGoodsError) return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json({ error: `商品データを読み込めませんでした（${maskSecrets(String(err instanceof Error ? err.message : err))}）。` }, { status: 500 });
  }
}
