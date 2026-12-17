'use client';
// 推しサーチ MAGAZINE：記事ページのリンクのクリックを GA4（magazine_link_click）に送る。
// 子要素（サーバーで描画した本文など）はそのまま表示し、クリックだけをまとめて拾う（display: contents で見た目に影響しない）。
// - 送信は既存の sendGaEvent（本番ホスト以外・管理画面では送らない）
// - 広告ブロックの中のリンクコード（ASP）は対象外（affiliate_click を広告ブロックが送る）。data-mz-no-track の中も対象外（シェアボタン）
// - 同じリンクの1秒以内の連続クリックは1回だけ
// - パラメータ: article_slug・link_type（person/work/product/support_ads_guide など）・link_path・link_area（本文・関連記事など）
import { useRef, type ReactNode } from 'react';
import { sendGaEvent } from '@/lib/ga-event';
import { classifyMagazineLink } from '@/lib/magazine/link-tracking';

export default function ArticleLinkTracker({ articleSlug, children }: { articleSlug: string; children: ReactNode }) {
  const last = useRef<{ href: string; at: number }>({ href: '', at: 0 });
  return (
    <div
      style={{ display: 'contents' }}
      onClickCapture={(e) => {
        const target = e.target as HTMLElement | null;
        const a = target?.closest?.('a');
        if (!a || a.closest('[data-mz-no-track], .mz-aff__creative, .mz-aff__textlink, .mz-aff__btn')) return;
        const c = classifyMagazineLink(a.getAttribute('href'), window.location.origin);
        if (!c) return;
        const now = Date.now();
        if (last.current.href === a.href && now - last.current.at < 1000) return;
        last.current = { href: a.href, at: now };
        sendGaEvent('magazine_link_click', {
          article_slug: articleSlug,
          link_type: c.linkType,
          link_path: c.linkPath,
          link_area: a.closest('[data-mz-area]')?.getAttribute('data-mz-area') ?? 'other',
        });
      }}
    >
      {children}
    </div>
  );
}
