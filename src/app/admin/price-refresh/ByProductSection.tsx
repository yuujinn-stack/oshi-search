import type { ByProductStatus } from '@/lib/price-refresh-status';
import { PRIORITY_REASON_LABEL, CHECK_MAX_AGE_DAYS, type ProductPriorityReason } from '@/lib/price-refresh-by-product';

// 商品単位の確認（価格の定期更新の商品単位モード）の状況。表示だけ（Redis の読み取りのみ）。
// 確認状況は直近の実行の開始時点で数えたもの（実行のたびに更新）。

function fmt(ms?: number): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 1000) / 10}%` : '—');

const STOP_LABEL: Record<string, string> = {
  all_done: '確認が必要な商品をすべて確認',
  max_api_calls: '1回の楽天APIの上限（続きは次回）',
  deadline: '時間の上限（続きは次回）',
  rate_limited: '楽天APIの 429 で終了（確認できなかった商品は変更なし）',
  upstream_errors: '楽天のエラーが続いたため終了（確認できなかった商品は変更なし）',
  gate: '楽天APIを他の処理が使用中',
  config_missing: '楽天APIの設定なし',
  locked: '別の実行中',
  halted: '自動停止',
  budget: '時間の上限（続きは次回）',
  max_persons: '1回の人物の上限（続きは次回）',
  max_categories: '1回のカテゴリの上限（続きは次回）',
};

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-3">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-sm font-bold text-slate-800 mt-0.5 break-all">{value}</div>
      {sub && <div className="text-xs text-gray-400 mt-0.5">{sub}</div>}
    </div>
  );
}

export function ByProductSection({ status }: { status: ByProductStatus | null }) {
  if (!status) {
    return (
      <section className="mb-8">
        <h2 className="text-base font-bold text-slate-700 mb-3">商品単位の確認（確認率・API回数・定期更新の結果）</h2>
        <p className="text-sm text-red-600">Redis を読み取れないため表示できません。</p>
      </section>
    );
  }
  const { coverage: c, lastRun: r, history, daily } = status;
  const latest = history[0];
  return (
    <section className="mb-8">
      <h2 className="text-base font-bold text-slate-700 mb-1">商品単位の確認（確認率・API回数・定期更新の結果）</h2>
      <p className="text-xs text-gray-500 mb-3">
        同じ楽天の商品（商品コードが同じもの）は楽天APIで1回だけ確認し、保存しているすべての人物の商品データに反映します。
        定期更新のモード：{latest ? (latest.mode === 'by-product' ? '商品単位' : '人物単位（従来）') : '—'}（GitHub のリポジトリ変数 PRICE_REFRESH_MODE で切り替え）。
      </p>

      {c ? (
        <>
          <p className="text-xs text-gray-500 mb-2">確認状況（{fmt(c.at)} 時点・確認の期限 {CHECK_MAX_AGE_DAYS}日）</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
            <Tile label="商品確認率（期限内に確認済み）" value={`${pct(c.confirmed, c.products)}（${c.confirmed.toLocaleString()} / ${c.products.toLocaleString()} 種類）`} sub={`購入可能と確認済み ${c.purchasable.toLocaleString()} 種類`} />
            <Tile label="未確認" value={`${c.unconfirmed.toLocaleString()} 種類`} sub="一度も確認していない人物の行がある" />
            <Tile label="期限切れ" value={`${c.expired.toLocaleString()} 種類`} sub={`最後の確認から${CHECK_MAX_AGE_DAYS}日以上`} />
            <Tile label="動画・人物ページ上位の確認率" value={`動画 ${pct(c.video.confirmed, c.video.products)} ／ 上位 ${pct(c.page.confirmed, c.page.products)}`} sub={`動画 ${c.video.products.toLocaleString()} 種類・人物ページ上位 ${c.page.products.toLocaleString()} 種類`} />
            <Tile label="公開中の商品（人物×商品の行）" value={`${c.relatedRows.toLocaleString()} 行`} sub={`コード指定できる ${c.lookupRows.toLocaleString()} 行 → ${c.products.toLocaleString()} 種類（重複 ${c.duplicateRows.toLocaleString()} 行）`} />
            <Tile label="カテゴリ検索でだけ更新できる行" value={`${(c.relatedRows - c.lookupRows).toLocaleString()} 行`} sub="楽天市場の商品コードが保存されていない商品など" />
          </div>
          {Object.keys(c.due).length > 0 && (
            <div className="text-xs text-slate-600 mb-4">
              <span className="font-bold">確認が必要な商品（優先順）：</span>
              {(Object.keys(PRIORITY_REASON_LABEL) as ProductPriorityReason[])
                .filter((k) => c.due[k])
                .map((k) => `${PRIORITY_REASON_LABEL[k]} ${c.due[k]!.toLocaleString()}`)
                .join(' ／ ')}
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-gray-500 mb-4">商品単位の確認はまだ実行されていません（定期更新が人物単位のあいだは表示されません）。</p>
      )}

      {r && (
        <div className="mb-4">
          <p className="text-xs text-gray-500 mb-2">直近の商品単位の確認（{fmt(r.finishedAt)} 終了）</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Tile label="結果" value={STOP_LABEL[r.stoppedBy] ?? r.stoppedBy} sub={r.status === 'ok' ? undefined : r.status} />
            <Tile label="楽天APIの回数" value={`${r.apiCalls} 回`} sub={`共有キャッシュ・同じ商品の他の人物の分 ${r.fromCache} 件（API なし）`} />
            <Tile label="確認できた商品" value={`${r.resolvedProducts} 種類`} sub={`確認に回した ${r.planned} 種類（必要 ${r.due} 種類）`} />
            <Tile label="反映した行" value={`価格 ${r.appliedItems} ／ 販売状況 ${r.stockItems}`} sub={`${r.persons} 人・保存 ${r.rowsWritten} 回`} />
            <Tile label="見つからない・別の商品・購入不可" value={`${r.notFound} ／ ${r.mismatched} ／ ${r.unavailable}`} />
            <Tile label="エラー（変更なし）" value={`${r.failed} 件`} sub={r.errors?.join('、')} />
            <Tile label="価格の確認待ち（30%以上の変動）" value={`${r.priceReviews} 件`} />
            <Tile label="確認に回した理由" value={Object.entries(r.byReason).map(([k, v]) => `${PRIORITY_REASON_LABEL[k as ProductPriorityReason] ?? k} ${v}`).join('、') || '—'} />
          </div>
        </div>
      )}

      {daily.length > 0 && (
        <div className="mb-4">
          <p className="text-xs text-gray-500 mb-1">日ごとの楽天APIの回数（価格の定期更新の分。動画の販売状況の再確認・新商品の取得などは含まない）</p>
          <table className="text-sm border border-gray-200 bg-white">
            <thead className="bg-gray-50 text-xs text-gray-500">
              <tr><th className="px-3 py-1.5 text-left">日付</th><th className="px-3 py-1.5 text-right">実行</th><th className="px-3 py-1.5 text-right">商品単位</th><th className="px-3 py-1.5 text-right">人物単位</th><th className="px-3 py-1.5 text-right">合計</th></tr>
            </thead>
            <tbody>
              {daily.slice(0, 10).map((d) => (
                <tr key={d.date} className="border-t border-gray-100">
                  <td className="px-3 py-1">{d.date}</td>
                  <td className="px-3 py-1 text-right">{d.runs}</td>
                  <td className="px-3 py-1 text-right">{d.productApiCalls}</td>
                  <td className="px-3 py-1 text-right">{d.personApiCalls}</td>
                  <td className="px-3 py-1 text-right font-bold">{d.productApiCalls + d.personApiCalls}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {history.length > 0 && (
        <details>
          <summary className="text-xs text-slate-600 cursor-pointer">定期更新の結果（直近{Math.min(history.length, 20)}回）</summary>
          <table className="text-xs border border-gray-200 bg-white mt-2">
            <thead className="bg-gray-50 text-gray-500">
              <tr>
                <th className="px-2 py-1 text-left">終了</th><th className="px-2 py-1 text-left">モード</th><th className="px-2 py-1 text-left">結果</th>
                <th className="px-2 py-1 text-right">API（商品／人物）</th><th className="px-2 py-1 text-right">確認した商品</th><th className="px-2 py-1 text-right">反映（価格／販売状況）</th>
                <th className="px-2 py-1 text-right">人物（カテゴリ検索）</th><th className="px-2 py-1 text-right">確認待ち</th>
              </tr>
            </thead>
            <tbody>
              {history.slice(0, 20).map((h) => (
                <tr key={h.at} className="border-t border-gray-100">
                  <td className="px-2 py-1">{fmt(h.at)}</td>
                  <td className="px-2 py-1">{h.mode === 'by-product' ? '商品単位' : '人物単位'}</td>
                  <td className="px-2 py-1">{STOP_LABEL[h.stoppedBy] ?? h.stoppedBy}{h.status !== 'ok' ? `（${h.status}）` : ''}</td>
                  <td className="px-2 py-1 text-right">{h.productApiCalls} ／ {h.personApiCalls}</td>
                  <td className="px-2 py-1 text-right">{h.products ?? '—'}</td>
                  <td className="px-2 py-1 text-right">{h.appliedItems ?? '—'} ／ {h.stockItems ?? '—'}</td>
                  <td className="px-2 py-1 text-right">{h.persons ?? '—'}（{h.updated ?? '—'}）</td>
                  <td className="px-2 py-1 text-right">{h.priceReviews ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}
