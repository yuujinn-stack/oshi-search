// GET /api/cron/goods-stock-refresh（Vercel Cron。1日2回）
//
// 動画で紹介する商品の販売状況の定期の再確認。価格・在庫の定期更新（GitHub Actions price-refresh）は商品のある人物全員を
// 順番に回るため（2026-12-18 時点で約400人・1日約16人＝1巡約25日）、動画の確認期限（7日）に間に合わない人物が多い。
// そこで、動画生成の画面で使った対象（人物・グループ。直近30日。src/server/video-jobs/goods-stock-recheck.ts の「よく使う対象」）だけを、
// - 未確認・期限切れの商品
// - 購入できると確認済みでも、確認から REFRESH_BEFORE_DAYS 日を過ぎて期限が近い商品
// の順に、関連の強い商品から少しずつ確認し直す（必要な件数を確認できた対象はそれ以上確認しない）。
//
// 制限: 1回の実行で楽天APIは最大 RUN_MAX_CALLS 回・作業は RUN_BUDGET_MS まで。1対象あたり最大 TARGET_MAX_CALLS 回。
// 楽天APIの間隔・429 の停止は共通の制御（rakuten-api-gate.ts）。429・エラーが続いたらその回を終える（在庫なしとは記録しない）。
// 認証: Authorization: Bearer {CRON_SECRET}
import { NextRequest, NextResponse } from 'next/server';
import { getRedis } from '@/lib/redis';
import { purchaseMaxAgeDays } from '@/lib/goods-pick/purchase';
import { recheckGoodsStock, targetId, watchedTargets } from '@/server/video-jobs/goods-stock-recheck';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const DAY_MS = 24 * 60 * 60 * 1000;
const RUN_MAX_CALLS = 60;
const RUN_BUDGET_MS = 150_000;
const TARGET_MAX_CALLS = 20;
/** 期限（初期7日）の何日前から確認し直すか */
const REFRESH_MARGIN_DAYS = 2;
/** 対象ごとの最後の定期確認の日時（同じ対象ばかり確認しないよう、古い順に回す） */
const LAST_RUN_KEY = 'goods-stock-recheck:cron-last';

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return NextResponse.json({ error: 'CRON_SECRET が設定されていません' }, { status: 503 });
  if (req.headers.get('authorization') !== `Bearer ${cronSecret}`) return NextResponse.json({ error: '認証エラー' }, { status: 401 });
  const redis = getRedis();
  if (!redis) return NextResponse.json({ error: 'Redis が設定されていません' }, { status: 503 });

  const startMs = Date.now();
  const deadline = startMs + RUN_BUDGET_MS;
  const maxAgeDays = purchaseMaxAgeDays();
  const refreshBeforeMs = Math.max(1, maxAgeDays - REFRESH_MARGIN_DAYS) * DAY_MS;
  const targets = await watchedTargets(startMs);
  const lastRun = ((await redis.hgetall<Record<string, number>>(LAST_RUN_KEY)) ?? {}) as Record<string, number>;
  const id = targetId;
  // 最後に定期確認した日時が古い対象から（初めての対象が先）
  const order = [...targets].sort((a, b) => (Number(lastRun[id(a)]) || 0) - (Number(lastRun[id(b)]) || 0));

  let calls = 0;
  const done: Array<{ target: string; attempted: number; nowAvailable: number; stoppedBy: string; available: number }> = [];
  let stop: string | null = null;
  for (const t of order) {
    const room = Math.min(TARGET_MAX_CALLS, RUN_MAX_CALLS - calls);
    const left = deadline - Date.now();
    if (room <= 0 || left < 10_000) { stop = 'budget'; break; }
    try {
      const r = await recheckGoodsStock(t, {
        maxCalls: room,
        budgetMs: Math.min(left, 60_000),
        refreshBeforeMs,
        remember: false,
      });
      if (!r) continue;
      calls += r.attempted;
      await redis.hset(LAST_RUN_KEY, { [id(t)]: Date.now() });
      done.push({ target: `${t.scope}:${t.kind}:${t.name}${t.mode ? `:${t.mode}` : ''}`, attempted: r.attempted, nowAvailable: r.nowAvailable, stoppedBy: r.stoppedBy, available: r.after.stats.available });
      // 楽天の 429・エラーの連続・他の処理が使用中: その回を終える（次回続きから）
      if (r.stoppedBy === 'rate_limited' || r.stoppedBy === 'upstream_errors' || r.stoppedBy === 'gate' || r.stoppedBy === 'config_missing') { stop = r.stoppedBy; break; }
    } catch (err) {
      console.error(`[cron/goods-stock-refresh] ${t.name}:`, String(err).slice(0, 300));
    }
  }
  const summary = { ok: true, targets: targets.length, processed: done.length, apiCalls: calls, stop, ms: Date.now() - startMs, done };
  console.log('[cron/goods-stock-refresh]', JSON.stringify(summary));
  return NextResponse.json(summary);
}
