'use client';

// トップページの「期間限定 楽天セール特設コーナー」（設定: src/lib/sale-corner/config.ts、判定: src/lib/sale-corner/core.ts）。
// - 最初の描画はサーバーで決めた状態（initialPhase）のまま出し、ハイドレーション後に端末の時刻で確認し直す
//   （トップはキャッシュ〔revalidate〕されるため、キャッシュ中に開始・終了を迎えても正しい表示にする）。
//   開始・終了の時刻ちょうど、30秒ごと、タブに戻ったときにも確認する。終了後は何も描画しない
// - 配色・見出し・ボタン文言・カウントダウンの有無は設定（corner.theme 等）から決める。省略時は BF と同じ配色
// - カウントダウンは端末の時刻で計算し、ハイドレーション後にだけ出す（サーバーの HTML には含めない）
// - 楽天の商品リンクは置かない（導線は推しサーチ内のページと楽天公式のセール会場だけ）。楽天の画像・ロゴも使わない。
//   グループの導線は推しサーチに掲載している通常の商品への案内で、セール対象の商品の一覧ではない（その旨を表示する）
// - 計測: 表示（半分以上が画面に入ったとき1回）＝sale_corner_view、推しサーチ内の導線＝sale_corner_click、
//   楽天公式のセール会場＝既存の rakuten_campaign_click。1回のクリックで1イベントだけ送る。
//   推しサーチ内の導線のクリックでセッションに sale_id を残し、その後の楽天商品クリック（affiliate_click）に付ける
// - 既存ページのセクション番号CSS（home-graphic.css の section:nth-of-type 等）に影響しないよう <aside> で描画する
// - アニメーション・ポップアップなし
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { sendGaEvent } from '@/lib/ga-event';
import { sendGaEventWhenReady } from '@/lib/ga-ready';
import { rememberSaleCornerClick } from '@/lib/sale-corner/attribution';
import {
  nextSaleBoundary, saleCornerCtaClickEvent, saleCornerOfficialClickEvent, saleCornerViewEvent, saleCountdownLabel,
  salePeriodLabel, salePhaseAt, upcomingLabel, type SaleCorner as SaleCornerData, type SaleCornerLink, type SalePhase,
} from '@/lib/sale-corner/core';

/** setTimeout の上限（約24.8日）を超えないようにする */
const MAX_TIMEOUT_MS = 2_000_000_000;

function isMiddleClick(e: MouseEvent) {
  return e.button === 1;
}

function hostOf(url: string): string {
  try { return new URL(url).hostname; } catch { return ''; }
}

export default function SaleCorner({ corner, links, initialPhase, className, style }: {
  corner: SaleCornerData;
  links: SaleCornerLink[];
  initialPhase: SalePhase | null;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [phase, setPhase] = useState<SalePhase | null>(initialPhase);
  // カウントダウン用の端末の時刻（ハイドレーション前は null＝出さない）
  const [now, setNow] = useState<number | null>(null);
  const rootRef = useRef<HTMLElement | null>(null);
  const viewSent = useRef(false);

  // 端末の時刻で状態を確認し直す（開始・終了の時刻ちょうど＋30秒ごと＋タブに戻ったとき）
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const check = () => {
      const t = Date.now();
      setNow(t);
      setPhase(salePhaseAt(corner, t));
      if (timer) clearTimeout(timer);
      const next = nextSaleBoundary(corner, t);
      if (next !== null) timer = setTimeout(check, Math.min(next - t + 50, MAX_TIMEOUT_MS));
    };
    check();
    const interval = setInterval(check, 30_000);
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      if (timer) clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [corner]);

  // 表示数: 半分以上が画面に入ったときにページ表示ごと1回
  useEffect(() => {
    const el = rootRef.current;
    if (!phase || !el || viewSent.current || typeof IntersectionObserver === 'undefined') return;
    let cancel: (() => void) | null = null;
    const io = new IntersectionObserver((entries) => {
      if (viewSent.current || !entries.some((e) => e.isIntersecting)) return;
      viewSent.current = true;
      io.disconnect();
      cancel = sendGaEventWhenReady(...saleCornerViewEvent(corner, phase));
    }, { threshold: 0.5 });
    io.observe(el);
    return () => { io.disconnect(); cancel?.(); };
  }, [phase, corner]);

  if (!phase) return null;

  const { background: BG, accent: ACCENT, onAccent: ON_ACCENT, text: TEXT } = corner.theme;
  const muted = 'rgba(255,255,255,0.78)';

  const trackCta = (link: SaleCornerLink, position: number) => {
    rememberSaleCornerClick(corner.id, corner.endsAt);
    sendGaEvent(...saleCornerCtaClickEvent(corner, phase, link, position));
  };
  const trackOfficial = () => sendGaEvent(...saleCornerOfficialClickEvent(corner, phase));

  const shopping = links.find((l) => l.kind === 'oshi_shopping');
  const groupLinks = links.filter((l) => l.kind === 'group_page');
  const liveLinks = links.filter((l) => l.kind === 'live_archive');
  const positionOf = (l: SaleCornerLink) => links.indexOf(l) + 1;
  const countdown = corner.showCountdown && now !== null ? saleCountdownLabel(corner, phase, now) : null;

  const pill: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 44, padding: '6px 12px',
    background: 'transparent', color: TEXT, border: '1.5px solid rgba(255,255,255,0.55)',
    fontSize: 13, fontWeight: 700, textDecoration: 'none',
  };

  return (
    <aside
      ref={rootRef}
      aria-labelledby={`sale-corner-${corner.id}`}
      data-sale-id={corner.id}
      className={className}
      style={{
        background: BG, color: TEXT, border: `2px solid ${BG}`, boxShadow: `4px 4px 0 ${ACCENT}`,
        padding: '16px', ...style,
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 8px' }}>
        <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.14em', color: ACCENT }}>期間限定</span>
        <span
          style={{
            display: 'inline-block', padding: '2px 8px', fontSize: 12, fontWeight: 800, lineHeight: 1.5,
            background: phase === 'active' ? ACCENT : '#FFFFFF', color: phase === 'active' ? ON_ACCENT : BG,
          }}
        >
          {phase === 'active' ? corner.activeLabel : upcomingLabel(corner)}
        </span>
      </div>
      <h2 id={`sale-corner-${corner.id}`} style={{ marginTop: 8, fontSize: 21, fontWeight: 900, lineHeight: 1.35, color: TEXT }}>
        {corner.title}
      </h2>
      <p style={{ marginTop: 4, fontSize: 15, fontWeight: 800, lineHeight: 1.55, color: TEXT }}>{corner.lead}</p>
      {corner.categoriesNote && (
        <p style={{ marginTop: 4, fontSize: 13, lineHeight: 1.6, color: muted }}>{corner.categoriesNote}</p>
      )}
      <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 12px' }}>
        <p style={{ fontSize: 12.5, lineHeight: 1.6, color: muted }}>
          <span style={{ fontWeight: 700, color: TEXT }}>{salePeriodLabel(corner)}</span>（日本時間）
        </p>
        {countdown && (
          <p
            style={{
              display: 'inline-block', padding: '1px 8px', fontSize: 13, fontWeight: 800, lineHeight: 1.6,
              border: `1.5px solid ${ACCENT}`, color: ACCENT, fontVariantNumeric: 'tabular-nums',
            }}
          >
            {countdown}
          </p>
        )}
      </div>

      {shopping && (
        <Link
          href={shopping.href}
          onClick={() => trackCta(shopping, positionOf(shopping))}
          onAuxClick={(e) => { if (isMiddleClick(e)) trackCta(shopping, positionOf(shopping)); }}
          style={{
            marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
            minHeight: 48, padding: '10px 14px', background: '#FFFFFF', color: BG, border: '2px solid #FFFFFF',
            fontSize: 14.5, fontWeight: 900, textDecoration: 'none',
          }}
        >
          <span>{shopping.label}で探す</span>
          <span aria-hidden="true">→</span>
        </Link>
      )}

      {groupLinks.length > 0 && (
        <>
          <p style={{ marginTop: 14, fontSize: 12.5, fontWeight: 700, color: TEXT }}>グループから探す</p>
          <p style={{ marginTop: 2, fontSize: 11, lineHeight: 1.6, color: muted }}>推しサーチに掲載中の商品です（セール対象とは限りません）</p>
          {/* スマホは2列、PC は最大4列（8グループで2行に揃う） */}
          <ul style={{ marginTop: 6, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(max(140px, calc((100% - 24px) / 4)), 1fr))', gap: 8, listStyle: 'none', padding: 0 }}>
            {groupLinks.map((l) => (
              <li key={l.href} style={{ display: 'flex' }}>
                <Link
                  href={l.href}
                  onClick={() => trackCta(l, positionOf(l))}
                  onAuxClick={(e) => { if (isMiddleClick(e)) trackCta(l, positionOf(l)); }}
                  style={{ ...pill, flex: '1 1 auto', justifyContent: 'space-between', background: '#FFFFFF', color: BG, borderColor: '#FFFFFF' }}
                >
                  <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{l.label}</span>
                  <span aria-hidden="true" style={{ marginLeft: 8 }}>›</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {liveLinks.length > 0 && (
        <>
          <p style={{ marginTop: 12, fontSize: 12, fontWeight: 700, color: muted }}>過去のライブDVD・Blu-ray</p>
          <ul style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 8, listStyle: 'none', padding: 0 }}>
            {liveLinks.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-label={`${l.groupName}の過去のライブ映像`}
                  onClick={() => trackCta(l, positionOf(l))}
                  onAuxClick={(e) => { if (isMiddleClick(e)) trackCta(l, positionOf(l)); }}
                  style={pill}
                >
                  {l.groupName}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <a
        href={corner.outboundUrl}
        target="_blank"
        rel={corner.outboundLinkType === 'affiliate' ? 'noopener noreferrer sponsored' : 'noopener noreferrer'}
        onClick={trackOfficial}
        onAuxClick={(e) => { if (isMiddleClick(e)) trackOfficial(); }}
        style={{
          marginTop: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
          minHeight: 52, padding: '10px 14px', background: ACCENT, color: ON_ACCENT, border: `2px solid ${ACCENT}`,
          textDecoration: 'none',
        }}
      >
        <span style={{ minWidth: 0 }}>
          <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 15, fontWeight: 900 }}>
            {/* 楽天アフィリエイトのリンクのときは PR を表示する */}
            {corner.outboundLinkType === 'affiliate' && (
              <span style={{ fontSize: 10, fontWeight: 800, lineHeight: 1.4, padding: '0 5px', border: `1px solid ${ON_ACCENT}`, borderRadius: 2 }}>PR</span>
            )}
            <span>{corner.officialCtaLabel}</span>
          </span>
          <span style={{ display: 'block', fontSize: 11, fontWeight: 600, opacity: 0.85, wordBreak: 'break-all' }}>
            楽天のページ（{hostOf(corner.officialUrl)}）が新しいタブで開きます
          </span>
        </span>
        <span aria-hidden="true" style={{ flexShrink: 0, fontSize: 15, fontWeight: 900 }}>↗</span>
      </a>

      <p style={{ marginTop: 10, fontSize: 11, lineHeight: 1.7, color: muted }}>
        {corner.conditionsNote}
        {'詳しくは楽天の公式ページでご確認ください。推しサーチに掲載している商品がセールの対象かどうか、価格・在庫・特典は確認していません。'
          + '価格・在庫・ポイント・対象条件は、購入前に楽天市場の商品ページでご確認ください。'}
      </p>
    </aside>
  );
}
