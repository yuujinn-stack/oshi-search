'use client';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';

export const NAV_ITEMS = [
  { href: '/admin/people/import',              label: '人物登録' },
  { href: '/admin/people-progress',            label: '進捗管理' },
  { href: '/admin/work-check',                 label: '作品管理' },
  { href: '/admin/work-dedup',                 label: '作品重複' },
  { href: '/admin/work-image-display',         label: '🖼️ 作品画像表示' },
  { href: '/admin/product-check',              label: '商品管理' },
  { href: '/admin/photobooks',                 label: '📷 写真集管理' },
  { href: '/admin/instagram',                  label: '📸 Instagram管理' },
  { href: '/admin/story-maker',                label: '🎨 ストーリーズ作成' },
  { href: '/admin/sale-story',                 label: '🛍️ セール告知ストーリーズ' },
  { href: '/admin/video-maker',                label: '🎬 動画生成' },
  { href: '/admin/rakuten-search',             label: '楽天検索' },
  { href: '/admin/price-refresh',              label: '価格更新' },
  { href: '/admin/rakuten-events',             label: '🛍️ 楽天イベント' },
  { href: '/admin/groups',                     label: 'グループ管理' },
  { href: '/admin/providers',                  label: '配信サービス' },
  { href: '/admin/vod-recheck',                label: 'VOD再確認' },
  { href: '/admin/magazine',                   label: '📰 マガジン' },
  { href: '/admin/affiliates',                 label: '💰 アフィリエイト' },
  { href: '/admin/people-membership-import',   label: '所属CSV' },
  { href: '/admin/work-import',                label: '作品CSV' },
  { href: '/admin/import-history',             label: 'インポート履歴' },
  { href: '/admin/system-usage',               label: '🖥️ システム使用量' },
  { href: '/admin/openai-usage',               label: 'OpenAI利用状況' },
  { href: '/admin/analytics',                  label: '📊 アナリティクス' },
  { href: '/admin/redis-backup',               label: '💾 バックアップ' },
  { href: '/admin/db-init',                    label: '🗄️ DBスキーマ初期化' },
] as const;

export function isNavItemActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function AdminLayoutClient({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLogoutError(null);
    setLoggingOut(true);
    try {
      const res = await fetch('/api/admin/logout', {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) {
        setLogoutError(`ログアウトに失敗しました (${res.status})。再試行してください。`);
        setLoggingOut(false);
        return;
      }
      // Navigate after awaiting the fetch — browser has committed the Set-Cookie by this point.
      window.location.href = '/admin/login';
    } catch {
      setLogoutError('ネットワークエラーが発生しました。再試行してください。');
      setLoggingOut(false);
    }
  }

  return (
    <>
      {/* 管理メニューバー */}
      <nav className="bg-slate-800 border-b border-slate-700">
        <div
          className="max-w-7xl mx-auto px-3 flex items-center gap-0.5 overflow-x-auto"
          style={{ scrollbarWidth: 'none' }}
        >
          <span className="text-slate-400 text-[10px] font-bold mr-2 whitespace-nowrap py-2">
            管理
          </span>
          {NAV_ITEMS.map(({ href, label }) => {
            const active = isNavItemActive(pathname ?? '', href);
            return (
              <a
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={
                  active
                    ? 'whitespace-nowrap px-3 py-2 text-xs font-medium transition-colors rounded-sm bg-slate-700 text-white'
                    : 'whitespace-nowrap px-3 py-2 text-xs font-medium transition-colors rounded-sm text-slate-300 hover:text-white hover:bg-slate-700'
                }
              >
                {label}
              </a>
            );
          })}
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="whitespace-nowrap px-3 py-2 text-xs font-medium transition-colors rounded-sm text-red-400 hover:text-red-300 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loggingOut ? 'ログアウト中...' : 'ログアウト'}
          </button>
        </div>
        {logoutError && (
          <div className="max-w-7xl mx-auto px-3 pb-2">
            <p className="text-xs text-red-400">{logoutError}</p>
          </div>
        )}
      </nav>
      {children}
    </>
  );
}
