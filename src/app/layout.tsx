import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import './globals.css';
import Header from '@/components/Header';
import DesignPreviewToggle from '@/components/site/DesignPreviewToggle';
import AnalyticsGate from '@/components/site/AnalyticsGate';
import { RAKUTEN_CREDIT_HTML } from '@/lib/rakuten-credit';
import { isMagazinePublic, MAGAZINE_PATH } from '@/lib/magazine/public-config';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'https://oshi-search.jp'),
  title: {
    default: '推しサーチ | 推し・有名人の写真集・グッズ・視聴先を検索',
    template: '%s | 推しサーチ',
  },
  description:
    '推しや有名人の写真集・本・雑誌・Blu-ray・グッズ・出演作品・VOD視聴先をまとめて検索できるサイトです。',
  openGraph: {
    siteName: '推しサーチ',
    locale: 'ja_JP',
    type: 'website',
  },
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION && {
    verification: {
      google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
    },
  }),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja" data-design="standard">
      <body>
        {/* サーバーレンダリングされるコンテンツ — Suspense不要 */}
        <Header />
        <main>{children}</main>
        <footer className="bg-white border-t border-gray-200 mt-16 py-8 text-center text-sm text-gray-500">
          <p className="font-bold text-primary mb-1">推しサーチ</p>
          <p className="mb-1">© 2026 推しサーチ. All rights reserved.</p>
          <p className="text-xs text-gray-400 mb-4">
            本サイトはアフィリエイト広告を利用しています。
          </p>
          {/* 楽天ウェブサービスのクレジット（APIを利用するサイトに表示が必要）。規定のHTMLソースは改変できないため
              そのまま埋め込み、見やすさのための色・下線は外側の要素のCSSだけで指定する（src/lib/rakuten-credit.ts） */}
          <div
            className="rakuten-credit text-xs text-gray-400 mb-4 [&_a]:text-inherit [&_a]:underline [&_a]:underline-offset-2"
            dangerouslySetInnerHTML={{ __html: RAKUTEN_CREDIT_HTML }}
          />
          <nav aria-label="フッターナビゲーション">
            <ul className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-gray-400">
              {/* 推しサーチ MAGAZINE（MAGAZINE_PUBLIC_ENABLED='true' のときだけ） */}
              {isMagazinePublic() && (
                <li>
                  <Link href={MAGAZINE_PATH} className="hover:text-gray-600 hover:underline underline-offset-2 transition-colors py-1 px-1 inline-block min-h-[32px] flex items-center">
                    推しサーチ MAGAZINE
                  </Link>
                </li>
              )}
              <li>
                <Link href="/support-ads" className="hover:text-gray-600 hover:underline underline-offset-2 transition-colors py-1 px-1 inline-block min-h-[32px] flex items-center">
                  応援広告の費用・始め方
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-gray-600 hover:underline underline-offset-2 transition-colors py-1 px-1 inline-block min-h-[32px] flex items-center">
                  推しサーチについて
                </Link>
              </li>
              <li>
                <Link href="/editorial-policy" className="hover:text-gray-600 hover:underline underline-offset-2 transition-colors py-1 px-1 inline-block min-h-[32px] flex items-center">
                  情報の調査・更新方針
                </Link>
              </li>
              <li>
                <Link href="/disclaimer" className="hover:text-gray-600 hover:underline underline-offset-2 transition-colors py-1 px-1 inline-block min-h-[32px] flex items-center">
                  免責事項
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-gray-600 hover:underline underline-offset-2 transition-colors py-1 px-1 inline-block min-h-[32px] flex items-center">
                  プライバシーポリシー
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-gray-600 hover:underline underline-offset-2 transition-colors py-1 px-1 inline-block min-h-[32px] flex items-center">
                  お問い合わせ
                </Link>
              </li>
            </ul>
          </nav>
        </footer>

        {/* クライアント専用UIは独立した Suspense に隔離 */}
        <Suspense fallback={null}>
          <DesignPreviewToggle />
        </Suspense>
        {/* GA4計測。/admin配下では読み込まない（AnalyticsGate内で判定） */}
        <Suspense fallback={null}>
          <AnalyticsGate />
        </Suspense>
      </body>
    </html>
  );
}
