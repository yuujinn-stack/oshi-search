// 推しグッズ（A案・B案）の映画・ドラマの映像作品を、推しサーチの作品データ（公開中の出演作品）と結びつける（純粋関数。DB・API 非依存）。
//
// 方針（推測しない・手動登録なしで商品固有の情報を増やす）:
// - 商品名から作品名だけを取り出し（「」『』の中、または DVD・Blu-ray・BOX 等の表記の前）、作品データの作品名（先頭の「映画」「劇場版」を除く）と
//   空白・記号・全角半角をそろえて完全に一致するときだけ結びつける（前方一致・部分一致はしない。続編・別作品を結びつけない）。
// - 使うのは作品データにある「出演している対象（本人・グループのメンバー）」と「公開年・放送年」だけ（役名・あらすじは使わない）。
// - 一致する作品が複数あり、種類（映画/ドラマ）や年が食い違うときは結びつけない（どれか分からないため）。
// - 商品名に「映画」「劇場版」とあれば映画だけ、無ければ映画・ドラマのどちらでもよい（どちらも一致したら結びつけない）。

export type GoodsWorkKind = 'movie' | 'tv';

/** 商品に結びついた作品の情報（作品データで確認できたことだけ） */
export interface GoodsWorkFact {
  kind: GoodsWorkKind;
  /** 公開年・放送年（作品データ。無い・食い違うときは null） */
  year: number | null;
  /** 出演している対象（本人、またはグループのメンバー。対象の並び順） */
  cast: string[];
  /** グループが対象で、表示中のメンバー全員（2人以上）が出演しているか */
  castAll: boolean;
}

/** 作品データの行（必要な列だけ） */
export interface GoodsWorkRow {
  id: string;
  personName: string;
  title: string;
  type: string;
  releaseYear: number | null;
}

const squashKey = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s　・\-‐–—―~〜,，.。、:：!！?？'’"”“「」『』()（）\[\]［］〈〉《》☆★♪♡#＃&＆/／]+/g, '');

/** 作品データの作品名のキー（先頭の「映画」「劇場版」を除く） */
export function workTitleKey(title: string): string {
  return squashKey(title.normalize('NFKC').replace(/^\s*(映画|劇場版)\s*/, ''));
}

/** 商品名から作品名を取り出す（映像作品の商品だけ）。取り出せなければ null。movieOnly = 商品名に「映画」「劇場版」とある */
export function goodsVideoWorkName(title: string): { name: string; key: string; movieOnly: boolean } | null {
  let t = title.normalize('NFKC').replace(/【[^】]*】/g, ' ').replace(/\[[^\]]*\]/g, ' ');
  const movieOnly = /(^|\s)(映画|劇場版)/.test(t);
  const quoted = t.match(/[「『]([^」』]+)[」』]/);
  let name: string;
  if (quoted) name = quoted[1];
  else {
    t = t.replace(/\([^)]*\)/g, ' ').replace(/^\s*(映画|劇場版)\s*/, '');
    name = t.split(/\s+[-－‐―]|[-－‐―]\s*(?=ディレクターズ)|\s*(?:ディレクターズカット|DVD|Blu-?ray|BD-?BOX|BOX|豪華版|通常版|特別版|完全版|初回|コンプリート|\d+枚組)/i)[0];
  }
  name = name.trim();
  const key = workTitleKey(name);
  return key.length >= 2 ? { name, key, movieOnly } : null;
}

/**
 * 商品（映像作品）と作品データを結びつける。people = 対象（人物ならその人、グループなら表示中のメンバー）。
 * 結びつけられなければ null（推測しない）
 */
export function matchGoodsWork(title: string, rows: readonly GoodsWorkRow[], people: readonly string[], groupTarget: boolean): GoodsWorkFact | null {
  const w = goodsVideoWorkName(title);
  if (!w) return null;
  const peopleSet = new Set(people);
  const hits = rows.filter((r) => peopleSet.has(r.personName) && (r.type === 'movie' || r.type === 'tv') && (!w.movieOnly || r.type === 'movie') && workTitleKey(r.title) === w.key);
  if (hits.length === 0) return null;
  const kinds = new Set(hits.map((h) => h.type));
  if (kinds.size !== 1) return null;
  const years = new Set(hits.map((h) => h.releaseYear).filter((y): y is number => typeof y === 'number' && y >= 1900 && y <= 2100));
  // 同じ名前で年の違う作品（リメイク・別作品）は、どれか分からないので結びつけない
  if (years.size > 1) return null;
  const cast = people.filter((p) => hits.some((h) => h.personName === p));
  return {
    kind: hits[0].type as GoodsWorkKind,
    year: years.size === 1 ? [...years][0] : null,
    cast,
    castAll: groupTarget && people.length >= 2 && cast.length === people.length,
  };
}
