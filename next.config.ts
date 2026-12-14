import type { NextConfig } from 'next';
import { checkMagazineBuildTarget } from './src/lib/magazine/db-guard';

// 推しサーチ MAGAZINE：本番以外（Preview・ローカル）でマガジンを有効にしたビルドが本番DBに繋がっていたら、ビルドを止める。
// 接続先はエンドポイントIDだけをログに出す（接続文字列・パスワードは出さない）。本番デプロイ・マガジンと関係ないビルドは何もしない。
const magazineBuildTarget = checkMagazineBuildTarget({
  VERCEL_ENV: process.env.VERCEL_ENV,
  VERCEL_GIT_COMMIT_REF: process.env.VERCEL_GIT_COMMIT_REF,
  MAGAZINE_PUBLIC_ENABLED: process.env.MAGAZINE_PUBLIC_ENABLED,
  DATABASE_URL: process.env.DATABASE_URL,
});
if (magazineBuildTarget.action === 'abort') throw new Error(`[magazine] ${magazineBuildTarget.message}`);
if (magazineBuildTarget.action === 'ok') console.log(`[magazine] ${magazineBuildTarget.message}`);

const nextConfig: NextConfig = {
  // JPEG変換（sharp）で使用。ネイティブバイナリを含むため、webpackによるバンドル対象から
  // 外し、node_modulesからそのまま読み込ませる必要がある。
  // （以前はPlaywright/Chromium関連のパッケージもここに含めていたが、
  // /admin/instagram-post の画像生成をnext/og（Satori+Resvg）ベースに変更したことで
  // Playwright/Chromiumへの依存自体を完全に削除したため、この設定も不要になった。
  // outputFileTracingIncludes での playwright-core/browsers.json の追加読み込みも同様に不要）。
  serverExternalPackages: ['sharp'],
  // /api/admin/instagram-post/generate が next/og (Satori) 用に読み込む日本語フォント
  // （src/server/instagram-post/fonts/NotoSansCJKjp-Bold.otf、約17MB）をVercelの
  // サーバーレス関数へ確実に含めるための設定。fs.readFileSyncでの参照はファイルサイズが
  // 大きいため、確実性を優先して明示的にトレース対象へ加えている。
  outputFileTracingIncludes: {
    '/api/admin/instagram-post/generate': ['./src/server/instagram-post/fonts/NotoSansCJKjp-Bold.otf'],
    // 推しに合うサブスク診断の結果画像・OG画像も同じ日本語フォントを使う
    '/api/oshi-vod/image': ['./src/server/instagram-post/fonts/NotoSansCJKjp-Bold.otf'],
    '/oshi-vod/opengraph-image': ['./src/server/instagram-post/fonts/NotoSansCJKjp-Bold.otf'],
    // 診断結果URLを X・LINE に貼ったときのカード画像（/api/oshi-vod/image と同じ処理）
    '/oshi-vod/og': ['./src/server/instagram-post/fonts/NotoSansCJKjp-Bold.otf'],
    // 推し布教カードの画像・OG・静的OG
    // A（ベーシック）の名前用の丸ゴシック（src/server/oshi-card/fonts/rounded-font.ts）も含める
    // B（SSR）の名前用の明朝体（fonts/shippori-glyphs.ts）とカード素材の PNG（ssr-assets.ts）も含める
    '/api/oshi-card/image': ['./src/server/instagram-post/fonts/NotoSansCJKjp-Bold.otf', './src/server/oshi-card/fonts/MPLUSRounded1c-ExtraBold.ttf', './src/server/oshi-card/fonts/ShipporiMinchoB1-ExtraBold.ttf', './src/server/oshi-card/assets/*.png'],
    '/oshi-card/og': ['./src/server/instagram-post/fonts/NotoSansCJKjp-Bold.otf', './src/server/oshi-card/fonts/MPLUSRounded1c-ExtraBold.ttf', './src/server/oshi-card/fonts/ShipporiMinchoB1-ExtraBold.ttf', './src/server/oshi-card/assets/*.png'],
    '/oshi-card/opengraph-image': ['./src/server/instagram-post/fonts/NotoSansCJKjp-Bold.otf'],
    // 作品ページの D-1共通デザインの OG 画像（作品画像表示設定が D-1 のときの og:image）
    '/work/[workId]/og': ['./src/server/instagram-post/fonts/NotoSansCJKjp-Bold.otf'],
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'image.tmdb.org',
        pathname: '/t/p/**',
      },
    ],
  },
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'oshi-search-tjju.vercel.app' }],
        destination: 'https://oshi-search.jp/:path*',
        permanent: true,
      },
      // SNSプロフィール用の短縮URL（Instagram/Threads/TikTok）。
      // 見た目を短くしつつ、アクセス時にUTM付きURLへ一時リダイレクトする。
      {
        source: '/ig',
        destination: '/?utm_source=instagram&utm_medium=social&utm_campaign=profile',
        permanent: false,
      },
      {
        source: '/threads',
        destination: '/?utm_source=threads&utm_medium=social&utm_campaign=profile',
        permanent: false,
      },
      {
        source: '/tiktok',
        destination: '/?utm_source=tiktok&utm_medium=social&utm_campaign=profile',
        permanent: false,
      },
    ];
  },
  // Preview デプロイが本番インデックスに混入しないよう全ルートにnoindexを付ける。
  // VERCEL_ENV はビルド時に Vercel が設定するため、環境変数の実行時評価は不要。
  async headers() {
    if (process.env.VERCEL_ENV !== 'preview') return [];
    return [
      {
        source: '/(.*)',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex' }],
      },
    ];
  },
};

export default nextConfig;
