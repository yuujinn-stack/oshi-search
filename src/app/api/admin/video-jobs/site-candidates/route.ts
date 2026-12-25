import { NextResponse, type NextRequest } from 'next/server';
import { maskSecrets } from '@/lib/mask-secrets';
import { isSiteTemplateId } from '@/lib/video-site-reel';
import { parseOshiSiteInput, TemplateInputError } from '@/lib/video-template-input';
import { VideoJobError } from '@/server/video-jobs/job-store';
import type { StockRecheckNote } from '@/server/video-jobs/goods-target';
import {
  SITE_SHOPPING_OPTIONS,
  loadGroupShownMembers,
  loadSiteCastWorks,
  loadSitePhotobookPersons,
  loadSiteProviderPersons,
  loadSiteProviders,
  loadSaleLiveCandidates,
  loadLiveHistoryCandidates,
  loadSaleVideoStatus,
  resolveSiteTarget,
} from '@/server/video-jobs/site-target';

export const dynamic = 'force-dynamic';
// 台本の生成で商品の販売状況を自動で再確認する場合がある（楽天APIの呼び出しは最大30件・60秒まで。src/server/video-jobs/goods-target.ts）
export const maxDuration = 120;

/**
 * 動画「サイト誘導リール」: 管理画面の選択肢（読み取りのみ）。
 *   kind=groupMembers&name=  グループページのメンバー欄に表示されるメンバー（人数の照合に使う）
 *   kind=castWorks&name=     人物の公開作品のうち、推しサーチに出演者が2人以上登録された作品
 *   kind=photobookPersons    写真集の一覧に掲載中の写真集がある人物
 *   kind=providers / kind=providerPersons&provider=  トップページの配信サービス・サービスのページの人物
 *   kind=shoppingOptions     お買い物診断の用途・予算（サイトの選択肢）
 *   kind=cardWorks&name=     推し布教カードで選べる作品
 *   kind=saleStatus          期間限定セールのリール: いま使うセール（開催前・開催中。無ければ sale=null）
 *   kind=saleLive            期間限定セールのリール A・B: 過去のライブ映像のコーナーがあるグループと、その現在のメンバー
 *   kind=liveHistory         ライブDVD・Blu-ray紹介: 推しサーチに登録されているすべてのグループ（掲載公演数つき。0 も含む）と、掲載があるグループのメンバー
 *   kind=superSaleStatus  楽天スーパーSALE 推し活商品紹介: いま使うイベント（開催前・開催中）。無ければ null
 *   kind=goodsCandidates&target=person|group&name=[&mode=discovery|supersale]  推しグッズ5選: 商品の候補（関連の強い順・最大15件）と自動選定（最大5件）。
 *     mode=discovery は推しグッズ発見3選（B案の並び・自動選定3件）。DB の読み取りのみ（楽天APIは呼ばない）
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const name = q.get('name')?.trim() ?? '';
  try {
    switch (q.get('kind')) {
      case 'groupMembers': {
        const g = await loadGroupShownMembers(name);
        return g ? NextResponse.json(g) : NextResponse.json({ error: `公開中のグループではありません: ${name}` }, { status: 404 });
      }
      case 'castWorks':
        return NextResponse.json({ works: await loadSiteCastWorks(name) });
      case 'photobookPersons':
        return NextResponse.json({ persons: await loadSitePhotobookPersons() });
      case 'providers':
        return NextResponse.json({ providers: await loadSiteProviders() });
      case 'providerPersons':
        return NextResponse.json({ persons: await loadSiteProviderPersons(q.get('provider') ?? '') });
      case 'shoppingOptions':
        return NextResponse.json(SITE_SHOPPING_OPTIONS);
      case 'cardWorks': {
        const { loadOshiCardPerson } = await import('@/lib/oshi-card/data');
        const p = await loadOshiCardPerson(name);
        return NextResponse.json({ works: p ? p.candidates.map((w) => ({ id: w.id, title: w.title, year: w.year ?? null })) : [] });
      }
      case 'saleStatus':
        return NextResponse.json({ sale: loadSaleVideoStatus() });
      case 'superSaleStatus': {
        // 楽天スーパーSALE 推し活商品紹介: いま使うイベント（開催前・開催中。無ければ null＝作れない）。設定ファイルの読み取りのみ
        const { pickRakutenCampaign } = await import('@/lib/sale-video/rakuten-campaign');
        return NextResponse.json({ campaign: pickRakutenCampaign(Date.now()) });
      }
      case 'saleLive':
        return NextResponse.json(await loadSaleLiveCandidates());
      case 'liveHistory':
        return NextResponse.json(await loadLiveHistoryCandidates());
      case 'goodsCandidates': {
        const target = q.get('target') === 'group' ? 'group' : 'person';
        if (!name) return NextResponse.json({ error: '人物・グループを選んでください' }, { status: 400 });
        const { loadGoodsCandidatesConfirmed } = await import('@/server/video-jobs/goods-target');
        // 自動選定は購入できると確認できた商品だけ（楽天の公式APIで選んだ商品だけ確認。購入できない商品は候補からも外す）
        const mode = q.get('mode');
        const r = await loadGoodsCandidatesConfirmed(target, name, mode === 'discovery' ? 'discovery' : mode === 'supersale' ? 'supersale' : 'pick');
        if (!r) return NextResponse.json({ error: `登録されていない人物・グループです: ${name}` }, { status: 404 });
        // 自動選定が上限に満たないときは理由（shortfall）も返す（管理画面に表示。選定の条件は変えない）
        return NextResponse.json({ candidates: r.candidates, autoIds: r.auto.map((c) => c.id), shortfall: r.shortfall });
      }
      default:
        return NextResponse.json({ error: '不正な指定です' }, { status: 400 });
    }
  } catch (err) {
    return NextResponse.json({ error: maskSecrets(String(err instanceof Error ? err.message : err)) }, { status: 500 });
  }
}

/** 選んだ対象をDBで確かめ、撮影するページの正式なパスを付けて返す（台本の生成に使う。ジョブ作成時もサーバーで同じ処理をする） */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { templateId?: unknown; siteSelection?: unknown };
  try {
    if (!isSiteTemplateId(body.templateId)) return NextResponse.json({ error: 'サイト誘導リールのテンプレートではありません' }, { status: 400 });
    const input = parseOshiSiteInput({ version: 1, siteSelection: body.siteSelection, lines: [{ id: '01-hook', text: '-', kana: '-' }, { id: '02-x', text: '-', kana: '-' }, { id: '03-cta', text: '-', kana: '-' }] });
    let stockRecheck: StockRecheckNote | null = null;
    const target = await resolveSiteTarget(body.templateId, input.siteSelection, Date.now(), { onStockRecheck: (n) => (stockRecheck = n) });
    return NextResponse.json({ target, stockRecheck });
  } catch (err) {
    if (err instanceof TemplateInputError || err instanceof VideoJobError) return NextResponse.json({ error: err.message }, { status: 400 });
    return NextResponse.json({ error: maskSecrets(String(err instanceof Error ? err.message : err)) }, { status: 500 });
  }
}
