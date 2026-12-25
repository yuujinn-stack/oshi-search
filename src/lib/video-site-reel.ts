// 動画「サイト誘導リール」10種類（templateCategory=site_referral）の構成・台本（純粋関数・'use client' 可）。
//
// ・目的は、Instagram で動画を見た人が「自分の推しでも試したい」と思い、プロフィールのリンクから推しサーチへ来ること。
//   主役は推しサーチ本番を実際に操作した画面（oshi-video-maker の Worker が撮影。B5 は実画面の録画）。機能の説明だけの画面は作らない。
// ・対象（人物・グループ・作品・配信サービス等）と撮影するページの正式なパスは、ジョブ作成時にサーバーがDBで確かめて作る
//   （src/server/video-jobs/site-target.ts。画面から送られたパスは使わない）。存在しない機能・架空の結果は見せない。
// ・台本は 冒頭 → テンプレートの手順 → 締め（区間=ナレーション1文）。名前の読みは固定辞書 → 推しサーチDBの登録読み → かなだけの名前。
//   作品名・商品名は読み上げない（画面に出るだけ。読みを推測しない）。締めの言葉は1本の動画に1つだけ。
// ・リンク: 動画の中に押せるURLは出さない。管理画面に推奨リンク先（個別ページの正式なパス）・UTM付きリンク・プロフィール用のリンクを出す。

import { countFollowMora } from './video-follow-reel';
import { LIVE_PERFORMANCES, type LiveArchiveEdition } from './live-archive/catalog';
import { liveVideoPitchFor } from './live-archive/video-pitches';
import { ninKana } from './video-registered-groups';
import { saleVideoConfigOf, type SaleVideoState } from './sale-video/core';
import { GOODS_CATEGORY_KANA, GOODS_DISCOVERY_COUNT, GOODS_PICK_MAX, GOODS_PICK_MIN, type GoodsCategory } from './goods-pick/labels';
import { goodsNarrationOptions, goodsReadableName, type GoodsNarrationExtras, type GoodsNarrationOption } from './goods-pick/narration';
import { chooseDistinctNarrations, duplicateNarrationPairs, isSimilarNarration } from './goods-pick/narration-similarity';
import type { GoodsWorkFact } from './goods-pick/work-facts';
import { type RakutenCampaignState } from './sale-video/rakuten-campaign';

export const SITE_TEMPLATE_CATEGORY = 'site_referral' as const;
export const SITE_CATEGORY_LABEL = 'サイト誘導';
export const SITE_ORIGIN = 'https://oshi-search.jp';

export const SITE_TEMPLATE_IDS = [
  'site_person_search',
  'site_group_member_search',
  'site_work_cast_search',
  'site_three_person_search',
  'site_live_search_demo',
  'site_subscription_diagnosis',
  'site_shopping_diagnosis',
  'site_photobook_search',
  'site_fan_card_demo',
  'site_vod_service_search',
  // 期間限定セール（楽天ブラックフライデー）の3種類。管理画面では「楽天ブラックフライデー」として別に並べる
  'site_bf_goods',
  'site_bf_live',
  'site_bf_shopping',
  // 常設の「歴代ライブ映像紹介」（D案）。セール期間の制限なし（セールのリールには含めない）
  'site_live_history',
  // 常設の「推しグッズ5選」（A案）。セール期間の制限なし
  'site_goods_pick',
  // 常設の「推しグッズ発見3選」（B案）。セール期間の制限なし
  'site_goods_discovery',
  // 楽天スーパーSALE 推し活商品紹介 V1（楽天市場のキャンペーン期間だけ。イベントは src/lib/sale-video/rakuten-campaign.ts）
  'oshi-rakuten-supersale-v1',
] as const;
export type SiteTemplateId = (typeof SITE_TEMPLATE_IDS)[number];
export const isSiteTemplateId = (id: unknown): id is SiteTemplateId => typeof id === 'string' && (SITE_TEMPLATE_IDS as readonly string[]).includes(id);

/**
 * 常設の「歴代ライブ映像紹介」（D案）。対象は推しサーチに登録されているすべてのグループ（掲載リストに公演と商品があるもの）と、その現在のメンバーで（2026-12-22 全グループ対応。site_bf_live は従来の3グループのまま）、
 * 掲載中の公演を発売日の古い順に最大4公演紹介する。セール・割引の文言は使わない
 */
export const LIVE_HISTORY_TEMPLATE_ID = 'site_live_history' as const;
export const isLiveHistoryTemplateId = (id: unknown): id is typeof LIVE_HISTORY_TEMPLATE_ID => id === LIVE_HISTORY_TEMPLATE_ID;
/** 常設の「推しグッズ5選」（A案）。全画面レイアウト・画像の利用許諾・PR 表記は D案と共通 */
export const GOODS_PICK_TEMPLATE_ID = 'site_goods_pick' as const;
export const isGoodsPickTemplateId = (id: unknown): id is typeof GOODS_PICK_TEMPLATE_ID => id === GOODS_PICK_TEMPLATE_ID;
/** 常設の「推しグッズ発見3選」（B案）。商品の取得・まとめ・信頼性・公式性・管理画面の選択は A案と共通、選ぶ基準だけ別（goods-pick/discovery.ts） */
export const GOODS_DISCOVERY_TEMPLATE_ID = 'site_goods_discovery' as const;
export const isGoodsDiscoveryTemplateId = (id: unknown): id is typeof GOODS_DISCOVERY_TEMPLATE_ID => id === GOODS_DISCOVERY_TEMPLATE_ID;
/** 推しグッズの商品紹介（A案・B案）。対象の選び方・商品の候補・管理画面の選択が同じ */
/**
 * 楽天スーパーSALE 推し活商品紹介 V1: 冒頭（推し＋イベント名）→ ポイントの訴求 → 推しサーチの実画面（検索・グループページ・商品）→
 * 商品2〜3件（A案の自動選定・商品が主役の画面）→ 締め。商品は target.goodsPick（A案と同じ形）、イベントは target.superSale
 */
export const SUPERSALE_TEMPLATE_ID = 'oshi-rakuten-supersale-v1' as const;
export const isSuperSaleTemplateId = (id: unknown): id is typeof SUPERSALE_TEMPLATE_ID => id === SUPERSALE_TEMPLATE_ID;
export const SUPERSALE_PICK_MIN = 2;
export const SUPERSALE_PICK_MAX = 3;
/**
 * 楽天スーパーSALE の商品画像の扱い（このテンプレートだけ）。'display'＝推しサーチの商品掲載画面に表示された画像を撮影画面の中で表示（切り抜き・文字の重ね・加工なし）。
 * 2026-12-04 ユーザーの判断で表示（楽天・権利者の許諾は未確認）。表示をやめるときは null にする（撮影で画像を隠し、文字中心の表示に戻る）
 */
export const SUPERSALE_IMAGE_RIGHTS: 'display' = 'display';
export const SUPERSALE_SECTION_TITLE = '楽天市場キャンペーン（楽天スーパーSALE）';

export const isGoodsTemplateId = (id: unknown): id is typeof GOODS_PICK_TEMPLATE_ID | typeof GOODS_DISCOVERY_TEMPLATE_ID | typeof SUPERSALE_TEMPLATE_ID =>
  isGoodsPickTemplateId(id) || isGoodsDiscoveryTemplateId(id) || isSuperSaleTemplateId(id);
/** 過去のライブ映像のコーナー（#live-archive）がある人物・グループを対象にするテンプレート（対象の選び方・確認が同じ） */
export const usesLiveCornerTarget = (id: unknown): boolean => id === 'site_bf_goods' || id === 'site_bf_live' || id === LIVE_HISTORY_TEMPLATE_ID;
/** 紹介する公演の最大数（掲載が少ないグループは実際の数。「歴代ライブ映像N選」の N） */
export const LIVE_HISTORY_MAX_PICKS = 4;
/** 動画（全編）と投稿文の先頭に入れる PR 表記 */
export const LIVE_HISTORY_PR_LABEL = 'PR｜楽天アフィリエイト広告を含みます';
/**
 * 楽天の商品画像（ジャケット画像）を動画に使うか。動画への利用許諾を確認できるまでは false
 * （false の間、Worker は商品画像を出さず、作品名・発売日・オリジナル背景で描画する）
 */
export const LIVE_HISTORY_SHOW_PRODUCT_IMAGES = false;
/**
 * 画像の利用許諾の区分。unverified = 未確認（動画に使わない）／display = そのまま表示してよい（加工しない）／
 * edit = 表示と加工（拡大・ぼかしの背景）をしてよい。利用許諾のある画像と未確認の画像をこの値で区別する
 */
export type LiveImageRights = 'unverified' | 'display' | 'edit';
/**
 * 楽天の商品画像（ジャケット画像）の利用許諾。動画での利用・加工の許諾が未確認のため unverified（動画に使わない）。
 * 許諾を確認できたら display（表示のみ）または edit（表示と背景のぼかし）にする。LIVE_HISTORY_SHOW_PRODUCT_IMAGES も true が必要
 */
export const LIVE_HISTORY_RAKUTEN_IMAGE_RIGHTS: LiveImageRights = 'unverified';
/**
 * ライブDVD・Blu-ray紹介の実画面型（layout=screen）だけの商品画像の扱い。'display'＝推しサーチの過去のライブ映像の一覧ページで、
 * 紹介する公演のカードに表示されているジャケット画像を、撮影画面の中でそのまま表示する（切り抜き・引き伸ばし・文字の重ね・加工なし）。
 * 2026-12-05 ユーザーの判断（今回対象の商品ジャケット画像は SNS 動画への利用許諾があるものとして表示）。
 * 対象は紹介する公演のカードの画像だけ（冒頭の検索演出・締めの画面・ほかの公演・ほかのテンプレートの画像は従来どおり隠す）。
 * 画像のダウンロード・加工はしない（imageUrl は入れない）。表示をやめるときは null にする（撮影で画像を隠した従来の表示に戻る）
 */
/**
 * 実画面型のデザインの版（2026-12-05 改善案）。2 = 冒頭を短く（約4〜5秒で最初の公演）・ジャケット画像を切り出して大きく → 商品カード全体・
 * 公演の魅力/特典/おすすめ（公式で確認した videoPitches）。1 = 従来（問いかけ＋検索演出 6〜8.5秒・商品カード全体）
 */
export const LIVE_HISTORY_SCREEN_STYLE: 1 | 2 = 2;
export const LIVE_HISTORY_SCREEN_IMAGE_RIGHTS: Exclude<LiveImageRights, 'unverified'> | null = 'display';
/**
 * 動画のレイアウト（商品画像の有無とは別の設定）。
 * screen = 実画面型（標準・2026-12-05〜。推しサーチの実際の公開ページのスクリーンショットが主役: 冒頭の問いかけ → トップページの検索 →
 *          ライブ特集ページ → 公演ごとの商品カード。商品画像は利用許諾のあるものだけ・価格は撮影時に隠す）／
 * fullscreen = 全画面型（2026-12-03 版。作品名と特徴が主役・実画面は約0.9秒）／card = 旧中央カード型（互換のため残す）。
 * screen を戻すときは fullscreen にする（冒頭の文・区間の長さも従来に戻る）。oshi-video-maker の parseSiteInput も同じ値を受け付ける
 */
export type LiveHistoryLayout = 'screen' | 'fullscreen' | 'card';
export const LIVE_HISTORY_LAYOUT: LiveHistoryLayout = 'screen';
/**
 * 推しグッズ紹介（A案 推しグッズ5選・B案 推しグッズ発見3選・楽天スーパーSALE）のレイアウト。D案の LIVE_HISTORY_LAYOUT とは別に持つ
 * （2026-12-05: D案を実画面型 screen にしたとき共通の値を使っていたため、商品紹介にも screen が入り Worker が「レイアウトの指定が不正です」で止めた）。
 * 商品紹介に実画面型は無い（Worker の parseGoodsPick は fullscreen / card だけ受け付ける）ので、型でも screen を入れられないようにする
 */
export type GoodsPickLayout = 'fullscreen' | 'card';
export const GOODS_PICK_LAYOUT: GoodsPickLayout = 'fullscreen';
/**
 * 動画のカードに価格を出すか（初期値 false。将来 true にすると、取得日時が分かり古くない価格だけをカードに出す）。
 * false の間は入力に価格を入れず、Worker は撮影時に価格を隠す
 */
export const LIVE_HISTORY_SHOW_PRICE = false;
/** 撮影時に価格を隠す（Worker の撮影時だけ。推しサーチの通常の表示は変えない）。価格を出す設定のときは隠さない */
export const LIVE_HISTORY_HIDE_PRICE = !LIVE_HISTORY_SHOW_PRICE;

/** 期間限定セールのリール（A 推しグッズ紹介・B 過去ライブ映像・C 予算5,000円×お買い物診断）。セールの開催前・開催中だけ作れる */
export const SALE_SITE_TEMPLATE_IDS = ['site_bf_goods', 'site_bf_live', 'site_bf_shopping'] as const;
export type SaleSiteTemplateId = (typeof SALE_SITE_TEMPLATE_IDS)[number];
export const isSaleSiteTemplateId = (id: unknown): id is SaleSiteTemplateId => typeof id === 'string' && (SALE_SITE_TEMPLATE_IDS as readonly string[]).includes(id);
export const SALE_SITE_SECTION_TITLE = '楽天ブラックフライデー';

/** テンプレートごとの操作の手順（oshi-video-maker の SITE_TEMPLATE_STEPS と同じ。この順に撮影し、この順に見せる） */
export const SITE_TEMPLATE_STEPS = {
  site_person_search: ['search', 'works', 'vod', 'goods'],
  site_group_member_search: ['search', 'members', 'member'],
  site_work_cast_search: ['filter', 'work', 'cast', 'next'],
  site_three_person_search: ['first', 'second', 'last'],
  site_live_search_demo: ['typing', 'opening', 'scrolling'],
  site_subscription_diagnosis: ['pick', 'result', 'ranking'],
  site_shopping_diagnosis: ['pick', 'answers', 'result'],
  site_photobook_search: ['list', 'filter', 'item'],
  site_fan_card_demo: ['pick', 'works', 'card'],
  site_vod_service_search: ['services', 'provider', 'person'],
  // セールのリールは 冒頭（大きなセール名）→ intro（テンプレートごとの一言・実画面を小さく）→ 操作の手順 → 締め
  site_bf_goods: ['intro', 'search', 'goods', 'live'],
  site_bf_live: ['intro', 'corner', 'list', 'discs'],
  site_bf_shopping: ['intro', 'entry', 'pick', 'answers', 'result'],
  // 歴代ライブ映像紹介: 紹介する公演1つ=1区間（発売日の古い順。公演が4つ未満なら先頭からその数だけ）
  site_live_history: ['first', 'second', 'third', 'fourth'],
  // 推しグッズ5選: 商品1つ=1区間（3〜5件。選んだ順）
  site_goods_pick: ['first', 'second', 'third', 'fourth', 'fifth'],
  // 推しグッズ発見3選: 商品1つ=1区間（3件ちょうど）
  site_goods_discovery: ['first', 'second', 'third'],
  // 楽天スーパーSALE: ポイントの訴求 → 推しサーチの実画面 → 商品1つ=1区間（2〜3件）
  'oshi-rakuten-supersale-v1': ['points', 'search', 'first', 'second', 'third'],
} as const satisfies Record<SiteTemplateId, readonly string[]>;
export type SiteStep = (typeof SITE_TEMPLATE_STEPS)[SiteTemplateId][number];

/** count: B4 は人数、歴代ライブ映像紹介は紹介する公演の数（1〜4） */
export function siteStepsFor(templateId: SiteTemplateId, count = 3): readonly SiteStep[] {
  if (templateId === 'site_three_person_search' && count === 2) return ['first', 'last'];
  if (templateId === LIVE_HISTORY_TEMPLATE_ID) return SITE_TEMPLATE_STEPS.site_live_history.slice(0, Math.min(LIVE_HISTORY_MAX_PICKS, Math.max(1, Math.floor(count))));
  if (templateId === GOODS_PICK_TEMPLATE_ID) return SITE_TEMPLATE_STEPS.site_goods_pick.slice(0, Math.min(GOODS_PICK_MAX, Math.max(1, Math.floor(count))));
  if (templateId === GOODS_DISCOVERY_TEMPLATE_ID) return SITE_TEMPLATE_STEPS.site_goods_discovery.slice(0, Math.min(GOODS_DISCOVERY_COUNT, Math.max(1, Math.floor(count))));
  if (templateId === SUPERSALE_TEMPLATE_ID) return SITE_TEMPLATE_STEPS[SUPERSALE_TEMPLATE_ID].slice(0, 2 + Math.min(SUPERSALE_PICK_MAX, Math.max(1, Math.floor(count))));
  return SITE_TEMPLATE_STEPS[templateId];
}

/** 長さ: 目安15〜20秒。読みの見積もりに合わせて自然に伸ばし、24秒を超える台本は作らない（早送り・途中切れはしない） */
export const SITE_MAX_SECONDS = 24;
export const SITE_TARGET_SECONDS = 20;
/**
 * ライブDVD・Blu-ray紹介（D案）だけの長さ（2026-12-02 決定。oshi-video-maker の SITE_LIVE_HISTORY_MAX_SECONDS と同じ）。
 * 4作品の紹介と聞き取りやすい読み上げを優先し、32秒まで。通常の目安は17〜25秒。ほかのテンプレートは SITE_MAX_SECONDS・SITE_TARGET_SECONDS のまま
 */
export const LIVE_HISTORY_MAX_SECONDS = 32;
export const LIVE_HISTORY_TARGET_SECONDS = { min: 22, max: 31 } as const;
/**
 * 推しグッズ5選（A案）だけの長さ（2026-12-03 決定。oshi-video-maker の SITE_GOODS_PICK_MAX_SECONDS と同じ）。
 * 5商品それぞれの特徴を読み上げるため30秒まで。B案・既存テンプレートは SITE_MAX_SECONDS のまま
 */
export const GOODS_PICK_MAX_SECONDS = 30;
export const GOODS_PICK_TARGET_SECONDS = { min: 17, max: 28 } as const;
/**
 * 楽天スーパーSALE だけの長さの上限（2026-12-04 決定。oshi-video-maker の SITE_SUPERSALE_MAX_SECONDS と同じ）。
 * 目安は SUPERSALE_TARGET_SECONDS のまま。CapCut の読み上げが長いときだけ、読み上げに合わせて32秒まで延ばす（短ければ延ばさない）
 */
export const SUPERSALE_MAX_SECONDS = 32;
/** テンプレートごとの長さの上限（D案・楽天スーパーSALE は32秒・A案は30秒） */
export function siteMaxSecondsFor(templateId?: string): number {
  if (templateId === LIVE_HISTORY_TEMPLATE_ID) return LIVE_HISTORY_MAX_SECONDS;
  if (templateId === GOODS_PICK_TEMPLATE_ID) return GOODS_PICK_MAX_SECONDS;
  if (templateId === SUPERSALE_TEMPLATE_ID) return SUPERSALE_MAX_SECONDS;
  return SITE_MAX_SECONDS;
}
/** テンプレートごとの長さの目安（秒） */
export function siteTargetSecondsFor(templateId?: string): { min: number; max: number } {
  if (templateId === LIVE_HISTORY_TEMPLATE_ID) return LIVE_HISTORY_TARGET_SECONDS;
  if (templateId === GOODS_PICK_TEMPLATE_ID) return GOODS_PICK_TARGET_SECONDS;
  if (templateId === SUPERSALE_TEMPLATE_ID) return SUPERSALE_TARGET_SECONDS;
  return { min: 15, max: SITE_TARGET_SECONDS };
}
/** 楽天スーパーSALE の長さの目安（上限は SUPERSALE_MAX_SECONDS の32秒。oshi-video-maker の siteProduce の目安と同じ） */
export const SUPERSALE_TARGET_SECONDS = { min: 17, max: 22 } as const;
export const SITE_MORA_PER_SECOND = 8;

export type SiteTargetKind = 'person' | 'group' | 'personOrGroup';

export interface SiteTemplateSpec {
  name: string;
  /** 冒頭の文（ユーザー指定の文。{n} はメンバー数・人数） */
  hook: string;
  /** 対象の種類 */
  target: SiteTargetKind;
  guide: string;
  /** 締めで次に入力・開くもの（人物名・グループ名を入れるテンプレートは null＝名前を出す） */
  feature: string | null;
}

export const SITE_TEMPLATE_SPECS: Record<SiteTemplateId, SiteTemplateSpec> = {
  site_person_search: { name: 'B1 推しの名前を検索するだけ', hook: '推しの出演作品、まとめて探せるの知ってた？', target: 'person', feature: null, guide: 'トップページで名前を検索 → 人物ページ → 出演作品 → 配信中の作品と配信先 → 関連商品。人物はいつでも変更できます（出演作品・配信中の出演作品・関連商品の欄がある人物）。' },
  site_group_member_search: { name: 'B2 グループからメンバーをまとめて探す', hook: '{group}の{n}、ここから探せます', target: 'group', feature: null, guide: 'グループ名で検索 → グループページのメンバー一覧 → メンバー1人の人物ページ → 出演作品。人数はグループページに表示される人数（撮影時に照合）。' },
  site_work_cast_search: { name: 'B3 作品名から出演者を探す', hook: 'この作品に出ている人、ほかに何に出てる？', target: 'person', feature: null, guide: '推しサーチの検索欄は作品名では検索できないため、人物ページの「出演作品」にある「作品名で検索」で絞り込みます → 作品ページ → 出演者（当サイト登録）→ 別の出演者の人物ページ。出演者が2人以上登録された作品だけ選べます。作品名は読み上げません。' },
  site_three_person_search: { name: 'B4 気になる3人を続けて検索', hook: '気になる{n}、まとめて調べてみた', target: 'person', feature: null, guide: '2〜3人を順番に検索します（1人目=出演作品、2人目=配信中の出演作品、最後=関連商品）。比較・順位は作りません。' },
  site_live_search_demo: { name: 'B5 実際の検索画面をそのまま見せる', hook: '推しサーチで検索すると、こうなります', target: 'person', feature: null, guide: 'トップページで名前を入力 → 候補をタップ → 人物ページ → スクロール を実画面の録画で見せます（録画は等速。テロップは最小限）。' },
  site_subscription_diagnosis: { name: 'B6 推しに合うサブスク診断を体験', hook: '推しを選んで、診断してみた', target: 'personOrGroup', feature: '推しに合うサブスク診断', guide: '実際の「推しに合うサブスク診断」で推しを選んで診断し、表示された結果とランキングをそのまま見せます（サービスの優劣・作品数を台本で言いません）。' },
  site_shopping_diagnosis: { name: 'B7 推し活お買い物診断を体験', hook: '推し活グッズ、用途と予算から探せます', target: 'person', feature: '推し活お買い物診断', guide: '推し・用途・予算を選ぶ → 実際の診断結果 → 関連商品。価格は楽天から取得した時点の表示で、購入は楽天の商品ページ（外部ショップ）です。' },
  site_photobook_search: { name: 'B8 写真集・フォトブックを探す', hook: '推しの写真集、ここからチェックできます', target: 'person', feature: '写真集を探す', guide: '写真集の一覧 → 人物で絞り込み → 掲載中の写真集。写真集の一覧に掲載中の写真集がある人物だけ選べます。商品の購入ページ（楽天）へは移動しません。' },
  site_fan_card_demo: { name: 'B9 推し布教カードを作ってみる', hook: '推しを紹介するカード、作ってみた！', target: 'person', feature: '推し布教カード', guide: '既存の推し布教カードで、推しを選ぶ → おすすめ作品（1〜3件）を選ぶ → カードの完成。カードに載る作品は推し布教カードで選べる公開作品だけです。' },
  site_vod_service_search: { name: 'B10 配信サービスから出演作品を探す', hook: '使っているサブスクから作品を探してみた', target: 'person', feature: null, guide: 'トップページの「配信サービスから探す」→ サービスのページ →「配信作品から人物を探す」の人物 → 人物ページの配信中の出演作品。配信の種類（見放題・レンタル・追加チャンネル）は画面の表示どおりで、台本では区別を言いません。' },
  // 冒頭・締めの文はセールの設定（src/lib/sale-video/config.ts）から作る（ここの hook は管理画面の説明用）
  site_bf_goods: { name: 'A ブラックフライデー × 推しグッズ紹介', hook: '楽天ブラックフライデーセールが始まります！', target: 'personOrGroup', feature: null, guide: 'トップページで名前を検索 → 人物・グループのページ → 関連商品 → 過去のライブ映像（DVD・Blu-ray）。過去のライブ映像のコーナーがある人物・グループ（過去のライブ映像特集の対象グループと、その現在のメンバー）だけ選べます。セール価格・割引率・ポイント還元率は台本に入れません。' },
  site_bf_live: { name: 'B 過去ライブ映像 × ブラックフライデー', hook: '推しを好きになる前のライブ、見たことある？', target: 'personOrGroup', feature: null, guide: '人物・グループのページの過去のライブ映像のコーナー → ライブ映像の一覧（スクロール）→ 公演のDVD・Blu-ray。推しサーチに掲載中のライブ映像・商品だけを撮影します（過去のライブ映像特集の対象グループと、その現在のメンバー）。' },
  site_bf_shopping: { name: 'C 予算5,000円 × 推し活お買い物診断', hook: 'ブラックフライデー、予算5,000円なら何を探す？', target: 'person', feature: '推し活お買い物診断', guide: '実際の推し活お買い物診断で、推し（人物1人）→ 用途 → 予算「5,000円まで」→ 診断結果。診断は人物を1人選ぶ方式のため、グループは選べません（グループ名を入れるとメンバーを選ぶ画面になります）。価格は楽天から取得した時点の表示で、購入は楽天の商品ページ（外部サイト）です。' },
  site_live_history: { name: 'ライブDVD・Blu-ray紹介', hook: '{name}推し必見！ライブDVD・Blu-ray {n}選', target: 'personOrGroup', feature: null, guide: '推しサーチの過去のライブ映像特集に掲載中のライブDVD・Blu-rayを、公演ごとにまとめて発売日の古い順に最大4つ紹介します（同じ公演のDVD・Blu-ray・初回限定盤・通常盤は1つにまとめ、販売形態の違いをカードに並べます）。対象は推しサーチに登録されているすべてのグループと、その現在のメンバー（ライブDVD・Blu-rayが掲載リストに登録されていないグループは選べますが、動画は作りません）。「N選」の N は実際に紹介する公演（商品のまとまり）の数で、DVD・Blu-ray の表記は実際の商品構成に合わせます。カードと台本は確認済みの情報（形式・盤・枚数・同梱物・収録公演）だけで、特典映像の内容は書きません。価格は表示しません（撮影時だけ隠します）。楽天の商品画像は利用許諾を確認できるまで使いません。動画と投稿文に「PR｜楽天アフィリエイト広告を含みます」を入れます。' },
  site_goods_pick: { name: '推しグッズ5選', hook: '{name}推し必見！チェックしたい推しグッズ{n}選', target: 'personOrGroup', feature: null, guide: '推しサーチに掲載中の関連商品（楽天）から3〜5件を1つずつ紹介します。自動選定は人物ページ・お買い物診断と同じ公開条件（中古・まとめ買い・公式を名乗る商品名・手作り品・楽天以外を除く）で、関連の強い順に種類（写真集・CD・ライブDVD/Blu-ray・グッズ・映像作品・書籍/雑誌）が偏らないように選びます。同じ商品・同じ公演の別の盤は1つだけ。候補が足りなくても関係の無い商品で埋めません。手動で選び直し・並び替えもできます。発売日・販売形態はライブ映像特集で確認できた商品だけ表示し、推測しません。価格は表示しません。楽天の商品画像は利用許諾を確認できるまで使いません。動画と投稿文に「PR｜楽天アフィリエイト広告を含みます」を入れます。' },
  'oshi-rakuten-supersale-v1': { name: '楽天スーパーSALE 推し活商品紹介 V1', hook: '{name}推し、楽天スーパーSALEで何買う？', target: 'personOrGroup', feature: null, guide: '冒頭（推しの名前・イベント名・開催日時）→ ショップ買いまわりのポイント訴求（条件つき）→ 推しサーチの実画面（トップで検索 → グループ・人物のページ → 関連商品）→ 実際に登録・購入可能と確認できた商品2〜3件（自動選定は「推しグッズ5選」と同じ。同じ作品の盤違いは1つだけ・違う作品を優先。手動で選び直し・並び替え可）→ 締め（期限・プロフィールのリンク）。イベント名・日時・訴求・条件は楽天公式で確認した設定（src/lib/sale-video/rakuten-campaign.ts）だけ。開催前・開催中で文言が変わり、終了後は作れません。商品ごとの値引き・SALE バッジ・価格は出しません。楽天の商品画像は利用許諾を確認できるまで使いません。' },
  site_goods_discovery: { name: '推しグッズ発見3選', hook: '{name}推し、これ全部知ってる？推しグッズ発見3選', target: 'personOrGroup', feature: null, guide: '推しサーチに掲載中の関連商品（楽天ブックス）から、見落としやすい商品を3件紹介します。商品の候補・同じ作品のまとめ・信頼性・公式性の確認は「推しグッズ5選」と同じで、選ぶ基準だけ違います（写真集・書籍/雑誌・出演作品の映像・確認できた特徴のある商品を先に、「推しグッズ5選」で自動選定される商品はできるだけ避ける）。関連の弱い商品・公式性を確認できない人物写真集やグッズは自動では選びません。3件に満たなければ作れません（関係の無い商品で埋めません）。手動で選び直し・並び替えもできます。「激レア」「入手困難」など確認できないことは書きません。価格は表示しません。楽天の商品画像は利用許諾を確認できるまで使いません。動画と投稿文に「PR｜楽天アフィリエイト広告を含みます」を入れます。' },
};

export const SITE_CTA_OPTIONS = {
  profile: { text: 'あなたの推しも、プロフィールのリンクから検索してみてね！', kana: 'あなたのおしも、ぷろふぃーるのりんくからけんさくしてみてね！', title: 'あなたの推しも、\nプロフィールのリンクから\n検索してみてね！' },
  try: { text: '自分の推しでも試してみてね。推しサーチはプロフィールから！', kana: 'じぶんのおしでもためしてみてね。おしさーちはぷろふぃーるから！', title: '自分の推しでも\n試してみてね。\n推しサーチはプロフィールから！' },
} as const;
/**
 * ライブDVD・Blu-ray紹介の締め（固定の文。選べない。DVD・Blu-ray の表記だけ実際の商品構成に合わせる）。
 * Instagram 版の締めの画面: 大きな文字「気になった{形式}は／推しサーチで商品・購入先を／チェック！」の下に誘導「プロフィールのリンクから／チェック！」。
 * 読み上げ・字幕は短い「気になった{形式}は、推しサーチでチェック！」（画面と同じ意味の要約。24秒に収めるため）。
 * TikTok 版は既存の SNS 後処理で締めの区間ごと検索窓CTA「推しサーチで検索！」に差し替わる
 */
export const LIVE_HISTORY_CTA_SUB = 'プロフィールのリンクから\nチェック！';
/** 推しグッズ5選の締め（固定の文）。Instagram の画面は大きな文字＋誘導「プロフィールのリンクから／チェック！」。TikTok 版は既存の検索窓CTA */
export const GOODS_PICK_CTA: SiteCtaText = {
  text: '気になる推しグッズは、推しサーチでまとめてチェック！',
  kana: 'きになるおしぐっずは、おしさーちでまとめてちぇっく！',
  title: '気になる推しグッズは\n推しサーチで\nまとめてチェック！',
  sub: LIVE_HISTORY_CTA_SUB,
};
/**
 * 推しグッズ発見3選の締め（固定の文）。Instagram の画面は大きな文字「知らなかった推しグッズは／あった？／他のグッズもまとめてチェック！」＋
 * 誘導「プロフィールのリンクから／チェック！」。TikTok 版は既存の検索窓CTA「推しサーチで検索！」
 */
export const GOODS_DISCOVERY_CTA: SiteCtaText = {
  text: '知らなかった推しグッズはあった？他のグッズもまとめてチェック！',
  kana: 'しらなかったおしぐっずはあった？ほかのぐっずもまとめてちぇっく！',
  title: '知らなかった推しグッズは\nあった？\n他のグッズもまとめてチェック！',
  sub: LIVE_HISTORY_CTA_SUB,
};
/**
 * 楽天スーパーSALE の締め（固定の文。すべて開催中に投稿する動画向け）。
 * 期限（「12/11 午前1:59まで」）・推しサーチの名前・誘導は Worker がイベントの情報から描く
 */
export function superSaleCta(): SiteCtaText {
  return {
    // 読み上げ約3.6秒（9音/秒）。CapCut 1.2倍でも全体が約22秒に収まる長さ（基本ナレーションの「まだ持っていない〜」「プロフィールのリンクから推しサーチへ」を1文に）
    text: 'まだ持ってない推しグッズは、プロフィールのリンクから推しサーチへ！',
    kana: 'まだもってないおしぐっずは、ぷろふぃーるのりんくからおしさーちへ！',
    title: '推し活するなら、\n今がお得！',
    sub: 'プロフィールのリンクから\nチェック！',
  };
}
export function liveHistoryCta(formats: LiveFormatsLabel = LIVE_FORMATS_BOTH, opts: { screenStyle?: 2 } = {}): SiteCtaText {
  // 実画面型 v2: 読み上げは英字の語（DVD・Blu-ray）を読まない短い文（CapCut は英字の語の前後で間を空けて読むため約2倍の長さになる。2026-12-05 の音声で確認）。
  // 画面の文字（title）は従来どおり形式を出す
  const v2 = opts.screenStyle === 2;
  return {
    text: v2 ? '気になったライブ映像は、推しサーチでチェック！' : `気になった${formats.text}は、推しサーチでチェック！`,
    kana: v2 ? 'きになったらいぶえいぞうは、おしさーちでちぇっく！' : `きになった${formats.kana}は、おしさーちでちぇっく！`,
    title: `気になった${formats.text}は\n推しサーチで商品・購入先を\nチェック！`,
    sub: LIVE_HISTORY_CTA_SUB,
  };
}
/** DVD・Blu-ray の表記（実際の商品構成に合わせる） */
export type LiveFormatsLabel = { text: string; kana: string; formats: Array<'DVD' | 'Blu-ray'> };
export const LIVE_FORMATS_BOTH: LiveFormatsLabel = { text: 'DVD・Blu-ray', kana: 'でぃーぶいでぃー、ぶるーれい', formats: ['DVD', 'Blu-ray'] };
/** 紹介する商品にある形式から「DVD・Blu-ray」「DVD」「Blu-ray」を決める（商品が無いときは両方の表記） */
export function liveFormatsLabel(picks: ReadonlyArray<Pick<LiveHistoryPick, 'items'>>): LiveFormatsLabel {
  const has = (f: 'DVD' | 'Blu-ray') => picks.some((p) => (p.items ?? []).some((i) => i.format === f));
  if (has('DVD') && !has('Blu-ray')) return { text: 'DVD', kana: 'でぃーぶいでぃー', formats: ['DVD'] };
  if (has('Blu-ray') && !has('DVD')) return { text: 'Blu-ray', kana: 'ぶるーれい', formats: ['Blu-ray'] };
  return LIVE_FORMATS_BOTH;
}
/**
 * profile / try = サイト誘導リールの締め（選べる）。sale = 期間限定セールのリールの締め（セールの設定の文。選べない）。
 * live = 歴代ライブ映像紹介の締め（LIVE_HISTORY_CTA。選べない）
 */
export type SiteCtaKey = keyof typeof SITE_CTA_OPTIONS | 'sale' | 'live' | 'goods' | 'discovery' | 'supersale';
export const isSiteCtaKey = (v: unknown): v is SiteCtaKey => v === 'profile' || v === 'try' || v === 'sale' || v === 'live' || v === 'goods' || v === 'discovery' || v === 'supersale';
/** テンプレートの既定の締めの種類（セール・歴代ライブ映像紹介は固定。それ以外は基本の profile） */
export function defaultSiteCtaKey(templateId: string): SiteCtaKey {
  if (isSaleSiteTemplateId(templateId)) return 'sale';
  if (isLiveHistoryTemplateId(templateId)) return 'live';
  if (isGoodsPickTemplateId(templateId)) return 'goods';
  if (isGoodsDiscoveryTemplateId(templateId)) return 'discovery';
  if (isSuperSaleTemplateId(templateId)) return 'supersale';
  return 'profile';
}

export interface SiteCtaText {
  text: string;
  kana: string;
  title: string;
  /** 締めの画面の、大きな文字の下の案内（セールのリールだけ。ほかのテンプレートは検索ワード等を出す） */
  sub?: string;
}

const SALE_CTA_KIND: Record<SaleSiteTemplateId, 'goods' | 'live' | 'shopping'> = { site_bf_goods: 'goods', site_bf_live: 'live', site_bf_shopping: 'shopping' };

/** テンプレートの締めの言葉。セールのリールはセールの設定の文だけ（profile/try は使わない）。合わないときは null */
export function siteCtaOf(
  templateId: SiteTemplateId,
  key: SiteCtaKey,
  sale?: Pick<SaleVideoState, 'id'> | null,
  liveHistory?: Pick<SiteLiveHistory, 'picks' | 'screenStyle'> | null,
  superSale?: Pick<RakutenCampaignState, 'phase'> | null,
): SiteCtaText | null {
  if (isSuperSaleTemplateId(templateId)) return key === 'supersale' && superSale ? superSaleCta() : null;
  if (isSaleSiteTemplateId(templateId)) {
    if (key !== 'sale' || !sale) return null;
    const c = saleVideoConfigOf(sale.id);
    return c ? c.cta[SALE_CTA_KIND[templateId]] : null;
  }
  if (isLiveHistoryTemplateId(templateId)) return key === 'live' ? liveHistoryCta(liveFormatsLabel(liveHistory?.picks ?? []), { screenStyle: liveHistory?.screenStyle }) : null;
  if (isGoodsPickTemplateId(templateId)) return key === 'goods' ? GOODS_PICK_CTA : null;
  if (isGoodsDiscoveryTemplateId(templateId)) return key === 'discovery' ? GOODS_DISCOVERY_CTA : null;
  return key === 'sale' || key === 'live' || key === 'goods' || key === 'discovery' || key === 'supersale' ? null : SITE_CTA_OPTIONS[key];
}

/** 推し活お買い物診断の選択肢（サイトの表示文言。src/lib/oshi-shopping/params.ts と同じ値。読みはここで決める） */
export const SITE_SHOPPING_USE_KANA: Record<string, string> = {
  自分用に集める: 'じぶんようにあつめる',
  'ライブ・遠征に持っていく': 'らいぶ、えんせいにもっていく',
  部屋に飾る: 'へやにかざる',
  プレゼントにする: 'ぷれぜんとにする',
};
export const SITE_SHOPPING_BUDGET_KANA: Record<string, string> = {
  '1,000円まで': 'せんえんまで',
  '3,000円まで': 'さんぜんえんまで',
  '5,000円まで': 'ごせんえんまで',
  '10,000円まで': 'いちまんえんまで',
  上限なし: 'じょうげんなし',
};

// ─── 対象 ───────────────────────────────

export type SitePageRef = { name: string; pagePath: string };

/** 撮影する対象（サーバーがDBで確かめた値。oshi-video-maker の SiteTarget と同じ形） */
export interface SiteTarget {
  kind: 'person' | 'group';
  name: string;
  pagePath: string;
  member?: SitePageRef | null;
  memberCount?: number | null;
  work?: { id: string; title: string; pagePath: string; from: SitePageRef; to: SitePageRef } | null;
  persons?: SitePageRef[] | null;
  shopping?: { use: string; useLabel: string; budget: string; budgetLabel: string } | null;
  card?: { workIds: string[]; variant: 'cool' | 'cute' } | null;
  provider?: { slug: string; name: string; pagePath: string } | null;
  /** 期間限定セールのリール: セール名・開催状態・日時（サーバーがジョブ作成時の日時で決める） */
  sale?: SaleVideoState | null;
  /** 期間限定セールのリール A・B: 過去のライブ映像のコーナー（対象のページの #live-archive）と一覧ページ */
  live?: { groupName: string; listPath: string; performances: number } | null;
  /** 歴代ライブ映像紹介: 紹介する公演（発売日の古い順・重複なし・最大4）と見せ方の設定（サーバーがジョブ作成時に決める） */
  liveHistory?: SiteLiveHistory | null;
  /** 推しグッズ5選: 紹介する商品（3〜5件・選んだ順）と見せ方の設定（サーバーがジョブ作成時に決める） */
  goodsPick?: SiteGoodsPick | null;
  /** 推しグッズ発見3選: 紹介する商品（3件・選んだ順）と見せ方の設定（形は goodsPick と同じ。theme='pink'） */
  goodsDiscovery?: SiteGoodsPick | null;
  /** 楽天スーパーSALE 推し活商品紹介: 楽天市場のキャンペーン（公式で確認した設定から。サーバーがジョブ作成時の日時で開催状態を決める）。商品は goodsPick（2〜3件） */
  superSale?: RakutenCampaignState | null;
}

/**
 * 推しグッズ5選で紹介する商品1つ。推しサーチに保存済みの関連商品（楽天）から選んだもの。取得できない情報は持たない（推測で補わない）
 */
export interface GoodsPickItem {
  /** 推しサーチの商品ID */
  id: string;
  title: string;
  category: GoodsCategory;
  /** 商品ページ（楽天。アフィリエイトURLがあればそれ） */
  url: string;
  /** 発売日 YYYY-MM-DD（ライブ映像特集の掲載リストで確認できた場合だけ） */
  releaseDate?: string;
  /** 販売形態（ライブ映像特集の掲載リストの盤。確認できた場合だけ） */
  edition?: string;
  /** 関連の種類（人物ページと同じ並び順の判定で分かる場合だけ） */
  relation?: '本人名入り' | '期別の作品' | 'グループの作品';
  /** 「グループの作品」の根拠のグループ名（商品データのアーティスト名など）。対象のグループと違えば以前の所属グループなどの作品（台本の読み上げで使う。Worker は使わない） */
  creditGroup?: string;
  /** 商品名に明示された特徴（初回盤A・DVD4枚組・フォトブック付き 等。確認できた場合だけ。推測しない） */
  feature?: string;
  /** グループが対象のときのメンバー個人の商品の、そのメンバー（推しグッズ発見3選の読み上げで使う。Worker は使わない） */
  member?: string;
  /** 映画・ドラマの映像作品が推しサーチの作品データと結びついたときの出演・公開年（台本の読み上げで使う。Worker は使わない） */
  work?: GoodsWorkFact;
  /** 商品画像（利用許諾を確認できた画像だけ。区分と一緒に入れる） */
  imageUrl?: string;
  imageRights?: Exclude<LiveImageRights, 'unverified'>;
  /** 価格（価格を出す設定のときだけ） */
  price?: number;
  /** 楽天の公式APIで購入できると確認した日時（ISO。ジョブ作成時。確認できない商品は紹介しない） */
  purchaseCheckedAt?: string;
  /** 音声付きの生成前の最終確認で、購入できると確認した日時（ISO。音声付きのジョブだけ） */
  purchaseRecheckedAt?: string;
}

export interface SiteGoodsPick {
  picks: GoodsPickItem[];
  /** 商品画像を使うか（LIVE_HISTORY_SHOW_PRODUCT_IMAGES と同じ設定を共通で使う） */
  showProductImages: boolean;
  /** 価格を出すか（初期値 false） */
  showPrice: boolean;
  /** 動画の全編に出す PR 表記（D案と同じ） */
  prLabel: string;
  /** レイアウト（GOODS_PICK_LAYOUT。全画面型。画像が無い商品は全画面型の代替デザイン。D案の実画面型 screen は使わない） */
  layout: GoodsPickLayout;
  /** 配色（省略時は A案のラベンダー系。推しグッズ発見3選は 'pink'＝淡いピンク系） */
  theme?: 'pink';
}

/**
 * 公演の商品（販売形態）1つ。過去のライブ映像特集の掲載リストの盤のうち、推しサーチの商品データ（楽天ブックス）と商品番号で結び付いたものだけ。
 * 形式・盤・枚数や同梱物（spec）は楽天ブックスの商品名に明記された内容。価格は LIVE_HISTORY_SHOW_PRICE が true のときだけ入れる
 */
export interface LiveHistoryItem {
  format: 'DVD' | 'Blu-ray';
  /**
   * 盤（掲載リストの値＝楽天ブックスの商品名に明記されたもの）。全グループ対応（2026-12-22）で、完全生産限定盤・初回生産限定盤 等も扱う。
   * 商品名に盤の明記が無い商品は省略（表示・読み上げは形式だけ。盤を推測で補わない）
   */
  edition?: LiveArchiveEdition;
  spec?: string;
  price?: number;
  priceDateLabel?: string;
  /** 楽天ブックスの商品番号（購入できると確認した販売形態。動画の撮影で、一覧ページのこの販売形態の行だけを見せるのに使う） */
  productNumber?: string;
}

/** 紹介する商品のまとまり（1公演=1つ。作品名・発売日・収録公演は公式サイトで確認済みの値。DVD・Blu-ray・盤違いは items にまとめる） */
export interface LiveHistoryPick {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  releaseDate: string;
  /** 収録公演（公式で確認できた場合だけ） */
  recorded?: string;
  /** 販売形態（盤ごと。推しサーチに掲載中の商品だけ） */
  items: LiveHistoryItem[];
  /**
   * 商品画像（楽天ブックスのジャケット画像の元のサイズの URL）。LIVE_HISTORY_SHOW_PRODUCT_IMAGES が true のときだけ入れる。
   * 一覧ページと同じ代表画像（通常盤を優先。初回盤の画像は特典の写り込みが多いため）
   */
  imageUrl?: string;
  /** 商品画像の利用許諾（display = 表示のみ・edit = 表示と加工。imageUrl があるときは必ず入れる。unverified の画像は入れない） */
  imageRights?: Exclude<LiveImageRights, 'unverified'>;
  /** 商品画像がどの販売形態の画像か（items のどれか。画像と紹介する販売形態を一致させるため。imageUrl があるときだけ） */
  imageOf?: Pick<LiveHistoryItem, 'format' | 'edition'>;
  /**
   * 楽天の公式APIで、items の販売形態すべてが購入できると確認した日時（ISO。ジョブ作成時。購入できない販売形態は items に入れない）。
   * D案は未確認の販売形態も紹介するため、すべて購入できると確認できたとき（purchaseStatus = available）だけ入れる
   */
  purchaseCheckedAt?: string;
  /**
   * D案の販売状況（推しサーチが付ける）: available = items すべて購入できると確認済み / unconfirmed = 未確認（期限切れ）を含む。
   * 在庫切れ・販売終了等と確認できた販売形態は items に入れない。unconfirmed を「購入できる」とは扱わない（動画・投稿文でも言わない）
   */
  purchaseStatus?: 'available' | 'unconfirmed';
  /** 音声付きの生成前の最終確認で、items の販売形態すべてが購入できると確認した日時（ISO。音声付きのジョブだけ） */
  purchaseRecheckedAt?: string;
  /** 実画面型 v2: 画面の事実の札・「こんな人に」の札（公式で確認した videoPitches。読み上げの文と同じもの） */
  pitch?: { chips: string[]; fan: string };
}

export interface SiteLiveHistory {
  picks: LiveHistoryPick[];
  /** 楽天の商品画像を使うか（LIVE_HISTORY_SHOW_PRODUCT_IMAGES） */
  showProductImages: boolean;
  /** 撮影時に価格を隠すか（LIVE_HISTORY_HIDE_PRICE） */
  hidePrice: boolean;
  /** カードに価格を出すか（LIVE_HISTORY_SHOW_PRICE。false の間は items に価格を入れない） */
  showPrice: boolean;
  /** 動画の全編に出す PR 表記 */
  prLabel: string;
  /** レイアウト（LIVE_HISTORY_LAYOUT。画像の有無とは別） */
  layout: LiveHistoryLayout;
  /** 実画面型のデザインの版（LIVE_HISTORY_SCREEN_STYLE。2 のときだけ入れる） */
  screenStyle?: 2;
}

/**
 * 紹介する商品の確定情報（ライブDVD・Blu-ray紹介・推しグッズ5選・発見3選）。台本の生成時に確定し、ジョブの入力に台本と一緒に保存する。
 * ジョブ作成時・音声付きの生成時にこの内容と違えば止める（別の商品に自動で差し替えない）。
 * 推しグッズ: 商品ID・商品名・種類。ライブ: 公演ID・公演名・紹介する販売形態の楽天ブックスの商品番号
 */
export interface SiteProductManifestItem {
  id: string;
  title: string;
  category: string;
  productNumbers?: string[];
}
export interface SiteProductManifest {
  templateId: string;
  items: SiteProductManifestItem[];
}

export function siteProductManifestOf(templateId: string, target: SiteTarget | null | undefined): SiteProductManifest | null {
  if (!target) return null;
  if (templateId === LIVE_HISTORY_TEMPLATE_ID) {
    const picks = target.liveHistory?.picks;
    if (!picks) return null;
    return { templateId, items: picks.map((p) => ({ id: p.id, title: p.title, category: 'ライブDVD・Blu-ray', productNumbers: p.items.map((i) => i.productNumber ?? '').sort() })) };
  }
  if (templateId === GOODS_PICK_TEMPLATE_ID || templateId === GOODS_DISCOVERY_TEMPLATE_ID || templateId === SUPERSALE_TEMPLATE_ID) {
    const g = templateId === GOODS_DISCOVERY_TEMPLATE_ID ? target.goodsDiscovery : target.goodsPick;
    if (!g) return null;
    return { templateId, items: g.picks.map((p) => ({ id: p.id, title: p.title, category: p.category })) };
  }
  return null;
}

const manifestKey = (m: SiteProductManifest) =>
  JSON.stringify([m.templateId, m.items.map((i) => [i.id, i.title, i.category, [...(i.productNumbers ?? [])].sort()])]);

/** 2つの確定情報が同じか（順番も含む）。違えば、違う商品の説明（管理画面のエラー用）を返す */
export function diffSiteProductManifest(a: SiteProductManifest, b: SiteProductManifest): string | null {
  if (manifestKey(a) === manifestKey(b)) return null;
  if (a.items.length !== b.items.length) return `紹介する商品の数 ${a.items.length}件 → ${b.items.length}件`;
  const out: string[] = [];
  a.items.forEach((x, i) => {
    const y = b.items[i];
    if (x.id !== y.id || x.title !== y.title || x.category !== y.category) out.push(`${i + 1}件目「${x.title.slice(0, 30)}」→「${y.title.slice(0, 30)}」`);
    else if (JSON.stringify([...(x.productNumbers ?? [])].sort()) !== JSON.stringify([...(y.productNumbers ?? [])].sort())) out.push(`${i + 1}件目「${x.title.slice(0, 30)}」の販売形態`);
  });
  return out.join('・') || 'テンプレートが違います';
}

const liveTitleKey = (title: string) => title.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * 紹介する公演を選ぶ: 発売日の古い順（同じ日は id 順）に、同じ公演（同じ id・同じ公演名）を1回だけ、最大 max 公演。
 * 入力は過去のライブ映像特集の公演（1公演=1件。DVD・Blu-ray・盤違いは公演の中の商品）。発売日が不正なものは使わない
 */
export function pickLiveHistory(entries: readonly LiveHistoryPick[], max = LIVE_HISTORY_MAX_PICKS): LiveHistoryPick[] {
  const sorted = entries
    .filter((e) => typeof e.id === 'string' && e.id && typeof e.title === 'string' && e.title.trim() && /^\d{4}-\d{2}-\d{2}$/.test(e.releaseDate) && (e.items ?? []).length > 0)
    .slice()
    .sort((a, b) => a.releaseDate.localeCompare(b.releaseDate) || a.id.localeCompare(b.id));
  const ids = new Set<string>();
  const titles = new Set<string>();
  const picks: LiveHistoryPick[] = [];
  for (const e of sorted) {
    if (picks.length >= max) break;
    const tk = liveTitleKey(e.title);
    if (ids.has(e.id) || titles.has(tk)) continue;
    ids.add(e.id);
    titles.add(tk);
    picks.push({
      id: e.id,
      title: e.title.trim(),
      releaseDate: e.releaseDate,
      ...(e.recorded ? { recorded: e.recorded } : {}),
      items: e.items.map((i) => ({
        format: i.format,
        ...(i.edition ? { edition: i.edition } : {}),
        ...(i.spec ? { spec: i.spec } : {}),
        ...(i.price != null ? { price: i.price, ...(i.priceDateLabel ? { priceDateLabel: i.priceDateLabel } : {}) } : {}),
        ...(i.productNumber ? { productNumber: i.productNumber } : {}),
      })),
      ...(e.imageUrl && e.imageRights
        ? { imageUrl: e.imageUrl, imageRights: e.imageRights, ...(e.imageOf && e.items.some((i) => i.format === e.imageOf!.format && i.edition === e.imageOf!.edition) ? { imageOf: { format: e.imageOf.format, ...(e.imageOf.edition ? { edition: e.imageOf.edition } : {}) } } : {}) }
        : {}),
    });
  }
  return picks;
}

/**
 * 紹介する公演を選ぶ（D案・販売状況の優先あり）: 同じ公演は1回だけ（pickLiveHistory と同じ）、購入できると確認できた公演
 * （preferred が true）を先に、残りを未確認の公演から、それぞれ発売日の古い順に最大 max 公演。選んだ公演は発売日の古い順に並べる
 */
export function pickLiveHistoryPreferring(entries: readonly LiveHistoryPick[], preferred: (p: LiveHistoryPick) => boolean, max = LIVE_HISTORY_MAX_PICKS): LiveHistoryPick[] {
  const all = pickLiveHistory(entries, Number.MAX_SAFE_INTEGER);
  const first = all.filter((p) => preferred(p));
  const rest = all.filter((p) => !preferred(p));
  const ids = new Set([...first, ...rest].slice(0, max).map((p) => p.id));
  return all.filter((p) => ids.has(p.id));
}

const EDITION_KANA: Record<LiveArchiveEdition, string> = {
  初回盤: 'しょかいばん',
  初回限定盤: 'しょかいげんていばん',
  通常盤: 'つうじょうばん',
  完全生産限定盤: 'かんぜんせいさんげんていばん',
  初回生産限定盤: 'しょかいせいさんげんていばん',
  初回仕様限定盤: 'しょかいしようげんていばん',
  初回受注限定盤: 'しょかいじゅちゅうげんていばん',
};
const COUNT_KANA = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち'];

/**
 * 商品のまとまりの特徴（台本の1文。確認済みの情報だけ：盤・枚数・同梱物・形式・販売形態の数）。
 * items は紹介する（購入できると確認した）販売形態だけ。文は items の内容と必ず一致させる:
 *   - DVD と Blu-ray の両方があるときは、形式の文（「Blu-rayとDVD、N種類から選べる」「Blu-rayとDVDから選べる」）を先に使う
 *   - 1形式で複数の販売形態は「{形式}、N種類から選べる」、1つだけのときだけ「{形式}の{盤}」（ほかの販売形態があるのに1つだけ言わない）
 *   - 初回限定盤等の同梱物・枚数は、その販売形態が items にあるときだけ
 * 候補を順に試し、前の商品で使った種類は避ける（同じ文が続かないように）。全部使っていれば最初の候補。usedKinds は呼ぶ側で更新する
 */
/**
 * 作品ならではの特徴（掲載リスト LIVE_PERFORMANCES の highlights。公式ページで確認した内容だけ）。
 * 盤を限った特徴は、紹介する盤（items）にその盤があるときだけ使う。登録が無ければ null（推測で作らない）
 */
export function liveHighlightOf(pick: Pick<LiveHistoryPick, 'id' | 'items'>): { kind: string; text: string; kana: string } | null {
  const perf = LIVE_PERFORMANCES.find((p) => p.id === pick.id);
  for (const h of perf?.highlights ?? []) {
    if (h.editions && !pick.items.some((i) => !!i.edition && (h.editions as readonly string[]).includes(i.edition))) continue;
    return { kind: 'highlight', text: h.text, kana: h.kana };
  }
  return null;
}

/**
 * 実画面型 v2 の公演紹介（掲載リスト LIVE_PERFORMANCES の videoPitches。公式ページで確認した内容だけ）。
 * 盤を限った内容は、紹介する盤（items）にその盤があるときだけ。登録が無ければ null（従来の highlights の一文になる。推測で作らない）
 */
export function liveVideoPitchOf(pick: Pick<LiveHistoryPick, 'id' | 'items'>): import('./live-archive/video-pitches').LiveVideoPitch | null {
  return liveVideoPitchFor(pick.id, pick.items.flatMap((i) => (i.edition ? [i.edition] : [])));
}

/** 収録公演の会場の読み（読みを確かめた会場だけ。無い会場は読まない） */
const LIVE_VENUE_KANA: Record<string, string> = {
  東京ドーム: 'とうきょうどーむ',
  横浜アリーナ: 'よこはまありーな',
  京セラドーム大阪: 'きょうせらどーむおおさか',
};
const KANA_MONTH = ['', 'いちがつ', 'にがつ', 'さんがつ', 'しがつ', 'ごがつ', 'ろくがつ', 'しちがつ', 'はちがつ', 'くがつ', 'じゅうがつ', 'じゅういちがつ', 'じゅうにがつ'];
const KANA_DAY: Record<number, string> = { 1: 'ついたち', 2: 'ふつか', 3: 'みっか', 4: 'よっか', 5: 'いつか', 6: 'むいか', 7: 'なのか', 8: 'ようか', 9: 'ここのか', 10: 'とおか', 14: 'じゅうよっか', 20: 'はつか', 24: 'にじゅうよっか' };
const kanaDay = (d: number) => KANA_DAY[d] ?? `${d >= 20 ? `${KANA_DIGITS[Math.floor(d / 10)]}じゅう` : d >= 10 ? 'じゅう' : ''}${['', 'いち', 'に', 'さん', 'よっ', 'ご', 'ろく', 'しち', 'はち', 'く'][d % 10]}にち`;

/** 収録公演（掲載リストの recorded）を読める形にする。「2022年2月13日公演」「東京ドーム公演」「2024年4月22日 東京ドーム公演」。読めない会場は null */
export function liveRecordedNarration(recorded: string | undefined): { text: string; kana: string } | null {
  const m = /^(?:(\d{4})年(\d{1,2})月(\d{1,2})日)?\s*(.*?)公演$/.exec((recorded ?? '').trim());
  if (!m) return null;
  const [, y, mo, d, venue] = m;
  if (venue && !LIVE_VENUE_KANA[venue]) return null;
  if (!y && !venue) return null;
  const date = y ? { text: `${y}年${Number(mo)}月${Number(d)}日`, kana: `${liveYearKana(Number(y))}${KANA_MONTH[Number(mo)]}${kanaDay(Number(d))}` } : null;
  if (date && !liveYearKana(Number(y))) return null;
  if (venue) return { text: `${date ? `${date.text}の` : ''}${venue}公演を収録`, kana: `${date ? `${date.kana}の` : ''}${LIVE_VENUE_KANA[venue]}こうえんをしゅうろく` };
  return { text: `${date!.text}の公演を収録`, kana: `${date!.kana}のこうえんをしゅうろく` };
}

/**
 * 特徴の登録（highlights）が無い作品の一文。販売形態（Blu-rayとDVDから選べる等）は読まない（画面の形式の印・販売形態の行で見せる）。
 * 収録公演 → 盤のフォトブック → 盤の枚数 → 発売年のライブ映像、の順（確認できる掲載リストの値だけ。前の作品と同じ種類は避ける）
 */
export function liveFeatureOf(pick: Pick<LiveHistoryPick, 'items' | 'recorded' | 'releaseDate'>, usedKinds: ReadonlySet<string>): { kind: string; text: string; kana: string } {
  // 盤の明記が無い商品は「〇〇盤は」と言えないため使わない（盤を推測しない）
  const special = pick.items.filter((i): i is LiveHistoryItem & { edition: LiveArchiveEdition } => !!i.edition && i.edition !== '通常盤');
  const cands: Array<{ kind: string; text: string; kana: string }> = [];
  const rec = liveRecordedNarration(pick.recorded);
  if (rec) cands.push({ kind: 'recorded', ...rec });
  const photo = special.find((i) => /photo\s*book/i.test(i.spec ?? ''));
  if (photo) cands.push({ kind: 'photobook', text: `${photo.edition}はフォトブック付き`, kana: `${EDITION_KANA[photo.edition]}はふぉとぶっくつき` });
  const discs = special.map((i) => ({ i, n: Number(/(\d)枚組/.exec(i.spec ?? '')?.[1] ?? 0) })).filter((x) => x.n >= 2 && x.n <= 8).sort((a, b) => b.n - a.n)[0];
  if (discs) cands.push({ kind: 'discs', text: `${discs.i.edition}はディスク${discs.n}枚組`, kana: `${EDITION_KANA[discs.i.edition]}はでぃすく${COUNT_KANA[discs.n]}まいぐみ` });
  const y = Number(pick.releaseDate.slice(0, 4));
  const yk = liveYearKana(y);
  if (yk) cands.push({ kind: 'release', text: `${y}年に発売されたライブ映像`, kana: `${yk}にはつばいされたらいぶえいぞう` });
  return cands.find((c) => !usedKinds.has(c.kind)) ?? cands.find((c) => c.kind === 'release') ?? cands[0] ?? { kind: 'release', text: 'ライブの模様を映像化', kana: 'らいぶのもようをえいぞうか' };
}

/**
 * liveFeatureOf の文の短い形（上限に近いときだけ使う。同じ確認済みの事実だけで、情報を足さない）。短くできなければ null
 * - 発売年「2017年に発売されたライブ映像」→「2017年発売のライブ映像」
 * - 収録公演「2019年7月21日の横浜アリーナ公演を収録」→「横浜アリーナ公演を収録」（会場が分かるときだけ）
 */
export function liveFeatureShortOf(feature: { kind: string; text: string; kana: string }, pick: Pick<LiveHistoryPick, 'recorded' | 'releaseDate'>): { text: string; kana: string } | null {
  if (feature.kind === 'release') {
    const y = Number(pick.releaseDate.slice(0, 4));
    const yk = liveYearKana(y);
    return yk ? { text: `${y}年発売のライブ映像`, kana: `${yk}はつばいのらいぶえいぞう` } : null;
  }
  if (feature.kind === 'recorded') {
    const venue = /^(?:\d{4}年\d{1,2}月\d{1,2}日)?\s*(.+?)公演$/.exec((pick.recorded ?? '').trim())?.[1];
    if (venue && LIVE_VENUE_KANA[venue] && /^\d{4}年/.test((pick.recorded ?? '').trim())) return { text: `${venue}公演を収録`, kana: `${LIVE_VENUE_KANA[venue]}こうえんをしゅうろく` };
  }
  return null;
}

/**
 * 動画に使う商品画像の URL（楽天の画像サーバーの https の URL だけ。?_ex=200x200 等のサイズ指定を外して元のサイズにする）。
 * 使えない URL は null（推測で別の画像にしない）
 */
export function liveVideoImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || !/^(thumbnail\.image|image)\.rakuten\.co\.jp$/.test(u.hostname)) return null;
  u.search = '';
  return u.toString();
}

/** カードの「01/03」 */
export const liveOrderLabel = (no: number, total: number) => `${String(no).padStart(2, '0')}/${String(total).padStart(2, '0')}`;

/** カードに並べる販売形態の1行（例「Blu-ray 初回限定盤（2枚組・Photobook付き）」。サイトの一覧ページと同じ表記） */
export const liveItemLabel = (i: Pick<LiveHistoryItem, 'format' | 'edition' | 'spec'>) => `${i.format}${i.edition ? ` ${i.edition}` : ''}${i.spec ? `（${i.spec}）` : ''}`;

const KANA_DIGITS = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];
/** 「〇年」の一の位（4年=よねん・9年=くねん） */
const KANA_NEN_ONES = ['', 'いち', 'に', 'さん', 'よ', 'ご', 'ろく', 'なな', 'はち', 'く'];

/** 発売年の読み（2000〜2099年のみ。例 2023 → にせんにじゅうさんねん）。範囲外は null（読みを推測しない） */
export function liveYearKana(year: number): string | null {
  if (!Number.isInteger(year) || year < 2000 || year > 2099) return null;
  const r = year - 2000;
  const t = Math.floor(r / 10);
  const o = r % 10;
  const tens = t === 0 ? '' : t === 1 ? 'じゅう' : `${KANA_DIGITS[t]}じゅう`;
  return `にせん${tens}${KANA_NEN_ONES[o]}ねん`;
}

/** 「N本目」の読み（1〜4） */
const LIVE_ORDINAL_KANA = ['', 'いっぽんめ', 'にほんめ', 'さんぼんめ', 'よんほんめ'];
/** 「N選」の読み（1〜4） */
const LIVE_SEN_KANA = ['', 'いっせん', 'にせん', 'さんせん', 'よんせん'];
/** 推しグッズ5選の「N選」「Nつ目」の読み（1〜5） */
const GOODS_SEN_KANA = ['', 'いっせん', 'にせん', 'さんせん', 'よんせん', 'ごせん'];
const GOODS_ORDINAL_KANA = ['', 'ひとつめ', 'ふたつめ', 'みっつめ', 'よっつめ', 'いつつめ'];

/** "2023-12-31" → "2023年12月31日" */
export function formatLiveReleaseDate(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return m ? `${m[1]}年${Number(m[2])}月${Number(m[3])}日` : date;
}

/** 管理画面で選んだもの（名前・ID・選択肢の値だけ。パス・人数はサーバーが付ける） */
export interface SiteSelection {
  kind: 'person' | 'group';
  name: string;
  member?: string | null;
  workId?: string | null;
  toPerson?: string | null;
  persons?: string[] | null;
  use?: string | null;
  budget?: string | null;
  workIds?: string[] | null;
  variant?: 'cool' | 'cute' | null;
  provider?: string | null;
  /** 推しグッズ5選: 手動で選んだ商品ID（選んだ順。3〜5件）。省略時は自動選定 */
  productIds?: string[] | null;
}

export type SiteSegmentKind = 'hook' | 'step' | 'cta';
export interface SiteSegment {
  id: string;
  kind: SiteSegmentKind;
  step?: SiteStep;
  slotSeconds: number;
  label?: string;
  title?: string;
  sub?: string;
  note?: string;
}
export interface SiteLine {
  id: string;
  text: string;
  kana: string;
}

export interface SiteLinks {
  /** 推奨リンク先（個別ページの正式なパス。ストーリーズのリンクスタンプにもそのまま使える） */
  pageUrl: string;
  /** 推奨リンク先に UTM を付けたもの */
  utmUrl: string;
  /** プロフィールのリンク用（トップページ + UTM） */
  profileUrl: string;
}

// ─── 読み ───────────────────────────────

export interface SiteReadings {
  fixed: Readonly<Record<string, string>>;
  registered: Readonly<Record<string, string>>;
}

const KANA_ONLY = /^[\p{Script=Hiragana}\p{Script=Katakana}ー・\s]+$/u;
const toHiragana = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** 名前の読み（固定辞書 → 登録読み → かなだけの名前）。無ければ null（推測しない） */
export function siteReadingOf(term: string, readings: SiteReadings): string | null {
  if (Object.prototype.hasOwnProperty.call(readings.fixed, term)) return readings.fixed[term];
  if (Object.prototype.hasOwnProperty.call(readings.registered, term)) return readings.registered[term];
  if (KANA_ONLY.test(term)) return toHiragana(term).replace(/[・\s]/g, '');
  return null;
}

export const estimateSiteSeconds = (kana: string) => Math.round((countFollowMora(kana) / SITE_MORA_PER_SECOND) * 100) / 100;

// ─── リンク ───────────────────────────────

export const SITE_UTM = { source: 'instagram', medium: 'social', campaign: 'site_referral' } as const;

/** campaign: 期間限定セールのリールはセールの id（例 rakuten-blackfriday-2026）。それ以外は site_referral */
export function withSiteUtm(pathOrUrl: string, templateId: SiteTemplateId, campaign: string = SITE_UTM.campaign): string {
  const u = new URL(pathOrUrl, SITE_ORIGIN);
  u.searchParams.set('utm_source', SITE_UTM.source);
  u.searchParams.set('utm_medium', SITE_UTM.medium);
  u.searchParams.set('utm_campaign', campaign);
  u.searchParams.set('utm_content', templateId);
  return u.toString();
}

/** テンプレートの推奨リンク先のパス（人物・グループ・作品は正式なパス、診断・カード・写真集はその機能のページ） */
export function siteLinkPath(templateId: SiteTemplateId, target: SiteTarget): string {
  switch (templateId) {
    case 'site_group_member_search':
      return target.pagePath;
    case 'site_work_cast_search':
      return target.work?.pagePath ?? target.pagePath;
    case 'site_subscription_diagnosis':
      return '/oshi-vod';
    case 'site_shopping_diagnosis':
      return '/oshi-shopping';
    case 'site_photobook_search':
      return '/photobooks';
    case 'site_fan_card_demo':
      return '/oshi-card';
    case 'site_vod_service_search':
      return target.provider?.pagePath ?? '/';
    case 'site_bf_live':
      return target.live?.listPath ?? target.pagePath;
    case 'site_bf_shopping':
      return '/oshi-shopping';
    case 'site_live_history':
      return target.live?.listPath ?? target.pagePath;
    default:
      return target.pagePath;
  }
}

export function buildSiteLinks(templateId: SiteTemplateId, target: SiteTarget): SiteLinks {
  const p = siteLinkPath(templateId, target);
  const campaign = isSaleSiteTemplateId(templateId) && target.sale ? target.sale.id : isSuperSaleTemplateId(templateId) && target.superSale ? target.superSale.id : SITE_UTM.campaign;
  return { pageUrl: new URL(p, SITE_ORIGIN).toString(), utmUrl: withSiteUtm(p, templateId, campaign), profileUrl: withSiteUtm('/', templateId, campaign) };
}

// ─── 台本 ───────────────────────────────

export type SitePlan =
  | { ok: true; segments: SiteSegment[]; lines: SiteLine[]; title: string; unresolved: string[]; links: SiteLinks; totalSeconds: number }
  | { ok: false; missing: string[] };

type Draft = { key: 'hook' | 'cta' | SiteStep; text: string; kana: string; label?: string; title?: string; sub?: string; note?: string };

const circled = ['①', '②', '③', '④', '⑤'];

/** セールの冒頭の大きな文字の改行（「、」の後、無ければ「…フライデー」の後） */
export function splitSaleTitle(text: string): string {
  if (text.includes('、')) return text.replace(/、/, '、\n');
  const m = /^(.*?フライデー)(.+)$/.exec(text);
  return m ? `${m[1]}\n${m[2]}` : text;
}

/**
 * 台本と区間を作る（対象はサーバーがDBで確かめたもの）。読みが無い名前は unresolved に出し、読みの欄には名前をそのまま入れる
 * （読みを登録するまで音声用台本はコピーできない）
 */
export function buildSitePlan(opts: { templateId: SiteTemplateId; target: SiteTarget; cta: SiteCtaKey; readings: SiteReadings }): SitePlan {
  const { templateId, target, readings } = opts;
  const spec = SITE_TEMPLATE_SPECS[templateId];
  const unresolved = new Set<string>();
  const k = (term: string) => {
    const r = siteReadingOf(term, readings);
    if (r === null) {
      unresolved.add(term);
      return term;
    }
    return r;
  };
  const missing: string[] = [];
  const steps = siteStepsFor(
    templateId,
    isLiveHistoryTemplateId(templateId)
      ? target.liveHistory?.picks.length ?? 0
      : isGoodsPickTemplateId(templateId)
        ? target.goodsPick?.picks.length ?? 0
        : isGoodsDiscoveryTemplateId(templateId)
          ? target.goodsDiscovery?.picks.length ?? 0
          : isSuperSaleTemplateId(templateId)
            ? target.goodsPick?.picks.length ?? 0
            : target.persons?.length ?? 3,
  );
  const name = target.name;
  const drafts: Draft[] = [];
  // 推しグッズ5選: 商品の区間の紹介文の候補（尺に合わせて短い候補に替える）
  const pitchChoices: Array<{ di: number; head: { text: string; kana: string }; pitch: import('./live-archive/video-pitches').LiveVideoPitch }> = [];
  // D案 v2 で公演紹介（videoPitches）の登録が無い公演（全グループ対応で増えた公演）: 上限に近いときだけ使う短い形（下の調整）
  const featureChoices: Array<{ di: number; options: Array<{ text: string; kana: string }> }> = [];
  const goodsChoices: Array<{ di: number; head: { text: string; kana: string }; options: GoodsNarrationOption[]; idx: number }> = [];
  // 推しグッズ（A案・B案）の紹介文の追加の材料（推測しない）:
  //   出演 … 作品データと結びついた映像作品（p.work）。人物は「{名前}出演」、グループはメンバー全員なら「{グループ}全員出演」、
  //          2人以上なら「{グループ}のN人が出演」、1人ならそのメンバー（読みが無ければ使わない）
  //   読める名前 … CDの商品名から取り出した名前に、登録読み・かなだけの読みがあるときだけ
  const goodsExtrasOf = (p: GoodsPickItem): GoodsNarrationExtras => {
    let cast: GoodsNarrationExtras['cast'] = null;
    const w = p.work;
    // 対象のグループと違うグループ（以前の所属グループ等）の作品は、対象のグループ名を付けた出演の言葉にしない
    const otherGroupWork = target.kind === 'group' && !!p.creditGroup && p.creditGroup !== name;
    if (w && w.cast.length > 0 && !otherGroupWork) {
      if (target.kind === 'person') cast = w.cast.includes(name) ? { text: `${name}出演`, kana: `${k(name)}しゅつえん` } : null;
      else if (w.castAll) cast = { text: `${name}全員出演`, kana: `${k(name)}ぜんいんしゅつえん` };
      else if (w.cast.length >= 2) cast = { text: `${name}の${w.cast.length}人が出演`, kana: `${k(name)}の${ninKana(w.cast.length)}がしゅつえん` };
      else {
        const r = siteReadingOf(w.cast[0], readings);
        cast = r ? { text: `${w.cast[0]}出演`, kana: `${r}しゅつえん` } : null;
      }
    }
    const rn = goodsReadableName(p.title, p.category);
    const rk = rn ? siteReadingOf(rn, readings) : null;
    return { cast, named: rn && rk ? { text: rn, kana: rk } : null };
  };
  // 紹介文に添える名前（読みつき）。以前の所属グループ等の名前は、読みを確認できるときだけ添える（読めなければ名前を付けない文にする）
  const goodsWhoOf = (p: GoodsPickItem): { text: string; kana: string } | null => {
    const whoName = goodsDiscoveryWhoOf(p, target);
    if (!whoName) return null;
    if (target.kind === 'group' && whoName === p.creditGroup && whoName !== name) {
      const r = siteReadingOf(whoName, readings);
      return r ? { text: whoName, kana: r } : null;
    }
    return { text: whoName, kana: k(whoName) };
  };
  const hook = (text: string, kana: string, sub?: string, title?: string, note?: string) => drafts.push({ key: 'hook', text, kana, title: title ?? text.replace(/、/, '、\n'), sub, ...(note ? { note } : {}) });
  const sale = target.sale ? saleVideoConfigOf(target.sale.id) : null;
  if (isSaleSiteTemplateId(templateId) && (!target.sale || !sale)) return { ok: false, missing: ['開催前・開催中のセールがありません（セールの設定を確認してください）'] };
  /** セールの冒頭: 0〜1.5秒 大きなセール名（字幕なし）→ 1.5〜3.5秒 テンプレートごとの一言（実画面を小さく・特典の注記） */
  const saleOpening = (kind: 'goods' | 'live' | 'shopping') => {
    const t = sale!.title;
    hook(t.text, t.kana, undefined, t.display);
    const line = sale!.intro[kind][target.sale!.phase];
    drafts.push({ key: 'intro', text: line.text, kana: line.kana, title: line.text.replace(/、/, '、\n'), sub: name, note: sale!.entryNote });
  };
  const step = (key: SiteStep, label: string, text: string, kana: string, note?: string) => drafts.push({ key, label, text, kana, note });

  switch (templateId) {
    case 'site_person_search':
      hook(spec.hook, 'おしのしゅつえんさくひん、まとめてさがせるのしってた？', name);
      step('search', '名前で検索', `推しサーチで「${name}」と検索すると`, `おしさーちで${k(name)}とけんさくすると`);
      step('works', '出演作品', '出演作品がまとめて出てきます', 'しゅつえんさくひんがまとめてでてきます');
      step('vod', '配信中の作品と配信先', '配信中の作品と、見られるサービスもわかります', 'はいしんちゅうのさくひんと、みられるさーびすもわかります');
      step('goods', '関連商品', '関連商品もここでチェック！', 'かんれんしょうひんもここでちぇっく！');
      break;
    case 'site_group_member_search': {
      const n = target.memberCount ?? 0;
      const m = target.member;
      if (!m || n < 1) missing.push('メンバーを選んでください');
      hook(`${name}の${n}人、ここから探せます`, `${k(name)}の${ninKana(n)}、ここからさがせます`, name);
      step('search', 'グループ名で検索', 'グループ名で検索すると', 'ぐるーぷめいでけんさくすると');
      step('members', 'メンバー一覧', 'メンバー一覧が出てきます', 'めんばーいちらんがでてきます');
      step('member', `${m?.name ?? ''}のページ`, `${m?.name ?? ''}のページでは、出演作品もチェックできます`, `${m ? k(m.name) : ''}のぺーじでは、しゅつえんさくひんもちぇっくできます`);
      break;
    }
    case 'site_work_cast_search': {
      const w = target.work;
      if (!w) {
        missing.push('作品と出演者を選んでください');
        break;
      }
      hook(spec.hook, 'このさくひんにでているひと、ほかになににでてる？', w.title.length <= 24 ? w.title : `${w.title.slice(0, 23)}…`);
      // 推しサーチの検索欄は作品名では検索できない。人物ページの出演作品の「作品名で検索」（絞り込み）であることを見出しで明示する
      step('filter', `${w.from.name}のページの「作品名で検索」`, '出演作品は、作品名でしぼりこめます', 'しゅつえんさくひんは、さくひんめいでしぼりこめます');
      step('work', '作品のページ', '作品のページを開くと', 'さくひんのぺーじをひらくと');
      step('cast', '出演者（当サイト登録）', '推しサーチに登録された出演者がわかります', 'おしさーちにとうろくされたしゅつえんしゃがわかります');
      step('next', `${w.to.name}の出演作品`, `${w.to.name}の、ほかの出演作品もすぐ見られます`, `${k(w.to.name)}の、ほかのしゅつえんさくひんもすぐみられます`);
      break;
    }
    case 'site_three_person_search': {
      const ps = target.persons ?? [];
      if (ps.length < 2 || ps.length > 3) {
        missing.push('人物を2〜3人選んでください');
        break;
      }
      hook(`気になる${ps.length}人、まとめて調べてみた`, `きになる${ninKana(ps.length)}、まとめてしらべてみた`, ps.map((p) => p.name).join('・'));
      const say: Record<string, (p: SitePageRef) => [string, string, string]> = {
        first: (p) => [`${p.name}の出演作品`, `まずは${p.name}。出演作品がひと目でわかります`, `まずは${k(p.name)}。しゅつえんさくひんがひとめでわかります`],
        second: (p) => [`${p.name}の配信中の作品`, `次は${p.name}。配信中の作品もチェック`, `つぎは${k(p.name)}。はいしんちゅうのさくひんもちぇっく`],
        last: (p) => [`${p.name}の関連商品`, `最後に${p.name}。関連商品まで見られます`, `さいごに${k(p.name)}。かんれんしょうひんまでみられます`],
      };
      steps.forEach((s, i) => {
        const [label, text, kana] = say[s](ps[i]);
        step(s, label, text, kana);
      });
      break;
    }
    case 'site_live_search_demo':
      hook(spec.hook, 'おしさーちでけんさくすると、こうなります', name);
      step('typing', '実際の画面', '名前を入れて、候補をタップ', 'なまえをいれて、こうほをたっぷ');
      step('opening', '実際の画面', `${name}のページが開きます`, `${k(name)}のぺーじがひらきます`);
      step('scrolling', '実際の画面', '出演作品も配信先も、スクロールするだけ', 'しゅつえんさくひんもはいしんさきも、すくろーるするだけ');
      break;
    case 'site_subscription_diagnosis':
      hook(spec.hook, 'おしをえらんで、しんだんしてみた', name);
      step('pick', '推しを選んで診断', `サブスク診断で、${name}を選んで診断`, `さぶすくしんだんで、${k(name)}をえらんでしんだん`);
      step('result', '実際の診断結果', '見放題で見られる作品の数から、診断結果が出ます', 'みほうだいでみられるさくひんのかずから、しんだんけっかがでます');
      step('ranking', '目的別ランキング', '月額やコスパで比べたランキングもチェック', 'げつがくやこすぱでくらべたらんきんぐもちぇっく');
      break;
    case 'site_shopping_diagnosis': {
      const s = target.shopping;
      if (!s) {
        missing.push('用途と予算を選んでください');
        break;
      }
      const useKana = SITE_SHOPPING_USE_KANA[s.useLabel];
      const budgetKana = SITE_SHOPPING_BUDGET_KANA[s.budgetLabel];
      if (!useKana || !budgetKana) missing.push('用途・予算の読みがありません');
      hook(spec.hook, 'おしかつぐっず、ようとよさんからさがせます', name);
      step('pick', '推しを選ぶ', `推しは「${name}」`, `おしは${k(name)}`);
      step('answers', '用途と予算を選ぶ', `用途は「${s.useLabel}」、予算は「${s.budgetLabel}」`, `ようとは${useKana ?? s.useLabel}、よさんは${budgetKana ?? s.budgetLabel}`);
      step('result', '実際の診断結果', '楽天の関連商品から、条件に合うものが出てきます', 'らくてんのかんれんしょうひんから、じょうけんにあうものがでてきます', '価格は楽天から取得した時点の表示／購入は楽天の商品ページ（外部サイト）');
      break;
    }
    case 'site_photobook_search':
      hook(spec.hook, 'おしのしゃしんしゅう、ここからちぇっくできます', name);
      step('list', '写真集を探す', '写真集の一覧から', 'しゃしんしゅうのいちらんから');
      step('filter', '人物で絞り込み', `人物で「${name}」を選ぶと`, `じんぶつで${k(name)}をえらぶと`);
      step('item', `${name}の写真集`, '掲載中の写真集が見つかります', 'けいさいちゅうのしゃしんしゅうがみつかります', '購入は楽天の商品ページ（外部サイト）／価格は取得時点の表示');
      break;
    case 'site_fan_card_demo':
      hook(spec.hook, 'おしをしょうかいするかーど、つくってみた！', name);
      step('pick', '推しを選ぶ', `推し布教カードで、${name}を選んで`, `おしふきょうかーどで、${k(name)}をえらんで`);
      step('works', 'おすすめ作品を選ぶ', 'おすすめしたい作品を選んだら', 'おすすめしたいさくひんをえらんだら');
      step('card', 'カードの完成', '布教カードの完成！保存してシェアできます', 'ふきょうかーどのかんせい！ほぞんしてしぇあできます');
      break;
    case 'site_vod_service_search': {
      const p = target.provider;
      if (!p) {
        missing.push('配信サービスを選んでください');
        break;
      }
      hook(spec.hook, 'つかっているさぶすくからさくひんをさがしてみた', p.name);
      step('services', '配信サービスから探す', `配信サービスの一覧から、${p.name}を選ぶと`, `はいしんさーびすのいちらんから、${k(p.name)}をえらぶと`);
      step('provider', `${p.name}のページ`, `${p.name}で配信を確認できた作品が並びます`, `${k(p.name)}ではいしんをかくにんできたさくひんがならびます`);
      step('person', `${name}の配信中の作品`, `人物を選べば、出演作品の配信先もわかります`, 'じんぶつをえらべば、しゅつえんさくひんのはいしんさきもわかります');
      break;
    }
    // ─ 期間限定セール（冒頭・締めはセールの設定の文。セール価格・割引率・ポイント・条件は言わない） ─
    case 'site_bf_goods': {
      const live = target.live;
      if (!live) {
        missing.push('過去のライブ映像のコーナーがある人物・グループを選んでください');
        break;
      }
      saleOpening('goods');
      step('search', '名前で検索', `推しサーチで「${name}」を検索`, `おしさーちで${k(name)}をけんさく`);
      step('goods', '関連商品', '写真集やCDも、まとめて見つかります', 'しゃしんしゅうやしーでぃーも、まとめてみつかります', '価格は楽天から取得した時点の表示／購入は楽天の商品ページ（外部サイト）');
      step('live', '過去のライブ映像', '過去のライブDVD・Blu-rayもチェック', 'かこのらいぶでぃーぶいでぃー、ぶるーれいもちぇっく');
      break;
    }
    case 'site_bf_live': {
      const live = target.live;
      if (!live) {
        missing.push('過去のライブ映像のコーナーがある人物・グループを選んでください');
        break;
      }
      saleOpening('live');
      step('corner', `${live.groupName}のライブ映像`, `${live.groupName}の過去のライブ映像は、ここから`, `${k(live.groupName)}のかこのらいぶえいぞうは、ここから`);
      step('list', 'ライブ映像の一覧', '公演ごとに、一覧でチェックできます', 'こうえんごとに、いちらんでちぇっくできます');
      step('discs', 'DVD・Blu-ray', 'DVDもBlu-rayも、ここからチェック', 'でぃーぶいでぃーもぶるーれいも、ここからちぇっく', '価格は楽天から取得した時点の表示／購入は楽天の商品ページ（外部サイト）');
      break;
    }
    case 'site_bf_shopping': {
      const s = target.shopping;
      if (!s) {
        missing.push('用途を選んでください');
        break;
      }
      const useKana = SITE_SHOPPING_USE_KANA[s.useLabel];
      const budgetKana = SITE_SHOPPING_BUDGET_KANA[s.budgetLabel];
      if (!useKana || !budgetKana) missing.push('用途・予算の読みがありません');
      saleOpening('shopping');
      step('entry', '推し活お買い物診断', '推し活お買い物診断を開いて', 'おしかつおかいものしんだんをひらいて');
      step('pick', '推しを選ぶ', `推しは「${name}」`, `おしは${k(name)}`);
      step('answers', '用途と予算', `用途を選んで、予算は「${s.budgetLabel}」`, `ようとをえらんで、よさんは${budgetKana ?? s.budgetLabel}`);
      step('result', '実際の診断結果', '条件に合う商品が見つかります', 'じょうけんにあうしょうひんがみつかります', '価格は楽天から取得した時点の表示／購入は楽天の商品ページ（外部サイト）');
      break;
    }
    case 'site_live_history': {
      // 冒頭「{名前}推し必見！／ライブ{形式} N選／あなたは何本持ってる？」→ 商品のまとまりごとに1区間（確認済みの特徴を読む。商品名は画面だけ）→ 締め
      const live = target.live;
      const picks = target.liveHistory?.picks ?? [];
      if (!live || picks.length === 0) {
        missing.push('過去のライブ映像のコーナーがあり、掲載中のライブDVD・Blu-rayがある人物・グループを選んでください');
        break;
      }
      if (picks.length > LIVE_HISTORY_MAX_PICKS) {
        missing.push(`紹介する商品は${LIVE_HISTORY_MAX_PICKS}つまでです`);
        break;
      }
      const n = picks.length;
      const fmt = liveFormatsLabel(picks);
      const v2 = target.liveHistory?.layout === 'screen' && target.liveHistory?.screenStyle === 2;
      if (v2) {
        // 実画面型 v2（2026-12-05 改善案）: 短い冒頭（約4〜5秒で最初の公演）。画面は3行「最近{名前}を好きになった人へ／絶対チェックしたいライブN選／{形式}」
        hook(
          `最近${name}を好きになった人へ。絶対チェックしたいライブ${n}選！`,
          `さいきん${k(name)}をすきになったひとへ。ぜったいちぇっくしたいらいぶ${LIVE_SEN_KANA[n]}！`,
          target.kind === 'person' ? live.groupName : undefined,
          `最近${name}を好きになった人へ\n絶対チェックしたいライブ${n}選\n${fmt.text}`,
        );
      } else if (target.liveHistory?.layout === 'screen') {
        // 実画面型（2026-12-05）: 冒頭は対象に合わせた問いかけ → 推しサーチの検索演出（画面）。「ライブ{形式}N選」は紹介する公演の数・形式に合わせる
        // 画面の最後の行（「ライブDVD・Blu-ray 3選」）はバッジで見せる（問いかけの3行とは分ける）
        hook(
          `${name}を最近好きになった人、過去のライブもチェックしてる？推しサーチで探した、ライブ${fmt.text}${n}選！`,
          `${k(name)}をさいきんすきになったひと、かこのらいぶもちぇっくしてる？おしさーちでさがした、らいぶ${fmt.kana}${LIVE_SEN_KANA[n]}！`,
          target.kind === 'person' ? live.groupName : undefined,
          `${name}を\n最近好きになった人\n過去のライブもチェックしてる？\nライブ${fmt.text} ${n}選`,
        );
      } else {
        // 読み上げは「{名前}推し必見！ライブ{形式}N選！」まで（画面の3行目「あなたは何本持ってる？」は文字だけ。冒頭を短くして商品の区間を確保する）
        hook(
          `${name}推し必見！ライブ${fmt.text}${n}選！`,
          `${k(name)}おしひっけん！らいぶ${fmt.kana}${LIVE_SEN_KANA[n]}！`,
          target.kind === 'person' ? live.groupName : undefined,
          `${name}推し必見！\nライブ${fmt.text} ${n}選\nあなたは何本持ってる？`,
        );
      }
      const used = new Set<string>();
      picks.forEach((p, i) => {
        const no = i + 1;
        const last = n > 1 && no === n;
        // 「1本目、」「2本目、」…最後は「最後の1本、」（特徴の文の「〜は」と重ねない）
        const head = last ? '最後の1本、' : `${no}本目、`;
        const headKana = last ? 'さいごのいっぽん、' : `${LIVE_ORDINAL_KANA[no]}、`;
        // 作品ならではの特徴（公式ページで確認して掲載リストに登録したもの）を優先。無ければ従来の販売形態の説明
        // v2: 公演の魅力・特典・おすすめ（公式で確認した videoPitches）を優先
        const pitch = v2 ? liveVideoPitchOf(p) : null;
        if (pitch) {
          // 最後は短く「ラスト、」。4公演のときは「N本目、」を読まない（順番は画面の「01/04」。公演の紹介に時間を使う）
          const h = last ? { text: 'ラスト、', kana: 'らすと、' } : n >= 4 ? { text: '', kana: '' } : { text: head, kana: headKana };
          pitchChoices.push({ di: drafts.length, head: h, pitch });
          drafts.push({ key: steps[i], label: p.title, text: `${h.text}${pitch.text}`, kana: `${h.kana}${pitch.kana}`, sub: `${formatLiveReleaseDate(p.releaseDate)}発売` });
          return;
        }
        const feature = liveHighlightOf(p) ?? liveFeatureOf(p, used);
        used.add(feature.kind);
        if (v2) {
          // 上限に近いときの短い形（公演紹介の札がある公演と同じ考え方）: ① 4公演のときは「N本目、」を読まず、最後は「ラスト、」
          // ② 文を短く（確認済みの同じ事実だけ。liveFeatureShortOf）。区間の数・画面は変えない
          const h = last ? { text: 'ラスト、', kana: 'らすと、' } : n >= 4 ? { text: '', kana: '' } : { text: head, kana: headKana };
          const short = liveFeatureShortOf(feature, p);
          featureChoices.push({
            di: drafts.length,
            options: [
              { text: `${h.text}${feature.text}`, kana: `${h.kana}${feature.kana}` },
              ...(short ? [{ text: `${h.text}${short.text}`, kana: `${h.kana}${short.kana}` }] : []),
            ],
          });
        }
        drafts.push({ key: steps[i], label: p.title, text: `${head}${feature.text}`, kana: `${headKana}${feature.kana}`, sub: `${formatLiveReleaseDate(p.releaseDate)}発売` });
      });
      break;
    }
    case 'site_goods_pick': {
      // 冒頭「{名前}推し必見！／チェックしたい推しグッズN選／あなたはいくつ持ってる？」→ 商品ごとに1区間（種類を読む。商品名は画面だけ）→ 締め
      const picks = target.goodsPick?.picks ?? [];
      if (picks.length < GOODS_PICK_MIN || picks.length > GOODS_PICK_MAX) {
        missing.push(`紹介する商品は${GOODS_PICK_MIN}〜${GOODS_PICK_MAX}件です（候補が足りない場合は作れません）`);
        break;
      }
      const n = picks.length;
      hook(
        `${name}推し必見！チェックしたい推しグッズ${n}選！`,
        `${k(name)}おしひっけん！ちぇっくしたいおしぐっず${GOODS_SEN_KANA[n]}！`,
        undefined,
        `${name}推し必見！\nチェックしたい推しグッズ${n}選\nあなたはいくつ持ってる？`,
      );
      // 商品ごとの紹介文（登録した特徴 → 名前＋商品名に明記された語 → 種類。goods-pick/narration.ts）。
      // 全商品の組み合わせで選ぶ（goods-pick/narration-similarity.ts の chooseDistinctNarrations）: 同じ文・片方に含まれる文を続けない
      // （CapCut の字幕漏れの原因）ことを先に、次に種類の名前だけの文を減らし、曲名・作品名・発売年・登録した特徴をできるだけ残す。
      // 尺が24秒を超えるときは読みの長い商品から短い候補に替える（下の goodsChoices）
      const optionLists = picks.map((p) => goodsNarrationOptions(p, goodsWhoOf(p), goodsExtrasOf(p)));
      const chosen = chooseDistinctNarrations(optionLists);
      picks.forEach((p, i) => {
        const no = i + 1;
        const last = n > 1 && no === n;
        // 順番は画面の「01/05」で見せ、読み上げは商品の紹介に使う（5件を24秒に収めるため。最後だけ「最後は、」）
        const head = last ? { text: '最後は、', kana: 'さいごは、' } : { text: '', kana: '' };
        const options = optionLists[i];
        const idx = chosen[i];
        goodsChoices.push({ di: drafts.length, head, options, idx });
        drafts.push({ key: steps[i], label: p.title, text: `${head.text}${options[idx].text}`, kana: `${head.kana}${options[idx].kana}`, sub: p.category });
      });
      break;
    }
    case 'site_goods_discovery': {
      // 冒頭（画面）「{名前}推し／これ全部知ってる？／推しグッズ発見3選」→ 商品ごとに1区間（種類と確認できた特徴を読む。商品名は画面だけ）→ 締め。
      // 「激レア」「入手困難」など確認できないことは言わない
      const picks = target.goodsDiscovery?.picks ?? [];
      if (picks.length !== GOODS_DISCOVERY_COUNT) {
        missing.push(`紹介する商品は${GOODS_DISCOVERY_COUNT}件です（候補が足りない場合は作れません）`);
        break;
      }
      hook(
        `${name}推し、これ全部知ってる？推しグッズ発見3選！`,
        `${k(name)}おし、これぜんぶしってる？おしぐっずはっけんさんせん！`,
        undefined,
        `${name}推し\nこれ全部知ってる？\n推しグッズ発見3選`,
      );
      const heads = [
        { text: 'まずは、', kana: 'まずは、' },
        { text: '次は、', kana: 'つぎは、' },
        { text: '最後は、', kana: 'さいごは、' },
      ];
      // 商品ごとの紹介文（登録した特徴 → 名前＋商品名に明記された語 → 種類。goods-pick/narration.ts）。
      // 読み上げの長さの目安（GOODS_DISCOVERY_SPEECH）に入る、情報の多い文を選ぶ（短すぎると商品の画面の後半が無音、長すぎると次の画面にかかる）。
      // 「激レア」「入手困難」など確認できないことは言わない。3件の組み合わせで選ぶ（chooseDistinctNarrations）:
      // 同じ文は使わない・片方に含まれる文を続けない → 目安の短い方に届く → 種類の名前だけの文を減らす → 情報を残す
      const sec = (kana: string) => estimateSiteSeconds(kana);
      const allLists = picks.map((p) => goodsNarrationOptions(p, goodsWhoOf(p), goodsExtrasOf(p)));
      // 登録した特徴（公式ページで確認した文）は、目安より1秒長くても使う（画面は読み上げに合わせて少し延びる。上限24秒は変えない）。
      // 目安に入る文が無いときは、従来どおり目安を超える長さが一番少ない（短い）文
      const over = (i: number, o: GoodsNarrationOption) => Math.max(0, sec(`${heads[i].kana}${o.kana}`) - (GOODS_DISCOVERY_SPEECH.max + (o.level === 3 ? 1.0 : 0)));
      const chosen = chooseDistinctNarrations(allLists, (i, o) => [over(i, o), sec(`${heads[i].kana}${o.kana}`) >= GOODS_DISCOVERY_SPEECH.min ? 0 : 1]);
      const bodies = chosen.map((j, i) => allLists[i][j]);
      // 同じ紹介文になる商品があれば作らない（同じ文を2回読む台本にしない）。確認できた情報が足りない商品と、その理由を出す
      const dups = duplicateNarrationPairs(bodies);
      if (dups.length > 0) {
        const short = (t: string) => (t.length > 32 ? `${t.slice(0, 32)}…` : t);
        for (const [a, b] of dups) {
          missing.push(
            `${a + 1}件目「${short(picks[a].title)}」と${b + 1}件目「${short(picks[b].title)}」は、` +
              `確認できた情報（登録した商品の特徴・商品名に明記された語・作品データ）で作れる紹介文では区別できず、どちらも「${bodies[a].text}」になります。` +
              'どちらかを別の種類の商品に替えるか、商品の特徴（公式ページで確認した内容）を登録してください',
          );
        }
        break;
      }
      picks.forEach((p, i) => {
        const o = bodies[i];
        drafts.push({ key: steps[i], label: p.title, text: `${heads[i].text}${o.text}`, kana: `${heads[i].kana}${o.kana}`, sub: p.category });
      });
      break;
    }
    case 'oshi-rakuten-supersale-v1': {
      // 冒頭「{名前}推し／{イベント}で何買う？」（下に開催日時）→ ポイントの訴求（条件つき）→ 推しサーチの実画面 → 商品2〜3件 → 締め。
      // イベント名・日時・訴求・条件は公式で確認した設定（target.superSale）だけ。商品ごとの値引き・セール対象は言わない
      const ss = target.superSale;
      const picks = target.goodsPick?.picks ?? [];
      if (!ss) {
        missing.push('開催前・開催中の楽天のキャンペーンの設定がありません（確認済みの設定が無いため作れません）');
        break;
      }
      if (picks.length < SUPERSALE_PICK_MIN || picks.length > SUPERSALE_PICK_MAX) {
        missing.push(`紹介する商品は${SUPERSALE_PICK_MIN}〜${SUPERSALE_PICK_MAX}件です（候補が足りない場合は作れません）`);
        break;
      }
      // 文言はすべて開催中に投稿する動画向け（開催前でも同じ台本。開始の前後で変わらない）
      // 冒頭: 「{名前}推し／推しグッズ買うなら／今がチャンス！」＋帯「{イベント}開催中」「12/11 午前1:59まで」
      hook(`${name}推し、推しグッズ買うなら今がチャンス！`, `${k(name)}おし、おしぐっずかうならいまがちゃんす！`, `${ss.name}開催中\n${ss.badge}`, `${name}推し\n推しグッズ買うなら\n今がチャンス！`);
      const pt = ss.appeal.narration;
      const pl = { text: `今なら${pt.text}`, kana: `いまなら${pt.kana}` };
      drafts.push({ key: 'points', label: ss.appeal.lead, text: pl.text, kana: pl.kana, title: `${ss.appeal.prefix}${ss.appeal.number}${ss.appeal.suffix}`, sub: ss.conditions.join('\n'), note: ss.note });
      const words = superSaleCategoryWords(picks);
      const what = words.length === 2 ? { text: `${words[0].text}や${words[1].text}`, kana: `${words[0].kana}や${words[1].kana}` } : words[0];
      drafts.push({ key: 'search', label: '推しサーチで検索！', text: `推しサーチなら、${what.text}もまとめて探せる！`, kana: `おしさーちなら、${what.kana}もまとめてさがせる！`, title: '推しサーチで検索！', sub: name });
      // 商品ごとの紹介文は推しグッズ発見3選と同じ選び方（登録した特徴 → 名前＋商品名に明記された語 → 種類）。
      // 順番は画面の「01/03」で見せ、読み上げは商品の紹介だけ（形態の言葉だけで終わらないよう、公式で確認した特徴を優先）
      const heads = picks.map(() => ({ text: '', kana: '' }));
      const usedTexts = new Set<string>();
      const productSteps = steps.slice(2);
      picks.forEach((p, i) => {
        const options = goodsNarrationOptions(p, goodsWhoOf(p), goodsExtrasOf(p))
          .filter((o) => !usedTexts.has(o.text))
          .map((o) => ({ text: `${heads[i].text}${o.text}`, kana: `${heads[i].kana}${o.kana}`, body: o.text, level: o.level }));
        // 商品1つ約3秒に収まる文から、情報の多い文を選ぶ（公式で確認した特徴＝level 3 は約3秒まで使う）
        const sec = (o: { kana: string }) => estimateSuperSaleSeconds(o.kana);
        const fits = options.filter((o) => sec(o) <= SUPERSALE_SPEECH.max + (o.level === 3 ? 0.7 : 0));
        const use = fits.find((o) => sec(o) >= SUPERSALE_SPEECH.min) ?? fits[0] ?? options[options.length - 1];
        usedTexts.add(use.body);
        drafts.push({ key: productSteps[i], label: p.title, text: use.text, kana: use.kana, sub: p.category });
      });
      break;
    }
  }
  if (missing.length > 0) return { ok: false, missing };

  const cta = siteCtaOf(templateId, opts.cta, target.sale, target.liveHistory, target.superSale);
  if (!cta) return { ok: false, missing: [isSaleSiteTemplateId(templateId) ? '締めの言葉はセールの設定の文です（台本を作り直してください）' : '締めの言葉を選んでください'] };
  const keyword = cta.sub
    ? cta.sub
    : spec.feature
    ? `サイトで\n「${spec.feature}」`
    : templateId === 'site_work_cast_search'
      ? `検索ワード：${target.work!.from.name}`
      : templateId === 'site_three_person_search'
        ? '検索ワード：推しの名前'
        : templateId === 'site_vod_service_search'
          ? `トップページ「配信サービスから探す」`
          : `検索ワード：${name}`;
  drafts.push({ key: 'cta', text: cta.text, kana: cta.kana, title: cta.title, sub: keyword });
  // D案の実画面型: 4公演などで上限（32秒）に近いとき（実際の音声の長さの違いに1秒の余裕を残す）だけ、冒頭の読み上げから
  // 「推しサーチで探した、」を外す（問いかけと N選は残す。画面の文字は同じ）
  if (isLiveHistoryTemplateId(templateId) && target.liveHistory?.layout === 'screen' && drafts[0]?.key === 'hook') {
    const kindOf = (d: Draft): SiteSegmentKind => (d.key === 'hook' ? 'hook' : d.key === 'cta' ? 'cta' : 'step');
    const total = () => allocateSiteSlots(drafts.map((d) => ({ kind: kindOf(d) })), drafts, templateId).reduce((a, b) => a + b, 0);
    if (total() > siteMaxSecondsFor(templateId) - 1 + 1e-9) {
      drafts[0] = { ...drafts[0], text: drafts[0].text.replace('推しサーチで探した、', ''), kana: drafts[0].kana.replace('おしさーちでさがした、', '') };
    }
    // v2: まだ上限に近ければ、読みの長い公演から短い文（おすすめを外す。事実は残す）に替える
    for (const c of [...pitchChoices].sort((a, b) => estimateSiteSeconds(drafts[b.di].kana) - estimateSiteSeconds(drafts[a.di].kana))) {
      if (total() <= siteMaxSecondsFor(templateId) - 1 + 1e-9) break;
      drafts[c.di] = { ...drafts[c.di], text: `${c.head.text}${c.pitch.short.text}`, kana: `${c.head.kana}${c.pitch.short.kana}` };
    }
    // v2: 公演紹介の登録が無い公演も、まだ上限に近ければ短い形に替える（M!LK・Snow Man・SixTONES は上限に届かず従来どおり）。
    // ① 順番の読み（「N本目、」）は全公演そろえて替える（途中の公演だけ読まない形にしない） ② それでも近ければ読みの長い公演から文を短く
    if (featureChoices.length > 0 && total() > siteMaxSecondsFor(templateId) - 1 + 1e-9) {
      for (const c of featureChoices) drafts[c.di] = { ...drafts[c.di], text: c.options[0].text, kana: c.options[0].kana };
      for (const c of [...featureChoices].sort((a, b) => estimateSiteSeconds(drafts[b.di].kana) - estimateSiteSeconds(drafts[a.di].kana))) {
        if (total() <= siteMaxSecondsFor(templateId) - 1 + 1e-9) break;
        const o = c.options[1];
        if (o) drafts[c.di] = { ...drafts[c.di], text: o.text, kana: o.kana };
      }
    }
  }
  // 推しグッズ5選: 音声なしの見積もりが上限（SITE_MAX_SECONDS）を超えるときだけ、読みの長い商品から順に短い候補（名前・商品名の語を外す）に替える
  if (goodsChoices.length > 0) {
    const kindOf = (d: Draft): SiteSegmentKind => (d.key === 'hook' ? 'hook' : d.key === 'cta' ? 'cta' : 'step');
    const total = () => allocateSiteSlots(drafts.map((d) => ({ kind: kindOf(d) })), drafts, templateId).reduce((a, b) => a + b, 0);
    while (total() > siteMaxSecondsFor(templateId) + 1e-9) {
      // 替える順（情報が減らない替え方から）: 名前を外す・同じ情報量の短い文（例「目黒蓮出演の映画」）→ 情報量が1段下がる文 →
      // 種類の名前だけにするのは最後。同じなら読みの長い商品から
      // 次の候補は、前後の商品の今の文と似ておらず、他の商品と同じ文でない最初の短い候補（無ければ従来どおり1つ次の候補）
      const nextIdx = (x: (typeof goodsChoices)[number]) => {
        const pos = goodsChoices.indexOf(x);
        const neighbors = [goodsChoices[pos - 1], goodsChoices[pos + 1]].filter((y) => !!y).map((y) => y.options[y.idx]);
        const otherTexts = goodsChoices.filter((y) => y !== x).map((y) => y.options[y.idx].text);
        for (let j = x.idx + 1; j < x.options.length; j++) {
          const o = x.options[j];
          if (!otherTexts.includes(o.text) && !neighbors.some((y) => isSimilarNarration(o, y))) return j;
        }
        return x.idx + 1;
      };
      const cost = (x: (typeof goodsChoices)[number]) => {
        const cur = x.options[x.idx];
        const next = x.options[nextIdx(x)];
        if (next.level === 1 && !next.who) return 100 + (3 - cur.level);
        if (cur.who && !next.who && next.level === cur.level) return 0;
        return next.level === cur.level ? 1 : 10 * (cur.level - next.level);
      };
      const c = goodsChoices
        .filter((x) => x.idx < x.options.length - 1)
        .sort((a, b) => cost(a) - cost(b) || estimateSiteSeconds(drafts[b.di].kana) - estimateSiteSeconds(drafts[a.di].kana))[0];
      if (!c) break;
      c.idx = nextIdx(c);
      drafts[c.di] = { ...drafts[c.di], text: `${c.head.text}${c.options[c.idx].text}`, kana: `${c.head.kana}${c.options[c.idx].kana}` };
    }
  }

  // 区間の ID・順番は 冒頭 → 手順 → 締め（oshi-video-maker の parseSiteInput と同じ）
  const expected = ['hook', ...steps, 'cta'];
  if (drafts.length !== expected.length || drafts.some((d, i) => d.key !== expected[i])) return { ok: false, missing: ['台本の構成がテンプレートの手順と合いません'] };
  let n = 0;
  const segments: SiteSegment[] = [];
  const lines: SiteLine[] = [];
  drafts.forEach((d, i) => {
    const id = `${String(i + 1).padStart(2, '0')}-${d.key}`;
    const kind: SiteSegmentKind = d.key === 'hook' ? 'hook' : d.key === 'cta' ? 'cta' : 'step';
    const label = kind === 'step' && d.label ? (templateId === 'site_live_search_demo' ? d.label : `${circled[n++] ?? ''} ${d.label}`.trim()) : undefined;
    segments.push({ id, kind, ...(kind === 'step' ? { step: d.key as SiteStep } : {}), slotSeconds: 0, ...(label ? { label } : {}), ...(d.title ? { title: d.title } : {}), ...(d.sub ? { sub: d.sub } : {}), ...(d.note ? { note: d.note } : {}) });
    lines.push({ id, text: d.text, kana: d.kana });
  });
  const slots = allocateSiteSlots(segments, lines, templateId);
  segments.forEach((s, i) => (s.slotSeconds = slots[i]));
  const totalSeconds = Math.round(slots.reduce((a, b) => a + b, 0) * 10) / 10;
  const titleName = isSaleSiteTemplateId(templateId)
    ? name
    : templateId === 'site_vod_service_search' ? `${target.provider!.name}・${name}` : templateId === 'site_work_cast_search' ? target.work!.title : templateId === 'site_three_person_search' ? (target.persons ?? []).map((p) => p.name).join('・') : name;
  // 歴代ライブ映像紹介の冒頭の文には名前が入っているため、動画タイトルは「{名前}推しの歴代ライブ映像N選」
  const title = (isSuperSaleTemplateId(templateId) ? `${name}推し、推しグッズ買うなら今がチャンス！${target.superSale?.name ?? ''}開催中` : isLiveHistoryTemplateId(templateId) ? (target.liveHistory?.screenStyle === 2 ? `最近${name}を好きになった人へ｜絶対チェックしたいライブ${steps.length}選（${liveFormatsLabel(target.liveHistory?.picks ?? []).text}）` : `${name}推し必見！ライブ${liveFormatsLabel(target.liveHistory?.picks ?? []).text} ${steps.length}選`) : isGoodsPickTemplateId(templateId) ? `${name}推し必見！チェックしたい推しグッズ${steps.length}選` : isGoodsDiscoveryTemplateId(templateId) ? `${name}推し、これ全部知ってる？推しグッズ発見${steps.length}選` : `${drafts[0].text}｜${titleName}`).slice(0, 80);
  return { ok: true, segments, lines, title, unresolved: [...unresolved], links: buildSiteLinks(templateId, target), totalSeconds };
}

/** 楽天スーパーSALE の「推しサーチなら、〇〇や〇〇など」に入れる種類の言葉（実際に紹介する商品の種類だけ。登録の無い種類は言わない） */
const SUPERSALE_CATEGORY_WORD: Record<GoodsCategory, { text: string; kana: string }> = {
  'ライブDVD・Blu-ray': { text: 'ライブ映像', kana: 'らいぶえいぞう' },
  'CD・アルバム': { text: 'CD', kana: 'しーでぃー' },
  '映像作品（DVD・Blu-ray）': { text: '出演作品のDVD', kana: 'しゅつえんさくひんのでぃーぶいでぃー' },
  写真集: { text: '写真集', kana: 'しゃしんしゅう' },
  カレンダー: { text: 'カレンダー', kana: 'かれんだー' },
  '書籍・雑誌': { text: '雑誌・書籍', kana: 'ざっし、しょせき' },
  関連グッズ: { text: 'グッズ', kana: 'ぐっず' },
};
/** 紹介する商品の種類の言葉（紹介順・重複なし・最大2つ）。ライブ映像が2件以上なら「歴代ライブ映像」 */
export function superSaleCategoryWords(picks: ReadonlyArray<Pick<GoodsPickItem, 'category'>>): Array<{ text: string; kana: string }> {
  const out: Array<{ text: string; kana: string }> = [];
  const lives = picks.filter((p) => p.category === 'ライブDVD・Blu-ray').length;
  for (const p of picks) {
    const w = p.category === 'ライブDVD・Blu-ray' && lives >= 2 ? { text: '歴代ライブ映像', kana: 'れきだいらいぶえいぞう' } : SUPERSALE_CATEGORY_WORD[p.category];
    if (w && !out.some((x) => x.text === w.text)) out.push(w);
  }
  return out.slice(0, 2);
}

/** 操作の区間の最短の長さ（読みが短くても画面を読める長さ。これ以上の待ち時間は作らない） */
export const SITE_STEP_MIN_SECONDS = 2.6;
/**
 * 実画面を読む時間が必要な区間だけ、最短の長さを延ばす（B1 の出演作品は作品名が読める速さで送る、
 * B2 のメンバー一覧は全員を見せてから紹介するメンバーをタップする）
 */
export const SITE_STEP_MIN_BY_TEMPLATE: Partial<Record<SiteTemplateId, Partial<Record<SiteStep, number>>>> = {
  site_person_search: { works: 3.4 },
  site_group_member_search: { members: 3.6 },
};
/** 合計がこれより短いときだけ、操作の区間を3秒まで延ばす（目安15〜20秒） */
export const SITE_MIN_TOTAL_SECONDS = 15;

/**
 * 期間限定セールのリールの区間の長さ（音声なし・秒。冒頭 → 手順 → 締め）。依頼の構成どおり
 * 冒頭は全テンプレート共通で 0〜1.5 大きなセール名・1.5〜3.5 テンプレートごとの一言（音声なしの動画はこの長さのまま。
 * CapCut 音声付きは読み上げが収まらなければ Worker が画面を延ばす）。そのあと
 * A 3.5〜6.5 検索・6.5〜10.5 関連商品・10.5〜14.5 ライブ映像・14.5〜17.5 締め（17.5秒）
 * B 3.5〜7.5 コーナー・7.5〜11.5 一覧・11.5〜15.5 DVD/BD・15.5〜19.5 締め（19.5秒）
 * C 3.5〜6.5 診断画面・6.5〜10.5 推し・10.5〜14.5 用途と予算・14.5〜17.5 結果・17.5〜20.5 締め（20.5秒）
 * 操作の区間・締めは読みの見積もりが長い区間だけ延ばす（早送り・途中切れはしない）
 */
export const SALE_SITE_TIMING: Record<SaleSiteTemplateId, number[]> = {
  site_bf_goods: [1.5, 2, 3, 4, 4, 3],
  site_bf_live: [1.5, 2, 4, 4, 4, 4],
  site_bf_shopping: [1.5, 2, 3, 4, 4, 3, 3],
};

/**
 * 歴代ライブ映像紹介の区間の長さ（音声なし・秒）: 読みの見積もり + 余白。冒頭は3行を読める3.2〜5.5秒、
 * 公演の区間は作品名・発売日を読める3.0秒以上、締めは3.0秒以上（4公演で約20秒・24秒まで）
 */
export const LIVE_HISTORY_TIMING = { hookMin: 3.2, hookMax: 5.5, stepMin: 3.0, ctaMin: 3.0 } as const;
/**
 * 実画面型（LIVE_HISTORY_LAYOUT = screen・2026-12-05）の区間の長さ: 冒頭は問いかけ＋推しサーチの検索演出で6〜8.5秒、
 * 公演は商品カードを読める5〜7秒（1公演5〜7秒の指定）、締め3秒以上。3公演で約27〜30秒・4公演でも32秒まで
 */
export const LIVE_HISTORY_SCREEN_TIMING = { hookMin: 6.0, hookMax: 8.5, stepMin: 5.0, stepMax: 7.0, ctaMin: 3.0 } as const;
/**
 * 実画面型 v2（LIVE_HISTORY_SCREEN_STYLE = 2）: 冒頭は約4〜5秒で最初の公演へ（短い問いかけ＋検索演出）。短くした分は公演の紹介へ
 * （前半ジャケット画像を大きく・後半商品カード全体。1公演5.5〜8秒）。締め3秒以上
 */
export const LIVE_HISTORY_SCREEN_V2_TIMING = { hookMin: 4.0, hookMax: 5.6, stepMin: 5.0, stepMax: 8.0, ctaMin: 3.0 } as const;
/**
 * 実画面型 v2 の読み上げの見積もりの倍率。CapCut の実際の読み上げは estimateSiteSeconds（8音/秒）の約1.2倍の長さ
 * （2026-12-05 M!LK の CapCut 音声で確認: 冒頭1.14・公演1.18〜1.25倍）。台本の長さ・区間の配分はこの倍率で見積もり、32秒に収める
 */
export const LIVE_HISTORY_V2_CAPCUT_FACTOR = 1.25;
/** 推しグッズ5選の区間の長さ（音声なし・秒）: 商品は1つ2.8秒以上（5件でも24秒に収める）・冒頭3.2〜5.0秒・締め3.0秒以上 */
export const GOODS_PICK_TIMING = { hookMin: 3.2, hookMax: 5.0, stepMin: 2.8, ctaMin: 3.0 } as const;
/**
 * 推しグッズ発見3選の商品の読み上げの長さの目安（秒・1.2倍の見積もり）。商品の画面 3.6秒・声は0.15秒後から → 読み終わり後の余白 0.5〜1.0秒
 */
export const GOODS_DISCOVERY_SPEECH = { min: 2.45, max: 2.95 } as const;
/** 推しグッズ発見3選の読み上げで補う名前（確認できる関連だけ。無ければ null） */
export function goodsDiscoveryWhoOf(p: Pick<GoodsPickItem, 'relation' | 'member' | 'creditGroup'>, target: Pick<SiteTarget, 'kind' | 'name'>): string | null {
  if (p.member) return p.member;
  // グループの作品: 根拠のグループが対象と違う（以前の所属グループ等）ときは、そのグループ名で紹介する（対象のグループの作品と言わない）
  if (p.relation === 'グループの作品' && target.kind === 'group') return p.creditGroup && p.creditGroup !== target.name ? p.creditGroup : target.name;
  if (p.relation === '本人名入り' && target.kind === 'person') return target.name;
  return null;
}
/** 推しグッズ発見3選の区間の長さ（音声なし・秒）: 商品は3件なので1つ3.6秒以上（画像・商品名を読める長さ）、冒頭3.4〜4.6秒、締め3.6秒以上（約18〜20秒） */
export const GOODS_DISCOVERY_TIMING = { hookMin: 3.4, hookMax: 4.6, stepMin: 3.6, ctaMin: 3.6 } as const;

/**
 * 楽天スーパーSALE の区間の長さ（音声なし・秒）: 冒頭2.6〜3.4秒・ポイント3.0秒以上（条件を読める長さ）・実画面3.0秒以上・
 * 商品は1つ3.2秒以上（商品名を読める長さ）・締め3.6秒以上（期限・推しサーチ・誘導を読める長さ）。読みが長い区間だけ延ばす
 */
export const SUPERSALE_TIMING = { hookMin: 2.8, hookMax: 3.6, pointsMin: 3.0, searchMin: 3.0, stepMin: 2.9, ctaMin: 3.8 } as const;
/**
 * 楽天スーパーSALE の読み上げの見積もり（CapCut 1.2倍相当 約9音/秒。macOS の読み上げでの代替確認は約8.4音/秒）。
 * 音声付きの生成では実際の音声の長さで画面を決める（読み上げが収まらない区間は Worker が画面を延ばす。途中で切らない）
 */
export const SUPERSALE_MORA_PER_SECOND = 9;
export const estimateSuperSaleSeconds = (kana: string) => Math.round((countFollowMora(kana) / SUPERSALE_MORA_PER_SECOND) * 100) / 100;
/** 商品1つの読み上げの目安（秒・上の見積もり）。区間は読み上げ + 0.5秒（最短 2.9秒） */
export const SUPERSALE_SPEECH = { min: 1.6, max: 2.4 } as const;

/**
 * 区間の長さ（音声なし）: 読みの見積もり + 余白0.6秒。冒頭は2.6〜3.4秒、操作は2.6秒以上（画面を見せる）、締めは2.8秒以上。
 * 合計が15秒に満たないときだけ、操作の区間を順に3秒まで延ばす（読み終わったあとの無駄な待ち時間を作らない）
 */
export function allocateSiteSlots(segments: Pick<SiteSegment, 'kind' | 'step'>[], lines: Pick<SiteLine, 'kana'>[], templateId?: SiteTemplateId): number[] {
  const mins = templateId ? SITE_STEP_MIN_BY_TEMPLATE[templateId] ?? {} : {};
  const r = (v: number) => Math.round(v * 10) / 10;
  if (templateId && isSaleSiteTemplateId(templateId)) {
    const fixed = SALE_SITE_TIMING[templateId];
    return segments.map((s, i) => {
      const est = estimateSiteSeconds(lines[i]?.kana ?? '');
      const base = fixed[i] ?? SITE_STEP_MIN_SECONDS;
      // 冒頭の2区間は構成どおりの長さ（音声なしの見積もりでは延ばさない）
      if (s.kind === 'hook' || s.step === 'intro') return base;
      return r(Math.min(6, Math.max(base, est + 0.6)));
    });
  }
  if (templateId && isSuperSaleTemplateId(templateId)) {
    const t = SUPERSALE_TIMING;
    return segments.map((s, i) => {
      const est = estimateSuperSaleSeconds(lines[i]?.kana ?? '');
      if (s.kind === 'hook') return r(Math.min(t.hookMax, Math.max(t.hookMin, est + 0.4)));
      if (s.kind === 'cta') return r(Math.max(t.ctaMin, est + 0.6));
      const min = s.step === 'points' ? t.pointsMin : s.step === 'search' ? t.searchMin : t.stepMin;
      return r(Math.min(6, Math.max(min, est + 0.5)));
    });
  }
  // D案の実画面型（LIVE_HISTORY_LAYOUT = screen）: 冒頭の検索演出・公演ごとの商品カードを見せる長さ（LIVE_HISTORY_SCREEN_TIMING）
  if (templateId && isLiveHistoryTemplateId(templateId) && LIVE_HISTORY_LAYOUT === 'screen') {
    const t = LIVE_HISTORY_SCREEN_STYLE === 2 ? LIVE_HISTORY_SCREEN_V2_TIMING : LIVE_HISTORY_SCREEN_TIMING;
    const factor = LIVE_HISTORY_SCREEN_STYLE === 2 ? LIVE_HISTORY_V2_CAPCUT_FACTOR : 1;
    return segments.map((s, i) => {
      const est = estimateSiteSeconds(lines[i]?.kana ?? '') * factor;
      if (s.kind === 'hook') return r(Math.min(t.hookMax, Math.max(t.hookMin, est + 0.5)));
      if (s.kind === 'cta') return r(Math.max(t.ctaMin, est + 0.6));
      return r(Math.min(t.stepMax, Math.max(t.stepMin, est + 0.8)));
    });
  }
  if (templateId && (isLiveHistoryTemplateId(templateId) || isGoodsTemplateId(templateId))) {
    const t = isGoodsPickTemplateId(templateId) ? GOODS_PICK_TIMING : isGoodsDiscoveryTemplateId(templateId) ? GOODS_DISCOVERY_TIMING : LIVE_HISTORY_TIMING;
    return segments.map((s, i) => {
      const est = estimateSiteSeconds(lines[i]?.kana ?? '');
      if (s.kind === 'hook') return r(Math.min(t.hookMax, Math.max(t.hookMin, est + 0.4)));
      if (s.kind === 'cta') return r(Math.max(t.ctaMin, est + 0.6));
      return r(Math.min(6, Math.max(t.stepMin, est + 0.6)));
    });
  }
  const slots = segments.map((s, i) => {
    const est = estimateSiteSeconds(lines[i]?.kana ?? '');
    if (s.kind === 'hook') return r(Math.min(3.4, Math.max(2.6, est + 0.4)));
    if (s.kind === 'cta') return r(Math.max(2.8, est + 0.6));
    return r(Math.min(6, Math.max((s.step && mins[s.step]) || SITE_STEP_MIN_SECONDS, est + 0.6)));
  });
  let short = r(SITE_MIN_TOTAL_SECONDS - slots.reduce((a, b) => a + b, 0));
  for (let i = 0; i < slots.length && short > 0; i++) {
    if (segments[i].kind !== 'step' || slots[i] >= 3) continue;
    const add = Math.min(short, r(3 - slots[i]));
    slots[i] = r(slots[i] + add);
    short = r(short - add);
  }
  return slots;
}

/** 台本の確認（読みの見積もりが区間に収まるか・合計の長さ） */
export function checkSiteLines(segments: SiteSegment[], lines: SiteLine[], templateId?: SiteTemplateId): { total: number; overlong: string[]; tooLong: boolean } {
  const slots = allocateSiteSlots(segments, lines, templateId);
  const total = Math.round(slots.reduce((a, b) => a + b, 0) * 10) / 10;
  const est = templateId && isSuperSaleTemplateId(templateId) ? estimateSuperSaleSeconds : estimateSiteSeconds;
  const overlong = lines.filter((l, i) => est(l.kana) > slots[i]).map((l) => l.id);
  return { total, overlong, tooLong: total > siteMaxSecondsFor(templateId) };
}

/** Instagram 投稿文の案（URLは本文に入れない。リンクはプロフィールから） */
export function buildSiteCaption(opts: { templateId: SiteTemplateId; title: string; target: SiteTarget; cta: SiteCtaKey }): string {
  const spec = SITE_TEMPLATE_SPECS[opts.templateId];
  if (isSaleSiteTemplateId(opts.templateId)) return buildSaleCaption(opts.templateId, opts.title, opts.target);
  if (isLiveHistoryTemplateId(opts.templateId)) return buildLiveHistoryCaption(opts.title, opts.target);
  if (isGoodsPickTemplateId(opts.templateId)) return buildGoodsPickCaption(opts.title, opts.target);
  if (isGoodsDiscoveryTemplateId(opts.templateId)) return buildGoodsDiscoveryCaption(opts.title, opts.target);
  if (isSuperSaleTemplateId(opts.templateId)) return buildSuperSaleCaption(opts.title, opts.target);
  const what = spec.feature ? `推しサーチの「${spec.feature}」を実際に使ってみました。` : '推しサーチで実際に検索してみました。';
  const tags = ['#推しサーチ', '#推し活', ...(opts.target.kind === 'group' || opts.templateId === 'site_group_member_search' ? [`#${opts.target.name.replace(/[\s!！&＆・/]/g, '')}`] : [])].join(' ');
  return `${opts.title}\n\n${what}\n${siteCtaOf(opts.templateId, opts.cta)?.text ?? ''}\n\n${tags}`;
}

/**
 * 期間限定セールのリールの Instagram 投稿文案（先頭に PR 表記。URLは本文に入れない）。
 * 日時はセールの設定（公式ページで確認した日時）だけ。参加条件・ポイント・割引は書かず、楽天の公式ページで確認するよう案内する
 */
export function buildSaleCaption(templateId: SaleSiteTemplateId, title: string, target: SiteTarget): string {
  const sale = target.sale;
  const cta = sale ? siteCtaOf(templateId, 'sale', sale) : null;
  const period = sale ? `${sale.name}：${formatJstRange(sale.startsAt, sale.endsAt)}（日本時間）` : '';
  const what =
    templateId === 'site_bf_shopping'
      ? '推しサーチの「推し活お買い物診断」で、予算5,000円までの推し活アイテムを探してみました。'
      : templateId === 'site_bf_live'
        ? `推しサーチで、${target.live?.groupName ?? target.name}の過去のライブ映像（DVD・Blu-ray）を探してみました。`
        : `推しサーチで「${target.name}」の写真集・CD・ライブ映像を探してみました。`;
  const tagName = target.kind === 'group' ? target.name : target.live?.groupName ?? null;
  const tags = ['#PR', '#推しサーチ', '#推し活', '#ブラックフライデー', ...(tagName ? [`#${tagName.replace(/[\s!！&＆・/]/g, '')}`] : [])].join(' ');
  return [
    sale?.prLabel ?? 'PR',
    '',
    title,
    '',
    what,
    cta ? cta.text : '',
    '',
    period,
    '価格・在庫・特典・参加条件は楽天の商品ページ・公式ページでご確認ください。',
    '推しサーチはプロフィールのリンクから。',
    '',
    tags,
  ]
    .filter((l, i, a) => !(l === '' && a[i - 1] === ''))
    .join('\n');
}

/**
 * ライブDVD・Blu-ray紹介の Instagram 投稿文案（先頭に PR 表記。URLは本文に入れない）。
 * 商品名・発売日・販売形態（掲載リストと商品データで確認済みの値）だけを書く。価格・セール・割引・ポイント・特典の内容は書かない
 */
export function buildLiveHistoryCaption(title: string, target: SiteTarget): string {
  const lh = target.liveHistory;
  const groupName = target.live?.groupName ?? target.name;
  const picks = lh?.picks ?? [];
  const fmt = liveFormatsLabel(picks);
  const tagName = target.kind === 'group' ? target.name : target.live?.groupName ?? null;
  // グループ名のタグ: 従来どおり空白・! & ・ / を詰める。それでもタグに使えない文字（＝ : 等）が残る名前はタグにしない（別の名前のタグを作らない）
  const tagText = tagName ? tagName.replace(/[\s!！&＆・/]/g, '') : '';
  const tags = ['#PR', '#推しサーチ', '#推し活', '#ライブDVD', '#ライブBlu-ray', ...(tagText && /^[\p{L}\p{N}\p{M}_]+$/u.test(tagText) ? [`#${tagText}`] : [])].join(' ');
  return [
    lh?.prLabel ?? LIVE_HISTORY_PR_LABEL,
    '',
    title,
    '',
    `${groupName}のライブ${fmt.text}を、発売日の古い順に${picks.length}つ紹介します。`,
    ...picks.flatMap((p, i) => [`${liveOrderLabel(i + 1, picks.length)} ${p.title}（${formatLiveReleaseDate(p.releaseDate)}発売）`, `　${p.items.map(liveItemLabel).join('／')}`]),
    '',
    liveHistoryCta(fmt).text.replace('、推しサーチでチェック！', '、推しサーチで商品・購入先をチェック！'),
    '価格・在庫・特典は楽天の商品ページでご確認ください。',
    '推しサーチはプロフィールのリンクから。',
    '',
    tags,
  ]
    .filter((l, i, a) => !(l === '' && a[i - 1] === ''))
    .join('\n');
}

/**
 * 推しグッズ5選の Instagram 投稿文案（先頭に PR 表記。URLは本文に入れない）。商品名・種類（と確認できた発売日・販売形態）だけ。価格・セールは書かない
 */
export function buildGoodsPickCaption(title: string, target: SiteTarget): string {
  const g = target.goodsPick;
  const picks = g?.picks ?? [];
  const tag = target.name.replace(/[\s!！&＆・/]/g, '');
  return [
    g?.prLabel ?? LIVE_HISTORY_PR_LABEL,
    '',
    title,
    '',
    `${target.name}推しにチェックしてほしい推しグッズを${picks.length}つ紹介します。`,
    ...picks.map((p, i) => `${liveOrderLabel(i + 1, picks.length)}【${p.category}】${p.title}${p.releaseDate ? `（${formatLiveReleaseDate(p.releaseDate)}発売）` : ''}${p.edition ? ` ${p.edition}` : ''}`),
    '',
    GOODS_PICK_CTA.text,
    '価格・在庫・特典は楽天の商品ページでご確認ください。',
    '推しサーチはプロフィールのリンクから。',
    '',
    ['#PR', '#推しサーチ', '#推し活', '#推しグッズ', ...(tag ? [`#${tag}`] : [])].join(' '),
  ]
    .filter((l, i, a) => !(l === '' && a[i - 1] === ''))
    .join('\n');
}

/**
 * 推しグッズ発見3選の Instagram 投稿文案（先頭に PR 表記。URLは本文に入れない）。商品名・種類・確認できた特徴だけ。
 * 価格・セール・「激レア」「入手困難」など確認できないことは書かない
 */
export function buildGoodsDiscoveryCaption(title: string, target: SiteTarget): string {
  const g = target.goodsDiscovery;
  const picks = g?.picks ?? [];
  const tag = target.name.replace(/[\s!！&＆・/]/g, '');
  return [
    g?.prLabel ?? LIVE_HISTORY_PR_LABEL,
    '',
    title,
    '',
    `${target.name}推しに、あらためてチェックしてほしい推しグッズを${picks.length}つ紹介します。`,
    ...picks.map((p, i) => `${liveOrderLabel(i + 1, picks.length)}【${p.category}】${p.title}${p.releaseDate ? `（${formatLiveReleaseDate(p.releaseDate)}発売）` : ''}${p.edition ? ` ${p.edition}` : p.feature ? ` ${p.feature}` : ''}`),
    '',
    GOODS_DISCOVERY_CTA.text,
    '価格・在庫・特典は楽天の商品ページでご確認ください。',
    '推しサーチはプロフィールのリンクから。',
    '',
    ['#PR', '#推しサーチ', '#推し活', '#推しグッズ', ...(tag ? [`#${tag}`] : [])].join(' '),
  ]
    .filter((l, i, a) => !(l === '' && a[i - 1] === ''))
    .join('\n');
}

/**
 * 楽天スーパーSALE 推し活商品紹介の Instagram 投稿文案。先頭に PR 表記、開催期間・条件（公式で確認した設定）、紹介した商品の種類、
 * プロフィールのリンクへの誘導、「すべての商品がセール価格になるわけではない」注記。商品ごとの値引き・価格は書かない
 */
export function buildSuperSaleCaption(title: string, target: SiteTarget): string {
  const ss = target.superSale;
  const picks = target.goodsPick?.picks ?? [];
  const tag = target.name.replace(/[\s!！&＆・/]/g, '');
  const words = superSaleCategoryWords(picks).map((w) => w.text);
  if (!ss) return '';
  return [
    '【PR・アフィリエイト広告を含みます】',
    '',
    `${target.name}推し、${ss.name}開催中！❤️`,
    '',
    `${ss.appeal.lead}で${ss.appeal.prefix}${ss.appeal.number}${ss.appeal.suffix}！`,
    '',
    `推しサーチなら、${target.name}の${words.join('や')}などをまとめて探せます🔍`,
    // 商品名の宣伝の【…】・「(特典なし)」は外す（確認できない先着特典等を書かない。動画の表示と同じ）
    ...picks.map((p) => `・【${p.category}】${superSaleDisplayTitle(p.title)}`),
    '',
    'まだ持っていない推しグッズを、この機会にチェックしてみてください！',
    '',
    '開催期間：',
    `${ss.periodLabel}（日本時間）`,
    '',
    'プロフィールのリンクから推しサーチへ🔗',
    '',
    ...ss.captionNotes,
    '',
    [...(tag ? [`#${tag}`] : []), ...ss.hashtags, '#推し活', '#推しサーチ', '#PR'].join(' '),
  ]
    .filter((l, i, a) => !(l === '' && a[i - 1] === ''))
    .join('\n');
}

/** 投稿文・動画に出す商品名（表示だけ）: 宣伝の【…】・「(特典なし)」を外す（oshi-video-maker の goodsDisplayTitle と同じ） */
export function superSaleDisplayTitle(title: string): string {
  const t = title.replace(/【[^】]*】/g, ' ').replace(/[(（]\s*特典なし\s*[)）]/g, ' ').replace(/\s+/g, ' ').trim();
  return t || title;
}

/** 「11/19 20:00〜11/25 1:59」（+9時間固定で計算＝実行環境のTZに依存しない） */
export function formatJstRange(startsAt: string, endsAt: string): string {
  const f = (iso: string) => {
    const d = new Date(Date.parse(iso) + 9 * 3600 * 1000);
    return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  };
  return `${f(startsAt)}〜${f(endsAt)}`;
}
