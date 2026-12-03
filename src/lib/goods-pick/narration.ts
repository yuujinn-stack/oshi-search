// 推しグッズ5選（A案）・推しグッズ発見3選（B案）の、商品ごとの紹介文（純粋関数。'use client' の画面からも読む）。
//
// 方針（推測しない）:
// - 使うのは ①登録した商品の特徴（GOODS_HIGHLIGHTS・ライブ映像は掲載リストの highlights。公式ページで確認した内容と出典URL）
//   ②商品名に明記された語（ソロ・新装版・◯年◯月号・劇場版・豪華版・Blu-ray付き 等。読みを用意した語だけ）③商品の種類、だけ。
// - 販売形態（初回盤・通常盤）だけの文にしない。種類ごとに「何の商品か」が分かる文にする。
// - 読みを用意していない語（商品名そのもの・雑誌名など）は読まない（画面の商品名で見せる）。
//   商品名から取り出した作品名・曲名は、登録読み（発音の登録）・かなだけの名前のときだけ読む（goodsReadableName）。
// - 映画・ドラマの映像作品は、推しサーチの作品データ（公開中の出演作品）と結びついたとき、出演と公開年を読む（work-facts.ts。役名・あらすじは使わない）。

import { LIVE_PERFORMANCES } from '../live-archive/catalog';
import { GOODS_HIGHLIGHTS } from './highlights';
import { GOODS_CATEGORY_KANA, type GoodsCategory } from './labels';
import type { GoodsWorkFact } from './work-facts';

export type GoodsNarrationPart = { text: string; kana: string };
/** 紹介文の候補。level = 情報の多さ（3 登録した特徴・2 商品名の語・1 種類だけ）、who = 名前を添えた文か */
export type GoodsNarrationOption = GoodsNarrationPart & { level: 1 | 2 | 3; who: boolean };

const DIGITS = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];
const NEN_ONES = ['', 'いち', 'に', 'さん', 'よ', 'ご', 'ろく', 'なな', 'はち', 'く'];
const MONTH = ['', 'いちがつ', 'にがつ', 'さんがつ', 'しがつ', 'ごがつ', 'ろくがつ', 'しちがつ', 'はちがつ', 'くがつ', 'じゅうがつ', 'じゅういちがつ', 'じゅうにがつ'];

/** 2000〜2099年の読み。範囲外は null */
function yearKana(y: number): string | null {
  if (!Number.isInteger(y) || y < 2000 || y > 2099) return null;
  const r = y - 2000;
  const t = Math.floor(r / 10);
  return `にせん${t === 0 ? '' : t === 1 ? 'じゅう' : `${DIGITS[t]}じゅう`}${NEN_ONES[r % 10]}ねん`;
}

/** 関連グッズの種類（商品名に明記された語 → 読み）。先にあるものを優先 */
const GOODS_ITEM_TYPES: ReadonlyArray<{ re: RegExp; text: string; kana: string }> = [
  { re: /ペンライト/, text: 'ペンライト', kana: 'ぺんらいと' },
  { re: /アクリルスタンド|アクスタ/, text: 'アクリルスタンド', kana: 'あくりるすたんど' },
  { re: /ぬいぐるみ/, text: 'ぬいぐるみ', kana: 'ぬいぐるみ' },
  { re: /うちわ/, text: 'うちわ', kana: 'うちわ' },
  { re: /クリアファイル/, text: 'クリアファイル', kana: 'くりあふぁいる' },
  { re: /生写真/, text: '生写真', kana: 'なましゃしん' },
  { re: /キーホルダー/, text: 'キーホルダー', kana: 'きーほるだー' },
  { re: /タオル/, text: 'タオル', kana: 'たおる' },
  { re: /Tシャツ/i, text: 'Tシャツ', kana: 'てぃーしゃつ' },
];

/**
 * 商品名に明記された語から作る、種類ごとの紹介の言葉（例「ソロ写真集」「2025年2月号の雑誌」「ディレクターズカット版のBlu-ray BOX」）。
 * 明記された語が無ければ null（種類の名前だけにする）
 */
export function goodsTitlePhrase(title: string, category: GoodsCategory): GoodsNarrationPart | null {
  const t = title.normalize('NFKC');
  switch (category) {
    case '写真集': {
      const solo = /ソロ|solo/i.test(t);
      const renewed = /新装版/.test(t);
      if (/限定カバー/.test(t)) return { text: '限定カバーの写真集', kana: 'げんていかばーのしゃしんしゅう' };
      if (solo && renewed) return { text: '新装版のソロ写真集', kana: 'しんそうばんのそろしゃしんしゅう' };
      if (solo) return { text: 'ソロ写真集', kana: 'そろしゃしんしゅう' };
      if (renewed) return { text: '新装版の写真集', kana: 'しんそうばんのしゃしんしゅう' };
      if (/photo\s*story/i.test(t)) return { text: 'フォトストーリーの写真集', kana: 'ふぉとすとーりーのしゃしんしゅう' };
      return null;
    }
    case '書籍・雑誌': {
      const m = t.match(/(20\d{2})年\s?(\d{1,2})月号/);
      const yk = m ? yearKana(Number(m[1])) : null;
      if (m && yk && Number(m[2]) >= 1 && Number(m[2]) <= 12) return { text: `${m[1]}年${Number(m[2])}月号の雑誌`, kana: `${yk}${MONTH[Number(m[2])]}ごうのざっし` };
      if (/新装版/.test(t)) return { text: '新装版の書籍', kana: 'しんそうばんのしょせき' };
      return null;
    }
    case 'CD・アルバム': {
      const best = /THE BEST|ベスト/i.test(t);
      const combo = t.match(/CD\s?[＋+]\s?(\d?)\s?(Blu-ray|DVD)/i);
      const fmt = combo ? (/blu/i.test(combo[2]) ? { text: 'Blu-ray', kana: 'ぶるーれい' } : { text: 'DVD', kana: 'でぃーぶいでぃー' }) : null;
      const n = combo && combo[1] ? Number(combo[1]) : 1;
      const extra = fmt ? (n >= 2 && n <= 9 ? { text: `${fmt.text}${n}枚付き`, kana: `${fmt.kana}${DIGITS[n]}まいつき` } : { text: `${fmt.text}付き`, kana: `${fmt.kana}つき` }) : null;
      if (best && extra) return { text: `${extra.text}のベストアルバム`, kana: `${extra.kana}のべすとあるばむ` };
      if (best) return { text: 'ベストアルバム', kana: 'べすとあるばむ' };
      if (extra) return { text: `${extra.text}のCD`, kana: `${extra.kana}のしーでぃー` };
      if (/(フォトブック|写真集|photo ?book)付|[＋+]\s?(フォトブック|写真集|photo ?book)/i.test(t)) return { text: 'フォトブック付きのCD', kana: 'ふぉとぶっくつきのしーでぃー' };
      return null;
    }
    case '映像作品（DVD・Blu-ray）': {
      const parts: GoodsNarrationPart[] = [];
      if (/劇場版/.test(t)) parts.push({ text: '劇場版', kana: 'げきじょうばん' });
      else if (/映画\s?[「『]/.test(t)) parts.push({ text: '映画', kana: 'えいが' });
      if (/ディレクターズカット/.test(t)) parts.push({ text: 'ディレクターズカット版', kana: 'でぃれくたーずかっとばん' });
      else if (/豪華版/.test(t)) parts.push({ text: '豪華版', kana: 'ごうかばん' });
      const box = /コンプリート\s?BOX/i.test(t) ? { text: 'コンプリートBOX', kana: 'こんぷりーとぼっくす' } : /Blu-ray\s?BOX/i.test(t) ? { text: 'Blu-ray BOX', kana: 'ぶるーれいぼっくす' } : /DVD-?\s?BOX/i.test(t) ? { text: 'DVD-BOX', kana: 'でぃーぶいでぃーぼっくす' } : null;
      if (parts.length === 0 && !box) return null;
      const head = parts.map((p) => p.text).join('の');
      const headKana = parts.map((p) => p.kana).join('の');
      if (box) return parts.length ? { text: `${head}の${box.text}`, kana: `${headKana}の${box.kana}` } : { text: box.text, kana: box.kana };
      // 「映画」だけのときは形式（商品名に明記された DVD・Blu-ray）を添える（「映画」だけでは何の商品か分からないため）
      if (parts.length === 1 && parts[0].text === '映画') {
        const fmt = /Blu-ray/i.test(t) ? { text: 'Blu-ray', kana: 'ぶるーれい' } : /DVD/i.test(t) ? { text: 'DVD', kana: 'でぃーぶいでぃー' } : null;
        return fmt ? { text: `映画の${fmt.text}`, kana: `えいがの${fmt.kana}` } : null;
      }
      return { text: head, kana: headKana };
    }
    case 'カレンダー': {
      const m = t.match(/(20\d{2})\s?[.年]\s?(\d{1,2})\s?月?\s?[-‐－~〜]/);
      const yk = m ? yearKana(Number(m[1])) : null;
      if (m && yk && Number(m[2]) >= 1 && Number(m[2]) <= 12) return { text: `${m[1]}年${Number(m[2])}月始まりのカレンダー`, kana: `${yk}${MONTH[Number(m[2])]}はじまりのかれんだー` };
      const y = t.match(/(20\d{2})年?\s?(?:度)?\s?カレンダー/);
      const yk2 = y ? yearKana(Number(y[1])) : null;
      if (y && yk2) return { text: `${y[1]}年のカレンダー`, kana: `${yk2}のかれんだー` };
      return null;
    }
    case '関連グッズ': {
      const g = GOODS_ITEM_TYPES.find((x) => x.re.test(t));
      return g ? { text: g.text, kana: g.kana } : null;
    }
    default:
      return null;
  }
}

/** 登録した商品の特徴（GOODS_HIGHLIGHTS、ライブ映像は掲載リストの highlights の、その盤に当てはまるもの）。無ければ null */
export function goodsRegisteredHighlight(id: string): GoodsNarrationPart | null {
  const g = GOODS_HIGHLIGHTS[id];
  if (g) return { text: g.text, kana: g.kana };
  const no = /^dv-(\d+)$/.exec(id)?.[1];
  if (!no) return null;
  for (const p of LIVE_PERFORMANCES) {
    const v = p.variants.find((x) => x.productNumber === no);
    if (!v) continue;
    const h = (p.highlights ?? []).find((x) => !x.editions || x.editions.includes(v.edition));
    return h ? { text: h.text, kana: h.kana } : null;
  }
  return null;
}

/** 種類の名前（読み上げ用。種類の一覧の表記のまま） */
export const goodsCategoryPart = (category: GoodsCategory): GoodsNarrationPart => ({ text: category === '映像作品（DVD・Blu-ray）' ? '映像作品' : category, kana: GOODS_CATEGORY_KANA[category] });

/** 映像作品の商品名に明記された版（BOX・豪華版・ディレクターズカット版）。作品データと結びついた文に添える */
function videoEditionPart(title: string): GoodsNarrationPart | null {
  const t = title.normalize('NFKC');
  if (/コンプリート\s?BOX/i.test(t)) return { text: 'コンプリートBOX', kana: 'こんぷりーとぼっくす' };
  if (/Blu-ray\s?BOX/i.test(t)) return { text: 'Blu-ray BOX', kana: 'ぶるーれいぼっくす' };
  if (/DVD-?\s?BOX/i.test(t)) return { text: 'DVD-BOX', kana: 'でぃーぶいでぃーぼっくす' };
  if (/ディレクターズカット/.test(t)) return { text: 'ディレクターズカット版', kana: 'でぃれくたーずかっとばん' };
  if (/豪華版/.test(t)) return { text: '豪華版', kana: 'ごうかばん' };
  return null;
}

/** 字幕の1行に収まる長さ（登録した特徴と同じ24文字） */
const GOODS_LINE_MAX = 24;

/**
 * 作品データと結びついた映像作品の紹介文（情報の多い順）。cast = 出演の言葉（例「目黒蓮出演」「Snow Man全員出演」）。
 * 例「目黒蓮出演、2022年公開の映画」「Snow Man全員出演映画のコンプリートBOX」
 */
export function goodsWorkNarrations(work: Pick<GoodsWorkFact, 'kind' | 'year'>, cast: GoodsNarrationPart, title: string): GoodsNarrationPart[] {
  const yk = work.year ? yearKana(work.year) : null;
  const short = work.kind === 'movie' ? { text: '映画', kana: 'えいが' } : { text: 'ドラマ', kana: 'どらま' };
  const dated = work.year && yk ? (work.kind === 'movie' ? { text: `${work.year}年公開の映画`, kana: `${yk}こうかいのえいが` } : { text: `${work.year}年のドラマ`, kana: `${yk}のどらま` }) : null;
  const ed = videoEditionPart(title);
  const out: GoodsNarrationPart[] = [];
  if (ed && dated) out.push({ text: `${cast.text}、${dated.text}の${ed.text}`, kana: `${cast.kana}、${dated.kana}の${ed.kana}` });
  if (ed) out.push({ text: `${cast.text}${short.text}の${ed.text}`, kana: `${cast.kana}${short.kana}の${ed.kana}` });
  if (dated) out.push({ text: `${cast.text}、${dated.text}`, kana: `${cast.kana}、${dated.kana}` });
  out.push({ text: `${cast.text}の${short.text}`, kana: `${cast.kana}の${short.kana}` });
  return out.filter((o) => o.text.length <= GOODS_LINE_MAX);
}

/**
 * 商品名から取り出した、読み上げに使える名前の候補（CDの曲名・作品名）。【】・かっこ書きを外した名前。
 * 読むかどうかは呼び出し側が登録読み・かなだけの名前で決める（読みが無ければ読まない）
 */
export function goodsReadableName(title: string, category: GoodsCategory): string | null {
  if (category !== 'CD・アルバム') return null;
  const t = title.normalize('NFKC').replace(/【[^】]*】/g, ' ').replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length >= 2 && t.length <= 16 ? t : null;
}

/** 紹介文の追加の材料（buildSitePlan が読みを付けて渡す） */
export interface GoodsNarrationExtras {
  /** 作品データで確認できた出演の言葉（例「目黒蓮出演」）。商品が作品データと結びついたときだけ */
  cast?: GoodsNarrationPart | null;
  /** 読める名前（goodsReadableName に登録読み・かなだけの読みが付いたもの） */
  named?: GoodsNarrationPart | null;
}

/**
 * 紹介文の候補（情報の多い順）。who は確認できた関連の名前（読みつき）。
 * 1. 登録した特徴 2. 作品データの出演・公開年 3. 読める名前＋商品名の語 4. 名前＋商品名の語 5. 商品名の語 6. 名前＋種類 7. 種類
 */
export function goodsNarrationOptions(
  item: { id: string; title: string; category: GoodsCategory; feature?: string | null; work?: Pick<GoodsWorkFact, 'kind' | 'year'> | null },
  who: GoodsNarrationPart | null,
  extras: GoodsNarrationExtras = {},
): GoodsNarrationOption[] {
  const out: GoodsNarrationOption[] = [];
  const hl = goodsRegisteredHighlight(item.id);
  if (hl) out.push({ ...hl, level: 3, who: false });
  if (item.work && extras.cast) for (const w of goodsWorkNarrations(item.work, extras.cast, item.title)) out.push({ ...w, level: 3, who: false });
  // 商品名に明記された特徴（goodsFeatureOf が商品名から取ったもの）も同じ規則で読む
  const phrase = goodsTitlePhrase(`${item.title} ${item.feature ?? ''}`, item.category);
  if (extras.named) {
    const n = { text: `「${extras.named.text}」`, kana: extras.named.kana };
    const o = phrase ? { text: `${n.text}、${phrase.text}`, kana: `${n.kana}、${phrase.kana}` } : { text: `${n.text}のCD`, kana: `${n.kana}のしーでぃー` };
    if (o.text.length <= GOODS_LINE_MAX) out.push({ ...o, level: 2, who: false });
  }
  if (phrase && who) out.push({ text: `${who.text}の${phrase.text}`, kana: `${who.kana}の${phrase.kana}`, level: 2, who: true });
  if (phrase) out.push({ ...phrase, level: 2, who: false });
  const cat = goodsCategoryPart(item.category);
  if (who) out.push({ text: `${who.text}の${cat.text}`, kana: `${who.kana}の${cat.kana}`, level: 1, who: true });
  out.push({ ...cat, level: 1, who: false });
  return out.filter((o, i) => out.findIndex((x) => x.text === o.text) === i);
}

/** 紹介できる特徴の多さ（自動選定の優先に使う）: 登録した特徴・作品データの出演 2・商品名の語 1・なし 0 */
export function goodsNarrationRichness(item: { id: string; title: string; category: GoodsCategory; feature?: string | null; work?: Pick<GoodsWorkFact, 'cast'> | null }): number {
  if (goodsRegisteredHighlight(item.id)) return 2;
  if (item.work && item.work.cast.length > 0) return 2;
  return goodsTitlePhrase(`${item.title} ${item.feature ?? ''}`, item.category) ? 1 : 0;
}
