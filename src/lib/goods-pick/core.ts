// 動画「推しグッズ5選」（A案・site_goods_pick）の商品選定（純粋関数。DB・API 非依存）。
//
// 推しサーチに保存済みの関連商品（verdict=related の新品）から、人物ページ・推し活お買い物診断と同じ公開条件・分類で選ぶ。
//   - 除外 … お買い物診断の personItemExcludeReason（中古・まとめ買い・「その他」・公式を名乗る商品名・手作り/名入れ品・価格なし・楽天以外のリンク）
//            ＋ 判定が不確かな商品ID（旧IDの重複）・価格の確認待ち・販売終了の確認済み
//            ＋ 正規流通を確認できない（楽天ブックス以外の店の）関連グッズ・カレンダー（候補にも出さない＝手動でも選べない）
//   - 公式性 … 写真集・カレンダー・グッズは著者名/アーティスト名が本人かグループのときだけ確認済み。確認できないものは自動選定しない（手動では選べる）
//   - 分類 … classifyProductForDisplay（取得元API＋商品名の明示的な語）。ライブDVD・Blu-ray は過去のライブ映像特集の掲載リスト
//            （公式で確認済みの楽天ブックスの商品番号）にあるものだけ。カレンダー・雑誌は商品名の明示的な語があるときだけ
//   - 信頼性 … 楽天ブックス（正規流通）の商品＝verified。ほかの店＝unverified（自動選定しない。CD・映像・本は手動では選べる）
//   - 関連の強さ … グループが対象: グループの作品（掲載リストの公演も含む）＝strong、メンバー個人の商品＝member、名前の無いもの＝weak。
//                  人物が対象: 本人名入り・期別・グループの作品＝strong、名前の無いもの＝weak（weak は自動選定しない）
//   - 同じ商品のまとめ … 同じ商品ID・同じ商品ページ・同じ公演・同じ作品（商品名から特典/盤/形式/セットの表記を除いて正規化した名前が同じ
//                       同じ系統＝音楽/映像/本/グッズ）。年・巻・号・数字は残すので、別の年のカレンダーや別の巻はまとめない
//   - 並び順 … 関連の強さ → 信頼性 → 種類の優先順位（labels.ts GOODS_CATEGORY_PRIORITY）→ 関連の種類（本人名入り→期別→グループ）→ calcDisplayScore
// 自動選定: 関連の強い商品から種類の優先順位で1件ずつ → 残りを並び順のまま（同じ種類は最大2件・メンバー個人の商品は1人1件・合計2件まで）。
// 最大5件。足りなくても関係の弱い商品で埋めない（3〜4件のまま）。既存のお買い物診断（最大4件）の選定処理は変えない（このファイルは別の関数）。
import { goodsNarrationRichness } from './narration';
import type { GoodsWorkFact } from './work-facts';
import type { ProductCategory, RakutenItem } from '@/types/rakuten';
import { classifyProductForDisplay, dedupeProducts, type DisplaySectionLabel } from '@/lib/product-curation';
import { calcDisplayScore, calcDisplayTier, type PersonDisplayContext } from '@/lib/product-display-score';
import { ambiguousProductIds, personItemExcludeReason } from '@/lib/oshi-shopping/core';
import { booksProductNumberOf } from '@/lib/live-archive/core';
import { LIVE_PERFORMANCES, type LiveEdition, type LiveFormat } from '@/lib/live-archive/catalog';

import { GOODS_CATEGORY_PRIORITY, GOODS_PICK_MAX, GOODS_PICK_MIN, type GoodsCategory } from './labels';
export { GOODS_CATEGORY_PRIORITY, GOODS_PICK_MAX, GOODS_PICK_MIN, GOODS_CATEGORY_KANA, type GoodsCategory } from './labels';
export const GOODS_PICK_MAX_PER_CATEGORY = 2;
/** グループが対象のとき、メンバー個人の商品は合計この件数まで（1人1件） */
export const GOODS_PICK_MAX_MEMBER_ITEMS = 2;
/** 管理画面で選べる候補の数（自動選定の外も含めて、手動で差し替えられるように） */
export const GOODS_PICK_CANDIDATES_MAX = 15;

const NEW_PRODUCT_CATS: ProductCategory[] = ['写真集', '本・雑誌', 'Blu-ray・DVD', 'グッズ', 'CD'];

export type GoodsRelation = '本人名入り' | '期別の作品' | 'グループの作品';
/** 正規流通を確認できるか（楽天ブックスの商品＝verified） */
export type GoodsTrust = 'verified' | 'unverified';
/** 対象との関連の強さ（自動選定は strong と member だけ。member はグループが対象のときのメンバー個人の商品） */
export type GoodsStrength = 'strong' | 'member' | 'weak';
/**
 * 公式性（本人・所属事務所の公認か）。楽天ブックスで売られていること（trust）とは別。
 * confirmed = 商品データの著者名・アーティスト名が本人またはグループ（公式の写真集・カレンダーは本人/グループが著者）。
 * unknown = 確認できない（非公式と断定はしない。例: 著者が編集プロダクションの人物写真集）。
 * not_needed = 種類として不要（CD・映像・雑誌・書籍は出版社/レーベルの商品。ライブ映像は掲載リストで確認済み）
 */
export type GoodsOfficial = 'confirmed' | 'unknown' | 'not_needed';
/** 公式性の確認が必要な種類（人物写真集・カレンダー・グッズ）。確認できないものは A案・B案とも自動選定しない */
const OFFICIAL_REQUIRED: ReadonlySet<GoodsCategory> = new Set(['写真集', 'カレンダー', '関連グッズ']);

/** ライブ映像特集の掲載リスト: 楽天ブックスの商品番号 → 公演・盤（公式で確認済み） */
const LIVE_BY_NUMBER: Map<string, { performanceId: string; groupName: string; title: string; releaseDate: string; format: LiveFormat; edition: LiveEdition; spec?: string }> = new Map(
  LIVE_PERFORMANCES.flatMap((p) =>
    p.variants.map((v) => [v.productNumber, { performanceId: p.id, groupName: p.groupName, title: p.title, releaseDate: p.releaseDate, format: v.format, edition: v.edition, ...(v.spec ? { spec: v.spec } : {}) }] as const),
  ),
);

/** 動画に出す商品（Worker への入力にも使う形）。取得できない情報は持たない（推測で補わない） */
export interface GoodsPickCandidate {
  id: string;
  title: string;
  category: GoodsCategory;
  /** 商品ページ（楽天。アフィリエイトURLがあればそれ） */
  url: string;
  /** 商品データの画像（楽天）。動画に使うかは利用許諾で決める */
  imageUrl: string | null;
  /** 発売日 YYYY-MM-DD（ライブ映像特集の掲載リストで確認できた場合だけ） */
  releaseDate: string | null;
  /** 販売形態（ライブ映像特集の掲載リストの盤。確認できた場合だけ。例「Blu-ray 通常盤」） */
  edition: string | null;
  /** 商品名に明示された特徴（初回盤A・2CD＋Blu-ray・DVD4枚組・フォトブック付き 等）。無ければ null（推測しない） */
  feature: string | null;
  /** 関連の種類（人物ページと同じ並び順の判定、または掲載リストの公演で分かる場合だけ） */
  relation: GoodsRelation | null;
  /**
   * 「グループの作品」の根拠になったグループ名（商品データのアーティスト名・著者名、または掲載リストの公演のグループ）。
   * 対象のグループと違えば以前の所属グループなどの作品（台本で対象のグループの作品として紹介しない）。無ければ無し
   */
  creditGroup?: string;
  /** 正規流通を確認できるか（楽天ブックスの商品か） */
  trust: GoodsTrust;
  /** 公式性（本人・グループが著者/アーティストか）。trust とは別 */
  official: GoodsOfficial;
  /** 対象との関連の強さ（並べ替えたあとに決まる） */
  strength: GoodsStrength;
  /** 同じ作品としてまとめた商品の数（盤・特典・販売ページ違い。1なら単独） */
  variants: number;
  /** グループが対象のときのメンバー個人の商品の、そのメンバー（それ以外は null） */
  member: string | null;
  /** 映画・ドラマの映像作品が推しサーチの作品データと結びついたときの出演・公開年（サーバーが付ける。結びつかなければ無し） */
  work?: GoodsWorkFact;
  /** 保存中の価格（価格を出す設定のときだけ使う） */
  price: number;
}

export interface GoodsSelectInput {
  storedData: Partial<Record<ProductCategory, { products: RakutenItem[] }>>;
  verdicts: Record<string, { verdict: string } | undefined>;
  ctx: PersonDisplayContext;
  priceReviewIds?: ReadonlySet<string>;
  unavailableIds?: ReadonlySet<string>;
  /** 今日（過去の年のカレンダーを外すため。省略時は現在） */
  now?: Date;
}

/** 商品名に明記された期間（2025.4-2026.3 等は終わりの年月、年だけなら年）が今より前のカレンダー（期限切れ。推測はせず、年が書かれていなければ外さない） */
export function isPastCalendar(title: string, now: Date): boolean {
  const t = title.normalize('NFKC');
  // 期間が「年.月-年.月」で明記されている（例 2025.4-2026.3・2023.04-2024.03）ときは、終わりの月が今月より前なら過去（期限切れ）
  const range = t.match(/(?<!\d)(20\d{2})[.．年/](\d{1,2})月?\s*[-－〜~]\s*(20\d{2})[.．年/](\d{1,2})(?!\d)/);
  if (range) {
    const endY = Number(range[3]);
    const endM = Number(range[4]);
    if (endM >= 1 && endM <= 12) return endY * 12 + endM < now.getFullYear() * 12 + (now.getMonth() + 1);
  }
  const years = [...t.matchAll(/(?<!\d)(20\d{2})(?!\d)/g)].map((m) => Number(m[1]));
  return years.length > 0 && Math.max(...years) < now.getFullYear();
}

const squash = (s: string) => s.normalize('NFKC').replace(/[\s\u3000]+/g, '').toLowerCase();

/** 商品データのアーティスト名・著者名（楽天ブックス）が name と一致するか（区切り「/」「、」の1つずつで比べる） */
function isCredited(p: Pick<RakutenItem, 'artistName' | 'author'>, name: string): boolean {
  if (!name) return false;
  const g = squash(name);
  return [p.artistName, p.author].some((v) => !!v && v.split(/[\/／、,，]/).some((x) => squash(x) === g));
}
const isGroupCredit = (p: Pick<RakutenItem, 'artistName' | 'author'>, groupName: string) => isCredited(p, groupName);

/** 公式性: 写真集・カレンダー・グッズは著者名/アーティスト名が本人かグループのときだけ confirmed（A案・B案で共通） */
export function goodsOfficialOf(p: Pick<RakutenItem, 'artistName' | 'author'>, category: GoodsCategory, ctx: Pick<PersonDisplayContext, 'name' | 'groupName'>): GoodsOfficial {
  if (!OFFICIAL_REQUIRED.has(category)) return 'not_needed';
  return isCredited(p, ctx.name) || isCredited(p, ctx.groupName) ? 'confirmed' : 'unknown';
}

function relationOf(tier: number): GoodsRelation | null {
  if (tier === 0) return '本人名入り';
  if (tier === 1) return '期別の作品';
  if (tier === 2) return 'グループの作品';
  return null;
}

/** 商品名の明示的な語: 雑誌（号・Vol.・増刊・表紙版・SPECIAL EDITION）。「写真集」「PHOTOBOOK」と書かれていれば写真集のまま */
const MAGAZINE_RE = /\d{1,2}月号|増刊|表紙版|special edition|\bvol\.\s?\d/i;
const PHOTOBOOK_RE = /写真集|photo ?book/i;
const CALENDAR_RE = /カレンダー/;

export function goodsCategoryOf(section: DisplaySectionLabel, sourceCat: ProductCategory, live: boolean, title: string): GoodsCategory | null {
  if (live) return 'ライブDVD・Blu-ray';
  if (section === 'CD') return 'CD・アルバム';
  if (section === 'Blu-ray・DVD') return '映像作品（DVD・Blu-ray）';
  if (section === 'グッズ') return CALENDAR_RE.test(title) ? 'カレンダー' : '関連グッズ';
  if (section === '写真集・書籍') {
    if (CALENDAR_RE.test(title)) return 'カレンダー';
    if (MAGAZINE_RE.test(title) && !PHOTOBOOK_RE.test(title)) return '書籍・雑誌';
    return sourceCat === '写真集' ? '写真集' : '書籍・雑誌';
  }
  return null;
}

/** 楽天ブックス（正規流通）の商品か: 楽天ブックスAPIの商品ID（bk-/cd-/dv-）または店名が楽天ブックス */
export function goodsTrustOf(p: Pick<RakutenItem, 'id' | 'shopName'>): GoodsTrust {
  return /^(bk|cd|dv)-/.test(p.id) || p.shopName === '楽天ブックス' ? 'verified' : 'unverified';
}

/** 盤・形式・特典・セット・予約の表記（この語を含むかっこ書きは同じ作品のまとめのときに外す） */
const VARIANT_WORD_RE = /初回|通常|限定|盤|dvd|blu-?ray|ブルーレイ|セット|特典|付き?|カバー|ポストカード|ステッカー|クリアファイル|ケース|枚組|type|タイプ|予約|お届け|受注|サイン|ver\.?|版/i;

/** かっこ書き（入れ子も）を1つずつ取り出して、盤・特典などの表記だけ外す（年・巻・号のかっこは残す） */
function stripVariantParens(s: string): string {
  let out = '';
  let i = 0;
  let variantSeen = false;
  while (i < s.length) {
    const ch = s[i];
    if (ch === '(' || ch === '（') {
      let depth = 0;
      let j = i;
      for (; j < s.length; j++) {
        if (s[j] === '(' || s[j] === '（') depth++;
        else if (s[j] === ')' || s[j] === '）') {
          depth--;
          if (depth === 0) break;
        }
      }
      const inner = s.slice(i + 1, j);
      // 盤・特典の表記より後ろのかっこ書きは特典の名前（例「(初回盤A)(Snow Man CATALOGUE …)」）なので外す
      if (VARIANT_WORD_RE.test(inner)) variantSeen = true;
      else if (!variantSeen) out += `(${inner})`;
      i = j + 1;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/**
 * 同じ作品のまとめの名前: 【…】の宣伝の表記・盤/特典/セットのかっこ書き・先頭の「新装版」を外し、全角半角・大小文字・アクセント・空白・記号をそろえる。
 * 数字（年・巻・号・Vol.）と、それ以外のかっこ書きは残す（別の年・別の巻をまとめない）
 */
export function goodsWorkKey(title: string): string {
  let t = title.normalize('NFKC');
  t = t.replace(/【[^】]*】/g, ' ').replace(/\[[^\]]*\]/g, ' ');
  t = stripVariantParens(t);
  t = t.replace(/^\s*新装版\s*/, '');
  t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase();
  // 両A面などの「曲名 / 曲名」は順番違いの表記があるため、区切りごとにそろえて並べる
  return t
    .split(/[/／]/)
    .map((x) => x.replace(/[\s\u3000・\-‐–—~〜,，.。、:：!！?？'’"”“]+/g, ''))
    .filter(Boolean)
    .sort()
    .join('/');
}

/** 同じ作品の系統（音楽・映像・本・グッズ）。系統が違えば同じ名前でもまとめない */
function familyOf(c: GoodsCategory): string {
  if (c === 'CD・アルバム') return 'audio';
  if (c === 'ライブDVD・Blu-ray' || c === '映像作品（DVD・Blu-ray）') return 'video';
  if (c === '関連グッズ') return 'goods';
  if (c === 'カレンダー') return 'calendar';
  return 'book';
}

const isSetTitle = (t: string) => /セット|[＋+].*盤/.test(t);

/** 商品名に明示された特徴だけ（盤・枚数・付属）。無ければ null */
export function goodsFeatureOf(title: string): string | null {
  const t = title.normalize('NFKC');
  const parts: string[] = [];
  if (isSetTitle(t)) return null; // 複数の形態のセットは特徴を1つに決めない
  const ed = t.match(/初回(限定)?盤\s?([A-Z])?(?![A-Z])/);
  if (ed) parts.push(`${ed[1] ? '初回限定盤' : '初回盤'}${ed[2] ?? ''}`);
  else if (/通常盤/.test(t)) parts.push('通常盤');
  const discs = t.match(/(DVD|Blu-ray|CD)\s?(\d{1,2})枚組/i);
  if (discs) parts.push(`${discs[1]}${discs[2]}枚組`);
  const combo = t.match(/(\d?CD)[＋+](\d?(?:Blu-ray|DVD))/i);
  if (combo) parts.push(`${combo[1]}＋${combo[2]}`);
  if (/(フォトブック|写真集|photo ?book)付|[＋+]\s?(フォトブック|写真集|photo ?book)/i.test(t)) parts.push('フォトブック付き');
  if (/限定カバー/.test(t)) parts.push('限定カバー');
  if (/^\s*(【[^】]*】\s*)*新装版/.test(t)) parts.push('新装版');
  const s = parts.join('・');
  return s && s.length <= 40 ? s : null;
}

type Ranked = Omit<GoodsPickCandidate, 'strength' | 'variants' | 'member'> & { tier: number; score: number; liveKey: string | null; workKey: string; person: string; set: boolean };

/** 1人分の候補（公開条件・除外・分類・並び順の値つき） */
export function goodsCandidatesOf(input: GoodsSelectInput): Ranked[] {
  const { storedData, verdicts, ctx } = input;
  const ambiguous = ambiguousProductIds(storedData);
  const sourceCatOf = new Map<RakutenItem, ProductCategory>();
  const raw: RakutenItem[] = [];
  for (const cat of NEW_PRODUCT_CATS) {
    for (const p of storedData[cat]?.products ?? []) {
      if (verdicts[p.id]?.verdict !== 'related') continue;
      if (ambiguous.has(p.id) || input.priceReviewIds?.has(p.id) || input.unavailableIds?.has(p.id)) continue;
      sourceCatOf.set(p, cat);
      raw.push(p);
    }
  }
  const out: Ranked[] = [];
  for (const p of dedupeProducts(raw)) {
    const sourceCat = sourceCatOf.get(p) ?? p.category;
    const { section } = classifyProductForDisplay(p.title, sourceCat, p.itemUrl);
    if (personItemExcludeReason(p, section)) continue;
    const num = section === 'Blu-ray・DVD' ? booksProductNumberOf(p) : null;
    const live = num ? LIVE_BY_NUMBER.get(num) ?? null : null;
    const category = goodsCategoryOf(section, sourceCat, !!live, p.title);
    if (!category) continue;
    if (category === 'カレンダー' && isPastCalendar(p.title, input.now ?? new Date())) continue;
    const trust = goodsTrustOf(p);
    // 正規流通を確認できないグッズ・カレンダーは候補にも出さない（公式か商品名だけでは決められないため）
    if (trust === 'unverified' && (category === '関連グッズ' || category === 'カレンダー')) continue;
    const tier = calcDisplayTier(p, ctx);
    // 関連の根拠: 掲載リストの公演・商品データのアーティスト名/著者名がグループ → グループの作品（特典の名前に本人名があっても）。
    // 商品名に本人名が空白入りで書かれている（例「目黒 蓮」）→ 本人名入り。どちらも無ければ人物ページと同じ判定
    const byGroup = (live && live.groupName === ctx.groupName) || isGroupCredit(p, ctx.groupName);
    const byName = ctx.name.length >= 3 && squash(p.title).includes(squash(ctx.name));
    const relation: GoodsRelation | null = byGroup ? 'グループの作品' : byName ? '本人名入り' : relationOf(tier);
    const title = live ? live.title : p.title;
    out.push({
      id: p.id,
      title,
      category,
      url: p.affiliateUrl || p.itemUrl,
      imageUrl: p.imageUrl || null,
      releaseDate: live ? live.releaseDate : null,
      edition: live ? `${live.format} ${live.edition}${live.spec ? `（${live.spec}）` : ''}` : null,
      feature: live ? null : goodsFeatureOf(p.title),
      relation,
      ...(byGroup && ctx.groupName ? { creditGroup: ctx.groupName } : {}),
      trust,
      official: goodsOfficialOf(p, category, ctx),
      price: Number(p.price) || 0,
      tier: relation === 'グループの作品' ? 2 : relation === '本人名入り' ? 0 : tier,
      score: calcDisplayScore(p, ctx),
      liveKey: live ? live.performanceId : null,
      workKey: `${familyOf(category)}:${live ? `live-${live.performanceId}` : goodsWorkKey(p.title) || `id-${p.id}`}`,
      person: ctx.name,
      set: isSetTitle(p.title.normalize('NFKC')),
    });
  }
  // 掲載リストの公演と同じ名前の別の盤（掲載リストに無い盤・セット）は、その公演にまとめる
  const liveKeyByName = new Map<string, string>();
  for (const c of out) if (c.liveKey) liveKeyByName.set(`video:${goodsWorkKey(c.title)}`, c.workKey);
  for (const c of out) {
    if (c.liveKey) continue;
    const k = liveKeyByName.get(c.workKey);
    if (k) c.workKey = k;
  }
  return out;
}

function strengthOf(c: Pick<Ranked, 'relation'>, groupTarget: boolean): GoodsStrength {
  if (!c.relation) return 'weak';
  if (groupTarget) return c.relation === 'グループの作品' ? 'strong' : 'member';
  return 'strong';
}
const STRENGTH_RANK: Record<GoodsStrength, number> = { strong: 0, member: 1, weak: 2 };
const categoryRank = (c: GoodsCategory) => {
  const i = GOODS_CATEGORY_PRIORITY.indexOf(c);
  return i < 0 ? GOODS_CATEGORY_PRIORITY.length : i;
};

/** 同じ作品の中で代表にする商品: 掲載リストの盤 → 楽天ブックス → 公式性を確認できる → 受注販売・予約でない → 単品（セットでない）→ 表示スコア */
function betterRepresentative(a: Ranked, b: Ranked): boolean {
  if (!!a.liveKey !== !!b.liveKey) return !!a.liveKey;
  if (a.trust !== b.trust) return a.trust === 'verified';
  if ((a.official === 'unknown') !== (b.official === 'unknown')) return b.official === 'unknown';
  // 受注販売・予約の版（期間限定の受付）は通常の版より後
  const limited = (t: string) => /受注|予約/.test(t);
  if (limited(a.title) !== limited(b.title)) return !limited(a.title);
  if (a.set !== b.set) return !a.set;
  if (a.tier !== b.tier) return a.tier < b.tier;
  return a.score > b.score || (a.score === b.score && a.id < b.id);
}

/**
 * 候補を並べる（同じ商品・同じ作品をまとめた順）。
 * 関連の強さ → 信頼性 → 種類の優先順位 → 紹介できる特徴の多さ → 関連の種類（グループが対象ならグループの作品が先）→ 表示スコア
 */
export function rankGoodsCandidates(list: readonly Ranked[], groupTarget: boolean): GoodsPickCandidate[] {
  // 同じ作品（同じ商品ID・商品ページ・公演・正規化した名前）を1つにまとめ、代表を選ぶ
  const rep = new Map<string, { best: Ranked; n: number; ids: Set<string>; strongest: Ranked }>();
  const keyById = new Map<string, string>();
  const keyByUrl = new Map<string, string>();
  for (const c of list) {
    const key = keyById.get(c.id) ?? (c.url ? keyByUrl.get(c.url) : undefined) ?? c.workKey;
    keyById.set(c.id, key);
    if (c.url) keyByUrl.set(c.url, key);
    const cur = rep.get(key);
    if (!cur) {
      rep.set(key, { best: c, n: 1, ids: new Set([c.id]), strongest: c });
      continue;
    }
    if (!cur.ids.has(c.id)) {
      cur.ids.add(c.id);
      cur.n++;
    }
    if (betterRepresentative(c, cur.best)) cur.best = c;
    if (STRENGTH_RANK[strengthOf(c, groupTarget)] < STRENGTH_RANK[strengthOf(cur.strongest, groupTarget)]) cur.strongest = c;
  }
  const tierRank = (t: number) => (groupTarget ? (t === 2 ? 0 : t === 0 ? 1 : t === 1 ? 2 : 3) : t);
  const items = [...rep.values()].map(({ best, n, strongest }) => {
    // 関連の強さは、まとめた商品のうち一番強いもの（例: グループの作品として取れた盤があればグループの作品）
    const fromStrongest = strengthOf(strongest, groupTarget) === 'strong' && strengthOf(best, groupTarget) !== 'strong';
    const relation = fromStrongest ? strongest.relation : best.relation;
    const creditGroup = fromStrongest ? strongest.creditGroup : best.creditGroup;
    const { creditGroup: _cg, ...bestRest } = best;
    void _cg;
    const c = { ...bestRest, relation, ...(creditGroup ? { creditGroup } : {}) };
    return { c, strength: strengthOf(c, groupTarget), n };
  });
  items.sort(
    (a, b) =>
      STRENGTH_RANK[a.strength] - STRENGTH_RANK[b.strength] ||
      (a.c.trust === b.c.trust ? 0 : a.c.trust === 'verified' ? -1 : 1) ||
      categoryRank(a.c.category) - categoryRank(b.c.category) ||
      // 同じ種類の中では、紹介できる特徴（登録した特徴・商品名に明記された語）が多い商品を先に（台本が種類の名前だけにならないように）
      goodsNarrationRichness(b.c) - goodsNarrationRichness(a.c) ||
      tierRank(a.c.tier) - tierRank(b.c.tier) ||
      b.c.score - a.c.score ||
      a.c.id.localeCompare(b.c.id),
  );
  return items.map(({ c, strength, n }) => {
    const { tier: _t, score: _s, liveKey: _l, workKey: _w, person, set: _x, ...rest } = c;
    void _t; void _s; void _l; void _w; void _x;
    return { ...rest, strength, variants: n, member: strength === 'member' ? person : null };
  });
}

/** 管理画面の候補の、種類ごとの上限（1つの種類で候補が埋まって、ほかの種類を手動で選べなくならないように） */
const GOODS_CANDIDATES_PER_CATEGORY = 4;

/**
 * 管理画面に出す候補（最大 GOODS_PICK_CANDIDATES_MAX 件・並び順のまま）。自動選定した商品は必ず含め、
 * 残りは種類ごとに GOODS_CANDIDATES_PER_CATEGORY 件まで → まだ枠があれば並び順のまま
 */
export function goodsCandidateList(ranked: readonly GoodsPickCandidate[], auto: readonly GoodsPickCandidate[], max = GOODS_PICK_CANDIDATES_MAX): GoodsPickCandidate[] {
  const chosen = new Set<GoodsPickCandidate>(auto);
  const per = new Map<GoodsCategory, number>();
  for (const c of auto) per.set(c.category, (per.get(c.category) ?? 0) + 1);
  for (const c of ranked) {
    if (chosen.size >= max) break;
    if (chosen.has(c) || (per.get(c.category) ?? 0) >= GOODS_CANDIDATES_PER_CATEGORY) continue;
    chosen.add(c);
    per.set(c.category, (per.get(c.category) ?? 0) + 1);
  }
  for (const c of ranked) {
    if (chosen.size >= max) break;
    chosen.add(c);
  }
  return ranked.filter((c) => chosen.has(c));
}

/** 自動選定に使える商品か（正規流通を確認でき、公式性が不明でなく、対象との関連が弱くない。A案・B案で共通） */
export const isAutoPickable = (c: Pick<GoodsPickCandidate, 'trust' | 'strength' | 'official'>) => c.trust === 'verified' && c.official !== 'unknown' && c.strength !== 'weak';

/**
 * 自動選定: 関連の強い商品から種類の優先順位で1件ずつ → 残りを並び順のまま（同じ種類は最大2件、メンバー個人の商品は合計2件まで）。
 * 最大 max 件。足りなければ足りないまま（関連の弱い商品・正規流通を確認できない商品で埋めない）
 */
export function autoPickGoods(ranked: readonly GoodsPickCandidate[], max = GOODS_PICK_MAX): GoodsPickCandidate[] {
  const ok = ranked.filter(isAutoPickable);
  const out: GoodsPickCandidate[] = [];
  const per = new Map<GoodsCategory, number>();
  const memberSeen = new Set<string>();
  let members = 0;
  const take = (c: GoodsPickCandidate) => {
    out.push(c);
    per.set(c.category, (per.get(c.category) ?? 0) + 1);
    if (c.strength === 'member') {
      members++;
      if (c.member) memberSeen.add(c.member);
    }
  };
  for (const cat of GOODS_CATEGORY_PRIORITY) {
    if (out.length >= max) break;
    const c = ok.find((x) => x.category === cat && x.strength === 'strong');
    if (c) take(c);
  }
  for (const c of ok) {
    if (out.length >= max) break;
    if (out.includes(c) || (per.get(c.category) ?? 0) >= GOODS_PICK_MAX_PER_CATEGORY) continue;
    if (c.strength === 'member' && (members >= GOODS_PICK_MAX_MEMBER_ITEMS || (c.member && memberSeen.has(c.member)))) continue;
    take(c);
  }
  // 並び順は候補の並び（関連の強さ・種類の優先順位）に戻す
  return ranked.filter((c) => out.includes(c));
}

/**
 * 手動選択: 候補の ID を選んだ順で。候補に無い ID・重複・数の範囲外は理由を返す（推測で補わない）。
 * 候補には正規流通を確認できないグッズ・除外条件に当たる商品が入らないため、手動でも選べない
 */
export function manualPickGoods(
  ranked: readonly GoodsPickCandidate[],
  ids: readonly string[],
  range: { min: number; max: number } = { min: GOODS_PICK_MIN, max: GOODS_PICK_MAX },
): { ok: true; picks: GoodsPickCandidate[] } | { ok: false; reason: string } {
  if (new Set(ids).size !== ids.length) return { ok: false, reason: '同じ商品が重複しています' };
  if (ids.length < range.min || ids.length > range.max) return { ok: false, reason: range.min === range.max ? `商品は${range.min}件選んでください` : `商品は${range.min}〜${range.max}件選んでください` };
  const byId = new Map(ranked.map((c) => [c.id, c]));
  const picks: GoodsPickCandidate[] = [];
  for (const id of ids) {
    const c = byId.get(id);
    if (!c) return { ok: false, reason: `候補に無い商品です（掲載の条件を満たさない・データが更新された可能性）: ${id}` };
    picks.push(c);
  }
  return { ok: true, picks };
}
