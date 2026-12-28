// 推しサーチ MAGAZINE：VOD のアフィリエイト管理（/admin/affiliates の「VOD配信」）に登録された広告素材を、
// 記事の広告ブロック用の情報（ExternalAdInfo）にする（純粋関数・DB 非依存。Task 254）。
//
// 方針
// - 登録・編集は既存の VOD のアフィリエイト管理だけで行う（マガジン側に別の登録は作らない）
// - 記事で選べるのは、掲載位置「マガジン記事の広告ブロック」（MAGAZINE_ARTICLE_SLOT_KEY）を付けた素材だけ。
//   同じ VOD サービスでも、記事用の素材を別に追加して選べる。作品・人物ページなどの掲載位置の設定・表示には関係しない
// - 公開ページに出すのは「案件が稼働中・有効／素材が有効・掲載期間内／マガジンの掲載位置が掲載中／
//   広告コードが ad-tag.ts の安全確認（checkAdTagAnyAsp）に通る」素材だけ。広告コードは1文字も変えない
// - 広告コードの中に広告画像（計測用の 1×1 以外の画像）があればバナー、無ければテキストリンクとして扱う。
//   バナーは縮小しないで入る幅（EXTERNAL_BANNER_MAX_WIDTH 以下）のものだけ
import { MAGAZINE_ARTICLE_SLOT_KEY } from '@/lib/affiliate-constants';
import { checkAdTagAnyAsp } from '@/lib/oshikatsu-affiliate/ad-tag';
import { VOD_PROVIDER_DISPLAY_NAMES } from '@/lib/vod-provider-names';
import { bannerFitsMagazine, bannerWidthFromTag, vodAdKey, type ExternalAdInfo, type ExternalAdKind, type ExternalAdStatus } from './affiliates';

/** affiliate-store.ts の型のうち、ここで使う項目だけ（クライアント・テストからも使えるように型を写す） */
export interface VodAdProgram {
  id: number;
  vodService: string;
  programName: string;
  status: string;
  isActive: boolean;
}

export interface VodAdCreative {
  id: number;
  programId: number;
  name: string;
  type: string;
  rawCode: string | null;
  isActive: boolean;
  startsAt: number | null;
  endsAt: number | null;
  placements: readonly { slotKey: string; isActive: boolean }[];
}

const PROGRAM_STATUS_LABEL: Record<string, string> = { active: '稼働中', paused: '一時停止', pending: '準備中', ended: '終了' };

export const VOD_AD_CATEGORY_LABEL = '動画配信';

/** 広告コードの中に、計測用の 1×1 以外の画像（バナー）があるか */
function hasBannerImage(html: string): boolean {
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const w = /\swidth\s*=\s*["']?(\d{1,4})["']?/i.exec(m[0]);
    const h = /\sheight\s*=\s*["']?(\d{1,4})["']?/i.exec(m[0]);
    if (w && h && w[1] === '1' && h[1] === '1') continue;
    return true;
  }
  return false;
}

/**
 * 素材1つを記事の広告ブロック用の情報にする。マガジンの掲載位置が付いていない素材は null（記事では選べない）。
 * withTag のときだけ、公開ページで表示できる素材の広告コードを tags に入れる（管理画面には渡さない）。
 */
export function buildVodAdInfo(
  program: VodAdProgram,
  creative: VodAdCreative,
  opts: { now: number; withTag?: boolean },
): ExternalAdInfo | null {
  const placement = creative.placements.find((p) => p.slotKey === MAGAZINE_ARTICLE_SLOT_KEY);
  if (!placement) return null;

  const serviceName = VOD_PROVIDER_DISPLAY_NAMES[program.vodService] ?? program.programName;
  const html = creative.rawCode ?? '';
  const check = checkAdTagAnyAsp(html);
  const kind: ExternalAdKind = hasBannerImage(html) ? 'banner' : 'text';

  let status: ExternalAdStatus = 'live';
  let statusNote: string | null = null;
  if (!program.isActive || program.status !== 'active') {
    status = 'disabled';
    statusNote = !program.isActive ? '案件が無効' : `案件が${PROGRAM_STATUS_LABEL[program.status] ?? program.status}`;
  } else if (!creative.isActive) {
    status = 'disabled';
    statusNote = '素材が無効';
  } else if ((creative.startsAt !== null && creative.startsAt > opts.now) || (creative.endsAt !== null && creative.endsAt < opts.now)) {
    status = 'disabled';
    statusNote = '素材の掲載期間外';
  } else if (!placement.isActive) {
    status = 'disabled';
    statusNote = '掲載位置「マガジン記事の広告ブロック」が一時停止中';
  } else if (!check.ok) {
    status = 'no_creative';
    statusNote = `広告コードの安全確認に通りません：${check.errors[0] ?? ''}`;
  } else if (kind === 'banner' && !bannerFitsMagazine(html)) {
    status = 'no_creative';
    const w = bannerWidthFromTag(html);
    statusNote = w === null ? 'バナーの幅を広告コードから読み取れません' : `バナーの幅（${w}px）が広すぎます`;
  }

  const usable = status === 'live';
  const info: ExternalAdInfo = {
    key: vodAdKey(creative.id),
    source: 'vod',
    gaAffiliateName: `vod_${program.vodService}`,
    name: serviceName,
    adminLabel: `${serviceName}｜${creative.name}`,
    description: '',
    categoryLabel: VOD_AD_CATEGORY_LABEL,
    guidePath: null,
    guideLabel: null,
    status,
    statusNote,
    kinds: { text: usable && kind === 'text', banner: usable && kind === 'banner' },
  };
  if (opts.withTag && usable) info.tags = { [kind]: html };
  return info;
}

/** 案件・素材の一覧から、記事で選べる素材（マガジンの掲載位置つき）の情報をすべて作る */
export function buildVodAdCatalog(
  programs: readonly (VodAdProgram & { creatives: readonly VodAdCreative[] })[],
  opts: { now: number; withTag?: boolean },
): ExternalAdInfo[] {
  const out: ExternalAdInfo[] = [];
  for (const p of programs) {
    for (const c of p.creatives) {
      const info = buildVodAdInfo(p, c, opts);
      if (info) out.push(info);
    }
  }
  return out.sort((a, b) => (a.adminLabel ?? a.name).localeCompare(b.adminLabel ?? b.name, 'ja'));
}
