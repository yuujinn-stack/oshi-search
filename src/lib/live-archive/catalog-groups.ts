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
import { LIVE_PERFORMANCES, type LiveArchivePerformance, type LiveArchiveVariant } from './catalog';

/** 公式ページを確認した日 */
const CHECKED = '2026-12-21';
/** Task 244（全グループのライブ映像拡充）で確認した日 */
const CHECKED_244 = '2026-12-22';
/** Task 245（サイト用・動画用の分離と M!LK・Snow Man・SixTONES の拡充）で確認した日 */
const CHECKED_245 = '2026-12-22';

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
      { productNumber: '16520633', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '16520635', format: 'DVD', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '16520636', format: 'Blu-ray', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '16520637', format: 'DVD', edition: '通常盤', spec: 'DAY2' },
      { productNumber: '16520638', format: 'Blu-ray', edition: '通常盤', spec: 'DAY2' },
      { productNumber: '16520639', format: 'DVD', edition: '通常盤', spec: 'DAY3' },
      { productNumber: '16520640', format: 'Blu-ray', edition: '通常盤', spec: 'DAY3' },
      { productNumber: '16520641', format: 'DVD', edition: '通常盤', spec: 'DAY4' },
      { productNumber: '16520642', format: 'Blu-ray', edition: '通常盤', spec: 'DAY4' },
    ],
  },
  {
    id: 'nogizaka46-2021-manatsu-final', groupName: '乃木坂46', title: '真夏の全国ツアー2021 FINAL! IN TOKYO DOME', releaseDate: '2022-11-16',
    performedFrom: '2021',
    // 寺田蘭世は本公演を欠席（公式 真夏の全国ツアー2021 FINAL! 告知）
    absentMembers: ['寺田蘭世'],
    sourceUrl: 'https://www.nogizaka46.com/s/n46/discography/SRXL-380', checkedAt: CHECKED,
    variants: [
      { productNumber: '17312450', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '17312451', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '17312452', format: 'Blu-ray', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '17312453', format: 'Blu-ray', edition: '通常盤', spec: 'DAY2' },
      { productNumber: '17312594', format: 'DVD', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '17312595', format: 'DVD', edition: '通常盤', spec: 'DAY2' },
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
      { productNumber: '17398040', format: 'Blu-ray', spec: 'DAY1' },
      { productNumber: '17398042', format: 'DVD', spec: 'DAY1' },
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
      { productNumber: '17753795', format: 'Blu-ray', edition: '通常盤', spec: 'DAY2 5th MEMBERS' },
      { productNumber: '17753796', format: 'Blu-ray', edition: '通常盤', spec: 'DAY3 4th MEMBERS' },
      { productNumber: '17753797', format: 'Blu-ray', edition: '通常盤', spec: 'DAY4 3rd MEMBERS' },
      { productNumber: '17753798', format: 'Blu-ray', edition: '通常盤', spec: 'DAY5' },
      { productNumber: '17753800', format: 'DVD', edition: '通常盤', spec: 'DAY2 5th MEMBERS' },
      { productNumber: '17753801', format: 'DVD', edition: '通常盤', spec: 'DAY3 4th MEMBERS' },
      { productNumber: '17753802', format: 'DVD', edition: '通常盤', spec: 'DAY4 3rd MEMBERS' },
      { productNumber: '17753803', format: 'DVD', edition: '通常盤', spec: 'DAY5' },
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
    // 掛橋沙耶香は活動休止中のため全日休演（公式 12th YEAR BIRTHDAY LIVE 告知）
    absentMembers: ['掛橋沙耶香'],
    sourceUrl: 'https://www.nogizaka46.com/s/n46/discography/SRXL-550', checkedAt: CHECKED,
    variants: [
      { productNumber: '18108970', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '18108971', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '18108972', format: 'Blu-ray', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '18108973', format: 'Blu-ray', edition: '通常盤', spec: 'DAY2' },
      { productNumber: '18108974', format: 'Blu-ray', edition: '通常盤', spec: 'DAY3' },
      { productNumber: '18108975', format: 'Blu-ray', edition: '通常盤', spec: 'DAY4' },
      { productNumber: '18108976', format: 'DVD', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '18108977', format: 'DVD', edition: '通常盤', spec: 'DAY2' },
      { productNumber: '18108978', format: 'DVD', edition: '通常盤', spec: 'DAY3' },
      { productNumber: '18108979', format: 'DVD', edition: '通常盤', spec: 'DAY4' },
    ],
  },
  {
    id: 'nogizaka46-13th-birthday-live', groupName: '乃木坂46', title: '13th YEAR BIRTHDAY LIVE', releaseDate: '2026-05-13',
    // 公演日の確認元：楽天ブックス商品説明
    performedFrom: '2025-05-17', performedTo: '2025-05-18',
    // 中村麗乃はスケジュールの都合により両日休演（公式 13th YEAR BIRTHDAY LIVE 告知）
    absentMembers: ['中村麗乃'],
    sourceUrl: 'https://www.nogizaka46.com/s/n46/discography/SRXL-640', checkedAt: CHECKED,
    variants: [
      { productNumber: '18569760', format: 'Blu-ray', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '18569761', format: 'Blu-ray', edition: '通常盤', spec: 'DAY2' },
      { productNumber: '18569763', format: 'DVD', edition: '通常盤', spec: 'DAY2' },
      { productNumber: '18569758', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '18569759', format: 'DVD', edition: '完全生産限定盤', spec: '楽天ブックス絵柄' },
      { productNumber: '18569762', format: 'DVD', edition: '通常盤', spec: 'DAY1' },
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
      { productNumber: '17273817', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '17273818', format: 'DVD', edition: '通常盤' },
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
      { productNumber: '17824414', format: 'Blu-ray', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '17824415', format: 'Blu-ray', edition: '通常盤', spec: 'DAY2' },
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
      { productNumber: '17441526', format: 'Blu-ray', edition: '初回仕様限定盤', spec: '2' },
    ],
  },
  {
    id: 'equal-love-2023-trigger', groupName: '＝LOVE', title: '＝LOVE 全国ツアー2023「Today is your Trigger」', releaseDate: '2024-03-27',
    performedFrom: '2023',
    sourceUrl: 'https://equal-love.jp/discography/detail/104/', checkedAt: CHECKED,
    variants: [
      { productNumber: '17762194', format: 'Blu-ray', edition: '初回生産限定盤', spec: '2枚組' },
      { productNumber: '17762196', format: 'DVD', edition: '初回仕様限定盤' },
      { productNumber: '17762195', format: 'Blu-ray', edition: '初回仕様限定盤' },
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
      { productNumber: '12249396', format: 'DVD', spec: '初回プレス仕様' },
    ],
  },
  {
    id: 'arashi-2013-love', groupName: '嵐', title: 'ARASHI Live Tour 2013 “LOVE”', releaseDate: '2014-07-30',
    performedFrom: '2013',
    sourceUrl: 'https://starto.jp/s/p/discography/JABA-5118_9', checkedAt: CHECKED,
    variants: [
      { productNumber: '12825440', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '12825438', format: 'DVD', edition: '初回仕様限定盤' },
      { productNumber: '12825439', format: 'DVD', edition: '通常盤' },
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
      { productNumber: '16958316', format: 'Blu-ray', edition: '通常盤' },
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
      { productNumber: '17560408', format: 'DVD', spec: 'Debut Tour Special盤' },
      { productNumber: '17560455', format: 'Blu-ray', spec: 'Debut Tour Special盤・B5' },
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
      { productNumber: '17922696', format: 'DVD', edition: '完全生産限定盤', spec: 'B5' },
      { productNumber: '18630679', format: 'Blu-ray' },
      { productNumber: '18741314', format: 'DVD' },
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
      { productNumber: '18265047', format: 'DVD', edition: '完全生産限定盤', spec: '2 グッズ' },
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
      { productNumber: '17021146', format: 'DVD', edition: '通常盤', spec: '初回プレス仕様 セット' },
      { productNumber: '17021147', format: 'Blu-ray', edition: '通常盤', spec: '初回プレス仕様 セット' },
      { productNumber: '17918565', format: 'Blu-ray' },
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
      { productNumber: '17918566', format: 'Blu-ray' },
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
      { productNumber: '18179946', format: 'Blu-ray', spec: '初回限定【アジア】盤・アジア' },
      { productNumber: '18179947', format: 'DVD', spec: '初回限定【アジア】盤・アジア' },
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
      { productNumber: '15684256', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '15684258', format: 'DVD', edition: '初回限定盤' },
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
      { productNumber: '16146777', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '16146778', format: 'DVD', edition: '初回盤' },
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
      { productNumber: '16608355', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '16608357', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'kingandprince-2021-re-sense', groupName: 'King & Prince', title: 'King & Prince CONCERT TOUR 2021 〜Re:Sense〜', releaseDate: '2022-01-12',
    performedFrom: '2021',
    sourceUrl: 'https://www.universal-music.co.jp/king-and-prince/discography/cat/other/page/3/', checkedAt: CHECKED,
    variants: [
      { productNumber: '16964562', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '16964564', format: 'DVD', edition: '通常盤' },
      { productNumber: '16964563', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '16964569', format: 'Blu-ray', edition: '初回限定盤', spec: 'B6サイズ' },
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
      { productNumber: '18675065', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '18675067', format: 'DVD', edition: '初回限定盤' },
    ],
  },

  // ── Task 244 追加：timelesz（公演時期・欠席者は公式告知・発売元の商品説明で確認。sourceUrl が楽天ブックスのものは発売元の商品説明で確認） ──
  {
    id: 'sexyzone-2012-arena-concert', groupName: 'timelesz', title: 'Sexy Zone アリーナコンサート2012', releaseDate: '2012-08-15',
    performedFrom: '2012-03', recorded: '横浜アリーナ公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/11768028/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '11768028', format: 'Blu-ray' },
      { productNumber: '11768498', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '11768034', format: 'DVD' },
      { productNumber: '11768497', format: 'DVD', edition: '初回限定盤' },
    ],
  },
  {
    id: 'sexyzone-2013-japan-tour', groupName: 'timelesz', title: 'Sexy Zone Japan Tour 2013', releaseDate: '2013-08-28',
    performedFrom: '2013',
    sourceUrl: 'https://books.rakuten.co.jp/rb/12408857/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '12408857', format: 'Blu-ray', edition: '初回限定盤', spec: '2枚組' },
      { productNumber: '12408858', format: 'Blu-ray' },
      { productNumber: '12408859', format: 'DVD', edition: '初回限定盤', spec: '2枚組' },
      { productNumber: '12408860', format: 'DVD' },
    ],
  },
  {
    id: 'sexyzone-2014-spring-tour', groupName: 'timelesz', title: 'Sexy Zone Spring Tour Sexy Second', releaseDate: '2014-08-12',
    performedFrom: '2014',
    sourceUrl: 'https://books.rakuten.co.jp/rb/12842153/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '12842153', format: 'Blu-ray', edition: '初回限定盤', spec: '1枚組' },
      { productNumber: '12842154', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '12842155', format: 'DVD', edition: '初回限定盤', spec: '2枚組' },
      { productNumber: '12842156', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'sexyzone-2014-summer-concert', groupName: 'timelesz', title: 'Sexy Zone summer concert 2014', releaseDate: '2015-01-14',
    performedFrom: '2014',
    sourceUrl: 'https://books.rakuten.co.jp/rb/13037390/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '13037390', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '13037391', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '13037392', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '13037393', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'sexyzone-sexy-power-tour', groupName: 'timelesz', title: 'Sexy Zone Sexy Power Tour', releaseDate: '2015-09-09',
    // 収録公演日は確認済み：Over The Top 公式（https://ovtp.jp/12003）「横浜アリーナコンサート映像（2015年3月29日収録）」。
    // 出演メンバーを明記した公式・報道が見つからないため performedFrom は未設定（設定すると人物ページの表示対象が増えるため。Task 245）
    sourceUrl: 'https://books.rakuten.co.jp/rb/13309582/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '13309582', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '13309583', format: 'Blu-ray' },
      { productNumber: '13309584', format: 'DVD' },
      { productNumber: '13309585', format: 'DVD', edition: '初回限定盤', spec: '2枚組' },
    ],
  },
  {
    id: 'sexyzone-welcome-to-sexy-zone-tour', groupName: 'timelesz', title: 'Welcome to Sexy Zone Tour', releaseDate: '2016-09-07',
    // 公演日・出演の確認元：発売元の商品説明（楽天ブックス 14346979）「5人で作り、5人で魅せた」「4/24＠代々木第一体育館公演 収録」
    performedFrom: '2016-04-24', recorded: '2016年4月24日 国立代々木競技場 第一体育館公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/14346979/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '14346979', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '14346980', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '14346981', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '14346982', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'sexyzone-2017-stage', groupName: 'timelesz', title: 'Sexy Zone presents Sexy Tour 2017 〜 STAGE', releaseDate: '2017-09-06',
    performedFrom: '2017-05-06', recorded: '2017年5月6日 横浜アリーナ公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/15057338/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15057338', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '15057339', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '15057340', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '15057341', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'sexyzone-2018-repainting-tour', groupName: 'timelesz', title: 'SEXY ZONE repainting Tour 2018', releaseDate: '2019-01-09',
    performedFrom: '2018-05-04', recorded: '2018年5月4日 横浜アリーナ公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/15739032/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15739032', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '15739033', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '15739114', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '15739115', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'sexyzone-2019-pages', groupName: 'timelesz', title: 'Sexy Zone LIVE TOUR 2019 PAGES', releaseDate: '2019-08-28',
    performedFrom: '2019-05-05', recorded: '2019年5月5日 横浜アリーナ公演',
    absentMembers: ['松島聡'],
    sourceUrl: 'https://books.rakuten.co.jp/rb/15998810/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15998810', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '15998811', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '15998812', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '15998813', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'sexyzone-2020-popxstep', groupName: 'timelesz', title: 'Sexy Zone POPxSTEP!? TOUR 2020', releaseDate: '2021-02-10',
    performedFrom: '2020',
    absentMembers: ['松島聡'],
    sourceUrl: 'https://books.rakuten.co.jp/rb/16583897/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '16583899', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '16583900', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '17839657', format: 'Blu-ray' },
      { productNumber: '16583897', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '16583898', format: 'DVD', edition: '通常盤' },
      { productNumber: '17839656', format: 'DVD' },
    ],
  },
  {
    id: 'sexyzone-2021-sz10th', groupName: 'timelesz', title: 'Sexy Zone Anniversary Tour 2021 SZ10TH', releaseDate: '2022-01-26',
    performedFrom: '2021',
    absentMembers: ['マリウス葉'],
    sourceUrl: 'https://books.rakuten.co.jp/rb/16958712/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '16958712', format: 'Blu-ray', edition: '初回限定盤', spec: '2 BOOK' },
      { productNumber: '16958713', format: 'Blu-ray', edition: '通常盤', spec: '初回プレス限定' },
      { productNumber: '17839662', format: 'Blu-ray' },
      { productNumber: '16958814', format: 'DVD', edition: '初回限定盤', spec: '2 BOOK' },
      { productNumber: '16958815', format: 'DVD', edition: '通常盤', spec: '初回プレス限定' },
      { productNumber: '17839661', format: 'DVD' },
    ],
  },
  {
    id: 'sexyzone-2022-the-highlight', groupName: 'timelesz', title: 'セクシーゾーン ドームツアー2022 ザ・ハイライト', releaseDate: '2023-03-08',
    performedFrom: '2022-12-16', performedTo: '2022-12-25',
    absentMembers: ['マリウス葉'],
    sourceUrl: 'https://books.rakuten.co.jp/rb/17405368/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '17405368', format: 'Blu-ray', edition: '初回限定盤', spec: '3' },
      { productNumber: '17405369', format: 'Blu-ray', edition: '通常盤', spec: '2' },
      { productNumber: '17821235', format: 'Blu-ray' },
      { productNumber: '17405370', format: 'DVD', edition: '初回限定盤', spec: '3' },
      { productNumber: '17405371', format: 'DVD', edition: '通常盤', spec: '2' },
      { productNumber: '17821234', format: 'DVD' },
    ],
  },
  {
    id: 'sexyzone-2023-chapter2-in-dome', groupName: 'timelesz', title: 'SEXY ZONE LIVE TOUR 2023 ChapterII in DOME', releaseDate: '2024-04-24',
    performedFrom: '2023',
    sourceUrl: 'https://books.rakuten.co.jp/rb/17821457/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '17821459', format: 'Blu-ray', edition: '初回限定盤', spec: '3BLU-RAY' },
      { productNumber: '17821460', format: 'Blu-ray', edition: '通常盤', spec: '2BLU-RAY' },
      { productNumber: '17821457', format: 'DVD', edition: '初回限定盤', spec: '3' },
      { productNumber: '17821458', format: 'DVD', edition: '通常盤', spec: '2' },
    ],
  },

  // ── Task 244 追加：なにわ男子（公演時期・欠席者は公式告知・発売元の商品説明で確認。sourceUrl が楽天ブックスのものは発売元の商品説明で確認） ──
  {
    id: 'naniwadanshi-1st-dome-live-voyage', groupName: 'なにわ男子', title: 'なにわ男子 1st DOME LIVE \'VoyAGE\'', releaseDate: '2026-11-12',
    // 収録公演日は確認済み：発売元の商品説明（楽天ブックス 18842826）「1月13日(火)の東京ドーム公演を映像化」。
    // 当日の出演メンバーを明記した公式・報道が見つからないため performedFrom は未設定（設定すると人物ページの表示対象が増えるため。Task 245）
    sourceUrl: 'https://books.rakuten.co.jp/rb/18842826/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '18842826', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '18842828', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '18842827', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '18842829', format: 'DVD', edition: '通常盤' },
    ],
  },

  // ── Task 244 追加：Aぇ! group（公演時期・欠席者は公式告知・発売元の商品説明で確認。sourceUrl が楽天ブックスのものは発売元の商品説明で確認） ──
  {
    id: 'aegroup-2026-runway', groupName: 'Aぇ! group', title: 'Aぇ! group LIVE TOUR 2026 Runway', releaseDate: '2026-12-09',
    performedFrom: '2026',
    sourceUrl: 'https://books.rakuten.co.jp/rb/18891389/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '18891389', format: 'Blu-ray', edition: '初回盤', spec: '2' },
      { productNumber: '18891590', format: 'Blu-ray', edition: '通常盤', spec: '2' },
      { productNumber: '18891589', format: 'DVD', edition: '初回盤', spec: '2' },
      { productNumber: '18891591', format: 'DVD', edition: '通常盤', spec: '2' },
    ],
  },

  // ── Task 244 追加：King & Prince（公演時期・欠席者は公式告知・発売元の商品説明で確認。sourceUrl が楽天ブックスのものは発売元の商品説明で確認） ──
  {
    id: 'kingandprince-2022-made-in', groupName: 'King & Prince', title: 'King & Prince ARENA TOUR 2022 〜Made in〜', releaseDate: '2023-03-22',
    performedFrom: '2022-07-30', performedTo: '2022-10-20',
    sourceUrl: 'https://books.rakuten.co.jp/rb/17429677/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '17429677', format: 'Blu-ray', edition: '初回限定盤', spec: '2' },
      { productNumber: '17429678', format: 'Blu-ray', edition: '通常盤', spec: '2' },
      { productNumber: '17429679', format: 'DVD', edition: '初回限定盤', spec: '3' },
      { productNumber: '17429680', format: 'DVD', edition: '通常盤', spec: '2' },
    ],
  },

  // ── Task 244 追加：超特急（公演時期・欠席者は公式告知・発売元の商品説明で確認。sourceUrl が楽天ブックスのものは発売元の商品説明で確認） ──
  {
    id: 'bullettrain-2014-ikki', groupName: '超特急', title: 'BULLET TRAIN ONE MAN SHOW ikkiにホールで福おこしだ!!!!!i!! 2014 at 日本青年館', releaseDate: '2014-07-23',
    performedFrom: '2014-03-28', recorded: '2014年3月28日 日本青年館大ホール公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/12816868/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '12816868', format: 'Blu-ray' },
      { productNumber: '12816869', format: 'DVD' },
    ],
  },
  {
    id: 'bullettrain-2014-zepp-tour', groupName: '超特急', title: 'BULLET TRAIN ONEMAN SHOW 2014 全国Zepp TOUR 8.29 at Zepp Tokyo', releaseDate: '2015-02-04',
    performedFrom: '2014-08-29', recorded: '2014年8月29日 Zepp Tokyo公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/13073507/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '13073508', format: 'Blu-ray' },
      { productNumber: '13073507', format: 'DVD' },
    ],
  },
  {
    id: 'bullettrain-2014-christmas-3rd-anniversary', groupName: '超特急', title: 'BULLET TRAIN ONE MAN “CHRISTMAS” SHOW 3rd Anniversary Special!!!!!!! 〜聖なる一夜〜', releaseDate: '2015-12-02',
    performedFrom: '2014-12-25', recorded: '2014年12月25日 東京国際フォーラム ホールA公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/13454216/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '13454216', format: 'DVD' },
    ],
  },
  {
    id: 'bullettrain-2015-christmas-fantasy-love-train', groupName: '超特急', title: '超特急 CHRISTMAS ONEMAN LIVE 2015 Fantasy Love Train〜君の元までつながるRail〜 at 国立代々木競技場 第一体育館', releaseDate: '2016-05-18',
    performedFrom: '2015-12-24', recorded: '2015年12月24日 国立代々木競技場 第一体育館公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/13838294/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '13838294', format: 'DVD', spec: '仮' },
    ],
  },
  {
    id: 'bullettrain-2016-christmas-wonder-land', groupName: '超特急', title: 'BULLET TRAIN CHRISTMAS ONEMAN SHOW 2016 愛す。in Wonder Land', releaseDate: '2017-09-20',
    performedFrom: '2016-12-24', recorded: '2016年12月24日 国立代々木競技場 第一体育館公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/15086843/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15086843', format: 'Blu-ray', spec: '2016年12月24日' },
    ],
  },
  {
    id: 'bullettrain-2015-spring-hall-tour', groupName: '超特急', title: 'Youth Ticket Series Vol.1 BULLET TRAIN ONEMAN SHOW SPRING HALL TOUR 2015', releaseDate: '2017-09-20',
    performedFrom: '2015',
    sourceUrl: 'https://books.rakuten.co.jp/rb/15086844/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15086844', format: 'Blu-ray', spec: '2015年4月10日' },
    ],
  },
  {
    id: 'bullettrain-2015-summer-live-house-tour', groupName: '超特急', title: 'Youth Ticket Series Vol.2 BULLET TRAIN ONEMAN SHOW SUMMER LIVE HOUSE TOUR 2015', releaseDate: '2017-09-20',
    performedFrom: '2015',
    sourceUrl: 'https://books.rakuten.co.jp/rb/15086845/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15086845', format: 'Blu-ray', spec: '2015年8月28日' },
      { productNumber: '15086846', format: 'Blu-ray', spec: '2016年2月28日' },
    ],
  },
  {
    id: 'bullettrain-2017-5th-anniversary-tour', groupName: '超特急', title: 'Bullet Train 5th Anniversary Tour 2017 Super Trans NIPPON Express', releaseDate: '2017-11-15',
    performedFrom: '2017', recorded: '日本武道館（追加公演）',
    sourceUrl: 'https://bullettrain.jp/discography/detail/24/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15165470', format: 'Blu-ray', spec: '初回生産完全限定盤' },
      { productNumber: '15165471', format: 'Blu-ray' },
    ],
  },
  {
    id: 'bullettrain-2018-the-end-for-beginning-osaka', groupName: '超特急', title: 'BULLET TRAIN ARENA TOUR 2017-2018 THE END FOR BEGINNING AT OSAKA-JO HALL', releaseDate: '2018-05-23',
    performedFrom: '2018-01-06', recorded: '2018年1月6日 大阪城ホール公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/15432645/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15432645', format: 'Blu-ray' },
    ],
  },
  {
    id: 'bullettrain-2018-sweetest-battlefield', groupName: '超特急', title: 'BULLET TRAIN ARENA TOUR 2018 Sweetest Battlefield at Musashino Forest Sport Plaza Main Arena', releaseDate: '2019-01-23',
    performedFrom: '2018-05-27', recorded: '2018年5月27日 武蔵野の森総合スポーツプラザ公演',
    sourceUrl: 'https://bullettrain.jp/discography/detail/30/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15717970', format: 'Blu-ray' },
    ],
  },
  {
    id: 'bullettrain-2018-golden-epoch', groupName: '超特急', title: 'BULLET TRAIN ARENA TOUR 2018 GOLDEN EPOCH at SAITAMA SUPER ARENA', releaseDate: '2019-03-27',
    performedFrom: '2018', recorded: 'さいたまスーパーアリーナ公演',
    sourceUrl: 'https://bullettrain.jp/discography/detail/34/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15793345', format: 'Blu-ray' },
    ],
  },
  {
    id: 'bullettrain-2018-sweetest-battlefield-final', groupName: '超特急', title: 'Youth Ticket Series Vol.4 BULLET TRAIN Arena Tour 2018 Sweetest Battlefield', releaseDate: '2019-08-08',
    performedFrom: '2018-06-10', recorded: '2018年6月10日 神戸ワールド記念ホール公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/15929458/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15929458', format: 'Blu-ray' },
    ],
  },
  {
    id: 'bullettrain-2018-golden-epoch-final', groupName: '超特急', title: 'Youth Ticket Series Vol.5 BULLET TRAIN Arena Tour 2018 GOLDEN EPOCH at OSAKA-JO HALL', releaseDate: '2019-08-08',
    performedFrom: '2018-12-27', recorded: '2018年12月27日 大阪城ホール公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/15929459/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15929459', format: 'Blu-ray' },
    ],
  },
  {
    id: 'bullettrain-2019-euphoria', groupName: '超特急', title: 'BULLET TRAIN SPRING/SUMMER TOUR 2019 EUPHORIA 〜Breakthrough, The Six Brave Stars〜', releaseDate: '2019-12-25',
    performedFrom: '2019-04-20', performedTo: '2019-08-17',
    sourceUrl: 'https://books.rakuten.co.jp/rb/16107603/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '16107603', format: 'Blu-ray' },
    ],
  },

  // ── Task 244 追加：嵐（公演時期・欠席者は公式告知・発売元の商品説明で確認。sourceUrl が楽天ブックスのものは発売元の商品説明で確認） ──
  {
    id: 'arashi-2015-blast-in-miyagi', groupName: '嵐', title: 'ARASHI BLAST in Miyagi', releaseDate: '2016-01-01',
    performedFrom: '2015-09-19', performedTo: '2015-09-23', recorded: 'ひとめぼれスタジアム宮城公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/13484374/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '13484376', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '13484377', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '13484374', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '13484375', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'arashi-2003-hows-it-going', groupName: '嵐', title: 'How\'s it going? SUMMER CONCERT 2003', releaseDate: '2003-12-17',
    performedFrom: '2003',
    sourceUrl: 'https://books.rakuten.co.jp/rb/3774395/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '3774395', format: 'DVD' },
    ],
  },
  {
    id: 'arashi-2004-iza-now-tour', groupName: '嵐', title: '2004 嵐!いざッ、Now Tour!!', releaseDate: '2005-01-01',
    performedFrom: '2004',
    sourceUrl: 'https://books.rakuten.co.jp/rb/3774405/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '3774405', format: 'DVD' },
    ],
  },
  {
    id: 'arashi-2007-around-asia-in-dome', groupName: '嵐', title: 'ARASHI AROUND ASIA+ in DOME', releaseDate: '2007-10-17',
    performedFrom: '2007-04', recorded: '凱旋記念最終公演（東京ドーム）',
    sourceUrl: 'https://books.rakuten.co.jp/rb/4513245/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '4513245', format: 'DVD' },
      { productNumber: '4513246', format: 'DVD', spec: '2枚組・スタンダード パッケージ' },
    ],
  },
  {
    id: 'arashi-2007-time', groupName: '嵐', title: 'ARASHI SUMMER TOUR 2007 FINAL Time -コトバノチカラ-', releaseDate: '2008-04-16',
    performedFrom: '2007',
    sourceUrl: 'https://books.rakuten.co.jp/rb/5503951/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '5503951', format: 'DVD' },
    ],
  },
  {
    id: 'arashi-2010-scene-stadium', groupName: '嵐', title: 'ARASHI 10-11 TOUR “Scene”～君と僕の見ている風景～ STADIUM', releaseDate: '2011-01-26',
    performedFrom: '2010',
    sourceUrl: 'https://books.rakuten.co.jp/rb/6898213/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '6898213', format: 'DVD' },
    ],
  },
  {
    id: 'arashi-2011-scene-dome', groupName: '嵐', title: 'ARASHI 10-11 TOUR “Scene”～君と僕の見ている風景～ DOME+', releaseDate: '2011-06-15',
    performedFrom: '2011-01-19', recorded: '2011年1月19日 福岡公演（ツアーラストステージ）',
    sourceUrl: 'https://books.rakuten.co.jp/rb/11182996/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '11182996', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '11183017', format: 'DVD' },
    ],
  },
  {
    id: 'arashi-beautiful-world', groupName: '嵐', title: 'ARASHI LIVE TOUR Beautiful World', releaseDate: '2012-05-23',
    // 収録公演日は確認済み：商品説明（https://www.neowing.co.jp/product/JABA-5096）「…9月3日と4日に行われました（収録は9月3日）」。
    // 9月3日の出演メンバーを明記した公式・報道が見つからないため performedFrom は未設定（設定すると人物ページの表示対象が増えるため。Task 245）
    sourceUrl: 'https://books.rakuten.co.jp/rb/11637953/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '11637953', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '11637954', format: 'DVD' },
    ],
  },
  {
    id: 'arashi-2012-arafes', groupName: '嵐', title: 'ARASHI アラフェス NATIONAL STADIUM 2012', releaseDate: '2012-12-26',
    performedFrom: '2012-09-20', performedTo: '2012-09-21', recorded: '国立競技場公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/12103857/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '12103857', format: 'DVD', spec: '初回プレス盤' },
      { productNumber: '12103858', format: 'DVD', spec: '通常版' },
    ],
  },
  {
    id: 'arashi-2013-arafes', groupName: '嵐', title: 'ARASHI アラフェス\'13 NATIONAL STADIUM 2013', releaseDate: '2014-05-21',
    performedFrom: '2013-09-22', recorded: '2013年9月22日 国立霞ヶ丘競技場公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/12740565/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '12740566', format: 'Blu-ray' },
      { productNumber: '12740565', format: 'DVD', spec: '通常仕様' },
      { productNumber: '12740574', format: 'DVD', spec: '初回プレス仕様' },
    ],
  },
  {
    id: 'arashi-blast-in-hawaii', groupName: '嵐', title: 'ARASHI BLAST in Hawaii', releaseDate: '2015-04-15',
    // 公演日の確認元：発売元の商品説明（楽天ブックス 13165860）「9月19日・20日の2日間」（2015年4月発売＝2014年の公演）
    // 出演の確認元：デイリースポーツ 2014-09-21（https://www.daily.co.jp/gossip/2014/09/21/0007349978.shtml）「思い出の地で５人は瞳を潤ませながら…」
    performedFrom: '2014-09-19', performedTo: '2014-09-20', recorded: 'ハワイ・コオリナ公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/13165858/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '13165859', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '13165861', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '13165858', format: 'DVD', edition: '通常盤' },
      { productNumber: '13165860', format: 'DVD', edition: '初回限定盤' },
    ],
  },
  {
    id: 'arashi-2014-digitalian', groupName: '嵐', title: 'ARASHI LIVE TOUR 2014 THE DIGITALIAN', releaseDate: '2015-07-29',
    performedFrom: '2014', recorded: '2014年12月 東京ドーム公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/13262145/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '13262146', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '13262152', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '13262145', format: 'DVD', edition: '通常盤' },
      { productNumber: '13262151', format: 'DVD', edition: '初回限定盤' },
    ],
  },
  {
    id: 'arashi-2015-japonism', groupName: '嵐', title: 'ARASHI LIVE TOUR 2015 Japonism', releaseDate: '2016-08-24',
    performedFrom: '2015',
    sourceUrl: 'https://books.rakuten.co.jp/rb/14337307/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '14337309', format: 'Blu-ray', spec: '初回プレス仕様' },
      { productNumber: '14337310', format: 'Blu-ray', spec: '通常プレス仕様' },
      { productNumber: '14337307', format: 'DVD', spec: '初回プレス仕様' },
      { productNumber: '14337308', format: 'DVD', spec: '通常プレス仕様' },
    ],
  },
  {
    id: 'arashi-2016-are-you-happy', groupName: '嵐', title: 'ARASHI LIVE TOUR 2016-2017 Are You Happy?', releaseDate: '2017-05-31',
    performedFrom: '2016', performedTo: '2017',
    sourceUrl: 'https://books.rakuten.co.jp/rb/14901159/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '14901161', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '14901162', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '14901159', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '14901160', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'arashi-2017-untitled', groupName: '嵐', title: 'ARASHI LIVE TOUR 2017-2018「untitled」', releaseDate: '2018-06-13',
    performedFrom: '2017', performedTo: '2018',
    sourceUrl: 'https://books.rakuten.co.jp/rb/15469547/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15469549', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '15469550', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '15469547', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '15469548', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'arashi-2020-arafes', groupName: '嵐', title: 'アラフェス2020 at 国立競技場', releaseDate: '2021-07-28',
    performedFrom: '2020-11-03', recorded: '2020年11月3日 配信ライブ',
    sourceUrl: 'https://books.rakuten.co.jp/rb/16759585/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '16759587', format: 'Blu-ray', edition: '通常盤', spec: '初回プレス仕様' },
      { productNumber: '16759588', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '16759585', format: 'DVD', edition: '通常盤', spec: '初回プレス仕様' },
      { productNumber: '16759586', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'arashi-5x20-film', groupName: '嵐', title: 'ARASHI Anniversary Tour 5×20 FILM “Record of Memories”', releaseDate: '2022-09-15',
    performedFrom: '2019-12-23', recorded: '2019年12月23日 東京ドーム（映画撮影のためのシューティングライブ）',
    sourceUrl: 'https://books.rakuten.co.jp/rb/17185785/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '17185785', format: 'Blu-ray', spec: '4K ULTRA HD Blu-ray＋Blu-ray' },
      { productNumber: '17185786', format: 'Blu-ray' },
    ],
  },
  {
    id: 'arashi-2008-around-asia-in-tokyo', groupName: '嵐', title: 'ARASHI AROUND ASIA 2008 in TOKYO', releaseDate: '2024-11-03',
    performedFrom: '2008',
    sourceUrl: 'https://books.rakuten.co.jp/rb/18005775/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '18005775', format: 'Blu-ray' },
    ],
  },

  // ── Task 244 追加：乃木坂46（公演時期・欠席者は公式告知・発売元の商品説明で確認。sourceUrl が楽天ブックスのものは発売元の商品説明で確認） ──
  {
    id: 'nogizaka46-1st-birthday-live', groupName: '乃木坂46', title: '乃木坂46 1ST YEAR BIRTHDAY LIVE 2013.2.22 MAKUHARI MESSE', releaseDate: '2014-02-05',
    performedFrom: '2013-02-22', recorded: '2013年2月22日 幕張メッセ公演',
    sourceUrl: 'https://www.nogizaka46.com/s/n46/news/detail/15532', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '12598438', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '12598439', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '12598435', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '12598436', format: 'DVD', edition: '通常盤' },
      { productNumber: '12598437', format: 'DVD', spec: 'ダイジェスト盤' },
    ],
  },
  {
    id: 'nogizaka46-2nd-birthday-live', groupName: '乃木坂46', title: '乃木坂46 2ND YEAR BIRTHDAY LIVE 2014.2.22 YOKOHAMA ARENA', releaseDate: '2015-06-17',
    performedFrom: '2014-02-22', recorded: '2014年2月22日 横浜アリーナ公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/13221108/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '13221110', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '13221111', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '13221108', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '13221109', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'nogizaka46-3rd-birthday-live', groupName: '乃木坂46', title: '乃木坂46 3rd YEAR BIRTHDAY LIVE 2015.2.22 SEIBU DOME', releaseDate: '2016-07-06',
    performedFrom: '2015-02-22', recorded: '2015年2月22日 西武ドーム公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/14140240/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '14140242', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '14140243', format: 'Blu-ray' },
      { productNumber: '14140240', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '14140241', format: 'DVD' },
      { productNumber: '14264727', format: 'DVD', spec: 'SINGLE COLLECTION' },
    ],
  },
  {
    id: 'nogizaka46-4th-birthday-live', groupName: '乃木坂46', title: '乃木坂46 4th YEAR BIRTHDAY LIVE 2016.8.28-30 JINGU STADIUM', releaseDate: '2017-06-28',
    performedFrom: '2016-08-28', performedTo: '2016-08-30',
    sourceUrl: 'https://www.nogizaka46.com/s/n46/news/detail/38911', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '14979780', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '14979781', format: 'Blu-ray', spec: 'DAY1' },
      { productNumber: '14979782', format: 'Blu-ray', spec: 'DAY2' },
      { productNumber: '14979783', format: 'Blu-ray', spec: 'DAY3' },
      { productNumber: '14979776', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '14979777', format: 'DVD', spec: 'DAY1' },
      { productNumber: '14979778', format: 'DVD', spec: 'DAY2' },
      { productNumber: '14979779', format: 'DVD', spec: 'DAY3' },
    ],
  },
  {
    id: 'nogizaka46-5th-birthday-live', groupName: '乃木坂46', title: '乃木坂46 5th YEAR BIRTHDAY LIVE 2017.2.20-22 SAITAMA SUPER ARENA', releaseDate: '2018-03-28',
    performedFrom: '2017-02-20', performedTo: '2017-02-22',
    absentMembers: ['中元日芽香'],
    sourceUrl: 'https://www.nogizaka46.com/s/n46/news/detail/43493', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15382070', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '15382071', format: 'Blu-ray', spec: 'DAY1' },
      { productNumber: '15382072', format: 'Blu-ray', spec: 'DAY2' },
      { productNumber: '15382073', format: 'Blu-ray', spec: 'DAY3' },
      { productNumber: '15382066', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '15382067', format: 'DVD', spec: 'DAY1' },
      { productNumber: '15382068', format: 'DVD', spec: 'DAY2' },
      { productNumber: '15382069', format: 'DVD', spec: 'DAY3' },
    ],
  },
  {
    id: 'nogizaka46-2017-manatsu-final', groupName: '乃木坂46', title: '乃木坂46 真夏の全国ツアー2017 FINAL! IN TOKYO DOME', releaseDate: '2018-07-11',
    performedFrom: '2017-11-07', performedTo: '2017-11-08',
    absentMembers: ['北野日奈子'],
    sourceUrl: 'https://www.nogizaka46.com/s/n46/news/detail/45149', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15515119', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '15515120', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '15515117', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '15515118', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'nogizaka46-6th-birthday-live', groupName: '乃木坂46', title: '乃木坂46 6th YEAR BIRTHDAY LIVE', releaseDate: '2019-07-03',
    performedFrom: '2018-07-06', performedTo: '2018-07-08',
    absentMembers: ['北野日奈子'],
    sourceUrl: 'https://www.nogizaka46.com/s/n46/news/detail/51055', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15930531', format: 'Blu-ray', spec: 'DAY1' },
      { productNumber: '15930532', format: 'Blu-ray', spec: 'DAY2' },
      { productNumber: '15930533', format: 'Blu-ray', spec: 'DAY3' },
      { productNumber: '15930675', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '15930526', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '15930527', format: 'DVD', spec: 'DAY1' },
      { productNumber: '15930528', format: 'DVD', spec: 'DAY2' },
      { productNumber: '15930529', format: 'DVD', spec: 'DAY3' },
    ],
  },
  {
    id: 'nogizaka46-7th-birthday-live', groupName: '乃木坂46', title: '乃木坂46 7th YEAR BIRTHDAY LIVE', releaseDate: '2020-02-05',
    performedFrom: '2019-02-21', performedTo: '2019-02-24',
    sourceUrl: 'https://www.nogizaka46.com/s/n46/news/detail/54515', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '16161079', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '16161080', format: 'Blu-ray', spec: 'DAY1' },
      { productNumber: '16161081', format: 'Blu-ray', spec: 'DAY2' },
      { productNumber: '16161082', format: 'Blu-ray', spec: 'DAY3' },
      { productNumber: '16161083', format: 'Blu-ray', spec: 'DAY4' },
      { productNumber: '16161074', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '16161075', format: 'DVD', spec: 'DAY1' },
      { productNumber: '16161076', format: 'DVD', spec: 'DAY2' },
      { productNumber: '16161077', format: 'DVD', spec: 'DAY3' },
      { productNumber: '16161078', format: 'DVD', spec: 'DAY4' },
    ],
  },
  {
    id: 'nogizaka46-2020-shiraishi-graduation', groupName: '乃木坂46', title: 'NOGIZAKA46 Mai Shiraishi Graduation Concert ～Always beside you～', releaseDate: '2021-03-10',
    performedFrom: '2020-10-28', recorded: '2020年10月28日 配信ライブ',
    sourceUrl: 'https://www.nogizaka46.com/s/n46/news/detail/59994', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '16629249', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '16629250', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '16629247', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '16629248', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'nogizaka46-9th-birthday-live', groupName: '乃木坂46', title: '乃木坂46 9th YEAR BIRTHDAY LIVE', releaseDate: '2022-06-08',
    performedFrom: '2021-02-23', performedTo: '2021-05-09',
    sourceUrl: 'https://www.nogizaka46.com/s/n46/news/detail/65469', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '17134154', format: 'Blu-ray', edition: '完全生産限定盤', spec: '5DAYS' },
      { productNumber: '17134156', format: 'Blu-ray', edition: '通常盤', spec: 'DAY1 ALL MEMBERS' },
      { productNumber: '17134157', format: 'Blu-ray', edition: '通常盤', spec: 'DAY3 1st MEMBERS' },
      { productNumber: '17134158', format: 'Blu-ray', edition: '通常盤', spec: 'DAY2 2nd MEMBERS' },
      { productNumber: '17134159', format: 'Blu-ray', edition: '通常盤', spec: 'DAY5 3rd MEMBERS' },
      { productNumber: '17134160', format: 'Blu-ray', edition: '通常盤', spec: 'DAY4 4th MEMBERS' },
      { productNumber: '17134155', format: 'DVD', edition: '完全生産限定盤', spec: '5DAYS' },
      { productNumber: '17134161', format: 'DVD', edition: '通常盤', spec: 'DAY3 1st MEMBERS' },
      { productNumber: '17134162', format: 'DVD', edition: '通常盤', spec: 'DAY2 2nd MEMBERS' },
      { productNumber: '17134163', format: 'DVD', edition: '通常盤', spec: 'DAY5 3rd MEMBERS' },
      { productNumber: '17134164', format: 'DVD', edition: '通常盤', spec: 'DAY4 4th MEMBERS' },
      { productNumber: '17134167', format: 'DVD', edition: '通常盤', spec: 'DAY1 ALL MEMBERS' },
    ],
  },
  {
    id: 'nogizaka46-2023-saito-asuka-graduation', groupName: '乃木坂46', title: 'NOGIZAKA46 ASUKA SAITO GRADUATION CONCERT', releaseDate: '2023-10-25',
    performedFrom: '2023-05-17', performedTo: '2023-05-18',
    absentMembers: ['掛橋沙耶香', '岡本姫奈', '林瑠奈'],
    sourceUrl: 'https://www.nogizaka46.com/s/n46/news/detail/66722', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '17638073', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '17638495', format: 'Blu-ray', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '17638496', format: 'Blu-ray', edition: '通常盤', spec: 'DAY2' },
      { productNumber: '17638494', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '17638497', format: 'DVD', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '17638498', format: 'DVD', edition: '通常盤', spec: 'DAY2' },
    ],
  },
  {
    id: 'nogizaka46-2024-yamashita-mizuki-graduation', groupName: '乃木坂46', title: 'MIZUKI YAMASHITA GRADUATION CONCERT', releaseDate: '2024-10-02',
    performedFrom: '2024-05-11', performedTo: '2024-05-12',
    absentMembers: ['掛橋沙耶香'],
    sourceUrl: 'https://www.nogizaka46.com/s/n46/news/detail/100278', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '17981495', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '17981497', format: 'Blu-ray', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '17981498', format: 'Blu-ray', edition: '通常盤', spec: 'DAY2' },
      { productNumber: '17981496', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '17981499', format: 'DVD', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '17981500', format: 'DVD', edition: '通常盤', spec: 'DAY2' },
    ],
  },
  {
    id: 'nogizaka46-2025-yoda-yuuki-graduation', groupName: '乃木坂46', title: 'YUUKI YODA GRADUATION CONCERT', releaseDate: '2025-10-01',
    performedFrom: '2025-02-22', performedTo: '2025-02-23',
    absentMembers: ['冨里奈央', '中村麗乃'],
    sourceUrl: 'https://www.nogizaka46.com/s/n46/news/detail/100843', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '18335063', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '18335065', format: 'Blu-ray', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '18335066', format: 'Blu-ray', edition: '通常盤', spec: 'DAY2' },
      { productNumber: '18335064', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '18335067', format: 'DVD', edition: '通常盤', spec: 'DAY1' },
      { productNumber: '18335068', format: 'DVD', edition: '通常盤', spec: 'DAY2' },
    ],
  },

  // ── Task 244 追加：＝LOVE（公演時期・欠席者は公式告知・発売元の商品説明で確認。sourceUrl が楽天ブックスのものは発売元の商品説明で確認） ──
  {
    id: 'equal-love-2019-2nd-anniversary', groupName: '＝LOVE', title: '＝LOVE デビュー2周年記念コンサート', releaseDate: '2020-09-02',
    performedFrom: '2019-09-12', recorded: '2019年9月12日 中野サンプラザホール公演',
    sourceUrl: 'https://equal-love.jp/news/detail/2097', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '16378343', format: 'Blu-ray', edition: '初回仕様限定盤' },
      { productNumber: '16378342', format: 'DVD', edition: '初回仕様限定盤' },
    ],
  },
  {
    id: 'equal-love-2021-my-ideal', groupName: '＝LOVE', title: 'You all are “My ideal”～日本武道館～', releaseDate: '2021-06-30',
    performedFrom: '2021-01-17', recorded: '2021年1月17日 日本武道館公演',
    sourceUrl: 'https://equal-love.jp/news/detail/4075', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '16723273', format: 'Blu-ray', edition: '通常盤', spec: 'Type-A 初回仕様' },
      { productNumber: '16723274', format: 'Blu-ray', edition: '通常盤', spec: 'Type-B 初回仕様' },
      { productNumber: '16737913', format: 'DVD', edition: '通常盤', spec: 'Type-C 初回仕様' },
    ],
  },
  {
    id: 'equal-love-4th-anniversary', groupName: '＝LOVE', title: '＝LOVE 4th ANNIVERSARY PREMIUM CONCERT', releaseDate: '2022-08-10',
    performedFrom: '2021-09-20',
    sourceUrl: 'https://equal-love.jp/news/detail/4456', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '17171757', format: 'Blu-ray', edition: '初回仕様限定盤' },
      { productNumber: '17171756', format: 'DVD', edition: '初回仕様限定盤', spec: '2' },
    ],
  },
  {
    id: 'equal-love-2023-saito-nagisa-graduation', groupName: '＝LOVE', title: '＝LOVE ～齊藤なぎさ卒業コンサート～ 現役アイドルちゅ～ みんなのこと大好きだよ♡', releaseDate: '2023-03-22',
    performedFrom: '2023-01-13', recorded: '2023年1月13日 パシフィコ横浜 国立大ホール公演',
    sourceUrl: 'https://equal-love.jp/news/detail/6229', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '17400220', format: 'Blu-ray', edition: '完全生産限定盤', spec: 'CD' },
      { productNumber: '17400221', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'equal-love-2022-tour', groupName: '＝LOVE', title: '＝LOVE 全国ツアー2022「どう考えても、君ってイコラブのこと好きじゃん」', releaseDate: '2023-03-22',
    performedFrom: '2022-04', performedTo: '2022-05', recorded: 'LINE CUBE SHIBUYA公演',
    sourceUrl: 'https://equal-love.jp/news/detail/6248', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '17407234', format: 'Blu-ray' },
      { productNumber: '17407235', format: 'DVD' },
    ],
  },
  {
    id: 'equal-love-6th-anniversary', groupName: '＝LOVE', title: '＝LOVE 6th ANNIVERSARY PREMIUM CONCERT', releaseDate: '2024-06-26',
    performedFrom: '2023-10-18', performedTo: '2023-10-19', recorded: 'さいたまスーパーアリーナ公演',
    sourceUrl: 'https://equal-love.jp/news/detail/8382', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '17854402', format: 'Blu-ray', edition: '初回生産限定盤', spec: 'TYPE-A 2' },
      { productNumber: '17854403', format: 'Blu-ray', spec: 'TYPE-B' },
      { productNumber: '17854405', format: 'DVD', spec: 'TYPE-C' },
    ],
  },
  {
    id: 'equal-love-7th-anniversary', groupName: '＝LOVE', title: '＝LOVE 7th ANNIVERSARY PREMIUM CONCERT', releaseDate: '2025-05-21',
    performedFrom: '2024-09-07', performedTo: '2024-09-08', recorded: 'Kアリーナ横浜公演',
    sourceUrl: 'https://equal-love.jp/news/detail/9622', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '18159393', format: 'Blu-ray', edition: '初回生産限定盤', spec: '2' },
      { productNumber: '18159394', format: 'Blu-ray', edition: '初回仕様限定盤' },
      { productNumber: '18159395', format: 'DVD', edition: '初回仕様限定盤' },
    ],
  },
  {
    id: 'equal-love-2024-arena-tour', groupName: '＝LOVE', title: '＝LOVE アリーナツアー2024「Tell me what’s more than “LOVE”」', releaseDate: '2025-06-18',
    performedFrom: '2024-02', performedTo: '2024-04', recorded: '有明アリーナ公演',
    sourceUrl: 'https://equal-love.jp/news/detail/9731', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '18180095', format: 'Blu-ray', edition: '初回生産限定盤', spec: '2' },
      { productNumber: '18180096', format: 'Blu-ray', edition: '初回仕様限定盤' },
      { productNumber: '18180097', format: 'DVD', edition: '初回仕様限定盤' },
    ],
  },
  {
    id: 'equal-love-8th-anniversary-tour-final', groupName: '＝LOVE', title: '＝LOVE 8周年ツアー「＝LOVE 8th ANNIVERSARY PREMIUM TOUR」FINAL in 横浜スタジアム', releaseDate: '2026-10-14',
    performedFrom: '2026-04-19', recorded: '2026年4月19日 横浜スタジアム公演',
    sourceUrl: 'https://equal-love.jp/news/detail/11855', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '18741337', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '18741338', format: 'Blu-ray', edition: '初回仕様限定盤' },
      { productNumber: '18741336', format: 'DVD', edition: '初回仕様限定盤' },
    ],
  },
  {
    id: 'equal-love-2026-beyond-kyun', groupName: '＝LOVE', title: '＝LOVE STADIUM LIVE「Beyond “KYUN”♡」', releaseDate: '2026-12-23',
    performedFrom: '2026-06-20', performedTo: '2026-06-21', recorded: 'MUFGスタジアム（国立競技場）公演',
    sourceUrl: 'https://equal-love.jp/news/detail/12281', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '18865525', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '18865526', format: 'Blu-ray', edition: '初回仕様限定盤', spec: 'DAY1' },
      { productNumber: '18865527', format: 'Blu-ray', edition: '初回仕様限定盤', spec: 'DAY2' },
      { productNumber: '18865528', format: 'DVD', edition: '初回仕様限定盤', spec: 'DAY1' },
      { productNumber: '18865529', format: 'DVD', edition: '初回仕様限定盤', spec: 'DAY2' },
    ],
  },

  // ── Task 244 追加：櫻坂46（公演時期・欠席者は公式告知・発売元の商品説明で確認。sourceUrl が楽天ブックスのものは発売元の商品説明で確認） ──
  {
    id: 'sakurazaka46-2022-watanabe-risa-graduation', groupName: '櫻坂46', title: '櫻坂46 RISA WATANABE GRADUATION CONCERT', releaseDate: '2022-12-07',
    performedFrom: '2022-05-21', performedTo: '2022-05-22', recorded: '国立代々木競技場 第一体育館公演',
    sourceUrl: 'https://sakurazaka46.com/s/s46/news/detail/E00094', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '17336546', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '17336554', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '17336547', format: 'DVD', edition: '通常盤' },
      { productNumber: '17336555', format: 'DVD', edition: '完全生産限定盤' },
    ],
  },
  {
    id: 'sakurazaka46-2024-kobayashi-yui-graduation', groupName: '櫻坂46', title: 'YUI KOBAYASHI GRADUATION CONCERT', releaseDate: '2024-08-28',
    performedFrom: '2024-01-31', performedTo: '2024-02-01', recorded: '国立代々木競技場 第一体育館公演',
    absentMembers: ['小田倉麗奈', '的野美青'],
    sourceUrl: 'https://sakurazaka46.com/s/s46/news/detail/R00357', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '17938334', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '17938335', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '17938336', format: 'DVD', edition: '通常盤' },
      { productNumber: '17938338', format: 'DVD', edition: '完全生産限定盤' },
    ],
  },
  {
    id: 'sakurazaka46-2025-5th-tour-addiction-final', groupName: '櫻坂46', title: '5th TOUR 2025 “Addiction” TOUR FINAL at KYOCERA DOME OSAKA', releaseDate: '2026-04-08',
    performedFrom: '2025-08-24', recorded: '2025年8月24日 京セラドーム大阪公演',
    sourceUrl: 'https://sakurazaka46.com/s/s46/news/detail/R00528', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '18538423', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '18538424', format: 'DVD', edition: '完全生産限定盤', spec: '楽天ブックス絵柄' },
    ],
  },
  {
    id: 'sakurazaka46-5th-anniversary-live', groupName: '櫻坂46', title: '5th YEAR ANNIVERSARY LIVE at MUFG STADIUM', releaseDate: '2026-09-09',
    performedFrom: '2026-04-11', performedTo: '2026-04-12', recorded: 'MUFGスタジアム（国立競技場）公演',
    sourceUrl: 'https://sakurazaka46.com/s/s46/news/detail/E00559', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '18735584', format: 'Blu-ray', edition: '完全生産限定盤' },
      { productNumber: '18735586', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '18735585', format: 'DVD', edition: '完全生産限定盤' },
      { productNumber: '18735587', format: 'DVD', edition: '通常盤' },
    ],
  },

  // ── Task 244 追加：欅坂46（公演時期・欠席者は公式告知・発売元の商品説明で確認。sourceUrl が楽天ブックスのものは発売元の商品説明で確認） ──
  {
    id: 'keyakizaka46-2017-keyaki-kyowakoku', groupName: '欅坂46', title: '欅共和国2017', releaseDate: '2018-09-26',
    performedFrom: '2017-07-22', performedTo: '2017-07-23', recorded: '富士急ハイランド・コニファーフォレスト公演',
    absentMembers: ['今泉佑唯', '米谷奈々未'],
    sourceUrl: 'https://www.keyakizaka46.com/s/k46o/discography/SRXL-181', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15602518', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '15602519', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '15602517', format: 'DVD', edition: '通常盤' },
      { productNumber: '15602520', format: 'DVD', edition: '初回生産限定盤' },
    ],
  },
  {
    id: 'keyakizaka46-2018-keyaki-kyowakoku', groupName: '欅坂46', title: '欅共和国2018', releaseDate: '2019-08-14',
    performedFrom: '2018-07-20', performedTo: '2018-07-22', recorded: '富士急ハイランド・コニファーフォレスト公演',
    absentMembers: ['志田愛佳', '原田葵', '今泉佑唯'],
    sourceUrl: 'https://www.keyakizaka46.com/s/k46o/news/detail/E00266', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15968931', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '15968932', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '15968929', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '15968930', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'keyakizaka46-2019-keyaki-kyowakoku', groupName: '欅坂46', title: '欅共和国2019', releaseDate: '2020-08-12',
    performedFrom: '2019-07-05', performedTo: '2019-07-07', recorded: '富士急ハイランド・コニファーフォレスト公演',
    absentMembers: ['長濱ねる'],
    sourceUrl: 'https://www.keyakizaka46.com/s/k46o/news/detail/E00394', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '16385952', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '16385953', format: 'Blu-ray' },
      { productNumber: '16385950', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '16385951', format: 'DVD' },
    ],
  },

  // ── Task 244 追加：DISH//（公演時期・欠席者は公式告知・発売元の商品説明で確認。sourceUrl が楽天ブックスのものは発売元の商品説明で確認） ──
  {
    id: 'dish-2nd-anniversary-zepp-tokyo', groupName: 'DISH//', title: 'サンタも皿もBIGり!! 2周年記念パーリナイッ☆ @Zepp Tokyo', releaseDate: '2014-04-23',
    recorded: 'Zepp Tokyo公演',
    sourceUrl: 'https://dish-web.com/disco/detail/19/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '12701834', format: 'DVD' },
    ],
  },
  {
    id: 'dish-yaon', groupName: 'DISH//', title: '皿 vs オールスラ マジで俺たち野音やるの!?こうなったらスラッシャー全員強制集合!!', releaseDate: '2014-10-08',
    sourceUrl: 'https://dish-web.com/disco/detail/23/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '12888099', format: 'DVD' },
    ],
  },
  {
    id: 'dish-2016-budokan', groupName: 'DISH//', title: 'DISH// 日本武道館単独公演 \'16 2DAYS『4 MONKEY MAGIC』', releaseDate: '2016-04-06',
    performedFrom: '2016',
    sourceUrl: 'https://dish-web.com/disco/detail/54/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '13757135', format: 'Blu-ray', spec: '2DAYS' },
      { productNumber: '13761955', format: 'Blu-ray', edition: '初回仕様限定盤', spec: '2DAYS' },
      { productNumber: '13757134', format: 'DVD', spec: '2DAYS' },
      { productNumber: '13761954', format: 'DVD', edition: '初回仕様限定盤', spec: '2DAYS' },
    ],
  },
  {
    id: 'dish-5th-anniversary-dear', groupName: 'DISH//', title: '5th Anniversary Special Edition “D//ear…”', releaseDate: '2016-08-24',
    performedFrom: '2014-03-22', performedTo: '2016-04-03', recorded: 'ホールツアー3公演（D//PINK・D//KIN・D//RedBlue）',
    sourceUrl: 'https://dish-web.com/disco/detail/39/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '14322135', format: 'Blu-ray' },
      { productNumber: '14322134', format: 'DVD' },
    ],
  },
  {
    id: 'dish-2018-ongakudan-matsuri', groupName: 'DISH//', title: 'DISH//音楽団祭り2018 -日比谷公園大音楽堂-', releaseDate: '2018-12-12',
    performedFrom: '2018', recorded: '日比谷公園大音楽堂公演',
    sourceUrl: 'https://dish-web.com/disco/detail/63/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15646505', format: 'Blu-ray' },
      { productNumber: '15646504', format: 'DVD' },
    ],
  },
  {
    id: 'dish-2019-summer-amusement', groupName: 'DISH//', title: 'DISH// SUMMER AMUSEMENT \'19 [Junkfood Attraction]', releaseDate: '2019-12-18',
    performedFrom: '2019',
    sourceUrl: 'https://books.rakuten.co.jp/rb/16067182/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '16067184', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '16133217', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '16067182', format: 'DVD', edition: '通常盤' },
      { productNumber: '16133216', format: 'DVD', edition: '初回生産限定盤' },
    ],
  },
  {
    id: 'dish-2021-summer-amusement', groupName: 'DISH//', title: 'DISH// SUMMER AMUSEMENT \'21 -森羅万象-', releaseDate: '2022-03-02',
    performedFrom: '2021',
    sourceUrl: 'https://dish-web.com/disco/detail/102/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '16998935', format: 'Blu-ray', edition: '初回生産限定盤', spec: '1 ブックレット' },
      { productNumber: '16998936', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '16998933', format: 'DVD', edition: '初回生産限定盤', spec: '2 ブックレット' },
      { productNumber: '16998934', format: 'DVD', edition: '通常盤', spec: '1' },
    ],
  },

  // ── Task 244 追加：UVERworld（公演時期・欠席者は公式告知・発売元の商品説明で確認。sourceUrl が楽天ブックスのものは発売元の商品説明で確認） ──
  {
    id: 'uverworld-2006-shibuya-ax', groupName: 'UVERworld', title: 'UVERworld LIVE at SHIBUYA-AX from Timeless TOUR 2006', releaseDate: '2006-12-20',
    performedFrom: '2006-04-03', recorded: '2006年4月3日 SHIBUYA-AX公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/4172944/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '4172944', format: 'DVD' },
    ],
  },
  {
    id: 'uverworld-2008-proglution-tour', groupName: 'UVERworld', title: 'UVERworld PROGLUTION TOUR 2008 live at NHKホール', releaseDate: '2008-10-01',
    performedFrom: '2008-04-09', recorded: '2008年4月9日 NHKホール公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/5810995/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '5810995', format: 'DVD', spec: '初回生産限定' },
      { productNumber: '5810996', format: 'DVD' },
    ],
  },
  {
    id: 'uverworld-2008-premium-live-budokan', groupName: 'UVERworld', title: 'UVERworld 2008 Premium LIVE at 日本武道館', releaseDate: '2009-04-29',
    performedFrom: '2008-12-05', recorded: '2008年12月5日 日本武道館公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/5989163/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '5989163', format: 'DVD', spec: '初回生産限定' },
      { productNumber: '5989164', format: 'DVD' },
    ],
  },
  {
    id: 'uverworld-2009-awakeve-tour', groupName: 'UVERworld', title: 'UVERworld AwakEVE TOUR \'09', releaseDate: '2009-09-30',
    performedFrom: '2009',
    sourceUrl: 'https://books.rakuten.co.jp/rb/6134240/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '6134240', format: 'DVD', spec: '初回生産限定' },
      { productNumber: '6134241', format: 'DVD' },
    ],
  },
  {
    id: 'uverworld-2010-last-tour-final', groupName: 'UVERworld', title: 'UVERworld LAST TOUR FINAL at TOKYO DOME', releaseDate: '2011-07-06',
    performedFrom: '2010-11-27', recorded: '2010年11月27日 東京ドーム公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/11189481/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '11377607', format: 'Blu-ray' },
      { productNumber: '11189481', format: 'DVD', spec: '初回限定生産' },
      { productNumber: '11189499', format: 'DVD' },
    ],
  },
  {
    id: 'uverworld-2011-premium-live-xmas', groupName: 'UVERworld', title: 'UVERworld 2011 Premium LIVE on Xmas at Nippon Budokan', releaseDate: '2012-05-02',
    performedFrom: '2011-12', recorded: '日本武道館公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/11586420/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '11586420', format: 'Blu-ray' },
    ],
  },
  {
    id: 'uverworld-2012-yokohama-arena', groupName: 'UVERworld', title: 'UVERworld Yokohama Arena', releaseDate: '2013-01-30',
    performedFrom: '2012-07-08', recorded: '2012年7月8日 横浜アリーナ公演（ツアーファイナル）',
    sourceUrl: 'https://books.rakuten.co.jp/rb/12121147/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '12121149', format: 'Blu-ray' },
      { productNumber: '12121147', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '12121148', format: 'DVD' },
    ],
  },
  {
    id: 'uverworld-2013-kings-parade-zepp', groupName: 'UVERworld', title: 'UVERworld KING\'S PARADE Zepp DiverCity 2013.02.28', releaseDate: '2013-11-06',
    performedFrom: '2013-02-28', recorded: '2013年2月28日 Zepp DiverCity公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/12461684/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '12461686', format: 'Blu-ray' },
      { productNumber: '12461684', format: 'DVD' },
      { productNumber: '12461685', format: 'DVD', edition: '初回生産限定盤' },
    ],
  },
  {
    id: 'uverworld-2013-kings-parade-budokan', groupName: 'UVERworld', title: 'UVERworld KING\'S PARADE at Nippon Budokan 2013.12.26', releaseDate: '2014-09-24',
    performedFrom: '2013-12-26', recorded: '2013年12月26日 日本武道館公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/12832930/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '12832932', format: 'Blu-ray' },
      { productNumber: '12832930', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '12832931', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'uverworld-2014-kyocera-dome', groupName: 'UVERworld', title: 'UVERworld LIVE at KYOCERA DOME OSAKA', releaseDate: '2015-04-15',
    performedFrom: '2014-07-05', recorded: '2014年7月5日 京セラドーム大阪公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/13068510/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '13068512', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '13068513', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '13068510', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '13068511', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'uverworld-2015-kings-parade-yokohama', groupName: 'UVERworld', title: 'UVERworld KING\'S PARADE at Yokohama Arena', releaseDate: '2015-09-30',
    performedFrom: '2015-01', recorded: '横浜アリーナ公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/13294683/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '13294685', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '13294686', format: 'Blu-ray' },
      { productNumber: '13294683', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '13294684', format: 'DVD' },
    ],
  },
  {
    id: 'uverworld-2015-15and10-anniversary', groupName: 'UVERworld', title: 'UVERworld 15&10 Anniversary Live', releaseDate: '2016-06-08',
    performedFrom: '2015-09-03', performedTo: '2015-09-06', recorded: '国立代々木競技場 第一体育館公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/13871617/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '13871620', format: 'Blu-ray', edition: '完全生産限定盤', spec: 'LIMITED EDITION' },
      { productNumber: '13871621', format: 'Blu-ray', spec: '2015.09.03' },
      { productNumber: '13871622', format: 'Blu-ray', spec: '2015.09.06 Queen\'s Party' },
      { productNumber: '13871617', format: 'DVD', edition: '完全生産限定盤', spec: 'LIMITED EDITION' },
      { productNumber: '13871618', format: 'DVD', spec: '2015.09.03' },
      { productNumber: '13871619', format: 'DVD', spec: '2015.09.06 Queen\'s Party' },
    ],
  },
  {
    id: 'uverworld-2015-premium-live-xmas', groupName: 'UVERworld', title: 'UVERworld Premium Live on X\'mas Nippon Budokan 2015', releaseDate: '2016-11-02',
    performedFrom: '2015-12-25', recorded: '2015年12月25日 日本武道館公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/14410438/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '14410440', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '14410441', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '14410438', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '14410439', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'uverworld-2017-kings-parade-ssa', groupName: 'UVERworld', title: 'UVERworld KING\'S PARADE 2017 Saitama Super Arena', releaseDate: '2018-03-14',
    performedFrom: '2017-02-11', recorded: '2017年2月11日 さいたまスーパーアリーナ公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/15291773/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15291774', format: 'Blu-ray' },
      { productNumber: '15291773', format: 'DVD' },
    ],
  },
  {
    id: 'uverworld-2017-tycoon-tour-yokohama', groupName: 'UVERworld', title: 'UVERworld TYCOON TOUR at Yokohama Arena 2017.12.21', releaseDate: '2019-01-16',
    performedFrom: '2017-12-21', recorded: '2017年12月21日 横浜アリーナ公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/15688761/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15688761', format: 'Blu-ray' },
      { productNumber: '15688910', format: 'Blu-ray', edition: '初回生産限定盤' },
      { productNumber: '15688908', format: 'DVD', edition: '初回生産限定盤' },
      { productNumber: '15688909', format: 'DVD' },
    ],
  },
  {
    id: 'uverworld-2018-1221', groupName: 'UVERworld', title: 'UVERworld 2018.12.21 QUEEN\'S PARTY at Nippon Budokan & KING\'S PARADE at Yokohama Arena', releaseDate: '2019-07-10',
    performedFrom: '2018-12-21',
    sourceUrl: 'https://books.rakuten.co.jp/rb/15895534/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '15895537', format: 'Blu-ray', edition: '完全生産限定盤', spec: 'Complete Package' },
      { productNumber: '15895538', format: 'Blu-ray', spec: 'QUEEN\'S PARTY at Nippon Budokan' },
      { productNumber: '15895539', format: 'Blu-ray', spec: 'KING\'S PARADE at Yokohama Arena' },
      { productNumber: '15895534', format: 'DVD', edition: '完全生産限定盤', spec: 'Complete Package' },
      { productNumber: '15895535', format: 'DVD', spec: 'QUEEN\'S PARTY at Nippon Budokan' },
      { productNumber: '15895536', format: 'DVD', spec: 'KING\'S PARADE at Yokohama Arena' },
    ],
  },
  {
    id: 'uverworld-2022-the-live-yokohama', groupName: 'UVERworld', title: 'UVERworld THE LIVE 2022.12.21 at Yokohama Arena', releaseDate: '2023-03-29',
    performedFrom: '2022-12-21', recorded: '2022年12月21日 横浜アリーナ公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/17380854/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '17380854', format: 'Blu-ray', edition: '初回生産限定盤', spec: '2' },
      { productNumber: '17380860', format: 'Blu-ray', edition: '通常盤', spec: '初回仕様' },
      { productNumber: '17380855', format: 'DVD', edition: '初回生産限定盤', spec: '2' },
      { productNumber: '17380861', format: 'DVD', edition: '通常盤', spec: '初回仕様' },
    ],
  },
  {
    id: 'uverworld-2023-kings-parade-reborn', groupName: 'UVERworld', title: 'UVERworld KING\'S PARADE 男祭りREBORN at NISSAN STADIUM 2023.07.30', releaseDate: '2024-03-06',
    performedFrom: '2023-07-30', recorded: '2023年7月30日 日産スタジアム公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/17740947/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '17740949', format: 'Blu-ray', edition: '初回生産限定盤', spec: 'CD' },
      { productNumber: '17740950', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '17740947', format: 'DVD', edition: '初回生産限定盤', spec: 'CD' },
      { productNumber: '17740948', format: 'DVD', edition: '通常盤' },
    ],
  },

  // ── Task 244 追加：BE:FIRST（公演時期・欠席者は公式告知・発売元の商品説明で確認。sourceUrl が楽天ブックスのものは発売元の商品説明で確認） ──
  {
    id: 'befirst-2021-first-one-man-show', groupName: 'BE:FIRST', title: '“FIRST” One Man Show -We All Gifted.-', releaseDate: '2022-02-16',
    performedFrom: '2021-11-05', recorded: '2021年11月5日公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/16994894/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '16994895', format: 'Blu-ray' },
      { productNumber: '16994894', format: 'DVD' },
    ],
  },
  {
    id: 'befirst-2024-live-in-dome', groupName: 'BE:FIRST', title: 'BE:FIRST LIVE in DOME 2024 “Mainstream - Masterplan” in TOKYO DOME', releaseDate: '2024-10-30',
    performedFrom: '2024-03-03', recorded: '2024年3月3日 東京ドーム公演',
    sourceUrl: 'https://books.rakuten.co.jp/rb/17968586/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '17968587', format: 'Blu-ray' },
      { productNumber: '17968586', format: 'DVD' },
    ],
  },
  {
    id: 'befirst-2024-dome-tour-2be', groupName: 'BE:FIRST', title: 'BE:FIRST DOME TOUR 2024-2025 “2:BE”', releaseDate: '2025-08-20',
    performedFrom: '2024', performedTo: '2025',
    sourceUrl: 'https://books.rakuten.co.jp/rb/18280182/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '18280183', format: 'Blu-ray' },
      { productNumber: '18280182', format: 'DVD' },
    ],
  },
  {
    id: 'befirst-2026-stadium-live', groupName: 'BE:FIRST', title: 'BE:FIRST Stadium Live 2026 We are the “BE:ST”', releaseDate: '2026-09-30',
    performedFrom: '2026',
    sourceUrl: 'https://books.rakuten.co.jp/rb/18723960/', checkedAt: CHECKED_244,
    variants: [
      { productNumber: '18723961', format: 'Blu-ray' },
      { productNumber: '18723960', format: 'DVD' },
    ],
  },

  // ── Task 245 追加：動画の対象グループ（M!LK・Snow Man・SixTONES）のサイト専用の公演（siteOnly：動画の作品選定には使わない） ──
  {
    id: 'milk-2023-1st-arena', groupName: 'M!LK', title: 'M!LK 1st ARENA “HAPPY! HAPPY! HAPPY!”', releaseDate: '2024-02-07', siteOnly: true,
    // 公演日の確認元：発売元の商品説明（楽天ブックス 17703140）「2023年10月22日に開催」。公式の映像作品一覧（sd-milk.com/discography/dvd）に掲載
    // 出演の確認元：同じ商品説明（楽天ブックス 18933263）「佐野勇斗・塩崎太智・曽野舜太・山中柔太朗・吉田仁人の5人からなる…」
    performedFrom: '2023-10-22', recorded: '2023年10月22日公演',
    sourceUrl: 'https://www.sd-milk.com/discography/dvd', checkedAt: CHECKED_245,
    variants: [
      { productNumber: '17703140', format: 'Blu-ray', edition: '初回限定盤', spec: '2枚組' },
      { productNumber: '17703141', format: 'Blu-ray', edition: '通常盤' },
      // DVD 初回限定盤は、メンバーの商品データにある楽天ブックス限定特典付きの出品を使う（特典違いを重ねて登録しない）
      { productNumber: '17703157', format: 'DVD', edition: '初回限定盤', spec: '3枚組' },
      { productNumber: '17703143', format: 'DVD', edition: '通常盤', spec: '2枚組' },
    ],
  },
  {
    id: 'milk-2025-concert-tour-mix', groupName: 'M!LK', title: 'M!LK CONCERT TOUR 2025 “M!X”', releaseDate: '2025-12-03', siteOnly: true,
    // 確認元：M!LK 公式ニュース「横浜アリーナ公演を完全映像化」（公演日の明記は無いためツアー年だけ）
    // 出演の確認元：発売元の商品説明（楽天ブックス 18933269）「佐野勇斗・塩崎太智・曽野舜太・山中柔太朗・吉田仁人からなる5人組…横浜アリーナ公演を完全映像化」
    performedFrom: '2025', recorded: '横浜アリーナ公演',
    sourceUrl: 'https://sd-milk.com/contents/998608', checkedAt: CHECKED_245,
    variants: [
      { productNumber: '18354816', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '18354814', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '18394197', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '18354809', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'milk-2025-arena-tour-smile-pop', groupName: 'M!LK', title: 'M!LK ARENA TOUR 2025-2026 “SMILE POP!”', releaseDate: '2026-07-22', siteOnly: true,
    // 確認元：M!LK 公式ニュース「ファイナル公演を映像化」（ツアーは2025年12月〜2026年2月。収録日の明記は無い）
    // 出演の確認元：同ニュースの通常盤「推しカメラ映像」に5人全員（佐野勇斗・塩﨑太智・曽野舜太・山中柔太朗・吉田仁人）の収録曲を明記
    performedFrom: '2025-12', performedTo: '2026-02', recorded: 'ツアーファイナル公演',
    sourceUrl: 'https://sd-milk.com/contents/1068244', checkedAt: CHECKED_245,
    variants: [
      { productNumber: '18615691', format: 'Blu-ray', edition: '初回限定盤' },
      { productNumber: '18615692', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '18615693', format: 'DVD', edition: '初回限定盤' },
      { productNumber: '18615734', format: 'DVD', edition: '通常盤' },
    ],
  },
  {
    id: 'snowman-2020-asia-tour-2d2d', groupName: 'Snow Man', title: 'Snow Man ASIA TOUR 2D.2D.', releaseDate: '2021-03-03', siteOnly: true,
    // 確認元：MENT RECORDING 公式「＜LIVE本編＞ 10月25日の公演の模様を配信ライブと異なるカット割で収録」（2021年3月発売＝2020年の公演）
    // 収録公演日は確認済みだが、当日の出演メンバーを明記した公式・報道が見つからないため performedFrom は未設定（人物ページには出さず、グループの一覧にだけ出す。Task 245）
    sourceUrl: 'https://mentrecording.jp/snowman/discography/detail.php?id=1017991', checkedAt: CHECKED_245,
    variants: [
      { productNumber: '16608204', format: 'Blu-ray', edition: '初回盤', spec: '3枚組' },
      { productNumber: '16608207', format: 'Blu-ray', edition: '通常盤', spec: '2枚組' },
      { productNumber: '16608202', format: 'DVD', edition: '初回盤', spec: '4枚組' },
      { productNumber: '16608203', format: 'DVD', edition: '通常盤', spec: '3枚組' },
    ],
  },
  {
    id: 'sixtones-2026-milesixtones', groupName: 'SixTONES', title: 'MILESixTONES', releaseDate: '2026-11-04', siteOnly: true,
    // 確認元：SixTONES 公式「3月26日に行われた『MILESixTONES』横浜アリーナ公演2日目を映像化」（2026年1〜6月のアリーナツアー）
    // 収録公演日は確認済みだが、当日の出演メンバーを明記した記載が無い（公式の「メンバー6名」は特典映像の企画の説明）ため performedFrom は未設定
    // （人物ページには出さず、グループの一覧にだけ出す。Task 245）
    sourceUrl: 'https://www.sixtones.jp/discography/d031', checkedAt: CHECKED_245,
    variants: [
      { productNumber: '18814387', format: 'Blu-ray', edition: '初回盤' },
      { productNumber: '18814388', format: 'Blu-ray', edition: '通常盤' },
      { productNumber: '18814389', format: 'DVD', edition: '初回盤' },
      { productNumber: '18814390', format: 'DVD', edition: '通常盤' },
    ],
  },
];

/** サイトの掲載リスト全体（catalog.ts の Snow Man・SixTONES・M!LK と、このファイルのグループ） */
export const LIVE_ARCHIVE_PERFORMANCES: LiveArchivePerformance[] = [...LIVE_PERFORMANCES, ...GROUP_LIVE_PERFORMANCES];

/**
 * catalog.ts（動画の対象グループの掲載リスト）の公演に、サイトの掲載だけで追加する盤（公演ID → 盤）。
 * catalog.ts を変えると動画（video-maker）の作品選定・紹介文が変わるため、サイトだけで足す盤はここに書く（Task 245）。
 * 動画の作品選定（performancesOf(…, 'video')）では使わない。
 */
export const SITE_EXTRA_VARIANTS: Readonly<Record<string, readonly LiveArchiveVariant[]>> = {
  // M!LK LIVE 2022 NEXT WINNER（公式 sd-milk.com/musics/19790）：DVD 初回限定盤（2DVD＋PHOTOBOOK）
  'milk-2022-next-winner': [{ productNumber: '17114930', format: 'DVD', edition: '初回限定盤', spec: '2枚組・PHOTOBOOK付き' }],
  // M!LK CONCERT TOUR 2024「HERO」：DVD 初回限定盤（メンバーの商品データにある楽天ブックス限定特典付きの出品。特典なしの出品は楽天に無い）
  'milk-2024-hero': [{ productNumber: '17991062', format: 'DVD', edition: '初回限定盤' }],
  // Snow Man LIVE TOUR 2021 Mania：初回盤（メンバーの商品データにある先着特典付きの出品）
  'snowman-2021-mania': [
    { productNumber: '17091174', format: 'Blu-ray', edition: '初回盤' },
    { productNumber: '17091152', format: 'DVD', edition: '初回盤' },
  ],
};
