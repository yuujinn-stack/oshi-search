import type { LiveEdition } from './catalog';

// ─── ライブDVD・Blu-ray紹介（実画面型 v2）の公演紹介 ───
// 公演ごとに「公演の魅力・収録内容・特典・おすすめのファン層」を登録する（公式ページに書かれている事実だけ。推測・創作で補わない）。
// 登録が無い公演は、従来の一文（catalog.ts の highlights → 販売形態の説明）で動画を作る（未登録でも生成できる）。
//
// 追加・更新のしかた:
//   1. 公演が catalog.ts の LIVE_PERFORMANCES にあることを確かめる（performanceId は catalog の id）
//   2. 公式ページを読み、使う事実を evidence に短く書き写す（ページの記載どおり。数えた曲数などは「番号付きの曲名だけの一覧」のときだけ）
//   3. pitches を先頭から優先順に書く。特典（盤ごとの内容）を読む文は editions にその盤を入れる（紹介する盤に無ければ使われない）。
//      最後に editions の無い文（公演そのものの魅力）を置くと、どの盤の組み合わせでも使える
//   4. text は「1本目、」の後に続く文（3公演まで）。short は4公演のとき・上限に近いときの短い文（公演の魅力を残す。特典・おすすめは画面の札で見せる）
//   5. npx vitest run src/lib/__tests__/video-site-live-history.test.ts（読み・長さ・公式URL・盤の条件を確かめる）

export interface LiveVideoPitch {
  /** 3公演までの読み上げ（「N本目、」の後）。公演の魅力 → 特典 → おすすめ */
  text: string;
  kana: string;
  /** 4公演のとき・上限に近いときの短い文（公演の魅力。特典とおすすめは画面の札で見せる） */
  short: { text: string; kana: string };
  /** 画面の事実の札（2つまで・幅28文字ぶんまで＝半角は0.6。先頭の「初回盤」「通常盤」等は濃い札になる） */
  chips: string[];
  /** 「こんな人に」の札（事実と結びついたものだけ・16文字以内） */
  fan: string;
  /** この盤が紹介する販売形態に無いときは使わない（特典の盤と一致させる） */
  editions?: LiveEdition[];
}

export interface LiveVideoPitchEntry {
  /** catalog.ts の LIVE_PERFORMANCES の id */
  performanceId: string;
  /** 確認した公式ページ */
  sourceUrls: string[];
  /** 公式ページを確認した日 YYYY-MM-DD */
  checkedAt: string;
  /** 読み上げ・札の根拠（公式ページの記載の要点） */
  evidence: string[];
  pitches: LiveVideoPitch[];
}

export const LIVE_VIDEO_PITCHES: LiveVideoPitchEntry[] = [
  // ── M!LK ──
  {
    performanceId: 'milk-2022-next-winner',
    sourceUrls: ['https://www.sd-milk.com/musics/19790'],
    checkedAt: '2026-12-05',
    evidence: ['LIVE本編 2022.02.13・セットリスト（番号付きの曲名だけ）26曲・全盤同じ', '初回限定盤のみ: DISC2「Documentary of LIVE 2022 NEXT WINNER」・オーディオコメンタリー・特製フォトブックレット（全56ページ）'],
    pitches: [
      {
        text: '全26曲のライブ。初回限定盤はフォトブック付きで、写真も楽しみたい人に',
        kana: 'ぜんにじゅうろっきょくのらいぶ。しょかいげんていばんはふぉとぶっくつきで、しゃしんもたのしみたいひとに',
        short: { text: '全26曲を収録したライブ', kana: 'ぜんにじゅうろっきょくをしゅうろくしたらいぶ' },
        chips: ['ライブ本編 全26曲', '初回限定盤 ドキュメンタリー＋56ページのフォトブック'],
        fan: '写真も楽しみたい人に',
        editions: ['初回限定盤'],
      },
      {
        text: '全26曲を収録したライブ。たくさんの曲を楽しみたい人に',
        kana: 'ぜんにじゅうろっきょくをしゅうろくしたらいぶ。たくさんのきょくをたのしみたいひとに',
        short: { text: '全26曲を収録したライブ', kana: 'ぜんにじゅうろっきょくをしゅうろくしたらいぶ' },
        chips: ['ライブ本編 全26曲'],
        fan: 'たくさんの曲を楽しみたい人に',
      },
    ],
  },
  {
    performanceId: 'milk-2024-hero',
    sourceUrls: ['https://www.sd-milk.com/musics/19794'],
    checkedAt: '2026-12-05',
    evidence: ['LIVE本編 2024.6.9（約140分）・セットリスト22曲（アンコール3曲を含む）・全盤同じ', '通常盤のみ: メンバー5人それぞれのマルチアングル映像', '初回限定盤のみ: DISC2 ドキュメンタリー・特製フォトブックレット（全100ページ）'],
    pitches: [
      {
        text: '本編約140分。通常盤はメンバー別マルチアングルで、推しメンを追いたい人に',
        kana: 'ほんぺんやくひゃくよんじゅっぷん。つうじょうばんはめんばーべつまるちあんぐるで、おしめんをおいたいひとに',
        short: { text: '本編約140分のツアー公演', kana: 'ほんぺんやくひゃくよんじゅっぷんのつあーこうえん' },
        chips: ['ライブ本編 約140分・全22曲', '通常盤 メンバー5人のマルチアングル映像'],
        fan: '推しメンを追いたい人に',
        editions: ['通常盤'],
      },
      {
        text: '本編約140分。初回限定盤はドキュメンタリー付きで、舞台裏も見たい人に',
        kana: 'ほんぺんやくひゃくよんじゅっぷん。しょかいげんていばんはどきゅめんたりーつきで、ぶたいうらもみたいひとに',
        short: { text: '本編約140分のツアー公演', kana: 'ほんぺんやくひゃくよんじゅっぷんのつあーこうえん' },
        chips: ['ライブ本編 約140分・全22曲', '初回限定盤 ドキュメンタリー＋100ページのフォトブック'],
        fan: '舞台裏も見たい人に',
        editions: ['初回限定盤'],
      },
    ],
  },
  {
    performanceId: 'milk-2024-i-can-drink',
    sourceUrls: ['https://www.sd-milk.com/musics/19795'],
    checkedAt: '2026-12-05',
    evidence: ['作品名「10th Anniversary M!LK ARENA TOUR 2024」・セットリスト32曲（アンコール3曲を含む）・全盤同じ', '初回限定盤のみ: DISC2「ツアー全公演に密着したドキュメンタリー収録（約85分）」・特製フォトブックレット（全100ページ）', '通常盤のみ: メンバー5人それぞれのマルチアングル映像'],
    pitches: [
      {
        text: '10周年のアリーナツアー。初回限定盤はドキュメンタリー付きで、裏側も見たい人に',
        kana: 'じゅっしゅうねんのありーなつあー。しょかいげんていばんはどきゅめんたりーつきで、うらがわもみたいひとに',
        short: { text: '10周年のアリーナツアー、全32曲', kana: 'じゅっしゅうねんのありーなつあー、ぜんさんじゅうにきょく' },
        chips: ['10周年のアリーナツアー 全32曲', '初回限定盤 全公演密着ドキュメンタリー約85分'],
        fan: 'ツアーの裏側も見たい人に',
        editions: ['初回限定盤'],
      },
      {
        text: '10周年のアリーナツアー。通常盤はメンバー別マルチアングルで、推しメンを追いたい人に',
        kana: 'じゅっしゅうねんのありーなつあー。つうじょうばんはめんばーべつまるちあんぐるで、おしめんをおいたいひとに',
        short: { text: '10周年のアリーナツアー、全32曲', kana: 'じゅっしゅうねんのありーなつあー、ぜんさんじゅうにきょく' },
        chips: ['10周年のアリーナツアー 全32曲', '通常盤 メンバー5人のマルチアングル映像'],
        fan: '推しメンを追いたい人に',
        editions: ['通常盤'],
      },
    ],
  },

  // ── Snow Man ──
  {
    performanceId: 'snowman-2021-mania',
    sourceUrls: ['https://starto.jp/s/p/discography/JWBD-63803_6?ima=0548&artist=43'],
    checkedAt: '2026-12-05',
    evidence: ['通常盤 DISC2: マルチアングル映像（Super Sexy／P.M.G.／360m／ADDICTED TO LOVE／Infighter）・LIVEビジュアルコメンタリー（メンバーセレクト曲）', '初回盤: 都市限定曲6曲・The Documentary of Mania（推しサーチの掲載は通常盤だけのため、初回盤の文は登録しない）'],
    pitches: [
      {
        text: '通常盤はマルチアングル5曲とコメンタリー付き。推しメンを追いたい人に',
        kana: 'つうじょうばんはまるちあんぐるごきょくとこめんたりーつき。おしめんをおいたいひとに',
        short: { text: '通常盤はマルチアングル5曲を収録', kana: 'つうじょうばんはまるちあんぐるごきょくをしゅうろく' },
        chips: ['通常盤 マルチアングル映像5曲', '通常盤 LIVEビジュアルコメンタリー'],
        fan: '推しメンを追いたい人に',
        editions: ['通常盤'],
      },
    ],
  },
  {
    performanceId: 'snowman-2022-labo',
    sourceUrls: ['https://starto.jp/s/p/discography/JWBD-63879_82?ima=0548&artist=43'],
    checkedAt: '2026-12-05',
    evidence: ['初回盤: 都市限定曲7曲・MCダイジェスト集・Labo.いいとこセレクション・The Documentary of Labo.', '通常盤: 10月1日 ツアー初日ダイジェスト映像・12月22日 ツアー最終日ダイジェスト映像・LIVEビジュアルコメンタリー'],
    pitches: [
      {
        text: '初回盤は都市限定曲7曲とドキュメンタリー。各地の限定曲も見たい人に',
        kana: 'しょかいばんはとしげんていきょくななきょくとどきゅめんたりー。かくちのげんていきょくもみたいひとに',
        short: { text: '初回盤は都市限定曲7曲を収録', kana: 'しょかいばんはとしげんていきょくななきょくをしゅうろく' },
        chips: ['初回盤 都市限定曲7曲', '初回盤 The Documentary of Labo.'],
        fan: '各地の限定曲も見たい人に',
        editions: ['初回盤'],
      },
      {
        text: '通常盤はツアー初日と最終日のダイジェスト付き。ツアーの始まりと終わりを見たい人に',
        kana: 'つうじょうばんはつあーしょにちとさいしゅうびのだいじぇすとつき。つあーのはじまりとおわりをみたいひとに',
        short: { text: '通常盤はツアー初日と最終日のダイジェスト', kana: 'つうじょうばんはつあーしょにちとさいしゅうびのだいじぇすと' },
        chips: ['通常盤 ツアー初日・最終日のダイジェスト', '通常盤 LIVEビジュアルコメンタリー'],
        fan: 'ツアーの初日と最終日を見たい人に',
        editions: ['通常盤'],
      },
    ],
  },
  {
    performanceId: 'snowman-2023-idome',
    sourceUrls: ['https://starto.jp/s/p/discography/JWBD-98601_4?ima=0548&artist=43'],
    checkedAt: '2026-12-05',
    evidence: ['作品名「1st DOME tour」', '初回盤: The Documentary of i DO ME・MCダイジェスト集・i DO ME いいとこセレクション', '通常盤: ツアー初日ダイジェスト映像（2023.5.26 京セラドーム大阪）・マルチアングル映像6曲'],
    pitches: [
      {
        text: '初のドームツアー。初回盤はドキュメンタリー付きで、舞台裏も見たい人に',
        kana: 'はじめてのどーむつあー。しょかいばんはどきゅめんたりーつきで、ぶたいうらもみたいひとに',
        short: { text: '初のドームツアーを映像化', kana: 'はじめてのどーむつあーをえいぞうか' },
        chips: ['初のドームツアー（1st DOME tour）', '初回盤 The Documentary of i DO ME'],
        fan: '舞台裏も見たい人に',
        editions: ['初回盤'],
      },
      {
        text: '初のドームツアー。通常盤はマルチアングル6曲付きで、推しメンを追いたい人に',
        kana: 'はじめてのどーむつあー。つうじょうばんはまるちあんぐるろっきょくつきで、おしめんをおいたいひとに',
        short: { text: '初のドームツアーを映像化', kana: 'はじめてのどーむつあーをえいぞうか' },
        chips: ['初のドームツアー（1st DOME tour）', '通常盤 マルチアングル映像6曲'],
        fan: '推しメンを追いたい人に',
        editions: ['通常盤'],
      },
    ],
  },
  {
    performanceId: 'snowman-2024-rays',
    sourceUrls: ['https://mentrecording.jp/snowman/discography/detail.php?c=&id=1020949'],
    checkedAt: '2026-12-05',
    evidence: ['説明文「全国5都市13公演で61.5万人を動員した自身最大級のツアーより、東京ドーム公演・全35曲を収録」「自身初となった5大ドームツアー」', '初回盤: The Documentary of RAYS・ユニットマルチアングル映像'],
    pitches: [
      {
        text: '自身初の5大ドームツアーから全35曲。たっぷり楽しみたい人に',
        kana: 'じしんはつのごだいどーむつあーからぜんさんじゅうごきょく。たっぷりたのしみたいひとに',
        short: { text: '自身初の5大ドームツアー、全35曲', kana: 'じしんはつのごだいどーむつあー、ぜんさんじゅうごきょく' },
        chips: ['自身初の5大ドームツアー 全35曲', '全国5都市13公演・61.5万人を動員'],
        fan: 'たっぷり楽しみたい人に',
      },
    ],
  },
  {
    performanceId: 'snowman-2025-on',
    sourceUrls: ['https://mentrecording.jp/snowman/discography/detail.php?id=1021494'],
    checkedAt: '2026-12-05',
    evidence: ['説明文「全国5都市17公演で約78万人を動員した自身最大級のツアーより、2025年12月26日 東京ドーム公演・全33曲を収録」', '初回盤: The Documentary of ON・ON いいとこセレクション', '通常盤: マルチアングル映像・MCダイジェスト集・ツアー最終日ダイジェスト映像'],
    pitches: [
      {
        text: '約78万人動員のツアー。初回盤はドキュメンタリーで、舞台裏も見たい人に',
        kana: 'やくななじゅうはちまんにんどういんのつあー。しょかいばんはどきゅめんたりーで、ぶたいうらもみたいひとに',
        short: { text: '約78万人動員のドームツアー、全33曲', kana: 'やくななじゅうはちまんにんどういんのどーむつあー、ぜんさんじゅうさんきょく' },
        chips: ['約78万人動員のドームツアー 全33曲', '初回盤 The Documentary of ON'],
        fan: '舞台裏も見たい人に',
        editions: ['初回盤'],
      },
      {
        text: '約78万人動員のツアー。通常盤はMCダイジェスト付き',
        kana: 'やくななじゅうはちまんにんどういんのつあー。つうじょうばんはえむしーだいじぇすとつき',
        short: { text: '約78万人動員のドームツアー、全33曲', kana: 'やくななじゅうはちまんにんどういんのどーむつあー、ぜんさんじゅうさんきょく' },
        chips: ['約78万人動員のドームツアー 全33曲', '通常盤 マルチアングル・MCダイジェスト'],
        fan: 'MCも楽しみたい人に',
        editions: ['通常盤'],
      },
    ],
  },

  // ── SixTONES ──
  {
    performanceId: 'sixtones-2020-trackone-impact',
    sourceUrls: ['https://www.sixtones.jp/discography/d003'],
    checkedAt: '2026-12-05',
    evidence: ['「SixTONESのデビューツアー」「本編は、SixTONESのデビュー直前、2020年1月7日（火）に開催された横浜アリーナ公演を完全収録」', '初回盤: DOCUMENT・メンバーによるビジュアルコメンタリー・48Pフォトブック'],
    pitches: [
      {
        text: 'デビュー直前の横浜アリーナ公演を完全収録。デビュー当時の6人を見たい人に',
        kana: 'でびゅーちょくぜんのよこはまありーなこうえんをかんぜんしゅうろく。でびゅーとうじのろくにんをみたいひとに',
        short: { text: 'デビュー直前の横浜アリーナ公演', kana: 'でびゅーちょくぜんのよこはまありーなこうえん' },
        chips: ['デビューツアー「TrackONE -IMPACT-」', '2020年1月7日 横浜アリーナ公演を完全収録'],
        fan: 'デビュー当時の6人を見たい人に',
      },
    ],
  },
  {
    performanceId: 'sixtones-2021-on-est',
    sourceUrls: ['https://www.sixtones.jp/discography/d008'],
    checkedAt: '2026-12-05',
    evidence: ['「ファーストアルバム「1ST」のリリースと共に始まった全国アリーナツアー」・横浜アリーナ公演は「無観客配信ライブ」に切り替えて実施', '初回盤: ビジュアルコメンタリー・Music Video', '通常盤: DOCUMENT "on eST"'],
    pitches: [
      {
        text: '無観客配信の横浜アリーナ公演。初回盤はMV付き',
        kana: 'むかんきゃくはいしんのよこはまありーなこうえん。しょかいばんはえむぶいつき',
        short: { text: '無観客配信で行われた横浜アリーナ公演', kana: 'むかんきゃくはいしんでおこなわれたよこはまありーなこうえん' },
        chips: ['無観客配信ライブの横浜アリーナ公演', '初回盤 Music Video・ビジュアルコメンタリー'],
        fan: 'MVも楽しみたい人に',
        editions: ['初回盤'],
      },
      {
        text: '無観客配信の横浜アリーナ公演。通常盤はドキュメンタリー付き',
        kana: 'むかんきゃくはいしんのよこはまありーなこうえん。つうじょうばんはどきゅめんたりーつき',
        short: { text: '無観客配信で行われた横浜アリーナ公演', kana: 'むかんきゃくはいしんでおこなわれたよこはまありーなこうえん' },
        chips: ['無観客配信ライブの横浜アリーナ公演', '通常盤 DOCUMENT "on eST"'],
        fan: '舞台裏も見たい人に',
        editions: ['通常盤'],
      },
    ],
  },
  {
    performanceId: 'sixtones-2022-feel-da-city',
    sourceUrls: ['https://www.sixtones.jp/discography/d012'],
    checkedAt: '2026-12-05',
    evidence: ['「CDデビュー後初、ようやくできたツアー全公演完走。」・セカンドアルバム「CITY」のアリーナツアー', '初回盤: ビジュアルコメンタリー・ツアーファイナル（宮城セキスイハイムスーパーアリーナ公演）から3曲', '通常盤: DOCUMENT “Feel da CITY”'],
    pitches: [
      {
        text: 'CDデビュー後初の全公演完走。初回盤はツアーファイナルの3曲付き',
        kana: 'しーでぃーでびゅーごはつのぜんこうえんかんそう。しょかいばんはつあーふぁいなるのさんきょくつき',
        short: { text: 'CDデビュー後初、ツアー全公演を完走', kana: 'しーでぃーでびゅーごはつ、つあーぜんこうえんをかんそう' },
        chips: ['CDデビュー後初 ツアー全公演完走', '初回盤 ツアーファイナルから3曲'],
        fan: 'ファイナルも見たい人に',
        editions: ['初回盤'],
      },
      {
        text: 'CDデビュー後初の全公演完走。通常盤はツアーのドキュメンタリー付き',
        kana: 'しーでぃーでびゅーごはつのぜんこうえんかんそう。つうじょうばんはつあーのどきゅめんたりーつき',
        short: { text: 'CDデビュー後初、ツアー全公演を完走', kana: 'しーでぃーでびゅーごはつ、つあーぜんこうえんをかんそう' },
        chips: ['CDデビュー後初 ツアー全公演完走', '通常盤 DOCUMENT “Feel da CITY”'],
        fan: '舞台裏も見たい人に',
        editions: ['通常盤'],
      },
    ],
  },
  {
    performanceId: 'sixtones-2023-kansei-in-dome',
    sourceUrls: ['https://www.sixtones.jp/discography/d018'],
    checkedAt: '2026-12-05',
    evidence: ['「グループとして初の単独ドーム公演」「4月23日に東京ドームにて行われたツアーファイナル」', '「全国8か所・31公演、のべ52万人以上を動員」', '「スペシャルゲスト・YOSHIKI」の「Imitation Rain」（4月21日 東京ドーム）は全形態共通で収録'],
    pitches: [
      {
        text: 'グループ初の単独ドーム公演を完全映像化。初のドームを見届けたい人に',
        kana: 'ぐるーぷはつのたんどくどーむこうえんをかんぜんえいぞうか。はじめてのどーむをみとどけたいひとに',
        short: { text: 'グループ初の単独ドーム公演', kana: 'ぐるーぷはつのたんどくどーむこうえん' },
        chips: ['グループ初の単独ドーム公演', 'YOSHIKIとの「Imitation Rain」も収録'],
        fan: '初のドームを見届けたい人に',
      },
    ],
  },
  {
    performanceId: 'sixtones-2024-vvs',
    sourceUrls: ['https://www.sixtones.jp/discography/d022'],
    checkedAt: '2026-12-05',
    evidence: ['「のべ51.5万人を動員した、SixTONES初の4大ドームツアー」「360度センターステージで生バンドを携えるSixTONES」'],
    pitches: [
      {
        text: '初の4大ドームツアー。360度ステージと生バンドで、バンド好きな人に',
        kana: 'はじめてのよんだいどーむつあー。さんびゃくろくじゅうどすてーじとなまばんどで、ばんどずきなひとに',
        short: { text: '初の4大ドームツアー、360度ステージ', kana: 'はじめてのよんだいどーむつあー、さんびゃくろくじゅうどすてーじ' },
        chips: ['初の4大ドームツアー のべ51.5万人', '360度センターステージ×生バンド'],
        fan: '生バンドのライブが好きな人に',
      },
    ],
  },
  {
    performanceId: 'sixtones-2025-young-old',
    sourceUrls: ['https://www.sixtones.jp/discography/d027'],
    checkedAt: '2026-12-05',
    evidence: ['「61.5万人を動員した、SixTONES初の5大ドームツアー」「東京公演の最終日」・セット「GOLD殿」・生バンドによる演奏', '初回盤: 特典CDに東京公演の最終日で披露した全楽曲をライブ音源として収録'],
    pitches: [
      {
        text: '初の5大ドームツアー。初回盤はライブ音源CD付きで、音でも楽しみたい人に',
        kana: 'はじめてのごだいどーむつあー。しょかいばんはらいぶおんげんしーでぃーつきで、おとでもたのしみたいひとに',
        short: { text: '初の5大ドームツアー、東京公演最終日', kana: 'はじめてのごだいどーむつあー、とうきょうこうえんさいしゅうび' },
        chips: ['初の5大ドームツアー 61.5万人動員', '初回盤 全楽曲のライブ音源CD'],
        fan: 'ライブ音源も聴きたい人に',
        editions: ['初回盤'],
      },
      {
        text: '初の5大ドームツアー。豪華なセットと生バンドで、演出も楽しみたい人に',
        kana: 'はじめてのごだいどーむつあー。ごうかなせっととなまばんどで、えんしゅつもたのしみたいひとに',
        short: { text: '初の5大ドームツアー、東京公演最終日', kana: 'はじめてのごだいどーむつあー、とうきょうこうえんさいしゅうび' },
        chips: ['初の5大ドームツアー 61.5万人動員', 'セット「GOLD殿」・生バンドの演奏'],
        fan: '演出も楽しみたい人に',
      },
    ],
  },
];

/** 公演の紹介（登録の先頭から、紹介する盤の条件に合うもの）。登録が無ければ null */
export function liveVideoPitchFor(performanceId: string, editions: readonly string[]): LiveVideoPitch | null {
  const entry = LIVE_VIDEO_PITCHES.find((e) => e.performanceId === performanceId);
  for (const v of entry?.pitches ?? []) {
    if (v.editions && !editions.some((e) => (v.editions as readonly string[]).includes(e))) continue;
    return v;
  }
  return null;
}
