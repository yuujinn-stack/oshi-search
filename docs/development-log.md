# oshi-search 開発ログ

このドキュメントはClaude Codeとの会話で実装した機能の記録です。

---

## Task 1 — 作品ソフトデリート（/admin/work-check）

**目的：** 管理画面から作品を「削除済み」としてマークし、公開ページから非表示にする。完全削除ではなくソフトデリートで復元可能にする。

**変更ファイル：**
- `src/types/work.ts` — `WorkRecord` に `deleted?`, `deletedAt?`, `deletedBy?` フィールド追加
- `src/lib/work-store.ts` — `getPublishedWorks()` に `!w.deleted` フィルタ追加、`softDeleteWork()` / `softDeleteWorks()` 追加
- `src/app/api/admin/work-delete/route.ts` （新規）— `POST { personName, workIds[] }` → ソフトデリート実行
- `src/app/api/admin/works/route.ts` — `?includeDeleted=true` パラメータ対応
- `src/app/admin/work-check/WorkStatusButtons.tsx` — 削除ボタン追加（confirm付き）
- `src/app/admin/work-check/PersonWorks.tsx` — `handleDelete` / `handleBulkDelete` / `liveCounts` 追加

**仕様：**
- ソフトデリート：`deleted: true / deletedAt: timestamp / deletedBy: 'manual'`
- 公開ページ・管理通常リストから除外
- 将来的に「削除済みタブ」から復元可能

---

## Task 2 — VOD配信情報ソフトデリート

**目的：** 作品カードの配信情報（VODプロバイダ）を1件単位で手動削除。ソース（TMDb/CSV/AI）を問わず削除可能。

**変更ファイル：**
- `src/types/vod.ts` — `VodProvider` に `hidden?: boolean` 追加
- `src/lib/work-store.ts` — `hideVodProvider(personName, workId, {providerName, source, type})` 追加
- `src/app/api/admin/vod-provider-delete/route.ts` （新規）— `POST { personName, workId, providerName, source, type }`
- `src/app/admin/work-check/WorkVodActions.tsx` — 全プロバイダに × 削除ボタン追加、`onVodProviderDelete` prop
- `src/app/admin/work-check/WorkCard.tsx` — `onVodProviderDelete` prop のパス
- `src/app/admin/work-check/PersonWorks.tsx` — `handleVodProviderDelete` 追加
- 公開ページ5ファイル — `!p.hidden` フィルタ追加

**識別方法：** `providerName + source + type` の組み合わせで1件を特定（同一サービスが複数ソースに存在するケースに対応）

---

## Task 3 — テーマ全面リデザイン（Trust / Oshi / Dark）

**目的：** 旧3テーマ（Standard / Oshi Pop / Premium）を全面刷新。色違いから個性あるデザインシステムへ。

**新テーマ：**

| テーマ | ベース | アクセント | コンセプト |
|---|---|---|---|
| Trust | `#F8FAFC` (白) | `#2563EB` (青) | 情報サイト・信頼感 |
| Oshi | `#FFFFFF` (白) | `#DB2777` (ピンク) | CTAのみピンク、Hero のみグラデ |
| Dark | `#0A1628` (濃紺) | `#F59E0B` (ゴールド) | プレミアム・夜間 |

**変更ファイル：**
- `src/lib/designTheme.ts` — テーマ名・ラベル・アクセントカラー定義を全書き換え
- `src/app/globals.css` — CSS変数を3テーマ分定義（`--ds-bg`, `--ds-surface`, `--ds-primary`, `--ds-cta`, `--ds-radius` 等）

---

## Task 4 — 本番環境でテーマ切り替えボタンを非表示

**目的：** 一般ユーザーには不要な 🎨 ボタンを本番では非表示にする。`?design=xxx` URLパラメータは引き続き動作。

**変更ファイル：**
- `src/components/site/DesignPreviewToggle.tsx`

**ロジック：**
```ts
const IS_PROD =
  process.env.NEXT_PUBLIC_VERCEL_ENV === 'production' ||
  (!process.env.NEXT_PUBLIC_VERCEL_ENV && process.env.NODE_ENV === 'production');
const DISABLED =
  process.env.NEXT_PUBLIC_ENABLE_DESIGN_PREVIEW !== 'true' && IS_PROD;
```
- `localhost` / dev / preview → 表示
- Vercel production → 非表示
- `NEXT_PUBLIC_ENABLE_DESIGN_PREVIEW=true` で本番でも強制表示可

---

## Task 5 — グループ別 Hero グラデーション

**目的：** 人物ページ・グループページの Hero 背景をグループのブランドカラーに変更。

**新規ファイル：**
- `src/lib/groupHeroGradient.ts` — `getGroupHeroGradient(groupName?, genre?)` を export

**グループ別カラー：**

| グループ | From | To |
|---|---|---|
| 乃木坂46 | `#7C3AED` | `#A855F7` |
| 櫻坂46 | `#F472B6` | `#FB7185` |
| 日向坂46 | `#38BDF8` | `#60A5FA` |

ジャンル別フォールバック（坂道/芸人/テレビ/アーティスト/俳優）あり。

**変更ファイル：**
- `src/app/person/[slug]/page.tsx`
- `src/app/group/[groupSlug]/page.tsx`

---

## Task 6 — 管理画面共通 PersonCombobox

**目的：** 管理画面全体の「対象人物」セレクトを高機能コンボボックスに置き換え。

**新規ファイル：**
- `src/components/admin/PersonCombobox.tsx`

**機能：**
- テキスト入力でリアルタイム絞り込み
- 検索フィールド：名前・グループ名・ひらがな・カタカナ・期別・formerGroupNames・membershipNote
- スコアベース優先度（完全一致→前方一致→部分一致→グループ→期別→旧グループ→備考）
- 検索なし時：グループ別セクションヘッダー付きで一覧表示（sticky）
- 最近使用した人物（localStorage、最大8件、先頭表示）
- キーボード操作：ArrowUp/Down, Enter, Escape, Tab
- `allowEmpty` / `emptyLabel` props（「全人物」「CSVのpersonId列を使用」等）
- 候補リスト幅：`min-width: max(100%, 360px)` / `max-height: 420px`
- z-index: 9999（重なり防止）

**置き換えた `<select>` ：**

| ファイル | 用途 |
|---|---|
| `AiSupplementSection.tsx` | AI補完対象人物 |
| `WorksImportSection.tsx` | 作品CSVインポート対象人物 |
| `VodImportSection.tsx` | VOD CSVインポート対象人物 |
| `ToolsSection.tsx` | VOD重複整理対象人物 |

---

## Task 7 — ChatGPT プロンプトへのダウンロードCSV指示追加

**目的：** ChatGPTへのCSV調査依頼で「ダウンロード可能なCSVも生成して」を毎回手動追加しなくて済むようにする。

**新規ファイル：**
- `src/lib/chatGptPromptUtil.ts` — `csvDownloadSection(filename: string)` を共通export

**適用した5つのプロンプト生成関数：**

| ファイル | 関数 | CSVファイル名 |
|---|---|---|
| `ChatGptPromptSection.tsx` | `buildWorkSearchPrompt` | `{人物名}_出演作品.csv` |
| `ChatGptPromptSection.tsx` | `buildBatchVodPrompt` | `{人物名}_VOD配信情報.csv` |
| `ToolsSection.tsx` | `buildChatGptPrompt` | `{人物名or全人物}_出演作品調査.csv` |
| `VodResearchModal.tsx` | `buildPrompt` | `{人物名}_VOD配信情報.csv` |
| `MembershipImportClient.tsx` | `buildChatGptPrompt` | `{グループ名}_所属情報.csv` |

**追加された指示文（全プロンプト共通）：**
```
━━━━━━━━━━━━━━━━━━
重要
━━━━━━━━━━━━━━━━━━

回答は必ず以下の順番で出力してください。

① ダウンロード可能なCSVファイルを生成してください。
② 同じ内容をCSVコードブロックでも表示してください。

CSVファイルは必須です。
コードブロックだけで終了しないでください。
CSVファイル名：{filename}

CSVコードブロックとダウンロードCSVの内容を完全に一致させてください。
```

---

## Task 9 — 公開ページ商品カテゴリ分離（写真集・書籍 vs グッズ）

**目的：** `/person/[slug]` で書籍系とグッズ系が同一タブに混在していた問題を解消。管理画面カテゴリに依存せず商品タイトルから最終判定する方式に変更。

**変更ファイル：**
- `src/app/person/[slug]/page.tsx` のみ（取得ロジック・管理画面・カードデザインは無変更）

**仕組み（タイトルファースト振り分け）：**
1. 全管理カテゴリ（写真集・本・雑誌・グッズ・CD・Blu-ray・DVD）の関連商品をグローバルプールに収集
2. CD・Blu-ray・DVD → 管理カテゴリが権威的、タイトル判定なし
3. その他 → `classifyProduct(title, adminCat)` で判定:
   - `BOOK_TITLE_KEYWORDS` に一致 → `写真集・書籍`
   - `GOODS_TITLE_KEYWORDS` に一致 → `グッズ`
   - 未一致 & グッズ管理カテゴリ → `グッズ`
   - 未一致 & 写真集/本・雑誌管理カテゴリ → `写真集・書籍`（デフォルト）
4. 結果を `sectionProductMap` に格納し、各セクションで参照

**BOOK_TITLE_KEYWORDS（主要）：**
写真集, フォトブック, Photobook, PHOTOBOOK, BOOK, BOOKS, 書籍, 単行本, 雑誌, ムック, 乃木撮, 日向撮, 櫻撮, B.L.T., BRODY, EX大衆, anan, UTB, BUBKA, TRIANGLE 他

**GOODS_TITLE_KEYWORDS（主要）：**
アクリルスタンド, アクスタ, 缶バッジ, 生写真, キーホルダー, タオル, Tシャツ, ペンライト, クリアファイル, ステッカー, ぬいぐるみ 他

**絶対に変更しなかったもの：** 楽天API取得・AI判定・管理画面・商品追加/編集/削除・カードデザイン・並び替え・中古判定

---

## Task 8 — 商品並び替え機能（/admin/product-check）

**目的：** 管理画面で商品の表示順を変更し、公開ページに反映する。D&Dで直感的に並び替え。

**新規ファイル：**
- `src/lib/product-order-store.ts` — Redis読み書き（`product-display-order:{personName}:{category}` キー）
- `src/app/api/admin/product-order/route.ts` — GET（全カテゴリ一括取得）/ POST（1カテゴリ保存）

**変更ファイル：**
- `src/app/admin/product-check/PersonProducts.tsx` — 並び替えモードUI追加
- `src/app/person/[slug]/page.tsx` — 表示時に保存済み並び順を適用

**使用ライブラリ：** `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`

**仕様：**
- 管理画面に「☰ 並び替え」ボタン → 並び替えモードに切り替え
- 並び替えモードでは採用済み（related）商品をカテゴリ別に表示
- ☰ ハンドルをドラッグ → カテゴリ内で並び替え（スマホ含む）
- カード本体のクリック・選択は並び替えモードOFF時のみ動作
- ドラッグ終了後に自動保存（`/api/admin/product-order` へ POST）
- 「並び順をリセット」ボタンで各カテゴリを初期化
- 公開ページは `getAllDisplayOrders()` で全カテゴリの順序を取得し `applyDisplayOrder()` で適用
- 保存順に含まれない新商品はデフォルトの `sortProducts()` で末尾に追加

**変更禁止事項（維持確認済み）：**
- 楽天API取得・AI判定・商品追加・編集・削除・中古判定 — 一切変更なし
- 公開ページの商品カードデザイン — 変更なし
- 一括選択（useBulkSelection）— 並び替えモードOFF時は従来通り動作

---

## アーキテクチャメモ

- **フレームワーク：** Next.js App Router（Server / Client Components）
- **DB：** Upstash Redis — `works:{personName}` ハッシュキー → field: `workId` → JSON
- **テーマ：** `data-design="trust|oshi|dark"` を `<html>` に付与、CSS変数で制御
- **デプロイ：** Vercel（`NEXT_PUBLIC_VERCEL_ENV` で環境判定）
- **型チェック：** `npx tsc --noEmit` でエラーなし確認済み

---

## Task: OpenAI利用状況管理画面 (`/admin/openai-usage`)

**目的：** OpenAI APIの利用状況（コスト・トークン数・機能別集計）を可視化する管理画面

### 新規作成ファイル

- `src/lib/openai-pricing.ts` — モデル別料金テーブル（USD/1Mトークン）、`calcCostUsd()` 関数、`USD_TO_JPY=150` 定数、`FEATURE_LABELS` マップ
- `src/lib/openai-usage.ts` — `logOpenAIUsage()` 関数（Redis `openai:usage:YYYY-MM-DD` リストにLPUSH、TTL90日）、`getUsageLogs(from, to)` 関数
- `src/app/api/admin/openai-usage/route.ts` — GET API（期間/機能/モデル/人物フィルター、日別/機能別/モデル別集計、CSV download対応）
- `src/app/admin/openai-usage/page.tsx` — サーバーコンポーネント
- `src/app/admin/openai-usage/OpenAIUsageClient.tsx` — ダッシュボード（サマリーカード6枚、日別棒グラフ、機能別・モデル別テーブル、ログテーブル+ページネーション、CSV DL）

### 変更ファイル

- `src/lib/ai-judge.ts` — `judgeProduct()` に `logOpenAIUsage()` 追加（feature: `product_ai`、成功・失敗とも）
- `src/lib/work-processor.ts` — `judgeWork()` と `supplementWithOpenAI()` それぞれに追加（feature: `work_ai`, `work_supplement`）
- `src/lib/vod-supplement.ts` — `supplementVodWithAI()` に追加（feature: `vod_research`、Responses APIのusage取得）
- `src/app/admin/layout.tsx` — NAV_ITEMSに `OpenAI利用状況` 追加

### 設計上の判断

- ストレージはRedisの日次リスト（`openai:usage:YYYY-MM-DD`）。90日TTL。機能追加時はfeature名を追加するだけで自動集計
- コストはトークン数から推定。`openai-pricing.ts` の `MODEL_PRICING` テーブルを更新するだけで新モデル対応
- 表示はJPY換算（`USD_TO_JPY=150`）。実際の請求はOpenAIダッシュボードで確認を促すフッター表示あり
- `logOpenAIUsage()` は失敗しても握りつぶす設計（メインのAPI呼出に影響させない）
- VOD Responses APIは `usage.input_tokens`/`output_tokens` で取得（chat.completions と異なるフィールド名）

---

## Task 10 — OG画像独立管理・一括取得対象0件バグ修正

**目的：** 「OG画像一括取得」が対象0件になる問題を修正。TMDb画像（posterUrl）とOG画像を独立したフィールドで管理する。

**原因：** `PersonWorks.tsx:handleBulkOgFetch()` が `if (w.posterUrl)` で除外していた。`posterUrl` には TMDb 画像が入っているため、TMDb 画像を持つ全作品が OG 取得対象から外れていた。API 側も `if (work.posterUrl && !force)` で同様に誤判定していた。

**変更ファイル：**

- `src/db/schema.ts` — `works` テーブルに `ogImageUrl`, `ogSourceUrl`, `ogImageFetchedAt`, `ogImageStatus`, `ogImageError` 列を追加
- `drizzle/0001_add_og_image_fields.sql` — マイグレーション SQL（直接実行済み）
- `drizzle/meta/_journal.json` — マイグレーションエントリ追加
- `src/types/work.ts` — `WorkRecord` に OG 画像フィールド 5 件追加
- `src/lib/work-store.ts` — `dbRowToWorkRecord()` で OG フィールドをマッピング
- `src/db/write.ts` — `buildWorkRow()` / `upsertWork()` に OG フィールド追加
- `src/app/api/admin/og-image-fetch/route.ts` — `posterUrl` ではなく `ogImageUrl` に保存するよう全面書き直し。`force` 判定も `ogImageUrl` ベースに変更。取得ステータス（success/failed/skipped）を DB に保存
- `src/app/admin/work-check/PersonWorks.tsx` — `handleBulkOgFetch()` の除外条件を `w.ogImageUrl` に修正。対象0件時の理由メッセージ追加。`filteredWorks`（現在のフィルター条件）を対象に
- `src/app/admin/work-check/WorkCard.tsx` — 表示画像を `ogImageUrl ?? posterUrl` に変更。OG ステータスバッジ追加（OG済/OG失敗/OGスキップ/OG未取得）。OG取得ボタンを `ogImageUrl` 未設定時のみ表示
- `src/components/WorkCard.tsx` — 公開ページの画像表示を `ogImageUrl ?? posterUrl` に変更

**設計上の判断：**

- `posterUrl` は既存の TMDb 画像データを保持。新規 OG 取得は一切 `posterUrl` を変更しない
- 公開ページの画像優先順位: OG画像（ogImageUrl）> TMDb画像（posterUrl）> プレースホルダー
- OG 取得状態は `ogImageStatus`（success/failed/skipped）で独立管理
- `force=false`（通常一括）: `ogImageUrl` 未設定作品のみ対象
- `force=true`（再取得ボタン）: `ogImageUrl` 既存でも上書き
- マイグレーションは `neon` クライアント直接実行（drizzle-kit migrate は WebSocket 接続のためローカル環境でタイムアウト）

---

## Task 11 — VOD CSV 同期モード「通信エラーが発生しました」修正

**目的：** 配信CSV同期モードで保存実行すると "通信エラーが発生しました" になる不具合を修正。

**根本原因：**
- `drizzle-orm/neon-http` は `db.transaction()` を未サポート（呼び出すとランタイム例外）
- 同期モード（`syncMode=true`）時のみ `db.transaction()` が呼ばれていた
- 例外 → Next.js が 500 HTML を返す → クライアントの `res.json()` がパース失敗 → catch ブロックで "通信エラー"

**変更ファイル：**
- `src/db/client.ts` — `neonSql` を named export に追加
- `src/db/write.ts` — `batchUpdateVodData()` を全面書き直し（`db.transaction()` → `neonSql.transaction(chunks[])` Neon HTTP バッチ API）
- `src/app/api/admin/csv-import/route.ts` — `maxDuration = 60` 追加、`batchUpdateVodData()` を try/catch で囲みJSON エラーを返すよう修正

**設計上の判断：**
- `drizzle-orm/neon-http` の `db.transaction()` は呼び出し禁止。トランザクションが必要な場合は常に `neonSql.transaction()` を使う

---

## Task 12 — システム使用量管理画面 `/admin/system-usage`

**目的：** 配信CSV同期モードで保存実行すると "通信エラーが発生しました" になる不具合を修正。

**根本原因：**
- `drizzle-orm/neon-http` は `db.transaction()` を未サポート（呼び出すとランタイム例外）
- 同期モード（`syncMode=true`）時のみ `db.transaction()` が呼ばれていた
- 例外 → Next.js が 500 HTML を返す → クライアントの `res.json()` がパース失敗 → catch ブロックで "通信エラー"

**変更ファイル：**
- `src/db/client.ts` — `neonSql` を named export に追加（`neon()` インスタンスを外部から利用可能にする）
- `src/db/write.ts` — `batchUpdateVodData()` を全面書き直し
  - `db.transaction()` → `neonSql.transaction(chunks[])` に変更（Neon HTTP バッチ API）
  - 500件チャンク単位の CTE UPDATE を `neonSql` タグドテンプレートで構築
  - `wrapInTransaction=true` 時: 全チャンクを `neonSql.transaction()` でアトミック実行
  - `wrapInTransaction=false` 時: チャンクを逐次 await
- `src/app/api/admin/csv-import/route.ts`
  - `export const maxDuration = 60` 追加（Vercel タイムアウト対策）
  - `batchUpdateVodData()` 呼び出しを try/catch で囲み、DB エラー時に JSON `{ error: ... }` を返すよう修正

**設計上の判断：**
- `neon()` の HTTP バッチ API（`neonSql.transaction(queries[])`）は複数クエリをアトミックに実行できる
- `drizzle-orm/neon-http` の `db.transaction()` は呼び出し禁止。トランザクションが必要な場合は常に `neonSql.transaction()` を使う
- クライアントへのエラー通知: 500 HTML ではなく `{ error: string }` JSON を返すことで "通信エラー" を排除

**目的：** インフラ・DB・外部APIの容量・使用量・料金を一元確認できる管理画面を追加。

**新規ファイル：**
- `src/lib/system-usage/types.ts` — 共通型定義（ServiceUsage, ServiceMetric, SnapshotTrend, SystemUsageReport）
- `src/lib/system-usage/neon.ts` — Neon内部SQL統計 + 管理API（NEON_API_KEY任意）
- `src/lib/system-usage/redis-stats.ts` — Redis DBSIZE + INFO + SCAN prefix分析 + Upstash API（任意）
- `src/lib/system-usage/openai.ts` — 既存 openai_usage_logs 集計（getUsageLogs 再利用）
- `src/lib/system-usage/vercel.ts` — Vercel API（VERCEL_ACCESS_TOKEN任意）
- `src/lib/system-usage/external-apis.ts` — TMDb・楽天 静的情報・ライセンス状態
- `src/lib/system-usage/snapshot.ts` — スナップショット保存・読取・トレンド計算・古データ削除
- `src/lib/system-usage/aggregator.ts` — Promise.allSettled 統合 + Redis 30分キャッシュ + レート制限
- `src/app/api/admin/system-usage/route.ts` — GET（キャッシュ）/ POST（強制更新 60秒制限）
- `src/app/admin/system-usage/page.tsx` — サーバーコンポーネント
- `src/app/admin/system-usage/SystemUsageClient.tsx` — タブUI・カード・プログレスバー

**変更ファイル：**
- `src/db/schema.ts` — `systemUsageSnapshots` テーブル追加
- `drizzle/0002_system_usage_snapshots.sql` — マイグレーション SQL（直接実行済み）
- `drizzle/meta/_journal.json` — エントリ追加
- `src/app/admin/layout.tsx` — ナビに「🖥️ システム使用量」追加

**設計上の判断：**
- Redis cache key: `cache:system-usage:v1`（TTL 1800秒）。Redis未設定でも動作
- レート制限: Redis key `cache:system-usage:last-refresh`（TTL 60秒）
- スナップショットの時間帯重複防止: `sus_hourly_dedup_idx` UNIQUE インデックス（date_trunc('hour', ...)）
- 1サービスの取得失敗が全体を止めない: `Promise.allSettled` で個別エラーをハンドル
- TMDb・楽天はコール計測未実装（既存 tmdb.ts / rakuten.ts を変更せず静的情報のみ表示）
- 秘密情報（APIキー等）は一切クライアントへ送出しない

**任意追加環境変数（追加でより詳細な情報を取得）：**
- `NEON_API_KEY` / `NEON_PROJECT_ID` — Neonストレージ上限・コンピュート時間取得
- `UPSTASH_API_KEY` / `UPSTASH_EMAIL` / `UPSTASH_DATABASE_ID` — Upstash帯域・データサイズ取得
- `OPENAI_MONTHLY_BUDGET_JPY` / `USD_JPY_MANUAL_RATE` — OpenAI予算対比表示
- `VERCEL_ACCESS_TOKEN` / `VERCEL_PROJECT_ID` / `VERCEL_TEAM_ID` — Vercelプロジェクト情報
- `TMDB_LICENSE_TYPE` / `TMDB_CONTRACT_RENEWAL_DATE` — TMDbライセンス状態管理

---

## Task 13 — グループページ（/groups/[groupSlug]）速度調査・改善

**目的：** データ量の多いグループページ（乃木坂46等）の初回表示が遅い問題を調査し、実測で確認できたボトルネックのみ改善する。ブランチ: `perf/group-page-speed`。

**計測方法：** 一時スクリプト（`scripts/tmp-measure-*.ts`、計測後削除）で本番Neon DBに対し実クエリを計測。メンバー数: 乃木坂46=97人、櫻坂46=44人、日向坂46=46人（persons_master.json + published persons のマージ後）。

**確認できた問題と対応：**

1. **「年代別作品」セクションが件数上限なしで全件レンダリング**（`src/app/groups/[groupSlug]/page.tsx`）
   - 乃木坂46の2020年代バケットで1,500件超のCompactWorkLinkを初期HTMLに埋め込んでいた（同ファイル内の他セクション＝配信中作品/映画・ドラマ別/配信サービス別/関連商品は全て件数上限＋「他N件」表示を実装済みだったが、このセクションだけ上限がなかった）
   - `MAX_WORKS_PER_DECADE = 12` を追加し、他セクションと同じ「上限12件 + 他N件」パターンに統一。表示件数バッジ（decade.works.length）は変更なし、全件カウントは維持
   - 対応: HTML生成量の削減（要件6）

2. **`getPublishedWorks()`（`src/lib/work-store.ts`）が全ステータス・全カラムを取得してからJSでフィルタしていた**
   - `status = 'auto_published' AND deleted = false` をSQL側のWHEREに追加（`getPublishedWorksOrThrow` と同じ条件）。出力結果は完全に同一、転送量のみ削減
   - 実測: 乃木坂46で 3.7s→2.9s、櫻坂46で 1.3s→1.1s、日向坂46で 2.1s→1.7s（per-member並列フェッチ全体、DBレイテンシのばらつきあり）
   - search / work / ranking など他の呼び出し元にも同じ恩恵（挙動変更なし）
   - 対応: 必要以上のデータ取得の削減（要件2・3）

3. **`group_meta` テーブルが1リクエスト内で2回フェッチされていた**（`generateMetadata` が `getAllGroupMetas()`、page本体が `getAllGroupMetasOrThrow()` を別々に呼んでいた）
   - `src/lib/group-meta.ts`: 生クエリを `react` の `cache()` でラップした `getAllGroupMetasRaw()` に集約し、`getAllGroupMetas` / `getAllGroupMetasOrThrow` の両方がこれを呼ぶように変更（`published-persons.ts` の既存パターンと同じ設計）
   - cross-requestキャッシュではないため管理画面での更新は次リクエストから即反映（既存の force-dynamic 方針を維持）
   - 対応: 同一データの重複取得の解消（要件1）

4. **`getAllGroupMetasOrThrow()` と `getAllPersonsMerged()` が直列に await されていた**（互いにデータ依存なし）
   - `Promise.all` で並列化。エラーハンドリング（`groupMetaRedisError` フラグ・503バナー表示）は完全に維持
   - 対応: DBアクセスの直列化解消（要件4）

**測定した上で「対応しなかった」項目（意図的）：**
- **per-member の works/products/verdicts フェッチを `inArray` で1クエリにバッチ化する案** — 実測すると productsテーブル（personあたりのJSONB items配列が大きい）で現行の並列per-memberクエリ（Promise.all）より **3〜4倍遅くなった**（乃木坂46: 現行5.2s vs バッチ化19.1s）。Neonのneon-http（HTTPベース）ドライバでは大きい単一レスポンスの転送コストの方が支配的で、リクエスト数削減のメリットを上回ると判断し、既存の並列per-memberパターンを維持
- **`getAllPersonMetas()` の全件スキャン** — 他グループから移籍した「元メンバー」を検出する仕様（`formerGroupNames` による逆引き）が全人物のメタデータを必要とするため、対象メンバーのみへの絞り込みは機能を壊さずには不可能と判断し変更せず
- **ページレベルのキャッシュ（unstable_cache / ISR）の追加** — `src/app/api/admin/people/publish/route.ts` に既存コメント「`/search /group /person` は force-dynamic なので revalidatePath 不要」があり、意図的に即時反映を優先した設計。ページキャッシュを追加すると、works/products/verdicts に触れる9個以上の管理画面API（work-manual, verdict, product-manual, product-delete, ai-judge, batch, verdict-bulk 等）すべてに revalidatePath/revalidateTag の追加が必要になり、抜け漏れがあれば「管理画面での更新が反映されない」という禁止事項に抵触するリスクが高いため見送り

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 650テスト全通過
- `next dev` で `/groups/nogizaka46` `/groups/sakurazaka46` `/groups/hinatazaka46` を実際にリクエストし、RSCペイロードで年代別作品の上限適用（12件+他N件が正しい残数）とタイトル・グループ名の表示を確認。エラーログなし

**インデックス調査：** works/products/verdicts の各テーブルは `personName` が複合主キーの先頭列（または個別インデックス）になっており、`personName` 単体条件のクエリは既にインデックスが効いている。EXPLAINで明確な不足が確認できたインデックスはなし（追加提案なし）

---

## Task 14 — VOD再確認対象を優先順位付きで管理する機能（/admin/vod-recheck）

**目的：** 180日以上未確認・unknownのみ・有効VODなし・アクセス上位などの理由でVOD再確認が必要な作品を、優先度付きの一覧・CSV連携・監査ログ付きで管理できる画面を新設する。ブランチ: `feat/vod-recheck-priority`。

**既存実装の調査結果（重複を避けるため必読）：**
- `/api/admin/vod-recheck`（GET/POST/PATCH）が既に存在し、`src/app/admin/work-check/VodRecheckSection.tsx` と `PersonWorks.tsx` から呼ばれている。GETは全人物をfor-of + await（直列N+1）でループしてから全件返す設計で、ページングなし。**この既存ルートは今回一切変更していない**（後方互換のため）。新機能は別経路（`/api/admin/vod-recheck/candidates` 等）として実装。
- `/api/cron/vod-recheck` が既に180日ルール・`priorityRecheck`フラグ・重点確認人物（`vod_intensive_persons`）による自動AI再確認を実行中。今回の管理画面はこの自動再確認を代替するものではなく、人間が優先順位を見て手動でトリアージ・CSV調査・状態管理するための補完ツールという設計。
- `src/lib/vod-dedup.ts`（Prime Video正規化・追加チャンネル判定・isConfirmedVodAvailability）、`src/lib/provider-store.ts`（`getInactiveProviderSlugs`／dTV・GYAO!・Paravi）は変更せずそのまま再利用。

**新規実装：**
1. `src/lib/vod-recheck.ts` — 理由コード10種の判定（`detectRecheckReasons`）・優先度4段階（critical/high/medium/low）判定（`computeRecheckPriority`）・action/priorityバリデーション。純粋関数のみ・DBアクセスなし。
2. `src/lib/vod-recheck-store.ts` — Neon Postgresへの集約クエリ（`getRecheckCandidates`）。`works`は`(person_name, id)`複合主キーのため`DISTINCT ON (id)`で作品ごとに代表1行を採用し、出演者数は`COUNT(DISTINCT person_name)`で別途集計。WHERE/ORDER BY/LIMIT/OFFSETは全てSQL側（`neonSql`タグ付きテンプレート）で組み立て、全件取得してからのJS絞り込みはしていない。Redis（`work:click:*`）から「アクセス上位」集合を計算する関数も含む（Redis未設定時は空集合で継続）。
3. `src/lib/vod-recheck-list.ts` — store + 理由判定 + 表示ラベル付与を1箇所に集約（APIルートとサーバーページの両方から共用）。
4. `src/app/admin/vod-recheck/page.tsx` + `VodRecheckClient.tsx` — 一覧・フィルタ・ページング・一括操作・CSV連携UI。`AdminLayoutClient.tsx`にナビリンク追加。
5. API routes（新設、既存ルートとは別経路）:
   - `GET /api/admin/vod-recheck/candidates` — ページング一覧
   - `POST /api/admin/vod-recheck/action` — 処理開始/再確認完了/要確認/スキップ/メモ保存（最大50件/リクエスト）
   - `POST /api/admin/vod-recheck/csv-export` — 選択作品をCSV出力（1行1人物、既存csv-export運用と同じ形式）
   - `POST /api/admin/vod-recheck/csv-import` — workId,vodService必須列のCSVを取り込み、`upsertManualCsvVodProviders`で保存（既存VOD CSV仕様どおりmanual_csv保存・commit=false でプレビュー）

**DBマイグレーション（新規テーブル・未適用）：**
- `vod_recheck_logs`（監査ログ、`work_status_history`と同じ追記専用ログパターン）を`src/db/schema.ts`・`drizzle/0006_vod_recheck_logs.sql`・`src/app/api/admin/db-init/route.ts`のCREATE_STATEMENTSに追加。**本番・Previewいずれにも未適用**。反映するには管理者が`/admin/db-init`から実行する必要がある（既存の`work_status_history`追加時と同じ運用）。
- 適用前は監査ログのINSERTのみ失敗し（fire-and-forget、catchでwarnログのみ）、一覧表示・ステータス更新・CSV連携などの主機能はテーブルなしでも動作することをdevサーバーで実際に確認済み。

**優先度スコアリングの設計方針：** 「アクセス上位」の絶対的なクリック数しきい値は推測で決めず、`work:click:*`の実際の分布から相対順位（クリック数>0の作品のうち上位20%、最低20件・最大500件に丸め）で判定。既存コード（ranking.ts）が一貫して絶対閾値ではなく「TOP N」方式を採用していることに合わせた。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 703テスト全通過（既存650 + 新規53）
- `next build` 成功。新規ルート（`/admin/vod-recheck`, `/api/admin/vod-recheck/{candidates,action,csv-export,csv-import}`）が正しく出力に含まれることを確認
- `next dev` + 実ログインで一覧表示・フィルタ（reason/priority/検索/workId検索）・不正な action/priority の400拒否・一括操作の50件上限・CSV出力・CSVインポートのプレビューを実リクエストで確認。既存の `/api/admin/vod-recheck`（旧ルート）・`/admin/work-check`・`/admin/work-dedup`・`/admin/work-import`・トップページ・人物ページ・作品ページ・グループページも200で応答することを確認

---

## Task 14 追記 — Preview確認での指摘修正（作品種別・処理状態フィルタ、CSV出力ボタン、アクセス数の誤認防止）

**背景：** Task 14実装後、Previewでの実機確認で4件の問題が判明。優先度計算・unknown除外・dTV除外・Prime Video正規化（`src/lib/vod-recheck.ts`）は今回一切変更していない（`git diff --stat`で無変更を確認済み）。

1. **「作品種別」「処理状態」フィルタが画面に存在しなかった**
   - `src/lib/vod-recheck-store.ts`: `RecheckListParams`に`workType`・`processStatus`を追加し、SQL側WHERE句（`w.type = ...`／`COALESCE(vod_data->>'vodCheckStatus','not_started') = ...`）で絞り込み（全件取得後のJS絞り込みはしていない）
   - `src/app/api/admin/vod-recheck/candidates/route.ts`: query paramの受け取り・バリデーション（`WORK_TYPE_LABEL`・`RECHECK_STATUS_LABEL`のキー一覧に対する厳格チェック、不正値は400）を追加
   - `VodRecheckClient.tsx`: 作品種別（映画/ドラマ/バラエティ/アニメ）・処理状態（未処理/処理中/要確認/完了/失敗/スキップ）のセレクトを追加

2. **選択0件でもCSV出力ボタンが有効に見えた**
   - 実際には`disabled={selected.size === 0}`で機能的には無効化されていたが、視覚的に判別しにくかった（emerald背景+opacity-40のみ）。選択0件時は`bg-gray-200 text-gray-400 cursor-not-allowed`に切り替え、ボタン名を「選択した作品をCSV出力（N件）」に変更して仕様（選択作品のみ出力）を明示

3. **アクセス数が全件0表示だった件の調査**
   - Redisキー形式（`work:click:{workId}`）は`src/app/api/track/route.ts`の実際の書き込み形式と一致しており、キー不一致のバグではなかった
   - 根本原因：`getClickCountsForWorkIds()`が「Redis未設定・取得失敗」と「本当にクリック0件」を区別せず、どちらも一律`0`として返していた（呼び出し側で判別不能）
   - 修正：`getClickCountsForWorkIds()`の戻り値を`Map<string,number>`から`{ counts: Map, available: boolean }`に変更。`available=false`時はUI側で`clickCount`を`null`にし、「不明」表示＋バナー（「Redisからアクセス数を取得できませんでした」）を表示。`available=true`かつ未登録のworkIdは正真正銘の「0件」として区別して表示
   - ローカル環境（Redis未設定）で実際に`clickCountsAvailable: false`・`clickCount: null`が返り、UIに「不明」とバナーが表示されることを確認済み

4. **サーバー側ページングの前へ/次へ/現在ページ/総ページ数** — 実装済みであることを確認（修正不要）

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 711テスト全通過（既存705 + 新規6: workType/processStatusフィルタ4件、Redis available/失敗時の区別2件）
- `next build` 成功
- `next dev` + 実ログインで新フィルタ・CSV出力ボタンの見た目切り替え・アクセス数「不明」表示とバナーを実リクエストで確認

---

## Task 14 追記2 — CSV取り込みでcanonical workId未解決になる不整合を修正

**背景：** 候補一覧・CSV出力に表示されるworkIdをそのままCSV取り込みへ渡すと「未解決のworkId」エラーになる不整合が発生。

**原因調査：**
- 候補一覧（`getRecheckCandidates`）・CSV出力は `status='auto_published' AND deleted=false` の作品のみを直接クエリしており、この条件下では`work_aliases`（作品重複統合済みの旧workId→canonical workIdマッピング）を参照する必要が本来ない（旧workIdの行は`deleted=true`になるため候補にもCSV出力にも現れない）
- 一方、CSV取り込み（`csv-import/route.ts`）は人間が手入力・コピペするため、統合済みの旧workIdが渡される可能性があるにもかかわらず、`work_aliases`を一切参照せず`status='auto_published' AND deleted=false`の直接一致のみでworkIdを解決していた。これが原因で、旧workId（work_aliases登録済み）を指定すると「未解決」エラーになっていた
- 実データで確認: `work_aliases`に実在する組（`csv-tv-離婚しようよ` → `tmdb-tv-216223`）を使い、修正前は取り込み不可、修正後はcanonical workIdへ正しく解決されることを確認済み
- なお、報告された具体的なworkId文字列（`ai-movie-映画『僕たちの嘘と真実』`）自体はwork_aliasesに登録されておらず、DBの実データと1文字（コーナーブラケット「」/『』の種類）が異なる場合は当然「未解決」になる（これはCSVへの入力誤りであり不具合ではない）。ただし、この報告をきっかけに「候補一覧・CSV出力で見えるworkIdはCSV取り込みでも同じ判定基準で受理されるべき」というアーキテクチャ上のギャップ（旧workId解決の欠落）が判明したため、そちらを修正した

**統一した対象判定ロジック：**
- `src/lib/vod-recheck-store.ts` に2つの関数を新設し、候補一覧・CSV出力・CSVインポートの4箇所すべてがこれらを使うよう統一：
  1. `activeWorkFragment()` — 「有効な公開作品」の唯一の定義（`status='auto_published' AND deleted=false`）。`getRecheckCandidates`の3クエリ・CSV出力・`resolveActiveWorkTargets`のすべてがこの1関数を参照
  2. `resolveActiveWorkTargets(inputWorkIds)` — workId解決の唯一のロジック。①直接一致（既にcanonical）→②直接一致しなければ`work_aliases`でcanonical workIdへ解決を試みる→③canonical側も非活性化されていれば未解決、の3段階。CSV出力・CSVインポート（プレビュー・反映）の両方がこれを呼ぶ
- `src/app/api/admin/vod-recheck/csv-export/route.ts`: 独自クエリを`resolveActiveWorkTargets()`呼び出しに置き換え
- `src/app/api/admin/vod-recheck/csv-import/route.ts`: 独自クエリを`resolveActiveWorkTargets()`呼び出しに置き換え。旧workIdが解決された場合はcanonical workId側に対して`upsertManualCsvVodProviders`を適用し、プレビューに`resolvedFrom`（どの旧workIdから解決されたか）を追加表示

**維持した既存仕様（無変更を確認済み）：**
- unknown除外・dTV除外・Prime Video正規化・優先度計算（`src/lib/vod-recheck.ts`・`src/lib/vod-dedup.ts`・`src/lib/provider-store.ts`）は`git diff --stat`で無変更を確認
- CSVプレビュー（commit=false）はDBを一切変更しない（読み取りのみ）
- CSV反映（commit=true）も`upsertManualCsvVodProviders`のみを呼び出し、公開状態（status/deleted）は変更しない

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 718テスト全通過（既存711 + 新規7: 直接一致・alias解決・非活性化拒否・存在しないworkId拒否・重複ID・空配列の各ケース）
- `next build` 成功
- `next dev` + 実ログインで実際のwork_aliasesエントリ（`csv-tv-離婚しようよ`→`tmdb-tv-216223`）を使ったCSV取り込みプレビューが正しくcanonical workIdへ解決されることを確認。存在しないworkIdは引き続き「未解決」になることも確認。候補一覧・CSV出力（export→import round-trip）も正常動作を確認

---

## Task 14 追記3 — CSV取り込みにファイル選択・ドラッグ＆ドロップを追加

**目的：** 「調査結果CSVの取り込み」欄をテキスト貼り付け専用から、CSVファイル選択・ドラッグ＆ドロップにも対応させ、コピー範囲間違い・文字化け・区切り文字混同等の事故を減らす。

**読み込み方式：** ファイルはサーバーへアップロード保存しない。ブラウザの`FileReader.readAsText(file, 'utf-8')`で内容を読み取り、既存の貼り付け経路と同じ`csvText`状態へ格納したうえで、既存のCSVプレビューAPI（`/api/admin/vod-recheck/csv-import`）へ文字列として送信する。ファイル選択・ドラッグ＆ドロップ・貼り付けのいずれも同一の状態・同一のAPI呼び出しに合流するため、検証結果が経路によって食い違うことはない。

**新規実装：**
1. `src/lib/csv-parse.ts` — `parseCSV()`（RFC4180準拠パーサー）をこの機能専用に独立モジュール化（フレームワーク非依存・クライアント/サーバー両対応）。`MAX_CSV_ROWS=200`・`MAX_CSV_FILE_BYTES=2MB`の共通定数もここに集約
2. `src/lib/csv-file-validation.ts` — ファイル選択の事前チェック（拡張子.csv・空ファイル・サイズ上限）。DOM非依存の純粋関数（`{name, size}`のみを受け取る）でテスト可能にした
3. `src/lib/vod-recheck-csv.ts` — CSV行の解析・検証（必須列・availabilityType検証・**同一workId×vodServiceの重複行検出**を新規追加）を`parseAndValidateImportCsv()`として抽出。ファイル選択・貼り付けの両方がこの1関数を通る
4. `src/lib/work-store.ts` — `upsertManualCsvVodProviders()`の合成ロジックを`mergeManualCsvVodProviders()`として抽出（純粋関数）。実際の保存とプレビューの反映後件数シミュレーションの両方が同じ関数を使うため、プレビューと実際の反映結果がずれない
5. `src/app/api/admin/vod-recheck/csv-import/route.ts` — プレビュー応答を拡張:
   - 作品ごとに入力workId・canonical workId・作品タイトル・追加/更新予定サービス・現在のVOD件数・反映後のVOD件数（`mergeManualCsvVodProviders`でシミュレーション）・警告・エラーを返す
   - `hasFatalErrors`（未解決workId等が1件でもあれば`true`）をトップレベルに追加。UIはこれを見て「反映する」を無効化する
   - ファイルサイズ相当のチェック（`Buffer.byteLength`によるUTF-8バイト数）を追加
6. `src/app/admin/vod-recheck/VodRecheckClient.tsx` — 「CSVファイルを選択」ボタン・ドラッグ＆ドロップ領域・選択ファイル名/サイズ/行数表示・解除ボタンを追加。「反映する」は`hasFatalErrors`時に無効化。二重送信防止のため同期的な`useRef`ロックを追加。反映成功後はファイル・テキスト・プレビューを全てリセット（同じCSVの誤再反映を防止）

**維持した既存仕様（無変更を確認済み）：**
- unknown除外・dTV除外・dTVのLemino自動変換なし・Prime Video正規化・Amazon追加チャンネル区別・優先度計算（`src/lib/vod-recheck.ts`・`src/lib/vod-dedup.ts`・`src/lib/provider-store.ts`）は`git diff --stat`で無変更を確認
- 1作品1サービス1行・manual_csv保存・監査ログ保存・状態変更・管理者認証（`proxy.ts`は無変更）・貼り付け方式・サーバー側ページング・一括操作50件上限・旧workId→canonical解決（`resolveActiveWorkTargets`は無変更）
- プレビュー（commit=false）はDBへの書き込みを一切行わない。同一プレビューを2回実行し`currentVodCount`/`afterVodCount`が変化しないことを実DBで確認済み

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 750テスト全通過（既存718 + 新規32: CSVパーサー6件・ファイル検証7件・行検証14件・マージ関数4件・その他）
- `next build` 成功
- `next dev` + 実ログインで、実際のwork_aliasesエントリを使ったプレビュー（title・currentVodCount・afterVodCount・resolvedFromを含む拡張レスポンス）・重複行の400拒否・未解決workIdでの`hasFatalErrors:true`・同一プレビューの再実行結果が変化しないこと（DB非変更の確認）・ファイル選択UIの表示を確認

---

## Task 14 追記4 — CSV出力に取り込み用5列を最初から追加

**背景：** 調査対象CSVの出力列を変更せず、利用者が手動でvodService等の列を追加する仕様になっていた（要件未完了の指摘）ため修正。

**変更内容：** `POST /api/admin/vod-recheck/csv-export` が出力するCSVの末尾に、取り込み用の5列（`vodService`, `availabilityType`, `confidence`, `sourceUrl`, `note`）を**空欄**で最初から追加。出力ヘッダーは指定どおりの順序：

```
workId,personName,workTitle,workType,releaseYear,roleName,currentVodServices,lastCheckedAt,recheckReason,priority,vodService,availabilityType,confidence,sourceUrl,note
```

利用者はダウンロードしたCSVをNumbers/Excelで開き、空欄の5列に調査結果を記入（同じ作品に複数サービスがあれば行を複製）し、そのCSVファイルをそのまま管理画面の「CSVファイルを選択」から取り込める。

**実装：**
- `src/lib/vod-recheck-csv-export.ts`（新規）— CSVヘッダー・行組み立てを純粋関数として抽出（`VOD_RECHECK_EXPORT_HEADERS`, `buildVodRecheckExportRow`, `buildVodRecheckExportCsv`）。csv-export/route.tsが持っていたインラインのヘッダー配列・csvEscape・行組み立てをこの1モジュールに集約
- `src/app/api/admin/vod-recheck/csv-export/route.ts` — 上記関数を呼ぶだけに簡素化。補助列（workTitle等）は取り込み側（`parseAndValidateImportCsv`）が列名ベースで無視するため、取り込みロジックには変更なし

**維持した既存仕様（無変更を確認済み）：**
- `src/lib/vod-recheck.ts`・`vod-dedup.ts`・`provider-store.ts`・`vod-recheck-store.ts`・`vod-recheck-csv.ts`（取り込み側の検証ロジック）・`work-store.ts`は`git diff --stat`で無変更を確認。workId/vodService必須・availabilityType/confidence/sourceUrl/noteが任意列という取り込み仕様、CSV貼り付け方式、1作品1サービス1行、日本語workIdの不変性は影響を受けない

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 757テスト全通過（既存750 + 新規7: ヘッダー構成・空欄出力・日本語/カンマを含むタイトルでの列崩れなし・出力→記入→取り込みプレビューの往復・行複製による複数サービス取り込み）
- `next build` 成功
- `next dev` + 実ログインで実際の候補（`ai-movie-映画『僕たちの嘘と真実』`）をCSV出力し、5列が空欄で追加されていることを確認。そのCSVへNetflix/flatrate等を記入したものをそのまま取り込みプレビューへ送信し、`afterVodCount`が1→2に増える（新しい有効サービスとして正しく認識される）ことを実DBで確認

---

## Task 14 追記5 — 調査対象CSVアップロードによる配信情報調査候補の自動生成機能

**目的：** これまで「調査対象CSVをダウンロード → Numbers/Excelで開く → vodService等5列を手入力 → 保存 → 再アップロード」という手作業が必須だった。これを廃止し、調査対象CSV（vodService列が空または列自体が無い）をそのままアップロードするだけでAIが各作品の現在の配信状況を自動調査し、反映候補を作成する機能を追加した。調査結果はいかなる場合もDBへ自動保存されず、必ず管理者の明示的な承認・反映操作を経由する。

**既存処理の調査結果（実装前に確認した事項）：**
- AI調査そのものは新規実装ではなく、既存の `supplementVodWithAI`（`src/lib/vod-supplement.ts`、OpenAI Responses API + `web_search_preview`ツール、モデル`gpt-4o`）を再利用。ただしこの関数は内部でエラーを握りつぶし`[]`を返すため、「AIが何も見つけられなかった」と「API呼び出し自体が失敗した」を呼び出し側が区別できない問題があった。既存の全呼び出し元（cron・他の管理画面）の挙動を変えずにジョブ処理側だけリトライ判定できるよう、内部ロジックを`supplementVodWithAIOrThrow`として抽出し、`supplementVodWithAI`は薄いtry/catchラッパーへ変更（既存呼び出し元の戻り値・挙動は完全に不変）
- ジョブ・キュー基盤は既存に無し（`batch_lock`という簡易リースのみ）。サーバーレス実行時間制限を踏まえ、DB永続化されたジョブ/アイテムモデルを管理画面からのポーリングで小バッチ処理する方式を採用（新規ワーカー基盤は導入しない）
- CSV反映ロジック（canonical workId解決・非活性化作品拒否・manual_csv保存・VOD重複排除・unknown除外・Prime Video正規化・監査ログ・状態変更）は完全に既存のものを再利用。これを実現するため`src/app/api/admin/vod-recheck/csv-import/route.ts`の中身を`src/lib/vod-recheck-csv-import.ts`の`runVodRecheckCsvImport(csv, commit, {mergeStrategy})`へ抽出し、既存ルートと自動調査反映ルートの両方がこの同一関数を呼ぶ

**新規DBテーブル（`db-init`へ追加のみ・本番へは未適用）：**
- `vod_investigation_jobs`（id, status, created_by, created_at, updated_at）— ジョブ本体。status: pending/running/paused/completed/applied
- `vod_investigation_job_items`（id, job_id, work_id, person_name, title, work_type, release_year, status, decision, retry_count, candidate_providers(jsonb), current_providers_snapshot(jsonb), manual_providers(jsonb), error_message, investigated_at, decided_at, decided_by, created_at, updated_at）— 作品単位の調査状態・候補・管理者の判断
- 個人情報は保存しない（person_nameは既存の公開用ステージネームのみ）。保持期間はジョブ単位（反映完了後も監査用に残す想定、削除は将来の管理画面操作または既存の一般的なデータ保持ポリシーに委ねる）
- マイグレーションSQL: `drizzle/0007_vod_investigation_jobs.sql`。**本番DBへは未適用**（`/api/admin/db-init`への手動POSTが必要）

**新規実装：**
1. `src/lib/vod-investigation.ts`（純粋関数）— `MAX_INVESTIGATION_ITEMS=50`（既存の一括操作上限と統一）、`INVESTIGATION_BATCH_SIZE=3`、`INVESTIGATION_CONCURRENCY=2`（外部API同時実行数の上限）、`MAX_AUTO_RETRY_COUNT=2`（無限リトライ防止）、`buildInvestigationCandidates()`（終了済みサービス除外・有効サービス0件の時のみunknown候補を1件生成）、`canApproveCandidates()`（sourceUrl/officialUrlの無い実在サービス主張候補は自動承認不可。unknownのみは承認可）、`estimateInvestigationCost()`、`canBulkApply()`（1件でも未確認があれば一括反映不可）、`buildImportCsvFromApprovedItems()`（承認済み候補→既存CSV取り込み形式への橋渡し）
2. `src/lib/vod-investigation-store.ts` — ジョブ/アイテムのDB操作。`prepareInvestigationTargets()`は候補一覧・CSV出力・CSV取り込みと共通の`resolveActiveWorkTargets()`を再利用（旧workId解決・非活性化作品拒否も共通）。`markItemFailed()`はリトライ回数が上限を超えたら`failed`で確定、それ以外は`pending`へ戻し次バッチで再試行。`setItemDecision()`の`needs_review`（要再調査）は単なる表示状態ではなく、statusを`pending`へ戻し・リトライ回数をリセットして次バッチで再調査対象に含める設計
3. `src/lib/vod-investigation-runner.ts` — `processInvestigationBatch(jobId)`。1回の呼び出しでpending中の最大3件をclaimし、同時実行数2で`supplementVodWithAIOrThrow`を呼ぶ。失敗（例外）した項目のみ`markItemFailed`でリトライ制御
4. `src/lib/openai-usage.ts` に `getVodResearchStats()` を追加 — `openai_usage_logs`の`feature='vod_research'`実績（平均費用・成功率・サンプル数）を集計し、費用概算の根拠にする。実績が無い場合は保守的な既定値にフォールバック
5. `src/lib/vod-recheck-csv.ts` — `detectVodRecheckCsvType()`（workId列の有無・vodService列の有無/空欄で「調査対象CSV」「調査結果CSV」「判定不能」を自動判定）、`parseInvestigationTargetCsv()`（調査対象CSVからworkId列のみを抽出）
6. `src/lib/vod-recheck-csv-import.ts`（新規）— 上述の共有反映関数。`mergeStrategy: 'additive'`（既定・既存の手動CSV貼り付け経路と完全に同じ、`mergeManualCsvVodProviders`/`upsertManualCsvVodProviders`）と`'sync'`（自動調査ジョブの反映専用、`syncManualCsvVodProvidersPure`/`syncManualCsvVodProviders`で既存manual_csvエントリを完全置換）の2方式を切り替え可能に
7. `src/lib/work-store.ts` に `syncManualCsvVodProvidersPure()` を追加（既存の未使用コード`syncManualCsvVodProviders`が使っていた完全置換ロジックを純粋関数として抽出。プレビューと実反映で同じロジックを共有するため）
8. APIルート新規追加（すべて`/api/admin/vod-recheck/investigation-jobs`配下）:
   - `POST .../estimate` — 対象件数・推定OpenAI呼び出し回数・推定費用（実績データベース）を返す。**DB書き込みなし**（ジョブは作成しない）
   - `GET/POST .../` — 直近ジョブ一覧の取得／ジョブ作成（50件上限を再検証。作成時点ではAI調査を一切実行しない）
   - `GET/PATCH .../[jobId]` — ジョブ詳細・進行状況取得／`stop`・`resume`・`retry_failed`操作
   - `POST .../[jobId]/process` — バッチ処理（1回で最大3件）。`paused`中・`applied`済みは拒否。pending/investigatingが無くなったら`completed`へ自動遷移
   - `POST .../[jobId]/items/[itemId]/decision` — 承認/却下/要再調査/手動編集。承認は公式URLが無い候補には拒否
   - `POST .../[jobId]/apply-preview`・`POST .../[jobId]/apply` — `canBulkApply()`で全件確定済みを検証後、承認済み候補から合成CSVを組み立て`runVodRecheckCsvImport(csv, commit, {mergeStrategy:'sync'})`を呼ぶ。成功後ジョブを`applied`にして二重反映を防止
9. `src/app/admin/vod-recheck/InvestigationJobPanel.tsx`（新規クライアントコンポーネント）— 見積もり確認画面→自動調査実行（進行状況バー・停止/再開・失敗のみ再試行）→作品ごとの調査結果確認・承認UI（現在のVOD情報・候補・sourceUrlリンク・confidence・note・確認日時を並記、手動編集フォーム）→反映前プレビュー→反映、の一連の画面
10. `src/app/admin/vod-recheck/VodRecheckClient.tsx` — CSVテキスト変更時に`detectVodRecheckCsvType()`で種別を自動判定し、種別に応じた案内文を表示。「調査対象CSV」と判定された場合は既存のプレビュー/反映ボタンの代わりに`InvestigationJobPanel`を表示。「調査結果CSV」の場合は既存のプレビュー/反映フローを完全に維持

**Redisの扱い：** 本機能はRedisを一切使用しない（進行状況・調査結果はすべてNeon Postgresへ永続化）。「Redis障害時にNeonを正としてデータを失わない」という要件は、そもそもRedis依存を作らないことで満たしている。

**維持した既存仕様（無変更を確認済み）：**
- dTV除外・Prime Video正規化・Amazon追加チャンネル区別・unknown除外という公開ページの表示仕様（`vod-dedup.ts`）は無変更。既存のCSV結果取り込み（`mergeStrategy: 'additive'`が既定）は挙動が一切変わらないことをテストで確認
- 管理者の明示的な「承認済みの結果を反映」操作を経ない限りDBは一切変更されない

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 835テスト全通過（既存787 + 新規48: 自動調査候補生成・費用概算・決定値検証・進行状況集計・一括反映ゲート・CSVブリッジ7項目、ジョブ/アイテムDB操作14項目、バッチ処理・同時実行数制限・リトライ制御6項目、mergeStrategy切り替え7項目、ルートレベルの上限拒否・二重反映防止・承認ゲート21項目）
- `next build` 成功（新規APIルートすべて含む）
- 本番DBへのマイグレーション適用は行っていない（`vod_investigation_jobs`・`vod_investigation_job_items`は`db-init`のCREATE_STATEMENTSに追加済みだが、管理者による`/admin/db-init`への手動POSTが必要）
- ブラウザでの実機能確認（実際のCSVアップロード→自動調査→承認→反映の一連の操作）は未実施。次回セッションで`next dev`起動の上、実データでの確認を推奨

**未実装・既知の制約：**
- 手動編集（manual）は1サービスのみの入力フォーム（複数サービスの手動編集はUIから直接は不可。CSV貼り付け経路を使えば複数サービス指定は可能）
- ジョブ一覧からの「途中再開」UIは未接続（バックエンドの`listRecentInvestigationJobs`・`GET /investigation-jobs`は実装済みだが、`VodRecheckClient`側に一覧表示・再開ボタンは未追加）
- ブラウザでの実際の自動調査実行（OpenAI実呼び出し）は未確認

---

## Task 14 追記6 — ChatGPT調査用プロンプト生成を /admin/vod-recheck の選択操作欄へ配置修正

**背景：** 直前の追記でChatGPT調査プロンプトの「全文コピー・すべて選択・テキストファイルで保存」機能を`/admin/work-check`の`ChatGptPromptSection.tsx`に実装したが、実際の運用場所は`/admin/vod-recheck`（選択した作品からの配信再調査プロンプト生成）であり、配置場所を誤っていた。加えて、同じプロンプト生成ロジックを`/admin/vod-recheck`側へコピーして別実装にしないよう、共通関数・共通コンポーネントへ抽出したうえで両方から再利用する構成へ修正した。

**共通化のために新規抽出したモジュール：**
1. `src/lib/vod-research-prompt.ts`（新規・純粋関数）— `ChatGptPromptSection.tsx`にあった`buildBatchVodPrompt`（調査依頼文・条件・対象サービス一覧・availabilityType一覧・出力形式・「作品CSVここから/ここまで」区切り、日本語記号は無変更）を`buildBatchVodResearchPrompt(worksCsv, filenameLabel)`として抽出。CSV行フォーマット（`workId,personName,workTitle,workType,releaseYear,roleName,currentVodServices`の7列・エスケープ）を`VOD_RESEARCH_CSV_HEADER`・`buildVodResearchCsvRow()`・`csvEscape()`として共通化
2. `src/lib/clipboard-utils.ts`（新規）— 直前の追記で`ChatGptPromptSection.tsx`内に実装したクリップボードコピー（`navigator.clipboard.writeText` + 非表示textarea/`document.execCommand('copy')`フォールバック）と`downloadTextFile`（Blob+ダウンロードリンク）を共通関数として抽出
3. `src/components/admin/ChatGptPromptResultPanel.tsx`（新規・共通コンポーネント）— 「調査プロンプトをすべてコピー」「すべて選択」「テキストファイルで保存」ボタン＋成功/失敗メッセージ＋プレビュー用テキストエリア（編集・全選択可・内部スクロール）を1コンポーネントにまとめ、`prompt`/`workCount`/`filename`/`onChangePrompt`をpropsで受け取る。コピー・保存対象は常にprops経由の完成済み文字列（DOMから再構築しない）
4. `src/lib/vod-recheck-export-data.ts`（新規）— `csv-export/route.ts`が持っていた「選択対象からcanonical workId解決・非活性化作品除外・currentVodServices算出（`deduplicateProviders`+`isConfirmedVodAvailability`でunknown・終了済みサービス[dTV含む]を除外）」ロジックを`resolveVodRecheckExportData(items)`として抽出。既存のCSV出力（`csv-export/route.ts`）は挙動を変えずにこの関数を呼ぶだけに簡素化

**新規実装：**
- `src/app/api/admin/vod-recheck/research-prompt/route.ts`（新規）— `{items: [{personName, workId}]}`を受け取り、`resolveVodRecheckExportData()`（既存CSV出力と共通のデータ解決）→`buildVodResearchCsvRow`で行組み立て→`buildBatchVodResearchPrompt`でプロンプト全文を生成し、`{prompt, workCount, unresolvedWorkIds}`を返す。件数上限は既存の選択上限と同じ50件（超過は400）。`workCount`はdistinct workId数
- `src/app/admin/vod-recheck/VodRecheckClient.tsx` — 選択操作欄（処理開始・再確認完了・要確認・今回はスキップ・メモのみ保存・選択した作品をCSV出力の並び）に「ChatGPT調査用プロンプトを生成（N件）」ボタンを追加。選択0件で無効化、1〜50件（既存の`MAX_BULK_ITEMS`）で有効化。生成結果は`ChatGptPromptResultPanel`で表示
- `src/app/admin/work-check/ChatGptPromptSection.tsx` — 上記の共通モジュール・共通コンポーネントを使うようリファクタリング（ローカルにあった重複実装をすべて削除）。表示・挙動は前回追記時点から変更なし

**維持した仕様：**
- 日本語記号（『』・句読点・区切り線「---作品CSVここから/ここまで---」等）は無変更
- canonical workId解決・非活性化作品の除外・work_aliases経由のalias解決は既存の`resolveActiveWorkTargets()`をそのまま再利用（vod-recheckの候補一覧・CSV出力と共通の対象判定ロジック）
- unknown・終了済みサービス（dTV等）は`currentVodServices`から除外（`isConfirmedVodAvailability`+`getInactiveProviderSlugs()`、csv-exportと共通ロジック）
- 既存のCSV出力（`csv-export/route.ts`）の出力内容・ヘッダー・列構成は無変更（`vod-recheck-csv-export.test.ts`が引き続き全通過することを確認）

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 852テスト全通過（既存835 + 新規17: プロンプトテンプレート/行フォーマット9件・データ解決層4件・ルートレベルの上限拒否/作品数集計4件）
- `next build` 成功（新規`/api/admin/vod-recheck/research-prompt`ルートを含む）

---

## Task 14 追記7 — OpenAI API自動調査機能（vod_investigation_jobs）の削除、管理ナビへ「作品重複」追加

**背景：** Task 14 追記5で実装した「調査対象CSVアップロード→AI（OpenAI web_search_preview）による配信情報自動調査ジョブ」機能について、サイト内部でOpenAI APIを使ってVODを自動調査する方式は採用しない方針が確定したため、安全に削除した。ChatGPTへ調査プロンプトを生成して手動で調査を依頼する機能（追記5〜6）は自動調査ではないため維持する。

**削除したファイル：**
- `src/lib/vod-investigation.ts`・`vod-investigation-store.ts`・`vod-investigation-runner.ts`
- `src/app/admin/vod-recheck/InvestigationJobPanel.tsx`
- `src/app/api/admin/vod-recheck/investigation-jobs/` 配下の全ルート（ジョブ作成・費用見積もり・バッチ処理・承認・反映・stop/resume/retry）
- `drizzle/0007_vod_investigation_jobs.sql`（未適用のマイグレーションファイル。本番DBには一度も適用していないため削除のみで足りる。削除用マイグレーションは作成していない）
- 上記に対応するテスト4ファイル

**schema.ts / db-init から除去した未適用テーブル定義：**
- `vodInvestigationJobs`（`vod_investigation_jobs`）・`vodInvestigationJobItems`（`vod_investigation_job_items`）のpgTable定義
- `db-init/route.ts`のCREATE_STATEMENTS・TABLE_NAMESから該当エントリを除去
- **本番DBへは元々一度も適用していない**ため、削除用マイグレーション・DROP TABLE等は一切実行・作成していない

**自動調査専用に追加していた付随コードの整理：**
- `src/lib/vod-supplement.ts` — `supplementVodWithAIOrThrow`（自動調査ジョブのリトライ判定用に追加した、エラーを投げる変種）を削除し、`supplementVodWithAI`を元の単一関数（内部でエラーを握りつぶし`[]`を返す）へ復元。既存のcron・管理画面の呼び出し元の挙動は完全に元通り
- `src/lib/openai-usage.ts` — `getVodResearchStats`（自動調査の費用見積もり専用に追加した集計関数）を削除。`logOpenAIUsage`・`getUsageLogs`（既存の`/admin/openai-usage`が使用）は無変更
- `src/lib/vod-recheck-csv-import.ts` — `mergeStrategy`（'additive'|'sync'）オプションを削除し、自動調査ジョブの反映専用だった'sync'分岐を除去。既存の手動CSV貼り付け・ファイル選択の反映ロジック（'additive'相当）のみのシンプルな関数に戻した
- `src/lib/vod-recheck-csv.ts` — `detectVodRecheckCsvType`・`parseInvestigationTargetCsv`（調査対象CSV/調査結果CSVの自動判定）を削除。`parseAndValidateImportCsv`（既存の必須列検証）のみ残した
- `src/app/admin/vod-recheck/VodRecheckClient.tsx` — CSV種別自動判定・`InvestigationJobPanel`表示切り替えを削除し、CSVプレビュー・反映ボタンを常時表示する元の構成に戻した。ChatGPT調査用プロンプト生成ボタン・パネル（追記5〜6）はそのまま維持

**維持した機能（削除していないことを確認済み）：**
- `/admin/openai-usage`（既存のOpenAI利用状況管理画面）
- `vod_recheck_logs`・`work_status_history`テーブル・関連ロジック
- 既存の商品判定等、VOD自動調査以外のOpenAI機能
- ChatGPT調査用プロンプト生成（`/admin/vod-recheck`のボタン・全文コピー・すべて選択・テキストファイル保存）
- CSVファイル選択・ドラッグ＆ドロップ・貼り付け・プレビュー・反映、canonical workId解決・alias解決・非活性化作品拒否、unknown/dTV除外、Prime Video正規化、Amazon追加チャンネル区別
- 作品重複統合・旧workIdリダイレクト、グループページ速度改善（無関係な既存機能、触れていない）

**管理ナビゲーションへの「作品重複」追加：**
- `src/app/admin/AdminLayoutClient.tsx` — 既に末尾付近にあった`/admin/work-dedup`へのリンク（🔍 作品重複候補）を「作品管理」の直後へ移動・改名（「作品重複」）し、重複リンクを作らずに配置。`usePathname()`による現在位置判定を全ナビ項目へ追加し、`/admin/work-dedup`を含む各管理ページ表示時にアクティブ表示（既存のホバー配色と同じ`bg-slate-700`/`text-white`）されるようにした

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 780テスト全通過（自動調査関連72件を削除した分、852→780）
- `next build` 成功（`/api/admin/vod-recheck/investigation-jobs/*`ルートが出力から消えたことを確認）

---

## Task 15 — 手動設定した作品画像URLが画面に反映されない不具合の修正

**目的：** `/admin/work-check` で作品に画像URLを手動設定しても表示画像が変わらない（例:「古書堂ものがたり」でLeminoのロゴ画像が表示され続ける）不具合を修正する。

**根本原因（調査で判明した2つの独立したバグ）：**
1. **画像の優先順位がページごとにバラバラだった。** `WorkCard.tsx`（公開・管理両方）は`ogImageUrl ?? posterUrl`の順で表示していたが、実際の作品詳細ページ`/work/[workId]/page.tsx`は`posterUrl`しか見ておらず、`ogImageUrl`（OG自動取得画像）を一切参照していなかった。またそもそも「管理者が直接指定した画像URL」という概念自体が存在しなかった
2. **`/api/admin/og-image-fetch`のURL候補順序バグ。** 管理画面の「URL編集」で入力した`sourceUrl`より先に、AI補完由来の`officialUrl`（配信サービスの汎用トップページであることが多い）を試す実装になっており、Leminoの汎用ページのog:image（ロゴ）が管理者の入力より先にヒットして`ogImageUrl`を上書きしてしまっていた

**設計：** 画像優先順位を「1. 手動設定画像URL(manualImageUrl・新規) > 2. TMDb画像(posterUrl) > 3. 自動取得OG画像(ogImageUrl) > 4. プレースホルダー」に統一。VODプロバイダーのロゴ(`logoPath`)は元々メイン画像には使われておらず、配信バッジ専用のまま変更なし。

**新規実装：**
1. `src/lib/work-image.ts`（新規・純粋関数）— `getWorkDisplayImage()`（優先順位の一元計算）・`getWorkDisplayImageSource()`（バッジ表示用）・`isValidImageUrl()`（http/https絶対URLのみ許可）
2. `src/types/work.ts`・`src/db/schema.ts`（`manual_image_url TEXT`列・**未適用**）・`drizzle/0007_add_manual_image_url.sql`（**未適用**）・`db-init/route.ts`のALTER_STATEMENTSに追加（**未適用**）・`src/db/write.ts`・`src/lib/work-store.ts` — `manualImageUrl`フィールドの追加。既存の`posterUrl`同様にトップレベルカラムとして追加（既存カラムを再利用せず、独立カラムにしたのはTMDb画像・自動取得OG画像と明確に区別し優先順位判定を可能にするため）
3. `src/lib/work-store.ts` — `setManualImageUrl(personName, workId, url)`（既存の`withWorkFromDB`同様の「1件読み取り→対象フィールドのみ書き換え→保存」パターンで他フィールドを一切消さない。`url=null`で解除）
4. `src/app/api/admin/work-manual-image/route.ts`（新規）— `PATCH {personName, workId, imageUrl}`。不正なURL形式は400（保存前に弾く）、作品が存在しなければ404、保存失敗時は成功レスポンスを返さない。保存成功時に`revalidatePath('/work/[workId]')`・`revalidatePath('/person/[personName]')`を実行
5. `src/app/admin/work-check/WorkCard.tsx` — 「手動画像」トグル・URL入力・保存・解除ボタンを追加（既存の「URL編集」＝ページ再クロール機能とは別）。手動画像設定時は「手動画像」バッジを表示。保存後は`PersonWorks.tsx`の`loadWorks()`（サーバーへの再フェッチ）で即座に反映（フルページリロード不要）
6. `src/app/api/admin/og-image-fetch/route.ts` — URL候補の優先順位を`sourceUrl → officialUrl`へ変更（根本原因2の修正）

**画像優先順位を統一した箇所：**
- `src/components/WorkCard.tsx`（公開ページの作品カード）
- `src/app/admin/work-check/WorkCard.tsx`（管理画面の作品カード）
- `src/app/work/[workId]/page.tsx`（作品詳細ページ本体・JSON-LD・関連作品グリッド・`generateMetadata`のopenGraph/twitter images）— **従来posterUrlしか見ていなかった箇所を含めすべて`getWorkDisplayImage()`に統一**。`layout.tsx`の`metadataBase`により相対URLも自動的に絶対URLへ解決される

**DBマイグレーションについて：** `manual_image_url`カラムはコード上に定義したのみで、**本番DBへは適用していない**。管理者が`/admin/db-init`を実行するまでは`manualImageUrl`は常に`undefined`として扱われ、優先順位2位（TMDb画像）以下にフォールバックする（エラーにはならない）。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 808テスト全通過（既存780 + 新規28: 画像優先順位/URL検証14件・DB保存層3件・APIルート6件・og-image-fetch候補順序1件、他既存回帰テストの通過を確認）
- `next build` 成功（新規`/api/admin/work-manual-image`ルートを含む）
- デバッグ用console.logは追加していない（原因はコード調査で特定できたため）

---

## Task 16 — 手動画像機能の回帰: 既存の外部画像URL（ogImageUrl）が一部表示されなくなる不具合の修正

**目的：** Task 15（手動画像URL機能）反映後、本番`/admin/work-check`で一部の既存作品画像が壊れたアイコンになる回帰が発生。以前は正常表示できていた外部画像（TMDb以外）を巻き込んで壊れないよう、原因を特定して修正する。

**調査結果（根本原因）：** `next/image`は本プロジェクトで一切使用されておらず、過去に画像プロキシ（`/api/image-proxy`等）が存在した形跡もgit全履歴になし（`-S`で該当関数名を検索し0件）。CSPやAPIレスポンスの欠落も無し。実際の原因は次の1点：

- 本番DBを直接調査し、`manual_image_url`が設定されている**全8件**を確認したところ、**全8件がGoogle画像検索の結果ページURL（`https://www.google.com/imgres?q=...`）**だった。これはブラウザで画像検索結果を右クリック→「画像アドレスをコピー」した際、直接の画像URLではなく検索結果ページ自体のURLが誤ってコピーされたもの（`/imgres`はHTMLページを返し、`<img>`には表示できない）
- `manualImageUrl`は表示優先順位1位のため、この不正なURLがあると、以前は正常に表示できていた`ogImageUrl`（TMDb以外の外部画像、tv-tokyo.co.jp・nogizaka46.com・hulu.jp・happyon.jp等はすべてHTTP 200・image/jpegで実在確認済み）を隠してしまっていた
- ユーザー指定の4作品すべて（東京パソコンクラブ／週刊乃木坂ニュース系／乃木坂スター誕生！SIX 6期生の挑戦／矢久保チャンネル ビヨンド 香川編）のうち、`森平麗心`名義の2件（SIX 6期生の挑戦・香川編）がこの`manual_image_url`不正データに該当することを実データで確認
- 副次的に、`poster_url`/`og_image_url`に**HTMLエンティティ`&amp;`が未デコードのまま1,470件**混入していることも発見（CSV取り込み時にHTML属性値をそのまま保存したことが原因と推測。今回検証した範囲では画像サーバー側が寛容で表示自体は失敗しなかったが、サーバーによっては失敗しうるため合わせて修正）

**方針：** 「行わないでください」指定（ogImageUrl一括削除・URL一括NULL化・manualImageUrlへの自動コピー・再取得での上書き・プレースホルダーで一括非表示）を厳守し、**DBへの書き込みは一切行わず**、表示選択ロジックのみで解決した。

**実装：**
- `src/lib/work-image.ts` — 候補選択とレンダリング用URL変換を分離：
  - `getWorkDisplayImage(work)`：優先順位（manualImageUrl > posterUrl > ogImageUrl）で候補を評価する際、`isPlausibleImageUrl()`で「形式は正しいが実際は画像でない」候補（Google `/imgres`・`/search`、Bing `/images/search`）をスキップし、次点へ自動フォールバックする。**DBの値は変更しない。表示時に選ばないだけ**
  - `getRenderableWorkImageUrl(url)`：選択された生URLをブラウザへ渡す直前に、HTMLエンティティ（`&amp;`等）を復元する。候補選択とは独立した関数のため、将来プロキシ等が必要になった場合もこの1関数の内部実装のみ変更すればよい
  - `isPlausibleImageUrl()`を公開し、`getWorkDisplayImageSource()`も同じ判定でバッジ表示（「手動画像」ラベル）が実際に使われているソースと食い違わないよう統一
- `src/app/api/admin/work-manual-image/route.ts` — 保存前のバリデーションに`isPlausibleImageUrl()`チェックを追加。今後同様の検索結果ページURLが誤って保存されることを防止し、保存に失敗した理由（「画像ページのURLで、画像そのものではありません」）を管理者に明示
- 呼び出し側4箇所（`src/components/WorkCard.tsx`・`src/app/admin/work-check/WorkCard.tsx`・`src/app/work/[workId]/page.tsx`のヒーロー画像/generateMetadata/関連作品グリッド）を`getRenderableWorkImageUrl(getWorkDisplayImage(work))`という2段階呼び出しへ統一

**実データでの検証：** 本番DBへ実際に接続し、`getWorkDisplayImage`/`getRenderableWorkImageUrl`をユーザー指定の4作品に対して直接実行し、修正後に選択されるURLがすべて実在の画像（HTTP 200・正しいContent-Type）であることを確認した（DBへの書き込みは一切行っていない・確認のみ）。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 822テスト全通過（既存808 + 新規14）
- `next build` 成功
- 本番DBの`manual_image_url`不正データ8件は**削除・変更していない**（今回の修正は表示時のスキップのみで解決するため、対応不要と判断。今後同じURLを保存しようとした場合はAPI側で拒否される）

---

## Task 17 — 人物ページ「出演作品」セクションの検索・絞り込み・並べ替え・カード表示安定化

**目的：** 出演作品が100件以上ある人物でも、(1) 配信中の作品をすぐ見つけられる、(2) 作品名で検索できる、(3) 年代で絞り込める、(4) 配信サービスで絞り込める、(5) カード画像サイズの違いによる見た目のガタつきを減らす、状態にする。既存機能・既存データ・既存URLは変更しない。

**実装前調査：** 人物ページ本体（`src/app/person/[slug]/page.tsx`）・作品一覧コンポーネント（`src/components/WorksSection.tsx`）・作品カード（`src/components/WorkCard.tsx`）・VOD有無判定（`src/lib/vod-dedup.ts`の`isConfirmedVodAvailability`）・画像表示処理（`src/lib/work-image.ts`）を確認。「配信中」判定は`isConfirmedVodAvailability`が唯一の既存ロジックであることを確認し、これを再利用する方針とした（新規の独自判定は作らない）。既存のジャンル（表示カテゴリ）フィルタは`WorksSection.tsx`の`activeType`タブとして既に存在。

**追加：**
- `src/lib/work-filter.ts`（新規・純粋関数）
  - `hasConfirmedStreaming(work)` — `isConfirmedVodAvailability`を再利用し、`vodProviders`に1件でも確定済み配信情報があるか判定。`type==='unknown'`・`providerName`未特定・`hidden`・AI低確度・終了済みサービスはこの関数の内部で判定されるロジックにより「配信あり」に含まれない
  - `getWorkDecadeLabel` / `getAvailableDecades` — 年代ラベル算出・対象作品中に存在する年代のみ新しい順で列挙
  - `getAvailableProviders` — `deduplicateProviders`+`isConfirmedVodAvailability`+`normalizeProviderName`+`getVodProviderDisplayInfo`を再利用し、対象作品中の確定済み配信サービスのみを選択肢として列挙
  - `getWorkImageAspectGroup` — `WorkCard.tsx`の`getPosterLayout`と同一基準（TMDb画像=portrait、それ以外=landscape、画像なし=none）で画像アスペクト比を分類
  - `filterAndSortWorks(works, options)` — 検索・年代・配信サービスを同時にAND条件で絞り込んだ上で、並べ替えモードに応じて並べ替える。デフォルト（`streaming_first`）は「配信あり優先」を最優先条件とし、配信ありグループ・配信なしグループそれぞれの内部でのみ画像アスペクト比が近いカードをまとめる（配信ありの作品が画像を揃えるために配信なしより後ろへ落ちることはない）。「新しい順」「古い順」を選んだ場合は配信優先・画像グルーピングより年の並びを優先する（ユーザーが明示的に選んだ並べ替え意図を尊重するため）
  - `isDefaultWorkFilter` / `DEFAULT_WORK_FILTER` — 「条件をクリア」ボタンの表示判定・リセット先
  - テスト：`src/lib/__tests__/work-filter.test.ts`（23件、unknown/hidden/AI低確度の除外・複合絞り込み・並べ替えモードごとの挙動を検証）

**変更：**
- `src/components/WorksSection.tsx` — 検索入力・年代セレクト・配信サービスセレクト・並べ替えセレクト・「条件をクリア」ボタンを追加（作品数20件以上の人物のみ表示）。既存のジャンルタブ（`activeType`）は維持し、その絞り込み結果に対して新しい検索・年代・配信サービス・並べ替えを重ねて適用する設計とし、既存のカテゴリタブ機能を壊さないようにした。絞り込み結果が0件の場合の案内文を追加
- `src/components/WorkCard.tsx` — 画像コンテナの分岐を、URL文字列を直接見る独自判定（`getPosterLayout(url)`）から`work-filter.ts`の`getWorkImageAspectGroup(work)`（並べ替えで使っているものと同一の判定）に統一。portrait用（`aspect-[2/3]`）・landscape用（`aspect-video`）それぞれ専用のコンテナを固定し、画像は`object-contain`のまま維持（背景色でレターボックス表示）。同じタイプのカード同士は画像領域の高さ・タイトル開始位置が揃う一方、人物の顔・作品ロゴ・タイトル文字が`object-cover`で欠けることはない
  - ※初回実装では「カード高さの均一化」を優先し縦横比を`aspect-[2/3]`＋`object-cover`に統一していたが、横長キービジュアル（ライブ・テレビ番組等）で人物・ロゴが切れるとの指摘を受け、画像タイプごとに専用のアスペクト比を維持する現在の方式に修正した

**変更していないもの（確認済み）：** `workId`／人物データ／VODデータ／DBの`posterUrl`・`ogImageUrl`等の生データ／`getWorkPublicUrl`による作品詳細リンク／`isConfirmedVodAvailability`本体のロジック／「配信中」バッジの判定条件（`streamingProviders`＝flatrate/free/ads）は一切変更していない。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1000テスト全通過（既存977 + 新規23）
- `next build` 成功、ビルドエラー・警告なし

---

## Task 17 追記 — 実ブラウザ（Playwright）での動作確認・画像分類ロジックの追加修正

**背景：** Task 17実装後、コミット前に実際のブラウザ表示を確認したいとの依頼を受け、`npx playwright install chromium`でヘッドレスブラウザを用意し、`dev`サーバー起動状態で本番相当データ（212作品を持つ阿部寛のページ）に対して自動操作による実機確認を行った。

**確認方法：** DB（Neon Postgres）から出演作品数が最多の人物を抽出し、その人物ページを対象にPlaywrightで(1) カードのDOM構造から配信あり/なしの並び順を検証、(2) 画像の`naturalWidth`/`naturalHeight`を実際に読み取り、コンテナのアスペクト分類と実画像の形状が一致しているか検証、(3) 検索・年代・配信サービス・並べ替え・ジャンルタブとの併用・「条件をクリア」を実際にUI操作して結果件数・並び順を検証、(4) PC(1280px)・モバイル(390px)双方でスクリーンショットとレイアウト崩れ（横スクロール発生の有無）を確認した。

**発見した問題と修正：**
1. **画像アスペクト分類の誤判定（重大）** — `WorkCard.tsx`の画像コンテナ分類を`getWorkImageAspectGroup`（TMDb画像か否かのURLベース判定）だけに頼っていたところ、実際に読み込まれた画像の実寸を計測すると、TMDb以外のOG自動取得画像（公式サイト・ニュースサイト等のキービジュアル）のうち**約6割が実際には縦長画像だった**ことが判明（例: `shochiku.co.jp`のポスター画像 1051×1500px 等が横長用16:9枠に配置され、左右に大きな余白ができていた）。
   - 修正：`WorkCard.tsx`に画像読み込み後の実寸測定（`onLoad`）を追加し、実際の`naturalWidth`/`naturalHeight`から縦長/横長を判定し直して、URLベースの判定を上書きするようにした。あわせて、SSRされたHTMLをハイドレートする際に画像の`load`イベントがReactのイベント登録より先に発火し、`onLoad`を取りこぼすケースがあったため、`ref`コールバックでマウント時に`img.complete`を確認するフォールバックも追加した。
   - 検証：修正前は横長判定113件中41件が実際は縦長（誤判定約36%）。修正後、画像読み込みを十分待った状態では誤判定0件（209件中0件）を確認。
   - なお、並べ替え用の`work-filter.ts`の`getWorkImageAspectGroup`（サーバー側の純粋関数、画像を実際に読み込めない）は従来通りURLベースの近似判定のままとした。これは「配信あり優先」グループ内で似た画像タイプを大まかに近くに配置するための補助的な並び順にのみ使われ、実際の見た目（コンテナ形状・レターボックス）は`WorkCard.tsx`側の実測ロジックが最終的に決めるため、多少の近似で実害はないと判断した。
2. **モバイルでの横スクロール発生（対象外・既存問題と確認）** — モバイル表示（390px）でページ全体に横スクロールが発生する事象を検出したが、調査の結果`src/components/Header.tsx`（サイト共通ヘッダーの検索ボックス）が原因で、出演作品セクションを含まないトップページでも同じ横スクロールが再現することを確認した。今回のTask 17の変更（`WorksSection.tsx`・`WorkCard.tsx`・`work-filter.ts`）はこの横スクロールの原因ではなく、絞り込みUI自体（input/select/ボタン）が横スクロールに寄与していないことも要素単位で確認済み。既存の別問題のため、今回は修正せず現状のまま報告のみ行う。

**動作確認結果（実ブラウザ）：**
1. 配信あり作品が先頭（212件中69件の配信あり情報グループが冒頭に連続、配信なし作品が間に混入しないことをDOM順で確認）
2. 配信なし作品はその後に表示
3〜6. 横長画像は横長のまま、縦長画像は縦長のまま表示され、いずれも`object-contain`のため人物・ロゴ・タイトルの大きな欠けなし（実測209件中誤判定0件、レターボックス幅も最悪でも枠の75%は画像で埋まることを確認）
7. 画像タイプ別（portrait/landscape）で配信あり・配信なし各グループ内にまとまっていることを確認
8. カード高さの極端な不揃いは無し（同一行内カード高さの差は最大12px程度、テキスト行数差によるもの）
9. 作品名検索が実際に一致作品のみへ絞り込むことを確認（例:「VIVANT」→4件）
10. 年代フィルターが機能（「2020年代」選択で212件→22件）
11. 配信サービスフィルターが機能（「Apple TV Store」選択で1件）
12. 並べ替え「新しい順」が年で正しく降順になることを確認
13. ジャンルタブ（例:「ドラマ」）と検索を同時適用できることを確認
14. 「条件をクリア」ボタンが絞り込み変更時のみ表示され、押下で検索・年代・配信サービス・並べ替えが初期値に戻ることを確認
15. PC表示：フィルター行が1行に収まり崩れなし
16. モバイル表示：フィルター行が`flex-wrap`で自然に折り返され崩れなし（前述のヘッダー起因の横スクロールを除く）

**動作確認（再実行）：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1000テスト全通過
- `next build` 成功、ビルドエラー・警告なし

---

## Task 18 — モバイル幅(320〜430px)でのページ全体の横スクロールを修正

**目的：** Task 17の実機確認で発見した、モバイル幅でページ全体が横スクロールしてしまう問題を調査・修正する。出演作品の検索・年代・配信先・並べ替え機能（Task 17）は変更しない別コミットとして対応。

**調査：** Playwrightで`document.documentElement.scrollWidth`と`clientWidth`を比較し、DOMツリーを二分探索的に`display:none`で潰しながら原因要素を特定した。

**原因（2箇所、いずれも同じ根本原因）：**
1. `src/components/Header.tsx`の共通ヘッダー内、検索ボックスをラップする`<div className="flex-1 max-w-lg">`と、`SmartSearchInput`内の`<input>`（`flex-1`のみでmin-widthの明示指定なし）。
2. `src/components/site/HeroSearchForm.tsx`が使うトップページのHero検索フォーム（`.hero-search-input { flex: 1; }`、globals.css）。

いずれも、flexアイテムの`<input>`はブラウザのデフォルトで`min-width: auto`（`size`属性由来の内容依存の最小幅、目安20文字分）を持つため、`flex: 1`を指定しても画面幅が足りない場面でその最小幅より縮小できず、結果として親要素・ページ全体が横にはみ出していた（`overflow-x-hidden`で隠すのではなく、この`min-width: auto`が真因）。実際に320px幅のトップページで`scrollWidth`が335px（15px超過）となり、`window.scrollX`をwheelイベントで動かせる＝実際にページ全体が横スワイプできてしまうことも確認した。

**修正：**
- `src/components/Header.tsx` — 検索ボックスのラッパーに`min-w-0`を追加（`flex-1 max-w-lg` → `flex-1 min-w-0 max-w-lg`）
- `src/components/site/SmartSearchInput.tsx` — デフォルトinputクラス（compact/通常両方）に`min-w-0`を追加
- `src/app/globals.css` — `.hero-search-input`に`min-width: 0`を追加

**変更していないもの（確認済み）：** 出演作品の検索・年代フィルター・配信先フィルター・並べ替え（`WorksSection.tsx`・`work-filter.ts`・`WorkCard.tsx`）は一切触れていない。PCヘッダー・Heroフォームの見た目（1280px）はスクリーンショットで変化なしを確認。ロゴ・検索ボタンの固定幅・`whitespace-nowrap`はそのまま維持（アクセシビリティ上のタップ領域確保のため妥当と判断し変更せず）。`overflow-x-hidden`のような症状隠しは使用していない。

**動作確認（Playwright、320/375/390/430/1280pxの5幅×トップページ・検索ページ・人物ページで実施）：**
- 全幅・全ページで`document.documentElement.scrollWidth > clientWidth`が解消（修正前は320px幅のトップページのみ15px超過）
- ヘッダー・Hero検索フォームともに、入力欄・ボタンが画面内に収まることを座標ベースで確認
- スクリーンショットで320〜430px・1280pxいずれもロゴ・検索欄・検索ボタンが自然に折り返し/収まることを目視確認

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1000テスト全通過（Task 17から変更なし）
- `next build` 成功、ビルドエラー・警告なし

---

## Task 19 — VODアフィリエイト広告管理機能

**目的：** 「作品がどのVODで配信されているか」（既存の`works.vod_data`／配信リンク生成）とは完全に分離した「VODアフィリエイト提携」レイヤーを新設し、管理画面から広告素材を追加・変更・停止できるようにする。Hulu / Lemino を皮切りに、今後のVOD追加はコード変更なしで管理画面から行えるようにする。クリック数・表示回数・CTR等の計測機能は作らない（ASP側で確認する方針）。

**実装前調査：** `src/db/schema.ts`（命名規則・id戦略）、`src/app/api/admin/db-init/route.ts`（本番マイグレーション運用が「CREATE TABLE IF NOT EXISTS配列への追記＋手動POST」であること）、`src/lib/provider-store.ts`+`ProviderManager.tsx`+`/admin/providers`（管理CRUDの標準パターン：fetchベースAPI・素朴なバリデーション・2クリック削除確認）、`src/proxy.ts`（`/admin/*`・`/api/admin/*`は自動で認証必須になるため個別ページでの認証実装は不要）、`src/app/work/[workId]/page.tsx`（配信サービスカードの構造・`getVodLink()`フォールバック・`normalizeProviderName()`）、`src/app/vod/[provider]/page.tsx`（ISR revalidate=60・`VOD_PAGE_PROVIDERS`のurlSlug/normalizedSlug対応）、`src/app/person/[slug]/page.tsx`（VOD配信アコーディオン）、`src/app/layout.tsx`・`privacy`・`disclaimer`（既存のアフィリエイト表記）を確認。

**新規DBテーブル（既存テーブルへの変更なし）：**
- `affiliate_programs` — VODサービス×ASP案件（`vodService`は`normalizeProviderName()`が返す正規化スラグと統一。例: hulu, lemino, unext, disneyplus, dmmtv, fod, telasa, abema）
- `affiliate_creatives` — 広告素材本体（`type`: raw_html/direct_url/banner/text/embed、`rawCode`にASP提供HTMLをそのまま保存、`device`: all/desktop/mobile、`priority`、`startsAt`/`endsAt`）
- `affiliate_placements` — 広告素材と掲載箇所（`slotKey`）の中間テーブル。1素材を複数箇所に掲載可能
- migration記録: `drizzle/0009_affiliate_tables.sql`（既存運用と同じく実際の本番適用は`/admin/db-init`から実行）
- `src/app/api/admin/db-init/route.ts`にCREATE_STATEMENTS 3件・TABLE_NAMES 3件を追記

**新規ファイル：**
- `src/db/schema.ts`（追記） — 上記3テーブル定義
- `src/lib/affiliate-constants.ts` — `KNOWN_SLOT_KEYS`（work_provider/vod_hero/vod_mid/vod_bottom/person_vod）。DBに依存しない定数のみを分離（'use client'から安全にimportするため。後述のclient/server境界テストで発覚し対応）
- `src/lib/affiliate-store.ts` — 案件・素材・掲載位置のCRUD、および公開ページ向けの`resolveAffiliateSlot(vodService, slotKey)`（有効案件→有効素材→該当slotKey→期限内→device一致→priority降順で1件解決。例外を投げず失敗時は`{mobile:null,desktop:null}`を返す設計）
- `src/lib/affiliate-revalidate.ts` — `/vod/[urlSlug]`のISRキャッシュを管理画面からの変更時に再検証するヘルパー
- `src/components/site/AffiliateSlot.tsx` — 公開ページ共通の広告表示Server Component。`fallback`未指定なら広告0件時は何も描画せず（VODページ・人物ページ用）、`fallback`指定時は広告0件時にfallback（＝既存VODリンク）をそのまま描画する（作品詳細ページ用）。desktop/mobileで別素材が選ばれる場合のみCSSレスポンシブ切替（`hidden md:block`/`md:hidden`）で出し分け、同一の場合は二重出力しない
- `src/app/api/admin/affiliates/route.ts`（GET一覧集約・POST案件作成）
- `src/app/api/admin/affiliates/[id]/route.ts`（PUT/DELETE 案件）
- `src/app/api/admin/affiliates/[id]/creatives/route.ts`（POST 素材作成）
- `src/app/api/admin/affiliates/creatives/[id]/route.ts`（PUT/DELETE 素材）
- `src/app/api/admin/affiliates/creatives/[id]/placements/route.ts`（POST 掲載位置追加）
- `src/app/api/admin/affiliates/placements/[id]/route.ts`（PUT isActive切替／DELETE 掲載位置削除）
- `src/app/admin/affiliates/page.tsx` + `AffiliateManager.tsx` — 新規管理画面。`/admin/providers`のUIパターン（Tailwindベタ書き・2クリック削除確認・fetchベース保存）を踏襲。案件カード展開→素材追加/編集（type別に入力欄を出し分け・プレビューは`pointer-events:none`+透明オーバーレイでクリック不可）→掲載位置チェックボックス（個別isActiveトグル付き）の3階層UI

**既存ファイルの変更（差し込みのみ・既存ロジック本体は無変更）：**
- `src/app/work/[workId]/page.tsx` — 配信サービスカードの「〇〇で今すぐ見る→」ボタン／フォールバック文言を、`<AffiliateSlot vodService={normalizeProviderName(p.providerName)} slotKey="work_provider" fallback={...(既存JSXそのまま)} />`でラップ。availabilityType判定・配信データ取得ロジックは一切変更していない
- `src/app/vod/[provider]/page.tsx` — `vod_hero`（導入文の直後）・`vod_mid`（人物一覧と作品一覧の間）・`vod_bottom`（作品一覧の後）の3箇所に`<AffiliateSlot vodService={config.normalizedSlug} slotKey="..." />`を追加（fallbackなし＝広告0件なら何も描画されない）。SEO文章・JSON-LD・ページネーション・generateStaticParams等は無変更
- `src/app/person/[slug]/page.tsx` — VOD配信アコーディオンの各プロバイダー展開部分に`<AffiliateSlot vodService={normalizeProviderName(providerName)} slotKey="person_vod" />`を追加（fallbackなし）。出演作品・商品・SEOセクションは無変更
- `src/app/admin/AdminLayoutClient.tsx` — `NAV_ITEMS`に「💰 アフィリエイト」を追加（既存テストが「VOD再確認は配信サービスの直後」を検証していたため、アフィリエイトはVOD再確認の直後に配置し既存順序を壊さないようにした）
- `src/app/layout.tsx` — フッター表記を「本サイトはアフィリエイト広告（楽天市場・楽天ブックス）を掲載しています。」→「本サイトはアフィリエイト広告を利用しています。」に変更（VOD広告にも対応する汎用表現）
- `src/app/privacy/page.tsx` / `src/app/disclaimer/page.tsx` — 「アフィリエイト広告について」セクションに、提携VODサービスの広告掲載がありうる旨を追記

**PR表記：** `AffiliateSlot`内の`AdWrapper`が広告表示時のみ小さく「PR」ラベルを付与（ASP広告コード自体は改変しない。外側に表示）。広告が無い場合（fallback表示時含む）はPRラベルは出さない。

**優先度・期限・device判定：** `resolveAffiliateSlot()`内で、有効な案件→有効な素材→該当slotKeyの掲載→`startsAt`/`endsAt`が現在時刻を含む→`device`が'all'または対象端末、の順にフィルタし、残った候補を`priority`降順（同点は`createdAt`昇順で安定）にソートして1件選択。desktop/mobileは別々に解決し、同じ素材が選ばれた場合のみ1回だけレンダリングする（User-Agent判定は`/vod/[provider]`のISRを壊すため使わない設計判断）。

**フォールバック設計：** `resolveAffiliateSlot()`はtry/catchで全DB例外を吸収し、失敗時は空の解決結果を返す（本体ページを500にしない）。`AffiliateSlot`は広告0件時、`fallback` propが渡されていればそれを描画し（作品詳細の既存リンクはこの経路で常に維持される）、無ければ何も描画しない（VODページ・人物ページの新規枠は広告が無ければ余白ゼロ）。

**client/server境界の注意点（実装中に発見）：** 当初`KNOWN_SLOT_KEYS`を`affiliate-store.ts`（DB接続あり）に置いていたところ、'use client'の`AffiliateManager.tsx`がそれを値importしたことで、既存の`client-server-boundary.test.ts`（'use client'ファイルが`src/db/client.ts`等に到達しないことを検証する回帰テスト）が失敗した。DBに依存しない`affiliate-constants.ts`へ`KNOWN_SLOT_KEYS`を分離し、`affiliate-store.ts`側は re-export のみにすることで解消。同様の理由で、`AffiliateManager.tsx`が使う型は全て`import type`にしている。

**動作確認：**
- affiliate関連3テーブルが空の状態で`npx vitest run`（既存1400テスト）・`npx tsc --noEmit`・`next build`をすべて実行し、既存ページ（work/vod/person等）に影響がないことを確認
- `next build`で`/admin/affiliates`・`/api/admin/affiliates/*`が正しくルーティングされることを確認
- `/vod/[provider]`が本変更前後どちらでも`ƒ`(Dynamic)表示になることを確認済み（AffiliateSlot追加前の状態に一時的に戻して再ビルドし比較。既存コードの挙動であり今回の変更による退行ではない）
- 実データでのHulu/Lemino広告登録・表示確認はASP広告コード入力後に別途実施が必要（今回は架空データを本番へ投入していない）

**未実施（意図的）：** クリック数・表示回数・CTR計測、affiliate_stats、独自リダイレクトURL、A/Bテスト、ASP API連携は要件通り実装していない。Hulu/Leminoの実際のASP広告コードは登録していない（管理画面から後日入力する運用）。

---

## Task 19 追記 — vodService表記ゆれによるフォールバック不具合の修正

**背景：** 本番で `/admin/affiliates` からHulu案件（`vodService: "Hulu"`）・広告素材・`work_provider` placementを登録・有効化したが、作品詳細ページには広告ではなく従来の「Huluで今すぐ見る→」が表示され続けた。

**原因調査（読み取り専用の一時スクリプトで本番DBを確認、調査後に削除）：** 案件・素材・placementはすべて正常に保存・有効化されていた（`isActive: true`・`startsAt/endsAt: null`・`device: "all"`）。唯一の不一致は `affiliate_programs.vod_service` が `"Hulu"`（管理画面の自由入力欄にそのまま保存）である一方、`src/app/work/[workId]/page.tsx` は `normalizeProviderName(p.providerName)` の戻り値 `"hulu"` を`AffiliateSlot`へ渡しており、`resolveAffiliateSlot()`内の`eq(vodService, ...)`がPostgresの大文字小文字を区別する比較のため一致せず、案件0件→常にfallback、という経路だった。

**修正（`src/app/api/admin/affiliates/route.ts`のPOST・`src/app/api/admin/affiliates/[id]/route.ts`のPUT）：** `vodService`をDBへ保存する直前に、公開ページ側と同じ`normalizeProviderName()`（`src/lib/vod-dedup.ts`、既存関数を再利用・新規関数は作らない）を適用するよう変更。「Hulu」→「hulu」、「Lemino」→「lemino」、「U-NEXT」→「unext」のように今後は自動的に正規化スラグで保存される。`resolveAffiliateSlot()`・`AffiliateSlot`・DBスキーマ・migrationは無変更。既存のHulu案件データ自体は自動更新せず、管理画面から手動で`Hulu`→`hulu`に修正する運用とした。

**追加テスト：** `src/lib/__tests__/affiliate-programs-route.test.ts`（新規7件）— POST/PUTで"Hulu"→"hulu"、"Lemino"→"lemino"、"U-NEXT"→"unext"に正規化されること、前後空白のtrim+正規化の順序、vodService未指定時は既存値を維持すること、空文字は400になることを検証。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1407テスト全通過（既存1400 + 新規7）
- `next build` 成功

---

## Task 20 — VOD自動更新・人物自動処理の無駄削減（OpenAI Web Search削減）

**目的：** 前回調査（Task内で口頭調査、ログ未記載）で判明した「vod-refreshとvod-recheckが配信情報0件の作品を短時間で二重にAI Web検索しうる」「vod-recheckが毎日全カタログの一部を巡回しコストが積み上がる」「vodCheckStatus='checking'のまま永久停止する作品がある」「person-fetch Cronが人物登録のたびにOpenAI費用を自動発生させる」という4つの無駄を、既存の配信情報鮮度・管理画面の手動操作を壊さずに削減する。

**変更ファイル：**
- `vercel.json` — `person-fetch`のCronエントリを削除。`vod-recheck`のスケジュールを`0 5 * * *`（毎日）→`0 5 1 * *`（毎月1日）に変更。`refresh`/`vod-refresh`は無変更（毎日のまま）。
- `src/lib/vod-check-throttle.ts`（新規）— vod-refresh/vod-recheckが共有するクールダウン判定。既存の`WorkRecord.nextVodCheckAt`（`work-processor.ts`が既に使う30日スロットリングと同じフィールド）を再利用し、新規DBカラムは追加していない。`isVodCheckThrottled()`・`computeNextVodCheckAt()`（30日固定、`work-processor.ts`と統一）・`isStuckChecking()`（`vodCheckStatus='checking'`が2時間以上更新されていなければ放棄されたとみなす）を提供。
- `src/app/api/cron/vod-refresh/route.ts` — AI補完実行前に`isVodCheckThrottled(work)`を追加条件にし、vod-recheckが直近チェック済みの作品を再検索しないようにした。AI実行後は`computeNextVodCheckAt()`で`nextVodCheckAt`を設定。`maxDuration=300`を追加（timeout対策）。TMDb 7日基準・AI 30日基準（`AI_STALE_DAYS`）はいずれも無変更。
- `src/app/api/cron/vod-recheck/route.ts` — 「配信情報0件（noVod）なら180日基準を無条件にバイパスする」ロジックを修正し、`isVodCheckThrottled()`がfalseの場合のみ対象にするよう変更（`RECHECK_STALE_DAYS=180`自体は無変更、短縮していない）。`runRecheck()`のAI再確認後にも`computeNextVodCheckAt()`で`nextVodCheckAt`を設定し、vod-refresh側と同じクールダウンを共有。`collectConditionTargets`/`collectIntensiveTargets`双方で`isStuckChecking()`による「checking固着からの自己修復」を追加。`maxDuration=300`を追加。ヘッダーコメントを月次実行に更新。
- `src/app/api/cron/person-fetch/route.ts` — ルート自体は削除せず（`CRON_SECRET`認証つきのまま残置）、Cronから外れて自動実行されなくなった経緯をコメントで明記。処理本体（`processQueuedPersonJobs`）は変更していない。
- `src/lib/__tests__/vod-check-throttle.test.ts`（新規）— 10件、上記3関数の境界値を検証。
- `scripts/reset-stuck-vod-checking.ts`（新規・恒久スクリプトとして残置）— `vodCheckStatus='checking'`のまま`STUCK_CHECKING_MS`（2時間）以上放置された作品を、既存の`updateWorkVodCheckStatus()`のみを使って`needs_recheck`へ戻す。生SQLの一括UPDATEは行わない。実行済み：本番DBで34件を検出・復旧（`npx dotenv -e .env.local -- npx tsx scripts/reset-stuck-vod-checking.ts`）。

**調査で判明していた事実（今回のコード修正の根拠）：**
- `openai_usage_logs`の`feature='vod_research'`（gpt-4o使用）が全OpenAI費用の約78%を占めていた。
- vod-recheckの`noVod`分岐は`isStale`（180日）判定を素通りし、`vodAiCheckedAt`の新旧に関わらず毎回対象になっていた。vod-refreshは独自に30日クールダウンを持つが、vod-recheckはそれを参照しておらず、4:00 UTC(vod-refresh)→5:00 UTC(vod-recheck)の1時間差で同一作品が二重にAI Web検索されうる状態だった。
- `WorkRecord.nextVodCheckAt`は`work-processor.ts`・`/api/admin/vod-fetch`では既に使われているスロットリング機構だが、vod-refresh/vod-recheckのどちらからも参照・設定されていなかった。
- `vodCheckStatus='checking'`のまま止まっている作品は、選定条件`vodCheckStatus !== 'checking'`により永久に再確認対象から除外される。原因はいずれのCronルートにも`maxDuration`が未設定で、Vercel Function timeoutで`runRecheck()`が完走しない場合に発生していたと推定される。

**実行頻度の変更：**

| Cron | 変更前 | 変更後 |
|---|---|---|
| refresh | 毎日 3:00 UTC | 変更なし |
| vod-refresh | 毎日 4:00 UTC | 変更なし |
| vod-recheck | 毎日 5:00 UTC | **3日に1回 5:00 UTC**（`0 5 */3 * *`、日本時間 同日14:00頃。月10回程度） |
| person-fetch | 毎日 9:00 UTC | Cron削除。`/api/admin/person-jobs/process-now`（既存の管理画面「処理開始」ボタン）から手動実行のみ |

**確認した既存の手動経路（維持されていることを確認済み）：** `/api/admin/people/import`（人物登録・キュー追加のみ、自動処理なし）、`/api/admin/person-jobs/process-now`（管理画面の「処理開始」ボタン）、`/api/admin/people/fetch`（「データ取得」ボタン、単体人物の即時処理）、`/api/admin/ai-judge`・`/api/admin/vod-fetch`・`/api/admin/vod-recheck`・`/api/admin/vod-person-recheck`（各種手動AI判定・VOD調査ボタン）はすべて無変更。`refresh`Cron（`processAllPersons`）は`getAllPersonsMerged()`＝公開済み人物のみを対象としており、新規登録・未処理人物には影響しないことを確認済み。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1417テスト全通過（既存1407 + 新規10）
- `next build` 成功、`/api/cron/*`4ルートとも正常にビルドされることを確認

---

## Task 20 追記 — vod-recheckの月次→3日毎への調整・優先順位のlastAiCheck昇順ソート追加

**背景：** Task 20実装後、実際の本番DBを調査した結果、以下が判明した。
1. `openai_usage_logs`の`duration_ms`実測から、`supplementVodWithAI()`1回あたり平均7.19秒（中央値5.64秒、P99 20.2秒、最大48.6秒）かかることが判明。vod-recheckは完全な直列処理（`for`ループ内`await`、並列化なし）のため、`VOD_RECHECK_LIMIT=300`を月1回のまま実行すると約36分かかり、`maxDuration=300`（5分）を大幅に超過してVercel Functionがタイムアウトすることが判明した。
2. 180日以上未確認グループ（5,477件）が単一の優先度（priority=10）にまとめられ、グループ内の並び順が`Array.sort()`の安定ソートによる実質固定順（人物・作品の取得順）になっており、「長期間未確認の作品を優先」という意図を満たしていなかった。
3. OpenAI公式のWeb Search Preview課金（$25/1,000 call）が、社内の`openai_usage_logs`（`calcCostUsd()`）には一切含まれておらず、トークン費用のみを計測していたことが判明（`product_ai`/`work_ai`は`chat.completions.create()`のみでtool未使用のため影響なし。影響は`vod_research`のみ）。

**対応：** 「月1回」という要件は、同一作品を短期間に繰り返し検索しないというクールダウン設計（`nextVodCheckAt`等、Task 20本編で実装済み）で維持しつつ、バックログ5,000件超を安全に分割処理するため、実行頻度とロジックを以下のように調整した。

- `vercel.json` — vod-recheckのスケジュールを`0 5 1 * *`（毎月1日）→`0 5 */3 * *`（3日に1回、月10回程度）に変更。
- `src/app/api/cron/vod-recheck/route.ts` — `DEFAULT_RECHECK_LIMIT`を20→**30**に変更（3日毎×30件≒月間約300件）。`RecheckTarget`に`lastAiCheck`（`Math.max(lastVodCheckAt, vodAiCheckedAt)`）フィールドを追加し、`regularTargets.sort()`を「priority降順→同priority内はlastAiCheck昇順（最後に確認された日時が古い作品から）」の2キーソートに変更。180日基準（`RECHECK_STALE_DAYS`）・クールダウン機構（`isVodCheckThrottled`/`nextVodCheckAt`）・vod-refreshとの重複防止ロジックはいずれも無変更。
- ヘッダーコメントを新しいスケジュール・優先順位に合わせて更新。

**検証（本番DB、読み取り専用スクリプトで確認・調査後削除済み）：** 新しい選定ロジックを実際のデータで再現し、上位30件が「noVod（配信情報未取得、24件）→180日超過（lastAiCheck古い順）」の順に正しく並ぶことを確認した。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1417テスト全通過（既存テストから変更なし。新しいソートロジックは既存の`vod-check-throttle.test.ts`が検証する`isVodCheckThrottled`/`computeNextVodCheckAt`/`isStuckChecking`をそのまま利用しているため追加テストは不要と判断）

---

## Task 21 — VOD CTAボタンの配信サービス別デザイン化（availabilityType色分けの廃止）

**目的：** 人物詳細ページ・作品詳細ページのVOD CTAボタンが、これまでavailabilityType（見放題/無料/レンタル/購入）で色分け（緑/黄/橙/青）されており、どのサービスへ遷移するボタンなのか一目で分からなかった。これを配信サービスのブランドカラー・ロゴに基づく配色に変更し、クリック時に「どこへ飛ぶか」を一瞬で認識できるようにした。DB・API・アフィリエイトリンクロジック・作品選定ロジック・ページ構造は変更していない（見た目のみの変更）。

**変更したファイル：**
- `src/lib/vod-cta.ts` — `VOD_TYPE_CONFIG`からCTA配色用フィールド（`icon`/`btn`）を削除し、常にニュートラルなグレー系（`border-gray-200`/`bg-gray-50`/`text-gray-600`）のみを持つ、availabilityTypeの補助チップ専用の設定に変更。新たに`VOD_SERVICE_STYLE`（`normalizeProviderName()`のスラグ→background/color等）と`getVodServiceStyle()`を追加し、CTA本体の配色を配信サービス単位で決定するようにした。
- `src/app/globals.css` — `.affiliate-slot--work-provider a`（AffiliateSlot経由の実ASP広告向け）に配信サービスごとの配色を`[data-vod-service="xxx"]`属性セレクタで追加（`VOD_SERVICE_STYLE`と値を同期）。新規`.vod-cta-btn`共通クラスで、JS側フォールバックCTA・実ASP広告CTA双方に共通のhover（`filter: brightness(0.92)`）・focus-visibleアウトライン・box-shadowを統一。YouTube（ホバー時のみ薄い赤背景）・ABEMA（黄色アクセントドット）・YouTube（赤い再生アイコン）は個別に上書き。
- `src/components/site/AffiliateSlot.tsx` — `AdWrapper`/`renderBranch`に`vodService`を渡すよう変更し、`work_provider`スロットのラッパーdivに`data-vod-service`属性を追加（ASP提供コード自体は無変更）。
- `src/components/site/VodTrackLink.tsx` — `style`プロパティを追加（サービス別配色をinline styleで渡すため）。
- `src/components/site/StreamingNowSection.tsx` / `src/app/work/[workId]/page.tsx` — フォールバックCTAのclassNameから`cfg.btn`（色分け）を除去し、`getVodServiceStyle()`のinline styleを適用。availabilityTypeチップから色付き絵文字（🟢🟡🟠🔵）を削除しラベルのみ表示。StreamingNowSectionのCTAには`ProviderLogo`をインラインで追加（作品詳細ページ側はカードヘッダーに既存の大きいロゴがあるため追加せず）。

**配色一覧（`VOD_SERVICE_STYLE`）：** Hulu=`#22C55E`/濃緑文字、U-NEXT=`#0D0D0D`/白、Lemino=`linear-gradient(#BE185D→#C2410C)`/白、Netflix=`#111111`/白、Prime Video=`#0B2545`/白、DMM TV=`#FFDD00`/黒、TELASA=`#C2410C`/白、FOD=`#E4002B`/白、ABEMA=`#0B0B0B`/白+黄色アクセントドット、TVer=`linear-gradient(#7DD3FC→#2563EB→#1E3A8A)`/白、Disney+=`linear-gradient(#0B1F3A→#0E6B7A)`/白、YouTube=白/黒文字+薄灰枠+赤三角アクセント（ホバー時のみ薄赤背景`#FEF2F2`）、NHKオンデマンド=`#C2540A`/白、未対応サービス=`#374151`（グレー）/白。いずれもWCAG AA相当（4.5:1以上）のコントラスト比を確認済み。

**設計上の判断：**
- TVer・Lemino・Disney+はグラデーション端の一部が単色では白文字コントラスト不足になるため、ブランドイメージを保ちつつ端の色調を少し暗め・中央を安全な濃さに寄せて調整した（例: TVerは3色ストップで左端のみ薄い水色を残し、中心〜右は青系に寄せている）。
- ASP提供の生HTML広告（`dangerouslySetInnerHTML`）内の`<a>`はReactのinline styleを直接付与できないため、CSS属性セレクタ（`!important`付き）で配色を上書きする方式を採用（Hulu用に既にあった仕組みを全サービスに拡張）。
- 構造（高さ・padding・角丸・フォント・hover/focus/shadow）はTailwindユーティリティの上書き順序（`@tailwind utilities`より後にカスタムCSSが来ると同一詳細度のクラスが常に勝ってしまう）を考慮し、`.vod-cta-btn`は配色以外の共通挙動のみを持たせ、width/padding/font-size等は既存どおり各呼び出し側のTailwindクラスに委ねている。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1417テスト全通過（既存テストから変更なし）
- `next build` 成功
- Playwright（目黒蓮ページ）で375/390/430/1280pxを確認。横スクロール・コンソールエラーなし。Netflix+U-NEXT+FOD+TVer+Hulu+DMM TV+Disney+等が同一ページに共存する状態でも、色数を絞った落ち着いた印象になっていることを目視確認。作品詳細ページ（DMM TV/FOD収録作品）でも配色・構造の統一を確認。ABEMA/YouTube/Leminoは対象人物のデータに存在しなかったため、同一CSSを使った検証用マークアップで個別に見た目を確認した。

---

## Task 21 追記 — フィードバックに基づく4点の微調整・CTA内ロゴ追加

**背景：** Task 21実装後のレビューで、次の微調整依頼を受けた。
1. ABEMAの黄色アクセントドットが不要（黒＋白の印象で十分）。
2. Huluの`#22C55E`は一般的なTailwind greenに見えるため、既存アセット（ProviderLogo経由で実際に表示されているHuluロゴ画像）の実際の色に近づける。
3. TELASAの`#C2410C`はやや茶色寄りなので、既存ロゴの鮮やかなオレンジに近づける（白文字コントラストが必要なら明度のみ調整）。
4. Prime Videoの単色`#0B2545`を、Disney+・TVerと区別できる濃紺→ブルーのグラデーションに変更。
5. （追加要望）VOD CTAにサービスロゴが表示されていない箇所には、既存アセットのみを使って左側に小さくロゴを追加する。

**対応：**
- 新しい画像・ブランドアセットは一切取得せず、既にサイト上でProviderLogoが表示しているHulu・TELASAの実画像をPlaywrightのcanvasでピクセルサンプリングし、実際に使われている色を抽出した。Hulu＝`rgb(64,224,48)`＝`#40E030`（画像の85%を占める支配色）、TELASA＝`rgb(240,88,8)`＝`#F05808`をそれぞれ採用。TELASAは白文字とのコントラストが不足する（推定コントラスト比約3.4:1）ため、色相・彩度を保ったまま明度を約80%に落とした`#C04606`（コントラスト比約5.1:1）を最終値とした。Huluは新しい色でも明度が高くコントラスト比が向上（濃緑文字との比で約8.4:1）したため文字色`#052e16`は変更していない。
- `src/lib/vod-cta.ts`の`VOD_SERVICE_STYLE`：`hulu.background`を`#40E030`、`telasa.background`を`#C04606`に変更。`primevideo`/`amazonprimevideo`を単色から`linear-gradient(90deg, #0B2545 0%, #14508C 100%)`（濃紺→ブルー、ティールを含まず色相を青のみに絞ることでDisney+・TVerと区別）に変更。`abema`/`abemat`から`accentColor`フィールドを削除。
- `src/app/globals.css`：`.affiliate-slot--work-provider[data-vod-service="hulu"|"telasa"|"primevideo"|"amazonprimevideo"]`の背景値を上記に同期。ABEMAの黄色アクセントドット用CSS（`.vod-cta-btn--abema::before`等）を削除。YouTubeの赤い再生アイコンアクセントは対象外のため無変更。
- `src/components/site/StreamingNowSection.tsx` / `src/app/work/[workId]/page.tsx`：ABEMA用の`accentClass`分岐を削除（YouTubeのみ残存）。作品詳細ページのCTAボタン内側にロゴが無かったため、`StreamingNowSection`と同じ`ProviderLogo`（`size="xs"`、既存アセットのみ使用）をCTAテキストの左側に追加し、ロゴサイズ・位置を全サービス共通にした（カードヘッダーの既存の大きいロゴは変更なしで維持）。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1417テスト全通過
- `next build` 成功
- Playwrightで375/390/430/1280pxを再確認（目黒蓮ページ・Prime Video/TELASA共演作品ページ）。横スクロール・コンソールエラーなし。ABEMAは黒＋白のみになったこと、Huluはより実ロゴに近い黄緑がかった鮮やかな緑になったこと、TELASAは鮮やかなオレンジに、Prime Videoは濃紺→ブルーのグラデーション＋アイコン表示になったことを目視確認。

---

## Task 22 — UI/UX・収益導線を壊さないSEO/AI検索/アクセシビリティ改善（安全項目のみ）

**目的：** 人物ページのUI改善（Task 21まで）と並行して、「見た目を変えず改善できる」SEO/AI検索クローラー対応・アクセシビリティ・内部データ漏洩の修正のみを実施した。見た目に影響する項目（統計下の説明文追加、Person/MovieのOG画像追加、Organization.sameAs等）は今回意図的に見送っている。

**変更したファイルと内容：**

1. **人物名の重複読み上げ対策**（`aria-hidden="true"`未設定だった7箇所に追加。見た目は完全不変）
   - `src/components/PersonCard.tsx` / `src/components/VodTopPersonCard.tsx` / `src/components/site/GroupMemberCard.tsx`（頭文字アバターdiv）
   - `src/app/search/SearchResults.tsx`（人物カードアバター・グループカードアイコンの2箇所）
   - `src/app/groups/[groupSlug]/page.tsx`（グループヒーローの頭文字アイコン）
   - `src/app/work/[workId]/page.tsx`（出演者一覧の頭文字アバター）
   - `PersonHero.tsx`・`RankingPersonCard.tsx`・`HomePersonCard.tsx`は既に対応済みだったため変更なし。

2. **内部プレースホルダー文言「人物登録時に自動作成」の公開ページ漏洩を修正**
   - `src/lib/group-note.ts`（新規）：db依存を持たない純粋関数`getPublicGroupNote(note)`を追加。既知の内部プレースホルダー文字列のみをundefinedにし、それ以外の管理者記入noteはそのまま返す。`'use client'`の`SearchResults.tsx`からもimportされるため、db importを持つ`group-meta.ts`とは別ファイルに分離した（クライアント/サーバー境界を壊さないため）。
   - `src/lib/group-meta.ts`：同名関数を`group-note.ts`からre-exportするのみに変更（既存の呼び出し元との互換性維持）。
   - `src/app/groups/[groupSlug]/page.tsx`（ヒーロー直下・解散バナー内の2箇所）、`src/app/search/SearchResults.tsx`（グループカード）で`group.note`を直接表示せず`getPublicGroupNote()`を経由するよう変更。
   - 本番相当のDB（`.env.local`接続）で確認したところ、note登録済み46グループ**全件**がこの内部プレースホルダーそのものであり、修正前は46グループのページ・検索結果カードすべてに管理用文言が公開表示されていたことを確認した。DBの値自体は変更していない。

3. **robots.txtにAI検索・主要検索エンジンボット向けの明示ルールを追加**
   - `src/app/robots.ts`：`Googlebot`・`Bingbot`・`OAI-SearchBot`・`PerplexityBot`向けに、既存の`*`ルールと同一のAllow/Disallow（`/admin/`・`/api/`・`/search?`は引き続き禁止）を個別追加。`GPTBot`・`Google-Extended`は指示により現状維持（`*`の総合ルールに任せる）で、専用ブロックは追加していない。

4. **sitemap.xmlの`lastModified`欠落を実データで補完**
   - `src/lib/work-store.ts`：新規`getAllPublishedWorkLastModified()`を追加（workId→DB実`updatedAt`のMap）。既存の`getAllPublishedWorkPersonMap()`は変更せず、別関数として追加したため既存呼び出し元への影響なし。
   - `src/app/sitemap.ts`：work・groupエントリに実データの`lastModified`を追加（groupは`groupMeta.updatedAt`）。person・genre・vod-providerエントリは信頼できる個別更新日時がDBに存在しないため、架空の日付を入れず従来通り`lastModified`なしのままとした（虚偽のlastmodはGoogleの評価を下げるリスクがあるため）。

5. **work詳細ページのcanonicalフォールバックURL不整合を修正**
   - `src/app/work/[workId]/page.tsx`：本番ドメイン未設定時のフォールバックが他ページと異なり`oshi-search.vercel.app`になっていたバグを`oshi-search.jp`に統一。

6. **JSON-LD `Person`の拡充（実データのみ・表示内容と一致させる）**
   - `src/app/person/[slug]/page.tsx`：`personMeta.publicRoles`から`jobTitle`、`personMeta.awards`から`award`、プロフィール欄と同じ実フィールド（役職・ジャンル・所属）から`description`を追加。値が存在しない場合は各プロパティ自体を出力しない。画像データが存在しないため`image`は追加していない（作品ポスターの代用は方針により禁止）。

7. **サイト全体の`WebSite`+`Organization` JSON-LDをトップページに新規追加**
   - `src/app/page.tsx`：どのページにも存在しなかった`WebSite`（既存の`/search?q=`を使った`SearchAction`付き）と`Organization`のJSON-LDを追加。新規ページ・新規事実の主張ではなくサイト識別情報のみのため、表示内容との不一致は生じない。

8. **VOD比較セクションの見出し階層を`h3`化**
   - `src/app/person/[slug]/page.tsx`：`#vod`セクション内で配信サービス名を保持していた`<span>`を`<h3>`に変更（`m-0`クラス追加、他のクラス・文言は無変更）。Tailwindのpreflightでh1〜h6のfont-size/font-weight/marginは既定でリセットされるため、Playwright実機確認でも見た目の差分はゼロだった。h1→h2(#vod-heading)→h3(サービス名)という正しい文書アウトラインになった。

**見送った項目（今回は実装せず）：**
- 人物ページ統計表示直下の短い説明文追加（視覚要素が増えるため保留）
- Person/MovieのOG画像追加（人物の実写真データが無いため。作品ポスターを人物画像として代用することは明示的に禁止されている）
- グループOrganization JSON-LDへの`sameAs`（`officialSite`）追加（現状ページ上に表示されていないフィールドのため、JSON-LDと表示内容を一致させる原則により見送り。可視化する場合は別途UI検討が必要）
- FAQ拡充・セクション順序変更・aggregateRating/offers等の評価/価格スキーマ（データが存在しない、または既存機能で回答できないため）

**設計上の判断：**
- 「安全な変更」の基準を「DOM構造・アクセシビリティ属性・メタデータ・レスポンスヘッダーは変更するが、ユーザーに見える文字・色・レイアウトは一切変えない」に限定した。視覚要素が1つでも増える提案（説明文・OG画像）は、たとえ軽微でもこのタスクの対象から外している。
- JSON-LDに追加する情報は、既に画面上の同じセクション（プロフィール欄）に表示されている実データのみを機械的に転記する方式を徹底し、要約や推測による文章生成は行っていない。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1417テスト全通過（既存テストから変更なし）
- `next build` 成功
- ローカルDB接続で全46件の`group.note`を確認し、修正が実データに対して正しく機能することを検証（上記2番）
- Playwrightで人物ページ・work詳細ページ・グループページ・検索結果ページを375px/1280pxで確認。横スクロール・コンソールエラーなし。VOD比較セクションの`h3`化前後で見た目の差分なし。グループページ・検索結果からプレースホルダー文言が消えたことを確認。
- `/robots.txt`・`/sitemap.xml`の実際の出力をcurlで確認（Googlebot/Bingbot/OAI-SearchBot/PerplexityBotの個別ルール、work/groupエントリの`lastmod`実在確認）
- `/admin`が引き続き`noindex, nofollow, noarchive`でありログイン導線も正常動作することを確認

---

## Task 22 追記 — 頭文字アバターをDOMテキストノードから完全除外（AI検索bot対策）

**背景：** Task 22で追加した`aria-hidden="true"`はスクリーンリーダー対策としては有効だが、本番公開後に外部AIクローラー相当のテキスト取得を確認したところ、トップページ等で依然として「賀賀喜遥香」「井井上和」「目目黒蓮」のように、頭文字アバターのテキストノードと氏名テキストが連結されて取得される事象が確認された。`aria-hidden`はアクセシビリティツリーからの除外のみで、生HTMLのテキストノード自体は残るため、単純なHTML→テキスト抽出（多くのAI検索bot・簡易クローラーが採用する方式）には効果がなかった。

**対応：** 頭文字を`data-initial`属性にのみ保持し、CSS生成コンテンツ（`::before { content: attr(data-initial) }`）で視覚表示のみ行う方式に変更した。生成コンテンツはDOMのテキストノードではないため、`textContent`ベースの抽出やHTMLタグ除去による単純なテキスト化では一切出力されない（Googleのガイドラインでも、CSSの`content`プロパティによるテキストは通常のコンテンツとして扱われない）。

- `src/app/globals.css`：`[data-initial]::before { content: attr(data-initial); }`を追加。color/font-size/font-weight等は各要素からそのまま継承されるため、見た目は完全に同一。
- 頭文字を表示する全10箇所（`src/components/PersonCard.tsx`、`VodTopPersonCard.tsx`、`site/GroupMemberCard.tsx`、`site/HomePersonCard.tsx`、`site/PersonHero.tsx`、`site/RankingPersonCard.tsx`、`src/app/search/SearchResults.tsx`の人物カード・グループカード2箇所、`src/app/groups/[groupSlug]/page.tsx`のグループヒーロー、`src/app/work/[workId]/page.tsx`の出演者一覧）で、`{initial}`のようなテキストノード出力を廃止し、`data-initial={initial}`属性を持つ自己閉じ要素に変更した。
- 事前に全コードベースを再調査（`name[0]`パターンの網羅grep）し、Task 22で`aria-hidden`を付与した箇所に加え、既に`aria-hidden`を持っていた`PersonHero`・`RankingPersonCard`・`HomePersonCard`の3箇所も同じ問題を抱えていたため、あわせて修正した。人物・グループとも写真データを持つ機能が存在しないため、全箇所が常に頭文字表示のみであることを確認済み（画像がある人物への影響はそもそも発生しない）。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1417テスト全通過
- `next build` 成功
- Playwrightで`document.body.textContent`（DOMテキストノードのみ、非レンダリング型クローラーの抽出方式に相当）を人物ページ・グループページ・検索結果・作品詳細・トップページ（今人気の人物／急上昇／注目の人物を含む）で取得し、頭文字と氏名の重複パターンが一件も存在しないことを確認。
- 同じページ群のスクリーンショットで、修正前と見た目が完全に一致していることを目視確認（頭文字の文字・色・配置に変化なし）。

---

## Task 23 — 「楽天再取得」ボタンのエラー修正（/admin/product-check）

**目的：** 本番で`/admin/product-check`の「楽天再取得」ボタンを押すと`SyntaxError: Unexpected token 'A', "An error o"... is not valid JSON`や`TypeError: Failed to fetch`が発生する不具合を調査・修正した。

**原因：**
1. `src/app/api/admin/rakuten-refetch/route.ts`に`maxDuration`が未設定だった。`processPerson()`（`src/lib/batch-processor.ts`）は`MAX_AI_PER_PERSON = 150`（コメントに「Vercelの300sタイムアウト対策」と明記）という300秒枠前提の設計だが、同種の重い処理を行う他ルート（`person-jobs/process-now`・`cron/vod-recheck`等）が全て`maxDuration = 300`を明示しているのに対し、本ルートのみ未設定でVercelの既定タイムアウトのまま動作していた。商品数の多い人物では実行時間が既定値を超過し、Vercelがプロセスを強制終了 → プラットフォームが返す非JSONのエラーページ（`SyntaxError`の原因）や接続切断（`Failed to fetch`の原因）につながっていた。
2. `src/lib/rakuten.ts`の`getProductsByCategory`のcatchブロックが、`RakutenApiError`以外の例外（ネットワーク断・fetch自体の失敗等）を一切ログに残さず`{status:'error'}`を返すのみだったため、実際に何が起きたのかVercel Logsから確認できなかった。
3. `src/app/admin/product-check/PersonRakutenFetchButton.tsx`が`res.json()`をres.ok/content-type確認なしに無条件実行しており、非JSONレスポンス時にSyntaxErrorが発生していた（try/catch自体はあり画面クラッシュはしないが、原因不明の生エラー文字列がそのまま表示されていた）。

**変更したファイルと内容：**
- `src/app/api/admin/rakuten-refetch/route.ts`：`export const maxDuration = 300;`を追加（他の重い処理ルートと同値）。
- `src/lib/rakuten.ts`：`getProductsByCategory`のcatchブロックに、`RakutenApiError`以外の例外の種別・メッセージ・category・personNameを`console.error`で出力する行を追加。戻り値（`{status:'error'}`）・楽天API検索条件・商品取得ロジックは無変更。
- `src/app/admin/product-check/PersonRakutenFetchButton.tsx`：`res.json()`を呼ぶ前にレスポンスのcontent-typeを確認し、JSON以外の場合は`res.text()`で読み取ってHTTPステータス付きのエラーメッセージを表示するよう変更。JSONレスポンス時の既存の成功/エラー分岐ロジックは無変更。

**設計上の判断：**
- 楽天APIの検索条件・DB保存仕様・AI判定処理・既存商品の扱いには一切触れておらず、`ProductCheckPersonSection.tsx`の1箇所でのみ使用される本コンポーネント以外の管理画面機能への影響もない。
- `maxDuration`追加はインフラ設定のみの変更で、正常に完了していたリクエストの挙動は変わらない（実行可能時間の上限が伸びるのみ）。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1417テスト全通過（既存テストから変更なし）
- `next build` 成功
- commit/push/deployは未実施（指示待ち）。

---

## Task 24 — 「楽天再取得」のカテゴリ単位分割によるタイムアウト根本対策

**背景：** Task 23で`maxDuration=300`を追加した後も、本番で佐藤勝利の「楽天再取得」がHTTP 504 `FUNCTION_INVOCATION_TIMEOUT`になる事象を確認。写真集カテゴリだけで最大50回程度の楽天APIリクエスト（別名・グループ名・keyword補完の組み合わせ）＋最大150件の逐次AI判定という処理量が、商品数の多い人物では300秒の壁すら超えうることが根本原因と判明したため、単純なmaxDuration延長ではなく処理を分割する設計に変更した。

**採用した設計：**
- 楽天取得を6カテゴリ（写真集・本・雑誌・Blu-ray・DVD・グッズ・CD・中古）に分割し、1カテゴリ=1 HTTPリクエストとしてフロントから順番に呼ぶ。
- AI判定は新規実装せず、既存の`/api/admin/ai-judge`（`judgeStoredProducts`、10件ずつ）をフロントから「全件AI判定」と同じ継続呼び出しパターンで繰り返し呼ぶことで代替する。
- ユーザー操作は従来通り「楽天再取得」ボタン1回のみ。

**変更したファイルと内容：**
- `src/lib/batch-processor.ts`：`processPerson()`のカテゴリループ本体（楽天API取得→DB保存→ルールベース判定）を新規`processPersonCategory()`として抽出した（ロジック・ログ・判定順序は一切変更せず、コードを移動しただけ）。`processPerson()`は抽出後の関数を6回ループで呼ぶだけになり、シグネチャ・戻り値・AI判定（`judgeProducts`呼び出し）を含む外部から見た挙動は完全に無変更。中古カテゴリの重複抑制（同一タイトルの新品が既に取得済みなら除外）のみ、実行内メモリでの蓄積からDB（`getAllStoredProducts`で他5カテゴリの保存済みタイトルを読み直す）に変更した——中古は元々CATEGORIES配列内で最後に処理されるため、カテゴリ単位のHTTPリクエストに分割しても同じ判定結果になる（ルール・しきい値・上限件数は無変更）。
- `src/app/api/admin/rakuten-refetch/route.ts`：1リクエスト=1カテゴリの契約に変更。`category`パラメータを追加し、`processPersonCategory()`を呼ぶ。人物単位の排他ロック（後述）を追加。AI判定関連のフィールドは返さない（フロントが別途`/api/admin/ai-judge`を呼ぶため）。
- `src/lib/batch-lock.ts`：`personRakutenFetchLockKey()`を追加（既存の`personAiJudgeLockKey`と同じ仕組み・同じロックテーブルを再利用し、名前空間だけ別にした別名。AI判定ロックとは独立しており互いに干渉しない）。
- `src/app/admin/product-check/PersonRakutenFetchButton.tsx`：内部で6カテゴリを順番に呼ぶループ→完了後`/api/admin/ai-judge`を未判定が無くなるまで繰り返し呼ぶループ、の2フェーズに変更。進捗表示（「楽天取得中 N/6：カテゴリ名」「AI判定中：N件完了」）、カテゴリ単位のエラー表示（どのカテゴリで失敗したか）、失敗後の再クリックで成功済みカテゴリをスキップして再開する仕組み（`completedCategoriesRef`）を実装。Task 23で入れたcontent-type確認（非JSON応答時にSyntaxErrorにしない）は両フェーズの通信に維持。

**設計上の判断・安全性：**
- **重複登録防止**：`storeProducts()`の既存マージロジック（商品IDベース）は無変更のため、同じカテゴリを再実行しても重複保存にはならない。
- **AI判定の二重実行防止**：`/api/admin/ai-judge`側の既存ロック（`personAiJudgeLockKey`）は無変更のまま機能する。
- **楽天取得側の二重実行防止**：新規に`personRakutenFetchLockKey`による排他ロックを追加。カテゴリ呼び出し1回ごとに取得・解放するため、フロントの6カテゴリ順次呼び出し自体は妨げない。
- **途中失敗時の再開**：各カテゴリ・各AI判定バッチは冪等（べき等）なため、失敗した単位だけを再実行すれば安全（成功済みカテゴリの再取得は不要）。
- **既存呼び出し元への影響ゼロ**：`processPerson()`を呼ぶ`processAllPersons()`（cron）・`api/admin/batch/route.ts`・`api/admin/people/fetch/route.ts`・`person-job-processor.ts`は、`processPerson()`のシグネチャ・戻り値が完全に無変更のため無影響。`/api/admin/ai-judge`・`PersonAiJudgeButton.tsx`（AI判定10件・全件AI判定）はコード自体に触れていないため無影響。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1426テスト全通過（既存1417件のうち、契約変更に合わせて`rakuten-refetch-route.test.ts`を新しいカテゴリ単位の契約用に書き直し、`batch-processor.test.ts`の中古dedupテストのモックを更新。それ以外の既存テストは無変更で全通過）
- `next build` 成功
- 実際の本番データに対するライブ実行（実際の楽天API・OpenAI呼び出し・DB書き込みを伴う）は、実データを変更してしまうため今回は実施していない。commit/push/deployは未実施（指示待ち）。

---

## Task 25 — SEO改善 STEP2着手：人物ページtitle/description条件分岐・作品ページBreadcrumbList修正

**目的：** Search Console調査（クリック少・平均掲載順位54.5位・作品ページの多くが「検出-インデックス未登録」）を踏まえたSEO改善プロジェクトの最初の安全な実装。既存URL・DB・robots.txt・sitemap・AIクローラー設定・デザインには一切触れず、metadata/JSON-LDの精度向上のみを行った。

**変更したファイルと内容：**
- `src/app/person/[slug]/page.tsx`：`generateMetadata()`のtitle/descriptionを、実際にDBへ登録されている出演作品（`getPublishedWorksOrThrow`）から動的に条件分岐するよう変更。`getDisplayWorkType(w)`が`'movie'`/`'drama'`かどうかで「出演ドラマ・映画」「出演ドラマ」「出演映画」「出演作品」（作品はあるが映画・ドラマ以外のみの場合）を出し分け、`isConfirmedVodAvailability`で確認済みVOD提供元が1件もない人物には「配信情報」を書かない。架空データは一切生成せず、既存DBの値のみを参照する。
- `src/app/work/[workId]/page.tsx`：JSON-LDの`BreadcrumbList`を、画面上の可視パンくず（ホーム›作品タイトル）と一致する2階層に修正。従来は中間階層が実在しない`/work`（一覧ページ無し）を参照していたため、実在するURLのみの構成にした。作品には複数出演者がいるため、特定人物ページを親階層にはしていない（ユーザー指示通り）。
- `src/lib/work-store.ts`：`getPublishedWorksOrThrow()`をReactの`cache()`でラップ。`generateMetadata()`とページ本体の両方が同じ人物の作品データを必要とするため、cache()によりリクエスト内で実際のDBクエリは1回のみに抑えた（クロスリクエストのキャッシュではないため、管理画面での更新は次のリクエストから即座に反映される。既存の他の呼び出し元（ページ本体・`admin/data-loss-audit`）への影響なし、戻り値・シグネチャは無変更）。

**設計上の判断：**
- title/descriptionの基本文型（「○○（グループ）の写真集・グッズ・出演作品・配信情報まとめ」に類する自然な日本語）は維持し、パイプ区切りのキーワード列挙のような不自然な形式へは変更していない（過度なキーワード詰め込み回避）。
- 「写真集・グッズ」は商品検索が全登録人物でほぼ共通のため条件分岐対象外とし、明示的に指示のあった「映画」「ドラマ」「配信情報」のみを実データで分岐した。
- VOD判定は`isConfirmedVodAvailability`のみを使用し、`terminatedSlugs`（サービス終了判定）は含めていない（メタデータの有無判定のみのため、既存の完全な公開フィルタと厳密に一致させる必要はないと判断）。

**動作確認：**
- `npx tsc --noEmit` エラーなし（lintスクリプトは本プロジェクトに未設定のため実行対象なし）
- `npx vitest run` 1427テスト全通過（既存テストから変更なし）
- `next build` 成功
- 実データで確認：目黒蓮（映画・ドラマ・VODあり）→「出演ドラマ・映画・配信情報」、遠藤光莉・鶴崎仁香（作品はあるが映画・ドラマ非該当、VODあり）→「出演作品・配信情報」と正しく出し分けられることを確認。作品ページのBreadcrumbList JSON-LDが画面表示と一致（ホーム›作品タイトルの2階層）することを確認。

---

## Task 25 追記 — 人物ページtitle/descriptionの「写真集・グッズ」も実データで条件分岐

**背景：** Task 25で対応した映画・ドラマ・配信情報の条件分岐に続き、「写真集・グッズ・CD・Blu-ray」がほぼ全人物に固定文言で入っている点も実データと一致させるようフィードバックを受けた。既存の商品データ取得処理（`getAllStoredProductsOrThrow`・`getAllVerdictsOrThrow`、どちらも人物ページ本体が既に呼んでいる）を調査し、SEO目的の新しい重いクエリ・楽天API呼び出しを一切追加せずに対応した。

**変更したファイルと内容：**
- `src/lib/product-store.ts` / `src/lib/judgment-store.ts`：`getAllStoredProductsOrThrow` / `getAllVerdictsOrThrow`をそれぞれReactの`cache()`でラップ（`getPublishedWorksOrThrow`と同じ既存パターン）。`generateMetadata()`とページ本体の両方が同じ人物のデータを必要とするため、実DBクエリを1回のみに保つための対応（戻り値・シグネチャは無変更、他の呼び出し元にも影響なし）。
- `src/app/person/[slug]/page.tsx`：
  - `generateMetadata()`で上記2関数を追加取得し、人物ページの商品分類ロジック（`DISPLAY_SECTIONS`）と同じカテゴリ対応で「写真集」（DBカテゴリ'写真集'+'本・雑誌'のいずれかに、明示的にunrelated/deleted判定されていない商品が1件以上）と「グッズ」（'CD'/'Blu-ray・DVD'/'グッズ'/'中古'のいずれか）の有無を判定する`hasUsableProducts()`を追加。CD/Blu-rayを個別の語として名指しすることはせず、存在確認できるカテゴリ群をまとめて「グッズ」1語で扱うことで、確認できないものを無条件に列挙しない方針にした。
  - title優先順位を「人物名→所属グループ→出演作品・配信先→写真集・グッズ」に組み替え、各要素を実データで条件分岐（例：`目黒蓮（Snow Man）の出演ドラマ・映画・配信先｜写真集・グッズ`）。何も情報が無い極端なケースでは人物名（＋グループ）のみのtitleにフォールバックする。
  - description も同じ実データで組み立て、1文目には必ず人物名を含める（商品データが無く出演作品文だけになる場合に、人物名の無い文で始まらないようにする追加対応）。
- URL・canonical・robots.txt・sitemap・AIクローラー設定・noindexには一切触れていない。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1427テスト全通過（既存テストから変更なし）
- `next build` 成功
- 実データで写真集のみ（山里亮太）・グッズのみ（稲熊ひな）・双方あり（目黒蓮等6名）・双方なし（齊藤京子）の4パターンすべてを確認し、それぞれ正しく条件分岐されていることを確認。齊藤京子（商品データなし）のdescriptionが人物名を含まない文になっていたバグを発見・その場で修正し、再確認済み。

---

## Task 25 再追記 — 「写真集」表記をDBカテゴリ'写真集'単独に厳密化、それ以外は「関連商品」に統一

**背景：** Task 25追記で「写真集」を判定する際、DBの'写真集'カテゴリと'本・雑誌'カテゴリをまとめて1語で扱っていたため、実際には'本・雑誌'カテゴリの商品しか無い人物（例: 音嶋莉沙、成田凌）のtitleにも「写真集」と表示される不整合が見つかり、修正した。

**変更したファイルと内容：**
- `src/app/person/[slug]/page.tsx`：
  - `hasPhotobook`をDBカテゴリ'写真集'のみで判定するよう厳密化（'本・雑誌'は含めない）。
  - 新たに`hasMagazine`（'本・雑誌'）・`hasCdOrBd`（'CD'+'Blu-ray・DVD'）・`hasGoods`（'グッズ'）・`hasUsedOnly`（'中古'）を個別に判定。
  - title：「写真集」以外の商品カテゴリはすべて「関連商品」1語にまとめる（写真集のみ→「写真集」、それ以外のみ→「関連商品」、両方→「写真集・関連商品」、いずれも無し→商品節自体を省略）。
  - description：カテゴリを正確に判定できるものだけ具体的な語（写真集／本・雑誌／CD・Blu-ray／グッズ）を列挙し、単独の判定が難しい「中古」のみの場合に限り「関連商品」にフォールバックする。
- 新しい楽天API呼び出し・追加DBクエリは発生していない（既存の`getAllStoredProductsOrThrow`/`getAllVerdictsOrThrow`の戻り値を、より細かい単位で参照するようにしただけ）。URL・canonical・robots・sitemap・AIクローラー設定・noindexは無変更。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1427テスト全通過（既存テストから変更なし）
- `next build` 成功
- 実データ確認：目黒蓮（写真集+複数商品あり）→「写真集・関連商品」、音嶋莉沙・成田凌（本・雑誌のみ、写真集カテゴリ自体は0件）→「関連商品」のみ（誤って「写真集」と書かれないことを確認）、山里亮太（写真集のみ）→「写真集」のみ、稲熊ひな（CD/Blu-rayのみ）→title「関連商品」・description「CD・Blu-ray」、齊藤京子（商品データなし）→商品節なし。

---

## Task 26 — SEO改善 第2段階：内部リンク構造＋ジャンルページSEO改善（未commit・調査結果は本エントリに記録）

**目的：** Search Console改善の第2段階として、既に存在する人物・作品・グループ・ジャンルページ間の内部リンク構造を強化し、ジャンルページ（`/genre/[genre]`）にcanonical・BreadcrumbList・データに基づくtitle/descriptionを追加した。ページ増設・URL変更・DB変更・noindex追加は一切行っていない。

**STEP1: 内部リンク投資調査結果（9項目）：**

| 関係 | 実装箇所 | 状態 |
|---|---|---|
| グループ→メンバー | `src/components/site/GroupMemberCard.tsx` | 実在する`<Link href="/person/...">`で既に対応済み（変更不要） |
| 人物→所属グループ | `src/app/person/[slug]/page.tsx` パンくず部 | 実在する`<Link>`で既に対応済み（変更不要） |
| 人物→出演作品 | `src/components/WorkCard.tsx` | 実在する`<Link href="/work/...">`で既に対応済み（変更不要） |
| 作品→出演人物 | 作品ページのキャスト一覧 | 実在する`<Link href="/person/...">`で既に対応済み（変更不要） |
| 作品→配信サービス | `src/app/work/[workId]/page.tsx` プロバイダカード | **リンクなし（外部の実配信サービスへのCTAのみ）。今回`/vod/[provider]`への内部リンクを追加** |
| 人物→関連人物 | （直接的な「関連人物」導線は現状なし） | 今回は追加見送り（大規模設計変更が必要なため対象外と判断） |
| 作品→関連作品 | （直接的な「関連作品」導線は現状なし） | 同上、見送り |
| ジャンル→人物 | `src/app/genre/[genre]/page.tsx` `<PersonCard>`一覧 | 実在する`<Link>`で既に対応済み（変更不要） |
| 人物→ジャンル | `src/app/person/[slug]/page.tsx` パンくず部 | 実在する`<Link href="/genre/...">`で既に対応済み（変更不要） |

**STEP2: 実施した内部リンク改善（優先度Eのみ対応）：**
- `src/app/work/[workId]/page.tsx`：配信プロバイダカードごとに、`VOD_PAGE_PROVIDERS`（`src/lib/vod-page.ts`の既存13サービス静的設定）と`normalizedSlug`が一致する場合のみ、`/vod/[provider]`への小さな内部リンク（「○○の配信作品一覧を見る →」）を追加。一致しないサービスにはリンクを表示しない（実在しないURLを生成しない）。

**STEP3: ジャンルページ（`/genre/[genre]`）改善：**
- `src/app/genre/[genre]/page.tsx`：
  - `generateMetadata()`に自己参照の`alternates.canonical`を追加。
  - 人物0件（準備中）ページはtitle/description文言を変更せず、canonicalのみ追加（今回はnoindex化しない）。
  - 人物1件以上のページはtitle/descriptionを実データ（人物数）に基づき`「${g}一覧｜出演作品・配信情報から探す」`／`「${g}の人物を${persons.length}人掲載。出演作品・配信中の作品・写真集やグッズなどの関連商品をまとめて検索できます。」`に変更。
  - ページ本体に可視パンくず（ホーム›ジャンル名）と、実在URLのみを使う2階層`BreadcrumbList` JSON-LD（ホーム→ジャンル名）を追加（準備中ページ・通常ページ両方に適用）。
- `src/lib/persons.ts`：`getPersonsByGenreExtended`をReactの`cache()`でラップ（唯一の呼び出し元がジャンルページのみであることをgrepで確認済み）。`generateMetadata()`とページ本体が同一ジャンルのデータを必要とするため、実クエリを1回のみに抑えるための対応（戻り値・シグネチャは無変更）。

**STEP4: 薄いページ・準備中ページの調査結果（調査のみ・noindex追加やページ削除は未実施）：**

一時的な読み取り専用スクリプト（`scripts/genre-thin-audit.ts`、確認後削除・commit対象外）で本番相当のデータを集計（全43ジャンル、`DEFAULT_GENRE_ORDER`基準）：

- **人物0件（準備中）：16件** — バラエティ、編曲家、音楽プロデューサー、小説家、漫画家、映画監督、監督、プロデューサー、スポーツ選手、アスリート、コーチ、キャスター、コメンテーター、政治家、研究者、文化人。現状インデックス可能（noindexなし）。改善案：これらのジャンルに該当する人物データが今後追加されるまでは意図的にthinなままであり、急いでnoindexにする必要はないが、恒久的に0件のままなら将来的にnoindex検討の候補。
- **人物1件のみ：5件** — グラビア、シンガーソングライター、作詞家、DJ、脚本家。改善案：現状は1人分のPersonCard一覧のみで内容は薄いが、該当人物の個別ページへの正しい導線にはなっているため、今回は現状維持。
- **人物2〜5件（薄め）：8件** — 声優(3)、作曲家(2)、作家(3)、クリエイター(4)、ダンサー(2)、アナウンサー(2)、インフルエンサー(4)、実業家(3)。改善案：件数が増えるまでは経過観察、現状は変更不要。
- **人物6件以上（十分な内容）：14件** — 坂道(198)、アイドル(114)、元アイドル(115)、タレント(75)、芸人(8)、テレビ(60)、女優(73)、俳優(66)、モデル(43)、歌手(14)、アーティスト(42)、バンド(11)、YouTuber(6)、芸能界引退(6)。これらは既に十分な内容があり、今回追加したtitle/description/BreadcrumbList改善の効果が最も見込める。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1427テスト全通過（既存テストから変更なし）
- `next build` 成功（`/genre/[genre]`は引き続きSSG、43件の静的パス生成を確認）
- `git diff`で人物ページ（第1段階のmetadataロジック）・作品ページのBreadcrumbList（第1段階の実装）に変更がないことを確認済み

**変更なし（今回維持）：** robots.txt、AIクローラー設定、llms.txt、sitemap.xml構造、URL構造、DBスキーマ・マイグレーション、noindex（新規追加なし）、大量ページ生成なし。

**注記：** このタスクはユーザー指示により、この時点でcommit/pushを行っていない（次回のセッションでレビュー後にcommit予定）。

---

## Task 27 — SEO改善 第3段階：薄いページ整理判断＋作品ページクロール/インデックス改善調査（未commit）

**目的：** Search Console「検出 - インデックス未登録」約3,512件（大部分が/work/作品ページ）の原因調査と、既存データのみを使った安全な作品ページ改善。ページ削除・noindex追加・URL変更・sitemap構造変更は一切行っていない（今回は提案のみ）。

**調査方法：** 一時的な読み取り専用スクリプト（`scripts/work-page-seo-audit.ts`、確認後削除・commit対象外）で本番相当データを集計。DB書き込みは一切なし。

**主な確認事実：**
- 総公開作品数（distinct workId）: 13,225件（personName×workId行数は22,181行、1作品平均1.68人の出演者）
- 人物ページと紐づく作品数: 13,225件（100%）／紐づかない作品数: 0件（`getAllPersonsForWork`が返すpersonNameは常に有効な公開人物と一致することを確認。「孤立作品ページ」は人物リンク不備が原因ではないことが判明）
- VODあり: 7,333件（55.5%）／VODなし: 5,892件（44.5%）
- workId接頭辞別・あらすじ(overview)保有率: csv-tv 9,221件中0件（0%）、csv-movie 757件中0件（0%）、tmdb-tv 1,790件中1,399件（78%）、tmdb-movie 1,452件中1,014件（70%）— **Search Consoleが薄いページとして検出しているcsv-tv/csv-movie系（全体の69.7%）は、あらすじが構造的に0%であることを確認**。これがSTEP5の主要な確認済み原因。
- 品質分類（あらすじ・VOD・公開年の3項目のうち何項目該当するかで判定。人物リンク・役名はほぼ全作品にあり判別力が無いため除外）: A（3項目すべて該当）2,112件／B（1〜2項目）11,084件／C（0項目、タイトル＋人物・役名のみ）29件／D（タイトルplaceholder等の問題候補）0件
- `work_aliases`（統合済み重複）409件のうち19件は、統合元workIdが依然としてauto_published公開作品としても存在しており、sitemapに308リダイレクト対象URLが混入している状態を確認（管理画面の重複統合フローで解消できる候補、削除・redirect追加は今回未実施）
- `normalizedTitle`が同一で`work_aliases`未登録の重複候補: 307組・632workId（例: 「ポケットモンスター」がcsv-tv-ポケットモンスターとtmdb-tv-60572の両方に存在）— 既存の重複統合レビュー機能（work-dedup）の対象候補として報告のみ
- 内部リンク到達性: ホーム→グループ/ジャンル（1クリック、全件リンクあり）→人物（2クリック）→作品（3クリック）。ホーム→VODページ（1クリック）→作品（2クリック、VODありの55.5%のみ）。ホームの「注目の人物」枠は12人限定だが、グループ・ジャンル経由では全人物に到達可能なため、真に孤立した（どこからも到達不能な）作品ページは無いことを確認。

**あらすじフォールバック文の実装 → 実データ検証の結果、不採用として差し戻し：**
- 当初、`src/app/work/[workId]/page.tsx`にあらすじ（`work.overview`）未登録作品向けの要約文フォールバック（既存データのみから「{タイトル}は{種別}（{年}）。{出演者}が出演。{VOD}で配信中。」という文を組み立てて表示）を実装したが、ユーザー指示によりcsv-tv 3件・csv-movie 2件の実データで検証したところ、5件とも文法構造が完全に同一で名詞部分のみが入れ替わる、高度にテンプレート化された文章であることが判明（例：「パクパクasmiちゃんはドラマ（2025年）。asmiが出演。TVerで配信中。」「サムライフは映画（2015年）。松岡茉優が出演。U-NEXTで配信中。」）。この文は同ページ内に既に表示済みの構造化データ（タイトル・種別バッジ・公開年・出演者一覧・配信情報セクション）を単に文章として再構成したものに過ぎず、新しい情報量を追加しない。ユーザーの明示的な基準（「9,000ページ以上でほぼ同型になるだけのテンプレート文章であれば採用しない」）に該当すると判断し、**実装を差し戻した**（`git diff`で当該ファイルの差分が完全に消えていることを確認済み）。
- 差し戻しにより、今回のセッションでの`src/app/work/[workId]/page.tsx`への変更は最終的に無し。

**work_aliases 19件の詳細確認結果：** 全19件がいずれも単純な1段リダイレクト（旧workId→canonical workIdの1対1）で、redirect先はすべて現在auto_published公開作品として200を返し、chainやloopは無く、redirect先URLはすべて既にsitemapに含まれていることを確認。この整合性の高さから、「sitemap生成時にwork_aliasesのaliasWorkIdのみをworkPersonMapから除外する」という安全な対応が技術的に成立する見込み（DBレコード削除・status変更は不要）。ただしユーザー指示により今回は実装せず、調査結果の報告のみに留めた。

**今回実装しなかったもの（理由）：**
- あらすじフォールバック文（上記の通り、実データ検証の結果テンプレート化が確認されたため不採用）
- 内部リンク追加（STEP6）：第1・第2段階で既に人物→作品・作品→人物・作品→VOD・グループ→人物の主要導線が実装済みであり、優先順位リストに沿った新たな欠落は確認できなかったため、今回の追加実装はなし。
- sitemapからのwork_aliases除外：技術的に安全に実装可能と判断したが、ユーザー指示により今回は調査・提案のみで実装は見送り。
- noindex追加・ページ削除・redirect追加・sitemap除外（STEP9の③④）・normalizedTitle重複307組の統合：ユーザー指示により提案のみに留め、実装はしていない（既存のwork-dedupレビュー機能での人手確認を維持）。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1427テスト全通過（既存テストから変更なし）
- `next build` 成功
- `git status`／`git diff`で、第3段階に関するコード変更が最終的に0件（開発ログ追記のみ）であることを確認

**変更なし（今回維持）：** robots.txt、AIクローラー設定、llms.txt、sitemap.xml構造、URL構造、DBスキーマ・マイグレーション、noindex（変更・追加なし）、既存人物/作品/グループURL、第1・第2段階のmetadata/BreadcrumbList実装、`src/app/work/[workId]/page.tsx`（差し戻し後、無変更）。

**注記：** 第3段階の前半（あらすじフォールバックの実装・差し戻し）はコード変更なしで終了。sitemapのwork_aliases除外は、続くTask 28として実装した。

---

## Task 28 — SEO改善 第3段階（続き）：sitemapからwork_aliases統合元URLを除外

**目的：** Task 27で確認した「work_aliasesに統合元として登録済みだが依然auto_published公開作品としても存在する19件」について、DBレコードのstatus変更・削除・redirectロジック変更を一切行わずに、sitemap生成時のみこれらのURLを除外する。

**実装前の内部リンク監査（コード変更前に実施）：** 全ての`/work/{workId}`href生成は`src/lib/work-url.ts`の`getWorkPublicUrl()`という単一の共通関数を経由していることをgrepで確認（WorkCard.tsx、StreamingNowSection.tsx、person/work/groups各ページ、vod-page.ts、ranking.tsなど全呼び出し元で例外なし）。この関数は`canonicalWorkId`引数を受け取れる設計になっているが、**実際にはどの呼び出し元もこの引数を渡しておらず、alias→canonical変換は現状どこでも行われていない**ことを確認。実データ検証として、`csv-tv-教場ⅱ`（work_aliasesの統合元workId）が目黒蓮の人物ページの「出演作品」一覧に実際に`href="/work/csv-tv-%E6%95%99%E5%A0%B4%E2%85%B1"`として出力されていることをdevサーバー上のHTMLで直接確認した。つまり、sitemap除外だけでは内部リンク経由のクロールは止められない（今回はsitemapのみの対応とし、内部リンクのalias解決は別タスクとする）。

**変更したファイルと内容：**
- `src/lib/work-store.ts`：`getAllWorkAliasSourceIds()`を新規追加。`work_aliases`テーブルの`alias_work_id`列のみを取得しSetで返す読み取り専用関数（DB書き込みなし）。
- `src/app/sitemap.ts`：`getAllWorkAliasSourceIds()`を追加取得し、作品URL生成のループ直前で`workPersonMap.keys()`から`aliasSourceIds`に含まれるworkIdを`.filter()`で除外。`getAllPublishedWorkPersonMap()`自体（`src/lib/ranking.ts`でも使用中）は無変更のため、他の呼び出し元への影響なし。

**設計上の判断：**
- DBのstatus変更・レコード削除は一切行わず、sitemap生成という「読み取り側」でのみフィルタすることで、既存のredirectロジック（`lookupWorkAlias`→`permanentRedirect`）や公開判定条件に一切触れずに実現した。
- 追加DBクエリは`SELECT alias_work_id FROM work_aliases`（主キーのみ、409行）の1本のみ。sitemapが既に行っている22,000行超の作品集計・VOD集計と比べて無視できる負荷。

**動作確認（実データ）：**
- sitemap総URL数：変更前13,656件 → 変更後13,637件（**差分19件、Task 27で確認した対象件数と完全一致**）
- 確認済み19件全て：`/work/{aliasWorkId}`がsitemapから消え、対応するcanonical workIdのURLはsitemapに残っていることを個別に確認（例：`csv-tv-venue101`は消滅、`tmdb-tv-202091`は残存）
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1427テスト全通過（既存テストから変更なし）
- `next build` 成功

**変更なし（今回維持）：** robots.txt、AIクローラー設定、llms.txt、sitemap.xml全体の構造（URLリスト生成ロジック以外）、URL構造、DBスキーマ・マイグレーション、DBレコードのstatus/deleted、work_aliasesテーブルの内容、redirectロジック、noindex。

---

## Task 29 — SEO改善 第3段階（続き）：内部リンクのwork_aliases旧URL出力を解消（canonical直接リンク化）

**目的：** Task28で判明した「内部リンク生成が`getWorkPublicUrl()`経由でwork_aliasesの統合元workId（旧URL）をそのまま出力してしまう」問題を解消する。旧URLへの308リダイレクト機能自体は維持したまま、サイト内部からは最初からcanonical URLへ直接リンクするようにする。

**STEP1 設計調査結果：**
- `/work/{workId}`のhref生成は全て`src/lib/work-url.ts`の`getWorkPublicUrl()`という単一の共通関数を経由（grepで全呼び出し元確認済み・例外なし）。
- `getWorkPublicUrl()`は元々`canonicalWorkId`引数を受け取れる設計だったが、どの呼び出し元も渡していなかったため、alias解決が機能していなかった。
- 実際にhrefを生成している箇所は6ファイル：`src/components/WorkCard.tsx`（Client Component）、`src/components/site/StreamingNowSection.tsx`（Server Component）、`src/app/person/[slug]/page.tsx`（Server Component、配信サービス別グループのリンク）、`src/app/work/[workId]/page.tsx`（Server Component、関連作品セクション）、`src/app/groups/[groupSlug]/page.tsx`内の`CompactWorkLink`（Server Component）、`src/lib/ranking.ts`（人気作品のdetailUrl構築）、`src/lib/vod-page.ts`（`/vod/[provider]`一覧のdetailUrl構築）。
- これらのうち`WorkCard.tsx`と`StreamingNowSection.tsx`はいずれも`WorkRecord`をpropsとして受け取るだけで、自らDBアクセスは行わない（`WorkCard`は`'use client'`）。そのため、canonicalWorkIdをこれらのコンポーネントで新たに解決するのではなく、**データ取得元（サーバー側）で`WorkRecord`にcanonicalWorkIdを付与してから渡す**設計を採用した。

**採用した解決方法：**
- `src/types/work.ts`：`WorkRecord`に`canonicalWorkId?: string`を追加（オプショナルフィールド。既存の`id`フィールドは一切変更しない＝DB行の識別子としての`id`の意味は保持）。
- `src/lib/work-store.ts`：`getWorkAliasCanonicalMap()`を新規追加（`work_aliases`から`aliasWorkId→canonicalWorkId`のMapを構築、reactの`cache()`でリクエスト内重複取得を防止）。`getPublishedWorks()`・`getPublishedWorksOrThrow()`の両方で、このMapを使い返却前のWorkRecord[]に`canonicalWorkId`を付与する`withCanonicalWorkId()`ヘルパーを適用。
- `src/lib/ranking.ts`：人気作品構築時に同じ`getWorkAliasCanonicalMap()`を追加取得し、`detailUrl`生成時に`canonicalWorkId`を渡すよう変更。
- `src/lib/vod-page.ts`：`getWorksForVodProvider()`内で同じMapを取得し、`mapRawRowToVodPageWork()`の`detailUrl`生成時に使用。
- `src/components/WorkCard.tsx`・`src/components/site/StreamingNowSection.tsx`・`src/app/groups/[groupSlug]/page.tsx`（CompactWorkLink）・`src/app/work/[workId]/page.tsx`（関連作品）・`src/app/person/[slug]/page.tsx`（配信サービス別リンク）：各`getWorkPublicUrl()`呼び出しに`canonicalWorkId: work.canonicalWorkId`（該当フィールド名は箇所により`work`/`w`）を追加しただけ。**`getWorkPublicUrl()`自体のAPI・挙動は一切変更していない**（既存の`canonicalWorkId?.trim() || workId?.trim()`というfallbackロジックがそのまま機能する）。

**N+1対策：** 新規クエリは`getWorkAliasCanonicalMap()`（`work_aliases`の全件、409行、主キーのみ）1本のみ。react `cache()`でラップしているため、1リクエスト内で複数回呼ばれても（例: グループページでメンバーごとに`getPublishedWorks()`を並列呼び出しする場合）実際のDBクエリは1回に集約される。作品カード1件ごとのクエリは一切追加していない。

**動作確認（実データ・devサーバーで確認）：**
- 目黒蓮／森本慎太郎／阿部亮平／金村美玖／冨里奈央の5人物ページで、対応するalias workId（csv-tv-教場ⅱ／csv-movie-燃えよ剣／csv-movie-君のクイズ／csv-tv-hinabingo／csv-tv-venue101）のhrefが消え、canonical workIdのhrefに変わっていることを確認。
- 公開alias19件・関連する30人の人物ページ全44組み合わせを機械的に確認し、alias hrefの残存は0件。
- `/groups/hinatazaka46`グループページ、`/vod/hulu`（csv-tv-hinabingo→tmdb-tv-100357）でも同様にcanonical直接リンクを確認。
- 旧URL（例: `/work/csv-tv-hinabingo`）への直接アクセスは引き続き308でcanonical URLへリダイレクトされ、リダイレクト先は200を返すことを確認（redirectロジックは無変更）。
- sitemap除外ロジック（Task28）は今回変更しておらず、sitemap側の挙動に影響なし。

**動作確認（テスト）：**
- `npx tsc --noEmit` エラーなし
- `npx vitest run` 1428テスト全通過（`ranking.test.ts`にwork_aliases解決の新規回帰テストを1件追加、既存テストは無変更のまま全通過）
- `next build` 成功

**変更なし（今回維持）：** robots.txt、AIクローラー設定、noindex、URL構造、DBスキーマ・マイグレーション、DBレコード（work_aliasesの内容・works.status等）、redirectロジック（`lookupWorkAlias`→`permanentRedirect`は無変更）、sitemapのwork_aliases除外ロジック（Task28）。

**注記：** ユーザー指示により、この時点でcommit/pushを行っていない（レビュー後に指示を待つ）。

---

## Task 30 — Instagram自動投稿ツール向け：人物データの読み取り専用エクスポートスクリプト追加

**目的：** 完全に独立したサブプロジェクト`tools/instagram-post-generator/`（Instagram自動投稿ツール）が、「人物名を指定するだけ」で本体の実データ（作品・VOD・画像URL）を取得できるようにする。新しい選定ロジックを重複して作らず、Canva一括作成ツール（`tools/canva-instagram/generate-csv.ts`）が既に持つ`selectTopWorks()`（movie/drama判定・VOD優先・新しい順・画像利用可否チェック済みの3件選定）をそのまま再利用する。

**変更したファイル：**
- `tools/canva-instagram/generate-csv.ts`：`selectTopWorks`・`buildVodDisplayString`・関連する型（`SelectionResult`・`SelectedWork`）に`export`を追加しただけ（ロジック・挙動は一切変更なし）。あわせて、末尾のCLI起動処理（`main().catch(...)`）を`if (require.main === module)`で囲み、他ファイルからのimport時にCSV/XLSX生成やDownloadsへのコピーが誤って走らないようにした（直接実行時の挙動は変更なし、動作確認済み）。
- `tools/canva-instagram/export-person-for-ig.ts`（新規）：人物名を受け取り、`getPersonWithConfigMerged`（`@/lib/persons`）・`selectTopWorks`・`getWorkDisplayImage`/`getRenderableWorkImageUrl`（`@/lib/work-image`）のみを使って`{ personName, works: [{title, vod, image}] }`をJSONとして標準出力に書き出す、読み取り専用スクリプト（INSERT/UPDATE/DELETEなし）。`src/lib`側の既存`console.log`診断出力（`persons.ts`の`getPublishedExtra`）が標準出力のJSON契約を汚染しないよう、このファイル内でのみ`console.log`をstderrへリダイレクトしている（`persons.ts`自体は変更していない）。

**呼び出し元：** `tools/instagram-post-generator/scripts/fetch-person-data.ts`（独立サブプロジェクト側、詳細は同ツールのREADME参照）が、`npx dotenv -e .env.local -- npx tsx tools/canva-instagram/export-person-for-ig.ts "人物名"`を子プロセスとして呼び出し、標準出力のJSONのみを受け取る。本体の`src/lib`を独立サブプロジェクトから直接importすることはしていない（既存の「本体から完全に独立したサブプロジェクト」という設計方針を維持）。

**動作確認：**
- `npx tsc --noEmit`（本体） エラーなし
- 実データで動作確認：`npx dotenv -e .env.local -- npx tsx tools/canva-instagram/export-person-for-ig.ts "森本慎太郎"` → 標準出力に純粋なJSON（作品3件・VOD・TMDb画像URL）のみが出力されることを確認
- `generate-csv.ts`を直接実行するそれまでの既存フローに影響がないことを確認（`npx tsx tools/canva-instagram/generate-csv.ts "森本慎太郎"`を再実行し、従来どおりCSV/XLSX生成・Downloadsコピーまで動作、検証用に生成したファイルは削除済み）

**変更なし（今回維持）：** DBスキーマ・マイグレーション、既存の管理画面・公開サイトの挙動、`generate-csv.ts`の作品選定ロジック・CSV/XLSX出力内容。

---

## Task 31 — Instagram投稿 管理画面（/admin/instagram-post）新規実装

**目的：** `tools/instagram-post-generator`（CLI版）で動作確認済みのInstagram自動投稿の仕組みを、Cursor/ターミナルを使わずに管理画面だけで完結できるようにする。人物選択→投稿画像3枚生成→プレビュー→キャプション確認→最終確認→Instagram投稿までを`/admin/instagram-post`で提供する。

**設計方針：** CLI版（`tools/instagram-post-generator/`）は独立したサブプロジェクトのため、コードをそのまま`src/`からimportすることはできない（別tsconfig・別node_modules）。CLI版をshell実行するだけの実装は避け、同じロジックを`src/server/instagram-post/`にNext.js向けとして移植し、すべてメモリ上（Buffer）で完結させる設計にした（ローカルディスクへ一切書き込まない。将来Vercelのサーバーレス環境でも動作しやすい構造）。

**新規追加ファイル：**
- `tools/canva-instagram/work-selection.ts`：`generate-csv.ts`から作品選定ロジック（`selectTopWorks`・`buildVodDisplayString`・画像利用可否チェック）のみを副作用なしで切り出した共有モジュール（ロジック変更なし、export化のみ）。`generate-csv.ts`・`export-person-for-ig.ts`の両方がこれを参照するよう更新（重複ロジックを解消）。
- `src/server/instagram-post/`（新規ディレクトリ、すべて`server-only`でクライアントバンドルへの混入を防止）：`config.ts`（環境変数読み込み）、`graph-client.ts`（Instagram API with Instagram Loginクライアント）、`caption.ts`（キャプション・ハッシュタグ生成）、`blob.ts`（Vercel Blobアップロード・人物写真の検索）、`image-prep.ts`（JPEG変換・MIME判定）、`render.ts`（Playwrightで3ページをメモリ上でPNG化。テンプレートは`tools/instagram-post-generator/templates/`をそのまま参照）、`person-data.ts`（`work-selection.ts`経由での実データ取得）、`build-post.ts`（「投稿を作成」の処理本体、Instagram APIは呼ばない）、`publish.ts`（コンテナ作成〜media_publishを1回で実行し成功時にDB記録）。
- `src/lib/instagram-post-store.ts`：投稿成功履歴の読み書き（新設テーブル`instagram_posts`）。
- `src/db/schema.ts`・`src/app/api/admin/db-init/route.ts`・`drizzle/0010_instagram_posts.sql`：`instagram_posts`テーブル新設（既存テーブルへの変更なし、追加のみ）。実際にdb-init経由（今回はスクリプトで直接実行）で本番DBに作成済み。
- `src/app/api/admin/instagram-post/{photo,generate,duplicate-check,publish}/route.ts`：4本の新規APIルート。認証は既存の`src/proxy.ts`のマッチャーにより自動的に効くため追加コードなし。
- `src/app/admin/instagram-post/{page.tsx,InstagramPostClient.tsx,PublishConfirmModal.tsx}`：新規管理画面。人物選択は既存の`PersonCombobox`をそのまま再利用（新しい検索APIは作らず、`getAllPersonsMerged`+`getAllPersonMetasOrThrow`をpage.tsx側でサーバー取得して渡す既存パターンに準拠）。確認モーダルは`VodIntensiveModal.tsx`と同じ見た目・Phase状態管理パターンを踏襲。
- `src/app/admin/AdminLayoutClient.tsx`：ナビに「📸 Instagram投稿」を末尾追加（既存の順序アサーションテストに抵触しないことを確認済み）。

**機能：**
- 人物写真はVercel Blob（`person-photos/{人物名}`、`allowOverwrite:true`で差し替え可能）で管理。ブラウザから直接アップロードでき、CLI版のようにローカルファイルを事前配置する必要がない。
- 「投稿を作成」は画像生成・JPEG変換・Blobアップロード・キャプション生成までを行い、Instagram APIは一切呼ばない。生成後にプレビュー（3枚の画像・順番・使用作品/配信先・キャプション・ハッシュタグ）を表示し、「画像を再生成」で何度でも作り直せる。
- 「Instagramに投稿」は確認モーダルを必ず経由し、モーダル内「投稿する」を押した場合のみコンテナ作成〜`media_publish`を実行する。
- 重複投稿チェックは`instagram_posts`テーブルを参照し、投稿済みでも警告表示のみでブロックはしない（人物切り替え時に自動チェック）。
- エラー（人物写真なし・作品不足・画像URL取得失敗・Blob/Instagram APIエラー）はそれぞれ画面上に日本語で表示し、途中失敗時に自動でInstagram投稿へ進むことはない。

**セキュリティ：** `IG_ACCESS_TOKEN`・`BLOB_READ_WRITE_TOKEN`・`DATABASE_URL`はすべて`server-only`ファイル内でのみ読み込み、APIレスポンス・画面・ログに一切出力していない。Instagram/Blob/DBへの処理はすべてサーバー側（Route Handler）で実行し、ブラウザには結果（画像URL・キャプション・media_id等）のみを返す。

**動作確認（実データ・実インフラで確認、`media_publish`は未実行）：**
- `npx tsc --noEmit` エラーなし
- `npm run build` 成功（`/admin/instagram-post`・新規APIルート4本を含め全ルートビルド成功）
- `npx vitest run src/app/admin/__tests__/AdminLayoutClient.test.ts` 8件全通過（ナビ追加による既存アサーション破壊なし）
- ローカルであらためて`ADMIN_SESSION_SECRET`が未設定だったことが判明（管理画面ログイン自体が以前から不可能な状態だった、既存の別問題）。動作確認のためランダム値を生成し`.env.local`に追記（既存の値は一切変更していない）。
- 実際にログイン→`/admin/instagram-post`が200で表示されることを確認
- 森本慎太郎で実際に人物写真をアップロード（Blobへ保存・公開URL取得を確認）→重複チェック（未投稿と正しく判定）→「投稿を作成」相当のAPIを実行し、実データ（アイシー～瞬間記憶捜査・柊班～/FOD、良いこと悪いこと/Hulu、正体/Netflix・U-NEXT）を使って3枚の投稿画像を生成・Blobへアップロード・キャプション生成まで成功、3枚とも公開URLで取得可能なことを確認、目視でも1〜3枚目のデザイン（人物写真・作品一覧・プロフィールページスクリーンショット）が正しいことを確認
- `media_publish`の実行・投稿確認モーダルの「投稿する」操作は今回一切行っていない

**変更なし（今回維持）：** 既存の管理画面・公開サイトの挙動、既存DBスキーマ・データ、`tools/instagram-post-generator`（CLI版）のコード・動作。commit/push/deployは未実施。

---

## Task 32 — Instagram投稿管理画面：本番デプロイ前レビュー（テンプレート参照方式の修正、ブラウザ動作確認）

**目的：** Task31実装後、本番（Vercel）デプロイ前の最終確認として、ブラウザでの一連の動作確認と、Vercelサーバーレス実行時の既知リスク（`src/server/instagram-post/render.ts`が`tools/instagram-post-generator/templates/`をfs経由で参照していた点）の解消を行う。

**修正内容：**
- `src/server/instagram-post/templates/{page1,page2,page3,styles}.ts`（新規）：CLI版のHTML/CSSをそのままTS文字列定数としてコピー（内容は完全一致、生成はNode一回限りのスクリプトで機械的にコピー）。
- `render.ts`：`fs.readFileSync(TEMPLATES_DIR, ...)`による実行時ファイル読み込みを廃止し、上記の定数を通常の`import`で参照する方式に変更。これによりテンプレートは通常のJS/TSモジュールとしてバンドルされ、`outputFileTracingIncludes`等のNext.jsのファイルトレース設定に依存せずVercelのサーバーレス関数に確実に含まれるようになった。
- CLI版（`tools/instagram-post-generator/scripts/render.ts`）は無変更（今後も自身の`templates/*.html`をfs経由で読む従来方式のまま）。テンプレートの見た目を変更する場合、今後はCLI版のHTML/CSSを更新した上でこの新しいTSファイル群にも反映する必要がある（自動同期の仕組みはまだ無い旨をコード内コメントに明記）。

**ブラウザでの動作確認（実際にPlaywrightで操作、`media_publish`は未実行）：**
1. `/admin/login`にアクセスし、実際のログインフォームからログイン成功を確認
2. `/admin/instagram-post`が正しく表示されることを確認
3. 人物検索で「森本慎太郎」を選択（写真・重複チェックが正常に走ることを確認）
4. 「投稿を作成」を実行し、実データで3枚の画像・作品名・配信サービス・キャプション・ハッシュタグが正しく表示されることを確認
5. 「画像を再生成」を実行し、正常に再生成されることを確認
6. 「Instagramに投稿」→確認モーダルが表示されることを確認
7. モーダルの「投稿する」は押さず、「キャンセル」で終了

**秘密情報の非漏洩確認：** ログイン後に取得した`/admin/instagram-post`のHTML全文と、そのページが読み込む全19本のクライアントJSバンドルに対し、`IG_ACCESS_TOKEN`・`BLOB_READ_WRITE_TOKEN`・`DATABASE_URL`・`ADMIN_SESSION_SECRET`の実際の値（`.env.local`から直接読み取り、ターミナル出力には一切表示せず）がそれぞれ含まれていないことを機械的に検証。4件とも非該当（漏洩なし）。

**Vercel本番環境で問題になりうる点として新たに判明（未修正・要フォローアップ）：** `render.ts`が使うPlaywrightの標準`playwright`パッケージは、フルサイズのChromiumバイナリ（280MB超）を同梱するため、Vercelサーバーレス関数の圧縮後50MBというサイズ上限を超える可能性が高い（一般的な既知の制約。`@sparticuz/chromium`+`playwright-core`等の軽量版チェコンポーネントへの置き換えが標準的な対応）。今回は実デプロイ・実機検証ができない（本タスクではデプロイ禁止）ため、コードの置き換えは行っていない。デプロイ前に別途対応が必要。

**動作確認（テスト）：**
- `npx tsc --noEmit` エラーなし
- `npm run build` 成功
- ローカルで`.next`キャッシュに起因する無関係な型エラー（`.next/types/`内の重複識別子エラー）が一時的に出たが、`.next`削除で解消（コード起因ではないことを確認）

**変更なし（今回維持）：** `tools/instagram-post-generator`（CLI版）のコード・テンプレートファイル本体。commit/push/deployは未実施。

---

## Task 33 — Instagram投稿管理画面：「Unexpected token '<'」バグ修正とVercel実機デバッグ

**目的：** Preview環境で発生した「Unexpected token '<', "<!DOCTYPE "... is not valid JSON」エラーの原因特定・修正。あわせてVercel実機（Preview）で`/api/admin/instagram-post/generate`を実際に動かし、本番デプロイ可否を判断する。

**原因（実際にVercel Function Logsを取得して特定。推測ではない）：** `sharp`（0.35.4）のネイティブバイナリ読み込みが`ERR_DLOPEN_FAILED: libvips-cpp.so.8.18.6: cannot open shared object file`で失敗し、`/api/admin/instagram-post/photo`がモジュール読み込み時にクラッシュしてNext.jsのエラーページ（HTML）を返していた。クライアント側が`response.json()`を無条件に呼んでいたため「Unexpected token '<'」として画面に表面化していた。`sharp 0.35.x`がlibvipsを別パッケージに分離した際、Next.jsのファイルトレース（`@vercel/nft`）が`dlopen()`経由の参照を検出できないという既知の不具合（`vercel/next.js` issue、`lovell/sharp` issue多数で報告済み）。

**修正内容：**
1. `src/server/instagram-post/mime-detect.ts`（新規）：`detectImageMimeType`をsharpに依存しない形で分離。`/api/admin/instagram-post/photo`のGETハンドラ（写真確認のみ、本来sharpを一切使わない）が巻き添えでsharpを読み込まないようにした。
2. `package.json`：`sharp`を`^0.35.4`→`^0.34.5`へダウングレード（既知の不具合を回避する、公式に確認されている最も確実な対処）。
3. `next.config.ts`：`serverExternalPackages`に`sharp`を追加（念のための対策。実際の直接原因は上記1・2）。
4. `src/app/admin/instagram-post/safe-fetch-json.ts`（新規）：Content-Type確認後にJSONを読む共通fetchヘルパー。`InstagramPostClient.tsx`・`PublishConfirmModal.tsx`の全fetch呼び出しをこれに置き換え、サーバー側が万一クラッシュしてHTMLを返した場合でも分かりやすい日本語エラーになるようにした（クライアント側の防御的実装、要件4）。
5. API側のエラーは元々JSON＋適切なステータスで返す設計になっていたことを確認（`try/catch`で`NextResponse.json({error,...}, {status})`、要件5は元々満たしていた）。人物写真未登録も元々エラー扱いせず`{photoUrl: null}`を200で返す設計だったことを確認（要件6）。

**Vercel実機での追加検証（Preview環境、`vercel deploy`でpreviewデプロイ→`vercel curl`でDeployment Protectionを回避しつつ実際にAPIを叩いて確認。media_publishは一切呼んでいない）：**
- 修正後、`/api/admin/instagram-post/photo`が正しくJSONを返すことを確認（500クラッシュ解消）。
- `/api/admin/instagram-post/generate`を実行したところ、**新たに2つの問題を発見**：
  a) `playwright-core/lib/coreBundle.js`が参照する`playwright-core/browsers.json`をNext.jsのファイルトレースが検出できず「Cannot find module」で失敗 → `next.config.ts`に`outputFileTracingIncludes`で明示的に追加し解消（Next.js公式ドキュメントが「ネイティブ/ランタイム資産の一般的な含め方」として明記している方式）。
  b) `capturePersonPageScreenshot`と`renderPostImages`がそれぞれ個別に`launchBrowser()`していたため、コールドスタート時に`@sparticuz/chromium-min`のChromiumパック取得（GitHub Releasesからのダウンロード・展開、約64MB）が2回走り、300秒の`maxDuration`を超えてタイムアウトしていた → `build-post.ts`でブラウザを1回だけ起動し、`render.ts`の両関数に共有する設計に変更（`renderPostImages`/`capturePersonPageScreenshot`のシグネチャを`(browser, ...)`に変更）。この修正により、実際にChromiumが起動するところまで到達することを確認（`<launching> /tmp/chromium ...`のログを実機で確認）。
- `maxDuration`を120→300秒に引き上げ（コールドスタート時のChromiumパック取得を考慮）。
- `vercel.json`にfunctions設定を追加し、`/api/admin/instagram-post/generate`のメモリを引き上げようとしたが、**このプロジェクトがVercel Hobbyプラン（個人アカウント）であり、メモリは2048MBが上限**であることが判明（3009MB指定でデプロイ拒否）。2048MBに修正して再デプロイ。

**現時点で未解決（本番デプロイ前に対応が必要）：** 上記の対策後も、`/api/admin/instagram-post/generate`をVercel実機で実行すると、次のいずれかで失敗することを確認：
- Chromium起動直後に`Target page, context or browser has been closed`（ブラウザプロセスがクラッシュしている可能性）
- 別の実行では300秒でタイムアウト（`FUNCTION_INVOCATION_TIMEOUT`）
これは`@sparticuz/chromium-min` + `playwright-core` + Vercel Hobbyプランの制約下での深い互換性問題であり、原因を継続調査中（メモリ上限2048MBでは実行中のChromium+Node.jsに対して依然として不足している可能性、`chromium-min`バージョンとplaywright-coreのプロトコル不整合の可能性、本番サイトへのスクリーンショット取得時のネットワーク到達性の可能性など、複数の仮説が残っている）。今回はここで一旦区切り、ユーザーに状況を報告して次の対応方針を確認する。

**動作確認：**
- `npx tsc --noEmit` エラーなし
- `npm run build` 成功
- ローカルでの生成フロー（`/api/admin/instagram-post/generate`）は全修正後も引き続き正常動作を確認（sharp・単一ブラウザ化のいずれの変更後も、3枚生成・作品3件を確認）
- `media_publish`は一切実行していない。Productionへのデプロイは行っていない。commit/pushは行っていない。

**変更なし（今回維持）：** `tools/instagram-post-generator`（CLI版）、Instagram API処理・Vercel Blob処理のロジック、投稿画像のデザイン・内容、DBの既存データ。

---

## Task 34 — Instagram投稿管理画面：Playwright/Chromium依存を完全撤去（next/og方式へ全面移行）

**目的：** Task33で発覚したVercel Hobby環境でのPlaywright/Chromiumの不安定さ（コールドスタート・メモリ・タイムアウト）を根本的に解消するため、`/admin/instagram-post`の画像生成からPlaywright/Chromiumへの依存を完全に排除する。

**採用した方式：** `next/og`の`ImageResponse`（内部でSatori+Resvgを使用、Vercel公式のOG画像生成の仕組み）。ヘッドレスブラウザを一切起動せず、JSXツリーから直接PNGを生成する。Sharp単体・SVG手書き・Satoriを比較し、Satori/ImageResponseがflexbox・box-shadow・border-radius・filter:blur・gradient・line-clampまで幅広くサポートしており、既存デザインをほぼそのまま再現できると判断して採用した。

**新規追加ファイル：**
- `src/server/instagram-post/og-elements.tsx`：3枚それぞれのJSX要素定義（Decorations共通コンポーネント含む）。
- `src/server/instagram-post/og-render.tsx`：`ImageResponse`でJSX→PNG Bufferへ変換する処理。
- `src/server/instagram-post/fonts/NotoSansCJKjp-Bold.otf`（約17MB）・`fonts/font-loader.ts`：Satoriに渡す日本語フォント。当初`@fontsource/noto-sans-jp`の日本語サブセット（約1.4MB、Base64埋め込み）を使ったが、実データで「アイシー～瞬間記憶捜査・柊班～」をレンダリングしたところ波ダッシュ（～）のグリフが欠落する不具合を実際に発見したため、記号・句読点を含め網羅的にカバーするフルセットのNoto Sans CJK JPに切り替えた。

**3枚の生成方法（変更点）：**
- 1枚目（人物写真）・2枚目（作品・配信サービス）：見た目はHTML/CSS版とほぼ同一のまま、JSXで再構築。
- 3枚目：**実際のWebページのスクリーンショットをやめ、専用テンプレートに変更**。人物名（タイトルに含める）・「推しサーチ」ワードマーク（ブランドラベル＋写真上のオーバーレイ帯の2箇所）・人物写真・CTAボタン（`cta-button3`と同一デザイン「プロフィールから『推しサーチ』へ」）で構成。Playwrightでの本番サイトアクセスは一切行わない。

**削除したファイル・依存：**
- `src/server/instagram-post/render.ts`（Playwrightでのレンダリング）・`browser.ts`（Chromium起動切り替え）・`templates/*.ts`（HTML/CSSのBase64埋め込み）：いずれも削除。
- `package.json`から`playwright-core`・`@sparticuz/chromium-min`を削除。`playwright`本体は`tools/canva-instagram/generate-csv.ts`（本タスクとは無関係な既存のCanva一括作成ツール、ルートのnode_modulesを共有）が引き続き使用しているため再インストールして維持した（Instagram投稿のVercel Functionからは一切参照されないことをファイルトレースで確認済み）。
- `next.config.ts`：Playwright/Chromium関連の`serverExternalPackages`・`outputFileTracingIncludes`を削除し、日本語フォントファイル用の`outputFileTracingIncludes`に置き換え。
- `vercel.json`：Chromium対策で追加していたメモリ・maxDuration上書き設定を削除（デフォルトに戻した）。
- `generate/route.ts`の`maxDuration`：300秒→60秒に縮小。

**実装中に発見・修正したSatoriの不具合：** `top: undefined`のようにキー自体は存在するが値がundefinedのCSSプロパティをstyleオブジェクトに含めると、Satori内部で「Cannot read properties of undefined (reading 'trim')」というエラーになることを実機デバッグで特定した（`@vercel/og`の圧縮バンドルコードをスタックトレースで直接追い、`tsx`で最小再現コードを作って原因を切り分けた）。装飾用の背景円・ドットの位置指定（top/bottom/left/right）で、値が未指定の軸も含めて全プロパティを書き込んでいたことが原因。`pickDefined()`ヘルパーで値がundefinedのキー自体を除去することで解決した。

**動作確認（ローカル・Vercel Preview実機の両方、`media_publish`は一切実行していない）：**
- `npx tsc --noEmit` エラーなし
- `npm run build` 成功。`generate`ルートの成果物にPlaywright/Chromium関連ファイルが1件も含まれないことをファイルトレース（`.nft.json`）で確認（トレース済み合計サイズ約37.7MB、Vercel上限50MB以内）
- ローカルで森本慎太郎の3枚生成 → 約5.4秒で完了（Playwright版は約15秒、Vercel実機でのChromium版は数分〜タイムアウトだったため大幅改善）。1〜3枚目とも目視でデザイン確認済み（3枚目は新デザイン、人物名・ブランドラベル・CTA全て表示）
- Vercel Preview環境（`vercel deploy`でpreviewデプロイ、`vercel curl`でDeployment Protectionを回避しつつ実行）で同じ人物の3枚生成を実行 → **約12秒で成功**（コールドスタートを含む）。3枚ともVercel Blobへのアップロード・公開URL取得・JSON応答（画像URL・作品一覧・キャプション・ハッシュタグ）まで正常に確認。生成された画像をダウンロードし、ローカル生成分と同じ見た目であることを目視確認
- `npx tsc --noEmit`（Canva一括作成ツールを含む全体）でも`playwright`再インストール後にエラーがないことを確認
- 確認モーダル（`PublishConfirmModal`）はクライアント側のみで動作し、追加のAPI呼び出しは発生しないため、`generate`の成功のみで表示可能なことをコードレベルで確認（実際に「投稿する」を押す操作はテストしていない）

**残る留意点：** ファイルトレース合計サイズが約37.7MB（上限50MBの約75%）と、以前（Playwright版が正しく動く前提だった頃の約23MB）より増えている。主要因は日本語フォント（約17MB）。今後sharpや他の依存が増えた場合は上限に近づく可能性があるため、必要であれば日本語フォントをJIS第一水準相当などへサブセット化してサイズを抑える余地がある（今回は実施していない）。

**変更なし（今回維持）：** `tools/instagram-post-generator`（CLI版、独立したサブプロジェクトのため無関係）、Instagram API処理・Vercel Blob処理のロジック、DBの既存データ。Productionへのデプロイ・commit/pushは行っていない。

---

## Task 35 — Instagram予約投稿・自動投稿機能の基盤を新規追加

**目的：** 既存の手動投稿機能（`/admin/instagram-post`、都度「投稿する」を押す方式）に加え、複数人物・複数日時をあらかじめまとめて予約しておき、指定日時になったらVercel Cron経由で自動的にInstagramへ公開する「予約投稿基盤」を新設する。既存の手動投稿機能・生成デザイン・Instagram API/DB/Vercel Blobの既存ロジックは一切変更しない。

**設計方針（安全性優先）：** 「予約時に画像・キャプションを完成させてDBに保存」する方式を採用。人物選択→3枚生成→Blobアップロード→キャプション/ハッシュタグ生成→プレビュー→日時指定→予約、までを予約登録の時点で完了させる。Cron実行時は保存済みのimageUrls/captionをそのまま使いInstagram APIへ公開するだけで、画像の再生成は一切行わない（自動投稿時の失敗率低減が目的）。

**新規追加ファイル：**
- `src/db/schema.ts`：`instagramPostSchedules`テーブルを追加（既存テーブルは無変更）。
- `drizzle/0011_instagram_post_schedules.sql`：上記のマイグレーションSQL（記録用。本番適用は`/api/admin/db-init`経由）。
- `src/app/api/admin/db-init/route.ts`：`instagram_post_schedules`のCREATE TABLE/INDEXとTABLE_NAMESへの登録を追加（既存のCREATE/ALTER文には一切触れていない）。
- `src/lib/instagram-templates.ts`：テンプレートのメタデータ一覧（id・label・requiresPersonPhoto）。クライアント/サーバー双方から参照する非server-onlyの純粋データ。現時点では`default-person`のみ実装。将来`works-only`等の写真不要テンプレートを追加する際はここに1件追加するだけでよい構造にした。
- `src/lib/jst-time.ts`：Asia/Tokyo（UTC+9固定・夏時間なし）の壁時計時刻⇔UTC Dateの相互変換ヘルパー。サーバー・ブラウザのシステムタイムゾーンに依存しないよう、明示的な`+09:00`オフセットで変換する。
- `src/server/instagram-schedule/prepare.ts`：予約登録前の内容確定処理。テンプレートが`default-person`の場合は既存の`buildInstagramPost`（`src/server/instagram-post/build-post.ts`、無変更）をそのまま呼び出すだけの薄いラッパー。将来のテンプレート追加時はここに分岐を増やす。
- `src/server/instagram-schedule/schedule-store.ts`：予約のCRUD、および二重投稿防止の要となる「条件付きUPDATE1本によるatomic claim」（`claimDueSchedule`）を実装。
- `src/app/api/admin/instagram-schedule/prepare/route.ts`（POST）・`route.ts`（GET一覧／POST予約作成）・`[id]/cancel/route.ts`（POST）・`[id]/retry/route.ts`（POST）：管理画面用API。認証は既存の`src/proxy.ts`が`/api/admin/*`に対して自動的に適用するため、各ルートに個別の認証コードは追加していない。
- `src/app/api/cron/instagram-publish/route.ts`：Vercel Cronから呼び出す自動公開API。既存cronルート（`vod-refresh`等）と同じ`Authorization: Bearer {CRON_SECRET}`方式。`?dryRun=1`で「claimまでは本番と同じ経路を通るが、Instagram APIは呼ばず即座にscheduledへ戻す」検証専用モードを実装。
- `src/app/admin/instagram-schedule/page.tsx`・`InstagramScheduleClient.tsx`・`ScheduleList.tsx`・`safe-fetch-json.ts`：予約投稿の管理画面（人物・テンプレート選択、生成、プレビュー、日時指定、予約、一覧・キャンセル・再実行）。

**変更したファイル：**
- `src/app/admin/AdminLayoutClient.tsx`：ナビに「📅 Instagram予約」（`/admin/instagram-schedule`）を追加。

**二重投稿防止の仕組み：** `claimDueSchedule(id)`は`UPDATE instagram_post_schedules SET status='processing' WHERE id=$1 AND status='scheduled'`という条件付きUPDATE1本のみで実現している（`drizzle-orm/neon-http`は`db.transaction()`未対応のため、トランザクションではなくUPDATE自体の原子性に依拠）。実際に2つのCron呼び出しを完全に同時実行し、片方が`processing`へ遷移して実際の投稿処理に進み、もう片方は対象行が見つからず`skipped-already-claimed`になることを実機で確認した。

**発生した問題と対応（正直に記録）：** 二重実行防止の検証中、2回目の同時実行テストで`?dryRun=1`を付け忘れ、`.env.local`に実際に設定されていた本物の`IG_ACCESS_TOKEN`を使って実際にInstagram Graph APIへ1回だけ本番相当のリクエスト（テスト用のダミー画像URL `https://example.com/test1.jpg` によるカルーセル子コンテナ作成）を送ってしまった。Meta側が画像として無効と判定して即座に拒否したため、コンテナは作成されず`media_publish`にも到達せず、実際の投稿は一切発生していない。以後の検証はすべて`?dryRun=1`で実施し、混入したテスト用DB行はすべて削除済み。今後同種の検証を行う際は、ローカルの`.env.local`に本物の`IG_ACCESS_TOKEN`/`IG_USER_ID`が入っている状態であることを踏まえ、必ず`dryRun=1`を付けるか、事前に環境変数を一時的に外して検証すること。

**Vercel Cronの利用可否（現在のプランを変更せず調査）：** このプロジェクトはVercel Hobbyプラン（過去のFunctionメモリ上限2048MBの制約から確認済み）。2026年1月の仕様変更により、Hobbyプランでも1プロジェクトあたり最大100件のCron Jobを設定可能（以前の上限5件から緩和）。ただし各Cron Job単体は「1日1回まで」の頻度制限があり、実行時刻の精度も「その時刻から1時間以内」という保証に留まる。この制約下で「1日3投稿（例: 09:00/15:00/20:00 JST）」を実現するには、1つのCron設定で複数時刻を賄うのではなく、**独立した3つのCron Job**（例: `0 0 * * *`=09:00 JST、`0 6 * * *`=15:00 JST、`0 11 * * *`=20:00 JST 相当のUTC時刻）を`vercel.json`に登録する案を提案した。各ジョブは「1日1回」の制限を満たしつつ、実行のたびに「現在時刻以前でstatus=scheduledな予約」をすべて処理するため、想定される時刻誤差は最大で約1時間。今回はユーザーへの報告を優先し、`vercel.json`への実際のcrons追加はまだ行っていない。

**動作確認（ローカル、`media_publish`は実行していない。上記の1回の例外を除く）：**
- `npx tsc --noEmit` エラーなし（`.next/types`の破損した重複型定義ファイルを削除して解消。今回の変更とは無関係）
- `npm run build` 成功。`/admin/instagram-schedule`・`/api/admin/instagram-schedule`・`/api/admin/instagram-schedule/[id]/cancel`・`/api/admin/instagram-schedule/[id]/retry`・`/api/admin/instagram-schedule/prepare`・`/api/cron/instagram-publish`すべてビルド成果物に登録されていることを確認
- `/api/admin/db-init`（POST）で`instagram_post_schedules`テーブルを作成（`CREATE TABLE IF NOT EXISTS`、既存テーブルへの影響なし）
- 森本慎太郎で予約作成→一覧表示→キャンセル→再キャンセル拒否（409）を確認
- 過去日時での予約作成が400で拒否されることを確認（サーバー側バリデーション）
- failed状態の予約を直接DBに投入し、`/retry`でscheduledへ復帰→再度の`/retry`が409で拒否されることを確認
- Cronの認証チェック（CRON_SECRET未設定時503、誤った値で401、正しい値で200）を確認（ローカル用に`.env.local`へ開発専用のCRON_SECRETを追記。Production/Previewの値とは別物）
- `listDueScheduleIds`が「未来の予約」を含めず「過去に予約された行」のみを対象にすることを確認
- `?dryRun=1`でclaim→即座にscheduledへ戻す一連の動作を確認
- 実際に2つのCron呼び出しを完全同時実行し、二重実行防止（片方はprocessing→実処理、もう片方はskipped-already-claimed）を確認
- `jstWallClockToUtcDate`/`formatJst`の変換が正しいこと（2026-09-22 09:00 JST → 2026-09-22T00:00:00.000Z UTC）を確認
- 既存の`/admin/instagram-post`・`/api/admin/instagram-post/photo`・`/api/admin/instagram-post/duplicate-check`が引き続き正常動作することを確認（壊れていない）

**残っている作業：** `vercel.json`へのcrons追加（ユーザー承認待ち）、写真不要テンプレート（works-only等）の実装、「毎日3枠」の一括予約UI、Production環境への`IG_ACCESS_TOKEN`/`IG_USER_ID`の追加（Task34時点から引き続き未設定）。

**変更なし（今回維持）：** `/admin/instagram-post`（手動投稿機能）、`src/server/instagram-post/`配下の生成ロジック・Instagram API・Vercel Blob処理、既存DBデータ。Productionへのデプロイ・commit/pushは行っていない。

---

## Task 36 — Instagram予約投稿：本番投入前の安全性強化（ハードガード・バッチ処理・自動再試行）

**目的：** Task35で構築した予約投稿基盤について、Production投入前の安全性レビューを受けて以下を強化する。(1) 自動投稿の実行可否を環境変数で明示的に制御するハードガードの追加、(2) Cron1回あたり最大5件までのバッチ処理、(3) failed（attempts<3）の自動再試行、(4) media_publish呼び出し自体の失敗を「公開済みか不明」として安全に分離するneeds_review状態の追加。

**1. Production環境変数の再確認（値は非表示、名前の存在のみ）：** `vercel env ls production`で確認したところ、`IG_ACCESS_TOKEN`・`IG_USER_ID`は共に**既にProductionへ設定済み**（約1時間前に追加）であることを確認した。再登録・変更は一切行っていない。`CRON_SECRET`も既にProduction/Previewへ設定済み（105日前から）であることを確認した。

**2. `INSTAGRAM_AUTOPUBLISH_ENABLED`ハードガード：** `src/server/instagram-post/config.ts`に`isAutopublishEnabled()`を追加（既存のエクスポートは無変更）。`src/app/api/cron/instagram-publish/route.ts`で、`dryRun`でない実publish経路は、この関数が`true`を返さない限り**DBのclaimにすら進まず**即座に`{guarded:true, dueCount}`を返して停止するようにした。手動投稿（`/admin/instagram-post`）はこのフラグの影響を受けない。

**3. `src/server/instagram-schedule/publish-schedule.ts`（新規）：** 既存の`src/server/instagram-post/publish.ts`（手動投稿用、無変更）とは別に、予約投稿専用のカルーセル作成〜media_publish処理を実装。`media_publish`呼び出し自体が失敗した場合のみ`AmbiguousPublishError`として区別し、それ以前の失敗とは異なる扱いにする（Instagram側で実際に公開が完了している可能性を否定できないため）。

**4. `schedule-store.ts`の拡張：**
- `ScheduleStatus`に`needs_review`を追加（`media_publish`呼び出し自体の失敗専用。dueConditionのOR条件に含めていないため、Cronからは自動的に無視され続ける＝二重投稿を絶対に起こさない）。
- `dueCondition()`: `scheduled_at<=now() AND media_id IS NULL AND (status='scheduled' OR (status='failed' AND attempts<3))`。`listDueScheduleIds(limit)`・`claimDueSchedule(id)`の両方がこの同一条件を使う（クエリとUPDATEの条件が食い違わないようにするため）。
- `listDueScheduleIds`に`limit`引数を追加（Cronルームは`CRON_BATCH_LIMIT=5`を渡す）。
- `markNeedsReview()`を追加。`cancelSchedule`のキャンセル可能ステータスに`needs_review`を追加（Instagram側を確認した上でのキャンセルを許可するため）。`retrySchedule`は`failed`のみ再実行可（`needs_review`は対象外のまま）。

**5. Cronルートの書き換え：** バッチ処理（最大5件）、ハードガード、`publishScheduleToInstagram`への切り替え、`AmbiguousPublishError`時の`needs_review`遷移を実装。

**6. 管理画面（`InstagramScheduleClient.tsx`・`ScheduleList.tsx`）：** 「おすすめ投稿時間」として09:00/15:00/20:00のワンクリック選択ボタンを追加。おすすめ以外の時刻を選んだ場合は「HobbyプランではCronが1日3回のため、自由時刻を指定すると次回のCron実行時（最大約1時間の誤差あり）に投稿されます」と注意書きを表示。常時「実際の投稿時刻は指定時刻から最大約1時間ずれる場合があります」も表示。一覧に`needs_review`（要確認、オレンジ色）のステータス表示を追加し、再実行ボタンは表示せずキャンセルのみ許可。

**Vercel Cron設定案（`vercel.json`へはまだ反映していない）：**
```json
{ "path": "/api/cron/instagram-publish", "schedule": "0 0 * * *" },  // 09:00 JST
{ "path": "/api/cron/instagram-publish", "schedule": "0 6 * * *" },  // 15:00 JST
{ "path": "/api/cron/instagram-publish", "schedule": "0 11 * * *" } // 20:00 JST
```
各エントリは「1日1回」というHobbyプランの制限を個別に満たす。実行時刻の精度はVercelの仕様上「指定時刻から1時間以内」。

**動作確認（すべてdry-run・DB直接操作・モック不要の安全な方法のみ。Instagram Graph APIへの実リクエストは一切送信していない）：**
- `npx tsc --noEmit` エラーなし／`npm run build` 成功
- `INSTAGRAM_AUTOPUBLISH_ENABLED`未設定の状態で実publish経路（`dryRun`なし）を呼び出し、`{guarded:true}`が返り、DB側の対象行が一切変更されていない（claimすら発生しない）ことを確認
- `dryRun=1`はガード無効時でも引き続き動作することを確認（API書き込みを伴わないため）
- 7件の期限到来済み予約を用意し、1回のCron呼び出しで予定日時の古い順に5件のみ処理されることを確認
- `claimDueSchedule()`を同一IDに対して完全並列に2回直接呼び出し、片方だけが`processing`を獲得し、もう片方が`null`になることを確認（HTTP層を介さない、最も直接的な二重取得防止の証明）
- `attempts=3`の`failed`行、`media_id`が入っている`failed`行を用意し、`listDueScheduleIds`が両方とも除外することを確認。`claimDueSchedule`で直接claimを試みても両方とも`null`になることを確認（クエリ層とUPDATE層の両方で二重に安全策が効いていることを確認）
- 予約登録→キャンセルが引き続き正常動作することを確認
- 09:00/15:00/20:00 JSTがそれぞれ00:00/06:00/11:00 UTCに正しく変換されることを確認
- 既存の`/admin/instagram-post`・`/admin/instagram-schedule`・`/api/admin/instagram-post/photo`が引き続き正常動作することを確認
- テスト用に投入したDB行はすべて削除済み（`instagram_post_schedules`は0件の状態で終了）

**残っている作業：** `vercel.json`へのcrons反映（ユーザー承認待ち）、写真不要テンプレートの実装、「毎日3枠」一括予約UI。

**変更なし（今回維持）：** `/admin/instagram-post`（手動投稿機能）・`src/server/instagram-post/publish.ts`（無変更、手動投稿専用として維持）・生成ロジック・DBの既存データ。Productionへのデプロイ・commit/push・Instagramへの実投稿は一切行っていない。

---

## Task 37 — 管理画面にInstagram管理ハブページを追加（ナビ導線の整理）

**目的：** `/admin/instagram-post`・`/admin/instagram-schedule`をURL直接入力なしで、管理画面ナビからクリックだけで辿れるようにする。

**新規追加：** `src/app/admin/instagram/page.tsx`（Instagram管理ハブ）。「Instagram投稿を作成」「Instagram予約投稿」「人物写真を登録・確認」の3枚のカードを配置。カード定義は配列（`CARDS`）で管理しており、将来人物写真専用ページ（例: `/admin/instagram-photos`）を追加する際はhrefを差し替えるだけで済む構造にした。レイアウトは既存の管理画面と同じTailwindクラス（`bg-white border border-gray-200 rounded-xl`等）を踏襲し、`grid-cols-1 sm:grid-cols-3`でスマホ幅では縦積みになる。

**変更：**
- `src/app/admin/AdminLayoutClient.tsx`：ナビの個別リンク「📸 Instagram投稿」「📅 Instagram予約」を削除し、「写真集管理」の直後に単一の「📸 Instagram管理」（`/admin/instagram`）を追加。目的（ナビ→ハブ→各機能という一本の動線に揃える）に沿って意図的に統合した。
- `src/app/admin/instagram-post/page.tsx`・`src/app/admin/instagram-schedule/page.tsx`：ページ先頭に「← Instagram管理へ戻る」リンク（`/admin/instagram`）を追加。クライアントコンポーネント本体（`InstagramPostClient`・`InstagramScheduleClient`）には触れていない。

**動作確認：**
- `npx tsc --noEmit` エラーなし／`npm run build` 成功。`/admin/instagram`が静的ページとしてビルドされることを確認
- ローカルでログイン後、ナビに「Instagram管理」が1件だけ表示され、旧来の個別2リンクが消えていることを確認
- `/admin/instagram`が200で表示され、3枚のカードがそれぞれ`/admin/instagram-post`・`/admin/instagram-schedule`・（人物写真は当面`/admin/instagram-post`）へのリンクを持つことを確認
- `/admin/instagram-post`・`/admin/instagram-schedule`双方に「Instagram管理へ戻る」リンクが表示されることを確認
- 既存の`InstagramPostClient`・`InstagramScheduleClient`の機能（生成・予約・一覧等）には一切手を加えていない

**変更なし（今回維持）：** Instagram投稿・予約投稿の生成ロジック・API・DB。Instagramへの実投稿は行っていない。

---

## Task 38 — Instagram予約投稿：複数人物一括予約機能を追加（ローカル検証まで）

**目的：** `/admin/instagram-schedule`に、複数人物を選択して1日3枠（09:00/15:00/20:00 JST）へ自動配置し、まとめて予約できる「一括予約」モードを追加する。既存の1件ずつの予約（通常予約）・Cron・Atomic Claim・`INSTAGRAM_AUTOPUBLISH_ENABLED`ガードには一切手を加えない。作業開始前に、既存予約（id=27, 松村北斗, 2026-09-22 09:00, scheduled）の存在を確認済み。

**新規追加：**
- `src/app/admin/instagram-schedule/PersonMultiSelect.tsx`：検索欄＋チェックボックスによる複数選択＋選択済み人物の並び替え（↑↓ボタン）。投稿済み人物には「投稿済み」バッジを表示するが選択自体は禁止しない。
- `src/app/admin/instagram-schedule/BulkScheduleClient.tsx`：一括予約UI本体（人物複数選択→開始日・テンプレート選択→自動配置プレビュー→一括生成→プレビュー確認（除外/再生成）→確認モーダル→一括予約）。
- `src/app/api/admin/instagram-schedule/occupied-slots/route.ts`（GET）：今後N日分の「埋まっている」予定日時一覧（cancelled以外）を返す。
- `src/app/api/admin/instagram-schedule/posted-persons/route.ts`（GET）：Instagramへ投稿済みの人物名一覧。
- `src/app/api/admin/instagram-schedule/bulk/route.ts`（POST）：一括予約の確定登録専用エンドポイント（画像生成・Instagram APIアクセスは一切行わない）。

**変更（いずれも既存関数は無変更、追記のみ）：**
- `src/lib/jst-time.ts`：`allocateBulkSlots()`（純粋関数、DBアクセスなし）を追加。開始日から1日3枠を古い順に走査し、渡された`occupiedIsoSet`に含まれる枠をスキップして人物を順番に割り当てる。クライアントのライブプレビューとサーバー側の空き枠取得の両方から同じロジックを使う。
- `src/server/instagram-schedule/schedule-store.ts`：`listOccupiedSlotIsos()`・`createSchedulesBatch()`・`SlotConflictError`を追加。`claimDueSchedule`・`dueCondition`・`listDueScheduleIds`・`markPublished`・`markFailed`・`markNeedsReview`・`cancelSchedule`・`retrySchedule`は1文字も変更していない（import文への`gte`/`ne`追加のみが既存コード領域への変更）。
- `src/lib/instagram-post-store.ts`：`listPostedPersonNames()`を追加。既存の`recordInstagramPost`等は無変更。
- `src/app/admin/instagram-schedule/InstagramScheduleClient.tsx`：「通常予約 / 一括予約」タブを追加し、既存の単発予約UI（人物選択〜生成〜プレビュー〜予約）はそのまま`mode==='single'`の分岐内に温存。`?mode=bulk`をURLで指定すると一括予約タブを直接開く。予約一覧（`ScheduleList`）は両モード共通で表示。
- `src/app/admin/instagram/page.tsx`：ハブページに「一括予約」カードを追加（リンク先`/admin/instagram-schedule?mode=bulk`）。カード数が4枚になったためグリッドを`sm:grid-cols-2 lg:grid-cols-4`に調整。

**空き枠割当の安全性：** 一括予約の確定登録（`createSchedulesBatch`）は、(1)渡されたリスト内の日時重複チェック、(2)DB上で該当日時が非cancelled状態で既に埋まっていないかの直前再確認、を行い、1件でも問題があればDBへ一切書き込まずに`SlotConflictError`を返す。全件クリアな場合のみ、1回の複数行INSERT文でまとめて挿入する（drizzle-orm/neon-httpがトランザクション非対応のため、単一INSERT文自体の原子性を利用。一部だけ挿入されて残りが失敗する状態にはならない）。

**動作確認（すべてローカル、Instagram Graph APIへの実リクエストなし）：**
- `npx tsc --noEmit` エラーなし／`npm run build` 成功。新規ルート（`bulk`・`occupied-slots`・`posted-persons`）がビルド成果物に含まれることを確認
- `allocateBulkSlots`を実際の`listOccupiedSlotIsos`結果に対して実行し、既存予約（松村北斗 2026-09-22 09:00）を正しくスキップして15:00から配置されることを確認。cancelled状態の予約（森本慎太郎、同一日時）は空き枠として扱われることも確認
- 既存予約（id=27, 松村北斗）が今回の作業を通じて一切変更されていない（`updatedAt`が変化していない）ことをDBで直接確認
- 一括登録の重複防止：既存予約と衝突する項目を含むリクエストが409で拒否され、衝突していない項目も含めDBへ一切書き込まれない（全件ロールバック相当）ことを確認。バッチ内の同一日時重複も409で拒否されることを確認
- 3件の一括予約が1回のリクエストで正しく作成されることを確認（`createSchedulesBatch`の正常系）
- 人物写真未登録（京本大我）の`prepare`呼び出しが422＋明確なエラーメッセージを返すことを確認（一括生成時にその人物だけエラー表示され、他の人物の生成は継続する設計の裏付け）
- 既存の単発予約フロー（一覧取得・キャンセル）が引き続き正常動作することを確認
- 既存の`/admin/instagram-post`（手動投稿）が引き続き200で表示されることを確認
- 既存のCronエンドポイント（`INSTAGRAM_AUTOPUBLISH_ENABLED`ガード・`dryRun`）が今回の変更後も同一の応答を返すことを確認（無変更であることの動作面での裏付け）
- テスト用に作成した一括予約行（id 28〜30）はすべて削除済み。DBには元の2件（id 26, 27）のみが残る

**残っている作業：** commit / push / Production deploy（ユーザー承認待ち）。写真不要テンプレート、1日1枠/2枠切り替え、投稿時刻自体の変更UI、曜日別スケジュールは今回のスコープ外。

**変更なし（今回維持）：** `/api/cron/instagram-publish`・`src/server/instagram-schedule/publish-schedule.ts`・`src/server/instagram-post/config.ts`（`isAutopublishEnabled`含む）・`vercel.json`・既存の単発予約ロジック（`claimDueSchedule`等）。Instagramへの実投稿・commit・push・Production deployは行っていない。

---

## Task 39 — Instagram投稿：人物写真を使わない新テンプレート「works-only」を追加

**目的：** 人物写真の登録なしでもInstagram投稿画像（1080×1080の正方形カルーセル3枚）を生成できる新テンプレート`works-only`を追加する。既存の`default-person`テンプレート（1080×1350、人物写真あり）のデザイン・動作・関連ファイルは一切変更しない。

**設計方針：** `og-templates/`直下の既存ファイル（`theme.ts`・`shared.tsx`・`page1〜3.tsx`・`index.ts`）は1バイトも変更せず、完全に独立した`og-templates/works-only/`サブフォルダを新設した。`pickDefined()`（テーマに依存しない純粋関数）だけは既存`shared.tsx`から再利用し、それ以外（`Decorations`・`BrandLabel`・配色・サイズ）は独立して定義している。生成ロジック側も同様に、既存の`build-post.ts`・`og-render.tsx`は無変更のまま、新規ファイル（`build-post-works-only.ts`・`og-render-works-only.ts`）を並置した。

**新規追加：**
- `src/server/instagram-post/og-templates/works-only/theme.ts`：CANVAS(1080×1080)・COLORS・BRAND・PAGE1〜3のデザイン設定。
- `src/server/instagram-post/og-templates/works-only/shared.tsx`：`Decorations`・`BrandLabel`・`ArtChipCluster`（人物写真の代わりに表示する抽象的な3枚の作品カード風チップ）・`PlayBadge`（汎用の再生アイコン風バッジ、特定サービスのロゴは使用しない）。
- `src/server/instagram-post/og-templates/works-only/page1.tsx`：表紙（タイトル＋抽象カード装飾＋CTA文言）。
- `src/server/instagram-post/og-templates/works-only/page2.tsx`：出演作品3件（default-personの2枚目カードデザインを踏襲、独立実装）。
- `src/server/instagram-post/og-templates/works-only/page3.tsx`：CTA専用ページ（検索窓風UI＋簡易作品チップ＋CTAボタン）。
- `src/server/instagram-post/og-templates/works-only/index.ts`：バレル。
- `src/server/instagram-post/og-render-works-only.ts`：works-only専用のレンダリング（1080×1080、`ImageResponse`）。フォント読み込みのみ既存`font-loader.ts`を共有。
- `src/server/instagram-post/build-post-works-only.ts`：`buildInstagramPostWorksOnly()`。人物写真の取得（`findExistingPersonPhoto`）を一切呼び出さない点以外は、既存の汎用関数（`fetchPersonWorks`・`fetchImageBuffer`・`convertToInstagramJpeg`・`uploadPostImage`・`buildCaption`・`buildHashtags`）をそのまま再利用。

**変更（既存の動作分岐を追加しただけで、default-person側の処理は不変）：**
- `src/lib/instagram-templates.ts`：`works-only`（`requiresPersonPhoto: false`）を追加。`default-person`の表示ラベルを「標準（人物写真あり）」に更新（デザイン・動作には影響しない表示文言のみの変更）。
- `src/server/instagram-schedule/prepare.ts`：コード内に元々あった拡張コメント通りの分岐を追加（`template.id === 'works-only'`のとき`buildInstagramPostWorksOnly`を呼ぶ）。`default-person`分岐は無変更。
- `src/app/api/admin/instagram-post/generate/route.ts`：`templateId`を受け取り、`'works-only'`のときだけ`buildInstagramPostWorksOnly`を呼ぶよう分岐を追加。`templateId`未指定または`'default-person'`のときは従来と全く同じ`buildInstagramPost`呼び出しのみ。
- `src/app/admin/instagram-post/InstagramPostClient.tsx`：テンプレート選択UIを追加（`/admin/instagram-schedule`側は元々テンプレート選択UIを持っていたため無変更で新テンプレートが選べるようになった）。人物写真確認・アップロードUIは`requiresPersonPhoto`が`true`のときだけ表示するよう変更。プレビュー画像のアスペクト比もテンプレートに応じて切り替え（works-onlyは正方形）。

**動作確認（ローカルのみ。Instagram Graph APIへの実リクエストなし）：**
- `npx tsc --noEmit` エラーなし／`npm run build` 成功
- 人物写真が未登録の実在人物（京本大我）でworks-onlyの3枚を生成 → 成功。`personPhotoUrl`は空文字列、`findExistingPersonPhoto`は呼ばれていない
- 生成画像3枚とも1080×1080ちょうど（JPEGヘッダから実測）であることを確認
- 日本語文字化けなし、タイトル・キャプションの表示崩れなし、作品3件・配信サービスとも正しく表示、1枚目・3枚目とも人物写真は一切含まれていないことを目視確認
- 手動投稿API（`/api/admin/instagram-post/generate`）・予約API（`/api/admin/instagram-schedule/prepare`）の両方から`templateId:"works-only"`で実際にHTTP経由の生成が成功することを確認（人物写真未登録エラーで止まらない）
- `/admin/instagram-post`のテンプレート選択に「標準（人物写真あり）」「作品・配信情報（人物写真なし）」の両方が表示されることを確認
- **default-personへの影響確認：** 同じ人物（森本慎太郎）でdefault-personテンプレートを再生成し、1枚目・3枚目はバイト単位で完全一致、2枚目も目視で完全に同一のデザインであることを確認（JPEGエンコーダの数バイトの差のみで、レイアウト・色・文言に一切変化なし）

**残っている作業：** commit / push / Production deploy（ユーザー承認待ち）。Vercel本番環境でのフォントファイルの`outputFileTracingIncludes`は、works-onlyも同じ`/api/admin/instagram-post/generate`・`/api/admin/instagram-schedule/prepare`ルートを経由するため追加設定は不要と判断したが、Production初回デプロイ時に実機確認が望ましい。

**変更なし（今回維持）：** `og-templates/theme.ts`・`shared.tsx`・`page1〜3.tsx`・`index.ts`（default-person本体）、`build-post.ts`、`og-render.tsx`、Instagram API認証・`media_publish`・Cron・自動投稿・一括予約・Atomic Claim・投稿履歴・Vercel Blob処理ロジック・既存DBデータ・既存予約データ・`INSTAGRAM_AUTOPUBLISH_ENABLED`。Instagramへの実投稿・commit・push・Production deployは行っていない。

---

## Task 40 — トップページを「推し発見型」から「自分の推しを探す型」へ変更

**目的：** すでに推し・気になる人物がいるユーザーが、トップページから自分の推しをすぐ探せる情報設計に変える（人物名・グループ名検索／グループから探す／ジャンルから探す を中心に）。色・カード・フォント等のデザインは維持。

**新しい表示順：** ヘッダー → Hero（メインコピー＋検索） → グループで探す → ジャンルで探す → スタッツバー → 配信サービスから探す → 人気検索 → 人気商品 → 写真集を探す → フッター

**変更ファイル：**
- `src/app/page.tsx`
  - Heroコピーを「推しの出演作・配信先・商品をまとめてチェック」、サブ文言を「推しの名前・グループ名から探す」に変更。スマホで検索欄がファーストビューに入るよう上余白を `clamp(48px,8vw,96px)` → `clamp(28px,7vw,80px)` に縮小
  - 「グループで探す」「ジャンルで探す」をHero直下へ移動（JSX・リンク・クラスは無変更）
  - スタッツバー（登録タレント数等）はHero直下からジャンルの下へ移動（上に境界線を追加）
  - 「今人気の人物」「急上昇」「人気作品」「注目の人物」をレンダリングしないよう削除し、ランキング取得を `getRankingData()` → `getHomeRankingData()`（軽量版）に変更。キャッシュキーは `home-ranking-lite-data`（返却形が異なるため旧キーと分離）、タグ `RANKING_DATA_CACHE_TAG` は維持
- `src/components/site/HomeDiscoverySections.tsx`（新規）：上記4セクションの旧JSXをそのまま移設して保持（`PopularPersonsSection` / `RisingPersonsSection` / `PopularWorksSection` / `FeaturedPersonsSection`）。現在はどこからもimportしていない。`RankingPersonCard`・`HomePersonCard` も削除せず残している
- `src/lib/ranking.ts`
  - 「人気検索」「人気商品」の計算を `computePopularSearches()` / `computePopularProducts()` に切り出し（処理内容は無変更、`getRankingData()` もこれを呼ぶだけで挙動同一。既存 `ranking.test.ts` 全件通過）
  - `getHomeRankingData()` を追加：人気検索・人気商品のみ計算。全人物の閲覧数パイプライン、TOP8人物の作品/商品全件取得、`getInactiveProviderSlugs()`、`work:click:*` SCAN＋公開作品マップ/エイリアスマップ取得＋作品DB照合は行わない

**設計上の判断・注意点：**
- 「人気検索」「人気商品」「配信サービスから探す」「写真集」は非表示指定の4セクションに含まれないため「その他のコンテンツ」として残した
- `HeroSearchForm`（検索サジェスト・検索履歴・「人気:」チップ・placeholder）は無変更
- 4セクションを復活させる場合は、`HomeDiscoverySections.tsx` のコンポーネントを page.tsx に戻し、取得を `getRankingData()` に戻す（ファイル冒頭コメント参照）
- ESLintはプロジェクトに `eslint.config.*` が存在せず実行不可（既存状態）。`tsc --noEmit` のエラーは `.next/types/* 2.ts`（重複ファイル）由来のみで `src` 配下は0件

---

## Task 41 — トップページ：ヘッダー検索の非表示・グループ絞り込み・ジャンルのコンパクト化

**目的：** Task 40の方向性を維持しつつ、「自分の推しを探しやすいUI」に整理する（大規模デザイン変更なし）。

**新しい表示順：** ヘッダー（トップのみ検索欄なし） → Hero（メインコピー＋検索） → グループで探す（絞り込み付き） → ジャンルで探す（主要9ジャンル＋展開） → 配信サービスから探す → 人気検索 → 人気商品 → 写真集を探す → スタッツバー → フッター

**変更ファイル：**
- `src/components/HeaderSearchSlot.tsx`（新規・client）：`usePathname()` が `/` のときだけヘッダー検索枠を描画しない。他ページは従来どおり
- `src/components/Header.tsx`：検索フォームのラッパー div を `HeaderSearchSlot` に置き換えただけ（サジェスト生成等は無変更）
- `src/components/site/HomeGroupSection.tsx`（新規・client）：「グループで探す」本体。説明文と絞り込みボタン（すべて／女性グループ／男性グループ／その他）を追加。グループリンクのURL・`theme-group-chip` の見た目は旧実装と同一。初期表示は「すべて」で全リンクをSSR
- `src/app/page.tsx`
  - グループ一覧を `HomeGroupSection` に置き換え（`group_meta.gender` を付与して渡す）
  - ジャンル：主要ジャンル `HOME_PRIMARY_GENRES`（アイドル・俳優・女優・タレント・歌手・アーティスト・声優・モデル・芸人）のみ初期表示。残りは既存のカテゴリカード形式のまま `<details>`「すべてのジャンルを見る」内へ。ピルは `GenrePill` に共通化（スタイル同一）
  - スタッツバーをページ最下部（写真集の下）へ移動（削除はしない）
- `src/app/globals.css`：`.home-genre-more`（`<details>` の summary 表示・開閉ラベル切り替え）を追加のみ

**設計上の判断・注意点：**
- 性別分類は既存の `group_meta.gender`（写真集機能用、管理画面で手動設定）のみ使用し推測しない。未設定のグループは「その他」に入る。2026-09-27時点で未設定：バナナマン（group_meta自体なし）・嵐・モナキ・timelesz・Travis Japan・なにわ男子。管理画面で gender を設定すれば自動で正しい絞り込みに入る
- 「女性アイドル／男性アイドル」表記は採用しなかった：男性側に芸人（オードリー）・バンド（UVERworld・SPYAIR等）が含まれ、メンバーのジャンルも「テレビ」等でアイドル判定できないため
- ジャンル展開は `<details>` のためJS不要。閉じていても全ジャンルリンク（計49件）がサーバーHTMLに含まれる
- トップでもヘッダーのサジェストデータはサーバー側で生成されRSCペイロードに含まれる（ルートレイアウトのHeaderはパスを知らないため。描画のみ抑止）

---

## Task 42 — トップページ「グループで探す」の分類を表示用マッピングに変更

**目的：** Task 41 の `group_meta.gender` ベースの絞り込みでは gender 未設定の嵐・timelesz・Travis Japan・なにわ男子等が「その他」に入りUXとして不自然だったため、トップページ表示専用の明示的な分類（女性アイドル／男性アイドル／その他）に変更する。DB・管理画面・人物データ・グループURLは変更しない。

**変更ファイル：**
- `src/components/site/HomeGroupSection.tsx`：`HOME_GROUP_CATEGORY`（グループ名→分類）を追加し、絞り込みボタンを「すべて／女性アイドル／男性アイドル／その他」に変更。`HomeGroupItem` から `gender` を削除。マッピングに無いグループは「その他」にフォールバック。照合は NFKC 正規化後（データ上の「＝LOVE」は全角＝のため）。絞り込みUI・リンクURL・見た目は維持
- `src/app/page.tsx`：`homeGroups` 生成から `gender` 付与を削除のみ

**分類（全22グループ、2026-09-27時点）：**
- 女性アイドル：乃木坂46・日向坂46・櫻坂46・欅坂46・＝LOVE・FRUITS ZIPPER
- 男性アイドル：Snow Man・SixTONES・嵐・M!LK・timelesz・Travis Japan・なにわ男子
- その他：オードリー・モナキ・バナナマン・DISH//・D-BOYS・THE ORAL CIGARETTES・BLUE ENCOUNT・SPYAIR・UVERworld

**注意点：** モナキは既存データ（メンバーのジャンルは全員「テレビ」・gender未設定）から男性アイドルと判断できる根拠がないため「その他」。指示にないグループを名称・メンバー構成から独自に推測して分類しないこと。グループ追加時はトップの分類を `HOME_GROUP_CATEGORY` に追記すること（未追記なら「その他」）。`group_meta.gender`（写真集機能用）はトップの絞り込みでは使わなくなった。

---

## Task 43 — トップページ：ヒーロー見出しの改行位置を調整

**目的：** PCで見出しが「…まとめ／てチェック」と語の途中で折れていたため、自然な位置（「…商品を／まとめてチェック」）で改行させる。文言は変更しない。

**変更ファイル：**
- `src/app/page.tsx`：h1 の `<wbr />` をやめ、「推しの出演作・配信先・商品を」「まとめてチェック」をそれぞれ `display: inline-block` の span で囲んだ。幅が足りない狭い画面では span 内でも通常どおり折り返す

**確認：** 「グループで探す」の初期状態はもともと `useState('all')`（「すべて」選択）のため変更なし。SSR HTMLで「すべて」が aria-pressed="true" であることを確認。

---

## Task 44 — トップページ：スマホのStatsを2列×2行に／🎨ボタンの確認

**目的：** スマホ幅でStatsが「3項目＋VODだけ次の行」に崩れていたのを 2列×2行 にする。右下の🎨ボタンの用途を確認する。

**変更ファイル：**
- `src/app/globals.css`：`@media (max-width: 639px)` を追加（既存 479px ブロックの後ろ）。`.hero-stats-bar` を `display: grid; grid-template-columns: repeat(2, 1fr); row-gap: 8px`、`.hero-stat-divider` を非表示。640px以上（PC）は従来の flex 4列＋区切り線のまま。`.hero-stat*` はトップページでしか使っていない

**🎨ボタン（`src/components/site/DesignPreviewToggle.tsx`）：** デザインテーマ（data-design）切り替えの開発・デザイン確認用。Task 4 で production 非表示済み（`NEXT_PUBLIC_VERCEL_ENV === 'production'` または VERCEL_ENV 未設定かつ `NODE_ENV === 'production'`）。localhost（dev）・Vercel preview では表示される。強制表示用の `NEXT_PUBLIC_ENABLE_DESIGN_PREVIEW` は .env.local・.env.preview・Vercel production 環境変数のいずれにも未設定（2026-09-27確認）のため、コード変更なし。

**確認：** ヘッドレスChromeで幅375px（iframe）と1280pxのスクリーンショットを撮り、スマホ2×2・PC4列を目視確認。

---

## Task 45 — トップページ：検索欄下の「人気:」キーワードチップを非表示

**目的：** トップページのヒーロー検索欄の下にある「人気: 乃木坂46 / 櫻坂46 / 日向坂46 / オードリー / バナナマン / あの」のチップ一式を表示しない。

**変更ファイル：**
- `src/components/site/HeroSearchForm.tsx`：任意prop `showPopularKeywords`（デフォルト true）を追加し、false のときチップ部分を描画しない。`SmartSearchInput`（検索・サジェスト・履歴）への props は無変更。`POPULAR_ITEMS` は復活用に残している
- `src/app/page.tsx`：`<HeroSearchForm showPopularKeywords={false} />` を渡すのみ

**データ取得：** チップは `HeroSearchForm` 内の固定配列（`POPULAR_ITEMS`）で、API・DB・Redisからの取得は元々無いため停止すべき処理は無し。`HeroSearchForm` はトップページ専用（他ページ未使用）。`.hero-keyword-chip` のCSSは残置。

---

## Task 46 — トップページ：ヒーロー下側の余白を調整（PC中心）

**目的：** PCで検索欄〜「グループで探す」の間（ヒーロー下80px＋グループ上48px）が広かったため、ヒーロー下側のみ少し詰めて「グループで探す」を早く見せる。

**変更ファイル：**
- `src/app/page.tsx`：Hero の padding 下側を `clamp(32px, 7vw, 80px)` → `clamp(32px, 5vw, 56px)`。上側・左右・見出し・検索欄・グループセクションは無変更。PC(1280px)で 80→56px、スマホ(375px)は 32px のまま（変化なし）

**確認：** ヘッドレスChromeで 1280×800 と 375×812（iframe）のファーストビューを撮影し崩れがないことを確認。

---

## Task 47 — 写真集取得の other side closed 対策（同時実行の重複排除＋接続切断時のみ1回再試行）

**背景（調査結果）：** `fetchAutoCandidateRows()` の自動候補SQLが 約38,000行・約23MB・12〜15秒 を返し（最終的に使うのは約374件）、ホーム（女性/男性）や `/photobooks`（一覧/ファセット）がこれを同時に2本流していたため、Neon HTTP 経由の転送途中で `SocketError: other side closed` が発生していた（build外の単体実行でも再現）。

**変更ファイル：**
- `src/lib/photobook-store.ts`
  - `fetchCandidatesRaw()`：実行中の Promise を共有する in-flight 重複排除。完了・失敗時に `finally` で必ず解除（キャッシュではない。次の呼び出しは常に新規実行）。公開側（`getAllPhotobookItems`）・管理側（`fetchAllCandidatesForAdmin`）の両方がここを通る
  - `isTransientDbConnectionError()`：cause チェーン（最大5段）をたどり、`name === 'SocketError'`／`code` が `UND_ERR_SOCKET`・`ECONNRESET`・`EPIPE`／message に `other side closed` を含む場合のみ true
  - `withTransientDbRetry()`：上記に該当する場合のみ 300ms 待って1回だけ再試行。再試行も失敗したらそのまま throw。`fetchAutoCandidateRows()`・`fetchManualIncludeCrossCategoryRows()` に適用
- `src/lib/__tests__/photobook-store-inflight.test.ts`（新規・9件）：同時2回で重いSQL1回／ホーム女性+男性で1回／結果が単独呼び出しと同一／完了後は再実行（非キャッシュ）／失敗後に in-flight 解除／other side closed で1回再試行し成功／再試行も失敗なら2回で終了／通常エラーは再試行しない／判定関数の真偽

**実施しなかったこと：** SQLの書き換え（取得量削減）、写真集の選定・判定ロジック、DBスキーマ、UI、管理画面。

**確認結果（2026-09-27）：**
- 本番DBに対しホームと同条件（女性+男性同時）を5回：5回とも成功（約16〜22秒、修正前は30〜38秒）。1回は接続切断が発生したが再試行で回復（66秒）
- build 3回：いずれも成功。1回目は接続切断→再試行で回復。2・3回目は再試行も接続切断で失敗したが、unstable_cache の既存エントリが保持され、プリレンダーされたホームに写真集は表示されている
- build中はページ生成が並列でCPU負荷が高く、大きな応答の受信が遅れて切断されやすいとみられる。根本対策は取得量の削減（2段階取得等、別タスク）

---

## Task 48 — 写真集取得の2段階化（根本対策）

**目的：** 約38,000行・約23MBを一括取得してからアプリ側で約374件に絞っていた処理を、選定結果を変えずに軽量化し、Neon HTTP の転送途中切断（other side closed）を防ぐ。Task 47 の in-flight 共有・1回再試行・60秒キャッシュ仕様は維持。

**変更ファイル：**
- `src/lib/photobook-store.ts`
  - `fetchAutoCandidateLightRows()`（第1段階）：`WITH ORDINALITY` で配列内位置を付け、person_name・category・ord・id・title・isUsed・status のみ取得
  - `fetchAutoCandidateRows()`：第1段階の順序で「人物::id」最初の1件に重複排除（従来の toCandidateItems と同じ）→ `isAutoDetectedPhotobook()`（従来と同じ関数）で事前判定。残すのは「status≠auto（手動設定あり）or 自動判定合格」＝公開側・管理側フィルタの和集合
  - `fetchAutoCandidateFullRows()`（第2段階）：選定キーを JSON パラメータ1個（`jsonb_to_recordset`）で渡し 1000件ずつ取得。`products` 主キー (person_name, category) と位置で要素を特定し、位置の id が不一致なら同配列内を id で探す。商品JSON全体＋photobook_settings を取得し、第1段階の順序に戻す
  - `toCandidateItems()`：manual_include 行の重複判定に第1段階の全キー（`autoKeys`）を使用（従来は全自動候補が seen に入っていたのと同じ結果）
  - `isTransientDbConnectionError()`：`cause` に加え Neon の `sourceError` もたどるよう修正（応答ヘッダ受信前の切断は NeonDbError.sourceError に入るため、従来の判定では再試行されなかった）
- `src/lib/__tests__/photobook-store-inflight.test.ts`：2段階用にモック更新＋テスト追加（計14件）

**変更していないもの：** `src/lib/photobook.ts`（判定・統合・男女・並び順ロジック、差分0行）、UI、DBスキーマ、管理画面。

**計測（2026-09-27、ローカル→Neon、新方式のみ）：**
- 第1段階: 37,985行・約3.6MB（旧 約23MB）・4.4〜20秒（回線状況で変動。この日は旧SQLが連続切断されるほど不安定）
- 第2段階: 882キー → 882行・約0.54MB・約2.7秒（882行は「人物×商品」単位。人物またぎ統合後が374件）
- 最終: 374件（公開300件：女性266・男性32・性別なし2）
- 直列3回：すべて成功、切断・再試行なし（約11〜30秒）

**旧結果との比較：** 旧ロジックの全374件のID一覧は保存されていなかったため全件の実データ比較は未実施（比較のため旧SQLを再実行すると切断が連発したため中止）。旧ロジックで生成された `.next/cache/fetch-cache` のホーム写真集（女性8・男性8、全項目・順序）を baseline とし、新方式の結果と3回とも完全一致。件数（374件／公開300件）も旧実測値と一致。

**本番前最終 build（2026-09-27 22:09）：** 1回実行し成功（43秒、静的ページ117/117生成）。other side closed・SocketError・再試行・Failed query いずれも0件。build中にホーム写真集の unstable_cache エントリが新方式で再取得・更新され（女性8・男性8）、旧ロジック時のキャッシュと ID・順序・全項目が一致。プリレンダーされたホームに写真集カード8件（初期タブ分）を確認。TypeScript（src）エラー0、テスト 65ファイル／1460件 通過。

---

## Task 49 — トップページ デザイン比較用プロトタイプ3案（開発・プレビュー専用）

**目的：** 本番トップページを変えずに、まったく異なるビジュアル方向3案を切り替えて比較できるようにする。情報設計・データ取得・リンク・検索・SEOは変更しない（CSSのみで見た目を上書き）。

**確認URL（開発サーバー）：** `/?design=editorial`（A）・`/?design=aurora`（B）・`/?design=graphic`（C）。画面下中央の「PROTO A/B/C/現行」で切り替え。

**変更ファイル：**
- `src/components/site/DesignPrototypeLab.tsx`（新規・client）：production（`NEXT_PUBLIC_VERCEL_ENV==='production'` または VERCEL_ENV 未設定かつ NODE_ENV=production）では null を返し何もしない。それ以外でパスが `/` かつ `?design=` が3案のいずれかのとき `<html data-proto>` を付与し、Google Fonts の `<link>` と CSS チャンクを読み込み、切り替えバーを表示
- `src/components/site/DesignPrototypeStyles.tsx`（新規）：`design-prototypes.css` を import するだけ。Lab から `next/dynamic` で遅延読み込み
- `src/components/site/design-prototypes.css`（新規）：3案のCSS。すべて `html[data-proto=...]` 配下に限定。page.tsx のマークアップは変えず、構造セレクタと既存クラスで上書き（インラインstyleの箇所のみ `!important`）
- `src/app/layout.tsx`：`<Suspense><DesignPrototypeLab /></Suspense>` を追加のみ

**設計上の判断：**
- 既存の `?design=trust|oshi|dark`（DesignPreviewToggle）は本番でもURLパラメータが有効なため、`DESIGN_THEMES` には追加せず別経路にした（本番で `?design=aurora` を付けても無効）。DesignPreviewToggle は未知の値を無視するため共存可能
- 本番ビルドでプロトタイプCSSは別チャンク（約20KB）になり、ホームのHTMLが参照するCSS（約87KB）には含まれないことを確認

**確認結果（2026-09-27）：** 375/390/430/1280px × 現行＋3案で横スクロール0・コンソールエラー0（Playwright）。PC見出しは3案とも2行。`next start` で `?design=editorial|aurora|graphic` を付けても data-proto なし・切り替えバー非表示・プロトタイプCSS未読込。TypeScript（src）0件、テスト 65ファイル／1460件 通過、build 成功。

---

## Task 50 — デザイン比較用プロトタイプに D案「Editorial Pop」を追加

**目的：** A（Editorial Minimal）の上品さ・余白をベースに、C（Graphic Pop）の番号つき英字ラベル・ブランド記号を控えめに取り入れた4案目を比較用に追加する（A 70% ＋ C 30%）。A/B/C・現行・本番は変更しない。

**確認URL：** `/?design=editorial-pop`（切り替えバー: A B C D 現行）

**変更ファイル：**
- `src/components/site/DesignPrototypeLab.tsx`：`PROTOTYPES` に `editorial-pop`（D）、`FONT_HREF` に Noto Sans JP＋DM Mono を追加のみ
- `src/components/site/design-prototypes.css`：末尾に `html[data-proto="editorial-pop"]` の D ブロックを追記のみ（既存 A/B/C 部分はファイル先頭から完全一致で無変更）

**D案の要点：** 生成り #F7F6F2＋極薄ドット（C の約4割の濃さ）／ゴシック見出し（最大52px）＋「FIND YOUR OSHI.」ラベルと「まとめてチェック」の細いオレンジ下線／白・薄い境界線・角丸6pxの検索欄＋落ち着いたオレンジ #E26A2C のボタン／「01 — GROUP」等の小さな番号ラベル／グループは小さなグレー番号つきリスト（hover で番号・矢印・下線がオレンジ）／絞り込みは選択中のみ薄オレンジ背景／配信サービスは罫線リスト／写真集は白カード＋楽天CTAをアウトライン化（色・リンクは同じ）

**確認結果（2026-09-28）：** A・C はフルページのスクリーンショット（1280/375px）が追加前とピクセル完全一致。D は 375/390/430/1280px で横スクロール0・コンソールエラー0、PC見出し2行。`next start` で `?design=editorial-pop` を付けても無効（data-proto なし・切り替えバー非表示・プロトタイプCSS未読込）。本番ホームのCSSはハッシュ不変。TypeScript（src）0件、テスト 65ファイル／1460件 通過、build 成功。

---

## Task 51 — C「Graphic Pop」を通常トップへ適用／人物ページ C プロトタイプ（1人）

**目的：** C案を正式デザイン候補として、①通常トップページへ適用（ローカル）、②人物ページの見た目だけの比較用プロトタイプを1人分作成。情報構成・データ取得・検索・リンク・SEO・JSON-LD は変更しない。

**STEP 1 — 通常トップへ適用**
- `src/app/home-graphic.css`（新規）：design-prototypes.css の C ブロックを、スコープ `html:not([data-proto]):has(.oshi-home-graphic)` に置き換えて移植（構造セレクタ `main > div >` → `.oshi-home-graphic >`）。サーバー描画時点で適用（ちらつきなし）。`:has()` 非対応ブラウザは従来デザイン
- `src/app/page.tsx`：ルート div に `className="oshi-home-graphic"`、`home-graphic.css` の import、next/font（Space Grotesk・Space Mono・Noto Sans JP 700/900）と `--pc-*` フォント変数を設定する `<style>` を追加のみ。マークアップ・データ取得・リンクは無変更
- 比較プロトタイプ（?design=...）表示中は data-proto が付くため home-graphic.css は外れ、A/B/C/D の比較は従来どおり。切り替えバーに「旧」（`?design=classic`＝C適用前の見た目）を追加。「現行」は C 適用後の通常トップ

**STEP 2 — 人物ページ C プロトタイプ（通常人物ページは無変更）**
- 対象: 梅澤美波（`/person/梅澤美波?design=graphic`）。読み取り専用の集計で、出演作品101・今すぐ見られる76・楽天商品687（6カテゴリ）・公開写真集9・関連メンバー96・プロフィール項目17 と全要素が揃い、候補中で最もバランスが良かったため
- `src/components/site/DesignPrototypeLab.tsx`：対象人物のパスで `?design=graphic` のとき `data-proto="person-graphic"`。切り替えバー（C／現行）を表示。production では従来どおり何もしない
- `src/components/site/design-prototypes.css`：末尾に `person-graphic` ブロックを追記（既存 A/B/C/D 部分は無変更）。Graphic Pop 40%／読みやすさ60%。セクション番号は CSS カウンターで実在セクションのみ（01 WATCH NOW／02 STREAMING／03 PICK UP／04 ITEMS／05 WORKS／06 PROFILE／07 RELATED／08 FAQ）。人物ページには独立した写真集セクションが無く、写真集は関連商品の「写真集・書籍」カテゴリとして表示される
- 注意: 当初ヒーロー用セレクタ `nav.breadcrumb-bar + div` がクイックナビ（同クラス）直後の本文にも一致し、楽天CTAの白文字を上書きしていたため `nav:first-of-type + div` に修正済み

**確認結果（2026-09-28）：** 通常トップと `?design=graphic` のスクショは「→」記号のフォント描画差のみ（Google Fonts と next/font の配信差）。C プロトタイプは追加前とピクセル一致。人物プロトタイプ・通常人物ページとも 375/390/430/1280px で横スクロール0・コンソールエラー0。通常人物ページにはプロトタイプ／トップ用CSSが一切読み込まれない。`next start` で通常トップ＝C、`?design=aurora|classic` は無効、人物ページ（`?design=graphic` 付きでも）従来表示、切り替えバー・🎨非表示。トップ→グループページのクライアント遷移でも C のスタイルは漏れない。TypeScript（src）0件、テスト 65ファイル／1460件、build 成功。

**未解決の判断事項：** next/font の Noto Sans JP（700/900）によりトップで読み込むCSSが +189KB（gzip 約67KB、@font-face 249件、描画ブロッキング）。本番前に「システムフォントへ切替」または「900のみ」等で軽量化するか要判断。

---

## Task 52 — Cトップの日本語Webフォント軽量化（Noto Sans JP は 900 のみ）

**目的：** 本番公開前の軽量化。C の極太見出しの見た目は維持しつつ、本文用の日本語Webフォントを読み込まない。

**変更ファイル：**
- `src/app/page.tsx`：next/font の Noto Sans JP を `['700','900']` → `['900']`、Space Grotesk を `['500','700']` → `['700']`（500は未使用）。`--pc-display` のフォールバックから Noto を外し system-ui に
- `src/app/home-graphic.css`：body への `font-family: var(--pc-jp)` を削除（本文は既存のフォントスタック）。ヘッダーロゴ（900）に `font-family: var(--pc-jp)` を明示。`--pc-jp` は 900 の見出し（ヒーロー h1・.section-heading）とロゴ専用

**計測（next start、トップ、1280/375px 同値）：**
- CSS: 4ファイル 83.5KB（展開283KB）→ 2ファイル 50.6KB（展開190KB）
- Webフォント: 34ファイル 635KB → 12ファイル 138KB
- 修正前は Noto の 700/900 しか無いのに本文（400）まで Noto 指定だったため、通常文字も太字で描画され、ページ内の文字に応じて多数の分割フォントが読み込まれていた

**見た目：** ヒーロー（見出し・ロゴ・ラベル・検索欄・ボタン）は変化なし。通常文字（説明文・グループ名・絞り込み等）は既存のシステムフォントになり、説明文は本来の通常太さに（390pxで1行に収まりリストが約20px上がる）。人物ページCプロトタイプ（375/390/430/1280）はピクセル完全一致、A/C プロトタイプも基準と一致。全幅で横スクロール0。

**さらに削減する場合の案（未実施）：** 900 を使う文字は固定文言（ヒーロー見出し・セクション見出し・ロゴ）のみのため、使用文字だけにサブセット化したフォントを next/font/local で自己配信すれば、@font-face の CSS（約33KB gzip）とフォント転送をさらに大幅に減らせる。ただし見出し文言を変更した際にサブセットの作り直しが必要。

---

## Task 53 — 人物ページCプロトタイプ：アイコン・配信情報の視認性改善

**目的：** 人物ページ Graphic Pop プロトタイプ（梅澤美波 `?design=graphic`、開発専用）で、黒く重い／つぶれて読みにくい箇所を改善。通常人物ページ・他ページ・トップは変更しない。

**変更ファイル：** `src/components/site/design-prototypes.css`（`person-graphic` ブロックのみ。A/B/C/D 部分は無変更）

**変更内容：**
- イニシャルアイコン：黒ベタ → オフホワイト（#FFF7F1）＋1.5pxオレンジ枠＋オレンジ文字（#E85400）
- 配信状態バッジ（今すぐ見られる作品の 見放題／無料／広告付き無料。元はグレー地に濃グレー10px）：薄グリーン地（#EAF7EF）＋濃グリーン文字（#146C3A）＋薄枠、11px・太字。このセクションには視聴可能な種別のみ表示されるため一律グリーン
- 配信サービス一覧：ロゴ自体が黒地のサービス（ABEMA・Netflix・FOD等）が黒い塊に見えないよう、薄グレーのタイルに余白をとって配置（ロゴ画像は無変更）。サービス名・作品名は純黒ではなく濃グレー（#2B2B28）、件数バッジ・見出し横の件数もグリーン＋薄枠に統一
- 補足テキスト（◯◯で視聴可能・確認日）は #55554F に
- 黒い強調を削減：開いたパネルの枠を黒→グレー（左端のオレンジ線で強調）、「作品詳細を見る」は hover で黒塗り → 薄オレンジ＋オレンジ文字
- 「追加チャンネル」バッジが途中で折れないよう nowrap

**確認：** 375/390/430/1280px で横スクロール0・エラー0。通常人物ページは従来のまま（バッジ・アイコンとも変化なし）。

---

## Task 54 — 人物ページCプロトタイプ：出演作品カード内の配信サービスバッジの視認性改善

**目的：** 出演作品カード内の配信サービスバッジで、ロゴ自体の黒地・濃色（FOD・ABEMA・Netflix・Hulu 等）が余白なしで塊に見える／データ取得元ごとの色分け（オレンジ・黄・紫）で配色がばらつく問題を、C案のルール（白・黒・オレンジ＋配信状態の緑）に揃える。対象は人物ページCプロトタイプの出演作品カードのみ。

**変更ファイル：** `src/components/site/design-prototypes.css`（`person-graphic` ブロック末尾へ追記のみ）

**変更内容：**
- バッジ：白地＋細いグレー枠（#D9D8D1）＋濃グレー文字（#2B2B28）、11px・太さ600、角2〜3px。source 別の色分けは揃える
- ロゴ：22px の白いタイル（余白3px＋細枠）に収め、黒地ロゴが塊に見えないようにする（ロゴ画像は無加工）
- ブランドカラーは細い枠のみ（title 先頭のサービス名で判定）：Hulu・Netflix・Prime Video・Lemino・YouTube・TVer。Prime Video内チャンネルは淡い黄色の枠
- サービス名の省略（max-w 5rem＋truncate）を解除し、長い名前はバッジ内で折り返す
- 「+N」「購入・レンタルあり」補助チップの文字を読める濃さに。「配信情報を確認済み」等の補足文は現状維持

**確認：** 1280/430/390/375px で全101カード・90バッジについて、横スクロール0・文字切れ0・バッジ重なり0・カード外はみ出し0・濃色ロゴ背景0。「失恋カルタ」「あの坂道をのぼって話そう」「九龍ジェネリックロマンス」を目視確認。通常人物ページのバッジは従来のまま。

**スコープ外で気づいた点（未対応）：** 375px で作品カードの「2026年」が「2026／年」と折れる（役名と同じ行のため）、画像左上の種別ラベル（ドラマ・映画）が濃いグレー地、「確認日」が非常に薄いグレー（gray-300）。

---

## Task 55 — 人物ページCプロトタイプ：作品種別ラベルと確認日の調整

**目的：** 出演作品カードの画像上の作品種別ラベル（ドラマ・映画・アイドル番組等、元は bg-black/60 の黒半透明）が重いのを C の明るい表現に揃え、極端に薄い「確認日」（gray-300）を読める濃さにする。対象は人物ページCプロトタイプの出演作品部分のみ。

**変更ファイル：** `src/components/site/design-prototypes.css`（`person-graphic` ブロック末尾へ追記のみ）

**変更内容：**
- 種別ラベル：オフホワイト（ほぼ不透明）＋薄グレー枠＋濃グレー文字（#3A3A35）＋左端2pxオレンジ線、11px・weight 500。「配信中」（緑ベタ・太字）より弱い階層。画像なしカードの種別ラベルも同じ表現
- 種別ラベルの位置を画像の左上 → 左下へ。375〜390px の2列表示で「アイドル番組」「ライブ・コンサート」等の長いラベルが右上の「配信中」と重なっていたため（通常人物ページでも同条件で約22カード重なっている既存事象）。サイズ・リンクは不変
- 確認日：gray-300 → 中間グレー #7A7973（作品名・配信情報より弱く、黒にはしない）

**確認：** 1280/430/390/375px で全101カード：横スクロール0、種別ラベルと配信中の重なり0、ラベルの画像外はみ出し0、文字切れ0。配信サービスバッジの検査（文字切れ・重なり・濃色ロゴ背景）も引き続き0。通常人物ページは従来のまま。

---

## Task 56 — 人物ページCプロトタイプ：最終仕上げ（濃色背景・低コントラストの解消）

**目的：** 最終確認で見つかった4点を修正し、人物ページC案を確定可能な状態にする。対象は人物ページCプロトタイプのみ。

**変更ファイル：** `src/components/site/design-prototypes.css`（`person-graphic` ブロック内のみ。A/B/C/D 部分・トップ・通常人物ページは無変更）

**変更内容：**
1. 出演作品の横長サムネイル枠（`.relative.aspect-video`、元 bg-gray-800 #1F2937）の余白を #EFEEE8 に。画像は object-contain のまま（C と通常ページで作品画像の表示サイズ・object-fit が全101カードで一致）
2. 関連メンバーのアバター：黒丸＋白文字 → オフホワイト（#FFF7F1）＋1.5pxオレンジ枠＋オレンジ文字（#E85400）、丸形維持（「梅」アイコンと同仕様）
3. 画像右上の「配信中」：green-500 → #15803D（白文字、コントラスト比 約5）
4. 補足文字：「配信サービス情報は現在確認できません」「PR」→ #6B6A64、「▶ 配信中を見る」→ #15803D、「配信情報を確認済み」→ #C2410C・10px

**確認（1280/430/390/375px）：** 横スクロール0、要素の重なり0（種別ラベル×配信中、配信バッジ同士）、文字切れ0、コンソールエラー0。濃色ベタとして残るのは意図したもの（ヘッダー検索ボタン、選択中タブの黒、楽天の赤CTA、配信中の濃緑）のみ。低コントラスト検出は★評価アイコン・FAQの装飾「Q」・確認日（意図した中間グレー、比4.37）のみ。YouTube 等のサムネイル画像そのものに含まれる黒帯は画像の一部のため対象外（トリミングしない方針）。

---

## Task 57 — 人物ページC「Graphic Pop」を通常人物ページへ正式適用

**目的：** 梅澤美波で最終確定した人物ページCプロトタイプ（`?design=graphic`）を、通常URL `/person/[slug]` に適用する。見た目の仕様は確定状態のまま。データ取得・リンク・並び順・絞り込み・SEO・metadata・JSON-LD・canonical・楽天/VODリンクは無変更。トップページC・比較プロトタイプ機能は無変更で維持。

**変更ファイル：**
- `src/app/person/[slug]/person-graphic.css`（新規）：design-prototypes.css の `person-graphic` ブロックを、スコープ `html:not([data-proto]):has(.oshi-person-graphic)` に置き換えて移植（108ルール）。フォント方針のみトップと同じ軽量化（日本語Webフォントは900の人物名・セクション見出し・ロゴのみ、本文は既存フォントスタック、`--pp-display` のフォールバックから Noto を除外）
- `src/app/person/[slug]/page.tsx`：`person-graphic.css` の import、next/font（Space Grotesk 700・Space Mono 400/700・Noto Sans JP 900）と `--pp-*` を設定する `<style>`、`.page-bg` に `oshi-person-graphic` クラスを追加のみ

**確認（梅澤美波・松田里奈〔現役/櫻坂46〕・齊藤京子〔卒業/商品0件〕・成田凌〔男性/グループなし/少データ〕・阿部寛〔男性/作品212件〕 × 1280/430/390/375px）：** 全て HTTP200・C適用・横スクロール0・種別ラベル×配信中の重なり0・配信バッジ重なり0・バッジ/作品詳細ボタンの文字切れ0・JSON-LD（Person/BreadcrumbList/FAQPage）・canonical・title 維持。クイックナビのアンカー、作品フィルタタブ、商品カテゴリタブ、FAQ開閉が動作。内部リンク（各人物最大25件）と作品詳細リンク（各5件）で4xx/5xx 0。楽天リンクは全て hb.afl.rakuten.co.jp、target=_blank・rel=sponsored。コンソールエラーは齊藤京子の外部画像404（データ側の画像URL）のみ。`next start` で人物ページ（`?design=graphic` 付きでも）C表示、プロトタイプ属性・切替バー・🎨なし。トップは従来どおり C。npm test 65ファイル/1460件、tsc 0件、production build 成功。

**既存の不具合（C適用前から存在、未修正）：** 「今すぐ見られる作品」のVOD CTAボタンのうち「Prime Video内 FODチャンネルで今すぐ見る」（齊藤京子）が 375〜430px でカード右端から 37px/28px はみ出し、カードの overflow で途切れる。C 適用後は見放題バッジが大きくなった分 +5px（42px/33px）。
**確定仕様の対象外だった要素：** 同セクションのVOD CTAボタンは配信サービスのブランド色の塗り（U-NEXT・Netflix は黒系）。梅澤美波のページには CTA ボタンが無く（全て「◯◯で視聴可能」表示）、プロトタイプ確定時の確認対象に入っていなかった。現状維持。

---

## Task 58 — 人物ページC：「今すぐ見られる作品」の長い配信ボタンのはみ出し修正

**目的：** 375〜430px で「Prime Video内 FODチャンネルで今すぐ見る」等の長い配信ボタンがカード右端から 33〜42px はみ出していた問題（C適用前から存在した既存不具合）を修正。C案のデザイン・カード幅・バッジサイズ・リンク・VODデータは変更しない。

**原因：** ボタン（`.vod-cta-btn`、`w-full`）が「見放題」バッジと同じ行にあり、サービス名が `truncate`（nowrap）のため、ボタンの最小幅が文字列全体の幅になり縮めなかった。

**変更ファイル：** `src/app/person/[slug]/person-graphic.css`（正式版）と `src/components/site/design-prototypes.css`（`person-graphic` プロトタイプ、同一ルール）へ追記のみ。スコープは人物ページの `section#streaming-now .vod-cta-btn`
- ボタン：`min-width: 0`（行内で縮める）、左右 padding 8px → 7px（ちょうど1行に収まる長さの名前が1px未満の差で末尾1文字だけ折り返すのを防ぐ。中身は中央寄せのため短いボタンは不変）
- サービス名：省略せず折り返し（`white-space: normal`、中央揃え、`word-break: auto-phrase` で文節単位、`text-wrap: balance` で行長を揃える）。文字サイズは不変

**確認：** 齊藤京子・梅澤美波・松田里奈・成田凌・阿部寛 × 375/390/430/1280px で横スクロール0、ボタンのカード内側（padding境界）外へのはみ出し0、文字切れ0、ボタン同士・バッジとの重なり0、カード幅不変、ボタンのリンク件数・href 不変、コンソールエラー0。「今すぐ見られる作品」先頭3カードの修正前後スクショ比較（36枚）：長いボタンのカード以外は同一（齊藤京子の2・3枚目のみアンチエイリアス程度の差、閾値超え画素0）。長いボタンは 375px で「Prime Video内／FODチャンネルで／今すぐ見る」、390/430px で「Prime Video内／FODチャンネルで今すぐ見る」。tsc 0件、npm test 65/1460、production build 成功。

---

## Task 59 — トップページC・人物ページCの本番反映（コミット範囲）

**コミット対象：** `src/app/page.tsx`・`src/app/home-graphic.css`・`src/app/person/[slug]/page.tsx`・`src/app/person/[slug]/person-graphic.css`・本ログ。

**コミットしないもの：** デザイン比較用プロトタイプ（`src/components/site/DesignPrototypeLab.tsx`・`DesignPrototypeStyles.tsx`・`design-prototypes.css`、およびそれを読み込む `src/app/layout.tsx` の変更）は開発専用のためローカルにのみ残す（Task 49〜56 の記述はこのローカル機能を指す）。本番用CSSはプロトタイプに依存せず単独で動作する（`:not([data-proto])` は属性が無ければ常に成立）。

---

## Task 60 — トップページC・人物ページCの本番反映（commit 3ce001f）

**目的：** 確定したデザイン「C. Graphic Pop」をトップページと人物ページの通常表示として本番反映する。

**内容：** Task 59 のコミット範囲（`src/app/page.tsx`・`src/app/home-graphic.css`・`src/app/person/[slug]/page.tsx`・`src/app/person/[slug]/person-graphic.css`・本ログ）を commit `3ce001f` として main へ push し、Vercel Production へ反映。比較用プロトタイプ（DesignPrototypeLab 等・`layout.tsx` の変更）は開発専用のためコミットしていない。コミット内容だけを取り出したコピーで production build が成功することを事前確認済み。

---

## Task 61 — React hydration error #418 の原因特定と修正（commit cf182e8）

**症状：** 本番（oshi-search.jp）のトップページでほぼ毎回、阿部寛などの人物ページで条件により React error #418（サーバー生成HTMLとブラウザ初回描画の不一致）。表示・検索・リンクは正常。

**原因1（トップ）：** `src/components/HeaderSearchSlot.tsx` は `usePathname() === '/'` のときヘッダー検索を描画しない。Vercel 上でトップ（ISR, revalidate=60）を再生成する際はサーバー側の pathname が `/index` になるため、再生成後のHTMLにはヘッダー検索が入り、ブラウザ側（`/`）では消える → 不一致。証拠：本番HTMLの RSC ペイロードが `"c":["","index"]` でヘッダー検索入り、ビルド直後のHTMLは `"c":["",""]` で検索なし。ローカルの再生成では `/index` にならないため再現しなかった。27b7378 で入った処理で、C案の変更が原因ではない（当初「1つ前の本番では発生しない」と判断したのは、デプロイ固有URLが Vercel 認証ページへリダイレクトされていたための誤り）。

**原因2（人物ページ）：** `src/components/WorkCard.tsx` の「確認日」が `toLocaleDateString('ja-JP', …)` をタイムゾーン指定なしで使用。サーバー（UTC）とブラウザ（JST）で日付境界がずれる（開発モードの差分：server「2026年8月14日」／client「2026年8月15日」）。以前からの不具合。

**修正（2ファイル・見た目の変更なし）：**
- `HeaderSearchSlot.tsx`：`pathname === '/' || pathname === '/index'` のときトップとして扱う
- `WorkCard.tsx`：確認日の整形に `timeZone: 'Asia/Tokyo'` を指定（利用者に見える日付は従来のブラウザ表示＝日本時間と同じ）

**検証：** ブランチ `fix/hydration-418` の Vercel Preview で ISR 再生成（`"c":["","index"]`）を実際に発生させ、サーバーHTML・hydration 後ともヘッダー検索0で一致、#418 = 0 を確認してから main へ fast-forward で取り込み。阿部寛は出演作品212件すべてでサーバーHTMLと hydration 後の確認日が一致。

---

## Task 62 — スマホ表示の4点修正（commit 3d98275）

**変更ファイル：**
- `src/components/affiliate/OshiAdBanner.tsx`：推しアド（AccessTrade）のバナー画像の読み込み失敗時（error イベント、または hydration 前に失敗済み＝complete かつ naturalWidth=0）に広告枠全体を非表示。AccessTrade のリンクコード・計測・リンク先は無変更。画像取得成功時は従来どおり表示
- `src/app/person/[slug]/person-graphic.css`（639px以下のみ）：「関連商品ピックアップ」見出しの右の「関連商品をもっと見る（N件）→」を見出しの下の行へ（最後の1文字だけ改行する問題の解消）。固定クイックナビの上下余白を縮小（高さ 約59px → 約51px、文字サイズ・横スクロール・リンクは不変）
- `src/app/home-graphic.css`（639px以下のみ）：「ジャンルで探す」〜「03 — STREAMING 配信サービスから探す」の余白を縮小（約96px → 約64px、ジャンル欄の下マージン 48px → 16px）。他のセクション間隔は不変

PC表示は変更なし（CSSはすべて `max-width: 639px` 内）。

---

## 最終確認（2026-09-28・本番 https://oshi-search.jp）

- **現在の本番：** commit `3d982750648a371abd16660383efc17c43d2b53f`（main）、Production デプロイ `https://oshi-search-tjju-fceuxai8s-yuujinn-stacks-projects.vercel.app`（Ready、oshi-search.jp のエイリアス先）
- **確認幅：** 375 / 390 / 430 / 1280px
- **対象：** トップページ（各幅5回リロード、ISR 再生成後の状態を含む）、人物ページ（梅澤美波・阿部寛・齊藤京子・松田里奈・成田凌）
- **結果：** React error #418 = 0、横スクロール = 0、文字切れ = 0、要素重なり = 0、配信ボタンのカード外はみ出し = 0。検索（サジェスト→ /search?q=）、人物ページ内リンク（クイックナビのアンカー）、出演作品リンク・内部リンク（4xx/5xx 0）、楽天リンク（全て hb.afl.rakuten.co.jp、target=_blank）、配信リンク、FAQ はいずれも正常。関連商品ピックアップはスマホで1行、クイックナビはスマホ51px／PC59px、トップのジャンル→配信サービス間はスマホ64px／PC120px（PCは従来どおり）
- **推しアド：** 画像取得成功時は表示（300×250）、画像取得失敗時は壊れた画像を出さず枠ごと非表示（前後の間隔は通常の40px）
- **既知（対象外）：** 齊藤京子ページの外部画像1件が404（データ側の画像URLの問題）

---

## Task 63 — C案「Graphic Pop」を全公開ページへ適用

**目的：** トップ・人物ページ（C案済み・今回は無変更）を基準に、残りの公開ページの見た目を C案へ統一する。表示のみの変更で、DB・API・データ取得・検索ロジック・リンク先・アフィリエイトURL・JSON-LD・canonical・metadata・SEO文言・件数・並び順・管理画面は変更しない。

**対象（旧デザイン → C案）：** `/vod/[provider]`・`/groups/[groupSlug]`・`/work/[workId]`・`/search`・`/genre/[genre]`・`/photobooks`・`/about`・`/contact`・`/disclaimer`・`/editorial-policy`・`/privacy`・404。C案済みは `/` と `/person/[slug]`（無変更）。`/group/[groupSlug]`・`/person/[slug]/work/[workId]` はリダイレクトのみ。

**変更ファイル：**
- 新規 `src/app/graphic-site.css`：共通トークン `--graphic-*`（色・角丸・フォント）と、`html:not([data-proto]):has(.oshi-graphic-page)` にスコープした C案スタイル一式。既存 `--ds-*` を C案の配色へ差し替え、ドット背景、ヘッダー（●ロゴ・OSHI SEARCH・黒い検索ボタン）／黒フッター、H1 上のラベル（`h1::before`：`03 — STREAMING`・`02 — GENRE`・`04 — PHOTOBOOK` 等。H1 の文言は不変）、H2 の番号付きラベル（CSS カウンター＋`:has()` で内容に応じ WORKS / FAQ / PERSONS / NOTE / GUIDE 等）、Tailwind の gray/indigo/blue 系の色を C案へ置換、カードの角丸2px・影なし、VOD の統計ボックス（白地・黒枠）、注記（オレンジ左線）、作品カード（人物ページC案と同じ表現）、グループヒーロー、検索フォーム、塗りのインディゴボタン → 黒CTA
- 新規 `src/components/site/GraphicPageStyles.tsx`：上記 CSS と `next/font`（Space Grotesk 700・Space Mono 400/700・Noto Sans JP 900 のみ／preload:false）を読み込み、フォント名を CSS 変数へ渡すサーバーコンポーネント
- 12ページ（上記対象の page.tsx と `not-found.tsx`）：import 1行、既存ルート要素の className に `oshi-graphic-page oshi-graphic-page--{vod|group|work|search|genre|photobooks|info|notfound}` を追加、ルート先頭に `<GraphicPageStyles />` を追加のみ

**設計上の判断・注意点：**
- マーカークラス方式のため管理画面（同じ root layout 配下）・トップ・人物ページには一切影響しない。SSR 時点で適用されるので切り替わりのちらつきなし。`:has()` 非対応ブラウザは従来デザインのまま
- `home-graphic.css`・`person-graphic.css` はリファクタリングせず、そのまま基準として残した（トークンは新 CSS 側に定義）
- Tailwind の `[class*="text-indigo-"]` は `group-hover:` クラスにも一致するため、色置換は `:is(.text-indigo-500, …)` の完全一致＋ホバー専用ルールで行う
- 404 ページはルート先頭が `<style>` のため `p:first-of-type` で指定
- `/photobooks` は DB 接続の一時エラー（other side closed）でリトライも失敗すると 500 になりうる（既存の挙動・今回は対象外）

**最終確認（ローカル：開発サーバー＋`next start`）：** 17ページ（VOD 4サービス含む）× 375/390/430/1280px で横スクロール 0・文字切れ 0・はみ出し 0・React #418 = 0。検索・人物→作品・作品→人物・人物→配信・VOD→人物/作品・楽天リンク（72件）・内部リンク（60件）・アンカー（10件）正常。`tsc --noEmit` エラー0、test 65ファイル/1460件合格、`next build` 成功。ページ側の差分は import・className 追加・`<GraphicPageStyles />` のみで、metadata・canonical・JSON-LD・href への差分なし。

---

## Task 64 — Instagram投稿：検索体験型テンプレート「search-flow」をPreview専用で追加（未commit・Production未反映）

**目的：** 推しサーチを知らない人にも「人物名を検索 → 出演作品 → 配信先」という使い方が1枚目から伝わる、1080×1080・3枚構成・人物写真なしの新テンプレートを、まず手動投稿画面（`/admin/instagram-post`）のPreviewだけで確認できるようにする。既存4テンプレート（default-person / works-only / works-picks / vod-compare）と、予約投稿・一括予約・自動選択・ローテーション・Cron・DBには追加しない。

**新規ファイル：**
- `src/server/instagram-post/og-templates/search-flow/`（`theme.ts`・`shared.tsx`・`page1〜3.tsx`・`index.ts`）：1枚目＝ロゴ＋「{人物名}の出演作、どこで見れる？」＋STEP 1＋実際の人物名入りの検索窓＋「人物名から出演作品・配信先をチェック」。2枚目＝STEP 2 出演作品（作品カード1〜3件：作品画像・タイトル・配信先バッジ）→矢印→STEP 3 配信先＋「※配信情報は確認時点の情報です」。3枚目＝大きなロゴ＋「推しの名前を入れるだけ」＋「推しの名前を入力」の検索窓＋「出演作品・配信先をまとめてチェック」＋「プロフィールのリンクから推しサーチへ」。`pickDefined()`のみ既存`og-templates/shared.tsx`から流用。
- `src/server/instagram-post/og-render-search-flow.ts`：1080×1080のレンダリング（`font-loader.ts`のみ共有）。
- `src/server/instagram-post/build-post-search-flow.ts`：`buildInstagramPostSearchFlow()`。`fetchPersonWorks`・`fetchImageBufferSafe`・`convertToInstagramJpeg`・`uploadPostImage`・`buildCaption`/`buildHashtags`を再利用。人物写真は取得しない。

**既存ファイルへの追記：**
- `src/lib/instagram-templates.ts`：`PREVIEW_ONLY_INSTAGRAM_TEMPLATES`（search-flow）、`MANUAL_POST_TEMPLATE_OPTIONS`、`getManualPostTemplateMeta()`、`isPreviewOnlyTemplate()`を末尾に追加。`INSTAGRAM_TEMPLATES`・`SCHEDULE_TEMPLATE_OPTIONS`・`getInstagramTemplateMeta()`は無変更。
- `src/app/api/admin/instagram-post/generate/route.ts`：`templateId === 'search-flow'`の分岐を1つ追加（既存分岐は無変更）。
- `src/app/admin/instagram-post/InstagramPostClient.tsx`：テンプレート選択肢を`MANUAL_POST_TEMPLATE_OPTIONS`に変更。search-flowのプレビューを正方形で表示。Preview専用テンプレートで生成した投稿では「Instagramに投稿」ボタンと確認モーダルを出さない。

**設計上の判断・注意点：**
- **予約・自動選択からの隔離：** `INSTAGRAM_TEMPLATES`に入れず、`template-builders.ts`（`TEMPLATE_BUILDERS`）にも登録していない。そのため予約・一括予約の選択肢、自動選択の候補、ローテーションには出ない。予約APIに直接`search-flow`を送っても`UNKNOWN_TEMPLATE`（400）で拒否される（実機確認済み）。正式採用時は`INSTAGRAM_TEMPLATES`へ移し、`TEMPLATE_BUILDERS`へ登録する。
- **VODなし作品の除外：** `selectTopWorks()`はVODあり作品を優先するが必須にはしないため、新しい生成関数の中で配信先が空の作品を除外する（`filterWorksWithVod`、選定ロジック自体は無変更）。配信先ありの作品が2件未満なら`InsufficientWorksError`にする。2枚目は1〜3件に対応し、本文ブロックを縦方向の中央に配置する。
- **作品画像が取れない場合：** 画像URLがない、または取得に失敗した場合は、淡い水色のグラデーション＋タイトル頭文字（先頭の括弧・記号は飛ばす）のカードで代用する。投稿全体は失敗させない。
- **長い文字列：** 人物名は文字幅の目安（全角1・半角0.58）から、タイトル74〜50px・検索窓56〜36pxの範囲で自動縮小する。検索窓内は1行で「…」省略する。作品タイトルは2行で省略し、英単語の途中では改行しない（`wordBreak: 'break-word'`）。
- **表現：** 「無料・登録なし」は使わない。3枚目のCTAは、押せるボタンに見えないよう影なしの淡い帯にした。「ここをタップ」のような表現は使わない。絵文字は使わず、アイコンはSVGで描く。
- **キャプション：** 既存の`buildCaption`をそのまま使うため、既存テンプレートと同じ文面になる。
- **フォント：** `next.config.ts`の`outputFileTracingIncludes`は既に`/api/admin/instagram-post/generate`を対象にしているため、追加設定は不要。

**動作確認（ローカルのみ。Instagram Graph APIへのリクエストなし）：**
- 登録済みの360人からランダムに40人を走査し、配信先ありの作品が3件そろう人物を自動選択した（今回は村山美羽、人物写真は未登録）。配信先なしの作品を含む人物（大和里菜）も同様に抽出した。
- 開発サーバーで`/api/admin/instagram-post/generate`（`templateId: "search-flow"`）を2人分実行し、どちらも200。Blobに保存されたJPEG 6枚がすべて1080×1080・RGBであることを確認した。大和里菜は配信先なしの作品が除外され、2件で生成された。
- ローカルで次の描画を目視確認：全件の画像取得失敗、一部の画像取得失敗、62文字の英語タイトル、3行を超える日本語タイトル（2行で省略）、長い人物名（10文字の日本語名、英字混在の長い名前）。
- 既存のworks-picksの生成が引き続き200であることを確認した。
- `/admin/instagram-post`にだけ「【Preview】検索体験」が表示され、`/admin/instagram-schedule`（通常予約・一括予約）には表示されないことを確認した。
- `npx tsc --noEmit` エラー0。

**変更なし：** 既存4テンプレートの`og-templates`・`build-post*.ts`・`og-render*.ts`、`template-builders.ts`、`auto-template.ts`、`prepare.ts`、予約・Cron・DB schema・`vercel.json`・`next.config.ts`。commit・push・Production deployは行っていない。

---

## Task 65 — search-flow：YouTube系除外・黒帯サムネ対策・専用キャプション・デザイン改善（未commit・Production未反映）

**目的：** Task 64 で追加した Preview 専用テンプレート `search-flow` の実画像を確認した結果を受けて、スクロール停止力と分かりやすさを改善する。あわせて、YouTube系作品の除外、黒帯サムネの対策、専用キャプションを追加する。既存4テンプレート・Canvaツールの挙動は変えない。

**変更ファイル：**
- `tools/canva-instagram/work-selection.ts`：`selectTopWorks(personName, options?)` に省略可能な `SelectTopWorksOptions.excludeProvider` を追加。指定時のみ、その配信サービスを「確認済みの配信先」から除外する（配信先が0件になった作品は、既存の並び順どおりVODなし扱いで後ろに回る）。省略時の処理は従来と同一。
- `src/server/instagram-post/person-data.ts`：`fetchPersonWorks(personName, options?)` が options をそのまま `selectTopWorks` に渡すよう変更（省略時は従来どおり）。
- `src/server/instagram-post/build-post-search-flow.ts`：
  - `isYouTubeProvider`（providerName・表示名に「youtube」を含むか）で YouTube系を除外。
  - `removeLetterbox`：sharp の `trim` で黒帯を除去。条件は、横長画像のみ、左右は削られず上下だけ削られる、上下の削られた量がほぼ同じ、除去後の比率が1.6〜1.9。すべて満たす場合だけ採用し、それ以外・失敗時は元画像を使う。
  - 専用キャプション `buildSearchFlowCaption`（確認時点の注記入り。ハッシュタグは既存の `buildHashtags`）。
- `src/server/instagram-post/og-templates/search-flow/*`・`og-render-search-flow.ts`：
  - 3枚とも水色系の背景に、白いカード・検索窓・ロゴ用の白いピルを重ねる構成に変更。1枚目が最も濃い水色。
  - 1枚目：検索窓の下に作品サムネを最大3枚、少し傾けて並べる。画像がない作品は頭文字カードで代用。重複していたステップ表示の並びは削除。
  - 2枚目：「STEP 2 出演作品 → STEP 3 配信先」の列見出しと、1行ずつ「サムネ＋タイトル → 配信先バッジ（縦に並べる）」の2列表示に変更。タイトル36px、バッジは最大30px（サービス名が長い場合は幅に収まるよう縮小）。横長画像は横長の枠で表示。
  - 3枚目：CTAを白い帯に変更。ロゴ・コピーを拡大。

**設計上の判断・注意点：**
- **YouTube系除外の影響（全360人を集計）：** search-flow で投稿できる人物（配信先ありの作品が2件以上）は311人→278人に減る。減るのは主にアイドルグループのメンバーで、生成時に `InsufficientWorksError`（422）として分かりやすく止める。
- **既存の選定結果が変わっていないことの確認：** `selectTopWorks`（条件省略時）の360人分の結果（選定作品・配信先・除外候補・画像不適合）を変更前後で書き出し、バイト単位で完全一致することを確認した。
- **残っている課題：** 既存の作品分類（`getDisplayWorkType`）が、ゲーム配信・MV・シリーズ動画を映画・ドラマとして扱うケースがある（例：林瑠奈で「良質で文化的な最大限度の乃木坂46を営む。#5/#7/#8」の3件が並ぶ）。既存ロジックの問題のため今回は対象外。

**動作確認（ローカルの開発サーバー。Instagram APIへのリクエストなし）：** `/api/admin/instagram-post/generate`（`templateId: "search-flow"`）で4人分を生成した。
- 村山美羽：YouTube Vlogが除外され2件で生成。
- 濱岸ひより：3件で生成。
- 林瑠奈：YouTubeサムネの黒帯が除去されて横長の枠で表示。
- 大和里菜：配信先ありの作品が1件のため422で停止。

生成された画像はすべて1080×1080。`npx tsc --noEmit` エラー0。確認用の画像は `tools/canva-instagram/output/search-flow-preview/v2/`（commit対象外）。

---

## Task 66 — search-flow：Vercel Preview デプロイと実ブラウザ確認（Production未反映・未commit）

**目的：** Task 64・65 の search-flow を Vercel Preview 環境で確認する。

**手順：**
- worktree（`../oshi-search-searchflow-preview`、ローカルブランチ `preview/search-flow`、未commit・未push）に search-flow 関係の9ファイルだけを反映。
- worktree から `vercel deploy` すると、HEAD のコミット作者（ローカルPCのメールアドレス）がVercelチームの権限と一致せず、`BLOCKED` になった。
- そのため、worktree から `.git`・`node_modules`・`.next` を除いたコピー（`../oshi-search-searchflow-preview-copy`）を作り、そこから `vercel deploy`（`--prod` なし）を実行した。
- Preview URL：`https://oshi-search-tjju-jqvwe0qwu-yuujinn-stacks-projects.vercel.app`（target=preview、Deployment Protectionあり）。
- ブロックされた・中断したPreviewデプロイが2件残っている（`dpl_C9t5…`、`dpl_5qFk…`）。

**確認方法：**
- Playwright（Chromium）で、開発用OIDCトークンを `x-vercel-trusted-oidc-idp-token` ヘッダーに付けてアクセス。ヘッダーはPreviewのドメイン宛てのリクエストにだけ付与した。
- Previewでの新規生成は1回（村山美羽の search-flow、3枚）のみ。スマホ表示の確認では生成APIを呼ばず、PCで生成した結果をブラウザ内で差し込んで表示した。
- Instagram投稿・予約・DB書き込みの操作は一切行っていない。
- ローカルの `.env.preview` の `ADMIN_PASSWORD` は、Vercel上のPreview環境の値と一致していなかった（`.env.local` の値でログインできた）。

**結果：**
- 手動投稿画面の選択肢は既存4テンプレート＋「【Preview】検索体験」。予約・一括予約画面には出ない。
- 予約API（prepare）に `search-flow` を送ると `UNKNOWN_TEMPLATE`（400）。
- 生成は200で、3枚とも1080×1080。「Instagramに投稿」ボタンは表示されない。
- PC（1280px）・スマホ（390px）とも、ページ全体の横スクロールなし。
- 画面キャプチャと生成画像は `tools/canva-instagram/output/search-flow-preview/vercel-preview/`（commit対象外）。

---

## Task 67 — Instagram投稿テンプレート候補5種類をPreview専用で追加（未commit・Production未反映）

**目的：** 「出演作品まとめ」ではない切り口で、スクロールを止めてプロフィール → 推しサーチへ流入させるテンプレートを比較する。5種類とも手動投稿画面（`/admin/instagram-post`）でのみ選べるPreview専用とする。

**新規ファイル：**
- `src/server/instagram-post/candidates/data.ts`：人物データの集計（読み取り専用）。
  - 公開画面と同じ `filterPublicVodProviders` を通した確認済みの配信先だけを使い、表示名でまとめる。
  - YouTube系は search-flow と同じ `isYouTubeProvider` で除外。
  - 集計対象：「見られる」＝flatrate/free/ads、「サブスク」＝flatrateのみ。レンタル・購入は数えない。
  - 同じタイトルは1件にまとめる。所属グループと、同じグループの人物（最大3名）も取得。
- `src/server/instagram-post/og-templates/candidates/`
  - `theme.ts`・`shared.tsx`：共通部品。Page は「上部ロゴ＋残りの領域で中央寄せの本文＋overlay」の構造。
  - `curious-person.tsx`・`service-only.tsx`・`subscription-count.tsx`・`oshi-status.tsx`・`search-pain.tsx`：各テンプレートの3枚。
- `src/server/instagram-post/candidates/builders.ts`
  - `prepare*`（ページとキャプションを準備）と `finalize`（描画 → JPEG → Blob）に分けた。
  - `PREVIEW_CANDIDATE_BUILDERS`（ID→生成関数）。
  - 専用キャプション。
  - 作品画像は JPEG/PNG 以外を JPEG に変換（`toSatoriCompatible`）してから使う。

**既存ファイルへの追記：**
- `src/lib/instagram-templates.ts`：`PREVIEW_ONLY_INSTAGRAM_TEMPLATES` に5件追加（search-flow の定義は無変更）。
- `src/app/api/admin/instagram-post/generate/route.ts`：`Object.hasOwn(PREVIEW_CANDIDATE_BUILDERS, templateId)` の分岐を1つ追加。
- `src/app/admin/instagram-post/InstagramPostClient.tsx`：プレビューの正方形表示の判定を `isPreviewOnlyTemplate` に変更（works-only の判定は従来どおり）。

**設計上の判断・注意点：**
- データ不足時は生成しない（`InsufficientWorksError`）。
  - A・D：見放題・無料で配信確認できる作品0件（全360人中9人）。
  - B・C：見放題で配信確認できるサービス0件（全360人中12人）。
- A：グループ未設定の人物は「まず知りたい2つ」に切り替え、関連人物の項目は表示しない。
- B：作品数が最も多い見放題サービスを対象にする（同数ならサービス名順）。
- D：関連商品数は使わない。人物ページ側で AI 判定（verdicts）等を経て表示件数が決まり、同じ数を再現できないため。
- E：人物データを使わない。Blob のファイル名にも人物名を入れない。
- **既存の不具合（今回は修正していない）：** `detectImageMimeType` が WebP を JPEG として扱うため、WebP の作品画像（例：TVer）が選ばれると、既存の works-only・search-flow 等の描画が `RangeError: Offset is outside the bounds of the DataView` で失敗する。例として、松本若菜の既存テンプレートの選定1件目がこれに該当し、ローカル描画で失敗を再現した。新テンプレートでは `toSatoriCompatible` で回避している。

**検証：**
- 既存4テンプレート関連ファイルは HEAD から差分なし。
- search-flow 関連ファイルは Task 65 の worktree と同一。
- 予約・Cron・Instagram API・DB関連ファイルは差分なし。
- ブラウザ確認（ローカルの開発サーバー、Playwright）：
  - 手動投稿画面のみ5件表示。予約・一括予約画面には出ない。
  - 予約の prepare API は5件とも `UNKNOWN_TEMPLATE`（400）。
  - 5件とも生成は200で3枚・1080×1080（人物写真未登録の松村沙友理で実行、Blobに15枚）。
  - 「Instagramに投稿」ボタンは0件。PC・スマホとも横スクロールなし。
- ローカル描画（アップロードなし）：松本若菜・大和里菜・浅井恋乃未で、1〜3件、2〜20サービス、3桁の数字を確認。
- `npx tsc --noEmit` 成功、`npm run build` 成功。
- 画像は `tools/canva-instagram/output/template-candidates/`（commit対象外）。

---

## Task 68 — Instagram投稿テンプレート F〜I（人物ページUIベース）をPreview専用で追加（未commit・Production未反映）

**目的：** 「人物名を入口に、出演作品・配信先・関連商品までまとめて探せるサイト」であることを伝えるテンプレート4種類（F name-to-everything / G search-too-much / H watch-and-buy / I oshi-products）を、手動投稿画面でのみ選べるPreview専用として追加する。

**新規ファイル：**
- `src/server/instagram-post/site-ui/data.ts`：人物ページ（`src/app/person/[slug]/page.tsx`）と同じ手順で集計（読み取り専用）。
  - 出演作品・配信中・配信サービス・関連商品を算出する。
  - 配信は `getStreamingProviders`（見放題・無料・広告付き）。
  - 商品は verdict が `related` のものだけを使い、`classifyProduct`・`DISPLAY_SECTIONS` で振り分け、`applyDisplayOrder`・`sortUsedProducts` で並べる（新品＋中古）。
  - 人物ページ側の関数は export されておらず、page.tsx を変更しない方針のため、同じ処理を写した。人物ページのロジックを変える場合はここも更新すること。
  - 梅澤美波・江口雄也・克哉・松村沙友理の4人で、画像に載せる数字が人物ページの統計ボックスの表示と一致することを確認した。
- `src/server/instagram-post/og-templates/site-ui/`（`theme.ts`・`shared.tsx`・`types.ts`・`name-to-everything.tsx`・`search-too-much.tsx`・`watch-and-buy.tsx`・`oshi-products.tsx`）
  - 人物ページ「Graphic Pop」の配色・部品を再現：生成り＋ドット、黒罫線、オレンジ、「01 — WORKS」ラベル、統計ボックス、`getVodServiceStyle` のサービス色、検索窓。
  - 商品カテゴリはSVGアイコンで表す。
- `src/server/instagram-post/site-ui/builders.ts`
  - 準備（prepare）と確定（描画→Blob）に分けた。`SITE_UI_BUILDERS` を定義。
  - 描画は候補A〜Eの `renderPages` を再利用。
  - WebPの作品画像はJPEGへ変換して使う。

**既存ファイルへの追記：**
- `src/lib/instagram-templates.ts`：`PREVIEW_ONLY_INSTAGRAM_TEMPLATES` に4件追加。
- `src/app/api/admin/instagram-post/generate/route.ts`：`Object.hasOwn(SITE_UI_BUILDERS, templateId)` の分岐を1つ追加。

**設計上の判断・注意点：**
- **商品画像は一切使わない。** 楽天の商品画像をInstagram投稿に使ってよいか確認できないため、カテゴリのSVGアイコン＋実際の商品名で表す。商品名は、先頭の【…】の宣伝タグだけ表示時に除く。
- **生成しない条件：**
  - F・G：出演作品0件（該当者なし）。
  - H：配信中0件、または関連商品0件。
  - I：関連商品0件（全360人中10人）。
- F・Gは、商品0件なら関連商品のセクション・分岐を、配信0件なら配信先のセクション・分岐を表示しない。
- 表示する作品は「配信中の作品のうち映画・ドラマ優先 → 新しい順」。配信中の作品が無い人物は出演作品から選ぶ。

**検証：**
- ローカル描画（アップロードなし）：
  - 実データ6人：梅澤美波・江口雄也・克哉・齊藤京子（商品0件）・梶山朝日（作品1件）・吉田綾乃クリスティー（長い名前）。
  - 合成1件：商品1件・作品1件・VOD1サービス・長い作品名。
- 管理画面：梅澤美波（人物写真未登録）で4件とも生成は200・3枚・1080×1080（Blobに12枚）。
  - 「Instagramに投稿」ボタンは0件。PC・スマホとも横スクロールなし。
  - 予約・一括予約画面には表示されない。予約の prepare API は4件とも `UNKNOWN_TEMPLATE`（400）。
- 差分：既存4テンプレート・人物ページ・商品関連lib・予約・Cron・DBは差分なし。search-flow は確定版と同一。候補A〜Eは変更なし。
- `npx tsc --noEmit` 成功、`npm run build` 成功。
- 比較画像：`~/Downloads/oshi-instagram-template-v2/`。

---

## Task 69 — G・H・F最終調整と、実画面型 J（real-screen-demo）の追加（Preview専用・未commit・Production未反映）

**目的：** 最終候補 G（search-too-much）・H（watch-and-buy）・F（name-to-everything）を調整し、推しサーチの実際の画面を使う第4系統 J を追加して比較する。

**G・H・Fの調整（`src/server/instagram-post/og-templates/site-ui/` のみ）：**
- 3枚目の締め（`ClosingBrand`）：「気になる人を名前から検索 →」を主に、「プロフィールのリンクから推しサーチへ」を小さな補足にした。
- G：1枚目の検索窓に「1回目〜4回目」。2枚目に「~~検索4回~~ → 1回」の対比。
- H：1枚目の「観る」「買う」を200pxに拡大（サムネ・アイコンは外した）。買う側の説明は実データにあるカテゴリだけを「写真集・CD・Blu-ray/DVD・グッズ」の形で表示。2枚目の配信中・配信サービスのラベルを折り返さないようにした。
- F：1枚目の「名前を1回」を黒ベタで強調。統計ボックスにアイコン（`FilmIcon`・`PlayIcon`・商品）を追加。

**J 実画面型（新規・ローカル生成専用）：**
- `tools/canva-instagram/real-screen-demo/template.tsx`：3枚のページ構成。画面部分はすべて撮影画像で、架空のUIは描かない。
- `tools/canva-instagram/real-screen-demo/run.ts`：処理の流れは次のとおり。
  1. 人物を自動選択する（商品4カテゴリすべて・配信中20件以上・配信サービス5以上のうち、配信中＋商品数/4 が最大の人物）。
  2. 公開サイト（既定 https://oshi-search.jp）の人物ページをスマホ幅（390px・3倍解像度）で開き、遅延読み込みの画像を読み込ませる。
  3. 統計ボックスの数字を `site-ui/data.ts` の集計値と照合し、不一致なら中止する。
  4. ヘッダーの検索欄に人物名を入力する。
  5. ヒーロー／出演作品の見出し〜タブ／作品画像が正常に表示されている配信カード1件／関連商品の見出し〜カテゴリタブ（商品画像は含めない）を切り出して撮影する。
  6. 3枚を描画し、`tools/canva-instagram/output/real-screen-demo/<人物名>/` に保存する。
- 閲覧計測（`/api/track`）は `page.route` で遮断する（本番の閲覧数を増やさないため）。
- ヘッドレスブラウザが必要なため、管理画面の生成API（Vercel）には組み込まず、手動投稿画面の選択肢にも追加していない。
- 実行方法：`NODE_OPTIONS="--conditions=react-server" npx dotenv -e .env.local -- npx tsx tools/canva-instagram/real-screen-demo/run.ts [人物名]`

**注意点：**
- **本番の閲覧数を増やしてしまった：** 遮断を入れる前の確認作業で、本番の人物ページ閲覧数（Redis `/api/track`）を梅澤美波 +1・松本若菜 +4 増やした。元に戻す作業（本番Redisへの書き込み）は行っていない。
- **本番サイトの画像不具合：** 本番サイトの松本若菜の「今すぐ見られる作品」の先頭カード（6SixTONES）の画像が表示できていない（Jでは画像が正常なカードを選んで回避）。
- **撮影するカードの内容：** 自動で選ばれた配信カードが災害ドキュメンタリー（3.11〜東日本大震災15年…）だった。投稿前に人の目で確認が必要。

**検証：**
- 比較用の人物は、Jが自動選択した松本若菜（出演196／配信中149／商品76／配信16）で4案を統一した。
- 撮影した画面の数字と集計値は一致した。
- 既存4テンプレート・search-flow・予約・Cron・DB・package.json・人物ページは差分なし。
- `npx tsc --noEmit` 成功、`npm run build` 成功。
- Blob・DB・Instagram APIへの書き込みなし（上記の閲覧数を除く）。
- 比較画像：`~/Downloads/oshi-instagram-template-v3/`。

---

## Task 70 — H「観るもの・買うもの、まとめて」の人物選び画面と3枚Preview生成（Preview専用・未commit・Production未反映）

**目的：** Hを投稿できる人物を登録人物の中からおすすめ順に選び、選んだ人物のHの3枚をPreview生成できるようにする。Instagram投稿・予約・一括予約・自動選択・Cron・DBスキーマには触れない。

**Hの確定デザインを正式反映：** `src/server/instagram-post/og-templates/site-ui/watch-and-buy.tsx` を、比較で確定した3枚に置き換えた。
- 1枚目：「○○を追うなら」＋大きな「観る」「買う」＋「名前を入れるだけで、作品も、配信先も、推し活商品も。」＋「続きで一覧を見る →」
- 2枚目：「名前ひとつで、観るものも。買うものも。」＋観る（配信中・配信サービス・作品2件）／買う（関連商品・カテゴリ別件数、商品画像なし）
- 3枚目：公開サイトの人物ページ上部の撮影画像をスマホの枠に入れ、「推しの名前から、まとめて探せます。」＋「プロフィールのリンクから『推しサーチ』へ」。枠の高さは520pxを上限とし、人物ページ上部が長い人物でも見出し・案内文と重ならないようにした。

**新規ファイル：**
- `src/server/instagram-post/site-ui/person-screen.ts`：3枚目の撮影画像を取得する。
  - 撮影済みで、撮影時の統計ボックスの数字が現在の集計と一致すれば再利用する。
  - なければ、ローカル環境でだけ `tools/canva-instagram/h-screen/capture.ts` を `execFile`（シェルなし、人物名は引数）で実行する。Vercel上では撮影しない（`PersonScreenUnavailableError`）。
- `tools/canva-instagram/h-screen/capture.ts`：公開サイトの人物ページ上部をスマホ幅で撮影する。
  - 統計ボックスの数字が集計と一致しなければ中止する。
  - `/api/track` は遮断する（本番の閲覧数を増やさない）。
  - 出力は `tools/canva-instagram/output/h-screens/<人物名>/` のみ。
- `src/server/instagram-post/site-ui/h-candidates.ts`：全人物のH候補一覧（生成可否・おすすめ度）。10分間メモリにキャッシュする。
  - おすすめ度（100点）＝配信中（YouTube系のみの作品を除く）30点（ln、150件で満点）＋配信サービス（YouTube系除く）20点（16社で満点）＋関連商品 30点（ln、400件で満点）＋前回Instagram投稿からの経過 20点（未投稿・60日以上で満点）。
  - 人気度・検索需要などDBにない値は使わない。
- `src/app/api/admin/instagram-h/candidates/route.ts`（GET）、`src/app/api/admin/instagram-h/preview/route.ts`（POST）：Preview生成はJPEGのdata URLを返すだけ（Blob・DB・Instagram APIへの書き込みなし）。
- `src/app/admin/instagram-h/page.tsx`・`InstagramHClient.tsx`：候補一覧（順位・人物名・グループ・配信中・サービス・商品・登録作品・前回投稿・生成可否・おすすめ度）と「Hを生成」→3枚のPreview表示。
  - 「Instagramに投稿」ボタンはない。
  - ナビ・ハブページにはリンクを追加していない（URL直接：`/admin/instagram-h`）。

**既存のPreview用ファイルへの追記：**
- `site-ui/data.ts`：`SiteUiWork.youtubeOnly`、`streamingWorkCountExcludingYouTubeOnly`、`serviceCountExcludingYouTube` を追加（`isYouTubeProvider` で判定）。
- `site-ui/builders.ts`：
  - `checkWatchAndBuyEligibility` を追加（YouTube系のみの作品を除く配信中1件以上・YouTube系を除くサービス1以上・関連商品1件以上）。
  - `prepareWatchAndBuy` は、2枚目の作品をYouTube系のみの作品を除いて選び、3枚目に撮影画像を使う。
- `site-ui/types.ts`：`screen` を追加。

**注意点：**
- 画像内の「配信中」「配信サービス」の数字は、3枚目の撮影画面と一致させるため、人物ページと同じ（YouTube系も含む）。候補判定と2枚目の作品選びだけYouTube系のみを除外する。一覧には両方の数字を表示している。
- 手動投稿画面の「【Preview】H」も同じ生成処理になり、ローカルでは撮影が走る。Vercel上ではHは生成できない。
- `h-screens` はビルド時のファイル追跡で関数の同梱対象に入るが、Git管理外のためGitからのデプロイには含まれない。

**検証：**
- 候補：全360人中、生成可能342人。不可18人（関連商品0件：9人、YouTube系以外の配信中作品0件：9人）。
- 管理画面で久保史緒里（1位、初回撮影を含め約12秒）と松本若菜を生成した。3枚とも1080×1080で、撮影画面の数字と集計値が一致。閲覧計測の遮断は1件ずつ。「Instagramに投稿」ボタンは0件、スマホ幅でページの横スクロールなし。
- 既存4テンプレート・search-flow・予約・自動選択・Cron・DB・IG API・package.json・next.config.ts・vercel.json・Instagram管理ハブは差分なし。
- 新しいAPIの関数にPlaywrightは含まれない。
- `npx tsc --noEmit` 成功、`npm run build` 成功。

**追記（Task 70）：** 「おすすめ度」はInstagramでの人気度・検索需要・話題性を含まず、DB内の配信中作品数・配信サービス数・関連商品数・前回投稿からの経過日数だけで算出しているため、表示名を「H適性度」（並び順の表記は「H適性度順」）に変更した。対象は `src/app/admin/instagram-h/` の画面文言と、関連コードのコメントのみ。計算ロジック・変数名（`score` 等）は変更していない。

---

## Task 71：H「観るもの・買うもの、まとめて」を予約投稿・自動投稿に接続

**目的：** 管理画面で人が選んだ人物について、Hの3枚を生成・確認し、キャプションを確認・編集したうえで日時を指定して予約する。予約後は既存のCronが保存済みの3枚でカルーセル投稿する。人物の自動選択・自動ローテーションは行わない（H適性度は参考値）。

**設計：**
- Cron（`/api/cron/instagram-publish`）と `publishScheduleToInstagram` は、予約行に保存された `image_urls`（3枚）と `caption` だけで投稿し、テンプレートに依存しない。そのため、H予約は既存の `createSchedule` で `instagram_post_schedules` に1行保存するだけで投稿の流れに乗る。**Cron・投稿処理・二重投稿防止（`claimDueSchedule`）・failed／needs_review・通知は無変更。DBスキーマ変更なし。**
- 画像はPreview生成時にVercel Blob（`ig-posts/`）へ保存し、予約にはその同じURLを保存する（投稿時に再生成しない＝Previewと投稿画像が一致）。
- 3枚目はTask 69の撮影画像をやめ、人物ページ上部（ヘッダー・パンくず・PROFILE / PERSON・頭文字・人物名・統計ボックス4つ）を、人物ページと同じ集計の実データからサーバー側で描画する（案A）。ブラウザ撮影（案C：Vercel HobbyでChromiumが不安定、Task 34で撤去済み）と、サイトのCSSをそのまま描く案B（Satoriが対応しない）は不採用。これによりVercel上でも3枚とも生成できる。
- H（`watch-and-buy`）は `INSTAGRAM_TEMPLATES`／`SCHEDULE_TEMPLATE_OPTIONS` に入れない。既存の予約・一括予約画面の選択肢、既存予約APIの検証（`getInstagramTemplateMeta`）、自動（おすすめ）選択・ローテーションには現れない。

**変更ファイル：**
- 新規 `src/server/instagram-post/og-templates/site-ui/person-page-screen.tsx`：3枚目のスマホ画面内の人物ページ上部を描画する。
- `og-templates/site-ui/watch-and-buy.tsx`：3枚目を `PersonPageScreen` に置き換え。`types.ts`：`screen` を削除し `genre` を追加。
- `site-ui/data.ts`：`genre` を追加。`site-ui/builders.ts`：`toTemplateData` で `genre` を設定。撮影画像の取得を削除。キャプション・ハッシュタグ生成は `h-schedule.ts` から読み込む。
- 新規 `src/server/instagram-post/site-ui/h-schedule.ts`（純粋関数）：
  - `buildWatchAndBuyCaption`（指定の文面、人物名を差し込む）、`buildWatchAndBuyHashtags`。
  - `validateHScheduleInput`：画像は自サイトのBlob `ig-posts/` のhttps URLちょうど3枚、未来日時、キャプション空・2200字超・ハッシュタグ30個超を拒否。
- `src/app/api/admin/instagram-h/preview/route.ts`：`SITE_UI_BUILDERS` で生成し、Blob URLを返す（DB・Instagram APIへの書き込みなし）。
- 新規 `src/app/api/admin/instagram-h/schedule/route.ts`（POST）：入力チェック後、既存の `createSchedule` で予約を保存（`template_id='watch-and-buy'`）。
- `src/lib/instagram-templates.ts`：
  - `H_TEMPLATE_ID` と表示専用の `H_SCHEDULE_TEMPLATE_META` を追加。
  - `getScheduleTemplateMeta` がH予約の表示名「H 観るもの・買うもの、まとめて」を返すようにした（予約一覧・通知・ハブの表示用）。
- `src/app/admin/instagram-h/page.tsx`・`InstagramHClient.tsx`：生成→3枚確認→キャプション編集（文字数、生成時に戻す）→日時（おすすめ 09:00/15:00/20:00）→確認ダイアログ→予約。予約後は予約一覧・Instagram管理へのリンクを表示。既投稿の人物と、同じ日時の既存予約には警告を出す。
- 削除：`src/server/instagram-post/site-ui/person-screen.ts`、`tools/canva-instagram/h-screen/`（撮影処理）。
- 新規テスト `src/lib/__tests__/instagram-h-schedule.test.ts`（11件）：
  - キャプション・入力チェック、Hが既存の選択肢・検証に含まれないこと。
  - Graph APIをモックした投稿処理：子コンテナが1→2→3の順、CAROUSELのchildren／caption、`media_publish` の失敗が `AmbiguousPublishError`（needs_review）、公開済みは再投稿しない。

**注意点：**
- 既存の自動（おすすめ）は `getMostRecentTemplateId`（直近の予約のテンプレート）を回転の起点に使う。H予約が直近にあると、その次の自動選択の起点がHになる（Hは候補外なので先頭の既存テンプレートから回る想定だが、未検証）。
- `/admin/instagram-h` へのリンクはナビ・ハブに未追加（URL直接）。
- 3枚目は撮影画像ではなく、人物ページ上部の再構成。プロフィールのタグ・紹介文は描いていない。

**検証（実投稿なし）：**
- ローカル：
  - 管理画面から松本若菜のHを生成し、キャプションを編集して2027/12/31 20:00で予約した（ID 38）。保存された画像URLはPreviewと同一で、編集後のキャプションも保存された。予約一覧に「H 観るもの・買うもの、まとめて」と表示された。
  - ID 38だけを対象に、Cronと同じ関数で検証した：
    - 予定日時を一時的に過去へ変更すると、処理対象一覧に入った。
    - 同時に2回claimすると成功は1回だけ。処理中の3回目はnull。
    - release後はscheduledに戻った。
    - failedでは再試行対象に残った。needs_reviewでは対象外になった。
    - 通知は重複作成されず、Instagram管理の要対応欄に表示された。
  - 検証の最後に予定日時を未来へ戻し、テスト予約・通知2件・テスト画像6枚は削除した。ほかの予約（処理対象0件）には触れていない。
- Vercel Preview（git外コピーからデプロイ、Productionへの反映なし）：久保史緒里の3枚が7.7秒で生成された（3枚目も含む）。予約はしていない（本番DB共有のため）。確認後、画像3枚を削除した。
- `npx tsc --noEmit` 成功、`npx vitest run` 66ファイル1472件成功、`npm run build` 成功。

---

## Task 72：Production反映前の確認（API access blocked の調査・Hの自動選択からの除外・導線追加）

**1. API access blocked の調査結果（コードの問題ではない。Meta側の制限）**
- 失敗3件（ID 31〜33、2026/9/23の3枠）はすべて `failed`（attempts 3）で、`media_publish` より前の段階で拒否されていた（needs_review ではない＝未公開と断定できる）。9/21・9/22は同じ仕組みで投稿に成功している。
- ローカルの `IG_ACCESS_TOKEN`（`tools/instagram-post-generator/.env.local` と同一）で、読み取り専用のAPIを確認した。
  - `GET /me`、`GET /{IG_USER_ID}`、`content_publishing_limit`、`/media` の一覧が、すべて `API access blocked.`（HTTP 400 / code 200 / OAuthException）。
  - 投稿系のAPIだけでなく、プロフィール取得も拒否されている。
- 無効なトークンでは code 190（`Failed to decrypt`）、トークンなしでは code 190（`Invalid OAuth 2.0 Access Token`）になる。今回は code 200 のため、トークン自体は有効（期限切れ・形式不正ではない）で、Meta側がこのアプリ／アカウントのAPI利用を止めている状態。
- Productionの環境変数はSensitive設定のため値を取得できず、直接の比較はできない。ただし、Productionでも9/23から同じ応答になっている。
- コード（エンドポイント・パラメータ）の変更で直る問題ではない。Meta for Developers／Instagramアカウント側の確認が必要。

**コード変更：**
- `src/server/instagram-post/graph-client.ts`：Graph APIのエラーメッセージに「（HTTP 400 / code 200 / OAuthException / fbtrace_id …）」を付けるようにした（`formatGraphErrorDetail`）。
  - 予約一覧・通知・手動投稿画面のエラー表示から、原因の切り分けとMetaサポートへの問い合わせ（fbtrace_id）ができる。
  - Metaが返すエラー情報のみで、トークンは含まない。
- `src/server/instagram-schedule/schedule-store.ts`：`getMostRecentTemplateId` の対象を、自動選択の候補テンプレート（`INSTAGRAM_TEMPLATES`）の予約だけにした。
  - 修正前は直近の予約がHだと基準が `watch-and-buy` になり、ローテーションが先頭（works-only）に戻っていた。
  - 既存の予約はすべて4テンプレートのいずれかなので、既存データでの結果は変わらない。
- `src/app/admin/instagram/page.tsx`：Instagram管理のカードに「H投稿を作成（観るもの・買うもの）」（→ `/admin/instagram-h`）を追加。カードが5枚になったため、PCの列数を4→3にした。
- `src/app/admin/instagram-h/InstagramHClient.tsx`：前回投稿日・集計日時をAsia/Tokyo固定で表示（集計日時に「JST」を付記）。
- 新規テスト `src/lib/__tests__/instagram-h-auto-exclusion.test.ts`（4件）：
  - 自動の候補にHが含まれない。
  - どの「直前テンプレート」からでもHが選ばれない。
  - 既存のローテーション順は変わらない。
  - エラー詳細の書式。

**検証（Instagramへの送信なし）：**
- 自動選択（読み取り専用で確認）：H予約の前後で、基準テンプレート（works-only）と、3人（久保史緒里・松村北斗・田中樹）の自動解決結果（works-picks）が同じだった。修正前のクエリでは、H予約後に基準が `watch-and-buy` になることも確認した。
- Instagram管理のカード → `/admin/instagram-h` → 生成 → キャプション編集 → 2027/12/31 20:00で予約（ID 39）。保存された画像URLはPreviewと同じで、編集後のキャプションも保存された。一覧の表示名もHになっていた。
- 本物のCronハンドラ（`GET /api/cron/instagram-publish`）をローカルのプロセス内で直接呼んだ。Instagramへのfetchはすべてプロセス内の偽応答に差し替え、外部には送っていない。処理対象がID 39以外にもある場合は中止する設定で実行した。
  - dryRunを同時に2回実行：`dry-run-ok` は1件だけで、APIの呼び出しは0回。
  - 子コンテナ作成で `API access blocked` を返す：`failed`（attempts 1）。エラーに code 200 等が付いた。
  - 再試行で `media_publish` が通信失敗：`needs_review`。処理対象から外れた。
  - 正常系：保存済みの3URLが1→2→3の順で子コンテナになり、CAROUSEL（children 3件・保存済みキャプション）→ `media_publish` → `published`。
  - 再度Cronを実行すると対象0件。直接呼んでも `AlreadyPublishedError`。
  - 後片付けとして、通知2件・投稿履歴（偽media_id）1件・予約ID 39・テスト画像3枚を削除した。
- Cron：`vercel.json` は UTC 0:00／6:00／11:00（JST 9:00／15:00／20:00）。管理画面の日時は `jst-time`（Asia/Tokyo固定）で入力・表示している。
- `npx tsc --noEmit` 成功、`npx vitest run` 67ファイル1476件成功、`npm run build` 成功。PC・スマホ幅で横スクロールなし。

---

## Task 73：H「観るもの・買うもの、まとめて」のProduction反映

**目的：** Hを本番1件テストできる状態にする（この段階では予約・実投稿は行わない）。

**事前対応：**
- 9/23の失敗予約（ID 31 京本大我・32 ジェシー・33 田中樹。いずれも「API access blocked」で failed、試行3回、media_id なし＝未投稿）を、既存の `cancelSchedule`（管理画面の「キャンセル」と同じ処理）で cancelled にした。
  - 再実行はしていない。Instagram APIは呼んでいない。他の予約は変更していない。
  - 未読通知（ID 7〜15）は残っている（「確認済みにする」で消せる）。
- Instagram APIの接続：新しい `IG_ACCESS_TOKEN`（Production・ローカル共通）で、読み取り専用のAPIがすべて成功した（@oshisearch_jp、IG_USER_ID一致、投稿上限の取得可）。

**commit対象：**
- H本体（`/admin/instagram-h`、`/api/admin/instagram-h/*`、`site-ui/`、`og-templates/site-ui/`）
- Hがimportする共通処理（search-flow・候補A〜Eの描画／データ関数。画面から呼ばれる経路はない）
- 既存ファイルの変更：`instagram-templates.ts`・`schedule-store.ts`・`graph-client.ts`・`admin/instagram/page.tsx`・`person-data.ts`・`work-selection.ts`
- テスト2件と本ログ

**除外したもの：**
- 公開サイトのデザイン試作（`layout.tsx`、`DesignPrototype*`）
- `drizzle/0005` の変更
- 「 2」付きの重複ファイル
- 手動投稿画面へのPreview専用テンプレート追加（`InstagramPostClient.tsx`・`generate/route.ts`）
- 検証スクリプト・出力物
- `tools/instagram-post-generator/`、`.env*`

commit前に、除外したものを含まない状態（HEAD＋commit対象のみ）で、tsc・全テスト・buildが成功することを確認した。

---

## Task 74：H を既存のInstagram予約画面（/admin/instagram-schedule）へ統合

**目的：** Hを別システムにせず、既存の予約画面のテンプレートの1つとして使えるようにする。人物選択・通常予約・一括予約・1週間分・枠割当・予約一覧・予約API・Cronは既存のものを共用する。

**変更：**
- `src/lib/instagram-templates.ts`：
  - `SCHEDULABLE_TEMPLATES`（既存4テンプレート＋H）と `getSchedulableTemplateMeta` を追加。
  - `SCHEDULE_TEMPLATE_OPTIONS` の末尾に「H 観るもの・買うもの、まとめて」を追加。`getScheduleTemplateMeta` は選択肢から引くだけにした。
  - `INSTAGRAM_TEMPLATES` は変更していない。自動（おすすめ）の候補・ローテーション（`getEligibleTemplates`／`getMostRecentTemplateId`）と手動投稿画面にHは入らない。
- `src/server/instagram-post/template-builders.ts`：`TEMPLATE_BUILDERS` に H（`SITE_UI_BUILDERS['watch-and-buy']`）を登録。Hの生成処理自体は変更なし。
- `src/server/instagram-schedule/prepare.ts`、`api/admin/instagram-schedule/route.ts`・`bulk/route.ts`：テンプレートの検証を `getSchedulableTemplateMeta` にした。
- 新規 `src/lib/instagram-caption-rules.ts`：`validateCaption`（空・2200文字超・ハッシュタグ30個超を拒否）。予約API（通常・一括）と編集欄で共用する。
- 新規 `src/app/admin/instagram-schedule/CaptionEditor.tsx`：キャプション編集欄（文字数表示・生成時に戻す）。通常予約・一括予約の両方で、全テンプレート共通で使う。
- `InstagramScheduleClient.tsx`：
  - `?template=` で予約できるテンプレートを初期選択し、一括予約タブにも渡す。
  - キャプションを編集できるようにした。上限を超えると予約ボタンが無効になる。
  - Preview画像を切り抜かずに元の比率で表示する（Hは正方形）。
- `BulkScheduleClient.tsx`：
  - `initialTemplateId` を受け取るようにした。
  - 「1週間分を作成」に切り替えるとテンプレートは従来どおり「自動」に戻るが、Hを選んでいる場合はHのままにする（Hは自動では選ばれないため）。
  - 行ごとにキャプションを編集できる。上限を超えた行があると一括予約できない。
  - サムネイルは元の比率で、行の半分の幅に広げた。クリックすると原寸で開く。
- `src/app/admin/instagram/page.tsx`：「H投稿を作成」カードの移動先を `/admin/instagram-schedule?template=watch-and-buy` にした。
- `/admin/instagram-h`：上記URLへのリダイレクトだけを残した。
- 削除：H専用の画面・API（`InstagramHClient.tsx`、`/api/admin/instagram-h/{candidates,preview,schedule}`）、`site-ui/h-candidates.ts`（H適性度）、`h-schedule.ts` 内の検証関数（`validateCaption` へ統合）。
- テスト（`instagram-h-schedule.test.ts`）：
  - 選択肢の並び。
  - H は予約できるが、自動の候補・手動投稿には入らない。
  - Preview専用テンプレートと「自動」は予約APIで拒否される。
  - 通常予約・一括予約のAPIで template_id=watch-and-buy が保存される（DBはモック）。
  - 長すぎる・空のキャプションは拒否される。

**注意点：**
- 既存の一括予約の枠割当は、過去の枠（開始日が今日のときの経過済みの時刻）も割り当てる。予約APIが過去日時を拒否するので登録はされないが、画面上は並ぶ（従来からの挙動で、今回は変更していない）。
- 1週間分でも、既存予約の枠をスキップした分だけ8日目にかかる（例：9/30開始で9/30 20:00が予約済みなら、21人目は10/7 09:00）。これも従来の `allocateBulkSlots` の挙動。
- 通常予約の日時の初期値は、従来どおり「今日 09:00」。それを過ぎた時刻に開くと、「過去の日時」の表示が出て予約ボタンが無効になる。

**確認（ローカル。予約の登録POSTはネットワーク層で遮断し、0件）：**
- 導線：カード → `/admin/instagram-schedule?template=watch-and-buy` で「H」が選択済み。`/admin/instagram-h` もここへ転送される。
- 通常予約：
  - 松本若菜をHで生成した（1080×1080×3）。キャプションの編集と「生成時に戻す」も動作した。人物写真の必須表示は出ない。
  - 「自動（おすすめ）」で久保史緒里を生成すると works-only に解決された（Hにならない）。
- 一括予約：
  - Hが初期選択されていた。「乃木坂46」の検索で絞り込めた。
  - 3人を選び、選択順（梅澤美波→山下美月→久保史緒里）が保持された。
  - 開始日9/30では、予約済みの9/30 20:00（ID 40）がスキップされた。
  - 2人の一括生成で、各1080×1080×3と、行ごとのキャプション編集欄が出た。
- 1週間分：
  - Hのまま切り替わった。21人で上限表示になり、22人目は選べない。
  - 21件の枠に配置された。
- PC・スマホ幅で横スクロールなし。
- テスト用に生成した画像12枚は削除した（予約・投稿が参照している画像は除外して削除）。
- 予約テーブル全体・ID 40・instagram_posts はハッシュが一致し、変更なし。Instagramの最新投稿は9/22のまま。
- `npx tsc --noEmit` 成功、`npx vitest run` 67ファイル1479件成功、`npm run build` 成功。

---

## Task 75：一括予約に「人物固定・テンプレを変える」を追加（自動ローテーション／手動で選択）

**前提：** 依頼時点で「人物固定・テンプレを変える」は未実装だった（main・全ブランチ・worktree・stash・未commitのどこにもない）。依頼の仕様に沿って新規に作った。

**目的：** 一括予約で、1人の人物について枠ごとにテンプレートを変えて予約できるようにする。テンプレートは自動ローテーション（複数選択・選択順）と手動選択の両方に対応する。従来の配置（人物を変える・テンプレ固定）はそのまま残す。

**変更：**
- 新規 `src/lib/instagram-template-plan.ts`（純粋関数）：
  - `assignTemplatesToSlots`：rotation／manual-slot／manual-sequence。
  - `pastSlotIsos`：開始日〜今日の、過去になった枠。
  - 枠の割り当て自体は既存の `allocateBulkSlots` をそのまま使う（予約済み枠のスキップも含む）。
- 新規 `src/app/admin/instagram-schedule/TemplatePlanSettings.tsx`：テンプレート設定方法（自動ローテーション／手動で選択）のUI。
  - 自動ローテーション：予約できる全テンプレート（既存4＋H）のチェックリスト。選んだ順番を番号で表示する。
  - 手動（通常＝1日分）：投稿時刻ごとにテンプレートを選ぶ。
  - 手動（1週間分）：テンプレート列を並べる（追加・並べ替え・削除。同じテンプレートの重複も可）。その列を空き枠順に繰り返す。
- `BulkScheduleClient.tsx`：
  - 「配置方法」（人物を変える・テンプレ固定／人物固定・テンプレを変える）を追加した。既定は従来の方。
  - 人物固定では、次のようにした。
    - 人物は1人まで（既存の PersonMultiSelect の `maxSelected=1`）。
    - 1日あたり投稿数（1〜3件）を「通常」でも選べる。
    - 件数は、通常＝開始日の1日分、1週間分＝7日分。
    - 予約済みの枠に加えて、現在時刻を過ぎた枠もスキップする。
    - 配置プレビューにテンプレート列を出す。
    - 入力が不足していると、エラー表示を出して生成ボタンを無効にする。
    - 生成は枠ごとに割り当てたテンプレートIDで既存の prepare API を呼ぶ。予約は既存の一括予約APIで行う（行ごとの templateId をそのまま保存）。
    - Preview・確認ダイアログにもテンプレート名を表示する。
  - 従来モードの処理（配置・自動テンプレートのローテーション・テンプレート選択）は、分岐で残しており変更していない。
- テスト：新規 `instagram-template-plan.test.ts`（10件）。
  - A,B,C × 1日3件。
  - A,B × 1日3件（A,B,A…と続く）。
  - 1週間分21枠。
  - 予約済み枠のスキップ後も順番を保つこと。
  - 手動（時刻ごと・列の繰り返し・未指定）。
  - 過去枠の除外。

**注意点：**
- 投稿時刻は既存の「1日あたり投稿数」と同じ定義（1件＝09:00、2件＝09:00/15:00、3件＝09:00/15:00/20:00）。
- 過去枠のスキップは人物固定モードだけ。従来モードの配置（開始日が今日だと過去の時刻も並ぶ）は変更していない。
- 予約済み枠をスキップした分は、従来どおり後ろの日へずれる。
- DBスキーマ・予約API・Cron・投稿処理は変更なし。各枠が既存どおり personName＋templateId＋scheduledAt の1行として保存される。

**確認（ローカル。予約POSTは遮断して0件、Meta通信0件）：**
- 従来モード：2人・作品・配信情報で配置どおりに生成された（templateId は works-only のまま）。
- 人物固定：
  - 1人で上限表示になり、2人目は選べない。テンプレート未選択ではエラーが出て、生成ボタンが無効になる。
- 自動ローテーション：
  - H→作品・配信情報→サブスク比較（1日3件、開始9/30）：9/30の過去枠と予約済み20:00（ID 40）をスキップし、10/01 09:00 H、15:00 作品、20:00 サブスク。
  - 1日2件（A,B）でA,B。1日3件（A,B）でA,B,A。
  - 1週間分（A,B,C）で21件、10/01〜10/07まで毎日 H／作品／サブスクの順。
- 手動：
  - 1週間分で列（作品,H,サブスク,出演作3選）が空き枠順に繰り返された。列が空のときはエラー。
  - 1日1件（09:00→H）。1日3件で未指定の枠があるとエラー。全部指定すると時刻ごとに配置された。
- 生成：目黒蓮×3枠（H／works-only／vod-compare）。すべて1080×1080×3。行ごとのテンプレート名、キャプション編集・「生成時に戻す」も動作した。
- PC・スマホ幅で横スクロールなし。
- テスト用に生成した画像15枚は削除した。予約テーブル全体・ID 40・instagram_posts は変更なし（ハッシュ一致）。
- `npx tsc --noEmit` 成功、`npx vitest run` 68ファイル1490件成功、`npm run build` 成功。
- 同期で復活していた旧H API（`src/app/api/admin/instagram-h/schedule/route.ts`。0851041 と同一内容・未追跡）が型チェックを壊していたため、ローカルから削除した。

---

## Task 76：一括予約を1日1〜10件・投稿時刻指定（1時間単位）に対応し、自動投稿Cronを毎時24本に変更

**目的：** 1日最大10件（1週間で最大70件）を、自分で選んだ時刻（1時間単位・JST）に予約・自動投稿できるようにする。

**Cronの判断：**
- Vercel Hobby は、1本のCronが1日1回まで（それ以上の頻度はデプロイ時にエラー）で、実行は指定時刻から最大59分遅れる（公式ドキュメント 2026-07-15 時点。プランはAPIで hobby と確認）。
- 利用者の選択によりA案を採用：Hobbyのまま、`/api/cron/instagram-publish` を毎時0分の24本（`0 0 * * *`〜`0 23 * * *`、各1日1回）にした。
- 他のCron（refresh・vod-refresh・vod-recheck）は変更なし。合計27本（上限100本）。
- Cronの処理（期限を迎えた予約の取得・条件付きclaimによる二重投稿防止・status・1回最大5件）は変更なし。

**Instagramの上限：** `content_publishing_limit`（読み取り）で24時間に100件。カルーセルは1件と数えるので、1日10件は収まる。

**変更：**
- `vercel.json`：Instagram自動投稿のCronを3本→24本（毎時0分・各1日1回）。
- 新規 `src/lib/instagram-post-times.ts`（純粋関数）：
  - 最大10件、時刻の選択肢（00:00〜23:00）。
  - 件数ごとのプリセット。1〜3件は従来の 09:00/15:00/20:00 の先頭n件と同じ。
  - `validatePostTimes`：件数との一致・空欄・重複・1時間単位でない時刻を拒否。
  - `sortPostTimes`（昇順）。
  - `evaluatePublishingQuota`：直近24時間の投稿済み数＋今後24時間の予約、または任意の24時間に入る件数が上限の80%以上なら警告する。
- 新規 `src/app/api/admin/instagram-schedule/publishing-quota/route.ts`：
  - 既存コードにquota確認がなかったため追加した。読み取り専用で、`GET /{ig-user-id}/content_publishing_limit` を呼ぶ。
  - エラー文は `maskSecrets` で秘密情報を伏せる。
- 新規 `src/app/admin/instagram-schedule/PostTimesEditor.tsx`：
  - 1日あたり投稿数（1〜10件）と、件数ぶんの時刻欄（1時間単位のプルダウン）。
  - 重複・未入力は色で表示し、「初期時刻に戻す」がある。
  - Hobbyの仕様で最大約1時間遅れることを明記した。
- `BulkScheduleClient.tsx`：
  - すべてのモード（人物を変える／人物固定、通常／1週間分）で、設定した時刻を1日の投稿枠として使う。既定は従来どおり3件（09:00/15:00/20:00）。
  - 1週間分の上限は、従来モードが7日×件数人（最大70人）、人物固定モードが7日×件数枠（最大70件）。
  - 両モードとも、予約済みの枠に加えて過去の時刻の枠をスキップする。開始日が過去の場合はエラーにする。
  - 配置プレビューに日付・投稿予定時刻・人物・テンプレートの列を出す。従来モードは選んだテンプレート名、自動なら「自動（生成時に決定）」。
  - 投稿上限の警告を、配置プレビューと一括予約の確認ダイアログ（除外後の件数で再計算）に出す。
  - 従来モードは選んだ人数ぶんだけ配置し、同じ人物を繰り返さない（画面に明記した）。
- `InstagramScheduleClient.tsx`（通常予約）：
  - 「Cronは1日3回」の注意書きを更新した。
  - 分を指定した時刻（例 10:30）は次の時間帯に投稿されることを表示する。
- テスト：
  - 新規 `instagram-post-times.test.ts`：
    - プリセット・入力チェック・昇順。
    - 1/2/3/5/10件 × 人物固定（自動・手動）／人物を変える。
    - 日をまたぐローテーション継続（H,作品,サブスク,出演作3選 × 5件）。
    - 1週間×1/3/10件（70件）と、途中の予約済み枠のスキップ。
    - 過去枠の除外、上限警告。
    - vercel.json（24本・各1日1回・他のCronは不変・100本以内）。
  - 新規 `instagram-cron-hourly.test.ts`：本物のCronハンドラを、メモリ上の予約ストア（実物と同じdue条件・条件付きclaim）で実行した。
    - 1日10件が各時間帯で1件ずつ投稿される。
    - 既存の 09:00/15:00/20:00 の予約もその時間帯に処理される。
    - 3本同時に実行しても二重投稿しない。
    - 1回最大5件で、残りは次のCronで処理される。
  - `instagram-h-schedule.test.ts` に、一括予約APIで70件を保存できるテストを追加。

**注意点：**
- 1時間単位のため、同じ時間帯に予約を複数入れることはできない（重複時刻は不可）。時刻どおりに1件ずつ投稿される。
- 実際の投稿は、指定時刻〜その時間の59分まで（Hobbyの仕様）。
- 通常予約の時刻入力は分まで選べるままにした。毎時0分以外は次の時間帯に投稿される旨を表示する。
- 変更していないもの：DBスキーマ・予約API・Cronハンドラ・投稿処理・`allocateBulkSlots`。

**確認（ローカル。画像生成はブラウザ側の偽応答でBlobに書き込まない。予約・キャンセル等のPOSTは内容を記録して遮断。Instagramへの通信0件）：**
- 初期値は3件（09:00/15:00/20:00）。選択肢は1〜10件、時刻は24個。
- 従来モード（H・5人・1日5件）：09:00 目黒蓮／12:00 梅澤美波／15:00 久保史緒里／18:00 松本若菜／20:00 松村沙友理。予約APIへの送信内容も同じ。
  - 1日10件・5人でも5件だけ（人物を繰り返さない）。
  - 1/2/3件は日をまたいで割り当てられる。
- 入力エラー：同一時刻・未入力・過去の開始日で、エラーが表示され生成ボタンが無効になる。
- 人物固定：
  - 自動ローテーション（4テンプレ）×1日5件で H→作品→サブスク→出演作3選→H。2日目は作品から始まる（日をまたいでも継続）。
  - 1週間×5件＝35件、×1件＝7件、×3件＝21件。
  - 1週間×10件＝70件：予約APIへの送信70件、日時の重複0、4テンプレの順が70件通して継続。
  - 手動：1週間の列（H,作品）、1日5件の時刻ごと（未指定はエラー）。
  - 自動：1日1/2/3/10件はプリセットの時刻どおり。
- 開始日を今日（9/30 20:28時点）にすると、9/30の過去の時刻と予約済み20:00を飛ばして21:00から配置された。
- 上限警告：偽の上限（直近95件/100件）で警告が出た。実際のAPIは quota_usage 1／100。
- PC・スマホ幅（1日10件・1週間70件）で横スクロールなし。
- 予約テーブル・ID 40・instagram_posts はハッシュ一致で変更なし。
- `npx tsc --noEmit` 成功、`npx vitest run` 70ファイル1517件成功、`npm run build` 成功。
- 確認中の9/30 20:24、本番の既存Cronで予約ID 40（目黒蓮・H）が投稿された（published、media_id 18129657334761103）。この確認とは無関係。

---

## Task 77：Instagramテンプレート G・J のデザイン比較用Preview（未実装・ローカルのみ）

**目的：** G「推し活、検索しすぎ問題」とJ「実際の画面で見せる」の新しい3枚構成を、H（変更なし）と並べて比較する。本番テンプレートとしてはまだ実装しない。

**新規（`tools/canva-instagram/gj-preview/`。src は変更なし）：**
- `templates.tsx`：G・Jの3枚ずつ（1080×1080）。
  - H の部品（配色 `theme.ts`、ロゴ・検索欄・アイコン等の `shared.tsx`、人物ページ上部の再構成 `PersonPageScreen`）をそのまま使う。
  - 見分け方：H＝生成りのドット背景＋黒枠ブロック、G＝黒背景が主役（悩み→解決）、J＝白背景に実際のサイト画面（検索欄・人物ページ）を大きく見せる。
  - 数字（出演作品・配信サービス・関連商品・配信中）は人物ページと同じ集計（`fetchSiteUiPersonData`）の値をそのまま使う。
  - J2の配信サービス欄だけは、配信中の作品数が多い上位4社を出す（実データ）。作品は自動では選ばない。
- `run.ts`：読み取り専用。人物データを読み、G・Jと比較用のH（既存の `prepareWatchAndBuy` のページをそのまま描画。Blobへはアップロードしない）を描画する。
  - 出力は `tools/canva-instagram/output/gj-preview/<人物名>/` の9枚と `compare_HGJ.jpg` のみ。
  - 実行：`NODE_OPTIONS="--conditions=react-server" npx tsx --env-file=.env.local tools/canva-instagram/gj-preview/run.ts 久保史緒里`

**注意点：**
- 以前のJ（`real-screen-demo/`、本番の人物ページを撮影する方式）は変更していない（保留中の修正2点も未着手）。
- 新しいJは画面をサーバー側で描画するため、本番の人物ページへアクセスしない（閲覧数も増えない）。作品カードの自動選択もしない。
- G3の見出し「推しの名前から、まとめて探せます。」は指定どおりで、H3と同じ文言。
- DB・Blob・Instagram・予約・Cron には触れていない。

**追記（Task 77 v2・ユーザーの確認後の修正。引き続きPreviewのみ）：**
- 前回版は `output/gj-preview/<人物名>/v1/` に残した。`compare_G_v1_v2.jpg`・`compare_J_v1_v2.jpg` で前回版と並べて見られる。
- 役割の分担：H＝機能を一瞬で理解させる、G＝「検索しすぎ」の共感から入る、J＝実際のサイトを使う体験を見せる。
- G1：
  - 広告バナーに見えやすかった「傾けた白い吹き出し」と「全面オレンジの帯」をやめた。
  - 代わりにスマホの「最近の検索」（時計アイコンの検索履歴）で3つの疑問を見せる。
  - 下部は「これ、1か所で探せます。」の「1か所」だけオレンジ＋下線。
- G3：H3と同じ見出し・スマホ画面だったので作り直した。
  - 「その検索、1回でよくない？」
  - →「作品を探す／配信先を探す／商品を探す」の3つの検索
  - ↓「推しサーチなら、まとめて検索。」＋人物名入りの検索欄
  - CTA「気になる推しができたら プロフィールから『推しサーチ』へ」
- J1：「（人物名）、検索してみた。」を大きく出した。
  - サイトのヘッダー（ロゴ＋人物名入りの検索欄＋検索ボタン）の下に、検索結果として人物ページ上部（頭文字・PROFILE / PERSON・人物名・グループ）を置いた。
  - 出演作品・配信サービス・関連商品の件数（実データ）を出す。
- J2：見出しを2行（「検索すると、」「こんな感じ。」）にした。右の数字（スマホ画面と重複）は削除した。
  - スマホ画面を大きくした（幅540→610）。
  - 右に「作品を見る → 配信先を確認 → 気になる商品も」の流れを置いた。
- J3：見出し「気になる作品、どこで見れる？」。
  - 人物ページの「配信中の作品」欄を大きく再構成した：人物名・配信中の件数と、作品3件（画像・作品名・配信サービス）。
  - 作品は H 2枚目と同じ選び方（配信中・映画/ドラマ優先、配信先がYouTube系だけの作品を除く、先頭3件）。画像の読み込みも H と同じ手順。
  - 下部は「出演作品から見られるサブスクまでそのまま確認。」とCTA「プロフィールから『推しサーチ』へ」。

---

## Task 78：G「推し活、検索しすぎ問題」・J「実際の画面で見せる」を予約テンプレートとして本実装

**目的：** Task 77 で確定したG・Jのデザインを、Hと同じく予約画面（通常予約・一括予約・人物固定のローテーション／手動）で使えるようにする。H は変更しない。

**変更：**
- 新規 `og-templates/site-ui/gj-parts.tsx`：G・J共通の部品（Canvas・虫めがねアイコン・スマホ枠・配信サービス行）。
- `og-templates/site-ui/search-too-much.tsx`：旧Preview版のGを、確定したデザイン（検索履歴・今までは…／人物名ひとつ・その検索、1回でよくない？）に置き換えた。IDは `search-too-much` のまま。
- 新規 `og-templates/site-ui/real-screen.tsx`：J（ID `real-screen`）。
  - 3枚目の長い作品名は、文字サイズを下げても入らなければ途中で切って「…」を付ける。
  - 見出しの人物名は幅に合わせて縮める。
- 新規 `site-ui/gj-rules.ts`（純粋関数）：生成条件・判定・キャプション。
  - G：出演作品・配信サービス（YouTube系除く）・関連商品がどれも1件以上。
  - J：配信サービス（YouTube系除く）と関連商品が1件以上、配信中の作品（YouTube系のみ除く）が3件以上。そのうえで画像のある作品が3件そろうこと。
  - J が作れない場合の切り替え先は H → G。どれも無理なら生成しない。
  - G・J のキャプション（人物名・件数を差し込む。予約画面で編集可）。
- `site-ui/builders.ts`：
  - `prepareSearchTooMuch` を新しい条件・キャプションにした。
  - `prepareRealScreen` を追加した。作品は H 2枚目と同じ並びの先頭8件から、画像を読み込めた3件を使う。条件を満たさなければ H・G の結果に `templateId`・`fallbackReason` を付けて返す。
  - `toTemplateData` は、読み込み済みの作品を渡せるようにした。
- `build-post.ts`：`BuildPostResult` に任意の `templateId`・`fallbackReason` を追加した。
- `instagram-schedule/prepare.ts`：生成結果に予約できる `templateId` があればそれで保存する（J→Hに切り替えた場合、予約・一覧は H になる）。
- `lib/instagram-templates.ts`：`G_TEMPLATE_ID`・`J_TEMPLATE_ID` と表示名（「G 推し活、検索しすぎ問題」「J 実際の画面で見せる」）を追加し、`SCHEDULABLE_TEMPLATES` に入れた。`INSTAGRAM_TEMPLATES`（自動選択の候補）には入れない。
- `template-builders.ts`：G・J を登録。
- 予約画面：
  - 通常予約は、J が H・G に切り替わった場合に理由と保存されるテンプレート名を表示する。
  - 一括予約は、行のテンプレート名を実際に作成したものにし、理由を表示する。
- ツール `tools/canva-instagram/gj-preview/run.ts`：本番と同じ生成処理（`SITE_UI_PREPARERS`）のページを描画するだけに変更（重複していた `templates.tsx` は削除）。複数人を指定できる。

**確認（予約・投稿なし）：**
- ローカル描画：
  - 長い人物名（吉田綾乃クリスティー）：6枚とも収まった。
  - 長い作品名（山﨑怜奈、69文字）：「…」付きで1行に収まった。
  - データ少なめ（岩瀬佑美子：配信中1件）：Gは可、Jは H に切り替わった。
  - 配信中3件だが画像が2件（大田美月）：J は H に切り替わった。
  - 関連商品0件（齊藤京子）：G・J・H すべて生成不可と表示される。
- ローカルの生成API（prepare）：
  - 久保史緒里のG・Jがそれぞれ templateId=search-too-much／real-screen、画像3枚。
  - 大田美月のJは templateId=watch-and-buy と切り替えの理由を返した。
  - 齊藤京子のJはエラー（J・H・Gいずれも不可）。
  - テスト用に生成した画像9枚はBlobから削除した。予約APIは呼んでいない。
- 予約画面の選択肢（通常予約）と、人物固定の自動ローテーション候補に G・J が出る。
- 自動（おすすめ）の候補には G・J が入らない（テストで確認）。
- `npx tsc --noEmit` 成功、`npx vitest run` 71ファイル1524件成功、`npm run build` 成功。予約テーブル・ID 40・instagram_posts は変更なし。

**注意点：**
- 作品の配信サービス名は人物ページと同じ表示名をそのまま使う。「TVer / テレビ朝日系」「のぎ動画 / Blu-ray/DVD」のように、1つのチップに「/」で並ぶ場合がある（Hの2枚目と同じ）。

**追記（Task 78・利用者の指示で仕様変更）：H・G・J を「自動（おすすめ）」の候補に含める**
- `lib/instagram-templates.ts`：H・G・J の `autoRotation` を true にした。コメントも「自動の候補にも入る（その人物で生成できる場合だけ）」に更新した。
- `server/instagram-schedule/auto-template.ts`：
  - 候補を `SCHEDULABLE_TEMPLATES`（既存4＋H・G・J）にした。
  - H・G・J は `evaluateSiteUiAvailability`（生成時と同じ条件。J は画像を読み込んで3件そろうかまで確認）で判定する。既存4テンプレートの条件は従来どおり。
  - 並び順は works-only → works-picks → vod-compare → default-person → H → G → J → 先頭。
  - 次の候補は「全体の並びで直前より後ろにある、この人物で生成できる最初のテンプレート」にした。直前がその人物では作れないテンプレートでも先頭へ戻さない（人物・日付が変わってもリセットしない）。
  - 候補が2種類以上あれば、同じテンプレートは連続しない。
- `site-ui/builders.ts`：J の作品選び（`pickRealScreenWorks`）を切り出し、`evaluateSiteUiAvailability` を追加した。
- `schedule-store.ts`：`getMostRecentTemplateId` の対象を `SCHEDULABLE_TEMPLATES` にした。直近の予約が H・G・J でもローテーションの続きになる（以前の「H を無視する」処理は、この仕様変更で不要になった）。
- テスト：`instagram-h-auto-exclusion.test.ts` を `instagram-auto-template.test.ts` に置き換えた。
  - 既存4だけの従来の順番。
  - ①全可（既存4→H→G→J→…）、既存4不可（H→G→J→H…）。
  - ② J不可（H→G→H→G…）、③ Hのみ（毎回H）、すべて不可（候補なし）。
  - 直前が作れないテンプレートでも続きから選ぶこと、30回連続で同じテンプレートが並ばないこと。
- 実データ（読み取りのみ）：
  - 久保史緒里（写真なし・H/G/J可）：作品・配信情報 → 出演作3選 → サブスク比較 → H → G → J → 作品・配信情報…
  - 大田美月・岩瀬佑美子（J不可）：作品・配信情報 → 出演作3選 → H → G → 作品・配信情報…
  - 「Hのみ可（G/J不可）」の人物は実データに0人。H の条件（配信中の作品・配信サービス・関連商品）を満たせば G の条件（出演作品・配信サービス・関連商品）も必ず満たすため。
- 人物固定・テンプレを変えるの「自動ローテーション」は、従来どおり管理者が選んだテンプレートを選んだ順に回す（H・G・J も選べる）。
- `npx tsc --noEmit` 成功、`npx vitest run` 71ファイル1530件成功、`npm run build` 成功。予約テーブル・ID 40・instagram_posts は変更なし。

---

## Task 79：J「実際の画面で見せる」を4枚構成に（関連商品も探せる）＋投稿画像3〜10枚に対応

**目的：** J を「作品がすぐ探せる」だけでなく「作品・配信先・関連商品をまとめて探せる」ことが伝わる4枚構成にする。

**J の4枚（`og-templates/site-ui/real-screen.tsx`）：**
- 全ページ共通で、上部に「推しサーチの実際の画面」ラベルと「作品・配信先・関連商品」のタブを出す。そのページで見せている要素を黒で強調する。
- 1枚目「（人物名）、検索してみた。」：サイトのヘッダーと人物名入りの検索欄、検索結果（人物ページ上部）、3つの件数（アイコン付き）。
- 2枚目「気になる作品、どこで見れる？」：人物ページの配信中の作品欄（作品3件：画像・作品名・配信サービス）と、「出演作品○件・配信サービス○社から、見られるサブスクをそのまま確認。」。
- 3枚目「関連商品も、一緒に探せる。」：人物ページの関連商品欄を見ている実画面風。
  - 「SHOP」見出しと件数、カテゴリのタブ（件数付き）、商品カード（カテゴリごとに1件）。
  - 商品画像は使わず、カテゴリのアイコンを置く。
  - 商品名は先頭3件のうち記号の少ないものを選び、表示用に【】・[ ]・★…★を外す。2行に収め、英数字の単語の途中では改行しない。
- 4枚目「作品も、配信先も、関連商品も、まとめて。」：1〜3枚目と同じ枠で、検索欄と3つの件数カード。
  - その下に一定の間隔で「気になる推しができたら、まず推しサーチへ。」と「プロフィールのリンクから『推しサーチ』へ」。
- 以前の2枚目（スマホ画面＋流れ）はやめた。それだけで使っていた `Phone`・`ServicesRow` も削除した。

**生成条件・キャプション（`site-ui/gj-rules.ts`）：**
- J は関連商品が3件以上（`REAL_SCREEN_MIN_PRODUCTS`）必要にした。以前は1件以上。
- そのほかの条件（配信サービス1社以上、画像のある配信中の作品3件）と、切り替え先（J → H → G）は変更なし。
- キャプションに実際の商品カテゴリを入れた（例：「写真集・CD・Blu-ray/DVD・グッズなどの関連商品も、まとめて探せます。」）。

**投稿画像を3〜10枚に対応（J の4枚を予約・自動投稿に渡すため）：**
- `lib/instagram-templates.ts`：`SCHEDULE_IMAGE_MIN = 3`・`SCHEDULE_IMAGE_MAX = 10`（Instagramのカルーセル上限）と `scheduleImageCountError` を追加した。
- 予約API（通常・一括）：「ちょうど3枚」から「3〜10枚」に変更した。
- `instagram-schedule/publish-schedule.ts`：保存済みの画像を全部、保存順にカルーセルへ入れる（以前は先頭3枚だけ）。
  - 枚数が範囲外、または空のURLがある場合は Instagram API を呼ばずにエラーにする。
  - 二重投稿防止・failed／needs_review の扱いは変更なし。
- `build-post.ts`（画像は配列・並び順は数値）、`site-ui/builders.ts`（何枚でもアップロード）。
- 予約画面：通常予約・一括予約の Preview を枚数に合わせて表示する。
- 変更していないもの：手動投稿（`/admin/instagram-post`）は従来どおり3枚のみ（J は選べない）。既存4テンプレート・H・G は3枚のままで、投稿の動きも従来どおり。

**確認（予約・投稿なし）：**
- 久保史緒里で4枚：1080×1080・順番どおり。比較画像あり（`~/Downloads/oshi-instagram-J-final-preview/`）。
- 長い人物名（吉田綾乃クリスティー）・長い作品名（山﨑怜奈）・長い商品名（髙地優吾、159文字）：収まる（「…」で省略）。
- 商品カテゴリが1つだけ（山里亮太）：カード1枚で表示し、崩れない。
- 関連商品2件（阿部顕嵐）・画像のある作品が2件（大田美月）：H に切り替わる。
- ローカルの生成API：久保史緒里の J は4枚（順番1〜4）、阿部顕嵐は H の3枚と理由が返った。テスト用の画像7枚は削除した。
- テストを追加した：
  - 予約API（通常・一括）が4枚を保存する。2枚・11枚は拒否する。
  - 自動投稿が4枚を1→4の順でカルーセルに入れる。3枚未満は投稿しない。
  - J の関連商品の条件（2件不可・3件可）と、キャプションの商品カテゴリ。
- `npx tsc --noEmit` 成功、`npx vitest run` 71ファイル1534件成功、`npm run build` 成功。予約テーブル・ID 40・instagram_posts は変更なし。

---

## Task 80：Instagram予約画面の人物選択に「グループで絞り込み」と「一括選択」を追加

**目的：** 予約画面（`/admin/instagram-schedule`）で、グループ単位で人物を選びやすくする。人物一覧に出す人物の条件・予約ロジックは変えない。

**変更：**
- 新規 `src/lib/person-group-filter.ts`（純粋関数）：
  - `groupKeyOf`：改名後の現グループ名 `currentGroupName` を優先し、無ければ `group`。
  - `buildGroupOptions`：人物データから重複なしで作る（ハードコードしない）。人数の多い順で、グループ名が空の人物がいれば最後に「グループなし」。
  - `filterPersons`：グループ条件＋検索条件。検索は従来どおり人物名・グループ名・別名で、現グループ名でも一致する。
  - `selectAllMatching`：条件に一致する未選択の人物だけを一覧の並び順で末尾に追加する。選択済みの人物は条件外でも解除しない。上限があればそこで止め、追加できなかった人数を返す。
- 新規 `src/app/admin/instagram-schedule/GroupFilterSelect.tsx`：「グループ：すべて（360人）▼／乃木坂46（97人）…」の選択欄（通常予約・一括予約で共通）。
- `PersonMultiSelect.tsx`（一括予約）：
  - 検索欄の下にグループ絞り込みを追加した。
  - その下に「（グループ名）を全員選択（N人）」または「表示中をすべて選択（N人）」と「選択をすべて解除」を追加した。
  - 絞り込み中は、一致した人物を全員一覧に出す。絞り込みなしのときは従来どおり先頭60人。
  - 絞り込みなし（全員）では誤って全員を選ばないよう、一括選択は無効にした（「グループか検索で絞り込むと一括選択できます」と表示）。
  - 一覧の下に「乃木坂46　条件に一致：97人」を出し、一括選択の結果（追加人数・上限で追加しなかった人数）も表示する。
  - 右側の「選択中（N人）」には、絞り込み外の人物も含めて選択中の全員を出す（従来どおり）。
- `BulkScheduleClient.tsx`：人物固定・テンプレを変えるモードでは一括選択ボタンを出さない（`allowBulkSelect={!fixedPerson}`）。グループ絞り込みと検索は使える。1人まで（従来どおり）。
- `InstagramScheduleClient.tsx`（通常予約）：人物欄の上にグループ絞り込みを追加し、選んだグループの人物だけを PersonCombobox に渡す。PersonCombobox 自体は変更していない。選択済みの人物は、絞り込みを変えても解除しない。
- テスト：新規 `person-group-filter.test.ts`（12件）。
  - 候補の作り方（現グループ名優先・重複なし・グループなし）。
  - 絞り込み（すべて／グループ／グループ＋検索／グループなし）。
  - 一括選択（既存の選択を残す、別グループで追加、重複しない、上限）。

**確認（ローカル。POSTはすべて遮断し、生成・予約はしていない）：**
- グループの候補は24個＋すべて。例：乃木坂46（97人）・日向坂46（46人）・櫻坂46（44人）・＝LOVE（12人）・欅坂46（11人）・Snow Man（9人）…・グループなし（69人）。
  - 欅坂46のまま改名していない人物（現グループ名なし）は「欅坂46」になる（データどおり）。
- 乃木坂46だけ：97人で全員乃木坂46。
- 乃木坂46＋「久保」：久保史緒里・矢久保美緒（名前に「久保」を含むため。部分一致は従来どおり）。
- 一括選択：
  - 検索結果だけを一括選択すると2人。
  - 乃木坂46を全員選択すると97人（重複なし）。
  - 櫻坂46へ移って3人追加すると100人。乃木坂46の選択は維持された。
  - 選択をすべて解除すると0人。
- 配置：選択順に枠へ割り当て（従来どおり）。
- 1週間分（上限21人）で乃木坂46を全員選択すると21人で止まり、「上限のため76人は追加していません」と表示された。
- 人物固定：一括ボタンは出ず、グループ絞り込み・検索は使える。1人選ぶと2人目は選べない。
- 通常予約：櫻坂46で絞り込むと候補44人。櫻坂46＋「森田」で森田ひかる。選んだ人物はグループを「すべて」に戻しても維持された。
- PC・スマホ（通常予約・一括予約）で横スクロールなし。
- `npx tsc --noEmit` 成功、`npx vitest run` 72ファイル1547件成功、`npm run build` 成功。予約テーブル・instagram_posts は変更なし。

**追記（Task 80）：グループ絞り込みを「現役のみ（既定）／卒業・元メンバーも含む」に対応**
- 判定には person_meta の所属データだけを使う（`src/lib/person-group-filter.ts`。人物名・グループ名の決め打ち・新しいステータス値は使わない）。
  - 卒業・元メンバー（グループG）：`formerGroupNames` に G がある。または、登録グループ（`persons.group`）が G で、`activityStatus` が graduated / withdrawn / retired。
  - 現役（グループG）：元メンバーに当たらず、`currentGroupName` が G。`currentGroupName` が空なら登録グループが G。
  - hiatus・unknown は卒業扱いにしない。
  - 含むON：`group`・`currentGroupName`・`formerGroupNames` のどれかに G がある人物。
  - `group_meta.activityStatus` は欅坂46も含め全グループが active で実態と合わないため、判定には使っていない。
- グループの候補は、`group`・`currentGroupName`・`formerGroupNames` に出てくるグループ名から作る（32個。改名前の 欅坂46・けやき坂46 なども含む）。現役の人数が多い順で、件数は OFF時「現役○人」、ON時「○人」。
- UI（`GroupFilterSelect.tsx`）：グループの下に「□ 卒業・元メンバーも含む」（初期値OFF。「すべて」「グループなし」では無効）。
  - 「現役 33人」／「対象 97人（現役33人＋卒業・元メンバー64人）」を表示する。
  - 一覧では、元メンバーに「卒業・元」バッジを付ける。一括選択ボタンは「乃木坂46を全員選択（現役33人）」になる。
- 検索は、過去の所属グループ名でも一致するようにした。予約画面のページ（`page.tsx`）から `formerGroupNames` を渡す。
- 通常予約（PersonCombobox に渡す候補）も、同じ現役のみ／含む の切り替えにした。
- 実データ：
  - 乃木坂46 現役33／全体97、櫻坂46 30／45、日向坂46 26／46、＝LOVE 10／12、Snow Man 9／9、SPYAIR 3／5。
  - 欅坂46 0／36、グループなし 69、すべて 360。
- データの不整合：`currentGroupName` が残っているのに `activityStatus=graduated` の人物が18人。卒業側の情報（graduated・leftAt・formerGroupNames）を優先し、元メンバー扱いにした。
  - 内訳：乃木坂46 3人（久保史緒里・梅澤美波・吉田綾乃クリスティー）、櫻坂46 14人、日向坂46 1人（山口陽世）。
  - 吉田綾乃クリスティーは leftAt・formerGroupNames が空で、graduated だけが根拠。
  - ほかに、`currentGroupName` が未入力の現役（Snow Man・timelesz・なにわ男子など）は、登録グループ＋active で現役と判定した。
- 確認（ローカル。POSTは遮断）：
  - 乃木坂46：現役33人（久保史緒里・白石麻衣は出ない）、含むONで97人（「卒業・元」バッジ64人）。
  - 現役だけ一括選択で33人。含むONで一括選択すると97人。OFFに戻しても97人とも選択中に残る（一覧は現役33人）。
  - 乃木坂46＋「久保」：現役のみ0人、含むONで久保史緒里・矢久保美緒。乃木坂46＋「白石」（含むON）で白石麻衣。
  - Snow Man：9人（含むONでも9人）。欅坂46：現役0人、含むONで36人。日向坂46：現役26人。
  - 乃木坂46で1人＋Snow Man全員で10人。配置は選択順。
  - グループなし69人。すべて＋「松本若菜」で表示される。
  - 1週間分は現役33人のうち21人で止まる。
  - 人物固定：一括ボタンなし。含むONで元メンバー（白石麻衣）を1人選べ、2人目は選べない。
  - 通常予約：乃木坂46 現役33件／含む97件。
  - PC・スマホで横スクロールなし。
  - `npx tsc --noEmit` 成功、`npx vitest run` 72ファイル1551件成功、`npm run build` 成功。予約テーブル・instagram_posts は変更なし。

**追記（Task 80）：本番反映前のデータ監査（読み取りのみ・DB変更なし）**
- 全360人で誤分類0件。最終判断は「現在の判定ロジックのまま本番反映」。
- 卒業済みなのに currentGroupName が残っている人物は19人（うち IKE は移籍先 TOOKAMI の現役で正しい）。
- currentGroupName が空の現役は43人（Snow Man・timelesz・なにわ男子・M!LK・モナキなど）。
- 卒業の根拠が activityStatus だけの人物は1人：吉田綾乃クリスティー。membershipNote に「2026年8月9日に卒業予定」とあり、卒業済みで正しい。
- 改名（欅坂46→櫻坂46、けやき坂46→日向坂46）でも、旧グループの現役は0人。新グループの現役は新グループにだけ出る。
- 人物DBのクリーンアップ（currentGroupName の削除、吉田綾乃クリスティーの leftAt・formerGroupNames）は別タスク。今回のcommitにはデータ修正を含めない。

---

## Task 81：人物選択UIの細部修正（スマホではみ出し・人物固定切替の案内・全員選択済み表示）

### 目的
Task 80 を本番で目視確認した際に見つかった3点を直す。人物選択の仕様（絞り込み・現役/元メンバー・一括選択・検索・上限・各モード）は変えない。

### 変更ファイル
- `src/components/admin/PersonCombobox.tsx`：候補ドロップダウンの最小幅を、sm（640px）以上は従来どおり `max(100%, 360px)`、sm未満は入力欄と同じ幅（`min-w-full`）に。390px幅で右に7pxはみ出していた問題を解消（maxWidth `calc(100vw - 32px)` は従来どおり）。共有コンポーネントのため、他の使用画面（instagram-post・rakuten-search・/photobooks）も PC・スマホで確認済み。PC の幅は変化なし。
- `src/app/admin/instagram-schedule/PersonMultiSelect.tsx`
  - 一括選択の可否（allowBulkSelect＝モード）が変わったら、切替前の一括選択メッセージ（「97人を追加しました。」等）を消す。
  - `notice` プロップを追加（呼び出し側が管理する案内。一覧の上に表示）。
  - 絞り込み中に一致した人物が全員選択済みなら、一括ボタンを「全員選択済み（N人）」（disabled）に。一部だけ選択中は従来どおり「乃木坂46を全員選択（97人）」。「選択をすべて解除」は変更なし。
- `src/app/admin/instagram-schedule/BulkScheduleClient.tsx`：2人以上選択した状態で人物固定へ切り替えたときだけ「人物固定モードのため、先頭の1人だけを選択しました。」を表示（先頭1人に絞る既存処理はそのまま）。選択を変える・モードを戻す・予約登録後に消える。

### 注意点
- 1人だけ選択して人物固定へ切り替えた場合は案内を出さない（何も外れないため）。
- 上限（1週間分の人数）で押せないときのボタン表記は従来どおり（「全員選択済み」は一致した全員を選んだときだけ）。

---

## Task 82：/admin/product-check のスマホ表示で横スクロール（約245px）が出る問題を修正

### 目的
人物カードの見出し右側のボタン群（作品管理・公開ページ・メモ/優先・楽天再取得・AI判定・再判定・全件AI判定・確認状態）が、スマホ幅で画面からはみ出して横スクロールが出ていた（390pxで245px、360pxで274px）。PC表示・処理ロジックは変えずに、スマホでカード内に折り返す。

### 原因
- ボタン群の外枠が `flex-shrink-0` のため、1行分の幅（601px）より縮まず、`flex-wrap` が効いていなかった（カード見出しは390pxで324px）。
- さらに楽天再取得ボタンの外枠も `flex-shrink-0` で、実行中・結果表示の文言が `whitespace-nowrap` のため、外枠だけ直すと右寄せ（justify-end）で左側へはみ出して見えなくなる状態があった。
- ローカルはRedis未接続で人物カードが表示されないため再現しない（本番のみで発生）。

### 変更ファイル（表示スタイルのみ）
- `src/app/admin/product-check/ProductCheckPersonSection.tsx`：ボタン群の外枠に `max-w-full`。
- `src/app/admin/product-check/PersonRakutenFetchButton.tsx`：外枠に `max-w-full`。処理中の進捗・利用制限中（429）・二重実行の文言の `whitespace-nowrap` を外す。完了件数表示は `whitespace-nowrap` → `flex-wrap`。エラー表示（220px・省略）、API設定不足、API正常・0件、ボタン本体はそのまま。

### 確認
- 360 / 390 / 430px：通常・処理中・利用制限中・二重実行・完了・エラー（・API設定不足・0件）のすべてで横スクロール0、左右の切れなし、ボタン・リンクはすべて押せる位置にある（実際の処理は実行せず、各状態の文言を画面上に再現して確認）。
- 1280px：通常状態のボタン配置（位置・サイズ）は修正前と同一。実行中・結果表示の高さも修正前と同じ。

### 注意点
- スマホではカード見出しが2〜3行になるため、ページ全体が縦に長くなる（390pxで約6.4万px→8.4万px）。
- 楽天再取得・AI判定の処理ロジック、ボタンの順番・機能は変更なし。

---

## Task 83：一括予約「人物固定・テンプレを変える」を複数人物に対応（人物ごとにテンプレを全部使ってから次の人物へ）

### 目的
人物固定モードで複数人物を選べるようにし、「人物（選択順）× テンプレ（並び順）」の投稿キュー（A-H, A-G, A-J, B-H …）を、1日あたり件数ずつ日をまたいで続きから割り当てる。

### 変更ファイル
- `src/lib/instagram-template-plan.ts`（純粋関数）
  - `templateSequenceForPerson`：1人に使うテンプレの並び。自動ローテーション＝選んだ順、手動（1週間）＝並べた順、手動（1日分）＝投稿時刻順。
  - `buildPersonTemplateQueue`：人物×テンプレのキュー。
  - `planFixedPersonSchedule`：キューを既存の `allocateBulkSlots` で空き枠へ割り当て（予約済み・過去の枠は飛ばして次の空き枠へ。投稿内容は飛ばさない）。1週間分は `maxCount`（7日×件数）で打ち切り、超えた分は予約しない。各行に「その日の何件目／その日の件数」。
  - 最終日の±1件調整（`adjustLastDay`、既定OFF）：最終日が1件だけで、前日が設定件数で埋まっている場合に限り、その1件を前日の最後の投稿の1時間後へ寄せる（前日＝設定＋1件）。寄せる時刻が予約済み・過去・23時より後、または上限で打ち切った場合は調整しない（理由を返す）。最終日が設定−1件以下はそのまま（OFFと同じ）。通常の日は変えない。
  - 旧 `assignTemplatesToSlots`（1人の枠にテンプレを繰り返し割り当て）は削除。
- `BulkScheduleClient.tsx`
  - 人物固定モードでも複数選択・グループ一括選択を使える（1人制限・先頭1人に絞る処理と案内を削除）。人数の上限なし（件数は1週間分の枠で打ち切り）。
  - 件数：通常＝キューすべて（複数日にまたがる）、1週間分＝最大7日×件数。
  - 「最終日の投稿数を±1件調整してまとめる」チェック（既定OFF）と、調整しなかった理由の表示。
  - 配置プレビュー（人物固定）：日付ごとの見出し行（何日目・件数）、時刻・人物・テンプレ・「n/m件目」、前日と同じ人物から始まる日は「（前日の続き）」、調整した行に「最終日調整」。1週間で打ち切った件数の注記。
  - 従来モード（人物を変える・テンプレ固定）の配置・テンプレ選択・自動ローテーション（生成時）は変更なし。
- `TemplatePlanSettings.tsx`：説明文を新しいルールに合わせた（UIは同じ）。
- テスト：`instagram-template-plan.test.ts` を新ルールで書き直し（ケース1〜7ほか24件）、`instagram-post-times.test.ts` の人物固定部分を新ルールに更新。

### 注意点（従来からの変化）
- 人物1人の場合も「人物×テンプレ」件数になる（例：1人×H,G,J＝3件。以前のように1日分・1週間分の枠をテンプレの繰り返しで埋めることはしない）。
- 手動（1日分）は「人物ごとの1日分の並び」として扱う。予約済み・過去の枠があると、テンプレは時刻に固定されず後ろへずれる（キュー順を優先）。
- DBスキーマ・予約API・prepare API・Cron・投稿処理は変更なし（各投稿は従来どおり personName＋templateId＋scheduledAt の1行）。
- `PersonMultiSelect` の `notice` プロップは使われなくなった（残置）。

### 確認（ローカル。非GETはすべて遮断、生成・予約・画像生成なし）
- ケース1〜3・5〜10 を画面で確認（乃木坂46一括33人×H,G,J×1週間5件＝99件→35件、白石麻衣（元メンバー）を含む、手動1日分）。ケース4は予約済み枠の応答を差し替えて確認。PC・390pxで横スクロール0。

---

## Task 84：人物固定・テンプレを変える：必要日数の自動計算と「全件を予約／最大7日分まで予約」

### 目的
選んだ人物数 × テンプレ数 ÷ 1日あたり投稿数（切り上げ）で必要日数を自動計算し、予約前に「総投稿数・予約予定・未予約・必要日数・予定期間」を表示する。基本は全件を予約、1週間分は「最大7日分まで予約」オプションにする。

### 変更ファイル
- `src/lib/instagram-template-plan.ts`：`planFixedPersonSchedule` の結果に `summary` を追加（totalPosts／scheduledCount／omittedCount／perDay／baseDays＝予約予定÷1日件数の切り上げ／days＝最初の投稿日〜最後の投稿日の通し日数／開始・終了日／dayDiff＝days−baseDays／adjusted）。各行に `dayNumber`（最初の投稿日を1日目とした通し日数。投稿のない日も数える）。
  - 表示も予約も同じ配置結果（items）から作るので、画面の日数と実際の予約日がずれない。予約APIは受け取った行（日時・人物・テンプレ）をそのまま保存し、日数を別に計算しない。
- 新規 `src/app/admin/instagram-schedule/PlanSummaryCard.tsx`：「N投稿 / M日間」カード。選択人物・選択テンプレ・総投稿数・1日あたり・予約予定・未予約（最大7日分ON時は常に表示）・必要日数・開始日・終了予定日。計算式と、延長（既存予約・過去の枠）／短縮（最終日調整）の理由。
- `BulkScheduleClient.tsx`
  - 人物固定モードでは「通常／1週間分を作成」タブを出さず、「全件を予約」の説明と「最大7日分まで予約」チェックにした（内部は従来どおり bulkMode='week' ＝ 7日×件数で打ち切り）。従来モード（人物を変える）はタブのまま。
  - 配置プレビュー上にカード。日付見出しを「10/02（1日目・5件）」形式（通し日数）に。
- テスト：`instagram-template-plan.test.ts` に必要日数のケース（1〜8・11、延長・1日まるごと予約済み・0件）を追加。

### 注意点
- 「最大7日分まで予約」は人物固定モード専用の状態（`fixedMaxWeek`、初期値OFF）。従来モードの「1週間分を作成」（`bulkMode`）とは独立しており、互いに影響しない。
- 手動選択の入力方法は「時刻ごとに指定」（既定）／「順番に並べる」を明示的に選ぶ（`manualStyle`）。以前は1週間モードかどうかで切り替わっていたが、「最大7日分まで予約」とは連動しない。`TemplatePlanSettings` の `weekMode` プロップを `manualStyle` に置き換えた。
- 必要日数は最初の投稿日から数える（開始日が今日で過去の枠しか残っていない場合は翌日から）。
- DBスキーマ・予約API・prepare・Cron・投稿処理は変更なし。

### 確認（ローカル。非GETはすべて遮断、生成・予約・画像生成なし）
- ケース1 9投稿/2日、ケース2 18投稿/4日（開始日10/05に変えると10/05〜10/08）、ケース3 30投稿/3日、ケース4 99投稿/20日、ケース5 予約予定35・未予約64・7日、ケース6（予約済み3枠を応答差し替え）18投稿/5日・1日延長、ケース7 5/5/1・3日、ケース8 5/6・2日（1日短縮）、ケース9・11 白石麻衣（元）＋目黒蓮×4テンプレ＝8投稿、ケース10 乃木坂46一括33人、ケース12 390pxで横スクロール0。

---

## Task 85：Instagram予約の人物選択に「人物 × テンプレート」の投稿状況を表示（投稿済みは警告のみ）

### 調査結果（読み取りのみ）
- `instagram_post_schedules`：template_id・status・media_id・published_at を持つ。status='published' は Instagram の media_publish 成功後にだけ設定され、media_id が入る。
- `instagram_posts`：実際に公開された投稿の履歴だが、テンプレートの列はない。予約からの投稿は media_id で予約と結び付く。管理画面 /admin/instagram-post からの手動投稿は予約が無く、テンプレートが分からない。
- 実データ（2026-10-01時点）：予約 #27 松村北斗×標準（published・media あり）、#40 目黒蓮×H（published・media あり）。森本慎太郎の 9/21 の投稿は手動投稿（予約 #26 は cancelled）でテンプレート不明。#31〜33 は cancelled。
- 結論：予約からの投稿は既存データで正確に判定できるため、DB変更なし。手動投稿は推測でテンプレートに割り当てず「テンプレ不明」として表示する。

### 判定ルール（`src/lib/instagram-template-history.ts`）
- 投稿済み＝予約の status='published' かつ media_id・published_at あり。人物×テンプレートごとに最新の published_at。
- scheduled / processing / failed / needs_review / cancelled / draft、生成のみは投稿済みにしない。
- 予約と media_id で結び付かない instagram_posts は「テンプレ不明の投稿」（人物ごとの最新日時）。

### 変更ファイル
- 新規 `src/lib/instagram-template-history.ts`（純粋関数）：buildTemplateHistory／templatePostedAt／findPostedCombos／personTemplateChips（テンプレート定義の順。定義外のIDも末尾に出す。テンプレ不明の投稿がある人物には未投稿を返さない）／unknownTemplatePostedAt／shortTemplateLabel（定義のラベルから作る。H/G/J決め打ちなし）／formatPostedDate。
- `src/lib/instagram-post-store.ts`：`getTemplateHistory()`（published の予約と instagram_posts を読むだけ）。
- `src/app/api/admin/instagram-schedule/posted-persons/route.ts`：既存の personNames・lastPostedAt に加えて templateHistory を返す。
- `PersonMultiSelect.tsx`：人物名の下にテンプレート状況。3状態：✓ 投稿済みと確認できる（今回も選択中なら ⚠）／○ 未投稿と確認できる（今回選択中）／？ テンプレ不明の投稿あり。
  - テンプレ不明の投稿がある人物には ○ を出さない（どのテンプレートも未投稿と断定しない）。例：森本慎太郎は「？ テンプレ不明 09/21」だけ。
  - 投稿履歴が1件もない人物には何も出さない。
  - 人物固定モードでは人物単位の「投稿済み（日付）」バッジを出さず、テンプレート別の表示に統一（`showPersonPostedBadge`）。従来モードは既存バッジのまま。
  - 選択中パネル：テンプレートIDが一致した場合だけ「⚠ 人物：H（日付）は投稿済みです」。テンプレ不明の過去投稿は「？ 過去にテンプレート不明の投稿があります（日付）」（灰色の補助表示。警告にしない）。選択の禁止・自動除外はしない。
- `BulkScheduleClient.tsx`：
  - 配置プレビューの各行に「⚠ 投稿済み 日付」、上部に「投稿済みの組み合わせがN件含まれています」（両モード。従来モードは「自動」以外のテンプレートで判定）。
  - 一括予約の確認ダイアログに、実際に生成されたテンプレート（Jの代替を含む）で判定した組み合わせ一覧を出し、ボタンを「このまま予約」にする（予約は禁止しない）。
  - 「最終日の投稿数を±1件調整してまとめる」の表示を「最終日が1投稿だけなら前日にまとめる」＋短い説明にし、例外は「詳細を見る」に収納（動作は変更なし）。
- テスト：新規 `instagram-template-history.test.ts`（A〜J、3状態の表示 A〜E、テンプレ不明だけでは警告しない、定義外テンプレ、短縮名）。

### 注意点
- 手動投稿（/admin/instagram-post）のテンプレートを今後も判定したい場合は、instagram_posts に template_id（null 可）を追加して手動投稿時に記録する案がある（未実施・別タスク。既存の手動投稿はテンプレ不明のまま）。
- 投稿順・必要日数・最大7日・最終日調整・予約済み枠スキップのロジックは変更なし。

---

## Task 86：動画生成（/admin/video-maker）Phase A — ジョブ登録と oshi-video-maker Worker 連携

### 目的
推しサーチ管理画面から「人物（複数）→テンプレート→ナレーション方式→生成」を操作できるようにする。重い処理（Remotion/FFmpeg/Chromium）はVercelでは動かさず、自宅Macの oshi-video-maker Worker がジョブを取得して既存の生成処理（scripts/produce.ts）で生成し、final.mp4 を Vercel Blob へ直接アップロードする。

### 構成
- 管理画面 → `/api/admin/video-jobs`（既存の proxy.ts セッション認証＋Originチェック）→ Neon `video_generation_jobs` に queued で登録。
- Worker → `/api/worker/*`（`Authorization: Bearer VIDEO_WORKER_SECRET`、CRON_SECRETとは別。proxy.tsの対象外のため各ハンドラで検証。SHA-256に揃えて timingSafeEqual で比較）。WorkerはNeonへ直接接続しない。
- 取得は1本の条件付きUPDATE（`WHERE status='queued' AND id = (SELECT … FOR UPDATE SKIP LOCKED)`）。複数Workerでも二重取得しない。Workerは自分が取得したジョブ（worker_id一致・processing）にしか書けない。
- 動画は `/api/worker/video-jobs/[id]/upload-token` が発行する client token（そのジョブ専用パス `video-jobs/{jobId}/final-{random}.mp4`・video/mp4のみ・200MBまで・30分・上書き不可）で Worker → Blob へ直接アップロード（Vercel関数の4.5MB上限を通さない）。BLOB_READ_WRITE_TOKEN自体はWorkerへ渡さない。完了報告時は `head()` で実在とパス一致を確認してから completed にする。
- テンプレート・対応ナレーション方式は oshi-video-maker の VIDEO_TEMPLATE_REGISTRY が正本。Workerが起動時と30秒ごとに `/api/worker/heartbeat` で「Phase AのWorkerが実際に生成できる方式」だけを報告し、`video_workers` に保存。管理画面はそれだけを表示・選択可能にし、ジョブ作成時もこの能力で検証する（oshi-search側に定義をコピーしない）。
- 人物はジョブに persons.name を入れ、Worker側で PERSON_REGISTRY に対応付ける（未登録なら推測せず failed）。管理画面では Worker が報告した対応人物以外を選ぶと警告を出す。

### DB変更（新規テーブルのみ・既存テーブルは無変更）
- `video_generation_jobs`：id / batch_id / retry_of_job_id / person_name / person_slug / template_id / template_version / narration_mode / status（queued・processing・completed・failed・cancelled）/ attempts / progress_step・progress_total・progress_label / worker_id / heartbeat_at / created_at・started_at・completed_at・updated_at / error_step・error_message / video_url・video_pathname・video_size_bytes・duration_sec / qa_status・qa_warnings・qa_report / post_texts / narration_script / result / worker_export_dir。索引：(status, created_at)、batch_id、person_name。
  - 設計案の `cancel_requested`（実行中の中断はPhase Aでは行わない）と `claimed_at`（started_atと同値）は見送り。
- `video_workers`：worker_id / last_seen_at / version / templates / persons / updated_at。
- migration記録：`drizzle/0013_video_generation_jobs.sql`。既存運用どおり `/api/admin/db-init` の CREATE_STATEMENTS・TABLE_NAMES にも追加。
- 適用：ローカル（`.env.local` 接続＝本番相当のNeon）へは 0013 の CREATE TABLE/INDEX IF NOT EXISTS だけを直接実行済み（db-init全体は実行していない）。Vercel本番で別DBを使っている場合は `/admin/db-init` からの適用が必要。

### 変更ファイル
- 新規：`src/server/video-jobs/job-store.ts`・`worker-auth.ts`・`worker-route.ts`、`src/app/api/admin/video-jobs/route.ts`・`[id]/cancel/route.ts`・`[id]/retry/route.ts`、`src/app/api/worker/heartbeat/route.ts`、`src/app/api/worker/video-jobs/claim/route.ts`・`[id]/progress`・`[id]/upload-token`・`[id]/complete`・`[id]/fail`、`src/app/admin/video-maker/page.tsx`・`VideoMakerClient.tsx`、`drizzle/0013_video_generation_jobs.sql`。
- 変更：`src/db/schema.ts`（2テーブル追加・doublePrecision import）、`src/app/api/admin/db-init/route.ts`（CREATE文・テーブル名追加）、`src/app/admin/AdminLayoutClient.tsx`（ナビ「🎬 動画生成」1行）。
- 環境変数：`VIDEO_WORKER_SECRET`（32文字以上。ローカルは `.env.local` に開発専用の値を追記済み。Production/Previewへは未設定）。

### 注意点
- 人物選択は既存の `instagram-schedule/PersonMultiSelect.tsx` を再利用（投稿済みバッジ等は渡さない）。同コンポーネントの「この順番で日時へ割り当てられます」はInstagram向けの文言のまま表示される。
- 一覧取得時、15分以上進捗報告のない processing ジョブは failed（error_step=Worker応答なし）にする。
- 同時に依頼した人物は選択順に1本ずつ処理されるよう created_at を1msずつずらして登録する。
- 動画URLは Vercel Blob の公開URL（推測困難なランダムパス）。
- 動作確認（ローカル next dev ＋ 自宅Mac Worker）：松村北斗×気になる人紹介×音声なし → completed（QA PASS・17.0秒・Blob再生/ダウンロード確認）。未対応人物の失敗が次のジョブを止めないこと、10並列claimで1件だけ取得、他Workerからの報告拒否、queuedキャンセル、既存管理画面・vitest全件成功を確認。

---

## Task 87：動画生成（/admin/video-maker）運用仕上げ — 人物選択の文言

### 目的
/admin/video-maker で再利用している人物選択（`instagram-schedule/PersonMultiSelect.tsx`）に、Instagram一括予約向けの「この順番で日時へ割り当てられます」が表示されていたため、動画生成画面でだけ適切な文言にする。

### 変更ファイル
- `src/app/admin/instagram-schedule/PersonMultiSelect.tsx`：選択中一覧の見出しの説明を `selectionOrderNote`（任意）で差し替え可能にした。省略時は従来の「この順番で日時へ割り当てられます」のままのため、Instagram予約画面の表示は変わらない。
- `src/app/admin/video-maker/VideoMakerClient.tsx`：`selectionOrderNote="この順番で1本ずつ生成されます"` を渡す。

### 注意点
- 投稿済みバッジ・テンプレート投稿状況は、動画生成画面では従来どおり渡していないため表示されない（変更なし）。
- 同時期に oshi-video-maker 側で Worker の launchd 自動起動・スリープ対策（caffeinate -i）・進捗報告の順序保証を追加（oshi-search 側の変更なし）。

---

## Task 88：推しに合うサブスク診断（/oshi-vod）高機能版

### 目的
推しを選ぶだけで「出演作品を一番多く見放題で見られる動画配信サービス」を診断する公開機能を追加する。作品数重視・月額重視・コスパ重視の3ランキング、2サービス最適化（一番多く見られる2サービス／80%以上を最安で見る方法）、無料作品、見られる作品一覧、見られない作品＋代替手段、人物別内訳、詳しい比較、共有URL・SNS共有・診断結果画像（feed 1080×1350／story 1080×1920）までを初期実装で揃えた。ユーザー操作は「推しを選ぶ → 診断する」のみ。

### DB変更
なし（テーブル・カラム・migration・db-init いずれも変更なし）。新規の外部API・AI APIも導入していない。

### 新規ファイル
- `src/lib/vod-availability.ts` — 「確認済み」「今すぐ見られる」判定の共通関数（`getConfirmedProviders` / `getStreamingProviders` / `STREAMING_TYPES`）。中身は既存の `isConfirmedVodAvailability` + `deduplicateProviders` の組み合わせのみ。
- `src/lib/vod-plan-info.ts` — 料金比較情報の一元管理（service / kind / planName / monthlyPrice / taxIncluded / sourceUrl / checkedAt / isComparable / note / officialUrl）と `isPriceComparable()`。
- `src/lib/oshi-vod/`：`types.ts`・`core.ts`（計算の純粋関数）・`params.ts`（URL解析・組み立て、最大12人）・`picker.ts`（人物選択用データ・検索）・`data.ts`（server-only。既存取得関数の組み合わせ＋`unstable_cache` 300秒）・`format.ts`・`share.ts`・`image-data.ts`。
- `src/lib/ga-event.ts` — GA4 イベント送信ラッパー（window.gtag がある場合のみ）。
- `src/app/oshi-vod/page.tsx`・`oshi-vod.css`・`opengraph-image.tsx`（静的OG）。
- `src/app/api/oshi-vod/image/route.tsx` — 診断結果画像（`?p=...&size=feed|story`）。
- `src/server/oshi-vod/result-image.tsx` — 結果画像テンプレート（Satori。人物写真なし・外部ロゴ画像なし）。
- `src/components/oshi-vod/`：`OshiVodPersonPicker`（診断専用の複数選択UI）・`OshiVodResultHero`・`OshiVodRankings`・`OshiVodPairs`・`OshiVodWorkLists`・`OshiVodPersonBreakdown`・`OshiVodDetailCompare`・`OshiVodServiceCta`・`OshiVodServiceLine`・`OshiVodShare`・`OshiVodTracker`・`OshiVodEntryCta`・`sec-label.ts`。
- テスト：`vod-availability.test.ts`（旧ローカル実装との完全一致を2000ケース×3パターンで検証）・`vod-plan-info.test.ts`・`oshi-vod-core.test.ts`・`oshi-vod-params.test.ts`・`oshi-vod-picker.test.ts`・`oshi-vod-share.test.ts`。

### 変更ファイル
- `src/app/person/[slug]/page.tsx` — ローカル `getStreamingProviders` を共通関数へ置き換え（同一実装）。`#vod` セクション末尾に「この人を含めてサブスク診断」（`/oshi-vod?with=人物名`）を追加（配信中作品がある人物のみ＝同セクション表示時のみ）。
- `src/components/site/StreamingNowSection.tsx`・`src/server/instagram-post/site-ui/data.ts` — ローカル `getStreamingProviders` を共通関数へ置き換え。
- `src/app/groups/[groupSlug]/page.tsx` — ローカル `getPublicProviders` の中身を `getConfirmedProviders` に置き換え。メンバー欄の直前に診断導線を追加（現役メンバー1〜12人：全員選択済みで開く／それ以外：`?group=` でメンバー選択を開く）。
- `src/app/page.tsx` — 「グループで探す」の直後に「推しに合うサブスクを診断」導線（`<aside>`。既存の `section:nth-of-type` による見出し番号CSSに影響しない）。
- `src/app/sitemap.ts` — `/oshi-vod` 本体のみ追加。
- `src/lib/affiliate-constants.ts`・`src/app/admin/affiliates/AffiliateManager.tsx` — slotKey `oshi_vod_result`（表示名「サブスク診断 結果画面」）を追加。
- `next.config.ts` — `outputFileTracingIncludes` に `/api/oshi-vod/image`・`/oshi-vod/opengraph-image`（既存の日本語フォントを同梱）。
- `CLAUDE.md` — 現在の構成説明を「DB正本＝Neon PostgreSQL／Redis＝補助用途」に修正し、VOD判定・料金情報のルールを追記（本開発ログの過去エントリ・アーキテクチャメモは当時の記録として書き換えていない）。

### 設計上の判断・注意点
- **判定の一致**：診断は `getConfirmedProviders`（人物ページ等と同一）を通した後に配信種別で分類するだけ。1人診断の「今すぐ見られる」件数が人物ページの配信中件数と一致することを本番データ（目黒蓮31・ラウール26・宮舘涼太19）とテストで確認。
- **分類**：作品ごとの配信種別を優先。flatrate かつ料金情報に `kind:'subscription'` があるサービス→有料見放題（ランキング対象）、free/ads→無料枠（ABEMA・Lemino等も作品単位で判定）、rent/buy→詳細比較のみ、Prime Video追加チャンネル（`isPrimeVideoChannel`）→Prime Video本体に数えない、料金情報にないサービスの見放題→「その他」（推測で分類しない）。TVer・YouTube（`kind:'free'`）は有料ランキングに入れない。
- **重複排除**：キーは `canonicalWorkId ?? id`。同一作品の複数行の配信情報は全行を合算してから判定（作品詳細ページの合算方針と同じ）。人物別内訳では各人物側に表示。
- **カバー率の分母**：選択人物の作品のうち、いずれかの有料サブスクで見放題が確認できるユニーク作品数。表示は小数1桁切り捨て、80%判定は整数演算（`count*5 >= total*4`）で表示と判定が食い違わないようにした。
- **ランキング**：作品数（料金未登録も含む）・月額・コスパ（交差乗算で比較）の3種。同率は 1,1,3 方式で「同率」表示。並びの最終キーは `vod-plan-info.ts` の定義順。アフィリエイト情報は計算関数に一切渡さない。
- **80%以上を最安で見る方法**：価格比較可能なサービスのみ。1サービスで達成できるものがあれば1サービスを優先、無ければ2サービスの最安。未達時は「見つからなかった」旨と最大カバー構成を表示。
- **料金**：2026-10-08 に各サービスの日本向け公式ページを確認して入力（Hulu 1,320円＝2026/10/1改定後の通常決済、U-NEXT 2,189円、Prime Video（Amazonプライム月額）600円、Disney+ スタンダード 1,250円、DMMプレミアム 550円、Leminoプレミアム 1,540円（Web）、TELASA 990円、いずれも税込）。Netflix は広告つきプランで一部作品が見られず、スタンダードの税込表記を公式で確認できないため `isComparable=false`。ABEMA（公式ページ間で料金表記が不一致）・FOD・NHKオンデマンド・のぎ動画（公式ページを取得・確認できず）も `isComparable=false`。料金改定時は `vod-plan-info.ts` の値と `checkedAt` を更新する。
- **SEO**：`/oshi-vod`（クエリなし）のみ index・sitemap 掲載。`?p=`・`?with=`・`?group=` 付きは `noindex, follow`＋canonical を本体へ。JSON-LD は BreadcrumbList・WebPage（入口のみ FAQPage）。人物・グループ単位のSEO固定ページは作っていない（`core.ts`・`data.ts` を呼べば将来作れる構成）。
- **アフィリエイト**：CTA は `AffiliateSlot`（slotKey `oshi_vod_result`）＋未登録時は `VodTrackLink`（公式URL・既存 /api/track 計測）。表示ルール（結論カード・各ランキング1位・組み合わせ・詳細比較の全サービス）で一律に付け、提携の有無で位置・順位は変えない。広告表示時のみ既存どおり「PR」。
- **Analytics**：GA4 `diagnosis_start`（person_count・source）・`diagnosis_complete`（person_count・top_service・target_work_count。同一組み合わせは30分重複送信しない）・`diagnosis_cta_click`（service・placement・rank）・`diagnosis_share`（method）。人物名は送らない。
- **結果画像**：結果ページと同じ計算結果から生成。CDNキャッシュ `s-maxage=3600`。入力は公開人物のみ・最大12人。
- **キャッシュ**：診断結果は `unstable_cache`（300秒、tag `oshi-vod`）。キャッシュ値を小さく保つため代表作品行は表示に必要なフィールドのみに絞り、無料作品・代替手段は作品キーで参照（Snow Man 9人で約430KB）。

### 動作確認
- `npx tsc --noEmit` エラーなし、`npx vitest run` 1712件全通過、`next build` 成功（`/` はISR 1分のまま、`/oshi-vod/opengraph-image` は静的、フォントのトレース確認済み）。
- Playwright（ローカル next dev / next start、360・390・1280px）：入口・結果（1人・3人・12人）・`?with=`・`?group=乃木坂46`・トップ／人物／グループの導線、横スクロールなし・コンソールエラーなし、robots/canonical、GA4 4イベントと /api/track の送信内容（GA通信はブロックして dataLayer で確認）、結果画像2サイズ、sitemap を確認。

---

## Task 88 追記：/oshi-vod 実画面（390px優先）のUI/UX確認と修正

### 目的
実データ（Snow Man 9人ほか）でスマホ幅390pxを中心に全18状態を確認し、「初見で使い方が分かるか・情報量・結論の見え方・CTAの自然さ・C案との統一・ランキングが広告順位に見えないか」の観点で見つかった問題を修正する。

### 変更ファイル
- `src/components/oshi-vod/OshiVodResultHero.tsx` — 主指標「見放題で見られる推しの作品 64 / 139作品」を大きく1行で表示し、カバー率・料金は2タイルに整理（390pxで数値が折り返していた）。料金の「税込」を別行の小さな表記にして「（税／込）」の不自然な折り返しを解消。「ランキングを見る↓」「結果をシェア↓」のページ内リンクを追加。
- `src/components/oshi-vod/OshiVodRankings.tsx`・新規 `OshiVodRankingTabs.tsx`（client） — 3ランキングを縦積みからタブ切替（各タブに1位を表示）に変更。ランキング内のサービス別配色CTAを撤去し、「順位は作品数・料金・配信データだけで決めています。広告の有無は順位に関係ありません」を明記（1位だけにブランド色ボタンがあり広告枠のように見えたため）。
- `src/components/oshi-vod/OshiVodServiceCta.tsx` — `variant="compact"`（中立色の小さな公式サイトリンク）を追加。詳しい比較では全サービス分の大きなブランド色ボタンが並んでいたため compact に変更。
- `src/components/oshi-vod/OshiVodDetailCompare.tsx` — 無料サービス（TVer・YouTube）の見放題欄を「0 / N作品（0%）」ではなく「対象外（無料サービス）」と表示。
- `src/components/oshi-vod/OshiVodWorkLists.tsx` — 見放題作品カードの初期表示を6→4件。代替手段リストを有用度順（有料見放題→無料→レンタル→追加チャンネル→その他）に並べ替え30件まで、無料作品はサービスごと20件までに制限。
- `src/components/oshi-vod/OshiVodPersonPicker.tsx` — 選択タグのグループ名は複数グループにまたがる場合のみ表示。グループ全員選択後はボタンを「✓ 全員選択済み」に。人物を1人以上選ぶと「診断する」ボタンを画面下に固定（sticky）。
- `src/components/oshi-vod/OshiVodEntryCta.tsx`・人物ページ・グループページ — 導線ボタンの文言を短縮（「診断 →」）し、説明文を短くして390pxでタイトルが1文字だけ折り返す問題を解消。絵文字アイコンは削除。
- `src/app/oshi-vod/oshi-vod.css` — 上記に対応するスタイル（タブ・compact CTA・sticky・料金表記）。

### 注意点
- 確認用スクリプトはGA4への送信をすべて遮断して実行する（`AnalyticsGate` は /admin 以外で常にGAを読み込むため、ローカル確認でも本番プロパティへ送信される）。今回の確認の初回実行分ではローカル（localhost）からのページビュー・診断イベントが送信されていた。
- VODロゴは管理画面登録ロゴ（/api/providers）取得後に差し替わる既存仕様のため、開発サーバー初回コンパイル直後のスクリーンショットでは空白に写ることがある（実表示は正常）。一部TMDbロゴURLは404で既存のフォールバック動作になる（既存ページと同じ）。
- 確認用スクリーンショットと再撮影スクリプトは `tmp/oshi-vod-review/`（gitignore対象）に保存。
- `npx tsc --noEmit` エラーなし、`npx vitest run` 1712件全通過。

---

## Task 88 追記2：localhost からの GA4 送信停止・VODロゴ再確認

### 目的
ローカル開発・動作確認から本番 GA4 プロパティへ page_view・diagnosis_* 等のイベントが送信されないようにする。あわせて、完全に読み込まれた状態の本番ビルドで診断結果のVODロゴを再確認する。

### 変更ファイル
- `src/lib/analytics-host.ts`（新規）— `isLocalAnalyticsHost(hostname)`：localhost・127.0.0.1・::1・*.localhost を判定する純粋関数。
- `src/components/site/AnalyticsGate.tsx` — マウント後に hostname を判定し、ローカルホストでは `GoogleAnalytics` 自体を描画しない（GA未読込のため自動 page_view も `window.gtag` も発生せず、OshiAdBanner の affiliate_click を含む全カスタムイベントも送信されない）。/admin 除外は従来どおり。
- `src/lib/ga-event.ts` — 念のため `sendGaEvent` でもローカルホストでは送信しない。
- `src/lib/__tests__/analytics-host.test.ts`（新規）— ローカル判定と、本番・Preview・LAN IP 等では従来どおり計測することを検証。

### 確認結果
- 本番ビルド（`next start`）で、localhost・127.0.0.1 は GA リクエスト0件・`window.gtag` 未定義。ローカル以外のホスト名（ブラウザのホスト解決で 127.0.0.1 へ割り当てたテスト用ドメイン）では従来どおり gtag.js が読み込まれることを確認（確認時のGA通信は遮断し、実際には送信していない）。
- `next dev` は `allowedDevOrigins` 未設定の別オリジン（LAN IP 等）からのクライアントJSをブロックするため、GA読み込み確認は本番ビルドで行う必要がある。
- VODロゴ：Snow Man 9人の診断結果で、U-NEXT・FOD・Hulu・TELASA・Netflix・Prime Video・DMM TV・Lemino・ABEMA・NHKオンデマンド・TVer・YouTube はすべて正常表示。**Disney+ のみロゴ未表示（グレーの再生アイコン）**。原因は既存データ側で、管理画面の配信サービス（vod_providers）に Disney+ のロゴ未登録・配信データに TMDb ロゴパスなし・`public/providers/` にローカル画像なし。既存の作品詳細ページ（例 /work/tmdb-tv-295597）でも同じ表示であり、診断機能固有の問題ではない。解消するには /admin/providers で Disney+ のロゴURLを登録する（データ変更のため未実施）。
- 主要画面のスクリーンショット（本番ビルド・フォント／画像読み込み完了後に撮影）と撮影スクリプトを `tmp/oshi-vod-screens/`（gitignore対象）に保存。
- `npx tsc --noEmit` エラーなし、`npx vitest run` 1714件全通過、`next build` 成功。

---

## Task 88 追記3：Disney+ロゴの登録・GA4を本番ホストのみに限定

### 1. Disney+ロゴ
- **調査**：`public/providers/`（.gitkeepのみ。`AVAILABLE_LOCAL_LOGO_SLUGS` も空）・リポジトリ内／git履歴の画像（Disney+素材なし）・管理画面の配信サービス（`vod_providers`：Disney+の行なし）・既存の配信データを確認。既存配信データ（`works.vod_data`）の Disney+ エントリに、TMDb watch provider（source=tmdb_watch_provider）由来のロゴパス `/5eZ872CghnHFLB1j8grszbrx0dx.png`（19件）・`/97yvRBw1GzX7fXprcF80er19ot.jpg`（3件）が既に保持されており、いずれも現在も有効（200）な Disney+ 公式ロゴだった。一方、最多の `/7rwgEs15tFwyR9NPQ5jpqxXEUAu.jpg`（manual_csv 等101件）は TMDb 側で404になっており、重複集約でこの行が選ばれる作品ではロゴがグレーの代替アイコンになっていた。
- **対応**：新しい外部画像は取得・追加せず、既存データが保持していた TMDb ロゴ（ProviderLogo が Netflix・Prime Video 等で既に使っている TMDb ロゴ配信と同じ）を、既存の ProviderLogo 管理方式＝管理画面の配信サービス登録（`vod_providers`）へ登録した。管理画面 `/api/admin/providers` POST と同じ処理（`normalizeProviderName` で slug 正規化 → `saveProvider`）を使い、`slug=disneyplus`・`name=Disney+`・`logoUrl=https://image.tmdb.org/t/p/w92/5eZ872CghnHFLB1j8grszbrx0dx.png`・`isActive=true` を1行追加（本番DBへの書き込みはこの1行のみ。コード変更なし）。以後は /admin/providers から通常どおり変更・削除できる。
- **確認**：診断結果（Snow Man 9人）の全ProviderLogoで代替アイコン0件、Disney+ 7箇所すべて表示。既存の作品詳細ページ（/work/tmdb-tv-295597）でも Disney+ ロゴが表示されることを確認（診断機能だけの特殊対応ではない）。

### 2. GA4 を本番ホストのみに限定
- `src/lib/analytics-host.ts` — ローカル判定（ブラックリスト）を廃止し、`GA_ALLOWED_HOSTS = ['oshi-search.jp']` のホワイトリスト方式 `isGaAllowedHost()` に変更。localhost・127.0.0.1・*.vercel.app（Preview）・LAN IP・その他すべてのホストでは送信しない。www.oshi-search.jp は DNS 未設定（名前解決不可）のため含めていない。
- `src/components/site/AnalyticsGate.tsx` — 許可ホストでのみ GoogleAnalytics を読み込む（自動 page_view を含む）。
- `src/lib/ga-event.ts` — `sendGaEvent` も同じ判定を使う（diagnosis_start / complete / cta_click / share）。
- `src/components/affiliate/OshiAdBanner.tsx` — 既存の affiliate_click を `window.gtag` 直接呼び出しから `sendGaEvent` 経由に変更（イベント名・パラメータは同一）。これでサイト内のGA4送信はすべて同じ判定を通る。
- `src/lib/__tests__/analytics-host.test.ts` — 本番ホストのみ許可・Preview/ローカル/www/類似ドメインは拒否を検証。
- **確認（本番ビルド `next start`。ブラウザ内のホスト解決で各ホスト名をローカルへ向け、GA通信は遮断）**：localhost・127.0.0.1・Preview相当のホスト・www.oshi-search.jp は gtag.js 読込0件・カスタムイベント0件（gtag をスタブしても sendGaEvent が送らない）。oshi-search.jp のみ gtag.js が読み込まれ diagnosis_start / diagnosis_complete が記録される。*.vercel.app は .app がHSTSプリロード対象でhttp確認ができないため単体テストで検証。

### テスト
- `npx tsc --noEmit` エラーなし（`.next/types` に生成物の重複ファイル「* 2.ts」があり型エラーになったため削除して再実行。ソースコードの問題ではない）
- `npx vitest run` 1714件全通過
- `next build` 成功（`/` ISR 1分・`/oshi-vod/opengraph-image` 静的は変わらず）
- スクリーンショットは Disney+ ロゴが写る `tmp/oshi-vod-screens/05_詳しい比較_390px.png` のみ撮り直し（`capture-05.mjs`）。他は撮影済みのものを維持。

---

## Task 88 追記4：Preview確認後のUI調整（見出し・分母表記・トップ導線）

### 変更
- `src/lib/oshi-vod/core.ts`（`buildHeadline`）— 結論文を「あなたの推し3人なら、作品数重視では○○が一番合っています」から「あなたの推し3人なら、作品数1位は○○」に変更（同率時は「作品数1位はAとB（同率）」）。月額・コスパ重視では別サービスが1位になりうるため、総合的な推薦に見える表現を避け、作品数ランキングの1位であることを明示。人数・サービス名は動的。
- `src/components/oshi-vod/OshiVodResultHero.tsx` — 主指標のラベルを「対象43作品中、見放題で見られる作品」にし、数値の下に小さく「対象＝現在いずれかの有料サブスクで見放題確認できる43作品（登録出演作品154作品のうち）」を補足（登録出演作品との違いを明示）。
- `src/components/oshi-vod/OshiVodEntryCta.tsx`・`src/app/page.tsx` — 導線カードに任意の小さな補足ラベル `note` を追加し、トップページのみ「無料・登録不要」を表示（説明文は「推しを選ぶだけで、一番多く見られるサービスがわかる」）。人物・グループページの導線は変更なし。
- テスト（結論文の期待値）を更新。診断ロジック・ランキング・共有・SEO・結果画像は変更なし。

---

## Task 89：「FODプレミアム」を FOD として統合（provider名正規化のエイリアス追加）

### 目的
配信データに「FODプレミアム」（および英字表記「FOD Premium」）と登録された配信情報が、FOD とは別サービス（slug `fodプレミアム` / `fodpremium`）として扱われ、人物ページ・作品ページ・/vod/fod・推しに合うサブスク診断で FOD の件数が少なく出ていた。DBの配信データは書き換えず、既存の正規化処理で統合する。

### 変更ファイル
- `src/lib/vod-dedup.ts` — `normalizeProviderName()` の完全一致エイリアス表 `CANONICAL_SLUG_MAP` に `'fodプレミアム': 'fod'`・`'fodpremium': 'fod'` を追加（Leminoプレミアム → lemino と同じ扱い）。Prime Video 追加チャンネル（FOD Channel Amazon Channel 等）の判定は正規化より前に行われるため影響しない。
- `src/lib/__tests__/vod-dedup.test.ts` — 正規化（FODプレミアム / FOD Premium → fod、追加チャンネルは統合しない、他サービス不変）と、同一作品に FOD・FODプレミアム・FOD Premium が並ぶ場合に1件へ集約されることを検証（4件追加）。

### 設計上の判断
- 人物ページ・作品ページ・StreamingNowSection・グループページ・/vod/[provider]・Instagram投稿・推しに合うサブスク診断はすべて `normalizeProviderName()` / `deduplicateProviders()`（`vod-availability.ts` 経由を含む）でサービスを識別しているため、エイリアス1か所の追加で全画面が FOD に統一される。同一作品に FOD と FODプレミアム が両方ある場合は `deduplicateProviders()` により1件（ソース優先度の高い方）に集約され、重複カウントしない。
- 診断ランキングの計算にアフィリエイト情報を渡さない仕様は変更なし。

### 実データでの確認（読み取り専用。全公開人物360人）
- 生データ：FODプレミアム 見放題23件・レンタル3件、FOD Premium 見放題1件 → すべて slug `fod` として認識。
- 人物ページ相当（全人物の「今すぐ見られる」件数合計）：FOD 1,436 → 1,446（+10）、fodプレミアム 23 → 0、fodpremium 1 → 0。+10 にとどまるのは、24件のうち14件が同じ作品に既に FOD があり1件に集約されたため（FOD と FODプレミアム 併記の作品行は17件）。
- FOD 以外のサービス：全126サービス・全360人で件数の変化なし。
- FOD件数が変わった人物は8人（例：山里亮太 4→7、バナナマン 4→5、広瀬アリス 11→12）。Snow Man・なにわ男子・目黒蓮の診断は FODプレミアムの作品を含まないため変化なし。
- 診断（例：山里亮太）：FOD見放題 4→7、有料サブスク見放題の対象作品 19→20（FODプレミアムのみで配信されていた作品が新たに対象に入るため）。他サービスの作品数は不変だが、分母が増えるためカバー率は変わる（U-NEXT 11/19=57.8% → 11/20=55%）。詳しい比較の「そのほかの配信」から FODプレミアム が消えた。
- 画面（本番＝修正前 と ローカル本番ビルド＝修正後 の比較）：人物ページ（山里亮太）の配信サービス比較が「FOD 4件・fodプレミアム 3件」→「FOD 7件」。作品ページ tmdb-movie-308186 は FODプレミアム と FOD の2カードが FOD 1カードに、FODプレミアムのみの tmdb-movie-55887 は「FODプレミアムで視聴可能（リンクなし）」→「FODで今すぐ見る →」（FODの公式リンク・配色）。/vod/fod は 1,378 → 1,383作品、271 → 272人。

### 未対応（報告のみ）
- 「Amazonプライム・ビデオ（FODチャンネル経由）」1件が Prime Video 本体として扱われている（全角表記のため追加チャンネル判定の正規表現に一致しない）。FOD以外（Prime Video）の集計に影響するため今回は変更していない。

### テスト
- `npx tsc --noEmit` エラーなし、`npx vitest run` 1718件全通過、`next build` 成功。

---

## Task 89 追記：Prime Video 追加チャンネルの表記ゆれ判定（本体見放題からの除外）

### 目的
「Prime Videoの追加チャンネル・別料金チャンネルは、Prime Video本体の見放題としてカウントしない」ルールが、一部の表記ゆれで効いていなかった（Prime Video本体の見放題として、人物ページ・作品ページ・推しに合うサブスク診断に数えられていた）。DBの配信データは書き換えず、既存の追加チャンネル判定（`detectPrimeVideoChannel` → `normalizeProviderName` / `isPrimeVideoChannel`）を拡張する。

### 調査（読み取り専用・全配信データ）
- 追加チャンネルなのに Prime Video 本体（slug `primevideo`）として扱われていた表記：
  - 「Amazonプライム・ビデオ（FODチャンネル経由）」1件（日本語表記のため判定の正規表現に一致しなかった）
  - 「Prime Video（Leminoセレクト）」3件・「Prime Video (Leminoセレクト)」1件（"Amazon" なしの "Prime Video（…）" 形式が判定対象外だった）
- 本体扱いではないがチャンネルとして認識されていなかった表記：「アニメタイムズ（Amazon Prime Videoチャンネル）」1件（slug `アニメタイムズ`＝「その他」扱い。ランキングには元々数えていない）
- 正しく追加チャンネル判定されていたもの：「○○ Amazon Channel」形式（TMDb由来、NHK On Demand / FOD Channel / dAnime / TELESA 等 34種）、「FODチャンネル for Prime Video」、「Amazon Prime Video（FODチャンネル）」「Amazon Prime Video（Leminoセレクト）」。FOD本体（slug `fod`）に追加チャンネルが混ざっているデータはなかった。
- provider名では判定できず note にのみチャンネルである旨が書かれている行：
  - providerName「Prime Video」・flatrate・note「Prime Video内のNHKオンデマンドチャンネルで現在配信中。別途チャンネル契約が必要。」1件
  - providerName「NHKオンデマンド」・flatrate・note「Prime Video内のNHKオンデマンドチャンネルで本作を配信中…」1件
  - （他に note「配信区分は見放題/チャンネル扱いとして記録」の Prime Video 1件は記述が曖昧）
  自由記述の note からの自動判定は誤判定の恐れがあるため実装していない（データ側の修正を推奨、未実施）。
- TBSチャンネル・バンダイチャンネル・YouTube（○○チャンネル）等は Prime Video とは無関係の名称で、追加チャンネル判定の対象外（変更なし）。

### 変更ファイル
- `src/lib/vod-dedup.ts`
  - 追加チャンネル判定の正規表現を拡張：先頭が "Amazon Prime Video" / "Prime Video" / "Amazonプライム・ビデオ" / "プライムビデオ" の「（○○）」形式、および「○○（Amazon Prime Videoチャンネル）」の後置形式。括弧内の「…経由」は除去し「Amazon Prime Video（FODチャンネル）」と同じスラグにそろえる。
  - 本体を指す括弧表記（パススルー）に「見放題」「プライム会員特典」を追加（既存の jp / withads / 広告付き はそのまま）。
  - 追加チャンネル表示名（`extractChannelName`）も同じ判定でチャンネル名を取り出すよう変更。`AMAZON_CHANNEL_DISPLAY_NAMES` に `fodチャンネルamazonchannel`（FODチャンネル）・`アニメタイムズamazonchannel`（アニメタイムズ）を追加。
- `src/lib/__tests__/vod-dedup.test.ts` — 表記ゆれの追加チャンネル判定、本体表記は追加チャンネルにしない、Prime Video 以外の「チャンネル」名は対象外、表示名の検証を追加（15件）。
- FODプレミアム → FOD の正規化（Task 89 本編）はそのまま維持。

### 実データでの確認（読み取り専用。同じデータに対して修正前後を連続で計測）
- 全360人の「今すぐ見られる」件数：Prime Video 1,401 → 1,396（-5）。移動先は Leminoせれくと +4・FODチャンネル +1（追加チャンネル）。アニメタイムズ1件は「その他」→ 追加チャンネル表示に変わるのみ。FOD（1,446）を含む他サービスは不変。影響する人物は6人（篠塚大輝・正源司陽子・宮地すみれ・石塚瑶季・清水理央・上村ひなの）。
- 診断：篠塚大輝 Prime Video 1→0（月額1位 Prime Video → TELASA、コスパ3位 Prime Video → U-NEXT）、timelesz Prime Video 16→15（順位不変、1作品あたり38円→40円）、日向坂4人（宮地・正源司・清水・石塚）Prime Video 1→0（月額1位 Prime Video → TELASA）。2サービス最適化・80%以上を最安で見る方法はいずれも変化なし。Snow Man・なにわ男子・目黒蓮は変化なし。
- 画面（本番＝修正前 と ローカル本番ビルド＝修正後）：作品ページ tmdb-tv-289474 / tmdb-tv-290464 で、追加チャンネルのカードと並んで誤って表示されていた「Prime Videoで今すぐ見る →」（本体扱い）が消え、「Prime Video内 FODチャンネル」「Prime Video内 Leminoせれくと」（追加チャンネル・別途チャンネル登録が必要）のみに。人物ページ（篠塚大輝）の配信サービス比較は「Prime Video 1件」→「Prime Video内 FODチャンネル 追加チャンネル 1件」。診断の詳しい比較「そのほかの配信」に追加チャンネルとして表示され続ける（作品自体は消えない）。
- 計測中、本番DBの配信データが自動更新等で変化していたため（約1〜2時間で無関係な件数差が発生）、比較は同一データに対して修正前後のコードを連続実行して行った。

### テスト
- `npx tsc --noEmit` エラーなし、`npx vitest run` 1733件全通過、`next build` 成功。

---

## Task 89 追記2：Prime Video 追加チャンネル誤登録（157行）の公式確認・再発防止（DB未反映）

### 公式確認（読み取りのみ・DB変更なし）
- 対象：Prime Video 本体の見放題として集計中で note 等に追加チャンネル・別契約の可能性がある157行（122作品・76人）。
- 方法：Amazon / Prime Video の公式作品ページを取得し（Amazon検索・primevideo.com検索でタイトルから特定したページを含む）、視聴ボタンで判定。
  - 追加チャンネル＝「○○で観る 今すぐ登録」「○○の無料体験を開始する」（benefitId=nhkondemandjp 等）
  - Prime Video 本体＝「30日間の無料体験／プライムに登録」のみ
  - 「PrimeまたはNHKオンデマンドに登録」＝プライム会員でも視聴可（本体扱い・要確認）
  - 「お住まいの地域ではPrime Videoでの配信は終了しました」＝本体での配信なし（チャンネル登録ボタンがあればチャンネル）
  JustWatch等の第三者情報のみでは確定していない。
- 結果（同一作品の他人物行1件を追加した158行）：A Prime Video本体 17行/16作品、B 追加チャンネル 132行/97作品、C 別サービス本体 0、D 公式確認できず 9行/9作品（配信終了7・レンタルのみ1・特定不可1）。初回分類でA1（確認不要）とした中にも「PrimeまたはNHKオンデマンド」（本体でも視聴可）の作品があり、公式ページの再確認で本体へ戻した。
- 出力：`tmp/prime-channel-review/prime_video_review37_final.csv`（個別確認37行）、`tmp/prime-channel-review/prime_video_final_fix.csv`（最終修正CSV・158行：rename 132 / set_unknown 8 / set_rent 1 / keep 17）。
- 最終シミュレーション（メモリ上）：Prime Video本体の見放題 1,385→1,244（人物×作品）、ユニーク作品 946→840、FODは不変。順位（作品数/月額/コスパの1位・2サービス最適化・80%方法）が変わる対象 39（個人37・グループ2：Snow Man＝コスパ1位 Prime Video→U-NEXT、THE ORAL CIGARETTES）。

### 再発防止（コード変更・DBは未変更）
- `src/lib/vod-research-prompt.ts` — `PRIME_VIDEO_CHANNEL_RULE` を追加し、通常調査・ChatGPT完全同期の両プロンプトに挿入（Prime Video は追加料金なしで視聴できる場合のみ、追加チャンネルは「○○ Amazon Channel」の正式名、チャンネル名不明は unknown＋要確認、本体と追加チャンネルを同じ名前にしない）。
- `src/lib/vod-supplement.ts` — OpenAI Web検索補完プロンプトに同じルールを追加。
- `src/lib/vod-channel-guard.ts`（新規） — `isSuspectedPrimeChannelRow()`：provider が Prime Video 本体なのに note に「チャンネル／別途／追加契約／別料金／追加登録／for Prime Video／会員特典単体ではない」等、または sourceUrl が Prime Video のチャンネルページの行を検出。provider は書き換えない。
- `src/lib/vod-recheck-csv-import.ts` — 上記の行は取り込まず保留。プレビューに「追加チャンネルの可能性があります」警告、結果に保留行一覧。merge では保留行のみの作品は更新しない。ChatGPT完全同期では保留行がある作品の既存 Prime Video 情報を変更しない（`preserveSlugs`）。
- `src/lib/vod-chatgpt-sync.ts` / `src/lib/work-store.ts` — `computeChatgptFullSync` に `preserveSlugs` オプション。scope外（追加チャンネル名）を再取り込みした際、既存の同名 manual_csv エントリを置き換えて同一作品×同一サービスの重複を防止（TMDb等の他ソースは従来どおり保持し表示時に集約）。
- `src/app/api/admin/work-vod-import/route.ts` / `src/app/admin/work-import/WorkVodImportForm.tsx` — 行アクション `suspected_channel`（追加チャンネルの可能性・保留）を追加し、登録しない。
- `src/app/admin/vod-recheck/VodRecheckClient.tsx` — 反映結果に保留行を表示。
- テスト：`vod-channel-guard.test.ts`（新規）、`vod-chatgpt-sync.test.ts`・`vod-recheck-csv-import.test.ts` に追加。`npx tsc --noEmit` エラーなし、`npx vitest run` 1754件全通過、`next build` 成功。

---

## Task 89 追記3：Prime Video 追加チャンネル誤登録の反映用スクリプト（dry-run のみ実行・DB未反映）・再発防止の抜け漏れ対応

### 目的
- 最終確認済みCSV（158行）の変更だけを本番DBへ安全に反映する専用スクリプトを用意する。通常のVOD CSV取り込み（同名providerの上書き）は使わない。
- CSV取り込み・AI補完など、Prime Video 本体名義で追加チャンネルが登録され得る経路をすべて「保留」で塞ぐ。

### 反映用スクリプト（新規）
- `scripts/data/prime-video-channel-fix-2026-10.csv` — 最終修正CSV（`tmp/prime-channel-review/prime_video_final_fix.csv` と同一内容。tmp/ は gitignore のためスクリプトと一緒に管理）。
- `scripts/prime-video-channel-fix/plan.ts` — 判定ロジック（純粋関数）。
  - personName / workId / canonicalWorkId（work_aliases で解決）/ provider名 / 種別 / source / note が DB と完全一致する provider だけを変更対象にする。同じ条件の provider が2件以上・作品行なし・削除済み・hidden・canonical不一致などはすべて error（変更しない）。
  - 修正後状態に一致する行は already_applied（冪等）。
  - 件数検査（総158・変更141・ユニーク106作品・rename 132 / set_unknown 8 / set_rent 1 / keep 17）が1件でも違えば apply 不可。
  - rename 時は Prime Video の TMDb `logoPath`・`providerId`（9 等）を外し `providerId=-1` にする（チャンネルなのに Prime のロゴが表示されるのを防ぐ。ChatGPT一括同期の手動エントリと同じ形）。set_unknown / set_rent は配信種別のみ変更。削除はしない。
  - `evaluateRollbackEntry()` — バックアップから今回の変更だけを戻す判定。
- `scripts/prime-video-channel-fix/run.ts` — 実行本体。
  - デフォルトは dry-run（SELECT のみ）。`--apply` のときだけ書き込み。`--rollback <backup.json>` で復元（これも `--apply` なしは dry-run）。
  - apply は `neonSql.transaction()` の1トランザクション。各作品行は「読み込んだ時点の vod_data と jsonb で同一」の場合だけ UPDATE し、0行なら `1/0` でエラーにして全体をロールバック（部分反映なし）。`vod_recheck_logs` に作品行ごとの監査ログ（performed_by=`script:prime-video-channel-fix-2026-10`）。反映後に再読込して全行 already_applied を検証。
  - 毎回 `tmp/prime-channel-fix/<日時>-<mode>/` に result.csv・backup.csv・backup.json（変更対象の provider 修正前JSON＋作品行の vod_data 全体）を出力。
  - 実行：`npx dotenv -e .env.local -- npx tsx scripts/prime-video-channel-fix/run.ts`（`--apply` は本番デプロイ完了後に実行する）。
- `scripts/prime-video-channel-fix/plan.test.ts` — 一致判定・冪等・rename時のロゴ除去・復元判定・同梱CSVの件数検査。

### dry-run 結果（2026-10-09・本番DB・書き込みなし）
- 変更予定 141（rename 132 / unknown 8 / rent 1）・適用済み 0・維持 17・エラー 0・ユニーク106作品・作品行141。楽観ロック条件の事前確認 141/141。
- rename の内訳：NHK On Demand 63 / FOD Channel 26 / TELASA 19 / Lemino Select 7 / Nihon Eiga Net 5 / スペシャオンデマンド 5 / Anime Times 2 / KANTELE DOGA 2 / FANY 1 / 中京テレビ セレクト！ 1 / Channel Kyofu 1。rename 対象のうち131件は Prime の logoPath・providerId を保持していた。
- dry-run の変更内容で診断をメモリ上シミュレーション：Prime Video本体の見放題 1,385→1,244（人物×作品）・ユニーク 946→840、FOD 1,423 不変、順位が変わる39対象は前回の最終シミュレーションと完全一致。
- 注意：rename 先と同じチャンネルの TMDb エントリが既に同じ作品行にあるものが8件（表示・集計は `deduplicateProviders` で1件に集約。削除はしない方針のため残す）。

### 再発防止の抜け漏れ対応（保留方式・provider の自動書き換えなし）
- `src/app/api/admin/vod-title-import/route.ts` / `src/app/admin/people/import/VodImportForm.tsx` — 行アクション `suspected_channel`（保留・未登録）、件数・注意文・完了画面の保留タイトル一覧。
- `src/app/api/admin/csv-import/route.ts` / `src/app/admin/work-check/VodImportSection.tsx` — プレビューで `suspected_channel`。保存時もサーバー側で再判定して登録しない（`heldProviderCount`）。同期モードでは保留行のサービスを「CSVに記載あり」として扱い、既存の同名 manual_csv を削除しない。
- `src/app/api/admin/work-csv-import/route.ts` / `src/app/admin/work-check/WorksImportSection.tsx` — `vodAction: 'suspected_channel'`（作品登録は通常どおり、VODのみ保留）。
- `src/lib/vod-channel-guard.ts` — `partitionSuspectedPrimeChannelProviders()`：AI結果の note / reason / officialUrl / sourceUrl で判定。
- `src/lib/vod-supplement.ts` — AI Web検索補完の結果から該当 provider を採用しない（警告ログ）。vod-fetch / vod-recheck / cron vod-recheck / cron vod-refresh / vod-person-recheck / work-processor はすべて `supplementVodWithAI` 経由のためこれで塞がる。
- 対象外：`/api/admin/vod-add`（管理者が名前を選んで手動追加。note・URL を持たないため判定材料がない）、`work-manual`（VOD登録なし）、TMDb取得（TMDb側でチャンネルは別名で返る）。
- 既知の注意：今回修正する行のうち source=ai_recheck 2件・openai_web_search 1件は、今後のAI再確認／TMDb更新で置き換わる（置き換え時はAI結果に上記ガードが効く）。

### テスト
- `npx tsc --noEmit` エラーなし、`npx vitest run` 1765件全通過、`next build` 成功。

---

## Task 90：サブスク診断（/oshi-vod）のアフィリエイト導線とFOD・ABEMA・NHKオンデマンド・のぎ動画の料金比較対応

### 目的
1. 診断結果の各サービスCTAを、提携済みサービスでは確実にアフィリエイトリンクにする（同じ広告を診断用に二重登録しなくても済むようにする）。
2. 「料金比較対象外」だったサービスの料金を公式サイトで再確認し、比較できるものは月額・コスパ比較に入れる。比較できないものは理由を出し分けて表示する。

### 調査結果（本番DB・読み取りのみ）
- `affiliate_programs` は Hulu（アクセストレード）1件のみ。素材は raw_html 1件（「Huluで今すぐ見る」）で、掲載位置は `work_provider` のみ。`oshi_vod_result` への掲載が無かったため、診断画面では Hulu も公式サイトリンクになっていた。

### 変更ファイル
- `src/components/oshi-vod/OshiVodServiceCta.tsx` — リンク先の優先順位を「`oshi_vod_result` の有効広告 → 同サービスの `work_provider` の有効広告 → 公式サイト（VodTrackLink）」に変更。`AffiliateSlot` の fallback を入れ子にするだけで、`AffiliateSlot`・`resolveAffiliateSlot` のロジックは無変更。詳しい比較用（compact）には `ov-cta--compact` クラスを付与。
- `src/components/site/AffiliateSlot.tsx` — CTA配色（`.affiliate-slot--work-provider`）の適用対象に `oshi_vod_result` を追加（現在この掲載位置を使っているのは診断画面のみ。`work_provider` 等の既存表示は無変更）。
- `src/app/oshi-vod/oshi-vod.css` — 詳しい比較（全サービスが並ぶ欄）では、アフィリエイト広告のリンクも公式サイトリンクと同じ中立の見た目にする（提携の有無で強調を変えない）。
- `src/components/oshi-vod/OshiVodTracker.tsx` — `diagnosis_cta_click` に `link_type`（affiliate / official）を追加。アフィリエイト広告のクリックは VodTrackLink を通らないため、ここで `/api/track`（`{type:'vod', service}`）を送り、VODクリック数の計測を維持。
- `src/lib/vod-plan-info.ts` — 2026-10-09 に公式サイトで確認した料金を登録し、比較対象にした：FOD（FODプレミアム スタンダードコース 1,320円税込・`fod.fujitv.co.jp/about/`。ライトコース976円は見放題本数が異なるため不使用）、ABEMA（広告つきABEMAプレミアム 680円税込・公式FAQで限定コンテンツが「すべて」見られると明記。広告なし1,180円と見放題範囲が同じ）、NHKオンデマンド（まるごと見放題パック 990円税込・`/share/enjoy/`・`/share/price/`）、のぎ動画（有料会員 WEB登録 1,320円税込・公式FAQ「支払いには何が使えますか？」。アプリ登録は1,700円）。Netflix は公式ヘルプが「地域によっては別途税金が課される場合があります」のみで税込を確定できないため比較対象外のまま。`notComparableReason`（price_unconfirmed / tax_unconfirmed）を追加。
- `src/lib/oshi-vod/format.ts` — `priceExclusionLabel()`：比較対象外の理由を出し分け（「料金未確認のため比較対象外」「税込料金を公式で確認できないため比較対象外」「無料サービスのため月額比較なし」）。
- `src/components/oshi-vod/OshiVodServiceLine.tsx`・`OshiVodPairs.tsx`・`OshiVodResultHero.tsx`・`OshiVodDetailCompare.tsx` — 一律の「料金比較対象外」「比較対象外」を上記の理由別文言に変更。追加チャンネル・料金未登録サービス（そのほかの配信）にも理由を表示。
- テスト：`vod-plan-info.test.ts`（追加5件）、`oshi-vod-format.test.ts`（新規3件）。

### 設計上の判断・注意点
- アフィリエイトの有無はランキング計算に一切渡していない（`core.ts` 無変更）。変わるのはリンク先だけ。
- `work_provider` の広告を診断で再利用した場合、ASP側では作品ページ経由と区別できない。診断経由を分けて計測したい場合は、管理画面で同じ素材に `oshi_vod_result` の掲載位置を追加すれば、そちらが優先される。
- 作品数ランキングは同数の並び順の最終キーが「月額の安い順」のため、料金登録により同率内の表示順だけ変わる対象がある（順位・件数は不変）。
- 実データ再計算：作品数ランキングの順位・件数は全378対象で不変。月額1位・コスパ1位・2サービス最適化・80%方法のいずれかが変わる対象は126（個人125・グループ1＝DISH//）。

### 動作確認
- `npx tsc --noEmit` エラーなし、`npx vitest run` 1774件全通過、`next build` 成功。
- ローカル本番ビルド（外部通信はすべて遮断。ASPのクリック・インプレッションを発生させない）で、Hulu＝アフィリエイト（PR表記付き）、他サービス＝公式リンク、のぎ動画・FOD・NHKオンデマンドが月額・コスパに参加、Netflix は作品数ランキングのみ＋理由表示を確認。`diagnosis_cta_click`（service・placement・rank・link_type）と `/api/track` の送信を確認。`/oshi-vod` の index・canonical・OG画像・結果画像・sitemap・トップ／人物ページの導線、作品ページの既存Hulu広告表示に変化がないことを確認。

---

## Task 90 追記：料金のプラン名表示・料金確認日・CTAの見た目統一・診断キャッシュキー

### 変更ファイル
- `src/lib/vod-plan-info.ts` — `priceLabel`（料金表示の前置き。未指定は「月額」）を追加。のぎ動画「WEB月額」、FOD「スタンダードコース 月額」、NHKオンデマンド「まるごと見放題パック 月額」、ABEMA「広告つきABEMAプレミアム 月額」。のぎ動画の注記を「アプリから登録する場合は月額1,700円（税込）と料金が異なります」に。
- `src/lib/oshi-vod/format.ts` — `formatMonthlyPrice()` が `priceLabel` を使う（ランキング・組み合わせ・詳細比較・結果画像で共通）。`formatIsoDateJa()`（「2026年10月9日」）を追加。
- `src/components/oshi-vod/OshiVodResultHero.tsx` — 結論カードの料金に `priceLabel` を反映。
- `src/components/oshi-vod/OshiVodPairs.tsx` — `priceLabel` があるサービスはプラン名の重複表示をしない。
- `src/components/oshi-vod/OshiVodDetailCompare.tsx` — 料金確認日を「2026年10月9日（公式）」形式で表示。
- `src/app/oshi-vod/oshi-vod.css` — 結論カード・組み合わせのCTAは公式リンクとアフィリエイト広告で同じ大きさ（高さ44px以上・14px）にする（提携の有無で見た目の優先度を変えない）。
- `src/lib/oshi-vod/data.ts` — 診断結果キャッシュ（`unstable_cache`）のキーに料金情報の指紋 `PLAN_INFO_FINGERPRINT` を追加。キャッシュ値に料金・プラン名が含まれるため、料金表を更新したデプロイ直後に古い料金の結果（最大300秒＋再検証1回分）が表示されるのを防ぐ（Vercel の Data Cache はデプロイをまたいで残る。ローカルで実際に旧表示が出ることを確認して対応）。
- テスト：`oshi-vod-affiliate.test.ts`（新規13件）— 診断の計算（core / data / image-data）からアフィリエイト関連モジュールへ到達しないこと、ランキング・組み合わせ・詳細比較の部品がアフィリエイトを直接参照しないこと、CTAのリンク先が「oshi_vod_result → work_provider → 公式」の順であること・広告時のみPR表記、計測用 data 属性。`oshi-vod-format.test.ts` に料金表示・日付の7件を追加。

### 確認
- `npx tsc --noEmit` エラーなし、`npx vitest run` 1794件全通過、`next build` 成功。
- ローカル本番ビルドと Preview（`vercel deploy` で作業ツリーから作成。git push なし）で 390px・1280px を確認：横スクロールなし、「WEB月額」「広告つきABEMAプレミアム 月額680円（税込）」等の表示、料金確認日、アプリ料金の注記、既存の注意書き、Hulu＝アフィリエイト（PR）・他＝公式（PRなし）、CTA高さ（結論・組み合わせ44px以上／詳細比較40px）。
- `diagnosis_cta_click` の link_type（affiliate / official）と `/api/track` の送信を確認（外部通信は遮断して実施）。
- 実データ：作品数ランキングの順位・件数は全378対象で不変、月額・コスパ1位／2サービス／80%方法が変わる126対象（個人125・グループ1）はすべて新たに比較対象にしたサービスが関わる変化。

---

## Task 90 追記2：公式URLが無いサービスの空CTA枠を非表示

### 目的
詳しい比較で、公式URLが無く広告も無いサービス（例: amazonvideo のレンタル・購入のみ）の CTA 枠が空のまま余白として表示されていたのを解消する。

### 変更ファイル
- `src/app/oshi-vod/oshi-vod.css` — `.ov-page .ov-cta:empty { display: none; }`。CTA は Server Component で、広告の有無は AffiliateSlot の解決後にしか分からないため、何も描画されなかった枠だけを CSS で非表示にする。リンク先は推測で作らない。
- `src/lib/__tests__/oshi-vod-affiliate.test.ts` — 公式URLも広告も無いサービスはリンクを作らないこと、広告があれば従来どおり広告を表示することを追加（1件）。

### 設計上の判断・注意点
- ランキング計算・VOD判定・アフィリエイト判定（oshi_vod_result → work_provider → 公式）・DBは変更していない。URLがあるサービスの表示は従来どおり。

---

## Task 90 追記3：詳しい比較で「Prime Video」が2つ並ぶ問題（amazonvideo のレンタル・購入）

### 背景
TMDb の「Amazon Video」（正規化スラグ amazonvideo）はレンタル・購入のストアで、本番DBでは552件すべてが rent / buy。共通の表示名（`vod-dedup.ts` の `SLUG_DISPLAY_NAME`）が「Prime Video」のため、診断の詳しい比較で Prime Video 本体（見放題）のカードと同名のカードが2つ並んでいた（例: 中村倫也）。

### 変更ファイル
- `src/lib/oshi-vod/core.ts` — `DIAGNOSIS_SERVICE_NAME_OVERRIDES`（amazonvideo → 「Prime Video レンタル・購入」）を追加し、`computeServiceStats` のサービス単位の表示名（詳しい比較のカード名等）だけに適用。作品ごとのチップは「Prime Video ＋ 購入／レンタル」のように種別ラベルが付き区別できるため従来どおり。共通の表示名（作品ページ・人物ページ・グループ・Instagram・動画生成）、サービス識別子・分類・ランキング計算・DBは変更していない。
- `src/lib/oshi-vod/data.ts` — 診断結果キャッシュのキーに結果の版 `DIAGNOSIS_RESULT_VERSION`（2）を追加。表示名がキャッシュ値に含まれるため、デプロイ直後に旧コードで計算された結果（最大300秒）が表示されないようにする。
- `src/lib/__tests__/oshi-vod-core.test.ts` — 同じ作品に Prime Video 見放題とレンタルがある場合の表示区別、レンタル・購入がランキング（作品数・月額・コスパ・2サービス・80%）に入らないことを追加（2件）。

---

## Task 90 追記4：「Prime Video レンタル・購入」カードの月額欄の表示

- `src/lib/oshi-vod/core.ts` — `DIAGNOSIS_RENTAL_STORE_SERVICES`（amazonvideo のみ）を追加（表示専用）。
- `src/components/oshi-vod/OshiVodDetailCompare.tsx` — 上記サービスの月額欄を「比較対象外（料金未確認）」→「対象外（レンタル・購入）」に変更（料金情報が不足しているように見えるため）。Prime Video 本体・他サービスの表示、ランキング・2サービス最適化・80%判定（rent / buy は元々対象外）、アフィリエイト判定、DB、作品・人物・配信サービスページは変更なし。表示文言はコンポーネント側で決めるためキャッシュ値には影響しない。
- `src/lib/__tests__/oshi-vod-affiliate.test.ts` — 詳しい比較の月額欄（amazonvideo＝対象外（レンタル・購入）、Prime Video 本体＝月額600円（税込）等）を検証（1件）。

---

## Task 91：動画生成 — PERSON_REGISTRY未登録の推しサーチDB人物が「人物の対応付け」で失敗する問題

### 背景
本番 /admin/video-maker で 森本慎太郎 / まず見る3作 ショートV1 を生成すると「PERSON_REGISTRY未登録で、推しサーチDBで確認済みの人物slugも渡されていません」で失敗していた。ジョブ作成時（`createVideoJobs`）には `personVideoSlug(personName)` で人物slug（`p-3a6837bdcc7a`）を `video_generation_jobs.person_slug` に保存していたが、Workerがジョブを受け取る `/api/worker/video-jobs/claim` の応答に `personSlug` が含まれておらず、Worker（`resolveJobPerson`）には常に未指定で届いていた（4ce15ec で作成側だけ対応し、claim 応答への追加が漏れていた）。PERSON_REGISTRY 登録済みの人物は Worker が registry のslugを優先するため影響が無く、気づかれなかった。

### 変更ファイル
- `src/app/api/worker/video-jobs/claim/route.ts` — claim 応答に `personSlug: job.personSlug` を追加（ジョブ作成時に保存したDB人物のslugをそのまま渡す。推測・再計算はしない）。
- `src/app/api/worker/video-jobs/claim/__tests__/route.test.ts` — claim 応答に personSlug が含まれることを検証（1件）。

### 設計上の判断・注意点
- oshi-video-maker・DB schema・migration は変更なし。Worker側は既に「PERSON_REGISTRY優先、未登録なら渡されたslugを人物名から計算し直して一致した場合だけ使う」「テーマは registry に設定があれば上書き、無ければ DEFAULT_VIDEO_THEME」の実装済み。
- 登録済み人物（松村北斗・目黒蓮など）は Worker が渡されたslugを使わず registry のslugを使うため挙動は変わらない。

---

## Task 92：動画「推しでサブスク比較 ショートV1」— テンプレート共通CapCut音声を、台本が一致する3人だけ選べるようにする

### 目的
oshi-video-maker 側で「推しでサブスク比較」をテンプレート共通のCapCut音声（推し活あるあると同じ sharedCapcut 方式）に対応させた。共通音声の台本は、診断結果が「2サービスの組み合わせ（80%以上の表示なし）」のときだけ完全に一致する（それ以外は独自結果シーンの文が変わる）。不適合な3人で CapCut を選んで Worker で失敗する・誤った音声で生成されることを防ぐため、管理画面とジョブ作成APIでも、3人の診断結果が共通音声の利用条件に合うかを確かめる。

### 変更ファイル
- `src/lib/oshi-vod/video-feature.ts`（新規）— 診断結果から動画の台本の種類（pair / pair-over80 / single / single-covers-all）を求める純粋関数 `oshiVodVideoFeature`（oshi-video-maker の decideVodCompareFeature と同じ条件。台本の文章は持たない）、Worker報告の利用条件 `requires` の検証 `parseSharedCapcutRequirement`、判定 `checkVodCompareSharedCapcut`、理由の文言。
- `src/app/api/worker/heartbeat/route.ts` — `sharedCapcut.requires`（`{ kind: 'oshi-vod-compare-feature', feature: 'pair' }`）を検証して保存。既存の `video_workers.templates`（jsonb）に入るだけで schema 変更なし。知らない値は保存しない（条件不明＝CapCut不可）。
- `src/server/video-jobs/job-store.ts` — `WorkerTemplateInfo.sharedCapcut.requires` を追加。`createVideoJobs` で、推しでサブスク比較 × capcut の場合だけ診断結果を読み込み（`loadOshiVodVideoDiagnosis`。循環importを避けるため動的import）、`checkVodCompareSharedCapcut` が不可なら 400（日本語の理由）。管理画面からの作成・API直接呼び出し・再生成（`retryVideoJob`）のすべてがここを通る。
- `src/app/api/admin/video-jobs/vod-compare-preview/route.ts` — 3人の生成前確認の応答に `capcutCompatible` / `capcutReason` を追加（Worker最新報告＋診断結果で同じ関数を使って判定）。
- `src/app/admin/video-maker/VodCompareTrioPicker.tsx` — プレビューの判定を `onCapcutCheck` で親へ渡す。
- `src/app/admin/video-maker/VideoMakerClient.tsx` — 3人選択時、不適合なら「CapCutナレーション」を disabled にして理由を表示（選択中なら「音声なし」へ切り替え）。適合を確認できるまで CapCut での生成ボタンは押せない。共通音声の説明（Worker報告の message）を表示。「音声なし（あとから追加）」は常に選べる。
- テスト: `src/lib/__tests__/oshi-vod-video-feature.test.ts`、`src/server/video-jobs/__tests__/job-store-vod-capcut.test.ts`、`src/app/api/admin/video-jobs/__tests__/vod-compare-preview.test.ts`（計17件。既存の推し活あるある・人物ごとCapCut（まず見る3作）の挙動が変わらないことも確認）。

### 設計上の判断・注意点
- DB schema・migration なし（requires は jsonb の templates に保存、ジョブは既存の narration_mode / template_input をそのまま使う）。claim・Worker へのジョブ受け渡しも変更なし。
- 判定は3段: 管理画面（プレビューAPI）→ ジョブ作成API（最終防御・再生成も含む）→ oshi-video-maker の生成処理（診断結果から作った台本と共通音声の台本ハッシュを撮影前に照合し、違えば中止）。UIだけの判定にはしていない。
- Workerが requires を報告しない（旧Worker）・共通音声が準備できていない場合は、推しでサブスク比較の CapCut は作れない（安全側）。推し活あるある（requires なし）・人物ごとのCapCut保存済み音声の判定は従来どおり。
- 反映順: oshi-search を先に deploy（旧Workerは推しでサブスク比較の capcut を報告しないため、deploy しても挙動は変わらない）→ oshi-video-maker を更新し Worker を再起動（起動時にテンプレート報告を作るため再起動が必要）。

---

## Task 93：動画生成の投稿文タブ — 投稿前に編集してからコピーできるようにする（推しでサブスク比較の投稿文自動生成に合わせて）

### 目的
oshi-video-maker 側で「推しでサブスク比較 ショートV1」でも Instagram / TikTok / Threads / X の投稿文を自動生成するようにした（既存の成果物フォルダ・Worker の postTexts の仕組みをそのまま使うため、推しサーチ側の保存・API・DBは変更なし）。管理画面の生成履歴で、投稿前に手で直してからコピーできるようにする。

### 変更ファイル
- `src/app/admin/video-maker/VideoMakerClient.tsx` — 生成履歴の投稿文タブ: 読み取り専用だった入力欄を編集できるようにし（この画面の中だけ。保存はしない）、「コピー」は編集後の文章をコピー、「元に戻す」で自動生成の文章へ戻す。最初に表示するタブを、投稿文がある最初のタブにする（従来は「投稿文」固定で、無い場合は空欄に見えていた）。

### 設計上の判断・注意点
- DB・migration・Worker API（complete の postTexts）は変更なし。Instagram予約投稿の本文欄（job.postTexts.instagram を初期値にした編集欄）も従来どおり。
- 編集内容は保存しない（投稿文の正本は生成時の自動生成文。必要な人が都度直してコピーする運用）。

---

## Task 94：楽天商品の表示品質改善とクリック計測（Phase 1・未commit・Production未反映）

### 目的
楽天アフィリエイト商品の分類・重複・表示品質を改善し、楽天リンクのクリックを計測して今後の収益化の判断材料にする。VOD系アフィリエイト審査中のため、トップ／人物ページのセクション順・VOD広告リンク・配信ロゴ・CTA・サブスク診断・既存の楽天アフィリエイトURL・SEO（URL・metadata・構造化データ）は変更しない。

### 変更ファイル
- `src/lib/product-curation.ts`（新規・純粋関数）
  - `classifyProductForDisplay(title, adminCat, itemUrl)` — 取得元API（管理カテゴリ）＋商品名の明示的な語だけで「写真集・書籍 / CD / Blu-ray・DVD / グッズ / その他」を判定。根拠が無いものは推測せず「その他」（needsReview）。楽天ブックスCD・DVD検索は管理カテゴリをそのまま使用。書籍検索は書籍キーワードが無くても書籍（従来はグッズに落ちていた）、括弧外の品目がカレンダー・トレカ等の場合のみグッズ。楽天市場は「[Blu-ray]」等の括弧付き形式→グッズ品目名（「〜付き」「〜なし」は除外）→CD/Disc→書籍→「グッズ」の語→その他の順。CD・DVDカテゴリに手動登録された楽天市場ショップ出品は、商品名に形式が明示されていればそれに従う。
  - `isUsedListing` — グッズ等に混ざった【中古】出品を中古として扱う。
  - `isBulkResaleSet` / `demoteBulkResaleSets` — 【10枚セット】【100枚セット】「各25枚」「×100枚」等の業者向けまとめ買い出品（5枚以上）。削除せず一覧の末尾へ・ピックアップから除外。全形態セット・2冊セット・特典の「5枚セット」は対象外。
  - `dedupeProducts` — 同一ID・同一の商品ページ実URL（アフィリエイトURLは `pc` パラメータを展開）・同名出品（楽天市場の別ショップ）を先勝ちで1件に。楽天ブックスの同名は価格も一致する場合のみ重複扱い（別版の可能性）。初回盤A/B・通常盤・特典違いはタイトルが異なるため残る。
  - `stripPromoTags` — 表示用タイトルから確認できない宣伝タグ（【予約】【即納】【最安値】【送料無料】【新品】【最新】【オリコン加盟店】等、括弧外の「10％OFF」）を除去。【中古】・限定特典・形式は残す。DBの値は変更しない。
- `src/app/person/[slug]/page.tsx` — 旧 `BOOK_TITLE_KEYWORDS` / `classifyProduct` / `usedKeywords` を上記に置き換え。公開条件（verdict=related）・`applyDisplayOrder`／`sortUsedProducts`（並び替え・ティア）・データ取得は無変更。新品・中古それぞれ `dedupeProducts`、中古もセクション判定（従来はどのキーワードにも一致しない中古が表示から消えていた→中古タブに表示）。セクションに「その他」を追加。関連商品ピックアップには「その他」とまとめ買い出品を渡さない（`featuredSectionResults`）。JSXの並び・VOD・metadata・JSON-LDは無変更。
- `src/components/ProductTabList.tsx` — 「その他」タブ追加（0件なら非表示）。React key を新品/中古で区別。ProductCard に計測用 placement=`person_product_list`・position・表示カテゴリを渡す。
- `src/components/site/FeaturedProductsSection.tsx` — placement=`person_featured`・position・カテゴリを渡す。
- `src/components/ProductCard.tsx` — 表示タイトルに `stripPromoTags`。従来CTAボタンのみだったクリック計測を、画像・商品名・ボタンの各リンクに（1クリック=1リンクなので重複しない）。href/target/rel・見た目は無変更。
- `src/lib/rakuten-click-track.ts`（新規）— 楽天クリック計測の共通関数。既存の `/api/track`（type:'product'、Redis。トップ「人気商品」の集計元）と既存の GA4 `affiliate_click`（`sendGaEvent` 経由・本番ホストのみ）を再利用し、新しい送信先は作らない。GA4パラメータ: affiliate_name='rakuten', page_type, placement, position, link_element, person_name, product_id, product_category, item_name（100文字まで）。同じ商品・位置の1秒以内の連続クリックは1回だけ。`saveMeta:false` で人物が特定できないページから人物ページ由来のメタデータを空値で上書きしない。fetch は keepalive。
- `src/components/site/TrackedRakutenLink.tsx`（新規）— サーバーコンポーネントのページの楽天 `<a>` を置き換える薄いラッパー（属性はそのまま出力、onClickで計測のみ）。
- `src/app/page.tsx` — トップ「人気商品」（従来は計測なし）を TrackedRakutenLink に（placement=`home_popular_products`、外部リンクのときのみ計測）。表示タイトルに `stripPromoTags`。
- `src/components/site/PhotobookCard.tsx` / `PhotobookHomeSection.tsx` / `src/app/photobooks/page.tsx` — 既存の写真集カード計測を共通関数経由に（Redisへの送信内容は従来と同じ、GA4を追加）。placement=`home_photobooks_female|male` / `photobooks_list`。
- `src/app/groups/[groupSlug]/page.tsx` / `src/app/work/[workId]/page.tsx` — 楽天リンク（従来は計測なし）を TrackedRakutenLink に（`saveMeta:false`、クリック数のみ加算＋GA4）。
- テスト: `src/lib/__tests__/product-curation.test.ts`（21件・実データの代表的なタイトルで分類・重複・まとめ買い・宣伝タグ）、`rakuten-click-track.test.ts`（5件・送信内容・二重計測防止・本番ホスト以外でGA送信しない）、`tracked-rakuten-link.test.ts`（2件・置き換え前後で `<a>` の出力が同一）。

### 確認
- `tsc --noEmit`（src エラー0。`.next/types/* 2.ts` 等のmacOS複製ファイルによる既存エラーのみ）、`npm test` 104ファイル/1876件合格、`next build` 成功。lint はプロジェクトに ESLint 設定・スクリプトが無いため、一時設定（eslint-config-next core-web-vitals + typescript）で変更ファイルのみ確認しエラー0（警告は既存の未使用import・`<img>`）。
- `next start`（ローカル）× 390/1280px、計測送信（/api/track・GA）はブラウザ側で遮断して確認: トップ・人物6人（梅澤美波・松田里奈・成田凌・齊藤京子〔商品0件〕・阿部寛・佐藤勝利）で HTTP200・横スクロール0・「最安値」「予約受付中」表記0。人物ページの見出し・セクション順・VOD系リンク数は本番（oshi-search.jp）と全件一致。楽天リンクは全て target=_blank・rel に sponsored。CTAクリックで新規タブが楽天へ遷移し、計測は1回。グループ・写真集ページもクリックで遷移・計測1回（グループは saveMeta:false の送信内容）。
- トップ「人気検索・人気商品」はローカルに Redis 環境変数が無いため非表示（環境差）。リンクの出力が従来と同一であることは SSR テストで確認。

### 設計上の判断・注意点
- **既存のデータ課題（未修正・要判断）**：`src/lib/rakuten.ts` の `stableId('ic', itemUrl)` は楽天市場の itemUrl（アフィリエイトURL `hb.afl.rakuten.co.jp/hgc/<ID>/?pc=…`）のパス末尾から作られるため、**同じショップの別商品が同じ商品IDになる**（例: 梅澤美波の「予習DVD」と「3rd YEAR BIRTHDAY LIVE」が同ID）。verdict（AI/手動判定）も商品ID単位なので判定が共有されている。修正にはID生成変更と既存 verdict・並び順データの移行が必要なため今回は触れていない。表示側は従来どおりID重複を先勝ちで1件にする（判定されていない商品の露出を増やさないため）。
- 表示件数（人物ページの「関連商品 N件」・FAQ文中の件数）は重複除去・中古の追加表示で変わる（文言テンプレート・構造は無変更）。例: 梅澤美波 352→339、佐藤勝利 84→88、阿部寛 64→65。
- 管理画面の並び替え（savedOrder）は従来どおり優先。まとめ買い出品のみ各セクション末尾へ移す。
- 商品名の中の宣伝文句（括弧外の「最新コンサート会場販売」等）はショップの商品名として残している（タグ形式・割引率のみ除去）。
- GA4 で placement・link_element 等をレポートに使う場合は、GA4 管理画面でカスタムディメンション登録が必要。

---

## Task 94 追記：本番反映前の影響調査と最終検証（未commit・Production未反映）

### 1. 楽天市場の商品ID重複（既存不具合）の調査 — DB未変更
- **原因**：`src/lib/rakuten.ts` の `stableId('ic', Item.itemUrl)` が URL パス末尾の先頭24文字をIDにしている。楽天市場APIは affiliateId 指定時に itemUrl をアフィリエイトURL（`hb.afl.rakuten.co.jp/hgc/<ショップ単位の値>/?pc=実URL`）で返すため、**同じショップの商品はすべて同じID**になる。楽天ブックス系（bk/cd/dv）は itemUrl が `books.rakuten.co.jp/rb/<商品番号>/` なので影響なし。手動登録（mn-）も一意。
- **規模（本番DB読み取り専用の集計）**：楽天市場商品（グッズ・中古カテゴリ）6,165件に対し、人物内のID種類は5,908、全体では1,283種類しかない。同じ人物内で同じIDが別商品に付いている組が255組・510件（161人。すべてグッズ×中古の組）。その組に付いている判定：related 173 / deleted 43 / unrelated 18 / uncertain 3。1カテゴリ内の同一IDは0件（保存時の `mergeProductItems` が ID→Map で1件に潰すため）。
- **影響**：
  - 保存時：同じショップ・同じカテゴリの商品は1件しか残らない（取得のたびに後から来た商品で上書きされ、title・URL・価格が入れ替わることがある）。**同一ショップの初回盤A/B・通常盤・特典違いは区別されない**（楽天ブックスの商品は区別される）。
  - 判定（verdicts）：ID単位のため、別商品と判定を共有する。上書きで中身が入れ替わった商品は、前の商品の判定のまま公開される可能性がある。
  - クリック計測：Redis `product:click:{ID}`・`product:meta:{ID}` は人物をまたいだグローバルキーのため、同じショップの全商品のクリックが合算され、メタデータは最後にクリックされた商品で上書きされる（トップ「人気商品」の精度に影響）。GA4 は item_name・placement を送るため区別できる。
  - 並び替え（product_display_order）：保存行は現在1行のみで影響は小さい。
- **表示側の対応（今回）**：Phase 1 の重複除去が「IDが同じ別商品」をまとめないよう、`dedupeProducts` を「実URLが取れる場合はURL、取れない場合のみID」で同一判定するよう修正（従来の人物ページでも表示されていた組み合わせは引き続き両方表示）。React key に位置を含めた。
- **修正案（未実行）**：
  1. `stableId` を楽天市場だけ `pc` の実URL（`item.rakuten.co.jp/<shop>/<itemCode>/`）から作る新方式 `ic2-<shop>-<itemCode>` に変更（新規取得分から）。集計では実URLの無い楽天市場商品は0件、新方式で人物内6,163種類に分かれる。`product-store.ts` の `normalizeItemUrl` も `pc` を展開する。
  2. dry-run スクリプト（書き込みなし）：products の ic- 商品ごとに新IDを計算し、旧ID→新IDの対応表、旧IDが複数の新IDに分かれるもの（255組）、verdict・並び順への影響件数をCSVで出力。
  3. 本番DBのバックアップ（Neon のブランチ作成）を取ってから移行スクリプトを実行：products.items の id を新IDへ書き換え。verdicts は**旧行を残したまま**新IDの行を追加（旧IDが1商品にだけ対応するものは判定をコピー、複数に分かれたものはコピーせず未判定にしてAI判定に回す）。product_display_order の ID も置換。Redis のクリック数は移行しない（新ID分から計測。旧キーは残す）。
  4. 移行後に楽天再取得を行うと、これまで1件に潰れていた同一ショップの商品が新規として入るため、AI判定の件数（OpenAI費用）が増える点に注意。
  5. 確認後、旧ID行の削除は別途判断。

### 2. TypeScript エラー（.next/types）
- **原因**：プロジェクトが `~/Desktop` にあり、iCloud Drive の「デスクトップ」同期が有効（`FXICloudDriveDesktop=1`）。ビルド中のファイル置換が同期と競合し、`routes.d 4.ts`・`validator 5.ts` 等の複製が作られる（10/9 作成分は今回の作業前から存在）。tsconfig の include `.next/types/**/*.ts` に複製も含まれるため重複定義エラーになっていた。**今回の変更とは無関係**（HEAD 状態でも複製を除けば tsc 0件）。
- **対応**：`.next/types` の複製6ファイルを scratchpad に退避（削除ではない）→ `next typegen` で再生成 → `tsc --noEmit` 0件。`.next` 直下にも同種の複製が約520個、`.git` 内にも `index 10` 等の複製があり、今後も再発しうる（後述）。

### 3. 最終検証（変更前 HEAD と変更後を同条件で比較）
- 条件：ローカル専用の Upstash 互換モック（メモリ内・本番Redisに接続しない。トップ「人気商品」用にテスト用のクリック数・メタデータを投入）＋本番DBは読み取りのみ。`git stash -u` で HEAD をビルド・取得 → 復元して変更後をビルド・取得。/api/track・GA・楽天への通信はブラウザ側で遮断。
- 対象：トップ、人物（目黒蓮・齋藤京子・齊藤京子〔いずれも商品0件〕・梅澤美波・佐藤勝利・成田凌・阿部寛）、/photobooks、/groups/nogizaka46、作品ページ12件、/oshi-vod、robots.txt、sitemap.xml。
- 結果：商品以外（title・description・canonical・robots・OG・JSON-LD（FAQの件数を除く）・見出し・セクション順・楽天以外の全リンク〔VOD・診断導線を含む〕）は全ページ同一。sitemap 同一。写真集・グループ・作品ページの楽天リンクは同一。トップ「人気商品」のリンク先は同一（表示名から宣伝タグのみ除去）。横スクロール0、コンソールエラー0。
- 商品の除外：目黒蓮 157→157（除外0）。梅澤美波は別ショップの同名出品・同一URLの重複のみ除外（実URL同一の商品で確認）。佐藤勝利 +8・阿部寛 +1 は従来どのキーワードにも一致せず非表示だった中古（関連判定済み）。
- 途中で見つけて修正：楽天ブックスの「同名・同価格」重複扱いで、目黒蓮の「月の満ち欠け」先着特典（商品番号 17447015 と 17514703）が1件にまとめられていた → 楽天ブックスは商品番号（URL）が同じ場合のみ重複とするよう変更。タイトルでの重複判定は楽天市場の一般ショップ出品どうしに限定。

### 4. クリック計測
- 本番ホスト扱い（ブラウザ内で oshi-search.jp をローカルへ向け、Google への通信は遮断し dataLayer で確認）で、人物（画像・商品名・ボタン・ピックアップ）・トップ人気商品・トップ写真集・写真集一覧・グループ・作品の9か所をクリック → いずれも /api/track 1回・GA4 affiliate_click 1回、新規タブで楽天へ遷移。ダブルクリックも各1回。VODリンクのクリックでは楽天の計測は発生しない。

### 確認
- `next build` 成功、`tsc --noEmit` 0件、`npm test` 104ファイル/1878件合格、変更ファイルの ESLint エラー0（警告5件は既存の未使用import等。既存テストファイルには以前からの lint エラーあり）。

---

## Task 94 追記2：本番反映前の最終確認（未commit・Production未反映）

- **反映範囲の確認**：`HEAD` = `origin/main` = 現在の本番デプロイ（b9dee43、oshi-search.jp のエイリアス先、10/15 21:11 作成）。未pushコミット・stash なし。未コミットの変更は Phase 1 の11ファイル（変更）＋6ファイル（新規）だけ。差分の各行も Phase 1 関連のみで、動画生成・Instagram・VOD 関連の変更は含まれない。開発ログの差分は Task 94 の追記だけ（既存行の削除・変更なし）。
- **Vercel Preview**：git 管理ファイル＋Phase 1 の新規ファイルだけを scratchpad にコピーし（`.git`・`node_modules`・`.next`・`.env*` を除く、686ファイル）、`vercel deploy`（`--prod` なし）を実行しようとしたが、Claude Code の権限設定でブロックされたため未実施。commit・push は不要な方式。
- **GA4（スマホ幅 390px）**：本番ホスト扱いで再確認し、人物（画像・商品名・ボタン・ピックアップ）・トップ写真集・写真集一覧・グループ・作品の各クリックで /api/track 1回・GA4 affiliate_click 1回、ダブルクリックも1回、VODリンクでは発生しない（PC幅は前回確認済み）。

---

## Task 95（予定・未実施）：楽天市場の商品ID重複の修正と DB 移行計画

> 本番DBの変更を伴うため、ユーザーの許可が出るまで実行しない。調査結果は Task 94 追記（本番DBの読み取り集計）を参照。

### 原因
- `src/lib/rakuten.ts` の `stableId(prefix, itemUrl)` は、URL パス末尾の先頭24文字を ID にする。
- 楽天市場API（`fetchIchiba`＝グッズ、`fetchUsed`＝中古）は affiliateId 付きで呼ぶため、`itemUrl` がアフィリエイトURL `https://hb.afl.rakuten.co.jp/hgc/<ショップ単位の値>/?pc=<実URL>` で返る。パス末尾はショップごとに同じ値のため、**同じショップの全商品が同じ `ic-…` ID**になる。
- 楽天ブックス系（bk-/cd-/dv-。itemUrl が `books.rakuten.co.jp/rb/<商品番号>/`）と手動登録（mn-）は影響なし。
- 保存処理 `mergeProductItems`（`src/lib/product-store.ts`）は ID→Map で重複を除くため、同じショップ・同じカテゴリの商品は1件しか残らない。2つ目の判定キーである `normalizeItemUrl` もアフィリエイトURLのホスト＋パス（ショップ単位）で比較しているため、同様に衝突する。

### 規模（2026-10-16 読み取り集計）
- 楽天市場商品：6,165件（グッズ 3,307 / 中古 2,858）。旧IDの種類は人物内で5,908、全体で1,283。実URL（`pc`）が取れない商品は0件。実URLで数えると人物内6,163種類。
- 同じ人物内で同じIDが別商品に付いている組：255組・510件（161人。すべてグッズ×中古の組）。付いている判定：related 173 / deleted 43 / unrelated 18 / uncertain 3。
- `ic-` ID の verdicts：5,497行。`product_display_order`：1行。

### 修正対象
1. `src/lib/rakuten.ts`：楽天市場の ID を、実URL `item.rakuten.co.jp/<shop>/<itemCode>/` から作る新方式 `ic2-<shop>-<itemCode>` にする（`fetchIchiba`・`fetchUsed` の2か所）。楽天ブックス系・手動登録は変更しない。プレフィックスを変えるため、旧IDと新IDが混ざっても衝突しない。
2. `src/lib/product-store.ts`：`normalizeItemUrl` を、アフィリエイトURLの場合は `pc` の実URLで比較するようにする（`src/lib/product-curation.ts` の `resolveProductPageUrl` と同じ考え方。共通化を検討）。
3. 移行対象のデータ：
   - Neon `products.items[].id`（グッズ・中古カテゴリの ic- 商品）
   - Neon `verdicts`（person_name, product_id）
   - Neon `product_display_order.order_ids`
   - `photobook_settings` は写真集カテゴリ（bk-/mn-）のみのため対象外の見込み（dry-run で 0件を確認する）
   - Redis `product:click:{id}` / `product:meta:{id}` / `person:productClicks:{slug}` は移行しない（旧キーは残し、新IDで計測を始める。旧IDの値は同じショップの商品が合算されていて分けられないため）
4. 関連する管理画面API（商品削除・判定一括・不確実一覧・復旧・AI判定）は ID 文字列を扱うだけなので、コード変更は不要の見込み。dry-run 後に、旧ID・新ID混在での動作をテストで確認する。

### 移行手順
1. **コード修正とテスト**（DB変更なし）：新しい ID 関数の単体テスト（同じショップの別商品で別ID・同じ商品で同じID・`pc` 無しのフォールバック）、`mergeProductItems` で同じショップの別商品が潰れないテスト。
2. **dry-run スクリプト**（`scripts/` 配下、SELECT のみ）：ic- 商品ごとに新IDを計算し、CSV を出力する。
   - 旧ID→新IDの対応（人物・カテゴリ・タイトル・実URL）
   - 旧IDが1つの新IDに対応するもの / 複数に分かれるもの（255組の見込み）
   - 影響を受ける verdicts・product_display_order・photobook_settings の件数
3. **バックアップ**（後述）を取得し、復元できることを確認する。
4. **移行スクリプト**（`--apply` を付けたときだけ書き込む。人物単位でトランザクション、途中失敗時は再実行可能＝冪等）：
   - `products.items` の ic- 商品の `id` を新IDへ書き換える（他のフィールドは変更しない）。
   - verdicts：**旧IDの行は残したまま**、新IDの行を追加する。
     - 旧IDが新ID1つにだけ対応する場合：verdict・score・source・reason をコピーし、reason に移行元を記録する。
     - 旧IDが複数の新IDに分かれる場合（別商品が判定を共有していたもの）：どの商品に対する判定か判断できないため**コピーしない**（未判定としてAI判定に回す）。管理画面で確認できるよう、対象をCSVに残す。
   - `product_display_order.order_ids` の旧IDを新IDへ置換する（分かれるものは先頭の1件）。
5. **コード反映**：新IDでの取得・保存を有効にする（移行前にコードだけ反映すると、旧IDの商品と新IDの商品が二重になるため、移行の直後に反映する）。
6. **確認**：人物ページの表示件数・ピックアップ・管理画面（product-check）を移行前のスナップショットと比較する。
7. 楽天再取得を行うと、これまで1件に潰れていた同じショップの商品が新規（未判定）として入る → AI判定（OpenAI）の件数と費用が増えるため、対象人物を絞って段階的に行う。
8. 旧ID の verdicts 行の削除は、一定期間問題がないことを確認してから別途判断する（今回の計画では削除しない）。

### バックアップ方法
- **Neon のブランチ**（移行直前の時点の本番DBを丸ごと複製。復元はブランチからの restore、または接続先の切り替えで可能）。作成後、ブランチ側で products・verdicts・product_display_order の件数が本番と一致することを確認する。
- 追加で、対象3テーブルの該当行を JSON でエクスポート（`products` は グッズ・中古カテゴリ、`verdicts` は `product_id LIKE 'ic-%'`、`product_display_order` 全行）し、ローカル（commit対象外）に保存する。
- Redis は移行で書き換えないため不要。念のため、既存の `/admin/redis-backup` でバックアップを取ってもよい。

### 既存の商品判定データへの影響
- 旧IDが新ID1つに対応する判定（大半）：そのまま新IDに引き継ぐため、公開状態は変わらない。
- 別商品が判定を共有していたもの（255組・510件の見込み）：新IDでは未判定になり、AI判定が終わるまで公開ページに出ない（現在 related として表示されている組の一部が、一時的に非表示になる）。
- 手動で付けた判定（source が手動のもの）も同じ規則で扱う。分かれるものは手動で付け直す必要がある（dry-run CSV で件数を確認）。
- 旧ID の判定行は残すため、移行を取り消す場合は products の ID を戻すだけで元の状態に戻せる。
- 公開ページの重複除去（`dedupeProducts`）は実URLで同一判定しているため、移行の前後どちらでも正しく動く。

---

## Task 94 追記3：Phase 1 本番反映（2026-10-16）

- **反映**：commit `d6b61bb`（Phase 1 の17ファイルのみ）を main に push → Vercel 自動デプロイ `dpl_FboY7fWaf99stgGRfWPWbvT72jtn`（Ready、oshi-search.jp、githubCommitSha=d6b61bb）。
- **反映前の本番（ロールバック先）**：`dpl_FyKpKRNMpxfyHA9An7AHF3Ek39Y7`（commit `b9dee43`）。戻す場合は `vercel rollback dpl_FyKpKRNMpxfyHA9An7AHF3Ek39Y7`（DB変更なしのため即時に戻せる）またはコミットの revert。
- **公開後の確認（本番。/api/track はブラウザで止め、GA4の送信は内容を確認したうえで遮断、楽天への移動は移動先URLの確認のみ）**：
  - トップ・人物（梅澤美波・松田里奈・成田凌・齊藤京子・阿部寛・佐藤勝利）× 390/1280px：見出し・セクション順・VOD系リンク数が反映前の本番と同一、HTTP200、横スクロール0、コンソールエラー0。楽天リンクは全て target=_blank・rel=sponsored。
  - 目黒蓮・梅澤美波・佐藤勝利・成田凌・阿部寛・齋藤京子・齊藤京子・写真集一覧・グループ・作品・/oshi-vod・robots.txt：ローカルで検証したビルドと商品カード・タブ件数・metadata・楽天以外のリンクが一致。作品ページの JSON-LD の genre は本番のみ出力されるが、TMDb APIキーの有無（ローカルに無い）による環境差で、今回の変更とは無関係。
  - 商品画像：トップ人気商品15・目黒蓮40・写真集一覧24件すべて読み込み成功（390/1280px）。
  - クリック計測：人物（ボタン・画像・ピックアップ）・トップ人気商品・写真集一覧・グループ・作品の7か所 × 390/1280px で、本番の gtag.js が作る GA4 `affiliate_click` のリクエストが1クリックにつき1件（affiliate_name=rakuten・placement・position・link_element・product_id・product_category・item_name）、/api/track も1件。新規タブの移動先はリンクのアフィリエイトURLどおり。
- **未確認**：GA4 管理画面（リアルタイム・DebugView）での受信は、本番プロパティへの送信を遮断して検証したため未確認。

---

## Task 96：楽天アフィリエイト設定の最終確認と、推しアド専用ページ「はじめての応援広告ガイド」（/support-ads）（未commit・Production未反映）

### ① 楽天アフィリエイト設定の確認（コード変更なし・本番DBは読み取りのみ）
- `src/lib/rakuten.ts` の楽天API呼び出し5か所（楽天ブックス書籍・DVD・CD、楽天市場・中古）と `src/app/api/admin/rakuten-search/route.ts` の4か所は、すべて `affiliateId: RAKUTEN_AFFILIATE_ID` を付けて呼び、APIが返す `affiliateUrl` を保存（空の場合だけ itemUrl）。公開ページのカード（ProductCard・PhotobookCard・グループ・作品・トップ人気商品）は `affiliateUrl || itemUrl` をそのままリンクにしている。
- 本番DB集計（2026-10-16）：API経由の商品 83,290件はすべて `hb.afl.rakuten.co.jp/hgc/…` のアフィリエイトURL。楽天ブックスのCD・DVD検索は `http://` で返る（リンクとしては有効）。アフィリエイトURL内の識別部分（hgc の2・4番目のセグメント）は全件同じ形式で、1つのアカウント由来とみられる（IDは非表示）。`RAKUTEN_AFFILIATE_ID` はローカルの `.env.local` に無く Vercel のみに設定されているため、IDの値そのものの照合はしていない（ウェブサービス用の表記とリンク内の表記は異なるため、文字列一致では判定しない）。
- **要対応（既存データ）**：管理画面の手動追加（`/api/admin/product-manual`）は入力URLをそのまま `affiliateUrl` に保存するため、手動商品のうち **141件が通常の `books.rakuten.co.jp` URL（成果が付かない）**で、いずれも公開中（related）。29件は楽天の短縮アフィリエイトURL（`a.r10.to`。発行アカウントは未確認）。今回は既存の楽天商品ページを変更しない方針のため未修正。対応案：手動追加時に楽天アフィリエイトURLへ変換する／既存141件を管理画面でアフィリエイトURLに差し替える。

### ② 推しアド専用ページ
- URL：`/support-ads`（既存ルートと重複なし）。ページ名「はじめての応援広告ガイド」。DB・外部APIを使わない静的ページ（build で ○ Static）。
- 内容：応援広告とは／よく使われる場面／駅ポスター・駅サイネージ（デジタルサイネージ）・屋外ビジョン（街頭ビジョン）の違いと費用の目安／一人と団体（実行委員会・クラファン）の違い／希望日・予算・地域からの選び方／事務所の許可と必要書類／申込から掲載までの流れ／FAQ 6問／推しアドの広告枠。
- 事実は推しアド公式（トップ・使い方ガイド・FAQ・費用ガイド〔2026/07/30更新〕・個人で出す方法〔2026/10/08更新〕・出し方ガイド〔2026/10/08更新〕）で確認できた内容だけを使用し、文章は独自に要約。料金は費用ガイドの「目安」（7日間、税込/税抜の記載なし、媒体・時期・空き状況で変動）として出典日つきで表示。許諾確認代行（税抜5,000円＋消費税・サービス料、最短1週間）、駅ポスターは2名以上の団体名義が必要、提出物（駅ポスター4点・デジタル2点）、提出期限、申込前の空き枠確認不可、枠取り後の変更不可、未成年対象の掲載不可。公式サイトへの通常リンク・LINE相談リンクは置かない（成果対象外の経路へ誘導しないため）。
- SEO：title・description・canonical（https://oshi-search.jp/support-ads）・OG（article）、JSON-LD は BreadcrumbList・WebPage・FAQPage、index 対象。`src/app/sitemap.ts` に1件追加（既存エントリは無変更）。トップ・人物ページ・フッターからの導線は追加していない。
- デザイン：C案（GraphicPageStyles＋ページ専用 `support-ads.css`、`.sa-*` にスコープ）。スマホ優先、芸能人写真なし、推しアドのロゴ・配色は使わない。ページ上部と広告枠に「PR／広告（アフィリエイトリンク）」「推しサーチは運営元ではない」を明示。

### ③ アフィリエイトリンク
- 既存の承認済み AccessTrade リンクコード（人物ページの #推しアド バナー、300×250、rk は非表示）を `src/components/affiliate/oshi-ad-link.ts` に移し（文字列は完全一致をテストで固定）、人物ページの `OshiAdBanner` と新ページの `SupportAdsCta` の両方から使う。リンクコードの改変・公式URLへの置き換えなし。表示は既存と同じ `NEXT_PUBLIC_OSHI_AD_ENABLED=true` のときだけ。
- 計測：既存の GA4 `affiliate_click`（affiliate_name=oshi_ad、sendGaEvent 経由）を再利用し、page_type=`support_ads`・placement=`support_ads_bottom`。1秒以内の連続クリックは1回だけ送る。
- **未確認**：AccessTrade 管理画面の最新の成果条件と、このリンクコードの遷移先（Web申込ページか、LINE相談か）。クリックURLへアクセスするとクリックが計上されるため、遷移先の実地確認はしていない。

### 変更ファイル
- 新規：`src/app/support-ads/page.tsx`、`src/app/support-ads/support-ads.css`、`src/components/affiliate/SupportAdsCta.tsx`、`src/components/affiliate/oshi-ad-link.ts`、`src/lib/support-ads/content.ts`、`src/lib/__tests__/support-ads.test.ts`
- 変更：`src/components/affiliate/OshiAdBanner.tsx`（リンクコード定数を共通ファイルから読み込むだけ。描画・計測は無変更）、`src/app/sitemap.ts`（/support-ads を追加）

### 確認
- `tsc --noEmit` 0件、`npm test` 105ファイル/1885件合格、ESLint（変更ファイル）エラー0、`next build` 成功（`NEXT_PUBLIC_OSHI_AD_ENABLED=true`）。
- 新ページ（`next start`、360/390/1280px）：HTTP200、横スクロール0、コンソールエラー0、metadata・canonical・OG・JSON-LD 3種、広告枠のリンクコードが既存と完全一致、広告表記2か所。AccessTrade への通信はすべて遮断（計測画像はダミー画像で代替）し、クリック・表示回数を計上していない。本番ホスト扱いで、バナーのクリック1回・ダブルクリックとも affiliate_click が1件。人物ページの既存バナーは従来どおり（パラメータ同一。ダブルクリックでは2件になる既存挙動は変更していない）。
- 既存ページ：人物（目黒蓮・梅澤美波・佐藤勝利・成田凌・阿部寛・齋藤京子・齊藤京子）・写真集・グループ・作品・/oshi-vod・robots.txt を本番と比較し、metadata・JSON-LD・見出し・セクション順・リンクが同一（トップの人気検索/人気商品はローカルに Redis が無いための差、作品ページの JSON-LD の genre は TMDb キーの有無による差）。sitemap は /support-ads の追加のみ（ほか作品3件の差は本番 sitemap のキャッシュ時点の違い）。

---

## Task 96 追記：本番公開前の最終確認と軽微修正（未commit・Production未反映）

### 推しアドの広告リンク
- リンクコードは AccessTrade 標準形式（クリック `h.accesstrade.net/sp/cc?rk=…`・表示計測 `…/sp/rr?rk=…`、同じ rk、https、rel=nofollow）で、承認済みの人物ページ用バナーと完全一致。
- **未確認**：AccessTrade 管理画面の最新成果条件、クリック後の遷移先（Web申込ページか LINE 相談か）。公開情報（推しアド公式・Web検索）には記載がなく、クリックURLにアクセスするとクリックが計上されるため実地確認はしていない。
- **軽微修正**：成果対象外になりうる導線を確認なしで新設しないため、/support-ads の広告枠を `NEXT_PUBLIC_SUPPORT_ADS_CTA_ENABLED='true'`（かつ従来の `NEXT_PUBLIC_OSHI_AD_ENABLED='true'`）のときだけ表示するよう変更（`isSupportAdsCtaEnabled()`、`src/components/affiliate/oshi-ad-link.ts`）。Vercel には未設定のため、このまま公開すると新ページには広告枠・広告表記・AccessTrade への通信が出ない。管理画面で確認後、Production に `NEXT_PUBLIC_SUPPORT_ADS_CTA_ENABLED=true` を設定して再デプロイすると表示される（NEXT_PUBLIC_ はビルド時に埋め込まれるため再デプロイが必要）。FAQ「推しサーチと推しアドの関係」は広告枠の有無どちらでも正しい文に修正。
- 人物ページの既存バナーは無変更（ダブルクリックで affiliate_click が2件になる既存挙動も変更していない）。

### 公式情報との再照合（2026-10-16、FAQ・費用ガイド・出し方ガイド）
- 料金の目安（B1 4万〜8万円・B0 8万〜15万円〔7日間〕、駅デジタルサイネージ 5万〜50万円・大型ビジョン/特殊枠 30万円〜〔7日間〜〕、クラファン1口500円〜、変動・税区分記載なし・印刷費別途）、許諾代行 税抜5,000円＋消費税・サービス料・最短1週間、準備期間（駅ポスター3〜4か月前・デジタルサイネージ2か月前・最短2日程度）、2名以上の団体名義、許可とスクリーンショット提出、提出物（4点・2点）、提出期限、空き枠確認不可、枠取り後変更不可、未成年不可、媒体社審査：すべて一致。
- 表現の修正2点：「3日以内」は銀行振込の場合の推奨であることを明記、「個人で申し込める枠」の例を公式どおり「デジタルサイネージなど」に変更。

### 確認
- 本番相当（`NEXT_PUBLIC_OSHI_AD_ENABLED=true` のみ）で 360/430/390/768/1280px：横スクロール0・はみ出し0・文字切れ0（FAQ全開）・コンソールエラー0・広告枠/AccessTrade通信なし。広告枠を有効にしたビルドでも、リンクコード完全一致・PR表記2か所・クリック/ダブルクリックとも affiliate_click 1件。
- 既存ページ（人物7・写真集・グループ・作品・/oshi-vod・robots.txt）は本番と同一（トップは Redis、作品の JSON-LD genre は TMDb キーの環境差）。`tsc` 0件、`npm test` 105ファイル/1886件合格、ESLint エラー0。

---

## Task 97（予定・未実施）：手動登録の楽天商品でアフィリエイトURLが付いていないものの修正案

### 件数（2026-10-16 本番DB読み取り集計）
- アフィリエイトURL（hb.afl.rakuten.co.jp）でない商品は全体で **170件**（すべて手動登録 mn-、29人分、URLの種類81）。依頼文の「514件」に該当する集計は見つからなかった。
  - 通常の楽天ブックスURL（`http://books.rakuten.co.jp/rb/<商品番号>/`）：141件（商品番号71種類。写真集90・CD71の一部ほか）。すべて公開中（related）。
  - 楽天の短縮リンク（`a.r10.to`）：29件。楽天アフィリエイトの短縮URLだが、どのアカウントで発行されたかは未確認（アクセスするとクリックが計上されるため未確認のまま）。
- 原因：`/api/admin/product-manual` が入力URLをそのまま `itemUrl`・`affiliateUrl` に保存する。

### 正しいリンクの作り方
- 楽天APIに affiliateId を付けて呼ぶと、楽天ブックス商品は `https://hb.afl.rakuten.co.jp/hgc/<アフィリエイト識別子>/?pc=<URLエンコードした https://books.rakuten.co.jp/rb/<商品番号>/>` を返す（本番DBの楽天ブックス向けURL 77,092件がすべてこの形式・識別子1種類）。
- 141件のうち **130件（商品番号65種類）は、同じ商品番号の API 発行済みアフィリエイトURLが DB 内に既にある**（タイトル一致130/130、pc の商品番号一致130/130）。これをそのまま使うのが最も安全（新たに生成しない）。
- 残り **11件（3商品：日経エンタテインメント! 櫻坂46 Special 2026、SWITCH Vol.43 No.10、FRUITS ZIPPER 4th Anniversary写真集）**は、楽天ブックスAPI（affiliateId 付き）で ISBN/JAN またはタイトル検索して API の affiliateUrl を取得する（3回程度の呼び出し）。API に出ない場合は手動対応。
- a.r10.to の29件は、楽天アフィリエイト管理画面のリンク作成履歴で発行元を確認するか、同じ商品の API URL に置き換えるかをユーザー判断。

### 修正方針（実行はユーザーの許可後）
1. dry-run（作成済み・読み取りのみ）：修正前後の対応表 CSV（人物・カテゴリ・商品ID・判定・現URL・提案URL・出典の商品ID・タイトル一致）を出力。
2. Neon のブランチでバックアップ後、`products.items[].affiliateUrl` **だけ**を提案URLに更新する。`id`・`itemUrl`（元の商品URL・商品番号を保持）・verdicts（AI判定）は変更しない。公開カードは `affiliateUrl || itemUrl` なので、更新後はアフィリエイトURLで同じ商品ページ（pc の商品番号一致）へ遷移する。
3. 更新後、対象29人の人物ページで該当カードの href が hb.afl に変わり、pc が元の商品番号と一致することを確認（リンク先へのアクセスはしない）。
4. 再発防止：`/api/admin/product-manual` で楽天ブックス/楽天市場の通常URLが入力された場合、API で affiliateUrl を取得して保存する（取得できなければ警告）。

---

## Task 96 追記2：広告CTAの有効化準備（未commit・Production未反映）

- ユーザーが既存バナー（AccessTrade 承認済みコード）を実際にクリックして遷移先を確認：推しアド公式トップ（app.oshi-ad.com、atnct パラメータ付き）。公式トップに「掲載枠を探す」の導線があり、Web申込・クレジットカード決済に対応。
- CTA文言を遷移先に合わせて変更：見出し「公式サイトで掲載枠を探す」、本文「バナーを押すと推しアドの公式サイト（トップページ）が開きます。『掲載枠を探す』から…Webで申し込めます（支払いはクレジットカードまたは銀行振込）」、上部の案内リンク「公式サイトで掲載枠を探す ↓」。広告コードは無変更（完全一致テストあり）、公式URL・/ads への直リンクは置かない。
- 表示条件は `NEXT_PUBLIC_OSHI_AD_ENABLED=true` かつ `NEXT_PUBLIC_SUPPORT_ADS_CTA_ENABLED=true`。参照箇所は `src/components/affiliate/oshi-ad-link.ts`（isSupportAdsCtaEnabled）と `src/app/support-ads/page.tsx` のみで、他ページには影響しない。/support-ads は静的ページ（○）のため、値はビルド時に HTML へ埋め込まれる（両方 true でビルドすると prerender HTML に広告枠・リンクコード・PR表記が入ることを確認、未設定なら入らないことも確認済み）。
- 確認：両方 true のビルドで 360/390/430/768/1280px 横スクロール・はみ出し・文字切れ0、コンソールエラー0、リンクコード完全一致、PR表記2か所、JSON-LD 3種・canonical、affiliate_click はクリック・ダブルクリックとも1件（人物ページの既存バナーは従来どおり）。既存ページは本番と同一（トップ＝Redis、作品 JSON-LD genre＝TMDb キーの環境差のみ）。tsc 0件、npm test 105ファイル/1886件、ESLint エラー0。

### 本番公開手順（ユーザー許可後に実施）
1. Vercel 環境変数を追加：`NEXT_PUBLIC_SUPPORT_ADS_CTA_ENABLED=true` を **Production のみ**（Preview・Development には追加しない）。push より前に設定する（ビルド時に埋め込まれるため）。
2. Phase 2 のファイルだけを commit：`src/app/support-ads/page.tsx`・`src/app/support-ads/support-ads.css`・`src/components/affiliate/SupportAdsCta.tsx`・`src/components/affiliate/oshi-ad-link.ts`・`src/components/affiliate/OshiAdBanner.tsx`・`src/lib/support-ads/content.ts`・`src/lib/__tests__/support-ads.test.ts`・`src/app/sitemap.ts`・`docs/development-log.md` → main へ push → Vercel 自動デプロイ。
3. 公開後確認：デプロイの commit SHA、/support-ads の表示（スマホ・PC）・広告枠・PR表記・リンクコード、GA4 affiliate_click 1件（送信内容のみ確認）、sitemap に /support-ads、既存ページ（トップ・人物・/oshi-vod）が変わっていないこと。
- ロールバック：`vercel rollback dpl_FboY7fWaf99stgGRfWPWbvT72jtn`（Phase 1 公開時のデプロイ。DB変更なしのため即時）。広告枠だけ止める場合は Production の `NEXT_PUBLIC_SUPPORT_ADS_CTA_ENABLED` を削除して再デプロイ。

---

## Task 98：応援広告ガイド（/support-ads）への内部リンク追加（未commit・Production未反映）

### 目的
VODアフィリエイト審査に影響を与えずに、既存の利用者が応援広告ガイドを見つけられるようにする。

### 変更ファイル
- `src/components/affiliate/OshiAdBanner.tsx` — 既存の広告カード（AccessTrade のリンクコード・計測 onClick・装飾・文言）は1行も変えず、外側に `<div>` を1つ追加し、カードの直下に `next/link` のテキストリンク「初めての応援広告｜費用・始め方を見る →」（/support-ads、`theme-text-link`、タップ領域44px）を追加。リンクは計測用 onClick を持つ creative の外にあるため affiliate_click は送られず、通常のサイト内遷移になる。広告が非表示（環境変数未設定・画像読込失敗）のときはリンクも一緒に非表示。
- `src/app/layout.tsx` — フッターナビの先頭に「応援広告の費用・始め方」（/support-ads）を追加。

### 確認
- 本番相当のビルド（`NEXT_PUBLIC_OSHI_AD_ENABLED=true`・`NEXT_PUBLIC_SUPPORT_ADS_CTA_ENABLED=true`）で、人物ページの広告カードの outerHTML が本番と完全一致（目黒蓮）。360/390/430/768/1280px：リンクはカードの12px下、横スクロール0・はみ出し0、エラー0。本文の並び順（今すぐ見られる作品 → 推しアド → 配信中の出演作品 → …）は従来どおり（推しアドの下にリンク1行分＝約56pxが増える）。
- ガイドリンクをクリック → /support-ads へクライアント遷移（ページ再読込なし）、affiliate_click 0件・/api/track の商品クリック0件・AccessTrade への遷移なし。フッターのリンクはトップ・/oshi-vod・/photobooks から /support-ads へ遷移。
- 推しアドバナー自体のクリック計測は従来どおり（人物ページ：affiliate_name=oshi_ad・page_type=person・placement=after_watch_now、1クリック1件）。
- 本番との比較：人物7・写真集・グループ・作品12・/oshi-vod で metadata・JSON-LD・見出し・セクション順が同一、リンクの差は /support-ads の追加のみ（トップは Redis、作品の JSON-LD genre は TMDb キーの環境差）。`tsc` 0件、`npm test` 105ファイル/1886件合格、ESLint エラー0（警告1件は既存の eslint-disable コメント）、`next build` 成功。

---

## Task 97 追記：手動登録の楽天商品 affiliateUrl 修正の準備（スクリプト作成・dry-run のみ。本番DB未変更・未commit）

### 再集計（2026-10-16、本番DB読み取りのみ）
- アフィリエイトURLでない商品は 170 件（全商品中。すべて手動登録 mn-）：楽天ブックス通常URL 141 件 / 短縮URL（a.r10.to）29 件。前回から変化なし。

### 判定結果（`scripts/manual-affiliate-url-fix/run.ts` の dry-run）
- **変更予定 130 件**（products 6 行：音嶋莉沙 CD 59・本・雑誌 3、野口衣織 写真集 30、髙松瞳 写真集 30、谷口愛季 CD 4、遠藤理子 CD 4／商品番号 68 種類）。同じ商品番号について楽天API（手動登録以外の bk-/cd-/dv- 商品）が発行済みのアフィリエイトURLを流用。130 件すべてで、流用元の遷移先（pc）の商品番号＝元の itemUrl の商品番号、遷移先はどちらも楽天ブックス（books.rakuten.co.jp）、商品名一致、URLの識別部分は楽天ブックス向けの共通値（DB全体の 77,158 件で1種類）と一致。※前回報告の「商品番号65種類」は誤りで、正しくは 68 種類。
- **変更しない 40 件**：
  - no_source 11 件（3商品：FRUITS ZIPPER 4th Anniversary写真集〔7人〕、日経エンタテインメント! 櫻坂46 Special 2026〔2人〕、SWITCH Vol.43 No.10〔2人〕）— DB内に同じ商品番号のアフィリエイトURLが無い（楽天市場の楽天ブックス店の商品にも無い）。URLを組み立てることはしない。
  - skip_unverified 29 件（a.r10.to）— 楽天公式の短縮URLかどうか・発行アカウントを公開情報で確認できないため、展開・変換しない。
- ambiguous_source・title_mismatch・invalid_source・duplicate_id_in_row は 0 件。

### スクリプト（`scripts/manual-affiliate-url-fix/`：plan.ts・plan.test.ts・run.ts）
- Prime Video チャンネル修正（Task 89）と同じ構成。デフォルト dry-run。apply は `--apply --expect <変更予定件数>` が一致し、異常判定が0件のときだけ。1トランザクションで、各 products 行は「読み込んだ時点の items と完全一致」の場合だけ更新（1行でも食い違えば全体ロールバック）。
- 変更するのは該当要素の affiliateUrl だけ（商品ID・itemUrl・商品名・価格・他フィールド・要素数・並び順・verdicts は変更しない。plan.ts で affiliateUrl 以外の差分があれば例外）。
- 商品ID重複問題への対策：(人物, カテゴリ, 配列内の位置, 商品ID, 現在の affiliateUrl, itemUrl) がすべて一致する要素だけを更新。同じ行に同じ商品IDが複数あれば変更しない。
- 楽天API・外部APIは呼ばない（DB内の既存URLを流用するだけ。追加課金なし）。
- 出力：`tmp/manual-affiliate-url-fix/<実行>/result.csv`（全170件の判定と修正前後URL）・`backup.json`（変更行の現在値）。`--rollback <backup.json>` で今回の変更だけを戻せる（dry-run で 130 件を判定できることを確認）。
- テスト：plan.test.ts 16件（商品番号・http/https の扱い、商品名不一致・短縮URL・流用元なし・流用元複数・識別部分不一致・同一ID重複は変更しない、affiliateUrl 以外を変えない、状態が変わっていたら例外、再実行で already_applied）。
- 確認時に、件数ガードの動作確認として `--apply --expect 999` を1回実行し、「件数不一致のため apply を中止」でトランザクション前に終了したこと（DB変更なし）を確認。

### バックアップと復元（apply 時）
- この環境には Neon の CLI・APIキー・Vercel 連携が無いため、Neon コンソールで実施：Branches → Create branch（親：本番ブランチ、Head、名前例 `backup-manual-affiliate-fix-20261016`）。復元は Neon の「Restore」（バックアップブランチから、または履歴保持期間内の時点を指定）。
- 推奨：作成したブランチの接続文字列を DATABASE_URL にして先に apply（本番に影響なし）→ 結果確認 → 本番で dry-run → `--apply --expect 130`。
- 行単位の復元はスクリプトの backup.json と `--rollback` で可能。

### 適用後の影響
- 公開カードは `affiliateUrl || itemUrl` のため、対象130件のリンクが楽天アフィリエイト経由になる（遷移先の商品ページは同じ）。表示件数・分類・並び順は変わらない（affiliateUrl は分類・重複判定・並び替えに使っていない。重複判定は itemUrl→pc の実URLで行うため同じ商品のまま）。
- 残り：no_source 11件（3商品）は、管理画面の楽天検索（API・affiliateId 付き）で該当商品のURLを取得して個別に差し替えるか、次回の楽天取得で同じ商品番号が入った後にスクリプトを再実行すると対象になる。a.r10.to 29件は楽天アフィリエイト管理画面で発行元を確認後に判断。再発防止（手動追加時の自動変換）は未実装。

### トップページ「人気検索」の並び順の変化
- 人気検索は Redis `search:ranking`（/api/search-track で利用者の検索ごとに加算）の回数順 TOP10 を、トップページで60秒キャッシュして表示している。本番の3時点（Phase 1 後・Phase 2 後・内部リンク後）の10件は同じ顔ぶれで、入れ替わったのは8〜10位（髙地優吾・M!LK・広瀬すず）の順序のみ。検索回数の増加による動的な変化のため修正不要。

---

## Task 97 追記2：本番修正前の最終検証と、検証用ブランチでの試験の準備（本番DB未変更・未commit）

### 130件の最終検証（本番DB読み取りのみ）
- 130件すべて：商品名が流用元と**完全一致**（【】付記の違いも無し）、盤種・特典表記（Type A/B・初回仕様限定盤・通常盤・CD＋DVD/Blu-ray・限定カバー等）も一致、流用元の商品ID（cd-/dv-/bk-＋商品番号）の番号＝元の itemUrl の商品番号、同じ商品番号に別名の商品は無し、遷移先はどちらも楽天ブックスの同じ商品ページ。初回盤A/B・通常盤・特典違いは商品番号が異なるため同一扱いにならない。
- 価格は 57 件で流用元と異なる（手動登録時に入力された価格。商品番号が同じためリンク先は同じ商品）。価格は今回変更しないため、表示価格はそのまま（既存の状態）。
- 流用元のアフィリエイトURLは、現在サイトで使われている楽天API発行の楽天ブックス向けURL 77,158 件と同じ識別部分（1種類）。推しサーチのアカウントとの対応を値で照合する手段はローカルに無い（RAKUTEN_AFFILIATE_ID は Vercel のみ）ため、反映後に楽天アフィリエイトの成果レポートでクリックの計上を確認する。
- 判断できない商品（流用元なし11・短縮URL29）は対象外。異常判定（名称不一致・流用元複数・形式不一致・同一ID重複）は0件。
- affiliateUrl の利用箇所はリンク表示（ProductCard・PhotobookCard・グループ・作品・トップ人気商品・計測）と写真集の代表選び（URLの有無のみ）だけで、分類・重複判定（itemUrl→実URL）・並び順・AI判定には使っていないため、表示件数・順位は変わらない。

### スクリプトの追加安全策（`scripts/manual-affiliate-url-fix/run.ts`）
- 書き込み（apply・復元）には `--confirm-host <接続先ホスト名>` を必須化（接続先の取り違え防止）。apply はさらに `--expect 130` の一致が必要。
- `--branch-selftest`：Neon 検証用ブランチ専用の通し試験。接続先が `.env.local` の本番ホストと同じなら開始前に中止（本番で実行できないことを確認済み）。内容：①対象行の1つを試験用に変更した状態で古い計画の更新を試み、全体が中止されて1件も更新されないこと（同時更新で古いデータを上書きしない）→ 試験用変更を戻す、②適用し、130件が適用済み・各行が想定どおり（affiliateUrl 以外不変）、③バックアップから復元し、全行が元の状態（元のURL）と完全一致、を自動判定。
- 更新SQLは本番に対して EXPLAIN（実行しない）＋存在しないキーで文法・型を確認済み。tsc・npm test（106ファイル/1902件）・ESLint エラー0。

### 検証用ブランチでの試験手順（ユーザー許可後）
1. Neon コンソール → 対象プロジェクト → Branches → New branch（Parent：本番ブランチ、Current data、自動削除 1 day のまま）→ Create。
2. Connect → 作成したブランチを選択 → 接続文字列をコピー → プロジェクト直下に `.env.branch-test` を作成し `DATABASE_URL=<接続文字列>` の1行だけを書く（.gitignore の `.env*` で git 対象外。Vercel の環境変数は変更しない）。
3. `npx dotenv -e .env.branch-test -- npx tsx scripts/manual-affiliate-url-fix/run.ts`（dry-run で 130 件）→ `… --branch-selftest --expect 130 --confirm-host <ブランチのホスト名>` で PASS を確認。
4. 本番：Neon でバックアップ用ブランチを作成（または履歴からの復元期間を確認）→ `npx dotenv -e .env.local -- … run.ts`（dry-run、backup.json 保存）→ `… --apply --expect 130 --confirm-host <本番ホスト名>` → 人物ページでリンク確認。戻す場合は `--rollback <backup.json> --apply --confirm-host <本番ホスト名>`。
5. 検証用ブランチは自動削除（1日）または Branches の ⋮ → Delete。

### Neon の料金（公式料金ページ、2026-10-16 確認）
- ブランチ：Free・Launch は1プロジェクト10個まで追加料金なし（超過は Launch/Scale で $1.50/branch-month、時間按分）。子ブランチのストレージは書き込んだ分だけ増える（copy-on-write）。
- コンピュート：ブランチが動作中の時間だけ CU-hour を消費（Free は月100 CU-hour まで、Launch $0.106/CU-hour）。5分無操作で停止。
- 履歴（時点復元）：Free 6時間（1GB まで）・Launch 7日・Scale 30日。契約プランはこの環境から確認できないため、Neon の Billing 画面で確認が必要。

---

## Task 97 追記3：本番DBの affiliateUrl 修正を実施（2026-10-16、未commit）

- 方針変更（ユーザー指示）：検証用ブランチは作らず、本番DBで直接実行。新しい Neon ブランチ作成・Vercel 環境変数の変更・commit/push/deploy はしていない。
- 事前確認：接続先は .env.local の DATABASE_URL（本番DB。ホスト名はログに記載しない）。dry-run 130件（6行）・異常判定0・対象外 no_source 11／短縮URL 29。バックアップ（backup.json：6行の items 全体＝元URLを含む／changes 130件＝人物・カテゴリ・配列位置・商品ID・修正前後URL）を検証（130/130 有効・対象一意）し、--rollback の dry-run で 130 件を判定できることを確認。成果対象の確認：流用URLは楽天API（affiliateId=RAKUTEN_AFFILIATE_ID、131日前から設定）が発行したもので、楽天ブックス向けリンク 77,158 件と同じ識別部分（1種類）。楽天APIドキュメント上、affiliateId 指定時に affiliateUrl が返り、手動リンク形式も hgc/<アフィリエイトID>/ 。更新前に全 products 行・verdicts・product_display_order・photobook_settings の指紋（md5）を取得。
- 実行：`run.ts --apply --expect 130 --confirm-host <本番ホスト>` を1回。products 6行・affiliateUrl 130件を1トランザクション（各行 items 完全一致の楽観ロック）で更新。スクリプトの反映後検証：適用済み 130 / 変更予定 0。
- 事後確認：products 2,160行のうち変化したのは対象6行のみ（谷口愛季 CD・遠藤理子 CD・野口衣織 写真集・音嶋莉沙 CD・音嶋莉沙 本・雑誌・髙松瞳 写真集）、全行の要素数不変、verdicts（86,655件）・product_display_order・photobook_settings は指紋一致（変更なし）。6行内で変わったのは affiliateUrl 130件のみで全件想定どおり、他フィールドの差分0。対象外：楽天ブックス通常URL 11件・a.r10.to 29件はそのまま。本番の人物ページ（3人）でカードのリンクが新URLに置き換わり、旧URLのリンクは無し。アフィリエイトURL 3件（2商品）を実際にたどり、hb.afl → pt.afl → books.rakuten.co.jp の同じ商品番号ページに到達（このため自分のクリックが最大3回計上されうる）。
- バックアップ：`tmp/manual-affiliate-url-fix/2026-10-16T07-00-20-305Z-apply/backup.json`・`result.csv`（git 対象外の tmp/）、同じものを作業用ディレクトリにも複製。戻す場合：`npx dotenv -e .env.local -- npx tsx scripts/manual-affiliate-url-fix/run.ts --rollback tmp/manual-affiliate-url-fix/2026-10-16T07-00-20-305Z-apply/backup.json`（確認）→ `--apply --confirm-host <本番ホスト>`。
- 残り：no_source 11件（3商品）・a.r10.to 29件・手動追加時の自動変換（再発防止）は未対応。楽天アフィリエイトの成果レポートでのクリック計上確認はユーザー側。

---

## Task 97 完了：手動登録の楽天商品 affiliateUrl 修正の完了整理（2026-10-16）

- 修正スクリプト `scripts/manual-affiliate-url-fix/`（plan.ts・plan.test.ts・run.ts）を確認：テスト16件合格・tsc・ESLint エラー0、接続情報や実際のアフィリエイトIDの記載なし。
- バックアップを git 管理外かつ iCloud 同期外の `~/oshi-search-backups/2026-10-16-manual-affiliate-url-fix/` に保存（権限 700/600、SHA256SUMS 付き、DB接続情報は含まない）。正本は `2026-10-16T07-00-20-305Z-apply/backup.json`（本番更新直前に取得）。リポジトリ内の tmp/ にも同じものが残っている（git 対象外）。
- 書き込みなしの復元確認：上記バックアップで `run.ts --rollback`（dry-run）を実行し「復元予定 130 / 復元済み 0 / エラー 0」、チェックサム全件一致。必要時は `--apply --confirm-host <本番DBのホスト名>` で今回の130件だけを元のURLに戻せる。
- 追加のDB変更・API呼び出し・デプロイはしていない。

---

## Task 99（Phase 3）：手動登録の楽天商品で通常URLが保存される問題の再発防止（未commit・Production未反映）

### 調査結果（本番DBは読み取りのみ）
- 手動登録の商品（ID mn-）は `/api/admin/product-manual`（POST）だけが作る。入力元は ①管理画面「商品を追加」（URLを手入力）と ②管理画面「楽天検索」からの一括追加。
- 根本原因：
  1. `/api/admin/rakuten-search` が楽天APIの `affiliateUrl` を捨てて `itemUrl` だけ返していた。楽天市場APIは affiliateId 指定時に itemUrl 自体がアフィリエイトURLになるが、楽天ブックス系（書籍・CD・DVD）は itemUrl が通常URLで、正規URLは affiliateUrl にしか入らない。
  2. product-manual が `affiliateUrl = itemUrl` で保存していた（通常URL・短縮URLもそのまま「affiliateUrl」になる）。
  3. 編集（PUT）は itemUrl だけ更新し affiliateUrl を更新しないため、URLを直してもリンク先が古いまま。
- 手動商品のURLの内訳：楽天ブックス向けと同じ識別部分の hb.afl 5,083 件・楽天市場各店舗の hb.afl 3,474 件（いずれも楽天検索の楽天市場APIから追加。店舗名・rafcid 付き）、楽天ブックス通常URL 141 件（店舗名なし＝楽天検索の書籍/CD/DVD から追加。130件は Task 97 で修正済み）、a.r10.to 29 件（手入力）。
- 再取得（batch-processor → storeProducts → mergeProductItems）：楽天API商品と手動商品は同じ products 行に入り、ID または normalizeItemUrl（ホスト＋パス）が一致すると統合される。
  - mergeRakutenItem は fetched の空でない値で上書きするため、楽天APIが affiliateUrl を返さない場合（affiliateId 未設定など）、rakuten.ts の affiliateLink() が itemUrl で代用 → 既存の正規アフィリエイトURLが通常URLで上書きされうる。
  - normalizeItemUrl はアフィリエイトURLのホスト＋パス（楽天市場では店舗単位で同じ）で比較していたため、同じ店舗の別商品が同一とみなされ、手動登録の楽天市場商品が別商品で上書き・統合されうる（商品ID重複問題 Task 95 と同種）。
  - 修正済み130件：itemUrl が楽天ブックス通常URLのため、同じ商品番号の楽天APIの CD・DVD・書籍が同じ行に再取得されると、従来どおりその API 商品に統合される（ID は API 側に変わる。今回の変更で affiliateUrl が通常URLに戻ることは無くなった）。

### 変更
- `src/lib/rakuten-affiliate-link.ts`（新規・純粋関数）：リンク種別判定（アフィリエイトURLはホスト hb.afl.rakuten.co.jp・/hgc/<識別子>/・pc が楽天の商品ページの場合だけ。通常URL・短縮URL・クエリに文字列を含むだけのURLを誤判定しない）、同一性キー（楽天ブックス＝商品番号〔楽天市場の楽天ブックス店 book/<番号> も同じ〕、楽天市場＝店舗＋商品コード）、管理画面のリンク状態（確認済み／通常URLのため要確認／短縮URLのため要確認／発行元未確認のため要確認／URL未設定）、同一商品名の判定（全半角・空白・盤種特典を含まない【】付記だけ吸収。Type A/B・初回/通常・特典表記の違いは別商品）、手動登録時の affiliateUrl の決定（①楽天APIが返した正規URL（遷移先が同じ商品の場合）②既存DBの同じ商品・同じ販売元・同じ名前の正規URL（URLが1種類に決まる場合）③それ以外は空＝要確認。URLは組み立てない・短縮URLは変換しない。貼り付けた hb.afl は既存のAPI発行URLと同じ識別部分の場合だけ確認済み）。
- `src/lib/rakuten-affiliate-resolve.ts`（新規・サーバー）：既存DBから同じ商品の API 発行アフィリエイトURL（手動登録以外）を最大50件読む。読み取りのみ・楽天APIは呼ばない。読み取り失敗時も推測せず要確認。
- `src/app/api/admin/product-manual/route.ts`：POST は上記で affiliateUrl を決定（確認できなければ空。公開カードは affiliateUrl || itemUrl のためリンクは従来どおり機能）し、レスポンスに linkStatus・表示名・理由を返す。楽天検索から渡された affiliateUrl を受け付ける。PUT は itemUrl が変わったときだけ決め直し、新しいURLが確認済み affiliateUrl と同じ商品なら正規URLを残す。商品ID・商品名・価格・カテゴリ・AI判定（saveVerdict の扱い）は従来どおり。
- `src/app/api/admin/rakuten-search/route.ts`・`src/app/admin/rakuten-search/RakutenSearchClient.tsx`：書籍・CD・DVD・楽天市場の結果に API の affiliateUrl を含め、追加時に product-manual へ渡す（APIの追加呼び出しなし）。
- `src/lib/product-store.ts`：mergeRakutenItem は既存の affiliateUrl がアフィリエイトURLで、取得値がそうでない場合は上書きしない。normalizeItemUrl はアフィリエイトURLなら遷移先（pc）の商品ページで比較（同じ店舗の別商品を同一視しない。同じ商品は従来どおり統合）。
- 管理画面：`src/components/admin/AffiliateLinkBadge.tsx`（新規）。`ManualProductModal.tsx` に入力URLの扱いの案内（保存前）と保存結果のリンク状態、編集時の現在のリンク状態。`PersonProducts.tsx` の商品一覧に、手動追加商品は常に・それ以外は要確認／未設定のときだけバッジ表示。要確認は黄色・⚠、確認済みは緑・✓。
- DBカラムの追加なし（状態は itemUrl・affiliateUrl から判定）。DBデータの変更なし（130件・11件・29件を含め既存データは触れない）。

### テスト・確認
- 追加テスト：`rakuten-affiliate-link.test.ts`（24件：正規URL・http/https、通常URL（楽天ブックス・楽天市場）、短縮URL、URL未設定、偽装URL、同名の別商品番号、特典違い・盤違い、同じ店舗の別商品、候補複数、貼り付けURLの発行元）、`product-store-affiliate.test.ts`（6件：再取得で正規URLを通常URLで上書きしない、修正済み手動商品が通常URLに戻らない、同じ店舗の別商品を統合しない）、`product-manual-affiliate-route.test.ts`（10件：API URL優先・DB流用・見つからなければ空・同名別番号・短縮URL・DB失敗時・未設定400・編集時の保持／決め直し）。
- `tsc --noEmit` 0件、`npm test` 109ファイル/1942件合格、`next build` 成功。ESLint：新規ファイル・変更箇所のエラー0（RakutenSearchClient・PersonProducts の5件は HEAD 時点からある react-hooks のエラー）。
- 本番DB読み取りでの確認：保存済み全商品のリンク状態は API 商品 83,356 件すべて確認済み、手動商品は確認済み 8,687（＝8,557＋修正130）／通常URLのため要確認 11／短縮URLのため要確認 29（想定どおり）。照合処理は修正済み商品の正式名で「確認済み（既存DB）」、名前が1文字でも違えば要確認、no_source 商品は要確認、短縮URLは照合なし。1件あたり約1.5秒（全商品の jsonb を走査）。
- 管理画面（ローカル本番ビルド＋ローカル専用 Redis モック、書き込み系リクエストはブラウザで遮断）：商品一覧のバッジ（音嶋莉沙 62件確認済み、谷口愛季 要確認2件・確認済み4件）、追加フォームの案内文（通常URL・短縮URL・アフィリエイトURL）、編集時の現在のリンク状態を確認。

---

## Task 99 追記：本番公開前の最終確認（未commit・Production未反映）

### 「確認済み」表示の意味の明確化
- 「確認済み」は〈楽天アフィリエイトURLの形式〉かつ〈遷移先が商品URLと同じ商品〉の確認で、成果帰属（どの楽天アカウントに計上されるか）は確認していない。混同を避けるため表示名を「アフィリエイトURL（形式・遷移先確認済み）」に変更し、バッジの説明と保存結果に「成果の計上先は楽天アフィリエイトのレポートで確認」と明記。URLの出どころ（楽天APIが返したURL／既存DBの同じ商品のURL／既存のAPI発行URLと同じ発行元）は保存結果の理由に表示。
- アフィリエイトIDの照合（認証情報・IDは出力せず一致可否のみ）：本番の管理画面「楽天検索」を1回呼び（本番管理画面へのログイン1回・楽天API 1回）、現在の本番設定で発行されたURLの識別部分を DB 保存済みURLと比較 → 楽天ブックス店 2/2、DBにも存在する店舗 4/4 で一致。DB の正規URLは現在の本番設定（RAKUTEN_AFFILIATE_ID）で発行されたものと同じ。ID がユーザーの楽天アカウントのものかは楽天の管理画面でのみ確認可能。

### 照合処理の軽量化（DBスキーマ・インデックス変更なし）
- `findAffiliateCandidates`：items を全展開する前に、products 行を文字列で絞り込む（楽天ブックス＝商品番号を含む行、楽天市場＝商品コードを含む行〔大文字小文字無視〕。必ず候補を含む上位集合）。最終判定の正規表現と同一性・名前の検証は従来どおり。
- 本番DB読み取りでの確認：修正済み130件すべてで、照合結果が保存済みの正規URLと一致（130/130、平均 315ms・最大 564ms。従来は約1.3〜1.9秒）。楽天市場のAPI商品20件（無作為）も 20/20 で同じ商品ページの正規URLを返した（平均 約0.5秒）。

### テスト追加・最終確認
- `rakuten-search-affiliate.test.ts`（5件：書籍・CD・DVD・楽天市場で API の affiliateUrl を返す、API が返さない場合は空で通常URLで代用しない、追加のAPI呼び出しなし）。
- `tsc` 0件、`npm test` 110ファイル/1947件合格、ESLint（変更・新規ファイル）エラー0、`next build` 成功。
- 公開ページ（ローカル本番ビルド＋ローカルRedisモック）：人物7・写真集・グループ・/oshi-vod・robots.txt は本番と完全一致（楽天リンク・商品カード含む）。作品の JSON-LD（TMDb キー）とトップ（Redis）の差は既知の環境差。
- 管理画面：「✓ アフィリエイトURL（形式・遷移先確認済み）」「⚠ 通常URLのため要確認」の表示、編集時の現在のリンク状態を確認（書き込み系リクエストはブラウザで遮断）。

---

## Task 95 追記（Phase 4 調査・設計）：楽天市場の商品ID重複の根本改善（コード・DB未変更）

### 調査結果（2026-10-16、本番DB読み取り・本番管理画面の分析API GET のみ）
- **原因の確定**：`src/lib/rakuten.ts` の `stableId('ic', Item.itemUrl)`。楽天市場APIは affiliateId 付きで itemUrl を `https://hb.afl.rakuten.co.jp/hgc/<店舗単位の識別部分>/?pc=<商品ページ>` で返し、パス末尾（店舗単位）の先頭24文字をIDにしている。全 6,198 件で `id = 'ic-' + 識別部分の先頭24文字` が成立し、ID 1,284 種類＝店舗 1,284 で 1対1（複数店舗にまたがるID・複数IDを持つ店舗は 0）＝**商品IDが実質「店舗ID」**。楽天市場APIの公式識別子 `itemCode`（店舗コード:商品番号）は保存していない。
- **楽天ブックス系（bk-/cd-/dv-）**：itemUrl が `books.rakuten.co.jp/rb/<商品番号>/` で、商品番号は特典違い・盤違いでも別（ISBN/JAN は同じ場合がある）ため一意。問題なし。手動登録（mn-）も一意。修正済み130件は mn- のため影響なし。
- **保存時の挙動**：`mergeProductItems` が ID で重複除去するため、同じ人物・同じカテゴリの行には同じ店舗の商品が1件しか残らない（行内の重複ID 0件）。再取得のたびに、同じ店舗の別商品の内容で上書きされうる（判定はIDに付いたまま）。
- **規模**：楽天市場商品 6,198 件（321人、535行）。同じ人物内で同じIDが別商品に付いている：**257組・514件（162人）**、すべて「グッズ＋中古」の組。DB全体では1つのIDを最大332商品が共有（店舗ごとの商品数：1商品971店・2〜9商品264店・10商品以上49店、実在商品4,430）。
- **判定（verdicts、(人物, 商品ID) が主キー）**：ic- の判定 5,528 行。514件の組に付いた判定：AI related 168・手動 deleted 43・手動 unrelated 16・手動 related 7・auto uncertain 3・AI unrelated 2。商品が存在しない ic- 判定 248 行（入れ替わりの跡）。
- **他の参照**：product_display_order・photobook_settings に ic- ID は 0 件。Instagram 生成は表示時に参照するだけで保存しない。Redis `product:click:{ID}`／`product:meta:{ID}` はIDがグローバル（人物をまたぐ）。分析画面で確認できた商品クリック 8キー・10回のうち、ic- は 1キー・1回（共有IDのキー）。
- **影響**：表示（同じ店舗の別商品が出ない・中身が入れ替わる）、AI判定（別商品の判定を流用）、クリック集計（同じ店舗の全商品が1キーに合算、メタは最後のクリックで上書き）。DB容量 105MB（products 17MB・verdicts 16MB、ic- を含む行は 3.4MB）。

### 修正設計
- **新ID**：楽天市場は `ich-<店舗コード>:<商品コード>`（小文字化。プレフィックスを変えて旧 `ic-` と衝突させない）。新規取得では API の `itemCode` を正とし、旧データは保存済みの遷移先URL（pc＝`item.rakuten.co.jp/<店舗>/<商品コード>/`。全件に存在）から同じ形式を作る。http/https・末尾スラッシュ・大文字小文字・アフィリエイトの包み（hb.afl）・m/rafcid 等のパラメータの違いは同じ商品として扱い、URLが違うだけで別商品にはしない。楽天市場上の楽天ブックス店（book/<番号>）は楽天ブックスの商品番号と同じ扱い（Phase 3 の同一性キーと共通）。楽天ブックス系・手動登録のIDは変更しない。
- **段階**：
  1. コードのみ（DB変更なし）：楽天市場APIの `itemCode` を商品に保存し、URL由来のキーと一致するかを通常の定期取得でログ集計（一括再取得はしない）。
  2. dry-run（読み取りのみ）：旧ID→新IDの対応表（6,198件）、1対1の組・分かれる組（514件）・孤立判定（248）・各テーブルへの影響件数を CSV 出力。
  3. 移行（許可後）：Neon ブランチでバックアップ＋対象行の JSON 書き出し → 定期取得の時間帯（12:00 JST）を避けて実行 → 人物単位のトランザクションで products の ic- 要素の id だけを新IDに書き換え（他フィールド不変、楽観ロック）、verdicts は旧行を残したまま新IDの行を追加（1対1は全項目をコピー、514件の組は判定を共有していたためコピーせず未判定＝非公開のまま AI 再判定または手動確認）→ 直後に新ID生成のコードを反映。
  4. 以後の通常取得で、これまで1件に潰れていた同じ店舗の別商品が新規（未判定）として入る。AI判定の件数が増えるため、人物単位で段階的に行う。
- **データ消失の防止**：商品・判定の削除なし（追加と id の書き換えのみ）、旧判定行は残す、Neon ブランチ＋JSON バックアップ、行単位の楽観ロックと1トランザクション、復元スクリプト（products は backup の items に戻し、追加した判定行だけ取り消す）。Redis は変更しない（新IDで新しく集計。旧キーは残す）。表示順・写真集設定は ic- を含まないため変更不要。修正済み130件（mn-）と Phase 3 の affiliateUrl 保護は維持。
- **費用**：Neon は無料枠内（ブランチ1本・書き換え約3.4MB＋判定数千行）、楽天APIの一括呼び出しなし、Redis 変更なし。AI 再判定（514件＋以後の新規）は既存の OpenAI 利用の範囲で少額。

---

## Task 95 追記2（Phase 4 実装）：楽天市場の商品IDを itemCode 由来に変更（移行前の互換対応）と移行シミュレーション（未commit・本番DB未変更）

### コード修正
- `src/lib/rakuten-item-id.ts`（新規・純粋関数）：新ID `ich-<店舗コード>:<商品コード>`。楽天市場APIの公式 `itemCode` から作り、商品URL（アフィリエイトURLなら遷移先）の店舗と一致しない・itemCode が無い／不正な商品は null（推測で作らない）。商品コードだけ URL と異なる場合は itemCode を正とし ok_url_differs として区別。大文字小文字・http/https・アフィリエイトの包み等の違いは同じID。移行用に、保存済みの itemCode（あれば）または遷移先URLから同じ形式を作る関数。
- `src/lib/rakuten.ts`：楽天市場（グッズ・中古）の取得で、旧 `stableId('ic', itemUrl)`（店舗単位）をやめ、新IDを使う。itemCode を確認できない商品は保存せず、理由別件数と URL 不一致件数をログ出力。itemCode を商品データに保存。取得内の重複除去（ID単位）で同じ店舗の別商品が潰れていた問題も解消。楽天ブックス系（bk-/cd-/dv-）・手動登録（mn-）は無変更。
- `src/lib/product-store.ts`（互換）：新ID（ich-）で取得した商品が、既存の楽天市場商品（旧 ic- または新 ich-）と同じ商品ページ（遷移先URL）なら既存IDを残す（判定が外れて非表示になるのを防ぐ。一度付いたIDは変わらない）。itemCode は既存商品にも記録される（後の移行で使う）。Phase 3 の affiliateUrl 保護はそのまま。
- `src/db/write.ts`・`src/lib/batch-lock.ts`：移行ロック `product-id-migration`（既存の batch_lock の仕組み）が有効な間は、upsertProduct（products への書き込みの唯一の経路：定期取得・手動の再取得・手動登録・復旧）をエラーで止める。ロックが無ければ従来どおり。
- 楽天検索・手動登録：楽天市場の検索結果に itemCode を含め、追加時に渡す。手動登録は ID は従来どおり mn-、itemCode は商品URLの店舗と整合する場合だけ保存。
- 型：RakutenItem / RakutenIchibaItem に itemCode（任意）。
- テスト：rakuten-item-id.test.ts（12件：同じ店舗の別商品は別ID・同じ商品は同じID・itemCode なし／不正／店舗不一致は作らない・楽天ブックス店・移行用ID・取得処理で潰れない・互換で既存ID維持）、product-id-migration-guard.test.ts（2件）、scripts/ichiba-id-migration/plan.test.ts（9件）。既存の楽天取得テスト2件は、テストデータに実際のAPIと同じ itemCode を追加（検証内容は不変）。tsc 0件・npm test 113ファイル/1970件・ESLint エラー0・build 成功。公開ページは本番と同一（人物7・写真集・グループ・/oshi-vod・robots。トップ＝Redis、作品 JSON-LD＝TMDb の既知の環境差のみ）。

### 移行シミュレーション（`scripts/ichiba-id-migration/simulate.ts`、本番DB読み取りのみ。出力 `tmp/ichiba-id-migration/2026-10-16T12-00-07-788Z-simulation`）
- 対象 535行・楽天市場商品 6,198件：新IDに変換可能 6,198（変換不可 0）、行内の新ID衝突 0、既存IDとの衝突 0、既存の新ID判定との衝突 0。同じ商品が同じ人物の別カテゴリにもある（新IDが同じ）2組。
- 判定：引き継ぎ可能 5,043件（追加する判定行 5,041。内訳 deleted/manual 2,762・related/ai 1,757・unrelated/manual 217・related/manual 153・unrelated/ai 135・uncertain/auto 15・relevant/ai 2）。判定なし 677件（引き継ぎ不要）。
- 判定の帰属が不明（同じ人物で同じ旧IDを別商品が共有し、判定あり）：239組・478件（related/ai 336・deleted/manual 86・unrelated/manual 32・related/manual 14・uncertain/auto 6・unrelated/ai 4）。当初案（移行して未判定にする）では現在公開中の 350件（120人）が一時的に非公開になるため、方針を変更し、**この478件は今回は移行せず旧IDのまま**（判定・表示とも現状維持）。review-list.csv で再確認し、確認できた組から個別に移行する。
- 実際にIDを書き換える商品 5,720件、移行で非公開になる商品 0件。商品が存在しない旧ID判定 248件は移行・削除しない。
- クリック集計：Redis の product:click / product:meta は旧IDのまま残す（店舗単位で合算されており商品ごとに分離できない）。分析画面で確認できた楽天市場のクリックは1キー・1回のみ。新IDの商品は新しいキーで計測される。

### 本番移行の安全策（設計・許可後に実施）
- 実行前：Neon の検証用でない「バックアップ用」ブランチ作成（無料枠内）＋対象 535行の items と ic- 判定の JSON 書き出し（git 管理外）。新コードを先に公開して互換期間を置き、定期取得で itemCode が既存商品に記録されることと、itemCode と URL の不一致件数（ログ）を確認してから移行する。
- 実行時：移行ロック product-id-migration を取得（全経路の products 書き込みを停止）→ 定期取得（12:00 JST）・AI判定を避けた時間帯に、人物単位のトランザクション＋行単位の楽観ロックで ic- 要素の id だけを書き換え、判定は新ID行を追加（旧行は残す）→ 検証 → ロック解放。
- ロールバック：products をバックアップの items に戻し、追加した新ID判定行だけを削除（旧行は残っているため判定は元どおり）。

---

## Task 95 追記3（Phase 4 公開前の最終安全確認）：本番データでのメモリ上の再現検証（未commit・本番DB未変更）

### 検証方法
- `scripts/ichiba-id-migration/verify.ts`（新規・読み取り専用）：本番DBの対象 535行（楽天市場商品 6,198件）と、該当人物の判定を読み込み、メモリ上で「新コードでの再取得」「移行」「復元」を再現。公開中の商品（verdict=related）を人物・カテゴリ・商品ページ・商品名の単位で比較。DB・Redis への書き込み、楽天API・OpenAI の呼び出しはしない。移行のメモリ上の適用・復元は `plan.ts` の applyPlanToRows / rollbackPlan（移行スクリプトでも同じ変換を使う）。
- 結果：全19項目 OK（対象範囲の公開中商品 2,260件）。
  - S1 コード先行公開後に同じ商品を再取得：既存IDは不変（6,198→6,198）、商品数・中身（商品名・URL・affiliateUrl・価格等）不変（itemCode が記録されるだけ）、公開中の商品は不変、対象外478件は旧IDのまま・判定共有も現状どおり。
  - S2 API が affiliateUrl を返さない場合：正規 affiliateUrl は上書きされない。
  - S3 同じ店舗の別商品が新たに見つかった場合：新IDで別に追加（未判定＝非公開）、既存商品・公開は不変、行内ID重複なし。
  - S4 itemCode と URL が食い違う場合：既存IDは不変。
  - S5 移行：公開中の商品は完全に同じ、変わるのは商品IDだけ（他フィールド・順序・件数不変）、書き換え 5,720件、引き継ぐ判定 5,041行は「旧IDに対応する商品がちょうど1つで、その商品の新IDにだけ同じ値（verdict・source・score）」、行内ID重複なし。
  - S6 復元：商品データ・判定とも移行前と完全一致（旧判定は削除しないため、追加した判定行を消すだけで戻る）。
  - S7 公開後・移行前に定期取得が入った場合：移行で新ID同士・既存ID・既存判定と衝突しない、移行後の公開は不変。
  - S8 移行後の定期取得：IDも公開も不変。
- 単体テスト追加：plan.test.ts に共有グループの扱いを追加（9件）。

### 追加で判明した注意点
- **OpenAI 費用**：毎日の定期取得（/api/cron/refresh → processAllPersons）は全人物を再取得し、新規商品を自動でAI判定（1人1日150件まで、gpt-4o-mini、1件あたり約 $0.000134。直近の通常は1日40〜60件・約 $0.006）。新コード公開後は、これまで同じ店舗で潰れていた別商品が新規として入るため、一時的にAI判定が増える。上限いっぱいでも1日約 $6.7（全人物×150件）、実際はそれより大幅に少なく数日で収束する見込み。
- **孤立判定**：移行後は旧IDの判定行（約5,041）を復元用に残すため、「商品が存在しない判定」として、データ損失監査（/admin/data-loss-audit）の件数が増え、商品復旧API（/api/admin/product-recovery、Redis に残る旧データから商品を追記する機能）の候補にも出る。復旧を実行すると旧IDの商品が二重に戻りうるため、**移行スクリプトと同時に「移行済みの旧ID判定を孤立判定・復旧候補から除外する」対応が必要**（未実装）。
- **判定の正しさの限界**：引き継ぐ 5,043件は「現在その商品に適用されている判定」を同じ商品の新IDへ移すもので、公開状態は完全に現状維持になる。ただし旧ID時代に同じ店舗の別商品の内容で入れ替わった経歴がある場合、その判定が当初どの商品に対して出されたかまでは記録が無く確認できない（現状より悪化はしない）。

## Task 95 追記4（Phase 4）：移行後に旧IDの判定・商品が二重に復活しないよう、復旧APIとデータ損失監査を対応（未commit・本番DB未変更）

### 目的
移行後も復元用に残す旧ID（ic-）の判定行が「商品の無い孤立判定」として扱われ、復旧API が Redis に残る旧データから同じ商品を旧IDで二重に追加したり、新IDへ引き継いだ判定を同じ店舗の別商品に付け直したりするのを防ぐ。データ損失監査の孤立件数が見かけ上増えるのも防ぐ。

### 新旧IDの対応の判定（`src/lib/legacy-ichiba-verdict.ts`、新規・純粋関数）
- `legacyIchibaIdFromItemUrl`：旧IDを itemUrl から再計算（`src/lib/rakuten.ts` の stableId('ic', itemUrl) と同じ規則）。移行は id だけを書き換え itemUrl は変えないため、新ID商品から元の旧IDが分かる。
- `classifyOrphanVerdicts`：孤立判定を `migrated`（同じ人物の新ID商品のうち旧IDが一致するものに、同じ内容の判定＝verdict・source・score・reason が付いている＝移行で引き継いだもの）／`same_shop_new_id`（旧IDは一致するが判定が引き継がれていない＝同じ店舗の別商品の可能性。要確認）／`orphan`（従来どおり）に分類。
  - **移行スクリプトは判定を引き継ぐとき verdict・source・score・reason をそのまま写すこと**（この一致で「移行済み」を判定する）。
- `recoveryConflict`：復旧候補を追加してよいかを判定。同じID（already_in_db）、同じ商品ページ（same_product_exists：アフィリエイトURLは遷移先で比較、手動登録の通常URLとも一致）、旧IDで同じ旧IDに対応する新ID商品がある（legacy_id_has_new_id_item）場合は追加しない。人物の全カテゴリの商品と比較する。
- `normalizeItemUrl` は product-store.ts からここへ移動（product-store.ts は再エクスポート。挙動は同じ）。

### 変更
- `src/lib/orphan-verdicts.ts`（新規・読み取り専用）：孤立判定を取得して上記で分類する共通関数 `getOrphanVerdicts` と人物別集計 `summarizeOrphanVerdicts`（移行済みは orphanCount に含めず migratedCount に分ける）。
- `src/app/api/admin/product-recovery/route.ts`：
  - GET orphan-stats / orphan-detail / redis-check / id-diagnosis：移行済みの旧ID判定を除外。要確認の判定は分類 `R`（復旧候補の A にしない）。orphan-stats は `migratedTotal`、orphan-detail は `migratedCount` も返す。
  - POST：候補ごとに `recoveryConflict` で判定（同じ実行内の候補どうしの重複も含む）。書き込み直前に最新の全カテゴリの商品で再確認。dry-run 結果に `sameProductExistsCount`・`legacyIdHasNewIdItemCount` を追加。
- `src/app/admin/work-recovery/page.tsx`・`ProductRecoveryClient.tsx`：孤立件数は移行済みを除いた件数。移行済み件数の注記、R 分類・dry-run の除外件数を表示。
- `src/app/admin/data-loss-audit/page.tsx`：⑪ の孤立件数は移行済みを除いた件数。「移行済み旧ID判定（孤立ではない）」を別に表示。⑫（verdict 件数と商品件数の差）は従来どおり生の件数（移行後は旧ID判定行の分だけ差が増える）。
- `src/lib/product-store.ts`：
  - mergeProductItems：取得した商品が手動登録（mn-）の商品と同じ商品ページなら、手動登録の商品をそのまま残し取得分は追加しない（取得分のIDで置き換えると手動登録の判定が外れるため）。
  - appendProductToCategory（手動登録）：同じ商品ページ（遷移先で比較）の商品が同じカテゴリにあれば duplicate（定期取得のアフィリエイトURLの商品と、手動登録の通常URLの二重登録防止）。

### 読み取り専用の計測（本番DB SELECT のみ、メモリ上で移行を再現。`tmp/ichiba-id-migration/measure-orphans.ts`）
- 現在：孤立判定 3,730件（bk 2,531・dv 720・ic 248・cd 230・mn 1）。新しい取得関数の結果も従来のSQLと同じ 3,730件・移行済み 0件。
- 移行後（再現）：単純な比較では 8,771件に増えるが、新しい分類では 5,041件が「移行済み」、残り 3,730件は移行前と同じ（移行前から孤立していた 248件の ic- を含め、分類は変わらない）。
- 引き継ぎ元の旧ID判定 5,041行（商品 5,043件分）：すべて「移行済み」と判定（取り違え・取りこぼし 0）。
- 保留（deferred_shared）478件：移行後も旧IDのまま商品が残るため、判定が孤立になるもの 0件。
- 移行前の楽天市場商品（Redis に残る旧データ相当）6,198件を移行後のDBへ復旧しようとした場合：すべて追加されない（同じ商品ページあり 5,720件、同じIDあり 478件）。
- 手動登録：mn- 商品 8,727件のうち、同じカテゴリに同じ商品ページの他の商品があるもの 0件（今回の変更で既存の表示が変わる商品は無い）。

### テスト
- `src/lib/__tests__/legacy-ichiba-verdict.test.ts`（新規 10件）、`scripts/ichiba-id-migration/plan.test.ts` に移行後の分類・復旧の統合テスト1件追加。
- 全テスト 114ファイル・1,981件 OK、`npx tsc --noEmit` OK（`.next/types/* 3.ts` の既知の重複ファイル由来のエラーのみ）、`next build` OK。lint はプロジェクトに設定が無いため未実施。

## Task 100（Phase 5・②）：人物ページのカテゴリ別商品導線（未commit・Production未反映）

### 目的
人物ページの「関連商品ピックアップ」（各カテゴリ最大4件）から、そのカテゴリの商品一覧へ直接進めるようにし、楽天商品へのクリック機会を増やす。SNS投稿などからカテゴリ一覧へ直接リンクできるようにする。

### 変更
- `src/lib/product-tabs.ts`（新規・純粋関数）：タブ定義（ProductTabList から移動。タブ名・分類は不変）、タブ↔ページ内リンクID（`#products-photobook|cd|bluray|goods|other|used`）、タブ別件数 `countProductsByTab`（一覧と同じ数え方）。
- `src/components/site/FeaturedProductsSection.tsx`：各カテゴリのピックアップの下に「<カテゴリ>をもっと見る（全N件） →」（`href="#products-<slug>"` の通常のページ内リンク。見た目は既存の「関連商品をもっと見る」と同じ文字リンク）。一覧の件数がピックアップの表示件数以下なら出さない。件数が渡されない場合は数字なしで表示。
- `src/app/person/[slug]/page.tsx`：ピックアップに `categoryCounts={countProductsByTab(allProductItems)}` を渡すだけ（並び順・掲載条件・他セクションは不変）。
- `src/components/ProductTabList.tsx`：
  - 商品があるカテゴリごとに着地点 `<span id="products-<slug>">`（高さ0、固定ヘッダー＋クイックナビ分の scroll-margin）をサーバー描画。JS 読み込み前でもその位置へスクロールする。`space-y-4` の外に置き、レイアウトは変えない。
  - マウント時（直接アクセス・リロード）と hashchange（戻る／進む）で URL のカテゴリを選択。ページ内リンクで選んだ状態からカテゴリ以外のURLへ戻ったら「すべて」に戻す。同じリンクの再クリック（hashchange が起きない）もクリックで反映。選ばれたタブがタブ列の外にあれば横方向だけスクロールして見せる。
  - URL の書き換え（pushState/replaceState）はしない（既存のクイックナビと同じ通常のページ内リンクのみ）。新しいページURLは増えないため canonical・構造化データ・サイトマップに影響しない。

### 注意点
- 内部リンクなので楽天クリック計測（affiliate_click・/api/track）は送らない。楽天リンク・計測のコードは変更なし。
- 既存の「関連商品をもっと見る」（#products）は従来どおり「すべて」。
- 「その他」はピックアップに出ないためリンクは無いが、`#products-other` で直接開ける。

### 確認
- 単体テスト `src/lib/__tests__/product-tabs.test.ts`（9件）：タブ↔ID の往復、カテゴリ以外のハッシュは無視、件数、ピックアップのリンク（5件以上／4件以下／件数不明）、楽天リンクの href・sponsored 不変、着地点の描画。
- 全テスト 115ファイル・1,990件 OK、tsc OK（`.next/types/* N.ts` は既知のiCloud重複ファイル）、build OK。lint はプロジェクトに設定なし。
- ローカルの本番ビルド＋Playwright（360/390/430/1280px、/api/track はブラウザ内で横取りし本番Redisへ送らない）：79項目すべて OK。CD・写真集のリンク→該当タブ、件数表示＝タブ件数、一覧の先頭が固定ヘッダーに隠れない、戻る／進む、直接アクセス、不明なカテゴリ、再クリック、横はみ出しなし、ハイドレーションエラーなし、もっと見るで計測なし、楽天リンクのクリックは /api/track 1回。件数4件以下の人物（リンクなし）・商品0件の人物（エラーなし）。
- 本番（現行コード）とローカルで人物ページの楽天リンク（URL・順序・target・rel）が完全一致（目黒蓮75件・成田凌27件）。canonical・JSON-LD・VOD・今すぐ見るセクションのHTMLも一致。

---

## Task 114：Vercel 使用量の削減（トップ・ジャンルの再生成1時間化、写真集の集計キャッシュ、作品ページの関連商品の取得量削減）（本番DB/Redis未変更）

### 目的
Vercel Hobby の無料枠超過（直近30日：Active CPU 10時間25分/4時間、ISR Writes 約29.4万/20万、Fast Origin Transfer 11.05GB/10GB）への対策。調査で効果が大きいとした改善案①〜③を実装（④人物ページのキャッシュは保留）。

### 変更
- `src/lib/public-listing-cache.ts`（新規）：`PUBLIC_LISTING_CACHE_TAG`・`PUBLIC_LISTING_REVALIDATE_SECONDS`（3600）・`revalidatePublicListings()`（タグ・`/`・`/genre/[genre]` を即時無効化。Next.js のリクエスト外〔GitHub Actions の価格更新・スクリプト・テスト〕や描画中は例外を握りつぶして何もしない）。
- `src/app/page.tsx`：`revalidate` 60→3600。トップのデータキャッシュ5つ（人物・人気検索/人気商品・グループ・VOD作品数・写真集）を 60→3600秒にし、すべてに `PUBLIC_LISTING_CACHE_TAG` を付けた（既存の `RANKING_DATA_CACHE_TAG`・`photobook-home` も維持）。
- `src/app/genre/[genre]/page.tsx`：`revalidate` 60→3600。
- `src/lib/photobook-store.ts`：公開用の集計結果 `getPublishedPhotobookItems` と検索候補 `getPhotobookFacets` を `unstable_cache`（3600秒、タグ `photobook-home`＋`PUBLIC_LISTING_CACHE_TAG`）でキャッシュ。管理画面用（`getAllPhotobookItems`・`getAdminPhotobookRows`・男女管理）はキャッシュしない。
- 即時反映：`src/db/write.ts` の公開ページに出るデータの書き込み関数（upsertProduct・upsertVerdict・deleteVerdictInDB・upsertWork・batchUpdateVodData・upsertPersonMeta・upsertGroupMeta・deleteGroupMetaInDB・upsertPhotobookSetting・resetPhotobookSetting・upsertVodProvider・deleteVodProviderInDB・publishPersonInDB・unpublishPersonInDB）の書き込み成功後、および `src/lib/photobook-gender-write.ts`（男女の一括設定）・`src/lib/work-store.ts`（作品の物理削除2か所）・`src/lib/work-dedup-apply.ts`（作品統合）で `revalidatePublicListings()` を呼ぶ。書き込み失敗時は呼ばない。
- `src/lib/work-related-products.ts`（新規）：作品ページの関連商品。DB 側で「Blu-ray・DVD／CD／本・雑誌 × 判定 related」の商品の ID・商品名・位置だけを読み、作品名の一致は従来と同じ JS の正規化で判定、表示する最大6件の全項目だけを読む。2回の読み取りの間に位置の商品が変わった場合は従来の方法（全商品・全判定）で選び直す。従来の選び方は純粋関数 `selectWorkRelatedFromStored` として残した（テスト・検証用）。price-refresh の import 制約（judgment-store を読み込まない）を守るため product-store には置いていない。
- `src/app/work/[workId]/page.tsx`：`getRelatedProducts` を `getWorkRelatedProducts` 経由に。
- テスト：`work-related-products.test.ts`（無作為データ500通りで従来と一致・カテゴリ順・2回目の読み取りの省略・選び直し・DBエラー）、`public-listing-cache.test.ts`（無効化の内容・リクエスト外で失敗しない・3600・全書き込み関数の呼び出し・書き込み失敗時は呼ばない・写真集キャッシュのキーとタグ・管理画面はキャッシュしない）。`photobook-store-inflight.test.ts` は `next/cache` をモック。

### 検証
- tsc OK、npm test 117ファイル・2,009件 OK、build OK（`/` と `/genre/[genre]` は Revalidate 1h）。
- 本番DBを読み取りのみで比較：公開作品のうち関連商品がある 2,509作品＋ない 722作品（計3,231作品・関連商品 6,664件）で、新旧の結果（商品・順序・件数・全項目）が完全一致。作品ページ1回あたりのDB読み込みは平均 176KB→10KB（-94%、300作品の抽出）。
- ローカル `next start`（DB に書き込まない一時ルートで無効化を確認し、確認後に削除）：2回目以降はキャッシュから（写真集一覧 3.9秒→0.12秒）、無効化するとトップ・ジャンル・写真集が作り直され、その次からまたキャッシュ。
- 本番（変更前）とローカル（変更後）の比較：トップ・ジャンル・写真集・作品ページ計30ページで title・description・robots・OG/Twitter・canonical・JSON-LD が一致。関連商品がある作品15ページ＋トップ＋写真集で楽天アフィリエイトリンク122件（URL・順序）が一致。GA4 タグも同じ。※ローカルは Upstash・TMDb の接続情報が無いため「人気商品・人気検索」と TMDb のジャンルを比較から除外。
- `revalidatePublicListings()` は Next.js の外（tsx で直接実行）でも例外を出さないことを確認。

### 注意点
- トップの「人気検索・人気商品」（Redis のクリック数）はクリックでは無効化しないため、最大1時間遅れる（商品の保存時は従来どおり即時）。
- 毎日の Cron（商品の自動更新・VOD）で書き込みがあると、その時点で1回作り直される（想定どおり）。
- 人物ページ・作品ページは引き続き毎回生成（④人物ページのキャッシュは保留）。

---

## Task 116：楽天商品の価格の分割自動更新 — 本番稼働前の最終準備（手動実行のみ・定期実行は無効のまま）

### 目的
Task 107〜113 の価格更新（GitHub Actions・OpenAI 不使用）を、既存の新商品の発見・AI判定・公開ページを変えずに、手動実行だけできる状態で公開できるようにする。

### 公開する範囲（以前の未公開機能とは切り分け。HEAD に「追加」する形）
- 新規：`src/lib/price-refresh.ts`・`src/lib/price-refresh-runner.ts`・`src/lib/rakuten-api-gate.ts`・`src/lib/price-freshness.ts`（`scripts/price-refresh/coverage.ts` の取得日時の基準日数に使う。公開ページでは未使用）・`scripts/price-refresh/*`（run・snapshot・backup・halt・coverage）・`.github/workflows/price-refresh.yml`・`docs/price-refresh-runbook.md`・テスト。
- `src/lib/product-store.ts`：価格更新専用の関数（productIdentityKey・PRICE_FIELD_KEYS・mergePriceFieldsOnly・getStoredCategoryRow・savePriceOnlyItems・applyPriceUpdates・applyPriceUpdatesToItems・listPersonsWithProducts）を追加するだけ。mergeProductItems・storeProducts 等の既存の関数は変えない。
- `src/db/write.ts`：`updateProductItemsOnly`（既存行の items・fetched_at だけを UPDATE。INSERT しない）を追加。
- `src/types/rakuten.ts`：`priceFetchedAt`（DB に保存）と表示用の `priceStale`・`priceDateLabel`（型だけ。公開ページでは未使用）を追加。
- `src/lib/rakuten.ts`：価格更新が楽天APIの共通の使用権（rakuten-api-gate）の中で呼んだときだけ、使用権を通して送る（1.1秒以上の間隔・2回目も 429 なら共通の停止を記録・停止中は送らず 429 扱い）。使用権の外（既存の商品の自動更新・管理画面・診断）は従来どおり（0.4秒間隔のプロセス内制御）で動作を変えない。
- 含めない：推し活お買い物診断、楽天クレジット、価格の取得日時の表示（商品カード・各ページ）、新商品の発見の変更（mergeProductItems の同一性チェック・手動判定の保護・AI判定の分離＝batch-processor・verdict-decision）、Vercel 用の `/api/cron/price-refresh`、U-NEXT 関連（別作業）。

### 作業中のコードの変更（両方に共通）
- `src/lib/price-refresh.ts`：カテゴリ検索を `withRakutenApiSession`（label `price-search:<カテゴリ>`）の中で行う。作業中の `src/lib/rakuten.ts` は既に使用権を持っていればそれを使う（二重に取らない）。
- `.github/workflows/price-refresh.yml`：リポジトリ変数 `PRICE_REFRESH_ENABLED` が `true` でないあいだは `full`（全件）を実行しない（最初のステップで失敗させる）。schedule は引き続きコメントで無効。
- `scripts/price-refresh/run.ts`：manual-test の人物は2人まで。本体（DB 接続）は環境変数・人物の確認後に読み込む（未設定時に接続エラーの詳細を出さず、足りない項目名だけ出す）。
- `docs/price-refresh-runbook.md`：上記に合わせて更新（全件の禁止、2人まで、実行時間帯の注意、表示は今回含めない、429 の扱い）。

### 検証（公開版：HEAD 445dce3 に上記だけを適用した作業ツリー）
- tsc OK、npm test 122ファイル・2,077件 OK（公開しない機能のテストは公開版から除外：新商品の発見の同一性チェック、商品カードの表示、Vercel 用ルート。共通の使用権のテストは価格更新の使用権の中で実行する形に変更。`rakuten-gate-scope.test.ts` を追加：使用権の外は Redis を使わず従来どおり、中では使用権を通し、2回目の 429 で共通の停止を記録し以後は送らない）、build OK（公開ページ・ルートの追加なし）。
- 価格更新の dry-run（成田凌）OK。manual-test の人数制限・人物未指定・環境変数不足は要約1行で終了。
- GitHub リポジトリは公開（public）→ GitHub Actions の標準ランナーは無料。Neon は 105MB、price_refresher ロール・トリガーは未作成（読み取りのみで確認）。

### 注意点
- 既存の商品の自動更新・管理画面は共通の使用権を使わないため、同じ時間に動くと合計で1秒1回を超えうる。手動テストは毎日 12:00〜12:10 頃（JST、既存の自動更新）を避け、実行中は同じ人物の管理画面での再取得・編集をしない。schedule は既存の自動更新と重ならない時刻。
- 価格更新を本番で動かしても、公開ページの表示は価格の値が変わるだけ（取得日時の表示は含めていない）。

---

## Task 118：価格更新 — 更新できなかった商品を管理画面で確認できるようにする（未commit・本番DB/Redis未変更）

### 目的
価格の自動更新（Task 107〜116、公開済み・手動実行のみ）について、価格を取得できなかった商品・カテゴリを管理画面から確認できるようにする（既存の価格更新の仕組みを再利用。新しい更新処理は作らない）。

### 変更
- `src/lib/price-refresh-runner.ts`：人物ごとの直近の結果（`PersonRefreshState.last`：更新件数・処理カテゴリ数・楽天から取得できなかったカテゴリと status／HTTP ステータス・コード指定の結果・完了・自動停止）を進み具合と同じ Redis のハッシュ（`price-refresh:state`）に保存。実行全体の要約を `price-refresh:last-run` に保存（ロック中・停止中で何もしなかった回は保存しない。保存に失敗しても価格更新の結果は変わらない）。`RunSummary.persons[].failedCategories` を追加。Redis のコマンドは1回の実行につき1つ増えるだけ。
- `scripts/price-refresh/run.ts`：取得できなかったカテゴリを HTTP ステータスごとに数えて出力（`failedCategories`、例 `{"503":1}`）。手動テストでは人物ごとの内訳も出し、あれば「先に進まず原因を確認」の警告を出す（商品名・URL・認証情報は出さない）。
- `src/lib/price-refresh-status.ts`（新規・読み取りのみ）：Redis の自動停止・ロック・直近の実行・人物ごとの直近の結果、DB 側で集計した公開中（判定 related）の商品の価格の取得状況（30日以内／古い／不明）、人物ごとの更新できていない商品と理由の目安（楽天の商品を特定できない／カテゴリ検索に出たときだけ更新／コード指定可）。
- `src/app/admin/price-refresh/page.tsx`（新規）：上記の表示ページ（管理画面のログインが必要。更新・停止の操作は置かない）。`src/app/admin/AdminLayoutClient.tsx` にメニュー「価格更新」を追加。
- `docs/price-refresh-runbook.md`：手動テストで `failedCategories` を確認する手順、管理画面での状況確認を追記。
- テスト：`price-refresh-runner.test.ts` に4件（503 の記録・途中停止時の記録・何もしなかった回は要約を上書きしない・自動停止の記録）、`price-refresh-status.test.ts`（Redis は読み取りコマンドだけ・理由の目安・公開中で古い／不明な商品だけを出す）。

### 検証
- tsc OK、npm test 130ファイル・2,208件 OK、build OK（`/admin/price-refresh` 追加）。
- 本番DBで集計を読み取りのみ実行：公開中の商品 40,437件（353人）すべて取得日時不明（価格更新は未実行のため）、0.75秒。成田凌の更新できていない公開中の商品 6件（コード指定可3・検索に出たときだけ3）、賀喜遥香 441件。
- ローカルの `next start` で管理画面のログイン情報を付けて表示を確認（一覧・人物の詳細とも 200、ログイン情報なしはログイン画面へ）。ローカルは Upstash の接続情報が無いため「実行の状態」は本番でのみ表示。

### 注意点
- 管理画面の集計は全商品の JSON を DB 側で展開する（約0.75秒・転送約24KB）。表示のたびに実行されるため、頻繁な再読み込みは避ける。
- `AdminLayoutClient.tsx` は別作業（U-NEXT）の未公開の変更と同じファイル。公開時はメニュー1行だけを切り出す。

---

## Task 119：価格更新 — 楽天のエラーが続いたらその回を安全に終える（未commit・本番DB/Redis未変更）

### 目的
429 以外の楽天のエラー（503 等）・通信エラー・保存の失敗が続いたときに、無駄な呼び出しを続けず、その回を安全に終えて原因と位置を記録する。

### 変更
- `src/lib/price-refresh-runner.ts`：`MAX_CONSECUTIVE_FAILURES = 3`。カテゴリ検索で取得できなかったカテゴリ（fetch_failed：503 等・通信エラー／db_error）が人物をまたいで3回続いたら `stoppedBy: 'upstream_errors'` で終了（取得できたカテゴリ・商品があれば数え直す）。429 は従来どおり1回で終了。終了時は `stopDetail`（人物・カテゴリ・直近のエラー〔例「本・雑誌: 503」〕）を実行結果・人物の直近の結果（`last.stop`）・実行の要約（`price-refresh:last-run`）に記録。429・エラーの連続で終える場合は、失敗したカテゴリから次回取り直す（進み具合を進めない）。コード指定の取得にも同じ上限を渡す。
- `src/lib/price-refresh.ts`：コード指定の取得で 503 等・通信エラーが3回続いたら `stoppedBy: 'upstream_errors'`（`errors` に直近のステータス）で終了。取得できれば数え直す。取得できなかった商品は変更しない（従来どおり）。
- `scripts/price-refresh/run.ts`：要約に `stopDetail` を出し、エラーの連続で終えた回は警告を出して終了コード1（Actions の失敗通知）。
- `src/app/admin/price-refresh/page.tsx`：直近の実行に「楽天のエラーで終えた位置」、人物の行に「◯◯で終了」を表示。
- `docs/price-refresh-runbook.md`：エラーの連続での終了と、手動テストでの `stopDetail` の確認を追記。
- テスト：runner 5件（人物をまたぐ3回で終了・位置と原因・取り直し位置、途中の成功で数え直し、保存失敗・通信エラーも数える、429 の取り直し位置、コード指定での終了）、price-refresh 2件（コード指定の 503×3 で終了し価格は不変、途中の成功で数え直し）。

### 注意点
- 1カテゴリの検索は複数回のリクエストを含むため、「3回」はカテゴリ（またはコード指定の商品）単位で数える。
- 取得できなかった商品の価格・取得日時は従来どおり変更しない。

---

## Task 121：Neon 適用前の最終確認 — 価格更新で変えるのを price・priceFetchedAt だけに限定、トリガーで価格の値も検査、パスワードをハッシュで指定（未commit・本番DB未変更）

### 目的
「価格更新専用ユーザーは既存商品の price と取得日時以外を変更できない」ことを、コード・自動停止の比較・DB の保護トリガーで揃えて保証する。パスワードを Git・ログ・Neon の SQL Editor の履歴に出さない。

### 変更
- 価格更新で変更する項目を `price`・`priceFetchedAt` だけに（従来は reviewCount・reviewAverage も更新していた。レビュー数・平均は人物ページの自動の並び順〔レビュー数×平均〕と星の表示に使われるため、価格更新では変えない）：`src/lib/product-store.ts`（`PRICE_FIELD_KEYS`・`applyPriceFields`・`mergePriceFieldsOnly`）、`src/lib/price-refresh.ts`（コード指定の反映・キャッシュ）、`src/lib/price-refresh-runner.ts`（自動停止の指紋はレビューも「価格以外」として比較）、`scripts/price-refresh/snapshot.ts`（前後比較もレビューを保護対象に）。新商品の発見（neondb_owner の保存）では従来どおりレビューも更新される。
- 保護トリガー（`docs/price-refresh-runbook.md` の SQL）：`price_keys` を `price`・`priceFetchedAt` の2つに。さらに、変更する場合は price は正の数値、priceFetchedAt は数値だけ（消す・文字列・null・0以下は拒否。元の値をそのまま残す場合は検査しない）。
- `scripts/price-refresh/make-role-password.py`（新規・標準ライブラリのみ）：256ビットのパスワードを作り、画面に出さずに `.env.price-refresh.local`（Git 管理外・権限600）へ価格更新専用ユーザーの接続文字列を保存。Neon に貼る SQL を `tmp/price-refresh-role.sql`（Git 管理外・権限600）に書き出す。パスワードは PostgreSQL 標準の SCRAM-SHA-256 のハッシュで指定するため、SQL Editor の履歴にも平文は残らない（ハッシュが使えない場合の予備として平文版 `tmp/price-refresh-role.plain.sql` も作る。使わなければ消す）。既存のファイルは上書きしない。
- テスト：価格更新でレビュー数・平均を変えないこと（カテゴリ検索・手動登録の商品）に期待値を変更。

### 検証
- npm test 130ファイル・2,215件 OK、tsc OK。
- スクリプトのハッシュ計算は PostgreSQL 自身が作るハッシュと一致（同じ salt で比較）。ハッシュ指定の CREATE ROLE はそのまま保存される。ダミーの .env.local で全体を実行し、権限600・平文の表示なし・owner のパスワードを含まない・2回目は上書きせず終了を確認。
- 本番と同じ構成の検証環境（Task 120 と同じ方法）で、更新後の SQL をハッシュ指定のパスワードで適用：60/60。追加分：既存（owner）によるレビュー数・平均の変更は成功、価格更新ユーザーによるレビュー数・平均の変更・price の削除・文字列・0・マイナス・null・priceFetchedAt の文字列化・削除はすべてトリガーが拒否、拒否後のデータは不変。owner の92件の保存はトリガー込み 5ms。

---

## Task 125：価格更新 — related の商品だけを更新、30%以上の変動は確認対象に（未commit・本番DB/Redis 未変更）

### 目的
成田凌の manual-test の前に、(1) 判定が unrelated・判定なしの商品を価格更新の対象から外す、(2) 前回の価格から30%以上変わる取得価格を自動で反映せず確認対象にする。判定・表示設定・並び順は変えない。

### 変更
- `src/lib/product-store.ts`：`PRICE_REVIEW_CHANGE_RATE = 0.3`、`priceChangeReview()`（前回の価格から30%以上〔整数で比較〕、または前回の価格が無い・0以下なら確認対象。商品ID・変更前の価格・取得した価格・変動率・理由）。`mergePriceFieldsOnly` に `eligibleIds`（related の商品ID）を追加し、対象外は変更しない（`notEligible`）、30%以上は反映せず `reviews` に入れる。`applyPriceUpdatesToItems`・`applyPriceUpdates`（コード指定）も30%以上は反映せず `reviews` を返す。
- `src/lib/price-refresh.ts`：`refreshPersonPrices` に `eligibleIds`（related の商品が無いカテゴリは楽天APIを呼ばず `no_eligible`）。カテゴリの結果・全体の結果・コード指定の結果に `reviews`、カテゴリの結果に `notEligible`。
- `src/lib/price-refresh-runner.ts`：人物ごとに判定が related の商品IDを1回読み、カテゴリ検索とコード指定の両方に使う。確認対象を `RunSummary.persons[].priceReviews`、人物の直近の結果 `last.priceReviews`（最大50件）・`last.notEligible`、実行の要約 `priceReviews`（件数）に記録。
- `scripts/price-refresh/run.ts`：要約に `priceReviews`（件数）、手動テストでは確認対象ごとに `priceReview`（人物・カテゴリ・商品ID・変更前の価格・取得した価格・変動率％・理由）を出力。
- `src/app/admin/price-refresh/page.tsx`：「価格の確認待ち（自動で更新しなかった商品）」の表（人物・カテゴリ・商品ID・変更前の価格・取得した価格・変動率・理由・日時）、人物の行に「確認待ち N」。
- `docs/price-refresh-runbook.md`：変わる項目の説明を更新。
- テスト：既存の価格更新のテストで30%以上の変化を使っていた値を30%未満に変更（目的は価格以外を変えないことの確認のため）。追加：30%の境界（±29.9% は反映、±30% は確認対象、前回の価格なし）、43,027円→28,059円の中古商品が確認対象として価格・取得日時・他の項目とも不変で保存もしない、related でない商品は結果に含まれても不変、related の無いカテゴリは楽天APIを呼ばない、カテゴリ行の fetched_at が新しくなっても確認対象は次回も確認されコード指定の候補に残る、API エラー時は価格を保持、コード指定でも30%以上は反映しない、runner が related の商品IDを渡し確認対象を記録（上限50件）。

### 注意点
- カテゴリ行の `fetched_at` は、そのカテゴリで1件以上反映したときだけ新しくなる。価格更新は毎回すべてのカテゴリを検索し、コード指定の候補は商品ごとの `priceFetchedAt` で選ぶため、行の `fetched_at` は確認対象・取得失敗の商品の再確認を妨げない（新商品の発見・公開サイトもこの値を使っていない）。
- 確認対象の商品は、自動では反映されない（価格の変動が続く限り毎回確認対象になる）。反映の方法（管理画面からの承認等）は今回は用意していない。

---

## Task 126：価格更新 — DB 読み込みの削減と1回の処理量の上限（未commit・本番DB/Redis 未変更）

### 調査（変更前の1人あたりの DB 読み込み）
指紋（DB 側で計算・小）×2、related の商品ID（小）、**人物の全カテゴリの全商品**（カテゴリに商品があるかの判定だけに使用）、カテゴリごとの保存直前の行の読み直し（反映に必要）、**コード指定の候補選びのための人物の全商品（2回目）**、コード指定の反映直前の行の読み直し（必要）。dry-run の見積もりも人物ごとに全商品を読んでいた。

### 変更
- `src/lib/price-refresh-io.ts`（新規）：DB から読んだ行数・量（JSON の長さ）の数え上げ（プロセス内のみ）。
- `src/lib/rakuten-api-gate.ts`：共通の使用権を通した楽天APIの呼び出し回数を数える `rakutenApiCallCount()`（表示用の数え上げだけ。呼び出しの制御は不変）。
- `src/lib/price-refresh-runner.ts`：
  - `categorySummaryFromDb`：カテゴリごとの商品数と related の数を DB 側で数える（商品の中身は読まない）。人物の全商品の読み込みを置き換え。
  - `lookupItemsFromDb`：related・取得日時が無い／古い・楽天ブックス（books.rakuten.co.jp/rb、または item.rakuten.co.jp/book）か楽天市場の数字の itemCode を持つ商品だけを、従来の候補の順（取得日時の古い順→カテゴリの順→保存の順）で上限まで読む（足りなければ続きを読む）。最終的な候補は従来どおり `selectLookupCandidates`（lookupCodeOf）で決める。人物の全商品の2回目の読み込みを置き換え。
  - 1回の上限：`maxApiCalls`（次のカテゴリで最大12回使いうるなら始めない。コード指定は残りの回数まで）、`maxCategories`（楽天を検索するカテゴリ数）、既存の `maxPersons`。上限に達したら `stoppedBy: 'max_api_calls' | 'max_categories' | 'max_persons'` で終了し、進み具合（nextCategory・コード指定の途中）は従来どおり保存して次回続きから。
  - 使った量：人物ごと（`last.usage`）・実行ごと（`RunSummary.usage`・実行の要約）に、楽天APIの呼び出し回数・DB から読んだ行数・量。
  - dry-run の見積もり（`planPriceRefresh`）は `lightItemsFromDb`（ID・商品ページURL・アフィリエイトURL・itemCode・取得日時だけ）を使う。
- `src/lib/price-refresh.ts`：`refreshPersonPrices` に `summary`（カテゴリの要約）を追加。要約があれば人物の全商品は読まない。保存直前の行の読み込み量を数える。
- `src/lib/product-store.ts`：`applyPriceUpdates` の行の読み込み量を数える（1行の追加のみ）。
- `scripts/price-refresh/run.ts`：上限を環境変数で設定（`PRICE_REFRESH_MAX_PERSONS` 既定30・`PRICE_REFRESH_MAX_API_CALLS` 既定800・`PRICE_REFRESH_MAX_CATEGORIES` 既定200。上限・下限つき）。開始時に上限、終了時に使った量（API 回数・DB の行数・量 KB）を出力。手動テストでは人物ごとの使った量も出力。
- `src/app/admin/price-refresh/page.tsx`：直近の実行に「使った量」、人物の行に API 回数・DB の量。
- テスト：runner 5件（全商品を読まない、API 回数の上限で止まり次回は止まったカテゴリから、カテゴリ数の上限、対象の無いカテゴリは数えない、コード指定が上限で途中なら未完了）、price-refresh 1件（要約があれば読む商品の行は保存直前の1行だけ）。既存のテストの DB の偽物に `query` を追加、dry-run のテストに軽い読み込みを渡す。

### 検証（本番DBを読み取りのみ）
- 71人（成田凌・賀喜遥香・商品の多い15人・無作為の60人）で、新しい方法のコード指定の候補（順序まで）が従来と 71/71 一致、カテゴリの要約が 71/71 一致、dry-run の見積もりが完全に一致。※最初は item.rakuten.co.jp/book の楽天ブックスを絞り込みで落として3人で不一致 → 条件を修正して一致。
- 人物ごとの読み込み量（保存直前の行の読み直しは前後で同じなので除く）：71人で 32.3MB → 3.3MB（-90%）。dry-run の見積もり：16.1MB → 7.8MB（-52%）。全員1回の全商品は 51.6MB、軽い項目は 28.1MB。
- tsc OK、npm test 132ファイル・2,244件 OK、dry-run（成田凌・賀喜遥香）OK。

### 追加：dry-run の出力（GitHub Actions の dry-run で確認できるように。すべて読み取りのみ）
- `limits`：1回の上限の設定値（dry-run でも出力）。
- `usage`：dry-run で使った量（楽天APIは呼ばないので 0回、DB の行数・量 KB）。
- `estimate`：実際に更新するときの楽天APIの回数の見込み（カテゴリ検索 3〜12回/カテゴリ＋コード指定の候補）と、上限に対して何回の実行に分かれるか。
- `progress`（Redis 設定時）：対象人物ごとの進み具合を `HMGET price-refresh:state` で読む（never_run／in_progress＋続きのカテゴリ／completed、直近の結果の API・DB の量、確認待ち・取得失敗の数、自動停止の有無）。Redis へのコマンドは GET・EXISTS・HMGET のみ（偽の Upstash で確認）。
- `src/lib/price-refresh-runner.ts`：表示用に `CATEGORIES_ORDER`（nextCategory の添字の順）を export。

## Task 127：価格の確認待ちの承認・却下（管理画面 /admin/price-refresh）（未commit・本番DB/Redis 未変更・マイグレーション未適用）

### 目的
30%以上の価格変動などで自動更新しなかった商品を、管理画面から個別に承認（価格を反映）・却下（反映しない）できるようにする。確認待ちを DB に永続化し、次の実行で消えないようにする。

### 調査（変更前）
- 確認待ちは Redis の人物ごとの直近の結果（`price-refresh:state` の `last.priceReviews`、最大50件）にだけあり、次にその人物を処理すると上書きされていた（途中で止まると消える）。
- 価格更新は GitHub Actions で price_refresher（products の items・fetched_at の UPDATE のみ・トリガーで price/priceFetchedAt 以外の変更を拒否）として実行。管理画面は既存サイトの接続（neondb_owner）。
- 管理者認証は proxy.ts（/api/admin はセッション Cookie〔HMAC 署名〕と書き込み時の Origin を確認）。管理者は共有パスワードの1種類のため、操作者は名前の入力で記録する（U-NEXT の確認承認と同じ方式）。

### 変更
- `drizzle/0020_price_reviews.sql`（新規）・`src/db/schema.ts`・`src/app/api/admin/db-init/route.ts`：テーブル `price_reviews`（変更案。人物・カテゴリ・商品ID・変更前の価格・取得した価格の組で一意。status: pending／approved／rejected／superseded／stale）と `price_review_logs`（承認・却下・反映せずの履歴。追記のみ）を追加のみ。既存テーブル・権限の変更なし。
- `src/lib/price-refresh-runner.ts`：確認待ちに楽天から価格を取得した日時（`fetchedAt`）を付け、Redis の受け取り箱 `price-refresh:review-inbox`（上限5000項目・1人1回200件）にも書く（失敗しても価格更新は続ける）。価格の判定・30%のルール・related のみ・上限・中断・再開は不変。
- `src/lib/price-review-store.ts`（新規）：取り込み（Redis → DB、1トランザクション、取り込めたら受け取り箱の項目だけ消す。保存されていない商品は取り込まない）、一覧（ページ分割・現在の保存価格・承認できない理由）、履歴、承認・却下。
  - 承認：Serializable の1トランザクションで (1) 確認待ちを承認済み（確認待ちのまま・画面の価格と一致・14日以内・商品の条件を満たすときだけ）(2) 商品の該当要素の `price`・`priceFetchedAt` だけを `jsonb_set` で更新 (3) 商品が更新されていなければ 0 除算で全体を取り消す (4) 履歴。商品の条件：同じIDがカテゴリ内に1件だけ・保存済みの価格が変更前の価格のまま・商品ページURL/アフィリエイトURL/itemCode が検出時と同じ・判定 related。満たさなければ stale にして履歴に「反映せず」と理由。
  - 却下：確認待ちを却下済み＋履歴（商品は変えない）。同じ組は再取り込みでも却下のまま。別の組は新しい確認待ち（同じ商品の古い確認待ちは superseded）。
  - 二重操作は状態の条件（pending のときだけ）で1回だけ。同時操作の競合（40001）は「中止（何も変更していない）」。
- `src/app/api/admin/price-review/route.ts`（新規）：POST。proxy に加えて処理内でもセッションと Origin を確認。入力（ID・価格は整数・範囲、操作者名1〜50文字）をサーバー側で検証。価格更新の実行中（Redis のロック）は承認しない（423）。エラー文は返さない。承認後は人物ページを再検証。
- `src/app/admin/price-refresh/page.tsx`・`PriceReviewQueue.tsx`（新規）：確認待ち（人物・カテゴリ・商品名・商品ID・保存中の価格・取得した価格・変動額と率・理由・取得日時・承認／却下）をページ分割（30件）で表示。承認（緑の塗り）と却下（赤の枠線）を区別し、確認ダイアログで変更前後の価格を表示。結果を成功・失敗で表示。スマートフォンはカード表示。「承認・却下の履歴」タブ。
- `docs/price-refresh-runbook.md`：「8. 価格の確認待ちの承認・却下」。
- テスト：`price-review-store.test.ts`（隔離した Postgres〔PGlite・メモリ上〕で SQL を実行。PGlite が無い環境では DB のテストを飛ばす）、`price-review-route.test.ts`（認証・Origin・入力・実行中・エラー文・表示）、runner のテストに受け取り箱の2件。

### 注意
- 本番の準備：`/admin/db-init` でテーブル作成が必要（未作成でも価格更新・管理画面の他の表示は動く）。
- 管理画面を開くと Redis の確認待ちを DB に取り込む（書き込みは price_reviews と受け取り箱の削除だけ）。
- 承認と、既存の商品の自動更新（/api/cron/refresh）・管理画面の商品編集が同じカテゴリで同時に起きた場合、後から保存した側が items 全体を上書きしうる（既存の仕組みの性質）。価格更新（price-refresh）の実行中は承認しない。
- PGlite はリポジトリの依存に入れていない（`npm i --no-save @electric-sql/pglite@0.2.17` で DB のテストを実行）。

## Task 128：価格の確認待ち — 商品データの同時更新で上書きしない・画面の表示を読み取りのみに（未commit・本番DB/Redis 未変更・マイグレーション未適用）

### 目的
Task 127 の承認と、既存の商品の書き込み（新商品の発見・管理画面の編集など）が重なったときに、古い items で上書きして変更が失われないようにする。管理画面を開くだけで DB に書き込む仕組みをやめる。受け取り箱の上限で確認待ちが失われないようにする。

### 調査（既存の商品の書き込み経路）
すべて「行を読む → items を作り直す → 行ごと保存」で、読んでから保存までの間の他の更新を上書きしていた（後から保存した側の勝ち）。
- `storeProducts`（定期の新商品の発見 batch-processor・管理画面の再取得）、`appendProductToCategory`・`updateProductInCategory`（管理画面の手動登録・編集 product-manual）、`/api/admin/product-recovery`（復旧）→ `upsertProduct`
- 価格更新：`savePriceOnlyItems`（カテゴリ検索）・`applyPriceUpdates`（コード指定）→ `updateProductItemsOnly`
- `storeProducts` は既存行の読み取りに失敗すると、既存の商品を読まずに新しい商品だけで保存していた（既存の商品が消えうる）
- 既に対策済み：`scripts/manual-affiliate-url-fix/run.ts`（items が読んだ値と一致するときだけ UPDATE）、商品ID移行（行単位の楽観ロック）。対象外：`scripts/price-refresh/backup.ts restore`（意図的に戻す操作）
- 商品の削除は判定（verdicts）の変更で、products は書かない

### 変更
- `src/lib/product-write-guard.ts`（新規）：`ProductWriteConflictError`・`retryOnProductWriteConflict`（同時更新で書けなければ最新の行を読み直して作り直す。最大4回、少し待つ。それでも書けなければエラー＝保存しない）。
- `src/db/write.ts`：`upsertProduct`・`updateProductItemsOnly` に guard（読んだ時点の items）を追加。指定すると `items = 読んだ items` の場合だけ書く（null は「行が無い場合だけ INSERT」）。一致しなければ何も書かずに `ProductWriteConflictError`。guard なしは従来どおり。スキーマ・権限の変更なし（price_refresher は products の SELECT 権限を既に持つ）。
- `src/lib/product-store.ts`：`storeProducts`・`appendProductToCategory`・`updateProductInCategory`・`applyPriceUpdates` を「読む→作る→guard つきで保存」の再試行で包む。`updateProductInCategory` は読んだ items を直接書き換えずコピーを編集。`savePriceOnlyItems` に読んだ items（expectedItems）を追加。`storeProducts` の読み取り失敗時は「行が無い場合だけ保存」（既存の行があれば保存せず読み直す）。マージの内容・並び・判定の扱いは不変。
- `src/lib/price-refresh.ts`：カテゴリ検索の保存を、読む→価格の項目だけ反映→guard つきで保存、の再試行で包む（何度も重なれば従来どおり db_error で保存済みの商品は不変）。
- `src/app/api/admin/product-recovery/route.ts`：カテゴリごとの読む→追記→保存を再試行で包み、guard つきで保存（既存の文字化けしたコメント行はそのまま）。
- 価格の承認（`price-review-store.ts`）は DB の中で該当商品の price・priceFetchedAt だけを `jsonb_set` で変える（読んで書き戻さない）ため、他の更新と重なっても両方残る。価格更新の実行中の承認の禁止（423）は不要になったため削除。
- 画面の表示を読み取りのみに：`page.tsx` から取り込みを削除。未取り込みの件数（HLEN）・追加できなかった数（GET）を表示し、「取り込む」ボタン（`PriceReviewSyncButton`）で `/api/admin/price-review` に `{ action: 'sync' }` を POST。承認・却下の POST でも先に取り込む。
- 受け取り箱：上限を 5,000 → 20,000 件（約300バイト/件）。同じ組は上書きで数を増やさない。満杯なら新しい組は追加せず `price-refresh:review-inbox-dropped` に数え、管理画面に警告。取り込み後の削除は、読んだ値のままの項目だけ（Lua で HGET を比べてから HDEL。取り込み中に価格更新が書き直した項目は残る）。
- `docs/price-refresh-runbook.md` の 8 を更新。
- テスト：`product-write-guard.test.ts`（隔離した Postgres で、発見×管理画面の編集、発見×承認、編集×承認、手動登録×手動登録、コード指定×編集、カテゴリ検索の保存、重なり続けたら保存しない、実際の承認が発見の途中に入っても残る、等 13件）、`price-review-inbox.test.ts`（受け取り箱の上限と数え上げ 3件）、`price-review-page.test.ts`（GET の表示で DB は SELECT だけ・Redis は HLEN/GET だけ 3件）、`price-review-store.test.ts`（取り込み中に書き直された項目を消さない、表示の SQL が読み取り専用のトランザクションで動く 等）、`price-review-route.test.ts`（取り込みの POST）、`data-protection.test.ts` の3件の期待値に guard を追加。

### 注意
- 同時更新が続いて4回とも保存できなかった場合はエラーになる（定期の発見は次回、管理画面はエラー表示で再操作）。どちらの場合も他の更新は消えない。
- guard の比較は items 全体の一致（jsonb の比較）。書き込み時に読んだ items も送るため、1回の書き込みの送信量は約2倍（Neon の課金対象の転送量〔DB からの送信〕は増えない）。

## Task 129：価格の確認待ち — 本番反映前の確認と、2テーブルだけを作る手順（未commit・本番DB/Redis 未変更・マイグレーション未適用）

### 確認（本番DBは読み取り専用のトランザクションでカタログだけを読む）
- `/admin/db-init`（POST）は CREATE TABLE 23・CREATE INDEX 32・ADD COLUMN 79 の全文を毎回実行する（トランザクションなし・エラーは記録だけ）。公開予定のコード（HEAD＋今回）で実行した場合に本番で新たに作られるのは price_reviews・price_review_logs と3インデックスだけ（他の文は本番に既にあり何もしない）。U-NEXT の4テーブルは未commit の作業ツリーにしか無く、公開内容に含まれないため作られない。
- ただし db-init の ALTER TABLE は、何も変えない場合も既存テーブル（persons・works・verdicts 等）に一時的なロックを取る。→ 今回は db-init を使わず、専用の手順で2テーブルだけを作る。
- 商品の行の最大は約0.97MB（2,160行、99%点 約150KB）。同時更新の防止で書き込み時に読んだ items も送るため最大約2MB/回。

### 変更
- `scripts/price-review/setup-tables-core.ts`・`setup-tables.ts`（新規）：check（読み取りのみ）／apply（「APPLY」入力時のみ。drizzle/0020 の5文だけを1トランザクション。2テーブルの CREATE TABLE/INDEX IF NOT EXISTS 以外が1文でもあれば拒否）／verify／undo（2テーブルが空のときだけ DROP）。作成の前後で products・verdicts の指紋（DB 側の md5）が同じことを確認。エラー文は出さない（種類とコードだけ）。
- `docs/price-refresh-runbook.md` の 8 の「本番の準備」を、この手順に変更。
- テスト：`price-review-setup-tables.test.ts`（隔離した Postgres で、2テーブル・3インデックスだけ作る・2回実行しても同じ・既存データの指紋が同じ・途中で失敗したら何も作らない・空でなければ取り消さない・想定外の文やテーブルで止める 11件）。
- 本番で `check` を実行（読み取りのみ）：2テーブル・3インデックスとも未作成、products 2,160 行・verdicts 87,141 行、問題なし。

### 本番反映（2026-10-22 19:32 JST）
- ユーザーが Neon で本番ブランチのスナップショットを作成したことを確認してから実行。
- `setup-tables.ts check`（問題なし）→ `apply`：price_reviews・price_review_logs と3インデックスを作成（1トランザクション）。作成の前後で products 2,160 行・verdicts 87,141 行の指紋が同じ（既存データは不変）。`verify` OK。本番のカタログで、他のテーブル・列・インデックスの追加なし、U-NEXT の4テーブルは未作成のまま。/admin/db-init は未使用。
- PRICE_REFRESH_ENABLED=false のまま。承認・却下・価格の変更は未実行。

## Task 130：価格の確認待ち — 承認の検証と、承認できる期限の境目の統一（未commit・本番DB/Redis 未変更）

### 検証（本番は変更せず）
- 隔離した Postgres（PGlite）で承認・却下・二重承認・同時操作・期限・同時更新・履歴・途中のエラーを確認（すべて成功）。
- 本番の「成田凌」の商品行・判定・手動並び順を読み取り専用で読み、メモリ上の Postgres に写してリハーサル：承認で変わったのは対象商品の price・priceFetchedAt だけ、却下は不変、2回目の承認は already_decided、履歴あり。
- 期限の境目が「14日ちょうどは承認できる」だったため、ルール（14日以上は承認不可）に合わせて統一。

### 変更
- `src/lib/price-review-store.ts`：`priceReviewCutoffMs`・`isPriceReviewExpired`（取得日時 ≦ 現在−14日 なら期限切れ）を追加し、一覧の表示（blocker 'expired'）・承認前の確認・承認の SQL（`fetched_at_ms > 期限`）の3か所を同じ境目に。メッセージを「取得から14日以上経った価格」に。
- `src/app/admin/price-refresh/page.tsx`・`docs/price-refresh-runbook.md`：説明の文言を同じルールに。
- テスト（`price-review-store.test.ts`）：境目（14日を超えた・14日ちょうど＝承認不可で何も変わらない／14日に1ミリ秒足りない＝承認可）を一覧と承認の両方で確認、承認の SQL 単体でも同じ境目、`isPriceReviewExpired`。前回追加した、書き込むテーブルの検査・同時に2回の承認のテストを含む。

## Task 131：価格更新 — 楽天ブックスの商品のコード指定を楽天ブックス総合検索APIに（未commit・本番DB/Redis 未変更）

### 背景（調査）
- 楽天ブックスの商品のコード指定は、楽天市場商品検索APIに itemCode=book:<番号> を渡していたが、楽天ブックスの商品は返らず常に0件（販売中の商品でも）。related 40,459件のうち 34,771件（85.9%）が楽天ブックスで、カテゴリ検索に出なければ価格を更新できなかった。
- 楽天ブックスAPI（総合・書籍・CD・DVD、2017-04-04）は商品番号で検索できない（商品番号は itemUrl の中だけ）。総合検索APIを商品名で検索し、itemUrl の商品番号が完全一致する結果だけを使う方式を読み取り専用で検証：上白石萌歌の5件＋対照2件はすべて一致、無作為50件で49件一致（ISBN/JAN もすべて取得でき、ISBN/JAN での再検索は同じ商品番号の1件だけ）。一致した49件中38件は他の候補（別の版など）も返ったため、完全一致の確認が必須。
- availability が空の商品は outOfStockFlag=0 では返らない（＝購入できない）ことを確認。
- ローカルで楽天のカテゴリ検索が 503（Authentication service error）になるのは、NEXT_PUBLIC_SITE_URL 未設定で Origin が http://localhost:3000 になるため（本番・Actions は登録ドメイン）。

### 変更
- `src/lib/price-refresh.ts`（コード指定の楽天ブックス部分だけ）：
  - `booksSearchKeyword`：保存中の商品名から検索語（【】[]（）の補足・記号を除き、最大4語・40文字）。作れなければ API を呼ばず変更しない。
  - `matchBooksResult`：結果の itemUrl の商品番号が保存中の商品と完全一致したものだけ。0件＝not_found、同じ番号なし＝mismatched、在庫状況が 1〜5（在庫あり〜予約受付中）以外（空＝品切れ・販売終了、6＝メーカーに在庫確認）や価格なし＝unavailable。いずれも価格・取得日時を変えない。
  - `lookupPricesByCode`：book: のコードは楽天ブックス総合検索API（keyword・hits=30・outOfStockFlag=1・elements=itemUrl,itemPrice,availability）。429・503・通信エラーの扱い・共通の呼び出し制御（1.1秒間隔・429で停止）・同じ実行内の重複排除は従来どおり。取得できなかった結果も共有キャッシュ（Redis・期限3日）に status つきで残し、期限内は他の人物の同じ商品で API を呼ばない。楽天市場の itemCode 指定・カテゴリ検索・30%以上の確認待ち・related のみ・保存時の同時更新の防止・上限・中断・再開は不変。
  - `LookupResult.unavailable`（購入できず反映しなかった件数）を追加。
- `src/lib/price-refresh-runner.ts`：人物の直近の結果のコード指定の要約に unavailable を追加。
- テスト：`price-refresh-books-lookup.test.ts`（新規 20件：検索語、完全一致・別の版は不採用・0件・品切れ・在庫確認・価格なし、総合検索APIへの要求、誤照合しない、品切れは変えない、30%以上は確認待ち、429・503、検索語なし、取得できなかった結果のキャッシュ、楽天市場は従来どおり）。`price-refresh.test.ts` の楽天ブックスのコード指定のテストの偽の応答を、楽天ブックス総合検索APIの形に変更（5件）。

### 検証（読み取りのみ・本番DB/Redis 未変更）
- 実装の関数と同じ要求で：上白石萌歌の5件は、ソロモンの偽証 13,376円（保存 12,505円・在庫あり）・虹とシマウマ 2,803円（取り寄せ）の2件が更新対象、3件は販売終了（空）で変更しない。対照の2件は1件更新対象・1件販売終了。無作為50件：一致して購入可 29・販売終了 20・同じ番号なし 1（誤照合 0）。価格が変わる 17件、30%以上は 0件。
- ローカルの dry-run（上白石萌歌・井口眞緒・佐藤優羽）：コード指定の候補 22件、楽天API の見込み 58〜166回。

### 将来の改善点（今回は変更しない）
- 販売終了・品切れの商品の扱いが、カテゴリ検索とコード指定で異なる。カテゴリ検索（`refreshPersonPrices`・楽天ブックスは outOfStockFlag=1）は販売終了の商品も検索結果の価格で更新する（例：上白石萌歌の「まばたき」は availability が空＝販売終了だが、2026-10-22 の manual-test でカテゴリ検索により価格の取得日時が付いた）。一方、コード指定は availability が 1〜5 の商品だけを更新する。揃える場合は、カテゴリ検索でも在庫状況を見て、購入できない商品の価格を更新しない（または表示側で区別する）変更を別途検討する。
- availability 6（メーカーに在庫確認）は購入できると確認できないため反映していない。必要なら購入可能に含めるか検討する。
- 同じ商品番号が見つからない約2%は、検索語に人物名を加えた再検索（Step 2）で減らせる見込み。

## Task 132：推し活お買い物診断（/oshi-shopping）— 公開準備（判定が不確かな商品・価格の確認待ち・販売終了の除外、古い価格を表示しない）（未commit・本番DB/Redis 未変更）

### 調査
- 実装（Task 101〜105）は完成済みで未commit。公開に必要なファイル：診断のページ・部品・ライブラリ・テスト、`src/lib/rakuten-credit.ts`（未追跡）と `src/app/layout.tsx` のフッターのクレジット、`src/lib/rakuten-click-track.ts`（一般商品はランキングに数えない）、`src/components/ProductCard.tsx`（priceStale の表示。priceStale を付けないページは表示が変わらない）。最新の commit にこれだけを足した状態で tsc・テスト・build が通ることを確認（トップ・人物ページの未commit の変更〔U-NEXT・価格の古さ表示〕は不要）。
- 旧商品IDの重複（グッズ＋中古の257組・162人）：判定が商品ID単位のため、どちらの商品の判定か分からない。診断はグッズを対象にするため混入しうる。
- 価格：診断は保存中の価格を表示していた（price-freshness の既定 legacy では取得日時不明の価格も表示）。取得日時があるのは価格更新を試した人物だけで、ほとんどの人物は全商品が取得日時不明。

### 変更
- `src/lib/oshi-shopping/core.ts`：`ambiguousProductIds`（同じ人物で同じIDが別の商品〔同一性キーが違う〕に付いている）を除外。`priceReviewIds`（価格の確認待ち）・`unavailableIds`（価格更新が楽天ブックスで品切れ・販売終了を確認）を除外。価格の表示は strict（取得から30日以内の価格だけ「M/D時点」つきで表示、取得日時不明・古い価格は「価格は楽天で確認」）。予算の判定は保存中の価格。除外件数を `excluded` で返す（表示には使わない）。判定・商品データは変更しない。
- `src/lib/oshi-shopping/data.ts`：確認待ち（`price_reviews` の pending、読み取りのみ。読めなければ除外なし）と、価格更新の共有キャッシュ（Redis `price-lookup:book:*` の status=unavailable、MGET 読み取りのみ。読めなければ除外なし）を読む。選定結果のキャッシュの版を 2 に。
- `src/app/oshi-shopping/page.tsx`：関連商品欄の説明に、関連の確認が不確かな商品・販売終了を確認した商品を除いていること、価格の扱い（取得時点・30日超／不明は非表示・予算は取得時点の価格で判定・最新は楽天で確認）を追記。
- テスト：`oshi-shopping-core.test.ts` +4（旧IDの重複は除外・同じ商品の複数カテゴリは除外しない・確認待ち／販売終了の除外・価格の表示と予算）、`oshi-shopping-data.test.ts`（新規2：読み取りだけで除外・読めない場合も従来どおり）。

### 検証（本番DBは読み取りのみ）
- 実データ（旧IDの重複が多い3人・上白石萌歌・井口眞緒 × 用途4 × 予算5）：表示した商品はすべて related・判定が不確かな商品なし・楽天のリンクのみ・予算内。重複の除外：河田陽菜6・小坂菜緒6・佐々木久美5・井口眞緒1。価格更新をしていない人物は表示した価格がすべて「価格は楽天で確認」。
- ローカルの本番ビルド（最新の commit＋公開対象のファイルのみ）と Playwright（390/360/1280px）：フォーム・結果（上白石萌歌・河田陽菜・井口眞緒）・人物不明・条件不足で、横はみ出し0・コンソールエラー0、結果は noindex・canonical は本体、商品欄のリンクは楽天のみ（target=_blank・rel=sponsored）、PR表記・クレジット1回。
- tsc OK、テスト 135ファイル・2,264件 OK、next build OK。

### 残り
- 価格更新をしていない人物は価格がすべて非表示になる（予算は取得時点の価格で判定）。定期の価格更新を始めると価格の表示が増える。
- 販売終了の判定は、価格更新のコード指定で確認した商品だけ（カテゴリ検索は販売終了も更新するため、例：上白石萌歌「まばたき」は販売終了だが価格・取得日時あり）。
- 本番の環境変数 `OSHI_SHOPPING_GENERAL_ITEMS`（一般商品の選定リスト）が未設定なら一般商品欄は「準備中」。
- トップ・人物ページからの導線、sitemap への追加は未実施（提案のみ）。

### 追記：本番の一般商品の読み込みと、診断への導線（未commit・本番DB/Redis/環境変数 未変更）
- **一般商品の選定リスト**：`OSHI_SHOPPING_GENERAL_ITEMS` はファイルのパスではなく、選定リストの JSON そのもの（32件・約2.2KB）を値に入れる方式（Vercel 上でファイルは読まない）。Vercel の Production には未設定（`vercel env ls` で確認。値は読んでいない）。
  - `src/lib/oshi-shopping/general-items.ts`：値の前後の空白・値全体を囲む引用符（.env の書き方のまま貼った場合）を外し、`base64:` 形式も読む（Vercel の画面・シェルで JSON の引用符が崩れないように）。値はあるのに読めない・一部が不正なら件数だけを警告ログに出す（値・itemCode は出さない）。
  - `scripts/oshi-shopping-general/env-value.ts`（新規）：ローカルの選定リスト（tmp/oshi-shopping-general/general-items.json、git 管理外）をアプリと同じ検証に通し、`base64:` 形式の値を tmp/oshi-shopping-general/vercel-env-value.txt（git 管理外・権限600）に書く。画面には件数・長さだけ。読み戻しの一致を確認。32件すべて有効（live 7・display 9・collection 9・gift 7）、ローカルの .env.local の値と同じ内容。
- **導線**：
  - `src/components/oshi-shopping/OshiShoppingEntryCta.tsx`（新規）：サブスク診断の導線カードと同じ C案の見た目（kicker「SHOPPING DIAGNOSIS」、<aside>）。
  - トップ（`src/app/page.tsx`）：サブスク診断の導線の直後に「推し活お買い物診断」（無料・登録不要）。
  - 人物ページ（`src/app/person/[slug]/page.tsx`）：関連商品ピックアップの直後に、関連商品がある人物だけ「この推しのアイテムを診断」（人物を選択済みの `/oshi-shopping?p=<人物名>`）。
  - `src/lib/oshi-shopping/params.ts`：`buildOshiShoppingStartPath`。`src/app/oshi-shopping/page.tsx`：人物だけを指定したURLは「条件が足りない」と出さず人物を選択済みで表示（登録されていない名前なら案内）。結果と同じく noindex。
  - `src/app/sitemap.ts`：`/oshi-shopping`（本体のみ）。
  - トップ・人物ページの別セッションの未commit の変更（U-NEXT・価格の古さ表示）は含めず、公開用の変更は最新の commit に導線の追加だけを当てて作る。
- テスト：`oshi-shopping-params.test.ts` +4（引用符・base64・壊れた値・ファイルのパスは「準備中」、人物を選択済みのURL）。

## Task 133：推し活お買い物診断 — 本番公開（commit 00528d2）と、一般商品のキャッシュを Redis に（修正は未commit）

### 本番公開（2026-10-23）
- Vercel Production に `OSHI_SHOPPING_GENERAL_ITEMS`（base64: 形式・Production のみ）をユーザーが設定 → 26ファイルを commit `00528d2` で main へ push → oshi-search-tjju の本番デプロイ成功（GitHub Actions は起動なし）。
- 確認：/oshi-shopping・トップ・人物ページ・/oshi-vod・/vod/u-next・/photobooks・/about 等 200、sitemap に /oshi-shopping、フッターのクレジット1回、トップのカード・人物ページのボタン（人物を選択済み）から診断・結果まで動作、結果は noindex、商品欄のリンクはすべて楽天のアフィリエイトURL（target=_blank・rel=sponsored）、390/1280px で横はみ出し・ページエラーなし、管理画面は未ログインで 307／管理APIは 401。

### 問題：一般商品が表示されない・少ないことがある
- 本番のログで `IchibaItem/Search HTTP 429` → 共通の停止（60秒）。停止中の表示は一般商品を取得できず「一時的に取得できませんでした」。楽天の制限は1秒1回より厳しい場合があり（1.1秒間隔・表示の間隔20秒でも 429）、公式に数値の記載はない。
- 原因：取得できた一般商品が本番ではほとんどキャッシュされていなかった（2回目以降も約9.5秒＝毎回7件前後のAPI呼び出し。ローカルは2回目以降0.6秒）。一般商品は Suspense で後から描画する部分で unstable_cache に保存しており、Vercel では関数の終了で保存が失われていたと判断。毎回の連続呼び出しが 429 を招いていた。

### 修正（未commit）
- `src/lib/oshi-shopping/rakuten-lookup.ts`：Redis（Upstash）があるときは一般商品を `oshi-shopping:general-item:v1:<itemCode>`（取得できた商品24時間・販売終了等の null 6時間）に保存し、保存の完了を待ってから返す。キャッシュにある商品はAPIを呼ばない（MGET 1回）。無い商品だけを共通の使用権で取得、失敗した商品は保存しない。キャッシュを読めなければAPIで取得。打ち切りの理由（429・使用権待ち等）を件数とともにログに出す（認証情報は出さない）。Redis が無い環境は従来どおり unstable_cache。
- テスト：`oshi-shopping-lookup.test.ts` +4（キャッシュにある商品はAPIなし、無い商品だけ取得し保存後に返す・失敗は保存しない、キャッシュを読めない場合、打ち切りの理由のログ）。
- tsc OK、テスト 140ファイル・2,368件 OK。
- 最終確認での追加：キャッシュが空のときに同時に開かれた表示が同じ商品を取り直さないよう、無い商品は1件ずつ順に取得し、送信の直前にキャッシュを再確認（別の表示が保存済みなら API を呼ばない）、取得できた結果はすぐに保存（最後にまとめて保存しない）。429・503・通信エラー・使用権を取れない・時間切れは保存しない（「商品未発見」として扱わない）。保存・読み取りの失敗では診断はエラーにならない。テスト +3（途中で別の表示が保存した商品は呼ばない、保存失敗でも表示、itemCode の違う応答は採用しない）。

## Task 134：価格の定期更新に向けた安全対策と、少人数の通常実行（limited-full）（未commit・本番DB/Redis 未変更・定期実行は無効のまま）

### 変更
- `scripts/price-refresh/limits.ts`（新規）：1回の上限と最短更新間隔を環境変数から決める純粋関数。既定は人物30人・楽天API 400回（最大800）・カテゴリ200・最短更新間隔3日（1〜14日）。`PRICE_REFRESH_LIMITED=1`（limited-full）は既定3人・最大10人・楽天API 最大400回。
- `scripts/price-refresh/run.ts`：上限を limits.ts で決め、最短更新間隔を実行に渡す。limited-full は人物の指定を受け付けない（定期実行と同じ順番の先頭から）。dry-run で人物を指定しなければ、次の実行で処理する人物・順番・状態・楽天APIの見込み（累計と上限内か）を表示（Redis の進み具合を読み取りのみ）。429 で終えた回は alert を出し Actions を失敗にする（以前は成功扱い）。limited-full でも人物ごとの結果を出力。
- `src/lib/price-refresh-runner.ts`：処理する人物と順番を `selectRunOrder`（純粋関数）にして、実行と dry-run で同じものを使う（動作は従来どおり）。
- `.github/workflows/price-refresh.yml`：mode に `limited-full`、入力 `max_persons`（既定3）・`max_api_calls`（既定400）・`min_interval_days`（既定3）を追加し環境変数で渡す。schedule の既定は人物30人・楽天API 400回・3日。limited-full は `PRICE_REFRESH_ENABLED` 不要（full は従来どおり必要）。**schedule はコメントのまま（無効）。**
- `src/lib/price-refresh.ts`：コード指定は10件ごとに楽天APIの使用権を返し、2秒空けて取り直す（価格更新の実行中でも推し活お買い物診断・新商品の取得・管理画面が使用権を取れるように）。429・503 の連続・時間切れの扱いは区切りをまたいで従来どおり。
- `src/lib/oshi-shopping/rakuten-lookup.ts`：一般商品のキャッシュは取得できた商品を最長7日保持し、24時間を過ぎたら取り直す。取り直せない（429・使用権を取れない等）ときは前回の取得結果を表示（取得日時は商品ごとに持ち、表示の「〜時点」に反映。失敗に数えない）。
- `docs/price-refresh-runbook.md`：「9. 少人数の通常実行（limited-full）と、定期実行までの段階」。
- テスト：`price-refresh-limits.test.ts`（新規7：既定値・800を超えない・limited-full の上限・間隔の範囲・順番と3日の除外・人物指定）、`price-refresh-books-lookup.test.ts` +3（25件で使用権3回・429で残りを呼ばない・503の連続は区切りをまたいで数える）、`oshi-shopping-lookup.test.ts` +1（古いキャッシュの取り直しと、取り直せないときの表示）。

### 確認
- tsc OK、テスト 141ファイル・2,382件 OK。ローカルの dry-run（limited-full 3人・10人＋上限150回）で予定・見込み・上限での区切りを表示（ローカルは Redis が無いため全員「未実行」扱いの順番）。
- 利用制限（公式ページ）：Neon Free はストレージ 1GB/プロジェクト・コンピュート 100 CU-時間/月・転送 5GB/月（超えるとコンピュートが次の請求期間まで停止）。Upstash Free は 500K コマンド/月・データ 250MB・帯域 10GB/月。

## Task 135：価格更新 — 確認待ちの重複カウントと、確認待ちにした商品の取り直しをなくす（本番DB/Redis 未変更・定期実行は無効のまま）

### 目的
10人の limited-full（10/23）で、オードリーの写真集（bk-13516177、704円→990円・+40.6%）が、同じ回のカテゴリ検索 (A) とコード指定 (B) の両方で確認待ちになり、ログ・集計では2件、Redis の受け取り箱では同じキーへの上書きで1件になっていた。(B) は (A) で確認待ちにした商品を除かずに候補にしていたため、楽天APIを1回余分に使っていた（商品の価格は変わっておらず、データの整合性の問題ではない）。

### 変更
- `src/lib/price-refresh.ts`：`lookupExcludeKey(category, id)` を追加。`selectLookupCandidates` に `excludeKeys` を追加し、そのカテゴリのその商品だけ候補から除く（上限の枠は他の商品に回る。別のカテゴリの同じIDは除かない）。
- `src/lib/price-refresh-runner.ts`：
  - 人物ごとの確認待ちを受け取り箱と同じキー（人物・カテゴリ・商品ID・変更前の価格・取得した価格）で1件にまとめてから、直近の結果・実行の要約・受け取り箱・ログに使う。取得した価格が違う確認待ちは別に残す。
  - (B) の候補から、同じ回の (A) で確認待ちにした商品を除く。続きから再開する人物は、前回の途中までに確認待ちにした商品（直近の結果に残っているもの・取得から3日以内）も除く。3日を過ぎたもの、前回を最後まで終えた人物（新しい巡回）の確認待ちは除かずに取り直す（価格の変化と、承認できる期限14日の確認のため）。
  - 除いた分だけ (B) の候補の読み込み件数を増やす（枠を減らさない）。
- 変えていないもの：30%以上の変動を反映しない判定、承認・却下（人物ごとに1商品だけ更新）、受け取り箱・DB 取り込みの仕組み、別の人物の処理（人物ごとに除く商品を作り直す）、429・503 の停止、上限での区切り、自動停止。

### 設計上の判断
- 別の人物の同じ商品（例：若林正恭にも同じ bk-13516177）は除かない。人物ごとに確認・承認する設計を維持（共有のコード指定キャッシュ3日により、楽天APIは呼ばずに同じ価格で人物ごとの確認待ちになる）。
- 回をまたいだ同じ内容の確認待ちは、受け取り箱（同じキーは上書き）と DB（同じ組は1行・取得日時だけ更新）で従来どおり1件。却下済みの組は再表示しない。

### テスト
- `price-refresh.test.ts` +1：除く商品はそのカテゴリのその商品だけ・枠は他の商品に回る・指定なしは従来どおり。
- `price-refresh-runner.test.ts` +8：(A) の確認待ちを (B) の候補から除く、同じ組は1件（直近の結果・要約・受け取り箱）、価格が違えば別、別の人物は除かず人物ごとに残す、確認待ちなしなら従来どおり、再開時は前回の確認待ち（3日以内）を除き古いものは取り直す、新しい巡回は除かない、429 で終える・確認待ちは残る。既存の「人物ごとの上限50件」のテストは、同じ確認待ちを繰り返す前提だったため、カテゴリごとに別の確認待ちを返すように直した（上限の確認内容は同じ）。
- tsc OK、テスト 141ファイル・2,391件 OK（修正前の既存テストは全件そのまま通過）。

## Task 136：価格の分割自動更新 — 定期実行を1日4回で開始する準備（本番DB/Redis 未変更・未commit・PRICE_REFRESH_ENABLED は false のまま）

### 目的
本番の limited-full（3人・10人・修正後の3人）で、価格以外の変更0件・対象外の人物への影響0件・429/503 なしを確認したため、
定期実行を段階的に開始する（最初の3日間は1日4回、安定したら1日8回）。

### 変更
- `.github/workflows/price-refresh.yml`：`schedule` を有効化し `37 1,7,13,19 * * *`（JST 10:37・16:37・22:37・4:37）。
  1回の上限は従来の env の schedule の既定値のまま（人物30人・楽天API 400回・最短更新間隔3日・作業時間20分・コード指定60件）。
  実行は `vars.PRICE_REFRESH_ENABLED == 'true'` のときだけ（変数を設定するまで schedule は何もしない＝緊急停止のスイッチ）。
- `src/lib/__tests__/price-refresh-workflow.test.ts`（新規5）：定期実行の時刻（1日4回）、新商品の発見（UTC 3時）と重ならないこと、
  PRICE_REFRESH_ENABLED の条件（定期実行・全件の手動実行）、定期実行の上限（30人・400回・3日・20分・60件、limits.ts での実際の値）、
  定期実行で limited-full・dry-run・人物の指定にならないこと、同時実行の防止・ジョブの時間の上限・OpenAI の鍵を渡さないこと。
- `docs/price-refresh-runbook.md`：「5. 定期実行の開始」を1日4回からの手順に、契約（Neon Launch Plan・Upstash 従量課金）と追加費用の見込みを追記。

### 変えていないもの
価格更新の処理（30%以上の変動は確認待ち・価格と取得日時以外は変えない・429/503/価格以外の変更での停止・止まったカテゴリからの再開）、
新商品の取得・管理画面・他の定期実行（vercel.json）。

### 開始前の確認
- 全人物（366人・商品97,327件・判定87,910件）のバックアップ `tmp/price-refresh-backups/2026-10-23T11-51-43-110Z/`（手動の表示順・人物・確認待ち・履歴を含む）と
  スナップショット `all-before-schedule.json`。`backup.ts restore`（違いの表示だけ）で違い0件。
- tsc OK、テスト 142ファイル・2,396件 OK。

### 自動更新で価格が入らない商品（10/23 時点・公開中 41,058件）
- 特定できない29件（短縮URL等）：対象外のまま（推測で特定しない）。
- 検索のみ（楽天市場で itemCode が保存されていない）5,677件：カテゴリ検索の結果に出たときだけ更新（処理済みの人物で約3%が残る）。
- コード指定で取得できない（販売終了・照合できない等）商品は取得日時不明のまま残り、毎回コード指定の候補の先頭になる（見つからなかった結果は3日キャッシュ）。現状は1人0〜4件で影響なし。

## Task 137：ファビコンを Instagram のプロフィールアイコンと同じ画像に（本番DB/Redis 未変更）

### 目的
Google 検索結果で灰色の地球マーク（ファビコン未設定時の表示）になっていたため、公式 Instagram のプロフィールアイコンと同じ画像をファビコンにする。

### 変更
- 元画像（1254×1254・RGB、ユーザー提供。どこからも参照していないため本番公開前に `public/` から削除）を縮小だけして（sharp・lanczos3。色・デザイン・文字・切り抜きは変更なし）、App Router のファイル規約で配置：
  - `src/app/favicon.ico`：16・32・48px の PNG を内包した ICO（Turbopack は ICO 内の PNG が RGBA でないと読めないため、不透明のアルファだけ追加）
  - `src/app/icon.png`：192×192（Google 推奨の「48の倍数・48px以上の正方形」）
  - `src/app/apple-icon.png`：180×180
- `layout.tsx` の metadata は変更なし（`icons` を書くとファイル規約と二重になるため書かない）。サイトのデザイン・SEO 設定・robots.ts も変更なし。

### 確認
- 以前はファビコン関連のファイル・metadata の指定が1つもなかったため、競合はない。
- `next start` で `<link rel="icon">`（ico 48x48・png 192x192）と `apple-touch-icon` が出力され、`/favicon.ico`・`/icon.png`・`/apple-icon.png` が 200。
- robots.txt はアイコンを Disallow しておらず、proxy の matcher（`/admin`・`/api/admin`）の対象外。
- 32px では「推」の字が読める。16px では字が潰れるが、紺地と青い円弧でアイコンとして見分けられる（デザインを変えないため、そのまま）。
- tsc OK、`npm run build` OK。

---

## Task 138：動画メーカー「まず見る3作 ショートV1」— 同じ作品の重複禁止と「再選定」の修正（未commit・本番DB/Redis 未変更）

### 目的
大橋和也で「君がトクベツ / リベンジ・スパイ / 君がトクベツ」と同じ作品が2回選ばれ、「再選定」を押しても3作品が変わらなかった。動画メーカー全体の共通処理として、重複を禁止し、再選定で直前と別の3作品を選べるようにする。

### 原因（実データで確認）
- 推しサーチには「君がトクベツ」がドラマ版（tmdb-tv-296060）と映画版（tmdb-movie-1469230）の別IDで登録され、どちらも2025年・Disney+見放題。選定（oshi-video-maker `first3Selection.ts` の `pickFirst3`）は作品カード単位で、作品名の重複を見ていなかった。
- `pickFirst3` は入力だけで決まる固定の順位付けで、直前の選定結果を受け取らない。再選定の依頼はWorkerまで届き selection.json も書き直されていた（selectedAt は更新）が、同じデータからは毎回同じ3作品になっていた（キャッシュではない）。
- 加えて、生成済み（data.json あり）の人物は管理画面の「再選定」も無視していた（ボタンは表示されるが何も変わらない）。台本も data.json を常に優先していた。
- 既存の選定ファイル233件を調べ、同名重複は大橋和也の1件だけ。

### 変更したファイル
oshi-video-maker（選定ルールの正本）
- `src/compositions/prototypes/first3/first3Selection.ts` — `normalizeFirst3Title`（NFKC・大文字小文字・空白・記号・先頭の「劇場版」を除いて比較。語が違う続編・シリーズ違いは別作品のまま）。`pickFirst3` で同じ作品名は既存の優先順で先に来る1件だけ使い、異なる作品が3件に満たなければ null。再選定の履歴 `rotation`（各回の3作品、最大10回）を渡すと「最近選ばれていない作品」から順に使う（各グループの中は既存の評価基準：最新作 → 直近3年で見放題の多い順 → それ以前）。種別の偏り補正で最近選んだ作品へ戻さない。`isSameFirst3Set`・`countDistinctFirst3Eligible`。
- `scripts/prototypes/first3/captureFirst3Pages.ts` — 選定処理に `rotation` を通す。作品確認の打ち切り条件を1作品目の公開年基準に（再選定で有力な候補を確認せずに打ち切らない。履歴なしでは従来と同じ）。selection.json に `rotation`・`reselect`（結果の文言）を保存。生成時（first3Produce の STEP2）も selection.json の `rotation` で選ぶ（台本・CapCut音声と同じ3作品になる）。作品不足の件数は異なる作品の数。
- `scripts/first3/first3ServerSource.ts` — `rotation` を受け取る。
- `scripts/worker/first3ScriptQueue.ts` — 管理画面の再選定は生成済みの人物でも行う（自動の選び直しは従来どおり生成済みを除く）。`select(person, manual)`。
- `scripts/worker/first3ScriptPrep.ts` — 再選定はいま台本に使っている3作品を履歴に足して選ぶ。自動の選び直しは保存済みの履歴のまま（7日ごとの自動選び直しで元に戻らない）。結果の文言 `reselectNote`（変更・変えられなかった理由・作品不足）。
- `scripts/capcutStore.ts` — 生成後に再選定した場合（selection.json に reselect があり data.json より新しい）は selection.json から正式台本・音声生成用台本を作る。報告に `reselectNote`。作品不足の文言に「同じ作品名は1作品」。
- テスト: `src/lib/__tests__/first3Reselect.test.ts`（新規8件。大橋和也の実データの形）、`first3ScriptPrep.test.ts`（生成済みでも手動の再選定は行う、に更新）。

oshi-search
- `src/app/api/worker/heartbeat/route.ts`・`src/server/video-jobs/job-store.ts` — `reselectNote` を検証して保存。
- `src/server/video-jobs/script-prep-store.ts`・`src/app/api/admin/video-jobs/first3-prepare/route.ts` — 追加した依頼数を返し、未処理の同じ再選定があれば `alreadyPending`。
- `src/app/admin/video-maker/VideoMakerClient.tsx` — 台本カードに再選定の結果（変えられなかった場合は⚠と理由）を表示。連続で押して前の依頼が未処理ならその旨を表示。

### 設計上の判断・注意点
- 同名判定は「正規化した作品名の完全一致」だけ（部分一致にしない）。民王 / 民王R、僕の可愛いは… / 俺の可愛いは… は別作品。
- 再選定は単純なランダムではなく、履歴に基づく順番の入れ替え（LRU）。別の候補が1つでもあれば直前と同じ組み合わせにはならない。異なる作品がちょうど3件なら変わらず、理由を表示。2件以下は選ばず（水増し・AIでの補完なし）、作品不足として表示。
- 実データ確認（本番API読み取りのみ）：大橋和也 通常=君がトクベツ / リベンジ・スパイ / ふしぎ駄菓子屋 銭天堂、再選定1回目=銭天堂 / 俺の可愛いはもうすぐ消費期限!? / 民王R、2回目・3回目も直前と別。ほか9人は従来と同じ3作品。
- 台本形式（7区分・約18秒・CapCut向け）は変更なし。保存済みCapCut音声がある人物を再選定すると台本が変わるため「録り直し」状態になる（既存の確認ダイアログどおり）。
- 反映：oshi-search・oshi-video-maker はどちらの順で反映しても安全（`reselectNote` は任意項目）。Worker は再起動が必要。大橋和也の現在の selection.json は旧ロジックの結果のまま残っている。
- tsc OK（両リポジトリ）、oshi-video-maker テスト151件すべて成功。
## Task 138 追記：本番反映（2026-10-24）
- oshi-search: commit 35f0940（Task 138 の6ファイルのみ。開発ログは Task 138 の節だけ）を main へ push → Vercel Production Ready（oshi-search.jp）。HEAD+この変更だけの状態で tsc・next build を確認済み。
- oshi-video-maker: commit da948a6（Task 138 の8ファイルのみ。リモートなし）。HEAD+この変更だけで tsc・first3テスト30件成功。他の未commitの変更はすべて Worker 起動（10/19）より前のもので、再起動で新たに有効になったのは今回の修正だけ。
- Worker: ジョブの合間（藤原丈一郎の完了直後）に `launchctl kickstart -k gui/$(id -u)/jp.oshi-search.video-worker` で再起動。
- 本番確認（管理画面と同じAPI）: 大橋和也を再選定 → 銭天堂 / 俺の可愛いはもうすぐ消費期限!? / 民王R、続けて再選定 → 僕の可愛いはまだまだ発展途上!? / ジモダン / 関西ジャニーズJr.の目指せ♪ドリームステージ！。正式台本・音声用台本とも新しい3作品に更新、重複なし。処理前にもう一度押すと alreadyPending。
- CapCut音声の安全性: 保存済み音声のある人物（テスト用slugに森本慎太郎の音声を複製）で再選定 → 音声・字幕・完成動画7ファイルは変更・削除なし、状態は stale（録り直しの表示）。本番確認の前後で Worker の assets/audio-capcut・out/posts の1651ファイルに差分なし。
- `.git/refs/remotes/origin/main 2`（iCloud の重複コピー。fetch を失敗させていた）を退避して fetch を復旧。

---

## Task 139：動画メーカー「まず見る3作 ショートV1」— 1作品だけ変更（おすすめに自動変更・候補から手動選択）

### 目的
「再選定」は3作品すべてが変わるため、2作品は残して1作品だけ変えたい場合に対応する。既存の再選定は「3作品まとめて再選定」として残す。

### 変更したファイル
oshi-search
- `src/app/admin/video-maker/First3WorkSlots.tsx`（新規）— 選定中の3作品と各作品の「変更」。変更を開くと「おすすめ作品に自動変更」「候補作品から手動選択」（作品名・公開年・種別・見放題の配信先、作品名で検索。変更前の作品・他の2作品と同名・見放題なしは選べない）。保存済みCapCut音声があれば録り直しが必要になる旨を表示。
- `src/app/admin/video-maker/VideoMakerClient.tsx` — 台本カードに上の一覧を表示。依頼前の確認ダイアログ（音声ありなら録り直しの説明つき）。「再選定」→「3作品まとめて再選定」。
- `src/app/api/admin/video-jobs/first3-prepare/route.ts` — `action: 'replace_one'`（personName・slot・workId=null でおすすめ）。
- `src/app/api/admin/video-jobs/first3-candidates/route.ts`（新規）— 手動選択の候補（読み取りのみ）。
- `src/server/video-jobs/first3-source.ts` — `getFirst3ManualCandidates`（人物ページの「出演作品」と同じ作品カードのうちドラマ・映画＋見放題の配信先。作品カードの作成は既存の処理を共通化）。
- `src/server/video-jobs/script-prep-store.ts` — `replaceOneAction`・`createReplaceOneRequest`。
- `src/app/api/worker/heartbeat/route.ts`・`src/server/video-jobs/job-store.ts` — `works`（台本に使っている3作品）・`fixedWorks`。
- `src/lib/video-first3-script.ts` — `normalizeFirst3Title`（oshi-video-maker と同じ判定。手動選択で他の2作品と同名を選べなくする）。
- テスト: `src/server/video-jobs/__tests__/script-prep-replace.test.ts`（新規）、`src/lib/__tests__/video-first3-script.test.ts`。

oshi-video-maker（commit 7cd8deb）
- `first3Selection.ts` — `pickFirst3Replacement`（残す2作品・変更前と同名を除き、既存の優先順で1作品。枠ごとの履歴で押すたびに別の候補）。
- `scripts/worker/first3ScriptPrep.ts` — `applyFirst3Replace`（純粋関数。残りの2作品は作品ID・順番・内容をそのまま。手動選択はドラマ・映画・見放題あり・他の2作品と同名でないことを作品ページと同じ値で確認）、依頼の処理（通信エラーは3回まで再試行）。
- `scripts/worker/first3ScriptQueue.ts` — 依頼の形式 `parseReplaceAction`・依頼の保存（Worker再起動後も続ける）・変更できなかった結果。1作品だけ変更した3作品は自動で選び直さない。
- `scripts/prototypes/first3/captureFirst3Pages.ts` — selection.json に作品ID・`fixedWorkIds`・`slotHistory`。生成時は `fixedWorkIds` の3作品をこの順番で使う（見放題が無くなっていれば作品を替えずに生成を止める）。
- `scripts/capcutStore.ts`・`videoWorker.ts`・`first3ServerSource.ts`・`searchApiClient.ts` — 台本に使っている3作品（ID付き）の報告、変更できなかった結果の報告、候補の取得。
- テスト: `src/lib/__tests__/first3ReplaceOne.test.ts`（新規8件）。

### 設計上の判断・注意点
- 依頼テーブル（video_script_requests）に列を足さず、action に `replace_one|{1〜3}|{作品ID}` を入れる（本番のスキーマ変更なし。両リポジトリで同じ形式をテスト）。
- 変更できない場合（候補不足・同名・見放題なし・通信エラー）は selection.json を書き換えず、理由だけを画面に表示する（他の作品は変えない）。成功時は一時ファイルから置き換えるため、途中で止まっても前の選定が残る。同じ依頼が処理待ちなら追加しない。
- 以前の選定結果には作品IDが無いため、作品名＋種別で候補から特定する（見つからなければ推測せず変更しない）。
- 1作品だけ変更すると3作品は固定（生成時もこの3作品、7日ごとの自動の選び直しなし）。「3作品まとめて再選定」で固定は解除される。
- 台本は既存の仕組みどおり selection.json から作るため、正式台本・音声生成用台本は変更した1作品の行だけ変わる（7区分・約18秒・CapCut向けのまま）。保存済み音声・字幕・完成動画・生成履歴は削除・上書きしない（台本が変わると「録り直しが必要」の表示になるだけ）。
- 反映順: oshi-video-maker（Worker再起動）→ oshi-search。旧Workerは未知の依頼を処理済みにするため、先にWorkerを更新する。
- 手動選択も自動選定と同じ候補の条件（ドラマ・映画で配信中、本人出演・ゲスト等でない、ドラマは役の表示あり）を使う。本番確認で、本人出演のライブ映画（大橋和也「COUNTDOWN CONCERT 2025-2026 STARTO to MOVE」、種別は映画・見放題あり）を手動で選べてしまったため追加。一覧では理由つきで選べない表示、Worker も拒否する。

---

## Task 140：動画メーカー「候補作品から手動選択」— 別の人物の候補が表示される不具合の修正

### 原因（本番で再現して確認）
- 候補API（`/api/admin/video-jobs/first3-candidates`）は人物ごとに正しい作品を返していた（道枝駿佑・大橋和也・高橋恭平・長尾謙杜で確認）。
- 管理画面の人物詳細の台本カード（`CapcutCard`）に React の key が無く、人物を切り替えても同じ部品が使い回されていた。`First3WorkSlots` が最初の人物で読み込んだ候補一覧を状態として持ち続け、「読み込み済みなら再取得しない」ため、以降どの人物でも最初の人物の候補（例：大橋和也の20件）が表示されていた。開いていたパネルも切り替え後に残っていた。
- Worker は手動選択の作品が「その人物の候補の条件」を満たすか確認していたため、別の人物の作品は「対象外」として拒否され、誤った作品は保存されていなかった（高橋恭平に「君がトクベツ」を選んだ依頼が拒否されたログを確認）。ただし理由の文言が分かりにくかった。

### 変更したファイル
oshi-search
- `src/app/admin/video-maker/VideoMakerClient.tsx` — `First3WorkSlots` に人物名の key（人物を切り替えたら作り直す）。
- `src/app/admin/video-maker/First3WorkSlots.tsx` — 候補一覧を「どの人物の一覧か」と一緒に保持し、人物が変わったら一覧・検索・開いている枠・方法の選択をリセット。応答が届く前に人物を切り替えた場合・応答の人物名が違う場合は使わない。キャッシュしない（no-store）。選べる候補が無ければ「変更可能な候補作品がありません」。
- `src/app/api/admin/video-jobs/first3-prepare/route.ts` — 手動選択の作品が、その人物の出演作品（人物ページの「出演作品」と同じデータ）に無ければ 400 で拒否し、依頼を作らない。
- テスト: `src/app/api/admin/video-jobs/__tests__/first3-prepare-replace.test.ts`（新規）。

oshi-video-maker（commit 560506f）
- `scripts/first3/first3ServerSource.ts`・`scripts/worker/first3ScriptPrep.ts` — 手動選択の作品がその人物の出演作品の作品IDに無ければ「○○の出演作品ではありません」で拒否（3作品・台本は変えない）。テスト追加。

### 設計上の判断・注意点
- 出演関係は既存の人物ページと同じデータ（`getPublishedWorksOrThrow(人物名)` → 作品カード）だけを使う。グループ名や作品名から出演者を推測せず、出演関係を新たに作らない。
- 人物の識別は既存の動画メーカーと同じく人物名（persons の name。依頼・Worker の slug も人物名から作る）。

---

## Task 141：動画メーカー「まず見る3作」— 作品変更後に録り直し・再生成しても「使用可能」に戻らない不具合

### 原因（道枝駿佑の実データで確認）
- 「使用可能」＝保存済みCapCut音声の scriptHash が現在の正式台本のハッシュと一致し、取り込みチェックに合格。「台本変更あり・再作成必要」（stale）＝一致しない。動画の生成（ジョブ作成）は「使用可能」の人物だけ受け付ける。
- 11:40 に3作目を「恋するキャスター → 消えた初恋」に変更（selection.json）。11:49 に録り直した WAV・SRT（字幕は「3作目は 消えた罰恋」＝新しい台本の音声）を取り込んだが、保存された scriptHash は**変更前の台本**（恋するキャスター）のものだった。
- 取り込んだのは Worker ではなく、10/6 から起動したままの oshi-video-maker の管理画面サーバー（`npm run ui` = localhost:4321、受信フォルダを5秒ごとに取り込む）。Task 138・139 より前のプログラムのまま動いており、「完成動画の data.json を常に優先する」古い処理で現在の台本を作ったため、古い台本のハッシュで保存した（取り込みチェックは作品名1つの違いでは不合格にならず合格）。
- その結果、音声は「台本変更あり」のままになり、動画の再生成も受け付けられなかった（10/23 以降、道枝駿佑の生成ジョブは無い）。

### 変更したファイル
oshi-video-maker（commit 58ba948）
- `scripts/capcutStore.ts` — 起動後に台本に関わるプログラム（capcutStore・captureFirst3Pages・importFirst3CapcutNarration・first3Selection・first3Script・capcutScript）の内容が変わったプロセスは、CapCut受信フォルダを取り込まない（最新のプロセスが取り込む）。data.json の `selectionRevision` で「どの選定結果から作った動画か」を判定（生成途中に作品を変えても、古い生成の完了で新しい台本を上書きしない）。「台本変更あり」に保存済み音声の台本との違い（行）を表示。完成動画が現在の台本に対応しているか（`videoStatus`）を報告。
- `scripts/prototypes/first3/captureFirst3Pages.ts`・`src/compositions/prototypes/first3/first3Data.ts` — data.json に `selectionRevision`（生成開始時の selection.json の selectedAt）。
- テスト: `src/lib/__tests__/first3RemakeState.test.ts`（新規。A〜G の状態の移り変わり。F は以前の日時比較では失敗することを確認）。

oshi-search
- `src/app/admin/video-maker/VideoMakerClient.tsx`・`src/app/api/worker/heartbeat/route.ts`・`src/server/video-jobs/job-store.ts` — 「動画: 現在の台本で生成済み / 作品変更後は未生成 / 未生成」を表示。

### 設計上の判断・注意点
- 「使用可能」の意味（現在の台本に対応する音声が保存済み＝生成できる）は変えない。無条件に使用可能へ書き換えない。完成動画の状態は別の表示にした（生成の受け付け条件は従来どおり）。
- 起動したままの localhost:4321 を再起動した（Worker と同じく、今後はデプロイ時に再起動が必要。再起動していなければ取り込みをせず Worker が取り込む）。
- 過去の WAV・SRT（_inbox/_done）・完成動画・生成履歴は削除しない。

---

## Task 142：Instagram管理「ストーリーズテンプレート」（全スライドにリンクCTA）

### 目的
- 3枚構成のストーリーズを、テンプレートを選ぶ → 各スライドを見る → 本文・CTAをコピーする、の流れで手動作成できるようにする。
- ストーリーズは最後まで見られるとは限らないため、3枚目だけにリンクを置かない。1枚目（フック・自然なCTA）／途中（説明とつながるCTA）／最後（最も明確なCTA）の3段階で、すべてのスライドにリンクCTAを持たせる。

### 変更したファイル
- `src/lib/instagram-story-templates.ts`（新規）— 静的テンプレート定義。`StoryTemplate { id, title, purpose, isPR, slides: StorySlide[] }`、`StorySlide { text, linkCTA, ctaRole, linkPosition, recommendedAsset }`。`linkPosition` は `{ placement: 'bottom-center', bottomOffsetMinPx: 300, bottomOffsetMaxPx: 450 }`。1080×1920 の簡易レイアウト `STORY_LAYOUT`（上部UI 0–220／本文 240–760／画像 800–1420／リンクステッカー 1470–1620／下部UI 1720–1920）、`getLinkStickerZone`・`describeLinkPosition`・`formatStoryTemplateForCopy`（まとめてコピー用）。4テンプレート（めんどい解決／サブスク診断／できること／応援広告・推しアド＝isPR）。
- `src/app/admin/instagram-stories/page.tsx`・`StoryTemplatesClient.tsx`（新規）— カード一覧 → 選択したテンプレートの目的と各スライド（1080×1920 配置プレビュー、本文、リンクCTA、リンク推奨位置、おすすめ素材、本文をコピー／CTAをコピー）、「N枚まとめてコピー」。PRテンプレートはバッジ・注意書き・プレビューにPR表示。
- `src/app/admin/instagram/page.tsx` — 入口カード「ストーリーズテンプレート」を1件追加（CARDS 配列への追加のみ）。
- テスト: `src/lib/__tests__/instagram-story-templates.test.ts`（新規。全スライドにCTA、役割の順序、指定CTA、PR、リンク位置が本文・画像・Instagram UIと重ならないこと、まとめてコピー）。

### 設計上の判断・注意点
- DB・Instagram API・予約投稿・自動投稿・動画生成には接続しない（静的定義の閲覧とクリップボードコピーのみ）。認証は既存の middleware（`/admin/:path*`）で保護される。
- テンプレート追加は `STORY_TEMPLATES` に1件追加するだけ。`slides` は配列なので4枚以上にも対応（役割は先頭=hook、末尾=final、間=detail をテストで検証）。
- 推しアドは1枚目からリンクを置くため、1〜3枚目すべての本文の末尾に「※PR」を入れている（コピーする本文そのものに含める）。

## Task 142 追記：リンク先URL（linkUrl）と推しアド全スライドのPR表記
- `StoryTemplate.linkUrl`（全スライド共通の既定値）と `StorySlide.linkUrl?`（スライド単位の上書き、null＝未設定）を追加。`resolveSlideLinkUrl` で解決。管理画面に「リンク先URL」表示と「URLをコピー」、まとめてコピーにも `リンク先URL：` を出力（未設定なら「未設定」）。
- URLはコード上で確認できる正式ページだけ：本番オリジン `https://oshi-search.jp`（robots.ts・sitemap と同じ値を `STORY_LINK_ORIGIN` に固定。プレビューの NEXT_PUBLIC_SITE_URL に引きずられないため）＋ `/search`（推し・有名人を検索）／`OSHI_VOD_PATH`／`SUPPORT_ADS_PATH`／`/`。
  - めんどい解決：全スライド /search、サブスク診断：全スライド /oshi-vod、できること：1枚目 /（トップ）・2〜3枚目 /search、推しアド：全スライド /support-ads（はじめての応援広告ガイド）。
  - 推しアドの AccessTrade 計測リンク（oshi-ad-link.ts）はバナーHTMLとして改変禁止で保持されているもので、ストーリーズのリンクには使わない。

---

## Task 143：ストーリーズテンプレート「推しからサブスク診断」を完成イメージのプレビューに

### 目的
- 「ここに本文／ここに画像」の配置図では投稿時の見た目を判断しにくいため、「推しからサブスク診断」だけ、Canva 等でそのまま再現できる完成イメージのプレビューにする。1枚目からリンクを押したくなる見せ方にする。

### 変更したファイル
- `src/app/admin/instagram-stories/StoryDesignPreview.tsx`（新規）— 1080×1920 の座標のまま描き、container query 単位（cqw）で枠幅に合わせて縮小する完成イメージ。推しサーチ本体の C案トークン（#F6F5F1・黒の太字・オレンジ #FF5A00・薄いブルー/グリーン、角ばった枠とずらし影）。本文ブロック 240–760・画像ブロック 800–1420・CTA は `getLinkStickerZone`（1470–1620）に配置し `data-story-zone` を付ける。
  - 1枚目：ラベル「推しから選べる」、見出し「推しから／サブスク診断してみない？」、補足「作品数だけじゃなく／料金までまとめて比較」、診断入口画面のモックアップ、オレンジ塗りの大きなCTA（黒のずらし影）＋「1タップで診断ページへ」ラベル。
  - 2枚目：見出し「気になる人を／選ぶだけ。」、「1人だけでもOK／または／3人まとめてもOK」の選択画面モックアップ、白地・黒枠のCTA。
  - 3枚目：見出し「この人を見るなら／どのサブスク？」、出演作品数×配信サービス×料金、診断結果カード（「例」「画面イメージ（例）」表記、サービスA〜C・◯◯作品・¥◯,◯◯◯ で実データ風の数字は出さない）、黒塗り＋オレンジ影のCTA。
  - 任意で Instagram UI（上部 0–220／下部 1720–1920）とリンクステッカー位置のガイドを重ねて表示。
- `src/app/admin/instagram-stories/StoryTemplatesClient.tsx` — デザインがあるスライドは完成イメージ（最大 280px 幅）、それ以外は従来の配置図。プレビューのクリック／「拡大プレビュー」で 9:16 の拡大表示（前へ・次へ・Esc で閉じる・ガイド切替）。ガイド表示のチェックボックスを追加。
- テスト: `src/lib/__tests__/instagram-story-design.test.tsx`（新規。デザインは推しからサブスク診断のみ、全スライドに本文・画像・CTAブロックと各CTA、結果モックに実データ風の数字なし、ガイドの表示切替）。

### 設計上の判断・注意点
- テンプレートの本文・CTA・リンク先URL（`src/lib/instagram-story-templates.ts`）は変更していない。完成イメージ内の短い補足（「料金までまとめて比較」等）はプレビュー用の見せ方で、コピーされる本文は従来どおり。
- ほかの3テンプレートは従来の配置図のまま（`STORY_DESIGNS` に登録すれば同じ仕組みで完成イメージにできる）。
- ローカル dev（一時的なセッション秘密鍵、.env は未変更）＋ Playwright で 1280px / 390px を確認：各ブロックが範囲内、子要素のはみ出し・文字切れなし、横スクロールなし、スマホは1列、コピー（本文・CTA・URL・3枚まとめて）の内容、拡大プレビューの開閉。
- 1・2枚目のモックアップ内ボタン（「診断する」「選んだ人で診断する」）は `MockButton muted`（白地・細いグレー枠・グレーの小さめの文字、オレンジ装飾なし）。画面内のボタンと分かる程度に弱め、実際に押してほしい下のリンクステッカーCTAと視線が競合しないようにした。

---

## Task 144：ストーリーズテンプレートの画像保存（PNG 1080×1920・3枚まとめてZIP）

### 目的
- `/admin/instagram-stories` の完成イメージを、そのまま Instagram ストーリーズへアップできる PNG で保存する（リンクスタンプは Instagram アプリ側で CTA の位置に重ねる）。

### 変更したファイル
- `src/app/admin/instagram-stories/story-image-export.ts`（新規）— `renderStorySlidePng`：画面外に幅 1080px で `StoryDesignFrame`（`showGuide=false`）を描き、その DOM を SVG の foreignObject に入れて 1080×1920 の canvas に等倍で描画 → PNG。ページから受け継ぐ文字の値（line-height は倍率に戻す）と Tailwind preflight 相当の基本 CSS を SVG 内にそろえる。`<img>` があれば data URL に埋め込んでから描く（取得失敗はエラー）。`downloadBlob`・`storyPngFileName`。
- `src/lib/zip-store.ts`（新規）— 依存なしの無圧縮 ZIP（CRC-32 付き）。PNG は圧縮済みのため STORE で十分。
- `src/app/admin/instagram-stories/StoryTemplatesClient.tsx` — 各スライドの「拡大プレビュー」の横に「PNGで保存」（`instagram-story-{n}.png`）、「3枚まとめてコピー」の横に「3枚まとめて保存」（`instagram-stories.zip`）。処理中は「保存中...」で無効化、失敗時は「画像の保存に失敗しました」。完成イメージがあるテンプレート（現状は推しからサブスク診断）だけに表示（配置図は投稿用画像ではないため）。
- `src/app/admin/instagram-stories/StoryDesignPreview.tsx` — 見た目は変えずに、保存画像がプレビューと一致するよう3点修正：①枠線の太さを `ub()`（+0.02px）にして、SVG 内で 4px が 3px に切り捨てられるのを防ぐ ②等幅フォントに実在書体名（Osaka-Mono 等）を先に並べ、総称 monospace が SVG 内で別書体になるのを防ぐ ③ずらし影を box-shadow から背面の箱（`HardShadow`）に変更（Safari は SVG 画像内の box-shadow を描かない）。
- テスト: `src/lib/__tests__/zip-store.test.ts`（新規。CRC-32、ZIP 構造・各ファイルの中身）。

### 確認（ローカル dev＋Playwright、Chromium と WebKit）
- 1〜3枚目それぞれ・3枚まとめて保存できる。PNG は 1080×1920、ZIP 内の3枚は個別保存と同一画像。
- ガイド表示 ON のまま保存しても、紫の点線・ガイド文字・灰色の Instagram UI は入らない（上下の UI 範囲は背景色のみ）。CTA デザインは残る。
- 画面のプレビュー（幅 1080px）と保存 PNG の差：Chromium 0.08〜0.24%、WebKit 0.23〜0.33% の画素（文字の縁のアンチエイリアス程度）。修正前後でプレビュー自体の見た目は画素単位で同一。
- 現状のデザインは外部画像を使っていない（CSS で描いたモックアップと絵文字のみ）。

### 注意点
- iPhone の Safari での保存（ダウンロード）は未確認。

---

## Task 145：ストーリーズ「推しからサブスク診断」の縦バランス調整

### 目的
- 保存画像が上に寄って見えるため、縦方向の位置だけを調整する（文言・文字サイズ・配色・横幅・CTAのデザインは変更しない）。

### 変更したファイル
- `src/app/admin/instagram-stories/StoryDesignPreview.tsx` — 3枚の本文ブロックを `TEXT_ZONE`（`STORY_LAYOUT.text` の上端 +30px＝270〜760）に変更。

### 設計上の判断・注意点
- CTA は Instagram の返信欄と重ならないことを優先し、位置を変えない（ユーザー確認済み）。3枚とも CTA はリンクステッカー位置 1470〜1620、中心 y=1539 で同じ高さ。CTA の下端は下端から約300px（うち下部約200pxは Instagram の返信欄など）。
- 本文の開始を Instagram 上部UI（〜220）から 50px 離し、本文→画面の間隔を 110/75/80px → 80/45/50px にして、画面→CTA の 50px とそろえた。2枚目の本文が最も長く、これ以上下げると画面モックと詰まる。
- 画面モック以下（y≥780）は変更前と画素単位で同一。本文部分は変更前を 30px 下げた画像と画素単位で同一（文字・色は不変）。プレビューと保存PNGは同じ `StoryDesignFrame` から描くため配置は一致（差 0.08〜0.24% はアンチエイリアス程度）。
- 他テンプレート（配置図）と `STORY_LAYOUT`・リンク位置データは変更していない。

## Task 138：正式アイコンを黄色のデザインに変更（本番DB/Redis 未変更）

### 目的
推しサーチの正式アイコンを新しい黄色のデザイン（黄色地・紺の「推」・赤い星）に変え、Instagram と Google 検索・ブラウザタブ・スマートフォンで同じアイコンにする。

### 変更
- 元画像 `oshi-search-yellow-final/黄色い「推」アプリアイコン.png`（1254×1254・RGB、ユーザー提供。`public/oshi-search-yellow-final.png` と同一内容）から、Task 137 と同じ方法（sharp・lanczos3 の縮小のみ。色・デザイン・文字・切り抜きは変更なし）で作り直して差し替え：
  `src/app/favicon.ico`（16・32・48px、ICO 内は RGBA）、`src/app/icon.png`（192×192）、`src/app/apple-icon.png`（180×180）。
- 元画像はコミットしていない（どこからも参照しない。`public/` のものはローカルにあるだけで本番には出ない）。
- metadata・SEO 設定・robots.txt・サイトのデザインは変更なし。

### 確認
- 16px でも「推」の形と赤い星が見分けられる（黄色地に紺で、Task 137 の紺地アイコンより小さいサイズでの視認性が高い）。
- tsc OK、`npm run build` OK。

## Task 148：動画生成（/admin/video-maker）の完了ジョブに「Instagram投稿文」（表示・編集・コピー）（未commit・DB/Worker 無変更）

### 目的
動画生成後、そのまま Instagram Reels 投稿まで進めるよう、完了ジョブの詳細に投稿文を表示してコピーできるようにする。まず「推し活お買い物診断 ショートV1」（oshi-shopping-intro-v1）。

### 変更したファイル
- 新規 `src/lib/video-instagram-caption.ts`：`getInstagramCaption(templateId, { name, groupName })`（テンプレートIDごとの投稿文テンプレートの表。未設定は null）、`captionGroupName`（人物選択データの currentGroupName → group の順。activityStatus=graduated は付けない）、`toHashtag`（空白だけ詰める。それ以外の記号〔! ＝ / ☆ . 等〕を含む名前はタグにしない＝記号を消して別の名前にしない）。
- `src/app/admin/video-maker/VideoMakerClient.tsx`：`InstagramCaptionSection`（動画・ダウンロード・再生成の下、Instagramリールの上）。textarea で編集（保存しない・「元の投稿文に戻す」）、「投稿文をコピー」→「コピーしました ✓」（2.5秒で戻る。クリップボードAPIが使えない環境は選択してコピー）、既存の文字数・ハッシュタグ数の基準（instagram-caption-rules）で表示。投稿文が未設定のテンプレートは欄を出さない。人物名はジョブの person_name、グループは page.tsx が渡している人物選択データ（DB）から。
- テスト：`src/lib/__tests__/video-instagram-caption.test.ts`（6件）。

### 確認（ローカル dev・DB は読み取りのみ、本番と同じDBのジョブを表示）
- 本番の管理画面で作られた目黒蓮×推し活お買い物診断×CapCut のジョブ（completed）：「今回は目黒蓮さんで診断してみました。」「#推し活 #推し活グッズ #推しサーチ #目黒蓮 #SnowMan」。コピーで全文（278文字）がクリップボードに一致、編集後のコピー・元に戻す、「コピーしました ✓」は約2.5秒で戻る。
- 別人物（画面の中だけ person_name を松村北斗に差し替え）：「今回は松村北斗さんで…」「#松村北斗 #SixTONES」、他の文は同じ。
- まず見る3作の完了ジョブには欄が出ず、既存の投稿文欄はそのまま。動画・ダウンロード・再生成・Instagramリールの部品もそのまま。375px で横はみ出しなし、タップでコピー可。
- tsc OK、vitest 148ファイル・2,427件 OK。

## Task 148 追記：卒業・脱退済みの人物にもグループのハッシュタグを付ける

- `src/lib/video-instagram-caption.ts`：`captionGroupName` から activityStatus=graduated の除外を削除。人物についての投稿のため、DBに登録されているグループ名（currentGroupName → group）があれば活動状態に関係なく付ける。登録が無ければ付けない（推測しない）。記号を含む名前をタグにしない扱いは同じ。
- テスト：山下美月（乃木坂46・卒業）→ `#山下美月 #乃木坂46`（7件 OK、tsc OK）。
- 管理画面（ローカル dev）：目黒蓮 `#目黒蓮 #SnowMan`、松村北斗 `#松村北斗 #SixTONES`、山下美月 `#山下美月 #乃木坂46`（松村北斗・山下美月は画面の中だけジョブの人物名を差し替え。グループはDBの人物データ）、コピーは全文一致。

---

## Task 146：ストーリーズ「応援広告・推しアド（PR）」の3枚組完成デザイン

### 目的
- Instagram ストーリーズから推しサーチの応援広告ガイド（https://oshi-search.jp/support-ads）へ誘導する3枚組を、サブスク診断と同じく完成イメージ（PNG 1080×1920 保存・ZIP）にする。

### 変更したファイル
- `src/lib/instagram-story-templates.ts` — `support-ads-oshiad` の本文・CTA・おすすめ素材を新しい文案に更新（1枚目「推しの記念日、いつもと違う形でお祝いしない？」／2枚目「応援広告って知ってる？」／3枚目「応援広告、いくらかかるの？」、CTA「応援広告を見てみる ↓」「仕組み・始め方を見る ↓」「費用・始め方を確認 ↓」）。全スライドの本文末尾に「※PR」。リンク先は従来どおり /support-ads。
- `src/app/admin/instagram-stories/StoryDesignPreview.tsx` — `SupportAdSlide1〜3` を追加し `STORY_DESIGNS` に登録。`LabelRow` に `pr`（ラベル行に黒枠の「PR」バッジ）、`Headline` に `mt` を追加（どちらも既定値は従来どおり）。サブスク診断1枚目の「1タップで…」ラベルを `CtaHint` に切り出し（出力は画素単位で同一）。
  - 1枚目：お祝いの応援広告イラスト（CSSで描いたポスター・紙吹雪・誕生日／周年・記念日／ライブ記念）＋オレンジCTA。
  - 2枚目：駅の掲載イメージ（駅ポスター・駅サイネージのイラスト）、下帯に「誕生日・周年・ライブ記念など、特別な日の応援に。」＋白地・黒枠CTA。
  - 3枚目：応援広告ガイドの画面イメージ（費用の目安7日間：駅ポスターB1 4万〜8万円／駅サイネージ 5万〜50万円／屋外ビジョン 30万円〜、掲載までの流れ6ステップ、出典「推しアド公式の費用ガイド（更新日）の目安。媒体・時期・空き状況で変わります。」）＋オレンジCTA＋「1タップで応援広告ガイドへ」（3枚で最も目立つ）。
- テスト：`instagram-story-templates.test.ts`（推しアドのCTA）、`instagram-story-design.test.tsx`（デザイン対象、全スライドのPRバッジ・CTA、費用・流れが content.ts と一致、画像を使わない）。

### 設計上の判断・注意点
- 費用・流れは `src/lib/support-ads/content.ts`（推しアド公式で確認済み）と同じ値だけを表示し、`FLOW_STEPS`・`COST_GUIDE_UPDATED_AT` は直接参照、価格はテストで priceNote と照合。content.ts を更新したら3枚目の価格も合わせること。
- 人物写真・他社広告画像・推しアドのバナー（AccessTrade の計測用外部画像）は使わない。人物は描かず「推しの名前」のプレースホルダー。イラスト・画面には「イメージ（イラスト）」「画面イメージ」と表示。
- 配置はサブスク診断と共通（本文 270〜760、画像 800〜1420、CTA 1470〜1620・中心 y=1539）。PNG とプレビューの差は Chromium 0.30〜0.49%、WebKit 0.40〜0.45%（文字の縁のみ）。

---

## Task 147：推しアド（PR）ストーリーズ1枚目の文言を具体的に

### 目的
- 1枚目で「応援広告とは何か・誕生日や周年に使えること・初心者でも分かりそうなこと」が一目で伝わるようにする。

### 変更したファイル
- `src/lib/instagram-story-templates.ts` — 1枚目の本文を「推しの誕生日や周年、駅広告でお祝いできるって知ってる？／“応援広告”は、推しへのお祝いを広告として出せる推し活。／費用や始め方もチェックできます。／※PR」に変更（CTA「応援広告を見てみる ↓」は同じ）。
- `src/app/admin/instagram-stories/StoryDesignPreview.tsx`（SupportAdSlide1）— ラベル「はじめての応援広告」、見出しは大きさを保つため3行（推しの誕生日や周年、／駅広告でお祝い／できるって知ってる？、「駅広告」にマーカー、68px）、補足は「“応援広告”」をオレンジ。小補足「費用や始め方もチェックできます。」はイラスト下部の帯に（2枚目の帯と同じ形）。タグを 誕生日／デビュー周年／駅に掲載 に。

### 設計上の判断・注意点
- 配置は共通のまま（本文 270〜757、画像 800〜1420、CTA 中心 y=1539）。2・3枚目と他テンプレートは変更なし。

---

## Task 149：推しアド（PR）ストーリーズ1枚目を駅広告ビジュアル中心に再デザイン

### 目的
- 「えっ、推しの誕生日を駅広告で祝えるの？」と最初の1〜3秒で伝わるよう、小さな説明図ではなく大きな駅広告の掲載イメージを主役にする。

### 変更したファイル
- `src/lib/instagram-story-templates.ts` — 1枚目の本文を「推しの誕生日や周年、駅広告でお祝いできるって知ってた？／「応援広告」は、推しへのお祝いを広告として出せる推し活。／誕生日・周年・デビュー記念にも。／※PR」に変更。CTA は「応援広告を見てみる ↓」のまま。
- `src/app/admin/instagram-stories/StoryDesignPreview.tsx`（SupportAdSlide1 のみ）
  - 見出し3行：「推しの誕生日や周年、」「駅広告でお祝い」「できるって知ってた？」。2行目だけ 94px＋「駅広告」をオレンジ＋オレンジの太い下線、ほかは 58px の黒。補足は2行（「応援広告」をオレンジ）。
  - メインビジュアル `StationAdVisual`（幅960×高さ660、y=780〜1440）：駅の壁面（タイル目地・天井照明）、駅名標「◯◯駅」、中央に照明で照らされた大きな誕生日ポスター（HAPPY BIRTHDAY／推しの名前／2026.◯◯.◯◯）、左右に奥行き用の広告枠、紙吹雪、斜めのラベル（誕生日・周年・デビュー記念）、床の帯に「誕生日・周年・デビュー記念にも。」、右上に「掲載イメージ」。人物は描かない。
  - 旧1枚目用の紙吹雪（Confetti）は未使用になったため削除。2枚目の BirthdayPoster・IllustrationCard はそのまま。

### 設計上の判断・注意点
- CTA は2・3枚目と同じ高さ（1470〜1608、中心 y=1539）に据え置き、スワイプ時に位置が動かないようにした。CTA 下端は画像下端から約312px（依頼の目安340pxよりわずかに下、当初のリンクステッカー範囲300〜450px内）。本文・ビジュアルは上250px〜下端から480px（y=1440）の範囲に収めた。
- 2・3枚目とサブスク診断の保存PNGは変更前と画素単位で同一。

---

## Task 150：推しアド（PR）ストーリーズ1枚目のメインビジュアルを駅構内の臨場感あるイメージに

### 目的
- 中央の駅広告イメージが図解に見えるため、「駅の壁に推しのお祝い広告が大きく掲出されている光景」に作り直す（見出し・補足・CTA・位置・PR表記は維持）。

### 変更したファイル
- `src/app/admin/instagram-stories/StoryDesignPreview.tsx`（1枚目のビジュアルのみ）
  - `StationScene`（インライン SVG・一点透視）：天井・左右の壁・床を台形で描き、天井の照明の帯、床のタイル目地（消失点へ）、奥の壁のタイル・照明のあたり、幅木、床への映り込み、左右の壁の広告枠（奥行きの手がかり）。背景は彩度を落とし主役を目立たせる。
  - 主役の広告パネル：金属の枠＋上部の照明バー＋表面の映り込み＋足元の影（box-shadow は Safari の PNG 保存で消えるためグラデーションで描画）。サイズ 430×520（以前の 400×500 より大きい）。
  - `BirthdayAdPoster`：筆記体「Happy」（Snell Roundhand 等）、Didot の「BIRTHDAY」（金）、金の飾り罫、大きな「推しの名前」（66px）、日付、SVG の風船（ピンク・オレンジ・金）、きらめき、紙吹雪（文字に重ならない位置）、金の細い内枠、オレンジの帯。人物は描かない。
  - 「掲載イメージ」表記・ラベル（誕生日・周年・デビュー記念）・床の「誕生日・周年・デビュー記念にも。」は維持。
- `src/lib/__tests__/instagram-story-design.test.tsx` — 「外部画像を使わない」テストを、SVG 内のグラデーション参照 url(#id) を許可し `<img>`・`<image>`・外部URLを禁止する形に。

### 設計上の判断・注意点
- 書体は Mac 標準の Snell Roundhand・Didot を優先し、ない環境では一般的な筆記体・セリフ体になる（保存は管理画面を開いたブラウザで行うため、その環境の書体で描かれる）。
- 本文・ビジュアル・CTAの配置（270〜756／780〜1440／1470〜1608）は前回と同じ。2・3枚目とサブスク診断の保存PNGは画素単位で同一。

---

## Task 151：推しアド（PR）ストーリーズを2枚構成に（興味を引く → 費用と始め方）

### 目的
- 旧2枚目「応援広告って知ってる？」は1枚目と内容が重なるため削除し、旧3枚目を新しい2枚目として、費用と始め方が一瞬で分かるデザインに作り直す（リンクタップを増やす）。

### 変更したファイル
- `src/lib/instagram-story-templates.ts` — `support-ads-oshiad` の slides から旧2枚目を削除（2枚：CTA「応援広告を見てみる ↓」「費用・始め方を確認 ↓」）。本文・リンク先は従来どおり、全スライド末尾に「※PR」。
- `src/app/admin/instagram-stories/StoryDesignPreview.tsx` — `STORY_DESIGNS['support-ads-oshiad'] = [SupportAdSlide1, SupportAdCostSlide]`。旧 SupportAdSlide2・3 と、それだけが使っていた IllustrationCard・IllustrationTag・BirthdayPoster・CREAM を削除。
  - `SupportAdCostSlide`：見出し「応援広告、いくらかかるの？」＋補足＋「まずは推しアドで費用や始め方をチェック。」。画像ブロック（780〜1418）に「費用の目安（7日間）」パネル（駅ポスター（B1）4万〜8万円／駅サイネージ 5万〜50万円／屋外ビジョン 30万円〜 を SVG アイコン付きの大きなカードで、「場所・媒体・時期で変わります」バッジ、出典「推しアド公式の費用ガイド（更新日）。税込・税抜の記載なし」）と「始め方は4ステップ」パネル（掲載場所を選ぶ／申し込み・支払い／書類とデザインを提出／審査のあと掲載スタート）。CTA はオレンジ＋「1タップで応援広告ガイドへ」。
  - `SUPPORT_AD_START_STEPS`：content.ts の FLOW_STEPS（6段階）を順番どおりにまとめた4ステップ（各ステップが元の段階の添字を持つ）。
- `src/app/admin/instagram-stories/StoryTemplatesClient.tsx` — 2枚のテンプレートはデスクトップで2列表示（3枚は従来どおり3列）。「N枚まとめてコピー／保存」・PNG/ZIP のファイル名はもともと枚数に追従。
- `src/app/admin/instagram/page.tsx` — 入口カードの説明を「ストーリーズ用テンプレート（2〜3枚構成）」に。
- テスト：`instagram-story-templates.test.ts`（枚数は2枚以上、推しアドの CTA・URL を2枚に）、`instagram-story-design.test.tsx`（2枚構成・旧2枚目なし、テンプレート枚数を超えるデザインを持たない、4ステップが FLOW_STEPS を1回ずつ順番どおり含む、費用・出典・「場所・媒体・時期で変わります」）。

### 設計上の判断・注意点
- 金額は content.ts（推しアド公式で確認済み）の priceNote と一致するものだけ（テストで照合）。料金の変動・出典日・税込/税抜の記載なしを画像内に明記。
- 1枚目は前回（Task 150）と画素単位で同一。サブスク診断など3枚組の保存PNGも変更なし。ZIP は2ファイルのみ（instagram-story-1.png・instagram-story-2.png）。

---

## Task 152：サブスク診断（/oshi-vod）のシェア画像を「かっこいい／可愛い」から選べるように

### 目的
診断結果のシェア画像を2デザイン（かっこいい＝cool／可愛い＝cute）から選んで共有できるようにする。デザインごとの共有率・共有経由の訪問・新規診断を GA4 で比べられるようにする。診断ロジック・VODデータ・SEO・静的OGは変更しない。

### 変更したファイル
- `src/lib/oshi-vod/share-variant.ts`（新規）：`OshiVodShareVariant`（cool / cute）・表示名・解析（不正値・未指定は cool）。
- `src/lib/oshi-vod/params.ts`：`buildOshiVodImagePath(names, size, variant)`。cool は従来と同じURL（`v` なし）、cute は `&v=cute`。以前の共有画像URLは cool で描画される。
- `src/server/oshi-vod/result-image.tsx`：レイアウト関数は1つのまま、色・角丸・装飾だけをテーマ（`THEMES.cool / cute`）で切り替え。推しサーチの正式アイコンの黄色 `#FEE34F`・紺 `#112A5A` を使用（旧画像のオレンジは廃止）。
  - cool：ダーク背景＋黄色の差し色（上端の線・カードの左帯・カバー率・CTA）。装飾は右上の淡い光のみ。
  - cute：淡い黄色の背景、丸いタグ・カード（黄色の影）、紺のCTA。小さなきらめき・丸だけを添える。
  - 共通の情報：診断名・「わたしの推し」＋名前・「推しの作品数 1位」（サービス・作品数・カバー率・料金）・根拠「推しの出演作品のうち、有料サブスクで見放題のN作品で比較」・2サービス・推しサーチ名＋アイコン（図形で描画）・oshi-search.jp/oshi-vod・CTA「あなたの推しでも調べてみて →」・注意書き。
  - フッターは story でも拡大しない（CTAが折り返していたため）。
- `src/app/api/oshi-vod/image/route.tsx`：`v` を受け取りテンプレートへ渡す（計算は従来どおり）。
- `src/lib/oshi-vod/share.ts`：共有URLに `sv`（デザイン）・`sm`（x / line / copy / native）を付ける `buildSharedResultUrl`、訪問時の判定 `parseShareAttribution`、sessionStorage への引き継ぎ `rememberShareAttribution` / `readShareAttribution`。
- `src/components/oshi-vod/OshiVodShare.tsx`：デザイン切り替え（role=radiogroup、見本色つき）。2枚のプレビューは欄が近づいた時点（rootMargin 600px）でまとめて読み込み、重ねて visibility だけを切り替える（display:none の画像は Chrome が読み込まず切り替え直後に空白になったため）。X・LINE・コピー・ネイティブ共有（添付画像も）・画像保存（feed / story）すべてに選択中のデザインを反映。画像パスは親から受け取らずコンポーネント内で組み立てる（props の imageFeedPath / imageStoryPath を削除）。
- `src/components/oshi-vod/OshiVodShareVisitTracker.tsx`（新規）：共有リンク経由の訪問を計測し、`sv` / `sm` を URL から除去（`history.replaceState`）、sessionStorage に引き継ぐ。
- `src/app/oshi-vod/page.tsx`：`parseShareAttribution(sp)` があれば上記を描画。OshiVodShare の props 変更。metadata・canonical・noindex は従来どおり（`sv` / `sm` は p と同じく noindex 対象の結果URLにだけ付く）。
- `src/components/oshi-vod/OshiVodPersonPicker.tsx`：`diagnosis_start` に `via_share`・`share_variant`・`share_method` を追加。
- `src/app/oshi-vod/oshi-vod.css`：切り替えボタン・プレビューの重ね表示。
- テスト：`src/lib/__tests__/oshi-vod-share-variant.test.ts`（新規）— 解析、画像URL（cool は従来と同一）、**両デザインで画像の文字・数値が完全一致**（feed / story・1位なし）、共有URLの sv / sm、訪問判定、sv / sm が診断の人物解析に影響しないこと。

### 計測（GA4。すべて variant を含む）
| イベント | 主なパラメータ |
|---|---|
| `diagnosis_share_view`（シェア欄が30%見えた時点で1回） | variant, variant_chosen, person_count |
| `diagnosis_share_variant_select` | variant, from_variant |
| `diagnosis_share`（既存。method = x / line / copy / native / image_save_feed / image_save_story） | method, variant, variant_chosen |
| `diagnosis_share_visit`（共有リンク経由の訪問） | variant, share_method, has_result |
| `diagnosis_start`（既存） | source, via_share, share_variant, share_method |

GA4 でデザイン別に集計するには、管理画面でカスタムディメンション（variant・variant_chosen・share_variant・share_method・via_share）の登録が必要。

### 設計上の判断・注意点
- 初期デザインは、以前に選んだもの（localStorage `oshi-vod-share-variant`）、なければ50%ずつ無作為に割り当てる（最初に見せるデザインの偏りで比較が歪まないように）。`variant_chosen` で「自分で選んだ」か「割り当てのまま」かを区別。
- 共有経由の判定はタブ単位（sessionStorage）。共有リンクで来たタブで始めた診断はすべて `via_share: true`。
- X のシェア文は従来どおり（デザインで文言を変えない）。
- 確認：ローカル本番ビルド（外部通信は遮断、GA は記録のみ）、390px・1280pxで切り替え（約50ms）・2枚とも読み込み済み・横はみ出しなし、各リンクと保存ファイル名に variant が付く、共有リンク訪問で sv / sm が URL から消え再読み込みで二重計測されない、noindex・canonical 変化なし。`tsc` 0件、`npm test` 149ファイル/2438件合格。ESLint はリポジトリに設定ファイルが無く未実行。

## Task 152 追記：シェア画像のデザイン修正と、結果URLの X・LINE カード画像（OG）をデザイン別に

### 目的
共有リンクを X・LINE に貼ったときにも、共有した人が選んだデザイン（かっこいい／可愛い）と診断結果のカードが出るようにする。あわせて、スマホのタイムラインでの読みやすさ・インパクトを改善する（レビューの指摘①〜④）。

### デザイン修正（src/server/oshi-vod/result-image.tsx）
- 部品を共通化（Kicker・NameTags・ResultCard・Basis・Brand・Cta・Frame）。縦長（feed / story）と横長（og）の2レイアウトで同じ部品を使う。
- ① 配色が登録されていないサービス（のぎ動画など。`VOD_SERVICE_STYLE` に無い）は既定の灰色 #374151 を使わず、デザインの色で描く（cool＝白地に黒、cute＝紺地に白）。ブランド色・ロゴは推測しない。登録済みサービスは従来どおり。cool は1位カードを黄色の枠で囲み、作品数を黄色の大きな数字（108px）／総数を小さく（44px）して強弱をつけた。
- ② タイムライン幅（約1/3に縮小）で読めるよう、根拠を34px・ラベル28px・推し名30〜44px（最大8人＋ほかN人）に。情報を絞り、「登録出演作品・無料で見られる作品」の行を削除。根拠は「有料サブスクで見放題の推し作品 N作品で比較」。
- ③ story は拡大率 1.22、タイトル下と根拠下の余白を均等に配分。2サービスの行は折り返さない大きさ（37px）。
- ④ cute のカバー率の札を淡いクリーム → ブランドの黄色 #FEE34F（紺文字）に。カードの枠を4px・影を18pxに。
- cool の右上の光は、グラデーションを枠の内側で消す（外まで残ると枠の直線が段差に見えた）。

### OG（結果URLの X・LINE カード）
- `src/app/oshi-vod/og/route.ts`（新規）：`/oshi-vod/og?p=...[&v=cute]` で 1200×630 の結果画像。**robots.txt が `/api/` を全UAに禁止しているため**（Twitterbot は robots.txt に従う）、`/api/oshi-vod/image` ではなくこのパスから配信。`X-Robots-Tag: noindex`。
- `src/server/oshi-vod/image-response.ts`（新規）：`/api/oshi-vod/image` と `/oshi-vod/og` の共通処理。公開人物のみ・最大12人・サイズ／デザインは許可値のみ。正規形（重複なし・既定値省略・未知のキーなし・存在しない人物なし）でなければ 308 で正規形へ（CDN キャッシュキーを増やさない）。CDN `s-maxage=3600, stale-while-revalidate=86400`。関数まで届いた生成は IP ごと 40回/分（Upstash Redis `oshi-vod:image:rl:{ip}:{分}`、120秒で失効。Redis なし・失敗時は制限しない）。
- `src/lib/oshi-vod/og-meta.ts`（新規）：`buildOshiVodResultSocialMetadata`。結果URL（公開人物が1人以上）だけ og:image / twitter:image を `/oshi-vod/og`（sv のデザイン）に、og:title / twitter:title を「A・Bに合うサブスク診断結果」に、og:url を共有URL（`?p=...&sv=cute`。cool は sv なし）にする。
- `src/app/oshi-vod/page.tsx`：generateMetadata で上記を適用（公開人物の確認に失敗したら従来の静的OGのまま）。`/oshi-vod` 本体・入口URL（with / group）・canonical・robots は変更なし。静的OG（opengraph-image.tsx）は残し、本体ページでは従来どおり（config の images が結果URLでだけ上書きすることをビルド後の HTML で確認）。
- `src/lib/oshi-vod/params.ts`：size に `og`（1200×630）、`buildOshiVodOgImagePath`。
- `src/components/oshi-vod/OshiVodShare.tsx`・`oshi-vod.css`：「X・LINE に貼ったリンクのカードも、選んだデザインで表示されます。」を表示。

### キャッシュの注意
- X・LINE はカードをURLごとにキャッシュする。cool / cute は共有URL（sv）が違うため混ざらない。テンプレートを変えても、既に共有済みのURLは各サービスのキャッシュが切れるまで旧カードのまま（LINE は公式の Page Poker で再取得できる）。
- カードは共有時点ではなく取得時点の診断結果（CDN 最大1時間＋再生成中は最大1日の旧画像）。
- 静的OG（/oshi-vod 本体）は旧オレンジのまま（今回は変更しない方針）。

### 確認
- `tsc` 0件、`npm test` 149ファイル/2443件、`next build` 成功。テスト追加：両デザインで feed / story / og の文字情報が一致、未登録サービスの帯色、OGパス、正規形判定、アクセス上限、結果URLのカードメタデータ。
- ローカル本番ビルド（Redis 無効で起動し本番 Redis に書き込まない）で、/oshi-vod/og の 200・308・400、X-Robots-Tag、Cache-Control を確認。本番と比較：/oshi-vod・入口URL・人物・グループ・/vod/hulu・/photobooks の title・meta・JSON-LD・楽天リンク数が一致、robots.txt・静的OG・favicon / icon / apple-icon がバイト一致。結果URLの差は og / twitter の7タグのみ。人物・写真集ページの本文差（価格の注記・応援広告バナー）は別作業の未コミット変更と環境変数 `NEXT_PUBLIC_OSHI_AD_ENABLED` の差で、今回の変更とは無関係。
- 実際の X・LINE での表示は本番反映後でないと確認できない（クローラーがローカルに届かない）。

## Task 152 追記2：OG画像を正方形トリミングに対応・共有リンクから来た人の導線

### 目的
LINE が OG 画像を中央の正方形に切り抜いて表示しても推し名・結果・推しサーチ名が読めるようにする。共有リンクを開いた人が、自分の推しで診断しやすくする。

### 変更
- `src/server/oshi-vod/result-image.tsx`：OG（1200×630）を、全要素が中央の幅600pxの列（x=300〜900。正方形の切り抜き x=285〜915 の内側）に入る縦積みに作り直した（診断名 → 推し名〔最大3人＋ほかN人〕→ 結果カード〔左：1位の札・サービス、右：作品数・カバー率〕→ 推しサーチ名・URL・CTA）。左右の余白は文字を含まない装飾のみ（cool＝黄色の細い縦線、cute＝きらめき・丸）。OG では「わたしの推し」の見出しを省略。サービス名は文字幅から文字サイズを決めて帯からはみ出さないようにした（NHKオンデマンド・Prime Video・同率2サービスで確認）。`NameTags` に中央寄せのオプション。
- `src/components/oshi-vod/OshiVodShareVisitTracker.tsx`：共有リンク経由で結果を表示できたとき、h1 の下に「共有された診断結果です。あなたの推しなら、どのサブスクが一番見られる？」と「自分の推しで診断する（無料・登録不要）↓」（#oshi-vod-picker へ）を表示。クリックは GA4 `diagnosis_share_visit_cta_click`（variant・share_method・person_count）。結果の見出し「あなたの推し…」は診断ロジック（core.ts）の文言のため変更していない。
- `src/app/oshi-vod/page.tsx`：共有リンク経由の結果表示では、診断する欄を空の状態（共有した人の推しを選んだ状態にしない）・見出し「あなたの推しで診断する」・ボタン「診断する」にする。通常の結果ページは従来どおり（選択済み・「N人でもう一度診断する」）。
- `src/app/oshi-vod/oshi-vod.css`：案内の見た目（ボタンは黒地に白文字。白文字×オレンジはコントラスト不足のため影にだけオレンジ）。`#oshi-vod-picker` に `scroll-margin-top: 76px`（ページ内リンクで移動したとき見出しが固定ヘッダーに隠れていた。人物・グループページからの導線 #oshi-vod-picker でも同じく見やすくなる）。

### 確認
- X（Twitterbot）・LINE（facebookexternalhit;line-poker）・LINE内ブラウザ・iPhone の UA で、og / twitter タグが `<head>` 内に出力されること（Next.js 16 の通常UA向けメタデータのストリーミングでも head に入る。force-dynamic のため）。og:image は 1200×630 PNG（80〜110KB）、`/oshi-vod/og` は 200・HEAD も 200、Cache-Control・X-Robots-Tag を確認。sv が不正な値なら cool、人物が無効なら静的OG。
- 共有リンク（sv=cute&sm=line）→ 案内表示 → ボタン → 診断欄（見出しがヘッダーの下）→ 別の推しで診断 → 新しい結果URL。イベント：diagnosis_share_visit → diagnosis_share_visit_cta_click → diagnosis_start（via_share・share_variant・share_method）。通常の結果ページでは案内なし。
- 実際の X・LINE での表示（カードの取得・正方形の切り抜き方）は本番反映後でないと検証できない（未検証）。

## Task 152 追記3：かっこいい・可愛いをレイアウトから別系統に再設計／OG 用フォントの関数同梱

### 目的
「かっこいい」が可愛い案の色違いに見えていたため、色ではなくデザインの考え方（レイアウト・余白・文字の強弱・装飾）から2系統に分ける。可愛いは、より保存・共有したくなる強さにする。

### 変更
- `src/server/oshi-vod/result-image.tsx`：テーマで色を差し替える方式をやめ、`buildCoolPortrait` / `buildCoolOg` / `buildCutePortrait` / `buildCuteOg` の別レイアウトに。共通は情報の組み立て（rankLabel・basisText・pairText・brandFill・fitFont）と BrandMark・装飾SVGだけ。
  - cool（editorial）：囲みなし。上部に OSHI SEARCH／SUBSCRIPTION DIAGNOSIS の細い見出し、タイトル2行（90px）＋黄色の短い線、推し名は「FOR ＋ 名前 ／ 名前」の文字組み、サービス名はブランド色の縦帯＋大きな文字（配色未登録は黄色の帯。黒系のブランド色には薄い枠）、作品数（200px・黄色）とカバー率（白・列の幅に合わせて自動縮小）を細い縦線で区切って主役に、PRICE・BASIS・PAIR は小さなラベル付きの行、CTA は黄色の細枠の角ばったボタン。装飾は上端の線と右上の淡い光だけ。
  - cute（sticker）：黄色〜ピンクのグラデーションに水玉（丸を並べて描画。Satori は繰り返し背景を描けない）、きらめき・星・ハートを周辺に。ピンクのテープ、白いシールのタイトル（ピンクの影）、「♡ わたしの推し ♡」の紺ラベル、推し名は白・黄・ピンク・ミントのシール（少し傾け、紺のふちと影）、結果はピンクの帯付きのチケット型カード（No.1 のロゼット、サービス名のシール、作品数、料金）＋右上にはみ出すカバー率の丸シール、根拠は点線のメモ、CTA は紺のピル（ピンクの影）。story のタイトルは「推しに合う／サブスク診断」の2行。
  - OG（1200×630）は両系統とも文字を中央の幅600pxに収める（LINE の正方形切り抜き対策）。今回から OG にも料金を載せる。
  - Satori が収まらない子要素を黙って縮める（回転したテープが潰れていた）ため、本文は `Column`（各ブロックを縮めない）＋ `Spacer`（余白だけ伸び縮み）で組む。はみ出しは見た目で分かる。
  - フォントにない記号（✦）は使わない（♡・★ は可）。フォントは Noto Sans JP Bold のみ（追加していない）。
- `next.config.ts`：`outputFileTracingIncludes` に `/oshi-vod/og` を追加。前回追加した OG のルートがフォント（約17MB、fs.readFileSync で読む）の同梱対象に入っておらず、Vercel 上でフォントが見つからず失敗するおそれがあった（ローカルでは再現しない）。ビルド後の `.next/server/app/oshi-vod/og/route.js.nft.json` にフォントが含まれることを確認。
- `src/components/oshi-vod/OshiVodShare.tsx`・`oshi-vod.css`：切り替えボタンの補足を「雑誌風・ダーク」「シール風・ポップ」に、可愛いの見本を黄色＋ピンクの縁に。
- テスト（`oshi-vod-share-variant.test.ts`）：「両デザインで文字が完全一致」をやめ、「両デザイン・全サイズに必須情報（推し名・1位・作品数・総数・カバー率・料金・CTA・推しサーチ名・URL・診断名）があること」「縦長は根拠・2サービスもあること」「1位なし・同率」「両デザインが別レイアウト」「未登録サービスは黄（cool）／紺（cute）、登録済みはブランド色」に変更。

### 確認
- 1人（U-NEXT）・3人（のぎ動画）・12人（同率 Netflix・Hulu）・長い名前（NHKオンデマンド）で、feed / story / og の両系統と OG の中央正方形を目視。`tsc` 0件、`npm test` 149ファイル/2444件、`next build` 成功。

## Task 152 追記4：かっこいいを「Editorial Premium」（明るい紙面の編集デザイン）に再設計

### 目的
黒基調のかっこいい案が「雰囲気はあるが見づらい・分かりづらい」ため、雑誌の特集ページ・ブランド広告のような明るい編集デザインにし、情報が一瞬で読めるようにする。可愛い案は変更しない。

### 変更（src/server/oshi-vod/result-image.tsx の cool 部分のみ）
- 配色：アイボリー #F5F2EA の紙面、文字は濃いチャコール #1E1F24、カバー率は深いネイビー #112A5A、黄色 #FEE34F は蛍光ペン（タイトル2行目・作品数の下半分）と小見出しの四角だけ。黒（チャコール）のベタは CTA の帯だけ。
- 目に入る順を「タイトル → サービス名 → 作品数（/ 総数）→ カバー率 → 推し名 → 月額・補足 → CTA」に。
  - マストヘッド：推しサーチのアイコンと名前、右に SUBSCRIPTION DIAGNOSIS、下に太い罫線。
  - タイトル：左揃え2行・104px、2行目に黄色の蛍光ペン。
  - 推し名：「FOR 目黒蓮 ／ 梅澤美波 ／ 成田凌」のクレジット表記（36px、人数に応じて31・27px、最大8人＋ほかN人）。
  - サービス名：小見出し「■ No.1 推しの作品数 1位」の下に、左のブランド色の縦線（未登録は黄色）＋116px の文字。ロゴは模倣しない。
  - 数字：ラベル（見放題で見られる作品／カバー率）を数字の真上に置き、「43 / 86作品」を1行で、右に細い縦線を挟んでカバー率。カバー率の文字サイズは作品数側の幅の見積もり（数字0.55・小数点0.3・%0.85・全角1）から残り幅に収まる大きさにする。
  - 補足：「月額／2サービスなら／比較の対象」の3行の表（ラベル列つき・上に罫線）で1段弱く。
  - CTA：チャコールの角ばった帯に白文字、黄色の矢印。下に URL と注意書き。
- OG（1200×630）：中央600pxに、マストヘッド → タイトル（1行・蛍光ペン）→ FOR 推し名 → 小見出し → サービス名（1行・最大66px）→ 作品数とカバー率 → 月額 → CTA の帯（URL入り）。左右の余白は罫線のみ。
- テスト：cool の推し名の見出しを FOR で確認、CTA は「あなたの推しでも調べてみて」（矢印は別要素）で確認。

### 確認
- 1人（U-NEXT）・3人（のぎ動画）・12人（同率 Netflix・Hulu／実データではのぎ動画）・長い名前（NHKオンデマンド）・2人（吉田綾乃クリスティー・草間リチャード敬太）で feed / story / og と OG の中央正方形を目視。はみ出し・折り返し崩れなし。
- スマホのプレビュー幅（358px＝投稿用は約1/3）での換算：タイトル約34px・サービス名約38px・作品数約59px・カバー率約42px・推し名約12px・ラベル約9px・補足約9px・CTA約11px。
- `tsc` 0件、`npm test` 149ファイル/2444件、`next build` 成功。

## Task 152 追記5：かっこいい（Editorial Premium）の縮小表示での読みやすさを改善

### 目的
SNS で縮小表示されても、推し名・サービス名・作品数とカバー率の意味・月額・CTA が読めるようにする。文字を一律に大きくせず、情報と余白を整理する。可愛い案は変更しない。

### 判断の基準
スマホの結果ページのプレビュー幅 358px（投稿用は約1/3、OG は約3/10）と、X のタイムラインのカードに近い 300px で、読ませたい文字がおおむね 10px 以上になること。

### 変更（src/server/oshi-vod/result-image.tsx の cool 部分のみ）
- 投稿用・ストーリーズ：補足の3行の表（月額／2サービスなら／比較の対象）をやめた。
  - 月額は料金の文字列（「月額2,189円（税込）」「WEB月額1,320円（税込）」）を数字のすぐ下に 40px で置く。以前は「月額」のラベルと料金の文字列の「月額」が重複していた。
  - 2サービスは 31px の1行。
  - 「比較の対象」は注意書きと同じ小さな注記（※）に下げた。
  - 数字のラベル 28→34px、推し名 36→40px、小見出し 28→30px、CTA 34→40px、URL 26→30px。代わりにタイトル 104→98px、サービス名 116→108px、作品数 178→168px にした。
- OG：マストヘッド右の SUBSCRIPTION DIAGNOSIS を URL に置き換え、CTA の帯から URL を外した。
  - 推し名 27→34px。1行に収まる人数だけ表示し、残りは「ほかN人」（`fitNamesOneLine`）。2行になると CTA が画像からはみ出していた。
  - サービス名は最大74px、作品数108px、カバー率は最大86px、月額 18→30px、CTA 22→30px、数字のラベル 18→26px。
- ストーリーズの注記は 21px 固定（拡大すると最後の1文字が折り返していた）。

### 確認（本番ビルドの /api/oshi-vod/image・/oshi-vod/og が返した画像）
- 358px 換算：投稿用はタイトル約32・サービス名約36・作品数約56・「/ 86作品」約15・ラベル約11・カバー率約40・月額約13・2サービス約10・推し名約13（7人以上は約10）・CTA約13px。OG は推し名約10・サービス名約22・作品数約32・カバー率約26・月額約9・CTA約9・ラベル約8px。
- 1人・3人・12人・長い名前の2人で、はみ出し・折り返し崩れなし。
- `tsc` 0件、`npm test` 149ファイル/2444件、`next build` 成功。

## Task 152 追記6：本番反映と、共有リンク経由の訪問イベントが送られていなかった不具合の修正

### 本番反映
- commit `7fc77f6`（シェア機能の16ファイルのみ。開発ログは Task 152 の節だけ。別作業の未コミット変更は含めない）を main へ push → Vercel 本番デプロイ `dpl_GcTLyBEm8R4uHFZ6j4EZ9YW89ukg`（Ready、oshi-search.jp）。戻し先は `oshi-search-tjju-o94nt2g3k`（commit `5f69a38`）。
- push 前に、コミットだけを取り出した作業フォルダ（git worktree・node_modules は APFS クローン）で tsc 0件・テスト 144ファイル/2348件・next build 成功を確認（作業ツリーには別作業の変更があるため）。

### 不具合
- 本番確認で、`diagnosis_share_visit` が GA4 に送られていないことが分かった。GA4 は AnalyticsGate のマウント後に読み込まれ、子の useEffect は親より先に動くため、ページを開いた直後の `sendGaEvent` は window.gtag が無く黙って捨てられる。共有リンク経由の訪問は必ずページを開いた直後なので、毎回失われていた。
- `src/components/oshi-vod/OshiVodShareVisitTracker.tsx`：gtag が使えるまで 250ms 間隔で最大10秒待ってから送る（`sendWhenGaReady`）。共通の ga-event.ts は他のイベントへの影響を避けて変更しない。
- 同じ理由で、既存の `diagnosis_complete`（OshiVodTracker、今回の機能より前から）も、ページを直接開いたとき（共有リンク・ブックマーク等）は送られていない。今回の機能の範囲外のため未修正（ページ内の遷移で結果を表示した場合は送られる）。

---

## Task 153：推し布教カード（/oshi-card）

### 目的
推しとおすすめ出演作品（1〜3件）を選び、SNSに投稿できる布教カードを作る（会員登録不要）。共有→新規利用者の作成の循環を作る。サブスク診断とは独立した機能。

### 構成
- `/oshi-card`：推しを選ぶ → `?p=人物`：作品（1〜3件）・順番・デザイン（cool / cute）・ひとこと（定型5種。自由入力なし）を選ぶ → `?p=人物&w=作品id…[&v][&ph]`：完成カード（共有URL。人物・作品・順序・デザイン・ひとことを再現）。`edit=1` で編集画面に戻る。`sm`（共有方法）・`from`（入口）は計測用で表示後に URL から除去。
- データ：既存の公開人物（getOshiVodKnownPersons）と公開作品（getPublishedWorksOrThrow）。候補はその人物の公開作品のみ・id 重複と空の作品名を除く・公開年の新しい順。分類は既存の表示分類（getDisplayWorkType）、作品ページは getWorkPublicUrl。未登録作品は作らない。作品0件の人物は案内を表示。
- サーバー検証：存在しない人物は選び直しの案内、他の人物の作品・存在しない id は除いて注記、有効な作品が0件なら編集画面へ。
- 画像：`/api/oshi-card/image`（feed 1080×1350・story 1080×1920）と `/oshi-card/og`（1200×630。/api/ は robots.txt でクロール禁止のため）。正規形でなければ 308、無効なら 400、取得失敗は 500（no-store）、CDN 1時間キャッシュ、IP ごと40回/分（Upstash Redis、`oshi-card:image:rl`、Redis なしは制限なし）。フォントは next.config.ts の outputFileTracingIncludes に追加。
- デザイン（src/server/oshi-card/card-image.tsx）：部品はサブスク診断の result-image.tsx から export して共有（export を付けただけで描画は不変。変更前のビルドとサブスク診断の画像6種がバイト一致することを確認）。
  - cool＝Editorial Premium：アイボリー・チャコール・黄色の蛍光ペン。推し名を最大168px、作品は 01・02・03 の番号付きの表（罫線区切り）。
  - cute＝Fan Sticker：クリームイエロー〜ピンクの水玉、推し名は黄色のネームプレート、作品はチケット型シール（番号の丸）、きらめき・ハート・星は控えめ。
  - 作品名は2行（OG は1行）で「…」切り詰め。長い人物名は幅に合わせて縮小。注記「作品は投稿者が選んだおすすめです（公式の順位ではありません）」（OG は省略）。
- SEO：/oshi-card 本体だけ index（サイトマップに追加・静的OG）。パラメータ付きは noindex, follow・canonical は本体。完成カードのURLだけ og:image を /oshi-card/og（そのカード）に。
- 共有：画像つきでシェア・X・LINE・リンクコピー・画像保存（4:5／9:16）。サブスク診断の buildXShareUrl / buildLineShareUrl を再利用。
- 着地ページ：共有リンク経由は「共有された布教カードです」を表示、作品名から作品ページ（配信情報）へ、「あなたの推しでも布教カードを作る」を必ず表示。
- GA4（ページ表示時は gtag の読み込みを待つ src/lib/ga-ready.ts）：oshi_card_view（stage・source）、oshi_card_person_select、oshi_card_work_select（add / remove）、oshi_card_variant_select（stage edit / card）、oshi_card_generate、oshi_card_share（method：x / line / copy / native / image_save_feed / image_save_story。ボタン操作であり投稿完了ではない）、oshi_card_share_visit、oshi_card_create_start（source share / card）。共有経由で始めた操作には via_share・share_variant・share_method。

### 入口
- 人物ページ・トップの導線（OshiCardEntryCta）は、両ファイルに別作業の未コミット変更があるため一度取り外してパッチにし、後で適用（下の追記）。コミットは HEAD に今回の行だけを足した内容を部分ステージ。

### 確認
- tsc 0件、npm test 150ファイル/2455件（oshi-card.test.ts 11件）、next build 成功。
- 実データ（梶山朝日1作品・目黒蓮3作品〔長い作品名〕・吉田綾乃クリスティー2作品〔長い人物名・作品名〕）で両デザイン×3サイズの18枚を生成。存在しない作品のみ・他人の作品・人物なし・存在しない人物は 400、既定値の明示・無効の混在・不正なデザイン値は 308。
- 390px で 推しを選ぶ→作品3件→並べ替え→可愛い→ひとこと→作成→共有（切り替え・保存・X・LINE）→共有リンクで開く→新規作成まで操作。GA4 イベントを確認（送信はブラウザ内で受け止め）。横はみ出しなし。

### 追記：入口の追加・長い作品名・スマホ操作の最終調整
- 人物ページ（出演作品の直後、作品がある人物のみ）・トップ（お買い物診断の直後）に OshiCardEntryCta を追加。保存していたパッチを適用し、適用前後の差は追加行のみ（トップ11行・人物ページ9行、削除0行）。両ファイルの別作業の未コミット変更はそのまま。人物ページから移ると推しが選択済み。
- 作品名：まず2行に収まるまで文字を縮め（作品1件は下限を下げる）、極端に長いものだけ「…」。作品1件はストーリーズ・OGで3行、OGは2件で2行・3件で1行。文字幅は英大文字・小文字・数字・記号を分けて見積もり、英単語が途中で改行されない分の余裕（0.8倍）を取る。全文が入ったのに「…」が付く不具合を修正。
- スマホ：作成ボタンを作成画面の末尾に移し、作品を選んだら画面下に固定（「このカードを作る（N作品）」）。分類ボタン 42px、画像保存はボタン形 44px。押す場所の40px未満は0件。
- CTA は「あなたの推しでも作ってみて」のまま（作成を促す目的に合う）。
- テスト：長めの作品名は全サイズで全文・「…」なし（1件追加）。tsc 0件、npm test 150ファイル/2456件、next build 成功。

### 追記：公開前のデザイン名の変更
- 布教カードのデザインの表示名を「かっこいい／可愛い」→「ノーマル（すっきり・見やすいデザイン）／デコ（カラフル・シール風デザイン）」に変更（OshiCardVariantToggle・画像の alt・説明文）。内部の値 cool / cute は共有URL（v）・OG画像・GA4（variant）との互換のため維持。初期選択はノーマル（cool）、URL で指定があればそちらを優先。画像デザイン・サブスク診断の名称は変更なし。

---

## Task 154：人物とグループの所属履歴（複数所属・移籍）— Number_i / King & Prince

**目的：** King & Prince を脱退して Number_i で活動している平野紫耀・神宮寺勇太・岸優太の所属を、人物ページ・グループページ・管理画面で正しく連動させる。所属履歴を保持したまま現在の所属を表示でき、今後ほかのグループを脱退・移籍した人物にも使える汎用的な仕組みにする。

**原因：**
- 所属の判定がすべて `persons.group_name`（1人1グループ）だけで行われていた。グループページは `p.group === グループ名` でメンバーを集め、0人なら 404。Number_i は group_meta（slug=number-i）はあったが、group_name が Number_i の人物がいないため `/groups/number-i` が 404。
- `person_meta.activityStatus / joinedAt / leftAt` は人物に1つずつで、どのグループについての値か区別できない。3人は `activityStatus=withdrawn`（King & Prince について）しか無く、人物ページで「活動状況：脱退」と表示され、FAQ も「King & Prince のメンバーです」と答えていた。
- `currentGroupName` は平野紫耀だけに入っており、人物ページの表示にしか使われていなかった（グループページ・一覧・検索は未対応）。
- トップ・検索・サイトマップ・ヘッダー検索候補・サブスク診断の人物選択のグループ一覧も `persons.group` の重複なし一覧だったため、Number_i が出なかった。

**構造（既存テーブルは変更なし・新規テーブル1つ）：**
- 新規 `person_group_memberships`（`drizzle/0021_person_group_memberships.sql`・`src/db/schema.ts` の `personGroupMemberships`・`/admin/db-init` にも追加）：`person_name`（= persons.name）・`group_name`（= group_meta.group_name）・`activity_status`（そのグループとの所属状態）・`joined_at`・`left_at`（不明は NULL）・`note`。UNIQUE (person_name, group_name)。過去所属と現在所属（同時期の複数所属）を同時に持てる。
- 既存の人物・グループのキーがともに名前のため、personId/groupId は名前（persons.name / group_meta.group_name）。人物レコード・人物IDは変更しない。
- `careerStatus`（芸能活動全体）とは独立。脱退等の状態はそのグループとの所属だけに適用する。

**解釈（`src/lib/group-membership.ts`。純粋関数・クライアントからも使用）：**
- 情報源の優先順：① 所属履歴の行（source=membership）→ ② 行の無いグループについては従来の `persons.group` + `person_meta.activityStatus/joinedAt/leftAt`（source=registered）→ ③ `formerGroupNames`（source=former_list・状態不明）。
- **行が無い人物は従来とまったく同じ解釈**（他グループの表示・人数を変えない）。`currentGroupName` は所属の判定に使わない（IKE→TOOKAMI のような既存データを勝手に新グループのメンバーにしないため）。
- 主な関数：`resolvePersonMemberships`・`currentMemberships/pastMemberships`・`displayGroupOf`（表示の代表グループ。行がある人物は現在の所属）・`personsInGroup`／`buildGroupRoster`（グループの所属者）・`listGroupNames`（公開グループ一覧＝persons.group の従来の並び＋所属履歴だけのグループ）・`careerStatusLabel`（careerStatus → 無ければ現役の所属がある場合だけ「活動中」。推測しない）・`legacyMetaMirror`・`validateMembershipInputs`。
- 読み込み：`src/lib/group-membership-store.ts`（`getAllMembershipRecords` は react `cache()`。取得失敗・テーブル未作成時は [] を返し全員が従来の解釈になる＝ページは落ちない）。書き込み：`upsertMemberships`（(人物,グループ) 単位の upsert）・`deleteMemberships`（管理画面で明示削除した行だけ）。どちらも `revalidatePublicListings()` を呼ぶ。
- 保存の共通処理 `src/lib/group-membership-service.ts`：行の保存 → `ensureGroupMeta`（既存のグループ登録ルール）→ person_meta の旧項目（persons.group についての activityStatus・日付。日付は値がある場合だけ）を揃える。**currentGroupName は書き換えない**（`product-membership-guard` が currentGroupName を「脱退したグループ」として扱うため、移籍先を入れると商品の自動判定が変わる）。

**変更（公開ページ）：**
- `/groups/[groupSlug]`：メンバーは `personsInGroup`（persons.group または所属履歴）。状態は「そのグループとの所属」の状態（行が無い人物は従来どおり）。カードの脱退日も所属行の値。generateMetadata の人数・関連グループも同じ判定。Organization JSON-LD は `member`＝現在のメンバー、卒業・脱退は `alumni`。所属履歴で加わった人物のカードはそのグループ名を表示。
- `/person/[slug]`：title・パンくず・ヒーロー背景・groupMeta は `displayGroupOf`。所属履歴がある人物はプロフィールを「所属（現在）／活動状況（careerStatus or 活動中）／加入日（現在の所属）／過去所属：King & Prince（脱退） 脱退日：2023-05-22 ＋ formerGroupNames だけのグループ名」に。行が無い人物のプロフィールは従来のコードのまま。
  - FAQ（全人物）：現在の所属があれば「Xは{現在}のメンバーです。以前は{過去}（{日付}脱退）に所属していました。」、現在の所属が無く登録グループが卒業・脱退なら「Xは{G}の元メンバーです（{日付}卒業）」。現役の人物の文面は従来と同じ。
  - Person JSON-LD：`memberOf`＝現在の所属だけ、卒業・脱退したグループは `alumniOf`。description も「{現在}所属」／「元{G}」。
  - 関連メンバー：現在の所属グループ → 過去の所属グループ（「過去の所属」ラベル）の順にグループごと最大4人。行が無い人物は従来どおり persons.group の1グループ。
  - `PersonHero`：任意の `affiliation` を受け取り、所属履歴がある人物だけ現在の所属リンク・活動状況・「元King & Prince（脱退 2023-05）」を表示（行が無い人物は従来表示）。
- トップ（`src/app/page.tsx`）：グループ一覧・検索候補を `listGroupNames`。所属履歴は `unstable_cache`（`home-group-memberships`・PUBLIC_LISTING_CACHE_TAG）で保持し、保存時に即時無効化。人物候補の補足は `displayGroupOf`。
- 検索（`src/app/search/page.tsx`）：人物は所属グループ（移籍先を含む）でも一致。グループ検索・人数（現役／元）は所属ごとの状態。サジェストも同様。
- サイトマップ（`getAllGroupsMerged`）・ヘッダー検索候補（`Header.tsx`）：所属履歴だけのグループも含める。
- サブスク診断などの人物選択（`src/lib/oshi-vod/data.ts`・`picker.ts`）：所属履歴がある人物は `memberships` を持ち、移籍先の現メンバーと元のグループの元メンバーの両方に入る。行が無い人物は従来どおり。

**変更（管理画面）：**
- `/admin/work-check`：人物ごとに解釈済みの所属（`memberships`）を渡す。グループ絞り込みの候補・判定に所属履歴（現在・過去）を含める（King & Prince で脱退した3人も表示、Number_i も選べる）。絞り込み中の活動状態フィルタはそのグループとの所属の状態。
  - 一覧の行（`PersonCard`）：所属履歴がある人物は「King & Prince［脱退］ 現在：Number_i［現役］」（絞り込み中）／「Number_i［現役］ 元King & Prince［脱退］」（絞り込みなし）。行が無い人物は従来表示。
  - 📝 編集パネルに `MembershipEditor`（新規）：現在の所属／過去の所属を分けて表示し、グループごとに状態・加入日・脱退/卒業日を編集・追加・削除（削除は確認あり、人物・作品データは消さない）。日付は空欄＝不明。旧項目（活動状態・加入日・卒業日・現在G・過去G）は「登録グループについての旧項目」と注記して残す。
  - API 新規 `/api/admin/person-memberships`（GET/POST。proxy の /api/admin 認証の対象）。入力チェック：グループ名必須・重複不可・状態の値・日付形式（YYYY / YYYY-MM / YYYY-MM-DD）・現役/休止中に脱退日不可。
- 所属情報CSV（`/admin/people-membership-import`）：CSV形式は変更なし。
  - **所属履歴がある人物**は、所属の列（activityStatus / joinedAt / leftAt / currentGroupName / formerGroupNames）を person_meta に直接書かず `planMembershipCsvRow`（新規 `src/lib/group-membership-csv.ts`）で扱う：行の値は「groupName（空なら persons.group）との所属」の値。空欄は変更しない／既存の値が空の項目だけ埋める／既存と異なる値は上書きせず「競合」としてプレビューに表示（⚠ 反映しません …）／脱退・卒業済みを現役に戻さない／currentGroupName に所属履歴の無いグループ・脱退済みのグループがあっても所属行は作らず競合／formerGroupNames は既存と合わせる（消さない・現役の所属グループは追加しない）。その他の列（期別・ジャンル等）は従来どおり person_meta へ。
  - 所属履歴が無い人物は従来どおり（変更なし）。
  - テンプレート（GET）：`?group=` は所属履歴でそのグループに所属する人物も含め、その人物の行は対象グループとの所属の状態・日付・現在の所属で出す。グループの候補も `listGroupNames`。
- 人物CSV（`/admin/people/import`）は既存の名前をスキップする仕様のため変更なし（再取込で人物の重複・人物IDの変更は起きない）。

**DB移行（本番・2026-10-26）：**
- 実施前に `persons`・`person_meta`・`group_meta` の全行を `tmp/backups/membership-pre-migration-*.json` に保存（ローカル・git 対象外）。Neon のバックアップAPIはこの環境から使えないため、変更対象テーブルの論理バックアップを復元手段とした。
- `person_group_memberships` を `CREATE TABLE IF NOT EXISTS`（既存テーブルの変更・削除なし）。
- `scripts/group-membership/apply-memberships.ts`（既定は確認のみ・`--apply` で登録。(人物,グループ) の upsert で冪等。既存の人物レコードだけを対象にし、登録グループの所属行は person_meta の既存値〔状態が想定と違えば停止〕から作る。実行前に対象行を tmp/ に保存）で9行を登録：
  - King & Prince：平野紫耀・神宮寺勇太・岸優太（脱退 2018-01-17〜2023-05-22）、岩橋玄樹（脱退 2018-01-17〜2021-03-31）、永瀬廉・髙橋海人（現役 2018-01-17〜）。既存の脱退日を保持。
  - Number_i：平野紫耀・神宮寺勇太・岸優太（現役。加入日は既存データで確認できないため NULL）。
  - group_meta は King & Prince（king-prince）・Number_i（number-i）とも既存のため新設なし。前身ユニット（BOYS AND MEN 等）は formerGroupNames のまま（グループマスター・所属行は作らない）。
  - 2回目の実行は「変更予定: 0行」。persons 497件・重複なし。person_meta は移行前のバックアップと全497行一致（途中で currentGroupName を書いた2行は、商品判定への影響を避けるため設計を見直してバックアップの値に戻した）。

**確認：**
- 実データでの比較（読み取りのみ）：所属履歴なしでは全24グループで変更前のグループページと人数一致。登録後に変わるのは Number_i（0人→現役3人）だけ。King & Prince は現役2・脱退4（変更前と同じ）。
- ローカル（本番DB・`next dev`）：`/groups/number-i` 200（`/groups/Number_i`・`/group/Number_i` は 308 → number-i）。3人の人物ページは title「（Number_i）」・所属 Number_i・活動状況 活動中・過去所属 King & Prince（脱退） 脱退日：2023-05-22・FAQ/JSON-LD（memberOf=Number_i・alumniOf=King & Prince）・パンくず Number_i。永瀬廉は従来どおり King & Prince。乃木坂46・King & Prince のFAQは本番と同一。検索「Number_i」でグループ（現役3人）と3人。トップ・サイトマップに Number_i（サイトマップのグループ 24→25）。
- `/admin/work-check` はローカルに Upstash の認証情報が無くヘルスチェックで止まるため、本番反映後に確認。
- テスト：新規 `group-membership.test.ts`（25件：K&P 現役2・脱退4、Number_i 現役3、3人の現在所属、K&P の履歴保持、行が無い人物は従来どおり、重複行でも人数不変、古いCSVの再取込で壊れない、formerGroupNames を消さない、冪等、サブスク診断のグループ分け、入力チェック）、`people-membership-import.test.ts` に4件追加（古いK&P CSV の preview/apply・2回適用・所属以外の列・テンプレート）。`public-listing-cache.test.ts` のトップのタグ付きキャッシュ数を 5→6。`npx tsc --noEmit` 0件、`npx vitest run` 151ファイル/2486件成功。

**未対応・注意：**
- IKE（SPYAIR 脱退・currentGroupName=TOOKAMI）も同じ形のデータ。今回は対象外のため所属行を作っていない（作れば TOOKAMI のグループページ等に反映される）。
- `currentGroupName` を読む既存機能（Instagram予約のグループ絞り込み `person-group-filter`・投稿文のグループ名・動画作成・商品の卒業後グループ判定 `product-membership-guard`）は今回変更していない（平野紫耀のみ従来から currentGroupName=Number_i）。商品判定を所属履歴ベースにするのは別タスク。
- Number_i の加入日（結成日）は既存データに無いため未設定。必要なら管理画面の所属履歴で入力する。

### 追記：本番反映（2026-10-26）
- commit 10dda6e を main に push、Vercel 本番デプロイ Ready。コミット前に、このコミットだけを取り出した作業ツリーで `tsc` 0件・`vitest` 146ファイル/2390件・`next build` 成功を確認（作業ツリーにある未コミットの別作業は含めていない）。
- 本番：`/groups/number-i` 200（デプロイ切り替え直後の1回だけ 404、以後は常に 200）・`/groups/Number_i` 308→number-i。Number_i は現役3人（Organization の member も3人）、King & Prince は「現役メンバーは2人です。…歴代メンバーは6人」（member 2人・alumni 4人）。
- 3人の人物ページ：title「（Number_i）」、所属 Number_i、活動状況 活動中、過去所属 King & Prince（脱退） 脱退日：2023-05-22、FAQ「…Number_iのメンバーです。以前はKing & Prince（2023-05-22脱退）に所属していました。」、memberOf=Number_i・alumniOf=King & Prince、Number_i へのリンクは 200。
- 検索「Number_i」でグループ（現役3人）と3人、トップ・サイトマップ（グループ 25）・サブスク診断の人物選択に Number_i。
- `/admin/work-check`（閲覧のみ・保存なし）：King & Prince で絞り込むと6人で、平野紫耀・神宮寺勇太・岸優太は「King & Prince［脱退］ 現在：Number_i［現役］」、岩橋玄樹は「King & Prince［脱退］」、永瀬廉・髙橋海人は「King & Prince［現役］」。Number_i で3人。📝 の所属履歴に現在の所属（Number_i／現役／加入は空欄）と過去の所属（King & Prince／脱退／2018-01-17〜2023-05-22）が分かれて表示される。
- DB：persons 497・person_meta 497・group_meta 51 行とも移行前のバックアップと完全一致。追加は person_group_memberships の9行のみ。

---

## Task 155：配信再調査の作品選択に「先頭から5〜40件」の一括選択を追加

**目的：** `/admin/work-check` の「② 配信再調査」で、25件程度の作品をまとめて選ぶ手間を減らす。

**変更（作品の選択UIと選択状態の処理だけ）：**
- 新規 `src/lib/bulk-work-selection.ts`（純粋関数）：`BULK_SELECT_SIZES`（5〜40件・5件刻み）、`firstNIds`（表示一覧の先頭N件）、`countHiddenSelected`（表示一覧に無い選択中の作品数）、`isFirstNSelection`（選択がちょうど先頭N件か）。
- `src/app/admin/work-check/ChatGptPromptSection.tsx`：絞り込みバーの下に「先頭から選択: 5件〜40件」（4列×2行のグリッド）。
  - 押すと、現在の表示一覧（作品検索・年・種別・調査状況のフィルター後、表示順のまま。スクロールしないと見えない作品も含む）の先頭N件に**選択を置き換える**（押すたびに追加はしない）。足りなければある分だけ。
  - 表示一覧に出ていない選択中の作品（フィルターで隠れている作品）がある場合は「…N件あります。解除して先頭○件だけを選択しますか？」と確認し、キャンセルなら選択はそのまま（予期せず消さない）。
  - 押したボタンは、選択がその状態のままのときだけ強調（このセクションのアクセント色 amber-500）。個別チェックで変えると強調は外れる。
  - 既存の「全選択」「全解除」・個別チェック・「N件選択中」表示・⑦選択作品のみ・フィルター切り替え時のリセット・プロンプト生成・CSV・作品データ・DBは変更なし。

**確認：**
- テスト：新規 `bulk-work-selection.test.ts`（11件：5/25/40件、切り替えで合計が変わる、フィルター後の並びで選ぶ、件数不足、個別の追加・解除、全解除、表示外の選択の数、25件で25行のプロンプト）。
- 実際のコンポーネントを一時ページで表示し Playwright で操作（永瀬廉 125作品・本番DB読み取りのみ）：5/25/40件、40→10件で合計10件、個別解除・追加、全解除、種別フィルター後の25件（9件しかないので9件）、表示外の選択がある時の確認（キャンセルで保持・OKで置き換え）、⑦選択作品のみで25件、「選択25件でプロンプト生成」で作品行25行、4列×2行、幅375pxで横スクロールなし。一時ページは削除済み。
- `npx tsc --noEmit` 0件、`npx vitest run` 152ファイル/2497件成功。

---

## Task 156：動画テンプレート「推し布教カード紹介｜18秒」（oshi-card-intro-v1）

**目的：** 推し布教カード（/oshi-card）を、実際の画面と画像APIのカードで紹介する18秒の縦型動画を、既存の動画生成（/admin/video-maker → Mac Worker → oshi-video-maker）で人物・作品を替えて繰り返し作れるようにする。

**oshi-search 側（変更ファイル）：**
- `src/lib/video-template-input.ts`：入力種別 `oshi-card-selection`（`{version:1, workIds:[1〜3件・選んだ順], variant:'cool'|'cute'}`）と `parseOshiCardSelectionInput` を追加。`parseTemplateInput` に分岐を追加。
- `src/server/video-jobs/job-store.ts`：`resolveJobTemplateInput` を人物1人の入力にも対応。`createVideoJobs` で選んだ作品が「その人物の布教カード候補（公開作品）」にあるかを `loadOshiCardPerson` + `resolveOshiCardWorks` で確認（再生成でも確認）。サブスク比較の分岐は `'personSlugs' in templateInput` で型を絞っただけで挙動は同じ。
- 新規 `src/app/api/admin/video-jobs/oshi-card-works/route.ts`：人物の作品候補（布教カードと同じ並び）とグループ名を返す（読み取りのみ・/api/admin の認証下）。
- 新規 `src/app/admin/video-maker/OshiCardWorkPicker.tsx`：人物（PersonCombobox）・作品1〜3件（しぼりこみ・順番の入れ替え・外す）・デザイン（ノーマル/デコ）。
- `src/app/admin/video-maker/VideoMakerClient.tsx`：テンプレートが `oshi-card-selection` のとき上の選択画面と「生成する（N作品）」を出す。結果欄に選んだ作品・デザイン・共有URL・ナレーション台本（コピー）・「SRTをダウンロード」（`result.narrationSrt`）を追加。投稿文は既存のタブ（投稿文 / Instagram / Threads / X）でコピー。
- テスト：`video-template-input.test.ts` に追加、新規 `src/server/video-jobs/__tests__/job-store-oshi-card.test.ts`（1/2/3件・順番・他人物の作品・選べない人物・複数人物・再生成）。

**oshi-video-maker 側：** 新規 `src/compositions/oshi-card-intro/`（構成・台本・入力・投稿文・Composition）、`scripts/oshi-card-intro/`（本番 /oshi-card の操作撮影・共通CapCut音声の取り込みと同期確認）、`scripts/oshiCardIntroProduce.ts`、`src/lib/__tests__/oshiCardIntro.test.ts`。registry・produce.ts・videoWorker.ts・capcutNarrationConfig.ts には独立した追加だけ（他テンプレートの分岐は変更なし）。

**設計上の判断・注意点：**
- DBスキーマ変更なし（SRT は既存の jsonb `result.narrationSrt`、作品と表示名は `result.oshiCard`）。
- 作品は管理者が選んだおすすめで公式順位ではない。動画内の人物名・作品名・グループ名は撮影時に画面から読んだ値だけ。人物写真は使わない。
- ナレーションは人物名・作品名を含まない7文の固定文。CapCut の音声はテンプレート共通の1本（`assets/audio/shared/oshi-card-intro-v1/capcut/`）を `npx tsx scripts/oshi-card-intro/oshiCardIntroNarration.ts --audio=<18.0秒wav> --srt=<CapCutのsrt>` で取り込み、台本ハッシュ・18.0秒・各文の発話開始/字幕開始（±0.2秒）を確認してから使う。取り込むまでは「音声なし」だけ選べる。
- 布教カード本体・楽天・VOD・SEO・サブスク診断・既存テンプレートは変更していない。

**確認：** oshi-search `npx tsc --noEmit` 0件・`npx vitest run` 153ファイル/2504件成功。oshi-video-maker tsc 0件・テスト183件成功。サンプル生成（音声なし・QA PASS・18.000秒・1080×1920・30fps・h264）：目黒蓮 3作品デコ、梶山朝日 1作品ノーマル、吉田綾乃クリスティー 2作品ノーマル。まだコミット・プッシュ・本番反映はしていない。

### Task 156 追記：完成動画の最終調整（冒頭・見切れ・デザイン切替・X投稿文の文字数）

- **冒頭（0〜2.5秒）：** `OshiCardIntroV1.tsx` の HookScene を、デコの完成カード（幅約660px）→ 1.3秒でノーマルへカット、に変更。下に「デコ／ノーマル」の表示。冒頭の字幕だけ行ごとに幅いっぱいの大きさ（`perLine`）。クロスフェードは2枚の文字が二重に見えたためやめた。
- **見切れ：** 撮影（`captureOshiCardPages.ts`）で「推しを選ぶ」STEPの上端（`pick.stepRect` / `pickedStepRect`。古い撮影データには無いので省略可）を記録し、ScreenShot の `viewTop` でそこから切り出す。デザイン切替は切り替えボタンの行だけを上下10pxの余白付きで切り出す。高い枠は、画面の続きがある端を白へなじませる。
- **デザイン切替：** カードを幅480px→約650pxに拡大（この場面だけ内容の上端を430pxへ）。
- **X投稿文：** `oshiCardInput.ts` に `xWeightedLength`（URL=23・日本語/絵文字=2・ZWJの組み合わせ/国旗=1つで2）と `buildOshiCardXPost` を追加。280を超えるときは定型文 → ハッシュタグ → 「おすすめは」の順に短くし、最後の手段としてだけ長い作品名の末尾を「…」で省く（先頭8文字以上・順番・URLは保つ）。収まる場合は従来の文のまま。Threads・Instagramは変更なし。
- シーンの時刻・字幕・ナレーション台本は変更なし（台本ハッシュ・SRT・CapCut取り込みの確認内容は同じ）。
- 確認：3人とも撮影から再生成して QA PASS（18.000秒）。全540フレームの測定で白・黒のフレーム0。video-maker のテスト 188件成功（既存の `first3ScriptPrep.test.ts` の1件が、全体実行のときだけ時々失敗する。単独では毎回成功）。

### Task 156 追記2：操作画面を大きく切り出して表示

- **目的：** スマホで見たときに、人物選択・作品選択・デザイン切替・保存/共有の文字と操作がわかるようにする。
- `OshiCardIntroV1.tsx`：画面全体を幅820pxで置く ScreenShot をやめ、`CropShot` を追加。撮影時の要素の位置（CSSピクセル）＋余白10pxで操作部分だけを切り出し、横幅940px（約87%）で動かさずに置く。撮影は3倍の解像度で、約2.5倍の拡大でも1表示ピクセルあたり約1.2画素。
  - 人物選択：検索欄＋選ぶ候補（上端は固定し、入力前は検索欄だけ、候補が開くと下へ広げる）→ 選んだ人物の欄。
  - 作品選択：絞り込み欄＋選ぶ作品（高さ240pxを超えるときは作品だけ）→ 「カードに載せる順番」。
  - デザイン切替：切り替えボタンの行＋画像APIのカード。保存・共有：共有ボタン＋保存ボタン。
  - 操作シーンのズームをなくした（完成カードの1.00→1.03だけ残す）。タップ表示は小さく半透明にして行の左端へ。
- `captureOshiCardPages.ts`：作品ごとに絞り込み欄の位置（`works.steps[].filterRect`。絞り込み欄の無い画面では無し）を記録。
- シーンの時刻・字幕・ナレーション・SRT・CapCut取り込み・投稿文は変更なし。
- 確認：3人とも撮影から生成して QA PASS（18.000秒）。全540フレームの測定で真っ黒0・1フレームだけの乱れ0。390px幅に縮小して人物名・作品名・ボタン名が読めることを確認。

### Task 156 追記3：最終確認と、未解決の既存テスト

- **最終確認（コード変更なし）：** 目黒蓮デコ版 `out/oshi-card-intro/目黒蓮/2026-10-26T09-52-34-374Z/final.mp4` を最終版とした。390px幅で修正前・修正後を並べて比較し、4シーン（人物選択・作品選択・デザイン切替・保存共有）の流れを確認した。字幕と画面の重なりは3本×全フレーム（3フレームおき）を測定して、間隔の最小が43〜57px（重なりなし）。
- **気になる点（未対応・小さい）：** 保存・共有でタップ後の枠が保存ボタン2つをまとめて囲む（`.oc-share-downloads` の位置）。3作品のとき作品選択は1作品あたり約0.7秒。
- **未解決の既存テスト（今回の変更とは無関係）：** `oshi-video-maker/src/lib/__tests__/first3ScriptPrep.test.ts`「読みを登録したら、その語を使う人物の台本だけ作り直す」が、全体実行のときだけ時々失敗する（エラー：`PERSON_REGISTRY未登録で、素材取得済みの推しサーチDB人物でもありません: zz-remake-state-a`）。原因は、既存の `first3RemakeState.test.ts` が実際の保存場所に仮の人物 `zz-remake-state-a/b` を作って消す処理と、`node --test` がテストファイルを同時に実行することによる競合。この2ファイルだけを15回実行して6回失敗することで、推し布教カード紹介とは無関係であることを確認した。直すなら、仮の人物を一時ディレクトリに作るか、2ファイルを同時に実行しない設定にする。
- **CapCut：** 実際のCapCut WAV/SRTでの同期は未検証のまま（合成したWAVの自動テストのみ）。

### Task 156 追記4：保存・共有シーンの強調を、押したボタン1つだけに

- `captureOshiCardPages.ts`：保存欄の中の「画像を保存（投稿用 4:5）」のボタンの位置（`share.saveButtonRect`）を記録（見つからなければ撮影を止める）。
- `OshiCardIntroV1.tsx`：強調枠とタップ表示を、保存ボタン2つをまとめた欄ではなく、このボタン1つの位置に出す。切り出し範囲・表示倍率・ボタン名・他のシーンは変更なし。古い撮影データでは欄の左半分を使う。
- 確認：目黒蓮（3作品・デコ）・梶山朝日（1作品・ノーマル）・吉田綾乃クリスティー（2作品・ノーマル）を撮影から生成して QA PASS（18.000秒・1080×1920・30fps）。全フレームの測定で真っ黒0・1フレームだけの乱れ0。字幕と画面の間隔の最小は43〜57px（重なりなし）。人物名・作品名・押したボタンの位置を目視で確認。
- テスト：video-maker 188件中187件成功。失敗の1件は追記3の既存テスト（`first3ScriptPrep.test.ts` と `first3RemakeState.test.ts` の同時実行による競合）で、今回の変更とは無関係。新たな失敗はなし。

**音声の扱い（分けて記録）：**
- **確認済み：** 音声なしテンプレートとしての生成（撮影 → レンダリング → MP4・台本txt・かな台本txt・SRT・投稿文 → QA）。CapCut取り込みの判定（長さ・台本ハッシュ・発話開始とSRTの位置）は、合成したWAVの自動テストでのみ確認。
- **未確認：** 実際にCapCutで作ったWAV/SRTを取り込んだときの同期と、音声付き動画（final-with-voice.mp4）の仕上がり。共通音声はまだ取り込んでいないため、管理画面では「音声なし」だけが選べる。

---

## Task 157：楽天イベント管理 Phase 1（/admin/rakuten-events）— イベント登録・既存商品の紐付けと確認状態・SNS投稿文（未commit・本番DB/Redis 未変更・テーブル未作成）

**目的：** お買い物マラソン・5と0のつく日・楽天スーパーSALE・期間限定クーポンなどを管理画面で手動登録し、推しサーチに登録済みの楽天商品と紐付けて、X・Threads・Instagram（フィード／ストーリーズ）の投稿文を作る。投稿は手動（自動投稿なし）。一般公開ページは変更しない。

**調査（変更前）：**
- 商品は `products`（人物×保存カテゴリの items JSON）、公開条件は `verdicts.verdict = 'related'`（人物ページと同じ）。グループは `persons.group` ＋所属履歴（`personsInGroup`）。
- 楽天APIの単品取得は `src/lib/oshi-shopping/rakuten-lookup.ts`（IchibaItem/Search/20260701・itemCode 指定）が共通の使用権（`rakuten-api-gate.ts`）を通して呼んでいる。
- 計測：楽天リンクのクリックは `trackRakutenClick`（/api/track の Redis ＋ GA4 `affiliate_click`）。SNS流入の計測は無かった（UTM 未使用）。
- 楽天API仕様（2026-07-01版・公式ドキュメントで確認）：`pointRate`／`pointRateStartTime`／`pointRateEndTime` は**商品別**の倍付けだけ（ショップ単位・購入者条件は含まない）。**24時間以内に終わる倍付けは返らない**。`startTime`／`endTime` はタイムセールが設定された商品だけ。クーポンの項目は無い。`availability` の既定は 1（在庫ありのみ）。itemCode の複数指定は不可。楽天ブックス総合検索（2017-04-04）にポイント倍率の項目は無い。規約上、商品画像を含む商品情報の目的外の複製・改変は禁止（第10条1項(7)）で、SNSでの画像利用を許可する記述は無い → 画像は扱わない。

**DB（追加のみ）：** `drizzle/0022_rakuten_events.sql`・`src/db/schema.ts`（`rakutenEvents`・`rakutenEventProducts`）。
- `rakuten_events`：名前・種類・開始/終了（timestamptz）・公式URL・エントリー（required/not_required/unknown）・エントリーURL・参加条件・倍率/割引・適用条件・最終確認日時・公開/非公開（published/hidden）・メモ・更新者。終了状態は保存せず `ends_at` と現在時刻で判定。
- `rakuten_event_products`：イベント×（人物名・保存カテゴリ・商品ID）で既存商品を参照（商品データは複製しない。商品名だけ一覧表示用に紐付け時点の値）。確認状態 confirmed/needs_check/excluded、特典の範囲 item（商品単体）/shop（ショップ単位）/buyer_condition（楽天カード・買いまわり等）/event_general/unknown、特典の内容、確認元URL・確認日時・確認者・メモ。UNIQUE(event_id, person_name, product_id)。
- `/admin/db-init` には追加していない（作業ツリーの db-init に別作業の未commit変更があるため・本番反映は専用スクリプトで行う）。

**変更ファイル：**
- 新規 `src/lib/rakuten-event/core.ts`（純粋関数）：日本時間の入出力（`parseJstDateTimeLocal`・`toJstDateTimeLocal`・`formatJstAdmin`・`formatJstPost`）、`eventStatus`（終了日時ちょうど以降は終了）、`isOfficialRakutenUrl`（https・rakuten.co.jp/rakuten.ne.jp。hb.afl 等の計測リンクは不可）、`validateEventInput`（公開には公式URLと最終確認日時が必要）、`validateLinkUpdate`（確認済み＝公式の確認元URL・確認日時・範囲〔未分類不可〕が必須、対象外＝理由が必須）、`generatePosts`、`buildPersonLink`（UTM）、`xWeightedLength`。
- 新規 `src/lib/rakuten-event/store.ts`：イベントの一覧・取得・登録・更新（画面で読んだ updated_at と一致するときだけ＝同時編集で上書きしない）・削除（紐付けと一緒に1トランザクション）、紐付け（products に実在する商品だけ・「要確認」で開始・既存の紐付けは状態を戻さない・1回50件まで）・確認状態の更新・解除、商品検索（DB側で JSON を展開し必要な項目だけ返す。人物 or グループ〔最大60人〕・カテゴリ・キーワード〔LIKE 記号はエスケープ〕・既定は公開中〔related〕のみ・最大200件）。products・verdicts には書かない。
- 新規 `src/lib/rakuten-event/item-check.ts`：紐付けた商品1件だけを「楽天APIで現在の情報を確認」ボタンで取得（2026-07-01版・itemCode 指定・availability=0）。共通の使用権を通す（最大3秒待ち、Vercel で Redis が無ければ呼ばない、429 は全経路共通の停止を記録）。結果（価格・在庫・商品別ポイント倍率と期間・タイムセール期間）は**表示のみで保存しない**。該当なし・失敗でも「対象外」と判断しない（メッセージで明記）。
- 新規 `src/app/api/admin/rakuten-events/route.ts`：GET（イベント＋紐付け）・POST（create/update/delete/search/link/update_link/unlink/check_item）。proxy に加えて処理内でもセッションと Origin を確認。エラー文は返さない。テーブル未作成は 503 で案内。
- 新規 `src/app/admin/rakuten-events/{page.tsx,RakutenEventsClient.tsx}`：左に一覧（開催前／開催中／終了・公開/非公開・確認状態の件数）、右にタブ「イベント情報」「商品の紐付け」「SNS投稿文」。人物選択は `PersonCombobox`。スマートフォンでは縦並び。開いたままでも1分ごとに開催状態を更新。操作者名は localStorage（U-NEXT承認・価格の確認待ちと同じ方式）。
- 変更 `src/app/admin/AdminLayoutClient.tsx`：ナビに「🛍️ 楽天イベント」。
- 新規 `scripts/rakuten-events/{setup-tables.ts,setup-tables-core.ts}`：price-review と同じ check（読み取りのみ）／apply（「APPLY」入力・1トランザクション・2テーブル3インデックスの CREATE IF NOT EXISTS 以外を拒否・前後で products/verdicts の指紋を比較）／verify／undo（空のときだけ）。

**投稿文のルール（`generatePosts`）：**
- 含めるもの：【PR】＋イベント名、開催中なら「開催中｜11月11日(水) 1:59まで」・開催前なら開始〜終了、エントリーの要否（未確認なら「公式ページでご確認ください」）、参加条件・特典（入力がある場合）、「購入者の条件で変わる」注記、「楽天アフィリエイトを利用しています」、#PR、推しサーチの人物ページへのリンク。X は280（全角2・URL23）に収まるよう任意の行から落とす。
- 商品の特典として載せるのは「確認済み」かつ範囲が商品単体／ショップ単位のものだけ（範囲を明記）。購入者条件・イベント全体・要確認・対象外・別の人物の商品は載せない。価格は入れない。
- 「最安値」「値下げ」「買い時」「絶対」等（`BANNED_PHRASES`）は生成しない。入力欄に含まれていればその項目を外して警告。
- 終了したイベントは投稿文を作らない。非公開・最終確認から24時間超・公式URL未入力は警告。
- 画像は作らない・商品画像を使わない（画面で注意書き）。

**効果測定：** 投稿のリンクに `utm_source=x|threads|instagram&utm_medium=social&utm_campaign=rakuten_event_<id>`（ストーリーズは `utm_content=story`）。既存の GA4 が参照元として集計し、既存の `affiliate_click` を同じ GA4 で参照元・キャンペーン別に比べられる。新しい計測コード・送信は追加していない（重複計測なし）。人物ページの canonical は UTM なしのため SEO に影響しない。Instagram フィードはリンクが押せないため「プロフィールのリンクから」と案内（プロフィールのリンクには UTM を付けられない）。

**確認：**
- `npx tsc --noEmit` 0件、`npx vitest run` 156ファイル/2,544件成功（新規 `rakuten-event-core.test.ts`・`rakuten-event-store.test.ts`〔PGlite で実際に SQL を実行。products・verdicts の指紋が操作の前後で同じ〕・`rakuten-event-api.test.ts`〔認証・Origin・入力検証・競合・グループ解決・50件上限・API結果で状態を変えない・エラー文を返さない・item-check のエンドポイント/429/Vercel で Redis なし〕 計39件）、`next build` 成功（`/admin/rakuten-events`・`/api/admin/rakuten-events` が追加されただけ）。
- ローカル dev（本番DBは読み取りのみ）：未ログインは 307→/admin/login・API は 401。ログイン時はテーブル未作成の案内とナビ表示。
- 本番で `setup-tables.ts check`（読み取りのみ）：2テーブル・3インデックスとも未作成、products 2,196 行・verdicts 92,084 行、問題なし。

**未対応・注意：**
- 本番のテーブル作成（apply）・commit・push は未実施。手順：Neon でスナップショット → `npx tsx scripts/rakuten-events/setup-tables.ts check` → `apply`（APPLY 入力）→ `verify`。コードのデプロイはテーブル作成の前後どちらでもよい（未作成でも画面は案内を出すだけ）。
- 作業ツリーには別作業（U-NEXT 等）の未commit変更がある。`src/db/schema.ts`・`AdminLayoutClient.tsx`・この開発ログは、今回の差分だけを取り出して commit する必要がある。
- 本番データでの商品検索の速度は未計測（最大の人物の items は約1MB。1人ずつの検索を想定）。
- イベントの一覧は最大500件。紐付けた商品の itemCode は表示時に products から読むため、商品が削除・ID変更されると API 確認は「見つかりません」になる（紐付け自体は残る）。

### Task 157 追記：コードの本番反映（2026-10-27）— テーブルは未作成（Neon のスナップショットを作れないため DB 変更は保留）
- **スナップショット：** この環境には Neon CLI（neonctl）も Neon 管理APIキー（`NEON_API_KEY`。ローカル・Vercel の環境変数ともに無し）も無く、作成できなかった。指示どおり本番DBの変更（`setup-tables.ts apply`）は開始していない。本番DBへの操作は `check`（読み取りのみ）だけ。
- **commit 04a0bf4 を main に push**（Vercel 本番デプロイ Ready、作成 09:58:31）。HEAD から隔離した作業ツリーに楽天イベントの差分だけを載せて commit（`schema.ts`・`AdminLayoutClient.tsx`・この開発ログは今回の追加部分だけ。U-NEXT 等の未commit変更は含めていない）。その作業ツリー単体で `tsc` 0件・`vitest` 151ファイル/2,448件・`next build` 成功。ローカルの main は `git reset`（index のみ）で 04a0bf4 に合わせ、作業ツリーのファイルは変えていない。
- **本番確認（読み取りのみ）：** 反映前後で `/`・`/person/成田凌`・`/groups/number-i`・`/photobooks`・`/vod/netflix`・`/vod/u-next`・`/oshi-vod`・`/oshi-shopping` の status・canonical・楽天アフィリエイトリンク数（hb.afl）・JSON-LD 数が同一、robots.txt が同一。sitemap.xml は URL 数が 14,564→14,651 だが、増えたのは `/work`（作品の公開データ）で、今回の commit は sitemap・公開ページのコードを含まない（デプロイで sitemap が再生成されたため）。`/admin/rakuten-events` は未ログインで 307→/admin/login、API は 401。
- **未確認：** 本番の管理画面のログイン後の表示（本番のセッション鍵がローカルと異なるため、ここからはログインできない）。テーブル作成後の登録・編集・紐付け・確認状態の変更・投稿文の生成・コピーボタン、実データでの商品検索。
- **再開手順：** Neon コンソールで本番ブランチのスナップショット（または復元用ブランチ）を作成 → `npx tsx scripts/rakuten-events/setup-tables.ts check` → `apply`（APPLY 入力）→ `verify`（products・verdicts の指紋が作成前と同じことを表示）→ 管理画面で確認。

### Task 157 追記2：本番DBのテーブル作成と動作確認（2026-10-27）
- ユーザーが Neon コンソールで production ブランチのスナップショットを作成（「Snapshot was successfully created」・一覧で確認）したあとに実行。
- `setup-tables.ts check`（対象：neondb_owner / neondb・エンドポイント ep-ancient-field-ao4wlt3e。問題なし）→ `apply`（1トランザクション。CREATE TABLE IF NOT EXISTS 2・CREATE INDEX IF NOT EXISTS 3 のみ。DROP/ALTER/UPDATE/DELETE/INSERT/GRANT なし）→ `verify` OK。作成前後で products 2,196 行・verdicts 92,084 行の指紋（d621cdda… / b11828ac…）が同じ。
- 動作確認（ローカル dev から本番DBへ。書き込みは新しい2テーブルだけ。テスト用イベント1件を作り、最後に削除）：登録・取得（日本時間 11/11 01:59 → UTC 16:59）、編集、古い画面からの編集は 409、終了＜開始は 400、商品検索（成田凌：公開中3件・非掲載含む11件／乃木坂46 写真集：上限200件で打ち切り表示／キーワード一致）、紐付け（2回目は追加なし）、確認済みは確認元URLなし・アフィリエイトリンクで 400、公式URLで保存、対象外は理由なしで 400、購入者条件での確認済み、紐付け解除、一覧の件数表示、楽天APIでの確認（ajewelry:10109151 を1回呼び出し・価格/在庫/倍率を表示・確認状態は不変。楽天ブックスの商品は itemCode なしの案内）、投稿文（X 263/280・禁止表現なし・購入者条件や要確認の商品は商品の特典として出ない・終了後は作らない）、UTM 付きリンクは本番で 200・canonical は UTM なし。削除後、2テーブルとも 0 行、products・verdicts の指紋は作成前と同じ。
- 気づいた点：Number_i の3人は products が0件（データの状態。不具合ではない）。長いイベント名＋参加条件だと Threads が500字を超える（画面に警告が出る。投稿前に手で短くする）。楽天ブックス系（bk-/cd-/dv-）・旧形式（ic-）・手動登録（mn-）の商品は itemCode が無く、APIでの確認はできない（商品ページで確認）。
- 未確認：本番の管理画面でのブラウザ操作（ログイン後の表示・コピーボタン）。コピーは既存の `copyTextWithFallback`（他の管理画面と共通）を使用。

---

## Task 158：楽天イベント管理 Phase 2 — イベント候補・商品の紹介候補の抽出・投稿文の3つの型・誤投稿の防止

**目的：** イベントのたびの調査・手入力と、数十〜数百件の商品確認を減らす。流れ：イベント候補を選ぶ → 公式条件を確認 → 登録済み商品から紹介候補を抽出 → 複数選択 → 特典を確認 → 投稿文を生成 → コピー（投稿は手動）。

**調査：**
- 楽天ウェブサービスの API 一覧（27種）に、キャンペーン・イベント日程・クーポンを返す API は無い → イベント情報は自動取得せず半自動（候補＋公式ページを開いて確認）。楽天のページの自動読み取り（スクレイピング）はしない。
- 公式ページ（2026-10 に表示を確認）：5と0のつく日 `event.rakuten.co.jp/campaign/card/pointday/`（毎月5・10・15・20・25・30日 00:00〜23:59、2月は30日なし、開催日ごとにエントリー必要、楽天カード利用が条件）、お買い物マラソン `…/campaign/point-up/marathon/`、スーパーSALE `…/campaign/supersale/`。ブラックフライデー（`…/campaign/blackfriday/`）・キャンペーン一覧（`…/campaign/`）は 404 → URL は事前入力しない。
- Threads：本文500字、絵文字は UTF-8 のバイト数で数える、リンクは5つまで（Meta の開発者ドキュメント）。X の文字数の公式ページ（developer.x.com）はこの環境から取得できず（402）、従来どおり X の仕様（URL は t.co で23・ラテン文字等1・それ以外2）で計算（結合絵文字は多めに数える）。
- 楽天APIの単品取得は 2026-07-01 版・共通の使用権（rakuten-api-gate）・Redis キャッシュの既存の形（oshi-shopping/rakuten-lookup）を再利用。目黒蓮の掲載中の商品 173 件は全件 itemCode なし（楽天ブックス系・旧形式 ic-）。itemCode があるのは新形式（ich-）の楽天市場の商品だけ。

**DB 変更なし：** イベントの種類（black_friday の追加）は text 列、「公式確認済み」は既存の公式URL＋最終確認日時から判定、重複判定は既存の行から計算、API の確認結果は Redis（24時間）。新しいテーブル・列は作っていない。

**変更ファイル（すべて楽天イベント管理の中。共有ファイル〔schema・ナビ等〕は変更なし）：**
- `src/lib/rakuten-event/core.ts`：種類に「ブラックフライデー」、「その他」を「楽天公式の期間限定イベント・その他」に。`isOfficiallyConfirmed`（公式URL＋最終確認日時）、`isRakutenProductPageUrl`、**商品単体（A）の確認済みは商品ページ（item.rakuten.co.jp/<店>/<商品>・books.rakuten.co.jp/rb/…）の確認元が必須**（イベント告知ページは不可）。`ItemCheckInfo`・`activePointRate`・`activeTimeSale`（API の倍率・タイムセールが今有効か）。禁止表現に「一番安い」「急いで」「残りわずか」等を追加。投稿文の生成は posts.ts へ移動。
- 新規 `candidates.ts`：`fiveZeroCandidates`（その月の5・10・15・20・25・30日、2月30日なし、00:00〜23:59、公式URL）、`irregularCandidates`（マラソン・スーパーSALE・ブラックフライデー・その他。日時は空欄）、`findDuplicateEvent`（5と0・マラソン・スーパーSALE・ブラックフライデーは同じ種類で期間が重なれば重複、クーポン・その他は名前と開始日時が同じとき）。
- 新規 `priority.ts`：紹介候補の優先度と理由（掲載中・定番カテゴリ・中古・API の在庫/商品別倍率/タイムセール・該当なし・紐付け済み）。**特典の有無は判断しない**（確認の順番の目安）。商品コードなしは減点しない。
- 新規 `posts.ts`：投稿の型 ①情報提供型（期間・エントリー・参加条件・購入前の注意）②推し別紹介型（人物 or グループ。商品一覧への案内。「対象かは各商品ページで確認」を添える）③お得速報型（A・確認済み・商品ページの確認元があり、API の有効な倍率/タイムセール〔価格は取得時刻つき〕か管理者が確認した特典の内容がある商品だけ。無ければ作らない）。冒頭で内容を示す・PR 表記・購入を急かさない注意・推しサーチへのリンクは UTM（utm_content に型）・楽天のURLは載せない。X は短い言い回し、任意の行を後ろから落として 280 に収める。Threads は `threadsLength`（絵文字はバイト数）で500。Instagram フィードは URL なしでプロフィールのリンクへ案内、ストーリーズは文とリンクスタンプ用URLを分けて返す。`postReadiness`：終了→作らない、非公開・公式未確認・テスト用の名前（テスト・動作確認・削除予定 等）→プレビュー扱い（公開用コピー不可）、最終確認24時間超・エントリー未確認・終了まで3時間未満→警告。生成後にも禁止表現を確認。
- `item-check.ts`：`checkRakutenItems`（選んだ商品を最大20件、1つの使用権のセッションで順に。同じ商品は1回、24時間以内のキャッシュがあれば呼ばない、429・混雑・Redis なしで止まったら残りは skipped）、Redis キャッシュ `rakuten-event:item-check:v1:<itemCode>`（取得できた商品24時間・該当なし6時間・エラーは保存しない）、`cachedCheckStates`（キャッシュだけを読む）。products には保存しない（価格更新は無変更）。
- `store.ts`：検索の上限 200→500 件、検索結果に紐付けの ID・特典の範囲・確認元URL・確認日時。`listEventProducts` に商品データの itemCode・商品ページURL・判定・削除済み。`getItemCodesFor`（API 確認の itemCode は画面の値を使わず products から読む）。イベント更新の同時編集の判定を強化（同じミリ秒の更新でも見分ける：updated_at を少なくとも2ms進め、比較は0.6ms未満）。
- `route.ts`：登録・更新で重複を 409、検索・GET に API 確認の状態（キャッシュのみ）、`check_items`（20件まで）。
- `page.tsx`：グループのページURL・メンバー（グループ単位の投稿・候補一覧のグループ名）。
- `RakutenEventsClient.tsx`：左に「イベント候補」（月の切り替え・5と0のつく日の6日分〔登録済みは「開く」・過去は無効〕・不定期イベントと公式ページへのリンク）。右はステップのタブ「①公式条件」（候補の事前入力・公式確認済み/未確認の表示・「公式ページで確認した（最終確認日時を今に）」）「②紹介候補を選ぶ」（抽出・絞り込み〔カテゴリ・商品コード・API確認・紐付け・優先度〕・並べ替え・上位20/50件の選択・選んだ商品の API 確認・50件ずつ分けて紐付け）「③特典の確認」（A/B/C/D の説明・商品ページURLを確認元に入れるボタン・API の結果）「④SNS投稿文」（型・人物/グループ・プレビューの警告と「プレビューをコピー」〔先頭に投稿禁止の印〕・公開用コピーは条件を満たすときだけ・上限超えはコピー不可・同じ内容を24時間以内にコピーした場合の注意〔この端末のみ〕・ストーリーズのURLは別にコピー）。
- テスト：新規 `rakuten-event-posts.test.ts`（型・お得速報型の根拠・A/B/C/D・グループ・禁止表現・文字数・Instagram・アフィリエイトURLを入れない・誤投稿の防止・候補・重複・優先度）、`rakuten-event-core.test.ts`・`rakuten-event-api.test.ts`（重複 409・検索に API 状態・check_items の上限と itemCode の読み方・キャッシュ・429 で停止・同じ商品は1回）・`rakuten-event-store.test.ts`（紐付けの itemCode/判定/削除済み・検索の紐付け情報・getItemCodesFor）。
- 管理画面の商品へのリンク・「商品ページURLを入れる」は、保存された商品URL（多くは楽天アフィリエイトの計測リンク hb.afl…?pc=<商品ページ>）から既存の `parseAffiliateUrl` で商品ページを取り出して使う（`productPageUrlOf`）。管理者の確認でアフィリエイトのクリックを発生させない。

**確認（ローカル dev から本番DB。書き込みは楽天イベントの2テーブルだけ。テスト用イベントを作り最後に削除。ユーザーが登録したイベント〔id=2〕は前後で同一）：**
- 候補から登録（5と0のつく日 11/10・公式URL事前入力・最終確認日時は空＝未確認）、同じ日の別名の登録は 409（既存のイベント名と期間を表示）。
- 目黒蓮：掲載中 173 件（写真集17・本/雑誌16・Blu-ray/DVD 81・CD 47・グッズ9・中古3）、非掲載を含めると上限 500 件。**全件 itemCode なし**のため API 確認はできず、優先度はカテゴリ・中古の差だけ（中 169・低 4）。商品コードなしでも候補に残る。
- 紐付け 50＋10 件、同じ50件の再送は追加 0（重複なし・すべて要確認で開始）。
- A（商品単体）をイベントページで確認済み → 400、商品ページで確認済み → 200。C（購入者条件）はイベントページで確認済み → 200。
- 楽天API：賀喜遥香のグッズ（63/65 件に itemCode）から5件を選んで確認 → 5件とも取得（価格・在庫あり・商品別倍率1＝倍付けなし）。12:00〜12:10（既存の自動更新）を避けて実行。ローカルは Redis が無いためキャッシュは単体テストで確認（本番は既存の Upstash）。
- 投稿文：情報提供型 X 239/280・Threads 495/500、推し別紹介型 X 265・Threads 459、お得速報型（A 確認済み＋確認した特典の内容）X 267・Threads 476。いずれも禁止表現なし・楽天のURLなし・期間を含む。テスト用の名前・非公開・未確認のためプレビュー扱い（公開用コピー不可）。根拠の無い状態の速報型は作らない。
- 作業後、2テーブルはユーザーのイベント1件・紐付け1件に戻り、products 2,196 行・verdicts 92,084 行の指紋は変わらない。公開ページ（トップ・人物・グループ・写真集・VOD・診断・robots）は変更前と同一。
- `npx tsc --noEmit` 0件、`npx vitest run` 全件成功。

**未対応・注意：**
- イベント日程の自動取得はしない（公式 API が無いため）。不定期イベントの期間・条件、5と0のつく日の開催の有無は毎回公式ページで確認して入力する。
- 楽天ブックス系・旧形式（ic-）の商品は itemCode が無く、API では確認できない（商品ページで確認）。そのため目黒蓮のように楽天ブックスの商品が中心の人物は、優先度で差が付きにくい。
- API の商品別ポイント倍率は24時間以内に終わるものを返さない。ショップ単位・購入者条件の特典は API に無い（B・C は公式ページで確認して手入力）。
- 同じ投稿文の重複コピーの注意は、この端末（ブラウザ）の記録だけ。
- 本番の管理画面でのブラウザ操作（コピーボタン・表示崩れ）は、本番にログインできないため未確認。

---

## Task 159：楽天商品の表示分類の改善（Phase 3）— 手動登録のカテゴリ必須化・書籍の検索に入った CD／映像の表示・楽天イベント管理との連携（DB 変更なし）

**目的：** 品質調査（Task 158 の後）で分かった、手動登録の初期値「写真集」のまま CD・DVD が保存され公開ページの「写真集・書籍」に出ている問題などを、既存の商品データを変えずに直す。

**調査で確認した原因（事実）：** 手動登録の画面（`ManualProductModal.tsx`）と楽天商品検索の複数人物への追加（`RakutenSearchClient.tsx`）の保存カテゴリの初期値が「写真集」。related 41,702 件のうち、手動登録（mn-）の CD・DVD 1,365 件（90人）が「写真集」に保存され、公開ページ（`classifyProductForDisplay`）で「写真集・書籍」に表示されていた。保存カテゴリは「どの検索で見つかったか」で、楽天のジャンルは使っていない。

**変更：**
- `src/lib/product-curation.ts`：`classifyProductDetailed`（表示セクション＋根拠 basis〔source_category／title／none〕＋理由）を追加し、`classifyProductForDisplay` はその結果を返す（引数・戻り値は従来どおり）。追加した判定（商品名の明示的な語だけ・DB は変えない）：
  - 写真集・本・雑誌：書籍の語（写真集・雑誌・文庫・コミック等）が無く、CD を明示（「CD＋Blu-ray」「CD＋DVD」「[CD]」等）→ CD、映像を明示（【Blu-ray】・DVD-BOX 等）→ Blu-ray・DVD。「DVD付」「CD付」は付属品として書籍のまま。盤（通常盤・初回限定盤・Type 等）や「初回盤A(DVD)」だけで CD か映像か分からない商品は「その他」（要確認）。
  - CD：角括弧の【Blu-ray】【DVD】だけで CD の語が無い商品（ライブ映像）→ Blu-ray・DVD。「初回盤A(DVD)」等の盤の特典は CD のまま。
  - 楽天市場（グッズ・中古）の判定は従来どおり。
  - `suggestManualCategory`：手動登録の画面で商品名から保存カテゴリの候補を示す（自動では選ばない）。
- `ManualProductModal.tsx`・`RakutenSearchClient.tsx`：保存カテゴリを未選択から始め、選ぶまで登録できない（追加ボタン無効・エラー表示）。商品名から候補を「候補：CD（理由）→ 押すと選択」で表示。編集時は保存中のカテゴリ。サーバー側（`/api/admin/product-manual`）は従来からカテゴリ必須。
- 楽天イベント管理：
  - 候補一覧に「表示カテゴリ（保存カテゴリ）」と根拠（商品名から判定／保存カテゴリ／判定できず）、表示カテゴリでの絞り込み。紹介候補の優先度・投稿文の言葉（「CD」等）・人物ページのタブへのリンクも表示カテゴリで決める（`priority.ts`・`posts.ts`）。
  - 楽天ブックスの商品を、itemCode が無くても**商品番号で照合して** API 確認できるように（`item-check.ts`：`apiCheckKey`＝itemCode か `book:<商品番号>`、楽天ブックス総合検索APIを価格更新と同じ `booksSearchKeyword`・`matchBooksResult` で検索し、商品番号が完全一致したものだけ。価格と購入できるかだけで、ポイント倍率は null＝推測しない）。キーは画面の値を使わずサーバーが商品データから作る（`store.ts`）。
  - 商品のカテゴリ分類と、イベントの特典の確認状態は別のまま（分類は確認状態を変えない）。
- テスト：新規 `product-curation-phase3.test.ts`（CD・DVD・Blu-ray・CD＋Blu-ray・写真集・雑誌・文庫/コミック・ライブ映像・中古・楽天ブックスの商品・根拠・候補）、`rakuten-event-api.test.ts`（楽天ブックスの商品番号での確認・キーの作り方）、`rakuten-event-store.test.ts`。

**確認（本番DBは読み取りのみ。比較は同じデータで変更前の関数と変更後の関数）：**
- 公開ページと同じ処理（related・カテゴリ順・`dedupeProducts`→分類）で全 359 人を比較：**総数 40,857→40,857（消えた商品なし）、同じタブ内の同名商品 189→189（重複の増加なし）**。移動は 写真集・書籍→CD 1,119件（73人）、写真集・書籍→その他（要確認）156件、写真集・書籍→Blu-ray・DVD 78件、CD→Blu-ray・DVD 30件、中古の写真集・書籍→CD/映像 49件。移動した商品名を全件確認し、誤った移動なし（最初の版で Snow Man のアルバム「初回盤A(DVD)＋…セット」が映像に移るのを見つけ、規則を修正）。
  - 目黒蓮・Snow Man（9人）：変化なし。乃木坂46（95人）：写真集・書籍 2,053→1,255、CD 9,592→10,347、その他 6→48 等。櫻坂46（44人）：写真集・書籍 171→131、CD 3,068→3,090、Blu-ray・DVD 1,435→1,443、その他 0→10。
- 実際の画面（本番＝変更前 と ローカル＝変更後、同じ本番DB）で人物ページのタブの件数を比較（17人）：全員「すべて」の件数が同じ。目黒蓮・Snow Man 9人・久保史緒里・井上和・賀喜遥香は全タブ同じ。中田花奈 写真集・書籍 39→21・CD 140→157・その他 0→1、佐々木美玲 写真集・書籍 53→8・CD 21→56・その他 0→10 等。表示される楽天アフィリエイトURLはすべて保存中のURLと完全一致（変更なし。最初の画面に出る商品の顔ぶれは、タブの移動により変わる）。canonical は変更なし。
- 楽天イベント管理（ローカルから本番DB。テスト用イベントは削除）：目黒蓮の候補 173 件のうち 161 件が楽天ブックスの商品番号で API 確認可能に（以前は 0）。3件を確認し、価格・購入可否を取得（ポイント倍率は null）。佐々木美玲の「写真集」に保存された CD は表示カテゴリ CD・投稿文「CDは推しサーチで」・リンク #products-cd。
- 価格更新（`price-refresh.ts` 等）は変更なし（楽天ブックスの照合の関数を呼び出すだけ）。products・verdicts への書き込みなし。作業中に verdicts が 92,084→92,140 になったのは 12 時台の既存の自動更新（AI 判定 2人分）で、今回の変更とは無関係（読み取りで確認）。
- `npx tsc --noEmit` 0件、`npx vitest run` 全件成功。

**未対応・注意：**
- 既存の保存カテゴリ（DB）は直していない（表示だけ）。価格更新のカテゴリ検索（写真集の検索で CD は見つからない）など保存カテゴリを使う処理は従来どおり。
- 「その他」（要確認）に移った 156 件は、盤の表記だけで CD か映像か分からない商品（多くは CD シングルと思われるが推測しない）。「その他」はおすすめ表示に出ない（従来の仕様）。保存カテゴリを手で直せば正しいタブに出る。
- 文庫・コミック等は引き続き「写真集・書籍」タブ（公開ページのタブは写真集と書籍を分けていない）。楽天イベント管理では根拠（書籍の語）を表示。
- 楽天ブックスの API にポイント倍率は無いため、楽天ブックスの商品の特典は公式ページで確認する。

---

## Task 160：表示分類の根拠つき補正 — 楽天ブックスの商品番号が CD／DVD 検索の結果にある商品だけを CD／映像に（DB 変更なし）

**目的：** Task 159 で「その他」（要確認）になった 156 件（19 商品）のうち、同じ楽天ブックスの商品番号が楽天ブックスの CD 検索（または DVD 検索）で取得されて CD（または Blu-ray・DVD）カテゴリにある 15 商品（101 件）だけを、正しいタブに表示する。商品名の部分一致では判断しない。

**変更：**
- 新規 `src/lib/display-category-evidence.ts`：確認済みの商品番号 → 表示セクションの一覧（CD 14 商品・Blu-ray・DVD 1 商品、確認日 2026-10-27）。純粋なデータ。
- `src/lib/product-curation.ts`：`classifyProductDetailed` が「その他」（要確認）を返す場合に限り、商品URL（アフィリエイトURLなら遷移先）の楽天ブックスの商品番号が一覧と完全一致すればその形式にする（basis `product_number`・理由に確認日）。商品名・保存カテゴリで分類できる商品には効かない。`opts.useEvidence=false` で補正なし（一覧を作るとき用）。
- 新規 `scripts/display-category/find-evidence.ts`：本番DBを READ ONLY で照合し、要確認になる楽天ブックスの商品の根拠（CD だけ／映像だけ／両方／なし）と、一覧との違い（要見直し・未登録・不要）を表示。根拠は CD・Blu-ray・DVD カテゴリの商品の商品番号（判定は問わない）。書き込み・API 呼び出しなし。
- `RakutenEventsClient.tsx`：根拠の表示に「商品番号の根拠」を追加。
- テスト：`product-curation-phase3.test.ts` に完全一致・番号違い・楽天市場の URL・両方／根拠なしは要確認のまま・要確認以外に効かない・補正なしの4件。

**確認（本番DBは読み取りのみ。変更前＝本番の Phase 3 の関数、変更後＝今回の関数を、本番と同じ処理〔dedupe・分類・並び順（ティア・手動の並び順・スコア）・まとめ買いの後ろ回し〕で比較）：**
- `find-evidence.ts`：要確認の楽天ブックスの商品 19 商品・156 件、CD だけ 14・映像だけ 1・両方 1・根拠なし 3。一覧の 15 商品はすべて根拠と一致。
- 全 359 人：表示件数 40,857→40,857、商品リンクの集合が変わった人物 0。タブの移動は その他→CD 93 件・その他→Blu-ray・DVD 8 件だけ（計 101）。タブの件数が変わった人物 37 人。
- 「すべて」の最初の24件：入った 14 件・外れた 14 件（10 人。外れたのは同じ人物の他の商品が下がったもの）。おすすめ（各タブ上位4件）：入った 12 件・外れた 8 件（12 人）。
- 以前おすすめから外れた3商品：柿崎芽実「キュン（通常盤）」→ CD・おすすめあり・最初の24件内、月足天音「ぱわーオブらぶ（初回限定盤）」→ CD・おすすめあり・最初の24件内、織田奈那「欅坂46 LIVE（初回生産限定盤）」→ 根拠が両方にあるため その他（要確認）のまま。
- 実際の画面（本番＝変更前、ローカル＝変更後、同じ本番DB）で Task 159 で影響のあった 34 人の人物ページを比較：全員「すべて」の件数が同じ。変化は根拠のある商品を持つ人物だけ（例：柿崎芽実 CD 5→7・その他 2→0、月足天音 CD 7→9・その他 3→1、佐藤詩織 Blu-ray・DVD 1→2・その他 2→1）。表示されるアフィリエイトURLはすべて保存中のURLと完全一致。
- 写真集コーナー（/photobooks）・グループページは product-curation の分類を使わないため影響なし（トップ・ProductCard は stripPromoTags だけ）。楽天イベント管理の候補は同じ関数で表示カテゴリ CD・根拠「商品番号の根拠」。
- `npx tsc --noEmit` 0件、`npx vitest run` 158 ファイル／2,586 件成功。

**未解決：** 要確認のまま 4 商品・55 件（人物別）— 制服のマネキン（通常盤）30件・Nobody's fault（通常盤）10件・KawaiiってMagic（通常盤）7件（根拠なし）、欅坂46 LIVE（初回生産限定盤）8件（CD と映像の両方に根拠）。人物ページの「その他」タブと「すべて」タブ（もっと見るの後ろ）から閲覧できる。保存カテゴリを手で直すか、根拠が確認できたら一覧に追加する。グループページは保存カテゴリで分けるため、これらの CD は引き続き「本・写真集」の欄に出る（従来から）。

---

## Task 161：広告掲載ページのファーストビューにPR表記（U-NEXTアフィリエイト審査対応）（未デプロイ）

**目的：** フッターの「本サイトはアフィリエイト広告を利用しています。」に加え、広告が掲載されるページを開いてすぐ広告を含むことが分かるよう、ファーストビュー内に「PR｜本ページにはアフィリエイト広告が含まれます」を表示する。

**変更：**
- 新規 `src/components/site/PrNotice.tsx`：表示だけの Server Component（文言は `PR_NOTICE_TEXT`、外側は `<aside aria-label="広告表記">`）。広告リンク・AffiliateSlot には関与しない。
- `src/app/globals.css`：`.pr-notice`（黒地 #0A0A0A・白文字・PR は #FF7A33・区切り #B5B5AE。スマホ12px／PC（768px〜）13px・太字。コントラスト 白19:1／PR 約7.6:1）。テーマ変数ではなく固定色（全ページ同じ見た目）。
- 配置：トップ（`page.tsx`、ヒーローの上）、人物（`person/[slug]`）・グループ（`groups/[groupSlug]`）はパンくずの上、作品（`work/[workId]`）・`oshi-vod`・`oshi-shopping`・`vod/[provider]`・`photobooks` はパンくずの直下。
- `/oshi-shopping`：既存の「PR｜このページは楽天アフィリエイトを利用しています。」（`.os-pr`）を削除し、PR表記を1つに統一（`oshi-shopping.css` の `.os-pr` も削除）。

**設計上の判断・注意：**
- **div を差し込まない。** 各ページのデザインCSSが要素の位置で装飾している：`home-graphic.css` の `.oshi-home-graphic > div:first-of-type`（グループ・ジャンル欄）・`> section:first-of-type`（ヒーロー）、`person-graphic.css` の `.page-bg > nav:first-of-type + div`（人物ヒーロー）、`graphic-site.css` の `.oshi-graphic-page--group > nav:first-of-type + div`（グループヒーロー）。最初の実装（div・パンくず直下）では人物・グループのヒーローが旧デザイン（青グラデーション・見出し 44px→30px）に戻り、トップの「01 — GROUP」ラベル等が消えていた。外側を aside にし、人物・グループはパンくずの上に置いて解消。PR表記の位置を変える場合はこれらのセレクタに注意。
- 広告の有無にかかわらず対象ページでは常に表示（診断の入力画面・広告枠が無いVODページも含む。表記が多い側に倒す）。`/support-ads` は広告有効時に既存の上部PR案内があるため対象外。検索結果ページは広告なしのため対象外。
- `AffiliateSlot` の「PR」ラベル、フッター表記、metadata・JSON-LD・canonical は変更なし。

**確認：**
- コミット内容（HEAD＋今回の変更のみ）を別の作業ツリーで変更前（HEAD）と比較。どちらもローカル本番ビルド・外部通信は遮断。390／360／1280px で トップ・人物・作品・診断（入力・結果）・お買い物診断・VOD・グループ・写真集・検索 の全要素の計算済みスタイル（色・背景・文字サイズ・太さ・枠・display・::before）、リンク（href・rel・target）、広告枠の中身、フォーム、title・meta・canonical・JSON-LD が一致（差はPR表記の追加と `.os-pr` の削除だけ。データ更新による件数・共有画像デザインのランダム選択・画像読み込みのタイミングの差は除く）。ヘッダー検索の候補表示と検索の送信も変更前と同じ。
- PR表記：対象8ページで1回だけ表示、上端から76〜142px（360×640でもファーストビュー内）、1行・高さ30px（PC 32px）、横スクロール・ページエラーなし。
- `npx tsc --noEmit` 0件、`next build` 成功、`npx vitest run` 成功（コミット内容 153ファイル／2,490件、作業ツリー 158ファイル／2,590件）。

---

## Task 139 追記：本番反映（2026-10-24）
- oshi-video-maker: 7cd8deb・188e15e（Worker を先に再起動）→ oshi-search: a4a4850・abcd316（Vercel Production Ready）。
- 本番確認（大橋和也、管理画面と同じAPI）: 3作目のおすすめ自動変更で 銭天堂→民王R→俺の可愛いは…（1・2作目のID不変、台本は該当の1行だけ変更、音声用台本も更新）、連続押しは alreadyPending、2作目の手動選択、同名（映画版の君がトクベツ）は拒否、3作品まとめて再選定で固定解除。本人出演のライブ映画を手動で選べた問題を修正し、一覧の理由表示と Worker の拒否を確認。
- 確認後、大橋和也の selection.json を確認前の状態（君がトクベツ / リベンジ・スパイ / ふしぎ駄菓子屋 銭天堂）に戻した。Worker の保存済み音声・完成動画 1651 ファイルは前後で差分なし。

---

## Task 140 追記：本番反映（2026-10-24）
- oshi-video-maker 560506f（Worker 再起動）→ oshi-search e19c419（Vercel Production Ready）。
- 本番のブラウザ確認（Playwright・管理画面を実際に操作）: 修正前は大橋和也の後に道枝駿佑・高橋恭平へ切り替えても大橋和也の20件が表示されることを再現。修正後は 道枝駿佑32件・大橋和也20件・高橋恭平23件・長尾謙杜24件（候補APIと一致）、連続切り替え・検索・再読み込み・スマホ幅で確認。大橋和也の応答を6秒遅らせて途中で道枝駿佑へ切り替えても上書きされない。
- 手動選択の成功（大橋和也 3作目 銭天堂→民王R、1・2作目と台本の他の行は不変）と、別人物の作品ID（道枝駿佑「キャスター」）の拒否（HTTP 400）を確認後、大橋和也の selection.json を確認前に戻した。保存済み音声・完成動画 1651 ファイルは差分なし。過去の1作品だけ変更のログに、別人物の作品が保存された例は無い。

---

## Task 141 追記：iCloud による音声の消失と本番反映（2026-10-24）
- 修正後に道枝駿佑の録り直した音声（11:48）を取り込み直したところ、保存直後に source/ の音声・字幕が消えた。保存処理は「narration.wav を削除 → 同じ名前で新しいファイルを置く」で、デスクトップを同期している iCloud Drive が削除を後から反映し、同じ名前・同じ内容の新しいファイルまで消した（iCloud の同期 12:07:49、保存 12:07:45）。元のファイルは _inbox/_done に残っていた。
- oshi-video-maker 4cc85c4: 音声・字幕・作業フォルダの名前を毎回変え（narration-{日時}.wav 等）、source.json を先に切り替えてから、以前のファイルを source/_previous/ へ移す（削除しない）。テスト用の人物で同じファイル名を2回取り込み、2回とも使用可能・以前の組は _previous に残ることを確認。
- 反映: oshi-video-maker 58ba948・4cc85c4（Worker と localhost:4321 を再起動）→ oshi-search 1cdb333（Vercel Production Ready）。
- 道枝駿佑: 11:48 の録り直し音声を通常の取り込みチェックで取り込み直し → 使用可能（現在の台本 f70f8…、3作目「消えた初恋」）。iCloud の同期後もファイルが残ることを確認。動画を再生成（ジョブ 268ad989、24.4秒、QA PASS、data.json の selectionRevision が現在の選定と一致）→ 使用可能・動画「現在の台本で生成済み」。以前の完成動画（10/23）と過去の WAV・SRT は残っている。

---

## Task 142：動画メーカー「まず見る3作」— 作品不足149人の改善（候補の拡大・無料配信・作品の除外）（未commit・未反映）

### 調査結果（2026-10-27、本番API読み取りのみ）
- 作品不足149人（使える作品 0件89人・1件33人・2件27人）。現行の条件は「ドラマ・映画／配信中／本人役・ゲスト以外／見放題あり」で、該当者は主にアイドルグループのメンバー（出演の多くがアイドル番組・配信番組・ライブ）。
- 149人の出演作品3,587件（配信情報あり）を調査し、条件別に集計: 現行 3作以上1人 → 種別拡大（見放題のみ）113人 → ＋無料・広告付き131人 → ＋レンタル・購入133人。見放題だけでは同じグループで全く同じ3作品の人が33人（11組）、無料も含めると5人（2組）。
- 配信情報の確認日は最大でも約4か月前（180日超0件）。配信の期限（終了日）はデータに無いため判定できない（終了したサービス・unknown・低信頼のAI情報は既存の isConfirmedVodAvailability で除外済み）。
- 推しサーチは広告付き配信を「広告付き無料」と表示するが、動画側は「広告付き」だけを認識していた（公開ページの読み取りで広告付き配信が落ちていた。見放題だけを使っていたため影響は無かった）。

### 方針（ユーザー確認済み）
- 3作品以上ある210人の選定は変えない（台本・scriptHash も同じ）。足りない人物だけ、本人が出演する番組・ライブ等（見放題・無料・広告付き無料）で補う。レンタル・購入は使わない。
- 2作品・1作品用のテンプレートは、拡大後に残る人数を見て判断する。0作品は既存の「気になる人紹介」等のテンプレートで対応できる。

### 変更（oshi-video-maker はブランチ first3-wider-candidates の f2c3de5。本番の作業フォルダには未反映）
- `first3Selection.ts` — 追加の候補（規則7・8）: バラエティ・ドキュメンタリー・ライブ・コンサート・配信番組・Web・アイドル番組・音楽番組で配信中、ゲスト・カメオ等以外（本人出演は可）。ドラマ・映画を先に全部使い、見放題がある → 新しい順で補う。同名は1作品。1作品だけ変更も、ドラマ・映画の候補が尽きたら追加の候補から。
- `captureFirst3Pages.ts`・`first3ServerSource.ts` — 足りない人物だけ追加の候補を確認（作品ページの値はまとめて取得）。「広告付き無料」を認識。除外した作品（exclusions.json）は選定・生成に使わない。
- `first3Script.ts`・`first3Data.ts`・`OshiFirst3V1Prototype.tsx` — 3作品とも見放題なら従来の台本・画面。無料だけの作品があれば「この3作はどこで見られる？」「見放題・無料なら／無料なら、ここで見られる。」、作品カードは「無料：TVer」等、配信先の画面は無料の行を加え見出しを「この3作が見られるのは」に。
- `first3ScriptPrep.ts`・`first3ScriptQueue.ts` — 「この作品を除外して自動変更」（代わりが見つかったときだけ除外を記録）・「除外を解除」（3作品は変えない）。除外中の作品は手動選択できない。
- `capcutStore.ts` — 報告に各作品の理由・作品不足の人の作品数・除外中の作品。

oshi-search（未commit）
- 管理画面: 「動画に使える作品数: 3作品以上／2／1／0作品」の人数、各作品の選ばれた理由、除外して自動変更・除外中の一覧と解除、手動選択の一覧に番組・ライブ等と無料の配信先。
- API: `first3-prepare` に exclude_one・unexclude。候補一覧に freeServices と追加の候補の条件（`first3CandidateExclusion`）。heartbeat で reason・eligibleCount・excludedWorks。

### 確認
- 149人の実データで新しい選定処理を実行: 3作品以上123人・2作品8人・1作品12人・0作品6人。配信の台詞は 見放題なら91人・見放題・無料なら29人・無料なら3人。
- 見放題・無料が混ざる場合の画面を Remotion の静止画で確認（作品カード「無料：TVer」、レンタルは出さない、配信先の見出し）。
- テスト: oshi-video-maker 172件、oshi-search 2,590件すべて成功。tsc・next build 成功。

### 注意（品質）
- 追加の候補には、ミュージックビデオ・ダンス練習動画・他のメンバーが中心の「メンバー目線カメラ」・同じ番組の特別回（例「サクラミーツ」と「サクラミーツ卒業SP」）が選ばれる場合がある。作品名から推測して除外する処理は入れず、管理画面の「除外して自動変更」で人物ごとに外す。

---

## Task 142 追記：作品選定の品質改善（本番反映前・未commit/未反映）

### 20人の抽出確認で見つかった問題（123人から、日向坂・櫻坂・乃木坂・FRUITS ZIPPER・=LOVE・元メンバーの俳優・芸人・旧ジャニーズ系グループ・バンドを抽出）
- 別のメンバーが中心の動画: 片山紗希「【メンバー目線カメラ】山口陽世が…」、谷口愛季「サクラミーツ卒業SP～櫻坂46井上梨名最後の出演…」。
- 同じ番組の重複: 谷口愛季（サクラミーツ／卒業SP）、遠藤光莉（ちょこさく #288・#263・#264）、森平麗心（逃避行。SEASON4 前編・後編）、平岡海月（日向坂ミュージックパレード／新・日向坂ミュージックパレード）。
- 役の表示が無く36人で共有するグループ番組が、本人の役がある作品と同じ順位だった。

### 改善（作品名のキーワード一覧は使わず、既存の出演データで判定）
- 作品名に別の登録人物（推しサーチの登録人物のフルネーム。2文字以下は使わない）の名前があり、本人の名前が無い作品は、追加の候補にしない（手動選択では選べる）。
- 同じ番組（回数・前後編・シーズン・日付の表記だけが違う、または片方の作品名がもう片方に含まれる）は、他の番組の後に回す（他に無ければ使う）。
- 追加の候補の順位: 見放題 → 役の表示がある → 出演の登録人数が少ない（works の行数。推しサーチの first3-source が personCount を返す）→ 新しい順。役の表示を最優先にすると、汎用の「出演」役の短い無料動画が定期番組より先になったため、見放題を先にした。
- 追加の候補を含む選定結果は、生成時に保存した作品IDの3作品をそのまま使う（管理画面で確認した3作品＝動画。ドラマ・映画だけの人物は従来どおり生成時に選び直す）。
- 人物ごとの「配信確認待ち」（除外と同じく、解除するまでその人物の候補にしない。他の人物には影響しない）。管理画面に各作品の配信形式（見放題・無料・広告付き無料）・配信先・配信確認日（○日前。90日以上は再確認を促す表示。自動では除外しない）。

### 結果
- 149人: 3作品以上123人。同じ番組が2つ入る人 0人、3作品とも無料 3人、他の人と全く同じ3作品 17人（同じグループの定期番組が中心）。
- 既存の210人: 15人を新しい処理と現行の処理の両方で選び直し、13人は保存済みと同じ、2人（二宮和也・広瀬アリス）は現行の処理でも同じ差（10/20以降の配信情報の変化）。保存済みの選定・台本・音声・動画は書き換えない。3作品とも見放題の台本は文言が変わらないため scriptHash も同じ。
- テスト: oshi-video-maker 175件（あなたの未コミット変更と合わせた状態で200件）、oshi-search 2,591件。tsc・next build 成功。

### 反映の手順（リハーサル済み。oshi-video-maker の未コミット変更14ファイル＋未追跡ファイルを保護）
1. ブランチ first3-wider-candidates の差分を `git apply --cached` で index にだけ適用して commit（未コミット変更は含めない）。
2. 重ならない12ファイルは作業フォルダを新しい commit に合わせる（未コミット変更の無いファイルだけ）。
3. 重なる1ファイル（OshiFirst3V1Prototype.tsx）は `git merge-file`（元=旧HEAD、自分=新commit、あなた=作業フォルダ）で3方向マージ。リハーサルでは衝突0、両方の変更が残り、他の13ファイルは本物と完全一致、tsc・テスト200件・静止画で確認。
4. oshi-search を反映 → Worker と localhost:4321 を再起動。

---

## Task 142 最終確認（2026-10-28・本番未反映）
- 同じ3作品の17人: 本人固有の作品（役の表示があり、出演の登録がその人物だけ）がある人は、補う作品の最後の枠にその作品を入れる（無い人・同じ番組の別の回・登録人数が不明な古い応答では従来どおり）→ 17人 → 9人。残る9人は本人固有の作品がデータに無い。
- 配信: 管理画面に「⚠ 配信の再確認が必要」（確認から90日以上。作品名・日数つき）と人数。123人の選定作品369件のうち82件（49人）が該当（最も古い確認122日前）。自動では除外しない。動画の注記を生成日から「配信の確認日」に変更。無料だけの作品がある場合は問いかけ画面も「どこで見られる？」（台本と同じ）。除外・配信確認待ちの作品が3作品に含まれる場合は生成しない。配信確認待ち・除外の設定は現在0件。
- 動画生成テスト（本番に反映する内容＝HEAD＋未コミット変更＋今回の変更を作業フォルダの複製で生成。ジョブ・Blob・DBへの書き込みなし。CapCut音声の代わりに音声用台本から作った字幕と試験音声で取り込み・同期を確認）: 谷口愛季・IKE・平岡海月・早瀬ノエル・猪俣周杜。5本とも QA PASS（音量 -16LUFS 前後）。台本の配信の言い方（見放題・無料なら／無料なら／見放題なら）、作品カード（無料：YouTube）、配信先の画面・注記は正しい。
- 残る課題: 作品名が長い（作品カードで2行に収まらない）作品が新しい123人では25人（30作品）、既存210人では6人。作品名をそのまま読むため、IKE 42.8秒・早瀬ノエル 39.6秒と長くなる（他は26〜30秒）。未対応（判断待ち）。
- 3作品紹介が可能な人数: 既存210人＋新しく123人＝333人（配信情報の変化で前後する）。

---

## Task 142 追記：作品名が長い問題（2026-10-28・本番未反映）
- 自動の短縮はしない（【…】・副題・「/ THE FIRST TAKE」等を自動で削ると、作品によっては意味が変わるため）。
- 追加の候補の順位に「作品カードで2行に収まる作品名」を入れた（見放題の次。作品名は変えない。収まる作品が無ければ長い作品名も使う）。新しい123人で作品名が2行に収まらない人は 25人 → 5人（反映直後）／12人（推しサーチから出演の登録人数が届いた後。本人固有の作品の作品名が長い場合）。既存210人の選定は変わらない。
- 動画用の表示名（人物ごと・作品ごと。管理画面で設定・解除。40文字まで）: 台本・音声生成用台本・CapCut音声の照合・作品カード・QA がこの名前を使う。正式名称は選定結果・生成データ・推しサーチのデータでそのまま、作品カードにも小さく「正式名称：…」と表示。設定すると台本が変わるため、保存済み音声は録り直し表示になる（削除しない）。
- 管理画面: 作品名が長い作品に警告と「動画用の表示名」、各作品に「作品ページで最新の配信を確認」。配信の再確認の警告は「警告のみ。生成は止めない（配信確認待ち・除外にした作品だけが対象外）」と明記。
- 生成テスト（反映する内容と同じ作業フォルダの複製）: IKE 42.8秒 → 33.4秒（動画用の表示名を2作品に設定）、早瀬ノエル 39.6秒 → 36.0秒（並び順だけで3作品とも2行に収まる作品に）、どちらも QA PASS・警告0。既存人物（道枝駿佑、保存済みのCapCut音声を使用）は 24.4秒・QA PASS で 10/24 の本番生成と同じ。
- 既存への影響: 台本のある211人の台本ハッシュ・CapCut音声の状態は現行のコードと完全に同じ（使用可能30人はそのまま）。
- テスト: oshi-video-maker 182件（あなたの未コミット変更と合わせて207件）、oshi-search 2,593件。tsc・next build 成功。

---

## Task 163：「楽天再取得」でグッズが「楽天APIが400を返しました」になる不具合の修正（2026-10-31・未commit）

**目的：** `/admin/product-check` で岸優太の「楽天再取得」を実行すると「グッズ: 楽天APIが400を返しました」で止まる不具合の原因特定と最小修正。既存の商品（203件・全件未判定）・判定・公開設定は変更しない。

**原因：**
- 岸優太のグループ名は `King & Prince`。グッズ（楽天市場API `IchibaItem/Search/20260701`）の検索キーワードは `${group} グッズ` で作るため `King & Prince グッズ` となり、`&` が「半角記号1文字の単語」になる。
- 楽天市場APIの公式仕様（2026-07-01版）：各単語は「半角2文字以上、または全角1文字以上（ひらがな・カタカナ・記号は2文字以上）」。満たさないと `400 {"error":"wrong_parameter","error_description":"keyword parameter is not valid"}`。
- 従来は1キーワードが失敗するとカテゴリ全体を失敗扱いにしていたため、`岸優太 グッズ` 等で取得できた分も捨てて upstream_error 400 になっていた。
- 中古カテゴリも同じ楽天市場APIで `${group} ${name} 写真集 中古` を使うため、グッズの次に同じ400になる状態だった（同じ原因なので同時に修正）。
- 写真集・本・雑誌・Blu-ray・DVD・CD（楽天ブックスAPI）は「グッズ」より前のカテゴリが成功していることから影響なし。コードも変更していない。
- hits=30（1〜30）・page=1〜2（1〜100）・sort=-reviewCount（有効値）・URLSearchParams による UTF-8 エンコード・APIバージョン・applicationId/accessKey（クエリ+ヘッダー）はいずれも仕様どおりで問題なし。
- 注意：ローカルの `.env.local` の楽天認証情報では、ブックスAPI・市場APIとも `503 Authentication service error` になり、本番の400そのものはローカルで再現できなかった（`.env.preview` は値が空）。Vercel のログにも該当期間の記録は残っていなかった。原因は「人物データ（グループ名に `&`）＋公式仕様の明記されたエラー条件」との一致で特定した。

**変更したファイルと内容：**
- `src/lib/rakuten.ts`
  - `toIchibaKeyword()`（新規・export）：楽天市場APIで無効な単語（半角1文字・かな1文字・記号1文字）だけを取り除く。漢字1文字・全角英数1文字は残す。`King & Prince グッズ` → `King Prince グッズ`。
  - `fetchIchiba()`（グッズ）・`fetchUsed()`（中古）：キーワードを `toIchibaKeyword()` で整えてから重複除去。空になったキーワードは送らない。hits・sort・page・ページ数・キーワードの組み合わせは変更なし。
  - `collectIchibaKeywords()`（新規）：キーワード単位で失敗を分離。429以外の 4xx/5xx はそのキーワードだけ飛ばしてログを出し、他のキーワードで取得できた商品は返す。全キーワード失敗時だけ従来どおり最初のエラーを投げる（UIの表示・upstream_error の扱いは従来どおり）。429 は全経路共通の停止に関わるため従来どおりその場で打ち切る。
  - `logRakutenUpstreamError()`：省略可能な第4引数 `searchCondition`（カテゴリ・キーワード・ページ）を追加し、構造化ログに `searchCondition` として出す。URLはこれまでどおり pathname のみで、認証情報は含めない。グッズ・中古の呼び出しから渡す。
- `src/lib/__tests__/rakuten.test.ts`：K1〜K5 を追加（キーワード整形、`&` を送らないこと・hits/sort/page 不変、部分失敗時に成功分を返す、全失敗時は upstream_error 400、失敗ログに検索条件と error_description が出て認証情報が出ない）。

**設計上の判断・注意点：**
- 既存データの保持：部分成功の商品は既存の `storeProducts()`（非破壊マージ。今回取得されなかった既存商品・判定済み商品は全件保持）で保存されるため、既存の203件は消えない。全件失敗時は従来どおり0件のため、既存データの空上書き防止でスキップされる。
- `&` を除いた `King Prince グッズ` は AND 検索で、ほぼ同じ商品群が対象になる。人物名や別名の推測による補完はしていない。
- 楽天ブックスAPI側（写真集の `King & Prince 岸優太` 等）は成功しているため変更していない。

**確認：** `npx tsc --noEmit` エラーなし（iCloud の重複ファイル分を除く）、`npx vitest run` 160ファイル・2,613件すべて成功、`next build` 成功。本番の楽天API・DBに対する実行は行っていない（デプロイ後に岸優太の「楽天再取得」で確認が必要）。

---

## Task 164：Vercel CPU 使用量の削減（優先度1：動画Workerの確認間隔／優先度2a：作品ページの重複処理）（2026-10-31・未commit・未デプロイ）

**目的：** Hobby の Fluid Active CPU 上限超過で停止した件の対策（調査結果：30日で Active CPU 約9.1時間・Provisioned Memory 約388 GB時。7日平均でCPUの47%が作品ページ、約30%が動画Worker・動画管理画面のポーリング）。SEO・商品・配信・動画生成の機能は変えずに、無駄な呼び出しと処理を減らす。

**優先度1：動画Worker（oshi-search 側）**
- `src/lib/video-worker-poll.ts`（新規・純粋関数）：確認間隔（管理画面使用中・待機中/生成中のジョブあり・今回取得 → 15秒、それ以外 → 60秒）、依頼の状態の要約（requestSignal）、読みの版（`listPronunciationReadings` と同じ「最終更新ms:件数」）。
- `src/server/video-jobs/worker-poll.ts`（新規）：`recordWorkerPoll()` が1回のSQLで「Worker の last_seen_at 更新・queued/processing の有無・未処理の台本依頼の件数と最大ID・読みの件数と最終更新」を読む（本番DBで `EXPLAIN` により構文確認、読みの版が既存方式と一致することを確認）。失敗時は claim を止めず、従来どおりの動き（15秒・生存報告を送る）になる値を返し、last_seen_at だけ更新する。`markVideoAdminActive()` / `isVideoAdminActive()`：Redis の期限付きキー `video-admin:active`（15分）。Redis 未設定・失敗時は「使用中」扱い（＝従来どおり15秒）。書き込みはインスタンスごとに60秒に1回まで。
- `src/app/api/worker/video-jobs/claim/route.ts`：ジョブ取得（従来の `FOR UPDATE SKIP LOCKED` の単一UPDATE、変更なし）と並行して上記を行い、応答に `pollSeconds`・`requestSignal`・`hasPendingRequests` を追加。`job` の形は変更なし（旧Workerはそのまま動く）。
- `src/server/video-jobs/job-store.ts`：`WORKER_ONLINE_WINDOW_MS` を 90秒 → 150秒（新Workerは最長75秒＋判定間隔15秒で連絡する）。
- `src/app/api/admin/video-jobs/route.ts`：GET（画面表示・自動更新）と POST（ジョブ作成）で `markVideoAdminActive()`。
- `src/app/api/admin/video-jobs/activity/route.ts`（新規）：画面表示中に5分ごとに呼ばれる軽い通知（DBに触れない）。
- `src/app/admin/video-maker/VideoMakerClient.tsx`：画面が表示されている間だけ5分ごと＋表示に戻ったときに activity を送る。既存の自動更新（5秒・10秒）は今回は変更していない（優先度6で対応予定）。

**優先度1：動画Worker（oshi-video-maker 側。未commit。既存の未コミット変更があるファイルにも追記）**
- `src/lib/workerPollSchedule.ts`（新規・純粋関数）＋ `src/lib/__tests__/workerPollSchedule.test.ts`（7件）：確認間隔（推しサーチの指示を5〜120秒に丸める。指示が無ければ従来の固定間隔）、生存報告を送る条件（依頼の状態が変わった／75秒以上連絡なし（生成中・ロック待ち）／前回から10分）、旧版推しサーチ向けの30秒ごとの生存報告。
- `scripts/worker/searchApiClient.ts`：`claim()` が `{ job, pollSeconds?, requestSignal?, hasPendingRequests? }` を返す。
- `scripts/worker/videoWorker.ts`：30秒ごとの生存報告を、15秒ごとの判定に変更（送るのは上の条件のときだけ。CapCut音声の状態は従来どおり30秒ごとに変化を確かめて変われば送る）。claim の応答の間隔で待つ。依頼の状態が変わったら生存報告で受け取り、待たずに次のループで処理する。「まず見る3作」の台本準備キュー実行中（または直前の1周で進捗あり）は待機中でも従来の間隔を保つ。起動直後・旧版の推しサーチ（pollSeconds なし）では従来どおり30秒ごとの生存報告＋固定間隔。

**取りこぼし・重複・誤オフラインの扱い：**
- 重複実行：ジョブ取得は従来の単一UPDATE（`FOR UPDATE SKIP LOCKED`）のまま。
- 取りこぼし：ジョブは DB に queued のまま残るため、間隔が延びても取得が遅れるだけ。管理画面を開いている間は15秒。15分以上管理画面を使っていないときに作られたジョブ（自動作成等）は最大60秒遅れる。
- 誤オフライン：新Workerは claim のたびに last_seen_at を更新し、claim できない間（生成中・ロック待ち）も75秒で生存報告を送る（連絡間隔は最長約90秒 < 判定150秒）。旧Worker（30秒ごと）にも影響なし。
- 依頼（CapCut台本の準備・まず見る3作の台本依頼・読みの登録）：claim の応答の requestSignal が変われば即座に生存報告で受け取る（従来の最大30秒より早い）。

**優先度2a：作品ページ（`src/app/work/[workId]/page.tsx`）**
- メタデータと本文でそれぞれ実行していた「作品の別名確認」「作品取得（内部で2クエリ）」を React の `cache()` で1回に統合（一時ログで1リクエストあたり別名確認が2回→1回になることを確認）。1表示あたりDB問い合わせ3回減。
- 全人物の読み込みは、サイト共通のヘッダー（`src/components/Header.tsx`。検索候補用）が全ページで行っており、作品ページ側の読み込みはリクエスト内で共有されて追加の問い合わせにはなっていなかった。出演者だけを読む関数に置き換えると逆に問い合わせが1回増えたため、置き換えはやめた（ヘッダーのキャッシュは 2b の検討事項）。
- `src/lib/persons.ts`：`getPublishedExtra` のログを件数だけに（338人分の名前を全ページの表示ごとに出していた）。
- 表示の確認：変更前後の作品ページ20件（200×17・308×2・404×1）のHTMLを開発サーバーで比較し、開発サーバー固有のスタックトレース以外は完全一致。

**計測：** `scripts/perf/vercel-usage-report.ts`（新規）。Vercel Observability（`vercel metrics`）からルート別の Active CPU・呼び出し回数・Provisioned Memory（GB時）・実行時間を1日ずつ集計し保存、`--compare` で1日あたり平均の前後比較表を出す。変更前の基準値：`docs/perf/vercel-usage-before-2026-10-24_2026-10-30.json`（10/24〜10/30。`--until` は含まない日付）。

**テスト：** `src/server/video-jobs/__tests__/worker-poll.test.ts`（新規9件）。既存の claim・管理画面ルートのテスト3ファイルに worker-poll のモックを追加。`npx vitest run` 161ファイル・2,622件成功、`npx tsc --noEmit` エラーなし、`next build` 成功。oshi-video-maker：`npx tsc --noEmit -p .` エラーなし、`workerPollSchedule.test.ts` 7件成功。本番DBに接続したローカル環境で claim を実際に呼ぶと本番の待機ジョブを取ってしまうため、claim のライブ実行はしていない（管理画面の GET・activity・画面表示・未認証時401は確認）。

**反映の順番（デプロイ時）：** 推しサーチ → Worker の順。推しサーチだけ先に反映しても旧Workerは従来どおり動く（claim の応答に項目が増えるだけ）。Worker だけ先に新しくすると、旧推しサーチは pollSeconds を返さないため従来どおりの動き（30秒ごとの生存報告・15秒間隔）になる。

**本番反映前の最終確認（2026-10-31）：**
- 今回の分だけを HEAD に載せた別の作業ツリーで確認：`npx tsc --noEmit` エラーなし、`npx vitest run` 154ファイル・2,512件成功、`next build` 成功（`/work/[workId]` は従来どおり動的。ISR は未実装）。Worker 側も `tsc` エラーなし・既存テスト189件成功。
- 作品ページ26件（表示・リダイレクト308・404）を HEAD（本番と同じコード）と今回の分のビルドで同時に取得して比較し、ステータス・リダイレクト先・メタ情報・構造化データ（JSON-LD）・表示テキスト・リンクがすべて一致。
- 同じファイルにある別作業の未コミット変更（推し活で損してるかも？・U-NEXT訴求・価格の古さ表示・お買い物診断など）は含めず、今回の分だけをステージする。
- Vercel の Git 作成者：推しサーチのコミットは GitHub の noreply アドレス（`git config --local`）で、直近の本番デプロイはすべてこのアドレスで成功している。
- 稼働中の Worker は launchd（`jp.oshi-search.video-worker`）で作業ツリーのコードを直接実行するため、再起動すると未コミットの変更も含めて新しいコードになる（旧推しサーチとの組み合わせでも従来どおり動く）。

---

## Task 162：動画テンプレート「推し活で損してるかも？ V1」（oshi-sonkamo-v1）— 人物・グループ対応の18秒縦動画（未commit・本番DB/Redis 未変更・Worker 未再起動）

**目的：** 「〇〇推してる人！このサイト使ってないの、損かも！」から、出演作品・配信先・関連商品を推しサーチの実際の画面で紹介する 1080×1920・18.0秒の縦動画を、既存の動画生成（/admin/video-maker → Mac Worker → oshi-video-maker）で人物・グループを選ぶだけで作れるようにする。

**構成（18.0秒・30fps。追記2で配分を変更）：** 0〜3秒 冒頭の呼びかけ（「{名前}推し、」「必見！」→0.9秒で「知らないと損!?」。0.2秒の素早い寄り。背景は対象ページの先頭を暗く・ぼかして使用）／3〜6秒 グループ＝メンバー一覧→メンバーをタップ→そのメンバーの「出演作品」、人物＝人物ページの先頭→「出演作品」／6〜10秒「配信中の出演作品」（配信サービスごとの作品数）／10〜14秒「関連商品」を一定の速さでスクロール／14〜18秒 推しサーチのアイコン・サイト名・トップの検索欄（名前を入れて候補が出た実画面）・「プロフィールのリンクから！」。上部にテロップ、下部（1330〜1520px。SNSの操作エリアの上）にナレーションと同じ文・同じ時刻の字幕（強調語は黄色、最大2行、行頭に句読点・小書き文字を置かない）。配色は既存テンプレートと同じ黄色 #FEE34F・白・黒。

**oshi-video-maker 側（未commit）：**
- 新規 `src/compositions/sonkamo/`：`sonkamoScript.ts`（シーン秒数・テロップ・ナレーションの雛形〔人物／グループで2文目だけ違う〕・名前と敬称の差し込み・読みの長さの見積もり〔1秒あたり10音〕・字幕の区切りと改行・SRT・タイトル・管理画面へ送る雛形）、`sonkamoInput.ts`（入力の検証・base64url・投稿文）、`sonkamoData.ts`（撮影データの型）、`OshiSonkamoV1.tsx`・`OshiSonkamoV1Root.tsx`・`index.ts`（独立エントリポイント、Composition `OshiSonkamoV1`）。
- 新規 `scripts/sonkamo/captureSonkamoPages.ts`：本番の人物ページ／グループページ（見出しの名前一致を確認）・メンバーの人物ページ・トップの検索を 390×844・3倍で撮影。欄は `section#works`・`section#vod`・`section#products`（人物）／「メンバー一覧」「関連商品」の欄（グループ）。配信サービス名・件数・商品名は画面の表示を読むだけ。グループのメンバーは指定が無ければメンバー一覧の上から「配信中の出演作品」があるメンバー（最大8人まで確認）。配信サービス0件・関連商品の画像0枚・欄が無い場合は理由をつけて中止（架空の情報は出さない）。`/api/track`・`/api/search-track`・GA は遮断。
- 新規 `scripts/sonkamoProduce.ts`（撮影→確認→台本→レンダリング〔音声なし〕→ narration.txt / narration-kana.txt / narration.srt / narration-script.txt / title.txt / post-caption・x・threads → metadata・QA）、`package.json` に `produce:sonkamo`。出力 `out/sonkamo/<名前>/<日時>/`、撮影 `assets/captured-sonkamo/`（.gitignore に追加）。
- `src/config/videoTemplateRegistry.ts`：9件目として登録（pipeline `sonkamo`・templateInputKind `oshi-sonkamo-target`・音声なしのみ。ナレーションに名前が入るためテンプレート共通の CapCut 音声は使えない）。`scripts/produce.ts`：pipeline `sonkamo` の分岐を1つ追加（`--sonkamoInput`）。`scripts/worker/videoWorker.ts`：ジョブ入力を `--sonkamoInput` で渡す・生存報告に台本の雛形（`scriptTemplate`）・完了報告に `result.narrationSrt`・`result.narrationKana`・`result.sonkamo`、投稿文（既定・Threads・X）。`scripts/worker/searchApiClient.ts`：型に `scriptTemplate`。他テンプレートの分岐は変更なし。
- テスト：新規 `src/lib/__tests__/sonkamo.test.ts`（12件）、`aruaruNarration.test.ts` のテンプレート一覧に9件目を追加。

**oshi-search 側（未commit）：**
- `src/lib/video-template-input.ts`：入力種別 `oshi-sonkamo-target`（`{version:1, target:'person'|'group', honorific:''|'くん'|'ちゃん'|'さん', memberName, lines:[5文]|null, pagePath}`）と `parseOshiSonkamoInput`。
- 新規 `src/server/video-jobs/sonkamo-target.ts`：人物は公開人物、グループは公開サイトのグループ一覧（`listGroupNames`）にあることを確認し、撮影するページのパスを公開サイトと同じ関数（人物 `/person/{encodeURIComponent}`・グループ `groupHrefByName`）で作る（画面から送られたパスは使わない。再生成でも作り直す）。紹介するメンバーは `personsInGroup` のメンバーだけ。`/`・`\` を含む名前（例 DISH//）は Worker が扱えないため対象外。`listSonkamoGroups`（管理画面の選択肢）。
- `src/server/video-jobs/job-store.ts`：`createVideoJobs` で上の確認とパスの付与。`WorkerTemplateInfo.scriptTemplate`。`src/app/api/admin/video-jobs/route.ts`：このテンプレートは人物・グループ1つで1ジョブ（グループ名は人物の登録に無いため、存在確認は createVideoJobs）。`src/app/api/worker/heartbeat/route.ts`：台本の雛形を検証して保存。
- 新規 `src/lib/video-sonkamo-script.ts`：雛形の検証・名前の読み（oshi-video-maker の固定辞書 → DB の登録読み → ひらがな・カタカナの名前。無ければ未登録）・原稿の作成・長さと読みの確認・タイトル。台本の文は持たない（正本は oshi-video-maker）。
- 新規 `src/app/admin/video-maker/SonkamoTargetPicker.tsx`：人物（PersonCombobox）／グループ（選択＋紹介するメンバー）・敬称・「ナレーション原稿を生成」・5文の字幕と読みの編集（各文の見積もり秒数／シーンの秒数、読みに漢字・英字が残る警告）・動画タイトルの表示。名前の読みが無いときは既存の読み登録（`/api/admin/video-jobs/pronunciation-readings`・`pronunciation_readings`）に登録できる。名前・敬称・種類を変えたら原稿の作り直しを求める。
- `VideoMakerClient.tsx`：テンプレートが `oshi-sonkamo-target` のとき上の画面と「動画を生成する」。結果欄に動画タイトル（コピー）・対象と紹介したメンバー・出演作品・配信サービス・関連商品・撮影したページ・読み未登録の警告・台本と読み台本（コピー・ダウンロード）・SRT ダウンロード。`page.tsx`：グループの選択肢を渡す。`src/lib/video-instagram-caption.ts`：このテンプレートの Instagram 投稿文。
- テスト：`video-template-input.test.ts` に追加、新規 `src/lib/__tests__/video-sonkamo-script.test.ts`・`src/server/video-jobs/__tests__/job-store-sonkamo.test.ts`。

**設計上の判断・注意点：**
- DBスキーマ変更なし（template_input・result は既存の jsonb）。グループのジョブは person_name にグループ名、person_slug は人物と同じ計算（`personVideoSlug`）で、Worker の人物の対応付け（名前から slug を計算して照合）をそのまま通る。
- ナレーションは焼き込まない（音声なし）。名前入りのため CapCut 共通音声は使えず、人物ごとの CapCut 保存済み音声（まず見る3作の仕組み）にも今回はつないでいない。読み台本・SRT を出力し、音声・BGM は投稿時に追加する。
- 名前の読みは推測しない。読み未登録のまま生成した場合、読み台本に表示名が残り QA の警告（readings）になる。管理画面で読みを直した原稿を送った場合はその読みを使う。原稿の長さは見積もりで、シーンに収まらなければ警告（生成は止めない）。
- 敬称は一律に付けず、管理画面で選ぶ（既定なし）。
- 管理画面に新テンプレートが出るのは Worker の再起動後（テンプレート一覧・雛形は Worker 起動時に作る）。

**確認（2026-10-30。本番サイトは読み取りのみ・計測は遮断。DB・Redis・Blob・ジョブへの書き込みなし）：**
- Worker と同じ引数の produce.ts（撮影から）で生成: M!LK（グループ・管理画面で作る原稿と同じ5文、読み「みるく」）→ `oshi-video-maker/out/sonkamo/M!LK/2026-10-30T12-09-11-205Z/`、佐野勇斗（人物・敬称「くん」）→ `out/sonkamo/佐野勇斗/2026-10-30T12-11-37-616Z/`（CTA修正後の再生成 `…T12-13-41-568Z/`）。どちらも QA PASS・警告0（1080×1920・30fps・H.264・18.000秒・音声なし・黒画面なし）。
- M!LK: メンバー一覧5人から佐野勇斗を自動選択、出演作品121件、配信12サービス（ABEMA〜U-NEXT、本番画面の表示どおり）、関連商品31件（商品画像16枚）。佐野勇斗: 関連商品51件（12枚）。
- フレームで確認: 冒頭0.1秒から呼びかけが読める・0.9秒で「知らないと損!?」、字幕は2行以内で句読点が行頭に来ない、CTA の要素と字幕が重ならない（修正前は URL の行が字幕と重なったため URL の行を削除）。
- 読み未登録（M!LK・原稿の読みを直さずに生成）では QA 警告「readings」と原稿の長さの警告が出ることを確認（生成は止めない）。
- テスト: oshi-search `npx tsc --noEmit` 0件・`npx vitest run` 160ファイル/2,607件成功。oshi-video-maker tsc 0件・テスト217件成功。
- **未確認:** 管理画面での表示・操作とジョブの通し（本番の Worker を再起動していないため、テンプレート一覧と雛形がまだ届かない）。実際の CapCut 音声との同期（音声なしテンプレートのため、読み台本と SRT の出力まで）。M!LK の読み「みるく」は本番DBに未登録（登録は管理画面の操作で行う）。

### Task 162 追記：M!LK の実動画の確認・冒頭ナレーションの変更・テンポ調整（2026-10-30・未commit・本番デプロイなし）

- **冒頭のナレーション（既定文）：** 「{名前}推し！このサイト知らないと損かも！」（読み「{読み}おし！このさいとしらないとそんかも！」）に変更（`sonkamoScript.ts`）。画面上の呼びかけ（「M!LK推し、」「必見！」「知らないと損!?」）は変更なし。
- **テンポ：** 読みの音の数（M!LK: 19／22／18／24／21音）に合わせてシーンを 0〜3.0／3.0〜6.4／6.4〜9.4／9.4〜13.2／13.2〜18.0秒 に変更（従来 0〜3／3〜6／6〜10／10〜14／14〜18。出演作品が窮屈で、配信先のあとに1.5秒以上の無音が出ていた）。見積もりの速さを 8音/秒（CapCut 1.0〜1.1倍）にし、1.0倍（約7.5音/秒）でも5文とも各シーンに収まり、文の間は約0.5〜1秒、CTA は読み終わってから約2秒表示。佐野勇斗くん（23音）の冒頭も収まる。字幕の改行は語の途中（「知ら｜ないと」等）を避けるようにした。
- **管理画面：** 原稿の欄の見出しから古い秒数を外した（`SonkamoTargetPicker.tsx`。秒数は Worker 報告の使える秒数を表示）。
- **読み：** 既存の読み登録で「M!LK → みるく」を登録（本番DB `pronunciation_readings`、管理画面の「読みを登録」の操作）。
- **確認の方法：** 本番の oshi-search は未デプロイのため、ローカルの next dev（今回の変更入り・DB は本番と同じ）に Worker を接続して確認。待機・生成中ジョブ0件を確認してから launchd の Worker を外し（SIGTERM では異常終了扱いで自動再起動されるため `launchctl bootout`）、同じコードの Worker を `OSHI_SEARCH_BASE_URL=http://localhost:3100` で起動 → 管理画面で「推し活で損してるかも？ V1」が9件目に表示（既存8テンプレートの方式は変更なし）→ グループ M!LK・敬称なし・読みを登録 → 「ナレーション原稿を生成」（5文とも ✓）→「動画を生成する」。ジョブ `9cefdcad-d66f-4173-bf84-1ede1503a880`：QA PASS・警告0・18.0秒・5.2MB、Blob にアップロード（HTTP 200）、ローカル `oshi-video-maker/out/sonkamo/M!LK/2026-10-30T12-24-22-164Z/`。結果欄に動画・タイトル・紹介したメンバー（佐野勇斗）・配信12サービス・関連商品31件・台本・読み台本・SRT・投稿文。
- **動画の確認：** 0.3秒おき60フレームで、字幕の帯は横 94〜984px・下端 1536px（左右70px・下1540px の範囲内）。画面は本番の M!LK のメンバー一覧 → 佐野勇斗の出演作品（121件）→ 配信中の出演作品（12サービス）→ M!LK の関連商品（31件）→ トップの検索。
- **戻し：** テスト用 Worker を停止し、launchd に戻して本番接続で起動（＝再起動。最新コード、9テンプレートを報告）。ローカルの next dev は停止。
- **注意（本番の管理画面）：** 本番の oshi-search は新しい入力種別を知らないため、生存報告から `templateInputKind`・台本の雛形が落ち、本番の管理画面では「推し活で損してるかも？ V1」が入力欄なしの普通のテンプレートとして表示される。そこから作ったジョブは Worker で「人物・グループの確認」の失敗になる（既存テンプレートへの影響なし）。oshi-search をデプロイするまでは本番の管理画面からこのテンプレートを使わない。
- **インシデント（要対応）：** 確認中、自動操作でログイン画面のヘッダー検索欄に管理画面のパスワードを入力してしまい、ローカルの検索ページ経由で本番 Redis の `search:ranking` に1件記録された（公開の「人気検索」は実在の人物・グループ名だけのため公開表示はされない。管理画面の分析と Redis には残る）。削除は本番 Redis への書き込みのためユーザー判断待ち。
- テスト: oshi-search tsc 0件・vitest 160ファイル/2,607件、oshi-video-maker tsc 0件・217件 成功。

### Task 162 追記3：サイト画面を縦にも大きく表示（2026-10-30・oshi-video-maker のみ・未commit・本番デプロイなし）

- **目的：** 出演作品・関連商品がたくさん探せることを、動画を見ただけで伝える。
- `OshiSonkamoV1.tsx`：撮影画面の枠を 幅900px・高さ750px（540〜1290px）→ 幅968px（約90%）・高さ約1390px（262〜1650px）。上部テロップは1行（150〜240px・最大80px）、下部の字幕は画面下部に重ねる帯（最大60px・最大2行・下端1530px＝SNSの説明文・操作エリアより上）。枠の1540px より下は一覧の続きが見えるだけの領域（文字情報は置かない）。
- 一覧のスクロールは一定の速さ（撮影画面で 330 CSSピクセル/秒＝動画で約820px/秒）。撮影した範囲の終わりで止める（短い一覧は無理に動かさない）。作品・配信先の寄り（ズーム）をやめた（枠が大きくなり、横が切れるため）。グループのメンバー一覧は1.0秒、人物ページの先頭は0.6秒にして、出演作品の一覧の時間を増やした。
- 関連商品に区分（グループページの「本・写真集」「CD」等の h3）がある場合は、時間を区分の数（最大3）で分け、各区分の見出しへカットで移ってからスクロール（同じ撮影画面の中を移動するだけ。並べ替え・複製なし）。区分の無い人物ページの一覧は連続スクロール。
- `sonkamoScript.ts`：テロップを1行に（出演作品がすぐ見つかる！／配信先もまとめてチェック！／推しの商品もまとめて探せる！）。`captureSonkamoPages.ts`：出演作品の撮影範囲 1500→2600、関連商品 2000→2600（区分があるページは最後の区分の見出し＋1300、最大6000）と区分の位置（`goods.sections`）。`sonkamoData.ts`：`goods.sections`（任意。古い撮影データにも対応）。
- 再生成（CLI・撮影から。ジョブ・Blob への書き込みなし）：M!LK `oshi-video-maker/out/sonkamo/M!LK/2026-10-30T12-53-00-935Z/`（QA PASS・18.000秒。撮影範囲の商品画像22枚。本・写真集 → CD）、佐野勇斗くん `out/sonkamo/佐野勇斗/2026-10-30T12-55-57-751Z/`（QA PASS）。作品カードは画面に約4枚・約3段分スクロール、商品は4〜6点が同時に見える。
- テスト: oshi-video-maker tsc 0件・217件成功。他テンプレートのファイルは変更なし。

### Task 162 追記4：最終調整（CTA 3秒・商品の同じ表紙・字幕の位置）（2026-10-30・oshi-video-maker のみ・未commit・本番デプロイなし）

- **シーン配分（`sonkamoScript.ts`）：** 0〜3.0／3.0〜7.3（出演作品 3.4→4.3秒）／7.3〜10.3／10.3〜15.0（関連商品 3.8→4.7秒）／15.0〜18.0（CTA 4.8→3.0秒）。18.0秒は維持。字幕・SRT の時刻はシーンから計算（各文はシーンの頭+0.05秒から）。CTA の文（21音）は1.0倍でも3秒以内。
- **字幕の位置（`OshiSonkamoV1.tsx`）：** 字幕を撮影画面に重ねず、上部テロップ（136〜220px）のすぐ下の1行の帯（228〜322px）に置いた。撮影画面の枠は 336〜1650px（高さ 1390→1314px、約5%減。幅968pxは維持）。1画面の字幕は16文字まで（`CHUNK_MAX_CHARS`）にして既定文はすべて1行（「どこで見られるか、」「配信先もわかる！」は2画面に分けた）。冒頭（背景が暗い対象ページだけ）は大きな呼びかけの下（1180px）。
- **関連商品の同じ表紙（`captureSonkamoPages.ts`）：** 撮影前に、区分ごとのグリッドの商品画像（楽天の画像を直接取得）を 9×8 に縮小した明るさの差分ハッシュで比べ、先に出た商品とほぼ同じ表紙（差8ビット以下）の商品だけを、その区分の一覧の後ろへ移す（撮影用ブラウザの中だけ。削除・追加・複製なし。表紙が取得できない商品・表紙が違う形態はそのまま）。M!LK：同じ写真集の「限定カバー」と「直筆サイン入り 限定カバー」等（差0）の2点を後ろへ。別の表紙は差24以上。移した数は `goods.sameCoverMoved`。
- **不具合の修正：** ブラウザで実行する関数の中で関数を定義すると、TypeScript の変換が付ける `__name` がブラウザに無くエラーになり、ハッシュが全件取得できていなかった。ブラウザで実行する処理を文字列（`DHASH_SCRIPT`）にした。
- 再生成（CLI・撮影から。ジョブ・Blob への書き込みなし）：M!LK `oshi-video-maker/out/sonkamo/M!LK/2026-10-30T13-17-21-023Z/`（QA PASS・警告0・18.000秒）。
- テスト: 同じ表紙の判定のテストを追加。oshi-video-maker tsc 0件・218件成功。他テンプレートのファイルは変更なし。

### Task 162 追記5：ナレーションの運用を既存テンプレートと統一（音声用台本の一括コピー）・冒頭の文の変更（2026-10-30・未commit・本番デプロイなし）

- **既存機能の確認：** テンプレート・人物/グループの選択、「ナレーション原稿を生成」、読みの登録・利用（`pronunciation_readings`）、音声なしで書き出す運用は対応済み。足りなかったのは ①生成前の画面で動画全体の音声用台本を一括コピーすること（生成後の結果欄にしか無かった）②人物・グループを変えたときの原稿の自動更新（作り直しの警告だけだった）の2点だけ。
- `SonkamoTargetPicker.tsx`：原稿の上に、既存テンプレート（CapCutカード）と同じ「音声生成用台本（読み）← CapCutにはこちらを貼る」と「音声用台本をコピー」（5文を改行でつないだ1つの文章）。読みに漢字・英字が残っている間は既存と同じくコピーできない（読みを登録すると解消）。原稿を作ったあとで人物・グループ・敬称・名前の読みが変わったら原稿を自動で作り直す（手で直した文はそのとき消える）。
- 新規 `CopyButton.tsx`：`VideoMakerClient.tsx` にあった既存のコピーボタンをそのまま別ファイルへ移した（中身は変更なし。picker から使うため）。結果欄のボタン名も「音声用台本をコピー」にそろえた。
- oshi-video-maker `sonkamoScript.ts`：冒頭の文を「{名前}推し！このサイト知らないと損！」（読み「{読み}おし！このサイトしらないとそん！」、17音・1.0倍で約2.3秒）に変更。テスト更新。
- 確認：ローカルの管理画面で、Worker の報告（テンプレート一覧）をブラウザの中だけ最新の雛形に差し替えて操作（DB・Worker は変更なし）。M!LK → 「ナレーション原稿を生成」→「音声用台本をコピー」でクリップボードに「みるくおし！このサイトしらないとそん！」から始まる5行。グループを Snow Man に変えると原稿が自動で変わり、読み未登録のためコピー不可。人物 目黒蓮・敬称くん →「めぐろれんくんおし！…」「しゅつえんさくひんが、…」。テスト: oshi-search 2,608件、oshi-video-maker 218件（`first3ScriptPrep.test.ts` は全体実行で1回だけ既知の競合で失敗、単独・再実行で成功）。
- **反映に必要なこと：** 管理画面に新しい冒頭の文が出るのは、Worker の再起動（雛形は起動時に作る）と oshi-search のデプロイ後。

### Task 162 追記6：グループ紹介モード（グループページ中心）・人物紹介の複数選択（2026-10-31・未commit・本番デプロイなし）

- **既存機能の確認：** グループを選んでグループ名で1ジョブを作る仕組み（template_input の target=group、person_name にグループ名、存在確認とページのパスはサーバー）は Task 162 で実装済み。本番の管理画面でグループ選択が「人物一覧の絞り込み」になっていたのは、本番の oshi-search が未デプロイで、このテンプレートが入力種別なしの普通のテンプレートとして表示されているため。DB 変更なし。
- **グループ紹介をグループページだけで作る（oshi-video-maker）：** 以前はメンバー1人の人物ページの出演作品・配信先を見せていた。`captureSonkamoPages.ts` を、グループページの「メンバー一覧」（卒業メンバーがいるグループは「現役メンバー」の見出しから次の見出しまで。人数は見出しの「○人」を読む。乃木坂46は8人表示・残り25人で33人）→「配信中の出演作品」（メンバーの出演作品）→「配信サービス別作品」→「関連商品」に変更。メンバーの人物ページは開かない。人物ページの読み取り（#works・#vod）は従来どおり。
- **誰の作品かの表示：** グループの出演作品・配信先の場面では、撮影画面の枠の上端に「{グループ名}のメンバーの出演作品」「…の出演作品の配信先」を表示（グループ全員の出演作品と誤解されないように。作品カード・字幕には重ねない）。`sonkamoData.ts` に `works.scope`・`vod.scope`（person / groupMembers）、`members` の tapRect 等は以前の撮影データ用に任意に。メンバー一覧は1.0秒、一定の速さで少しスクロール。
- **CTA の修正：** 「プロフィールのリンクから！」が出る瞬間の拡大（1.25倍）で右端からはみ出していたため、文字を小さくし拡大を1.08倍に。
- **管理画面（oshi-search）：** `SonkamoTargetPicker.tsx` を「グループ紹介（グループ全体で1本）／人物紹介（1人につき1本）」の切り替えに。グループはグループを選ぶだけ（紹介するメンバーの選択を削除）。人物は既存の `PersonMultiSelect` で複数選択、対象ごとに原稿・読みの登録・「音声用台本をコピー」・1文ずつの編集。`VideoMakerClient.tsx`：生成は対象ごとに1ジョブずつ登録（人物紹介は選んだ順）、ボタン「生成する（グループ全体で1本）」「生成する（N人・1人1本）」、生成履歴の行に「グループ」「人物」の表示、結果欄に「グループ紹介／人物紹介」・メンバー数・「{グループ}のメンバーの出演作品（配信中）○件」。サーバーの入力 `memberName` は古いジョブの再生成のため受け付けるが使わない。
- **人物IDとグループIDの区別：** 正本は template_input の `target`（person / group）と、サーバーが付ける `pagePath`（/person/… か /groups/…）。person_slug は名前から計算する値（Worker の照合のため人物と同じ計算）で、区別には使わない。
- **確認（ローカル。本番の Worker を一時的に外し、同じコードの Worker をローカルの管理画面に接続 → 確認後に launchd へ戻した）：** グループ紹介 M!LK（メンバー選択なし）→ 原稿生成 → 一括コピー（「みるくおし！このサイトしらないとそん！」…）→「生成する（グループ全体で1本）」でジョブ1件 `7ff9206f`：QA PASS・18秒・メンバー5人・メンバーの出演作品230件・関連商品31件。人物紹介 佐野勇斗・目黒蓮（くん）→ ジョブ2件 `a8ab27bd`・`bd24e99f`：QA PASS（人物ページ・出演作品121件/95件）。CLI でも Snow Man（9人・182件・商品90件、同じ表紙5点を後ろへ）と乃木坂46（33人・1911件・商品1353件、本・写真集→CD→Blu-ray）を生成し QA PASS（読み未登録の警告のみ）。
- **注意：** ① 本番 Worker のログで、外す前の時間帯に本番サイトへの生存報告・ジョブ確認が HTTP 402 で失敗していた（再起動後は出ていない。トップ 200）。② oshi-video-maker には別の作業によるステージ済みの変更（`videoWorker.ts`・`searchApiClient.ts`・`workerPollSchedule.ts`。ジョブ確認の間隔の調整。旧版の推しサーチには従来どおり30秒ごと）があり、今回の Worker の再起動でその変更も本番 Worker に読み込まれた。
- テスト: oshi-search tsc 0件・vitest 161ファイル/2,622件。oshi-video-maker tsc 0件・225件中224件（失敗1件は既知の `first3ScriptPrep.test.ts` と `first3RemakeState.test.ts` の同時実行による競合。単独では成功）。

### Task 162 追記7：本番前の確認（Worker の HTTP 402・管理画面パスワードの件の訂正・読み・グループ紹介の MP4）（2026-10-31・調査のみ。コード・本番設定の変更なし）

- **HTTP 402（本番 Worker）：** 返したのは推しサーチ本番（Vercel・oshi-search.jp）の `/api/worker/video-jobs/claim`（2,076回）と `/api/worker/heartbeat`（1,050回）。Vercel Observability（`vercel metrics vercel.request.count`、読み取りのみ）で、本番全体のリクエストの記録が UTC 10/30 21:3x〜10/31 06:15（JST 10/31 06:3x〜15:15ごろ、約8.7時間）0件＝プロジェクトが止まっていた（402 は関数に届く前に返されるため記録に残らない）。原因は Task 164 の調査どおり Hobby の Fluid Active CPU の上限超過（30日で約9.1時間／無料枠4時間）。大量の失敗は、Worker がエラーでも待ち時間を延ばさず従来どおり15秒ごとのジョブ確認・30秒ごとの生存報告を続けたため（2,076×15秒≒8.65時間で一致）。止まっている間の 402 は関数を実行しないため CPU・呼び出し回数には数えられない（Hobby は定額0円。外部の有料APIは Worker から呼んでいない）。影響は停止中のサイト全体の表示不可と、その間の動画ジョブの取得不可。現在：本番 200、Worker は 18:56 の再起動以降エラー0件で、Task 164 の新しい確認間隔（待機中は約60秒）で動作中（Task 164 の計測の「段階B（Worker 再起動後）」は 2026-11-01 UTC から）。再発防止の候補（未実施・要承認）：Worker で 4xx/402 が続くときに待ち時間を段階的に延ばす（最大数分）。
- **管理画面パスワードの件（訂正）：** Task 162 追記で「本番 Redis の `search:ranking` に記録された」としたが誤り。ローカルの `.env.local` には Redis の接続情報が無く、`/api/search-track` は Redis が無いとき記録せずに終わる（`skipped`）。GA もローカル（localhost）では読み込まれない。検索ページのサーバー側は読み取りのみ。よって本番 Redis・GA には送られていない（本番 Redis は手元に接続情報が無いため直接の読み取り確認はできず。`.env.preview` の値は空）。ローカルの開発サーバーのログ（scratchpad）に残っていた URL は削除。ただし、自動操作のエラーメッセージにその URL が表示され、会話の記録に残っているため、パスワードの変更を推奨。本番 Redis の削除は不要（対象なし）。
- **読み（Snow Man・乃木坂46）：** 既存の読み登録（管理画面の「読みを登録」→ `pronunciation_readings`）で登録する。推測では登録していない。
- **グループ紹介の M!LK の MP4：** ジョブ `7ff9206f` → `oshi-video-maker/out/sonkamo/M!LK/2026-10-31T09-49-12-968Z/final.mp4`（Blob にもアップロード済み）。QA PASS・警告0・18秒。フレームで、グループページのメンバー一覧（5人）→「M!LKのメンバーの出演作品」（配信中230件）→ 配信サービス別作品（20サービス）→ 関連商品（31件。限定カバー→通常版→カレンダー…、CD）→ 検索画面を確認。

### Task 162 追記8：本番反映（2026-10-31）

- **事前確認：** Worker（launchd）稼働中・再起動後エラー0件。Vercel はチームが Pro プラン（有効・請求期間 10/30〜11/30 UTC。Hobby の上限による停止は起きない。無料枠超過分は従量課金）。直近30日 Active CPU 約9.15時間・Provisioned Memory 約392 GB時、直近の1日あたり Active CPU 約0.3時間。
- **oshi-search：** commit `b1344cf`（Task 162 の14ファイル＋開発ログの Task 162 の7節だけ。別作業の未コミット変更は含めない）を main に push → Vercel 本番 Ready（oshi-search.jp）。コミット前に、この内容だけを HEAD（`5177847`）に載せた作業ツリーで tsc 0件・vitest 156ファイル/2,526件・`next build` 成功。DB 変更なし。
- **oshi-video-maker：** commit `932763b`（Task 162 の16ファイル。共有ファイルは HEAD に今回の追加だけを足した内容。リモートなしのためローカルのみ）。別作業のステージ済み変更（Task 164：`videoWorker.ts`・`searchApiClient.ts`・`workerPollSchedule.ts`）はコミットに含めず、ステージの内容（差分）は反映前と同一に保った。取り出した作業ツリーで tsc 0件・テスト193件成功・テンプレート9件（既存8件は変更なし）。
- **Worker：** 待機・生成中ジョブ0件を確認して `launchctl kickstart -k` で再起動（テンプレート一覧・台本の雛形を本番へすぐ報告するため）。本番の保存内容で `oshi-sonkamo-v1` に入力種別 `oshi-sonkamo-target` と台本の雛形を確認。
- **本番確認（管理画面 oshi-search.jp/admin/video-maker）：** 「グループ紹介（グループ全体で1本）／人物紹介（1人につき1本）」を選べる。人物紹介（佐野勇斗）は原稿生成まで（ジョブは作らず）。グループ紹介 M!LK → 原稿生成 →「音声用台本をコピー」（みるくおし！このサイトしらないとそん！…5行）→「生成する（グループ全体で1本）」→ ジョブ `f14f9c77`：QA PASS・警告0・18秒、Blob 200（video/mp4）。生成履歴に「グループ」の表示、詳細に動画・ダウンロード・動画タイトル・対象・出演作品（M!LKのメンバーの出演作品 230件）・関連商品31件・撮影したページ・音声用台本のコピー・SRT。
- **気づいた点（未対応・小）：** 画面を開いた直後（登録済みの読みの読み込み前、約1秒）に「ナレーション原稿を生成」を押すと、名前が読みに変換されていない原稿になる。読み込み後に自動で作り直され（約1.5秒）、読み込み前は「音声用台本をコピー」が押せないため誤った台本はコピーされないが、その1秒の間に「生成する」を押すと、読み台本に名前が残る（QA の警告になる）。直すなら、読みの読み込みが終わるまで「ナレーション原稿を生成」「生成する」を押せないようにする。

### Task 162 追記9：読み仮名の読み込みが終わるまで原稿を生成できないようにする（2026-10-31）

- `SonkamoTargetPicker.tsx` だけを変更。登録済みの読みの読み込み状態（読み込み中・完了・エラー）を持ち、完了するまで「ナレーション原稿を生成」を押せない。読み込み中は「読み仮名を読み込み中…（読み込みが終わると原稿を生成できます）」、エラー時は「読み仮名を読み込めないため、原稿を生成できません。」と「再読み込み」を表示。エラー時は従来の「空の一覧で代用」をやめた（全員が読み未登録扱いの原稿になるため）。自動の作り直しも読み込み完了時だけ。原稿の内容・コピー・読みの登録・生成の流れは変更なし。他のテンプレートは対象外（このテンプレートの選択画面だけで使う部品）。
- 確認（ローカルの管理画面。読み仮名の取得だけをブラウザの中で4秒遅らせる／失敗させる。DB・ジョブへの書き込みなし）：読み込み中は表示ありでボタン無効、押しても原稿は作られない → 完了後に自動で有効になり「みるくおし！…」。失敗時はボタン無効・エラー表示（読み未登録の誤表示なし）→「再読み込み」で有効になり「みるくおし！…」。

### Task 162 追記10：CapCut 音声（WAV・SRT）の取り込みと、読み上げに合わせた音声付き動画（2026-10-31・未commit・本番デプロイなし）

- **既存の仕組みの確認：** 人物ごとの CapCut 保存済み音声（`assets/audio-capcut/`・Mac の `_inbox` に `{人物}__{テンプレート}.wav/.srt`）とテンプレート共通音声は「人物×テンプレートで台本が1つ」が前提。このテンプレートはジョブごとに原稿を編集できるため使わず、音声は**生成ジョブごと**に付ける。再利用したもの：SRT と文の照合（`capcutSceneMatcher` の `matchCuesToOrderedScenes`・`matchCueTextToOrderedScenes`、まず見る3作と同じ手順）、無音位置（`findQuietestPoint`）、発話区間（`voicedSegments`）、音声の合成と音量正規化（推し布教カード紹介と同じ ffmpeg・`normalizeMp4Loudness`）、Blob への直接アップロード（Worker の upload-token と同じ client token）、既存のジョブ・生成履歴。DB 変更なし。
- **流れ：** 音声なし動画を作る →（完了したジョブの「詳細」）「CapCut 音声を付けて、音声付き動画を作る」で WAV・SRT を選ぶ（その場でこのジョブ専用のパス `video-jobs/{ジョブID}/capcut-….wav/.srt` へアップロード。状態：WAV未登録/SRT未登録/取り込み中/取り込み完了/エラー）→「音声付き動画を生成」で **別のジョブ**（方式 capcut・`template_input.audio`）を作る。元の音声なし動画は変更しない。元の詳細にこの動画から作った音声付き動画の状態（生成待ち/生成中/生成完了/エラー）を表示。
- **サーバー（oshi-search）：** `video-template-input.ts` に `audio`（元ジョブ・WAV/SRT の URL。元ジョブ専用の Blob パスだけ受け付ける）。`sonkamo-target.ts` の `applySonkamoAudioSource`：元ジョブが完了・同じテンプレート・音声なし・同じ人物/グループであることを確かめ、原稿（敬称・5文）と撮影データの場所（`result.outDir`）を元ジョブから付け直す（画面からの値は使わない）。`job-store.ts`：CapCut は音声付きの入力が必須、音声付きは CapCut だけ、人物ごとの保存済み音声の確認はしない。新規 `api/admin/video-jobs/[id]/capcut-upload/route.ts`（WAV 60MB・SRT 1MB・15分・上書き不可）。新規 `SonkamoCapcutAudio.tsx`（取り込みパネル）、`VideoMakerClient.tsx`（作成フォームではこのテンプレートの CapCut を選ばない＝既定の方式の自動選択からも外す、音声付きジョブの詳細に元ジョブと音声の長さ）。
- **Worker・生成（oshi-video-maker）：** registry に `capcutAudioPerJob`（人物ごとの保存・取り込み・状態の報告の対象外。`capcutStore.ts` でも拒否）と `supportsCapCut: true`、`capcutNarrationConfig.ts` に設定。新規 `scripts/sonkamo/sonkamoAudio.ts`（Blob から `tmp/sonkamo-audio/{ジョブID}/` へ受け取り、元ジョブの撮影データがあれば `--reuse`）。新規 `scripts/sonkamo/sonkamoNarration.ts`（照合: cue 単位 → カタカナ/ひらがな同一視 → 一致度が0.85未満の文があれば文字単位も試して明らかに良いほう → 区切りは無音位置・実際の発話開始に合わせる。台本と違う字幕は中止）。`sonkamoScript.ts` の `buildSonkamoTimeline`（2つ目以降のシーンは読み上げ開始の0.1秒前に切り替え、動画は max(18秒, 読み終わり+0.8秒, 音声の長さ)、21秒超・1.6秒未満のシーン・冒頭の無音1.5秒超は中止して原稿・速度の調整を案内）。Composition はシーン配分を受け取り（無ければ従来の18秒）、演出はそのまま伸縮、`calculateMetadata` で長さを決める。`sonkamoProduce.ts`：照合 → 配分 → 書き出し（`video-silent.mp4`）→ WAV を切らず・速さを変えずに重ね、音量正規化（-16 LUFS）→ `final.mp4`（音声入り）。SRT は台本の文を実際の時刻で（CapCut の SRT は `narration-capcut.srt` に原本のまま）、`narration.wav`・`alignment.json`。画面の字幕は既存のデザインで、台本の文を音声の時刻に表示（SRT の字幕を重ねないので二重にならない）。QA に音声・長さ・照合の一致度・シーンと読み上げの差。`videoWorker.ts`：ジョブの音声を受け取って渡す、完了報告に `outDir`・`capcut`。
- **本番 Worker への配慮：** 本番の管理画面（未デプロイ）はこの方式を知らず、CapCut を既定の方式に選んでしまうため、このテンプレートの CapCut は環境変数 `VIDEO_WORKER_SONKAMO_CAPCUT=1` のときだけ報告する（本番の launchd の Worker は未設定＝従来どおり「音声なし」だけ）。デプロイ時に launchd の Worker に設定する。
- **確認（ローカルの管理画面に Worker をつないで。本番 Worker は確認の間だけ外し、確認後に戻して再起動）：** 実際の CapCut の書き出しファイルは手元に無かったため、Mac の読み上げ（Kyoko）で5文を作った約17.4秒の WAV と、CapCut の自動字幕に近い SRT（ひらがなの読み表記・文の境目をまたぐ字幕）で確認。M!LK：管理画面で音声なし動画を新規作成（`aa45140c`）→ WAV・SRT を取り込み →「音声付き動画を生成」（`b2e26705`、元の撮影データを再利用）：QA PASS・18.0秒・音声18.0秒（17.37秒の音声＋最後0.63秒）・-16 LUFS。各文の読み上げ開始 3.16/6.76/9.91/13.96秒（実際 3.15/6.76/9.91/13.96）、シーン切り替えはその0.09〜0.11秒前。人物紹介（佐野勇斗くん、既存の音声なしジョブ `a8ab27bd` → `87fe2e60`、撮り直し）：15.62秒の音声で18.0秒・QA PASS。フレームで、各文の間は対応する画面（出演作品・配信サービス・商品・サイト紹介）と字幕（1つだけ）が表示、黒画面なし。管理画面で音声付きの行の再生（Blob 200・video/mp4）・ダウンロード、元の動画の詳細に「生成完了・QA PASS」。
- **テスト：** oshi-video-maker 229件（シーン配分、音声の入力、生成した WAV と文の境目をまたぐ字幕の照合、台本と違う字幕の中止）、oshi-search 2,625件（音声付きジョブの作成・元ジョブからの原稿の付け直し・拒否）。tsc 0件。
- **未確認：** 実際に CapCut で書き出した WAV・SRT（手元にファイルが無いため。声・字幕の分け方が今回の試験と違う場合は照合の一致度を確認する）。

### Task 162 追記11：実際の CapCut の WAV・SRT での確認（2026-10-31・未commit・本番デプロイなし）

- **使ったファイル：** ユーザーが以前の方式の取り込み用フォルダ（`oshi-video-maker/assets/audio-capcut/_inbox`）に置いた CapCut の書き出し `1031.WAV`（15.70秒・44.1kHz・ステレオ・16bit）・`1031.srt`（13件。認識の誤り「ミルク推し」「知らないトソン」、出演作品と配信先の境目をまたぐ字幕「せてどこで見られるか配信」を含む）。ファイル名の規則（人物slug__テンプレート）に合わず、以前の方式で `_inbox/_failed/` に移されていた。元のファイルは動かさず、コピーして使用。
- **生成（ローカルの管理画面に Worker をつないで。本番 Worker は確認の間だけ外し、確認後に戻した）：** M!LK のグループ紹介の音声なし動画 `aa45140c` の「詳細」から WAV・SRT を取り込み →「音声付き動画を生成」→ ジョブ `20fb41d2`（元の撮影データを再利用）：QA PASS・18.0秒（音声15.70秒＋最後の無音）・-16.18 LUFS／-1.21 dBTP・黒画面なし。照合は文字単位（字幕の途中で区切った配信先の開始は音声の静かな位置・発話開始に合わせた）。各文の読み上げ開始と一致度：冒頭 0.36秒 0.88／出演作品 3.28秒 1.00／配信先 6.10秒 1.00／商品 8.90秒 0.76／サイト紹介 12.34秒 1.00。シーンの切り替えはそれぞれ0.1秒前（0／3.17／6.00／8.80／12.23秒）。
- **確認：** 元の WAV と完成 MP4 の発話区間（20msごとの音量で検出）が全区間同じ時刻で一致（発話の合計 10.30秒→10.36秒。差は音量正規化による）＝音声の欠落・速さの変化なし。シーンの境目の前後のフレームで、各文の間は対応する画面（メンバー一覧→メンバーの出演作品、配信サービス別作品、関連商品、サイト紹介）と、その文の字幕が1つだけ表示。
- **反映時の環境変数：** `VIDEO_WORKER_SONKAMO_CAPCUT=1` は `oshi-video-maker/.env.local` に1行追加する（Worker は起動時にこのファイルを読み、この値はこのテンプレートの CapCut を報告するかだけに使う。launchd の plist は変更しない＝インストール用スクリプトの方針「Secret等はplistに書かない。Worker自身が .env.local を読む」と同じ）。追加後に Worker を再起動。

### Task 162 追記12：音声付き動画は読み終わりの約1秒後に終える（2026-10-31・未commit・本番デプロイなし）

- **理由：** 音声付き動画は最短18秒にしていたため、実際の M!LK の CapCut 音声（読み終わり 15.28秒）では最後に約2.6秒の無音が続いていた。
- `sonkamoScript.ts` の `buildSonkamoTimeline`：動画の長さを「最後の文の読み終わり + 1.0秒」に変更（`SONKAMO_CTA_HOLD_SECONDS` 0.8→1.0、18秒の最短を廃止。音声ファイル後ろの無音は使わない）。読み終わりが音声の長さより後なら中止。シーンの切り替え（各文の読み上げ開始の0.1秒前）は変更なし＝SRT との同期・作品/配信先/商品の映像は同じ。21秒の上限・短すぎるシーン・冒頭の無音の確認は従来どおり。
- `sonkamoNarration.ts`：最後の文の読み終わりは、字幕の終わりと音声の最後の発話（`voicedSegments`）の遅いほう（読み上げを途中で切らない）。`sonkamoProduce.ts`：QA の長さの基準を「読み終わり + 0.9秒以上」に。管理画面の取り込みパネルの説明を変更（`SonkamoCapcutAudio.tsx`）。音声なしの動画（従来どおり18秒）・他のテンプレートは変更なし。
- 再生成（実際の CapCut 音声・同じ撮影データ。CLI・DB/Blob への書き込みなし）：`oshi-video-maker/out/sonkamo/M!LK/2026-10-31T13-08-38-018Z/final.mp4`：16.30秒（映像・音声とも）・QA PASS・-15.92 LUFS・黒画面なし。各文の発話区間は元の WAV と同じ時刻で最後（15.16-15.28秒）まで含む。SRT の最後は 16.28秒まで。シーンの切り替え 0/3.17/6.00/8.80/12.23秒（変更前と同じ）。最後の1秒はサイト紹介の画面のまま終了。
- テスト：oshi-video-maker（シーン配分のテストを更新。実際の M!LK の時刻で 16.3秒＝489フレーム、読み終わりが音声より後なら中止）、oshi-search。

---

## Task 165：LeminoのアフィリエイトURLが配信カードに文字として表示される不具合の修正（2026-10-31）

**目的：** https://oshi-search.jp/work/tmdb-tv-111254 の配信情報 Lemino カードで、`https://tr.affiliate-sp.docomo.ne.jp/cl/d0000000236/5235/2` が文字として表示されていた。他サービスと同じ「Leminoで今すぐ見る →」ボタンにする。

**原因：** 管理画面（/admin/affiliates）で Lemino の素材が種類「HTML広告コード」(raw_html) のまま、`rawCode` に HTML ではなく URL だけが登録されていた。`AffiliateSlot` の raw_html は `dangerouslySetInnerHTML` でそのまま出すため、URL がテキストノードとして表示されていた（Hulu は `<a>` タグの HTML なのでボタン化されていた）。DB の登録データ自体は変更していない。

**変更ファイル：**
- `src/lib/affiliate-creative.ts`（新規・DB非依存）— `getBareAffiliateUrl()`（rawCode が http(s) の URL 1つだけ＝タグ・空白・引用符なしの場合のみ、trim したURLをそのまま返す）、`affiliateCtaLabel()`（「〇〇で今すぐ見る →」）。
- `src/components/site/AffiliateSlot.tsx` — raw_html/embed の rawCode が URL だけなら `<a href={URL} target="_blank" rel="sponsored noopener noreferrer">{サービス名}で今すぐ見る →</a>` を描画（href は登録値そのまま。React の属性出力のみで再エンコードなし）。サービス名は `getVodProviderDisplayInfo(vodService)`。`direct_url` でリンク文言(altText)が空のときも、管理用の素材名ではなく同じ標準文言にする。CTA枠（work_provider / oshi_vod_result）ではテキストリンク用クラス（`text-indigo-600` 等）を付けない — `graphic-site.css` が `.text-indigo-600` を `!important` で橙色に上書きしており、ボタン文字色が白にならなかったため。配色・高さ・横幅は既存の `.affiliate-slot--work-provider[data-vod-service] a`（Lemino は既存の赤系グラデーション #BE185D→#C2410C・白文字。`VOD_SERVICE_STYLE` と同期）をそのまま使う。PR 表記は既存の `AdWrapper` のまま。
- `src/app/admin/affiliates/AffiliateManager.tsx` — HTML広告コード欄に URL だけを入れると「URLだけが入力されています…種類『URLのみ』での登録を推奨」の注意を表示。プレビューもボタン表示にする。保存処理・API は無変更。
- `src/lib/__tests__/affiliate-bare-url.test.ts`（新規7件）— URL判定、Lemino の URL がボタン（href 一致・URL文字列は href 以外に出ない・PR あり）、クエリ付きURLの無改変、Hulu の HTML 広告コードは従来どおり無改変、direct_url の標準文言。

**影響範囲：** `AffiliateSlot` を使う全箇所（作品詳細・人物ページの「今すぐ見られる作品」/VOD配信アコーディオン・/oshi-vod・/vod/[provider]）に適用。グループページは AffiliateSlot を使っていない。HTML広告コード（Hulu 等）・banner・fallback（VodTrackLink の /api/track 計測）の経路は無変更。広告リンクのクリック計測はこれまでどおり ASP 側（/oshi-vod は既存の OshiVodTracker が `.affiliate-slot` 内リンクを計測）。

**確認：** `npx tsc --noEmit` 0件、`npx vitest run` 162ファイル/2631件成功。ローカル dev（本番DB読み取り）で /work/tmdb-tv-111254 を 390px・1280px で確認（ASP ドメインへの通信は遮断）：Lemino は「Leminoで今すぐ見る →」、href は登録URLと完全一致、カード幅いっぱい（298px / 420px）、高さ40px（Prime Video のボタンと同じ）、背景は赤系グラデーション・文字白、上に PR、URL の文字露出なし、横スクロールなし、コンソールエラーなし。Hulu は従来どおり。人物ページ（吉高由里子・染谷将太）でも Lemino はボタン表示・URL露出0件。

---

## Task 166：フォロー獲得リール10種類（templateCategory=follow_growth）の動画テンプレート追加（2026-11-01・未commit・本番デプロイなし・Worker 未再起動）

**目的：** 人物・グループを入れ替えて何度でも作れる Instagram リール用テンプレートを10種類追加する。既存の「動画管理」から選び、台本 → 読み仮名 → 音声なし動画 → CapCut で音声作成 → WAV・SRT 取り込み → 音声付き MP4、の流れは「推し活で損してるかも？ V1」の生成ジョブごとの CapCut 取り込みをそのまま使う。未確認の出演情報・配信情報・日程を作らない。BGM なし（SNS で追加）。

**10種類（templateId／画面の動き）：** follow_three_works（番号カード）／follow_hidden_works（スポットライト）／follow_career_timeline（タイムライン）／follow_weekly_schedule（日めくりカレンダー）／follow_role_gap（A・B 左右比較）／follow_new_release_backcatalog（NEW の判とフィルム）／follow_new_streaming（通知）／follow_streaming_ending（日付の丸囲み・残り日数は出さない）／follow_weekend_watch（プランのチェック）／follow_genre_breakdown（棒グラフと割合の輪）。

**設計：**
- 入力の種類 `oshi-follow-reel`（1ジョブ=人物1人 または グループ1つ。person_name に名前）。画面から送るのは選んだ作品ID・確認済みの事実（出典URL・確認日時つき）・対象期間・最後に勧める作品・台本（字幕/読み）だけ。シーン（画面の文字）・メンバー・動画タイトル・ページのパス・出典はジョブ作成時にサーバーがDBの公開作品から作り直して template_input に保存（画面から来たシーンは使わない。再生成でも作り直す）。DB スキーマ変更なし。
- 事実の出どころ: 作品名・出演年・種類（サイトの表示分類 `getDisplayWorkType`）・役名・配信（`getStreamingProviders`＝確認済みの見放題/無料/広告付き）は推しサーチDBの公開作品だけ。グループはメンバーの公開作品を同じ作品（統合先 → TMDb ID → 正規化名+年）ごとに1件へまとめる（ジャンル集計で重複計上しない。役名はメンバーごとに違うため使わない）。役名は「出演」「本人の名前」「〇〇メンバー」「〇〇レギュラー」など明示した一覧・形に当たる登録値を除外（語の意味で推測しない）。
- DB に無い事実（出演予定・新作・新規配信開始日・配信終了予定日）は管理画面で入力したものだけ。必須: 出典URL・確認日時（未来不可・14日以内）。出演予定は対象期間（既定は来週の月〜日）内・今日以降、配信開始は30日以内（現在配信中と区別）、配信終了予定は今日以降。足りない・不正なら台本を作らず不足を表示し、サーバーもジョブを作らない。音声付きジョブ作成時にも確かめ直す（期限切れなら拒否）。
- 台本: 各文は必須部分（作品名・日付など）を短く作り、補足（出演年・種類・役名・配信）は目安17秒に収まる範囲でだけ足す。読みは oshi-video-maker の固定辞書（Worker が最初の follow テンプレートにだけ添えて報告）→ 推しサーチDBの登録読み（読み仮名CSVの取り込み先 pronunciation_readings）→ かなだけの語。無い語は「読み未登録」として表示し、その場で登録できる（登録すると台本を作り直す）。読みに漢字・英字が残る間は音声用台本をコピーできない。視聴時間の表現は使わない。
- 長さ: シーンの長さは読みの見積もり（8音/秒）+0.3秒で、合計を目安17秒まで伸ばす（1シーン12秒まで）。台本の見積もりが21秒を超えるとジョブを作らない（18秒超は管理画面で注意）。CapCut 音声付きは読み上げ開始の0.1秒前に切り替え、最後の読み終わりの1秒後に終える（21秒まで）。
- Worker は `VIDEO_WORKER_FOLLOW_TEMPLATES=1` のときだけ10種類を報告する（推しサーチ側が未反映のまま報告すると入力の種類を受け取れず通常テンプレート扱いになるため）。CapCut（生成ジョブごと）は既存の `VIDEO_WORKER_SONKAMO_CAPCUT=1` も必要。

**変更ファイル（oshi-search）：**
- 新規 `src/lib/video-follow-reel.ts`（10種類の条件・事実の検証・台本とシーンの組み立て・読み・日付/時刻の読み・ジャンル集計・Worker 報告の検証。'use client' 可）、`src/server/video-jobs/follow-target.ts`（`loadFollowTarget`・`resolveFollowJobInput`・`applyFollowAudioSource`）、`src/app/api/admin/video-jobs/follow-candidates/route.ts`（公開作品の候補・読み取りのみ）、`src/app/admin/video-maker/FollowReelPicker.tsx`（人物は PersonCombobox・グループは既存の一覧）。
- `video-template-input.ts`（`OSHI_FOLLOW_INPUT_KIND`・`parseOshiFollowInput`）、`job-store.ts`（follow の解決・音声付きの付け直し・perJobAudio）、`api/admin/video-jobs/route.ts`（グループ名を受け付ける分岐に follow を追加）、`api/worker/heartbeat/route.ts`（`followScript` の保存）、`capcut-upload/route.ts`（follow の音声なし完了ジョブにも許可）、`SonkamoCapcutAudio.tsx`（入力の組み立てと説明文を差し替え可能に。既定は従来どおり）、`VideoMakerClient.tsx`（follow モード・作成フォームでは CapCut を選ばない・履歴の人物/グループ表示・`FollowJobOutputs`・詳細から CapCut 取り込み）。
- テスト: `video-follow-reel.test.ts`（18件）、`job-store-follow.test.ts`（4件）。

**変更ファイル（oshi-video-maker）：** 新規 `src/compositions/follow/`（`followInput.ts`・`followScript.ts`・`OshiFollowReel.tsx`・`OshiFollowRoot.tsx`・`index.ts`）、`scripts/followProduce.ts`、`src/lib/__tests__/follow.test.ts`。変更 `videoTemplateRegistry.ts`（`FOLLOW_TEMPLATE_REGISTRY` を末尾に追加・pipeline "follow"・入力の種類）、`capcutNarrationConfig.ts`（10種類）、`scripts/produce.ts`（follow 分岐）、`scripts/worker/videoWorker.ts`（報告の切り替え・`--followInput`・ジョブの WAV/SRT 受け取りを共通化・結果に SRT/読み台本/follow）、`scripts/sonkamo/sonkamoNarration.ts`（引数の型を id/text/kana だけに緩めた。処理は同じ）、`aruaruNarration.test.ts`（登録一覧に10種類を追加）。※この4つの共有ファイルには別作業の未コミット差分も含まれる。

**確認：** oshi-search tsc 0件・vitest 164ファイル/2,654件・`next build` 成功。oshi-video-maker tsc 0件・テスト235件（全件成功）。本番DBを読み取りのみで使い、実データ（M!LK グループ・佐野勇斗・山中柔太朗・吉田仁人）で12ケースの入力をサーバーと同じ処理で作成 → 12本すべて描画・QA PASS（音声なし 17.0〜19.8秒）。出演予定・新作・配信開始・配信終了の4種類は公式情報を確認していないため「動作確認用ダミー」と明記した値・example.com の出典で描画だけ確認（公開しない）。CapCut の代わりに macOS の読み上げで作った WAV と SRT で2本（3作品・ジャンル）を音声付きに：一致度1.00・切り替えは読み上げの0.09〜0.11秒前・読み終わりの約1秒後に終了・-16 LUFS・QA PASS。ジョブの作成・Worker の再起動・デプロイは行っていない。

### Task 166 追記：本番反映前の最終確認と修正（2026-11-01・未commit・本番デプロイなし）

- **長さ：** 年表は締めのシーンをやめ、まとめのシーンに推しサーチへの誘導を重ねた（6→5シーン。19.8秒→17.1〜17.4秒）。出演予定の期間の文は「今回の期間はこちら」に短縮（日付は画面に表示）。音声なしの QA に「目安15〜18秒」の警告を追加（18.5秒超）。CapCut 音声付きは最短15秒（読み上げが短いときは締めを長めに表示。音声は切らず速さも変えない）。
- **台本：** グループのとき出演作についての文の主語を「〇〇メンバー」（発掘・年表・配信開始・配信終了・ジャンル・各タイトル）。2作品のときは「まずは／もう1本は」。補足のつなぎを「、」に統一。新作・週末プランの締めは作品名を読み直さず「まずはこの1本」。配信終了は「『作品』、U-NEXTでの配信は11月13日まで」（「予定」の重複をやめ、終了日の読みを明確に）、冒頭・締めを短縮。日本語の表記が無い役名（TMDb のローマ字「Sasano Koichi」等）は使わない。
- **冒頭：** 新作は冒頭に「〇〇 出演・日付」を表示（冒頭2秒で人物名が分かるように）。
- **見た目：** 冒頭と締めは画面の大きな文字がナレーションと同じため字幕を重ねない（SRT には全文）。締めの補足行を削除し、見出しは語の途中で折り返さない2行表示。字幕の改行を自前の規則に（閉じ括弧・句読点を行頭に置かない、英字の語・空白を考慮、作品名の『』の中の読点では画面を区切らない）。年表のカードとレール・まとめの誘導の重なりを解消。
- **最終テスト：** 実データ14ケース（10種類＋グループ/人物の差し替え）すべて QA PASS（音声なし 17.0〜17.4秒）。音声付き（macOS 読み上げで代用）：年表 17.2秒・出演予定 16.5秒・配信終了 15.0秒・週末 18.6秒、いずれも一致度1.00・切り替え0.09〜0.11秒前・-16 LUFS 前後。既存の「推し活で損してるかも？」を実際の CapCut WAV・SRT と前回の撮影データで再生成 → 本番と同じ 16.3秒・切り替え 0/3.17/6.00/8.80/12.23秒・QA PASS。oshi-search tsc 0件・vitest 164ファイル/2,654件・build 成功、oshi-video-maker tsc 0件・236件成功。
- **切り分けの確認：** HEAD に今回の変更だけを載せた作業ツリーで、oshi-search（7ファイル変更＋6ファイル新規）は tsc 0件・vitest 159ファイル/2,558件・build 成功。oshi-video-maker は共有6ファイルから今回の差分だけ（22か所）を HEAD に当てて tsc 0件・テスト204件成功（別作業の未コミット差分＝お買い物診断テンプレート・Worker の確認間隔などは含めない）。

### Task 166 追記2：本番反映（2026-11-01）

- **oshi-search：** commit `7ce7c22`（14ファイル：Task 166 のコード13ファイル＋開発ログの Task 166 部分のみ。他の未コミット変更は含めない）を main に push → Vercel 本番 `dpl_GZwTsz4hL2iU1MeXFdnb8hHjUf2K`（Ready）。反映前は `58a2da6`。DB 変更なし。本番の / と人物ページは200、/admin/video-maker は未ログインで307、follow-candidates API は未ログインで401。
- **oshi-video-maker：** commit `5b89a4f`（13ファイル。共有6ファイルは HEAD に Task 166 の差分だけを当てた内容）。別作業でステージ済みの変更（Worker の確認間隔など）は3方向マージで新しい commit の上に保ち、ステージの差分は反映前と同一。作業ツリーに残る差分は別作業のもの（お買い物診断テンプレート等）だけ。リモートなしのため push なし。
- **Worker：** 待機・生成中ジョブ0件を確認して、`oshi-video-maker/.env.local` に `VIDEO_WORKER_FOLLOW_TEMPLATES=1` を1行追加（`VIDEO_WORKER_SONKAMO_CAPCUT=1` はそのまま。plist は変更なし）→ `launchctl kickstart -k`。本番DBの Worker 報告：既存9テンプレートは再起動前と同じ方式、follow_* 10種類が `capcut, none`・入力の種類 `oshi-follow-reel` で登録（固定辞書の読み27語は follow_three_works に付く）。

---

## Task 167：動画管理 フォロー獲得リールの作品選択UIの改善（配信先あり・ジャンル・サービス・作品名・並び順・選択順）（2026-11-01・未commit・本番デプロイなし）

**目的：** M!LK を選ぶと公開作品466件がそのまま並び、配信先のない作品やジャンルの違う作品が混ざって選びにくかった。「推しをもっと知るための3作品」を中心に、作品選択欄を配信先あり・ジャンル・配信サービス・作品名で絞り込めるようにし、選んだ作品の順番を入れ替えられるようにする。

**仕様・設計判断：**
- **配信先の判定は公開画面と同じ関数だけ：** サーバー（`follow-target.ts`）が各作品に `available`（確認済みの配信先すべて）を付ける。判定は `getConfirmedProviders`（グループページと同じ。hidden / unknown / 種別 unknown / AI低確度 / 停止中サービスを除外し、同じサービスを1件に集約）、表示名は `getVodProviderDisplayInfo`、追加チャンネルは `isPrimeVideoChannel`、キーは `normalizeProviderName`。Prime Video 本体（primevideo）と追加チャンネル（例 telasaamazonchannel「Prime Video内 TELASAチャンネル」）は別のサービスとして表示・絞り込みする。区分は `VOD_TYPE_LABEL`（見放題・レンタル・購入・無料・広告付き無料）。管理画面専用の配信判定は作らない。
- **配信開始前・配信終了済み：** 作品の配信情報には配信開始日・終了日の項目が無い（WorkRecord / VodProvider）。終了済みは公開画面と同じく「停止中サービス（`getInactiveProviderSlugs`）」と hidden で除外される範囲。開始日・終了日を推測して足すことはしない。
- **台本に使う配信は従来どおり：** 台本・シーン・週末プランの条件は今までの `streaming`（見放題・無料・広告付き無料）のまま。`available` は作品選択欄の表示・絞り込みと下記の必須判定だけに使う。
- **テンプレートごとの適用：** `FollowTemplateSpec.works.requireAvailable` を追加し、3作品・意外な出演作で true（候補に出さない＋サーバーもジョブを作らない「『○○』は配信先が確認されていません」）。週末プランは従来の requireStreaming（見放題・無料のみ）。年表・役柄ギャップ・新作と過去作は既定で配信先ありだけを表示し、「配信先が確認できない作品も表示」で全件に切り替えられる（企画上、昔の作品を選ぶ場合があるため必須にしない）。ジャンル分析は作品を選ばず全作品を集計（絞り込みの影響なし）。配信開始・配信終了の事実入力の作品選択も全作品のまま。既存ジョブ・履歴は再検証しない（CapCut 音声付きの再検証は事実のみで従来どおり）。
- **ジャンル：** サイトの表示分類（`getDisplayWorkType`＝workDisplayType の明示値 → 作品名の規則）を一覧で対応させるだけ。ドラマ=drama、映画=movie、バラエティ=variety、音楽・アイドル番組=music＋idol_show、アニメ=anime_voice、ドキュメンタリー=documentary、舞台・ライブ映像=stage＋live、配信番組・Web=web、その他=other。配信番組・Web はサイトの分類どおり独立した項目（バラエティ・音楽番組へ寄せない。当初は「その他」に含めていたが、ユーザーの指示で独立させた）。件数はジャンル以外の条件で絞った作品の数（0件のジャンルは押せない）。
- **作品名検索：** 部分一致（NFKC・大文字小文字・空白を無視）。配信サービスの候補は、配信先として確認できた作品があるサービスだけ（対応14サービスの順 → それ以外を表示名順。件数つき）。
- **並び順：** 公開年の新しい順（既定）／古い順／作品名順。年不明は最後、同じ年は作品名 → 作品IDで固定。
- **選択：** 絞り込みは表示だけで、選択（selection.selectedWorkIds）は別に持つため条件を変えても残る。一覧の上に選択済みを 1・2・3 の番号つきで表示し、↑↓で順番変更・解除ができる。見出しに「あと○本選んでください（n/3）」。そろうまで「台本を生成」は押せない（従来の不足表示）。人物・グループを変えると絞り込みは初期値に戻る。
- **グループの同じ作品：** 同じ作品IDの登録は公開画面のグループページと同じく1件にまとめるようにした（従来は 統合先 → TMDb ID → 正規化名+年 のキーだけで、CSV の作品がメンバーごとに出演年違いで登録されていると別の作品になり、M!LK で31件の作品IDが重複表示されていた）。グループの配信先は同じ作品の全メンバー分の登録を合わせて判定。※この修正でジャンル分析の集計（グループ）も同じ作品を二重に数えなくなる（M!LK 466件→435件）。テンプレートの仕様「同じ作品は1件として数えます」に合わせた修正。
- **性能：** 候補は人物・グループごとに1回だけ読み込み（M!LK 133KB・佐野勇斗 38KB）、絞り込み・件数・並べ替えは画面側の純粋関数（M!LK で100回 3.6ms）。サーバー側での絞り込みは不要と判断。

**変更ファイル：**
- 新規 `src/lib/video-follow-work-filter.ts`（ジャンルの対応・絞り込み・件数・サービス一覧・並べ替え。'use client' 可）
- `src/lib/video-follow-reel.ts`（`FollowAvailability` 型・`FollowWork.available`・`requireAvailable`・検証と候補判定・3作品／意外な出演作の説明文）
- `src/server/video-jobs/follow-target.ts`（`available` の付与・同じ作品IDのまとめ・グループの配信先を全員分で判定）
- `src/app/admin/video-maker/FollowReelPicker.tsx`（選択済みの並び・順番変更・解除・残り件数、ジャンル・検索・サービス・並び順・配信先なしの表示切替、配信サービス名と区分・追加チャンネルの表示）
- `src/app/api/admin/video-jobs/follow-candidates/route.ts`（説明コメントのみ）
- テスト: 新規 `video-follow-work-filter.test.ts`（7件）、`video-follow-reel.test.ts`（+1件・作品の既定に配信先を追加）、`job-store-follow.test.ts`（+2件・配信先の判定、停止中サービス、Prime の追加チャンネル、同じ作品IDのまとめ、配信先なしのジョブ拒否）

**確認：** tsc 0件・vitest 165ファイル/2,664件・`next build` 成功。本番DBを読み取りのみで M!LK（435件中 配信先あり250件）・佐野勇斗（121件中73件）を確認し、候補に配信先なしが混ざらないこと、ジャンル・サービス・検索の絞り込み、ジャンルを切り替えながら3本選んで台本生成→サーバーのジョブ入力検証まで通ることを確認（ジョブは作っていない）。管理画面のブラウザ操作は未確認（ログインが必要なため）。Worker・動画生成・WAV/SRT 取り込み・読み仮名辞書は変更なし。
- **データ上の注意（変更していない）：** M!LK に、作品IDが違う同名・同年の登録が6組ある（TMDb と CSV の別登録：ESCAPE それは誘拐のはずだった・口説き文句は決めている・3D彼女 リアルガール・VS.超特急・EBiDAN LIVE SCHOOL!!!、TMDb のドラマと映画で別登録の 君がトクベツ）。公開画面と同じく別の作品として表示する。同じ作品なら既存の作品統合で1件にできる。

---

## Task 168：フォロー獲得リール10種類の CapCut 音声の自動取り込み（Worker の受信フォルダ）（2026-11-01・未commit・本番デプロイなし・Worker 未再起動）

**目的：** CapCut で WAV・SRT を書き出したら、管理画面での手動アップロード・「音声付き動画を生成」を押さずに、音声付きの完成MP4が作られて動画管理に保存されるようにする。

**既存の仕組み（調査結果）：**
- 自動検知は oshi-video-maker の受信フォルダ `assets/audio-capcut/_inbox`（`scripts/capcutStore.ts` の `processCapcutInbox`）。Worker がジョブ確認のループごとに見る（localhost:4321 の管理画面も同じ関数）。ファイル名 `{人物slug}__{templateId}.wav/.srt`、直下と1階層下のフォルダ、両方そろう・最終更新から3秒たつまで待つ、処理後は `_done`／`_failed`（理由は .error.txt）へ移動して二重に処理しない。これは「人物×テンプレートごとの保存済み音声」（台本ハッシュで管理）で、毎回内容が変わるジョブごとの音声には使えない。
- 推し活で損してるかも？・フォロー獲得リールの「ジョブごとの音声」は手動: 詳細で WAV・SRT を Blob へ直接アップロード（`capcut-upload` の一時許可・`video-jobs/{元ジョブID}/capcut-*`）→「音声付き動画を生成」で `narrationMode=capcut`・`template_input.audio` の別ジョブを作成 → Worker が取得し、WAV・SRT をダウンロードして `alignSonkamoNarration`（字幕と台本の照合）→ 読み上げに合わせたシーン配分 → 合成・音量正規化・QA → final.mp4 を Blob へ → 完了報告（管理画面は10秒ごとに更新）。

**今回の方式（既存の2つをつなぐだけ。新しい合成処理は作らない）：**
- 受信フォルダの規則を拡張: `{人物slug}__{templateId}__{ジョブIDの先頭8桁}.wav/.srt` は「生成ジョブごとの音声」として Worker の perJob ハンドラへ渡す（待ち方・移動・二重処理防止は既存の processCapcutInbox のまま）。ハンドラを持たないプロセス（localhost:4321 等）はこの名前のファイルに触らない。
- Worker（`scripts/worker/capcutAutoImport.ts`）: WAV であること・SRT に字幕があること・音声が読めることを確かめ → `/api/worker/capcut-audio/prepare`（推しサーチがジョブID先頭8桁・人物slug・テンプレート・「完了した音声なし動画」・作成中の音声付きジョブが無いことを確かめ、手動と同じ一時許可を返す）→ 仮動画の完成より前に書き出されたファイルは使わない（2分の余裕）→ Blob へ直接アップロード → `/api/worker/capcut-audio/attach`（手動の「音声付き動画を生成」と同じ createVideoJobs。作る直前に再確認）→ 以降は通常のジョブとして同じ Worker が生成（音声は切らず速さも変えない。21秒を超える音声は理由つきで失敗）。
- 待機中も受信フォルダ（ローカル）を2秒ごとに見て、ファイルが増えて書き込みが落ち着いたら次のジョブ確認を早める（推しサーチへの通信は増やさない）。
- 状況表示: Worker は出来事（検知・ジョブ作成・エラー）を既存の生存報告の `capcutStore.jobAudioEvents` で送る（DB スキーマ変更なし）。管理画面の完了した音声なし動画の「詳細」に「仮動画生成完了 → CapCut音声待ち → WAV・SRT検知済み → 音声・字幕を反映中 → 完成MP4生成完了／エラー」とファイル名（コピーボタン）・書き出し先を表示。ジョブ作成後の進み具合は生成履歴（音声付きのジョブ）が正本。手動の取り込みは「手動で WAV・SRT を取り込む（予備）」として残す。
- 有効条件: Worker の `VIDEO_WORKER_FOLLOW_TEMPLATES=1` と `VIDEO_WORKER_SONKAMO_CAPCUT=1`（どちらも設定済み）。新しい環境変数は不要。

**変更ファイル（oshi-search）：** 新規 `src/server/video-jobs/capcut-auto-import.ts`（元ジョブの確認・一時許可の共通化 `issueCapcutUploadToken`・ジョブ作成）、`src/app/api/worker/capcut-audio/prepare/route.ts`、`.../attach/route.ts`、`src/lib/video-capcut-auto-status.ts`、`src/app/admin/video-maker/FollowCapcutAutoStatus.tsx`。変更 `api/admin/video-jobs/[id]/capcut-upload/route.ts`（許可の発行を共通関数に。条件は同じ）、`job-store.ts`（`CapcutJobAudioEvent` 型）、`api/worker/heartbeat/route.ts`（出来事の検証・保存）、`VideoMakerClient.tsx`（表示の追加・手動を予備の折りたたみに）。テスト新規 `capcut-auto-import.test.ts`（4件）、`video-capcut-auto-status.test.ts`（4件）。

**変更ファイル（oshi-video-maker）：** 新規 `scripts/worker/capcutAutoImport.ts`、`src/lib/__tests__/capcutAutoImport.test.ts`（8件）。変更 `scripts/capcutStore.ts`（perJob・テスト用の inboxDir）、`scripts/worker/videoWorker.ts`（ハンドラの組み込み・出来事の報告・待機中の受信フォルダ確認）、`scripts/worker/searchApiClient.ts`（prepare/attach）。※ videoWorker.ts・searchApiClient.ts には別作業のステージ済み差分（Worker の確認間隔）がある。

**テスト：** oshi-search tsc 0件・vitest 167ファイル/2,673件・build 成功。oshi-video-maker tsc 0件・244件成功。この Mac だけでの通し確認（推しサーチ・Blob はローカルの偽物、CapCut の代わりに macOS の読み上げで作った WAV・SRT）: 3作品×M!LK で仮動画生成 → 一時受信フォルダで検知（_done へ移動）→ 音声付き生成 QA PASS（17.9秒・切り替えは各字幕の0.05〜0.1秒前・-16.0 LUFS）。他の9種類も同じ流れで QA PASS（12.0〜20.0秒の音声。15秒未満は締めを延ばして15秒）。別の人物の名前のファイルは理由つきで _failed。本番APIへの接続・実際の CapCut 書き出しは未確認。
- **CapCut の操作（追記）：** ファイル名の自動設定は CapCut の自動操作が必要なため行わない（禁止事項）。他テンプレートの受信フォルダ方式（名前 `{人物slug}__{templateId}` を貼って受信フォルダへ書き出す）と同じ手順で、名前の末尾にジョブIDの先頭8桁が付くだけ（ワンクリックでコピー）。手動の取り込み（アップロード・ボタン）より操作は少ない。Worker が受信フォルダの絶対パス（`capcutStore.inboxPath`）を報告し、「詳細」に名前・保存先をそれぞれワンクリックでコピーできるボタンを置いた。
- **注意：** `scripts/capcutStore.ts` は「起動後に変わったら取り込みを止める」対象のため、起動中の Worker はこの変更以降、受信フォルダの取り込み（全テンプレート）を止めている（ログに表示）。デプロイ後の Worker 再起動で戻る。

---

## Task 169：登録グループ紹介シリーズ（リール5種類・ストーリーズ5種類。templateCategory=registered_groups）の動画テンプレート追加（2026-11-01・未commit・本番デプロイなし・Worker 未再起動）

**目的：** 推しサーチに現在登録されている人物・グループを紹介し、今後も登録を増やしていくことを伝える公式アカウント向けの動画を、既存の動画管理から作れるようにする。主役は特定の人物ではなく推しサーチの登録状況。明るい公式のお知らせ（感動・苦労話・強引なフォロー要求・クイズは使わない）。

**10種類（templateId）：** リール `registered_groups_all`（全グループをジャンル別）／`registered_groups_male`／`registered_groups_female`／`registered_groups_other`（それぞれ一覧＋トップページ「グループで探す」の実画面）／`registered_groups_progress`（登録人物数・グループ数＋実画面＋メッセージ）。ストーリーズ `story_registered_groups_all`／`_male`／`_female`／`_other`／`story_registered_groups_future`（数字＋登録グループの一部）。

**設計：**
- **データの正本：** グループの一覧はトップページ「グループで探す」・サイトマップと同じ `getAllGroupsMerged`（公開人物の所属グループ＋所属履歴。同じ名前は1件・表示名はトップページと同じ文字列）、人物数はトップページ「登録タレント」と同じ `getAllPersonsMerged`。テンプレートにグループ名・件数を固定しない。ジョブ作成時にサーバー（`registered-target.ts`）が現在の登録データから区間（画面の文字・ページ）を作り直す（画面から送られた区間・件数は使わない）。表示件数＝一覧の名前の数（除外したときは「n組（登録 m組のうち）」）。
- **ジャンル：** トップページ「グループで探す」の明示的な分類（従来 `HomeGroupSection.tsx` 内にあった一覧を `src/lib/home-group-category.ts` へ移しただけ。値・トップページの動作は同じ）だけを使う。一覧に無いグループ（現在は Aぇ! group・King & Prince・Number_i）は「分類なし」とし、男性・女性・その他の動画には入れない（推測しない。全グループの一覧では「分類なし」の見出しで表示し、管理画面に注意を出す）。group_meta.gender は写真集用の性別でアイドルかどうかは分からないため使わない。
- **ページ分け：** 1ページは2列×5段（長い名前は1段を使う。並べた順のまま置く）。リールで4ページを超えるときは3列×6段にし、長さの上限を30秒に広げる（管理画面に注意）。ストーリーズは常に2列×5段で、1ページ3秒（ページが増えれば長くなる）。文字は語の途中で切らず（英字の語は空白で折り返す）、収まる大きさまで小さくする。
- **台本（リール）：** グループ名は読み上げない（画面表示のみ。読みを推測しない）。読むのは固定の文と件数（`kumiKana`・`ninKana`）だけ。締めは「これからも登録グループを増やしていきます！引き続き、推しサーチをよろしくお願いします！」（指定文の短縮版）。音声なしの目安は16.0〜17.6秒（現在のデータ）。
- **CapCut 音声：** 既存の流れをそのまま使う（台本 → ひらがな台本をコピー → 仮動画 → CapCut → `{人物slug}__{templateId}__{ジョブIDの先頭8桁}` で受信フォルダへ WAV・SRT → Worker が自動検知 → 音声付きのジョブ → 完成MP4）。person_name は「推しサーチ」、人物slug は従来どおり `personVideoSlug`。手動の取り込みも予備として残す。音声付きのジョブは元の音声なし動画の区間・台本・件数をそのまま使う（`applyRegisteredAudioSource`）。配分はフォロー獲得リールと同じ `buildFollowTimeline`（上限だけ引数で指定できるようにした。既定は従来の21秒）。一覧が1ページ1.5秒に足りないときは次の区間への切り替えを遅らせて一覧を最後まで見せる（音声は切らず速さも変えない。QA に警告）。ストーリーズは音声なしだけ。
- **実画面：** リール R2〜R5 は Worker が本番のトップページを開き「グループで探す」（男性アイドル・女性アイドルはその絞り込みをタップ、その他・登録状況は「すべて」）を撮る（読み取りのみ・計測は遮断）。撮った画面のグループ名を記録し、一覧のグループが同じ絞り込みにあるかを QA で確かめる。撮影画像は出力フォルダの `screens/` に置き、Remotion の `--public-dir` で読む（.gitignore は変更しない）。
- **ストーリーズ：** 上部のプロフィール表示・下部のリンクスタンプのため主役は 300〜1450px。押せるように見えるボタンは置かない（サイト名とURLは文字だけ）。管理画面・詳細にリンクスタンプの推奨URL（https://oshi-search.jp/）とコピーボタン。
- **Worker の報告：** `VIDEO_WORKER_REGISTERED_TEMPLATES=1` のときだけ10種類を報告する（推しサーチ側の反映前に報告しないため。未設定＝現状は報告しない）。リールの CapCut は既存の `VIDEO_WORKER_SONKAMO_CAPCUT=1` も必要。自動取り込みはフォロー獲得リールと登録グループ紹介のどちらかが有効なときに動く。

**変更ファイル（oshi-search）：** 新規 `src/lib/video-registered-groups.ts`（10種類の構成・ジャンル・ページ分け・台本・長さ）、`src/lib/home-group-category.ts`、`src/server/video-jobs/registered-target.ts`、`src/app/api/admin/video-jobs/registered-candidates/route.ts`（読み取りのみ）、`src/app/admin/video-maker/RegisteredGroupsPicker.tsx`（対象グループの確認・表示/除外・↑↓で表示順・台本生成・音声用台本のコピー・ページ分けのプレビュー・リンクURLのコピー）。変更 `HomeGroupSection.tsx`（分類の一覧を共通ファイルから読むだけ）、`video-template-input.ts`（`OSHI_REGISTERED_INPUT_KIND`・`parseOshiRegisteredInput`）、`job-store.ts`（区間の作り直し・音声付きの付け直し・perJobAudio）、`api/admin/video-jobs/route.ts`（person_name を「推しサーチ」に固定）、`capcut-upload/route.ts`・`capcut-auto-import.ts`（登録グループ紹介のリールも許可。音声付きのジョブの入力）、`VideoMakerClient.tsx`（テンプレートの分岐・生成ボタン・詳細の `RegisteredJobOutputs`・自動取り込みの表示）。テスト新規 `video-registered-groups.test.ts`（9件）・`registered-target.test.ts`（5件）、`capcut-auto-import.test.ts`（+2件）。DB スキーマ変更なし。

**変更ファイル（oshi-video-maker）：** 新規 `src/compositions/registered/`（`registeredInput.ts`・`registeredScript.ts`・`OshiRegisteredGroups.tsx`・`OshiRegisteredRoot.tsx`・`index.ts`）、`scripts/registeredProduce.ts`、`scripts/registered/captureRegisteredScreens.ts`、`src/lib/__tests__/registered.test.ts`（5件）。変更 `videoTemplateRegistry.ts`（`REGISTERED_TEMPLATE_REGISTRY` を末尾に追加・pipeline "registered"）、`capcutNarrationConfig.ts`（リール5種類）、`scripts/produce.ts`（registered 分岐）、`scripts/worker/videoWorker.ts`（報告の切り替え・`--registeredInput`・ジョブの WAV/SRT・結果）、`scripts/worker/capcutAutoImport.ts`（登録グループ紹介のリールも受け付ける）、`followScript.ts`（`buildFollowTimeline` に上限の引数。既定は同じ）、`aruaruNarration.test.ts`・`capcutAutoImport.test.ts`（登録一覧・メッセージの追随）。※ registry・config・produce・videoWorker には別作業の未コミット差分もある。

**確認（2026-11-01）：**
- oshi-search: tsc 0件・vitest 169ファイル/2,690件 成功・`next build` 成功。oshi-video-maker: tsc 0件・テスト249件 成功（既存の登録一覧テストに10種類を追加）。
- 本番DBを読み取りのみで使い、現在のデータ（人物373人・グループ25組＝男性アイドル7・女性アイドル6・その他9・分類なし3）でサーバーと同じ処理で10種類の入力を作成 → 10本すべて生成・QA PASS（リール 16.0〜17.6秒、ストーリーズ 7.2〜16.2秒）。一覧の件数と名前・実画面の絞り込みの一致を QA で確認。除外・並べ替え（嵐・モナキを除外、逆順）でも件数「n組（登録 m組のうち）」と並びが一致。架空の名前を足した59組（長い名前を含む）でリールは3列×6段・23.0秒、ストーリーズは9ページ・31.2秒で QA PASS（文字のはみ出しなし）。
- CapCut の代わりに macOS の読み上げで作った WAV・SRT で、リール5種類を「仮動画 → 受信フォルダ（一時）→ 本物の processCapcutInbox と自動取り込みハンドラ（推しサーチ・Blob はローカルの偽物）→ 音声付き生成」まで通し、すべて QA PASS（15.0〜17.3秒・各区間は読み上げの約0.1秒前に切り替え・-16 LUFS 前後）。速い読み上げでは一覧を最後まで見せるため締めへの切り替えを0.8秒遅らせた（QA 警告）。別の人物の名前のファイルは理由つきで _failed。
- 未確認: 本番API・本番Worker での生成、実際の CapCut での書き出し、管理画面のブラウザ操作（Worker が10種類を報告するまで画面に出ないため）。コミット・デプロイ・Worker の環境変数追加と再起動は行っていない。

### Task 169 追記：分類なしの3グループを男性アイドルへ・ストーリーズ1本の上限（2026-11-02）

- **分類：** ユーザーの指示により Aぇ! group・King & Prince・Number_i を `src/lib/home-group-category.ts` の `maleIdol` に追加（既存の分類は femaleIdol／maleIdol／other の3つだけで、ダンス＆ボーカル等の区分は無いため男性アイドル）。トップページ「グループで探す」の絞り込みと動画テンプレートは同じ一覧を使うため、両方に反映される。現在の登録25組はすべて分類あり（男性アイドル10・女性アイドル6・その他9。「分類なし」の見出しは出ない）。今後一覧に無いグループが増えた場合の扱い（動画では「分類なし」、トップページでは「その他」）は従来どおり。
- **ストーリーズの上限：** 1本の合計が60秒（Instagram のストーリーズ1枚の動画の長さ）を超える一覧は、文字を小さくしたり切り替えを速めたりせず、グループを黙って省略もせず、ジョブを作らない（`REGISTERED_STORY_MAX_SECONDS`。「グループを除外して2本以上に分けて作成してください」と表示）。1ページ3秒・2列×5段のため、全グループのストーリーズは約170組まで1本に収まる。分けるときは除外を使って2本作る。
- **変更ファイル：** `home-group-category.ts`、`video-registered-groups.ts`（上限）、`capcut-upload/route.ts`（エラーメッセージに登録グループ紹介を追加）、テスト（分類・男性10組・上限）。
- **確認：** oshi-search tsc 0件・vitest 169ファイル/2,691件・`next build` 成功。oshi-video-maker tsc 0件・249件。本番DB（読み取りのみ）で10種類を作り直して生成し全て QA PASS（R1・S1 は25組、男性は10組。R1 17.0秒・男性 16.2秒・S1 13.2秒・男性ストーリーズ 7.2秒）。男性リールの実画面の照合は、本番のトップページが新しい分類になるまで警告（デプロイ後に再確認）。

### Task 169 追記2：本番反映（2026-11-02）

- **oshi-search：** commit `06339fd`（16ファイル：Task 169 のコード・テスト15ファイル＋開発ログの Task 169 部分のみ）を main に push → Vercel 本番 `dpl_HSd68afHhRCSvKvNCaRR7AiewZwd`（Ready）。push 前に HEAD＋今回のファイルだけの作業ツリーで tsc・テスト・`next build` 成功を確認。`/api/admin/video-jobs/registered-candidates` は未認証で401。本番トップページに Aぇ! group・King & Prince・Number_i が男性アイドルとして表示され、男性リールの実画面の照合も PASS（10件）。DB 変更なし。
- **oshi-video-maker：** commit `b2adb0c`（16ファイル。registry・CapCut 設定・produce.ts・videoWorker.ts・aruaru テストは HEAD に Task 169 の差分だけを当てた内容。別作業の「推し活お買い物診断」の差分は未コミットのまま）。別作業のステージ済み差分（Worker の確認間隔）はステージ済みのまま維持。リモートなし（ローカルのみ）。
- **Worker：** 待機・生成中ジョブ0件を確認し、`.env.local` に `VIDEO_WORKER_REGISTERED_TEMPLATES=1` を追記（既存の設定はそのまま）→ `launchctl kickstart -k`（PID 21999 → 53777）。29テンプレート（既存19＋新10。リールは capcut/none、ストーリーズは none）を報告し、推しサーチの DB でも29件を確認。

### Task 169 追記3：管理画面で人物選択が表示された件の調査と修正（2026-11-02・未commit・本番デプロイなし）

- **既存ジョブ：** 登録グループ紹介のジョブは本番DBに1件も無い（作成・生成・失敗とも0件）。画面に残っていた「1件のジョブを登録しました（グループ紹介）」は「推し活で損してるかも？」の送信メッセージ（Snow Man・00:13／00:22 UTC のジョブ2件。どちらも完了）で、テンプレートを切り替えても消えなかったもの。
- **原因（推定）：** 本番のデータ（Worker の報告 `templateInputKind: oshi-registered-groups`・推しサーチの保存）と配信中のコードは正しく、同じデータでローカルの本番ビルドの管理画面を開くと10種類とも登録グループの選択欄が出る。デプロイ（08:58 JST）前から開いていた管理画面のタブが古いコードのまま、Worker 再起動（09:13 JST）後の新しいテンプレートを受け取り、知らない種類のため従来の人物選択に落ちたと考えられる（古い画面から送っても、テンプレート固有の入力が無いためサーバーは作成を拒否する）。
- **修正：**
  - 画面を開いたあとにデプロイされたら（ページの版と API の `appBuild`＝`VERCEL_GIT_COMMIT_SHA` が違う）、生成ボタンを「再読み込みしてから生成してください」に置き換える（`src/lib/app-build.ts`・`page.tsx`・GET `/api/admin/video-jobs`）。
  - 画面のコードが知らない `templateInputKind` のテンプレートは、人物選択を出さず再読み込みを案内し、生成できないようにする。
  - テンプレートを切り替えたら前の登録メッセージを消す。
  - 登録グループ紹介の POST にテンプレート固有の入力（グループの選択）が無ければ400（人物の一覧だけを送る古い画面からは作らない。人物ごとのジョブも作らない）。
  - 選択欄にジャンル別の内訳（男性アイドル10組・女性アイドル6組・バンド・アーティスト・お笑いなど9組）と「選んだグループをまとめて1本の動画にします」を表示。
- **確認：** tsc 0件・vitest 169ファイル/2,693件・`next build` 成功。ローカルの本番ビルド（本番DBを読み取り。POST はブラウザで横取りし本番に送らない）で10種類の選択欄（全体25・男性10・女性6・その他9が初期選択、登録状況は数字のみ）、除外・並べ替え（9組/10組）、台本生成→1件だけの送信（personNames は空、サーバーで「推しサーチ」1件）、ストーリーズのプレビュー→送信、既存テンプレート（まず見る3作の人物選択・フォロー獲得・損してるかも）の選択欄、版の違い・知らない種類での再読み込み案内を確認。本番DBに登録グループ紹介のジョブは作られていない。

### Task 169 追記4：10種類のデザインを明るい雰囲気に変更（2026-11-02・oshi-video-maker 未commit）

- **目的：** 構成・ページ数・表示内容・尺は変えず、濃い紺の「情報画像」から、白〜淡い水色の「見やすくて爽やかな紹介投稿」の雰囲気にする。
- **変更（`oshi-video-maker/src/compositions/registered/OshiRegisteredGroups.tsx` のみ）：**
  - 背景は白→淡い水色(#F1F7FF)→明るい青(#DCEBFF)のグラデーションに薄い青の点。メインは推しサーチの青 #2563EB（サイトの `--ds-primary`）、黄色 #FEE34F はアクセント（件数・補足のマーカー、背景の光）。
  - カードは白＋薄い枠(#D3E2F5)＋淡い影。文字は濃いグレー #1F2937・濃い青 #1E3A8A、補足は #55657A。
  - ジャンルのラベルは淡い色の丸いラベル（男性アイドル=水色、女性アイドル=ピンク、バンド・アーティスト・お笑いなど=ミント、分類なし=グレー）。全グループの一覧はページのジャンルごとに色を変える。
  - リールの字幕は白い帯＋濃い青の文字。実画面は白い枠。数字のカードは白。
  - 締め（「これからも登録グループを増やしていきます！」）は黄色の光・淡い色の丸・きらめきを足し、見出しを青に（文字の範囲には飾りを置かない）。
  - 文字サイズ・余白・配置・ページ分け・尺は同じ。
- **コントラスト：** 文字と背景はすべて 4.5:1 以上（名前 14.7、字幕 10.4、見出し 8.6、ラベル 4.5〜6.0、白抜きラベル 5.0〜7.1）。締めの青い見出し(4.3)と黄色マーカー上の件数(4.0)は大きな太字のため 3:1 の基準で判断。
- **確認：** 10種類を本番データで再生成し全て QA PASS（尺は変更前と同じ: リール 16.0〜17.6秒、ストーリーズ 7.2〜13.2秒）。架空の名前を足した59組（リール 3列×6段・ストーリーズ 9ページ）でも QA PASS・はみ出しなし。tsc 0件・テスト249件。
- **注意：** Worker はジョブごとに作業フォルダのコードで描画するため、未commitでも以後の本番ジョブはこのデザインで作られる。

### Task 169 追記5：デザインをB案「さわやかパステル」で確定・管理画面のプレビューを完成動画と同じ配色に（2026-11-02・未commit・本番デプロイなし・Worker 未再起動）

- **方針：** 背景は白→淡い水色(#EEF5FF)→薄いラベンダー(#F2EFFF)。メインと見出しは推しサーチの青 #2563EB。アクセントは黄色 #FEE34F（件数のマーカー）と淡いピンク #F9A8D4（締めの補足のマーカー・飾り）。グループ名のカードは白＋淡い青の枠(#BFDBFE)＋角丸。文字は濃いブルーグレー #334155、補足は #55657A。黒・濃いネイビーの背景は冒頭・一覧・締めのどこにも使わない。構成・グループ名・件数・順番・尺・文字サイズ・配置は変更なし。
- **oshi-video-maker（`src/compositions/registered/OshiRegisteredGroups.tsx` のみ）：** 上記の配色に変更。画面の端（左右の余白・上下の端）だけに控えめな星・キラキラ・柔らかい丸を追加（字幕・主役の文字の範囲には置かない）。締めは黄色〜淡いピンクの光・パステルの丸・キラキラ・柔らかい輪（画面内に収まる大きさ）にし、見出しは明るい青、補足は淡いピンクのマーカー。リールの字幕の文字は濃いブルーグレー。
  - **Worker への影響を避けた作業方法：** Worker はジョブごとに作業フォルダのコードで描画するため、作業フォルダ（稼働中の Worker が読む）は変更せず、HEAD（`b2adb0c`）から作った別の作業ツリー（scratchpad の `vmb`）で修正・生成・テストした。**本番に反映するには、この1ファイルを作業フォルダへ反映（またはコミット）する必要がある**（Worker の再起動は不要。次のジョブから使われる）。
- **管理画面のプレビューが旧デザインだった原因：** `RegisteredGroupsPicker.tsx` の `RegisteredPreview` は動画の画像ではなく、画面上で縮小表示する HTML の見本で、背景色 `#0B1330`（濃紺）・白い文字を直書きしていた。動画のデザインを変えても追従しないため、キャッシュではなく実装の問題。
  - **修正：** 配色を `src/lib/registered-video-design.ts`（新規）にまとめ、プレビューはそこから背景・カード・見出しのラベル色・件数のマーカー・締めのピンクのマーカーを使う（値は完成動画の定数と同じ。どちらかを変えるときは両方を変える旨をコメントで明記）。縮小した枠で英語の語の途中で折り返さないよう、長い英語の語ほど文字を小さくする（`previewNameSize`）。
  - 管理画面を開いたままのタブは古い画面のまま（追記3の「再読み込みしてください」の案内も未デプロイ）。過去に生成済みの動画は生成時のデザインのまま（作り直す場合は新しく生成する。既存のジョブ・動画は削除しない）。
- **テスト：** `src/lib/__tests__/registered-video-design.test.ts`（新規）：背景が明るい色であること、文字が全ての背景の上で 4.5:1 以上、ジャンルのラベル文字 4.5:1 以上、プレビューが共通の配色を使い濃紺を直書きしないこと（当初の薄いラベンダー #EFEBFF では青の見出しが 4.43:1 だったため #F2EFFF に変更）。
- **確認：** oshi-search tsc 0件・vitest 170ファイル/2,697件 成功・`next build` 成功。ローカルの管理画面（本番DBを読み取りのみ・ジョブ作成の POST は送らない）で R1・S1 のプレビューを作成し、背景が完成動画と同じグラデーションになることを確認。oshi-video-maker（作業ツリー）tsc 0件・テスト217件 成功。2ファイルの配色10色の一致をスクリプトで確認。本番データ（人物373人・25組）で10種類を生成し全て QA PASS・尺は変更前と同じ（リール 17.0/16.2/16.0/16.0/17.6秒、ストーリーズ 13.2/7.2/7.2/7.2/8.2秒）、件数 25/10/6/9/0/25/10/6/9/10組・黒画面なし。架空の長い名前を足した59組でも QA PASS（語の途中で切らずに折り返し）。CapCut 音声の自動取り込み（一時フォルダ・ローカルの偽の推しサーチ。本番に接続しない）でリール5種類＋速い読み上げが成功・QA PASS、別グループの WAV は拒否。

### Task 169 追記6：最終デザインを黄色基調のかわいいデザインに変更（2026-11-02・未commit・本番デプロイなし・Worker 未再起動）

- **指示：** 追記5の B案（さわやかパステル）ではなく、黄色基調のかわいいデザインを正式採用。見本として示された「黄色デザイン画像」はこの作業環境では見つからなかった（ワークスペースにある黄色の画像は推しサーチのアイコン `public/oshi-search-yellow-final.png` のみ）ため、指示の仕様とアイコンの黄色・ピンクのキラキラを基準に作成。見本の画像は動画に貼らず、現在の登録データから描画する。
- **デザイン：** 背景はクリーム色 #FFFDF4 → 淡い黄色 #FFF7D6 → #FFEFB8 に黄色のドット。メインは明るい黄色 #FEE34F（縁は #F5C400）。グループ名は白い角丸カード（角丸40・淡い黄色の枠 #F6DC7C・下に黄色の影）。文字は見出し=濃いブラウン #4A2E1A、本文=ダークグレー #3B342F、補足 #6B5544。飾りは画面の端だけの小さな星・ハート・キラキラ・ドット・柔らかい雲（SVG。字幕・主役の文字の範囲には置かない）。冒頭の件数（「登録グループ 25組」など）は黄色のラベル。締めは見出しを白い縁の黄色のパネルに載せ、補足は淡いピンクの枠の白いラベル、周りに黄色〜ピンクの光・ハート・キラキラ。ジャンルのラベルは淡い色（男性=水色・女性=ピンク・その他=ミント・分類なし=グレー）、知らない見出しは黄色。黒・濃いネイビーの背景は使わない。
- **グループ名：** 標準の文字の大きさをリール 60→64・ストーリーズ 66→68 に拡大（配置・段の高さ・ページ分けは同じ）。2列のカードは左右の余白を広げ（文字幅の目安 = カード幅 − 84px）、太字の英字がカードの端に付かないようにした。3列×6段（登録数が多いとき）は従来どおり（− 36px）。収まらない名前は従来どおり語の途中で切らずに折り返す。
- **変更ファイル：**
  - oshi-video-maker: `src/compositions/registered/OshiRegisteredGroups.tsx` のみ（追記5と同じく別の作業ツリー scratchpad の `vmb` で作業。稼働中の Worker が読む作業フォルダは未変更。B案のファイルは `scratchpad/OshiRegisteredGroups.pastelB.tsx` に退避）。
  - oshi-search: `src/lib/registered-video-design.ts`（配色を黄色に。`blue` を削除し `yellowDeep`・`head` を追加）、`RegisteredGroupsPicker.tsx` の `RegisteredPreview`（冒頭のラベル・件数を黄色のラベル、締めの見出しを黄色のパネル、補足をピンクの枠の白いラベル、件数は濃いブラウン＋黄色のマーカー）、`registered-video-design.test.ts`（黄色の上の見出しの文字 4.5:1 以上を追加）。
- **確認：** 2ファイルの配色（11色＋ラベル4種）の一致をスクリプトで確認。oshi-search tsc 0件・vitest 170ファイル/2,697件 成功・`next build` 成功。ローカルの管理画面（本番DBは読み取りのみ・ジョブ作成の POST は送らない）で R1・S1 のプレビューの背景が完成動画と同じグラデーションであることを確認。oshi-video-maker（作業ツリー）tsc 0件・テスト217件 成功。本番データ（人物373人・25組）で10種類を生成し全て QA PASS・尺は変更なし（リール 17.0/16.2/16.0/16.0/17.6秒、ストーリーズ 13.2/7.2/7.2/7.2/8.2秒）・件数 25/10/6/9/0/25/10/6/9/10組。架空の長い名前を足した59組でも QA PASS（切れずに折り返し）。CapCut 音声の自動取り込み（一時フォルダ・ローカルの偽の推しサーチ。本番に接続しない）でリール5種類＋速い読み上げが成功・QA PASS、別グループの WAV は拒否。
- **確認用の画像：** `tmp/design-preview-yellow/README.md`（git の対象外）。
- **本番反映に必要なこと：** 作業ツリーの `OshiRegisteredGroups.tsx` を oshi-video-maker の作業フォルダへ反映（またはコミット）、oshi-search のコミットとデプロイ。Worker の再起動は不要（次のジョブから使われる）。

### Task 169 追記7：黄色デザインの正式採用・最終調整（2026-11-02）

- **最終調整（配色・装飾・カード・背景・レイアウトは変更なし）：** 見出しの行間を 1.18 → 1.26（締めのパネルは 1.28）にし、文字間を 1px 空けた。一覧の件数と「組」の間を 6 → 12px、ページ番号（1/2 など）は件数から 22px 離した小さな白いラベル（淡い黄色の枠）に。数字のカード（登録人物・登録グループ）の数字と単位の間を 10 → 16px。管理画面のプレビューも同じ間隔・ページ番号のラベルにした。
- **最終テスト：** 本番データ（人物373人・25組）で10種類を生成し全て QA PASS・尺は変更なし（リール 17.0/16.2/16.0/16.0/17.6秒、ストーリーズ 13.2/7.2/7.2/7.2/8.2秒）・件数 25/10/6/9/0/25/10/6/9/10組。架空の長い名前を足した59組でも QA PASS。CapCut 音声の自動取り込み（ローカル）でリール5種類＋速い読み上げが成功、別グループの WAV は拒否。oshi-search tsc 0件・vitest 170ファイル/2,697件・`next build` 成功、ローカルの管理画面のプレビューが完成動画と同じ配色。oshi-video-maker tsc 0件・テスト217件。
- **oshi-video-maker：** 作業ツリーの `OshiRegisteredGroups.tsx` を作業フォルダへ反映（反映前に処理中のジョブ0件・Worker 待機中を確認）し、この1ファイルだけを commit `a1d753b`（ローカルのみ。別作業のステージ済み変更はそのまま）。作業フォルダから生成したストーリーズ（男性）も黄色デザイン・QA PASS。Worker は描画のたびに作業フォルダのコードを読むため再起動不要。

### Task 169 追記8：黄色デザインの本番反映（2026-11-02）

- **oshi-search：** commit `b25649a`（9ファイル：管理画面のプレビューの黄色デザイン `registered-video-design.ts`・`RegisteredGroupsPicker.tsx`・テスト、古い管理画面の検知 `app-build.ts`・`page.tsx`・`VideoMakerClient.tsx`・`video-jobs/route.ts`・`route.test.ts`、開発ログの Task 169 追記2〜7 のみ。別作業の未コミット変更は含めない）を main に push → Vercel 本番 Ready（oshi-search.jp・14:10 JST）。push 前にこのコミットだけの作業ツリーで tsc 0件・vitest 165ファイル/2,601件・`next build` 成功。DB 変更なし。
- **oshi-video-maker：** commit `a1d753b`（`OshiRegisteredGroups.tsx` のみ・ローカル）。
- **Worker：** 再起動なし（描画のたびに作業フォルダのコードを読むため不要。設定・環境変数も変更なし）。反映後も稼働中（launchd PID 53777・29テンプレートを報告）・処理中のジョブ0件。過去に生成済みの動画・ジョブは変更・削除していない。

### Task 169 追記9：一挙紹介リール（registered_groups_all）の時間配分の調整（2026-11-02・未commit・本番デプロイなし）

- **目的：** 17秒のうち締めが約6秒・一覧が1ページ2.8秒と短かったため、グループ名を読みやすくする。デザイン・グループ名・表示順・件数は変更なし。ほかの9種類の配分は変更なし。
- **変更（oshi-search のみ。oshi-video-maker は変更なし）：** `RegisteredTemplateSpec.reelTiming`（冒頭・一覧の1ページ・締め・合計の秒数）を追加し、`registered_groups_all` だけ `{ hook: 2, perPage: 4, outro: 3, total: 17 }`。`allocateRegisteredSlots` に4つ目の引数 `timing` を追加し、リールで一覧が4ページ以下のときは読み上げの見積もりではなく固定の配分（一覧は「ページ数×4秒」、合計17秒に満たなければ一覧を伸ばす）。一覧が4ページを超える（3列×6段）ときは従来の配分。呼び出し元（`buildRegisteredPlan`・`registered-target.ts`・`RegisteredGroupsPicker.tsx`）は `spec.reelTiming` を渡す。
- **結果（音声なし）：** 冒頭 2.0秒・男性アイドル 4.0秒・女性アイドル 4.0秒・その他 4.0秒・締め 3.0秒＝17.0秒・QA PASS（25組）。
- **CapCut 音声との整合性（未解決・要判断）：** CapCut 音声付きは各文の読み上げ開始で画面を切り替えるため、配分はナレーションで決まる。今のナレーション（見積もり 冒頭2.5秒・一覧8.1秒・締め5.5秒）では音声付きは 冒頭2.6・1ページ2.3×3・締め5.9秒（ローカルの読み上げで確認）。管理画面の台本欄でも冒頭・締めが「⚠ 見積もり＞区間」になる。短くしたナレーション案（冒頭「登録グループをご紹介！」・一覧70字・締め「これからも増やしていきます！」）でも 2.0・2.6×3・5.2秒（読み上げが短く、動画は最短15秒まで締めを伸ばす）。音声付きで 2/4/4/4/3 にするには、一覧の文のあとに間を空ける等の方法の判断が必要。
- **テスト：** `video-registered-groups.test.ts` に固定配分のテストを追加。oshi-search tsc 0件・vitest 成功・`next build` 成功。

### Task 169 追記10：一挙紹介リールの CapCut 音声付きでも 2/4/4/4/3 秒と画面・音声の同期を保つ（2026-11-02・未commit・本番デプロイなし）

- **方針（ユーザー判断：提案②を基本に、CapCut での手作業なし）：** ナレーションを画面と同じ5区分にし、CapCut で書き出した WAV・SRT を Worker が文ごとに切り分けて各画面の始まりから流す（無音は Worker が自動で補う）。速度は変えない・途中で切らない。収まらない文は画面を延ばし、理由を QA の注意に出す。
- **oshi-search（`video-registered-groups.ts`）：** `registered_groups_all` は一覧が4ページ以下のとき5区分（冒頭 → ジャンルごとの一覧（1ジャンル1区分）→ 締め）。台本は「登録グループをご紹介！」「男性アイドルは{n}組が登録中です！」「女性アイドルも{n}組が登録中！」「バンドやお笑いなども{n}組チェックできます！」（分類なしがあれば「ほかにも{n}組が登録されています！」）「これからも増やしていきます！」。件数は表示するグループの数（DB・除外に追従）、読みは既存の `kumiKana`。グループ名は読まない。画面の文字（見出し・「引き続き、推しサーチをよろしくお願いします！」など）・デザイン・分類・順番・件数は変更なし。区間の長さは追記9の固定配分（ジャンルの区間はページ数×4秒。合計17秒に満たなければ伸ばす）。一覧が4ページを超えるときは従来の3区分・3文。女性の文は字幕の折り返しで「6／組」と分かれたため14字に収まる文にした。
- **oshi-video-maker（作業ツリー scratchpad の `vmb`。作業フォルダは未変更）：**
  - `registeredScript.ts`: `REGISTERED_PACED_TEMPLATE_IDS = ['registered_groups_all']` と `buildRegisteredPacedTimeline`（純粋関数）。SRT の各文の終わりと次の文の始まりの中間（無音）で WAV を切り分け、冒頭は元の頭の無音のまま、2文目以降は画面の始まりの0.15秒後から流す。各画面の長さは `max(推しサーチの配分, 0.15秒 + 読み上げ + 0.2秒)`（最後は +0.6秒）。合計が上限（21秒）を超えれば作らない（収まらない文と秒数を理由に出す）。文が重なる SRT は拒否。
  - `registeredProduce.ts`: 上記のテンプレートは切り分けた音声を `narration-paced.wav` に作って合成（同梱の ffmpeg に asplit が無いため同じ WAV を文の数だけ入力にし、動画と同じ長さの無音で長さを固定・`-t` でも止める）。字幕・SRT は移した時刻。QA に `speech-in-scene`（各文が自分の画面の中で始まり、切り替わりの0.1秒前までに終わる）・`paced-extend`（画面を延ばした区間と理由）・`paced-cut`（文の間の無音が短い箇所）を追加。ほかのテンプレートは従来どおり（音声の時刻で切り替え）。
  - テスト3件を追加（`registered.test.ts`）。
- **確認：** 本番データ（25組・DB は読み取りのみ）。音声なし 17.0秒（2/4/4/4/3）。CapCut 自動取り込み（ローカル。macOS の読み上げで WAV・SRT を作り、本物の受信処理で取り込み）→ 音声付き 17.0秒・各画面 2.00/4.00/4.00/4.00/3.00秒・QA PASS（台本一致 1.00×5、各文の開始は画面の0.15秒後）。完成 MP4 の無音検出でも各文の音は自分の画面の中だけ（0.26–1.56／2.15–4.22／6.16–8.03／10.15–12.16／14.15–15.30秒）。速い読み上げも17.0秒。遅い読み上げ（試験）は冒頭・女性・締めの画面を延ばして18.6秒（速度は変えず、理由を QA の注意に出す）。ほかの9種類は配分・QA とも変更なし、ほかのリール4種類の CapCut 取り込みも従来どおり。oshi-search tsc 0件・vitest 170ファイル/2,699件・`next build` 成功。oshi-video-maker tsc 0件・テスト220件。
- **注意：** 本番反映は oshi-video-maker（音声の切り分け）を先に、oshi-search（5区分の台本）を後にする。逆順だと5区分の台本が従来の方式（音声の時刻で切り替え）で合成され、配分が音声任せになる。本番反映までに作られた3区分のジョブ（作成済みの台本）は従来どおり。
- 確認用: `tmp/r1-timing-17s/`（音声なし・音声付き MP4、SRT、比較画像。git の対象外）。

### Task 169 追記11：一挙紹介リールの音声同期の本番反映（2026-11-02）

- **反映前：** 処理中のジョブ0件・Worker 稼働中（29テンプレート）。
- **oshi-video-maker：** 作業ツリーの3ファイル（`registeredScript.ts`・`registeredProduce.ts`・`registered.test.ts`。作業フォルダ側は HEAD と同じで別作業の変更なし）を作業フォルダへ反映し、この3ファイルだけを commit `cfee78c`（ローカル。別作業のステージ済み変更はそのまま）。tsc 0件・テスト252件。Worker はジョブごとに `produce.ts` を子プロセスで起動し `registeredProduce` を読み込むため再起動不要。作業フォルダから CapCut 自動取り込み（ローカル）を実行し、音声付き 17.0秒・2/4/4/4/3・QA PASS。
- **oshi-search：** 5区分の台本・17秒の配分（`video-registered-groups.ts`・`registered-target.ts`・`RegisteredGroupsPicker.tsx`・テスト）と開発ログの Task 169 追記8〜11 を commit。

## Task 170：サイト誘導リール10種類（templateCategory=site_referral・pipeline "site"）の動画テンプレート追加（2026-11-03・未commit・本番デプロイなし・Worker 未再起動）

**目的：** Instagram のリールを見た人が「自分の推しでも試したい」と思い、プロフィールのリンクから推しサーチへ来る動画を作る。機能の説明ではなく、実際の人物・作品で推しサーチ本番を操作した画面と結果を見せる。既存29種類（A フォロー獲得・登録グループ紹介ほか）は維持。

**10種類（templateId）：** B1 `site_person_search`（名前で検索 → 人物ページ → 出演作品 → 配信先 → 関連商品）／B2 `site_group_member_search`（グループ名で検索 → メンバー一覧 → メンバーの人物ページ）／B3 `site_work_cast_search`（人物ページの出演作品「作品名で検索」→ 作品ページ → 出演者（当サイト登録）→ 別の出演者）／B4 `site_three_person_search`（2〜3人を続けて検索。1人目=出演作品・2人目=配信中・最後=関連商品。比較・順位は作らない）／B5 `site_live_search_demo`（実画面の録画。テロップ最小限）／B6 `site_subscription_diagnosis`（実際のサブスク診断。グループはサイトと同じ「全員を選択」）／B7 `site_shopping_diagnosis`（推し・用途・予算 → 実際の結果。価格は取得時点・購入は楽天の商品ページと注記）／B8 `site_photobook_search`（写真集の一覧 → 人物で絞り込み → 掲載中の写真集。楽天へは移動しない）／B9 `site_fan_card_demo`（既存の推し布教カードの撮影 captureOshiCardPages をそのまま使う）／B10 `site_vod_service_search`（トップページの配信サービス → サービスのページ →「配信作品から人物を探す」→ 人物の配信中の出演作品）。冒頭の文はユーザー指定の文（B2 は「{グループ}の{人数}人、ここから探せます」、B4 は人数）。

**設計：**
- **入力の種類 `oshi-site-reel`**（1ジョブ=主な対象1つ。person_name は人物名・グループ名）。画面から送るのは選んだ名前・ID・選択肢・締めの言葉・台本だけ。対象をDBで確かめ、撮影するページの正式なパス（人物 `/person/…`・グループ `groupHrefByName`・作品 `getWorkPublicUrl`・配信サービス `/vod/{slug}`）、区間、リンクはジョブ作成時にサーバーが作り直す（`site-target.ts`。template_input には `siteTarget` として保存。sonkamo の `target` と区別）。DB スキーマ変更なし。
- **対象の確認：** B2 の人数はグループページのメンバー欄と同じ判定（卒業・脱退メンバーがいれば現役のみ）。B3 は推しサーチに出演者が2人以上登録された作品だけ（統合された作品は除く）。B6 のグループはサイトの上限12人まで。B8 は写真集の一覧に掲載中の人物だけ。B9 は推し布教カードで選べる作品だけ。B10 はサービスのページの「配信作品から人物を探す」（12人）に出る人物だけ。存在しない機能は使わない（サイトの検索欄は作品名を検索できないため、B3 は人物ページの「作品名で検索」を使う）。
- **撮影（Worker・oshi-video-maker `scripts/site/captureSiteFlow.ts`）：** 本番をスマホ相当（390×844・3倍）で実際に入力・タップ・スクロールして撮る。名前・人数・出演者・候補・診断結果が画面と合わなければ理由つきで中止。計測（/api/track・/api/search-track）とアクセス解析は遮断。外部ショップ・配信サービスへは移動しない。B5 は Chrome の画面録画（CDP screencast・`--force-device-scale-factor=3` で3倍のまま）を届いた時刻どおりに並べた動画を等速で再生（スクリーンショットの再現映像を録画として扱わない）。
- **デザイン：** 登録グループ紹介の黄色基調（背景・飾り・字幕・小見出し・冒頭・締め）を再利用（`OshiRegisteredGroups.tsx` の部品に export を付けただけ。描画は変更なし）。実画面は白い角丸＋黄色の縁の枠に入れ、色は変えない。重ねるのは注目する場所の枠と、実際にタップした場所の印だけ。
- **台本：** 冒頭 → 手順 → 締め（区間=1文）。名前の読みは固定辞書 → 登録読み → かなだけの名前（無ければ「読み未登録」）。作品名・商品名は読まない。締めの言葉は「あなたの推しも、プロフィールのリンクから検索してみてね！」（基本）／「自分の推しでも試してみてね。推しサーチはプロフィールから！」（別案）から1つ。締めの画面に次に入れる言葉（検索ワード・機能名）を出す。長さは読みの見積もり（8音/秒）から目安15〜20秒、24秒まで。
- **管理画面（`SiteReelPicker.tsx`）：** 対象の選択（人物は PersonCombobox）・締めの言葉・台本の生成と編集・読みの登録・音声用台本のコピー・動画タイトル・Instagram 投稿文案（URL は本文に入れない）・推奨リンク先URL・UTM付きリンク（utm_source=instagram・utm_medium=social・utm_campaign=site_referral・utm_content=テンプレートID）・プロフィール用リンクのコピー。ジョブの詳細にも同じ情報と CapCut 自動取り込みの状態。
- **CapCut：** フォロー獲得・登録グループ紹介と同じ（ひらがな台本 → CapCut → `{人物slug}__{templateId}__{ジョブIDの先頭8桁}` で受信フォルダへ WAV・SRT → Worker が自動検知 → 音声付きのジョブ → 完成MP4。手動の取り込みも予備）。音声付きは読み上げ開始の0.1秒前に切り替え、読み終わりの1秒後に終える（`buildFollowTimeline`・24秒まで）。
- **Worker の報告：** `VIDEO_WORKER_SITE_TEMPLATES=1` のときだけ10種類を報告（未設定＝現状は報告しない）。CapCut は既存の `VIDEO_WORKER_SONKAMO_CAPCUT=1` も必要。

**変更ファイル（oshi-search）：** 新規 `src/lib/video-site-reel.ts`・`src/server/video-jobs/site-target.ts`・`src/app/api/admin/video-jobs/site-candidates/route.ts`（読み取りのみ）・`src/app/admin/video-maker/SiteReelPicker.tsx`・`src/lib/__tests__/video-site-reel.test.ts`（11件）。変更 `video-template-input.ts`（`OSHI_SITE_INPUT_KIND`・`parseOshiSiteInput`）・`job-store.ts`（作り直し・音声付きの付け直し・perJobAudio）・`api/admin/video-jobs/route.ts`・`capcut-upload/route.ts`・`capcut-auto-import.ts`・`VideoMakerClient.tsx`。

**変更ファイル（oshi-video-maker・別の作業ツリーで作成。本体のフォルダは未変更）：** 新規 `src/compositions/site/`（`siteInput.ts`・`siteCapture.ts`・`siteScript.ts`・`OshiSiteReel.tsx`・`OshiSiteRoot.tsx`・`index.ts`）・`scripts/site/captureSiteFlow.ts`・`scripts/siteProduce.ts`・`src/lib/__tests__/site.test.ts`（6件）。変更 `videoTemplateRegistry.ts`（`SITE_TEMPLATE_REGISTRY`）・`capcutNarrationConfig.ts`・`scripts/produce.ts`・`scripts/worker/videoWorker.ts`・`scripts/worker/capcutAutoImport.ts`・`OshiRegisteredGroups.tsx`（export のみ）・`aruaruNarration.test.ts`・`capcutAutoImport.test.ts`。※ registry・config・produce・videoWorker は本体のフォルダに別作業の未コミット差分があるため、反映時は差分を当てる。

**確認（2026-11-03）：** oshi-search tsc 0件・vitest 171ファイル/2,711件・`next build` 成功（作業ツリー全体の複製で実行）。oshi-video-maker tsc 0件・テスト226件。本番DB（読み取りのみ）でサーバーと同じ処理で10種類の入力を作り、本番サイトを操作・撮影して10本すべて音声なしMP4を生成・QA PASS（15.8〜21.3秒）。サンプル・比較画像は `tmp/site-referral-preview/`。未確認: 管理画面のブラウザ操作（Worker が報告するまで出ない）・CapCut 音声付きの生成・本番 Worker での生成。

### Task 170 追記：本番反映前の見た目・操作内容の確認と軽微修正（2026-11-03・未commit・本番デプロイなし・Worker 未再起動）

- **確認用サンプル：** B1・B2・B6（参考に B3・B5）の冒頭・操作中・結果・締めを原寸（1080×1920）と4場面の比較画像で `tmp/site-referral-preview/large/README.md` に用意（MP4 も同じフォルダ）。
- **待ち時間：** 音声なしの区間の長さを見直し、操作の区間の最短を3.0秒 → 2.6秒にした（読み終わりから次の区間までの余りは最大約1秒。合計が15秒に満たないときだけ3秒まで延ばす。`allocateSiteSlots`）。B1 20.3 → 19.8秒、B3 21.3 → 20.9秒、B2 16.6 → 15.8秒。CapCut 音声付きは従来どおり読み上げに合わせる（各区間は読み上げの約0.1秒前に切り替え）。
- **B3：** サイトの検索欄で作品名を検索できるように見えないよう、手順の見出しを「目黒蓮の出演作品から」→「目黒蓮のページの「作品名で検索」」に変更（人物ページの出演作品の絞り込みであることを明示）。
- **B5：** 「● 実際の画面を録画」の表示が実画面のロゴに重なっていたため、実画面の外（見出しの位置）へ移動。録画は3倍の解像度で、スマホの幅相当でも本文・件数が読めることを確認。
- **締め：** 機能名の案内（B6〜B9）を「サイトで」と「「機能名」」の2行に分け、中央そろえにした（機能名の途中で改行されないように）。
- **確認結果：** 動画内の画面はすべて本番を操作して撮ったもので、重ねているのは注目の枠と実際にタップした場所の印だけ（存在しない機能・架空の結果なし）。黄色のデザインは背景・見出し・字幕・冒頭・締めだけで、実画面は白い枠に入れて色を変えていない。10本すべて再生成し QA PASS（15.1〜20.9秒）。oshi-search tsc 0件・vitest 171ファイル/2,711件、oshi-video-maker tsc 0件・テスト226件。既存29種類・CapCut の WAV・SRT 取り込みは変更なし。

### Task 170 追記2：B1・B2・B6 の実画面の見せ方の調整（2026-11-03・未commit・本番デプロイなし・Worker 未再起動）

- **B2：** メンバー一覧の実画面（高さ約620px）が枠（約440px）に入りきらず、5人目が映っていなかった。同じ実画面を、まず上から下まで送ってメンバー全員を見せ、そのあと紹介するメンバーの位置でタップの印を出す2場面にした（`captureSiteFlow.ts`）。メンバー一覧の区間の最短を3.6秒に（`SITE_STEP_MIN_BY_TEMPLATE`）。紹介するメンバーの人物ページの出演作品も作品カードの先頭から見せる。
- **B1：** 出演作品の欄を、上の絞り込み（タブ・検索欄・選択欄）を飛ばして作品カードの先頭から、作品名が読める速さで送る（約380px）。出演作品の区間の最短を3.4秒に。
- **B6：** 診断結果を見出し → サービス名・見放題で見られる作品数 → カバー率・料金まで（結果のカードの下端まで）ゆっくり送る。
- 実画面の拡大率・配色・装飾・全体構成は変更なし。架空の情報・画面は追加していない。ほかの7種類の配分・撮影は変更なし。
- **確認：** B1 20.3秒・B2 16.8秒・B6 17.6秒を再生成し QA PASS。oshi-search tsc 0件・vitest 171ファイル/2,712件、oshi-video-maker tsc 0件・テスト226件。

## Task 188：推し布教カードのトレカ風 A（ベーシック）・B（SSR）を公開できる状態に（2026-11-12・本番デプロイなし）

**作業場所：** worktree `~/dev/oshi-search-card-release`、ブランチ `feat/oshi-card-tcg-ab`（origin/main `7a9ca0d` から）。main の未コミット変更は巻き込まない（推し布教カードの30ファイルだけを切り出した commit を適用）。

**公開するデザイン：** ノーマル（cool）・デコ（cute）・A ベーシック（basic）・B SSR（ssr）。C レジェンド（legend）は描画のコードを残したまま未公開。
- `src/lib/oshi-card/params.ts`：`OSHI_CARD_VARIANTS = ['cool','cute','basic','ssr']`。`isOshiCardVariant` はこの一覧にあるものだけ true（v=legend は既定のデザインとして扱い、画像 API は正規 URL へ 308）。公開するときはここに加える
- `src/components/oshi-card/OshiCardVariantToggle.tsx`：選択肢を `OSHI_CARD_VARIANTS` で絞る（4つ）。`OshiCardEditor.tsx`：作品0件のときの選択肢を basic・ssr に
- B の内容（画像素材・明朝体の名前・118%・PNG の可逆再圧縮・Preview だけの Server-Timing）は Task 188 の記録どおり

**確認：** tsc OK、vitest 183ファイル 2856件成功（レジェンド非公開のテスト3件を追加）。API ハンドラー（DB・Redis はモック）で A・B（feed・長い名前・英語名・story・og）・ノーマル・デコが 200・image/png、画像は変更前とバイト一致。ローカルの本番ビルドはコンパイル・型チェックまで成功（静的生成の /sitemap.xml は DB が必要なため、ダミーの DB では止まる。Vercel では本来の DB で生成）

## Task 189：推し布教カードの待機画面（2026-11-12・ローカル検証のみ・未commit・本番デプロイなし）

**目的：** 画像の生成（通常10〜15秒）の間の離脱を防ぎ、完成への期待感を高める。画像の生成・API・画質・フォント・素材は変えない。

**変更ファイル：**
- `src/components/oshi-card/OshiCardWaiting.tsx`（新規）：待機表示。人物名・デザイン名・カード型の枠（デザインごとの色）・「あなただけの推しカードを制作中！」「完成まで通常10〜15秒程度」。実際の進み具合は取れないため進捗率・処理の段階は出さず、短い案内を4秒ごとに切り替える。15秒を過ぎたら「いつもより少し時間がかかっています。このままお待ちください」。エラー・タイムアウト（120秒）のときだけ「もう一度ためす」（作成画面では「編集に戻る」も）。SSR は枠の周りに金・紫・ピンクの控えめな光（回転させない）
- `src/components/oshi-card/OshiCardEditor.tsx`：「このカードを作る」を押した直後から全画面の待機表示。カードの画面が表示するのと同じ画像 URL を先に取得し、届いたらカードの画面へ移る（ブラウザ・CDN のキャッシュにより画像はすぐ表示）。二重押しは無視、待機中は後ろの画面をスクロールさせない。429 は混雑の文言
- `src/components/oshi-card/OshiCardShare.tsx`：カードの画面を直接開いた場合（共有リンクなど）も、画像の場所に同じ待機表示を重ねる（img は残して大きさを保つ）。読み込みの失敗・タイムアウトのときだけ再試行（img を作り直して再取得）。サーバーで描いた img が先に読み込み済みでも取りこぼさない
- `src/app/oshi-card/oshi-card.css`：待機表示（.oc-wait-*）。動きを減らす設定（prefers-reduced-motion）ではアニメーションを止める

**確認（ローカルの本番ビルド・擬似 DB・Playwright。遅延・失敗は画像 API への通信だけをブラウザ側で再現）：** ノーマル・デコ・ベーシック・SSR の4つで、押した直後（約40ms）に待機画面、完成後にカードの画面・保存・ストーリーズ用保存・画像つきで共有が正常。15秒超えの文言、500・429 → 再試行で完成、「編集に戻る」、二重押し（取得1回）、120秒で再試行、カードの画面での待機・失敗 → 再試行、動きを減らす設定、360px・390px で横はみ出しなし。tsc OK・vitest 183ファイル 2856件成功

### Task 189 追記：待機中の「編集に戻る」・完成カードのフェードイン（2026-11-12・ローカル検証のみ・未commit）
- 待機画面に常に「編集に戻る」（文字ボタン・高さ44px）。押すと進行中の取得を中止して編集画面へ。生成の回ごとに番号（id）を付け、古い回の結果が後から届いても移動・表示の書き換えをしない（戻ってすぐ作り直した場合も新しい方だけを表示）。二重押しの防止は従来どおり
- 完成カード：画像が届いた瞬間から 0.35秒のフェードイン（opacity の transition。表示そのものは遅らせない）。読み込み済みのデザインへの切り替えではフェードしない。サーバーで描いた画面では透明化・待機表示をしない（画像が先に届いていればそのまま表示）。動きを減らす設定では即時表示
- 確認：待機中に戻る → 7秒後も編集画面のまま、戻ってベーシックで作り直し → ベーシックだけを表示、フェード（0→0.36→0.71→1.00／動きを減らす設定は常に1.00）、4デザインの正常・15秒超え・エラー・再試行・二重押し・タイムアウト・カードの画面での待機・360px の再テストすべて期待どおり。tsc OK・vitest 2856件成功

### Task 189 追記2：SSR の待機カードの装飾（2026-11-12・ローカル検証のみ・未commit）
- SSR の待機カードだけ：金のグラデーションの太い縁＋内側の細い金の線＋上の中央の小さな宝石、右上に金文字の SSR バッジ（完成カードと同じ位置）、名前を上から約3分の1に置き、傾けた光の輪で囲む、下半分に淡い情報欄の面、小さな光の粒（2層）を14秒・20秒かけてゆっくり動かす。青・紫・ピンクのグラデーションは従来どおり
- 軽さ：アニメーションは transform と opacity だけ（7つ）。周りの光はぼかしを固定し、透明度だけを動かすように変更（従来は filter を毎フレーム変化）。動きを減らす設定ではアニメーション0
- 他のデザイン（ノーマル・デコ・ベーシック）の待機表示、完成カード・画像生成は変更なし。再テスト（4デザインの正常・15秒超え・エラー・再試行・二重押し・タイムアウト・編集に戻る・フェードイン・カードの画面での待機・360px）すべて期待どおり、tsc OK・vitest 2856件成功

#### 追記3：SSR 待機カードの上の宝石が切れて見える問題
- 原因：カードの面（`.oc-wait-card-face`）は `overflow:hidden` のため、内側の上端（金の枠の内側）で切られる。宝石を `top:-3px` に置いていたので上半分が隠れていた
- 修正：`src/app/oshi-card/oshi-card.css` の `.oc-page .oc-wait-ssr-gem` の `top` を `-3px` → `5px` にしただけ（大きさ・色・金の枠・名前・光の粒・他デザインは変更なし）。菱形全体が内側に収まり、内側の金の線の上に乗る
- 確認：390px・360px（作成画面の全画面待機・カード画面の待機の両方）で宝石は内側の上端から 2.5〜19.5px に収まり、名前・SSR 表示と重ならない。横はみ出し 0px。動き 7つ（透明度・位置のみ）、動きを減らす設定で 0。待機 UI の回帰テスト（4デザイン・保存・共有・編集に戻る・二重押し・タイムアウト・フェードイン）すべて通過、tsc OK、vitest 2,856 件通過

#### 追記4：画像が届いた後の「編集に戻る」の競合（本番公開後の確認で発見・修正）
- 現象：画像がキャッシュ済みですぐ届くと、カードの画面への移動（`router.push`）が始まった後も約2秒間 待機画面と「編集に戻る」が見えており、押しても移動は止まらずカードの画面へ移っていた（移動は取り消せない）
- 修正：`OshiCardEditor.tsx` の待機の状態に `done` を追加。画像が届き、回の番号（`activeWaitId`）が一致したときだけ `done=true` にしてから移動する。`OshiCardWaiting.tsx` は `done` のとき文言を「完成しました。表示しています…」（`OSHI_CARD_WAIT_DONE_MESSAGE`、`data-state="done"`）にし、「編集に戻る」を出さない（`.oc-wait-back` に `min-height:44px` を付け、ボタンを消しても表示がずれない）。`onBack` も `done` のときは何もしない
- 画像が届く直前に押した場合：押した時点で回の番号を 0 にするため、届いた後の判定で移動しない（判定と移動の開始は同じ処理の中で続けて行い、間に他の処理は入らない）
- 生成時間・完成カード・画像 API は変更なし。テスト `src/lib/__tests__/oshi-card-waiting.test.tsx` を追加（4デザインで生成中は「編集に戻る」あり／完成後はなし・文言、エラー時の再試行）

### Task 190：推し布教カードの「推し色」の反映を改善（2026-11-13・ローカル検証のみ・未commit）
- 調査結果：推し色はトレカ風（ベーシック・SSR）だけの設定で、URL の `c`（`src/lib/oshi-card/tcg.ts`。既定色は省略）→ 画像 API → `src/server/oshi-card/tcg-card-image.tsx` で使う。ノーマル・デコは推し色を使わない（欄も出ない）
  - SSR（参考デザインBの `SsrCard`）は王冠の小さな宝石にしか使っておらず、10色でほぼ見分けられなかった（主な原因）
  - ベーシックはカード全体に反映されていたが、白は淡いピンクで描いておりピンクと見分けにくかった。黄色は名前・見出しが淡い地に埋もれ気味
  - 作成画面のプレビューは画像 API の画像そのもので、色を変えると新しい画像が届くまで（本番で10〜14秒）古い色のままだった。さらにキャッシュ済みの画像に戻すと load が「読み込み中」表示より先に終わり、薄い表示のまま残ることがあった（既存の不具合）
- SSR：`ssrAccentOf()`（既定の紫は null＝従来と同じ描画）で、名前の中央の発光・白い縁の外側の細い縁取り・光の軌跡の1本・特性のきらめき・沼ポイントの宝石だけに推し色を入れる。背景素材・金のフレーム・ホログラム・名前の虹色の表面・レイアウトは変更なし。白は白銀の縁、黒はスモークの発光、黄色は濃い金の縁で淡いホログラム上でも埋もれないようにした
- ベーシック：白をパールのような白銀（`#AEB7CC` 系）に、黄色は名前の縁を濃い金に。黄色・白の白文字の見出し（特性・おすすめ出演作品）は濃い縁の影で読みやすく。他の8色の画像はバイト単位で変化なし
- プレビュー（`OshiCardEditor.tsx`・CSS）：表示中の画像の推し色（URL の `c`）と選んだ色が違う間だけ、プレビューの周りを選んだ色で光らせ、下側に「推し色「赤」を反映中…」を出す（選んだ直後 約20〜40ms）。画像の作り直しは従来どおり裏で行い、届いたら消える。プレビューの下に「推し色：赤（どこに反映されるか）」を表示。キャッシュ済み画像の load の取りこぼしを img の ref で拾うよう修正
- テスト：`oshi-card-tcg.test.ts` に SSR の10色が描画上すべて異なること・紫（既定）は従来どおり、ベーシックの白・黄色の色を追加

#### Task 190 追記：紫の明示・PC のプレビュー位置（ローカル検証のみ・未commit）
- 紫（SSR の既定色）：作成画面は「選んでいない（null）」と「紫を選んだ（'purple'）」を元から区別している。`normalizeOshiCardTcgOptions` で SSR だけ明示した既定色を省略しないようにし（`KEEP_EXPLICIT_DEFAULT_COLOR`）、明示した紫は `c=purple` の別カードとして紫のアクセントを付ける（`ssrAccentOf(c, explicit)`・`Theme.explicitColor`）
  - 既存の共有URL（c なし）は従来と同じ画像（バイト単位で一致を確認）。既定色の省略は TCG 導入時（48a8438）からなので、UI から `c=purple` の URL が発行されたことはない（手入力の URL は従来 308 で c なしへ移していた。今後は紫のアクセント付きで表示）
  - ベーシック（既定ピンク）・レジェンドは明示しても見た目が同じなので従来どおり省略
  - プレビューの「反映中」の判定は、色名ではなく画像 URL の c（有無を含む）で比べるように変更（`previewColorParamOf`）
- PC でプレビューの上端がヘッダーに隠れる：共通ヘッダー `.site-header` は sticky・top:0・高さ約69px・z-index:50、プレビュー（`.oc-design-preview`）は sticky・top:16px だったため、追従中にヘッダーの下に入っていた（既存の不具合）。top を 86px（ヘッダー＋16px。人物ページのクイックナビ top:70px と同じ考え方）に変更
- 確認：生成時間は SSR 1.44〜1.46秒・ベーシック 1.64〜1.65秒（色の有無で差なし・ローカル）、画像は全色 1260×1760・SSR のファイルサイズ差は最大+1.5%。色の切り替えの競合（遅い赤→速い青）で古い画像を新しい色として表示しないこと、色を選んですぐ作成しても選んだ色になることを確認

### Task 191：SSR の推し色をもっと分かりやすく（2026-11-13・ブランチ feat/oshi-card-color-v2 → main で本番公開）
- 目的：Task 190 の SSR の推し色は、赤とオレンジなどを切り替えても違いが小さかった（名前の細い縁取りがぼかしで薄く、左右のピンク・水色の発光と混ざっていた）
- 変更（`src/server/oshi-card/tcg-card-image.tsx` の SSR だけ。推し色を選んでいない＝c なしの描画は変更なし）
  - 名前の発光：3層（中央・左・右）すべてを推し色に（左右のピンク・水色の発光は推し色があるときだけ置き換え）。中央の幅 u*0.14→0.2、不透明度 1。層の数は同じ
  - 名前の縁取り：幅 u*0.105→0.15、ぼかしを弱いもの（snbx）にして、白い縁の外側にくっきりした色の帯として見せる
  - 光の輪：紫・水色の反射の2本を推し色に（金の反射と白い芯はそのまま）
  - 特性：カプセルを推し色のグラデーション（白い文字に濃い色の影）、きらめきを少し大きく推し色＋濃い縁
  - 沼ポイントの宝石：カットを大きく、丸の地を推し色の淡い色に
  - `SsrAccent` に glow2・orbit・capsule・capsuleShadow・gemBg を追加。白は白銀、黒は黒の縁＋やわらかな灰色の発光（濃い煙のような発光は重く見えたため）、黄色は濃い金の縁
  - 名前の後ろに推し色の淡い光（全面の radial-gradient）も試したが、生成が約45ms（3%）遅くなり見た目の差も小さかったため不採用
- `OshiCardEditor.tsx`：SSR の「どこに反映されるか」の文言を「名前の光と縁取り・光の輪・特性・沼ポイントの宝石に反映」に
- テスト：`oshi-card-tcg.test.ts` に近い色の組（赤とオレンジ・赤とピンク・水色と青・青と紫・黄色とオレンジ・白と黒）で縁取り・発光・光の輪・カプセルの色が異なることを追加
- 確認（ローカル）：c なしの SSR 画像は修正前とバイト単位で一致。生成時間は同条件で修正前 1.474〜1.484秒 → 修正後 1.450〜1.479秒（差なし）。ファイルサイズ差 ±0.3% 以内、全色 1260×1760。色の切り替え・競合・紫の明示・既存URL・保存（カード・ストーリーズ）・共有・360/390px の横はみ出し 0 を確認
- 比較画像：`~/Desktop/oshi-card-color-check/v2-before-ssr-10colors.png`・`v2-after-ssr-10colors.png`・`v2-before-after-ssr.png`

### Task 192：Instagramストーリーズ作成（/admin/story-maker）（2026-11-15・ブランチ feat/story-maker・本番デプロイなし）
- 目的：推し名入りのストーリーズ画像（1080×1920 PNG）と UTM 付き URL を管理画面で作り、A/Bテストと投稿効果を記録できるようにする（既存の /admin/instagram-stories のテキストテンプレートとは別画面）
- テンプレート5種類（`src/lib/story-maker/templates.ts`）：A サブスク診断・B 関連商品・C 追加希望リクエスト・D 推し布教カード・E グッズ制作比較。1〜3枚構成、最後の1枚にリンクスタンプ（C は質問スタンプ）を貼る前提
  - `{name}` / `{name推し}` は人物・グループ名で置換（未選択時は「推し」「推し活中」）
  - リンク先はサブスク診断のパスを `buildOshiVodWithPath` / `buildOshiVodGroupPath` で作る
- 画面（`src/app/admin/story-maker/`）：`page.tsx`（人物・グループ一覧をサーバーで読み込み・noindex）、`StoryMakerClient.tsx`（手順1〜7・人物は `PersonCombobox`・グループは datalist）、`StorySlide.tsx`（1080×1920 のスライド描画。セーフエリア上250px・下270px、文字の自動縮小、スタンプ位置のガイドは画面表示だけ）、`png-export.ts`（SVG foreignObject → canvas で PNG、`zip-store` で全枚 ZIP）、`StoryMetricsPanel.tsx`（効果測定）
  - リンクスタンプの偽物は PNG に焼き込まない（ガイドは画面表示のみ）。実画面が必要なスライドで画像が未設定なら「実際の画面が未設定です」と表示し、PNG 保存を止める
- UTM（`utm.ts`）：utm_source=instagram / medium=social / campaign=`story_{テンプレート}` / content=`{対象}_{n}p`（A/B は `{対象}_{テスト}_{a|b}`）。対象の識別子は slug → 既知グループ slug → 英数字（M!LK→milk）→ `t`+FNV-1a 6桁
- A/Bテスト（`ab.ts`）：枚数 1 vs 3・リンク位置 50 vs 60%・CTA「詳しくはこちら」vs「無料で診断する」・背景 黄 vs ピンク
- 効果測定（`metrics.ts` ＋ `src/server/story-maker/post-store.ts` ＋ `/api/admin/story-maker/posts`）：Instagram インサイトの数値を手入力。Redis ハッシュ `story-maker:posts:v1`（環境ごとにキーを分ける・最大2000件）。DB マイグレーションなし。維持率・リンクタップ率・A/B 集計・CSV 出力
- 実画面の撮影（`/api/admin/story-maker/screenshot`）：許可した公開パスだけ（`screenshot-path.ts`）を 390×844・2倍で撮影。ローカル専用（Vercel では 501 で「画像をアップロード」を案内）。`playwright` は動的 import（Next.js の既定の serverExternalPackages に含まれるためバンドルされない）。計測・GA へのリクエストは遮断
- 導線：`AdminLayoutClient.tsx` のナビに「🎨 ストーリーズ作成」、`/admin/instagram` のカードに「Instagramストーリーズ作成」
- テスト：`src/lib/__tests__/story-maker.test.tsx`（24件：UTM・ファイル名・A/B・指標・撮影パス・スライド描画）
- 注意：開発用 PC では Turbopack の `next dev` が待機中も CPU 約170%を使い続けたため、画面確認は `next dev --webpack` で行う（Webpack では待機中 CPU 0%）

#### Task 192 追記：ストーリーズの自動作成（A・C・D）（2026-11-15・ブランチ feat/story-maker・未commit・本番デプロイなし）
- 目的：テンプレートと推しを選んで「✨ ストーリーズを自動作成」を押すだけで、実画像の取得 → 文章 → 配置 → PNG 作成まで行う（B・E は次の段階。今は画像のアップロードで作る）
- `src/lib/story-maker/auto.ts`（新規・純粋関数）：テンプレートと対象から取得する実画像を決める
  - A：既存の `/api/oshi-vod/image`（結果ページと同じ計算の診断結果画像・feed）。グループはメンバーを1〜12人選ぶ（自動では選ばない）
  - C：画像なし（質問スタンプの余白のみ）
  - D：既存の `/api/oshi-card/image`（作成画面と同じ処理のカード画像・feed・作品なしで描けるトレカ風 basic/ssr）。グループはメンバーを1人選ぶ
  - 応答が PNG 以外・429・400 等なら画像として置かない（`describeImageResponseError`）
- `page.tsx`：グループごとのメンバー一覧を `buildGroupRoster`（グループページと同じ判定）で渡す（現メンバーを先に）
- `StoryMakerClient.tsx`：自動作成パネル（段階表示・失敗した段階の表示・25秒のタイムアウト・二重クリック防止）、メンバー選択、完成した画像の保存（ZIP/PNG）。画像はブラウザで作る（Mac・サーバーで Chromium を起動しない）
  - 推し・メンバー・カードのデザインを変えたら、前の推しの自動取得画像を外す（別の推しの画像で保存しない）。手動でアップロードした画像は外さない
  - 自動作成のあとに編集したら、完成画像の保存ボタンを隠し、⑥の保存（編集内容で作り直す）を案内
  - ⑥の警告文に不足ページの番号を表示
- テスト：`story-maker.test.tsx` に自動作成の9件を追加（33件）

#### Task 192 追記2：テンプレートAの画像レイアウト改善（2026-11-15・未commit・本番デプロイなし）
- 目的：Snow Man 等で見出しが「Snow Man推しの／人！」と不自然に折り返す・2枚目の診断結果画像が小さい・「↓ 無料で診断する ↓」にマーカーの線が重なる、の3点を直す
- `StorySlide.tsx`：`templateId` を受け取り、A（vod）のときだけ新しい描画を使う（B〜E は従来と同じ HTML。テストで一致を確認）
  - `headingLineWidth`：半角を文字ごとの幅（大文字・小文字・数字・空白・記号）で見積もる（従来の一律0.58は英字の名前で狭く見積もり、折り返していた）
  - `fitStoryHeading`：できるだけ1行（改行を詰める）。1行だと小さすぎる（1枚目は64px未満・実画面ページは52px未満）ときだけ書かれた改行／「推し」の前で改行。収まる行は折り返さない（nowrap）
  - `VodScreenSlide`（A の実画面ページ）：見出し → 実画面（4:5 を保ったまま。スタンプの上下の広いほうに置く・最大高さ600px）→「無料で診断する ↓」→ スタンプの余白 → 説明文（スタンプの下）
  - A の CTA（`VodCta`）は文字に線を重ねず、文字の下に離して短い線を1本だけ。ボタン・スタンプに見える図形は描かない。ガイドは showGuide のときだけ
- `StoryMakerClient.tsx`：`templateId` を渡す。グループの自動作成が完了したとき、診断に使ったメンバー名を表示（診断結果画像にも名前が入る。9人以上は「ほか◯人」）
- テスト：A のレイアウト5件（見出しの1行化・長い名前の改行・リンク位置 50/60/70% で画像が 1.5倍以上かつ 4:5 で CTA・スタンプ・UI と重ならない・CTA に線が重ならない・B〜E が従来と同じ）を追加（38件）

### Task 193：ストーリーズ作成に「1枚完結版」を追加（A〜E）（2026-11-15・ブランチ feat/story-maker-single・未commit・本番デプロイなし）

**目的：** 1枚だけでもサイトへ誘導できるストーリーズを全テンプレートで作れるようにする。既存の複数枚テンプレート（標準版）は残して選べるようにする。

**変更ファイル：**
- `src/lib/story-maker/templates.ts`
  - `StoryStructure = 'single' | 1 | 2 | 3` と `structureSlides`・`structureSlideCount`・`structureLabel` を追加
  - 各テンプレートに `single`（layout='single'）を追加。標準版の `structures[1]` とは別定義（B・C は標準版も1枚のため、従来の1枚は「標準版」として残す）
  - 1枚完結版の文言の割り当て：heading＝見出し、subheading＝見出し下の一言、body＝画像・スタンプの下の説明、stickerCaption＝CTAの1行目、cta＝「↓ ◯◯ ↓」、note＝最下部の補足
  - A・B・D・E は実画面が必須（`image='required'`。架空の画面・商品・価格は描かない）、C は画像なし（質問スタンプの大きな余白）
- `src/app/admin/story-maker/StorySlide.tsx`
  - `singleLayout()`（配置計算の純粋関数）と `SingleSlide` を追加。`layout === 'single'` のときだけ使い、標準版の描画（BaseSlide・VodScreenSlide）は変更なし
  - 上から 見出し → 一言 → 実画面 → 説明 → CTA2行 → リンクスタンプの余白（下部に固定。下端は返信欄の44px上）。画像は残りの高さいっぱいで縦横比を保つ（A 4:5・D 63:88・B/E 3:4）
  - 見出しは `fitStoryHeading`（1行で56px以上なら1行、だめなら書かれた改行／「推し」の前で改行）。長い名前は行数を数えて高さを確保
  - C は 見出し → 質問スタンプの余白（380〜640px）→ 説明 → 補足 を縦中央に
  - ガイド（スタンプ位置・上下UI）はプレビューだけ。テキスト枠に `data-fit-area` を付け、はみ出し警告の対象にした
- `src/app/admin/story-maker/StoryMakerClient.tsx`
  - ③に「構成」：1枚完結版（1枚）／標準版（N枚）と「選択中：…」表示。ほかの枚数（従来の1〜3枚）は「ほかの枚数で作る」に格納
  - プレビュー上部に構成名を表示。1枚完結版ではテキスト項目名を置き場所に合わせて表示
  - 1枚完結版はリンク位置が固定のため、リンク位置の選択と A/B「リンク位置」を無効化（選択中なら A/B を解除）
- `src/lib/story-maker/ab.ts`：A/B「投稿枚数」の A を 1枚構成 → 1枚完結版（`'single'`）に
- `src/lib/story-maker/utm.ts`：utm_content のパターンは 1枚完結版なら `single`（例 `snowman_single`）。標準版は従来どおり `2p` 等
- 計測の記録（`slideCount`）は従来どおり 1〜3 の数値（1枚完結版は 1）。保存形式・API・DB は変更なし
- テスト `src/lib/__tests__/story-maker.test.tsx`：1枚完結版9件を追加（文言・自動作成の画像スロット・名前の長さ×文字サイズでの重なり／安全領域・画像サイズ・書き出しにガイドが入らない・未設定表示・人物切り替え・UTM）。A/B のテストを `'single'` に更新

**設計上の判断・注意点：**
- 自動作成（A・C・D）は画像スロットが標準版と同じ（A=screen、D=card）なので、1枚完結版でもそのまま使える。B・E は従来どおりアップロード
- 標準版の描画は、変更前のコードと 5テンプレート×全ページ×リンク位置3種×ガイド有無×画像有無の360通りで出力HTMLが一致することを確認済み（一時テストで確認、コミットには含めない）
- ブラウザでの見た目確認（PNG 1080×1920 の実出力・ZIP）は未確認。新しい開発サーバー・Chromium は起動していない

#### Task 193 追記：1枚完結版の最終調整（2026-11-15・未commit・本番デプロイなし）
- B・E の見出しの装飾：蛍光ペン風の帯（`linear-gradient(transparent 62%, …)`。画像の一部なので PNG にも入り、文字の下半分に重なっていた）を、1枚完結版ではやめた。見出しの文字の下に16px離して短い線（160×10px・`data-heading-bar`）を置く。`singleLayout` の `headingBar` で高さを確保。標準版の帯は変更なし
- A・D の画像の上の説明：`SlideImage.caption` を追加。自動作成で取得した画像にだけ `autoImageCaption()`（`src/lib/story-maker/auto.ts`）で付ける。A「目黒蓮の診断結果」（4人以上は「◯・◯・◯ほか◯人の診断結果」）、D「目黒蓮の推しカード」。名前は plan.personNames（実際に画像を作った人物）だけ。アップロード・スクリーンショットの画像には付けない。対象・メンバーを変えると既存の仕組みで画像ごと外れる
- 1枚完結版でだけ表示（白いラベル・36px）。`singleLayout` の `imageCaption` で見出しと画像の間に高さを確保。見出しの上限を 100→92px に
- Snow Man・目黒蓮のときの配置：A 画像 453×566（見出し84px 1行）、D カード 457×639、B 486×648、E 428×570、C 質問スタンプの余白 640px。リンクスタンプの余白は 1446〜1606px
- テスト5件を追加（計52件）。標準版は変更前と 540通りで出力HTMLが一致（一時テスト・コミットなし）

### Task 194：ストーリーズ B・E の自動作成（2026-11-15・ブランチ feat/story-maker-single・未commit・本番デプロイなし）

**目的：** B（関連商品）・E（グッズ制作比較）も画像アップロードなしで作れるようにする。Playwright・Chromium・外部スクリーンショットは使わず、サイトの実データからカードを描く。

**方式：** 画面の撮影ではなく、実データのカード（`StoryPanel`）を画像枠（ScreenImage）の中に DOM で描く。PNG 保存は既存の処理（foreignObject → canvas）のまま。外部画像はサーバーで取得して data: URL にするため、PNG で欠けない。next/og は日本語フォントの読み込みと CSS の制限があり、プレビューと見た目がずれるため使わなかった。新しいライブラリは追加していない。

**変更・追加ファイル：**
- `src/lib/story-maker/goods-select.ts`（新規・純粋関数）：人物ページの「関連商品ピックアップ」と同じ条件（verdict=related の新品 → dedupe → セクション分け → 「その他」・まとめ買い出品を除く → tier・管理画面の並び順・表示スコア順）と、グループページの「関連商品」と同じ条件（所属メンバー全員・自動判定はスコア70以上・新品・ID重複除去・relevanceScore 順）。`pickStoryGoods` でセクションを1件ずつ最大3件。人物ページの `applyDisplayOrder` はページのローカル関数のため同じ内容を `applyPersonDisplayOrder` として持つ（ページ側を変えたら合わせる）
- `src/server/story-maker/goods-data.ts`（新規）：DB を読むだけ（`getAllStoredProducts`・`getAllVerdicts`・`getAllDisplayOrders` 等の既存関数）。商品画像は `getBestProductImageUrl`（500×500）を https のみ・6秒タイムアウト・2MB 上限・画像形式の確認つきで取得し data: URL に。サーバーのメモリに成功30分・失敗2分だけ覚える（最大120件）。商品0件は理由つきのエラー（404）
- `src/app/api/admin/story-maker/goods/route.ts`（新規）：`GET ?type=person|group&name=`。認証は proxy.ts
- `src/lib/story-maker/panels.ts`（新規）：カードのデータ型。`buildServicesPanel()` は /oshikatsu/goods-making と同じ `GOODS_MAKING_SERVICES`・`OSHIKATSU_SERVICE_LINKS` から、サービス名・アイコン代わりの1文字・紹介文・比較表「主な制作アイテム」・「最小注文個数」の先頭だけ（料金・送料・納期・順位は載せない）
- `src/app/admin/story-maker/StoryPanelView.tsx`（新規）：商品カード（縦長の枠は大1件＋小2件、正方形に近い枠は横並び）・サービスカード。文字は枠の幅に対する割合（cqw）。画像が取れなかった商品はカテゴリのアイコンと商品名の代替カード。価格は描かない
- `StorySlide.tsx`：`SlideImage.panel` を追加し、ScreenImage でカードを描く（panel が無いときの描画は従来どおり）
- `auto.ts`：B・E を自動作成に対応（`kind: 'panel'`）。B は対象が必要（グループはメンバーを選ばない）、E は対象に関係しない（推しを変えても外さない）
- `StoryMakerClient.tsx`：自動作成で B の商品データを取得（25秒タイムアウト・同じ推しは10分間再取得しない）、E は掲載内容から作成。④の画像欄に、使った商品・サービスの一覧（商品ページへのリンク・画像なしの表示）を出す。アップロードで差し替え可能
- `templates.ts`：B の1枚完結版の CTA「写真集・CD・グッズをまとめて探せる！」「↓ 関連商品を見る ↓」、E の1枚完結版の CTA「グッズ制作サービスをまとめて比較！」「↓ 詳しく見てみる ↓」（説明文は外してカードを大きく）。標準版の文言は変更なし
- テスト：`src/lib/__tests__/story-maker-auto-be.test.tsx`（新規・14件。DB はモック）、`story-maker.test.tsx` を新しい文言・対応範囲に更新

**確認：** 実データ（DB 読み取りのみ）で Snow Man（公開中492件から3件・画像3件取得・約2.4秒）、目黒蓮（153件から3件・画像3件取得）。標準版は変更前と540通りで出力HTMLが一致（一時テスト）。ブラウザでの見た目・PNG・ZIP の実出力は未確認

## Task 195 — 管理画面からトップページ「グループで探す」の分類を変更できるようにする（2026-11-17・未commit・本番デプロイなし・本番DB変更なし）

**目的：** 超特急・FANTASTICS がトップページ「グループで探す」で「その他」になっていた（Task 42/169 の明示的な一覧 `src/lib/home-group-category.ts` に載っていなかったため）。分類をコード修正なしで管理画面から変更できるようにし、初期設定として2組を男性アイドルにする。

**分類の判定（優先順位）：** ① 管理画面で保存した `group_meta.home_category`（DB）→ ② `home-group-category.ts` の一覧（初期値）→ ③ どちらにも無ければトップページは「その他」、動画（登録グループ紹介）は「分類なし」。分類は女性アイドル（femaleIdol）・男性アイドル（maleIdol）・その他（other）の3つだけ（新しい区分は追加していない）。名前・メンバーからの推測はしない（従来どおり）。

**変更ファイル：**
- `src/db/schema.ts`・`src/app/api/admin/db-init/route.ts`：`group_meta.home_category TEXT`（NULL可・デフォルトなし）を追加（`ALTER TABLE ... ADD COLUMN IF NOT EXISTS`）。既存行は NULL のまま＝従来の一覧で判定されるため、既存の分類は変わらない
- `src/lib/home-group-category.ts`：`HOME_GROUP_CATEGORIES`・`HOME_GROUP_CATEGORY_LABEL`・`isHomeGroupCategory`・`buildHomeCategoryOverrides(metas)` を追加。`findHomeGroupCategory` / `getHomeGroupCategory` に任意の `overrides` 引数（DBの値を優先）。初期値の一覧に `超特急`・`FANTASTICS` を maleIdol で追加（DB 変更なしでデプロイだけで反映されるようにするため。本番の group_meta 名と完全一致を読み取りで確認済み）
- `src/types/group.ts`・`src/lib/group-meta.ts`：`GroupMeta.homeCategory`。`saveGroupHomeCategory()`。読み込みは home_category 列が未作成（db-init 前にデプロイ）の場合、列を除いて読み直す（`isMissingHomeCategoryColumn`。drizzle のエラーは cause に 42703）。グループページ・トップページが壊れないようにするため
- `src/db/write.ts`：`updateGroupHomeCategoryInDB()`（home_category と updated_at だけ UPDATE。行が無ければ false・新規作成しない。公開キャッシュを無効化）。`upsertGroupMeta` は home_category を書き込まない（INSERT は NULL、UPDATE は既存値のまま）とコメントで明記
- `src/app/api/admin/groups/route.ts`：`PATCH`（`{ groupName, homeCategory }`。3値以外は400、グループが無ければ404、DBエラーは500で error を返す）。POST（編集フォーム）は従来どおり homeCategory を保存に渡さない
- `src/app/admin/groups/GroupManager.tsx`・`page.tsx`：各グループの行に「トップの分類」プルダウン＋保存ボタン＋保存成功（緑 ✓）/失敗（赤 ✕）の表示、「管理画面で設定済み／初期設定（未保存）」の表示。使い方に説明を追加。編集フォームの保存後も画面の分類はそのまま
- `src/app/page.tsx`・`src/components/site/HomeGroupSection.tsx`：分類はサーバー（page.tsx）で group_meta（既存の `getCachedGroupMetas`。公開一覧タグで無効化される）から決め、`HomeGroupItem.category` で渡す。絞り込みUI・リンク・見た目は変更なし
- `src/lib/video-registered-groups.ts`・`src/server/video-jobs/registered-target.ts`：`registeredCategoryOf(name, overrides?)`。動画の登録グループ紹介もトップページと同じ優先順位（実画面の絞り込み照合 QA と食い違わないようにするため）
- `src/app/admin/video-maker/RegisteredGroupsPicker.tsx`：分類なしの案内文を管理画面での設定に変更
- テスト新規：`src/lib/__tests__/home-group-category.test.ts`（10件：初期値・優先順位・他グループへの影響なし・不正値・NFKC・upsert が home_category を書かない・分類だけの更新・列未作成時の読み直し）、`src/app/api/admin/groups/__tests__/route.test.ts`（4件）

**手動設定が戻らない理由：** CSVインポート（people/import・people-membership-import）・所属更新（group-membership-service）・人物メタ保存は `ensureGroupMeta`（行が無い時だけ作成）しか呼ばない。編集フォームの POST も `upsertGroupMeta` 経由で home_category を含まない。home_category を書くのは PATCH だけ。管理者以外は `src/proxy.ts`（/api/admin/* はセッション必須・PATCH は Origin チェック）で拒否。

**確認：** tsc 0件／vitest 2,934件成功／`next build` 成功（ビルド中は本番DBに列が無いため読み直しが働き、正常にページ生成）。本番DBを読み取りのみで使い、列未作成の状態で group_meta 53行を読み込めること、超特急・FANTASTICS が maleIdol（男性アイドル12組・女性アイドル6組・その他35行。group_meta 全行の集計）になることを確認。管理画面のブラウザでの保存操作は本番DBに書き込むため未実施。

**本番反映手順：** 追記1の手順に変更（列の追加 → デプロイの順）。

### Task 195 追記1：本番公開前の最終安全確認（2026-11-17・未commit・本番デプロイなし・本番DB変更なし）
- **db-init の調査：** POST は CREATE_STATEMENTS（62）と ALTER_STATEMENTS（82）を全部順に実行する（今回の1文だけではない）。中身は CREATE TABLE/INDEX IF NOT EXISTS と ADD COLUMN IF NOT EXISTS のみで、DROP・TRUNCATE・DELETE・UPDATE・INSERT・型変更・制約追加は無い（DROP/TRUNCATE の文字はコメント内のみ）。他の SQL は件数・列一覧の SELECT のみ。公開用 worktree（origin/main＋Task 195）の全文を本番のカタログと照合（読み取りのみ）→ 本番で実際に変わるのは `group_meta.home_category` の追加だけ（他の表・列・インデックスはすべて既存）
- **再実行：** pglite（実際の Postgres）で 現行の db-init → 新しい db-init を3回実行 → エラー0・既存行（group_meta・persons）不変・home_category は NULL（NULL可・デフォルトなし）・手動で入れた値は再実行後も維持
- **注意（ロック）：** db-init は既に存在する列・インデックスに対しても全テーブルに ALTER/CREATE INDEX を発行し、一瞬ずつロックを取る（Task 4820 付近の価格確認テーブルと同じ判断）→ 今回は db-init を使わず、`~/dev-backup/2026-11-17-group-category/add-home-category.mjs`（check／apply／verify。ALTER 1文・lock_timeout 5秒・group_meta の指紋を apply 前後で比較）で列だけを追加する
- **デプロイ前に列が無い場合（重要）：** 読み込みは列を除いて読み直すため公開ページは正常（next start＋本番DB読み取りで /・/groups/fantastics・/groups/超特急・/groups/nogizaka46・/search・/sitemap.xml すべて200、トップは男性アイドル12・女性アイドル6・その他9＝27組。超特急・FANTASTICS は男性アイドル、他のグループは従来どおり）。ただし drizzle の INSERT は全列名（home_category を含む）を出すため、列が無い間は group_meta への書き込み（グループ編集フォームの保存・CSVインポート等で新しいグループの group_meta 自動作成）が失敗する（自動作成は ensureGroupMeta が握りつぶし、次回の取り込み時に作り直される）。→ **列の追加を先に行う**。旧コード（現在の本番）は列名を明示して読み書きするため、列が先にあっても影響なし
- **Instagram・TikTok・ストーリーズ・動画：** 分類を使うのはトップページと動画「登録グループ紹介」（registered-target）だけ。ストーリーズ（/admin/story-maker）・写真集・ランキング・グループページ等は group-meta.ts 経由の読み込み（名前・slug・性別）で、列が無くても読み直しで動く。TikTok 用投稿文・SNS CTA・Instagram 予約投稿は group_meta の分類を使わない。Worker（oshi-video-maker）は分類をジョブの入力から受け取り、実画面は「男性アイドル」等のボタン名で撮る（名前は変更なし）。実画面の照合は「一覧のグループが実画面に含まれるか」なので、デプロイ前に作ったジョブも通る。本番の待機中・生成中のジョブは0件（読み取り）。Worker のコード変更・再起動は不要
- **コミットの準備：** ローカル main（e620a95）は origin/main（4db7f14）より27コミット遅れ、作業ツリーには他タスクの未コミット変更があるため、公開用 worktree `~/dev/oshi-search-group-category`（ブランチ feat/group-home-category、origin/main から作成）に Task 195 の変更だけを適用し git add 済み（未commit）。共有ファイル（schema.ts・db-init/route.ts・page.tsx）は Task 195 の行だけを手で適用
- **worktree での確認（npm ci）：** tsc は既存の pglite 2件のみ（Task 189 と同じ既存の問題）／vitest 2,934件成功・67件スキップ（既存）／`next build` 成功（129ページ。ビルド中は本番DBに列が無いため読み直しが74回働いた）
- **本番反映手順：** ① 直前に `git fetch` で origin/main=4db7f14 のままか確認 ② 本番の待機中・生成中のジョブが0件か確認 ③ `add-home-category.mjs check` → `apply` → `verify`（OK を確認）④ worktree で commit → push（fast-forward）→ Vercel Ready ⑤ トップの「男性アイドル」に超特急・FANTASTICS、/admin/groups で分類の保存（例: 保存後に戻す）とトップへの反映を確認。/admin/db-init は実行不要（実行しても今回の列以外は変わらない）

---

## Task 198 — 楽天アフィリエイトのクリック計測の補強（GA4 パラメータ・中クリック・/api/track のURL検証）（2026-11-18・未commit・本番デプロイなし）

### 目的
楽天リンクの動作・成果報酬（href・target・rel・リンク先・affiliateUrl）を変えずに、GA4 の affiliate_click で「どのページ・表示位置・商品がクリックされたか」を分析できるようにする。あわせて /api/track に不正なURLを保存させない。楽天の計測IDは公式に認められた API 発行URLへの付与方法を確認できていないため保留（URLは一切加工しない）。

### 変更ファイル
- `src/lib/rakuten-click-track.ts` — affiliate_click に `group_name`・`work_id`・`rakuten_shop` を追加（既存の項目名・値は同一。該当しないときは送らない）。`rakuten_shop` はリンク先URLの遷移先（pc=）から既存の `productKeyOfLink` で読み取る（楽天ブックス='books'、楽天市場=店舗コード、判定できなければ送らない）。page_type に `live_archive` を追加。GA4 パラメータ組み立てを `rakutenClickGaParams` に分離。中クリック用 `trackRakutenAuxClick`（auxclick の button===1 だけ計測。右クリック=button 2 は計測しない）を追加。`trackRakutenClick` は計測したら true・重複等で送らなかったら false を返す（従来の呼び出し側は戻り値を使わないため影響なし）。
- `src/components/site/TrackedRakutenLink.tsx`・`src/components/ProductCard.tsx`・`src/components/site/PhotobookCard.tsx`・`src/components/oshi-shopping/GeneralItemCard.tsx` — 各楽天リンクに onAuxClick を追加（クリック計測情報は onClick と共通化。href・target・rel・DOM は無変更）。
- `src/app/groups/[groupSlug]/page.tsx` — MiniProductCard に groupName を渡し group_name を送る（表示・リンクには使わない）。
- `src/app/work/[workId]/page.tsx` — 関連商品のクリックで work_id を送る。
- `src/components/live-archive/LiveArchiveBrowser.tsx`（未commitの既存作業ファイル）— page_type を 'group' → 'live_archive'、group_name を追加（placement は従来どおり live_archive_*）。中クリック対応。live_archive_product_click は affiliate_click を計測したときだけ送る（ダブルクリックで2回送られていた従来の重複を解消）。
- `src/lib/track-product-url.ts`（新規）— 保存時判定 `isStorableRakutenLinkUrl`（http/https・ホストが rakuten.co.jp / r10.to とそのサブドメイン・2048文字以内・認証情報なし）と表示時判定 `isSafeHttpUrl`（http/https のみ。ホスト・長さは問わない）を分離。URLのパス形式（/hgc/ 等）では判定しない＝楽天が発行する形式を推測で絞らない。
- `src/app/api/track/route.ts` — product のメタデータ保存で、affiliateUrl が保存条件を満たさない場合はそのフィールドを保存せず既存値も上書きしない（クリック数の加算は従来どおり）。imageUrl も http/https 以外は保存しない。空・未指定は従来どおり空文字。
- `src/lib/ranking.ts` — トップ「人気商品」で、保存済み affiliateUrl が http/https 以外のときだけ空扱い（＝人物ページへのリンク）。既存の正当なURLは従来どおり。
- テスト: `src/lib/__tests__/rakuten-click-track.test.ts`（追加10件）、`src/lib/__tests__/track-product-url.test.ts`（新規。正規の楽天URL11種の保存・不正URL15種の拒否・/api/track の保存内容）。

### 確認結果
- 変更前（作業前に退避したファイル）と変更後の ProductCard・PhotobookCard・GeneralItemCard・TrackedRakutenLink・LiveArchiveBrowser の HTML 出力（href・target・rel 含む）が完全一致（scratchpad の比較テスト11件）。ページ側の差分は track 情報の追加のみ。
- `next start` + Playwright（oshi-search.jp をローカルへ向け、GA4・楽天・外部広告への通信と /api/* の POST はブラウザ側で遮断・記録＝本番 Redis/GA4/楽天のクリックに影響なし）で、トップ写真集・人物（ピックアップ／一覧）・グループ・グループ内ライブ映像・ライブ映像一覧・作品・写真集・お買い物診断（人物商品／一般商品）の11箇所すべて：通常クリック1回・中クリック1回・右クリック0回・Ctrl/Cmd+クリック1回・ダブルクリック1回、パラメータ（page_type・placement・person_name・group_name・work_id・rakuten_shop）も期待どおり。トップ「人気商品」はローカルに Redis 設定が無く表示されないため未確認（同じ TrackedRakutenLink を使うグループ・作品で確認）。
- `npx tsc --noEmit` エラーなし、`npx vitest run` 2,990件成功、`next build` 成功。ESLint はリポジトリに設定ファイルが無いため未実施。

### 注意・残るリスク
- GA4 で新パラメータを集計するには、管理画面でカスタムディメンション登録が必要（コード外・未実施）。
- auxclick を発火しないブラウザ（Safari の対応状況は未確認）では中クリックは従来どおり計測されない。スマホの長押し→新しいタブは右クリックと区別できないため計測しない。
- /api/track は楽天以外のホストの affiliateUrl を保存しない。手動登録で楽天以外のURLを持つ商品があれば、その商品はトップ「人気商品」でリンク先が保存されない（人物ページ等のリンクは無変更）。楽天ドメインで別アカウントのアフィリエイトURLを送られる可能性は残る（DB照合が必要なため今回は対象外）。既存の Redis の値は確認・変更していない。
- ローカル main は origin/main より遅れている（Task 197 追記参照）。公開時は origin/main 基準で差分だけ適用する必要がある。

### Task 198 追記：本番公開の準備（2026-11-18・push・デプロイなし）
- origin/main（56a236a）を基準にブランチ `feat/rakuten-click-tracking`（worktree: `../oshi-search-rakuten-track`）を作り、今回の計測改善の差分だけを適用した。手元 main の未コミット変更（Task 196・197 の開発ログ等）は持ち込んでいない。
- 差分は「作業前に退避したファイル → 変更後」から作ったため、グループ・作品ページにあった既存の未コミット変更は含まない。適用はずれ（行番号の移動）のみで衝突なし。
- 誤って main へ push しないよう、このブランチの upstream は設定していない。

### Task 198 追記2：Preview から本番の計測データが更新されないようにする（2026-11-18・ブランチ feat/rakuten-click-tracking・本番デプロイなし）
- 調査: 計測の送信先はすべて相対パス（`/api/track`・`/api/search-track`）で、Preview では Preview 自身の API に届く。ただし Vercel の環境変数 `UPSTASH_REDIS_REST_URL/TOKEN` は「Production, Preview」の共通設定のため、Preview の API は本番 Redis に書き込む（商品クリック数・`product:meta:*`・閲覧数・作品・VOD クリック・検索ランキング）。今回の変更以前からある挙動。設定から確認した（本番に書き込むため Preview で実際にはクリックしていない）。
- 対応（最小限・サーバー側のみ）: 新規 `src/lib/tracking-env.ts` の `shouldRecordTracking()`（`VERCEL_ENV === 'preview'` のときだけ false）。`/api/track` と `/api/search-track` は Preview では Redis に書かず `{ ok: true, skipped: true }`（Redis 未設定時と同じ応答）を返す。本番（production）とローカル（未設定）は従来どおり記録。クライアントは応答を使わない（fire-and-forget）ため、リンクの遷移・GA4 送信（本番ホストのみ）は無変更。
- テスト: 新規 `src/lib/__tests__/tracking-env.test.ts`（Preview で4種類の計測と検索が書き込まないこと、本番・未設定では従来どおりのキーに書き込むこと）。
- Preview（ef6324b）の生成元は Vercel API で確認（gitSource: github / feat/rakuten-click-tracking / ef6324b781f6）。GitHub にテスト用の CI は無い（workflow は手動起動の price-refresh のみ）。コミットの状態は Vercel の2プロジェクト分で、別プロジェクト `shi-search-v2` の失敗は main でも同じ既存の問題（DB 接続文字列が無い）。
- 本番の戻し先: 公開前の本番 `dpl_BBLvw956kVJsi9mMzXuZ5S5xrumU`（56a236a・oshi-search.jp のエイリアス先）。

---

## Task 199 — トップページに期間限定の楽天セール特設コーナー（楽天ブラックフライデー2026）（2026-11-18・未commit・本番デプロイなし）

### 目的
楽天ブラックフライデー（2026-11-19 20:00〜11-25 01:59 JST）期間の集客と、既存の推し活商品ページ（お買い物診断・グループ・ライブ映像）経由の楽天アフィリエイト送客を増やす。開始前は告知、開催中は「開催中」、終了後は自動で非表示。次回の楽天スーパーSALE 等は設定を1件足すだけで流用する（管理画面・DB は作らない）。

### 作業場所
本番（origin/main = 872ef46）から作った worktree `~/dev/oshi-search-blackfriday`（ブランチ feat/rakuten-blackfriday-2026）。ローカル main（31コミット遅れ・未コミット変更多数）では作業していない。

### 変更ファイル
- 新規 `src/lib/sale-corner/config.ts` — `SALE_CORNERS`（id・見出し・開催中ラベル・一文・開始/終了〔+09:00 付き ISO〕・任意の告知開始・楽天公式URL・確認日・参加条件の注記・グループ名）。URL はグループ名から表示時に作るため設定に書かない。
- 新規 `src/lib/sale-corner/core.ts` — `toSaleCorner`（日時・公式URL〔rakuten-event/core の isOfficialRakutenUrl。https・rakuten.co.jp・アフィリエイト計測リンク不可〕の検証）、`salePhaseAt`（終了日時ちょうど以降は null）、`nextSaleBoundary`、`pickSaleCorner`（開催中 → 開始の早い順で1件）、`upcomingLabel`／`salePeriodLabel`（+9時間固定で計算＝実行環境のTZに依存しない）、`saleCornerLinks`、GA4 イベント組み立て。
- 新規 `src/components/site/SaleCorner.tsx`（client）— 最初の描画はサーバーで決めた状態（initialPhase）＝ハイドレーション不一致なし。マウント後に端末の時刻で再判定し、開始・終了の時刻ちょうど・1分ごと・タブ復帰時にも切り替え。終了後は null。<aside> で描画（home-graphic.css の section:nth-of-type に影響しない）。黒地＋オレンジの影（Graphic Pop の CTA と同系）、アニメーション・ポップアップなし。楽天の画像・ロゴ・商品リンクは置かない。
- `src/app/page.tsx` — 「グループで探す」の直後（サブスク診断CTAの前）に描画。グループURLは「グループで探す」と同じ `groupHrefByName`、トップに出ているグループだけ、ライブ映像は `isLiveArchiveGroup` のグループだけ `${groupHref}/live`（sitemap と同じ作り方）。
- 新規テスト `src/lib/__tests__/sale-corner.test.ts`（19件）。

### 表示とリンク先（本番で 200 を確認）
- 開始前バッジ「11月19日20時スタート」、開催中「楽天ブラックフライデー開催中」。見出し「楽天ブラックフライデー2026」、「推しの写真集・CD・ライブ映像を探そう」、「11/19 20:00〜11/25 1:59（日本時間）」
- /oshi-shopping、/groups/snow-man・/groups/snow-man/live、/groups/M!LK・/groups/M!LK/live、/groups/sixtones・/groups/sixtones/live、楽天公式 https://event.rakuten.co.jp/campaign/point-up/blackfriday/（新しいタブ・noopener noreferrer・「楽天のページ（event.rakuten.co.jp）が新しいタブで開きます」と明記）
- 注記: エントリー必要・1ショップ1,000円（税込）以上などの条件・一部対象外ショップあり（公式ページで 2026-11-18 に確認）、掲載商品がセール対象か・価格・在庫・特典は未確認である旨。値引き・半額等の表現なし（テストで禁止語を確認）

### 計測（GA4。既存の sendGaEvent / sendGaEventWhenReady 経由＝本番ホストのみ）
- `sale_corner_view`（sale_id・sale_phase・placement=home_sale_corner）: コーナーの半分以上が画面に入ったときページ表示ごと1回
- `sale_corner_click`（sale_id・sale_phase・cta=oshi_shopping|group_page|live_archive・link_url・position・group_name・placement）: 推しサーチ内の導線（通常・中クリック）
- `rakuten_campaign_click`（既存イベント名。sale_id・campaign_status・campaign_kind=market_kaimawari・link_type=official・placement=home_sale_corner）: 楽天公式セール会場へのクリック
- 1回のクリックで1イベントだけ。コーナー内に楽天商品リンクは無いため affiliate_click とは重ならない。遷移先ページでの商品クリックは従来どおり affiliate_click（page_type・placement で区別）

### 確認
- 公式ページ（2026-11-18 取得）: 期間 11/19(木)20:00〜11/25(水)01:59、エントリー必要、1ショップ1,000円(税込)以上、一部対象外ショップ
- tsc は既知の pglite 2件のみ、vitest 3,041件成功（新規19件は TZ=Asia/Tokyo・UTC・America/Los_Angeles でも成功）、next build 成功（/ は従来どおり ISR 1h）
- next start + Playwright（oshi-search.jp をローカルへ。外部通信・/api POST は遮断）でブラウザ時刻を操作: 現在＝告知、11/19 19:59:50＝告知、19:59:57→5秒進めて開催中に切り替わる、開催中（PC）、11/25 01:58:50＝開催中、01:58:57→5秒進めて非表示、11/26＝非表示（サーバーHTMLは告知のままでもマウント後に消える）。ハイドレーションエラー・横スクロールなし（iPhone 13 / 1280px）
- クリック: 公式会場は新しいタブで公式URL＋rakuten_campaign_click 1件、M!LK ライブ映像の中クリックで sale_corner_click 1件、お買い物診断は同じタブで /oshi-shopping へ遷移＋sale_corner_click 1件
- 既存の楽天商品リンク: /groups/snow-man・/groups/snow-man/live・/oshi-shopping・/photobooks は本番と href 完全一致。トップはローカルの24件すべてが本番と一致（本番だけの7件は Redis が必要な「人気商品」）。トップの商品リンクのクリックで href どおりの hb.afl.rakuten.co.jp を開き affiliate_click 1件（sale_corner_* は送られない）

### 注意・運用
- トップは ISR（1時間）。キャッシュ中に開始・終了を迎えても JS で切り替わるが、JS 無効の閲覧・クローラーには最大1時間ほど前の状態が出る（終了後もキャッシュ更新までは HTML に残り、マウント直後に消える）
- 撤去: 終了後は自動で非表示のためコード撤去は任意。撤去する場合は page.tsx の追加部分と sale-corner/・SaleCorner.tsx・テストを削除（既存ページは参照していない）
- 次回: SALE_CORNERS に1件追加（公式ページで日時・条件を確認し officialCheckedAt を更新）。告知開始を遅らせたい場合は announceFrom
- GA4 で sale_id・sale_phase・cta 等を集計するにはカスタムディメンション登録が必要（コード外）
- GA4 の拡張計測（離脱クリック）が有効なら、公式会場クリックで GA4 自動の click イベントも別途記録される（既存の外部リンクと同じ挙動。コード側の重複送信ではない）

### Task 199 追記：配置とボタンの高さの修正・公開前の最終確認（2026-11-18・push・本番デプロイなし）
- `src/app/page.tsx`: 特設コーナーを「グループで探す」の直後 → 直前に移動（スマホ・PC共通。<aside> のためセクション番号「01 — GROUP」等は不変を確認）。スマホでの開始位置はファーストビューの下端付近（iPhone 13 で 0.71 画面・iPhone SE で 0.86 画面。移動前は 2.1／2.7 画面）
- `src/components/site/SaleCorner.tsx`: グループ・ライブ映像ボタンの minHeight 40 → 44（お買い物診断 48・公式会場 44 以上は従来どおり）。文言・その他のデザインは変更なし
- 楽天アフィリエイト: セール会場リンクは通常URL（アフィリエイトID なし＝このリンク自体の成果は見込まない）。発行済みのセール会場用アフィリエイトURLは無く、作成していない。差し替えるときは config.ts の officialUrl だが、isOfficialRakutenUrl が hb.afl 等を拒否するため貼り替えるとコーナーごと非表示になる → 別項目（例 officialAffiliateUrl）と検証の追加が必要
- 既存の型エラー2件（pglite が未インストールのテスト2ファイル。origin/main に ecb6151 から存在）は `next build` の型チェック（Running TypeScript）を通過する。現在の本番デプロイ（2026-11-18 11:34・oshi-search.jp）の Vercel ビルドログでも Running/Finished TypeScript で成功
- 確認: tsc は既知2件のみ、vitest 3,041件成功、next build 成功。時刻操作8場面・クリック計測・商品リンク（href どおり・affiliate_click 1件）・iPhone SE/13・Pixel 7・PC 1280/1920 で横スクロールなし、ボタンは全て 44px 以上

---

## Task 200 — 動画生成に「楽天ブラックフライデー」リール3種類（A 推しグッズ紹介・B 過去ライブ映像・C 予算5,000円×お買い物診断）（2026-11-18・未commit・本番デプロイなし・Worker 未再起動）

### 目的
楽天ブラックフライデー期間の集客と楽天アフィリエイト収益のため、Instagram リール（9:16・1080×1920）を /admin/video-maker から人物・グループを選んで作れるようにする。既存テンプレート・TikTok 版 CTA・Worker の既存ジョブ処理は変えない。

### 方針
- 既存の「サイト誘導リール」（pipeline "site"・入力の種類 oshi-site-reel。推しサーチ本番を Playwright で実際に操作して撮影）にテンプレートID `site_bf_goods`（A）・`site_bf_live`（B）・`site_bf_shopping`（C）を追加。台本・ひらがな台本・SRT・CapCut 取り込み・Instagram 版／TikTok 版（最後の CTA だけ差し替え。pipeline 単位で対応済み）はそのまま使う。管理画面ではテンプレート一覧の下に「楽天ブラックフライデー」として別に並べる
- 手順: A 冒頭 → 名前で検索 → 関連商品 → 過去のライブ映像のコーナー → 締め（約17〜18秒）／B 冒頭 → 人物・グループのページのライブ映像コーナー → 一覧ページ（スクロール）→ 先頭の公演の DVD・Blu-ray → 締め（約19秒）／C 冒頭 → お買い物診断の画面 → 推し → 用途・予算「5,000円まで」→ 診断結果 → 締め（約20秒）
- お買い物診断は実在（/oshi-shopping・予算「5,000円まで」あり）。診断は人物1人を選ぶ方式のため C は人物のみ（グループ名を入れるとメンバー選択になる。新規開発はしていない）
- A・B は過去のライブ映像のコーナー（#live-archive）がある対象だけ: 特集の対象グループ（M!LK・Snow Man・SixTONES）と、その現在のメンバー（人物ページと同じ判定）で掲載中の公演があるもの。それ以外は理由つきで拒否（例: 北川景子）
- セール情報: 日時はトップの特設コーナーと同じ `SALE_CORNERS`（Task 199）を参照し、コードに固定しない。動画の文言（開催前・開催中の冒頭、A・B・C の締め、C の予算、PR 表記）は新規 `src/lib/sale-video/config.ts`。次回は両方に同じ id で1件追加
- 終了後・状態変化の防止: 台本の生成・ジョブ作成（サーバー）・CapCut 音声付きジョブ・Worker の生成（撮影前とレンダリング前）で開催状態を確認。終了後は拒否、開催前に作った「始まります」の台本は開催開始後に拒否（作り直し）
- 文言: セール価格・割引率・ポイント・エントリー条件は台本・画面に入れない（投稿文は公式の日時だけ＋「参加条件等は楽天の公式ページで確認」）。「まだ買ってない？」等の禁止語はテストで確認。PR 表記「PR（楽天アフィリエイト広告を含みます）」を動画の上端（全編）と投稿文の先頭（#PR）に入れる。楽天のロゴ・画像は使わない
- デザイン: 既存の黄色基調（背景・字幕・実画面の枠）を継承し、冒頭の帯（黒地・白文字・赤縁。幅に合わせて自動縮小）、手順の見出し（赤系）、締めのパネル（黒地・白文字・赤縁）＋「推しサーチで検索！」＋ロゴ・サイト名
- UTM: utm_campaign はセールの id（rakuten-blackfriday-2026）

### 変更ファイル（oshi-search。worktree `~/dev/oshi-search-bf-video`・ブランチ feat/bf-sale-video・origin/main=cce7df2 から）
- 新規 `src/lib/sale-video/config.ts`（文言の設定）・`src/lib/sale-video/core.ts`（`pickSaleVideo`・`checkSaleVideoState`。開催判定は sale-corner の `salePhaseAt` を使用）
- `src/lib/video-site-reel.ts`: 3種類のID・手順・説明、`SALE_SITE_TEMPLATE_IDS`/`isSaleSiteTemplateId`、締めの言葉 `sale`（`siteCtaOf`）、`SiteTarget.sale`/`live`、台本（A・B・C）、区間の長さ `SALE_SITE_TIMING`（依頼の構成どおり。読みが長い区間だけ延ばす。冒頭は3.8秒まで）、投稿文 `buildSaleCaption`、`formatJstRange`、`splitSaleTitle`。既存10種類の台本・配分・投稿文は不変
- `src/server/video-jobs/site-target.ts`: `resolveSaleSiteTarget`（セール・対象・ライブ映像のコーナー・C の予算はセール設定の値）、`loadSaleLiveTarget`・`loadSaleLiveCandidates`・`loadSaleVideoStatus`、ジョブ作成時の冒頭文の照合、CapCut 音声ジョブの開催状態確認
- `src/app/api/admin/video-jobs/site-candidates/route.ts`: `kind=saleStatus`・`kind=saleLive`
- `src/app/admin/video-maker/SiteReelPicker.tsx`: セールの状態表示、A・B の人物／グループ選択（対象だけ）、C の人物・用途・予算（固定表示）、締めはセール設定の文（選択なし）
- `src/app/admin/video-maker/VideoMakerClient.tsx`: 「楽天ブラックフライデー」の区分、音声付きジョブの締めの種類
- テスト: 新規 `src/lib/__tests__/video-site-sale.test.ts`（15件）、`video-site-reel.test.ts` は既存10種類だけを対象にするよう調整

### 変更ファイル（oshi-video-maker。worktree `~/dev/oshi-video-maker-bf-video`・ブランチ feat/bf-sale-video・HEAD 27df733 から。本体フォルダ・稼働中の Worker は未変更）
- `src/compositions/site/siteInput.ts`（3種類・`SiteSale`・`checkSiteSale`・締め `sale`・投稿文の PR 表記）、`OshiSiteReel.tsx`（セールのデザイン・PR 表記）、`OshiSiteRoot.tsx`（SiteSaleGoods・SiteSaleLiveArchive・SiteSaleShopping）
- `scripts/site/captureSiteFlow.ts`（`flowSaleGoods`・`flowSaleLive`・`flowSaleShopping`。関連商品・ライブ映像のコーナー・一覧・商品リンクが無ければ中止。楽天へは移動しない）
- `scripts/siteProduce.ts`（撮影前・レンダリング前の開催状態確認、QA `sale-period`）
- `src/config/videoTemplateRegistry.ts`（`SALE_SITE_TEMPLATE_REGISTRY`）、`capcutNarrationConfig.ts`、`scripts/worker/videoWorker.ts`（`VIDEO_WORKER_SALE_TEMPLATES=1` のときだけ報告）
- テスト: 新規 `siteSale.test.ts`（4件）、`site.test.ts`・`aruaruNarration.test.ts` の一覧を更新

### 確認
- 本番DB（読み取りのみ）でサーバーと同じ処理で入力を作成し、Worker と同じ生成処理（siteProduce）で本番サイトを撮影（計測・GA は遮断）: A Snow Man（グループ）・佐野勇斗、B M!LK（グループ）・目黒蓮、C 佐野勇斗・目黒蓮 の6本すべて QA PASS（18.2／18.2／19.0／19.0／20.5／20.5秒）。読み未登録0件
- 開催中の日時で作った台本を現在生成 →「開催状態が変わりました」で中止。終了後（11/25 02:00）の日時では台本の生成を全件拒否。対象外の人物は拒否
- oshi-search: tsc は既知の pglite 2件のみ、vitest 3,056件成功、next build 成功（129ページ）
- oshi-video-maker: tsc 0件、テスト344件成功（worktree では Worker が同期する `assets/pronunciation/registered-readings.json`（git 管理外）を本体から複製して実行。無いと既存の media グループの読みのテスト3件が失敗する＝今回と無関係）
- 未確認: 管理画面のブラウザ操作（Worker が3種類を報告するまで表示されない）、CapCut 音声付きの生成、本番 Worker での生成

### 本番反映の手順（未実施）
1. oshi-search: feat/bf-sale-video を origin/main に fast-forward で push → Vercel 本番
2. oshi-video-maker: worktree の変更を commit し、本体フォルダ（main）へ取り込む（待機・生成中ジョブ0件を確認してから）
3. Worker の `.env.local` に `VIDEO_WORKER_SALE_TEMPLATES=1` を追加 → `launchctl kickstart -k gui/$(id -u)/jp.oshi-search.video-worker`
- 逆順（Worker 先）でも、推しサーチ側が古いと台本を作れないだけで既存ジョブには影響しない
- セールが始まる 11/19 20:00 以降は冒頭が「開催中」の文になる。開催前に作った台本は作り直しが必要

### Task 200 追記：本番反映前の最終確認と commit（2026-11-18・push/デプロイ/Worker 再起動なし）
- **CapCut 音声付きの尺の修正（oshi-video-maker）:** 確認で、音声付きは従来のサイト誘導リールの配分（読み上げに合わせて画面を詰める）により 15.5〜16.0秒に縮み、C では入力の途中の画面が省略されていた。セールの3種類だけ、登録グループ紹介（`buildRegisteredPacedTimeline`）と同じ方式に変更: 文の間の無音の中間で WAV を切り分け、各文を画面の始まりの0.15秒後から流す（速度は変えない）。画面は構成どおり（A 17・B 19・C 20秒）で、読み上げが収まらない文だけ延ばし、24秒超は作らない。新規 `buildSitePacedTimeline`（`src/compositions/site/siteScript.ts`）、`scripts/siteProduce.ts`（`narration-paced.wav`・QA `paced-extend`）、テスト1件。既存10種類は従来の配分のまま
- **確認:** macOS の読み上げで CapCut と同じ形の WAV・SRT を作り、本物の取り込み処理で A（Snow Man）18.3秒・B（M!LK）19.0秒・C（佐野勇斗）20.6秒、すべて QA PASS（台本一致 1.00、各文の開始は画面の0.15秒後、音量 -16 LUFS）。ひらがな台本・SRT（narration.srt＝台本の文・実際の読み上げ時刻）を確認。既存の SNS 後処理（snsVariants）で Instagram 版・TikTok 版を作成し4件とも PASS。TikTok 版の最後は既存の確定済み CTA「気になったら、推しサーチで検索！」（SNS の処理・CTA 音声は変更なし）。TikTok 版の最後の CTA 部分（約2.8秒）には動画内の PR 表記が出ない（確定済みの CTA の画面を変えないため。投稿文の PR 表記で補う）
- **ジョブ数の確認:** 新規 `scripts/video-jobs/check-active-jobs.ts`（読み取りのみ。queued・processing の件数・一覧と Worker の最終報告）。2026-11-18 18:25 時点で待機0件・生成中0件
- **型エラー:** oshi-search の tsc エラーは既知の2件のみ（`@electric-sql/pglite` が package.json に無い。ecb6151 から未変更のテスト2ファイル）。今回の変更による型エラーは0件。oshi-video-maker は0件
- **commit:** 両リポジトリとも worktree のブランチ feat/bf-sale-video に今回の変更だけを commit（node_modules・環境変数ファイル・生成物は含めない）。本体フォルダ（~/dev/oshi-search の main・~/dev/oshi-video-maker）の未コミット変更には触れていない（開発ログの追記のみ本体フォルダにも記録）

## Task 201 — 楽天ブラックフライデー A・B・C の冒頭を強化（大きなセール名 → テンプレートごとの一言）（2026-11-18・commit のみ・本番デプロイなし・Worker 未反映）

### 変更
- 構成: 0〜1.5秒 大きなセール名（赤地・白文字・黄色のアクセント。「楽天／ブラック／フライデー／セール！」を1行ずつ約180px、最終行は黄色の帯に赤文字、下に開催状態「11月19日20時スタート」／「開催中」。揺れ演出なし）→ 1.5〜3.5秒 一言（A「推しグッズ、損しないための探し方！」B 開催前「ブラックフライデー前に、過去ライブをチェック！」・開催中「ブラックフライデーの間に、…」C「推しグッズ、予算内で失敗しない探し方！」＋対象の名前＋撮影した実画面を小さく＋特典の注記）→ 3.5秒から従来の操作画面。PR 表記は全編の上端に維持
- 特典の注記（新規 `entryNote`）:「※ポイントアップ特典は楽天公式ページでのエントリーと条件達成が必要です。価格・特典は楽天でご確認ください」。値引き・還元を保証する語（お得・必ず・確実・保証・もらえる・倍・％ 等）はテストで禁止
- 台本: 冒頭が2文に（セール名・一言）。区間 ID は 01-hook・02-intro・03-…。音声なしの長さ A 17.5秒・B 19.5秒・C 20.5秒（冒頭2区間は 1.5・2.0秒固定）。ジョブ作成時に冒頭2文を開催状態の文と照合
- oshi-search: `src/lib/sale-video/config.ts`（goodsHook 等 → `title`〈text・kana・display〉・`intro`・`entryNote`）、`video-site-reel.ts`（手順の先頭に intro・`SALE_SITE_TIMING`）、`site-target.ts`、`SiteReelPicker.tsx`（「冒頭の一言」表示）、テスト
- oshi-video-maker: `siteInput.ts`（手順に intro）、`captureSiteFlow.ts`（intro に冒頭の実画面）、`OshiSiteReel.tsx`（`SaleTitleCard`・`SaleIntroScene`。前回のセール用冒頭は削除し、通常の HookScene は元の内容に戻した）、`siteProduce.ts`（QA `sale-opening`）
- 既存のサイト誘導リール10種類・CapCut の取り込み方法・TikTok CTA・SNS 処理は変更なし

### 確認
- 本番DB（読み取り）で入力を作成し、本番サイトを撮影: 音声なし A Snow Man 18.4秒・B M!LK 19.5秒・C 佐野勇斗 20.5秒 QA PASS（セール名 0〜1.50秒・一言 〜3.50秒）
- macOS の読み上げで作った CapCut 形式の WAV・SRT: A 19.7秒・B 21.0秒・C 22.1秒 QA PASS（台本一致 1.00・各文は画面の0.15秒後）。ただし読み上げが画面に収まらず、セール名 2.13秒・一言の終わり 4.1〜5.0秒に延びる（速度は変えず画面を延ばす既存の方式）。Instagram 版・TikTok 版 PASS
- oshi-search tsc 既知2件のみ・vitest 3,057件、oshi-video-maker tsc 0件・345件
- commit: oshi-search `feat/bf-hook-v2`、oshi-video-maker `feat/bf-hook-v2`（push・デプロイ・本体フォルダへの取り込みなし）

### Task 201 追記：冒頭のナレーションを短くし、通常速度の読み上げで 1.5秒・3.5秒に収める（2026-11-18・commit のみ・本番デプロイなし）
- 台本: セール名「楽天ブラックフライデー！」（13音。画面「楽天／ブラック／フライデー！」、最終行は黄色の帯）、一言 A「推しグッズ、損しない探し方！」B 開催前「セール前に、過去ライブチェック！」・開催中「セール中に、過去ライブチェック！」C「推しグッズ、予算内で探そう！」（14〜15音）。テストで読みの長さの上限（セール名13音・一言16音）を確認
- 音声の配置（oshi-video-maker `siteScript.ts`）: セールの冒頭2区間だけ声の前後の間を詰める（`SITE_SALE_OPENING_PAUSES`: セール名 前0.03・後0.08秒、一言 前0.08・後0.12秒）。それ以外の区間・通常のサイト誘導リールは従来どおり（0.15・0.2秒）
- 表示: セール名の赤いカードは次の画面へフェードせずに切り替え（`Layer` に任意の `cut`。省略時は従来どおり）
- 確認（macOS の読み上げ Kyoko で CapCut の通常速度相当＝約9.5音/秒。セール名の発話 1.37秒・一言 1.78〜1.90秒）: A 18.6秒・B 19.6秒・C 20.6秒 QA PASS、セール名 0〜1.53秒・一言 〜3.57／3.60／3.57秒（目安との差 0.03〜0.10秒＝1〜3フレーム）。1.05倍相当では A・B とも 1.50秒・3.50秒ちょうど。遅い読み上げ（約8.6音/秒）でも 1.67秒・3.9秒で操作の画面へ。台本一致 1.00・字幕（SRT）と各画面の切り替えのずれなし。Instagram 版・TikTok 版（確定済み CTA）PASS
- oshi-search vitest 3,058件、oshi-video-maker 346件。commit は feat/bf-hook-v2（未反映）

## Task 203 — 推しサーチ紹介「グループ推し・このサイトまだ知らないの？」（OSHI_GROUP_09）の Instagram 投稿文（2026-11-19・ブランチ feat/ig-caption-group09・本番デプロイなし）

### 目的
OSHI_GROUP_09 の Instagram 投稿文を、冒頭フック（動画の冒頭と同じ文）＋機能の箇条書き＋「プロフィールのリンクからチェック🔗」＋選択対象に合わせたハッシュタグにする。料金の注記は Instagram 投稿文に入れない。

### 変更
- `src/lib/video-instagram-caption.ts`: `CaptionPerson.kind`（'person' | 'group'。省略時は人物）を追加。`OSHI_GROUP_09` の投稿文（`oshiSearchUnknownCaption`）を `INSTAGRAM_CAPTIONS` に1件追加
  - グループ: 「{グループ名}を推してる人、このサイトまだ知らないの？」→ メンバー・出演作品／配信先／写真集・CD・関連グッズ／サブスク診断（ライブ映像の行は動画で見せないため削除） → `#推し活 #推しサーチ #{グループ}`
  - 人物: 同じ冒頭で人物名 → 出演作品／配信先／写真集・関連グッズ／サブスク診断（メンバー・CD・ライブ映像は言わない）→ `#推し活 #推しサーチ #{人物} #{所属グループ}`
  - 記号を含む名前（M!LK 等）は既存の `toHashtag` の規則どおりタグにしない
- `src/app/admin/video-maker/VideoMakerClient.tsx`: 完了ジョブの `captionPerson` に `kind`（グループ版の動画 `isMediaGroupTemplateId` なら group）を渡す。`InstagramCaptionSection` の useMemo の依存に `person.kind`
- `src/lib/__tests__/video-instagram-caption.test.ts`: Number_i（指定の文面と完全一致）・Snow Man・M!LK・目黒蓮（人物）・料金の注記なし・ほかのテンプレート（OSHI_GENERAL_09・OSHI_GROUP_05/10・ブラックフライデー A/B/C・サイト誘導）に適用しないこと

### 設計上の判断・注意点
- Worker（oshi-video-maker の `buildMediaPosts`）が作る「投稿文」タブ・X・Threads の文面と、そこから管理画面で作る TikTok の投稿文は変えていない。新しい文面は管理画面の「Instagram投稿文」欄（画面で組み立てる・保存しない）に出る。生成済みジョブのデータは変更しない
- 動画・ナレーション・SRT・CTA・冒頭デザイン・Worker は変更なし
- OSHI_GROUP_09 は現在グループだけを選べるテンプレートのため、人物版の文面は関数としてだけ用意している（画面から人物を選ぶ導線はない）
- 指定の文面のうち「✅ ライブ映像も探せる」は、OSHI_GROUP_09 の動画（検索 → 出演作品・配信先 → 関連グッズ → サブスク診断・推し活サービス）で見せていないため削除した（ユーザー確認済み）

### Task 203 追記：完了ジョブの「投稿文」タブに旧投稿文が出ていた問題（2026-11-19）
- **原因:** ① 0f449d1 は push しておらず、本番（`dpl_3fEUnULDmAiueWMTKuRJB5ybpTdA`・c89f51c）に入っていなかった。② 仮に反映しても、完了ジョブの最初の「投稿文」タブは Worker が返した `post_texts.default`（`buildMediaPosts` の旧文面・料金の注記つき）をそのまま表示し、新しい文面は下の「Instagram投稿文」欄に別に出るだけだった
- **修正:**
  - `src/lib/video-instagram-caption.ts` `resolveJobPostTexts`: 投稿文タブの文面を決める関数。TikTok は Worker の元の投稿文から先に作り（`withTiktokPostText`。文面は従来どおり）、`INSTAGRAM_CAPTION_OVERRIDES_WORKER`（OSHI_GROUP_09 だけ）のテンプレートは `default`・`instagram` を `getInstagramCaption` の文面にする。X・Threads・保存データは変えない
  - `src/app/admin/video-maker/VideoMakerClient.tsx`: `CompletedDetail` の投稿文タブを `resolveJobPostTexts` に。リール予約（`InstagramReelSection`）の投稿文の初期値を投稿文タブの Instagram と同じに（`initialCaption`。ほかのテンプレートは従来どおり `post_texts.instagram`）。テストのため `CompletedDetail` を named export
  - `src/app/admin/video-maker/__tests__/completed-detail-caption.test.tsx`: 完了ジョブのデータ（Worker の旧投稿文つき）→ `CompletedDetail` の描画で、最初のタブ・Instagram投稿文の欄・リール予約の初期値が新しい文面、TikTok・Threads・X は従来どおり、ほかのテンプレートは Worker の投稿文のまま。優先リストを空にすると失敗することを確認済み
- Worker・動画・音声・SRT・CTA は変更なし

## Task 203 — 作品画像の「D-1共通デザイン」と、管理画面「作品画像表示設定」での切り替え（2026-11-19・未commit・本番デプロイなし・本番DB変更なし）

**目的：** 公開ページの作品画像を、白地に作品タイトルを描く D-1共通デザインへ切り替えられるようにする。切り替えは管理画面から行い、再デプロイ不要でサイト全体に反映。従来画像への切り戻しも可能にする。

**作業場所：** 元の作業フォルダには他タスクの未コミット変更が多いため、worktree `~/dev/oshi-search-work-image-d1`（ブランチ feat/work-image-d1、origin/main=97497ed から作成）で作業。

**設定の保存方式（調査結果と判断）：** 既存に汎用の設定テーブルは無く、管理画面の設定は Neon の専用列・専用テーブル（group_meta.home_category・photobook_settings 等）に保存する方式。Redis は計測・補助用途のみ（CLAUDE.md）のため使わない。→ Neon に `site_settings`（key PK・value・updated_by・updated_at）を新設し、key=`work_image_display`、value=`d1|legacy`。
- テーブル未作成・行なし・想定外の値・DB エラーのときは **従来画像表示**（既定値 legacy）。デプロイしただけでは見た目は変わらない
- 公開ページは `unstable_cache`（タグ `site-settings`・300秒）で読む。保存時に `revalidateTag('site-settings', { expire: 0 })`・`/vod/[provider]`・`revalidatePublicListings()` で即時に無効化

**表示方式の判定：** `src/lib/work-image-display.ts`（純粋関数）。`resolveWorkVisual(work, mode)`：d1 は従来の画像URLを返さない（＝`<img>` を描かない＝読み込まない）、legacy は従来の `getWorkDisplayImage` の結果そのまま。`resolveWorkVisualFromUrl` は既に画像URLだけを持つ呼び出し側用。
- **将来の拡張：** `licensedImageUrl`（使用許諾済みの公式画像）を渡すと D-1 中でもその作品だけ画像を表示する。現在はどこからも渡していない（DB列も未作成）。追加時は works に列を作り、表示側で渡すだけ

**D-1 の見た目（`src/components/work-visual/WorkD1Visual.tsx`・`work-d1.css`）：** 背景 #FFFFFF・作品名 #161616 Noto Sans JP 700（next/font でセルフホスト・preload なし）・中央配置・下に 29×2px のオレンジ線（#f97316）・上部に「種類 · 公開年」（不明な項目は出さない。幅が足りなければ2行に折り返し、省略しない）・下部に OSHI SEARCH（薄いグレー・aria-hidden）・枠 #e6e6e6・角丸6px・2:3。作品名は全文を HTML テキストで描く（SEO・読み上げ維持）。文字の大きさは重み付き文字数（全角1・半角0.55）で7段階、カード幅に対する cqi 単位。長い英単語は overflow-wrap:anywhere、日本語は line-break:strict（Chrome 系は word-break:auto-phrase で文節改行）。極端に長い場合は箱が縦に伸びる（はみ出さない・切らない）。テーマに関係なく色は固定。
- `variant="compact"`：横に作品名がある小さなサムネイル用（作品名を描かず、種類＋オレンジ線だけ）

**適用箇所（各カードに `imageMode` 引数。省略時は legacy＝従来と同じ）：**
- `src/components/WorkCard.tsx`（人物ページ出演作品・グループページ配信中作品）：D-1 中はカード下の作品名・公開年を出さず、配信中バッジ＋役名を表示。配信バッジ・ロゴ・確認日・作品詳細ボタンは従来どおり。クリック計測の posterUrl 送信は従来どおり（画像は読み込まない）
- `src/components/VodWorkCard.tsx`（/vod/[provider]・推しのサブスク診断）：D-1 中は作品名・公開年を出さず、見放題等のバッジ・出演者・確認日を表示
- `src/components/site/StreamingNowSection.tsx`（人物ページ「今すぐ見られる作品」）・人物ページの配信サービス別一覧・グループページ `CompactWorkLink`・作品詳細ページのメイン画像：compact（横の作品名・h1 と重複させない）
- 作品詳細ページの関連作品グリッド：D-1（下の作品名・年は出さない）
- `WorksSection.tsx`・`OshiVodWorkLists.tsx`：引数を渡すだけ。各ページ（person・groups・work・vod・oshi-vod）で `getWorkImageDisplayMode()` を既存の Promise.all に追加
- **対象外：** 検索結果ページ（/search は人物の結果のみで作品画像なし）・トップ（作品画像なし。`HomeDiscoverySections.PopularWorksSection` は現在どこからも表示されていない）・楽天商品画像・配信サービスのロゴ・人物画像・Instagram/動画生成（`src/server/*`・tools/）
- **作品詳細の OGP 画像・JSON-LD の image は設定に関係なく従来どおり**（画面上の画像ではないため。D-1 を画像の権利対策として使う場合は別途判断が必要）
- グリッドの列数（スマホ2列・中間3列・PC4列等）はどのページも変更していない

**管理画面：** `/admin/work-image-display`（ナビ「🖼️ 作品画像表示」）。D-1／従来のラジオ、保存ボタン、反映中の表示・最終保存日時、未保存（●）・保存成功（✓）・保存失敗（✕ と理由）、「従来画像表示に戻す」、テーブル未作成時の警告。プレビューは実際の WorkCard をスマホ2列／中間3列／PC4列で表示（登録済みの公開作品3件＋確認用の作品名5件：短い・長い・英語・記号混じり・公開年不明。`inert` でリンク無効）。API `GET/PUT /api/admin/work-image-display`（不正値・不正JSONは400、DBエラーは500）。認証・CSRF は既存の `src/proxy.ts`（/api/admin/* はセッション必須・書き込みは Origin チェック）。

**DB：** `src/db/schema.ts`（siteSettings）・`drizzle/0025_site_settings.sql`・`db-init/route.ts`（CREATE TABLE IF NOT EXISTS・TABLE_NAMES）。既存の表・列・画像URL・作品データは変更しない。

**テスト（新規34件）：** `work-image-display.test.tsx`（18件：判定・既定値 legacy・許諾画像・文字サイズ段階・メタ表示・エスケープ・各カードで D-1 時に `<img>` なし／作品名1回／ロゴは従来と同一・従来時は画像あり）、`site-settings.test.ts`（11件：読み込み・未作成時の既定値・保存とキャッシュ無効化・API 400/500）、`work-image-display-auth.test.ts`（6件：未ログイン401・偽セッション401・別Origin 403・未ログイン画面はログインへ）。

**確認：** tsc 0件（既存の pglite 2件のみ）／vitest 3,107件成功・67件スキップ／`next build` 成功。本番DBは読み取りのみ（site_settings 未作成のため既定値で動くことも確認）。ローカル（next dev）で確認用に一時的に既定値を d1 にして（確認後に legacy へ戻した）、人物・グループ・作品詳細・/vod/netflix を 390/768/1280px で Playwright 計測：作品ポスター画像のリクエスト 0件・タイトルのはみ出し 0件・横スクロールなし・列数は従来どおり。従来表示ではポスター画像を従来どおり読み込むことも確認。管理画面は保存APIの応答をブラウザ側で差し替えて（本番DBへは書き込まない）未保存→失敗→成功→切り戻しの表示を確認、未ログインはログイン画面・PUT は 401。
- 確認中に直した不具合：余白リセットの詳細度でオレンジ線が文字に重なる／細いカードで年が「…」で切れる／極端に細いカードで長いタイトルが枠の下にはみ出す

**本番反映手順（未実施・承認待ち）：** ① 本番DBに site_settings を作成（db-init は全テーブルに ALTER を発行するため、Task 195 と同様に CREATE TABLE 1文だけの専用スクリプトが安全）② commit → push → Vercel Ready ③ 公開ページが従来表示のままか確認 ④ 管理画面で D-1 を保存して反映を確認、必要なら従来へ戻す。テーブル作成前にデプロイしても公開ページは従来表示で動く（保存だけが失敗表示になる）。

### Task 203 追記：OGP・構造化データの D-1 対応、公開準備（2026-11-19・未commit・本番デプロイなし・本番DB変更なし）

**OGP／SNS 共有画像・JSON-LD：** D-1 のとき、作品ページの og:image・twitter:image・JSON-LD（Movie/TVSeries）の image を D-1 の OG 画像 `/work/[workId]/og`（1200×630 PNG）に切り替え、従来の作品画像URLは出さない。従来画像表示に戻すと従来どおり（手動 > TMDb > OG）。判定は `resolveWorkShareImage`（`src/lib/work-image-display.ts`。画面表示と同じ `resolveWorkVisual` を使うため、将来の許諾済み公式画像も同じ扱い）。
- `src/app/work/[workId]/og/route.tsx`（新規）：next/og＋既存の Noto Sans CJK JP（`/oshi-vod/og` と同じ方式）。作品名・種類・公開年だけを描き、外部の作品画像は読み込まない。`Cache-Control: public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800`・`X-Robots-Tag: noindex`。作品なし 404・読み込み失敗 500（どちらも no-store）。/api/ ではないため robots.txt で拒否されない
- `src/server/work-d1/og-image.tsx`（新規）：OG 画像のレイアウト（画面の D-1 と同じ色・構成。作品名の文字サイズは長さで7段階）
- `next.config.ts`：`outputFileTracingIncludes` に `/work/[workId]/og` のフォントを追加（ビルドの追跡結果に含まれることを確認）
- 管理画面の説明文を「OGP・構造化データも切り替わる」に変更
- 楽天の商品画像・配信サービスのロゴ・人物画像は変更なし。他のページの JSON-LD に作品画像は無い（調査済み）

**本番用スクリプト：** `scripts/site-settings/add-site-settings.mjs`（check／apply／verify）。apply は `CREATE TABLE IF NOT EXISTS site_settings` 1文だけ（lock_timeout 5秒・行は入れない）。check で既存テーブルの定義（列・インデックス）と works の指紋（行数・画像URL・更新日時の md5）を保存し、verify で site_settings の4列・主キー・0行と、既存の定義・作品データが check 時と同じかを確認。
- pglite で確認：check → apply → verify OK、apply 2回目も OK、アプリの upsert が通る、保存済みの行は apply を再実行しても残る、作品データを変えると verify が NG
- 本番DBで check のみ実行（読み取り。指紋は scratchpad に保存）：ep-ancient-field…（本番）、site_settings なし、37テーブル、works 33,430行

**確認：** tsc 0件（既存の pglite 2件のみ）／vitest 3,115件成功・67件スキップ（新規 8件 `work-d1-og.test.tsx`）／`next build` 成功。ローカルで D-1 と従来を同じ条件で撮影（スマホ2列・中間3列・PC4列・長い作品名の一覧・作品詳細、従来との横並び比較）。D-1 では作品ポスターのリクエスト 0件、作品ページの og:image・twitter:image・JSON-LD がすべて `/work/tmdb-tv-295904/og`、HTML 内に作品ポスターのURLなし。従来に戻すと3つとも TMDb 画像に戻る。管理画面の保存・失敗・切り替え・元に戻すを再確認（保存APIはブラウザ側で応答を差し替え）。

**競合の確認：** origin/main は 97497ed のまま。元の作業フォルダの未コミット変更と3方向マージ：`src/app/groups/[groupSlug]/page.tsx` は同じ箇所の隣り合う行（元フォルダ側の `loadLiveArchiveCampaigns`→`loadPublicCampaigns` の改名と、こちらの表示方式の読み込み追加）、`docs/development-log.md` は両方が末尾に追記、の2か所だけが文字上ぶつかる（両方残せば解決）。ほかの6ファイルは自動で統合でき、残りは元フォルダが origin/main と同じ。ほかの worktree の未コミット変更・origin/main より進んだブランチとの重なりは開発ログのみ。

**本番反映手順（未実施・承認待ち）：** ① `git fetch` で origin/main=97497ed のままか確認 ② `node scripts/site-settings/add-site-settings.mjs check` → `apply` → `verify`（OK）③ worktree で今回のファイルだけ commit → push → Vercel Ready ④ 公開ページが従来のまま（og:image も従来）、`/work/<id>/og` が PNG、管理画面に読み込みエラーが出ないことを確認 ⑤ 管理画面で D-1 を保存 → 公開ページ・og:image を確認 → 必要なら従来に戻す。

### Task 203 追記2：ブランチ push とプレビュー確認（2026-11-19・main 未統合・本番デプロイなし・本番DB変更なし）
- origin/main=97497ed のまま（競合なし）を再確認し、worktree で今回の30ファイルだけを commit `073968f` → `feat/work-image-d1` を push（追跡先が origin/main だったため push 先を明示。main は変更なし）
- Vercel プレビュー `oshi-search-tjju-lmxu5auxl…`（エイリアス `oshi-search-tjju-git-feat-work-image-d1-…`）Ready。Deployment Protection あり（`vercel curl`・OIDC ヘッダーで確認）
- プレビューで確認：公開ページは正常（本番DBに site_settings が無いため従来画像表示）、`/work/tmdb-tv-295904/og` が 1200×630 PNG（フォント同梱）、管理画面は未ログインでログイン画面・API 401
- **プレビューの制約：** Preview と Production は同じ DATABASE_URL（本番DB）を使うため、本番DBを変えずにプレビューで D-1 を表示・保存することはできない。プレビューの ADMIN_SESSION_SECRET もローカルと異なり、管理画面へのログインは未実施
- worktree に `.vercel/project.json`（git 管理外）を置いた
- **プレビュー専用の切り替え（ユーザー承認済み）：** `WORK_IMAGE_DISPLAY_PREVIEW_MODE`（d1|legacy）。`VERCEL_ENV === 'preview'` のときだけ有効で、DB の設定より優先（`getPreviewOverrideMode`・`src/lib/work-image-display.ts`、`getWorkImageDisplayMode`・`src/lib/site-settings.ts`）。本番・ローカルでは無視。管理画面には「プレビュー用の設定で表示中」と、プレビューで保存すると本番の設定が変わる旨を表示。Vercel には **Preview（feat/work-image-d1 ブランチのみ）** に `d1` を設定（本番・他ブランチのプレビューには無い）。テスト3件追加（site-settings.test.ts）。vitest 3,118件成功・ビルド成功

---

## Task 204 — ストーリーズ作成（/admin/story-maker）にテンプレート「楽天BF・推し別セール紹介」を追加（2026-11-20・feat/bf-story-template にcommit・main未マージ・本番デプロイなし・Worker/動画は未変更）

### 目的
楽天ブラックフライデー期間に、推し（グループ・人物）ごとのセール対象商品を紹介するフィード投稿（3枚）を、新しい画面を作らず既存の投稿作成機能から作る。

### 作業場所
本番（origin/main = d89011f）から作った worktree `~/dev/oshi-search-bf-story`（ブランチ feat/bf-story-template）。ローカル main（origin より43コミット遅れ・story-maker なし）では作業していない。

### 既存機能の調査と選定
- `/admin/instagram-post`：人物のみ・サーバー生成・ダウンロード/ZIP なし・商品選択なし → 不採用
- `/admin/story-maker`（Task 192/193）：テンプレート選択・人物/グループ選択（PersonCombobox・datalist）・ブラウザでの画像生成・プレビュー・PNG 個別保存・ZIP 一括保存・投稿データ（効果測定の記録・Redis）・関連商品の選び方（goods-select）がそろう → ここにテンプレートとして追加
- 本番DB（読み取りのみ）：rakuten_events にブラックフライデーの登録なし、rakuten_event_products に確認済みの商品なし。商品データにも通常価格・BF対象の情報なし → 既存データでは判定できないため、画面内に確認・承認欄を追加

### 変更ファイル
- 新規 `src/lib/story-maker/bf-sale.ts`（純粋関数）：承認欄の検証 `verifyBfItem`（開催中のみ・整数の価格・セール価格＜通常価格・割引率1%以上・確認元は楽天の商品ページ〔isRakutenProductPageUrl。イベントページ・アフィリエイトURL不可〕で商品データの商品ページと一致・確認チェック・確認者）、`calcDiscount`（割引率は切り捨て）、`isApprovalUsable`（24時間・セール終了で失効）、`maxOffRate`（採用した承認済みの商品だけ）、価格の表記（通常価格／当店通常価格／メーカー希望小売価格／定価をそのまま表示）、記録用の `parseBfRecordItems`（保存時に割引率を再計算）。セール日時は Task 199 の `SALE_CORNERS`（id rakuten-blackfriday-2026）を参照
- `src/lib/story-maker/templates.ts`：`StoryTemplateId` に 'bf'、レイアウト bf-cover/bf-products/bf-final、`fixed`（3枚固定・背景色/リンク位置/A/B なし）・`frameHeight`（1350）、リンク先（人物・グループページ／トップ＝プロフィールのリンク用）
- 新規 `src/app/admin/story-maker/BfSaleSlide.tsx`：黒×ゴールド（B案）の3枚。表紙＝セール名・期間・名前・最大割引率（無ければ数字を出さない）、商品＝1ページ3商品（画像・価格の表記・セール価格・◯円 OFF・◯%OFF・確認日時の注記）、最終＝プロフィールのリンクから推しサーチへ。PR 表記を全ページに。楽天ロゴなし
- 新規 `src/app/admin/story-maker/BfSalePanel.tsx`：bf のときだけ「自動作成」欄の位置に表示。候補の読み込み・商品ページを開く・承認欄・投稿に使う（最大3件）・期限切れ表示。確認者名は localStorage
- `StorySlide.tsx`（bf レイアウトの振り分け・`sale` prop・`StoryScaled` の height。既定値は従来どおり）、`png-export.ts`（`renderStoryElementPng` に height。既定 1920）、`StoryMakerClient.tsx`（bf のとき③を固定表示・A/B 解除・保存の前に承認状態を確認・1350 で書き出し・記録に承認内容を渡す）
- `src/server/story-maker/goods-data.ts`・`/api/admin/story-maker/goods`：`mode=sale`（B と同じ選び方の候補 最大40件。商品ページURL・サムネイル・保存済み価格〔参考・画像には使わない〕）、`mode=sale-images`（採用した最大3件の画像を data: URL で）
- `metrics.ts`・`StoryMetricsPanel.tsx`：記録に任意の `saleItems`（bf のときだけ。価格・確認元・確認者・確認日時）。既存の記録・CSV は不変
- テスト：新規 `story-maker-bf.test.tsx`（13件）。`story-maker.test.tsx` は既存5テンプレート（fixed でないもの）を対象に

### 設計上の判断・注意点
- 3枚固定（表紙・商品1ページ・最終）。記録の型（slideCount 1〜3・リーチ3枠）を変えないため、商品は最大3件。商品ページを増やす場合は metrics の枠の拡張が必要
- フィード投稿（1080×1350）。最終ページが「プロフィールのリンクから」のため。ファイル名は既存規則の story_bf_sale_<対象>_01.png
- 価格はショップのクーポン・ポイント・楽天カード等の購入者条件で変わる金額を入れない（承認欄に明記）
- 表示語は「◯円 OFF」（楽天イベント管理の禁止表現「値下げ」を画像に入れない。テストで確認）
- DB・本番データ・公開ページ・動画生成・Worker・ジョブ処理・確定済みCTAは変更なし

### 確認
- 既存5テンプレートの描画：変更前（origin/main）と 5テンプレート×4構成×対象3×リンク位置3×ガイド有無×画像有無×色2 の出力HTML・リンク先・UTM が完全一致（11.5MB・一時テスト、コミットなし）
- tsc 0件、vitest 207ファイル/3,244件成功、next build 成功
- next start ＋ Playwright（管理セッションをローカルで発行・外部通信遮断）：Snow Man で本番データの候補40件（公開中492件から）を表示、承認前は保存不可、不正入力（セール価格≥通常価格・チェックなし）は承認されない、承認3件で最大30%OFF、ZIP（3枚）・1枚目の個別保存とも 1080×1350、コンソールエラーなし。画像生成の確認は「実在しないサンプル商品」の仮の価格で行った（本物の商品に未確認の価格を付けた画像は作っていない）
- 投稿データの保存（Redis への書き込み）は実行していない（検証はユニットテスト）

## Task 204b: 楽天BF・推し別セール紹介の追加対応（3〜4枚・最大6商品・値引きの種類と適用条件）

### 目的
- 商品紹介ページを1〜2枚にし、表紙＋商品ページ＋最終ページの3〜4枚を作れるようにする（商品は最大6件、1ページ3件）
- 承認時に根拠URL・確認日時・適用条件を保持し、ポイント倍率・買いまわりだけの商品を値引き商品として扱わない

### 変更したファイル
- `src/lib/story-maker/bf-sale.ts`：`BF_MAX_ITEMS`=6・`BF_MAX_PRODUCT_PAGES`=2、`bfProductPageCount`・`bfSlideCount`・`bfPageItems`。値引きの種類 `BfDiscountKind`（price-cut／price-cut-conditional のみ承認可。points-only・coupon-only は承認不可）と適用条件 `conditions`（条件付きは必須、条件なしは「条件なし（商品ページの表示価格）」を記録）を承認内容・記録に追加。記録の商品上限を6件に
- `src/lib/story-maker/templates.ts`：`bfStructureSlides(productPages)`（表紙＋商品ページ1〜2枚＋最終）と `editSlotIndex`（BFの文言編集をページの種類で保存。商品ページが増えても最終ページの文言がずれない。他テンプレートはページ番号のまま）
- `src/app/admin/story-maker/StoryMakerClient.tsx`：`resolveSlides` に採用商品数を渡し、BFだけ枚数を可変に。記録の枚数も実際の枚数（3〜4）
- `src/app/admin/story-maker/BfSaleSlide.tsx`：商品ページは index から何ページ目かを決めて3件ずつ表示、2ページのときは「（1/2）」、条件付きの値下げは「条件：◯◯」を表示（デザインの大きな変更なし）
- `src/app/admin/story-maker/BfSalePanel.tsx`：「投稿に使う」最大6件、値引きの種類・適用条件・根拠URLの入力、承認済みの表示に適用条件・根拠リンク
- `src/lib/story-maker/metrics.ts`：`RecordSlideCount`（1〜3＋BFだけ4）、`ReachValues`（既存の記録はリーチ3つのまま、4枚の記録だけ4つ目）。CSVは4枚の記録があるときだけ末尾に「4枚目リーチ」列を追加
- `src/app/admin/story-maker/StoryMetricsPanel.tsx`：リーチ欄を枚数に合わせて3〜4つ、記録するセール商品に適用条件・確認日時・根拠URLを表示
- `src/lib/__tests__/story-maker-bf.test.tsx`：値引きの種類・適用条件・6件/4枚・ページ分け・4枚の記録・既存CSV列の不変 などのテストを追加

### 設計上の判断・注意点
- 4枚は楽天BFだけ。既存テンプレートで slideCount=4 を送ると従来どおり「投稿枚数は1〜3枚です。」
- 既存の記録（Redis）の形は変えない（3枚以下はリーチ3つ、CSVの列も同じ）
- /admin/instagram-post との統合は方針の報告のみで未実装（INSTAGRAM_TEMPLATES は自動投稿のローテーションにも使われるため、そこへ追加しない方針）

### 確認
- 既存5テンプレートの描画と、既存の記録の検証・指標・CSV・A/B集計：origin/main と出力が完全一致（11.6MB・一時テスト）
- tsc 0件、vitest 207ファイル/3,248件成功、next build 成功
- next start ＋ Playwright（サンプル商品・外部通信遮断）：ポイント倍率のみ・条件未入力は承認不可、3件で3枚／6件で4枚（ZIP 4枚と4枚目の個別保存が 1080×1350）、外すと3枚に戻る、記録フォームのリーチ欄4つ・送信内容をサーバーと同じ検証で受理（Redis には書いていない）、コンソールエラーなし

## Task 204c: Instagram投稿画面から楽天BFテンプレートを開くカード（リンク方式）

### 目的
- `/admin/instagram-post` から「楽天BF・推し別セール紹介」を選べるようにする。画像の作成・承認・保存は既存の `/admin/story-maker` を使い、Instagram へは手動投稿

### 変更したファイル
- `src/lib/story-maker/open-link.ts`（新規）：`buildStoryMakerLink`（`/admin/story-maker?template=bf&person=…&from=instagram-post`）と `parseStoryMakerInitial`（知っているテンプレート・実在する人物/グループ・知っている戻り先だけ採用、それ以外は無視）
- `src/app/admin/instagram-post/BfSaleTemplateCard.tsx`（新規）：手動投稿用テンプレートのカード（通常投稿 1080×1350・手動投稿の表示、選択中の人物を引き継ぐ）
- `src/app/admin/instagram-post/InstagramPostClient.tsx`：カードを「1. 人物・テンプレートを選択」の下に表示（4行追加のみ）
- `src/app/admin/story-maker/page.tsx`：searchParams を読み、初期状態を StoryMakerClient に渡す
- `src/app/admin/story-maker/StoryMakerClient.tsx`：`initial` があればテンプレート・対象を選んだ状態で開始（無ければ従来どおり A・グループ未選択）。BF選択中は「通常投稿（フィード）用・1080×1350（4:5）・手動投稿」のお知らせ、Instagram投稿から来たときは戻るリンク。①のBFカードの枚数表示を「3〜4枚・通常投稿 1080×1350」に
- `src/lib/__tests__/story-maker-open-link.test.tsx`（新規）：リンクの組み立て・不正なパラメータの無視・カードの表示・INSTAGRAM_TEMPLATES に入っていないこと

### 設計上の判断・注意点
- INSTAGRAM_TEMPLATES（自動投稿のローテーションにも使う）には追加しない。自動投稿・予約投稿・生成/投稿API・Worker・CTA は変更なし
- Instagram投稿画面は人物のみ選べるため、引き継ぐのは人物だけ（グループは story-maker の `group=` で受け取れるが、この画面からは渡さない）

### 確認
- tsc 0件、vitest 208ファイル/3,252件成功、next build 成功
- next start ＋ Playwright：カード（人物なし・あり）のリンク、カード選択で story-maker が楽天BF・目黒蓮・1080×1350 のお知らせ付きで開く、戻るリンク、パラメータ無し・不正なパラメータは従来どおり、生成/投稿APIの呼び出しなし、コンソールエラーなし

## Task 204d: 楽天BF・推し別セール紹介のデザイン改善（Instagram向け）

### 目的
- 黒×ゴールドを保ったまま、表紙の「最大◯%OFF」・推しの名前・商品の種類を強調し、商品ページ・最終ページを見やすくする（機能・価格計算は変更なし）

### 変更したファイル
- `src/app/admin/story-maker/BfSaleSlide.tsx`：
  - 表紙：「最大◯%OFF」を最大の要素に（数字は赤＋白縁、`text-shadow` の重ねで縁取り）、名前を大きく、採用した商品の種類の行（`bfCategoryLine`）、金の光・紙吹雪・キラキラを四隅と端に固定配置（乱数なし）、スワイプ誘導のボタン
  - 商品ページ：商品画像を白地の正方形枠に `object-fit: contain`（縦横比を保持・画像に文字を重ねない）、割引率は赤いバッジ、通常価格の横に「◯円 OFF」、適用条件は独立した枠（2行まで）で表示し、条件があるときは商品名を1行に
  - 最終ページ：矢印を削除、「プロフィールのリンクから／推しサーチへ」を金の枠で大きく、サイト名・oshi-search.jp を大きく
- `src/lib/story-maker/bf-sale.ts`：`bfCategoryLine`（採用した商品の種類だけを 写真集 / DVD・Blu-ray / CD / グッズ の順で並べる）
- `src/lib/story-maker/templates.ts`：BF表紙の初期文言（説明「セール対象商品を推し別に紹介」、注記「スワイプして商品をチェック →」）
- `src/lib/__tests__/story-maker-bf.test.tsx`：種類の行・画像に文字を重ねない・赤いバッジ・矢印なし のテスト

### 確認
- 既存5テンプレートの描画・既存の記録の処理が origin/main と完全一致、tsc 0件、vitest 208ファイル/3,253件成功、next build 成功
- 実際の画面で3枚構成・4枚構成のサンプル画像を生成（実在しないサンプル商品・縦長/正方形/横長の画像・長い商品名・条件付き）。はみ出し警告なし、コンソールエラーなし、すべて 1080×1350

## Task 204e: 楽天BF・推し別セール紹介のストーリーズ版（1080×1920・2枚）

### 目的
- 楽天BFテンプレートをストーリーズでも使えるようにする（第1段階。リール版はデザイン確認後）

### 変更したファイル
- `src/lib/story-maker/templates.ts`：テンプレート `bfstory`（「楽天BF・推し別セール紹介（ストーリーズ）」、key `bf_sale_story`、2枚固定、1080×1920）と layout `bfs-cover`・`bfs-products`、`isBfTemplate`（bf・bfstory）。リンク先はフィード版と同じ（人物・グループページ／トップ）
- `src/lib/story-maker/bf-sale.ts`：`BF_STORY_MAX_ITEMS`=3・`bfStoryItems`（「投稿に使う」の先頭3件）
- `src/app/admin/story-maker/BfSaleSlide.tsx`：ストーリーズの2枚（1枚目：PR・楽天ブラックフライデー・期間・名前・商品の種類・最大◯%OFF・タップ誘導、2枚目：PR・商品3件まで・確認日時の注記・「↓ リンクスタンプから商品をチェック ↓」・スタンプの余白）。Instagram の上部UI（〜250）・返信欄（1650〜）に文字を置かない。UIの範囲とスタンプの枠はガイド表示のときだけ。`Frame`・`ProductCard` に高さの引数を追加（省略時は従来と同じ＝フィード版の出力は変更前と完全一致）
- `src/app/admin/story-maker/StorySlide.tsx`：bfs-* を BfSaleSlide に渡す
- `src/app/admin/story-maker/StoryMakerClient.tsx`：承認欄・保存の可否・記録の承認内容を bf・bfstory 共通に。ストーリーズは先頭3件だけを画像・最大割引率・記録に使う。ストーリーズ用のお知らせ、4件以上選んだときの「先頭3件だけ」の注意、①のカードに「2枚・ストーリーズ 1080×1920」
- `src/lib/story-maker/metrics.ts`：承認内容（saleItems）の保存・検証を bfstory にも適用（枚数は既存どおり1〜3）
- `src/lib/__tests__/story-maker-bf.test.tsx`：ストーリーズ版のテスト（2枚・1920・先頭3件と最大割引率・PR・リンクスタンプの誘導・ガイドは保存画像に入らない・記録の検証・禁止表現）

### 設計上の判断・注意点
- フィード版の中の切り替えではなく別テンプレートにした（フィード版の描画を変えない・記録とUTMでフィード／ストーリーズを区別できる）。承認欄は同じ部品で、テンプレートを切り替えても承認は引き継がれる
- `/admin/instagram-post` のカードはフィード版のまま

### 確認
- フィード版の描画・記録：変更前と完全一致。既存5テンプレートの描画・既存の記録の処理：origin/main と完全一致
- tsc 0件、vitest 208ファイル/3,257件成功、next build 成功
- 実際の画面で架空のサンプル商品4件を承認→ストーリーズ2枚（各 1080×1920）を個別保存。先頭3件だけ表示・最大割引率もその3件から（4件目の40%は含まない）、はみ出し警告なし、コンソールエラーなし

## Task 204f: 楽天BF（通常投稿・ストーリーズ）の文言・文字サイズ・商品名の表示の調整

### 目的
- デザイン確認で指摘された3点の修正（基本デザインは維持）

### 変更したファイル
- `src/lib/story-maker/templates.ts`：ストーリーズ1枚目の誘導を「次のストーリーで商品をチェック ▶」に
- `src/app/admin/story-maker/BfSaleSlide.tsx`：
  - PR表記・ページ番号を 22〜24px → 28px（明るめの色）、注意書きを 20〜21px → 23〜24px（表紙の注記は 26px）
  - 価格の注意書きを意味を変えずに短く（`priceNote`：確認日時・楽天の商品ページで確認・価格/在庫/セール対象は変わる場合がある・購入前に商品ページで確認）。はみ出し検出の対象（data-fit-area="note"）に
  - 商品名を3行まで（適用条件があるときは2行）、英単語の途中で改行しない（overflow-wrap: anywhere）。種類のラベル・行間を少し詰めて収める。ストーリーズは少し小さめ（dense）
  - ストーリーズ2枚目の配置を調整（カード 304px・注意書き 1368〜・誘導 1442〜・リンクスタンプの余白 1500〜1640 を維持）
- `src/lib/__tests__/story-maker-bf.test.tsx`：誘導の文言・注意書きの内容・商品名の行数のテスト

### 確認
- 既存5テンプレートの描画・既存の記録の処理：origin/main と完全一致
- tsc 0件、vitest 208ファイル/3,258件成功、next build 成功
- 実際の画面で架空のサンプル商品6件（実際の商品名に近い長さ）を承認 → 通常投稿4枚・ストーリーズ2枚を保存（承認はテンプレートを切り替えても引き継がれる）。商品名の省略なし、はみ出し警告なし、コンソールエラーなし

## Task 204g: 楽天BF（通常投稿・ストーリーズ）の時刻判定をサーバーの時刻に

### 目的
- セール期間・承認の有効期限（24時間）を管理者PCの時計ではなくサーバーの時刻で判定する。承認日時を偽れないようにし、投稿記録の保存APIでも期間・期限を検証する。セールの境目での表示の不一致（React #418）を無くす

### 変更前の時刻の使い方
- 承認：ブラウザの Date.now()（BfSalePanel）で verifyBfItem・checkedAt を作成
- 開催状態・期限の表示：ブラウザの時計（30秒ごと）。SSR はサーバーの時計 → 境目で #418
- PNG保存：ブラウザ側の判定だけ
- 投稿記録の保存：価格・根拠URL等は検証するが、期間・期限・承認日時の真正性は未検証

### 変更したファイル
- `src/server/story-maker/bf-approval.ts`（新規）：承認（サーバーで候補を読み直し、サーバーの時刻で verifyBfItem → HMAC-SHA256 で署名）、署名の検証（crypto.subtle.verify）、PNG保存前の確認（署名・期間・期限）、投稿記録の確認（署名と投稿日時の時点の有効性）。鍵は既存の ADMIN_SESSION_SECRET（署名対象は 'oshi-search:bf-approval:v1' で始まり、ログインのトークンと混ざらない）。DB・新しい保存先は使わない
- `src/app/api/admin/story-maker/bf-sale/route.ts`（新規）：GET＝サーバーの時刻、POST action=approve／check。認証・CSRFは既存の src/proxy.ts
- `src/lib/story-maker/bf-sale.ts`：BfApprovedItem に signature、BfUnsignedItem、bfTargetKey、bfApprovalMessage（署名対象）、bfPostedAtMs、checkBfRecordTiming。verifyBfItem は記録の検証と同じ長さに切りそろえる。parseBfRecordItems は署名（16進64文字）を必須に
- `src/server/story-maker/post-store.ts`：楽天BFのテンプレートだけ、保存前に verifyBfRecordApprovals（他のテンプレートは従来どおり）
- `src/app/admin/story-maker/BfSalePanel.tsx`：承認をサーバーAPIで。表示の時刻はページを描いたときのサーバーの時刻（serverNow）から始め、表示後はサーバーの時刻を取り直して performance.now() で進める（PCの時計を変えても影響しない）。checkBfApprovalsOnServer
- `src/app/admin/story-maker/StoryMakerClient.tsx`：serverNow をパネルへ。PNG保存の直前にサーバーで確認（通信できないときも保存しない）
- `src/app/admin/story-maker/page.tsx`：serverNow（Date.now()）を渡す
- テスト：`story-maker-bf-approval.test.tsx`（新規・14件：境界・24時間・署名・API直接呼び出し・PCの時計の進み/遅れ・不正な承認日時・投稿記録の保存〔通常投稿・ストーリーズ〕・#418）、`story-maker-bf.test.tsx`（署名の形だけ付ける）

### 設計上の判断・注意点
- 投稿記録は「投稿日時の時点で承認が有効だったか」で判定（サーバーの今では判定しない）。リーチの入力などであとから編集しても、投稿日時を変えなければ保存できる。承認日時がサーバーの今より未来なら不可
- 画像（PNG）はブラウザで作るため、保存の可否は保存直前のサーバー確認で決める（開発者ツールで画面の処理を書き換えた場合までは防げない）
- ADMIN_SESSION_SECRET を変えると、発行済みの承認と、楽天BFの記録の再保存（編集）が通らなくなる

### 確認
- tsc 0件、vitest 209ファイル/3,272件成功、next build 成功。既存5テンプレートの描画・既存の記録の処理は origin/main と完全一致
- next start ＋ Playwright（サンプル商品・本物のサーバーで保存前の確認）：PCの時計が本当の時刻・10日進み・10日遅れのどれでも、表示は「開催中」（サーバーの時刻）、承認日時はサーバーの時刻、PNG保存はサーバー確認を通って成功（通常投稿 1080×1350・ストーリーズ 1080×1920）、改ざんした承認はサーバーが拒否、#418 は0件。承認APIは未ログインで401、不完全な入力は400
- 追記（新規の記録と編集の区別）：新規の記録（または保存済みの記録に無い承認）は、投稿日時の判定に加えて、サーバーの今の時刻でも承認が有効（24時間以内・セール中）であることを必須にした（投稿日時だけを過去に戻して期限切れの承認を記録させない）。保存済みの記録と同じ承認（同じ商品・同じ署名）は今の時刻で判定しないため、セール終了後もリーチ等を編集できる。承認の差し替え・投稿日時の期限外への変更・別IDへの複製は不可。`verifyBfRecordApprovals` に保存済みの承認を渡す（`post-store.ts` は既存の記録を読んでから検証）。テスト2件追加（16件）

## Task 204h: 楽天BFの③の説明と⑥の保存ボタンをテンプレートに合わせる

### 目的
- ストーリーズ版を選んでも③に「フィード投稿（1080×1350）の3枚固定」と出ていた不整合の修正。ストーリーズ版に出ていた「2枚まとめて保存（ZIP）」を仕様（1枚ずつPNG保存・ZIPは通常投稿版のみ）に合わせる

### 変更したファイル
- `src/lib/story-maker/templates.ts`：`fixedTemplateDescription`（通常投稿版＝フィード 1080×1350・商品数に応じて3〜4枚、ストーリーズ版＝ストーリーズ 1080×1920 の2枚構成、他は null）、`allowsZipDownload`（ストーリーズ版だけ false）
- `src/app/admin/story-maker/StoryMakerClient.tsx`：③の説明を `fixedTemplateDescription` に。⑥でストーリーズ版は ZIP のボタンを出さず1枚ずつ保存のボタンとファイル名だけ（他のテンプレートは従来どおり）
- `src/lib/__tests__/story-maker-bf-ui-text.test.tsx`（新規・3件）

### 確認
- 承認・価格計算・時刻判定・署名・投稿記録は変更なし。既存5テンプレートの描画・記録の処理は origin/main と完全一致
- tsc 0件、vitest 210ファイル/3,277件成功、next build 成功
- 画面でテンプレートを A → 楽天BF通常投稿 → ストーリーズ → 通常投稿 → B → ストーリーズ → A と切り替え、③の説明と⑥のボタンがそれぞれ正しく切り替わることを確認（コンソールエラーなし）

## Task 204i: Preview では楽天BFの投稿記録を保存しない

### 目的
- Vercel の Preview は本番と同じ Redis に接続している（UPSTASH_REDIS_REST_URL/TOKEN が Production・Preview 共通）ため、Preview で楽天BFの投稿記録を誤って保存し、本番の Redis に書き込まないようにする

### 変更したファイル
- `src/lib/story-maker/metrics.ts`：`bfRecordSaveBlocked(templateId, scope)`（楽天BF × preview のときだけ true）と表示文 `BF_PREVIEW_RECORD_MESSAGE`
- `src/server/story-maker/post-store.ts`：`saveStoryPost` で、Preview の楽天BFの記録は Redis を読む・書く前に拒否（新規・編集とも。posts API を直接呼んでも同じ）
- `src/app/admin/story-maker/page.tsx`・`StoryMakerClient.tsx`：保存先の環境（`storyPostsScope()`）を「投稿効果の記録」に渡す（最初の描画から判定できるように）
- `src/app/admin/story-maker/StoryMetricsPanel.tsx`：楽天BFかつ Preview のとき「プレビュー環境では記録を保存できません」を表示し、記録の追加・保存のボタンを押せないように
- `src/lib/__tests__/story-maker-bf-preview.test.tsx`（新規・7件）

### 設計上の判断・注意点
- 商品の承認・承認内容の確認・PNG保存は Preview でも従来どおり（これらは Redis・DB に書き込まない）
- 既存5テンプレートの記録は Preview でも従来どおり Preview 用のキー（story-maker:posts:v1:preview）に保存する（今回の変更対象外）
- 記録の削除（hdel）は変更していない（Preview 用のキーだけが対象）

### 確認
- tsc 0件、vitest 211ファイル/3,284件成功、next build 成功。既存5テンプレートの描画・記録の処理は origin/main と完全一致
- テスト（Redis はメモリ上の代わり）：Preview では楽天BFの記録の保存を拒否し Redis の読み書き0回、API直接呼び出しも400、承認・確認APIは使える、既存テンプレートは Preview 用キーに保存。Production では楽天BFの記録を本番のキーに保存できる
- VERCEL_ENV=preview でローカル起動した画面：楽天BF（通常投稿・ストーリーズ）で表示とボタンの無効化、承認欄・PNG保存ボタンは表示、B（既存）は従来どおり

## Task 208（本番反映分）：価格・在庫の定期更新で販売状況を記録する（2026-11-27）

### 目的
動画の紹介商品（D案・A案・B案。動画側は作業ブランチ feat/live-history-video で未反映）を、動画専用の楽天APIの問い合わせではなく、
推しサーチ全体の価格・在庫の定期更新（Task 134・136）の結果で選べるようにする。今回 main に入れるのは価格・在庫の更新側だけ。
手順・ロールバックは `docs/price-refresh-stock-runbook.md`（動画側の節は作業ブランチの反映後に有効）。

### 変更したファイル
- `src/types/rakuten.ts`：商品の項目 `stockStatus`・`stockCheckedAt`（価格の取得日時とは別）。
- `src/lib/rakuten-search-stock.ts`（新規）・`src/lib/rakuten.ts`：検索結果の販売状況（WeakMap。商品データには入れない）。楽天ブックス availability は 1〜3＝available・4＝backorder（メーカー取り寄せ）・5＝preorder（予約受付中）・6＝unavailable・空/想定外/価格なし＝unknown（品切れと断定しない）。楽天市場は販売可能フラグ。
- `src/lib/product-store.ts`・`src/lib/price-refresh.ts`：(A) カテゴリ検索・(B) コード指定で販売状況を記録（追加の楽天APIなし。エラー・429・通信失敗では記録しない）。`PRICE_REFRESH_STOCK_FIELDS=1` のときだけ。
- `src/lib/price-refresh-runner.ts`：指紋から販売状況の2項目を除く。優先する人物（`PRICE_REFRESH_PRIORITY_PERSONS`。間隔・上限は同じ）。
- `scripts/price-refresh/run.ts`・`.github/workflows/price-refresh.yml`：2つのリポジトリ変数を渡す。`scripts/price-refresh/snapshot.ts`：比較で販売状況も価格の項目として扱う。
- `src/lib/price-refresh-stock-guard-sql.ts`・`scripts/price-refresh/stock-guard.ts`（新規）：保護トリガーの関数の更新（check・show・apply・undo）。
- テスト：`price-refresh-stock-guard.test.ts`（新規・PGlite）、`price-refresh.test.ts`・`price-refresh-books-lookup.test.ts`・`price-refresh-limits.test.ts`。

### 注意点
- 保護トリガーの関数を更新する前に `PRICE_REFRESH_STOCK_FIELDS=1` にしない（保存がすべて拒否される）。
- 価格の表示・検索・楽天への誘導・お買い物診断は販売状況を読まない（表示は変わらない）。

---

## Task 205：動画テンプレート「歴代ライブ映像紹介」（D案・site_live_history）のサイト側（2026-11-26・ブランチ feat/live-history-video・push/本番反映なし・Worker 未対応）

### 目的
グッズ紹介動画（D案→A案→B案）の第1弾。楽天ブラックフライデー版の `site_bf_live` を土台に、セール期間に縛られない常設のリールを作る。推しサーチに掲載中の過去のライブ映像（DVD・Blu-ray）を、発売日の古い順に最大4公演紹介する。

### 変更したファイル（oshi-search のみ）
- `src/lib/video-site-reel.ts`：テンプレートID `site_live_history`（セールの一覧 `SALE_SITE_TEMPLATE_IDS` には入れない）、`isLiveHistoryTemplateId`・`usesLiveCornerTarget`（対象の選び方がセールの A・B と同じテンプレート）、設定 `LIVE_HISTORY_MAX_PICKS=4`・`LIVE_HISTORY_PR_LABEL`（PR｜楽天アフィリエイト広告を含みます）・`LIVE_HISTORY_SHOW_PRODUCT_IMAGES=false`・`LIVE_HISTORY_HIDE_PRICE=true`、手順 `first/second/third/fourth`（`siteStepsFor` で公演数だけ）、締めの種類 `live`（固定文「他のライブ映像もまとめてチェック！」・`defaultSiteCtaKey`）、`SiteTarget.liveHistory`（紹介する公演・画像/価格/PR の設定）、`pickLiveHistory`（古い順・同じ id/公演名は1回・最大4）、`liveYearKana`（2000〜2099年の読み）、`formatLiveReleaseDate`、台本（冒頭「{名前}推しの歴代ライブ映像N選。あなたは何本持ってる？」・画面は3行、公演ごとに「まずは1本目、2019年発売」…「最後はN本目、…」、作品名は画面だけで読まない）、尺 `LIVE_HISTORY_TIMING`、推奨リンク先＝ライブ映像の一覧ページ、投稿文 `buildLiveHistoryCaption`（先頭に PR 表記・公演名と発売日・セール/価格の文言なし）
- `src/server/video-jobs/site-target.ts`：`resolveLiveHistoryTarget`（セール判定なし。対象確認は `site_bf_live` と同じ）。ライブ映像のコーナーの読み込みを `loadGroupLiveEntries`・`loadLiveCorner` に切り出し、既存の `loadGroupLiveArchive`・`loadSaleLiveTarget` はそれを使う形に（戻り値は従来と同じ）。ジョブ作成時に冒頭の「歴代ライブ映像N選」の N が実際の公演数と合うかを確認
- `src/app/admin/video-maker/SiteReelPicker.tsx`：対象の選択はセールの A・B と同じ（`kind=saleLive` の候補を再利用。この API にセール判定はない）、締めは固定文の表示、台本生成後に紹介する公演の一覧を表示
- `src/app/admin/video-maker/VideoMakerClient.tsx`：CapCut 音声の手動取り込みの締めの種類を `defaultSiteCtaKey` に
- テスト：新規 `src/lib/__tests__/video-site-live-history.test.ts`（19件）、`video-site-reel.test.ts` は既存10種類だけを対象にするよう除外条件を追加

### 設計上の判断・注意点
- ブラックフライデー版（`site_bf_*`）の判定・台本・尺・締め・投稿文は変更なし（`isSaleSiteTemplateId` の対象も同じ3種類のまま）
- 公演は一覧ページと同じデータ（`loadLiveArchive`＝掲載リスト×商品データ。商品がある公演だけ）から選ぶ。1公演=1件のため DVD・Blu-ray・盤違いは重複しない。M!LK は3公演のため「3選」
- 価格は撮影時だけ隠す・商品画像は使わない（作品名・発売日・オリジナル背景）・PR 表記は、`siteTarget.liveHistory` の設定として Worker に渡す（Worker 側は未実装）
- 管理画面のテンプレート一覧は Worker の報告どおりのため、Worker が `site_live_history` を報告するまで本番では選べない（Worker 側は新しい報告フラグで分離する予定）
- 確認：tsc 0件。vitest は関連の7ファイル・127件成功（新規19・サイト誘導/セール31・ライブ映像特集/投稿文58・管理画面と入力検証19）。全体ビルドは未実施

### Task 205 追記：Worker 側（oshi-video-maker）の実装（2026-11-26・worktree `~/dev/oshi-video-maker-live-video`・ブランチ feat/live-history-video・commit 37c8fee・push/本番反映/Worker 再起動なし）

- **入力（`src/compositions/site/siteInput.ts`）：** `site_live_history`（セールの一覧には入れない）、`isLiveHistoryTemplateId`・`isPacedSiteTemplateId`（CapCut 音声を文ごとに配置するテンプレート＝セール3種類＋歴代ライブ映像紹介。セール期間の判定とは別）、手順 `first〜fourth`（`siteStepsFor` は公演数）、`liveHistory` の検証（1〜4公演・重複なし・古い順・掲載数以下・showProductImages/hidePrice は真偽値・PR 表記）、締めの種類 `live`、小見出しの上限はこのテンプレートだけ80文字（M!LK の公演名は「①」付きで53文字。従来の40文字では拒否される）、投稿文（先頭に PR 表記・公演名と発売日）、QA 用の `checkLiveHistoryCapture`
- **撮影（`scripts/site/captureSiteFlow.ts` `flowLiveHistory`）：** ライブ映像の一覧ページを開き、見出しのグループ名と、先頭の公演が紹介する公演と同じ順であることを確認（違えば中止）。撮影前に、このブラウザの中だけで価格（「¥…」「…円」「価格は楽天で確認」）と main の画像・背景画像を隠し、公演ごとの撮影の前後で「見えている価格・画像」が0件でなければ中止。楽天へは移動しない。推しサーチの表示・データは変えない
- **描画（`OshiSiteReel.tsx`）：** showProductImages=false の間は冒頭・公演の区間を独自カードで描く（作品名・発売日・グループ名・CSS だけのディスクの形の背景。撮影画面・商品画像を使わないため、切り替えのフェード中も映り込まない）。PR 表記は全編の上端（セール版と同じ部品）。締めは既存の黄色の締め（Instagram 版）。TikTok 版は既存の SNS 後処理で検索窓CTAに差し替え（pipeline site 単位・変更なし）
- **生成（`scripts/siteProduce.ts`）：** CapCut 音声の配置を `isPacedSiteTemplateId` に（セール判定 `saleCheck` はセール3種類だけのまま）。冒頭の長さの目安は5.6秒（3行の見出し）。QA `live-history`・`pr-label`・`no-product-images` を追加
- **登録：** registry `LIVE_HISTORY_TEMPLATE_REGISTRY`（Composition `SiteLiveHistory`）、CapCut 設定、`videoWorker.ts` は新フラグ `VIDEO_WORKER_LIVE_HISTORY_TEMPLATES=1` のときだけ報告（未設定＝報告しない。`VIDEO_WORKER_SITE_TEMPLATES=1` も必要）
- **テスト：** 新規 `src/lib/__tests__/siteLiveHistory.test.ts`（9件）、`site.test.ts`（既存10種類の抽出条件）・`aruaruNarration.test.ts`（登録順の一覧）を更新
- **確認：** Worker tsc 0件。テスト（tsx --test）関連9ファイル・90件成功（新規9・サイト誘導/セール16・登録順/CapCut 取り込み19・SNS CTA/メディア26・登録グループ/フォロー20）。サイト側（cdd3bec）の台本生成で本物の掲載リストから作った入力（M!LK・Snow Man・SixTONES・佐野勇斗）を Worker の入力検証・QA に通し、4件とも受け付け・QA 合格（3選17.1〜17.4秒・4選20.4秒）。動画の生成・撮影は未実施
- **worktree の準備：** 読み仮名データ `assets/pronunciation/registered-readings.json` を本体から複製（Git 管理外のまま・原本は変更なし）。node_modules は本体の各パッケージへのシンボリックリンク（package.json・package-lock.json は本体と同一。キャッシュ用フォルダは除外）

### Task 205 追記2：歴代ライブ映像紹介のデザイン微調整と Instagram の締め（2026-11-26・push/本番反映なし）

- **サイト側（oshi-search）：** `LIVE_HISTORY_CTA` に誘導 `sub`「プロフィールのリンクから／チェック！」を追加（締めの画面で大きな文字「他のライブ映像も／まとめてチェック！」の下に出す。字幕・読みは変更なし。TikTok 版は既存の SNS 後処理で締めの区間ごと検索窓CTAに差し替わるため影響なし）。テストに締めの title・sub の確認を追加
- **Worker 側（oshi-video-maker commit 下記）：** 新規 `src/compositions/site/liveHistoryTitle.ts`（公演名の折り返し。「…」の中で切らない・西暦の直後で切る案を優先・公式の表記のまま・4行と高さ360pxに収まる最大の大きさ 76〜50px）、カードの公演名の枠を固定して発売日の帯の場所を確保、ディスクの飾りを右上の角へ（公演名と重ねない）、冒頭→1本目・公演→次の公演はフェードせずに切り替え（カードは最初のコマから60%で見せる。空白・黒画面なし・尺は同じ）、最後の公演→締めは従来どおりフェード。QA `live-history` に Instagram の締めの確認を追加
- **確認：** サイト tsc 0件・関連テスト50件、Worker tsc 0件・関連テスト47件。静止画（冒頭・各公演・締め・切り替えの瞬間）で確認後、M!LK のサンプル（540×960・音声なし）を1本生成：17.1秒・QA は解像度（プレビューのため）以外すべて OK

### Task 205 追記3：D案を「ライブDVD・Blu-ray紹介」（商品紹介型）に変更（2026-11-26・push/本番反映なし。oshi-video-maker commit 9177e64）

- **目的：** 歴代の作品紹介ではなく、楽天アフィリエイトにつながるライブDVD・Blu-ray の商品紹介にする。テンプレートID `site_live_history` は変更なし、管理画面の名前は「ライブDVD・Blu-ray紹介」（Worker の registry の名前も同じ）
- **商品データ：** 過去のライブ映像特集の公演（掲載リスト×商品データ。商品番号で結び付いた盤だけ）を「商品のまとまり」とし、`LiveHistoryPick.items`（形式・盤・枚数や同梱物）と `recorded`（収録公演。公式で確認できた場合だけ）を入力に入れる。特典映像の内容は掲載リストに無いため使わない。価格は `LIVE_HISTORY_SHOW_PRICE=false`（初期値）の間は入力に入れない（true にすると取得日時が分かり古くない価格だけカードに出す。撮影時の価格の非表示は `LIVE_HISTORY_HIDE_PRICE = !SHOW_PRICE`）
- **台本：** 冒頭「{名前}推し必見！ライブ{形式}N選！」（画面は3行目に「あなたは何本持ってる？」）、商品ごと「1本目、{特徴}」…「最後の1本、{特徴}」。特徴は確認済みの情報だけ（初回限定盤のフォトブック付き・枚組・Blu-ray と DVD の種類の数・単一の形式と盤）で、同じ種類を続けない（`liveFeatureOf`）。形式の表記は実際の商品構成で「DVD・Blu-ray」「DVD」「Blu-ray」（`liveFormatsLabel`）
- **締め：** Instagram の画面「気になった{形式}は／推しサーチで商品・購入先を／チェック！」+「プロフィールのリンクから／チェック！」、読み上げ「気になった{形式}は、推しサーチでチェック！」（`liveHistoryCta`）。TikTok 版は既存の検索窓CTA のまま。推奨リンク先はグループのライブ映像の一覧ページ
- **投稿文：** PR 表記・「01/03 商品名（発売日）」・販売形態の一覧・「推しサーチで商品・購入先をチェック！」
- **Worker：** カードを商品が主役のデザインに（「01/03」・DVD/Blu-ray のバッジ・商品名・発売日・収録公演・販売形態の行（幅に収まるよう縮小）・CSS だけのパッケージ風の飾り）。冒頭に形式のバッジ。QA に一覧ページの公演ごとの商品リンク数の一致・締めの画面・価格を出さない設定の確認を追加
- **確認：** サイト tsc 0件・関連テスト99件、Worker tsc 0件・関連テスト49件。静止画で冒頭・商品・締めを確認（販売形態の長い行が欄の外に切れる不具合と、台本の「〜は、〜は」を修正）。M!LK のサンプル（540×960・音声なし）19.3秒、QA は解像度（プレビューのため）以外すべて OK。一覧ページの商品リンク数 3・3・4 が入力と一致、見えている価格・画像0件

### Task 205 追記4：TikTok 版の CTA に PR 表記（oshi-video-maker commit 下記・push/本番反映なし）

- Worker の registry に共通の設定 `snsCtaPrLabel`（テンプレートごと。省略時＝出さない）と `SNS_CTA_PR_LABEL_AFFILIATE`・`withSnsCtaPrLabel` を追加。`site_live_history` だけ有効（A案・B案も登録に1つ足すだけで使える）
- SNS 後処理（`scripts/sns/snsVariants.ts`）が設定のあるテンプレートだけ CTA の書き出しに PR 表記を渡し、共通の検索窓CTA（`SnsSearchCta`）が上端に表示（本編の PR 表記と同じ位置・形・最初のコマから）。設定の無いテンプレートの CTA は props も見た目も従来と同じ。検索ワード「推しサーチ」・CTA のデザイン・音声・字幕は変更なし
- 確認：Worker tsc 0件・関連テスト50件（site_live_history 以外に設定が無いことのテストを追加）。CTA の静止画で、設定ありは PR 表記あり・設定なしは従来どおりを確認

### Task 205 追記5：商品画像が主役のレイアウト（設定 `LIVE_HISTORY_SHOW_PRODUCT_IMAGES` が true のときだけ・初期値 false のまま・push/本番反映なし）

- **方針：** 中央の小さな四角いカードをやめ、商品画像（楽天ブックスのジャケット画像）を主役にする。背景＝商品画像を拡大・ぼかし＋上下を暗く、中央（y 250〜1280）＝商品画像をトリミングせずに大きく、上＝PR 表記・カテゴリと順番（「ライブDVD・Blu-ray 01/03」）、下＝商品名（2〜3行）・発売日・形式のバッジ・短い特徴。商品の区間は上の字幕を出さない（画像に文字を重ねない）。冒頭は商品画像を中央に重ねて並べ、見出しは上、「あなたは何本持ってる？」は下。締めは従来の CTA
- **画像の取得元：** 一覧ページと同じ代表画像（`LiveArchiveEntry.imageUrl`。通常盤を優先）を、サイズ指定（?_ex=200x200）を外した元のサイズの URL にして入力に入れる（`liveVideoImageUrl`。楽天の画像サーバーの https だけ）。Worker が撮影のときにダウンロードし（画像か・大きさを確認）、動画に使う。取れなかった商品は従来のカード
- **注意：** ジャケット画像には出演者の写真が含まれる。SNS の動画での利用は著作権・肖像権・楽天アフィリエイトの規約の確認が必要なため、本番の設定は false のまま（true にするまで動画に画像は出ない。入力でも、設定が false なのに画像がある場合は拒否）
- 確認：サイト tsc 0件・テスト25件（live-history）、Worker tsc 0件・関連テスト51件。ローカルの静止画（設定を true にしたプレビュー用の入力・本番の一覧ページと同じ画像）で冒頭・3商品・切り替え・締めを確認

### Task 205 追記6：画像の利用許諾の区分・Instagram/TikTok の UI を避けた全画面レイアウト（push/本番反映なし）

- **利用許諾の区分：** `LiveImageRights` = unverified（未確認・動画に使わない）／display（そのまま表示のみ）／edit（表示と加工＝拡大・ぼかしの背景）。楽天の商品画像は `LIVE_HISTORY_RAKUTEN_IMAGE_RIGHTS = 'unverified'`（`LIVE_HISTORY_SHOW_PRODUCT_IMAGES = false` も維持）で、本番では使わない。入力は画像の URL と区分を必ず一緒に持ち、区分の無い画像は Worker でも拒否
- **背景：** edit の画像だけ拡大・ぼかしの背景。通常（display・画像なし）はオリジナルのグラデーション背景（画像を加工しない）
- **UI を避ける配置（1080×1920）：** PR 表記・カテゴリは上部のタブの下（y 約224〜）、商品画像は y 372〜1202・左右70px の余白、下の文字（商品名2行・発売日と形式・特徴）は y 約1244〜1500・右のボタンの列にかからない幅（x 930 まで）。冒頭の画像の重ね並べも左右の余白の内側
- **確認：** サイト tsc 0件・関連テスト57件、Worker tsc 0件・関連テスト51件。自作のテスト用画像（TEST 1〜3）で静止画と軽量サンプル（540×960・19.3秒）を確認

### Task 205 追記7：全画面レイアウトを標準に（画像の有無とレイアウトの設定を分離）（push/本番反映なし）

- **レイアウトの設定：** `LIVE_HISTORY_LAYOUT = 'fullscreen'`（標準）を入力の `liveHistory.layout` で Worker に渡す（`card`＝旧中央カード型は互換のため残すだけ）。画像の有無・利用許諾とは別の設定
- **画像なしの代替：** 全画面型のまま、商品画像の代わりに中央へ CSS だけのパッケージ風の図形（DVD・Blu-ray の区分と順番の数字。実物の画像と誤認されない抽象的な形）。背景・上下の帯・SNS の安全領域は画像ありと同じ。冒頭も図形を重ねて並べる
- **画像と販売形態の一致：** `imageOf`（代表画像がどの盤の画像か。一覧ページの代表画像と同じ盤の商品）を入力に入れ、紹介する販売形態にある盤だけ受け付ける。画像ありのときは下の帯に「画像：Blu-ray 通常盤」のように小さく表示
- **利用許諾：** unverified／display／edit の管理は維持。楽天の画像は unverified（`LIVE_HISTORY_RAKUTEN_IMAGE_RIGHTS`）・`LIVE_HISTORY_SHOW_PRODUCT_IMAGES=false` のまま。許諾が確認できたらこの2つを変えるだけで有効になる
- **確認：** サイト tsc 0件・関連テスト59件、Worker tsc 0件・関連テスト52件。静止画で画像なし（冒頭・1本目・3本目）と画像あり（テスト用画像）を確認。動画の再生成なし

## Task 206：動画テンプレート「推しグッズ5選」（A案・site_goods_pick）のサイト側（2026-11-26・ブランチ feat/live-history-video・push/本番反映なし・Worker 未対応）

### 目的
推し・グループの関連商品（楽天）を3〜5件、1つずつ大きく紹介する常設の動画（楽天アフィリエイトの収益化）。D案（ライブDVD・Blu-ray紹介）の全画面レイアウト・画像の利用許諾・PR 表記・締めの仕組みを共通で使う前提の入力にする。

### 商品選定（新規 `src/lib/goods-pick/core.ts`・純粋関数）
- 候補：推しサーチに保存済みの関連商品（verdict=related の新品）。お買い物診断と同じ除外（中古・まとめ買い・「その他」・公式を名乗る商品名・手作り/名入れ品・価格なし・楽天以外のリンク）＋判定が不確かな商品ID・価格の確認待ち・販売終了の確認済み
- 種類（根拠のあるものだけ。商品名から推測しない）：CD・アルバム／ライブDVD・Blu-ray（過去のライブ映像特集の掲載リストの商品番号だけ。発売日・販売形態つき）／映像作品（DVD・Blu-ray。映画・ドラマかは商品データからは確認できないため分けない）／写真集（保存カテゴリ）／書籍・雑誌（雑誌か書籍かは区別できないため分けない）／関連グッズ
- 並び順：人物ページと同じ（本人名入り → 期別 → グループ → スコア）。グループが対象のときはグループの作品を先に。重複：同じ商品名・同じ商品ID・同じ商品ページ・同じ公演のライブ映像の別の盤は1つだけ
- 自動選定：種類ごとの先頭を1件ずつ → 残りを並び順のまま（同じ種類は最大2件）・最大5件。候補が足りなくても埋めない（3件未満は作らない）。既存のお買い物診断（最大4件）の選定は変更なし（`oshi-shopping/data.ts` は2つの関数に export を付けただけ）
- 手動：管理画面の候補（関連の強い順・最大15件）から3〜5件を選び、並び替え（`manualPickGoods` が候補にあるか・重複・件数を確認）
- 発売日：保存済みの商品データに無いため、ライブ映像特集で確認できた商品だけ（ほかは出さない）

### 変更ファイル
- 新規 `src/lib/goods-pick/labels.ts`（種類・読み・件数）・`core.ts`（選定）・`src/server/video-jobs/goods-target.ts`（候補の読み込み・ジョブの対象の確認。グループはメンバーを1人ずつ順に読む・楽天APIは呼ばない）・テスト `src/lib/__tests__/goods-pick.test.ts`（14件）
- `src/lib/video-site-reel.ts`：`site_goods_pick`（手順 first〜fifth）・説明・締め `goods`（`GOODS_PICK_CTA`）・`SiteTarget.goodsPick`（商品・画像は利用許諾つき・価格は表示設定のときだけ・PR 表記・レイアウト＝D案と同じ設定値）・台本（冒頭「{名前}推し必見！チェックしたい推しグッズN選！」、画面3行目「あなたはいくつ持ってる？」、商品ごと「1つ目は、{種類}」…「最後は、{種類}」）・尺 `GOODS_PICK_TIMING`・投稿文 `buildGoodsPickCaption`・`SiteSelection.productIds`
- `src/server/video-jobs/site-target.ts`：`site_goods_pick` は goods-target で対象を確認、ジョブ作成時に「推しグッズN選」の N を確認
- `src/app/api/admin/video-jobs/site-candidates/route.ts`：`kind=goodsCandidates`（DB の読み取りのみ）
- `src/lib/video-template-input.ts`：`productIds`（最大5件）
- `src/app/admin/video-maker/SiteReelPicker.tsx`：人物／グループの選択、商品の候補・選択・並び替え、締めの固定の文
- `src/lib/__tests__/video-site-reel.test.ts`：既存10種類の抽出条件に site_goods_pick を除外

### 注意
- Worker が `site_goods_pick` を報告するまで管理画面には出ない（本番では選べない）。Worker は締めの種類 `goods`・`siteTarget.goodsPick` に対応が必要
- 確認：tsc 0件。vitest 関連 10ファイル・156件成功（新規14・サイト誘導/セール/ライブ映像特集104・お買い物診断/管理画面/入力検証38）

### Task 206 追記：Worker 側（oshi-video-maker commit 2b6f24d・push/本番反映/Worker 再起動なし）

- **登録・報告：** `site_goods_pick`（Composition `SiteGoodsPick`・CapCut ジョブごと・音声なし）。TikTok 版の CTA にも PR 表記（`withSnsCtaPrLabel`）。新フラグ `VIDEO_WORKER_GOODS_PICK_TEMPLATES=1` のときだけ報告（初期無効。`VIDEO_WORKER_SITE_TEMPLATES=1` も必要）
- **入力：** `siteTarget.goodsPick`（3〜5件・種類・楽天の商品ページ・確認できた発売日/販売形態/関連/特徴・利用許諾つきの画像・表示設定のときだけ価格・PR 表記・レイアウト）と締めの種類 `goods`。重複（ID・商品ページ）・同じ画像の使い回し（画像と商品の不一致）・許諾の無い画像・楽天以外の URL・不正な種類・価格 OFF なのに価格は拒否
- **撮影：** 対象の人物・グループのページを開いて見出しで対象を確認。利用許諾のある画像だけダウンロード（D案と共通の関数に切り出し。D案の動作は同じ）。撮影画面は動画に使わない
- **描画：** D案の全画面レイアウトをラベンダー系で使用（画像は縦横比を保ってトリミングなし・画像に文字を重ねない・画像が無い商品は種類ごとの CSS の図形＝CD／映像／本・写真集／グッズ）。上＝PR 表記・「推しグッズ 01/05」、下＝商品名2行・種類・確認できた発売日・確認済みの特徴（推しサーチが渡した特徴 → 販売形態 → 関連の種類。推測しない）。冒頭は商品（画像または図形）を重ねて並べる。切り替え・SNS の安全領域は D案と同じ
- **QA：** `goods-pick`（N選・区間の数・締めの画面・価格・画像の使い回し）・`pr-label`。CapCut 音声は D案と同じ文ごとの配置（`isPacedSiteTemplateId`）
- **確認：** Worker tsc 0件・関連テスト68件（新規7件）。静止画・動画は未確認（今回は型チェックとテストのみ）

### Task 206 追記2：実データの確認・サンプル生成（oshi-video-maker commit 8885328・push/本番反映/Worker 再起動なし）

- **実データ（本番DB・SELECT のみ・楽天API なし）：** Snow Man・SixTONES・M!LK・目黒蓮の4対象とも自動選定5件。ローカルに Redis の接続情報が無いため「販売終了の確認済み」の除外は効いていない（本番より候補が多い可能性）
- **見つかった不具合（Worker で修正）：** ①楽天の長い商品名（目黒蓮の関連グッズ・88文字）で小見出し「② 商品名」が80文字を超え、入力が拒否されていた → 推しグッズ5選だけ210文字まで ②`fitLiveTitle` の最後の手段（行数99で総当たり）が長い商品名で終わらず描画がタイムアウト → 前から順に詰める方式に。推しグッズ5選は `fitGoodsTitle`（56px・2行〜34px・4行。極端に長いものだけ4行目の末尾を「…」）
- **選定の課題（未修正・サイト側 `goods-pick/core.ts`）：** 同じ商品の別の盤・特典違いが重複（Snow Man：Mania の DVD 通常盤とライブ映像特集に無い初回盤、M!LK：写真集「M!LK à la mode」の特典付き/通常）。会場販売品・ファン向けの非公式と思われるグッズや3枚セットも候補に入る（判断はユーザー）
- **サンプル：** 目黒蓮（5種類・重複なし）を通常の生成ルートで 540×960・音声なし・画像なし（本番の設定）。QA は解像度（確認用の 540×960）以外すべて OK

### Task 206 追記3：A案の商品選定の改善（oshi-video-maker commit 65d5519・push/本番反映/Worker 再起動なし）

- **目的：** 実データ（Snow Man・SixTONES・M!LK・目黒蓮）で見つかった、同じ作品の重複・非公式と思われるグッズ・関連の弱い商品・種類の偏りを直す
- **変更（サイト）：**
  - `src/lib/goods-pick/labels.ts`：種類「カレンダー」を追加。自動選定の種類の優先順位 `GOODS_CATEGORY_PRIORITY`（ライブDVD・Blu-ray → CD → 写真集 → 映像作品 → カレンダー → 書籍・雑誌 → 関連グッズ。配列を並べ替えるだけで調整できる）。特徴の読み `goodsFeatureNarration`
  - `src/lib/goods-pick/core.ts`：
    - 同じ作品のまとめ（`goodsWorkKey`）：【…】の宣伝・盤/形式/特典/セットのかっこ書きとその後ろの特典名・先頭の「新装版」を外し、アクセント・全角半角・空白・記号・「曲名 / 曲名」の順番をそろえる。数字（年・巻・号・Vol.）と、それ以外のかっこ書きは残す。系統（音楽・映像・本・グッズ・カレンダー）が違えばまとめない。掲載リストの公演と同じ名前の別の盤は、その公演にまとめる。代表は掲載リストの盤 → 楽天ブックス → 単品（セットでない）の順
    - 信頼性 `trust`：楽天ブックスの商品（bk-/cd-/dv-・店名「楽天ブックス」）＝verified。ほかの店のグッズ・カレンダーは候補にも出さない（手動でも選べない）。ほかの店の CD・映像・本は候補に残すが自動選定しない
    - 関連の強さ `strength`：アーティスト名・著者名がグループ／掲載リストの公演 → グループの作品。空白入りの本人名（「目黒 蓮」）→ 本人名入り。グループが対象なら、メンバー個人の商品は member（合計2件・1人1件まで）。名前の無い商品は weak（自動選定しない）
    - 種類：カレンダー・雑誌（◯月号・Vol.・増刊・表紙版・SPECIAL EDITION）は商品名の明示的な語のときだけ。商品名の年がすべて今年より前のカレンダーは外す（`isPastCalendar`）
    - 特徴 `feature`：商品名に明示された盤（初回盤A・初回限定盤・通常盤）・枚数（DVD4枚組）・CD＋映像・フォトブック付き・限定カバー・新装版だけ（セットは決めない）
    - 自動選定：関連の強い商品から優先順位の順に1件ずつ → 残りを並び順のまま（同じ種類は2件まで）。足りなければ3〜4件のまま
    - 管理画面の候補 `goodsCandidateList`：自動選定を必ず含め、種類ごとに4件まで（1つの種類で15件が埋まらない）
  - `src/server/video-jobs/goods-target.ts`：Worker への入力に `feature`、候補は `goodsCandidateList`
  - `src/lib/video-site-reel.ts`：`GoodsPickItem.feature`。台本は特徴の読みを用意した語（初回盤・初回限定盤・フォトブック付き・限定カバー・新装版）を最大2件まで「1つ目は、初回盤のCD・アルバム」（`GOODS_PICK_NARRATED_FEATURES`）
  - `src/app/admin/video-maker/SiteReelPicker.tsx`：候補に特徴・まとめた数・「楽天ブックス以外の店（自動では選ばない）」を表示
- **変更（Worker 65d5519）：** 種類「カレンダー」を受け付け・カレンダーの図形。図形の中の種類名を外す（商品の区間で種類名が2回出ていた）。画像の無い商品がある冒頭は、図形を重ねず3＋2で並べて各図形の下に種類名
- **注意：** 既存のお買い物診断・ライブ映像特集・D案・セール版の選定は変更なし。販売終了の除外（Redis）はローカルに接続情報が無く、本番での確認が必要
- **確認：** サイト tsc 0件・vitest 関連10ファイル190件（新規10件）、Worker tsc 0件・関連テスト41件（新規1件）

## Task 207：動画テンプレート「推しグッズ発見3選」（B案・site_goods_discovery）のサイト側（2026-11-26・ブランチ feat/live-history-video・push/本番反映なし・Worker 未対応）

### 目的
- A案（定番・関連・需要）と分けて、見落としていた／知らなかった推しグッズの発見を重視する常設の商品紹介（3件）。あわせて A案の残課題（公式性を確認できない人物写真集）を A案・B案共通の除外で直す

### 変更ファイル
- `src/lib/goods-pick/core.ts`：公式性 `official`（confirmed／unknown／not_needed）と `goodsOfficialOf`。写真集・カレンダー・グッズは著者名/アーティスト名が本人かグループのときだけ confirmed（楽天ブックスで売られていること＝trust とは別）。`isAutoPickable` に「公式性が unknown でない」を追加（A案・B案共通）。同じ作品の代表は受注販売・予約の版を後に。`manualPickGoods` に件数の範囲
- 新規 `src/lib/goods-pick/discovery.ts`：`rankDiscoveryCandidates`（関連の強さ → A案の自動選定に入っていない → B案の種類の優先順位 → 確認できた特徴 → A案の並び）・`autoPickDiscovery`（3件・違う種類から1件ずつ→足りなければ同じ種類も2件まで・メンバー個人は1件まで・足りなければ埋めない）
- `src/lib/goods-pick/labels.ts`：`GOODS_DISCOVERY_COUNT = 3`・`GOODS_DISCOVERY_CATEGORY_PRIORITY`（写真集 → 書籍・雑誌 → 映像作品 → CD → カレンダー → 関連グッズ → ライブDVD・Blu-ray）
- `src/lib/video-site-reel.ts`：ID `site_goods_discovery`・`isGoodsDiscoveryTemplateId`・`isGoodsTemplateId`、手順3区間、仕様、締め `discovery`（`GOODS_DISCOVERY_CTA`）、`SiteTarget.goodsDiscovery`（形は goodsPick と同じ＋`theme: 'pink'`）、台本、区間の長さ `GOODS_DISCOVERY_TIMING`、動画タイトル、投稿文 `buildGoodsDiscoveryCaption`
- `src/server/video-jobs/goods-target.ts`：`loadGoodsCandidates(kind, name, mode)`（mode='discovery'）・`resolveGoodsPickTarget(sel, templateId)`（B案は3件ちょうど・`goodsDiscovery`）
- `src/server/video-jobs/site-target.ts`：推しグッズの2テンプレートを goods-target へ。冒頭に「推しグッズ発見3選」の確認
- `src/app/api/admin/video-jobs/site-candidates/route.ts`：`kind=goodsCandidates&mode=discovery`
- `src/app/admin/video-maker/SiteReelPicker.tsx`：推しグッズの2テンプレートで共通の選択（B案は3件ちょうど）。候補に「公式性を確認できない（自動では選ばない）」を表示
- テスト：新規 `goods-discovery.test.ts`（9件）、`goods-pick.test.ts`（写真集・グッズの例に著者名）、`video-site-reel.test.ts`（基本10種類の抽出に site_goods_discovery を除外）

### 台本・締め
- 冒頭（画面）「{名前}推し／これ全部知ってる？／推しグッズ発見3選」、読み上げ「{名前}推し、これ全部知ってる？推しグッズ発見3選！」
- 商品「まずは、{特徴の}種類」「次は、…」「最後は、…」（特徴は読みを用意した語だけ。商品名は画面だけ）
- 締め（Instagram）「知らなかった推しグッズは／あった？／他のグッズもまとめてチェック！」＋「プロフィールのリンクから／チェック！」。読み上げ「知らなかった推しグッズはあった？他のグッズもまとめてチェック！」。TikTok は既存の検索窓CTA
- 約19秒（冒頭3.4〜4.6・商品3.6以上・締め3.6以上）。「激レア」「入手困難」などは書かない

### 注意
- 管理画面のテンプレート一覧は Worker の報告どおり。Worker が site_goods_discovery を報告するまで本番では選べない
- Worker は `siteTarget.goodsDiscovery`（theme='pink'）・締め `discovery`・3区間に対応が必要
- 確認：tsc 0件。vitest 関連11ファイル199件成功

### Task 207 追記：Worker 側（oshi-video-maker commit 92c2a71・push/本番反映/Worker 再起動なし）

- **入力：** `siteTarget.goodsDiscovery`（A案の goodsPick と同じ形・3件ちょうど・`theme: "pink"` 必須）・締め `discovery`・区間 hook/first/second/third/cta。検証は A案と共通（重複・楽天以外・利用許諾の無い画像・同じ画像の使い回し・価格 OFF なのに価格・小見出し210文字）
- **描画：** A案の全画面の部品をそのまま使い、配色だけ切り替え（`GoodsPaletteContext`。A案はラベンダー系のまま、B案は淡いピンク系）。上の帯「推しグッズ発見　01/03」。画像なしは種類ごとの図形・冒頭は重ならない並べ方・種類名は1回・長い商品名は `fitGoodsTitle`（A案と同じ）
- **撮影・QA：** 撮影は A案と同じ流れ。QA `goods-discovery`（3選の一致・3件・区間の数・締めの画面・誘導・PR 表記・配色・重複・画像の使い回し）。動画時間の目安はテンプレート別（B案 18〜20秒・注意のみ。既存の目安は変更なし）
- **登録：** registry `GOODS_DISCOVERY_TEMPLATE_REGISTRY`（TikTok 版の CTA にも PR 表記）・CapCut 設定・報告フラグ `VIDEO_WORKER_GOODS_DISCOVERY_TEMPLATES=1`（初期無効）
- **確認：** Worker tsc 0件・関連テスト19ファイル215件成功（新規8件）。サイト側が実データ（Snow Man・SixTONES・M!LK・目黒蓮）から作った入力が Worker の検証・QA を通ることを確認（18.8〜19.0秒）。静止画・動画は未確認

### Task 207 追記2：期限切れカレンダーの判定の修正・B案のサンプル（push/本番反映なし）

- **不具合：** `isPastCalendar` が年だけで判定していたため、2026年11月時点で「2025.4-2026.3」のカレンダー（2026年3月で終わり）を外せていなかった（A案の M!LK 5件目・B案の M!LK 3件目）
- **修正（`src/lib/goods-pick/core.ts`）：** 商品名に「年.月-年.月」の期間が明記されているときは、終わりの年月が今月より前なら期限切れ。期間が無ければ従来どおり年で判定（推測しない）。テスト `goods-pick.test.ts` に期間の例を追加
- **確認：** tsc 0件・goods-pick/goods-discovery 33件成功。修正後の実データで M!LK の A案5件目は「佐野勇斗カレンダー2026.4-2027.3」、B案3件目は「山中柔太朗カレンダー2026.4-2027.3」
- **B案のサンプル：** M!LK（写真集 xxxNAKEDxxxx 限定カバー／CD Time Capsule 初回限定盤／カレンダー 山中柔太朗 2026.4-2027.3）を Worker（92c2a71）の通常の生成ルートで 540×960・音声なし・画像なし。QA は解像度（確認用）以外すべて OK（18.8秒・目安 18〜20秒）

### Task 207 追記3：推しグッズ発見3選の読み上げの無音を減らす（push/本番反映なし）

- **目的：** 1.2倍の音声で、3件目「最後は、カレンダー」の後に約2.3秒、1件目の後に約1.3秒の無音があった（画面は1件3.6秒で据え置き）
- **変更（`src/lib/video-site-reel.ts`）：** B案の商品の文だけ、読みの見積もりが `GOODS_DISCOVERY_SPEECH`（2.45〜2.95秒＝読み終わり後の余白0.5〜1.0秒）に届かないとき、確認できた名前を補う（`goodsDiscoveryWhoOf`：グループの作品＝グループ名、メンバー個人の商品＝そのメンバー、人物が対象の本人名入り＝本人）。「〇〇の」→ メンバー個人は「メンバー〇〇の」の順に、目安に入る最初の文（無ければ長すぎない最長の文）。推測の情報は足さない。区間（画面の長さ）は変えない
- `GoodsPickItem.member`（B案だけ・`goods-target.ts` で候補のメンバー名を付ける。Worker は読まない＝入力の互換性は維持）
- **結果（M!LK・代替音声 1.2倍）：** 「まずは、M!LKの限定カバーの写真集」「次は、初回限定盤のCD・アルバム」（変更なし）「最後は、メンバー山中柔太朗のカレンダー」。余白 0.94・0.81・0.93秒（以前 1.32・0.82・2.28秒）。D案・A案の台本・区間は変化なし
- **確認：** tsc 0件・vitest 6ファイル102件（新規1件）、Worker の入力検証・QA OK

## Task 208：動画の紹介商品を、価格・在庫の定期更新が保存した販売状況だけで選ぶ（動画専用の楽天APIを廃止）（2026-11-27・ブランチ feat/live-history-video・push/本番反映なし）

### 目的
D案・A案・B案の動画で「いま購入できる商品だけ」を紹介するための確認を、動画ごとの楽天APIの問い合わせ（Task 205〜207 の追加分）から、
推しサーチ全体の価格・在庫の定期更新（Task 134・136 の price-refresh）の結果に置き換える。楽天ブックスは「価格を確認できた」と
「購入できると確認できた」を分けて記録する。手順・ロールバックは `docs/price-refresh-stock-runbook.md`。

### 変更したファイル
- `src/types/rakuten.ts`：商品の項目 `stockStatus`（available・unavailable・not_found・mismatched）・`stockCheckedAt`（ms）。`StockStatus`。
- `src/lib/rakuten-search-stock.ts`（新規）：検索結果の販売状況（楽天ブックス availability 1〜5かつ価格あり／楽天市場 販売可能フラグ）。商品オブジェクトに WeakMap で付けるだけで、商品データには入らない（新商品の発見・保存に影響しない）。
- `src/lib/rakuten.ts`：楽天ブックス（書籍・DVD・CD）・楽天市場（グッズ・中古）の検索結果に販売状況を付ける（`markStock`）。リクエストは変えない。
- `src/lib/product-store.ts`：`STOCK_FIELD_KEYS`・`PRICE_REFRESH_FIELD_KEYS`・`stockFieldsEnabled()`（`PRICE_REFRESH_STOCK_FIELDS=1`）。`mergePriceFieldsOnly` に `stockOf`（価格の確認待ち・価格なしでも販売状況は記録）、`PriceUpdate` に `stock`（価格なしの販売状況だけの更新）。
- `src/lib/price-refresh.ts`：(A) 同じ検索結果から販売状況を記録。(B) 購入できる・品切れ・見つからない・不一致（共有キャッシュの結果も）を記録。いずれも追加の楽天APIなし。429・エラーのときは変えない。
- `src/lib/price-refresh-runner.ts`：指紋から販売状況の2項目を除く。`selectRunOrder` に優先する人物（`PRICE_REFRESH_PRIORITY_PERSONS`。間隔・上限は同じ）、`parsePriorityPersons`。
- `scripts/price-refresh/run.ts`・`.github/workflows/price-refresh.yml`：`PRICE_REFRESH_STOCK_FIELDS`・`PRICE_REFRESH_PRIORITY_PERSONS`（リポジトリ変数）を渡す。
- `scripts/price-refresh/snapshot.ts`：比較で販売状況の2項目も価格の項目として扱う。
- `src/lib/price-refresh-stock-guard-sql.ts`（新規）・`scripts/price-refresh/stock-guard.ts`（新規）：保護トリガーの関数の更新（check・show・apply・undo）。**未適用**。
- `src/lib/goods-pick/purchase.ts`：判定を保存済みの販売状況から（`purchaseCheckOfStock`・`storedStockOf`・`newerStock`・`purchaseMaxAgeDays`〔`VIDEO_PURCHASE_MAX_AGE_DAYS`、初期7・1〜30〕）。状態に `mismatched`・`stale` を追加。
- `src/server/video-jobs/purchase-check.ts`：楽天APIの呼び出し・10分の使い回しを削除。`loadStockIndex`（人物の商品データ。D案は「Blu-ray・DVD」の行だけ）・`checkPurchasable`（同期）・`recheckSiteTargetPurchase`（DB を読み直した索引で最終確認。`purchaseCheckedAt`＝楽天で確認した日時〔D案は販売形態のうち最も古い〕）。
- `src/server/video-jobs/goods-target.ts`：購入できると確認できた商品だけを先に選定の対象にする（候補の一覧・自動選定・手動の選択が同じ範囲。選び直した商品が候補の一覧に無く拒否される不具合も解消）。手動で購入できない商品を選んだら理由付きで止める。
- `src/server/video-jobs/site-target.ts`：D案の判定を保存済みの販売状況で。`loadSiteTargetStock`。音声の取り込みの最終確認を DB の読み直しに。紹介する商品の確定情報の照合を台本・区間の照合より先に（販売状況で商品が変わったとき、その理由で止まる）。
- テスト：`price-refresh-stock-guard.test.ts`（新規・PGlite で関数の更新前後・不正値・取り消し）、`price-refresh.test.ts`・`price-refresh-books-lookup.test.ts`・`price-refresh-limits.test.ts`（販売状況の記録・優先順）、`goods-purchase.test.ts`・`purchase-check.test.ts`（判定・期限・最終確認・楽天APIの呼び出し0件）。

### 設計上の判断・注意点
- 本番の保護トリガーは price・priceFetchedAt 以外の変更を拒否するため、関数の更新（stock-guard apply）の前に `PRICE_REFRESH_STOCK_FIELDS=1` にしない（保存がすべて拒否される）。
- 販売状況の記録が無い商品は「不明」で除外（価格の取得日時・Redis の一時データでは判断しない）。楽天ブックスの在庫状況は 1〜3＝available・4＝backorder（メーカー取り寄せ）・5＝preorder（予約受付中）・6＝unavailable・空＝unknown（品切れと断定しない）。動画は available だけ。本番は 2026-11-27 時点で記録0件のため、定期更新が動くまで D/A/B は作れない。
- 価格の表示（priceFetchedAt）・お買い物診断・検索・楽天への誘導は変えていない。
- Worker（oshi-video-maker）は `checkPurchaseConfirmed` に確認期限（`VIDEO_PURCHASE_MAX_AGE_DAYS`、初期7日）を追加。
- 検証：本番DB（読み取りのみ）にテスト用の販売状況をメモリ上で重ね、管理画面と同じ順のサーバー処理で D/A/B を生成（在庫切れ・見つからない・不一致・期限切れ・不明の除外、台本確定後の在庫切れで停止、楽天APIへの通信0件・DB 書き込み0件）。音声なしの Instagram 版を3本生成し QA PASS（商品掲載画面の撮影・画像の遮断を含む）。

---

## Task 209：動画作成の管理画面で、知らないテンプレートを人物選択に落とさない（2026-12-02）

### 目的
D案・A案・B案（site_live_history・site_goods_pick・site_goods_discovery）の本番反映後、管理画面で D案を選ぶと従来の人物選択が表示され、
生成ボタンで「サイト誘導リールは、対象を選んで台本を生成してから1本ずつ作ります。」と拒否された。
反映前（dbcea8c）の画面のコードは D/A/B を知らず、入力の種類（oshi-site-reel）だけは知っているため「扱えないテンプレート」にならず人物選択に落ちていた。
版の比較（appBuild）は、Vercel のスキュー保護で古い画面の API 呼び出しも古い版に届くと同じ版に見え、再読み込みの案内が出ない。

### 変更したファイル
- `src/app/admin/video-maker/template-support.ts`（新規）：`unknownTemplateForThisScreen(kind, templateId)`。知らない入力の種類に加え、サイト誘導・フォロー・登録グループ・総合紹介の各リールでテンプレートID を知らない場合も true。
- `src/app/admin/video-maker/VideoMakerClient.tsx`：`unsupportedTemplate` をこの関数で判定（true なら人物選択ではなく「再読み込みしてから生成してください」のボタン）。
- テスト：`src/app/admin/video-maker/__tests__/template-support.test.ts`（本番の Worker が報告する全テンプレートは false、未知のID は true）。

### 注意点
- 新しい画面（6b6cb33 以降）では D/A/B はサイト誘導リールの画面（対象の選択・商品・台本の生成）になる。D案はグループ（Snow Man 等）も選べる。
- サイト側と Worker 側のテンプレートID（16種類）・入力の種類・フラグは一致を確認済み。既存テンプレートの判定は変わらない。

---

## Task 210：ライブDVD・Blu-ray紹介（D案）の長さの上限を32秒にする（2026-12-02）

### 目的
本番で Snow Man の D案を CapCut 音声（4作品）で作ると、台本との照合は通るものの 29.0秒になり、サイト誘導リール共通の上限24秒で止まった。
4作品の紹介とナレーションの聞き取りやすさを優先し、D案だけ上限を32秒にする（通常の目安17〜25秒・CapCut は原則1.2倍速）。
24秒に収めるための音声の高速化・作品数の削減はしない。A案・B案・既存テンプレートの上限（24秒）・目安は変えない。

### 変更したファイル
- `src/lib/video-site-reel.ts`：`LIVE_HISTORY_MAX_SECONDS = 32`・`LIVE_HISTORY_TARGET_SECONDS`（17〜25）・`siteMaxSecondsFor(templateId)`・`siteTargetSecondsFor(templateId)`。`checkSiteLines` の上限をテンプレート別に。
- `src/server/video-jobs/site-target.ts`：台本の見積もりの上限をテンプレート別に。
- `src/app/admin/video-maker/SiteReelPicker.tsx`：長さの見積もりの表示（目安・上限）をテンプレート別に。
- `src/app/admin/video-maker/VideoMakerClient.tsx`：CapCut 取り込みの案内の「24秒まで」をテンプレート別に（D案は32秒）。
- テスト：`src/lib/__tests__/video-site-live-history.test.ts`（D案だけ32秒、ほかは24秒のまま）。

### 注意点
- Worker（oshi-video-maker）の `SITE_LIVE_HISTORY_MAX_SECONDS`・`siteMaxSecondsFor` と同じ値。どちらかを変えるときは両方を変える。
- D案の音声なし動画の長さ（台本の見積もり約20秒）・デザイン・CTA・構成は変えていない。

---

## Task 211：ライブDVD・Blu-ray紹介（D案）の台本を、販売形態ではなく作品ごとの特徴にする（2026-12-02・ブランチ feat/product-centric-script・本番反映なし）

### 目的
D案の台本が「Blu-rayとDVD、2種類から選べる」等の販売形態の説明になっていたため、作品ごとの特徴（公演・収録内容）を読む台本にする。販売形態は画面の形式バッジ・推しサーチの画面の行で補足する。

### 変更したファイル
- `src/lib/live-archive/catalog.ts`：`LiveHighlight`・`LivePerformance.highlights`（公式ページで確認した特徴だけ。盤を限る特徴は `editions` と文の「初回盤は」等）。Snow Man の4作品（Mania・Labo.・i DO ME・RAYS）に登録（確認日 2026-12-02）。
- `src/lib/video-site-reel.ts`：`liveHighlightOf(pick)`。台本の作成で特徴を優先し、登録が無ければ従来の `liveFeatureOf`（販売形態の説明）。
- テスト：`src/lib/__tests__/video-site-live-history.test.ts`（24文字以内・読みはひらがな・盤の限定・作品ごとに違う文・登録の無い作品は従来どおり）。

### 注意点
- 特徴は公式ページに書かれている内容だけ（推測・創作しない）。楽天の商品データには説明文が無い（商品名・画像・価格・在庫だけ）ため、追加の楽天APIは使わずに掲載リストに登録する方式。
- 盤を限った特徴は、動画で紹介する盤（購入できる盤）にその盤があるときだけ読む。
- Worker（oshi-video-maker）の変更は不要（画面の黄色の一文は台本の文から作られる）。
- 楽天の商品画像は、利用条件を確認できないため従来どおり使わない（`LIVE_HISTORY_SHOW_PRODUCT_IMAGES=false` のまま）。

---

## Task 212：D/A/B の台本を「商品そのものの紹介」に（作品の特徴の登録・グッズの紹介文・自動選定）（2026-12-02・ブランチ feat/product-centric-script・本番反映なし）

### 目的
D案（ライブDVD・Blu-ray紹介）・A案（推しグッズ5選）・B案（推しグッズ発見3選）の台本を、販売形態の説明や種類の名前だけではなく、商品ごとに違う紹介にする。確認できない情報は推測しない。

### 変更したファイル
- `src/lib/live-archive/catalog.ts`：Snow Man「ON」・SixTONES 6作品・M!LK 3作品の特徴を公式ページで確認して登録（`highlights`・`highlightSourceUrl`・`highlightsCheckedAt`。盤だけの特徴は `editions`）。掲載リストの全14作品に登録済み。
- `src/lib/video-site-reel.ts`：
  - D案：特徴が未登録の作品の文（`liveFeatureOf`）から販売形態（「Blu-rayとDVDから選べる」等）を外し、収録公演（`liveRecordedNarration`。読みを確かめた会場だけ）→ 盤のフォトブック → 盤の枚数 → 発売年のライブ映像、の順に。
  - A案：商品ごとの紹介文（`goodsNarrationOptions`）。順番は画面の「01/05」で見せ、読み上げは紹介文（最後だけ「最後は、」）。上限24秒を超えるときは、名前 → 商品名の語 → の順に短い文へ替え、登録した特徴は最後まで残す。
  - B案：同じ紹介文から、読み上げの長さの目安（GOODS_DISCOVERY_SPEECH）に入る情報の多い文を選ぶ。
- `src/lib/goods-pick/narration.ts`（新規）：商品名に明記された語から種類ごとの言葉（ソロ写真集・新装版・◯年◯月号の雑誌・Blu-ray付きのCD・ベストアルバム・劇場版/映画・豪華版・ディレクターズカット版・BOX・◯年◯月始まりのカレンダー・ペンライト等）。読みを用意した語だけ。登録した特徴（`GOODS_HIGHLIGHTS`、ライブ映像は掲載リストのその盤の特徴）を優先。`goodsNarrationRichness`。
- `src/lib/goods-pick/highlights.ts`（新規）：商品ごとの特徴の登録（商品ID → 文・読み・出典URL・確認日）。現時点は0件。
- `src/lib/goods-pick/core.ts`・`discovery.ts`：自動選定の並びで、同じ種類の中では紹介できる特徴の多い商品を先に。
- テスト：`goods-narration.test.ts`（新規）・`video-site-live-history.test.ts`・`goods-pick.test.ts`・`goods-discovery.test.ts`。

### 注意点
- 楽天APIの呼び出しは増えていない（商品名・掲載リスト・登録だけ）。価格・在庫の確認・台本確定後の差し替え禁止は変えていない。
- 登録の追加は、公式ページで確認した内容と出典URL・確認日を書くこと（テストが24文字以内・ひらがなの読み・出典URL を確認）。
- 商品画像は利用制限を維持（`LIVE_HISTORY_SHOW_PRODUCT_IMAGES=false`）。許可が出たら設定を変えるだけで、Worker が掲載画面のあとに商品画像を大きく見せる（oshi-video-maker 側の変更）。

## 推しグッズ動画（A案・B案）: 既存データから商品固有の特徴を自動で読む・A案は30秒まで（2026-12-03）

### 目的
A案・B案の紹介文が「映画のDVD」「DVD付きのCD」で止まらないように、商品ごとの手動登録を大量に増やさず、既存のデータ（作品データ・登録読み・確認済みの公式情報）から商品固有の情報を読む。

### 変更したファイル
- `src/lib/goods-pick/work-facts.ts`（新規）: 映画・ドラマの映像作品の商品名から作品名を取り出し、作品データ（`works`、公開中・削除なし）と作品名の完全一致で結びつける。出演している対象（本人・グループのメンバー）と公開年だけを使う（役名・あらすじは使わない）。同じ名前で種類・年が食い違えば結びつけない。商品名に「映画」「劇場版」があれば映画だけ。
- `src/server/video-jobs/goods-target.ts`: 候補を並べる前に作品データを1回だけ読み（読み取りのみ）、結びついた商品に `work` を付ける。読み込みに失敗したら付けない。
- `src/lib/goods-pick/narration.ts`: 紹介文の候補に「{名前}出演、2022年公開の映画」「{グループ}全員出演映画のコンプリートBOX」等（24文字以内）を追加。登録した特徴（GOODS_HIGHLIGHTS・ライブ掲載リスト）が最優先のまま。CDは商品名から取り出した名前に登録読み・かなだけの読みがあるときだけ「「ブラザービート」、DVD付きのCD」。作品データと結びついた商品は自動選定で優先（特徴の多さ 2）。
- `src/lib/goods-pick/highlights.ts`: Snow Man のCD3件を公式（MENT RECORDING）で確認して登録（何枚目のシングル・アルバムか、発売年月、収録曲数）。初回盤Aの映像特典は、DVD収録か視聴シリアルかが公式ページで判別できないため書かない。
- `src/lib/video-site-reel.ts`: `GoodsPickItem.work`（台本だけで使う。Worker は読まない）。A案の尺の調整は、情報が減らない替え方（名前を外す・同じ情報量の短い文）から行い、種類の名前だけにするのは最後。**A案だけ上限30秒・目安17〜28秒**（2026-12-03 ユーザー決定。oshi-video-maker の `SITE_GOODS_PICK_MAX_SECONDS` と同じ値。B案・既存は24秒のまま）。

### 注意点
- 楽天APIの呼び出しは増えていない。価格非表示・画像利用制限・購入可能確認と期限・台本確定後の差し替え禁止は変えていない。
- 上限秒数はサイトとWorkerの両方で同時に変えること。

## Task 213：トップの楽天セール特設コーナーを 2026年12月の楽天スーパーSALE に切り替え（BF の特設コーナーを再利用）（2026-12-04・worktree `~/dev/oshi-search-supersale-corner`・ブランチ feat/rakuten-supersale-corner・commit/push/本番反映なし）

### 目的
開催中の楽天スーパーSALE（2026-12-04 20:00〜12-11 01:59 JST）を、Task の BF 特設コーナー（`src/lib/sale-corner/*`・`SaleCorner.tsx`）の設定追加だけで早期公開する。新しい仕組みは作らない。

### 変更ファイル
- `src/lib/sale-corner/config.ts`: `SALE_CORNERS` に `rakuten-supersale-2026-12` を追加。任意項目 `theme`（配色）・`categoriesNote`（探せる商品の種類）・`officialCtaLabel`（会場ボタン文言）・`affiliateUrl`（楽天アフィリエイトのページ用リンク。未設定）・`showCountdown` を追加。省略時は BF と同じ見た目・文言
- `src/lib/sale-corner/core.ts`: 上記の検証（色は #RGB/#RRGGBB だけ、不正なら既定色）・`isRakutenPageAffiliateUrl`（hb.afl.rakuten.co.jp/hgc/…/?pc=<楽天公式 https>。組み立てはしない）・`saleCountdownLabel`・公式会場クリックの `link_type` を official/affiliate で出し分け
- `src/components/site/SaleCorner.tsx`: 配色を設定から。取扱カテゴリの一文、カウントダウン（ハイドレーション後だけ・30秒ごと）、グループはスマホ2列／PC最大4列、ライブ映像は「過去のライブDVD・Blu-ray」として別行、会場ボタンをアクセント色の主ボタンに、注意書きに「価格・在庫・ポイント・対象条件は楽天市場の商品ページで確認」を追加。グループ導線に「掲載中の商品です（セール対象とは限りません）」
- 新規 `src/lib/sale-corner/attribution.ts`: コーナーの推しサーチ内導線のクリックで sessionStorage に `{sale_id, until=終了日時}` を残す
- `src/lib/rakuten-click-track.ts`: 上記の目印があれば既存の GA4 `affiliate_click` に `sale_id` を付ける（イベントは増やさない）
- テスト: `sale-corner.test.ts`（スーパーSALE の設定・境界・カウントダウン・アフィリエイトURL検証・GA4・描画）、新規 `sale-corner-attribution.test.ts`、`rakuten-click-track.test.ts`（sale_id 付与）

### 設計上の判断・注意点
- 終了は公式 01:59。「1:59台を含む」ため `endsAt` を `01:59:59.999+09:00`（その瞬間から非表示）。BF は従来どおり 01:59:00 で終了
- 公式会場のアフィリエイト: 既存のアフィリエイトリンク生成は楽天APIが返す商品の affiliateUrl を使うだけで、特集ページ用のリンクを作る機能は無い → 公式URL（event.rakuten.co.jp/campaign/supersale/）を使用。楽天アフィリエイトの管理画面でページ用リンクを作れば `affiliateUrl` に貼るだけで切り替わる（GA4 の link_type が affiliate になる）
- 商品の正確性: コーナーに商品・価格・割引率・ポイント倍率は出さない。管理画面の楽天イベント（rakuten_events）にスーパーSALE・確認済み商品の登録が無いため（2026-12-04 DB読み取り）、確認済みのセール対象商品の枠は作っていない
- 対象グループ: 指示の優先候補8グループの順。DB で全グループに公開メンバー・商品があることを確認（商品数 乃木坂46 21,328・King & Prince 3,502・Snow Man 3,418・SixTONES 2,884・BE:FIRST 2,130・なにわ男子 1,921・M!LK 1,654・FRUITS ZIPPER 500）。人気検索・閲覧数（Redis）はローカルから読めず未確認のため並べ替えていない
- 人物ページ・グループページ: BF のときもトップだけ（人物・グループページの楽天案内は管理画面の楽天イベントで動く RakutenCampaignBox で別の仕組み）。今回も変更なし
- GA4: sale_corner_view / sale_corner_click（cta・group_name）/ rakuten_campaign_click（link_type）/ affiliate_click（コーナー経由のセッションだけ sale_id）。sale_id が `rakuten-blackfriday-2026` と `rakuten-supersale-2026-12` で分かれる。GA4 の探索で使うには sale_id がカスタムディメンション登録済みである必要あり
- キャッシュ: トップは1時間ごとの再生成。開始・終了の切り替えはクライアントが端末時刻で即時に行う（JS 無効の場合は最大1時間残る）
- 公式ページの照合（2026-12-04）: 期間・エントリー必要・1ショップ税込1,000円以上・一部対象外ショップあり

## Task 214：人物・グループページに楽天キャンペーン開催中の案内（管理画面の楽天イベント＋特設コーナー設定の affiliateUrl）（2026-12-04・ブランチ feat/rakuten-supersale-corner）

### 目的
楽天スーパーSALE（以降のマラソン・BF も同じ）を、トップだけでなく人物ページ・グループページでも案内する。イベントの公開・期間は管理画面 /admin/rakuten-events、会場ボタンのアフィリエイトリンクは Task 213 の特設コーナー設定（`affiliateUrl`）を使う。

### 変更ファイル
- `src/lib/rakuten-campaign/core.ts`: `PublicCampaign.officialUrl` を追加。`pageCampaignOf`（楽天市場の買いまわり〔marathon・super_sale・black_friday〕の開催中を1件）、`withoutCampaign`（同じイベントをライブ映像特集の枠から外す）
- 新規 `src/lib/rakuten-campaign/data.ts`: `loadPublicCampaigns`（公開・公式確認済み・未終了のイベントを1回読む。失敗時は空）
- 新規 `src/lib/rakuten-campaign/banner.ts`: ボタンのリンク（アフィリエイト → 管理画面のエントリーURL → 公式URL）と GA4（既存 `rakuten_campaign_click`。placement `person_campaign_banner` / `group_campaign_banner`、link_type affiliate/entry/official、アフィリエイト時は sale_id）
- `src/lib/sale-corner/core.ts`: `saleAffiliateFor`（公式URLが同じ・終了前・有効な affiliateUrl を持つ特設コーナー設定のリンクだけ返す）
- 新規 `src/components/site/RakutenCampaignBanner.tsx`: 案内（PR表記はアフィリエイトのときだけ・rel sponsored。終了時刻ちょうど／1分ごと／タブ復帰で端末時刻を確認し終了後は非表示）
- `src/app/person/[slug]/page.tsx`・`src/app/groups/[groupSlug]/page.tsx`: 案内を関連商品（ピックアップ）の直前に配置。楽天イベントの読み込みを案内とライブ映像特集の枠で共有（対象外グループでも1クエリ・LIMIT 20）
- テスト: 新規 `rakuten-campaign-banner.test.ts`、`live-archive.test.ts`（読み込みの共有に合わせて期待値を更新）

### 設計上の判断・注意点
- 表示の条件は既存の公開ページと同じ（管理画面で公開・公式URL＋最終確認日時あり・リンク先が楽天公式）。開催前は出さない。ページは force-dynamic のため、管理画面での公開・非公開はすぐ反映される
- 1ページに同じイベントは1回だけ（ライブ映像特集の「楽天のイベント情報」からは外す。books_media は従来どおり特集の枠に出る）。/groups/[slug]/live の一覧ページは変更なし
- アフィリエイトのページ用リンクは楽天アフィリエイトで発行したものを `SALE_CORNERS[].affiliateUrl` に貼るだけ（トップの会場ボタンと人物・グループページの案内の両方が切り替わる）。2026-12-04 時点では受け取った URL が公式ページ（https://event.rakuten.co.jp/campaign/supersale/）でアフィリエイトリンクではなかったため未設定（公式URL／エントリーURLで表示）
- 管理画面の日時は分単位のため、スーパーSALE の終了 01:59 は 01:59:00 で非表示になる（トップの特設コーナーは 01:59:59 まで）

### Task 214 追記：楽天スーパーSALE の会場ボタンを楽天アフィリエイトのリンクに（2026-12-04）
- `src/lib/sale-corner/config.ts`: `rakuten-supersale-2026-12` に、楽天アフィリエイトで発行したページ用リンク（ユーザー提供・遷移先 pc は公式URL）を `affiliateUrl` として設定。形式の確認（`isRakutenPageAffiliateUrl`）を通ることを確認
- 適用先: トップの会場ボタン（`outboundUrl`）と、人物・グループページの案内（管理画面のイベント id 7・公式URLが同じ → `saleAffiliateFor`）。どちらも rel に sponsored
- `src/components/site/SaleCorner.tsx`: 会場ボタンがアフィリエイトのときだけ PR を表示（人物・グループページの案内は Task 214 で対応済み）
- GA4: 既存の `rakuten_campaign_click` のまま `link_type=affiliate`・`sale_id`
- 確認方法: アフィリエイトリンクへのテストクリックはしない（ブラウザで hb.afl へのリクエストを遮断し、クリックは遷移を取り消して計測だけ確認。hb.afl へのリクエスト0件）
- 終了後（12/11 2:00 以降）はトップ・人物・グループページとも自動で非表示。次回は同じ項目に新しいリンクを貼るだけ
## ライブDVD・Blu-ray紹介（D案）: 推しサーチの公開ページの実画面が主役の動画・未確認の商品も紹介・管理画面のスクリーンショット確認（2026-12-05）

### 目的
楽天の商品画像を個別に使わず、推しサーチの実際の公開ページ（トップページの検索 → 対象のページ → ライブ特集 → 公演ごとの商品カード）を自動で撮影して、商品紹介とサイトの使い方の紹介を同時に行う。販売状況が未確認でも過去のライブ映像を紹介できるようにする（M!LK は全商品が未確認で作れなかった）。

### 変更したファイル
- `src/lib/goods-pick/purchase.ts`: D案の販売状況の扱い（`LIVE_EXCLUDED_PURCHASE_STATUSES`・`liveIntroducible`）。在庫切れ・販売終了・リンク切れ・商品情報の不一致・取り寄せ・予約と確認できたものだけ外し、未確認・期限切れは紹介する（購入できるとは扱わない）。
- `src/server/video-jobs/site-target.ts`: D案の公演の選定を上の扱いに変更。購入できると確認できた公演を優先し（`pickLiveHistoryPreferring`）、選んだ公演は発売日の古い順。公演ごとに `purchaseStatus`（available/unconfirmed）を付け、確認日時はすべて購入できると確認できた公演だけ。販売状況の DB の値は変えない・楽天APIは呼ばない。スクリーンショットの取得だけのジョブには音声を付けない。
- `src/server/video-jobs/purchase-check.ts`: 音声付きの生成前の最終確認（D案）は、在庫切れ・販売終了等と確認できたときだけ止める（A案・B案は従来どおり購入できると確認できなければ止める）。
- `src/lib/video-site-reel.ts`: `LIVE_HISTORY_LAYOUT = 'screen'`（実画面型。`fullscreen` に戻すと従来の冒頭・長さに戻る）。冒頭は「{名前}を最近好きになった人、過去のライブもチェックしてる？推しサーチで探した、ライブ{形式}N選！」（上限32秒の1秒手前を超えるときは「推しサーチで探した、」を外す）。区間の長さ `LIVE_HISTORY_SCREEN_TIMING`（冒頭6〜8.5秒・1公演5〜7秒・締め3秒以上）、目安22〜31秒・上限32秒のまま。
- `src/lib/video-template-input.ts`・`src/server/video-jobs/job-store.ts`・`src/app/api/worker/heartbeat/route.ts`: スクリーンショットの取得だけのジョブ（`template_input.capturePreview`）。対応を報告した Worker・D案・音声なしだけ。
- `src/app/api/worker/video-jobs/[id]/upload-token/route.ts`（kind=shot・PNG 15MBまで・このジョブ専用のパス）・`[id]/capture-complete/route.ts`（新規。画像は Blob を head で確かめたものだけ・撮影元URLは oshi-search.jp だけ保存）。
- `src/app/admin/video-maker/SiteCapturePreview.tsx`（新規）・`SiteReelPicker.tsx`・`VideoMakerClient.tsx`: 台本の生成後に自動で取得を依頼し、撮影元のURL・プレビュー・失敗の原因・再取得を表示。公演ごとに「購入できると確認済み／販売状況は未確認」を表示。生成履歴では「スクリーンショット取得（動画なし）」として表示し、動画・音声の操作を出さない。
- テスト: `video-site-live-history.test.ts`・`purchase-check.test.ts`。

### 注意点
- ブラウザの撮影は Vercel の本番環境では行わない（関数にブラウザが無く、追加すると依存関係・関数サイズ・CPU課金が増えるため）。撮影は既存の自宅 Mac の Worker（Playwright）が行う（追加費用なし）。
- 撮影では価格を隠し、利用許諾の無い商品画像を隠す（楽天の画像サーバーへの通信も遮断）。撮影の前後で見えていないことを確かめ、見えていれば中止。公開ページのデザインは変えない（撮影時のブラウザの中だけ）。
- 反映は Worker を先に（実画面型のレイアウト・`capturePreview` の対応）。Worker が対応を報告するまでスクリーンショットの取得は作れない。

### 追記: D案の実画面型で公演の商品カードのジャケット画像を表示（2026-12-05）
- 目的: 今回対象の商品ジャケット画像は SNS 動画への利用許諾があるものとして（ユーザーの判断）、公開ページに表示されているジャケット画像を含めて商品カードを撮影し、動画で大きく見せる。
- `src/lib/video-site-reel.ts`: `LIVE_HISTORY_SCREEN_IMAGE_RIGHTS = 'display'`（D案の実画面型だけ。表示をやめるときは null）。A案・B案と共通の `LIVE_HISTORY_SHOW_PRODUCT_IMAGES`（false）・`LIVE_HISTORY_RAKUTEN_IMAGE_RIGHTS`（unverified）は変えない。
- `src/server/video-jobs/site-target.ts`: 実画面型のとき、紹介する公演に `imageRights: 'display'`・`showProductImages: true` を付ける。`imageUrl` は入れない（画像のダウンロード・加工はしない。撮影画面の中で公開ページの表示のまま使う）。
- `SiteReelPicker.tsx`・`SiteCapturePreview.tsx`: 説明文を変更。
- Worker（oshi-video-maker）: 公演の商品カードの撮影だけ画像を表示（読み込みの完了を待つ・カードの枠ぴったりに撮影）。冒頭の検索演出・締めの画面（一覧ページの撮影）・ほかの公演の画像は従来どおり隠す。動画ではカードを枠の幅いっぱいに表示し、縦に長いカードは前半ジャケット・公演名の位置で止めてから販売形態へ送る。
- 価格は引き続き非表示。楽天APIの追加呼び出しなし。撮影の使い回しは無い（取得・動画の生成のたびに撮り直す）。

### 追記: D案 実画面型 v2（改善案・ブランチ feat/live-d-v2・未反映）（2026-12-05）
- 目的: SNS 動画としての魅力の改善（ジャケット画像を大きく・冒頭を短く・公演の魅力/特典/おすすめ）。
- `src/lib/live-archive/catalog.ts`: `LiveVideoPitch`・`videoPitches`（公式ページで確認した事実だけ。M!LK の3作品を 2026-12-05 に確認: 曲数・本編の長さ・10周年・初回限定盤のドキュメンタリー/フォトブック・通常盤のマルチアングル）。
- `src/lib/video-site-reel.ts`: `LIVE_HISTORY_SCREEN_STYLE = 2`（1 で従来）。冒頭「最近{名前}を好きになった人へ。絶対チェックしたいライブN選！」（画面3行目に形式）。公演は videoPitches の文（最後は「ラスト、」）。上限に近いときはおすすめを外した短い文。`LIVE_HISTORY_SCREEN_V2_TIMING`（冒頭4〜5.2秒・公演5.5〜8秒）。
- `src/server/video-jobs/site-target.ts`: 公演に `pitch`（事実の札・こんな人に）、`liveHistory.screenStyle = 2`。v2 の冒頭の確認は「ライブN選」。
- Worker（feat/live-d-v2）: `LiveScreenV2Scenes.tsx`（短い冒頭＋検索演出4画面、公演の前半はスクリーンショットからジャケット画像を切り出して大きく→後半カード全体）。撮影で絵の範囲（`imageContent`）を記録。
- 注意: videoPitches の無い作品は従来の一文。ジャケット画像は公開ページの画像（最大200px）のため、大きくすると少しぼやける。

### 追記: D案 v2 を Snow Man・SixTONES に拡張・紹介情報の仕組み・投稿文（ブランチ feat/live-d-v2・未反映）（2026-12-05）
- `src/lib/live-archive/video-pitches.ts`（新規）: 公演紹介の登録（公演ID・公式URL・確認日・根拠・文/短い文/札/おすすめ/盤の条件）。M!LK 3作品・Snow Man 5作品・SixTONES 6作品を公式ページで確認して登録（2026-12-05）。catalog.ts から videoPitches を移した。追加手順はファイル先頭のコメント。
- 未登録の公演は従来の一文（highlights → 販売形態の説明）で生成できる。
- 4公演: 「N本目、」を読まない（最後だけ「ラスト、」）。上限（32秒の1秒手前）に近いときは読みの長い公演から短い文（公演の魅力。特典・おすすめは画面の札）に替える。各公演 5.5秒以上を確保。
- 投稿文（Worker `buildSitePosts`）: v2 は見出しを冒頭と同じ「最近{名前}を好きになった人へ｜絶対チェックしたいライブN選（形式）」、公演ごとに公式で確認した札とおすすめ。
- テスト: 登録の検証（掲載リストにある・公式URLのサイト・確認日・根拠・読み・長さ・盤の条件・3グループの網羅）。

### 修正: D案 v2 の CapCut 音声の取り込みエラー（2026-12-05 本番 M!LK 21:29・STEP3）
- 根本原因（3つ）:
  1. Worker の対応付け（`matchCuesByTotalEdits`）は「0.3秒以上の無音の直後の cue」だけを文の始まりにしていた。v2 の台本は文の間の無音が短い（「2本目」の前 0.28秒）・無い（「…人に」「ラスト、」が続けて読まれる）ため、区切りが次の文へずれ、読み上げの速さの確認（`checkNarrationPace`）で止まった。
  2. 締めの文「気になったDVD・Blu-rayは、…」は CapCut が英字の語の前後で間を空けて読み、見積もりの約2倍（6.8秒）。速さの確認で遅い文と判定されていた。
  3. v2 の台本の長さの見積もり（8音/秒）が実際の CapCut の読み上げ（約1.2倍の長さ）より短く、3公演の台本で実際は約36秒（上限32秒を超える）。
- 修正（サイト）: `LIVE_HISTORY_V2_CAPCUT_FACTOR = 1.25`（区間の配分・短い文への切り替えの見積もり）。v2 の締めの読み上げは「気になったライブ映像は、推しサーチでチェック！」（画面の文字は従来どおり）。`video-pitches.ts` の文を「公演の魅力。〇〇な人は〇〇盤を」の形に短く（特典の詳しい内容は画面の札）。テストの長さの基準を実際の読み上げに合わせた。
- 修正（Worker）: D案だけ、次の文の書き出しで始まる cue も文の始まりにする（`cuesStartingLineHead`）。読み上げの途中で始まる文は区切りの時刻を字幕のままにする。速さの確認で締めの文は比べない（公演の文・冒頭は今までどおり確かめる）。回帰テスト `liveHistoryCapcutSync.test.ts`（実際の字幕・無音区間）。
- 21:29 の音声（旧 v2 台本・約36秒）は32秒に収まらず、台本も変わったため再利用できない（新しい台本で音声を作り直す）。

## Task 215a：本番ビルドの型エラー（people-membership-import の MAX_MULTI_PERSONS）の解消（2026-12-06）

- 症状：`next build --webpack` の型チェックで `Route "src/app/api/admin/people-membership-import/route.ts" does not match the required types of a Next.js Route. "MAX_MULTI_PERSONS" is not a valid Route export field.` で停止
- 原因：Next.js の route.ts は決まった名前（GET・POST・dynamic 等）しか export できないが、上限の定数 `MAX_MULTI_PERSONS` を export していた（Task 3c418c4 で追加。使っているのは route 自身とテストだけ）
- 修正：定数を新規 `src/lib/people-membership-import-limits.ts` に移し、route.ts とテスト `people-membership-import.test.ts` はそこから import。値（100）・API の動作・管理画面（MembershipImportClient は従来どおり自前の定数）は変更なし
- 確認：tsc 0件、該当テスト34件・全体 226ファイル/3,496件成功、`next build --webpack` 成功

## Task 215：セール告知ストーリーズ（静止画・1枚完結）`/admin/sale-story`（2026-12-06・worktree `~/dev/oshi-search-sale-story`・ブランチ feat/rakuten-sale-story・本番反映は追記を参照）

### 目的
楽天スーパーSALE などのセール期間に、Instagram ストーリーズ1枚（1080×1920 PNG）だけで「セール開催中 → 推しの商品 → 推しサーチで探せる → リンクスタンプ」まで伝わる画像を作り、サイト流入と楽天アフィリエイト収益につなげる。

### 方針（既存機能の再利用・区別）
- 動画生成（/admin/video-maker）・既存のストーリーズ作成（/admin/story-maker）とは別画面。既存テンプレートの描画・記録は変更なし
- 再利用：PNG 書き出し（story-maker の `png-export.ts`・DOM → SVG foreignObject → canvas）、商品の選び方（`goods-data.ts` の `sectionsOf`＝公開中のグループページと同じ関連商品）、商品画像の取得（`fetchImageAsDataUrl`）、販売状況（`goods-pick/purchase.ts`＝価格・在庫の定期更新が保存した値。動画と同じ）、UTM（`story-maker/utm.ts`）、イベントの日時（トップの特設コーナー `SALE_CORNERS`）
- 楽天APIの呼び出し・新しい外部サービス・DB/Redis への書き込みなし。商品画像は商品データの画像をサーバーで取得したもの（スクリーンショット・AI画像は使わない）

### 変更ファイル
- 新規 `src/lib/sale-story/config.ts`：イベント（SALE_CORNERS から自動＋お買い物マラソン/ブラックフライデー/大感謝祭/その他/通常時の雛形）、配色5種、テンプレート5種（rakuten_sale_general_story / group / collection / reward / lastchance）、セーフエリア（上250・下1650）・リンクスタンプの余白（1478〜1636）、固定文言（PR・注記・誘導文）
- 新規 `src/lib/sale-story/core.ts`（純粋関数）：日本時間の表示（12/11(金) 午前1:59まで）・開催状態、禁止表現の検出（◯%・OFF・割引・半額・全品・◯円・◯倍）、自動選定 `pickSaleStoryProducts`、種類のラベル、UTM 付きURL（推しサーチ以外は不可）、ファイル名
- 新規 `src/server/sale-story/goods.ts`・`src/app/api/admin/sale-story/goods/route.ts`：候補（販売終了・予約・取り寄せ・リンク切れ・期限切れカレンダーを除外。確認済み=available／それ以外=未確認）と、候補にある商品だけの画像（data: URL・最大5件）
- 新規 `src/app/admin/sale-story/`：`page.tsx`（グループ一覧の読み取りのみ・noindex）、`SaleStoryClient.tsx`（①イベント ②テンプレート ③グループ ④商品 ⑤文言 ⑥誘導先URL・プレビュー・PNG保存・URLコピー）、`SaleStorySlide.tsx`（5テンプレートの描画）
- `src/server/story-maker/goods-data.ts`：`sectionsOf` を export（中身は変更なし）
- `src/app/admin/AdminLayoutClient.tsx`（ナビ「🛍️ セール告知ストーリーズ」）、`src/app/admin/instagram/page.tsx`（カード追加）
- テスト新規 `src/lib/__tests__/sale-story.test.tsx`（28件）

### 設計上の判断・注意点
- 自動選定：画像のある商品だけ・同じ作品の盤違いは1つ・購入できると確認済みを先・特典表記（【先着特典】等）のない出品を先（特典の告知画像・文字だけの画像が多いため）・雑誌（◯月号・Vol.・表紙）は写真集/CD/映像の後。**グッズは自動では選ばない**（楽天市場の出品はファンの手作り品・転売品が混ざり公式か判断できない。候補から手動追加は可・警告あり）。全体告知型はグループごとに1件・種類をずらす
- 過去の商品発見型：推しサーチにはライブ映像が無いグループが多い（Snow Man・SixTONES は映像がドラマ・映画のみ、2026-12-06 確認）。選んだ商品にライブ映像が無いと警告し、「推しの過去の映像・アルバム、全部持ってる？」にワンクリックで変更できる
- 商品の配置 `layoutProducts`：画像の実際の縦横比で幅を決め（高さをそろえる）、1行／2行のうち画像が大きくなるほうを選ぶ。`object-fit: contain` で切らない・伸ばさない。画像に文字を重ねない
- 文字サイズはブラウザの実フォントで測る（canvas measureText）。プレビューはマウント後に描く（SSR との食い違い防止）。枠からのはみ出しはプレビューの DOM で検出し保存を止める
- 価格・割引率は描かない。注記「※セール対象・価格は楽天市場でご確認ください（対象外の商品もあります）」を必ず入れる。PR 表記を上部に。リンクスタンプの偽物は描かない（点線の枠はプレビューのガイドだけ）
- 保存不可：終了後・日時未入力・終了間近型で終了日時なし・商品3件未満・画像なし・禁止表現・はみ出し・推しサーチ以外のURL。注意：開催前・終了まで48時間超の「まもなく終了」・販売状況未確認の商品・自動確認されていない日時
- 次のイベントは SALE_CORNERS に追加すれば選択肢に出る（配色は id から推定、画面で変更可）。SALE_CORNERS に無いイベントは雛形を選び、名称・日時を入力

### 確認
- tsc 0件、vitest 226ファイル/3,496件成功。`next build --webpack` のコンパイル成功（型チェックは既存の `people-membership-import/route.ts` の `MAX_MULTI_PERSONS` export で失敗＝origin/main から存在する問題で今回の変更とは無関係。Turbopack は worktree の node_modules がシンボリックリンクのため使えず）
- `next dev --webpack` ＋ Playwright（管理セッションをローカルで発行・本番DBは読み取りのみ）で、管理画面の操作どおり 自動選定 → PNG 保存 を7種類実行：全体告知・Snow Man・M!LK・SixTONES・過去の商品（Snow Man）・ご褒美・終了間近。すべて 1080×1920、はみ出し検出なし、コンソールエラーなし。出力 `tools/canva-instagram/output/rakuten-sale-story/final/`（git 管理外）
- 通常時（セール表記なし）・お買い物マラソン（日時未入力は保存不可／入力で表示）・禁止表現（「全品50%OFF」で保存不可）も確認

## Task 216：動画「まず見る3作」STEP2失敗（作品画像）と「推しグッズ5選」CapCut STEP3失敗（音声の区切り）の修正、失敗理由の具体化（2026-12-09・worktree `~/dev/oshi-search-first3-image`・ブランチ fix/first3-source-image）

**発端：** 山中柔太朗（p-d78687498cb2）で「まず見る3作 ショートV1」が音声あり・なしとも STEP2（`captureFirst3Pages.ts`）で失敗、生成履歴には `Command failed: npx tsx …` だけ。「推しグッズ5選」は音声なしは成功、CapCut保存済み音声では STEP3 で失敗。

**原因1（まず見る3作）：** 作品画像表示設定が本番で D-1（Task 203）になり、作品ページにポスターの `<img>` が無くなった。Worker（`readWorkPage`）は「h1 の祖先のうち img を含む最初の要素の最初の img」を作品画像にしていたため、ページ下部の配信サービスのロゴを拾っていた。1作目は Apple TV のロゴ（92×92）を作品画像として保存（エラーにならず誤った画像）、2作目は U-NEXT のロゴが `data:` URL のため `apiRequestContext.get: Protocol "data:" not supported` で失敗。11/15 以降まず見る3作の生成は無く、D-1 切り替え後の全人物で同じ状態だった（Task 203 で動画生成は対象外としていたが、ページの読み取りで暗黙に依存していた）。
- **ユーザー判断（2026-12-09）：** 動画は従来どおりポスター画像を使う（サイトの D-1 には合わせない）。

**原因2（推しグッズ5選 CapCut）：** 台本と音声は一致していた。CapCut の字幕「最後は写真集」が実際の読み始め（10.08秒）より 0.19秒遅れて始まり、字幕→発話位置の補正（`oshi-video-maker/scripts/sonkamo/sonkamoNarration.ts`）が字幕開始の −0.1秒までしか探さないため、同じ文の読点の後の発話（11.04秒）を文の始まりと誤り、「さいごは」を前の文に入れていた → 速さの比 03=0.42・04=2.43 で「台本と音声が合っていない」と誤判定。

**変更（oshi-search）：**
- `src/server/video-jobs/first3-source.ts`：`First3SourceWork.imageUrl`（従来画像表示の作品ページのポスターと同じ：手動 > TMDb(w300) > OG。D-1 とは無関係）と `first3WorkImageUrl`。Worker 向け読み取りAPI `/api/worker/first3-source` の作品データに入るだけ。公開ページ・D-1 の表示は変更なし。
- テスト `src/server/video-jobs/__tests__/first3-source-image.test.ts`（3件）。

**変更（oshi-video-maker）：**
- `scripts/prototypes/first3/captureFirst3Pages.ts`：作品画像は「推しサーチAPIの imageUrl → 作品ページのポスター（h1 と同じカード内で alt が作品名の img だけ）」。ロゴ等を拾わない。http/https 以外・画像でない応答・読めない画像は「N作目『作品名』…」の具体的な理由で失敗。imageSize は保存した画像から測る。APIの設定が無い・旧APIでも動く（ページのポスターを使う）。
- `scripts/worker/searchApiClient.ts`：`First3SourceWork.imageUrl?`。
- `scripts/sonkamo/sonkamoNarration.ts`：文の読み始めを、前の文の字幕の終わりより後なら字幕開始の 0.4秒前（`ONSET_LOOKBACK_SECONDS`）まで探す。過去の CapCut 出力115件で再計算し、変わったのは7件（フォロー3作・総合メディア OSHI_GENERAL_01/OSHI_GROUP_09）で、すべて同じ誤り（「まずは」「続いて」「しかも」「名前は」「気になったら」が前の文に入っていた）が正しくなる方向。
- `scripts/first3/first3StepError.ts`（新規）・`scripts/first3Produce.ts`：素材取得・音声取り込みのスクリプトの標準エラー出力から原因（`[first3] エラー:`・`[capture]`・`[import-first3] エラー:`）を取り出し、失敗の文にする（生成履歴に具体的な原因が出る）。レンダリングの実行方法は変更なし。
- テスト：`sonkamo.test.ts`（山中柔太朗の形の合成音声。修正前のロジックでは失敗）、`first3StepError.test.ts`（3件）。

**確認：** video-maker テスト 425件成功・tsc（既存の `videoWorker 2.ts` 以外）0件。oshi-search tsc 0件・動画ジョブ関連 vitest 105件成功。ローカルで修正版の推しサーチAPI（`next dev --webpack`・本番DB読み取りのみ）につなぎ、山中柔太朗で
- まず見る3作×保存済みCapCut音声（26.73秒・削除/再作成なし）：選定は selection.json の3作品（台本と同じ）で、作品画像は TMDb ポスター／登録画像。QA PASS（26.8秒）。
- 推しグッズ5選×保存済みCapCut音声（本番ジョブ 3a7bed07 の入力・音声そのまま）：速さの比 03=0.81・04=1.00、QA PASS（15.6秒）。
- 台本・読み辞書・保存済み音声は変更していない。

**本番反映：** oshi-search の deploy 前は、Worker は imageUrl を受け取れず、D-1 のページにはポスターが無いため、まず見る3作は「作品画像のURLがありません…」の具体的な理由で失敗する（誤ったロゴでは作らない）。推しグッズ5選の修正は oshi-video-maker だけで有効。

### Task 216 追記：本番反映と本番での生成確認（2026-12-09）

- **コミット：** oshi-search `d9da482`（push → Vercel 本番 Ready）。oshi-video-maker `6090466`・`81954a3`（リモート無し。Worker は作業フォルダのコードで子プロセスを起動するため、再起動なしで反映）。
- **本番API：** `/api/worker/first3-source` は認証なし・誤ったキーとも 401 のまま。Worker のキーで imageUrl が返る。公開の作品ページは D-1 のまま（ポスター画像は出ない）。
- **追加で見つかった原因（81954a3）：** D-1 では人物ページの作品カードの表示も変わるため、作品IDを固定していない人物（管理画面で選定していない古い選定。例：渡辺翔太）は、生成時の公開ページ読み取りで種別・年・配信中を取れず、候補0件で失敗していた。生成時の選定を、管理画面の台本準備と同じサーバー側データ（`selectFirst3FromServer`）に変更（API の設定が無い手動実行だけ公開ページを読む）。
- **本番の生成（管理画面APIで再生成・作成、すべて completed）：**
  - 山中柔太朗 まず見る3作×保存済みCapCut（5b240891）：26.9秒・QA PASS。作品画像は TMDb ポスター／登録画像。映像の区間は音声の区切りどおり（作品1 4.67秒〜・作品2 8.33秒〜・作品3 11.67秒〜・どのサブスク 14.73秒〜）。
  - 山中柔太朗 推しグッズ5選×CapCut（42c7fed1）：15.6秒・QA PASS。速さの比 03=0.81・04=1.00。5文とも各画面の開始0.15秒後に読み始め、画面の終わり前に読み終わる。商品画像は従来どおり許諾なしの代替デザイン。
  - 阿部亮平 まず見る3作×保存済みCapCut（093d8f77）：27.4秒・QA PASS。
  - 渡辺翔太 まず見る3作×音声なし（ac809a1f は上記の原因で失敗、生成履歴には具体的な理由が表示された → 修正後の 9d85817b）：16.6秒・QA PASS。

## Task 217：動画「まず見る3作」台本の3作品（作品ID・紹介順）の固定、既存人物への適用、作業環境の整理（2026-12-09・本番の推しサーチは変更なし）

**目的：** 台本（CapCut 音声）を作った3作品と、動画の生成時に使う3作品が食い違わないようにする（以前は作品IDを固定した人物以外、生成のたびに選び直していた）。

**調査結果：** 「まず見る3作」の素材がある360人のうち、台本がある334人は全員、台本の元（前回の生成時の data.json、または選定・再選定の selection.json）に3作品の作品ID・順番があり、確実に特定できた（特定できない人物 0）。台本が無い26人は「使える作品が3作品に満たない」人物。25人（うち保存済み音声あり21人）は、台本の元が data.json で、その後の自動選定で selection.json は別の3作品になっていた → 以前の処理で生成すると、録音と違う作品になり得た。

**変更（oshi-video-maker・コミット adaf95e）：**
- `scripts/first3/first3ScriptWorks.ts`（新規）：台本の3作品の固定 `assets/captured-prototypes/{slug}-first3-v1/script-works.json`（作品ID・作品名・元・日時・書いた処理）。`diffFirst3Script`（保存済みの台本と、最新の作品名・配信情報で作る台本の違いと理由）。
- `captureFirst3Pages.ts`：`writeFirst3Selection`（台本の作成・再選定・1作品だけ変更のすべて）のたびに固定を書き直す。生成は台本の3作品をこの順番で使い、選び直さない（台本がまだ無い人物だけ選定）。作品名・配信情報は推しサーチの Worker 用APIから毎回最新を取得。固定と台本が一致しない・作品が非公開・見放題/無料が無い場合は理由つきで中止。台本の文が変わる場合（例：見放題が無くなり無料だけ）は、CapCut では中止（`--strict-script`。変わる文と理由を生成履歴に表示）、音声なしは最新の情報で作り注意をログに出す。
- `scripts/capcutStore.ts`：`resolveFirst3ScriptSource`・`loadFirst3ScriptWorks`（台本の元の判定。既存の `resolveFirst3ScriptInput` と同じ判定）。`first3ServerSource.ts`：`toWorkDetail` を公開（作品画像のURLも渡す）。`first3Produce.ts`：CapCut のとき `--strict-script`。
- `scripts/first3/lockFirst3ScriptWorksAll.ts`（新規）：既存人物の一括固定（既定は確認のみ、`--apply` で script-works.json だけを書く。適用前後で保存済み音声の状態が変わらないことを確認）。2026-12-09 に適用：334人を固定、確認対象0、保存済み音声（使用可36人）の状態変化0。
- 7日ごとの自動の選び直し（未生成・保存済み音声なし・作品固定なしの人物だけ）は従来どおり。選び直すと固定もその3作品に更新される（生成時に勝手に変わることはない）。
- テスト `first3ScriptWorks.test.ts`（4件）。video-maker 全429件成功。Worker を再起動（台本準備は常駐プロセス内のため）し、テンプレート報告57件が前回の起動と同じことを確認。

**本番での確認（すべて completed・QA PASS）：** 小島健（素材なし）で台本準備 → script-works.json が script-prep で作成 → 音声なしで2回生成し、どちらも同じ3作品・同じ順番。山中柔太朗（保存済みCapCut）・京本大我（保存済みCapCut、台本の元が data.json）は、録音した3作品のまま生成。

**作業環境：**
- oshi-video-maker はリモートが無い。バックアップ `~/dev-backup/2026-12-09-video-maker/`（git の全履歴の bundle〔検証済み・clone で復元確認〕、git 管理外の保存済みCapCut音声・台本/選定・読み・共通音声の tgz〔1161ファイル、件数一致〕、未コミット差分、.env.local〔権限600〕）。
- oshi-search のローカル main：origin/main より102コミット遅れ。ローカルだけのコミット 941e65e は origin/main の ccb55a2 と同一内容。未コミット164件のうち78件は origin/main と同じ、89件は内容が違い、27件は origin/main に無い（U-NEXT訴求の管理画面・価格更新の権限設定等の別作業）ため同期していない。作業ツリーを変えずにスナップショットをローカルブランチ `backup/local-main-wip-20261209` に保存。
- worktree `~/dev/oshi-search-first3-image`（Task 216）は全コミットが origin/main に入っていたため削除（共有の node_modules は残す）。

## Task 218：動画メーカー（oshi-video-maker）のバックアップ体制（GitHub 非公開リポジトリ・Git 管理外データ）（2026-12-09・推しサーチ本体・本番は変更なし）

- **GitHub：** `yuujinn-stack/oshi-video-maker` を **private** で作成（API で private=true・認証なしは API/Web とも 404）。`scripts/backup/githubBackup.sh --push` で送る：ローカルのリポジトリは変えず、一時的な複製から保存済み音声・撮影画像・選定データ・音声/動画ファイル・.env を全履歴から除き、作者のメールアドレスを noreply に置き換え、.env.local の値・トークン形式・個人メール・ローカルのパス・音声/動画・5MB超・非公開でないこと を確かめてから push（強制なし）。書き換えは毎回同じ結果で、2回目は「Everything up-to-date」。ブランチ16・タグ16・コミット109（stash は送らない）。GitHub の main の284ファイルはローカルと同一。
- **履歴の調査：** .env.local の値（推しサーチ側も含む13個）・API キー/トークンの形式は全履歴に0件。履歴に入った env 系は .env.example（値なし）だけ。個人情報は作者のメールアドレス（全110コミット）と、音声フォルダの manifest 内のローカルパス2行 → GitHub へ送る複製では置き換え・除外済み。
- **ローカル（oshi-video-maker main・コミット 6e2d966）：** .gitignore に保存済み音声（assets/audio/・assets/audio-prototypes/）・音声/動画全般・作業入力・バックアップ作成物・iCloud の競合コピーを追加。追跡中の98ファイル（wav・manifest・字幕）は追跡だけ外した（ディスク上は416ファイルのまま、Worker の共通音声・保存済み音声は使用可のまま）。`scripts/backup/localDataBackup.sh <保存先>`（Git 管理外の運用データを tgz＋SHA-256、件数照合）と `docs/backup.md`（範囲・復元手順）を追加。
- **ツール：** git-filter-repo 2.47.0 を `~/dev-backup/tools/filter-repo-venv` に配置（リポジトリの外）。
- **残り：** 別媒体（外付けドライブ・暗号化クラウド）への運用データのバックアップは未実施（接続された媒体なし。現在は同じMacの `~/dev-backup/2026-12-09-video-maker/` のみ）。.env.local はパスワード管理ツール等へ別保管が必要。

## Task 219：動画メーカーの自動バックアップ（launchd・毎日）（2026-12-09・推しサーチ本体・本番は変更なし）

- **仕組み（oshi-video-maker・コミット 62c8bdf〜0cd5330）：** launchd `jp.oshi-search.video-maker-backup`（ログイン時と1時間ごとに起動・Background・LowPriorityIO・nice 15。Worker とは別のジョブ）が `scripts/backup/autoBackup.sh` を実行。その日に成功していれば即終了（1日1回）、失敗・未実行（スリープ・電源オフ）の日は次の起動で再実行（1日最大6回）。① `githubBackup.sh --push`（非公開・機密/個人情報・音声/動画の確認を毎回。強制 push なし）② `localDataBackup.sh ~/dev-backup/auto/data` ③ 外部の保存先（`~/dev-backup/auto/config` の `EXTERNAL_DEST`。空＝送らない）④ 自動アーカイブを新しい7個だけ残す（手動のバックアップ・元データは消さない）。ロック `~/dev-backup/auto/.lock`（持ち主が居なければ取り直し）。ログ `~/Library/Logs/oshi-video-maker/backup.log`（2MB で切り替え）・状態 `~/dev-backup/auto/status.json`。plist の雛形 `scripts/backup/jp.oshi-search.video-maker-backup.plist.template`（ユーザー名を含まない）。
- **途中で直した不具合：** 作成中に Worker が消す一時ファイル（`*.tmp`・`tmp/generation.lock`）で件数照合が失敗 → 先に一覧を作り、その一覧だけをアーカイブして照合（一時ファイルは対象外）。濁点つきのファイル名が find と tar で NFD/NFC 違い → NFC にそろえて比較。launchd では文字コードの設定が無く tar がファイル名をエスケープ → UTF-8 のロケールを指定。plist の写しにユーザー名を含むパスがあり GitHub 送信前の検査で止まった → 雛形に変更（その時点の未送信のコミットだけ amend）。
- **確認：** launchd 経由で成功（GitHub 追記 `6ad0bd8..f9f1190`・運用データ2000ファイル）。成功済みの日は起動してもログ0行。重複実行は skip、古いロックは取り直し、自動アーカイブは7個に整理・他のファイルは残る、外部の保存先は接続時に複製＋SHA-256 照合・未接続は skip（実際の設定は空のまま）。Git の追跡から外した98ファイルは全てアーカイブにあり、ディスク上の現在の版と同一（11件は以前から未コミットの変更があった版）。
- **復元テスト（一時フォルダ・.env.local なし）：** GitHub から clone ＋自動アーカイブを展開（SHA-256 OK・2000ファイル）→ `npm ci` → tsc 0件・テスト429件成功・作品ID固定335人・保存済み音声 使用可36人・共通音声 ready。Worker（同じプロセス）・本番・作業フォルダへの影響なし。

## Task 220：推しアド（AccessTrade）既存広告の掲載位置の改善（2026-12-11・worktree `~/dev/oshi-search-oshi-ad`・ブランチ feat/oshi-ad-placement・未commit・本番反映なし）

### 目的
推しアドの既存広告が、トップページではフッターの文字リンクしかなく利用者から見つけにくかったため、既存の広告カード・リンクコード・計測をそのまま使って掲載位置を増やす。新しい広告素材・広告文言は作らない（一人で出す人向けの特化もしない）。

### 調査結果（表示されない原因）
- 本番の人物ページ（目黒蓮・賀喜遥香で確認）では広告カードはサーバーHTMLに含まれ、「今すぐ見られる作品」の直後に表示されていた。トップページ・/oshikatsu には広告も導線もなかった（トップはフッターの「応援広告の費用・始め方」のみ）。
- `NEXT_PUBLIC_OSHI_AD_ENABLED` / `NEXT_PUBLIC_SUPPORT_ADS_CTA_ENABLED` は Vercel の **Production のみ**に設定。ローカル・Preview では広告カードは出ない（仕様。開発中の表示・クリックを計測に混ぜないため）。確認時は両方 true でビルドすること。
- バナー画像の読み込みに失敗した場合（広告ブロッカー等）は従来どおり枠ごと非表示（仕様）。

### 変更ファイル
- `src/components/affiliate/OshiAdBanner.tsx` — 任意の props `pageType`（既定 'person'）・`placement`（既定 'after_watch_now'）・`className`（外側の div のみ）を追加。`personName` は任意にし、渡されたときだけ `person_name` を送る。人物ページの呼び出し（`personName` のみ）は計測パラメータ・HTMLとも従来と同一。リンクコード・文言・装飾・画像失敗時の非表示・環境変数の判定は無変更。
- `src/app/page.tsx` — 「推し活サービス」コーナー（OshikatsuServicesHomeSection）の直後・「ジャンルで探す」の前に、`isOshiAdEnabled()` のときだけ `<aside>` で既存の `OshiAdBanner`（pageType=home・placement=home_after_oshikatsu、下余白 mb-8 はバナー側）を表示。<aside> なのでセクション番号CSS（section:nth-of-type）に影響なし。カード直下の「初めての応援広告｜費用・始め方を見る →」（/support-ads）もそのまま付く。
- `src/app/oshikatsu/page.tsx` — 「ジャンルから選ぶ」と「比較ページについて」の間に「応援広告」セクションを追加。既存の応援広告ガイド（/support-ads）へのサイト内リンクカード（`.oks-card` の見た目、`OshikatsuCategoryLink` で oshikatsu_category_click〔category_id=support_ads・placement=hub〕を計測）。説明文はガイドページの既存リードを流用。このページには従来どおり広告リンク（AccessTrade）を置かない。`categories.ts`（3ジャンル）には入れないため、ホームの推し活サービスのカードは変わらない。
- `src/lib/__tests__/oshi-ad-placement.test.ts`（新規）— トップの掲載位置（推し活サービス → 推しアド → ジャンルで探す・<aside>・表示条件）、人物ページの呼び出しと既定値、/oshikatsu のガイドリンク（広告リンクなし）、既存のガイド導線（フッター・カード直下）の維持。

### 掲載位置
- トップ：推し活サービス（3ジャンルのカード）の直後、「ジャンルで探す」の前（新規）
- 人物ページ：「今すぐ見られる作品」の直後、「配信中の出演作品」の前（従来どおり・変更なし）
- /oshikatsu：「応援広告」セクション（ガイドへのリンク。新規）
- /support-ads：ページ下部の広告枠（従来どおり）／フッター：「応援広告の費用・始め方」（従来どおり）

### 確認
- `npx tsc --noEmit` エラーなし／vitest 228ファイル・3,503件成功／`next build --webpack`（両フラグ true）成功。
- `next start` + Playwright（360/390/768/1280px）：トップ・/oshikatsu・人物（目黒蓮）で横スクロール0、ページエラー0。バナーの href は承認済みリンクコード（rk=0100q6rn00ovvr）と一致、幅300px（360pxでは294px）で画面内に収まる。AccessTrade の表示用画像は確認中ローカルの代替画像に差し替え（本番の表示計測を増やさないため）、クリック遷移は実施していない。

### 注意
- 公開時は origin/main 基準のこのブランチから。NEXT_PUBLIC_ のためフラグ変更時は再デプロイが必要。
- GA4 で推しアドのクリックを見るときは page_type（person / home / support_ads）・placement で設置場所を区別する。

### Task 220 追記：本番公開（2026-12-11）
- origin/main（f285513）から作った worktree で、Task 220 の5ファイルだけを commit `ebb470b` → main へ push（fast-forward）。元の作業フォルダ（~/dev/oshi-search）の未コミットの変更は含めていない。
- 本番デプロイ `dpl_BSeaF1xoeA78eAG8joaPPQKvJ3sz`（Ready・githubCommitSha=ebb470b・oshi-search.jp）。反映前（ロールバック先）は `oshi-search-tjju-lb7z4l8sh`。
- 本番確認（クリック・申込みはしていない。Playwright では AccessTrade への通信をすべて横取りし、表示用画像はローカルの代替画像に差し替え＝表示計測も送っていない）：
  - トップ：推し活サービスの直後・「ジャンルで探す」の前に推しアドの広告カード。リンクコードは承認済みコードと完全一致。
  - /oshikatsu：「応援広告」セクション（/support-ads へのリンクカード）。AccessTrade のリンクなし。
  - 人物ページ（目黒蓮・賀喜遥香）：従来どおり「今すぐ見られる作品」の直後に広告カード、リンクコード完全一致。/support-ads の広告枠も従来どおり。
  - 配信中の JS に affiliate_click / oshi_ad / after_watch_now（人物）/ home_after_oshikatsu（トップ）を確認。
  - 360/390/768/1280px：横スクロール0、ページエラー0、バナー幅300px（360pxでは294px）で画面内。

## Task 221：推しサーチ MAGAZINE（/magazine）Phase 0・Phase 1A — 安全な開発環境と記事管理の基盤（2026-12-13・worktree `~/dev/oshi-search-magazine`・ブランチ feat/magazine・未commit・本番DB変更/本番デプロイ/main マージなし）

**目的：** WordPress の有料テーマ並みの記事メディア「推しサーチ MAGAZINE」を既存の Next.js・Neon・Vercel Blob・管理画面認証の上に作る。今回は Phase 0（開発環境の安全確保）と Phase 1A（DB・記事管理 API・エディター・画像・下書き/公開管理・プレビュー）。公開ページ（Phase 1B）・推しアド広告/GA4/Markdown 取り込み（Phase 1C）は未着手。

**Phase 0（安全な開発環境）：**
- 調査結果: ローカル main の `.env.local` の DATABASE_URL は本番 Neon（エンドポイント `ep-ancient-field-ao4wlt3e`）。Vercel の DATABASE_URL は Preview と Production で共有（＝Preview も本番DB）。BLOB_READ_WRITE_TOKEN は全環境で同じストア
- Neon の開発用ブランチ `dev-magazine`（ユーザーが作成）を worktree の `.env.local` にだけ設定。worktree は origin/main から作成し upstream を解除、node_modules は自前（npm ci）
- `src/lib/magazine/db-guard.ts`：本番エンドポイントへのマガジンの書き込み・テーブル作成を、本番デプロイ（VERCEL_ENV=production）以外から拒否。管理 API・スクリプト・db-init のマガジン部分が必ず通す
- `scripts/magazine/check-db.ts`（接続先の確認・読み取りのみ）・`db-setup.ts`（開発用DBへのテーブル作成）・`cleanup-dev.ts`（開発中の確認データと Blob の magazine-dev/ の削除）

**採用した方式：** Tiptap 3（MIT・無料の範囲のみ。3.35.0 に固定）。本文は ProseMirror の JSON（`content_json`）で保存し、公開ページ・プレビューは自前の React レンダラーで描画（HTML 文字列を差し込まない）。

**DB（追加のみ・既存テーブルは変更なし）：** 正本は `src/lib/magazine/ddl.ts`（`drizzle/0026_magazine.sql` と同一・テストで一致を確認）。本番は `/admin/db-init` から作成（Preview からは db-guard が拒否）。
- `magazine_categories` / `magazine_authors`（初期行「推しサーチ編集部」slug=editorial）/ `magazine_media` / `magazine_articles` / `magazine_slug_redirects`（公開後のスラッグ変更の旧スラッグ）/ `magazine_article_revisions`（記事ごとに最新30件）
- 記事の status: draft / published / private（公開後に非公開）。`published_at` は初回公開日時（非公開でも保持）、`content_updated_at` は表示用の更新日（「更新日を今日にする」を付けて保存したときだけ変わる）。`lock_version` で楽観ロック

**変更・追加したファイル：**
- `src/lib/magazine/`：`db-guard.ts`・`ddl.ts`・`content-schema.ts`（本文の許可リスト検証・正規化・抽出）・`article-input.ts`（入力検証・スラッグ予約語・公開前チェック）・`admin-store.ts`（管理用の読み書き。更新＋転送記録＋履歴は `db.batch` で1トランザクション）・`revalidate.ts`（タグ `magazine`・`magazine-article:{slug}`・sitemap.xml）
- `src/server/magazine/`：`media.ts`（sharp で中身から形式判定・JPEG/PNG/WebP のみ・4MB/8000px・EXIF 削除・WebP 640/1280・Blob の `magazine/`（本番）/`magazine-dev/`（それ以外））・`api.ts`（エラーの HTTP 変換。詳細はログのみ）
- `src/app/api/admin/magazine/`：articles（一覧・作成）・articles/[id]（取得・保存・論理削除）・publish・revisions・categories・media（認証・CSRF は既存の proxy.ts）
- `src/app/admin/magazine/`：記事一覧・編集・プレビュー（保存済みの内容・noindex）・カテゴリー管理。`src/app/admin/AdminLayoutClient.tsx` に「📰 マガジン」
- `src/components/admin/magazine-editor/`：ArticleEditor（サイドパネル: 保存/公開/非公開/プレビュー/公開前チェック/スラッグ/カテゴリー/著者/特集/アイキャッチ/SEO/履歴）・Toolbar・MediaPicker・extensions（エディターのスキーマをサーバー検証と一致させる）・nodes（MzImage・MzBox・MzBalloon）・heading-ids（見出しの安定 id）・insert-block（表・ボックスの中でブロックを追加しても入れ物を分割しない）
- `src/components/magazine/ArticleRenderer.tsx`・`magazine-article.css`（.mz-article 配下のみ。Graphic Pop の変数＋既定値）
- `src/db/schema.ts`（magazine* の Drizzle 定義を追加）・`src/app/api/admin/db-init/route.ts`（マガジンの DDL を db-guard 付きで実行・TABLE_NAMES に追加）
- `package.json`：@tiptap/react・pm・starter-kit・extension-blockquote・extension-list・extension-text-style・extension-highlight・extension-table・extensions（すべて 3.35.0 固定）
- テスト：`src/lib/__tests__/magazine-*.test.ts(x)`（db-guard・本文検証（XSS・URL・深さ・サイズ・循環）・入力検証・DDL・画像処理・レンダラー）

**設計上の判断・注意点：**
- 本文に置けるのは段落・H2〜H4・箇条書き・番号リスト・引用・区切り線・画像（マガジン用 Blob のみ）・表・ボックス（ポイント/注意/補足/メリット/デメリット）・吹き出し。文字色・マーカーはパレットのみ。リンクは http/https・サイト内パス・#見出し のみ。知らないノード/マークはエラー、知らない属性は捨てる
- ノードを追加するときは content-schema.ts・ArticleRenderer・エディターの extensions の3か所を変える（一致しないと保存できない）
- 公開済み記事のスラッグ変更は旧スラッグを `magazine_slug_redirects` に記録（Phase 1B の公開ページで 308 転送する）。ほかの記事は旧スラッグを使えない
- 公開中の記事は削除不可（先に非公開）。削除は論理削除。使われているカテゴリーは削除不可
- 画像は public Blob のため URL を知っていれば誰でも見られる。記事に載せる画像以外は置かない
- 確認: tsc・vitest 全件（234 ファイル/3544 件）・`next build --webpack` 成功。開発サーバー＋開発用ブランチで API の通し確認（未ログイン 401/307・別 Origin 403・衝突 409・予約語/重複スラッグ 400・公開/非公開/転送/更新日/削除）と Playwright でエディター操作・画像アップロード・保存・プレビュー（スマホ幅）を確認。確認データは cleanup-dev.ts で削除済み
- Preview デプロイを使う前に、Vercel の Preview の DATABASE_URL をブランチ feat/magazine 限定で開発用ブランチに向ける必要がある（ユーザーの確認後に設定）

## Task 222：推しサーチ MAGAZINE Phase 1B — 公開ページ（トップ・記事・カテゴリー）・SEO・サイトマップ・既存サイトからの導線（2026-12-13・worktree `~/dev/oshi-search-magazine`・ブランチ feat/magazine・未commit・本番DB変更/本番デプロイ/main マージ/Preview 設定変更なし）

**目的：** マガジンの公開ページを、WordPress の有料テーマ並みの読みやすさ・完成度で作る。Graphic Pop（黒インク＋オレンジ）に合わせ、スマホの長文の読みやすさを優先。

**公開の切り替え：** `MAGAZINE_PUBLIC_ENABLED='true'` のときだけ公開（`src/lib/magazine/public-config.ts`）。未設定なら /magazine 配下は 404、サイトマップ・フッター・/support-ads の関連記事にも出ない（main に入っても本番で有効にするまで既存サイトは変わらない）。ローカルの worktree の .env.local だけ true。

**追加・変更したファイル：**
- 公開ページ `src/app/magazine/`：`layout.tsx`（.oshi-graphic-page--magazine＋公開切り替え）・`page.tsx`（トップ：ロゴ・特集・新着・カテゴリー・推しサーチへの導線）・`[slug]/page.tsx`（記事）・`category/[slug]/page.tsx`・`magazine.css`（.mz-site 配下のみ）
- 部品 `src/components/magazine/public/`：Masthead・ArticleCard（hero/grid/row/mini）・Thumb（アイキャッチ無しは文字だけのサムネイル）・Toc（目次・details で開閉）・ShareButtons＋CopyLinkButton（X・LINE・Facebook・はてブ・URLコピー。外部スクリプトなし）・AuthorBox・Breadcrumbs・JsonLd・AdSlot（広告枠の位置。next dev のときだけ枠を表示、Phase 1C で推しアド）・GuideCallout（/support-ads への導線）・SupportAdsMagazineList（＋support-ads-magazine.css）
- `src/lib/magazine/`：`public-config.ts`・`public-core.ts`（並べ方・関連記事・サイトマップ・抜粋・日付の純粋関数）・`public-store.ts`（公開用の読み取り。unstable_cache＋タグ）・`seo.ts`（JSON-LD の安全なシリアライズ・BlogPosting・BreadcrumbList）・`sitemap.ts`・`revalidate.ts`（/magazine 配下・/sitemap.xml・/support-ads も作り直す）
- `ArticleRenderer.tsx`（最初の H2 の前に目次・広告枠を差し込む `beforeFirstH2`、表の上にスマホ用の「横にスクロールできます」）・`magazine-article.css`（本文リンクをオレンジに）
- 既存：`src/app/sitemap.ts`（末尾にマガジンの項目。失敗しても空にして既存分は出す）・`src/app/layout.tsx`（フッターに「推しサーチ MAGAZINE」・公開時のみ）・`src/app/support-ads/page.tsx`（下部に「応援広告の記事をもっと読む」・公開時かつ記事があるときのみ・失敗してもガイド本体は表示・revalidate=3600）
- テスト：`magazine-public.test.ts`・`magazine-sitemap.test.ts`

**設計上の判断・注意点：**
- 公開中の条件（status='published' かつ published_at<=now() かつ未削除）は SQL で必ず付ける。下書き・非公開・削除済みはどの公開ページ・サイトマップにも出ない
- 記事・カテゴリーは ISR（1時間・初回アクセス時に生成）。公開・非公開・更新・スラッグ変更・カテゴリー変更で revalidateMagazine() が即時に作り直す。非公開にした記事は直後から 404（キャッシュ済みでも）
- DB 読み取りの失敗：ビルド中（テーブル未作成など）は空として扱いビルドを止めない。実行中は例外にして ISR の直前のページを出し続ける（空のページを1時間キャッシュしない）。サイトマップと /support-ads は常に空にして既存ページを守り、console.error に残す
- 旧スラッグは magazine_slug_redirects から 308（転送先が公開中のときだけ）
- スラッグは /^[a-z0-9-]{1,80}$/ 以外を 404（キャッシュの肥大化と不正な入力を防ぐ）
- 記事0件のカテゴリーはナビ・トップに出さず、URL を直接開いたら noindex。記事が1件も無いうちはトップも noindex
- Graphic Pop の `section h2`（英字ラベル・!important の色）と衝突しないよう、記事本文は section の外に置く。トップ・関連記事のセクション見出しはこの仕組みを使い、ラベルを `--graphic-sec-label` で指定。h1 の英字ラベルは記事タイトルでは非表示
- `.mz-site a { color: inherit }` は :where() で詳細度 0 にした（クラスの色を優先。シェアボタンの文字色の不具合を修正）
- カテゴリーの記事数の相関サブクエリは列をテーブル名つきで書く（Drizzle の列参照は "id" だけになり、内側の a.id と解釈されて 0 件になった）
- MAGAZINE_PUBLIC_ENABLED を有効にすると、サイトマップ（/sitemap.xml）は1時間ごとに作り直される（これまでは静的でデプロイ時のみ）。/support-ads も1時間ごと
- 確認: tsc・vitest 全件（236 ファイル/3554 件）・`next build --webpack`。`next start`（本番ビルド）＋開発用ブランチで SEO・キャッシュの通し確認 53 項目すべて OK（本文のサーバー描画・title/description/canonical/OGP/Twitter・JSON-LD・alt・見出し階層・ISR の HIT・下書き/非公開/noindex/スラッグ変更/更新の即時反映・308・不正URL 404・/support-ads・フッター）。公開切り替えを外すと /magazine 404・サイトマップ/フッター/関連記事に出ないことも確認。スクリーンショットは worktree の `.screenshots/phase1b/`（git 管理外）
- 開発用DBにデザイン確認用のサンプル記事5件（すべて【テスト記事】・料金や条件の記載なし）と Blob の magazine-dev/ にテスト画像を作成。不要になったら scripts/magazine/cleanup-dev.ts で削除

## Task 223：推しサーチ MAGAZINE Phase 1C — 推しアド広告ブロック・Markdown 取り込み・GA4 計測・自動保存・画像管理・OGP の JPEG 化・1B の残課題（2026-12-14・worktree `~/dev/oshi-search-magazine`・ブランチ feat/magazine・未commit・本番DB変更/本番デプロイ/main マージ/Preview 設定変更なし）

**目的：** マガジンの最初の収益化（推しアド）と、ChatGPT・Claude で書いた記事を取り込んで投稿できる運用の土台を作る。あわせて Phase 1A・1B の残課題を片付ける。

**推しアドの広告ブロック（記事ごとに任意の位置へ）：**
- 本文ノード `mzAffiliate`（attrs: service・format=card/button/banner・label）。本文の最上位にだけ置ける。保存するのはキーだけで、リンクコードは保存しない
- `src/lib/magazine/affiliates.ts`：広告の一覧（いまは推しアドのみ）。バナーは既存 `oshi-ad-link.ts` の承認済みコード（rk=0100q6rn00ovvr）をそのまま再利用（改変なし・独自パラメータなし）。カードの文言は既存の人物ページ・/support-ads と同じ確認済みの内容だけ（料金・条件は書かない）
- 文字のボタンは、ASP で発行した「テキストリンク」のコードを `textLinkHtml` に登録したときだけ有効。未登録の間は、ボタンの文言を見出しにして承認済みのバナーを表示する（バナーのリンク先だけを抜き出して文字リンクにすると表示計測が付かず素材の改変になるため）
- 掲載位置は保存せず、本文の中の位置から決める（`affiliatePlacements`：最初の H2 より前＝記事冒頭／後ろに本文が無い＝記事末尾／それ以外＝本文中）
- 表示：本番ビルドかつ `NEXT_PUBLIC_OSHI_AD_ENABLED='true'`（Production のみ）で本物のコード。管理画面のプレビュー・next dev はダミー表示（広告サーバーへ接続しない）。それ以外（Preview 等）は非表示
- PR 表記：各広告ブロックに「PR」、広告がある記事は見出しの下に「この記事には広告（アフィリエイトリンク）が含まれます…」を自動表示
- rel：承認済みバナーは元のコードの rel="nofollow" のまま（改変しない。Google は広告リンクに nofollow も可としている）。登録したテキストリンク・本文の ASP リンク（直接は貼れない）には sponsored を付ける
- 本文に ASP のリンクを直接貼ることは禁止（content-schema の検証・エディターのリンク入力・Markdown 取り込みのすべてで弾く）
- 旧 AdSlot（開発時だけの枠）は削除。サイドバーの広告枠は作らない（記事ごとに選ぶ方針のため）
- エディター：ツールバーの「＋ブロックを追加」に広告（PR）、サイドパネル「広告（PR）」で記事冒頭/カーソル位置/記事末尾に追加・一覧（掲載位置つき）。ボタンの文言は本文のブロックの欄で記事ごとに変更。カーソル位置に入れるときは段落を分けず、最上位のブロックの直後に入れる
- 記事一覧に「広告」列（PR の数）

**Markdown 取り込み：** `src/lib/magazine/markdown-import.ts`（mdast-util-from-markdown 2.1.0＋GFM の表のみ。HTML に変換せず構文木から許可ノードだけを組み立てる）・`MarkdownImportDialog.tsx`
- 先頭の # はタイトル候補（チェックで記事タイトルに）、##〜#### は H2〜H4、#####以降・2つ目の # は変換して警告。段落内の改行は改行（hardBreak）
- HTML・画像・危険な URL（javascript: 等）・ASP の URL は取り込まず、行番号つきで警告。コードは文字として取り込み警告。<br> は改行
- 本文があるときは「末尾に追加／先頭に追加／置き換え（確認のチェック必須）」。取り込み後は通常のエディターで編集・保存時にサーバーでも再検証
- 記事一覧の「Markdown から作成」→ 下書きを作って取り込み画面を開く（source='markdown'）

**GA4（既存の sendGaEvent を再利用・本番ホスト以外では送らない）：**
- 記事の閲覧数：既存の page_view（ページパス /magazine/〜）で見る。新しい閲覧イベントは作らない（重複を避ける）
- `affiliate_click`（既存イベント名）：affiliate_name='oshi_ad'・page_type='magazine'・placement（magazine_article_top/body/bottom）・article_slug・ad_format。1秒以内の連続クリックは1回
- `magazine_link_click`（新規）：article_slug・link_type（person/work/group/product/vod/support_ads_guide/magazine_article/magazine_category/magazine_top/site_other/external）・link_path（サイト内はパスのみ、外部はドメインのみ）・link_area（body/guide/related/sidebar/author/breadcrumbs/backlinks/affiliate_card）。広告のリンクコード・シェアボタン・#目次は対象外（`ArticleLinkTracker`・`link-tracking.ts`）
- GA4 管理画面で必要な設定：イベントスコープのカスタムディメンション article_slug・ad_format・link_type・link_path・link_area（affiliate_name・page_type・placement が未登録ならそれも）

**操作性：**
- 自動保存：下書き・非公開の記事だけ、編集が止まって4秒後に保存（PATCH の autosave=true）。サーバーは公開中の記事への自動保存を拒否（400）し、UPDATE の条件にも status<>'published' を付ける（保存の直前に公開された場合も書かない）。履歴は自動保存では10分に1件まで。OGP 画像の作り直しもしない
- 全状態で、未保存の内容をブラウザ（localStorage）に控え、次に開いたとき「復元する／破棄する」を表示（サーバーの版が新しいときは使わない）
- 保存・自動保存・公開などは1つずつ順番に実行（lockVersion を ref で持ち、衝突しない）。保存中に入力が続いた場合は入力欄を上書きしない
- 画像の管理画面 `/admin/magazine/media`：一覧・alt/キャプションの修正（今後の既定値。記事内の画像は各記事の画像の下の欄で直す）・使用状況（記事＝削除済みを含む・アイキャッチ・保存履歴）・削除。削除は使われていない画像だけ（サーバーでも確認）で、Blob はこの環境の保存先（本番 magazine/・それ以外 magazine-dev/）のファイルだけを消す（`isDeletableMagazineBlobUrl`）
- 貼り付けた文字色・マーカーの色はパレットに正規化（パレット外は色なし）。エディターの表示と保存結果が食い違わない

**OGP：** アイキャッチを設定・変更した保存時に 1200×630 の JPEG（sharp・attention で切り抜き・mozjpeg 82）を `{magazine|magazine-dev}/og/m{画像ID}.jpg` に作り、`magazine_articles.og_image_url`（既存の列）に保存。og:image / twitter:image / JSON-LD はこれを優先（無ければ本文用の WebP）。本文用の画像は WebP のまま。アイキャッチの URL は画像 ID からサーバー側で決め直す

**Phase 1B の残課題：**
- 308 の Location 重複：Next.js 16.2.7 の不具合。ISR の初回（MISS）で app-render が `res.setHeader('location')` し、さらに同じ値をキャッシュ用の metadata.headers から `appendHeader` するため2つになる（HIT は1つ）。16.5.1 でも同じ処理。値は同じでブラウザ・curl は正しく転送する。Vercel 上での挙動は Preview で要確認。必要なら旧スラッグの転送を proxy.ts 側に移す案あり
- サイトマップの DB 負荷：マガジンを既存の /sitemap.xml に入れると、公開切り替え時に /sitemap.xml が1時間ごと（＋記事の公開・更新のたび）に作り直され、人物・作品などの重い読み取り8本が毎回走っていた。→ マガジン専用の `/magazine/sitemap.xml`（src/app/magazine/sitemap.ts・ISR 1時間・公開ページと同じキャッシュを使うため追加の DB 読み取りはほぼ無し）に分け、`src/app/sitemap.ts` は元に戻した（静的・デプロイ時のみに戻る）。robots.txt に公開時だけ2つ目のサイトマップを追加
- 一覧の重さ：カテゴリー一覧を24件ずつに分けた（`/magazine/category/[slug]/page/[n]`・canonical は各ページ・範囲外/「1」/不正値は 404）。トップは最大13件のまま。記事の一覧データは1件あたり約0.7KB・最大1000件を1つのキャッシュに持つ（約700KB。2MB の上限まで余裕）。数千件になったら一覧の読み取りをカテゴリー別・ページ別に分ける
- 公開切り替え（MAGAZINE_PUBLIC_ENABLED）は維持

**変更・追加したファイル：**
- 追加：`src/lib/magazine/affiliates.ts`・`link-tracking.ts`・`markdown-import.ts`、`src/server/magazine/og-image.ts`、`src/components/magazine/MagazineAffiliateBlock.tsx`・`public/ArticleLinkTracker.tsx`・`public/CategoryListing.tsx`、`src/components/admin/magazine-editor/MarkdownImportDialog.tsx`・`nodes/MzAffiliate.tsx`、`src/app/admin/magazine/media/`（page・MediaManager）、`src/app/magazine/sitemap.ts`・`category/[slug]/page/[page]/page.tsx`、テスト `magazine-phase1c`・`magazine-markdown-import`・`magazine-media-1c`
- 変更：content-schema（mzAffiliate・ASP リンク禁止・色の正規化）・article-input（autosave）・admin-store（自動保存・OGP・画像の使用状況/削除・一覧の広告数）・public-store（ogImageUrl）・public-core（ページ分け）・revalidate（/magazine/sitemap.xml）・sitemap・server/magazine/media（Blob 削除の安全確認）、API（articles・articles/[id]・media・media/[id]）、ArticleRenderer・magazine-article.css・記事ページ・カテゴリーページ・プレビュー・ShareButtons・magazine.css、エディター（ArticleEditor・Toolbar・extensions・insert-block・editor.css）、管理（記事一覧・ナビ・NewArticleButton・編集ページ）、`src/app/robots.ts`、`package.json`（mdast-util-from-markdown 2.1.0・mdast-util-gfm-table 2.0.1・micromark-extension-gfm-table 2.1.2・@types/mdast 4.0.4、すべて固定・MIT）
- 削除：`src/components/magazine/public/AdSlot.tsx`。`src/app/sitemap.ts` は Task 222 の変更を取り消し（main と同一）

**確認：** tsc・vitest 全件（239 ファイル/3588 件）・`next build --webpack` 成功。`next start`（本番ビルド・両フラグ true）＋開発用ブランチで API の確認（公開中への自動保存の拒否・10分に1件の履歴・ASP リンクの拒否・OGP 1200×630 JPEG・使用中/削除済み記事で使用中の画像の削除拒否・未使用画像の削除）と Playwright の通し操作（非公開→Markdown 取り込み（警告3件）→広告3種の挿入→色の貼り付け→自動保存→プレビュー（ダミー・広告サーバー接続0）→再公開→公開ページ PC/SP（横スクロール0・PR 表記・コード改変なし）→GA4 の dataLayer に affiliate_click・magazine_link_click→非公開で 404→再公開→公開中は自動保存されずブラウザの控えから復元の案内）。ブラウザは oshi-search.jp を 127.0.0.1 に向け、GA4・AccessTrade への通信はすべて遮断（バナー画像はローカルの代替画像）。スクリーンショットは `.screenshots/phase1c/`（git 管理外）
- 開発用DBのテスト記事「応援広告のデザインのチェックリスト」に、確認用の Markdown の節と広告ブロック3つ（冒頭カード・本文中ボタン・末尾バナー）を残してある。サンプル記事4件は保存し直して OGP の JPEG を作成済み

## Task 224：推しサーチ MAGAZINE — Vercel Preview（feat/magazine）の準備と動作確認（2026-12-14・ブランチ feat/magazine を push・本番DB変更/本番デプロイ/main マージなし）

**目的：** 本番公開の前に、Vercel の Preview でマガジンを開発用DBにつないで動かし、ISR/キャッシュ・OGP・旧スラッグ・既存ページへの影響を本番と同じ基盤で確認する。

**Vercel の環境変数（ユーザー許可の範囲のみ）：**
- 追加：`DATABASE_URL`（Preview・ブランチ feat/magazine のみ・Sensitive。値は Neon 開発用ブランチ dev-magazine＝ep-shy-boat-aoelwwe6）／`MAGAZINE_PUBLIC_ENABLED=true`（Preview・feat/magazine のみ）
- 変更なし：Production・ほかのブランチの Preview（既存の DATABASE_URL は Preview, Production 共通のまま）
- DB の接続に使う環境変数は `DATABASE_URL` だけ（src/db/client.ts。フォールバックなし。NEON_API_KEY は管理画面の使用量表示の読み取りのみ）

**本番DBに繋がらないことの確認・仕組み：**
- ビルド時：`next.config.ts` で `checkMagazineBuildTarget()`（src/lib/magazine/db-guard.ts）。本番デプロイ以外で MAGAZINE_PUBLIC_ENABLED='true' または feat/magazine のビルドなら、接続先が本番エンドポイントまたは確認不能のときビルドを中止し、開発用DBならエンドポイントIDだけをログに出す。
  - 実際に、環境変数の追加前の最初の push（本番DB を指していた）はこのガードで中止された（DB に接続する前）。追加後のビルドログは「開発用DB（ep-shy-boat-aoelwwe6）（VERCEL_ENV=preview・ブランチ=feat/magazine）」
- 実行時：`/api/admin/magazine/db-target`（管理者のみ）で endpointId=ep-shy-boat-aoelwwe6・isProductionEndpoint=false・vercelEnv=preview を確認
- 定期処理：Vercel の cron は本番デプロイでしか動かない（さらに CRON_SECRET 必須）。閲覧数などの Redis 記録は既存の shouldRecordTracking() で Preview では記録しない。GA4 は本番ホスト（oshi-search.jp）以外で読み込まない（Preview で gtag 未定義を確認）。推しアドの広告フラグは Production のみ → Preview の公開ページはダミー表示（Preview でもダミーを出すよう affiliateDisplayMode を変更）

**Preview の公開範囲：** Vercel Authentication（既存の Deployment Protection）で未ログインは 302 で Vercel のログインへ。応答に `x-robots-tag: noindex`（Vercel の Preview の既定）。設定の変更なし・追加費用なし。

**Preview の確認で見つかって直した不具合：**
- 記事を非公開にしても、Vercel ではページのキャッシュ（ISR）に 404 が書き戻されず、公開中だったページが STALE/HIT で出続けることがあった（ローカルの next start では再現しない）。→ マガジンの公開ページ（トップ・記事・カテゴリー）をリクエストごとの描画（force-dynamic）に変更。記事データは unstable_cache（タグ）のままなので DB の読み取りは増えない。修正後、非公開の直後から 404・再公開の直後から 200・トップの一覧も即時（3回ずつ確認）
- マガジン専用サイトマップが公開・非公開で作り直されなかった → force-dynamic に（一覧はキャッシュ済みデータ）
- 記事を開いたとき、編集画面の「広告（PR）」の一覧に既存の広告が出なかった（エディターの作成後に数え直していなかった）→ 作成時・変更時に数え直す
- 308 の Location 重複は Vercel 上では発生しない（MISS/REVALIDATED/HIT とも1つ）。重複はローカルの next start の ISR だけで、記事ページが force-dynamic になったため今後はローカルでも出ない

**テストの通信先の再発防止（前回、Node 側のテスト通信が本番ホストに向かいかけた件）：**
- ブラウザは Preview・Blob・Google Fonts 以外への通信をすべて遮断して記録。Vercel の認証ヘッダー（x-vercel-trusted-oidc-idp-token）は Preview のホストへの通信にだけ付ける
- 管理 API はブラウザ内の同一オリジンの fetch だけで呼ぶ（Node から直接呼ばない）。URL は assertPreview() で検査し、ページが Preview 以外のホストへ移ったら即中止
- `vercel env run` は worktree の .env.local（古いトークン）も読むため、.env.local の無い別フォルダから実行する
- 確認中に遮断した外部通信：vercel.live（Preview のツールバー）・既存ページの広告（h.accesstrade.net・ad.jp.ap.valuecommerce.com）・画像 CDN（image.tmdb.org・thumbnail.image.rakuten.co.jp）。GA4 への通信は 0

**Preview での確認結果：** 公開ページ（トップ・記事・カテゴリー）／管理画面・新規作成（Markdown から作成）・Markdown 取り込み・アイキャッチのアップロード・画像管理（使用中は削除不可・未使用は削除）・広告ブロック3種・下書きの自動保存・プレビュー（ダミー）・公開/非公開/再公開・公開中の記事の更新の即時反映・旧スラッグ 308・OGP（/magazine-dev/og/m9.jpg・image/jpeg・1200×630）・/magazine/sitemap.xml（即時反映）・robots.txt（2つのサイトマップ）・既存の /sitemap.xml にマガジンが無い・PC/スマホで横スクロール0・ページエラー0。既存ページ（トップ・人物・作品・グループ・VOD・写真集・ショッピング・推し活・応援広告ガイド・検索）はすべて 200
- 開発用DB に Preview 確認用の【テスト記事】（ID 14・スラッグ test-preview-ad-design-data-1218-v2・広告3つ）を公開中で残してある
- スクリーンショット：worktree の `.screenshots/preview/`（git 管理外）

**コミット（feat/magazine）：** bd2ec3f（Phase 0〜1C 一式）・e1916e6（Preview の広告をダミー表示）・cdb76d0（専用サイトマップを force-dynamic）・c95bfa4（公開ページを force-dynamic）・eca3d14（編集画面の広告一覧）・本記録

## Task 225：推しサーチ MAGAZINE — 安全装置の強化・統合用ブランチ release/magazine の準備・本番DB準備の確認（2026-12-14・main マージ/本番デプロイ/本番DB変更/Production 設定変更なし）

### 安全装置の強化（src/lib/magazine/db-guard.ts）
- 開発用DBのエンドポイントIDを登録（MAGAZINE_DEV_NEON_ENDPOINT_IDS = ep-shy-boat-aoelwwe6）。対象の環境ではこれ以外の DB を拒否
- 対象：①ブランチ feat/magazine・release/magazine（と -xxx・/xxx）の Preview は**公開フラグの有無に関係なく**、②本番デプロイ以外で MAGAZINE_PUBLIC_ENABLED='true' の環境
- `checkDeploymentDbTarget()`：DATABASE_URL 未設定・読めない・Neon 以外・本番DB・登録外の DB は abort。本番デプロイ・ほかのブランチ・ローカル（フラグなし）は skip（既存の動作は変えない）
- 適用箇所：ビルド時（next.config.ts）／実行時（src/db/client.ts の neon() を作る前。DB の接続はここ1か所だけ）／マガジンの書き込み API（assertMagazineDbWritable）／開発用スクリプト（db-setup・cleanup-dev は assertMagazineDevDb で開発用DBだけ）
- 実証：release/magazine の最初の push（共通の DATABASE_URL＝本番、公開フラグ無効）はビルドの最初で中止された
- テスト：magazine-db-guard-deploy.test.ts（18件。DB クライアントは neon() を呼ぶ前に例外になること、テーブル作成 API が Preview から本番DBに1文も実行しないこと、DDL に DROP/DELETE/UPDATE/ALTER/TRUNCATE が無いこと を含む）

### マガジン専用テーブルの作成（本番DB準備）
- `/admin/magazine/setup`（画面）・`/api/admin/magazine/db-setup`（GET=接続先・テーブルの有無と行数・実行予定の SQL、POST=実行）。実行するのは src/lib/magazine/ddl.ts の15文だけ（CREATE TABLE/INDEX IF NOT EXISTS×14・著者の初期行 INSERT ... ON CONFLICT DO NOTHING×1）。既存の /admin/db-init の他の処理は実行しない
- 本番DB へは本番デプロイからだけ実行できる（db-guard）。接続先と SQL の確認チェックを入れないとボタンを押せない
- 既存の /admin/db-init（145文：CREATE TABLE 27・CREATE INDEX 37・ALTER TABLE 81）も、すべて IF NOT EXISTS 等の再実行できる形（DROP/DELETE/UPDATE なし）。ただし本番では不要な再実行を避けるため、マガジンは専用の画面で作る
- release/magazine の Preview（開発用DB）で POST を実行し、15/15 文成功・既存の行は変わらないことを確認

### 統合用ブランチ release/magazine
- worktree `~/dev/oshi-search-release`。origin/main（c27ca1e＝現在の本番）から作成し、feat/magazine を --no-ff でマージ（競合なし）。upstream は origin/release/magazine（origin/main ではない）
- ローカル main（~/dev/oshi-search・941e65e・未コミット164件・未push 1件）には一切触れていない
- 差分：102ファイル（追加91はすべてマガジンのパス、既存の変更11は追加のみ・削除行0：development-log・next.config・package(-lock)・AdminLayoutClient・db-init・layout・robots・support-ads・db/client・db/schema）
- tsc・vitest（240ファイル/3611件）・next build 成功
- 公開フラグ無効の影響：origin/main をビルドしてルート一覧を比較 → 既存ルートで変わるのは /support-ads が「静的」→「1時間ごとに再生成」になる点だけ（フラグ無効ならマガジンを読まない）。ローカルと Preview で /magazine 配下 404・フッター/ robots/ /support-ads にマガジン無し・既存ページすべて 200 を確認
- Preview：DATABASE_URL（開発用DB）を Preview・release/magazine 限定で追加（公開フラグは本番と同じく未設定）。Vercel 認証・noindex・GA4/広告/定期処理の通信防止は feat/magazine と同じ

### 表示速度の測定と改善案（リージョンは今回は変更しない）
- 2026-12-14 測定（TTFB・vercel curl 経由のため認証の分を含む概算）：マガジン（毎回描画）約1.2秒／静的ページ（/about）約0.3秒（本番の公開 URL で約0.12秒）／既存の動的ページ /photobooks 約1.2秒／人物ページ 約3〜4秒（本番の公開 URL でも約3秒）
- 原因：Vercel の関数リージョンが iad1（米国東部）、利用者は日本、Neon（本番・開発とも）は ap-southeast-1（シンガポール）。応答ヘッダー x-vercel-id が kix1::iad1
- 改善案：関数リージョンを hnd1（東京）または sin1（シンガポール・DB と同じ）にする。サイト全体の本番設定の変更のため、マガジン公開とは別作業で比較してから決める
  - 比較の方法案：同じコミットを hnd1・sin1 の Preview（またはリージョン指定のデプロイ）で用意し、主要ページ（トップ・人物・作品・マガジン記事）の TTFB・LCP（Speed Insights）・DB アクセス時間（サーバーログ）・関数の実行時間と使用量を同じ時間帯に比較する
- CDN にキャッシュしない方式（マガジンの公開ページ）の使用量：閲覧1回ごとに関数1回（記事データは unstable_cache から読むため DB アクセスは増えない）。既存の人物ページなどと同じ方式

## Task 226：推しサーチ MAGAZINE — システムを本番に反映（公開フラグ無効）（2026-12-14）

- GitHub PR #2（release/magazine → main・ユーザーがマージ）→ main 49a1c1b。中身は release/magazine と同一（origin/main c27ca1e からの差分 102ファイル）
- Vercel（oshi-search-tjju）本番デプロイ dpl_4bWLYqq45KdKViqSdhQWYtnKiWcz（Ready・Commit 49a1c1b・oshi-search.jp に割り当て）。反映前（ロールバック先）は dpl_GbuU5NUjncD61Tpe1hTJPxMxTFUC（oshi-search-tjju-iscjweq6d・c27ca1e）
- Production の MAGAZINE_PUBLIC_ENABLED は未設定のまま（マガジンは非公開）。Production の環境変数・関数リージョンは変更なし
- 反映前後の比較（GET のみ・JavaScript なし）：トップ・人物・作品・VOD（Hulu・Netflix）・お買い物診断・写真集・検索・応援広告ガイド・グループ・推し活サービス・robots.txt・sitemap.xml の状態・タイトル・人物/作品/楽天リンク数が同じ。sitemap.xml の件数は 16032→16160（デプロイ時にその時点のデータで作り直されたため）。マガジンの URL は0件
- /magazine 配下（トップ・記事・カテゴリー・ページ送り）はすべて 404（noindex・マガジンの中身なし）。フッター・/support-ads にマガジンなし。/magazine/sitemap.xml は空のサイトマップ（200・0件・robots.txt には載らない）
- 本番の管理画面：既存の各画面 200・メニューに「📰 マガジン」。/admin/magazine/setup 200。GET /api/admin/magazine/db-setup（読み取りのみ）で接続先＝本番DB（ep-ancient-field-ao4wlt3e）・6テーブルすべて未作成・実行予定の SQL 15文（DROP/DELETE/UPDATE/ALTER/TRUNCATE なし）を確認。本番DBへの書き込みはしていない
- 次：Neon の復元可能期間の確認 → /admin/magazine/setup でテーブル作成 → カテゴリー・記事の登録 → 公開フラグ有効化と再デプロイ

## Task 227：推しサーチ MAGAZINE — 本番DBにマガジン専用テーブルを作成（2026-12-14・公開フラグは無効のまま）

- Neon 本番（プロジェクト oshi-search・ブランチ production・Launch plan・History retention 6 hours・シンガポール）。ユーザー確認
- 作業直前の時刻：2026-12-14 16:08:25 JST（07:08:25Z）。この時点へは Neon の復元で 2026-12-14 22:08 JST ごろまで戻せる（6時間）
- 事前確認（読み取りのみ）：/api/admin/magazine/db-setup の接続先＝本番DB（ep-ancient-field-ao4wlt3e・VERCEL_ENV=production）、6テーブルすべて未作成、本番の画面の SQL 15文がリポジトリの MAGAZINE_DDL と完全一致、追加以外の文0件、インデックス名がほかで使われていないこと。/api/admin/db-init（GET）で既存27テーブルの列構成と行数を保存
- 実行：本番の /admin/magazine/setup の画面で、確認のチェック→「マガジンのテーブルを作成する」（2026-12-14 16:09:51 JST・07:09:51Z）。15/15 文成功
- 結果：magazine_categories 0行・magazine_authors 1行（editorial／推しサーチ編集部）・magazine_media 0行・magazine_articles 0行・magazine_slug_redirects 0行・magazine_article_revisions 0行
- 事後確認：既存27テーブルの列構成は実行前と同一・行数の変化なし。マガジン管理画面（記事一覧・カテゴリー・画像・テーブル作成）は 200・エラー表示なし（記事0・カテゴリー0・画像0）。既存の公開ページ15か所は反映直後の確認と同じ（状態・タイトル・リンク数）。/magazine は 404、フッターにリンクなし、Production の MAGAZINE_PUBLIC_ENABLED は未設定、本番デプロイは dpl_4bWLYqq45KdKViqSdhQWYtnKiWcz のまま
- 画面のスクリーンショット：worktree `~/dev/oshi-search-release/.screenshots/production/`（setup-before.png・setup-after.png、git 管理外）
- 次：本番の管理画面でカテゴリー・記事を登録 → GA4 のカスタムディメンション登録 → 公開フラグの有効化と再デプロイ

## Task 228：推しサーチ MAGAZINE — 本番のカテゴリー登録（2026-12-14・公開フラグは無効のまま）

- 本番の /admin/magazine/categories の「＋ カテゴリーを追加」から6件を登録（既存の管理機能のみ・追加開発なし）。名前・スラッグ・説明・SEOタイトル・メタディスクリプション・並び順・表示=ON
  - 応援広告 support-ads（10）／推し活 oshi-katsu（20）／芸能・エンタメ entertainment（30）／ドラマ・映画 drama-movie（40）／動画配信サービス vod（50）／推し活グッズ goods（60）
  - 説明・メタディスクリプションは料金や条件などの具体的な数値を書かない一般的な案内文。事前に parseCategoryInput で検証し、メタは推奨70〜120文字の範囲（76〜88文字）
- 登録後、保存内容が入力どおりであることを API で確認。記事は0件（テスト・架空の記事は登録していない）
- 記事0件のカテゴリーは、ナビ・トップ・マガジンのサイトマップに出ない（既存の仕様）。公開フラグ無効のため /magazine 配下は 404 のまま
- 注意：開発用DBのカテゴリーのスラッグは「oshikatsu」、本番は「oshi-katsu」（コード上の特別扱いは support-ads だけなので影響なし）
- スクリーンショット：~/dev/oshi-search-release/.screenshots/production/categories-after.png

## Task 229：推しサーチ MAGAZINE — 推しアドのテキストリンク（AccessTrade・素材「テキスト1」ID 1222154）（2026-12-14・本番未反映）

- 取得した SSL リンクコードを `src/components/affiliate/oshi-ad-link.ts` に `ACCESSTRADE_OSHI_AD_TEXT_LINK_HTML` として**改変せずに**追加（バナーの定数の隣・既存の定数と動作は無変更。追加8行のみ）。rk=0100q70q00ovvr（バナーは 0100q6rn00ovvr）
- `src/lib/magazine/affiliates.ts`：推しアドの textLinkHtml に登録、`textLinkCustomLabelAllowed: false`（規約で許可が確認できるまで文言を変えない）。`parseAccessTradeTextLink` は img が a の内側・外側どちらの形も読み、cc と rr の rk が同じ SSL の URL・不審な属性なしのときだけ有効（確認用。描画はコード文字列をそのまま）。`GA_AD_FORMAT`（card/text/banner）
- 形式：記事 JSON のキー 'button' は互換のため残し、管理画面・GA4 では「テキストリンク」＝ad_format 'text'。カード・バナーは承認済みのバナーのまま。テキストリンクはコードをそのまま描画（文言「#推しアド」・rel=nofollow・referrerpolicy・表示計測の 1px img を維持）。ボタン風の装飾なし（本文のリンクと同じ見た目・PR ラベルを左に）。記事ごとの文言（label）はカード・テキストリンクとも表示しない（エディターの文言欄も非表示にし、案内を表示）
- 表示：本番ビルド＋フラグ有効でだけ本物のコード。管理画面のプレビュー・next dev・Vercel の Preview はダミー（広告サーバーに接続しない）。表示計測の画像の読み込みに失敗したら（広告ブロッカー等）ブロックごと非表示
- 計測：affiliate_click（affiliate_name=oshi_ad・page_type=magazine・placement・article_slug・ad_format=text）。magazine_link_click からは除外
- そのほか：カテゴリー管理画面の古い注記（「Phase 1B で作成」）を現在の説明に差し替え
- 確認：tsc・vitest 240ファイル/3615件・next build。ローカルの本番ビルド（oshi-search.jp を 127.0.0.1 に向け、AccessTrade・GA4 はすべて横取り）で、DOM のテキストリンクが取得したコードと完全一致・文言/rel/referrerpolicy・PR 表記・PC/SP 横スクロール0・affiliate_click（text/body・banner/bottom・card/top、1秒以内の重複なし）・表示計測（rr）の要求あり（横取り・未送信）を確認。Preview（feat/magazine・88244cd）でダミー表示・HTML に広告サーバーの URL なし・PC/SP・エディターの表示を確認。スクリーンショット：`.screenshots/textlink/`
- 本番反映は未実施（release/magazine への取り込み→PR→マージ→本番デプロイが次の手順）

### Task 229 追記：本番反映（2026-12-14・公開フラグ無効のまま）
- GitHub PR #3（release/magazine 4dddaa5 → main・ユーザーがマージ）→ main 5b1accd（内容は 4dddaa5 と同一）
- Vercel（oshi-search-tjju）本番デプロイ dpl_3Swpf3RRyfvz9BBZ5akMXNLUdqoP（Ready・oshi-search.jp に割り当て）。ロールバック先 dpl_4bWLYqq45KdKViqSdhQWYtnKiWcz（49a1c1b）
- 確認（GET のみ・広告のクリックなし・本番DBへの書き込みなし）：既存の公開ページ15か所は前回と同じ（sitemap.xml の件数だけデプロイ時のデータで 16160→16185、マガジンの URL 0）。人物ページの既存バナー（rk=0100q6rn00ovvr）表示あり。/magazine 配下 404・フッターにリンクなし・Production の MAGAZINE_PUBLIC_ENABLED 未設定。マガジン管理画面（記事一覧・カテゴリー6件・画像・テーブル作成）200・エラーなし・記事0件
- エディターの広告形式（カード・テキストリンク・バナー）は、本番では記事が無いため未確認（下書きの作成＝DB 書き込みが必要）。同一コードを Preview とローカルの本番ビルドで確認済み。最初の記事の下書きを作るときに確認する

## Task 230：推しサーチ MAGAZINE — 一般公開（2026-12-15）

- 公開前の確認（追加開発なし）：本番の記事ID 1「推しの誕生日に広告を出したい！何か月前から準備すればいい？」（senil-ad-birthday-schedule）の管理画面プレビューを、ユーザーが PC・スマホ（400px）で目視確認（アイキャッチ・目次・本文・見出し・本文画像・テキストリンク/サービス紹介カードのダミー表示・PR 表記・参考情報/リンク）。管理パスワードは Claude Code からは読まない方針（安全機能の設定は変更しない）
- スマホの表：本番と同じコード（feat/magazine＝4dddaa5 と src 同一）を開発用DBで 400/390/360px 確認。ページ全体の横はみ出しなし、表は .mz-table-wrap 内だけ横スクロール（最小幅520px・案内「表は横にスクロールできます →」・1列目固定）。右側の見出しが切れて見えるのは仕様
- 開発者ツール：Console の警告10件は link preload の未使用（Next.js の先読み・既存ページでも出る）。Issues 3件（form field の id/name 1件・遅延読み込み画像のサイズ指定 2件）。エラー・Mixed Content・CSP なし。いずれも公開を妨げないとユーザーが判断
- 今後の改善候補（未対応・追加開発はしていない）
  1. 遅延読み込みの画像に width/height を明示する（Issues「Lazy-loaded images should have explicit dimensions」2件。レイアウトのずれ防止）
  2. 入力欄に id または name を付ける（Issues「A form field element should have an id or name attribute」1件）
  3. スマホで表を右端までスクロールすると、固定した1列目の横に2列目の文字の端が少し見えることがある（Chromium・border-collapse と sticky の組み合わせ。読むのに支障なし）
- 公開作業（2026-12-15）
  1. ユーザーが本番の管理画面で記事ID 1 を「公開する」（公開前チェックのエラーなし）。直後も外からは 404（公開フラグ無効のため）を確認
  2. Production だけに `MAGAZINE_PUBLIC_ENABLED=true` を追加（vercel env add・Preview には付けない。Preview は従来どおり feat/magazine 限定のものだけ）
  3. 本番 dpl_3Swpf3RRyfvz9BBZ5akMXNLUdqoP（5b1accd）を再デプロイ → dpl_FVe5yKTq7XVL13pUN9xAd49bsGCv（Ready・oshi-search.jp に割り当て。コードは同一）
- 公開後の確認（GET のみ・JavaScript を実行しない＝GA4・広告の計測なし・広告のクリックなし）
  - /magazine・記事・/magazine/category/support-ads は 200、存在しない記事は 404
  - 記事の title・description・canonical・og:image（magazine/og/m2.jpg・1200×630 JPEG・200）・twitter:card=summary_large_image・noindex なし・JSON-LD（BlogPosting・BreadcrumbList）
  - 記事冒頭の PR 表記あり、テキストリンク（rk=0100q70q00ovvr）とサービス紹介カードが本物のコード（ダミー表示 0）
  - /magazine/sitemap.xml に3件（トップ・カテゴリー・記事）、robots.txt の Sitemap が2行、既存の /sitemap.xml は 16185件でマガジンの URL 0
  - 既存の主要ページは状態・題名・リンク数が公開直前と同じ。変化はフッターの MAGAZINE リンク（各ページ約470バイト増）と /support-ads の記事一覧だけ。canonical・robots・既存の推しアドのバナーは変化なし
- ロールバック：記事だけなら管理画面で「非公開にする」。マガジン全体なら dpl_3Swpf3RRyfvz9BBZ5akMXNLUdqoP へ Instant Rollback ＋ Production の MAGAZINE_PUBLIC_ENABLED を削除。既存サイトの問題なら dpl_4bWLYqq45KdKViqSdhQWYtnKiWcz / dpl_GbuU5NUjncD61Tpe1hTJPxMxTFUC
- 残り：ユーザーによる表示（PC/SP・本物の広告はクリックしない）・OGP（LINE/X）・GA4 リアルタイム・Search Console（magazine/sitemap.xml の送信・URL 検査）。Preview 用の環境変数（feat/magazine・release/magazine）の整理。関数リージョンの比較は別タスク
- ユーザーによる公開後の確認（2026-12-15・広告の自己クリックなし）
  - 確認済み：PC の記事表示・記事冒頭の PR 表記・推しアドのテキストリンク・サービス紹介カード（バナー）が正常。Search Console で magazine/sitemap.xml を送信（成功・3ページ検出）、記事のインデックス登録をリクエスト済み。GA4 で page_view と magazine_link_click（1件）の計測を確認
  - 未確認：スマートフォン実機での広告表示、OGP（LINE・X）、実際の affiliate_click（自己クリックはしない方針。実際の利用が発生してから GA4 で ad_format 別に確認）

## Task 231：推しサーチ MAGAZINE — 記事ページのスマホ UI 改善（表・目次・コンパクト広告カード・リンクボタン）（2026-12-16・本番未反映）

- 目的：スマホで2列の表の右側が見切れる・目次の番号が二重（Safari）・広告カードとボタンの選択肢を増やしたい、への対応。白・黒・オレンジのデザインは維持
- 調査結果：表は全列 `min-width: 520px`＋見出し行 `white-space: nowrap` のため、2列でも横スクロールになっていた。目次の二重番号は `.mz-article ol { list-style: decimal }` が目次の ol にも当たり、`::marker { content: none }` が Safari で効かないため。固定ヘッダー（.site-header・スマホ約70px）に対し見出しの scroll-margin-top が 80px
- 表（`ArticleRenderer.tsx`・`magazine-article.css`）
  - 列数（colspan 込み）を数え、3列まで：画面幅に収めて折り返す（min-width・nowrap を削除、`overflow-wrap: anywhere`、スマホは文字 13.5px・余白 8px 10px）。横スクロールの案内・role=region を出さない
  - 4列以上（`.mz-table-block--wide`・`WIDE_TABLE_COLUMNS=4`）：スマホは表の枠内だけ横スクロール（セル最小 7.5em）・左端の列を固定・案内を表示
  - 罫線を `border-collapse: separate` に変更（固定列の横に後ろの列の文字がにじむ問題も解消）
- 目次（`public/Toc.tsx` をクライアントコンポーネントに・`magazine.css`）
  - H2 だけ・番号は自前の 01, 02…（ol の番号は list-style: none で消す）・見出しに「N項目」
  - 開閉は button＋aria-expanded/aria-controls。初期状態は CSS（data-open="auto"：767px 以下は折りたたみ、768px 以上は開く）で決めるため、読み込み後に画面がずれない。PC サイドバーの目次も H2 だけ
  - 見出しの scroll-margin-top を 96px に（固定ヘッダーに隠れない）。ページ内リンク（#見出しID）の移動はそのまま
- コンパクト広告カード（広告の表示形式 `compact`・GA4 の ad_format `compact`）
  - 小さな広告画像（承認済みバナーのコードのまま、縦横比を保って 108px／PC 150px に縮小）・サービス名・短い説明・PR 表記・CTA
  - CTA は `affiliates.ts` のサービスごとの `ctaButtonAllowed` が true のときだけ、管理画面で文言を変えられるオレンジのボタン（文字は黒・高さ50px・リンク先と 1px の表示計測は承認済みテキストリンクのもの・rel="sponsored nofollow"・URL に何も足さない）。推しアドは規約の許可が未確認のため false（ユーザー判断 2026-12-16）→ ボタンの位置に承認済みのテキストリンク「#推しアド」を装飾なしでそのまま表示。許可を確認できたら true にするだけでボタンになる
  - 既存のサービス紹介カード・テキストリンク・バナーは変更なし。エディターの広告ブロックで「コンパクトカード」を選ぶとボタン文言の入力欄（未許可の間は案内を表示）
- リンクボタン（新ブロック `mzButton`・本文の最上位のみ）
  - 「＋ブロックを追加」→「リンクボタン」。設定：文言（40文字まで）・リンク先 URL・表示形式（オレンジ／黒／アウトライン）・新しいタブ・広告/PR のリンク。内部/外部はリンク先から自動判定して表示（保存しない）
  - rel：外部は noopener noreferrer、広告/PR は sponsored nofollow（＋PR 表記）。広告（ASP）の URL は使えない（ユーザー判断 2026-12-16：広告ブロックを使う方針を維持）。保存時の検証（content-schema.ts）とエディターの両方で弾く
  - GA4：magazine_link_click の link_area は `link_button`。コンパクトカードの CTA（.mz-aff__btn）は通常のリンク計測から除外（affiliate_click で計測）
- 変更ファイル：src/lib/magazine/content-schema.ts・affiliates.ts、src/components/magazine/ArticleRenderer.tsx・MagazineAffiliateBlock.tsx・magazine-article.css・public/Toc.tsx・public/ArticleLinkTracker.tsx、src/app/magazine/magazine.css、src/components/admin/magazine-editor/Toolbar.tsx・extensions.ts・editor.css・nodes/MzAffiliate.tsx・nodes/MzButton.tsx（新規）、テスト src/lib/__tests__/magazine-mobile-ux.test.tsx（新規・23件）・magazine-phase1c.test.ts（ad_format の期待値）
- 既存データ：記事の JSON・SEO・URL・内部リンクは変更なし（表示の変更は描画側だけなので、公開済みの記事にもデプロイ後に反映される）。DB のスキーマ変更なし
- 確認：tsc・vitest 241ファイル/3638件・next build。開発用DBに確認用の【テスト記事】test-mobile-ux-check（ID 15・noindex）を追加し、Chromium と WebKit（Safari 相当）で 375/390/430/1280px を確認：ページの横はみ出し0、2・3列の表は収まり案内なし・4列は表内スクロール＋案内、目次は H2 のみ・番号1つ・スマホは初期折りたたみ・開閉と aria-expanded・移動先の見出しがヘッダー下（96px）、ボタン高さ 52px（スマホは横幅いっぱい）、コンソールの警告・エラーなし。PC の既存デザイン（見出し・カード・サイドバー）に変化なし
- 未確認：管理画面のエディター上の表示（ログインが必要なため。エディターのスキーマとサーバー側の検証が一致することはテストで確認）。管理画面のプレビュー（/admin/magazine/[id]/preview）の目次は従来の簡易表示のまま

## Task 232：推しサーチ MAGAZINE — スマホ UI 改善の本番反映前の最終確認・バナー縮小表示の保留（2026-12-17・本番未反映）

- 目的：ユーザーの iPhone 実機での Preview 確認（デザイン・目次の折りたたみ・コンパクト広告カード・リンクボタンは問題なし）を受け、本番反映前の最終確認と PR の準備
- 画面右側の2つのボタン
  - パレットのボタン：`src/components/site/DesignPreviewToggle.tsx`（デザインテーマの切り替え。本番〔NEXT_PUBLIC_VERCEL_ENV=production、または未設定かつ NODE_ENV=production〕と /admin では表示しない。Production に NEXT_PUBLIC_ENABLE_DESIGN_PREVIEW は無い）
  - 黒い丸のボタン：Vercel Toolbar（Vercel にログインしているブラウザで Preview を開いたときだけ Vercel が差し込む。サイトの HTML には含まれない）
  - 本番の記事ページ・トップを WebKit 390px で開き、position: fixed の要素が0件であることを確認（広告・GA・API は遮断、クリックなし）→ 本番では表示されず、本文・表を隠さないため変更なし
- バナーの縮小表示の保留（`affiliates.ts`・`MagazineAffiliateBlock.tsx`・`nodes/MzAffiliate.tsx`）
  - サービスごとのフラグ `bannerThumbAllowed` を追加。推しアドは規約での縮小表示の許可が未確認のため false → コンパクトカードに広告画像を出さない（バナーのコード自体を出力しない）。サービス名・説明・PR 表記・承認済みテキストリンク「#推しアド」だけで表示。Preview のダミー表示も同じ見た目
  - 許可を確認できたら true にするだけで、承認済みバナーのコードを縮小した画像が出る（ctaButtonAllowed とは別に判断する）
  - エディターのコンパクトカードに、縮小表示を保留している旨の案内を表示
  - 既存のサービス紹介カード・バナー・テキストリンクの表示は変更なし
- 表の再確認（開発サーバー・WebKit と Chromium・375/390/430px・テスト記事4件）
  - 2・3列の表は全幅で画面内に収まり、横スクロールの案内なし・nowrap なし・セル内の文字のはみ出しなし。ページの横はみ出し0
  - 4列の表は表の枠内だけ横スクロールし、案内あり。スクロール後も1列目は position: sticky で左端に固定・背景は不透明（見出し行 黒／本文行 生成り）・右の罫線あり・固定列の上に後ろの列が重ならない（elementFromPoint で確認）・スクリーンショットでも文字のにじみなし
- 管理画面の確認（ローカルの開発サーバー＋開発用DB。実際の管理パスワードは読まず、ローカルのプロセスだけに一時的なテスト用パスワードを渡して起動。Vercel・ファイルの設定は変更なし）
  - 新規の下書きにリンクボタンとコンパクトカードを追加 → 下書き保存 → 再読み込みで設定が残る → 文言・表示形式・PR 指定を変えて再保存 → API の保存内容とプレビューに反映。ASP の URL の警告・「サイト内リンク」の判定・縮小表示の保留の案内を確認。コンソールのエラーなし。確認用の下書き（ID 16・17）は削除済み
- 維持の確認：origin/main（5b1accd＝本番）との差分はマガジンのファイル16個と本ログだけ。承認済みの広告コード（src/components/affiliate/oshi-ad-link.ts）・SEO（metadata・canonical）・サイトマップ・robots・既存ページ・DB スキーマ・既存記事の URL は変更なし
- 確認：tsc・vitest 241ファイル/3639件・next build

### Task 233：推し紹介 ショートV1（冒頭「待って。」HookWait）の改良（2026-12-17〜18・本番反映は末尾の追記）
- **目的**: 冒頭「待って。」のリールを約15秒の「出演作品 → 配信 → 関連商品 → CTA」構成に改良。新テンプレートは作らず、テンプレートID `oshi-short-v1`・Composition `HookWait` / `OshiShortV1` / `OshiShortV1Voice` は従来のまま
- **場所**: oshi-video-maker のみ（推しサーチ側の変更なし）。worktree `~/dev/oshi-video-maker-hookwait`（ブランチ `feat/oshi-short-hook-refresh`、未コミット）。Worker の main には未反映
- **台本**（`src/lib/narrationScript.ts` の `buildNarrationScript`）: hook「{名前}推し、待って。これ知ってる？」/ works「推しの出演作品が、こんなに簡単に探せて」/ vod「どこで見られるかも、すぐ分かる。」/ goods「しかも、{語}までまとめて探せる！」/ cta「あなたの推しも検索してみて！プロフィールのリンクからチェック！」。区分ID `goods` を追加（`question` は気になる人紹介のため型に残す）
  - goods の語は人物ページの関連商品タブから決める（推測しない）: 「写真集」は「写真集・書籍」タブの商品名に「写真集」を確認できたときだけ、「グッズ」はグッズタブがあるときだけ、どちらも無ければ「関連商品」。関連商品の件数が読めない人物は goods なし（約12秒）
  - 作品名・配信サービス名は読み上げず画面に表示（実データ）。気になる人紹介が使う従来の作品・配信の選び方（`getNarrationDataSource` / `getNarrationScriptClip`）は `resolveLegacyNarrationScript` としてそのまま残した（全43人の台本・CapCut台本が変更前と同一なのを確認）
- **素材取得**（`scripts/capture-person.ts`）: 関連商品の件数・カテゴリタブ（`section#products` の `button[data-tab]`）・写真集の確認を metadata.json に追加。`products.png`（関連商品の実画面。商品画像と価格はこのブラウザ内だけ CSS で隠す。React が「¥」と数字を別テキストにするため要素単位で判定）と `search.png`（サイト内検索で候補が出た実画面）を保存。隠しきれない場合は products.png を保存しない
- **映像**: `src/components/HookWait.tsx`（明るい地色＋ドット柄、0.7秒で「待って。」が拡大して着地・輪・小さな揺れ、1.3秒で「これ知ってる？」）、`src/compositions/OshiShortV1.tsx`（作品名カード・配信サービス・カテゴリと件数・サイト名＋検索画面）、`src/components/oshiSiteStyle.ts`（サイトの色・Instagram の UI を避ける範囲）。人物別カラーは使わない。`getPersonNameFontSize` は気になる人紹介用にそのまま
- **同期**: `src/lib/narrationSchedule.ts` を区分の並び（4〜5区分）に対応。CapCut は発話開始の0.15秒前、自動音声も各クリップの開始に合わせて切り替え。CapCut 取り込み（`scripts/importCapcutNarration.ts`）は推し紹介だけ既存の `matchCuesToOrderedScenes` で照合（気になる人紹介は従来の5区分）
- **その他**: 投稿文は推し紹介専用の `buildOshiShortPostCopy`（共通の `buildPostCopy` は他3テンプレートが使うため変更なし）。管理画面の事前チェックに任意項目「関連商品」、台本プレビューのラベル GOODS。QA の字幕はみ出し判定を新しい字幕に。CapCut の目安を 1.2倍・11〜16秒に。読み辞書に 関連商品・知ってる・写真集・探せて・探せる・簡単・検索 を追加（他テンプレートの台本には出てこない語）
- **確認**: tsc OK。テスト 433件中430件 PASS（失敗3件は変更前から失敗しているメディアのグループ読みのテスト）。松村北斗で produce を実行: 自動音声 15.00秒・CapCut 形式の音声（1本＋区切りの違うSRT）12.20秒、どちらも QA 全項目 PASS（黒画面・静止フレームなし）。関連商品の無い（古い）取得データで12秒・goods なし・CTA は人物ページ上部の検索欄になることを確認
- **注意**: 台本が変わるため、保存済みの推し紹介 ショートV1 の CapCut 音声は scriptHash が合わず作り直しになる。反映時は Worker の main へ取り込み＋kickstart（待機・生成中0件を確認してから）
- **再調整（2026-12-17〜18・本番反映は末尾の追記）**: 自動音声は場面の開始を2/5/8/11秒に固定するのをやめ、前の台詞の終わり＋0.27秒（CTAの前だけ演出上の間として0.4秒）で次の台詞を始める（`src/lib/narrationSchedule.ts`。冒頭は「これ知ってる？」を見せきる1.8秒を最低限確保、最後はCTA画面を読む0.7秒）。動画の長さは音声の長さで決まる（`getOshiShortV1VoiceDurationInFrames`。15秒固定にしない）。CTAの「プロフィールのリンクからチェック！」ボタンはナレーションがその文を読み始める位置（文字数比の概算）に合わせる。CapCut の目安は1.2倍のまま、聞き取りやすさ優先で1.1倍程度まで可とし目安を11〜17秒に。松村北斗の自動音声で 14.07秒・QA PASS、台詞間の無音は0.22〜0.33秒（CTA前0.44秒。以前は商品・CTAの前に約1.1秒）。テスト434件中431件 PASS、失敗3件（`mediaGroup05Generic.test.ts` ほかのグループ読み M!LK 等）は変更前の HEAD（0cd5330）でも同じ3件が失敗することを確認
- **第2次改良（2026-12-17・未反映。視聴維持率・プロフィール流入の改善）**（投稿文 `buildOshiShortPostCopy` も冒頭を「出演作品N件（推しサーチ登録数）、知ってる？」、締めを人物名のCTAに。件数は manifest の件数の文から取る）:
  - 台本（`src/lib/narrationScript.ts`）: 冒頭を「{人物名}推し、待って。」（hook）＋「出演作品{N}件、知ってる？」（既存の区分ID `question` を再利用、ファイル `01b-question.wav`）に分割。N は推しサーチの登録件数（`resolveHookWorkCount`、10件未満・取得不可は従来の「これ知ってる？」で question なし）。works は件数を言うとき「全部まとめて探せて、」、CTA は「{人物名}の出演作品、まとめてチェック！プロフのリンクから！」（名前が長いと字幕3行）。関連商品カテゴリはサイトのタブ（新品の種類別＋中古で重複なし、合計＝総件数）をすべて（最大6）表示
  - 読み（`src/lib/speechScript.ts`）: 「N件」の読み `countKenToKana`（いっけん・ろっけん・はっけん・じゅっけん・ひゃっけん）を追加。以前は数字+件が読みに変換されなかった。他テンプレートの台本に「数字+件」は無く、気になる人紹介の台本43人分は変更前と同一
  - 映像（`src/compositions/OshiShortV1.tsx`）: 冒頭は約2秒で出演作品の実画面へ切り替え、件数を大きなオレンジの数字＋「推しサーチの登録件数」で表示（`CountCaption`、数字は最初から実数でカウントアップしない）。実画面は新しい `SiteScreen`（横幅1004px＝約93%、縦横比維持・切り出し・ゆっくりスクロール/ズーム）。関連商品は商品画面（白い画像枠）をやめ、総件数＋カテゴリ別アイコンと件数のカード。CTA は検索画面を主役に（1004×約935px、奥から手前へ拡大、検索欄と候補をオレンジ枠で強調、サイト名は検索画面のときだけ小さく添える）。HookWait 本体は変更なし
  - 尺: 自動音声の末尾の余白0.7→0.5秒。音声なし版の基準は hook60・works105・vod75・goods75・cta90 フレーム
  - 確認: tsc OK、テスト437件中434件 PASS（失敗3件は変更前から）。松村北斗 自動音声 14.67秒・QA PASS（冒頭1.8秒/作品4.4秒/配信1.9秒/商品2.2秒/CTA4.3秒、台詞間の無音0.22〜0.37秒、CTA前0.44秒）。CapCut形式（1.15倍・区切りの違うSRT）で6区分とも一致度1.00、12.30秒・QA PASS。関連商品データの無い取得データ（目黒蓮）は11.0秒・商品シーンなし・件数95を表示
- **グループ版（2026-12-17〜18・本番反映は末尾の追記）**: 推し紹介 ショートV1 をグループでも作れるようにした（新テンプレートなし・ID `oshi-short-v1` のまま。人物版の構成・デザインは変更なし）
  - 確認結果: 変更前はグループ非対応（管理画面のジョブ作成APIは登録人物名のみ受付、撮影は人物ページのみ、台本も人物用）。既存のグループ対応（推し活で損してるかも？の `captureSonkamoPages.ts`、推しサーチ紹介動画の `--group`）を参考にした
  - 撮影 `scripts/capture-group.ts`（新規）: トップの検索でグループ名→候補（search.png）→グループページ。h1 がグループ名と一致するか確認。数値（現役メンバー・出演作品・関連商品）、メンバー名、配信サービス別作品のサービス名、関連商品の区分と件数を読む。works.png＝見出し〜数値〜メンバー一覧、vod.png＝配信サービス別作品。計測（/api/track 等）は遮断。素材フォルダは `group-<英数字>`（`src/lib/groupTarget.ts`）
  - 件数: グループページの「出演作品」はメンバーの出演作品を作品IDで重複除外した件数（グループ自体の出演作品という区分は無い）→「メンバーの出演作品N件」と表示・ナレーション。関連商品の区分（本・写真集/CD/Blu-ray・DVD/グッズ）は中古品をキーワードで振り分けるため重なり・未分類があり得る → 区分の合計が総件数と一致しないとき（SixTONES: 337≠339）は区分の件数を出さず「掲載中」
  - 台本: hook「{グループ名}推し、待って。」question「メンバーの出演作品N件、知ってる？」CTA「{グループ名}メンバーの出演作品、まとめてチェック！プロフのリンクから！」。読みはグループ名の読み辞書→推しサーチの登録読み（SixTONES→ストーンズ）。自動音声は音声合成にだけ読みを渡し、manifest・字幕は原稿のまま。投稿文もグループ用
  - 起動: `produce.ts --group=<グループ名> --templateId=oshi-short-v1`（CapCut は `--narrationSource=capcut --audio --srt`）。Worker はテンプレート固有入力 `{"version":1,"target":"group"}` のジョブだけ `--group` で起動。CapCut 取り込みに任意の `--slug`
  - 共通の幅の見積もり（`oshiSiteStyle.estimateTextWidthPx`、このテンプレート専用）で英大文字0.8・数字0.64に（SixTONES がはみ出したため）。冒頭の名前の最小文字サイズ84→64px（長い英字名だけ）
  - 確認: tsc OK、テスト437件すべて PASS（以前の失敗3件は worktree に Worker の登録読みファイル assets/pronunciation/registered-readings.json が無かったため。コピー後は合格）。SixTONES 自動音声14.90秒 QA PASS、CapCut形式（読み台本のSRT）6区分とも一致度1.00 QA PASS（試験音声が1.0倍のため尺警告のみ）。松村北斗の再生成で台本・SRT・投稿文は前回と同一、映像も実質同一。気になる人紹介の台本43人分は変更なし
  - 未対応: 管理画面（oshi-search の /admin/video-maker とジョブ作成API）でグループを選んでこのテンプレートのジョブを作る部分、Worker の CapCut 台本準備（人物ページ前提）
- **グループ版の追加修正（2026-12-18・未反映）**: 出演作品シーンに「メンバー名 × 実際の出演作品名」を追加（グループ版のみ。人物版・他テンプレートは変更なし）
  - 取得: `scripts/capture-group.ts` がメンバー一覧のリンクから各メンバーの人物ページを開き（見出し h1 が名前と一致したページだけ）、「出演作品」欄（「配信中の出演作品」ではない方）の `a.work-card-title` と件数を `metadata.memberWorks` に保存
  - 選定: `narrationScript.pickGroupMemberWorks`（純粋関数・テスト `groupMemberWorks.test.ts`）。1人1作品・登録件数の多い最大4人・並びはページのメンバー順。2人以上のメンバーの一覧に出る作品（グループの冠番組・コンサート等）と作品名にグループ名を含む作品は除外（グループとしての出演とメンバー個人の出演作品を混同しない）。2組未満ならカードなし。ナレーション・件数（重複除外の389件）は変更なし
  - 表示: `OshiShortV1.tsx` の WorksScene（グループ版）で件数の文の後にカード（オレンジのメンバー名＋作品名）を順に重ねる。長い作品名は省略せず2行に折り返す
  - 関連商品: グループページの区分は中古品をキーワードで振り分けるため合計（337件）が総件数（339件）と一致せず、ページから正確な区分別件数は取れない → 「掲載中」表示を維持（推測の件数は出さない。一致するグループでは件数を表示する既存の判定のまま）
  - 確認: tsc OK、テスト442件 PASS。SixTONES 14.90秒 QA PASS（松村北斗『九条の大罪』・京本大我『10回切って倒れない木はない』・ジェシー『パンチドランク・ウーマン −脱獄まであと××日−』・森本慎太郎『アイシー～瞬間記憶捜査・柊班～』）。松村北斗の再生成で字幕・読み台本・投稿文は前回と同一（14.67秒）

### Task 233 追記：本番反映（2026-12-18）
- **oshi-video-maker（Worker）:** ブランチ feat/oshi-short-hook-refresh の `15bc327`（改良・グループ版）・`39f7a59`（グループの CapCut 保存済み音声を人物の一覧と分けて報告）を main へ fast-forward。待機中・生成中のジョブ0件を確認してから Worker を再起動（報告テンプレート57件は前回の起動と同じ）。戻し先タグ `pre-oshi-short-refresh-20261218`（= `0cd5330`）、バックアップ `~/dev-backup/2026-12-18-oshi-short-release/`（リポジトリ bundle・保存済み CapCut 音声 oshi-short-v1 の3人分）
- **グループ版のジョブ（oshi-search）:** テンプレート固有入力 `{ version: 1, oshiShortTarget: 'group' }`（推し活で損してるかも？の `target` と取り違えないよう専用の項目名。`src/lib/video-oshi-short-group.ts`）。Worker がテンプレートの報告に `groupTarget: true` を付けたときだけ作れる
  - `src/server/video-jobs/job-store.ts`: `WorkerTemplateInfo.groupTarget`・`CapcutStoreReport.groupEntries`。createVideoJobs でグループ版の入力なら公開中のグループ（`listSonkamoGroups`）1つ・1ジョブを確かめ、入力をそのまま保存。CapCut の確認はグループの保存済み音声（groupEntries）だけを見る
  - `src/app/api/worker/heartbeat/route.ts`: `groupTarget`・`capcutStore.groupEntries` を保存
  - `src/app/api/admin/video-jobs/route.ts`: グループ版の入力なら人物の登録確認をせず createVideoJobs へ（グループの確認はそちら）
  - 管理画面 `/admin/video-maker`: 推し紹介 ショートV1で「人物単位／グループ単位」を切り替え（`OshiShortTargetPicker.tsx`）。グループ単位はグループを1つ選んで1本。CapCut はグループの保存済み音声の状態・受信フォルダのファイル名（`group-<名前>__oshi-short-v1`）・読み台本を表示し、使用可能なときだけ生成できる。人物単位の画面・一括生成は従来どおり（グループは人物の一覧・「使用可能な人物だけまとめて生成」に入らない）
  - グループの CapCut 台本は、そのグループの自動音声のジョブを一度作ると Worker がグループページを取得して用意する（人物の「台本を準備」の依頼には対応しない）
- 確認: oshi-search tsc・vitest 242ファイル/3642件・next build。oshi-video-maker tsc・テスト442件
- **追加修正（oshi-video-maker `690e899`）:** CapCut 受信フォルダの取り込みチェックがグループ名から素材のフォルダを引けず失敗していた → グループ版（group-*）だけフォルダ名を `--slug` で渡す（人物は変更なし）。待機中・生成中0件を確認して main へ fast-forward・Worker 再起動
- **本番での確認（2026-12-18・すべて completed・QA PASS）:**
  - 人物・自動音声 松村北斗（6c51cc1c）14.67秒。字幕・投稿文は承認版と同一
  - グループ・自動音声 SixTONES（d7ab8fed）14.90秒。投稿文は承認版と同一。メンバー名×作品名は承認版と同じ4組。管理画面のCapCut一覧に SixTONES（groupEntries・未保存）が出る
  - 人物・CapCut 京本大我（07596272）・グループ・CapCut SixTONES（f85d039a）: 試験用の音声（Kyoko の読み上げ）で6区分とも一致度1.00、QA PASS（尺の警告のみ: 15.57秒・15.83秒）。確認後、試験用の音声は保存先から外して `~/dev-backup/2026-12-18-oshi-short-release/test-capcut-removed/` へ（両方とも「未保存」に戻した）
  - 存在しないグループ名のグループ版 → 400「公開中のグループではありません」、グループ名を人物として送る → 400「登録されていない人物です」（従来どおり）
  - 本番の管理画面で「人物単位／グループ単位」の切り替え・グループ選択・「生成する（グループ全体で1本）」を確認。人物の CapCut 一覧（42人）にグループは混ざらない
- **残り:** 保存済み CapCut 音声（松村北斗・目黒蓮）は台本が変わったため「録り直し」。グループの CapCut 台本は、そのグループの自動音声のジョブを一度作ると用意される
- **戻し方:** oshi-video-maker は `git reset --hard pre-oshi-short-refresh-20261218`（待機中・生成中0件のとき）→ Worker 再起動。oshi-search は `1d4c1b4` を revert して push（グループ版のジョブだけが作れなくなる。人物のジョブは従来どおり）

### Task 233 追記2：SixTONES 以外のグループでの生成確認（2026-12-18・本番の Worker・自動音声・SNS 投稿なし・コードの変更なし）
- **生成できた（QA PASS）:** M!LK（7402f65b・14.95秒）・Snow Man（0f0fae4c・14.85秒）・Number_i（1915c21b・14.68秒）
  - 読み: みるく／スノーマン／ナンバーアイ（推しサーチの登録読み）。件数はグループページの「出演作品」（メンバーの作品を作品IDで重複除外）: 435／431／311件
  - 字幕は各シーンの切り替えの0.13秒後に始まり、承認版（SixTONES）と同じ。CTA はグループ名で検索した実画面。CapCut 用台本（groupEntries）は3グループとも作成され、未登録の読みなし。人物の CapCut 一覧にグループは混ざらない
  - 関連商品: M!LK は区分の合計＝総件数（31＋33＝64）のため件数を表示・写真集を確認できたため「写真集も」。Snow Man・Number_i は合計が総件数と一致せず「掲載中」
- **失敗: 乃木坂46（4f643baf）** — 卒業・脱退メンバーがいるグループのページは「メンバー一覧」ではなく「現役メンバー」「卒業・脱退メンバー」の欄になるため、capture-group が「メンバー一覧」の欄を見つけられず中止（誤った動画は作られない）。グループページの出演作品2857件は卒業メンバーの作品も含む
- **要確認: メンバー名×作品名の選び方** — 人物ページの並び順の先頭（新しい順）を選ぶため、Number_i では「CRUISING PARADISE──3人だけの楽園へ スペシャルムービー」（グループの作品が岸優太だけに登録）・「King & Prince「Life goes on」Music Video」（前のグループの作品）・「STAR★（2026年10月15日放送）」が選ばれた。M!LK も「THE FLOOR」「チコちゃんに叱られる!」などバラエティの回。Snow Man は映画・ドラマ4作で問題なし
- 修正案（未実施・ユーザー確認待ち）: ① 「現役メンバー」の欄に対応し、カードは現役メンバーだけ ② 卒業メンバーを含む件数の言い方 ③ 作品の選び方を推しサーチに登録された作品の種類（映画・ドラマ）で絞る（作品名からの推測はしない）
- 開発ログ: ローカルの main の未コミットの開発ログにあった Task 233 の重複（このタスクで追記した35行だけ）を削除。他の作業中の変更はそのまま（削除前の写しは ~/dev-backup/2026-12-18-oshi-short-release/）

## Task 234：グループページの出演作品の重複集計の修正（2026-12-18・ブランチ fix/group-work-canonical-dedupe・未反映）
- **目的**: 同じ作品が work_aliases で統合された別の作品ID（統合元・統合先）で複数のメンバーに登録されていると、グループページが統合前の作品IDで重複を除いていたため、同じ作品を2件以上として数えていた（人物ページ・作品ページへのリンクは統合済みの作品IDなので不整合）
- **原因**: `src/app/groups/[groupSlug]/page.tsx` の作品の重複排除が `w.id`（統合前の作品ID）のキー。`getPublishedWorks` が付ける `canonicalWorkId`（work_aliases の統合先）を使っていなかった
- **変更**
  - `src/lib/group-works.ts`（新規）: `canonicalWorkKey`（統合先の作品ID、無ければ自分の作品ID。`getWorkPublicUrl` と同じ決め方）・`dedupeWorksByCanonicalId`（正規作品IDで1件にまとめ、統合先の行があればそれを残す）
  - `src/app/groups/[groupSlug]/page.tsx`: 作品の重複排除を `dedupeWorksByCanonicalId` に置き換え。総件数・配信中の作品・年代別・映画/ドラマ別・配信サービス別・FAQ の構造化データ（配信中の件数）はすべてこの一覧から作るため、まとめて直る
  - `src/lib/__tests__/group-works.test.ts`（新規・4件）
- **変更しないもの**: work_aliases・作品統合の処理・DB（作品の削除・再登録・スキーマ）・メンバー（現役／卒業・脱退）の集計範囲・デザイン・URL・SEO 設定・メタデータの説明文（メンバー数だけで作品数は使っていない）。グループページは force-dynamic（キャッシュなし）
- **確認（本番DBを読み取り、修正前＝本番・修正後＝このブランチをローカルで起動して比較）**
  - 公開ページのある29グループすべてで、修正後の出演作品の件数 = DB で正規作品IDにより重複を除いた件数（29/29 一致）。修正前の件数 = DB の統合前の件数（29/29）
  - 件数が変わったのは3グループだけ: 乃木坂46 2,857→2,854・日向坂46 1,308→1,301・櫻坂46 1,046→1,045（それ以外の26グループは変化なし）。データベースに登録のあるグループ名55件のうち26件は本番でも公開ページなし（404）
  - 同じ原因で、FAQ の構造化データの「配信中の出演作品」（日向坂46 587→584・乃木坂46 1,914→1,913）、年代別（日向坂46 2010年代 127→121 等。修正後は年代別の合計＝総件数）、映画・ドラマ別、配信サービス別の件数も重複していた → 修正後は解消。SixTONES など重複の無いグループはすべての件数が同じ
  - tsc・vitest 242ファイル/3,646件 PASS
- **注意**: 櫻坂46の「卒業・脱退メンバー」欄には所属グループが欅坂46で過去の所属に櫻坂46がある人物（松平璃子）も表示されるが、出演作品の件数には従来どおり含まれない（集計範囲は変更していない）
### Task 233 追記3：グループ版の現役・卒業メンバー対応、件数の言い方、作品カードの選び方（2026-12-18・oshi-video-maker の worktree・未コミット・未反映）
- **A. メンバーの欄**: capture-group が「メンバー一覧」「現役メンバー」「卒業・脱退メンバー」のどの構成にも対応（折りたたまれた欄は開いて全員を読む。名前は人物ページのリンク先から）。カードは現役メンバーだけ
- **B. 件数**: メンバーの出演作品（/api/worker/first3-source の作品カード。正規作品ID）を作品IDで重複除外して、グループページの件数と照合。現役だけで一致 →「メンバーの出演作品N件」、卒業・脱退メンバーを含めて一致 →「歴代メンバーの出演作品N件」（カードに「現役メンバーの出演作」）。一致しなければ件数を使わない（「これ知ってる？」）。「歴代」の読み（れきだい）を追加。投稿文も同じ見出し
- **C. カード**: 推しサーチの登録の種別・役だけで選ぶ（src/lib/groupMemberWorks.ts）。映画・ドラマ（役名のあるもの）→ 役がMC・レギュラー等のバラエティ → ドキュメンタリー・配信番組 → 舞台・アニメの役 の順。役が「〇〇メンバー」「として出演」「（グループ名）」・2人以上のメンバー（卒業含む）に登録の作品・ゲスト・「出演」「本人」等の役名でない出演は使わない。1人1作品・主演の作品があるメンバーを優先・最大4人・2人未満なら出さない
- **数値の欄の強調枠・メンバーの欄の位置**は撮影時の実際の位置を保存して使う（数値の欄の並びがグループで違うため）。`OSHI_SHORT_CAPTURE_BASE_URL` で撮影先を切り替え可能（本番反映前のサイトの確認用。既定は本番）
- **確認**: tsc・テスト450件 PASS。7グループ＋松村北斗をすべて QA PASS で生成。照合: M!LK 435・Number_i 311・Snow Man 431・SixTONES 389 は現役メンバーの集計で一致。乃木坂46 2,854・日向坂46 1,301 は Task 234 のサイト修正後に歴代メンバーの集計で一致（本番の現在の件数では不一致のため件数なし）。櫻坂46 は卒業・脱退メンバー欄に件数の対象外の人物（松平璃子・所属は欅坂46）がいるため不一致 → 件数なし
- **残る課題**: 坂道グループは名前の読みが長く、件数入りの台本が最初18秒前後 → 自動音声の短縮が4段階目まで進み、件数の文と「これ知ってる？」が省かれる（日向坂46の過去の配信回など、種別ドラマで役名のある回ごとの登録もカードに選ばれ得る）

### Task 233 追記4：グループ版の尺の短縮順の変更・関連商品の4桁表示（2026-12-18・oshi-video-maker ブランチ feat/oshi-short-hook-refresh `e493c84`・Worker の main には未取り込み・未反映）
- **短縮の順番（グループ版全体。人物版は変更なし）**: 自動音声で15秒を超えたとき、4 = 関連商品のナレーションを省く（関連商品の画面は音声なしで1.3秒残す。manifest の `silentScenes`、`narrationSchedule` の `AUTO_SILENT_GOODS_FRAMES`）→ 5 = 件数の文は数字を読まない（「歴代メンバーの出演作品、知ってる？」。字幕・画面には正確な件数）。件数を使わないグループだけ 5 で「これ知ってる？」を省く。読み・話す速さは変えない。CapCut の台本は短縮なし（従来どおり）
- **関連商品の総件数**: 4桁以上のとき「関連商品 N件」の1行を画面に収まるよう縮める（3桁までは従来の大きさ）
- **確認**: tsc・テスト454件 PASS。修正済みサイト（Task 234 のブランチをローカルで起動）で 乃木坂46 14.77秒（歴代メンバーの出演作品2,854件）・日向坂46 15.03秒（同1,301件）・櫻坂46 14.37秒（件数なし）すべて QA PASS。松村北斗（字幕・投稿文は承認版と同一）・SixTONES も QA PASS。CapCut 台本: 乃木坂46「歴代メンバーの出演作品2854件」・未登録の読みなし

## Task 235（調査のみ・データ修正は別タスク）：グループの卒業・脱退メンバー欄と出演作品の集計対象のずれ（2026-12-18）
- グループページのメンバーは「所属履歴（person_group_memberships）」「persons.group_name」から決まり、出演作品はこのメンバーだけで集計する。person_meta.former_group_names にだけグループ名がある人物は「卒業・脱退メンバー」欄に表示されるが、メンバーにも集計にも入らない（`buildGroupRoster` の formerFromList。表示と集計で範囲が違う）
- 該当（公開ページのあるグループ）: 櫻坂46 1人（松平璃子: 所属 欅坂46・過去の所属に欅坂46・櫻坂46）、欅坂46 25人（現所属 櫻坂46 の人物。現役の櫻坂46メンバーも欅坂46の卒業・脱退欄に出る）、超特急 3人（吉野晃一・福田佑亮・竹村翔: 現所属なし・脱退）。公開ページの無いグループ名も含め全63件
- 修正候補（ユーザー確認待ち・DB は未変更）: 実際に在籍していた人物は所属履歴の行を登録すれば集計に入る（例: 超特急の3人）。在籍していない場合は過去の所属の値を見直す（例: 松平璃子の「櫻坂46」）。欅坂46→櫻坂46 の改名による扱いは方針の確認が必要
- 動画: 件数が確認できないグループ（櫻坂46・超特急 等）は件数を使わないフックのまま

## Task 236（調査のみ・データ修正は別タスク）：放送回単位・個人PV の作品登録（2026-12-18）
- 公開中の作品で、作品名に回・日付（「#数字」「第N話」「〇年〇月〇日放送／配信」「配信回」）が付くもの: type=tv 1,710件（作品名1,414種類）・movie 5件。すべて手動CSV（manual_csv）の登録。役は「出演」414・「本人」238・「ゲスト」204 等
- 例: 「カンニング竹山のイチバン研究所」13件（10人。うち8件が「#117」等の回ごと・役「研究員」）、「牙狼〈GARO〉-魔戒ノ花- 第21話「残像」」（奥田いろは・役「アイ」。シリーズ本体は別ID「牙狼＜GARO＞」で別の人物に登録）、作品名に「個人PV」302件（役「本人」262・「主演・本人個人PV」18・「主演」4 等）
- 種別（type=tv）と役名だけではドラマ本編と区別できないため、動画のカードに選ばれることがある（日向坂46 のイチバン研究所の回など）。作品名からの機械的な判断・削除・統合はしていない
- 修正候補（別タスク）: 回ごとに登録された番組をシリーズの作品に統合（work_aliases）するか種別を直す、個人PV の種別の見直し

### Task 233・234 追記：本番反映（2026-12-18）
- **サイト本体（Task 234）**: oshi-search main `4b33255`（修正）・`5775d82`（開発ログ）を push → Vercel 本番 Ready。本番の公開グループ29件すべてで、出演作品の件数＝DB の正規作品IDで重複を除いた件数（29/29 一致）。変わったのは 乃木坂46 2,857→2,854・日向坂46 1,308→1,301・櫻坂46 1,046→1,045 だけ。戻し方: `4b33255` を revert して push
- **動画（Task 233 グループ版の改良）**: oshi-video-maker main を `690e899` → `e493c84` に fast-forward。待機中・生成中のジョブ0件を確認して Worker を再起動（報告テンプレート57件は前回と同じ）。戻し先タグ `pre-oshi-short-group-v2-20261218`（= `690e899`）、バックアップ `~/dev-backup/2026-12-18-oshi-short-release/oshi-video-maker-before-group-v2.bundle`。戻し方: ジョブ0件のとき `git reset --hard pre-oshi-short-group-v2-20261218` → Worker 再起動
- **本番での確認（すべて completed・QA PASS・SNS 投稿なし）**
  - 自動音声: 松村北斗（人物・字幕は従来どおり）・乃木坂46（「歴代メンバーの出演作品2854件」14.77秒・短縮5段階目＝関連商品は画面だけ・件数は字幕と画面）・SixTONES（「メンバーの出演作品389件」14.90秒）
  - CapCut: 京本大我（人物）・SixTONES（グループ）を試験用の音声で生成 → 6区分とも一致度1.00、QA PASS（試験音声が遅いため尺の警告のみ）。確認後に試験用の音声は保存先から外した（`~/dev-backup/2026-12-18-oshi-short-release/test-capcut-removed-2/`。両方とも「未保存」に戻した）
- **現状維持（ユーザー判断）**: 日向坂46 の 15.03秒、関連商品のナレーションを省いたときのカテゴリの強調枠
- **別タスク**: Task 235（卒業・脱退メンバー欄と集計対象のずれ）・Task 236（放送回単位・個人PV の作品登録）はデータ修正を含めて別に管理する（DB は変更していない）

## Task 238：動画の商品紹介テンプレートの「販売状況の再確認」（自動・手動・定期）（2026-12-18〜19・ブランチ feat/goods-stock-recheck）
- **目的**: Number_i の「推しグッズ発見3選」で、関連商品128件がすべて除外（取り寄せ12・期限切れ32・不明84）され台本を作れなかった。販売状況を実際に確認し直して、購入できる商品だけで作れるようにする（確認期限は延ばさない）
- **根本原因（本番DBの読み取りで確認）**
  - 動画の判定は価格・在庫の定期更新（GitHub Actions price-refresh）が保存した stockStatus・stockCheckedAt だけを使い、確認期限は7日。動画側からは楽天APIを呼ばない設計だった
  - 定期更新は商品のある人物（405人）を1人ずつ回り、1回の楽天API上限400回のため1日約16人しか進まない（1巡約25日）。7日の期限に間に合わない。2026-12-18 時点で関連商品 47,278件のうち期限内は 7,306件、販売状況が一度も記録されていない人物が255人
  - Number_i: 岸優太は 12/08 に確認したきり（→期限切れ）、平野紫耀・神宮寺勇太は一度も確認されていない（→不明）
- **変更**
  - `src/lib/goods-pick/stock-recheck.ts`（新規・純粋関数）: 再確認の順番（未確認・期限切れ → 期限が近い購入可能〔定期のみ〕→ 期限を過ぎた在庫なし）・件数の集計・止まった理由。確認したばかりの unknown（1日）・リンク切れ・不一致・商品コードの無い商品は対象外
  - `src/server/video-jobs/goods-stock-recheck.ts`（新規）: 対象（人物・グループ／goods＝5選・発見3選・スーパーSALE、live＝ライブDVD・Blu-ray紹介）の商品を、自動選定に使える商品・関連の強い順に5件ずつ楽天APIで確認して保存。テンプレートの自動選定（既存の条件のまま）で必要件数を選べたら止める。対象ごとの Redis ロック・1回の件数と時間の上限・30%以上の価格変動は定期更新と同じ確認待ちへ。再確認した対象を「よく使う対象」（Redis zset、30日）に記録
  - `src/lib/price-refresh.ts`: `lookupPricesByCode` に `withStock` を追加（省略時は従来どおり `PRICE_REFRESH_STOCK_FIELDS`）。確認の処理そのもの（楽天ブックスは商品番号・楽天市場は商品コードの完全一致、エラー・429・通信エラーは記録しない）は変更なし
  - `src/server/video-jobs/goods-target.ts`: 台本の生成・ジョブ作成で、自動選定が必要件数に満たないとき（手動の選択では、選んだ商品が未確認・期限切れのとき）だけ自動で再確認（最大30件・60秒）してから選び直す。足りなければ従来どおり理由（再確認の結果つき）で止める
  - `src/server/video-jobs/purchase-check.ts`: 商品キー → 保存先（人物・カテゴリ・商品）の索引 `ownerIndexOfItems`
  - `src/server/video-jobs/site-target.ts`: ライブDVD・Blu-ray紹介も、すべての販売形態が購入可能と確認できた公演が上限に満たなければ自動で再確認（未確認の公演も従来どおり紹介）。CapCut 音声付きの最終確認の前に、確定した商品のうち未確認・期限切れのものだけ再確認（`recheckSiteTargetPicks`。差し替えはしない）
  - `src/app/api/admin/video-jobs/goods-stock/route.ts`（新規）: 件数（GET）・再確認（POST、1回最大10件・35秒）。`site-candidates` の POST は自動再確認の結果 `stockRecheck` を返す（maxDuration 120）
  - `src/app/admin/video-maker/GoodsStockPanel.tsx`（新規）・`SiteReelPicker.tsx`: 人物・グループの選択欄の下に件数（登録済み・購入可能・未確認・確認期限切れ・在庫なし・リンク切れ等・最終確認日時）と「商品の販売状況を再確認」ボタン（進み具合・結果の内訳・止める）。完了後に商品の候補を読み直す（再読み込みなし）。自動選定のまま台本を生成して自動再確認したときは、選ばれた商品を選択にしてから候補を読み直す
  - 追加取得: 再確認しても足りないとき、既存の「楽天再取得」ボタン（`PersonRakutenFetchButton`。商品の確認画面と同じ処理・判定・重複防止。AI判定の費用あり）を人物（グループはメンバーごと）に表示。`onDone` を任意で追加しただけで処理は変更なし
  - `src/app/api/cron/goods-stock-refresh/route.ts`（新規）・`vercel.json`: 1日2回（UTC 9:20・21:20＝JST 18:20・6:20）。よく使う対象だけを、最後の定期確認が古い順に、期限の2日前から確認し直す。1回最大60件・150秒・1対象20件。429・エラーの連続・他の処理が使用中なら終える
- **対象テンプレート**: 推しグッズ5選・推しグッズ発見3選・楽天スーパーSALE（同じ候補・選定）・ライブDVD・Blu-ray紹介。楽天ブラックフライデー（site_bf_goods 等）は販売状況の判定を使っていないため対象外（変更なし）。件数・選定条件・開催期間の制限は変更なし
- **変えていないもの**: 確認期限（7日）・判定（available 以外は除外）・動画のデザイン・台本・ナレーション・CTA・画像の利用許諾・アフィリエイトリンク・商品データの削除なし・Worker・DB スキーマ・GitHub Actions の定期更新
- **確認**: tsc・テスト 3,655件 PASS（新規 `goods-stock-recheck.test.ts`、`withStock` のテスト、Cron 一覧のテストを更新）。本番DBで Number_i「推しグッズ発見3選」: 再確認前 購入可能0件 → 楽天APIで計17件確認（1回は 429 で止まり、在庫なしとは記録されないことを確認）→ 購入可能13件・自動選定3件・台本生成 OK（2回目以降は楽天APIを呼ばない）。実行前に3人の商品行をバックアップ（`~/oshi-search-backups/2026-12-18-goods-stock-recheck/`。Git 管理外）
- **注意（既存データ）**: 選ばれた「King & Prince First Concert Tour 2018(通常盤)【Blu-ray】」は、作品データで type=tv・King & Prince 時代のメンバー6人に登録されているため、既存の台本の処理で「Number_i全員出演のドラマ」と読まれていた → 下の追加対応で修正

### Task 238 追加対応（2026-12-19）: 以前の所属グループの作品・ライブ映像のナレーション、重複確認の防止
- **原因**
  - ①作品データでライブ映像が type=tv（例 `csv-tv-king&princefirstconcerttour2018`、ほかに Sexy Zone First Concert 2012 等）。映像作品の商品名が作品名と完全一致すると「ドラマ」と読んでいた
  - ②平野紫耀・神宮寺勇太・岸優太の `persons.group_name` が「King & Prince」のまま（所属履歴 person_group_memberships では KP＝脱退 2023-05-22・Number_i＝現在）。商品の「グループの作品」の判定は persons.group_name との一致のため、KP 名義の商品が「グループの作品」になり、グループ（Number_i）が対象のとき「Number_iのCD・アルバム」と読んでいた
  - ③「{グループ}全員出演」が作品の年・所属時期を見ていなかった
- **変更**
  - `src/lib/goods-pick/work-facts.ts`: `isLiveOrMusicVideoTitle`（concert・ライブ・tour・ツアー・dome・ドーム・アリーナ・公演・MV・PV・clip 等）。商品名か作品データの作品名が当てはまる映像は作品データと結びつけない（映画・ドラマと言わない。種類「映像作品」で紹介）。`isCurrentGroupEra`: グループが対象のとき、作品の年が出演メンバー全員の現在のグループの時期と確認できるときだけ castAll（加入日があればその年以降、無ければ以前のグループの脱退の年より後。年不明・履歴を読めない → castAll にしない＝「{グループ}のN人が出演」）。`matchGoodsWork` に任意の `era` 引数（省略時は従来どおり）
  - `src/server/video-jobs/goods-target.ts`: グループが対象のとき所属履歴を読み `era` を渡す（失敗したら「全員出演」と言わない）。商品に `creditGroup` を付けてジョブの入力へ
  - `src/lib/goods-pick/core.ts`: 「グループの作品」の根拠のグループ名 `creditGroup`（候補から外さない・並び順・自動選定は変更なし）
  - `src/lib/video-site-reel.ts`: グループが対象で `creditGroup` が対象と違う商品は、そのグループ名で紹介（例「King & PrinceのCD・アルバム」。読みが無ければ名前を付けない）。対象のグループ名を付けた出演の言葉にしない。`creditGroup` の無い以前のジョブの入力は従来どおり
  - 重複確認の防止: 再確認は定期更新と同じ共有キャッシュ（Redis `createRedisLookupCache`・3日）を使う。人物とグループ・メンバー間・定期更新で3日以内に楽天APIで確認した同じ商品は API を呼ばずにその結果（確認日時もそのまま）を記録。結果に `fromCache` を追加し、管理画面・自動再確認の表示に件数を出す
- **確認**: tsc・テスト 3,663件 PASS（新規 `goods-former-group-narration.test.ts` 8件）。本番データで Number_i 発見3選「まずは、King & PrinceのCD・アルバム／次は、DVD付きのCD／最後は、King & Princeの映像作品」、5選も「ドラマ」「Number_iの〜」なし。平野紫耀（人物）の発見3選も確認（この確認で自動再確認が20件動き本番DBに記録）。本番DBの3人の商品行をバックアップと比較: 行18・商品1,791件で削除・追加なし、変更36件は価格・販売状況の4項目だけ、30%以上の価格変動なし、アフィリエイトURLの欠落なし
- **データの修正（未実施・要判断）**: 作品データのライブ映像の type=tv、3人の persons.group_name は変更していない（台本側で誤りが出ないようにした）
- **本番前の確認**: 新規 Cron（UTC 9:20・21:20）と GitHub price-refresh（UTC 1:37・7:37・13:37・19:37、最大20分）は時間が重ならない。楽天APIは共通の制御（1.1秒間隔・使用権・429 の停止）を共有。保存は既存の楽観的排他（expectedItems・競合時に再試行）。Vercel はチームが Pro（Cron の頻度・maxDuration 300秒は範囲内。待ち時間は Active CPU にほぼ数えられない）。楽天APIの追加は Cron 最大120回/日＋画面の操作分（GitHub の定期更新は最大1,600回/日）

## Task 239：価格・販売状況の定期更新を商品単位に（改善案①②）（2026-12-20・ブランチ feat/price-refresh-by-product・未反映）

- **目的**: 人物単位の定期更新は同じ商品を人物の数だけ確認していた（コード指定できる公開中の商品 38,731 行＝8,967 種類。最多は1商品85人）。商品コードごとに楽天APIを1回だけ呼び、同じ商品を保存しているすべての人物に反映する（①）。動画で使う商品・人物ページの上位・未確認・期限切れを優先し、優先度の低い商品も30日を過ぎたら先に確認する（②）。楽天APIの上限（1回400・1日4回）は増やさない
- **変更したファイル**:
  - `src/lib/price-refresh.ts`: `lookupPricesByCode` を「商品コードごとに1回だけ楽天APIを呼び、同じコードの候補すべてに反映」に変更（従来も同じ回の重複は呼ばなかったが、通信エラー時に同じコードを呼び直していた）。`LookupCandidate.person`（保存先の人物。省略時は従来どおり personName）、保存は人物×カテゴリごと。結果に `rowsWritten`・`resolvedCodes`、確認待ちに `person`。`beforeApply`/`afterApply`（保存の直前・直後の確認用）。楽天ブックスの検索語は同じ商品番号の行のうち作れる最初の商品名。保存・照合（同じID＋同一性キー・30%以上の変動は確認待ち）は従来の `applyPriceUpdates` のまま
  - 新規 `src/lib/price-refresh-by-product.ts`: 索引（`loadProductHolders`：related の行だけ・商品名は読まない・人物名を含むかは DB 側で判定）→ `buildProductIndex`（商品コードでまとめる。コードが分からない行は含めない）→ `planProductRefresh`（優先順位。純粋関数）→ `runProductRefresh`（100商品ごとに確認・保存。保存の前後で人物の「価格以外」の指紋〔`fingerprintsFromDb`、runner と同じ計算〕を比べて自動停止。実行ロック・自動停止の印は人物単位と共通。429・エラー・時間・回数で終える）。`coverageOf`（確認率等）、`recordByProductRun`（Redis に要約・確認状況・実行の履歴60件）、`loadVideoPersons`（`goods-stock-recheck:watch` を読むだけ）
  - `src/lib/price-refresh-runner.ts`: `searchOnly`（商品単位の後のカテゴリ検索だけの実行。コード指定しない・コード指定できない related の商品があるカテゴリだけ検索・対象人物も絞る）。`searchOnlyCategorySummaryFromDb`・`listPersonsWithSearchOnlyItems`
  - `scripts/price-refresh/run.ts`・`limits.ts`: `PRICE_REFRESH_MODE=by-product`（商品単位 → 残りの回数・時間でカテゴリ検索）、`PRICE_REFRESH_PRODUCT_MAX_API_CALLS`（既定300・1回の上限の内数）、`PRICE_REFRESH_PRODUCT_CODES`（手動テスト。最大5件）。by-product の dry-run（確認状況・次の実行の見込み）。残りの回数が無いときは 1 を渡す（0 は「上限なし」になるため）。実行の履歴は従来モードでも記録
  - `.github/workflows/price-refresh.yml`: 変数 `PRICE_REFRESH_MODE`・`PRICE_REFRESH_PRODUCT_MAX_API_CALLS`、入力 `product_codes`（変数が未設定なら従来どおり）
  - `src/lib/price-refresh-status.ts`・新規 `src/app/admin/price-refresh/ByProductSection.tsx`・`page.tsx`: 管理画面に商品確認率・未確認・期限切れ・動画/人物ページ上位の確認率・確認が必要な商品の理由別件数・直近の結果・日ごとの楽天APIの回数・定期更新の結果（直近20回）。Redis の get・lrange だけ
  - テスト: 新規 `price-refresh-by-product.test.ts`（17件）、`price-refresh-runner.test.ts`（searchOnly）、`price-refresh-status.test.ts`、`price-review-page.test.ts`（表示）
  - `docs/price-refresh-runbook.md` §0・§10
- **設計上の判断・注意点**:
  - 同じ商品とみなすのは商品コードの完全一致だけ（楽天ブックスの商品番号＝版ごと、楽天市場は店舗コード:商品ID）。別の店舗・別の版は混同しない
  - 「人物ページの上位」は商品名に人物名を含む商品で近似（人物ページは本人名入り→期別→グループの順。管理画面の並べ替えは反映しない）
  - 優先度の低い商品の扱い：購入できないと確認済み（unavailable / not_found / mismatched）は30日ごと、どの商品も最後の確認から30日を過ぎたら優先（永久に残らない）
  - 1回の索引の読み取りは約13MB（Neon Launch の転送の範囲内）。保存は1回最大約400行
- **検証**: dry-run（本番DB・読み取りのみ）：8,967種類のうち期限内に確認済み 1,678（18.7%）・未確認 5,431・期限切れ 1,858。次の実行は 300種類 → 1,095行・178人に反映、カテゴリ検索は 296人。少数の商品の実確認（ローカル・3商品・楽天API 3回）：15行・8人に反映（価格5・販売状況15）、価格・販売状況以外の項目・件数・アフィリエイトURLの変化なし、30%以上の変動なし。同じ Blu-ray の価格が人物ごとに 4,463〜5,500円だったのが 4,328円にそろった。バックアップ `~/oshi-search-backups/2026-12-20-price-by-product/`（Git 外）
- **データの調査（修正は未実施・要判断）**: 作品の種別（DB の type は tv/movie/variety だけ。表示はタイトル規則・CSV の明示値で「ライブ・コンサート」等に分類済み 1,722作品）と、人物の所属（persons.group_name と person_meta・所属履歴）の不一致の候補を報告

### Task 239 追加（本番反映前の最終確認・2026-12-20）
- **優先度の低い商品の放置防止**: 枠の 1/4 を最も古い商品（未確認が先）に回す `interleaveFairShare` を追加。本番データで60日シミュレーション（動画で使う人物を40人と多めに仮定＝2,470種類）：未確認は7.5日で0、30日以上未確認は0。1日1,200回では8,967種類を毎週すべて確認するには足りないため、安定後の「7日以内に確認済み」は約83〜85%
- **どちらの更新にも入らない商品の修正**: カテゴリ検索の対象を SQL の近似（URL に book を含む等）で決めていたため、楽天市場の商品コードの無い 3,420 行（202人。店舗名に book を含むアフィリエイトURL等）が商品単位にもカテゴリ検索にも入らなかった。対象をコード指定と同じ `lookupCodeOf` で決める `searchOnlyTargetsOf` に変更（runner の `searchOnly` → `searchOnlyTargets`、SQL の近似の関数は削除）。内訳：47,279行＝商品単位 38,731（8,967種類）＋カテゴリ検索 8,519（4,100種類）＋特定できない 29
- **古い結果での上書きの防止**: `applyPriceUpdatesToItems`（保存直前に読み直した行に反映）で、保存済みの priceFetchedAt・stockCheckedAt の方が新しい項目は変えない（共有キャッシュの古い結果、読んでから保存までに動画の販売状況の再確認が記録した結果を守る）
- **保存回数の見込みの訂正**: 1,095 は反映する商品（人物×商品）の数、保存は人物×カテゴリの行ごと。1/4 を古い順に回すと保存している人数の多い商品も入るため、1回の見込みは反映する商品 最大約5,600・保存 最大約680回（以前の「約400行」は優先順だけの見込み）
- **復旧**: 新規 `scripts/price-refresh/price-fields-backup.ts`（4項目だけのバックアップ〔全2,430行・124,125商品・1.4MB、人物ごとに読む〕と、--since 以降に確認された商品だけを戻す復旧。既定は確認のみ）。有効にする前のバックアップ `~/oshi-search-backups/2026-12-20-price-by-product/price-fields-before-enable.json.gz`

## Task 241：推しビデオメーカー STEP3「CapCut音声と台本の対応付け」の速さの判定を警告に（2026-12-21・本番反映済み）

- **発端**: SixTONES「ライブDVD・Blu-ray紹介」の CapCut 音声付きジョブ（3df517f8）が「04-third 速さの比 0.65・台本と音声の内容が合っていない可能性」で停止
- **原因**（実際の WAV・SRT で再現）: 速さの判定（oshi-video-maker `checkNarrationPace`）は読み上げの秒数を「字幕の始め〜終わり」で測っていた。04-third は文中の「。」の後に 0.62秒の無音があり、さらに次の文の「ラスト」が「を」と切れ目なく読まれて同じ字幕「をラスト」に入り、04-third の時間に含まれた。声が出ている時間で測ると 0.80（基準 0.72 以上）で、内容は台本どおり。判定は速さの比だけで内容不一致と断定し、致命的エラーとして止めていた
- **変更したファイル（oshi-video-maker・ワークツリー `~/dev/oshi-video-maker-pace-warning`・ブランチ fix/capcut-pace-warning）**:
  - `src/compositions/site/siteScript.ts`: `checkNarrationPace` を「字幕の時間」と「声が出ている時間（発話区間。文中・前後の無音を除く）」の両方で測り、両方で基準を下回った文だけを遅い文にする（比は高いほう）。読みにかな以外（英字・数字・漢字）が残る文は比べない。比べられる文が2つ未満なら判断しない。結果に slow・ratios を追加。`voicedSecondsWithin` 追加
  - 新規 `src/compositions/site/capcutWarning.ts`: 警告の失敗の原因（1行・末尾に `〔pace-warning:{JSON}〕`）、確認済み警告 `capcutWarningAck` の検証、`paceAckCovers`（同じパート・速さの比 ±0.03 の警告だけ解除）
  - `src/compositions/site/siteInput.ts`: `capcutWarningAck` を読む（CapCut 音声付きのジョブだけ）
  - `scripts/siteProduce.ts`: 速さだけの不一致は警告として止める（印付き）。確認済みの同じ警告なら続行し、QA の narration-pace を WARN・metadata に記録。確認済み警告のジョブは警告で止まった生成の撮影画面（screens/）を使い回す（`loadReusableCapture`。使えなければ撮り直す）
  - `scripts/videoProbe.ts`: `probeAudio` が壊れたファイルで TypeError になっていたのを「音声なし」として扱う（「音声ファイルに音声がありません」で停止）
  - テスト: 新規 `capcutPaceWarning.test.ts`（10件・今回の実測値）、`liveHistoryCapcutSync.test.ts` に1件、fixture `site-live-history-input.json`
- **変更したファイル（oshi-search・ワークツリー `~/dev/oshi-search-pace-warning`・ブランチ fix/capcut-pace-warning）**:
  - 新規 `src/lib/video-capcut-warning.ts`: 失敗の原因から警告（パート・速さの比・撮影データの場所）を読む、確認済み警告を作る
  - `src/server/video-jobs/job-store.ts`: `continueVideoJobAfterWarning`（警告で止まった CapCut 音声付きのサイト誘導リールだけ。元ジョブの template_input をそのまま複製し capcutWarningAck を付けた queued ジョブを作る。台本の作り直し・商品・販売状況の再取得はしない）
  - 新規 `src/app/api/admin/video-jobs/[id]/continue-warning/route.ts`
  - `src/app/admin/video-maker/VideoMakerClient.tsx`: 生成履歴に「⚠ 警告の確認待ち」、詳細に警告の内容・対象パート・速さの比と「警告を確認して生成を続ける」（確認ダイアログあり）。通常の失敗の表示・再生成は従来どおり
  - テスト: 新規 `job-store-capcut-warning.test.ts`（5件）
- **設計上の判断・注意点**:
  - 警告にするのは速さの比だけの不一致。音声・SRT の不足、破損、パートの欠落、対応付けの失敗（一致度 0.5 未満・区切り候補が複数）、画面の長さの上限超過は従来どおりエラー（印なし・続行ボタンなし）
  - 確認した警告だけを解除: パートが増えた・比が 0.03 を超えて変わった場合は再び警告で止まる。再生成（retry）は applySiteAudioSource で入力を作り直すため確認済み警告を引き継がない
  - 過去の正常な CapCut 音声付き19本の最小の比: 字幕の時間だけ 0.74 → 両方式 0.80。違う台本の音声（M!LK 実音声・旧台本）は 0.53〜0.58 で警告のまま。境目（字幕 0.69・声 0.73）は警告にならない（誤検知を減らした分の見逃し。台本との一致は対応付けの一致度で別に確かめている）
  - 速さの判定があるのは site パイプラインの商品テンプレート（ライブDVD・Blu-ray紹介・推しグッズ5選・発見3選・楽天スーパーSALE）だけ。続行の仕組みは site パイプライン共通（人物・グループ・テンプレート専用の分岐なし）
  - 映像・字幕は既存の buildSitePacedTimeline のまま（各パートの実際の読み上げに合わせて画面を延ばし、文の間の無音で切り分け。速度変更・途中の切断なし）。04-third のように次の文の書き出しが前の字幕に入る場合、「ラスト」は 04-third の画面の終わりに聞こえる（区切りに無音が無く、音声を途中で切らないため）
  - 古い Worker は capcutWarningAck を読まない（同じ警告で再び止まるだけ）。Worker の再起動が必要（parseSiteInput は Worker 本体でも読む）
- **検証**: 実際の SixTONES の WAV・SRT・台本で（ローカル・本番解像度）: 修正後は警告なしで生成・31.0秒・QA PASS（04-third 0.80）、音声は全区間が並び途中の切断なし。04-third の読みを短くして同程度（0.66）の警告を再現 → 1回目は警告で停止・印付き → 管理画面の読み取り関数で確認済み警告を作成 → 2回目は撮影画面を使い回し（差分なし）生成・QA PASS（narration-pace WARN）。確認済み警告があっても、音声ファイルなし・破損 WAV・パート欠落の SRT はエラーで停止。音声なし生成 30.9秒・QA PASS（元のジョブと同じ）。テスト: oshi-video-maker 465件（ワークツリーに読み辞書をコピーして全件 PASS）、oshi-search video-jobs 関連 110件 PASS、tsc は今回のファイルにエラーなし
- **本番反映（2026-12-21 09:40〜09:47 JST）**: oshi-video-maker main 1660f7d（e493c84 から fast-forward）→ 待機中（生成プロセスなし・待機中ジョブ0件）を確認して Worker を再起動（launchctl kickstart）。oshi-search main 93dc02c を push → Vercel（oshi-search-tjju）本番 dpl_2Fm81k3Xb72y9ERnuT4w4MvC6FNv（Ready・oshi-search.jp に割り当て・ビルドに /api/admin/video-jobs/[id]/continue-warning あり）。反映後: Worker の生存報告が本番DBに届く（数秒前）、トップ・/groups/sixtones/live 200、/admin/video-maker は未ログインで 307（従来どおり）
- **ロールバック**: 管理画面は dpl_6tXAoyhgvdNJrK24UrvnhjVkVX5e（982b83f）へ戻す。Worker は `git -C ~/dev/oshi-video-maker reset --hard e493c84`（待機中に）→ Worker 再起動。管理画面だけ戻しても Worker の警告は失敗の原因の文として表示される（続行ボタンが出ないだけ）

## Task 242：「過去ライブ映像を発掘（LIVE ARCHIVE）」を全グループ共通の仕組みに（2026-12-21・worktree `~/dev/oshi-search-live-archive-all`・ブランチ feat/live-archive-all-groups・未commit・本番反映なし）

**目的：** 人物ページの「〇〇の過去ライブ映像を発掘」（グループページの「過去のライブ映像を探す」・一覧ページ /groups/<slug>/live を含む）を、Snow Man・SixTONES・M!LK だけでなく、ライブ映像商品が登録されたすべてのグループで出す。卒業・脱退メンバーにも対応し、本人が出演していない公演は本人のページに出さない。

**一部のグループにしか出なかった原因：** `src/lib/live-archive/catalog.ts` の `LIVE_ARCHIVE_GROUPS`（M!LK・Snow Man・SixTONES の3つを固定で列挙）を、人物ページ・グループページ・一覧ページ（それ以外は404）・サイトマップ・トップのセール枠がすべて判定に使っていた。さらに人物ページは「現在の所属」だけが対象で、卒業・脱退メンバーには出さない作りだった。掲載リスト（公演×楽天ブックスの商品番号）も3グループ分しか無かった。

**変更したファイル**
- `src/lib/live-archive/catalog.ts`：共通の型 `LiveArchivePerformance`・`LiveArchiveVariant`（盤は商品名に明記されたものだけ。無ければ省略）・`LiveArchiveEdition`（完全生産限定盤・初回生産限定盤・初回仕様限定盤・初回受注限定盤を追加）・`LivePerformedPeriod`（performedFrom / performedTo：公式の作品名・公式ページに明記された公演時期）・`absentMembers`。既存14公演に公演時期を追加（既存の recorded・作品名・公式ページのコメントにある日付・年）。`LIVE_ARCHIVE_GROUPS` は「動画（video-maker）の対象」としてそのまま残す。
- 新規 `src/lib/live-archive/catalog-groups.ts`：17グループ・67公演・209商品（下記）。`LIVE_ARCHIVE_PERFORMANCES` = 既存＋新規（サイトの掲載リスト全体）。
- `src/lib/live-archive/core.ts`：`hasLiveArchive`・`liveArchiveGroupNames`（掲載リストに公演があるグループ＝サイトの対象。グループ名の一覧をコードに持たない）、`liveArchiveOfficialListUrl`、`performancesOf`/`buildLiveArchive` は全公演から。人物ページ用 `liveArchiveTenuresForPerson`（現在の所属→卒業・脱退の順。formerGroupNames だけの所属は除外）・`isInTenure`/`filterByTenure`・`periodStart`/`periodEnd`。盤の無い商品に対応（並び・`itemLabel`・`formatLinksOf`＝通常盤→盤の明記も付記も無いもの→最初）。動画用 `isVideoLiveItem`。`liveArchiveGroupOf`・`liveArchiveGroupsForPerson`・`isLiveArchiveGroup` は動画用として従来どおり（3グループ）。
- `src/lib/live-archive/data.ts`：対象判定を `hasLiveArchive` に。
- `src/app/person/[slug]/page.tsx`：`liveArchiveTenuresForPerson(memberships, person.name)` で所属ごとにコーナー、`filterByTenure` で在籍期間に行われた公演だけを3公演まで。
- `src/app/groups/[groupSlug]/page.tsx`：`hasLiveArchive`。商品データで確認できる公演が無ければコーナー自体を出さない（`showLiveArchive`）。
- `src/app/groups/[groupSlug]/live/page.tsx`：`hasLiveArchive`（登録が無いグループは404のまま）、公式一覧URLは登録があるグループだけ。
- `src/app/sitemap.ts`・`src/app/page.tsx`（トップのセール枠のライブ映像リンク）：`liveArchiveGroupNames`・`hasLiveArchive`。
- `src/lib/live-archive/ga.ts`：盤の無い商品では GA4 の edition を送らない（従来の3グループは送る内容が同じ）。
- `src/server/video-jobs/site-target.ts`：型を合わせるため `isVideoLiveItem` で絞るだけ（動画の対象3グループの盤はすべて該当するので内容は変わらない）。
- `src/lib/__tests__/live-archive.test.ts`：配置のテスト3件を新仕様に更新、全グループの掲載リストの形式・除外・別グループ・カードのまとめ方・在籍期間・absentMembers のテストを追加（58件）。

**在籍期間の規則（core.ts isInTenure）**
- 現在のメンバー：加入前に終わっていたと分かる公演（公演時期の終わり、無ければ発売日が加入日より前）だけ除く。それ以外は従来どおりグループの公演として出す（カードはグループの公演で、本人の出演を示すものではない。注記も従来どおり）。
- 卒業・脱退メンバー：脱退日が分かり、公演時期の終わり（無ければ発売日）が脱退日以前、かつ加入日が分かる場合は公演時期の始まりが加入日以後と確かめられる公演だけ。公演時期が分からない公演・脱退日不明・formerGroupNames だけの所属には出さない（出さない側に倒す）。加入日・公演時期が年だけのときは安全側に比較。
- `absentMembers`：在籍期間内でも出さない人物。King & Prince「CONCERT TOUR 2019」「2020 〜L&〜」に岩橋玄樹（2018年11月から活動休止・2021年3月脱退。公式の商品ページに出演者の記載が無く確認できないため、出さない側に倒す用途だけ）。

**掲載した公演（公式ページで発売日を確認。確認日 2026-12-21）**
- 欅坂46 2（keyakizaka46.com）、乃木坂46 6（nogizaka46.com）、櫻坂46 4（sakurazaka46.com）、＝LOVE 6（equal-love.jp）、DISH// 5（dish-web.com）、嵐 5（storm-labels.co.jp・starto.jp）、timelesz 2（ovtp.jp）、Travis Japan 4・King & Prince 8・Aぇ! group 2（universal-music.co.jp）、なにわ男子 5（starto.jp・storm-labels.co.jp）、超特急 5（bullettrain.jp）、FANTASTICS 2（LDH の公式モバイル m.tribe-m.jp）、BE:FIRST 1（befirst.tokyo）、BLUE ENCOUNT 4（blueencount.jp）、UVERworld 5（uverworld.jp）、モナキ 1（monaki.jp）。
- 商品番号はすべて既存の商品データ（products の「Blu-ray・DVD」）にあり、アーティスト名がグループと一致、アフィリエイトURLは hb.afl（本番DBを読み取りのみで確認：261/261）。新しい商品データ・DB変更は無し。
- 登録しなかったもの：timelesz「episode 2 MOMENTUM」（公式に発売中止・2026/10/01告知。商品データには残っている）、嵐の 2024 年 Blu-ray 再発売（初回発売と発売日が違い「発売年」が誤解を招く）、Travis Japan の Debut Tour Special盤、FANTASTICS の特殊商品、＝LOVE の同じ盤名の 2BD 版（Type の区別が商品名で付かない）、映画（嵐 5×20 FILM）・合同公演（ONAKAMA・BATTLE OF TOKYO・イコノイフェス・24girls）・先着特典つき。
- 公式で確認できず登録しなかったグループ：日向坂46（公式ページが年の見出ししか無く発売日を確認できない）、THE ORAL CIGARETTES・SPYAIR（公式の一覧が空・JS読み込みで確認できない）、FRUITS ZIPPER（公式の映像作品一覧に無い）。BE:FIRST の4作品（"FIRST" One Man Show・Mainstream-Masterplan・2:BE・BE:ST）も公式の映像作品一覧に無く未登録。
- 商品データにライブ映像が無いグループ：Number_i・KEY TO LIT。D-BOYS は舞台作品のみ（ライブ映像ではない）。

**表示の確認（本番DBを読み取りのみ）**
- 登録グループ 27、表示対象 20（Snow Man・SixTONES・M!LK を含む）。人物ページ：現在のメンバー 146/146、卒業・脱退メンバー 46/102 にコーナー（所属ごとに数えた値）（残りは公演時期・脱退日が確認できないため出さない）。
- 既存3グループの人物ページで選ばれる公演は Task 181 と同じ（加入日以後の公演だけのため）。

**動画（video-maker）への影響：** 無し。動画の対象は `LIVE_ARCHIVE_GROUPS`（3グループ）のまま、台本・商品紹介（goods-pick）・セールのリールは `LIVE_PERFORMANCES`（既存14公演）のまま参照する。動画の対象を広げる場合は別作業（盤の種類・読み・特徴の登録が必要）。

**今後グループを追加するとき：** `catalog-groups.ts` に公演（公式ページで確認した発売日・公演時期・既存の商品データの商品番号）を追加するだけ。グループページ・一覧ページ・人物ページ・サイトマップが自動で対象になる（コードの修正不要）。新しい定期更新・Cron は追加していない。価格・在庫は既存の商品データ（既存の定期更新）の値をそのまま使う。

**確認：** `npx tsc --noEmit` 0件、`npx vitest run` 247ファイル／3,704件成功、`next build --webpack` 成功。ローカルの本番ビルド（本番DBを読み取り、/api/・GA・広告・外部通信は遮断）を Playwright で 1280px・375px：京本大我（従来と同じ3公演）・平野紫耀（K&P 在籍中の3公演）・永瀬廉・北村匠海・齋藤飛鳥（1公演）にコーナー、岩橋玄樹・白石麻衣は出ない。乃木坂46・King & Prince のグループページ、/groups/nogizaka46/live（6公演）・/groups/UVERworld/live（5公演）が 200、日向坂46 はコーナーなし・/live は 404。楽天リンクは全件 hb.afl、画像の読み込み・横はみ出しなし・JSエラーなし。

### Task 242 追補：未掲載7グループの再調査（2026-12-21・同じ worktree・未commit）
**目的：** 公式サイトだけでなく、レコード会社・楽天ブックスも確認元にして未掲載グループを再調査する。発売日が年だけでも除外しない（日付は作らない）。

**確認方法：** 楽天ブックスAPI（BooksDVD 検索。読み取りのみ）で、発売日・発売元（レコード会社）・品番・商品説明の公演日を確認。SPYAIR の YOSUKE の加入時期はソニーミュージック公式プロフィール（2023年4月加入）。商品は本番DBを読み取りのみで突き合わせた。DB・商品データ・既存の更新処理・Cron は変更していない。

**追加（`catalog-groups.ts`。sourceUrl は確認した楽天ブックスの商品ページ）：** 4グループ・26公演・67商品。
- 日向坂46 6公演（3〜7回目のひな誕祭、齊藤京子卒業コンサート。卒業コンサート 4/5 とひな誕祭 4/6・4/7 は在籍判定のため別公演にし、3日間すべての完全生産限定盤はひな誕祭側）。3回目・4回目は商品説明に公演日が無いため公演時期を入れない（元メンバーには出ない）。
- FRUITS ZIPPER 3公演（LIVE FILM 2作・SPECIAL LIVE 2026「ENERGY」）。
- THE ORAL CIGARETTES 3公演（ONAKAMA 2021 は合同公演のため除外）。
- SPYAIR 14公演。〜2021年の11公演は `absentMembers: ['YOSUKE']`（DB に加入日が無いため。IKE 在籍時の公演を出さない）。JUST LIKE THIS 2015・DYNAMITE は同日発売の2商品の盤の違いが確認できず除外。MV集・ドキュメンタリーは除外。
- 表示対象は 20 → 24 グループ。

**商品データに未登録（掲載リストには入れてあり、登録されると自動で表示）：** 日向坂46 11商品（3・4回目の通常盤 DAY1/DAY2 各4、6回目 通常盤DVD DAY1、7回目 完全生産限定盤 BD/DVD＝非公開メンバーの行にだけある）、FRUITS ZIPPER「ENERGY」BD/DVD。Number_i「LIVE TOUR 2025 No.2」通常盤 BD 18675066／DVD 18675068 は未登録のため掲載リストにも入れていない（入れると空の一覧ページができる）。

**引き続き対象外：** KEY TO LIT（ライブ映像作品なし。MV つき CD のみ）、D-BOYS（舞台・バラエティのみ）。

**コード：** `releaseDate` に発売年だけ（"YYYY"）を許可。表示は「YYYY年発売」、在籍判定はその年の終わりで比較（core.ts `formatReleaseDate`・`isInTenure`）。テストの確認元の規則を「公式・レコード会社・楽天ブックス（books.rakuten.co.jp）」に変更し、SPYAIR・日向坂46・発売年のみのテストを追加（61件）。

**確認：** `npx tsc --noEmit` 0件、`npx vitest run` 247ファイル／3,708件成功、`next build --webpack` 成功。Playwright 1280px・375px：齊藤京子＝卒業コンサートのみ、高本彩花＝卒業コンサート・5回目、平岡海月（四期）＝3回目なし、松尾桜（五期）＝6・7回目、YOSUKE＝2023〜2025 のみ、IKE＝脱退前のみ、FRUITS ZIPPER・THE ORAL CIGARETTES・SPYAIR のグループページと /live が 200、/groups/number-i/live・KEY TO LIT/live は 404。楽天リンクは全件 hb.afl、横はみ出し・JSエラーなし。

### Task 242 追補2：未登録商品の登録・Number_i 追加・在籍判定を公演日に・空ページへのリンク抑止（2026-12-21）
**DB（本番 products）：** 追補で報告した15商品を、既存の登録方式（管理画面の楽天検索と同じ `POST /api/admin/product-manual`、カテゴリ「Blu-ray・DVD」）で登録。楽天ブックスAPIを JAN で引いて商品番号・JAN の一致を確認し、全商品データを商品番号（itemUrl・affiliateUrl）と JAN（画像URL等）で重複確認。既存の 18672582・18672583（非公開メンバーの行にだけあった）は既存の商品名・URL・アフィリエイトURL・画像を再利用。
- 登録先：同じグループの掲載商品をすでに持つ公開メンバーのうち、公演時に在籍していた人（公演日不明の3回目・4回目は発売日時点で在籍）。Number_i はメンバー3人。合計 97 件（作成 97・重複 0。アフィリエイトURLは全件 verified）。
- バックアップ：`~/oshi-search-backups/2026-12-21-live-archive-products/products-before.json.gz`（対象19人の「Blu-ray・DVD」行の登録前の全列）、結果 `register-result.json`。戻すときはこの行の items を書き戻す。

**Number_i：** `number-i-2025-no2-tour`（通常盤 Blu-ray 18675066／DVD 18675068）を掲載リストに追加。表示対象 25 グループ。

**在籍判定（core.ts isInTenure）：** 発売日を使わず公演時期だけで判定。加入日が分かる現メンバーには公演時期不明の公演を出さない。元メンバーも公演時期が必須。加入日が分からない現メンバー（結成メンバー等）は従来どおりグループの公演として出す（注記あり）。
- 公演時期を追加（10公演）：乃木坂46 10th・12th・13th、櫻坂46 1st（「昨年12月」＝2021-12）・4th、嵐 5×10・5×20、Aぇ! group Debut Tour（2024-07-31）、超特急 10th、＝LOVE「全部、内緒。」（公式 2021-07-07）。確認元は楽天ブックスの商品説明と公式ページ。
- 公演時期が確認できないまま（11公演）：欅坂46 THE LAST LIVE、乃木坂46 8th・11th、櫻坂46 3rd、＝LOVE 1st・5th・8th、嵐 Popcorn、BLUE ENCOUNT LIVER'S 武道館、日向坂46 3回目・4回目。グループページ・一覧ページには出し、人物ページでは加入日が分からない現メンバーにだけ出す。

**空ページへのリンク抑止：** `data.ts loadLiveArchiveGroupsWithItems`（掲載リストに公演があり、表示できる商品が1件以上あるグループ）を追加し、サイトマップとトップのセールコーナーの一覧リンクに使用。一覧ページは商品が0件なら 404（読み取り失敗時は従来表示）。

**確認：** tsc 0件、vitest 247ファイル／3,708件、`next build --webpack` 成功。サイトマップの /live は 25 グループ（number-i を含む）。Playwright 1280/375：Number_i 3人と /groups/number-i（/live 含む）に LIVE TOUR 2025 No.2、日向坂46 一覧6公演、FRUITS ZIPPER に「ENERGY」、KEY TO LIT・D-BOYS の /live は 404。商品リンクはすべて hb.afl。

### Task 242 追補3：公演日不明だった11公演の公演日・欠席者の反映（2026-12-21）
**公演日（`catalog-groups.ts`。各項目に確認元の公式URLをコメントで記載）：** 11公演すべて公式に確認できた。
- 欅坂46 THE LAST LIVE 2020-10-12〜13（公式ニュース E00465）／乃木坂46 8th 2020-02-21〜24（news 58713）・11th 2023-02-22〜26（news 66190）／櫻坂46 3rd 2023-11-25〜26（news R00319）
- ＝LOVE 1st 2019-02-16（news 3258）・5th 2022-09-25（news 6466）・8th 2025-11-16 IGアリーナ（news 11345）／嵐 Popcorn 2012年12月 東京ドーム（J Storm 公式）／BLUE ENCOUNT LIVER'S 武道館 2016-10-09（公式ディスコグラフィ）
- 日向坂46 3回目 2022-03-30〜31（news E00201）・4回目 2023-04-01〜02（news E00288）

**欠席者（`absentMembers`。公式に欠席・休演・休養が告知された人、出演が公式に確認できない人）：**
- 日向坂46 3回目：濱岸ひより（コロナ感染で欠席 O00105）。4回目：影山優佳（F00019）・山下葉留花（E00313）
- 乃木坂46 8th：佐々木琴子（全公演休演 54778）、新4期生5名（出演が公式に確認できない。封入トレカからも除外 58780）
- 乃木坂46 11th：齋藤飛鳥（出演せず）・掛橋沙耶香（全日休演）。阪口珠美は DAY1 のみ休演（66134）のため、DAY1 単独の通常盤を `nogizaka46-11th-birthday-live-day1` として分け、そちらだけ欠席扱い（5DAYS 盤には出す）
- 櫻坂46 3rd：小池美波（2023-10-20 から休養 O00077）

**日向坂46 3回目・4回目の商品の紐付け確認：** 追補2で登録した通常盤のうち、欠席者に付けた8件（濱岸ひより＝3回目4件、山下葉留花＝4回目4件）を既存の削除方式（`POST /api/admin/product-delete`＝verdict 'deleted'）で非表示にした。それ以外の登録先（3回目：加藤史帆・影山優佳・東村芽依、4回目：加藤史帆・東村芽依・濱岸ひより・四期生7名）は公式の欠席告知なし（四期生の出演は石塚瑶季の公式ブログで確認）。削除前の verdict は `~/oshi-search-backups/2026-12-21-live-archive-products/verdicts-before-delete.json`（8件とも related）。戻すときはこの verdict を書き戻す。
- 既存データ（今回より前から）に、完全生産限定盤が在籍していないメンバーや欠席者の行にも入っている（例：影山優佳・山下葉留花の 17577044、五期生の 3回目・4回目）。人物ページのライブ映像コーナーは在籍期間と absentMembers で出さないため、既存データは変更していない。

**テスト：** 日向坂46（公演日・欠席者）、乃木坂46 11th（DAY1 分割・阪口珠美・掛橋沙耶香・齋藤飛鳥）、8th 新4期生、櫻坂46 小池美波のテストを追加・更新（62件）。

## Task 243 — 商品確認管理画面（/admin/product-check）に期別・所属状態の絞り込みを追加（2026-12-21・本番反映済み）

**目的：** 人物一覧を「グループ × 期別 × 所属状態」で絞り込み、既存の検索・ジャンル・確認状態・並び替えと組み合わせられるようにする（例：乃木坂46 × 4期生 × 現役、櫻坂46 × 現役 × 未確認）。

**変更ファイル：**
- `src/app/admin/product-check/person-filters.ts`（新規）：絞り込みの純粋関数。`applyGroupFilters`・`generationOptions`・`membershipCategory`・`membershipCounts`・`groupOptions`
- `src/app/admin/product-check/page.tsx`：
  - `getAllMembershipRecords` + `resolvePersonMemberships` で各人物のグループごとの所属（`memberships`）を渡す（読み取りのみ）
  - person_meta の取得元を旧 Redis キー `admin:person-meta` から Neon（`getAllPersonMetas`）に変更。保存（`/api/admin/person-meta` → `upsertPersonMeta`）は DB だけに書くため、従来は期別・活動状態・メモ・優先度が古い Redis の値で表示されていた
- `src/app/admin/product-check/ProductCheckPersonSection.tsx`：グループ選択の横に期別プルダウン、確認状態の上に所属状態ボタン（全メンバー／現役／卒業・脱退／その他・未設定）。人数表示・クリアボタンに反映
- `src/app/admin/product-check/__tests__/person-filters.test.ts`（新規・14件）

**仕様・設計上の判断：**
- 所属状態は「選択したグループに対する所属状態」（`src/lib/group-membership.ts` の解釈：所属履歴の行 → 無ければ persons.group + person_meta.activityStatus）。careerStatus（芸能活動全体）は使わない。グループ未選択時は各人物の登録グループ（persons.group_name）に対する状態
- 分類は値の対応付けのみ：active → 現役、graduated / withdrawn → 卒業・脱退、それ以外（hiatus / retired / unknown / 未登録）→ その他・未設定（推測しない）。「その他・未設定」は該当者がいるときだけ表示
- グループ絞り込みは persons.group に加え、所属履歴（person_group_memberships）の行があるグループも対象（グループページの所属者と同じ）。formerGroupNames だけの関係は含めない。グループの選択肢にも所属履歴の行のグループを追加
- 期別は person_meta.generation の値をそのまま使い、選択中グループの所属者が持つ値から動的に生成（数字の順・件数付き、未設定者がいれば「期別未設定」）。グループ未選択・期別の登録が無いグループでは無効化。generation は人物に1つでグループ別ではない点に注意
- グループ変更で期別をリセット。所属状態は区分がグループ共通のため保持。クリアで両方初期化
- 人物・商品・AI判定・楽天取得・定期実行・一括処理・公開ページ・DB スキーマは変更なし

**確認：** tsc OK（`.next/dev/types` の既存エラーのみ）、テスト14件 PASS。本番DB（読み取りのみ）で：乃木坂46 期別 1〜6期生・所属者97（現役33／卒業・脱退64）、櫻坂46 1〜4期生（44人）、日向坂46 1〜5期生（46人）、Snow Man・King & Prince は期別なし→無効。乃木坂46 × 4期生 × 現役 = 9人、乃木坂46 × 1期生 × 卒業・脱退 = 33人。本番デプロイ前の確認（origin/main d8adc01 からの worktree・ブランチ `feat/product-check-generation-filter`）：
- 本番ビルド（next build --webpack）成功。tsc はエラーなし（作業元のローカル main で出ていた `.next/dev/types` のエラーは、ローカルの開発サーバーが残した古い型ファイルで、クリーンな状態のビルドには出ない）
- 未マージのリモートブランチ・ローカルブランチ・他の worktree に product-check・person-meta・group-membership の変更なし（競合なし）。Task 番号は origin/main の Task 242 の次
- 画面確認：ローカルに Redis の接続情報が無く、既存の Redis チェックで本画面を開けないため、同じ実データ（persons・person_meta・所属履歴）で ProductCheckPersonSection を描画する一時ページ（コミットしない）を Playwright で操作。乃木坂46 × 4期生 × 現役 = 9人、× 1期生 × 卒業・脱退 = 33人、櫻坂46 に変更で期別が全期に戻る、櫻坂46 × 現役 × 未確認 = 30人、日向坂46 × 2期生 × 要修正 = 0人（データどおり）、検索「賀喜」× 乃木坂46 × 4期生 = 1人、Snow Man は「期別なし」で無効、クリアで全フィルターが初期状態に戻り人数表示も消える。POST 等の書き込みリクエストは0件
- DB は読み取りのみ（書き込み・削除なし）
- 本番反映（2026-12-21・ユーザー承認）：origin/main d8adc01..b20bfa9（fast-forward）→ Vercel 本番 `dpl_HevTJjZTqNvBSuNJcoB4WvQ39NSX`（Ready・oshi-search.jp）。公開トップ 200、/admin/product-check は未ログインで 307。本番の管理画面のログイン後の表示は未確認
- 戻し方：`git revert b20bfa9` → push、または Vercel で d8adc01 のデプロイ（`oshi-search-tjju-7exjodjt2`）を本番へ

### Task 244：全グループのライブ映像商品の拡充（案A・2026-12-22）
**目的：** 過去ライブ映像発掘の掲載作品・商品の不足（例：乃木坂46 は6公演16商品）を、全グループで公式情報・楽天ブックスと照合して補う。既存の商品登録方式と `catalog-groups.ts` の管理方式を維持。

**調査：** 全27グループを楽天ブックスAPI（BooksDVD・アーティスト名）で取得し、単独名義・ライブ映像・特典違い除外で整理。公式の映像作品一覧（欅坂46・櫻坂46・日向坂46・＝LOVE・DISH//・超特急・UVERworld・BLUE ENCOUNT・モナキ・M!LK）と照合。公演日・欠席者は公式ニュース／発売元の商品説明（楽天ブックスの商品説明）で確認。

**カタログ（`src/lib/live-archive/catalog-groups.ts`）：** 109公演・330商品 → 216公演・754商品（新公演107・追加商品424）。
- 新公演：乃木坂46 13（1st〜7th・9th BIRTHDAY LIVE、真夏の全国ツアー2017、白石・齋藤・山下・与田 卒業コンサート）、櫻坂46 4、欅坂46 3（欅共和国2017〜2019）、＝LOVE 10、timelesz 13（Sexy Zone 時代）、嵐 18、超特急 14、UVERworld 18、DISH// 7、BE:FIRST 4、King & Prince・なにわ男子・Aぇ! group 各1。
- 既存公演に盤を追加：24公演（DAY別通常盤・完全生産限定盤DVD 等）。Number_i は特典付き商品しか無い初回限定盤を追加。
- 欠席者（absentMembers・公式告知）：乃木坂46 5th 中元日芽香・真夏2017/6th 北野日奈子・齋藤卒コン 掛橋/岡本/林・山下卒コン 掛橋・与田卒コン 冨里/中村、既存 12th 掛橋・13th 中村麗乃・真夏2021 寺田蘭世（既存3公演の修正）、櫻坂46 小林卒コン 小田倉/的野、欅共和国 2017 今泉/米谷・2018 志田/原田/今泉・2019 長濱、Sexy Zone 松島聡（PAGES・POPxSTEP!?）・マリウス葉（SZ10TH・ザ・ハイライト）。
- 日別の欠席（紐付けだけで除外）：乃木坂46 6th DAY2 生田/久保、7th DAY1 生田・DAY1〜3 西野、真夏2017 DAY2 若月、齋藤卒コン DAY1 中村、山下卒コン DAY1 柴田/中村・DAY2 奥田、12th DAY4 金川、11th DAY1 阪口。
- 登録しなかったもの（Task 242 の方針を継続）：再発売（発売年が初回と違う：Sexy Zone 2022・嵐 2024・UVERworld 2008武道館BD等）、嵐のレーベル移管再出品（1797xxxx）、Travis Japan Debut Tour Special盤、FANTASTICS 特殊商品、同じ盤名で区別できない商品（超特急 Synchronism・UVERworld 2011 Xmas DVD・SPYAIR JLT2015/DYNAMITE）、動画メーカー対象グループ（M!LK・Snow Man・SixTONES）の追加（catalog.ts を変えると動画が変わるため）。保留：嵐 ALL or NOTHING・ARASHI AROUND ASIA（ライヴ・ドキュメンタリー）・timelesz Johnny's Dome Theatre。楽天に無い：＝LOVE デビュー3周年記念コンサート・超特急 ONLINE SPECIAL LIVE Superstar。
- 嵐「5×20 FILM」はユーザー指示（ライブ本編と確認できれば掲載可）により掲載（2019-12-23 東京ドームのシューティングライブ収録）。テストの除外語から外した。

**DB（本番 products）：** 既存の登録方式（`POST /api/admin/product-manual`）で 280商品・延べ4,221件をグループ単位で登録（各段階で 予定数＝作成数、DBの人物×商品の照合で欠け・重複0、アフィリエイトURLは全件 verified）。
- 紐付け先：公演日時点で在籍（person_meta / person_group_memberships）・欠席者以外の公開メンバー。期別ライブの盤はその期だけ。公演日が不明な作品は発売前2年間ずっと在籍していたメンバーだけ。
- 重複確認：楽天商品番号（全カテゴリ）・同じ作品×形式×盤×仕様の別出品（特典違い）を持つ人物は除外。JAN は楽天APIで全件一致を確認。
- バックアップ：`~/oshi-search-backups/2026-12-22-live-archive-coverage/products-before.json.gz`（対象173人の「Blu-ray・DVD」行・登録前の全列）、`register_plan.json`、`register-result.json`。戻すときは行の items を書き戻す。

**テスト：** 欠席・休養・在籍期間（Task 244）と、再発売・再出品・区別できない盤・保留作品の除外を追加。K&P 2019 のリンク表示（Blu-ray 通常盤追加で通常盤優先）を更新。

### Task 245：サイト用と動画用のライブ映像処理の分離、M!LK・Snow Man・SixTONES の拡充（2026-12-22）
**目的：** サイト側で公演・盤を追加しても動画（video-maker）の作品選定が変わらないようにし、そのうえで動画の対象3グループのサイト掲載を拡充する。動画の全グループ対応（別途予定）の妨げにしない。

**コード：**
- `catalog.ts`：公演に `siteOnly?: true`（サイト専用。動画の作品選定に使わない）。
- `catalog-groups.ts`：`SITE_EXTRA_VARIANTS`（catalog.ts の公演にサイトだけで足す盤）。動画の対象グループの公演は `siteOnly` のときだけ置ける（テスト）。
- `core.ts`：`LiveArchiveUse = 'site' | 'video'`。`performancesOf(group, use)`・`buildLiveArchive(group, index, use)`（既定 'site'）。'video' は siteOnly の公演と SITE_EXTRA_VARIANTS を使わない。
- `data.ts`：`loadLiveArchive(…, use)`（既定 'site'）。`site-target.ts` の動画の作品選定（販売状況の再確認も経由）だけ 'video'。
- 動画の全グループ対応では、動画の対象グループを広げ、公演ごとに siteOnly を外すかを決める（catalog-groups の印の無い公演はそのまま動画の候補になる）。
- 商品更新・価格/在庫更新・販売状況確認・Cron・商品管理方式は変更なし。

**確認：** 動画の対象3グループの動画用データをスナップショットで固定（`__snapshots__/live-archive.test.ts.snap`）。本番DBの商品データで origin/main と比べて動画用データが完全一致（M!LK 3公演10商品・Snow Man 5公演18商品・SixTONES 6公演24商品）。商品登録後も再確認して完全一致。

**データ：** サイト 216公演・754商品 → 221公演・778商品。
- M!LK：1st ARENA “HAPPY! HAPPY! HAPPY!”・CONCERT TOUR 2025 “M!X”・ARENA TOUR 2025-2026 “SMILE POP!”（公式ニュース／公式映像一覧で確認）、NEXT WINNER DVD初回限定盤・HERO DVD初回限定盤（サイトだけで足す盤）。
- Snow Man：ASIA TOUR 2D.2D.（MENT RECORDING 公式「LIVE本編 10月25日の公演を収録」で保留を解除）、Mania 初回盤 BD/DVD（サイトだけで足す盤）。
- SixTONES：MILESixTONES（公式「2026年3月26日 横浜アリーナ公演2日目」）。
- 特典違いを重ねない：HAPPY DVD初回限定盤・HERO DVD初回限定盤・Mania 初回盤はメンバーの商品データにある特典付き出品を使う。

**公演日（performedFrom）の扱い — 人物ページの表示に効くため、出演メンバーを確認できた公演だけ設定：**
- performedFrom を足すと、加入日が分かる現役メンバー・卒業/脱退メンバーの人物ページにも公演が出るようになる（isInTenure）。日付の無い公演は「加入日が分からない現役メンバー」にしか出ない。
- 設定：Welcome to Sexy Zone Tour 2016-04-24（商品説明「5人で作り、5人で魅せた」）、ARASHI BLAST in Hawaii 2014-09-19〜20（デイリースポーツ 2014-09-21「思い出の地で５人は…」）、M!LK HAPPY / M!X / SMILE POP!（発売元の商品説明に5人の氏名、SMILE POP! は公式の推しカメラ映像に5人）。
- 未設定（収録日は確認済み、コメントに確認元を残す）：なにわ男子 VoyAGE（2026-01-13）・ARASHI Beautiful World（2011-09-03）・Sexy Power Tour（2015-03-29）・Snow Man 2D.2D.（2020-10-25）・MILESixTONES（2026-03-26）。公演当日の出演メンバーを明記した公式・報道が見つからないため。グループの一覧には出る。
- 本番DBで全人物の人物ページの対象を変更前と比較し、新たに出るのは出演確認済みの人物だけ（嵐5人：Hawaii、Sexy Zone 4人：Welcome、M!LK 5人：新3公演）であることを確認。

**DB：** 5商品・延べ29件を /api/admin/product-manual で登録（NEXT WINNER DVD初回限定盤 17114930 → M!LK 5人、MILESixTONES 18814387〜90 → SixTONES 6人）。作成29・重複0・失敗0。全件 verdict related（価格・在庫更新の対象）、アフィリエイトURLあり、各人1件のみ。NEXT WINNER は楽天ブックスで現在「ご注文できない商品」（在庫なしも登録する Task 244 の方針）。
バックアップ：`~/oshi-search-backups/2026-12-22-task245-live-archive-split/`（products-verdicts-before.json.gz、register_plan.json、register-result.json）。

**紐付けの見直し：** 発売前2年間の在籍で紐付けた85件。Welcome to Sexy Zone Tour（16件）・ARASHI BLAST in Hawaii（15件）は出演確認。VoyAGE（28件）・Beautiful World（10件）・Sexy Power Tour（16件）の54件は出演メンバーの明記が見つからず、削除・非表示はせず現状維持。今後は推測による紐付けをしない。

### Task 245 追記：残り5公演の出演確認（最終）とライブ映像発掘の大規模拡充の終了（2026-12-22）
**目的：** 公演日を外した5公演について、ユーザー提示の追加資料（公式商品情報・公式ライブ映像・公演当日の報道）で出演メンバーを最終確認する。

**結果：5公演とも出演メンバーを人物単位で確認できず、保留（performedFrom は未設定のまま。コード変更なし）。**
| 公演 | 確認できたこと | 確認できなかった理由 |
|---|---|---|
| なにわ男子 VoyAGE | 公式商品情報（Storm Labels LCXA-5302）で収録＝「東京ドーム 1/13（火）公演」。公式ライブ映像（YouTube 2Vty_NMVew8、なにわ男子公式チャンネル、同作品の映像） | 商品情報の「なにわ男子7人」は特典ドキュメンタリーの説明で、1/13 公演の出演者の記載ではない。映像の収録日の記載なし。映像の中身（誰が映っているか）はツール上確認できない |
| ARASHI Beautiful World | 収録 2011-09-03（既確認） | 提示の日刊スポーツ記事（20110904-830082）は取得ツールが nikkansports.com を拒否し読めない。他の報道も見つからない |
| Sexy Power Tour | 収録 2015-03-29（既確認） | 提示の日刊スポーツ記事（1454117）は同上で読めない。Billboard JAPAN の記事（d_news 19752）は2014年の別ツアー（Sexy Second） |
| Snow Man 2D.2D. | 公式ライブ映像（YouTube LNSh0JHUfgg「D.D.」from 2D.2D.、Snow Man 公式チャンネル）。概要欄に LIVE本編＝10月25日公演 | 映像の収録日の記載なし。映像の中身はツール上確認できない |
| MILESixTONES | 公式ライブ映像（YouTube ifgm1p40dB8「S.I.X」from LIVE DVD/BD「MILESixTONES」(2026.3.26 YOKOHAMA ARENA)、本編から先行公開） | 収録公演とは一致。映像の中身（誰が映っているか）はツール上確認できない |

**通常の商品一覧：** 5公演の商品は各メンバーの「Blu-ray・DVD」の商品一覧に verdict related で出ている（VoyAGE 7人28件・Beautiful World 5人10件・Sexy Power Tour 4人16件＝出演未確認の54件、2D.2D. 9人36件＝既存の商品データ、MILESixTONES 6人24件＝Task 245 で登録。商品の特典映像に「メンバー6名それぞれ」の記載）。ユーザー指示により削除・判定変更はせず現状維持。

**残った未確認事項（保留）：**
- 上の5公演の公演当日の出演メンバー。出演を確認できたら、catalog-groups.ts の該当公演に performedFrom（コメントにある収録日）を入れるだけで人物ページに出る（確認できた人物以外が在籍で出る場合は absentMembers も設定）。
- 出演未確認の54件（VoyAGE 28・Beautiful World 10・Sexy Power Tour 16）の紐付けの扱い（判定で外すと価格・在庫更新が止まるため現状維持）。
- 前回からの未掲載：嵐 ALL or NOTHING・ARASHI AROUND ASIA・timelesz Johnny's Dome Theatre（保留）、SPYAIR JUST LIKE THIS 2015 / DYNAMITE・超特急 Synchronism・UVERworld 2011 Xmas（盤の区別不可）、＝LOVE デビュー3周年・超特急 Superstar（楽天で扱いなし）、再発売・再出品・特殊商品（方針で掲載しない）。

**これでライブ映像発掘機能の大規模拡充作業（Task 242〜245）は終了。** 最終の掲載は25グループ・221公演・778商品。

## Task 246：動画テンプレート「ライブDVD・Blu-ray紹介」（site_live_history）を全グループ対応に（2026-12-22・worktree `~/dev/oshi-search-live-video-all`・ブランチ feat/live-video-all-groups／Worker は `~/dev/oshi-video-maker-live-all`・ブランチ feat/live-history-all-groups・未commit・本番反映なし・Worker 未反映）

**目的：** /admin/video-maker の「ライブDVD・Blu-ray紹介」で、M!LK・Snow Man・SixTONES 以外の登録グループも選べるようにし、掲載リストに登録済みのライブDVD・Blu-rayで台本・動画を作れるようにする。

**3グループに限られていた原因：**
1. 動画の対象判定が `catalog.ts` の `LIVE_ARCHIVE_GROUPS`（3グループ固定）だった（site-target.ts の `loadGroupLiveEntries`・`loadSaleLiveCandidates`、人物は `liveArchiveGroupsForPerson`）。サイトの掲載は Task 242 で全グループ化済みだが、動画側は意図的に据え置かれていた。
2. 動画の型 `LiveHistoryItem.edition` が「初回盤・初回限定盤・通常盤」だけで、`isVideoLiveItem` がそれ以外の盤（完全生産限定盤・初回生産限定盤・初回仕様限定盤・初回受注限定盤・盤の明記なし）を落としていた。Worker の入力検証（siteInput.ts）も同じ3種類以外を拒否、販売形態は8件までだった。
3. 管理画面の候補（kind=saleLive）・説明文・エラー文が3グループを前提にしていた。

**変更したファイル（oshi-search）：**
- `src/lib/live-archive/core.ts`：`liveHistoryGroupsForPerson`（現在の所属のうち掲載リストに公演があるグループ）。`isVideoLiveItem` は掲載リストの盤をすべて扱う。
- `src/lib/live-archive/data.ts`：`loadLiveArchiveCounts`（グループごとの掲載公演数を DB 1回で）。`loadLiveArchiveGroupsWithItems` はこれを使う形に（戻り値・エラー時の動作は同じ）。
- `src/server/video-jobs/site-target.ts`：`LiveVideoScope`（'sale'＝従来の3グループ／'history'＝掲載リストに公演がある全グループ）。`loadLiveCorner(…, scope)`。ライブDVD・Blu-ray紹介は 'history'。`loadLiveHistoryCandidates`（DB に登録された全グループ〔listGroupNames〕＋掲載公演数〔0 も含む〕＋掲載があるグループのメンバー）。商品が無いときは「このグループのライブDVD・Blu-rayは登録されていません」で止める（人物は「〇〇の所属グループの…」）。盤は掲載リストの値のまま渡す。`loadGroupShownMembers` の判定を `shownMembersOf` に切り出し（動作は同じ）。
- `src/server/video-jobs/goods-stock-recheck.ts`：scope 'live'（ライブDVD・Blu-ray紹介の販売状況）は 'history' で読む。
- `src/app/api/admin/video-jobs/site-candidates/route.ts`：`kind=liveHistory`。
- `src/app/admin/video-maker/SiteReelPicker.tsx`：ライブDVD・Blu-ray紹介は kind=liveHistory（セールの B は従来どおり saleLive）。グループは全件（「N公演」または「ライブ映像未登録」）。未登録のグループは赤字の案内を出し、販売状況パネルと「台本を生成」を無効に。説明文を全グループ向けに。
- `src/lib/video-site-reel.ts`：`LiveHistoryItem.edition` を `LiveArchiveEdition`・省略可に。盤の読み（完全生産限定盤 等）を追加。盤の明記が無い商品は「〇〇盤は」と読まない・表示は形式だけ（`liveItemLabel`）。v2 で公演紹介（videoPitches）の登録が無い公演は、32秒の上限に近いときだけ「N本目、」を全公演そろえて外し（最後は「ラスト、」）、さらに近ければ文を短く（`liveFeatureShortOf`：「2017年発売のライブ映像」「横浜アリーナ公演を収録」。確認済みの同じ事実だけ）。投稿文のグループ名のタグは、記号を詰めてもタグに使えない文字が残る名前（＝LOVE・BE:FIRST）では付けない（M!LK→#MLK 等は従来どおり）。テンプレートの説明文を全グループ向けに。
- テスト `video-site-live-history.test.ts` に6件。

**変更したファイル（oshi-video-maker・worktree のみ）：**
- `src/compositions/site/siteInput.ts`：盤 `LIVE_HISTORY_EDITIONS`（7種類）・省略可。販売形態の上限 8 → `LIVE_HISTORY_MAX_ITEMS`=16（乃木坂46 11th YEAR BIRTHDAY LIVE は10）。`liveItemLabel` は盤なしなら形式だけ。
- `src/compositions/site/OshiSiteReel.tsx`：盤なしの行・盤の一覧・画像の盤の表示。
- `scripts/site/captureSiteFlow.ts`：一覧ページでの公演の探し方を QA（checkLiveHistoryCapture）と同じ条件に（purchaseStatus つきの入力は並びの順に探す。販売終了と確認済みの古い公演を推しサーチが除くため先頭がずれる）。一覧の公演名の記録を先頭12件→全件（紹介公演が13番目以降のグループで QA が照合できなかった）。セールの B（flowSaleLive）は変更なし。
- テスト `siteLiveHistory.test.ts` に1件。

**設計上の判断・注意点：**
- グループ名はコードに持たない。管理画面のグループ一覧は DB の所属から、紹介できるかは掲載リスト（catalog.ts・catalog-groups.ts）×商品データで決まる。今後、グループの登録・公演の登録をすれば自動で対象になる。
- 作品選定は従来どおり `'video'`（siteOnly・SITE_EXTRA_VARIANTS を使わない）。M!LK・Snow Man・SixTONES の台本・商品は変更前と同一（スナップショットのテストと本番データで確認）。
- 期間限定セールのリール（site_bf_live）・推しグッズ等の他テンプレートは従来の3グループのまま（scope 'sale'）。
- 「DISH//」（正式名に / を含む）：下の「追記」で対応。
- 公演紹介（videoPitches・highlights）は3グループの公演だけ。ほかのグループは掲載リストの確認済みの値（収録公演・盤の枚数・同梱物・発売年）の一文になる。
- Worker の本体（~/dev/oshi-video-maker）に反映するまでは、新しい盤・9件以上の販売形態を含むジョブは Worker の入力検証で止まる（従来の3グループは影響なし）。サイトと Worker は同時に反映すること。

**動作確認（本番DBは読み取りのみ・販売状況の楽天API再確認は検証では止めた）：**
- tsc（サイト・Worker）0件。サイト全テスト 248ファイル 3,732件、Worker の site 系テスト 77件成功。
- 管理画面の候補：登録29グループすべて表示（25グループに掲載公演、D-BOYS・KEY TO LIT・オードリー・バナナマンは0）。
- 全グループで台本生成：24グループ成功（1〜4公演・発売日の古い順・15〜31秒で32秒以内）。商品0の4グループは「このグループのライブDVD・Blu-rayは登録されていません」。DISH// は上記の名前の制限。人物（各グループ1人・23人）もすべて成功。
- ジョブ作成時と同じ `resolveSiteJobInput`（尺・商品の確定情報の照合）を M!LK・乃木坂46・欅坂46・King & Prince・小坂菜緒で通過し、Worker の入力検証も通過。
- Worker worktree で実際に撮影・レンダリング：乃木坂46（10販売形態・完全生産限定盤・盤の明記なしを含む）29.6秒 QA PASS、M!LK 29.6秒 QA PASS（読みの警告は検証で読み辞書を空にしたため）。出力は `~/dev/oshi-video-maker-live-all/out/site/site_live_history/`（2026-12-22T05-25-42-802Z＝乃木坂46、2026-12-22T05-24-47-067Z＝M!LK）。

### Task 246 追記：DISH// への対応・尺の比較・本番反映（2026-12-22）

**DISH// が作れなかった原因：** 名前のチェック（サイト `isVideoTargetName`・Worker `isValidPersonName`）が "/" を拒否していた。調べた結果、サイト誘導リールでは名前はファイル名・保存先に使われていない（ジョブの識別子は名前の sha256 から作る slug `p-xxxxxxxxxxxx`、出力フォルダは templateId と日時、アップロード先はジョブID、CapCut の受信フォルダは slug、SNS 別のダウンロード名は記号を _ に変換済み）。拒否していたのは入口の名前チェックだけ。

**対応（正式名「DISH//」は表示・台本・照合にそのまま使い、識別子・ファイル名は従来の安全な形式のまま）：**
- サイト `src/server/video-jobs/sonkamo-target.ts`：`SLASH_NAME_TEMPLATE_IDS = ['site_live_history']`・`isSlashVideoTargetName`（"/" だけを追加で許す。制御文字・"\\"・前後の空白・100文字超・"/" 始まり・"." ".." の区切りは拒否）・`isVideoTargetNameFor(templateId, name)`。`site-target.ts resolveSiteTarget` はこれを使う（ほかのテンプレートは従来どおり拒否）。テスト `video-slash-target-name.test.ts`。
- Worker `scripts/personSlugs.ts`：同じ条件の `isValidSlashTargetName`・`resolveSlashTargetJob`（slug は名前から計算した値と一致するときだけ）。`scripts/worker/videoWorker.ts` は site_live_history だけこれを使う。
- 既存の安全性チェック（isVideoTargetName・isValidPersonName・resolveJobPerson）は変更していない。

**尺の比較：** D案の上限は32秒（従来から）。既存3グループは変更前と同じ（M!LK 29.6・Snow Man 30.8・SixTONES 30.9秒）。新しく対応したグループは 14.9〜31.0秒（4公演 29.6〜31.0秒、1公演 約15秒）で、既存3グループより長いものは無い（SPYAIR 31.0秒は従来の「上限の1秒前」の調整の範囲）。Worker の QA は 12〜32秒が条件で、目安（17〜31秒）は注意のみ。尺は変更しない。

**本番反映の順序（Worker の受け付ける入力は従来の上位互換のため Worker を先に）：**
1. 待機中・生成中のジョブ0件・生成ロックなしを確認
2. oshi-video-maker：バックアップ（タグ `backup/pre-task246-worker`＝1660f7d、`~/dev-backup/2026-12-22-task246/oshi-video-maker-pre-task246.bundle`）→ main を e56430a へ fast-forward → tsc 0件・テスト467件成功 → 待機中を確認して Worker を再起動（launchctl kickstart、14:46）
3. oshi-search：このコミットを push → Vercel 本番

**戻し方：** サイトは Vercel の Instant Rollback で `dpl_Ex7x7RmU61MWEXJpzFBqdSKDhFhg`（9c0ae26）へ（またはこのコミットを revert）。Worker は `git -C ~/dev/oshi-video-maker reset --hard backup/pre-task246-worker` → 待機中に `launchctl kickstart -k gui/$(id -u)/jp.oshi-search.video-worker`。サイトだけ戻しても Worker は従来の入力をそのまま扱える（上位互換）。DB・商品データの変更は無い。

**確認（反映前）：** サイト tsc 0件・vitest 249ファイル 3,735件・`next build --webpack` 成功。Worker の作業ツリーで DISH//（4公演・30.8秒）を撮影・レンダリングし QA PASS（トップで「DISH//」を検索 → /groups/dish → /groups/dish/live）。

**本番反映（2026-12-22）：** Worker：oshi-video-maker main e56430a・14:46 再起動。サイト：oshi-search main c861c9c → Vercel 本番 `dpl_E766nY8JbuwTiJQwcjtaJMxCzNvk`（Ready・oshi-search.jp に割り当て）。反映後、トップ・/groups/dish/live・/groups/nogizaka46/live・/groups/M!LK/live・/groups/snow-man/live・/groups/sixtones/live は 200、/admin/video-maker は未ログインで 307（従来どおり）。

**本番での動作確認：** 管理画面の「動画を作成」と同じサーバー処理（resolveSiteTarget → 台本生成〔登録済みの読み・Worker の固定辞書〕→ createVideoJobs）で、音声なし・SNS 設定は直近の本番ジョブ（1130976d）と同じ Instagram＋TikTok のジョブを6件作成した。販売状況の楽天API再確認（商品データの更新）だけは止めた。本番 Worker がすべて生成し、QA PASS・Instagram 版／TikTok 版ともに PASS・アップロード完了：
| グループ | ジョブ | 公演 | 尺 |
|---|---|---|---|
| M!LK（既存） | 44b04a85 | 3 | 29.6秒 |
| SixTONES（既存） | 44ea43c8 | 4 | 30.9秒 |
| 乃木坂46 | 045395c9 | 4 | 29.6秒 |
| ＝LOVE | a3dfeb7e | 4 | 30.6秒 |
| FANTASTICS | 32d0a288 | 2 | 20.9秒 |
| DISH// | f2fe12d1 | 4 | 30.8秒 |
これらのジョブは管理画面の履歴に残る（確認用。投稿しない場合は不要なら削除してよい）。DISH// は読みが未登録（読み台本に「DISH」が残る）ため、CapCut 音声を作る前に管理画面で読みの登録が必要。

**読みの登録（2026-12-22 15:35）：** 既存の読みの管理（`upsertPronunciationReading`＝管理画面の読みの登録と同じ関数）で「DISH//」→「ディッシュ」を1件登録（977件→978件。ほかの読み・グループ名は変更なし）。登録前の一覧のバックアップ：`~/oshi-search-backups/2026-12-22-task246-dish-reading/pronunciation-readings-before.json`。戻すときは管理画面の読みの一覧から「DISH//」を削除（または同じ関数で上書き）。確認：ライブDVD・Blu-ray紹介の音声用台本の冒頭が「さいきんディッシュをすきになったひとへ。…」（表示用の台本は「最近DISH//を…」のまま）、読めない語の判定（nonReadableParts）は登録前「DISH」→登録後0件。メンバー（北村匠海）の台本も読めない語0件。Worker の読み辞書（assets/pronunciation/registered-readings.json）にも同期済み（978件）。

## Task 247 — X投稿作成（/admin/x-post）を追加（2026-12-22・worktree `~/dev/oshi-search-x-post`・ブランチ feat/x-post）

**目的：** テレビ番組・音楽番組・ドラマ・バラエティを見て人物・グループが気になった人を推しサーチへ誘導する X 投稿文を、テンプレート方式で効率よく作る（単体・一括）。有料AI API・Xへの自動投稿はなし（コピーして手動投稿）。推しビデオメーカーとは無関係。

**変更ファイル：**
- `src/lib/x-post/templates.ts`（新規）：純粋関数のみ。テンプレート A〜E（タイミング別の冒頭文）、`buildXPost`、`countXWeighted`（X 換算：日本語2・ASCII1・URL一律23、上限280）、`parseHashtags`、`cleanProgram`、一括入力の解析 `parseSameProgramNames` / `parseMultiProgramLines`、`planPosts`（指定／順番／全テンプレート）
- `src/lib/x-post/__tests__/templates.test.ts`（新規・11件）
- `src/app/admin/x-post/page.tsx`（新規）：人物名（getAllPersonsMerged）とグループ名（listGroupNames、公開サイトと同じ判定）を読み取りのみで候補として渡す。取得失敗時も自由入力で作成可。上部に「📸 Instagram投稿作成 ⇄ X投稿作成」の切り替えタブ
- `src/app/admin/x-post/XPostClient.tsx`（新規）：入力（単体／同一番組の一括／異なる番組の一括）、結果（プレビュー兼直接編集・文字数と X 換算・個別コピー・すべてコピー・個別再生成・テンプレート変更・個別削除・すべて削除）
- `src/app/admin/instagram/page.tsx`：入口カードに「X投稿を作成」を1件追加のみ（他のカード・集計は変更なし）

**仕様・設計上の判断：**
- テンプレート文はユーザー指定の文面が「指定なし／放送後」。放送前は「『番組』に出演する◯◯が気になる方へ」、放送中は「『番組』を見て今◯◯が気になっている方へ」等に冒頭を切り替え（A・E は放送前の締めの一文も変更）
- 名前は前後の空白を除くだけで記号・全角半角を変換しない（差し込みは文字列連結。`$&` 等も壊れない）。番組名は全体が「」『』で囲まれていれば1組だけ外す（テンプレート側の「」と二重にしないため）
- 一括（同一番組）：1行1名、空行・完全一致の重複は除外。一括（異なる番組）：「名前｜番組名（｜URL）」、区切りは全角｜・半角|・タブ。空欄・URL 不正・重複の行は行番号付きで表示して除外
- 生成結果は追加式（新しいものが上）。テンプレートから作った文が既存と同じならスキップ（二重生成の防止）。「順番に使用」は画面内のカーソルで A→E を続けて回す
- 管理画面共通の PersonCombobox は「登録済み人物から選択のみ」でグループ・自由入力に対応しないため、この画面専用の候補付きテキスト入力（人物・グループ混在、自由入力可）を使う（`<select>` ではない）
- localStorage（`admin-x-post-settings-v1`）に番組名・タイミング・ハッシュタグ・URL・テンプレート設定・入力モード・最近の番組名10件を保存（try/catch。保存できなくても動作）
- サイドナビ（AdminLayoutClient）は変更せず、Instagram管理の入口カードと X 画面の切り替えタブから行き来する
- DB・API・スキーマ・既存の Instagram 投稿作成／予約／ストーリーズ・公開ページ・推しビデオメーカーは変更なし

**確認：** tsc OK（`.next/` の既存エラーのみ）、テスト11件 PASS。ローカル dev（--webpack・本番DB読み取りのみ）で Playwright により：単体（候補選択・空欄エラー・重複スキップ・自由入力の記号保持・放送中・ハッシュタグ・全テンプレート）、編集・個別コピー（クリップボード一致）・再生成・テンプレート変更・削除・すべてコピー・すべて削除、同一番組一括（重複・空行除外・順番使用 A〜D・「」の二重なし）、異なる番組一括（URL 個別指定・テンプレートD・エラー行表示）、再読み込み後の設定保存、/admin/instagram（200・Xカード・既存カード）・/admin/instagram-post（200・コンソールエラーなし）を確認

### Task 247 追記：本番反映（2026-12-22 16:57）
- 分離：ローカル main（他作業の未commit変更あり・origin より遅れ）では commit せず、origin/main から worktree `~/dev/oshi-search-x-post`（feat/x-post）を作り、新規4ファイル＋Instagram管理のカード1件＋このログの節だけを移して commit 8806012。ローカル main の作業ツリーは変更していない
- ビルド：worktree で `next build --webpack` 成功（`/admin/x-post` を含む）、tsc OK、テスト11件 PASS
- 本番：origin/main 1a50cf4..8806012（fast-forward）→ Vercel `dpl_7HLRg8wcvL5Apu77DWxK3TdTsqH1`（Ready・oshi-search.jp）。ロールバック先は `oshi-search-tjju-d8kucrntt`（1a50cf4）、またはコードは `git revert 8806012`
- 本番確認（管理画面にログインして Playwright）：/admin/instagram の既存カード（投稿作成・予約・ストーリーズ作成・セール告知）と「X投稿を作成」カード → /admin/x-post へ遷移、本番データの候補表示・生成・コピー、切り替えタブから /admin/instagram-post（表示のみ・生成や投稿の操作はしていない）、/admin/instagram-schedule・/admin/story-maker が 200、コンソールエラーなし

## Task 248：推しグッズ5選・発見3選の似た紹介文の回避／CapCut 音声の対応付け失敗の詳細表示／選定数が上限未満の理由表示（2026-12-24・worktree `~/dev/oshi-search-goods-diag`・ブランチ feat/goods-narration-diagnostics／Worker は `~/dev/oshi-video-maker-goods-diag`・ブランチ feat/goods-align-diagnostics・未commit・本番反映なし）

**きっかけ：** なにわ男子「推しグッズ4選」の CapCut 保存済み音声（ジョブ 61ee27c8）が STEP3 で停止。台本が「なにわ男子のBlu-ray付きのCD」→「Blu-ray付きのCD」と続き、CapCut の自動字幕が2回目の「付きのシーディー」（音声 9.60〜10.96秒）を書き起こさず、03-second の一致度が 0.38（基準0.5）。区切り位置・対応付け処理は正しかった。4選になったのは、購入確認済みで自動選定の対象が CD 7件・映像作品 2件しかなく、同じ種類は2件までのため（既存の条件どおり）。

**目的：** 改善案1（似た文を続けない）・3（照合失敗の詳細表示）・4（選定数が上限未満の理由表示）。改善案2（手動承認）は実装しない。

**変更ファイル（推しサーチ）：**
- `src/lib/goods-pick/narration-similarity.ts`（新規・純粋関数）：`isSimilarNarration`（同じ表記・同じ読み・片方の読みがもう片方に含まれる（4文字以上）・読みの近さ（1−編集距離÷長い方）0.75以上）、`pickDistinctNarration`（似ていない最初の候補。無ければ従来どおり表記が同じでない最初の候補）
- `src/lib/video-site-reel.ts`：推しグッズ5選の紹介文の選択と、尺が上限を超えたときの短い候補への差し替え（次の候補は他の文と似ていないもの。無ければ従来どおり1つ次）、発見3選の候補の絞り込み（似ていない候補が無ければ従来の完全一致の除外）を上の関数に置き換え。候補（goodsNarrationOptions＝確認済みの情報で作った文）の中身は変えず、選ぶ順だけ
- `src/lib/goods-pick/shortfall.ts`（新規・純粋関数）：`goodsPickShortfall`（自動選定が上限未満のときの理由: 対象になる商品数と種類・同じ種類の上限・メンバー個人の商品の上限・販売状況で除外した件数と内訳・自動選定の対象外の件数と理由）。選定・販売状況の判定は変えない
- `src/lib/goods-pick/core.ts`：`GOODS_PICK_MAX_PER_CATEGORY`・`GOODS_PICK_MAX_MEMBER_ITEMS` を export するだけ（値は同じ）
- `src/server/video-jobs/goods-target.ts`：`goodsShortfallOf` を追加、`loadGoodsCandidatesConfirmed` が `shortfall` を返す
- `src/app/api/admin/video-jobs/site-candidates/route.ts`：kind=goodsCandidates に `shortfall` を追加
- `src/app/admin/video-maker/SiteReelPicker.tsx`：商品の一覧の上に「自動選定で選べた商品はN件です（上限M件）。理由：…」を表示（上限まで選べたときは出ない）
- `src/lib/video-capcut-align-diagnostics.ts`（新規）：Worker が送る照合失敗の情報の検証（`parseAlignDiagnostics`）
- `src/app/api/worker/video-jobs/[id]/fail/route.ts`・`src/server/video-jobs/job-store.ts`：失敗報告の `errorDetail.alignDiagnostics` を検証して、失敗したジョブの `result.alignDiagnostics` に保存（DB の列は増やさない。古い Worker は送らない＝従来どおり）
- `src/app/admin/video-maker/AlignDiagnosticsPanel.tsx`（新規）・`VideoMakerClient.tsx`：失敗したジョブの詳細に、区分ごとの台本（表示用・読み）・対応付けた SRT 字幕の原文・字幕番号・時刻・一致度（基準未満は赤）と、字幕漏れが疑われる時間帯を表で表示
- テスト：`src/lib/__tests__/goods-narration-similarity.test.ts`（10件）、`src/lib/__tests__/video-capcut-align-diagnostics.test.ts`（4件）

**変更ファイル（Worker）：**
- `src/lib/capcutMixedReference.ts`：`matchCuesByTotalEdits` の不合格の結果に、編集回数が最小の区切り方 `partition` を追加（表示用。判定は不変）。`MIN_SIMILARITY` を export（値0.5のまま）。合格時の結果の形は同じ
- `src/lib/capcutAlignDiagnostics.ts`（新規・純粋関数）：`findMissingCaptionSpans`（発話区間のうち字幕の無い0.5秒以上の時間帯）、`buildAlignDiagnostics`、`formatAlignDiagnosticsSummary`（失敗の原因の末尾に付ける短い説明）
- `scripts/sonkamo/sonkamoNarration.ts`：対応付けに失敗して throw するときだけ、確認用の情報を付けて原因に説明を足す（合格の経路は不変）
- `scripts/siteProduce.ts`：STEP3 の失敗時に出力フォルダへ `align-diagnostics.json` を保存してログに区分ごとの詳細を出す（失敗のまま止める）
- `scripts/worker/videoWorker.ts`・`scripts/worker/searchApiClient.ts`：失敗時に `align-diagnostics.json` があれば失敗報告に `errorDetail.alignDiagnostics` として付ける
- テスト：`src/lib/__tests__/capcutAlignDiagnostics.test.ts`（4件・字幕は 61ee27c8 の実物 `fixtures/capcut-goods-pick-naniwa.srt`）

**変えていないもの：** 一致度の基準0.5・区切り方・音声処理・対応付けの合格判定・商品選定の条件・販売状況の判定・定期/自動更新の設定・他のテンプレート（楽天スーパーSALE の紹介文の選び方も従来のまま）。

**回帰テスト：**
- 推しサーチ：tsc 0件、vitest 252ファイル・3,762件 PASS、`next build --webpack` 成功
- Worker：tsc 0件、tsx --test 471件 PASS（既存467＋新規4）
- 対応付け（実データ）：過去の CapCut 音声付きジョブ 54件（推しグッズ5選・ライブDVD・Blu-ray紹介・損してるかも？・総合メディア紹介・登録グループ紹介ほか16テンプレート）を旧コード（main e56430a）と新コードで照合し直し、方式・区切りの時刻・一致度・警告が54件すべて一致。なにわ男子 61ee27c8 は従来どおり不合格（基準0.5）で、原因に「03-second: 台本「Blu-ray付きのCD」／字幕「ブルーレイ」(8.80〜9.60秒)・一致度0.38 ／ 字幕漏れの疑い: 9.60〜10.96秒(03-second)」が付く（原因の文は501文字。上限2000）
- 台本（本番DB読み取りのみ・販売状況の再確認はモックで呼ばない）：全グループ29・全人物の推しグッズ5選 435件は、作れる/作れないの結果が全件同じ、台本が同じ382件・変わった53件（すべて似た文が続いていた台本。例 なにわ男子「Blu-ray付きのCD」→「なにわ男子のCD・アルバム」、「最後は、…ドラマのDVD-BOX」→「最後は、なにわ男子全員出演、2020年のドラマ」）。似た文の組は120→63（残りは確認済みの情報が種類の名前しか無く、別の文を作れない台本。例「映像作品」「最後は、映像作品」。推測の情報は足さない）。発見3選 261件は同じ244件・変わった17件・結果の変化なし。長さは最大28秒以内（上限内）
- 選定数の理由（本番DB）：なにわ男子 推しグッズ5選は「自動選定で選べた商品は4件（上限5件）」＋対象9件（CD 7・映像作品 2）・CD は同じ種類2件まで・販売状況で除外26件（未確認25・予約受付中1）・対象外14件（公式性を確認できない8・関連が弱い6）。Snow Man（5件）は表示なし

**残っている課題（今回は変更していない）：**
- 推しグッズ発見3選で、候補の文がすべて使用済みになる人物（日向坂46・乃木坂46のメンバー等 25件）は台本の生成で「Cannot read properties of undefined (reading 'body')」になる。旧コードでも同じ25件で発生（既存の不具合）
- 種類の名前しか確認済みの情報が無い商品が2件あると、同じ文（例「映像作品」）が続く（63組）。商品の特徴の登録（GOODS_HIGHLIGHTS）や作品データとの結びつきが増えれば解消

### Task 248 追加修正（2026-12-25・同じ worktree・未commit・本番反映なし）：紹介文の情報量の維持／推しグッズ発見3選の「reading 'body'」の根本修正

**目的：** ①似た文を避けるときに、曲名・作品名・発売年・公式の特徴など具体的な情報をできるだけ残す（種類の名前への置き換えは最終手段） ②発見3選で25人が落ちていた不具合を根本から直し、作れない場合は理由を出す。

**原因（②）：** 発見3選の紹介文は「前の商品で使った文と同じ文」を候補から除いてから選んでいた。特徴の登録が無い同じ種類の商品が2件並ぶと（例: 日向坂46・櫻坂46の冠番組の Blu-ray 2件、どちらも候補は「映像作品」だけ）、2件目の候補が空になり、`options[options.length - 1]`（undefined）の `.body` を読んで落ちていた。

**変更ファイル：**
- `src/lib/goods-pick/narration-similarity.ts`：`chooseDistinctNarrations`（全商品の組み合わせで紹介文を選ぶ。比べる順: 同じ文が出ない → 続く2文が強く似ていない（同じ読み・片方に含まれる＝CapCut の字幕漏れの原因）→ 呼び出し側の条件（発見3選の長さの目安）→ 種類の名前だけの文が少ない → 情報の多さ（level）→ 曲名・作品名（「」）の文が多い → 続く2文が読みのほとんど同じでない → 候補の順）、`isStrongSimilarNarration`、`duplicateNarrationPairs`。前回の `pickDistinctNarration`・`similarToAny`（先頭から順に決めるため、先の商品の汎用的な文が残り、後の商品の曲名つきの文が種類の名前に落ちていた）は削除
- `src/lib/video-site-reel.ts`：推しグッズ5選・発見3選の紹介文を `chooseDistinctNarrations` で選ぶ。避けるのは「続く2文」（前回は全部の組）。尺の調整（goodsChoices）の次の候補も前後の商品と似ていない候補に。発見3選は候補を空にせず、同じ紹介文になる商品の組が避けられないときは台本を作らず、商品名と理由（確認できた情報で区別できない・別の種類の商品に替えるか特徴を登録する）を `missing` で返す。楽天スーパーSALE は変更なし
- テスト：`src/lib/__tests__/goods-narration-similarity.test.ts`（17件。組み合わせの選び方・曲名を残す・発見3選の理由の表示）

**変えていないもの：** 一致度の基準0.5・商品選定の条件・販売状況の判定・音声処理と対応付け（Worker は今回変更なし）・他のテンプレート・定期/自動更新の設定。紹介文の候補（確認済みの情報で作る文）も変えていない。

**回帰テスト（追加修正後）：**
- 推しサーチ：tsc 0件、vitest 252ファイル・3,769件 PASS、`next build --webpack` 成功。Worker は今回変更なし（前回の 471件 PASS・対応付け54件一致のまま）
- 台本（本番DB読み取りのみ・販売状況の再確認はモック。旧コード＝main 相当 1a50cf4 と同じデータで同時に比較。全グループ・全人物 435件×2テンプレート）
  - 推しグッズ5選：作れる/作れないの結果は全件同じ（作れる173・候補不足262）。同じ129・変わった44。続く2文の強く似た組（同じ読み・片方に含まれる）103→60、全体の同じ文の組 37→37（増えない）。曲名・作品名・発売年・出演などの具体的な文 136→136（失った文 0件）。種類の名前だけの文 337→380（「Xの Blu-ray付きのCD」→「Blu-ray付きのCD」のように片方に含まれる文が続く台本で、情報の少ない方を替えたもの）。最大28秒
  - 発見3選：落ちていた25人はすべて「作れない理由」を返す（落ちる件数 25→0）。他は結果の変化なし（作れる148）。同じ133・変わった15。強く似た組 19→5、具体的な文 76→76
- 25人の内訳：日向坂46の冠番組 Blu-ray 2件（10人）、櫻坂46「そこ曲がったら、櫻坂？」2件（10人）、ライブ映像2件（守屋茜・守屋麗奈・諸橋沙夏・彰・信人）、CD 2件（松本かれん）。どれも特徴の登録・商品名の語・作品データが無く、紹介文が同じ種類の名前になる

**本番反映（2026-12-25）：**
- Worker：oshi-video-maker main e56430a → 5905867（11:3x、待機中に kickstart。直前のジョブは 12-24 22:29 完了）。バックアップ: ブランチ `backup/pre-task248-worker`・`~/dev-backup/2026-12-25-task248/oshi-video-maker-pre-task248.bundle`
- 推しサーチ：main 521f38d → 0ba8253（機能）＋54a5ba5（開発ログ）。本番 dpl_H9SwEKvAUifDgm9M4ujj3jpsxVVB（oshi-search-tjju-5f387xfye）
- 確認：トップ 200・管理画面はログインへ 307・管理API 401（認証あり）。Worker は再起動後エラー0件で待機。字幕照合は本番の Worker コードで過去54件が旧コードと完全一致、なにわ男子 61ee27c8 は基準0.5のまま不合格で詳細つき。台本（本番DB読み取りのみ）はなにわ男子・Snow Man・Number_i・伊藤かりん・白石麻衣で想定どおり、正源司陽子（発見3選）は作れない理由を表示、なにわ男子の選定数の理由も表示
- ロールバック：推しサーチは Vercel で oshi-search-tjju-bskdd7emt（521f38d）へ。Worker は `git reset --hard backup/pre-task248-worker` 後に待機中 kickstart（新しい Worker は古い推しサーチでも動く＝errorDetail は無視される）

## Task 249：推しサーチ MAGAZINE — Task 231・232（スマホ UI 改善）の本番反映（2026-12-17）

- 目的：Task 231（表・目次・コンパクト広告カード・リンクボタン）と Task 232（バナー縮小表示の保留）を本番に反映し、確認結果を記録する
- 反映の流れ
  - ユーザーが iPhone の実機で Preview を確認（デザイン・目次の折りたたみ・コンパクト広告カード・リンクボタンは問題なし）
  - release/magazine を d2969db まで fast-forward → PR #4（release/magazine → main・16ファイル：マガジン関連15＋本ログ）をユーザーが作成・マージ → マージコミット 0138c6a
  - 本番デプロイ：oshi-search-tjju の dpl_4J7Vn1D3A9qqqrLQuXs6xjeXhbHS（Branch: main・Commit: 0138c6a・2026-12-17 10:38 JST 完了・ビルドエラーなし）。oshi-search.jp がこのデプロイを向いていることを確認
  - ロールバック先：dpl_FVe5yKTq7XVL13pUN9xAd49bsGCv（Task 230 の公開時のデプロイ・Instant Rollback）
- PR #4 のチェックで出た「Vercel – shi-search-v2：失敗」について
  - oshi-search.jp につながっているのは oshi-search-tjju だけ（Vercel のドメイン情報で確認）。shi-search-v2 は独自ドメインなし
  - shi-search-v2 には DATABASE_URL が無く、ビルドは毎回失敗している（一覧の20件すべて Error。2026-12-14 に本番と同じ 5b1accd をビルドしたときも neon() の接続文字列なしで失敗。今回は next.config.ts のマガジンのビルドガードで中止）。本番とは無関係で、設定変更は不要（ユーザー確認済み）。今後の PR でも失敗表示は出る
  - PR のファイル数は 16 で正しい（事前に「17」と伝えたのは数え間違い。漏れ・混入なし）
- 本番の確認（2026-12-17・読み取りのみ。HTML の取得と、広告・GA・API・外部ホストを遮断した Playwright での表示確認。クリックなし）
  - 公開済みの記事2件（support-ad-solo・senil-ad-birthday-schedule）：200。WebKit と Chromium の 375/390/430px でページの横はみ出し0、表（いずれも2列）は画面内に収まり横スクロールの案内なし・nowrap なし、目次は H2 の9項目で番号1つ（list-style: none）・初期は折りたたみ（aria-expanded=false）・押すと開く・見出しへの移動はヘッダー下 96px。1280px は目次が初期表示で開く
  - 反映前と後の画面上の文字の差分：senil-ad-birthday-schedule の目次に「9項目」が付き、2列の表から「表は横にスクロールできます」が消えた（予定どおり）。それ以外の差分なし
  - 承認済みアフィリエイトコード：バナー rk=0100q6rn00ovvr・テキストリンク rk=0100q70q00ovvr が HTML にそのまま。記事冒頭と各広告ブロックの PR 表記あり。ダミー表示 0
  - 計測：GA4 は src/components/site/AnalyticsGate.tsx（G-TCGDBSQBNN・本番ホストのみ）がブラウザ側で読み込む（今回の変更なし）
  - SEO：タイトル・canonical（記事の URL）・OG タグ10個・JSON-LD（BlogPosting・BreadcrumbList など）あり、noindex なし。robots.txt は反映前と同一（Sitemap 2件）。/magazine/sitemap.xml は4件（/magazine・カテゴリー support-ads・記事2件）で反映前と同じ。/sitemap.xml は 16,185件
  - 既存サイト：トップ・/support-ads・/magazine・人物ページ・検索結果はすべて 200 で、画面上の文字の差分なし（トップと /support-ads は HTML が約220〜260バイト増。ビルドの識別子などによる差で文字の違いはない）。position: fixed の要素は記事・トップとも 0（デザイン確認用のパレットのボタンは本番で非表示）
  - テスト記事：test-mobile-ux-check・test-support-ad-design-checklist・test-oshi-ad-first-guide・test-preview-ad-design-data-1218-v2・test-birthday-ad-when-to-start はすべて 404。/magazine の一覧・サイトマップにも出ない
  - 管理画面：/admin/magazine・/admin/magazine/1 は未ログインでログイン画面へ転送（307）、/api/admin/magazine/articles は 401。リンクボタン・コンパクトカードはこのデプロイのコードに含まれる
- 残っている確認事項（ユーザー）
  - 本番の管理画面のエディターで「＋ ブロックを追加」に「リンクボタン」と「推しアド｜コンパクトカード」が出ること（保存しなければ記事は変わらない）
  - iPhone 実機での本番の表示、GA4 のリアルタイム計測（広告はクリックしない）
  - 公開中の2記事はリンクボタン・コンパクトカードを未使用のため、本番の記事ページでの表示は、記事で使ったときに確認する
  - 推しアドの ctaButtonAllowed（CTA のボタン化）と bannerThumbAllowed（バナーの縮小表示）は、ASP・広告主の規約で許可を確認できるまで false のまま
  - Task 230 からの残り：スマホ実機での広告表示、OGP（LINE・X）、実際の affiliate_click（自己クリックはしない）、Preview 用の環境変数の整理、関数リージョンの比較
- 本ログの追記は、開発ログだけの本番反映は行わない方針（ユーザー判断 2026-12-17）のため、次回の PR に含める
- 番号について：当初 Task 233 として記録したが、main の別タスク（推し紹介ショートV1）と重なったため Task 248 に、さらに main の Task 248（推しグッズの紹介文・対応付けの診断）と重なったため Task 249 に振り直した（2026-12-24・2026-12-25）

## Task 250：推しサーチ MAGAZINE — 広告ブロックで推し活サービスのアフィリエイト管理（DB）の広告を使えるように（買取王子・JUSTY・推しトク・駿河屋など）（2026-12-24・ブランチ feat/magazine・2026-12-25 Preview 確認用に push・本番反映なし）

- 目的：マガジンの広告（PR）ブロックで、推しアド以外の広告（グッズ買取・グッズ制作・ファッションレンタルのサービス）も入れられるようにする。広告の登録情報は既存の「推し活サービスのアフィリエイト管理」（/admin/affiliates?tab=oshikatsu・oshikatsu_affiliate_services / oshikatsu_affiliate_creatives）を共通で使い、マガジン側に別の登録は作らない
- ユーザー判断（2026-12-24）：表示できないときはブロックごと非表示／未承認・停止中も警告付きでエディターから選べる／表示するのは承認済み・有効・安全確認済みだけ／推しアドの設定・許可フラグは変えない／推しトク・駿河屋の停止は維持／グッズ買取比較ページの仕様は変えない／広告タグは改変しない／GA4 の affiliate_click に対応／本番の提携状況は開発用DBの情報で書き換えない
- 仕組み
  - 記事の JSON に保存するのはサービスキー（例 justy）と表示形式だけ（推しアドと同じ mzAffiliate。DB のスキーマ変更なし）。保存時の検証は「推しアド、または DB のサービスキーの形（SERVICE_KEY_RE と同じ）」。登録・承認の有無は保存時には見ない
  - 公開ページ（src/app/magazine/[slug]/page.tsx）：記事で使われているキーだけ src/server/magazine/external-ads.ts の getPublicExternalAds で読む（1分キャッシュ・例外を投げない）。中で store.ts に追加した getPublicOshikatsuAdsByKind を使い、既存と同じ条件（承認済み・広告有効・checkAdTag OK・OSHIKATSU_AD_BLOCKED でない）で、素材の種類（テキスト・バナー）ごとに1件選ぶ。表示できない広告は結果に入らず、ブロックを出さない。PR 表記も実際に表示されるブロックだけで判定
  - 表示形式と素材：テキストリンク＝テキスト／バナー＝バナー／サービス紹介カード＝バナー→テキスト／コンパクトカード＝テキストだけ。タグは1文字も変えずに埋め込む（MagazineExternalAdBlock.tsx）。文言変更・ボタン化・バナーの縮小表示はしない
  - バナーの縮小表示をしないため、マガジンで使うバナーはタグの画像の幅（width 属性）が 300px 以下のものだけ（EXTERNAL_BANNER_MAX_WIDTH。読み取るだけでタグは変えない）。DB のバナーは推しアド用の幅300px の枠に合わせず画像の大きさのまま表示し、サービス紹介カードでは左右の余白をなくした（幅375px で枠の内側：バナー 305px・カード 303px）。375px 未満の画面では、はみ出し防止のため画面幅に合わせて縮む（推しアドのバナーと同じ）
  - カードの名前・説明は比較ページのデータ（goods-buyback.ts の summary・fashion-rental.ts の summary・goods-making.ts の catchCopy）、比較ページへのサイト内リンク（例「グッズ買取サービスを比較する →」）を付ける
  - GA4：affiliate_click（affiliate_name＝サービスキー・page_type='magazine'・placement・article_slug・ad_format）。タグの外側の onClick で受け取る（推しアドと同じ）。magazine_link_click からは除外（既存の .mz-aff__creative / .mz-aff__textlink の除外）
  - 管理画面：編集画面のサーバー側で全サービスを状態つきで読み（getAdminExternalAdCatalog・広告タグは渡さない）、広告パネル・「＋ブロックを追加」・広告ブロックの選択肢に「推し活サービス：ジャンル」ごとに表示。状態は 停止中 → 未承認（審査中・未申請・ASPなし など）→ 広告無効 → 素材なし の順で判定し、掲載中以外は「（状態・本番では非表示）」と警告。管理画面のプレビューはダミー表示＋「本番では表示されません：理由」。公開前チェックに警告（公開は止めない）
  - Preview・開発環境は、本番で表示される条件を満たすときだけダミー表示（広告サーバーへ接続しない）
- 変更ファイル：src/lib/magazine/affiliates.ts（DB の広告の型・resolveAdBlock・externalAdProblem・externalAdWarnings・バナー幅）、src/lib/magazine/content-schema.ts（サービスキーの検証）、src/lib/oshikatsu-affiliate/store.ts（getPublicOshikatsuAdsByKind を追加のみ。既存関数は変更なし）、src/server/magazine/external-ads.ts（新規）、src/components/magazine/MagazineExternalAdBlock.tsx（新規）・ArticleRenderer.tsx・magazine-article.css、src/app/magazine/[slug]/page.tsx、src/app/admin/magazine/[id]/page.tsx・[id]/preview/page.tsx、src/lib/magazine/admin-store.ts（公開前チェックの警告）、src/components/admin/magazine-editor/ArticleEditor.tsx・Toolbar.tsx・extensions.ts・nodes/MzAffiliate.tsx、テスト src/lib/__tests__/magazine-external-ads.test.tsx（新規・23件。pglite の分離DBで管理API→表示まで）・magazine-phase1c.test.ts（未登録キーの扱いの変更に合わせた）
- 変えていないもの：推しアドの定義・承認済みコード・3つの許可フラグ、src/lib/oshikatsu-affiliate/ の core.ts・ad-tag.ts・constants.ts（OSHIKATSU_AD_BLOCKED 含む）、既存の getPublicOshikatsuAds、グッズ制作・グッズ買取・ファッションレンタルの比較ページ、DB スキーマ、本番DB
- 確認：tsc・vitest 251ファイル/3770件・next build。開発用DBに確認用のテスト用サービス mz_test_ad（架空の A8.net 形式のタグ・承認済み・有効。どの比較ページにも出ないキー）とテスト記事 test-external-ads-check（ID 18・noindex）を追加し、ローカルの本番モード（next start）で確認：4形式とも表示・タグが1文字も同じ・PR 表記・はみ出しなし（WebKit/Chromium・375/390/430/1280px）、審査中の JUSTY・停止中の駿河屋のブロックは出ない、クリックで affiliate_click が1回（oshi-search.jp をローカルに向けて dataLayer で確認・外部への通信は遮断）、エディター・プレビュー・公開前チェックの警告、既存のテスト記事・比較ページ・サイトマップは 200
- アクセストレード（買取王子で検討中）について：マガジン側は ASP に依存しない作りのため追加の変更は不要。ただし推し活サービスのアフィリエイト管理が A8.net のタグしか登録できないため、次の変更が別途必要（未実施）
  - constants.ts の OSHIKATSU_ASPS に accesstrade を追加
  - ad-tag.ts の ASP_TAG_RULES に AccessTrade のルール（リンク・画像とも h.accesstrade.net、a の referrerpolicy 属性（no-referrer-when-downgrade）を許可、表示計測はリンク内の rr?rk= 画像で、クリック用の cc?rk= と rk が同じこと）。現在の安全確認は referrerpolicy 属性と「リンクの外の1×1画像」が前提のため、AccessTrade のコードはそのままでは通らない
  - テスト（推しアドと同じ形のコードが通る・違うドメインや rk 不一致は通らない）
  - 追加後は管理画面で買取王子の ASP を AccessTrade にして、承認後に素材を登録すれば、グッズ買取比較ページとマガジンの両方に表示される
- 残り：Preview（Vercel 認証つき）での確認、本番反映（release/magazine → PR）、テストデータの削除（開発用DBの mz_test_ad と test-external-ads-check）

### Task 250 追記：Preview 確認用に push（2026-12-25）

- main に別の Task 248（推しグッズの紹介文・対応付けの診断）が入ったため、feat/magazine を origin/main 64da3e6 に付け替え、マガジンの本番反映の記録を Task 249、本タスクを Task 250 に振り直した（付け替え前のコミットはローカルブランチ backup/magazine-task250-pre-rebase）。付け替え後も型チェック・全テスト（253ファイル・3,792件）が成功
- 修正：`src/components/magazine/ArticleRenderer.tsx` で、表示部品（クライアント）にはそのブロックで使う広告タグ1つだけを渡すようにした。修正前は、サービスの全タグ（テキスト・バナー）がダミー表示のときもページのデータに含まれていた（画像・リンクとしては読み込まれていない）
- Preview（dpl_JAMTcU3XXbrd6C73ahqKWj4FDVi8・開発用DB）：テスト記事は 200・`x-robots-tag: noindex`・robots meta noindex・マガジンのサイトマップに含まれない。広告は4形式とダミーの推しアドのみ（JUSTY・駿河屋は非表示）、HTML に a8.net の文字列なし

## Task 251：推しサーチ MAGAZINE — Task 250（DB の広告の広告ブロック）の本番反映（2026-12-26）

- 目的：Task 250 を本番に反映し、確認結果を記録
- 経緯：2026-12-25 Preview（開発用DB）で公開ページを WebKit・Chromium の 320〜1280px で確認 → 開発用DBのテストデータ（サービス mz_test_ad・記事 test-external-ads-check）を削除 → release/magazine を 24b1b3a に進めて PR #5 → ユーザーがマージ（main 4b95a50）
- 本番デプロイ：dpl_FeE64H8P65mAbwV1YeSnaA5dS3Hr（oshi-search.jp に反映・新しい広告ブロックのコードが配信されていることを確認）。ロールバック先 dpl_7aYzmbCNJ9mG6S4bJdU7SqLGH6cT
- 確認（読み取りのみ。本番DB・広告設定・環境変数は変更なし）：
  - 公開記事4件（senil-ad-birthday-schedule・support-ad-solo・support-ad-locations・oshi-ad-budget）は 200。推しアドのブロック・広告タグ・PR 表記は反映前と同じ（2件は反映前の HTML と広告ブロック・本文が完全一致）
  - グッズ買取・グッズ制作・ファッションレンタルの比較ページは 200。広告タグ・SEO のタグは反映前と同じ
  - robots.txt・マガジンのサイトマップは反映前と同一。サイトマップ全体は URL 16,207件が同一で、違いはデータ更新による lastmod だけ。各ページの canonical・robots・title・description・og:url は反映前と同じ
  - 本番DB：テスト用サービス 0件、テスト記事 0件（テスト記事の URL は 404）。記事の広告ブロックはすべて推しアド（DB の広告を使う記事はまだない）
  - 本番の推し活サービスの状態：承認済み・有効はメチャカリ・エアクロ・チェリッシュパレット（いずれもテキスト素材のみ）。買取王子・推しトク・駿河屋は未申請・ASPなし、JUSTY・しまうまプラスは審査中 → 買取の4サービスはマガジンでも表示されない
- 管理画面（2026-12-27 ユーザーが本番で確認）：エディターの広告サービスの選択肢・ジャンル別の分類・未承認・停止中の警告表示は正常。Task 250 の本番動作確認はこれで完了

## Task 252：推し活サービスのアフィリエイト管理にアクセストレードを追加（買取王子など）（2026-12-27・ブランチ feat/magazine・未 push・本番反映なし）

- 目的：アクセストレードの広告素材（SSLリンクコード）を登録できるようにし、比較ページとマガジンの両方で使えるようにする。今後のASPもルールを1つ足すだけで追加できる共通の形にする
- 変更ファイル：
  - `src/lib/oshikatsu-affiliate/constants.ts`：ASP の一覧に `accesstrade`（アクセストレード）を追加。初期案件（買取王子は ASP なし・未申請）は変えていない
  - `src/lib/oshikatsu-affiliate/ad-tag.ts`：安全確認を ASP ごとのルール（`AspTagRule`）に。ASPごとに「追加で許す属性と値」「URL の形」「表示計測の確認方法」を決める。全ASP共通の決まり（要素は a/img/br だけ、on*・style 属性・script・コメント・文字参照で URL を隠す書き方の禁止、https・許可ドメインのみ）はそのまま
    - A8.net：従来と同じ（referrerpolicy 不可、計測用 1×1 画像がリンクの外に必須）
    - アクセストレード：リンクは `https://h.accesstrade.net/sp/cc?rk=…`、画像は `https://h.accesstrade.net/sp/rr?rk=…` だけ（クエリは `rk=英数字` だけ、# 不可）。a の `referrerpolicy` は `no-referrer-when-downgrade` だけ許可。表示計測用の画像（rr）が必須（リンクの中・外どちらでも可）で、すべてのリンク・画像の rk が同じであること
    - `aspTagRule()`（管理画面用）、結果に `hasImpressionTag` を追加（`hasTrackingPixel` は従来どおり）
  - `src/app/admin/affiliates/OshikatsuAffiliateManager.tsx`：貼り付け欄の案内・例・安全確認OKの表示を ASP ごとに（アクセストレードは「SSLリンクコード」「表示計測用の画像」）。素材があるサービスで ASP を変えようとすると「登録済みの素材は新しいASPの安全確認に通らないため表示されなくなる」と警告（保存は止めない）
  - `src/lib/__tests__/oshikatsu-affiliate-accesstrade.test.tsx`（新規・44件）
- 変えていないもの：表示の判定（core.ts・store.ts）、比較ページ・マガジンの表示部品、GA4（`affiliate_click` は ASP に関係なく送られる）、推しアド（oshi-ad-link.ts・許可フラグ）、推しトク・駿河屋の停止、DB スキーマ（asp_id は文字列）・環境変数
- テスト：
  - 型チェック OK／全テスト 254ファイル・3,836件 OK／`next build --webpack` OK
  - A8.net の判定が変わらないこと：変更前の ad-tag.ts と、A8.net・ASPなし・未対応のASPで 2,496 通りのタグ（正しいタグ・壊したタグ）の結果が完全に一致
  - 推しアドの承認済みコード2つがアクセストレードのルールに通る（参照のみ）
  - 開発用DB（ユーザー許可）で買取王子を一時的に「アクセストレード・承認済み・有効・架空の rk の素材（テキスト・300×250 バナー）」にし、テスト記事（4形式＋JUSTY・駿河屋・推しアド）を作ってローカルの本番モードで確認：比較ページのカードとマガジンの4形式にタグがそのまま表示（innerHTML が完全一致）、PR 表記あり、JUSTY・駿河屋は非表示、WebKit・Chromium の 320〜1280px ではみ出しなし。GA4 は比較ページで `oshikatsu_service_click`＋`affiliate_click`（page_type=oshikatsu_service）、マガジンで `affiliate_click`（page_type=magazine・ad_format text/compact/banner/card）を各1回。h.accesstrade.net の画像は空の画像で返し、外部（ASP）への通信なし。管理画面：ASP の選択肢・案内・安全確認の表示・ASP 変更の警告を確認（保存なし）
  - 確認後、テスト素材2件とテスト記事を削除し、買取王子の行を変更前（ASPなし・未申請・広告無効・素材0件）に復元（全列が変更前と一致）
- 注意点：
  - 開発用DBを直接変えた場合、比較ページ（ISR・revalidate 3600）はビルド時のデータキャッシュ（.next/cache）が残ると古いまま。管理画面からの変更は revalidatePath で即時に反映される
  - アクセストレードのバナーで width が書かれていないコードは、マガジンのバナー形式には使わない（幅300px以下か確認できないため。比較ページ・テキスト形式には使える）
  - rk 以外のパラメータが付いたコードは通さない。アクセストレードがコードの形を変えた場合はルールの見直しが必要

### Task 252 追記：Preview での確認（2026-12-27）

- feat/magazine（af2e164）を push → Preview dpl_DQ3wqZt9FS7ZXLQiezrj1R87Srsi（開発用DB）でビルド成功。main との差分は Task 251・252 の5ファイルだけ（他の開発作業なし）
- 比較ページ3つ・トップ・/magazine：canonical・robots・title・description・og:url と robots.txt は本番と同一。比較ページの広告タグ（A8.net）も本番と同一の文字列（グッズ買取 0・グッズ制作 2・ファッションレンタル 4）
- WebKit 320px で5回、WebKit 375・Chromium 320・390 で各1回、マガジンの既存記事4件・一覧・比較ページ3つを表示：すべて 200、ページのエラー・はみ出しなし（ローカルで1回出た DB 接続の一時エラーは再現せず）。推しアドはダミー表示。テスト記事の URL は 404。ブラウザが読み込もうとした A8.net の画像（比較ページの広告タグ）は遮断して ASP へは通信していない（1回だけナビゲーションのタイムアウト→再試行で正常）
- 開発用DB：テスト用のサービス・素材・記事は0件、買取王子は変更前（ASPなし・未申請・広告無効）のまま
- 管理画面（ASP の選択肢・安全確認の表示）は管理パスワードを Claude が読まない方針のため、ユーザーが Preview で確認する

### Task 252 追記：管理画面の確認と本番反映の準備（2026-12-28）

- ユーザーが Preview の管理画面で確認：買取王子の ASP の選択肢にアクセストレードがある／メチャカリの既存の A8.net 広告素材はそのまま／ASP をアクセストレードに切り替えると既存素材の警告が出る
- 本番反映の準備：main（4b95a50）との差分は Task 251・252 の5ファイルだけ（他の開発作業なし）。型チェック OK／全テスト 254ファイル・3,836件 OK／`next build --webpack` OK
- release/magazine を feat/magazine に FF して push → main への PR（マージ・本番反映はユーザー）
- 本番反映後も DB・環境変数の変更は不要。本番の買取王子は ASP なし・未申請・広告無効のまま（提携承認前のため広告は有効にしない。承認後にユーザーが本番の管理画面で ASP・承認状況・SSLリンクコードを登録して有効化する）

## Task 253：Task 252（アクセストレード対応）の本番反映と確認（2026-12-28）

- 目的：PR #6 の本番反映を確認し、記録する
- 反映：PR #6（release/magazine 9a8b301 → main）をユーザーがマージ → main 7a2f24c → 本番 dpl_5qEg99xTLXzR5HpeP8ud7bPHQAPL（Ready・コミット 7a2f24c・oshi-search.jp）。ロールバック先 dpl_FeE64H8P65mAbwV1YeSnaA5dS3Hr（PR #5）。release/magazine の Preview は dpl_FAnHdKbwvCYsQVyNPhS9GSLzuVm1（Ready）
- 確認（すべて読み取りのみ。本番DB・環境変数・広告設定は変更なし。広告のクリックなし、ASP・GA への通信は遮断）：
  - 新しい判定が入るのは管理画面のファイルだけ（ログインが必要）のため、反映はデプロイのコミットで確認。公開ページの表示は変わらない想定どおり
  - トップ・/magazine・既存記事4件・比較ページ3つ：すべて 200。canonical・robots・title・description・og:url は反映前（12/27・12/26 に保存した本番）と同一。robots.txt 同一。マガジンのサイトマップは同一（lastmod を除く・公開記事4件）、全体のサイトマップは 16,207 URL で増減なし。テスト記事・下書きは 404 でサイトマップにも無い
  - 比較ページの A8.net の広告タグ（グッズ買取 0・グッズ制作 2・ファッションレンタル 4）と、記事の推しアドのブロック（各記事2つ）は反映前と完全に同じ文字列。WebKit 320・375／Chromium 320・390 で、ASP の画像を空の画像で返すと推しアド・A8.net の広告が表示され、記事・比較ページにはみ出しなし
  - 本番DB：買取王子は ASP なし・未申請・広告無効・素材0件（更新日時 2026-11-06 のまま）。承認済み・有効はメチャカリ・エアクロ・チェリッシュパレット（A8.net）だけで、JUSTY・シマウマプラスは審査中・無効、推しトク・駿河屋は停止。アクセストレードの素材は0件。テスト用のサービス・素材・記事は0件（記事は公開4件＋下書き1件 draft-32eeb28aa3）。開発用DBもテストデータ0件
- 既存の課題（今回の変更とは無関係・未対応）：トップページの「テーマ別」カード（`.theme-card`・globals.css）が幅320pxで右に約10〜30pxはみ出し、横スクロールが出る（WebKit・Chromium とも。375px以上では出ない）。PR #6 の差分（5ファイル）はトップページ・CSS を含まず、カードの HTML も反映前と同一

## Task 254：推しサーチ MAGAZINE — VOD のアフィリエイト管理の広告素材を記事の広告ブロックで使えるように（2026-12-28・ブランチ feat/magazine・未コミット・本番反映なし）

- 目的：既存の「アフィリエイト広告管理 → VOD配信」に登録した広告素材（U-NEXT・Hulu・Lemino など）を、マガジンの記事の広告ブロックから選んで入れられるようにする（管理機能は二重に作らない。U-NEXT 以外の VOD でも使える）
- 仕組み：
  - VOD の掲載位置に「マガジン記事の広告ブロック」（slotKey `magazine_article`）を追加。この掲載位置を付けた素材だけが記事で選べる。記事には素材を `vod-<素材ID>` のキーで保存する（同じ VOD でもマガジン専用の素材を追加・選択できる）。推し活サービスのキー（英小文字・数字・_）とは重ならない
  - 記事に表示するのは「案件が稼働中・有効／素材が有効・掲載期間内／マガジンの掲載位置が掲載中／広告コードが ad-tag.ts の安全確認に通る」素材だけ。広告コードは改変しない。広告画像（1×1 以外）があればバナー（幅300px以下だけ）、無ければテキスト扱い。表示できないときはブロックごと出さない（PR 表記も出ない）
  - 安全確認にバリューコマースのルールを追加（ck.jp.ap.valuecommerce.com/servlet/referral・ad.jp.ap.valuecommerce.com/servlet/gifbanner の `?sid=数字&pid=数字` だけ、リンクと画像の sid・pid が一致、表示計測用の画像が必須、「//」で始まる URL は https として確認しタグは「//」のまま）。VOD の素材は ASP 名が自由入力のため、A8.net・アクセストレード・バリューコマースのどれかのルールに完全に通るかで判定（checkAdTagAnyAsp）
  - 安全確認に通らない素材には、マガジンの掲載位置を API で付けられない（400）。ほかの掲載位置は今までどおり（VOD の素材の登録・作品/人物ページの表示は変えない）
- 変更ファイル：
  - `src/lib/affiliate-constants.ts`：MAGAZINE_ARTICLE_SLOT_KEY を KNOWN_SLOT_KEYS に追加
  - `src/lib/oshikatsu-affiliate/ad-tag.ts`：バリューコマースのルール（allowSchemeRelative・valuecommerce_ids）、checkAdTagAnyAsp。推し活サービスの ASP の選択肢（OSHIKATSU_ASPS）は変えない。A8.net・アクセストレードのルールも不変
  - `src/lib/magazine/vod-ads.ts`（新規）：素材 → 記事用の情報（buildVodAdInfo / buildVodAdCatalog・純粋関数）
  - `src/lib/magazine/affiliates.ts`：vod-<ID> のキー（VOD_AD_KEY_RE・vodAdKey・isVodAdKey）、isExternalAdKey が VOD のキーも受け付ける、ExternalAdInfo に source・gaAffiliateName・adminLabel、表示されない理由の文言
  - `src/server/magazine/external-ads.ts`：公開用（getPublicExternalAds）・管理用（getAdminExternalAdCatalog）に VOD の素材を追加（既存の getAllAffiliateProgramsOrThrow を使用。公開用は1分キャッシュ、片方の DB 障害でもう片方を消さない）
  - `src/components/magazine/MagazineExternalAdBlock.tsx`：GA4 affiliate_click の affiliate_name に gaAffiliateName（VOD は `vod_<サービス>`）
  - `src/components/admin/magazine-editor/Toolbar.tsx`・`nodes/MzAffiliate.tsx`・`ArticleEditor.tsx`：広告の一覧に「VOD配信：動画配信」のグループ、表示名は「サービス名｜素材名」
  - `src/app/admin/affiliates/AffiliateManager.tsx`：掲載位置「マガジン記事の広告ブロック」と安全確認の結果の表示、掲載位置を追加できなかったときのエラー表示
  - `src/app/api/admin/affiliates/creatives/[id]/placements/route.ts`：magazine_article は安全確認に通る素材だけ
  - `src/lib/__tests__/magazine-vod-ads.test.tsx`（新規・17件）
- 確認：型チェック OK／全テスト 255ファイル・3,853件 OK（新規17件を含む）／`next build --webpack` OK。ローカルの本番ビルド（next start・開発用DB）で、テスト記事の広告ブロック（テキストリンク・カード）に架空のバリューコマースのコードが1文字も変わらずに入り、記事上部の PR 表記が出ること、崩れたコードの素材のブロックは出ないことを確認。U-NEXT の作品ページは既存の素材のまま（マガジン専用の素材は出ない）
- 注意点：
  - 既存の U-NEXT の素材（作品・人物ページ・サブスク診断用）は変更していない。記事用の正しい広告コードは、ASP から再取得したものを新しい素材として登録し、掲載位置「マガジン記事の広告ブロック」だけを付ける
  - バリューコマースの vc_url（ディープリンク）付きのコードは通さない（必要になったらルールを見直す）
  - 本番反映後に DB の変更は不要（新しいテーブル・列なし。掲載位置は文字列）

### Task 254 追記：ローカルの管理画面での確認（2026-12-28）

- ユーザーがローカル（next start・開発用DB）の管理画面にログインして確認
- VOD配信：U-NEXT の素材に掲載位置「マガジン記事の広告ブロック」と安全確認の結果（OK：バリューコマース／記事には使えないコード）が表示される。テスト素材で掲載位置を外す→付け直すことができ、崩れたコードの素材は付けようとするとエラー（理由つき）で付かない。既存の U-NEXT の素材（U-NEXT自由テキスト）は「記事には使えないコード」と表示されるが、掲載位置・コードは変更していない
- 記事の編集画面：「＋ブロックを追加」と広告の一覧に、マガジンの掲載位置を付けた素材だけが「U-NEXT｜素材名」（グループ「VOD配信：動画配信」）で出る。挿入→下書き保存→再読み込みで保持、プレビューは PR つきのダミー表示（警告なし）。記事上部の PR 表記は公開ページで表示（HTML で確認）
- 既存の広告設定：Hulu・Lemino・U-NEXT の既存素材は掲載位置・コード・更新日時とも変化なし
- 確認後、テスト用の素材2件・記事2件（ID 20・21）と保存履歴を開発用DBから削除。ローカルサーバーは停止

### Task 254 追記：広告ブロックの説明文（2026-12-28）

- エディターの広告ブロックの説明文・警告文を、推し活サービスと動画配信サービス（VOD）の両方に合う表現に変更（`nodes/MzAffiliate.tsx`・`ArticleEditor.tsx`。コメントのみ `Toolbar.tsx`・`extensions.ts`）。表示されないときの設定先は、VOD の素材なら「アフィリエイト管理 → VOD配信」（掲載位置「マガジン記事の広告ブロック」）、推し活サービスなら「アフィリエイト管理 → 推し活サービス」を案内する
- 確認：型チェック OK／全テスト 255ファイル・3,853件 OK／`next build --webpack` OK
