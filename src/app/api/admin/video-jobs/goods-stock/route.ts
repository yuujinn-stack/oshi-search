import { NextResponse, type NextRequest } from 'next/server';
import { maskSecrets } from '@/lib/mask-secrets';
import { RECHECK_STOP_LABEL } from '@/lib/goods-pick/stock-recheck';
import { defaultNeed, loadStockSummary, recheckGoodsStock, type StockTarget } from '@/server/video-jobs/goods-stock-recheck';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// 動画生成（/admin/video-maker）の「商品の販売状況を再確認」（管理者ログインが必要＝src/proxy.ts）。
//   GET  ?target=person|group&name=&scope=goods|live[&mode=pick|discovery|supersale]
//        対象の商品の販売状況の件数（DB の読み取りのみ。楽天APIは呼ばない）
//   POST { target, name, scope, mode }
//        未確認・期限切れの商品を関連の強い順に楽天APIで確認して保存する。1回の呼び出しは最大 BATCH_CALLS 件・BATCH_BUDGET_MS まで
//        （画面は done になるまで繰り返し呼んで進み具合を表示する）。必要な件数の購入可能な商品を確認できたら止める。
//        同じ対象の再確認が実行中なら locked を返す（同時に2つ動かさない）

/** 1回の呼び出しで楽天APIを使う上限（約1.1秒に1回の間隔のため、1回は約10〜20秒） */
const BATCH_CALLS = 10;
const BATCH_BUDGET_MS = 35_000;

function parseTarget(v: { target?: unknown; name?: unknown; scope?: unknown; mode?: unknown }): StockTarget | null {
  const name = typeof v.name === 'string' ? v.name.trim() : '';
  if (!name) return null;
  const kind = v.target === 'group' ? 'group' : 'person';
  const scope = v.scope === 'live' ? 'live' : 'goods';
  const mode = v.mode === 'discovery' ? 'discovery' : v.mode === 'supersale' ? 'supersale' : 'pick';
  return { kind, name, scope, mode };
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const t = parseTarget({ target: q.get('target'), name: q.get('name'), scope: q.get('scope'), mode: q.get('mode') });
  if (!t) return NextResponse.json({ error: '人物・グループを選んでください' }, { status: 400 });
  try {
    const summary = await loadStockSummary(t);
    if (!summary) return NextResponse.json({ error: t.scope === 'live' ? `${t.name}には過去のライブ映像のコーナーがありません` : `登録されていない人物・グループです: ${t.name}` }, { status: 404 });
    return NextResponse.json({ summary, need: defaultNeed(t.scope, t.mode) });
  } catch (err) {
    return NextResponse.json({ error: maskSecrets(String(err instanceof Error ? err.message : err)) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const t = parseTarget(body);
  if (!t) return NextResponse.json({ error: '人物・グループを選んでください' }, { status: 400 });
  try {
    const r = await recheckGoodsStock(t, { maxCalls: BATCH_CALLS, budgetMs: BATCH_BUDGET_MS });
    if (!r) return NextResponse.json({ error: `対象が見つかりません: ${t.name}` }, { status: 404 });
    // 続けて呼ぶか: 時間・件数の上限で止まり、まだ確認できる商品が残っているときだけ
    const more = (r.stoppedBy === 'max_calls' || r.stoppedBy === 'deadline') && r.after.recheckable > 0;
    return NextResponse.json({ result: r, more, stopLabel: RECHECK_STOP_LABEL[r.stoppedBy], need: defaultNeed(t.scope, t.mode) });
  } catch (err) {
    return NextResponse.json({ error: maskSecrets(String(err instanceof Error ? err.message : err)) }, { status: 500 });
  }
}
