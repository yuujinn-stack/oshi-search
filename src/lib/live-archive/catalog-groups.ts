// 過去のライブ映像（ライブDVD・Blu-ray）発掘特集の掲載リスト（Snow Man・SixTONES・M!LK 以外のグループ）。純粋なデータ（DB・API 非依存）。
//
// 掲載の方針は catalog.ts と同じ（商品名からの自動判定はしない）:
// - 公式サイト（アーティスト・レーベル・事務所）でライブ映像作品だと確認できた公演だけ。発売日は公式ページの記載（sourceUrl）。
// - 商品は既存の商品データ（products の「Blu-ray・DVD」・楽天ブックス）にある楽天ブックスの商品番号だけ（新しい商品データは作らない）。
// - 形式・盤・枚数・同梱物は楽天ブックスの商品名に明記されたもの。盤の明記が無い商品は edition を省略する。
// - performedFrom / performedTo は公式の作品名・公式ページに明記された公演時期だけ（無ければ省略。卒業・脱退メンバーには出さない）。
// - 発売日が違う再発売（嵐の 2024 年の Blu-ray 等）・先着特典つき・特殊商品・発売中止（timelesz「episode 2 MOMENTUM」）・
//   映画・舞台・複数アーティストの合同公演・CDの特典映像は登録しない。
//
// 新しいグループのライブ映像を載せるときは、ここに公演を追加するだけでよい（グループページ・一覧ページ・人物ページ・サイトマップが
// 自動で対象になる。グループ名・IDごとのコード修正は不要）。src/lib/__tests__/live-archive.test.ts が形式を確認する。
import { LIVE_PERFORMANCES, type LiveArchivePerformance } from './catalog';

/** 公式ページを確認した日 */
const CHECKED = '2026-12-21';

export const GROUP_LIVE_PERFORMANCES: LiveArchivePerformance[] = [

  // ── 欅坂46 ──
  {
    id: 'keyakizaka46-2019-tokyo-dome', groupName: '欅坂46', title: '欅坂46 LIVE at 東京ドーム 〜ARENA TOUR 2019 FINAL〜', releaseDate: '2020-01-29',
    performedFrom: '2019',
    sourceUrl: 'https://www.keyakizaka46.com/s/k46o/discography/SRXL-238', checkedAt: CHECKED,
    variants: [
      { productNumber: '16164043', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '16164041', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '16164044', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '16164042', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'keyakizaka46-the-last-live', groupName: '欅坂46', title: 'THE LAST LIVE', releaseDate: '2021-03-24',
    // 公演日の確認元：欅坂46公式ニュース（https://www.keyakizaka46.com/s/k46o/news/detail/E00465）
    performedFrom: '2020-10-12', performedTo: '2020-10-13',
    sourceUrl: 'https://www.keyakizaka46.com/s/k46o/discography/SRXL-310', checkedAt: CHECKED,
    variants: [
      { productNumber: '16633587', format: 'Blu-ray', edition: '完全生産限定盤', spec: 'DAY1 & DAY2' },
      { productNumber: '16633586', format: 'DVD', edition: '完全生産限定盤', spec: 'DAY1 & DAY2' },
      { productNumber: '16633589', format: 'Blu-ray', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '16633588', format: 'DVD', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '16633591', format: 'Blu-ray', edition: '通常盤', spec: 'DAY2' },
      { productNumber: '16633590', format: 'DVD', edition: '通常盤', spec: 'DAY2' },
    ],
  },

  // ── 乃木坂46 ──
  {
    id: 'nogizaka46-8th-birthday-live', groupName: '乃木坂46', title: '8th YEAR BIRTHDAY LIVE', releaseDate: '2020-12-23',
    // 公演日の確認元：乃木坂46公式ニュース（https://www.nogizaka46.com/s/n46/news/detail/58713）
    // 佐々木琴子は全公演休演（公式 news/detail/54778）。新4期生5名は出演が公式に確認できない（封入トレカからも除外：news/detail/58780）
    performedFrom: '2020-02-21', performedTo: '2020-02-24',
    absentMembers: ['佐々木琴子', '黒見明香', '佐藤璃果', '林瑠奈', '松尾美佑', '弓木奈於'],
    sourceUrl: 'https://www.nogizaka46.com/s/n46/discography/SRXL-280', checkedAt: CHECKED,
    variants: [
      { productNumber: '16520634', format: 'Blu-ray', edition: '完全生産限定盤' },
    ],
  },
  {
    id: 'nogizaka46-2021-manatsu-final', groupName: '乃木坂46', title: '真夏の全国ツアー2021 FINAL! IN TOKYO DOME', releaseDate: '2022-11-16',
    performedFrom: '2021',
    sourceUrl: 'https://www.nogizaka46.com/s/n46/discography/SRXL-380', checkedAt: CHECKED,
    variants: [
      { productNumber: '17312450', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '17312451', format: 'DVD', edition: '完全生産限定盤' },
    ],
  },
  {
    id: 'nogizaka46-10th-birthday-live', groupName: '乃木坂46', title: '10th YEAR BIRTHDAY LIVE', releaseDate: '2023-02-22',
    // 公演日の確認元：楽天ブックス商品説明
    performedFrom: '2022-05-14', performedTo: '2022-05-15',
    sourceUrl: 'https://www.nogizaka46.com/s/n46/discography/SRXL-400', checkedAt: CHECKED,
    variants: [
      { productNumber: '17398038', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '17398039', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '17398041', format: 'Blu-ray', spec: 'DAY2' },
      { productNumber: '17398043', format: 'DVD', spec: 'DAY2' },
    ],
  },
  {
    id: 'nogizaka46-11th-birthday-live', groupName: '乃木坂46', title: '11th YEAR BIRTHDAY LIVE', releaseDate: '2024-02-21',
    // 公演日・出演者の確認元：乃木坂46公式ニュース（https://www.nogizaka46.com/s/n46/news/detail/66190）
    // 齋藤飛鳥は出演せず、掛橋沙耶香は療養中のため全日休演。阪口珠美は DAY1 のみ休演（news/detail/66134）のため、DAY1 単独の通常盤は別に分ける
    performedFrom: '2023-02-22', performedTo: '2023-02-26',
    absentMembers: ['齋藤飛鳥', '掛橋沙耶香'],
    sourceUrl: 'https://www.nogizaka46.com/s/n46/discography/SRXL-480', checkedAt: CHECKED,
    variants: [
      { productNumber: '17753452', format: 'Blu-ray', edition: '完全生産限定盤', spec: '5DAYS' },
      { productNumber: '17753453', format: 'DVD', edition: '完全生産限定盤', spec: '5DAYS' },
    ],
  },
  {
    id: 'nogizaka46-11th-birthday-live-day1', groupName: '乃木坂46', title: '11th YEAR BIRTHDAY LIVE DAY1', releaseDate: '2024-02-21',
    performedFrom: '2023-02-22', recorded: '2023年2月22日 横浜アリーナ公演（DAY1 全体ライブ）',
    absentMembers: ['齋藤飛鳥', '掛橋沙耶香', '阪口珠美'],
    sourceUrl: 'https://www.nogizaka46.com/s/n46/discography/SRXL-480', checkedAt: CHECKED,
    variants: [
      { productNumber: '17753794', format: 'Blu-ray', edition: '通常盤', spec: 'DAY1 ALL MEMBERS' },
      { productNumber: '17753799', format: 'DVD', edition: '通常盤', spec: 'DAY1 ALL MEMBERS' },
    ],
  },
  {
    id: 'nogizaka46-12th-birthday-live', groupName: '乃木坂46', title: '12th YEAR BIRTHDAY LIVE', releaseDate: '2025-02-12',
    // 公演日の確認元：楽天ブックス商品説明
    performedFrom: '2024-03-07', performedTo: '2024-03-10',
    sourceUrl: 'https://www.nogizaka46.com/s/n46/discography/SRXL-550', checkedAt: CHECKED,
    variants: [
      { productNumber: '18108970', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '18108971', format: 'DVD', edition: '完全生産限定盤' },
    ],
  },
  {
    id: 'nogizaka46-13th-birthday-live', groupName: '乃木坂46', title: '13th YEAR BIRTHDAY LIVE', releaseDate: '2026-05-13',
    // 公演日の確認元：楽天ブックス商品説明
    performedFrom: '2025-05-17', performedTo: '2025-05-18',
    sourceUrl: 'https://www.nogizaka46.com/s/n46/discography/SRXL-640', checkedAt: CHECKED,
    variants: [
      { productNumber: '18569760', format: 'Blu-ray', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '18569761', format: 'Blu-ray', edition: '通常盤', spec: 'DAY2' },
      { productNumber: '18569763', format: 'DVD', edition: '通常盤', spec: 'DAY2' },
    ],
  },

  // ── 櫻坂46 ──
  {
    id: 'sakurazaka46-1st-anniversary-live', groupName: '櫻坂46', title: '1st YEAR ANNIVERSARY LIVE 〜with Graduation Ceremony〜', releaseDate: '2022-10-19',
    // 公演日の確認元：楽天ブックス商品説明「昨年12月に開催した日本武道館」（2022年発売）
    performedFrom: '2021-12',
    sourceUrl: 'https://sakurazaka46.com/s/s46/discography/SRXL-375', checkedAt: CHECKED,
    variants: [
      { productNumber: '17273815', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '17273816', format: 'DVD', edition: '完全生産限定盤' },
    ],
  },
  {
    id: 'sakurazaka46-2022-2nd-tour', groupName: '櫻坂46', title: '2nd TOUR 2022 “As you know?” TOUR FINAL at 東京ドーム 〜with YUUKA SUGAI Graduation Ceremony〜', releaseDate: '2023-08-02',
    performedFrom: '2022',
    sourceUrl: 'https://sakurazaka46.com/s/s46/discography/SRXL-423', checkedAt: CHECKED,
    variants: [
      { productNumber: '17550033', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '17550035', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '17550034', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '17550036', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'sakurazaka46-3rd-anniversary-live', groupName: '櫻坂46', title: '3rd YEAR ANNIVERSARY LIVE at ZOZO MARINE STADIUM', releaseDate: '2024-05-15',
    // 公演日の確認元：櫻坂46公式ニュース（https://sakurazaka46.com/s/s46/news/detail/R00319）
    // 小池美波は 2023年10月20日から休養中（公式 news/detail/O00077）
    performedFrom: '2023-11-25', performedTo: '2023-11-26',
    absentMembers: ['小池美波'],
    sourceUrl: 'https://sakurazaka46.com/s/s46/discography/SRXL-500', checkedAt: CHECKED,
    variants: [
      { productNumber: '17824434', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '17824435', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '17824416', format: 'DVD', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '17824436', format: 'DVD', edition: '通常盤', spec: 'DAY2' },
    ],
  },
  {
    id: 'sakurazaka46-4th-anniversary-live', groupName: '櫻坂46', title: '4th YEAR ANNIVERSARY LIVE at ZOZO MARINE STADIUM', releaseDate: '2025-08-27',
    // 公演日の確認元：楽天ブックス商品説明
    performedFrom: '2024-11-23', performedTo: '2024-11-24',
    sourceUrl: 'https://sakurazaka46.com/s/s46/discography/SRXL-586', checkedAt: CHECKED,
    variants: [
      { productNumber: '18289787', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '18289788', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '18289789', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '18289790', format: 'DVD', edition: '通常盤' },
    ],
  },

  // ── ＝LOVE ──
  {
    id: 'equal-love-1st-concert', groupName: '＝LOVE', title: '＝LOVE 1stコンサート「初めまして、＝LOVEです。」', releaseDate: '2020-09-02',
    // 公演日の確認元：＝LOVE公式ニュース（https://equal-love.jp/news/detail/3258）
    performedFrom: '2019-02-16', recorded: '2019年2月16日 昭和女子大学 人見記念講堂公演',
    sourceUrl: 'https://equal-love.jp/discography/detail/28/', checkedAt: CHECKED,
    variants: [
      { productNumber: '16378341', format: 'Blu-ray', edition: '初回仕様限定盤' },
      { productNumber: '16378340', format: 'DVD', edition: '初回仕様限定盤' },
    ],
  },
  {
    id: 'equal-love-zenbu-naisho', groupName: '＝LOVE', title: '＝LOVE 全国ツアー「全部、内緒。」〜横浜アリーナ〜', releaseDate: '2022-03-16',
    // 公演日の確認元：公式ディスコグラフィ
    performedFrom: '2021-07-07',
    sourceUrl: 'https://equal-love.jp/discography/detail/58/', checkedAt: CHECKED,
    variants: [
      { productNumber: '16998987', format: 'Blu-ray', edition: '初回仕様限定盤' },
      { productNumber: '16998986', format: 'DVD', edition: '初回仕様限定盤', spec: '2枚組' },
    ],
  },
  {
    id: 'equal-love-5th-anniversary', groupName: '＝LOVE', title: '＝LOVE 5th ANNIVERSARY PREMIUM CONCERT', releaseDate: '2023-04-26',
    // 公演日の確認元：＝LOVE公式ニュース（https://equal-love.jp/news/detail/6466）
    performedFrom: '2022-09-25', recorded: '2022年9月25日 国立代々木競技場 第一体育館公演',
    sourceUrl: 'https://equal-love.jp/discography/detail/66/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17441527', format: 'Blu-ray', edition: '初回仕様限定盤' },
      { productNumber: '17441525', format: 'DVD', edition: '初回仕様限定盤' },
    ],
  },
  {
    id: 'equal-love-2023-trigger', groupName: '＝LOVE', title: '＝LOVE 全国ツアー2023「Today is your Trigger」', releaseDate: '2024-03-27',
    performedFrom: '2023',
    sourceUrl: 'https://equal-love.jp/discography/detail/104/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17762194', format: 'Blu-ray', edition: '初回生産限定盤', spec: '2枚組' },
      { productNumber: '17762196', format: 'DVD', edition: '初回仕様限定盤' },
    ],
  },
  {
    id: 'equal-love-2025-timeless-tales', groupName: '＝LOVE', title: '＝LOVE ARENA TOUR 2025「〜Timeless Tales〜」', releaseDate: '2025-12-24',
    performedFrom: '2025',
    sourceUrl: 'https://equal-love.jp/discography/detail/129/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18422069', format: 'Blu-ray', edition: '初回生産限定盤', spec: '2枚組' },
      { productNumber: '18422469', format: 'Blu-ray', edition: '初回仕様限定盤' },
      { productNumber: '18422470', format: 'DVD', edition: '初回仕様限定盤' },
    ],
  },
  {
    id: 'equal-love-8th-anniversary-tour', groupName: '＝LOVE', title: '＝LOVE 8th ANNIVERSARY PREMIUM TOUR', releaseDate: '2026-06-17',
    // 公演日の確認元：＝LOVE公式ニュース（https://equal-love.jp/news/detail/11345）
    performedFrom: '2025-11-16', recorded: '2025年11月16日 愛知県・IGアリーナ公演',
    sourceUrl: 'https://equal-love.jp/discography/detail/141/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18578349', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '18578350', format: 'Blu-ray', edition: '初回仕様限定盤' },
      { productNumber: '18578337', format: 'DVD', edition: '初回仕様限定盤' },
    ],
  },

  // ── DISH// ──
  {
    id: 'dish-2015-budokan', groupName: 'DISH//', title: 'DISH// 日本武道館単独公演 ’15 元日 〜尖った夢の先へ〜', releaseDate: '2015-05-13',
    performedFrom: '2015-01-01',
    sourceUrl: 'https://dish-web.com/disco/detail/29/', checkedAt: CHECKED,
    variants: [
      { productNumber: '13173651', format: 'Blu-ray' },
      { productNumber: '13173650', format: 'DVD' },
    ],
  },
  {
    id: 'dish-2017-time-limit-museum', groupName: 'DISH//', title: 'DISH// 日本武道館単独公演 ’17 TIME LIMIT MUSEUM', releaseDate: '2017-10-18',
    performedFrom: '2017',
    sourceUrl: 'https://dish-web.com/disco/detail/52/', checkedAt: CHECKED,
    variants: [
      { productNumber: '15107168', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '15107166', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '15107169', format: 'Blu-ray' },
      { productNumber: '15107167', format: 'DVD' },
    ],
  },
  {
    id: 'dish-2019-pacifico-yokohama', groupName: 'DISH//', title: 'LIVE TOUR -DISH//- 2019〜2020 PACIFICO YOKOHAMA', releaseDate: '2020-12-23',
    performedFrom: '2019', performedTo: '2020',
    sourceUrl: 'https://dish-web.com/disco/detail/80/', checkedAt: CHECKED,
    variants: [
      { productNumber: '16503287', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '16503285', format: 'DVD', edition: '初回生産限定盤', spec: '2枚組' },
      { productNumber: '16503288', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '16503286', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'dish-2022-otoharaku', groupName: 'DISH//', title: 'DISH// ARENA LIVE 2022 “オトハラク”', releaseDate: '2023-11-08',
    performedFrom: '2022',
    sourceUrl: 'https://dish-web.com/disco/detail/130/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17616677', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '17616679', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '17616678', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '17616680', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'dish-2024-gunjo-hikou', groupName: 'DISH//', title: 'DISH// ARENA TOUR 2024-2025「群青飛行」', releaseDate: '2025-12-24',
    performedFrom: '2024', performedTo: '2025',
    sourceUrl: 'https://dish-web.com/disco/detail/142/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18372914', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '18372912', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '18372915', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '18372913', format: 'DVD', edition: '通常盤' },
    ],
  },

  // ── 嵐 ──
  {
    id: 'arashi-5x10', groupName: '嵐', title: 'ARASHI Anniversary Tour 5×10', releaseDate: '2010-04-07',
    // 公演日の確認元：楽天ブックス商品説明（国立霞ヶ丘競技場 2009年8月29日公演を収録）
    performedFrom: '2009-08-29',
    sourceUrl: 'https://www.storm-labels.co.jp/s/js/discography/LCXA-5509', checkedAt: CHECKED,
    variants: [
      { productNumber: '6399585', format: 'DVD' },
    ],
  },
  {
    id: 'arashi-popcorn', groupName: '嵐', title: 'ARASHI LIVE TOUR Popcorn', releaseDate: '2013-04-24',
    // 公演時期の確認元：J Storm公式（https://www.j-storm.co.jp/arashi/discography/arashi-live-tour-popcorn）「2012年12月に行われました東京ドーム公演を収録」
    performedFrom: '2012-12', recorded: '2012年12月 東京ドーム公演',
    sourceUrl: 'https://www.storm-labels.co.jp/s/js/discography/LCXA-5518', checkedAt: CHECKED,
    variants: [
      { productNumber: '12249395', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'arashi-2013-love', groupName: '嵐', title: 'ARASHI Live Tour 2013 “LOVE”', releaseDate: '2014-07-30',
    performedFrom: '2013',
    sourceUrl: 'https://starto.jp/s/p/discography/JABA-5118_9', checkedAt: CHECKED,
    variants: [
      { productNumber: '12825440', format: 'Blu-ray', edition: '通常盤' },
    ],
  },
  {
    id: 'arashi-5x20', groupName: '嵐', title: 'ARASHI Anniversary Tour 5×20', releaseDate: '2020-09-30',
    // 公演日の確認元：楽天ブックス商品説明（2018年11月〜2019年12月のツアー）
    performedFrom: '2018-11', performedTo: '2019-12',
    sourceUrl: 'https://starto.jp/s/p/discography/JABA-5387_8', checkedAt: CHECKED,
    variants: [
      { productNumber: '16412087', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '16412085', format: 'DVD', edition: '通常盤' },
      { productNumber: '16412086', format: 'Blu-ray', edition: '通常盤', spec: '初回プレス仕様' },
      { productNumber: '16412084', format: 'DVD', edition: '通常盤', spec: '初回プレス仕様' },
    ],
  },
  {
    id: 'arashi-2020-this-is-arashi-live', groupName: '嵐', title: 'This is 嵐 LIVE 2020.12.31', releaseDate: '2021-12-29',
    performedFrom: '2020-12-31',
    sourceUrl: 'https://starto.jp/s/p/discography/JAXA-5156', checkedAt: CHECKED,
    variants: [
      { productNumber: '16958314', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '16958273', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '16958315', format: 'DVD', edition: '通常盤' },
    ],
  },

  // ── timelesz ──
  {
    id: 'timelesz-2024-episode0', groupName: 'timelesz', title: 'We’re timelesz LIVE TOUR 2024 episode0', releaseDate: '2025-01-22',
    performedFrom: '2024',
    sourceUrl: 'https://ovtp.jp/9114881', checkedAt: CHECKED,
    variants: [
      { productNumber: '18077577', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '18077575', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '18077578', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '18077576', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'timelesz-2025-episode1-fam-dome', groupName: 'timelesz', title: 'We’re timelesz LIVE TOUR 2025-2026 episode 1 FAM DOME', releaseDate: '2026-03-25',
    performedFrom: '2025', performedTo: '2026',
    sourceUrl: 'https://ovtp.jp/9116719', checkedAt: CHECKED,
    variants: [
      { productNumber: '18499183', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '18499184', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '18499181', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '18499182', format: 'DVD', edition: '通常盤' },
    ],
  },

  // ── Travis Japan ──
  {
    id: 'travisjapan-2023-debut-concert', groupName: 'Travis Japan', title: 'Travis Japan Debut Concert 2023 THE SHOW〜ただいま、おかえり〜', releaseDate: '2023-08-30',
    performedFrom: '2023',
    sourceUrl: 'https://www.universal-music.co.jp/travisjapan/products/upxc-9002/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17560409', format: 'Blu-ray', edition: '初回盤' },
      { productNumber: '17560410', format: 'DVD', edition: '初回盤' },
      { productNumber: '17560411', format: 'Blu-ray', edition: '通常盤', spec: '初回生産分' },
      { productNumber: '17560412', format: 'DVD', edition: '通常盤', spec: '初回生産分' },
    ],
  },
  {
    id: 'travisjapan-2024-road-to-authenticity', groupName: 'Travis Japan', title: 'Travis Japan Concert Tour 2024 “Road to Authenticity”', releaseDate: '2024-08-14',
    performedFrom: '2024',
    sourceUrl: 'https://www.universal-music.co.jp/travisjapan/products/upbc-9008/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17922641', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '17922643', format: 'Blu-ray', edition: '初回盤' },
      { productNumber: '17922644', format: 'DVD', edition: '初回盤' },
      { productNumber: '17922645', format: 'Blu-ray', edition: '通常盤', spec: '初回プレス' },
      { productNumber: '17922646', format: 'DVD', edition: '通常盤', spec: '初回プレス' },
    ],
  },
  {
    id: 'travisjapan-2025-viisual', groupName: 'Travis Japan', title: 'Travis Japan Concert Tour 2025 VIIsual', releaseDate: '2025-09-17',
    performedFrom: '2025',
    sourceUrl: 'https://www.universal-music.co.jp/travisjapan/products/upxc-9012/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18265040', format: 'Blu-ray', edition: '完全生産限定盤', spec: '2枚組・グッズ付き' },
      { productNumber: '18265042', format: 'Blu-ray', edition: '初回盤', spec: '2枚組' },
      { productNumber: '18265043', format: 'DVD', edition: '初回盤', spec: '2枚組' },
      { productNumber: '18265044', format: 'Blu-ray', edition: '通常盤', spec: '初回プレス・2枚組' },
      { productNumber: '18265045', format: 'DVD', edition: '通常盤', spec: '初回プレス・2枚組' },
    ],
  },
  {
    id: 'travisjapan-2026-s-travelers', groupName: 'Travis Japan', title: 'Travis Japan Concert Tour 2026 ’s travelers', releaseDate: '2026-08-26',
    performedFrom: '2026',
    sourceUrl: 'https://www.universal-music.co.jp/travisjapan/products/upxc-9016/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18646423', format: 'Blu-ray', edition: '完全生産限定盤', spec: '2枚組・グッズ付き' },
      { productNumber: '18646424', format: 'DVD', edition: '完全生産限定盤', spec: '2枚組・グッズ付き' },
      { productNumber: '18646425', format: 'Blu-ray', edition: '初回盤', spec: '2枚組' },
      { productNumber: '18646426', format: 'DVD', edition: '初回盤', spec: '2枚組' },
      { productNumber: '18646427', format: 'Blu-ray', edition: '通常盤', spec: '初回プレス・2枚組' },
      { productNumber: '18646428', format: 'DVD', edition: '通常盤', spec: '初回プレス・2枚組' },
    ],
  },

  // ── なにわ男子 ──
  {
    id: 'naniwadanshi-2021-first-arena-tour', groupName: 'なにわ男子', title: 'なにわ男子 First Arena Tour 2021 #なにわ男子しか勝たん', releaseDate: '2022-02-23',
    performedFrom: '2021',
    sourceUrl: 'https://starto.jp/s/p/discography/JABA-5425_6', checkedAt: CHECKED,
    variants: [
      { productNumber: '17021145', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '17021144', format: 'DVD', edition: '通常盤' },
      { productNumber: '17021143', format: 'Blu-ray', edition: '通常盤', spec: '初回プレス仕様' },
      { productNumber: '17021142', format: 'DVD', edition: '通常盤', spec: '初回プレス仕様' },
    ],
  },
  {
    id: 'naniwadanshi-2022-1st-love', groupName: 'なにわ男子', title: 'なにわ男子 Debut Tour 2022 1st Love', releaseDate: '2023-04-26',
    performedFrom: '2022',
    sourceUrl: 'https://starto.jp/s/p/discography/JAXA-5197_8', checkedAt: CHECKED,
    variants: [
      { productNumber: '17462399', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '17462400', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '17462401', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '17462402', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'naniwadanshi-2023-popmall', groupName: 'なにわ男子', title: 'なにわ男子 LIVE TOUR 2023 ’POPMALL’', releaseDate: '2024-02-14',
    performedFrom: '2023',
    sourceUrl: 'https://starto.jp/s/p/discography/56-240214_2', checkedAt: CHECKED,
    variants: [
      { productNumber: '17742848', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '17742849', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '17742850', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '17742851', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'naniwadanshi-2024-alpha', groupName: 'なにわ男子', title: 'なにわ男子 LIVE TOUR 2024 ’+Alpha’', releaseDate: '2025-04-23',
    performedFrom: '2024',
    sourceUrl: 'https://www.storm-labels.co.jp/s/js/discography/LCXA-5258', checkedAt: CHECKED,
    variants: [
      { productNumber: '18179944', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '18179945', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '18180008', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '18180009', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'naniwadanshi-2025-bon-bon-voyage', groupName: 'なにわ男子', title: 'なにわ男子 LIVE TOUR 2025 ’BON BON VOYAGE’', releaseDate: '2026-04-29',
    performedFrom: '2025',
    sourceUrl: 'https://www.storm-labels.co.jp/s/js/discography/LCXA-5288', checkedAt: CHECKED,
    variants: [
      { productNumber: '18578928', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '18578929', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '18578930', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '18578931', format: 'DVD', edition: '通常盤' },
    ],
  },

  // ── Aぇ! group ──
  {
    id: 'aegroup-debut-tour', groupName: 'Aぇ! group', title: 'Aぇ! group Debut Tour 〜世界で1番AぇLIVE〜', releaseDate: '2024-12-04',
    // 公演日の確認元：楽天ブックス商品説明「7月31日 大阪城ホール公演」。同じツアーの 2024.5.25 公演が公式ページにあり、2024年12月発売のため2024年
    performedFrom: '2024-07-31',
    recorded: '大阪公演',
    sourceUrl: 'https://sp.universal-music.co.jp/aegroup/aelive/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18041930', format: 'Blu-ray', edition: '初回盤' },
      { productNumber: '18041931', format: 'DVD', edition: '初回盤' },
      { productNumber: '18041932', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '18041933', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'aegroup-2025-dna', groupName: 'Aぇ! group', title: 'Aぇ! group LIVE TOUR 2025 D.N.A', releaseDate: '2025-09-24',
    performedFrom: '2025', recorded: '横浜アリーナ公演',
    sourceUrl: 'https://sp.universal-music.co.jp/aegroup/live_dna/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18312677', format: 'Blu-ray', edition: '初回盤', spec: '2枚組・PHOTO BOOK付き' },
      { productNumber: '18312679', format: 'DVD', edition: '初回盤', spec: '2枚組・PHOTO BOOK付き' },
      { productNumber: '18312678', format: 'Blu-ray', edition: '通常盤', spec: '2枚組' },
      { productNumber: '18312680', format: 'DVD', edition: '通常盤', spec: '2枚組' },
    ],
  },

  // ── King & Prince ──
  {
    id: 'kingandprince-2018-first-concert-tour', groupName: 'King & Prince', title: 'King & Prince First Concert Tour 2018', releaseDate: '2018-12-12',
    performedFrom: '2018',
    sourceUrl: 'https://www.universal-music.co.jp/king-and-prince/discography/cat/other/page/4/', checkedAt: CHECKED,
    variants: [
      { productNumber: '15684257', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '15684259', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'kingandprince-2019-concert-tour', groupName: 'King & Prince', title: 'King & Prince CONCERT TOUR 2019', releaseDate: '2020-01-15',
    performedFrom: '2019-07-21', recorded: '2019年7月21日 横浜アリーナ公演',
    // 岩橋玄樹は 2018 年 11 月から活動休止（2021 年 3 月に脱退）。公式の商品ページに出演者の記載が無く確認できないため、本人のページには出さない
    absentMembers: ['岩橋玄樹'],
    sourceUrl: 'https://www.universal-music.co.jp/king-and-prince/products/upxj-1002/', checkedAt: CHECKED,
    variants: [
      { productNumber: '16146776', format: 'Blu-ray', edition: '初回盤' },
      { productNumber: '16146779', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'kingandprince-2020-l-and', groupName: 'King & Prince', title: 'King & Prince CONCERT TOUR 2020 〜L&〜', releaseDate: '2021-02-24',
    performedFrom: '2020-10-09', performedTo: '2020-10-11',
    // 同上（活動休止中。本人のページには出さない）
    absentMembers: ['岩橋玄樹'],
    sourceUrl: 'https://www.universal-music.co.jp/king-and-prince/products/upxj-9005/', checkedAt: CHECKED,
    variants: [
      { productNumber: '16608354', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '16608356', format: 'DVD', edition: '初回限定盤' },
    ],
  },
  {
    id: 'kingandprince-2021-re-sense', groupName: 'King & Prince', title: 'King & Prince CONCERT TOUR 2021 〜Re:Sense〜', releaseDate: '2022-01-12',
    performedFrom: '2021',
    sourceUrl: 'https://www.universal-music.co.jp/king-and-prince/discography/cat/other/page/3/', checkedAt: CHECKED,
    variants: [
      { productNumber: '16964562', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '16964564', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'kingandprince-2022-mr', groupName: 'King & Prince', title: 'King & Prince First DOME TOUR 2022 〜Mr.〜', releaseDate: '2023-01-18',
    performedFrom: '2022',
    sourceUrl: 'https://www.universal-music.co.jp/king-and-prince/discography/cat/other/page/2/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17371308', format: 'Blu-ray', edition: '初回限定盤', spec: '2枚組' },
      { productNumber: '17371310', format: 'DVD', edition: '初回限定盤', spec: '3枚組' },
      { productNumber: '17371309', format: 'Blu-ray', edition: '通常盤', spec: '2枚組' },
      { productNumber: '17371311', format: 'DVD', edition: '通常盤', spec: '3枚組' },
    ],
  },
  {
    id: 'kingandprince-2023-peace', groupName: 'King & Prince', title: 'King & Prince LIVE TOUR 2023 〜ピース〜', releaseDate: '2024-03-13',
    performedFrom: '2023',
    sourceUrl: 'https://www.universal-music.co.jp/king-and-prince/discography/cat/other/page/2/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17740002', format: 'Blu-ray', edition: '初回限定盤', spec: '2枚組' },
      { productNumber: '17740004', format: 'DVD', edition: '初回限定盤', spec: '3枚組' },
      { productNumber: '17740003', format: 'Blu-ray', edition: '通常盤', spec: '2枚組' },
      { productNumber: '17740005', format: 'DVD', edition: '通常盤', spec: '2枚組' },
    ],
  },
  {
    id: 'kingandprince-2024-re-era', groupName: 'King & Prince', title: 'King & Prince LIVE TOUR 24-25 〜Re:ERA〜 in DOME', releaseDate: '2025-10-22',
    performedFrom: '2024', performedTo: '2025',
    sourceUrl: 'https://www.universal-music.co.jp/king-and-prince/discography/cat/other', checkedAt: CHECKED,
    variants: [
      { productNumber: '18350915', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '18350917', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '18350916', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '18350918', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'kingandprince-2026-starring', groupName: 'King & Prince', title: 'King & Prince DOME TOUR 2026 〜STARRING〜', releaseDate: '2026-06-24',
    performedFrom: '2026',
    sourceUrl: 'https://www.universal-music.co.jp/king-and-prince/discography/cat/other', checkedAt: CHECKED,
    variants: [
      { productNumber: '18611647', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '18611649', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '18611648', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '18611650', format: 'DVD', edition: '通常盤' },
    ],
  },

  // ── 超特急 ──
  {
    id: 'bullettrain-2017-the-end-for-beginning', groupName: '超特急', title: 'BULLET TRAIN ARENA TOUR 2017-2018 THE END FOR BEGINNING AT YOKOHAMA ARENA', releaseDate: '2018-05-23',
    performedFrom: '2017', performedTo: '2018', recorded: '横浜アリーナ公演',
    sourceUrl: 'https://bullettrain.jp/discography/detail/26/', checkedAt: CHECKED,
    variants: [
      { productNumber: '15432643', format: 'Blu-ray', spec: '初回生産完全限定盤' },
      { productNumber: '15432644', format: 'Blu-ray' },
    ],
  },
  {
    id: 'bullettrain-2019-revolucion-viva', groupName: '超特急', title: 'BULLET TRAIN ARENA TOUR 2019-2020 Revolución viva', releaseDate: '2020-03-25',
    performedFrom: '2019', performedTo: '2020',
    sourceUrl: 'https://bullettrain.jp/discography/detail/44/', checkedAt: CHECKED,
    variants: [
      { productNumber: '16205210', format: 'Blu-ray' },
    ],
  },
  {
    id: 'bullettrain-10th-anniversary-dance-dance-dance', groupName: '超特急', title: 'BULLET TRAIN 10th Anniversary Super Special Live『DANCE DANCE DANCE』', releaseDate: '2022-08-08',
    // 公演日の確認元：楽天ブックス商品説明
    performedFrom: '2021-11-23',
    sourceUrl: 'https://bullettrain.jp/discography/detail/58/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17170762', format: 'Blu-ray' },
    ],
  },
  {
    id: 'bullettrain-2022-new-world', groupName: '超特急', title: 'BULLET TRAIN ARENA TOUR 2022「新世界-NEW WORLD-」', releaseDate: '2023-11-29',
    performedFrom: '2022',
    sourceUrl: 'https://bullettrain.jp/discography/detail/65/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17629622', format: 'Blu-ray' },
    ],
  },
  {
    id: 'bullettrain-2024-joker', groupName: '超特急', title: 'BULLET TRAIN ARENA TOUR 2024-2025「Joker」', releaseDate: '2026-02-25',
    performedFrom: '2025-01-29', recorded: '2025年1月29日 横浜アリーナ公演',
    sourceUrl: 'https://bullettrain.jp/discography/detail/78/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18493116', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '18493115', format: 'Blu-ray' },
      { productNumber: '18493111', format: 'DVD' },
    ],
  },

  // ── FANTASTICS ──
  {
    id: 'fantastics-2024-interstellatic-fantastic', groupName: 'FANTASTICS', title: 'FANTASTICS LIVE TOUR 2024 “INTERSTELLATIC FANTASTIC” -THE FINAL-', releaseDate: '2025-02-05',
    performedFrom: '2024',
    sourceUrl: 'https://m.tribe-m.jp/ldh_page/discography_fantastics_2025_live_dvd_blu-ray_interstellatic_fantastic_the_final_index', checkedAt: CHECKED,
    variants: [
      { productNumber: '18087746', format: 'Blu-ray' },
      { productNumber: '18087745', format: 'DVD' },
    ],
  },
  {
    id: 'fantastics-2026-sunflower', groupName: 'FANTASTICS', title: 'FANTASTICS LIVE TOUR 2026 “SUNFLOWER”', releaseDate: '2026-12-09',
    performedFrom: '2026',
    sourceUrl: 'https://m.tribe-m.jp/ldh_page/discography_fantastics_2026_live_dvd_blu-ray_livetour2026_sunflower_index', checkedAt: CHECKED,
    variants: [
      { productNumber: '18843743', format: 'Blu-ray', edition: '初回受注限定盤' },
      { productNumber: '18843741', format: 'DVD', edition: '初回受注限定盤' },
      { productNumber: '18843744', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '18843742', format: 'DVD', edition: '通常盤' },
    ],
  },

  // ── BE:FIRST ──
  {
    id: 'befirst-2022-be1', groupName: 'BE:FIRST', title: 'BE:FIRST 1st One Man Tour “BE:1” 2022-2023', releaseDate: '2023-06-28',
    performedFrom: '2023-01-26', performedTo: '2023-01-27', recorded: '2023年1月26日・27日 国立代々木競技場 第一体育館公演',
    sourceUrl: 'https://befirst.tokyo/tour/be1/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17493582', format: 'Blu-ray' },
      { productNumber: '17493581', format: 'DVD' },
    ],
  },

  // ── BLUE ENCOUNT ──
  {
    id: 'blueencount-livers-budokan', groupName: 'BLUE ENCOUNT', title: 'LIVER’S 武道館', releaseDate: '2017-03-22',
    // 公演日の確認元：BLUE ENCOUNT公式ディスコグラフィ（https://blueencount.jp/discography/detail/16/）「LIVER’S 武道館」2016.10.09 at 日本武道館
    performedFrom: '2016-10-09', recorded: '2016年10月9日 日本武道館公演',
    sourceUrl: 'https://blueencount.jp/discography/detail/17/', checkedAt: CHECKED,
    variants: [
      { productNumber: '14613029', format: 'Blu-ray', edition: '初回生産限定盤', spec: 'ラバーバンド付き' },
      { productNumber: '14613027', format: 'DVD', edition: '初回生産限定盤', spec: '2枚組・ラバーバンド付き' },
      { productNumber: '14613028', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'blueencount-2017-break-the-end', groupName: 'BLUE ENCOUNT', title: 'TOUR2017 break“THE END”Makuhari Messe 20170320', releaseDate: '2017-09-06',
    performedFrom: '2017-03-20', recorded: '2017年3月20日 幕張メッセ公演',
    sourceUrl: 'https://blueencount.jp/discography/detail/19/', checkedAt: CHECKED,
    variants: [
      { productNumber: '15029659', format: 'Blu-ray' },
      { productNumber: '15029658', format: 'DVD' },
    ],
  },
  {
    id: 'blueencount-2021-qed-initialize', groupName: 'BLUE ENCOUNT', title: 'BLUE ENCOUNT 〜Q.E.D : INITIALIZE〜 2021.04.18 at YOKOHAMA ARENA', releaseDate: '2021-10-27',
    performedFrom: '2021-04-18', recorded: '2021年4月18日 横浜アリーナ公演',
    sourceUrl: 'https://blueencount.jp/discography/detail/35/', checkedAt: CHECKED,
    variants: [
      { productNumber: '16835145', format: 'Blu-ray', edition: '初回仕様限定盤' },
      { productNumber: '16835146', format: 'DVD', edition: '初回仕様限定盤', spec: '2枚組' },
    ],
  },
  {
    id: 'blueencount-2023-knockin-final', groupName: 'BLUE ENCOUNT', title: 'BLUE ENCOUNT TOUR 2022-2023 〜knockin’ on the new door〜 THE FINAL 2023.02.11 at NIPPON BUDOKAN', releaseDate: '2023-10-11',
    performedFrom: '2023-02-11', recorded: '2023年2月11日 日本武道館公演',
    sourceUrl: 'https://blueencount.jp/discography/detail/44/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17583238', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '17583239', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '17583240', format: 'DVD', spec: '数量限定生産' },
    ],
  },

  // ── UVERworld ──
  {
    id: 'uverworld-2019-unser-tokyo-dome', groupName: 'UVERworld', title: 'UNSER TOUR at TOKYO DOME 2019.12.19', releaseDate: '2020-07-01',
    performedFrom: '2019-12-19', recorded: '2019年12月19日 東京ドーム公演',
    sourceUrl: 'https://www.uverworld.jp/discography/detail/70/', checkedAt: CHECKED,
    variants: [
      { productNumber: '16275830', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '16275828', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '16275831', format: 'Blu-ray' },
      { productNumber: '16275829', format: 'DVD' },
    ],
  },
  {
    id: 'uverworld-2019-kings-parade-final', groupName: 'UVERworld', title: 'KING’S PARADE 男祭り FINAL at Tokyo Dome 2019.12.20', releaseDate: '2020-09-16',
    performedFrom: '2019-12-20', recorded: '2019年12月20日 東京ドーム公演',
    sourceUrl: 'https://www.uverworld.jp/discography/detail/71/', checkedAt: CHECKED,
    variants: [
      { productNumber: '16378328', format: 'Blu-ray', edition: '初回生産限定盤', spec: 'Blu-ray＋2CD' },
      { productNumber: '16378326', format: 'DVD', edition: '初回生産限定盤', spec: 'DVD＋2CD' },
      { productNumber: '16378329', format: 'Blu-ray' },
      { productNumber: '16378327', format: 'DVD' },
    ],
  },
  {
    id: 'uverworld-2023-nissan-stadium', groupName: 'UVERworld', title: 'UVERworld THE LIVE at NISSAN STADIUM 2023.07.29', releaseDate: '2023-12-20',
    performedFrom: '2023-07-29', recorded: '2023年7月29日 日産スタジアム公演',
    sourceUrl: 'https://www.uverworld.jp/discography/detail/84/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17646260', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '17646258', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '17646261', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '17646259', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'uverworld-2024-no-enemy-tour', groupName: 'UVERworld', title: 'NO ENEMY TOUR at Marine Messe Fukuoka 2024.12.31 -Night show-', releaseDate: '2025-10-15',
    performedFrom: '2024-12-31', recorded: '2024年12月31日 マリンメッセ福岡公演',
    sourceUrl: 'https://www.uverworld.jp/discography/detail/92/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18321158', format: 'Blu-ray', edition: '完全生産限定盤', spec: 'BD＋CD' },
      { productNumber: '18321156', format: 'DVD', edition: '完全生産限定盤', spec: 'DVD＋CD' },
      { productNumber: '18321159', format: 'Blu-ray', edition: '通常盤', spec: '初回仕様' },
      { productNumber: '18321157', format: 'DVD', edition: '通常盤', spec: '初回仕様' },
    ],
  },
  {
    id: 'uverworld-2025-epiphany-tokyo-dome', groupName: 'UVERworld', title: 'EPIPHANY at TOKYO DOME 2025.06.15', releaseDate: '2025-12-17',
    performedFrom: '2025-06-15', recorded: '2025年6月15日 東京ドーム公演',
    sourceUrl: 'https://www.uverworld.jp/discography/detail/94/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18387283', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '18387284', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '18388241', format: 'Blu-ray' },
      { productNumber: '18388237', format: 'DVD' },
    ],
  },

  // ── モナキ ──
  {
    id: 'monaki-2026-1st-tour', groupName: 'モナキ', title: 'MONAKI 1st Tour 2026「モナキやで☆しらんけど」', releaseDate: '2026-11-25',
    performedFrom: '2026', recorded: 'Zepp Haneda 公演',
    sourceUrl: 'https://monaki.jp/discography/detail/8390/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18787014', format: 'Blu-ray' },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  // 以下は公式サイトで発売日を確認できなかったため、楽天ブックスの商品情報（発売日・発売元＝レコード会社・品番・
  // 商品説明の公演日）で確認したグループ（2026-12-21 再調査）。sourceUrl は確認した楽天ブックスの商品ページ。
  // 公演日は商品説明に明記があるものだけ入れ、無いものは公演年（タイトルの年）までにとどめる／入れない。
  // ─────────────────────────────────────────────────────────────────────

  // ── 日向坂46（発売元：ソニー・ミュージックレーベルズ） ──
  {
    id: 'hinatazaka46-3rd-hinatansai', groupName: '日向坂46', title: '3周年記念MEMORIAL LIVE 〜3回目のひな誕祭〜 in 東京ドーム', releaseDate: '2022-07-20',
    // 公演日の確認元：日向坂46公式ニュース（https://www.hinatazaka46.com/s/official/news/detail/E00201）
    // 濱岸ひよりは新型コロナウイルス感染のため欠席（公式 news/detail/O00105）
    performedFrom: '2022-03-30', performedTo: '2022-03-31',
    absentMembers: ['濱岸ひより'],
    sourceUrl: 'https://books.rakuten.co.jp/rb/17181342/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17181342', format: 'Blu-ray', edition: '完全生産限定盤', spec: 'DAY1 & DAY2' },
      { productNumber: '17181343', format: 'DVD', edition: '完全生産限定盤', spec: 'DAY1 & DAY2' },
      { productNumber: '17181344', format: 'Blu-ray', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '17181345', format: 'Blu-ray', edition: '通常盤', spec: 'DAY2' },
      { productNumber: '17181346', format: 'DVD', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '17181347', format: 'DVD', edition: '通常盤', spec: 'DAY2' },
    ],
  },
  {
    id: 'hinatazaka46-4th-hinatansai', groupName: '日向坂46', title: '4周年記念MEMORIAL LIVE 〜4回目のひな誕祭〜 in 横浜スタジアム', releaseDate: '2023-09-13',
    // 公演日の確認元：日向坂46公式ニュース（https://www.hinatazaka46.com/s/official/news/detail/E00288）
    // 影山優佳・山下葉留花は欠席（公式 news/detail/F00019・E00313）
    performedFrom: '2023-04-01', performedTo: '2023-04-02',
    absentMembers: ['影山優佳', '山下葉留花'],
    sourceUrl: 'https://books.rakuten.co.jp/rb/17577044/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17577044', format: 'Blu-ray', edition: '完全生産限定盤', spec: 'DAY1 & DAY2' },
      { productNumber: '17577045', format: 'DVD', edition: '完全生産限定盤', spec: 'DAY1 & DAY2' },
      { productNumber: '17577046', format: 'Blu-ray', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '17577047', format: 'Blu-ray', edition: '通常盤', spec: 'DAY2' },
      { productNumber: '17577048', format: 'DVD', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '17577049', format: 'DVD', edition: '通常盤', spec: 'DAY2' },
    ],
  },
  // 齊藤京子卒業コンサート（4/5）と5回目のひな誕祭（4/6・4/7）は公演日が違うため分ける（卒業日 4/5 の在籍判定のため）。
  // 3日間すべてを収めた完全生産限定盤はひな誕祭側に入れる
  {
    id: 'hinatazaka46-2024-saito-kyoko-graduation', groupName: '日向坂46', title: '齊藤京子卒業コンサート in 横浜スタジアム', releaseDate: '2024-07-24',
    performedFrom: '2024-04-05', recorded: '2024年4月5日 横浜スタジアム公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/17910400/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17910400', format: 'Blu-ray', edition: '通常盤', spec: '初回仕様' },
      { productNumber: '17910401', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'hinatazaka46-5th-hinatansai', groupName: '日向坂46', title: '5周年記念MEMORIAL LIVE 〜5回目のひな誕祭〜 in 横浜スタジアム', releaseDate: '2024-07-24',
    performedFrom: '2024-04-05', performedTo: '2024-04-07',
    sourceUrl: 'https://books.rakuten.co.jp/rb/17910396/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17910394', format: 'Blu-ray', edition: '完全生産限定盤', spec: '卒業コンサート含む3日間' },
      { productNumber: '17910395', format: 'DVD', edition: '完全生産限定盤', spec: '卒業コンサート含む3日間' },
      { productNumber: '17910396', format: 'Blu-ray', edition: '初回生産限定盤', spec: 'ひな誕祭 DAY1 & DAY2' },
      { productNumber: '17910397', format: 'DVD', edition: '初回生産限定盤', spec: 'ひな誕祭 DAY1 & DAY2' },
    ],
  },
  {
    id: 'hinatazaka46-6th-hinatansai', groupName: '日向坂46', title: '6周年記念MEMORIAL LIVE 〜6回目のひな誕祭〜 in 横浜スタジアム', releaseDate: '2025-07-23',
    performedFrom: '2025-04-05', performedTo: '2025-04-06',
    sourceUrl: 'https://books.rakuten.co.jp/rb/18272538/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18272538', format: 'Blu-ray', edition: '完全生産限定盤', spec: 'DAY1 & DAY2' },
      { productNumber: '18272539', format: 'DVD', edition: '完全生産限定盤', spec: 'DAY1 & DAY2' },
      { productNumber: '18272540', format: 'Blu-ray', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '18272541', format: 'Blu-ray', edition: '通常盤', spec: 'DAY2' },
      { productNumber: '18272542', format: 'DVD', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '18272543', format: 'DVD', edition: '通常盤', spec: 'DAY2' },
    ],
  },
  {
    id: 'hinatazaka46-7th-hinatansai', groupName: '日向坂46', title: '7周年記念MEMORIAL LIVE「7回目のひな誕祭 〜Welcome to HINATAZAKA ROCKESTRA〜」in 横浜スタジアム', releaseDate: '2026-08-05',
    performedFrom: '2026-04-04', performedTo: '2026-04-05',
    sourceUrl: 'https://books.rakuten.co.jp/rb/18672582/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18672582', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '18672583', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '18672584', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '18672585', format: 'DVD', edition: '通常盤' },
    ],
  },

  // ── FRUITS ZIPPER（発売元：アソビミュージック。「LIVE FILM」はライブ映像作品の名称） ──
  {
    id: 'fruitszipper-2024-budokan', groupName: 'FRUITS ZIPPER', title: '1st LIVE FILM at 日本武道館 FRUITS ZIPPER 2nd ANNIVERSARY 超めでたいライブ〜NEW KAWAII〜', releaseDate: '2024-09-18',
    performedFrom: '2024-05-18', performedTo: '2024-05-19',
    sourceUrl: 'https://books.rakuten.co.jp/rb/17883358/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17883358', format: 'Blu-ray' },
      { productNumber: '17883359', format: 'DVD' },
    ],
  },
  {
    id: 'fruitszipper-2024-autumn-tour', groupName: 'FRUITS ZIPPER', title: '2nd LIVE FILM FRUITS ZIPPER JAPAN TOUR 2024 -AUTUMN THE STORY OF SEVEN COLORS-', releaseDate: '2026-04-13',
    performedFrom: '2024',
    sourceUrl: 'https://books.rakuten.co.jp/rb/18596511/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18596511', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '18596512', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'fruitszipper-2026-energy-tokyo-dome', groupName: 'FRUITS ZIPPER', title: 'FRUITS ZIPPER SPECIAL LIVE 2026「ENERGY」', releaseDate: '2026-09-02',
    performedFrom: '2026-02-01', recorded: '2026年2月1日 東京ドーム公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/18617153/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18617153', format: 'Blu-ray' },
      { productNumber: '18617154', format: 'DVD' },
    ],
  },

  // ── THE ORAL CIGARETTES（発売元：A-Sketch。3バンド合同の ONAKAMA 2021 は合同公演のため入れない） ──
  {
    id: 'oral-2017-budokan', groupName: 'THE ORAL CIGARETTES', title: 'UNOFFICIAL DINING TOUR 2017 at 日本武道館', releaseDate: '2017-12-06',
    performedFrom: '2017-06-16', recorded: '2017年6月16日 日本武道館公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/15215239/', checkedAt: CHECKED,
    variants: [
      { productNumber: '15215239', format: 'Blu-ray' },
      { productNumber: '15215238', format: 'DVD' },
    ],
  },
  {
    id: 'oral-2019-parasite-dejavu', groupName: 'THE ORAL CIGARETTES', title: 'PARASITE DEJAVU 2019 at IZUMIOTSU PHOENIX', releaseDate: '2023-04-26',
    performedFrom: '2019-09',
    sourceUrl: 'https://books.rakuten.co.jp/rb/17422211/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17422211', format: 'Blu-ray' },
      { productNumber: '17422210', format: 'DVD' },
    ],
  },
  {
    id: 'oral-2022-parasite-dejavu', groupName: 'THE ORAL CIGARETTES', title: 'PARASITE DEJAVU 2022 at SAITAMA SUPER ARENA', releaseDate: '2023-04-26',
    performedFrom: '2022-10',
    sourceUrl: 'https://books.rakuten.co.jp/rb/17422213/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17422213', format: 'Blu-ray' },
      { productNumber: '17422212', format: 'DVD' },
    ],
  },

  // ── SPYAIR（発売元：ソニー・ミュージックレーベルズ。品番 AIBL＝DVD、AIXL＝Blu-ray） ──
  // YOSUKE は 2023年4月加入（ソニーミュージック公式プロフィール https://www.sonymusic.co.jp/artist/spyair/profile/）。
  // DB に加入日が無いため、加入前（IKE 在籍時：〜2022年3月）の公演は absentMembers で YOSUKE の人物ページに出さない。
  // JUST LIKE THIS 2015・DYNAMITE は同じ日に出た2商品の盤の違いを確認できないため入れない。
  // MV集（BEST OF THE BEST CLIPS）・ドキュメンタリー（5リオシ!）はライブ映像ではないため入れない
  {
    id: 'spyair-2011-yaon', groupName: 'SPYAIR', title: 'SPYAIR LIVE at 野音 Just Like This 2011', releaseDate: '2012-03-14',
    performedFrom: '2011', absentMembers: ['YOSUKE'],
    sourceUrl: 'https://books.rakuten.co.jp/rb/11491117/', checkedAt: CHECKED,
    variants: [
      { productNumber: '11491117', format: 'DVD' },
    ],
  },
  {
    id: 'spyair-2012-budokan', groupName: 'SPYAIR', title: 'SPYAIR LIVE at 武道館 2012', releaseDate: '2013-03-13',
    performedFrom: '2012', absentMembers: ['YOSUKE'],
    sourceUrl: 'https://books.rakuten.co.jp/rb/12160734/', checkedAt: CHECKED,
    variants: [
      { productNumber: '12160734', format: 'DVD' },
    ],
  },
  {
    id: 'spyair-2013-million', groupName: 'SPYAIR', title: 'SPYAIR TOUR 2013 “MILLION”', releaseDate: '2014-03-26',
    performedFrom: '2013', absentMembers: ['YOSUKE'],
    sourceUrl: 'https://books.rakuten.co.jp/rb/12623319/', checkedAt: CHECKED,
    variants: [
      { productNumber: '12623319', format: 'DVD' },
    ],
  },
  {
    id: 'spyair-2016-jlt', groupName: 'SPYAIR', title: 'JUST LIKE THIS 2016', releaseDate: '2016-12-28',
    performedFrom: '2016-07-30', absentMembers: ['YOSUKE'],
    sourceUrl: 'https://books.rakuten.co.jp/rb/14535573/', checkedAt: CHECKED,
    variants: [
      { productNumber: '14535572', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '14535573', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'spyair-2016-arena-tour', groupName: 'SPYAIR', title: 'SPYAIR ARENA TOUR 2016-2017 真冬の大サーカス', releaseDate: '2017-05-31',
    performedFrom: '2016', performedTo: '2017-01-21', recorded: '2017年1月21日 国立代々木競技場第一体育館公演', absentMembers: ['YOSUKE'],
    sourceUrl: 'https://books.rakuten.co.jp/rb/14788503/', checkedAt: CHECKED,
    variants: [
      { productNumber: '14788502', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '14788503', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'spyair-2017-jlt', groupName: 'SPYAIR', title: 'JUST LIKE THIS 2017', releaseDate: '2018-03-14',
    performedFrom: '2017-07-29', absentMembers: ['YOSUKE'],
    sourceUrl: 'https://books.rakuten.co.jp/rb/15291860/', checkedAt: CHECKED,
    variants: [
      { productNumber: '15291859', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '15291860', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'spyair-2018-kingdom-budokan', groupName: 'SPYAIR', title: 'SPYAIR TOUR 2018 -KINGDOM- Live at NIPPON BUDOKAN', releaseDate: '2018-10-24',
    performedFrom: '2018-04-18', recorded: '2018年4月18日 日本武道館公演', absentMembers: ['YOSUKE'],
    sourceUrl: 'https://books.rakuten.co.jp/rb/15611769/', checkedAt: CHECKED,
    variants: [
      { productNumber: '15611769', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '15611768', format: 'DVD', edition: '完全生産限定盤' },
    ],
  },
  {
    id: 'spyair-2018-jlt', groupName: 'SPYAIR', title: 'JUST LIKE THIS 2018', releaseDate: '2019-03-27',
    performedFrom: '2018', absentMembers: ['YOSUKE'],
    sourceUrl: 'https://books.rakuten.co.jp/rb/15811096/', checkedAt: CHECKED,
    variants: [
      { productNumber: '15811096', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '15811095', format: 'DVD', edition: '完全生産限定盤' },
    ],
  },
  {
    id: 'spyair-2019-jlt', groupName: 'SPYAIR', title: 'JUST LIKE THIS 2019', releaseDate: '2020-03-04',
    performedFrom: '2019', absentMembers: ['YOSUKE'],
    sourceUrl: 'https://books.rakuten.co.jp/rb/16174243/', checkedAt: CHECKED,
    variants: [
      { productNumber: '16174243', format: 'Blu-ray' },
      { productNumber: '16174242', format: 'DVD' },
    ],
  },
  {
    id: 'spyair-2021-jlt', groupName: 'SPYAIR', title: 'JUST LIKE THIS 2021', releaseDate: '2022-03-09',
    performedFrom: '2021', absentMembers: ['YOSUKE'],
    sourceUrl: 'https://books.rakuten.co.jp/rb/16999009/', checkedAt: CHECKED,
    variants: [
      { productNumber: '16999009', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '16999008', format: 'DVD', edition: '完全生産限定盤', spec: '2枚組' },
    ],
  },
  {
    id: 'spyair-2021-re10th-hall-tour', groupName: 'SPYAIR', title: 'SPYAIR Re:10th Anniversary HALL TOUR 2021 -BEST OF THE BEST-', releaseDate: '2022-12-28',
    performedFrom: '2021', absentMembers: ['YOSUKE'],
    sourceUrl: 'https://books.rakuten.co.jp/rb/17330636/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17330636', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '17330635', format: 'DVD', edition: '完全生産限定盤' },
    ],
  },
  {
    id: 'spyair-2023-jlt', groupName: 'SPYAIR', title: 'JUST LIKE THIS 2023', releaseDate: '2024-02-14',
    performedFrom: '2023',
    sourceUrl: 'https://books.rakuten.co.jp/rb/17714245/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17714245', format: 'Blu-ray', edition: '完全生産限定盤', spec: 'BD＋CD' },
      { productNumber: '17714244', format: 'DVD', edition: '完全生産限定盤', spec: '2DVD＋CD' },
    ],
  },
  {
    id: 'spyair-2024-jlt', groupName: 'SPYAIR', title: 'Just Like This 2024', releaseDate: '2025-05-14',
    performedFrom: '2024',
    sourceUrl: 'https://books.rakuten.co.jp/rb/18161718/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18161718', format: 'Blu-ray', edition: '完全生産限定盤', spec: 'BD＋CD' },
      { productNumber: '18161711', format: 'DVD', edition: '完全生産限定盤', spec: '2DVD＋CD' },
    ],
  },
  {
    id: 'spyair-2025-jlt', groupName: 'SPYAIR', title: 'JUST LIKE THIS 2025', releaseDate: '2026-05-20',
    performedFrom: '2025-09-27', performedTo: '2025-09-28', recorded: '2025年9月27日・28日 河口湖ステラシアター公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/18484991/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18484991', format: 'Blu-ray', edition: '完全生産限定盤', spec: 'History of JUST LIKE THIS' },
      { productNumber: '18484982', format: 'DVD', edition: '完全生産限定盤', spec: 'History of JUST LIKE THIS' },
      { productNumber: '18484992', format: 'Blu-ray', edition: '完全生産限定盤', spec: 'History of Anime' },
      { productNumber: '18484983', format: 'DVD', edition: '完全生産限定盤', spec: 'History of Anime' },
    ],
  },

  // ── Number_i（発売元：ワーナーミュージック・ジャパン。初回限定盤は楽天ブックスで特典つきの商品しか確認できないため通常盤のみ。
  //    2026-12-21 に既存の登録方式〔管理画面の楽天検索と同じ /api/admin/product-manual〕でメンバー3人に登録） ──
  {
    id: 'number-i-2025-no2-tour', groupName: 'Number_i', title: 'Number_i LIVE TOUR 2025 No.2', releaseDate: '2026-08-19',
    performedFrom: '2025', recorded: 'さいたまスーパーアリーナ公演（ツアーファイナル）',
    sourceUrl: 'https://books.rakuten.co.jp/rb/18675066/', checkedAt: CHECKED,
    variants: [
      { productNumber: '18675066', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '18675068', format: 'DVD', edition: '通常盤' },
    ],
  },
];

/** サイトの掲載リスト全体（catalog.ts の Snow Man・SixTONES・M!LK と、このファイルのグループ） */
export const LIVE_ARCHIVE_PERFORMANCES: LiveArchivePerformance[] = [...LIVE_PERFORMANCES, ...GROUP_LIVE_PERFORMANCES];
