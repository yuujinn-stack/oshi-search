// セール告知ストーリーズ（/admin/sale-story）のイベント設定・テンプレート定義（純粋なデータ。'use client' からも import 可）。
//
// - 静止画 1枚（1080×1920 PNG）で「セール開催中 → 推しの商品 → 推しサーチで探せる → リンクスタンプ」まで完結させる。
// - 動画生成（/admin/video-maker）・既存のストーリーズ作成（/admin/story-maker）とは別機能。描画・PNG書き出し・商品画像の取得の仕組みだけを再利用する。
// - イベントの日時・公式URLはトップの特設コーナー（src/lib/sale-corner/config.ts の SALE_CORNERS）を参照する（同じ情報を二重に持たない）。
//   次回のイベントは SALE_CORNERS に追加すれば、この画面のイベント選択にも出る。SALE_CORNERS に無いイベント（お買い物マラソン等）は
//   GENERIC_EVENTS の雛形を選び、セール名称・日時を画面で入力する。
// - 書いてよい内容：セール名・期間（公式で確認したもの）・推しサーチで探せること。
//   価格・割引率・「全品」「半額」などのセール対象の断定は書かない（推しサーチではセール対象・価格を確認していない）。

import { SALE_CORNERS } from '@/lib/sale-corner/config';

export const SALE_STORY_W = 1080;
export const SALE_STORY_H = 1920;
/** Instagram の上部UI（進行バー・アカウント名）。ここより上に文字・商品を置かない */
export const SALE_STORY_SAFE_TOP = 250;
/** Instagram の返信欄。ここより下に文字・商品を置かない */
export const SALE_STORY_SAFE_BOTTOM = 1650;
/** リンクスタンプを置く余白（Instagram アプリで実物を置く。画像には何も描かない） */
export const SALE_STORY_STICKER = { top: 1478, bottom: 1636 } as const;
/** 左右の余白 */
export const SALE_STORY_SIDE = 72;

export const SALE_STORY_PRODUCTS_MIN = 3;
export const SALE_STORY_PRODUCTS_MAX = 5;
export const SALE_STORY_PRODUCTS_DEFAULT = 4;

export const SALE_STORY_SITE_ORIGIN = 'https://oshi-search.jp';
export const SALE_STORY_SITE_NAME = '推しサーチ';
export const SALE_STORY_SITE_HOST = 'oshi-search.jp';

// ── 配色 ────────────────────────────────────────────────────

export interface SaleStoryPalette {
  /** メインの色（楽天スーパーSALE は赤） */
  primary: string;
  /** 濃い色（背景のグラデーション・文字の影） */
  deep: string;
  /** 装飾の色（ゴールド） */
  accent: string;
  /** 装飾の明るい色 */
  accentLight: string;
  /** 明るい背景（白・クリーム） */
  paper: string;
  /** 明るい背景の上の文字 */
  ink: string;
}

export type SalePaletteId = 'red-gold' | 'black-gold' | 'crimson-gold' | 'orange-gold' | 'pink-white';

export const SALE_PALETTES: Record<SalePaletteId, { label: string; palette: SaleStoryPalette }> = {
  'red-gold': { label: '赤・白・ゴールド（楽天スーパーSALE）', palette: { primary: '#D7101C', deep: '#7E0710', accent: '#D9AE4E', accentLight: '#F7E2A6', paper: '#FFF9F0', ink: '#2A0A0C' } },
  'crimson-gold': { label: '深紅・ゴールド（楽天大感謝祭）', palette: { primary: '#A80F2A', deep: '#4E0614', accent: '#D4A64A', accentLight: '#F3DDA0', paper: '#FFF8EE', ink: '#2A0710' } },
  'orange-gold': { label: '朱色・ゴールド（お買い物マラソン）', palette: { primary: '#E2401B', deep: '#8A1E07', accent: '#E0B04F', accentLight: '#FBE6AE', paper: '#FFF8F0', ink: '#2C0F06' } },
  'black-gold': { label: '黒・ゴールド（ブラックフライデー）', palette: { primary: '#1A1719', deep: '#050405', accent: '#D8B45A', accentLight: '#F5E3AA', paper: '#FBF7EE', ink: '#151214' } },
  'pink-white': { label: 'ピンク・白（通常の商品紹介）', palette: { primary: '#E8457A', deep: '#8F1E46', accent: '#E8B44F', accentLight: '#FCE6B4', paper: '#FFF7FA', ink: '#33111F' } },
};

// ── イベント ────────────────────────────────────────────────

export interface SaleStoryEvent {
  /** 識別子（UTM の utm_content に使う） */
  id: string;
  /** 選択肢の表示 */
  label: string;
  /** 画像に出すセール名称（例: 楽天スーパーSALE）。空ならセールの帯を出さない（通常の商品紹介） */
  saleName: string;
  /** 日本時間 +09:00 付きの ISO 8601。無いときは画面で入力する */
  startsAt: string | null;
  endsAt: string | null;
  /** 公式ページ（管理画面での確認用。画像には描かない） */
  officialUrl: string | null;
  officialCheckedAt: string | null;
  paletteId: SalePaletteId;
  /** 全体告知型で商品を載せるグループの初期値（推しサーチに公開商品があるもの） */
  groups: string[];
  /** SALE_CORNERS から作ったイベント（日時は公式で確認済み） */
  fromSaleCorner: boolean;
}

/** SALE_CORNERS の配色（背景色）から近い配色を選ぶ（黒系ならブラックフライデー、それ以外は赤） */
function paletteForCorner(id: string): SalePaletteId {
  if (/blackfriday/.test(id)) return 'black-gold';
  if (/marathon/.test(id)) return 'orange-gold';
  if (/kanshasai|thanks/.test(id)) return 'crimson-gold';
  return 'red-gold';
}

/** SALE_CORNERS の各イベント（終了したものも含む。画面では終了後は保存できない） */
export const CORNER_EVENTS: SaleStoryEvent[] = SALE_CORNERS.map((c) => ({
  id: c.id,
  label: `${c.title}（${c.startsAt.slice(0, 10)}〜・公式確認 ${c.officialCheckedAt}）`,
  saleName: c.title,
  startsAt: c.startsAt,
  endsAt: c.endsAt,
  officialUrl: c.officialUrl,
  officialCheckedAt: c.officialCheckedAt,
  paletteId: paletteForCorner(c.id),
  groups: c.groups ?? [],
  fromSaleCorner: true,
}));

const DEFAULT_GROUPS = ['Snow Man', 'SixTONES', 'M!LK', 'なにわ男子', 'King & Prince'];

/** 日時が決まっていないイベントの雛形（セール名称・日時は楽天の公式ページで確認して画面で入力する） */
export const GENERIC_EVENTS: SaleStoryEvent[] = [
  { id: 'rakuten-marathon', label: '楽天お買い物マラソン（日時を入力）', saleName: '楽天お買い物マラソン', startsAt: null, endsAt: null, officialUrl: 'https://event.rakuten.co.jp/campaign/point-up/marathon/', officialCheckedAt: null, paletteId: 'orange-gold', groups: DEFAULT_GROUPS, fromSaleCorner: false },
  { id: 'rakuten-blackfriday', label: '楽天ブラックフライデー（日時を入力）', saleName: '楽天ブラックフライデー', startsAt: null, endsAt: null, officialUrl: 'https://event.rakuten.co.jp/campaign/point-up/blackfriday/', officialCheckedAt: null, paletteId: 'black-gold', groups: DEFAULT_GROUPS, fromSaleCorner: false },
  { id: 'rakuten-kanshasai', label: '楽天大感謝祭（日時を入力）', saleName: '楽天大感謝祭', startsAt: null, endsAt: null, officialUrl: null, officialCheckedAt: null, paletteId: 'crimson-gold', groups: DEFAULT_GROUPS, fromSaleCorner: false },
  { id: 'rakuten-campaign', label: 'その他の楽天市場キャンペーン（名称・日時を入力）', saleName: '', startsAt: null, endsAt: null, officialUrl: null, officialCheckedAt: null, paletteId: 'red-gold', groups: DEFAULT_GROUPS, fromSaleCorner: false },
  { id: 'regular', label: '通常時の商品紹介（セール表記なし）', saleName: '', startsAt: null, endsAt: null, officialUrl: null, officialCheckedAt: null, paletteId: 'pink-white', groups: DEFAULT_GROUPS, fromSaleCorner: false },
];

export const SALE_STORY_EVENTS: SaleStoryEvent[] = [...CORNER_EVENTS, ...GENERIC_EVENTS];

export function findSaleStoryEvent(id: string): SaleStoryEvent | null {
  return SALE_STORY_EVENTS.find((e) => e.id === id) ?? null;
}

// ── テンプレート ────────────────────────────────────────────

export type SaleStoryTemplateId = 'general' | 'group' | 'collection' | 'reward' | 'lastchance';

/** 商品の種類（グループページの見出しをまとめたもの） */
export type SaleGoodsKind = 'photobook' | 'cd' | 'video' | 'goods';

export interface SaleStoryTemplate {
  id: SaleStoryTemplateId;
  /** テンプレート名（ファイル名・UTM の utm_campaign） */
  name: string;
  label: string;
  description: string;
  /** キャッチコピーの初期値。{group} はグループ名、{sale} はセール名称に置き換える。改行は \n */
  catchCopy: string;
  /** サブコピーの初期値（空なら出さない） */
  subCopy: string;
  /** グループの指定：必須（グループ特化）・任意・複数（全体告知） */
  groupMode: 'required' | 'optional' | 'multi';
  /** 商品の種類の優先順（先頭から順に1件ずつ取る）。null はグループページの並び（写真集 → CD → 映像 → グッズ） */
  kindPriority: SaleGoodsKind[] | null;
  /** 優先の種類だけで足りないとき、ほかの種類で埋めるか */
  fillOtherKinds: boolean;
  /** 終了日時が必須か（終了間近型） */
  requiresEnd: boolean;
  /** 商品の件数の初期値（多いほど1件の画像が小さくなるため、1グループのテンプレートは3件） */
  defaultCount: number;
}

export const SALE_STORY_TEMPLATES: SaleStoryTemplate[] = [
  {
    id: 'general',
    name: 'rakuten_sale_general_story',
    label: '① スーパーSALE全体告知型',
    description: '複数グループの商品を1件ずつ。幅広い推し活ユーザー向け',
    catchCopy: '推しのグッズ、\nまだ買い逃してない？',
    subCopy: '',
    groupMode: 'multi',
    kindPriority: null,
    fillOtherKinds: true,
    requiresEnd: false,
    defaultCount: 4,
  },
  {
    id: 'group',
    name: 'rakuten_sale_group_story',
    label: '② グループ特化型',
    description: 'グループ名を大きく表示し、そのグループの関連商品だけを掲載',
    catchCopy: '{group}ファン、\n買い逃している商品ない？',
    subCopy: '',
    groupMode: 'required',
    kindPriority: null,
    fillOtherKinds: true,
    requiresEnd: false,
    defaultCount: 3,
  },
  {
    id: 'collection',
    name: 'rakuten_sale_collection_story',
    label: '③ 過去の商品発見型',
    description: 'ライブDVD・Blu-ray・アルバムを中心に（予約・発売前の商品は除く）',
    catchCopy: '推しの過去のライブDVD、\n全部持ってる？',
    subCopy: 'ライブ映像・アルバムを見返そう',
    groupMode: 'optional',
    kindPriority: ['video', 'cd'],
    fillOtherKinds: true,
    requiresEnd: false,
    defaultCount: 3,
  },
  {
    id: 'reward',
    name: 'rakuten_sale_reward_story',
    label: '④ 自分へのご褒美型',
    description: '推し活の楽しさ・買うワクワク感を重視（写真集・グッズを先に）',
    catchCopy: '今年頑張った自分に、\n推しからのご褒美を。',
    subCopy: '',
    groupMode: 'optional',
    kindPriority: ['photobook', 'goods', 'video', 'cd'],
    fillOtherKinds: true,
    requiresEnd: false,
    defaultCount: 3,
  },
  {
    id: 'lastchance',
    name: 'rakuten_sale_lastchance_story',
    label: '⑤ 終了間近型',
    description: '終了日時を大きく表示。終了の前日〜当日の投稿向け',
    catchCopy: '{sale}、\nまもなく終了！',
    subCopy: '欲しかった推しの商品、\n買い忘れてない？',
    groupMode: 'optional',
    kindPriority: null,
    fillOtherKinds: true,
    requiresEnd: true,
    defaultCount: 3,
  },
];

export function findSaleStoryTemplate(id: string): SaleStoryTemplate | null {
  return SALE_STORY_TEMPLATES.find((t) => t.id === id) ?? null;
}

/** 下部の固定文言（推しサーチの説明は短く1行） */
export const SALE_STORY_FEATURE_LINE = '推しの名前から関連商品をまとめて探せる！';
export const SALE_STORY_CTA_LINE = '今すぐ推しの商品をチェック';
/** セール対象・価格の注意（すべての商品がセール対象とは読めないようにする） */
export const SALE_STORY_NOTE = '※セール対象・価格は楽天市場でご確認ください（対象外の商品もあります）';
export const SALE_STORY_NOTE_REGULAR = '※価格・在庫は楽天市場の商品ページでご確認ください';
export const SALE_STORY_PR = 'PR';
export const SALE_STORY_PR_DETAIL = '楽天アフィリエイト広告を含みます';
