// 楽天市場のキャンペーン（楽天スーパーSALE・お買い物マラソン・ブラックフライデー等）を紹介するリール動画
// 「楽天スーパーSALE 推し活商品紹介 V1」（oshi-rakuten-supersale-v1）のイベント設定（純粋なデータと関数。DB・管理画面なし）。
//
// ・次回（お買い物マラソン等）は RAKUTEN_CAMPAIGN_VIDEOS に1件追加するだけで使い回せる（終了したものは残してよい。終了後は使われない）。
//   同時に複数が対象になるときは、開催中 → 開始の早い順で1件だけ使う。
// ・トップページの特設コーナー（src/lib/sale-corner/config.ts の SALE_CORNERS）とは別。ここに追加しても公開サイトの表示は変わらない。
// ・日時は日本時間（+09:00 付きの ISO 8601）。終了日時ちょうど以降は台本の生成・ジョブの作成・Worker の生成をすべて止める。
// ・動画はすべて「開催中に投稿する動画」（2026-12-04 決定）。開催前でも開催中向けの台本・テロップ・投稿文を作り（開催前の告知版は作らない）、
//   開始の前後で台本・テロップは変わらない。管理画面には投稿可能期間（開始〜終了）を出し、開催前に投稿しないよう明記する。
//
// 書いてよい内容（誇大表示・未確認の断定をしないため）:
// - イベント名・日時・ポイントの訴求・条件は楽天の公式ページ（officialUrl）で実際に確認した内容だけ。確認した日を officialCheckedAt に書く
// - ポイントの訴求はイベント全体の特典（ショップ買いまわり）。個別商品の値引き・セール対象・SALE バッジは書かない（推しサーチで確認していない）
// - 「すべての商品が10倍」と読める書き方をしない（条件を同じ画面に十分な大きさで出す）
// - 楽天の画像・ロゴは使わない（文字だけ）
// 読み（kana）はひらがな（CapCut の音声用。漢字・英字・数字を残さない）。

export type RakutenCampaignPhase = 'upcoming' | 'active';

export interface RakutenCampaignVideoConfig {
  /** 識別子（英数字・ハイフン。UTM の utm_campaign に使う） */
  id: string;
  /** 動画の中のイベント名（例: 楽天スーパーSALE）と読み */
  name: string;
  nameKana: string;
  /** 開始・終了（日本時間。+09:00 付き） */
  startsAt: string;
  endsAt: string;
  /** 楽天公式のイベントページ（https・rakuten.co.jp） */
  officialUrl: string;
  /** 公式ページで日時・条件を確認した日 YYYY-MM-DD */
  officialCheckedAt: string;
  /**
   * ポイントの訴求（イベント全体の特典）。画面は lead（小）→ prefix + number + suffix（number を最も大きく）。
   * 例: 「ショップ買いまわり」「ポイント最大」「10」「倍」
   */
  appeal: { lead: string; prefix: string; number: string; suffix: string; narration: { text: string; kana: string } };
  /** 適用条件（画面に訴求と同じ画面で出す。公式ページで確認した内容だけ） */
  conditions: string[];
  /** 画面の小さな注記（倍率の数え方・上限など。公式ページで確認した内容だけ） */
  note: string;
  /** 投稿文の条件の注記（1行ずつ） */
  captionNotes: string[];
  /** 投稿文のハッシュタグ（イベントのもの。グループ名・推しサーチのタグは自動で付ける） */
  hashtags: string[];
}

export const RAKUTEN_CAMPAIGN_PR_LABEL = 'PR｜楽天アフィリエイト広告を含みます';

export const RAKUTEN_CAMPAIGN_VIDEOS: RakutenCampaignVideoConfig[] = [
  {
    id: 'rakuten-supersale-2026-12',
    name: '楽天スーパーSALE',
    nameKana: 'らくてんすーぱーせーる',
    startsAt: '2026-12-04T20:00:00+09:00',
    endsAt: '2026-12-11T01:59:00+09:00',
    officialUrl: 'https://event.rakuten.co.jp/campaign/supersale/',
    // 公式ページ（2026-12-04 確認。/campaign/supersale/ と /guide/）: 期間 12/4(金)20:00〜12/11(金)01:59、
    // 「エントリー＆ショップ買いまわりでポイント最大10倍」、エントリー必要、1ショップ1,000円(税込)以上、
    // 最大10倍は通常分1倍を含む、獲得上限7,000ポイント、一部対象外ショップあり
    officialCheckedAt: '2026-12-04',
    appeal: {
      lead: 'ショップ買いまわり',
      prefix: 'ポイント最大',
      number: '10',
      suffix: '倍',
      narration: { text: '買いまわりでポイント最大10倍！', kana: 'かいまわりでぽいんとさいだいじゅうばい！' },
    },
    conditions: ['要エントリー', '1ショップ税込1,000円以上などの条件あり'],
    note: '※倍率は通常分を含む最大値・獲得上限あり。一部対象外ショップあり',
    captionNotes: [
      '※ポイントアップにはエントリーや1ショップ税込1,000円以上の購入などの条件があります（倍率は通常分を含む最大値・獲得ポイントに上限あり）。',
      '※すべての商品がセール価格になるわけではありません。価格・在庫は楽天の商品ページでご確認ください。',
      '※詳細は楽天市場の公式キャンペーンページをご確認ください。',
    ],
    hashtags: ['#楽天スーパーセール', '#楽天スーパーSALE', '#楽天市場'],
  },
];

/** 動画に渡すイベントの情報（ジョブの template_input に保存する。Worker が生成の直前にも終了・開催状態を確かめる） */
export interface RakutenCampaignState {
  id: string;
  name: string;
  nameKana: string;
  phase: RakutenCampaignPhase;
  startsAt: string;
  endsAt: string;
  officialUrl: string;
  officialCheckedAt: string;
  /** 冒頭の帯（「12/11 午前1:59まで」） */
  badge: string;
  /** 投稿可能期間（管理画面の表示。「2026/12/4 20:00〜12/11 1:59」） */
  postableLabel: string;
  /** 締めの期限（「12/11 午前1:59まで」） */
  untilLabel: string;
  /** 期間（「12/4 20:00〜12/11 1:59」） */
  periodLabel: string;
  appeal: RakutenCampaignVideoConfig['appeal'];
  conditions: string[];
  note: string;
  /** 投稿文の注記・ハッシュタグ（Worker の投稿文にも使う） */
  captionNotes: string[];
  hashtags: string[];
  prLabel: string;
}

type JstParts = { month: number; day: number; hour: number; minute: number };
function jst(iso: string): JstParts {
  const d = new Date(Date.parse(iso) + 9 * 3600 * 1000);
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes() };
}
const hm = (p: JstParts) => `${p.hour}:${String(p.minute).padStart(2, '0')}`;

/** 「12/4 20:00〜12/11 1:59」（+9時間固定で計算＝実行環境のTZに依存しない） */
export function campaignPeriodLabel(startsAt: string, endsAt: string): string {
  const s = jst(startsAt);
  const e = jst(endsAt);
  return `${s.month}/${s.day} ${hm(s)}〜${e.month}/${e.day} ${hm(e)}`;
}
/** 「12/11 午前1:59まで」（12時前は午前・以降は午後） */
export function campaignUntilLabel(endsAt: string): string {
  const e = jst(endsAt);
  const ampm = e.hour < 12 ? '午前' : '午後';
  const h = e.hour % 12 === 0 && e.hour >= 12 ? 12 : e.hour % 12;
  return `${e.month}/${e.day} ${ampm}${h}:${String(e.minute).padStart(2, '0')}まで`;
}
/** 開始日時の読み（例: じゅうにがつよっか、にじゅうじ）。日付・時刻の読みは固定の表で作る */
const DAY_KANA = ['', 'ついたち', 'ふつか', 'みっか', 'よっか', 'いつか', 'むいか', 'なのか', 'ようか', 'ここのか', 'とおか', 'じゅういちにち', 'じゅうににち', 'じゅうさんにち', 'じゅうよっか', 'じゅうごにち', 'じゅうろくにち', 'じゅうしちにち', 'じゅうはちにち', 'じゅうくにち', 'はつか', 'にじゅういちにち', 'にじゅうににち', 'にじゅうさんにち', 'にじゅうよっか', 'にじゅうごにち', 'にじゅうろくにち', 'にじゅうしちにち', 'にじゅうはちにち', 'にじゅうくにち', 'さんじゅうにち', 'さんじゅういちにち'];
const MONTH_KANA = ['', 'いちがつ', 'にがつ', 'さんがつ', 'しがつ', 'ごがつ', 'ろくがつ', 'しちがつ', 'はちがつ', 'くがつ', 'じゅうがつ', 'じゅういちがつ', 'じゅうにがつ'];
const HOUR_KANA = ['れいじ', 'いちじ', 'にじ', 'さんじ', 'よじ', 'ごじ', 'ろくじ', 'しちじ', 'はちじ', 'くじ', 'じゅうじ', 'じゅういちじ', 'じゅうにじ', 'じゅうさんじ', 'じゅうよじ', 'じゅうごじ', 'じゅうろくじ', 'じゅうしちじ', 'じゅうはちじ', 'じゅうくじ', 'にじゅうじ', 'にじゅういちじ', 'にじゅうにじ', 'にじゅうさんじ'];
/** 開始日時の読み上げ（「4日20時から」。分が0のときだけ。分がある時刻は null＝日時を読まない。月は画面の帯に出す） */
export function campaignStartSpoken(startsAt: string): { text: string; kana: string } | null {
  const s = jst(startsAt);
  if (s.minute !== 0) return null;
  return { text: `${s.day}日${s.hour}時から`, kana: `${DAY_KANA[s.day]}、${HOUR_KANA[s.hour]}から` };
}
/** 月の読み（使わないが表を残す: 次回、月をまたぐイベントで月を読む場合に使う） */
export const monthKana = (m: number) => MONTH_KANA[m] ?? null;

function stateOf(c: RakutenCampaignVideoConfig, phase: RakutenCampaignPhase): RakutenCampaignState {
  const s = jst(c.startsAt);
  const e = jst(c.endsAt);
  return {
    id: c.id,
    name: c.name,
    nameKana: c.nameKana,
    phase,
    startsAt: c.startsAt,
    endsAt: c.endsAt,
    officialUrl: c.officialUrl,
    officialCheckedAt: c.officialCheckedAt,
    badge: campaignUntilLabel(c.endsAt),
    postableLabel: `${new Date(Date.parse(c.startsAt) + 9 * 3600 * 1000).getUTCFullYear()}/${s.month}/${s.day} ${hm(s)}〜${e.month}/${e.day} ${hm(e)}`,
    untilLabel: campaignUntilLabel(c.endsAt),
    periodLabel: campaignPeriodLabel(c.startsAt, c.endsAt),
    appeal: c.appeal,
    conditions: [...c.conditions],
    note: c.note,
    captionNotes: [...c.captionNotes],
    hashtags: [...c.hashtags],
    prLabel: RAKUTEN_CAMPAIGN_PR_LABEL,
  };
}

/** 設定の不備（日時・公式URL・確認日）。問題なければ null */
export function campaignConfigProblem(c: RakutenCampaignVideoConfig): string | null {
  const s = Date.parse(c.startsAt);
  const e = Date.parse(c.endsAt);
  if (!/\+09:00$/.test(c.startsAt) || !/\+09:00$/.test(c.endsAt) || !Number.isFinite(s) || !Number.isFinite(e) || s >= e) return `${c.name}の日時が不正です`;
  if (!/^https:\/\/([a-z0-9-]+\.)*rakuten\.co\.jp\//.test(c.officialUrl)) return `${c.name}の公式URLが楽天のページではありません`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.officialCheckedAt)) return `${c.name}の公式ページの確認日がありません`;
  if (!c.appeal.number || c.conditions.length === 0) return `${c.name}の訴求・条件が未設定です`;
  return null;
}

/**
 * いまの日時で使うイベント（開催中 → 開始の早い順で1件）。終了後・設定の不備は使わない（null）。
 * 確認済みの設定が無いときは、ポイント・日時を推測せず動画を作らない
 */
export function pickRakutenCampaign(nowMs: number, list: RakutenCampaignVideoConfig[] = RAKUTEN_CAMPAIGN_VIDEOS): RakutenCampaignState | null {
  const found = list
    .filter((c) => !campaignConfigProblem(c) && nowMs < Date.parse(c.endsAt))
    .map((c) => ({ c, started: nowMs >= Date.parse(c.startsAt) }))
    .sort((a, b) => (a.started === b.started ? Date.parse(a.c.startsAt) - Date.parse(b.c.startsAt) : a.started ? -1 : 1));
  // 文言は常に開催中向け（phase='active'）。開催前でも作れる（投稿は投稿可能期間に行う）
  return found.length ? stateOf(found[0].c, 'active') : null;
}

/** いまが投稿可能期間（開始〜終了）か（管理画面の表示用。台本・ジョブの作成は止めない） */
export function isCampaignPostable(state: Pick<RakutenCampaignState, 'startsAt' | 'endsAt'>, nowMs: number): boolean {
  return nowMs >= Date.parse(state.startsAt) && nowMs < Date.parse(state.endsAt);
}

export function rakutenCampaignConfigOf(id: string, list: RakutenCampaignVideoConfig[] = RAKUTEN_CAMPAIGN_VIDEOS): RakutenCampaignVideoConfig | null {
  return list.find((c) => c.id === id) ?? null;
}

/**
 * 保存済みのイベントの情報が、いまも同じ開催状態か（ジョブ作成時・Worker の生成前）。
 * 設定から消えた・日時や訴求が変わった（作ってから公式情報を直した）ときも作り直しにする
 */
/**
 * 訴求が同じか（項目ごとに比べる。DB〔jsonb〕に保存するとキーの順番が変わるため、文字列化して比べない）。
 * 値が1つでも違えば別（倍率・文言・読みの変更は作り直し）
 */
function sameAppeal(a: RakutenCampaignVideoConfig['appeal'], b: RakutenCampaignVideoConfig['appeal'] | undefined): boolean {
  if (!b) return false;
  return a.lead === b.lead && a.prefix === b.prefix && a.number === b.number && a.suffix === b.suffix
    && a.narration.text === b.narration?.text && a.narration.kana === b.narration?.kana;
}

export function checkRakutenCampaignState(state: Pick<RakutenCampaignState, 'id' | 'name' | 'phase' | 'startsAt' | 'endsAt' | 'appeal' | 'conditions'>, nowMs: number, list: RakutenCampaignVideoConfig[] = RAKUTEN_CAMPAIGN_VIDEOS): { ok: true } | { ok: false; reason: string } {
  const c = rakutenCampaignConfigOf(state.id, list);
  if (!c) return { ok: false, reason: `${state.name}の設定がありません（確認済みの設定が無いため作れません）` };
  if (c.startsAt !== state.startsAt || c.endsAt !== state.endsAt || !sameAppeal(c.appeal, state.appeal) || JSON.stringify(c.conditions) !== JSON.stringify(state.conditions)) {
    return { ok: false, reason: `${state.name}の設定（日時・訴求・条件）が変わりました。管理画面で台本を作り直してください。` };
  }
  const s = Date.parse(state.startsAt);
  const e = Date.parse(state.endsAt);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return { ok: false, reason: `${state.name}の日時が不正です。` };
  if (nowMs >= e) return { ok: false, reason: `${state.name}は終了したため、この動画は作成できません。` };
  // 開催中向けの台本だけ使う（開始の前後で台本は変わらない。開催前の告知版の台本は作り直し）
  if (state.phase !== 'active') return { ok: false, reason: `開催前向けの台本です（開催中向けに変更済み）。管理画面で台本を作り直してください。` };
  return { ok: true };
}
