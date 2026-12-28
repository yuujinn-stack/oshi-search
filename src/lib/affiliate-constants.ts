// アフィリエイト機能の定数（DBアクセスなし）。
// 'use client' コンポーネントから安全にimportできるよう、DBを触る src/lib/affiliate-store.ts
// とは意図的にファイルを分離している（src/lib/__tests__/client-server-boundary.test.ts が
// 'use client' ファイルから src/db/client.ts 等への到達を検知して落とすため）。

// 掲載箇所の初期候補（新しい掲載箇所を増やす場合はここに追記するだけでよい。
// 未知の slotKey が管理画面から渡された場合も保存自体は妨げない）。
// oshi_vod_result: 推しに合うサブスク診断（/oshi-vod）の結果画面。作品ページ経由のクリックと
// 診断経由のクリックをASP側で分けて効果測定できるよう、work_provider とは別の掲載位置にしている。
// magazine_article: 推しサーチ MAGAZINE の記事の広告ブロック（Task 254）。この掲載位置を付けた素材だけが記事の広告ブロックで
// 選べる。記事では「素材」を指定して入れるため、ほかの掲載位置（作品・人物ページなど）の表示・優先度には一切関係しない。
// 記事に表示するのは src/lib/oshikatsu-affiliate/ad-tag.ts の安全確認に通る広告コードだけ（src/server/magazine/vod-ads.ts）。
export const MAGAZINE_ARTICLE_SLOT_KEY = 'magazine_article';
export const KNOWN_SLOT_KEYS = ['work_provider', 'vod_hero', 'vod_mid', 'vod_bottom', 'person_vod', 'oshi_vod_result', MAGAZINE_ARTICLE_SLOT_KEY] as const;
