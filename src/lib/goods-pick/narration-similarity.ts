// 推しグッズ5選・推しグッズ発見3選の、商品ごとの紹介文が「似た文」かの判定（純粋関数。'use client' の画面からも読む）。
//
// 2026-12-24 なにわ男子 推しグッズ4選: 「なにわ男子のBlu-ray付きのCD」の次に「Blu-ray付きのCD」が続き、
// CapCut の自動字幕が2回目の「付きのシーディー」を書き起こさず、字幕と台本の対応付けが止まった（03-second 一致度0.38）。
// 完全に同じ文だけでなく、片方がもう片方に含まれる文・読みがほとんど同じ文も続けない（視聴者にも同じ紹介の繰り返しに聞こえる）。
//
// 比べるのは読み（kana）。記号・空白・長音以外の区切りを除き、カタカナはひらがなにそろえる。
// 「最後は、」「次は、」などの区切りの言葉は呼び出し側で外した本文どうしを比べる。

export type NarrationLike = { text: string; kana: string };

/** 読みがこれ以上近ければ「似た文」（1 − 編集距離 ÷ 長い方の文字数）。種類の違う「Blu-ray付きのCD」と「DVD付きのCD」は約0.56で別の文 */
export const NARRATION_SIMILARITY_LIMIT = 0.75;
/** 含まれているかを見る最短の読みの長さ（これより短い読みは含まれていても「似た文」としない） */
const CONTAIN_MIN_LENGTH = 4;

/** 比べるための読み（NFKC・カタカナ→ひらがな・記号と空白を除く） */
export function narrationKey(kana: string): string {
  return kana
    .normalize('NFKC')
    .replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/[\s、。，．,.！!？?・「」『』（）()［］[\]【】〜~…‥:：;；/／'"“”‘’-]/g, '')
    .toLowerCase();
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const prev = new Array<number>(b.length + 1);
  const cur = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j];
  }
  return prev[b.length];
}

/** 読みの近さ（0〜1。1＝同じ読み） */
export function narrationSimilarity(a: string, b: string): number {
  const x = narrationKey(a);
  const y = narrationKey(b);
  if (!x || !y) return 0;
  return 1 - editDistance(x, y) / Math.max(x.length, y.length);
}

/**
 * 似た文か: 表記が同じ・読みが同じ・片方の読みがもう片方に含まれる（例「ぶるーれいつきのしーでぃー」⊂「なにわだんしのぶるーれいつきのしーでぃー」）・
 * 読みの近さが NARRATION_SIMILARITY_LIMIT 以上
 */
export function isSimilarNarration(a: NarrationLike, b: NarrationLike): boolean {
  if (a.text === b.text) return true;
  const x = narrationKey(a.kana);
  const y = narrationKey(b.kana);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  if (short.length >= CONTAIN_MIN_LENGTH && long.includes(short)) return true;
  return 1 - editDistance(x, y) / Math.max(x.length, y.length) >= NARRATION_SIMILARITY_LIMIT;
}

/**
 * 強く似た文か: 表記が同じ・読みが同じ・片方の読みがもう片方に含まれる。
 * 2026-12-24 なにわ男子の失敗（CapCut の自動字幕が続けて読んだ同じ言葉を書き起こさなかった）と同じ形で、続けると字幕と台本の対応付けが止まりやすい
 */
export function isStrongSimilarNarration(a: NarrationLike, b: NarrationLike): boolean {
  if (a.text === b.text) return true;
  const x = narrationKey(a.kana);
  const y = narrationKey(b.kana);
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= CONTAIN_MIN_LENGTH && long.includes(short);
}

/** 紹介文の候補（goods-pick/narration.ts の GoodsNarrationOption と同じ形）。level = 情報の多さ（3 登録した特徴・作品データ／2 商品名の語／1 種類の名前だけ） */
export type NarrationChoiceOption = NarrationLike & { level: 1 | 2 | 3 };

/** 全部の組み合わせを比べる上限（推しグッズは最大5件×候補7つ程度。超えるときは先頭の商品から順に選ぶ） */
const MAX_COMBINATIONS = 200_000;

/**
 * 商品ごとの紹介文を、全体で選ぶ（各商品の候補の番号を返す。候補の中身は変えない＝確認済みの情報で作った文から選ぶだけ）。
 * 比べる順（上ほど優先）:
 *  1. 表記が同じ文が2回以上出ない（従来どおり）
 *  1'. 続く2文が強く似ていない（片方に含まれる・読みが同じ。CapCut の字幕漏れの原因）
 *  2. prefer が返す値（呼び出し側の条件。例: 推しグッズ発見3選の読み上げの長さの目安。小さいほど良い）
 *  3. 種類の名前だけの文（level 1）が少ない（最終手段）
 *  4. 情報の多さ（level）の合計が大きい（発売年・作品データ・公式の特徴を残す）
 *  5. 曲名・作品名（「」つき）を読む文が多い（名前が違えば字幕も区別できる）
 *  6. 続く2文が読みのほとんど同じ文でない（情報を減らさずに避けられるときだけ避ける）
 *  7. 各商品の候補の順（情報の多い順・名前つきが先）で前の候補
 * 先の商品の文を短くして後の商品の具体的な文（例「「ガールズルール」、DVD付きのCD」）を残すこともある
 */
export function chooseDistinctNarrations<T extends NarrationChoiceOption>(
  items: readonly (readonly T[])[],
  prefer?: (item: number, option: T, index: number) => number[],
): number[] {
  if (items.length === 0) return [];
  if (items.some((o) => o.length === 0)) throw new Error('紹介文の候補が無い商品があります');
  const combos = items.reduce((a, o) => a * o.length, 1);
  const score = (pick: number[]): number[] => {
    const opts = pick.map((j, i) => items[i][j]);
    let dup = 0;
    let strong = 0;
    let weak = 0;
    for (let i = 0; i < opts.length; i++) {
      for (let j = i + 1; j < opts.length; j++) if (opts[i].text === opts[j].text) dup++;
      if (i > 0 && opts[i - 1].text !== opts[i].text) {
        if (isStrongSimilarNarration(opts[i - 1], opts[i])) strong++;
        else if (isSimilarNarration(opts[i - 1], opts[i])) weak++;
      }
    }
    const pref: number[] = [];
    if (prefer) pick.forEach((j, i) => prefer(i, items[i][j], j).forEach((v, k) => (pref[k] = (pref[k] ?? 0) + v)));
    const categoryOnly = opts.filter((o) => o.level === 1).length;
    const level = opts.reduce((a, o) => a + o.level, 0);
    // 曲名・作品名を読む文（「」つき。登録読みのある名前だけ。goods-pick/narration.ts）
    const named = opts.filter((o) => o.text.includes('「')).length;
    const order = pick.reduce((a, j) => a + j, 0);
    return [dup, strong, ...pref, categoryOnly, -level, -named, weak, order];
  };
  const better = (a: number[], b: number[]) => {
    for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return a[k] < b[k];
    return false;
  };
  if (combos > MAX_COMBINATIONS) {
    // 先頭の商品から順に、それまでの選択を前提に最も良い候補を選ぶ
    const pick: number[] = [];
    items.forEach((opts) => {
      let best = 0;
      let bestScore: number[] | null = null;
      opts.forEach((_, j) => {
        const s = score([...pick, j]);
        if (!bestScore || better(s, bestScore)) [best, bestScore] = [j, s];
      });
      pick.push(best);
    });
    return pick;
  }
  const cur = items.map(() => 0);
  let best = [...cur];
  let bestScore = score(cur);
  for (let n = 1; n < combos; n++) {
    for (let i = items.length - 1; i >= 0; i--) {
      if (++cur[i] < items[i].length) break;
      cur[i] = 0;
    }
    const s = score(cur);
    if (better(s, bestScore)) [best, bestScore] = [[...cur], s];
  }
  return best;
}

/** 選んだ紹介文の中で、表記が同じになった商品の組（番号。無ければ空） */
export function duplicateNarrationPairs(chosen: readonly NarrationLike[]): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < chosen.length; i++) for (let j = i + 1; j < chosen.length; j++) if (chosen[i].text === chosen[j].text) out.push([i, j]);
  return out;
}
