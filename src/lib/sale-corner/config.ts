// トップページの「期間限定 楽天セール特設コーナー」の設定（純粋なデータ。DB・管理画面なし）。
//
// 次回（楽天スーパーSALE 等）は SALE_CORNERS に1件追加するだけで使い回せる。終了したものは残しておいてよい
// （終了日時を過ぎると表示されない）。同時に複数が対象になるときは、開催中 → 開始の早い順で1件だけ出す。
//
// 書いてよい内容（誇大表示・未確認の断定をしないため）:
// - 日時・参加条件は楽天の公式ページ（officialUrl）で実際に確認した内容だけ。確認した日を officialCheckedAt に書く
// - 「全商品半額」「最安」「対象商品」など、推しサーチで確認していない値引き・対象・在庫・特典は書かない
// - リンク先は既存の公開ページだけ。グループのURLはトップの「グループで探す」と同じ方法（groupHrefByName）で
//   表示時に作る（ここにURLを書かない）。ライブ映像は過去のライブ映像特集の対象グループ（LIVE_ARCHIVE_GROUPS）だけ
// - 楽天の画像・ロゴは使わない（文字だけ）
// - 公式会場ボタンのリンクは officialUrl。楽天アフィリエイトの管理画面で作ったページ用リンク（hb.afl.rakuten.co.jp/hgc/…/?pc=<公式URL>）が
//   あるときだけ affiliateUrl に書く（推測で組み立てない。遷移先が楽天公式でない・形式が違うときは使わず officialUrl に戻す）
//
// 次回の差し替え箇所: id・title・activeLabel・lead・startsAt/endsAt・officialUrl（・affiliateUrl）・officialCheckedAt・
// conditionsNote・groups・theme・categoriesNote・officialCtaLabel。省略した項目は BF と同じ既定の見た目・文言になる。

/** コーナーの配色（CSS の色。省略時は BF の黒×オレンジ） */
export interface SaleCornerTheme {
  /** 背景 */
  background: string;
  /** アクセント（影・バッジ・主ボタンの背景・カウントダウンの数字） */
  accent: string;
  /** アクセントの上の文字色 */
  onAccent: string;
  /** 文字色 */
  text: string;
}

export interface SaleCornerConfig {
  /** GA4 の sale_id（英数字・ハイフン） */
  id: string;
  /** 見出し（例: 楽天ブラックフライデー2026） */
  title: string;
  /** 開催中のバッジ（例: 楽天ブラックフライデー開催中） */
  activeLabel: string;
  /** 見出しの下の一文 */
  lead: string;
  /** 開始・終了（日本時間。+09:00 付きの ISO 8601）。終了日時ちょうど以降は表示しない */
  startsAt: string;
  endsAt: string;
  /** 告知を始める日時（日本時間）。省略時は設定を公開した時点から開始前まで告知する */
  announceFrom?: string;
  /** 楽天公式のセール会場（https・rakuten.co.jp。アフィリエイトの計測リンクは不可） */
  officialUrl: string;
  /** 公式ページで日時・条件を確認した日 YYYY-MM-DD */
  officialCheckedAt: string;
  /** 参加条件の注記（公式ページで確認した内容だけ） */
  conditionsNote: string;
  /** 導線に出すグループ（表示順。トップの「グループで探す」に無いグループは出さない） */
  groups: string[];
  /** 配色（省略時は BF の黒×オレンジ） */
  theme?: SaleCornerTheme;
  /** 探せる商品の種類の一文（例: 写真集・CD・ライブDVD・Blu-rayなど…）。省略時は出さない */
  categoriesNote?: string;
  /** 公式会場ボタンの文言（省略時「楽天市場の公式セール会場へ」） */
  officialCtaLabel?: string;
  /** 楽天アフィリエイトのページ用リンク（任意・上の注意を参照）。無効なら officialUrl を使う */
  affiliateUrl?: string;
  /** 開始・終了までのカウントダウンを出すか（省略時 false） */
  showCountdown?: boolean;
}

export const SALE_CORNERS: SaleCornerConfig[] = [
  {
    id: 'rakuten-blackfriday-2026',
    title: '楽天ブラックフライデー2026',
    activeLabel: '楽天ブラックフライデー開催中',
    lead: '推しの写真集・CD・ライブ映像を探そう',
    startsAt: '2026-11-19T20:00:00+09:00',
    endsAt: '2026-11-25T01:59:00+09:00',
    officialUrl: 'https://event.rakuten.co.jp/campaign/point-up/blackfriday/',
    officialCheckedAt: '2026-11-18',
    // 公式ページ（2026-11-18 確認）: エントリー必要・対象期間中の1ショップでのお買い物合計1,000円(税込)以上・一部対象外ショップあり
    conditionsNote:
      'ポイントアップの特典を受けるには楽天の公式ページでのエントリーが必要で、1ショップ1,000円（税込）以上のお買い物などの条件があります（一部対象外のショップあり）。',
    groups: ['Snow Man', 'M!LK', 'SixTONES'],
  },
  {
    id: 'rakuten-supersale-2026-12',
    title: '楽天スーパーSALE',
    activeLabel: '楽天スーパーSALE開催中',
    lead: '推しグッズをお得に探そう！',
    startsAt: '2026-12-04T20:00:00+09:00',
    // 公式の終了は 12/11(金) 01:59。1:59台（01:59:59.999 まで）を含めるため、終了日時はその直後のミリ秒で判定する
    endsAt: '2026-12-11T01:59:59.999+09:00',
    officialUrl: 'https://event.rakuten.co.jp/campaign/supersale/',
    officialCheckedAt: '2026-12-04',
    // 公式ページ（2026-12-04 確認）: ショップ買いまわりはエントリー必要・対象期間中の1ショップでのお買い物合計1,000円(税込)以上・
    // 一部対象外ショップあり。ポイント倍率は購入者の条件で変わるため書かない
    conditionsNote:
      'ショップ買いまわりのポイントアップを受けるには楽天の公式ページでのエントリーが必要で、1ショップ1,000円（税込）以上のお買い物などの条件があります（一部対象外のショップあり）。',
    // 指示の優先候補の順。いずれも推しサーチに公開メンバー・商品があることを確認済み（2026-12-04・DB読み取り）
    groups: ['SixTONES', 'M!LK', 'なにわ男子', 'Snow Man', 'BE:FIRST', 'King & Prince', '乃木坂46', 'FRUITS ZIPPER'],
    theme: { background: '#8A0E16', accent: '#E3B341', onAccent: '#3A0306', text: '#FFFFFF' },
    categoriesNote: '写真集・CD・ライブDVD・Blu-rayなど、推しの商品を推しサーチで探せます',
    officialCtaLabel: '楽天スーパーSALE会場・エントリー',
    // 楽天アフィリエイトで発行したページ用リンク（2026-12-04 ユーザー提供。遷移先 pc は officialUrl と同じ）。
    // トップの会場ボタンと、人物・グループページの楽天キャンペーン案内（管理画面の同じ公式URLのイベント）の両方に使う
    affiliateUrl:
      'https://hb.afl.rakuten.co.jp/hgc/3cf44562.3011b864.3cf44563.85236c62/?pc=https%3A%2F%2Fevent.rakuten.co.jp%2Fcampaign%2Fsupersale%2F&link_type=hybrid_url&ut=eyJwYWdlIjoidXJsIiwidHlwZSI6Imh5YnJpZF91cmwiLCJjb2wiOjF9',
    showCountdown: true,
  },
];
