// 推しグッズ（A案・B案）の映画・ドラマの映像作品を、推しサーチの作品データ（公開中の出演作品）と結びつける（純粋関数。DB・API 非依存）。
//
// 方針（推測しない・手動登録なしで商品固有の情報を増やす）:
// - 商品名から作品名だけを取り出し（「」『』の中、または DVD・Blu-ray・BOX 等の表記の前）、作品データの作品名（先頭の「映画」「劇場版」を除く）と
//   空白・記号・全角半角をそろえて完全に一致するときだけ結びつける（前方一致・部分一致はしない。続編・別作品を結びつけない）。
// - 使うのは作品データにある「出演している対象（本人・グループのメンバー）」と「公開年・放送年」だけ（役名・あらすじは使わない）。
// - 一致する作品が複数あり、種類（映画/ドラマ）や年が食い違うときは結びつけない（どれか分からないため）。
// - 商品名に「映画」「劇場版」とあれば映画だけ、無ければ映画・ドラマのどちらでもよい（どちらも一致したら結びつけない）。
// - ライブ・コンサート・ツアーの映像、ミュージックビデオ集は、作品データの種類（movie/tv）にかかわらず結びつけない
//   （作品データでライブ映像が tv として登録されていることがあり、「ドラマ」と読んでしまうため。2026-12-19 Task 238）。
// - グループが対象のとき「{グループ}全員出演」は、作品の年が現在のグループの所属期間と確認できるときだけ（castAll）。
//   以前の所属グループの時期の作品・年や所属時期が分からない作品は castAll にしない（「{グループ}のN人が出演」にとどめる）。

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

/** 所属履歴の行（person_group_memberships。必要な列だけ） */
export interface GoodsMembershipRow {
  personName: string;
  groupName: string;
  joinedAt: string | null;
  leftAt: string | null;
}

/**
 * ライブ・コンサート・ツアーの映像、ミュージックビデオ集と分かる名前か（商品名・作品データの作品名）。
 * 当てはまる映像は映画・ドラマとして紹介しない（分からないものは当てはまらない＝従来どおり）
 */
const LIVE_OR_MUSIC_VIDEO_RE =
  /concert|コンサート|\blive\b|ライブ|ライヴ|\btour\b|ツアー|\bdome\b|ドーム|\barena\b|アリーナ|公演|music\s?video|ミュージック\s?ビデオ|\bMV\b|\bPV\b|\bclips?\b|クリップ集|ビデオクリップ/i;
export function isLiveOrMusicVideoTitle(title: string): boolean {
  return LIVE_OR_MUSIC_VIDEO_RE.test(title.normalize('NFKC'));
}

const yearOf = (d: string | null): number | null => {
  const m = d ? /^(\d{4})/.exec(d) : null;
  return m ? Number(m[1]) : null;
};

/**
 * 作品の年が、出演したメンバー全員の「現在のグループ（targetGroup）の時期」と確認できるか。
 * - 現在のグループへの加入日があれば、その年以降なら確認できる
 * - 加入日が無ければ、以前に所属していたグループ（脱退日のある行）の脱退の年より後なら確認できる
 * - ほかのグループの所属歴が無ければ確認できる（従来どおり）
 * 年が分からない・所属履歴を読めない（memberships = null）ときは確認できない（断定しない）
 */
export function isCurrentGroupEra(year: number | null, cast: readonly string[], memberships: readonly GoodsMembershipRow[] | null, targetGroup: string): boolean {
  if (!memberships) return false;
  for (const person of cast) {
    const rows = memberships.filter((r) => r.personName === person);
    const joined = yearOf(rows.find((r) => r.groupName === targetGroup)?.joinedAt ?? null);
    if (joined !== null) {
      if (year === null || year < joined) return false;
      continue;
    }
    const leftYears = rows.filter((r) => r.groupName !== targetGroup && r.leftAt).map((r) => yearOf(r.leftAt)).filter((y): y is number => y !== null);
    const hadOther = rows.some((r) => r.groupName !== targetGroup && r.leftAt);
    if (!hadOther) continue;
    if (year === null || leftYears.length === 0 || year <= Math.max(...leftYears)) return false;
  }
  return true;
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
export function matchGoodsWork(
  title: string,
  rows: readonly GoodsWorkRow[],
  people: readonly string[],
  groupTarget: boolean,
  /** グループが対象のとき: 対象のグループ名と、メンバーの所属履歴（読めなければ null＝「全員出演」と断定しない）。省略時は従来どおり */
  era?: { targetGroup: string; memberships: readonly GoodsMembershipRow[] | null },
): GoodsWorkFact | null {
  if (isLiveOrMusicVideoTitle(title)) return null;
  const w = goodsVideoWorkName(title);
  if (!w) return null;
  const peopleSet = new Set(people);
  const hits = rows.filter(
    (r) => peopleSet.has(r.personName) && (r.type === 'movie' || r.type === 'tv') && (!w.movieOnly || r.type === 'movie') && workTitleKey(r.title) === w.key && !isLiveOrMusicVideoTitle(r.title),
  );
  if (hits.length === 0) return null;
  const kinds = new Set(hits.map((h) => h.type));
  if (kinds.size !== 1) return null;
  const years = new Set(hits.map((h) => h.releaseYear).filter((y): y is number => typeof y === 'number' && y >= 1900 && y <= 2100));
  // 同じ名前で年の違う作品（リメイク・別作品）は、どれか分からないので結びつけない
  if (years.size > 1) return null;
  const cast = people.filter((p) => hits.some((h) => h.personName === p));
  const year = years.size === 1 ? [...years][0] : null;
  const all = groupTarget && people.length >= 2 && cast.length === people.length;
  return {
    kind: hits[0].type as GoodsWorkKind,
    year,
    cast,
    castAll: all && (!era || isCurrentGroupEra(year, cast, era.memberships, era.targetGroup)),
  };
}
