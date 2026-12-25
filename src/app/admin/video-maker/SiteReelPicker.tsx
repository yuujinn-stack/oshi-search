'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { RakutenCampaignState } from '@/lib/sale-video/rakuten-campaign';
import PersonCombobox, { type PersonOption } from '@/components/admin/PersonCombobox';
import CopyButton from './CopyButton';
import { SiteCapturePanel } from './SiteCapturePreview';
import GoodsStockPanel from './GoodsStockPanel';
import { GOODS_DISCOVERY_COUNT, GOODS_PICK_MAX, GOODS_PICK_MIN } from '@/lib/goods-pick/labels';
import type { GoodsShortfall } from '@/lib/goods-pick/shortfall';
import type { SonkamoGroupOption } from './SonkamoTargetPicker';
import { nonReadableParts } from '@/lib/video-sonkamo-script';
import {
  SITE_CTA_OPTIONS,
  siteMaxSecondsFor,
  siteTargetSecondsFor,
  SITE_TEMPLATE_SPECS,
  buildSiteCaption,
  buildSitePlan,
  siteProductManifestOf,
  checkSiteLines,
  defaultSiteCtaKey,
  estimateSiteSeconds,
  formatJstRange,
  formatLiveReleaseDate,
  isGoodsPickTemplateId,
  isGoodsDiscoveryTemplateId,
  isGoodsTemplateId,
  isSuperSaleTemplateId,
  SUPERSALE_PICK_MAX,
  SUPERSALE_PICK_MIN,
  isLiveHistoryTemplateId,
  isSaleSiteTemplateId,
  liveItemLabel,
  siteCtaOf,
  usesLiveCornerTarget,
  type SiteCtaKey,
  type SiteLine,
  type SiteLinks,
  type SiteSegment,
  type SiteSelection,
  type SiteTarget,
  type SiteTemplateId,
} from '@/lib/video-site-reel';

// 動画「サイト誘導リール」（10種類）の対象・締めの言葉・台本。
// 1. 対象（人物・グループ・作品・配信サービス・用途と予算・おすすめ作品）を選ぶ（選択肢は推しサーチの公開データから）
// 2. 「台本を生成」→ サーバーが対象をDBで確かめて正式なページのパスを付ける → 読み仮名（固定辞書・登録読み）を当てた台本
// 3. 音声用台本を一括コピーして CapCut へ。動画タイトル・投稿文案・推奨リンク先（UTM付き）もここでコピーできる
// 対象・締めの言葉・読みが変わったら台本は作り直す（作り直すまで生成できない）。区間・パスはジョブ作成時にサーバーが作り直す。

export interface SitePick {
  selection: SiteSelection;
  cta: SiteCtaKey;
  target: SiteTarget | null;
  segments: SiteSegment[] | null;
  lines: SiteLine[] | null;
  title: string | null;
  links: SiteLinks | null;
  scriptKey: string | null;
}

export const EMPTY_SITE_PICK: SitePick = { selection: { kind: 'person', name: '' }, cta: 'profile', target: null, segments: null, lines: null, title: null, links: null, scriptKey: null };

const selectionKey = (p: Pick<SitePick, 'selection' | 'cta'>, templateId: string) => JSON.stringify([templateId, p.selection, p.cta]);

export function sitePickReady(p: SitePick, templateId: string): boolean {
  return !!p.selection.name && !!p.lines && p.lines.every((l) => l.text.trim() && l.kana.trim()) && (p.scriptKey ?? '').startsWith(selectionKey(p, templateId));
}

/** 管理画面からジョブに送る入力（ページのパス・区間等はサーバーが付ける） */
export function siteTemplateInput(p: SitePick, templateId?: string) {
  // 紹介する商品の確定情報（台本の生成時の商品。ジョブ作成時にサーバーで確かめ直し、違えば止める）
  const productManifest = templateId ? siteProductManifestOf(templateId, p.target) : null;
  return { version: 1, siteSelection: p.selection, cta: { key: p.cta }, lines: p.lines, ...(productManifest ? { productManifest } : {}) };
}

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', ...init });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}

type CastWork = { workId: string; title: string; year: number | null; cast: string[] };
type SaleStatus = { id: string; name: string; phase: 'upcoming' | 'active'; startsAt: string; endsAt: string; badge: string; prLabel: string; shoppingBudget: string; shoppingBudgetLabel: string | null };
type SaleLive = { groups: Array<{ name: string; performances: number }>; persons: Array<{ name: string; groupName: string }> };

export default function SiteReelPicker({
  templateId,
  persons,
  groups,
  fixedReadings,
  value,
  onChange,
}: {
  templateId: SiteTemplateId;
  persons: PersonOption[];
  groups: SonkamoGroupOption[];
  fixedReadings: Record<string, string>;
  value: SitePick;
  onChange: (next: SitePick) => void;
}) {
  const spec = SITE_TEMPLATE_SPECS[templateId];
  const sel = value.selection;
  const [readings, setReadings] = useState<Record<string, string> | null>(null);
  const [readingInputs, setReadingInputs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [unresolved, setUnresolved] = useState<string[]>([]);
  // 選択肢（推しサーチの公開データ）
  const [groupMembers, setGroupMembers] = useState<string[] | null>(null);
  const [castWorks, setCastWorks] = useState<CastWork[] | null>(null);
  const [photobookPersons, setPhotobookPersons] = useState<Array<{ name: string; count: number }> | null>(null);
  const [providers, setProviders] = useState<Array<{ slug: string; name: string; workCount: number }> | null>(null);
  const [providerPersons, setProviderPersons] = useState<Array<{ name: string; workCount: number }> | null>(null);
  const [shopping, setShopping] = useState<{ uses: Array<{ value: string; label: string }>; budgets: Array<{ value: string; label: string }> } | null>(null);
  const [cardWorks, setCardWorks] = useState<Array<{ id: string; title: string; year: number | null }> | null>(null);
  // 期間限定セールのリール: いまのセール（開催前・開催中。null=無い）と、過去のライブ映像のコーナーがある人物・グループ
  const isSale = isSaleSiteTemplateId(templateId);
  // 歴代ライブ映像紹介（常設）: 対象の選び方はセールの A・B と同じ。締めは固定の文（選べない）。セール期間の制限なし
  const isLiveHistory = isLiveHistoryTemplateId(templateId);
  // 推しグッズ5選（常設）: 対象は登録済みの人物・グループ。商品は候補から自動選定（手動で選び直し・並び替え可）。締めは固定の文
  // 推しグッズ発見3選（常設・B案）: 対象・候補の読み込み・選択は推しグッズ5選と同じ（選ぶ基準と件数=3件だけ違う）
  const isGoods = isGoodsTemplateId(templateId);
  // 楽天スーパーSALE 推し活商品紹介: 対象・商品の選び方は推しグッズ5選と同じ（2〜3件・候補はカテゴリ別に表示）。イベントは確認済みの設定から
  const isSuperSale = isSuperSaleTemplateId(templateId);
  const goodsRange = isGoodsDiscoveryTemplateId(templateId) ? { min: GOODS_DISCOVERY_COUNT, max: GOODS_DISCOVERY_COUNT } : isSuperSale ? { min: SUPERSALE_PICK_MIN, max: SUPERSALE_PICK_MAX } : { min: GOODS_PICK_MIN, max: GOODS_PICK_MAX };
  const [campaign, setCampaign] = useState<RakutenCampaignState | null | undefined>(undefined);
  const fixedCta = isSale || isLiveHistory || isGoods;
  const [goodsCands, setGoodsCands] = useState<GoodsCand[] | null>(null);
  // 自動選定がテンプレートの上限に満たないときの理由（goods-pick/shortfall.ts。上限まで選べていれば null）
  const [goodsShortfall, setGoodsShortfall] = useState<GoodsShortfall | null>(null);
  // 商品の販売状況を再確認したら、商品の候補を読み直す（ページの再読み込みなし）
  const [goodsReload, setGoodsReload] = useState(0);
  const [sale, setSale] = useState<SaleStatus | null | undefined>(undefined);
  const [saleLive, setSaleLive] = useState<SaleLive | null>(null);
  // ライブDVD・Blu-ray紹介: 選んだグループにライブ映像が登録されていない（選べるが台本・動画は作らない）
  const liveNoItems = isLiveHistory && sel.kind === 'group' && !!sel.name && saleLive?.groups.find((g) => g.name === sel.name)?.performances === 0;

  const loadReadings = useCallback(async () => {
    try {
      const data = await getJson<{ readings?: Array<{ sourceText: string; reading: string }> }>('/api/admin/video-jobs/pronunciation-readings');
      setReadings(Object.fromEntries((data.readings ?? []).map((r) => [r.sourceText, r.reading])));
    } catch (err) {
      setNote({ kind: 'error', text: `登録済みの読みを読み込めませんでした: ${String(err instanceof Error ? err.message : err)}` });
    }
  }, []);
  useEffect(() => {
    void loadReadings();
  }, [loadReadings]);

  // テンプレートごとの選択肢
  useEffect(() => {
    const fail = (err: unknown) => setNote({ kind: 'error', text: `選択肢を読み込めませんでした: ${String(err instanceof Error ? err.message : err)}` });
    if (templateId === 'site_photobook_search') void getJson<{ persons: Array<{ name: string; count: number }> }>('/api/admin/video-jobs/site-candidates?kind=photobookPersons').then((d) => setPhotobookPersons(d.persons), fail);
    if (templateId === 'site_vod_service_search') void getJson<{ providers: Array<{ slug: string; name: string; workCount: number }> }>('/api/admin/video-jobs/site-candidates?kind=providers').then((d) => setProviders(d.providers), fail);
    if (templateId === 'site_shopping_diagnosis' || templateId === 'site_bf_shopping') void getJson<NonNullable<typeof shopping>>('/api/admin/video-jobs/site-candidates?kind=shoppingOptions').then(setShopping, fail);
    setSale(undefined);
    if (isSaleSiteTemplateId(templateId)) void getJson<{ sale: SaleStatus | null }>('/api/admin/video-jobs/site-candidates?kind=saleStatus').then((d) => setSale(d.sale), fail);
    setCampaign(undefined);
    if (isSuperSaleTemplateId(templateId)) void getJson<{ campaign: RakutenCampaignState | null }>('/api/admin/video-jobs/site-candidates?kind=superSaleStatus').then((d) => setCampaign(d.campaign), fail);
    // ライブDVD・Blu-ray紹介は推しサーチに登録されているすべてのグループ（掲載公演数つき・0 も含む）。セールの B は従来どおり
    setSaleLive(null);
    if (usesLiveCornerTarget(templateId)) void getJson<SaleLive>(`/api/admin/video-jobs/site-candidates?kind=${isLiveHistoryTemplateId(templateId) ? 'liveHistory' : 'saleLive'}`).then(setSaleLive, fail);
  }, [templateId]);
  useEffect(() => {
    setGroupMembers(null);
    setCastWorks(null);
    setCardWorks(null);
    if (!sel.name) return;
    const fail = (err: unknown) => setNote({ kind: 'error', text: `選択肢を読み込めませんでした: ${String(err instanceof Error ? err.message : err)}` });
    const q = encodeURIComponent(sel.name);
    if (templateId === 'site_group_member_search') void getJson<{ members: string[] }>(`/api/admin/video-jobs/site-candidates?kind=groupMembers&name=${q}`).then((d) => setGroupMembers(d.members), fail);
    if (templateId === 'site_work_cast_search') void getJson<{ works: CastWork[] }>(`/api/admin/video-jobs/site-candidates?kind=castWorks&name=${q}`).then((d) => setCastWorks(d.works), fail);
    if (templateId === 'site_fan_card_demo') void getJson<{ works: Array<{ id: string; title: string; year: number | null }> }>(`/api/admin/video-jobs/site-candidates?kind=cardWorks&name=${q}`).then((d) => setCardWorks(d.works), fail);
  }, [templateId, sel.name]);
  // 推しグッズ5選: 対象を選んだら候補を読み込み、手動の選択が無ければ自動選定を選択にする
  useEffect(() => {
    setGoodsCands(null);
    setGoodsShortfall(null);
    if (!isGoodsTemplateId(templateId) || !sel.name) return;
    const q = `target=${sel.kind}&name=${encodeURIComponent(sel.name)}${isGoodsDiscoveryTemplateId(templateId) ? '&mode=discovery' : isSuperSaleTemplateId(templateId) ? '&mode=supersale' : ''}`;
    void getJson<{ candidates: GoodsCand[]; autoIds: string[]; shortfall?: GoodsShortfall | null }>(`/api/admin/video-jobs/site-candidates?kind=goodsCandidates&${q}`).then(
      (d) => {
        setGoodsCands(d.candidates);
        setGoodsShortfall(d.shortfall ?? null);
        if (!(sel.productIds ?? []).length) onChange({ ...value, selection: { ...sel, productIds: d.autoIds } });
      },
      (err) => setNote({ kind: 'error', text: `商品の候補を読み込めませんでした: ${String(err instanceof Error ? err.message : err)}` }),
    );
    // 対象が変わったとき・販売状況を再確認したときだけ読み込む（選択の変更では読み直さない）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId, sel.kind, sel.name, goodsReload]);
  useEffect(() => {
    setProviderPersons(null);
    if (templateId !== 'site_vod_service_search' || !sel.provider) return;
    void getJson<{ persons: Array<{ name: string; workCount: number }> }>(`/api/admin/video-jobs/site-candidates?kind=providerPersons&provider=${encodeURIComponent(sel.provider)}`).then(
      (d) => setProviderPersons(d.persons),
      (err) => setNote({ kind: 'error', text: String(err) }),
    );
  }, [templateId, sel.provider]);

  const readingsVersion = useMemo(() => `${readings ? Object.keys(readings).length : 0}/${Object.keys(fixedReadings).length}`, [readings, fixedReadings]);
  const setSelection = (patch: Partial<SiteSelection>) => {
    setUnresolved([]);
    onChange({ ...value, selection: { ...sel, ...patch } });
  };

  const generate = useCallback(
    async (picked: SitePick) => {
      if (!readings) return;
      // セールのリールの締めはセールの設定の文だけ、歴代ライブ映像紹介は固定の文だけ（選べない）
      const base: SitePick = isSaleSiteTemplateId(templateId) || isLiveHistoryTemplateId(templateId) || isGoodsTemplateId(templateId) ? { ...picked, cta: defaultSiteCtaKey(templateId) } : { ...picked };
      setNote(null);
      setBusy('generate');
      try {
        const { target, stockRecheck } = await getJson<{ target: SiteTarget; stockRecheck?: { attempted: number; fromCache?: number; nowAvailable: number; failed: number } | null }>('/api/admin/video-jobs/site-candidates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ templateId, siteSelection: base.selection }),
        });
        // 販売状況を自動で再確認した（楽天APIで確認した）ときは、商品の候補・件数を読み直す。
        // 手動の選択が無かった（自動選定）ときは、サーバーが選んだ商品を選択にする（候補を読み直しても台本の選択が変わらないように）
        if (stockRecheck && (stockRecheck.attempted > 0 || (stockRecheck.fromCache ?? 0) > 0)) {
          const autoPicks = (target.goodsDiscovery ?? target.goodsPick)?.picks;
          if (autoPicks && !(base.selection.productIds ?? []).length) base.selection = { ...base.selection, productIds: autoPicks.map((p) => p.id) };
          setGoodsReload((n) => n + 1);
          setNote({ kind: 'ok', text: `商品の販売状況を楽天で自動再確認しました（${stockRecheck.attempted}件を確認${stockRecheck.fromCache ? `・確認済みの結果 ${stockRecheck.fromCache}件を記録` : ''}・購入可能 ${stockRecheck.nowAvailable}件${stockRecheck.failed ? `・エラーで確認できず ${stockRecheck.failed}件` : ''}）。` });
        }
        const plan = buildSitePlan({ templateId, target, cta: base.cta, readings: { fixed: fixedReadings, registered: readings } });
        if (!plan.ok) {
          setNote({ kind: 'error', text: `台本を作れません: ${plan.missing.join(' / ')}` });
          onChange({ ...base, target: null, segments: null, lines: null, title: null, links: null, scriptKey: null });
          return;
        }
        setUnresolved(plan.unresolved);
        onChange({ ...base, target, segments: plan.segments, lines: plan.lines, title: plan.title, links: plan.links, scriptKey: selectionKey(base, templateId) + readingsVersion });
      } catch (err) {
        setNote({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
        onChange({ ...base, target: null, segments: null, lines: null, title: null, links: null, scriptKey: null });
      } finally {
        setBusy(null);
      }
    },
    [readings, templateId, fixedReadings, onChange, readingsVersion],
  );

  // 読みを登録したら（台本を作ってあれば）作り直す
  useEffect(() => {
    if (value.lines && value.scriptKey && value.scriptKey.startsWith(selectionKey(value, templateId)) && value.scriptKey !== selectionKey(value, templateId) + readingsVersion && readings) void generate(value);
  }, [value, templateId, readingsVersion, readings, generate]);

  async function registerReading(term: string) {
    const reading = (readingInputs[term] ?? '').trim();
    if (!reading) return;
    setBusy(term);
    setNote(null);
    try {
      await getJson('/api/admin/video-jobs/pronunciation-readings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sourceText: term, reading }) });
      setNote({ kind: 'ok', text: `「${term}」の読みを「${reading}」で登録しました。` });
      setReadingInputs((prev) => ({ ...prev, [term]: '' }));
      await loadReadings();
    } catch (err) {
      setNote({ kind: 'error', text: String(err instanceof Error ? err.message : err) });
    } finally {
      setBusy(null);
    }
  }

  const stale = !!value.lines && !(value.scriptKey ?? '').startsWith(selectionKey(value, templateId));
  const lines = value.lines;
  const check = lines && value.segments ? checkSiteLines(value.segments, lines, templateId) : null;
  const unreadable = lines ? [...new Set(lines.flatMap((l) => nonReadableParts(l.kana)))] : [];
  const speechScript = lines ? lines.map((l) => l.kana).join('\n') : '';
  const editLine = (id: string, key: 'text' | 'kana', v: string) => onChange({ ...value, lines: (value.lines ?? []).map((l) => (l.id === id ? { ...l, [key]: v } : l)) });
  const caption = value.title && value.target ? buildSiteCaption({ templateId, title: value.title, target: value.target, cta: value.cta }) : null;
  const ctaText = siteCtaOf(templateId, fixedCta ? defaultSiteCtaKey(templateId) : value.cta, value.target?.sale ?? null, value.target?.liveHistory ?? null, value.target?.superSale ?? null)?.text ?? (isSale || isSuperSale ? '（台本を生成すると表示されます）' : '');
  const livePicks = isLiveHistory ? value.target?.liveHistory?.picks ?? null : null;
  // スクリーンショットの取得に送る入力（台本・確定した商品。動画のジョブと同じ）
  const captureInput = useCallback(() => siteTemplateInput(value, templateId) as Record<string, unknown>, [value, templateId]);
  const personList = (names: string[] | null) => (names ? persons.filter((p) => names.includes(p.name)) : persons);
  const selectedWork = castWorks?.find((w) => w.workId === sel.workId) ?? null;

  const personField = (label: string, list = persons) => (
    <label className="text-xs text-gray-600 block">
      {label}
      <PersonCombobox persons={list} value={sel.name} onChange={(n) => setSelection({ kind: 'person', name: n, member: null, workId: null, toPerson: null, workIds: [], persons: templateId === 'site_three_person_search' ? [n, ...(sel.persons ?? []).slice(1)] : null })} placeholder="人物を選択" />
    </label>
  );

  return (
    <div className="space-y-4 text-sm">
      <p className="text-xs text-gray-600 bg-gray-50 rounded p-2">{spec.guide}</p>
      {isSale && (
        <div className={`text-xs rounded p-2 border ${sale ? 'bg-red-50 border-red-200 text-red-900' : 'bg-gray-50 border-gray-200 text-gray-700'}`}>
          {sale === undefined ? (
            'セールの設定を確認しています…'
          ) : sale === null ? (
            <span className="font-bold">開催前・開催中のセールがありません。終了したセールの動画は作成できません（次回は src/lib/sale-corner/config.ts と src/lib/sale-video/config.ts に1件追加）。</span>
          ) : (
            <>
              <span className="font-bold">{sale.name}（{sale.phase === 'active' ? '開催中' : '開催前'}）</span>
              <span className="ml-2">{formatJstRange(sale.startsAt, sale.endsAt)}（日本時間）・冒頭の帯「{sale.badge}」</span>
              <span className="block mt-1 text-red-800">
                台本の冒頭は開催状態で変わります（開催前に作った台本は、開催が始まると生成できません）。セール終了後は生成できません。動画と投稿文には「{sale.prLabel}」を入れます。
              </span>
            </>
          )}
        </div>
      )}

      {isSuperSale && (
        <div className={`text-xs rounded p-2 border ${campaign ? 'bg-red-50 border-red-200 text-red-900' : 'bg-gray-50 border-gray-200 text-gray-700'}`}>
          {campaign === undefined ? (
            'イベントの設定を確認しています…'
          ) : campaign === null ? (
            <span className="font-bold">開催前・開催中の楽天のキャンペーンの設定がありません。終了後・未設定の動画は作成できません（次回は src/lib/sale-video/rakuten-campaign.ts に1件追加。公式ページで確認した内容だけ）。</span>
          ) : (
            <>
              <span className="font-bold">{campaign.name}・投稿可能期間：{campaign.postableLabel}（日本時間）</span>
              {Date.now() < Date.parse(campaign.startsAt) && (
                <span className="block mt-1 font-bold text-red-700">まだ開催前です。動画は開催中向けの内容のため、{campaign.postableLabel.split('〜')[0]} より前には投稿しないでください（台本・動画の作成はできます）。</span>
              )}
              <span className="block mt-1">
                訴求：{campaign.appeal.lead}で{campaign.appeal.prefix}{campaign.appeal.number}{campaign.appeal.suffix}（{campaign.conditions.join('・')}）・公式確認 {campaign.officialCheckedAt}
              </span>
              <span className="block mt-1 text-red-800">
                動画・投稿文はすべて開催中に投稿する内容です（開始の前後で台本は変わりません）。終了後は生成できません。商品ごとの値引き・価格は出しません。
              </span>
            </>
          )}
        </div>
      )}

      {/* 1. 対象 */}
      <div className="space-y-2">
        {usesLiveCornerTarget(templateId) && (
          <div className="space-y-2">
            <div className="flex gap-4 text-xs">
              {(['group', 'person'] as const).map((k) => (
                <label key={k} className="cursor-pointer">
                  <input type="radio" className="mr-1" checked={sel.kind === k} onChange={() => setSelection({ kind: k, name: '' })} />
                  {k === 'person' ? '人物' : 'グループ'}
                </label>
              ))}
            </div>
            {sel.kind === 'group' ? (
              <label className="text-xs text-gray-600 block">
                {isLiveHistory ? `グループ（推しサーチに登録されているすべてのグループ ${saleLive?.groups.length ?? '…'}件）` : 'グループ（過去のライブ映像のコーナーがあるグループ）'}
                <select value={sel.name} onChange={(e) => setSelection({ kind: 'group', name: e.target.value })} className="ml-2 border border-gray-300 rounded px-2 py-1 text-sm">
                  <option value="">選択してください</option>
                  {(saleLive?.groups ?? []).map((g) => (
                    <option key={g.name} value={g.name}>
                      {g.name}（{g.performances > 0 ? `${g.performances}公演` : 'ライブ映像未登録'}）
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="text-xs text-gray-600 block">
                {isLiveHistory ? '人物（ライブDVD・Blu-rayが登録されているグループの現在のメンバー' : '人物（過去のライブ映像のコーナーがあるグループの現在のメンバー'} {saleLive?.persons.length ?? '…'}人）
                <PersonCombobox
                  persons={persons.filter((p) => (saleLive?.persons ?? []).some((x) => x.name === p.name))}
                  value={sel.name}
                  onChange={(n) => setSelection({ kind: 'person', name: n })}
                  placeholder="人物を選択"
                />
              </label>
            )}
          </div>
        )}
        {liveNoItems && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
            このグループのライブDVD・Blu-rayは登録されていません。動画は作成できません（推しサーチの掲載リストに公演と商品が登録されると選べるようになります）。
          </p>
        )}
        {isLiveHistory && sel.name && !liveNoItems && (
          // ライブDVD・Blu-ray紹介: 掲載中のライブ映像の販売形態の販売状況（未確認の公演も従来どおり紹介する。購入できると確認できた公演を優先）
          <GoodsStockPanel kind={sel.kind === 'group' ? 'group' : 'person'} name={sel.name} scope="live" minNeeded={1} unitLabel="公演" />
        )}
        {isGoods && (
          <div className="space-y-2">
            <div className="flex gap-4 text-xs">
              {(['person', 'group'] as const).map((k) => (
                <label key={k} className="cursor-pointer">
                  <input type="radio" className="mr-1" checked={sel.kind === k} onChange={() => setSelection({ kind: k, name: '', productIds: [] })} />
                  {k === 'person' ? '人物' : 'グループ'}
                </label>
              ))}
            </div>
            {sel.kind === 'group' ? (
              <label className="text-xs text-gray-600 block">
                グループ
                <select value={sel.name} onChange={(e) => setSelection({ kind: 'group', name: e.target.value, productIds: [] })} className="ml-2 border border-gray-300 rounded px-2 py-1 text-sm">
                  <option value="">選択してください</option>
                  {groups.map((g) => (
                    <option key={g.name} value={g.name}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="text-xs text-gray-600 block">
                人物
                <PersonCombobox persons={persons} value={sel.name} onChange={(n) => setSelection({ kind: 'person', name: n, productIds: [] })} placeholder="人物を選択" />
              </label>
            )}
            {sel.name && (
              <GoodsStockPanel
                kind={sel.kind === 'group' ? 'group' : 'person'}
                name={sel.name}
                scope="goods"
                mode={isGoodsDiscoveryTemplateId(templateId) ? 'discovery' : isSuperSale ? 'supersale' : 'pick'}
                minNeeded={goodsRange.min}
                onUpdated={() => setGoodsReload((n) => n + 1)}
              />
            )}
            {sel.name && (
              <GoodsPickList
                range={goodsRange}
                byCategory={isSuperSale}
                candidates={goodsCands}
                shortfall={goodsShortfall}
                selected={sel.productIds ?? []}
                onChange={(ids) => setSelection({ productIds: ids })}
              />
            )}
          </div>
        )}
        {templateId === 'site_bf_shopping' && (
          <div className="space-y-2">
            {personField('人物（お買い物診断は人物を1人選ぶ方式のため、グループは選べません）')}
            <div className="flex flex-wrap gap-4 text-xs text-gray-600 items-center">
              <label>
                用途
                <select value={sel.use ?? ''} onChange={(e) => setSelection({ use: e.target.value || null })} className="ml-2 border border-gray-300 rounded px-2 py-1 text-sm">
                  <option value="">選択してください</option>
                  {(shopping?.uses ?? []).map((u) => (
                    <option key={u.value} value={u.value}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </label>
              <span>予算：<span className="font-bold">{sale?.shoppingBudgetLabel ?? '…'}</span>（セールの設定で固定）</span>
            </div>
          </div>
        )}
        {fixedCta ? null : templateId === 'site_subscription_diagnosis' && (
          <div className="flex gap-4 text-xs">
            {(['person', 'group'] as const).map((k) => (
              <label key={k} className="cursor-pointer">
                <input type="radio" className="mr-1" checked={sel.kind === k} onChange={() => setSelection({ kind: k, name: '' })} />
                {k === 'person' ? '人物' : 'グループ'}
              </label>
            ))}
          </div>
        )}
        {fixedCta ? null : (templateId === 'site_group_member_search' || (templateId === 'site_subscription_diagnosis' && sel.kind === 'group')) ? (
          <label className="text-xs text-gray-600 block">
            グループ
            <select value={sel.name} onChange={(e) => setSelection({ kind: 'group', name: e.target.value, member: null })} className="ml-2 border border-gray-300 rounded px-2 py-1 text-sm">
              <option value="">選択してください</option>
              {groups.map((g) => (
                <option key={g.name} value={g.name}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        ) : templateId === 'site_photobook_search' ? (
          personField(`人物（写真集の一覧に掲載中の写真集がある人物 ${photobookPersons?.length ?? '…'}人）`, personList(photobookPersons?.map((p) => p.name) ?? []))
        ) : templateId === 'site_vod_service_search' ? (
          <div className="space-y-2">
            <label className="text-xs text-gray-600 block">
              配信サービス（トップページ「配信サービスから探す」）
              <select value={sel.provider ?? ''} onChange={(e) => setSelection({ provider: e.target.value || null, name: '', kind: 'person' })} className="ml-2 border border-gray-300 rounded px-2 py-1 text-sm">
                <option value="">選択してください</option>
                {(providers ?? []).map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.name}（{p.workCount}作品）
                  </option>
                ))}
              </select>
            </label>
            {sel.provider && (
              <label className="text-xs text-gray-600 block">
                人物（サービスのページ「配信作品から人物を探す」に出る人物）
                <select value={sel.name} onChange={(e) => setSelection({ kind: 'person', name: e.target.value })} className="ml-2 border border-gray-300 rounded px-2 py-1 text-sm">
                  <option value="">選択してください</option>
                  {(providerPersons ?? []).map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}（{p.workCount}作品）
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        ) : (
          personField(templateId === 'site_three_person_search' ? '1人目' : templateId === 'site_work_cast_search' ? '出演者A（この人の出演作品から作品名で絞り込む）' : '人物')
        )}

        {templateId === 'site_group_member_search' && sel.name && (
          <label className="text-xs text-gray-600 block">
            紹介するメンバー（グループページのメンバー欄に表示される {groupMembers?.length ?? '…'}人）
            <select value={sel.member ?? ''} onChange={(e) => setSelection({ member: e.target.value || null })} className="ml-2 border border-gray-300 rounded px-2 py-1 text-sm">
              <option value="">選択してください</option>
              {(groupMembers ?? []).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
        )}

        {templateId === 'site_work_cast_search' && sel.name && (
          <div className="space-y-2">
            {castWorks && castWorks.length === 0 && <p className="text-xs text-amber-800 bg-amber-50 rounded p-2">⚠ {sel.name}の公開作品に、推しサーチに出演者が2人以上登録された作品がありません。別の人物を選んでください。</p>}
            {castWorks && castWorks.length > 0 && (
              <label className="text-xs text-gray-600 block">
                作品（出演者が2人以上登録された作品 {castWorks.length}件）
                <select value={sel.workId ?? ''} onChange={(e) => setSelection({ workId: e.target.value || null, toPerson: null })} className="ml-2 border border-gray-300 rounded px-2 py-1 text-sm max-w-full">
                  <option value="">選択してください</option>
                  {castWorks.map((w) => (
                    <option key={w.workId} value={w.workId}>
                      {w.title}
                      {w.year ? `（${w.year}）` : ''}・出演者 {w.cast.length}人
                    </option>
                  ))}
                </select>
              </label>
            )}
            {selectedWork && (
              <label className="text-xs text-gray-600 block">
                出演者B（作品ページから開く人）
                <select value={sel.toPerson ?? ''} onChange={(e) => setSelection({ toPerson: e.target.value || null })} className="ml-2 border border-gray-300 rounded px-2 py-1 text-sm">
                  <option value="">選択してください</option>
                  {selectedWork.cast.filter((c) => c !== sel.name).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}

        {templateId === 'site_three_person_search' && sel.name && (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <label key={i} className="text-xs text-gray-600 block">
                {i + 1}人目{i === 2 ? '（省略すると2人。最後の人は関連商品を見せます）' : '（2人だけのときは関連商品を見せます）'}
                <PersonCombobox
                  persons={persons.filter((p) => p.name !== sel.name)}
                  value={(sel.persons ?? [])[i] ?? ''}
                  onChange={(n) => {
                    const ps = [sel.name, (sel.persons ?? [])[1] ?? '', (sel.persons ?? [])[2] ?? ''];
                    ps[i] = n;
                    setSelection({ persons: ps.filter(Boolean) });
                  }}
                  placeholder="人物を選択"
                />
              </label>
            ))}
          </div>
        )}

        {templateId === 'site_shopping_diagnosis' && (
          <div className="flex flex-wrap gap-4 text-xs text-gray-600">
            <label>
              用途
              <select value={sel.use ?? ''} onChange={(e) => setSelection({ use: e.target.value || null })} className="ml-2 border border-gray-300 rounded px-2 py-1 text-sm">
                <option value="">選択してください</option>
                {(shopping?.uses ?? []).map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              予算
              <select value={sel.budget ?? ''} onChange={(e) => setSelection({ budget: e.target.value || null })} className="ml-2 border border-gray-300 rounded px-2 py-1 text-sm">
                <option value="">選択してください</option>
                {(shopping?.budgets ?? []).map((b) => (
                  <option key={b.value} value={b.value}>
                    {b.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {templateId === 'site_fan_card_demo' && sel.name && (
          <div className="space-y-2 text-xs">
            <p className="font-bold text-slate-700">おすすめ作品（1〜3件・選んだ順にカードに載ります）{(sel.workIds ?? []).length}/3</p>
            <div className="max-h-56 overflow-y-auto border border-gray-100 rounded divide-y divide-gray-50">
              {(cardWorks ?? []).map((w) => {
                const order = (sel.workIds ?? []).indexOf(w.id);
                return (
                  <label key={w.id} className="flex items-center gap-2 px-2 py-1 cursor-pointer hover:bg-violet-50">
                    <input
                      type="checkbox"
                      checked={order >= 0}
                      disabled={order < 0 && (sel.workIds ?? []).length >= 3}
                      onChange={() => setSelection({ workIds: order >= 0 ? (sel.workIds ?? []).filter((x) => x !== w.id) : [...(sel.workIds ?? []), w.id] })}
                    />
                    <span className="w-4 text-violet-700 font-bold">{order >= 0 ? order + 1 : ''}</span>
                    <span>
                      {w.title}
                      {w.year ? `（${w.year}）` : ''}
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="flex gap-4">
              {(['cool', 'cute'] as const).map((v) => (
                <label key={v} className="cursor-pointer">
                  <input type="radio" className="mr-1" checked={(sel.variant ?? 'cool') === v} onChange={() => setSelection({ variant: v })} />
                  {v === 'cool' ? 'ノーマル' : 'デコ'}
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 2. 締めの言葉（1本に1つ。セールのリールはセールの設定の文） */}
      <div className="space-y-1 text-xs">
        <p className="font-bold text-slate-700">締めの言葉（動画ごとに1つ）</p>
        {isSale && <p>{ctaText}（セールの設定の文。TikTok 版は従来どおり最後の CTA だけを差し替えます）</p>}
        {(isLiveHistory || isGoods) && <p>{ctaText}（固定の文。TikTok 版は従来どおり最後の CTA だけを差し替えます）</p>}
        {livePicks && (
          <div className="mt-2 rounded border border-gray-200 bg-gray-50 p-2">
            <p className="font-bold text-slate-700">紹介する公演（発売日の古い順・{livePicks.length}選。購入できると確認できた公演を優先）</p>
            <ol className="list-decimal ml-5">
              {livePicks.map((p) => (
                <li key={p.id}>
                  {p.title}（{formatLiveReleaseDate(p.releaseDate)}発売）
                  <span className={`ml-1 px-1 rounded ${p.purchaseStatus === 'unconfirmed' ? 'bg-gray-100 text-gray-600' : 'bg-emerald-50 text-emerald-700'}`}>{p.purchaseStatus === 'unconfirmed' ? '販売状況は未確認' : '購入できると確認済み'}</span>
                  <span className="block text-gray-500">{p.items.map(liveItemLabel).join('／')}</span>
                </li>
              ))}
            </ol>
            <p className="text-gray-500 mt-1">
              {value.target?.liveHistory?.layout === 'screen'
                ? '推しサーチの公開ページのスクリーンショット（トップページの検索 → ライブ特集 → 公演ごとの商品カード）で作ります。価格は撮影時に隠します。商品カードのジャケット画像は公開ページの表示のまま撮影します（紹介する公演のカードだけ。冒頭の検索・締めの画面の画像は隠します）。'
                : '価格は表示しません（撮影時に隠します）。楽天の商品画像は使いません（商品名・形式・発売日のカードで表示）。'}
              在庫切れ・販売終了と確認できた商品は紹介しません。販売状況が未確認の商品は紹介しますが、購入できるとは言いません。特典映像の内容は書きません。動画と投稿文に「{value.target?.liveHistory?.prLabel}」を入れます。
            </p>
          </div>
        )}
        {!fixedCta && (Object.keys(SITE_CTA_OPTIONS) as Array<keyof typeof SITE_CTA_OPTIONS>).map((k) => (
          <label key={k} className="block cursor-pointer">
            <input type="radio" className="mr-1" checked={value.cta === k} onChange={() => onChange({ ...value, cta: k })} />
            {SITE_CTA_OPTIONS[k].text}
            {k === 'profile' ? '（基本）' : '（別案）'}
          </label>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <button type="button" disabled={!sel.name || !readings || busy === 'generate' || (isSale && !sale) || liveNoItems} onClick={() => void generate(value)} className="px-4 py-1.5 rounded bg-violet-600 text-white text-xs font-bold disabled:bg-gray-300">
          {busy === 'generate' ? '確認中…' : value.lines ? '台本を作り直す' : '台本を生成'}
        </button>
        {stale && <span className="text-xs text-amber-700">対象・締めの言葉が変わりました。台本を作り直してください。</span>}
      </div>
      {note && <p className={`text-xs ${note.kind === 'ok' ? 'text-emerald-700' : 'text-red-600'}`}>{note.text}</p>}

      {/* 3. 台本・投稿用の情報 */}
      {lines && value.segments && (
        <div className="space-y-3">
          {unresolved.length > 0 && (
            <div className="text-xs bg-amber-50 border border-amber-200 rounded p-2 space-y-1">
              <p className="font-bold text-amber-800">読み未登録の名前があります（登録すると台本を作り直します）</p>
              {unresolved.map((t) => (
                <div key={t} className="flex items-center gap-2">
                  <span className="font-bold">{t}</span>
                  <input value={readingInputs[t] ?? ''} onChange={(e) => setReadingInputs((p) => ({ ...p, [t]: e.target.value }))} placeholder="ひらがなで" className="border border-gray-300 rounded px-2 py-0.5" />
                  <button type="button" disabled={busy === t || !(readingInputs[t] ?? '').trim()} onClick={() => void registerReading(t)} className="px-2 py-0.5 rounded border border-amber-600 text-amber-800 disabled:opacity-40">
                    登録
                  </button>
                </div>
              ))}
            </div>
          )}
          <table className="w-full text-xs border border-gray-200">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="text-left px-2 py-1 w-40">区間</th>
                <th className="text-left px-2 py-1">字幕（台本）</th>
                <th className="text-left px-2 py-1">読み（音声用）</th>
                <th className="text-right px-2 py-1 w-20">見積もり</th>
              </tr>
            </thead>
            <tbody>
              {value.segments.map((s, i) => (
                <tr key={s.id} className="border-t border-gray-100 align-top">
                  <td className="px-2 py-1 text-gray-600">
                    {s.kind === 'hook' ? '冒頭' : s.kind === 'cta' ? '締め' : s.step === 'intro' ? '冒頭の一言' : s.label}
                    {s.sub && s.kind !== 'step' && <span className="block text-gray-400">{s.sub}</span>}
                  </td>
                  <td className="px-2 py-1">
                    <input value={lines[i].text} disabled={s.kind === 'cta'} onChange={(e) => editLine(s.id, 'text', e.target.value)} className="w-full border border-gray-200 rounded px-1 py-0.5 disabled:bg-gray-50" />
                  </td>
                  <td className="px-2 py-1">
                    <input value={lines[i].kana} onChange={(e) => editLine(s.id, 'kana', e.target.value)} className={`w-full border rounded px-1 py-0.5 ${nonReadableParts(lines[i].kana).length > 0 ? 'border-red-400' : 'border-gray-200'}`} />
                  </td>
                  <td className={`px-2 py-1 text-right ${check?.overlong.includes(s.id) ? 'text-amber-700 font-bold' : 'text-gray-500'}`}>{estimateSiteSeconds(lines[i].kana).toFixed(1)}秒</td>
                </tr>
              ))}
            </tbody>
          </table>
          {check && (
            <p className={`text-xs ${check.tooLong ? 'text-red-600 font-bold' : check.total > siteTargetSecondsFor(templateId).max ? 'text-amber-700' : 'text-gray-600'}`}>
              音声なし動画の長さの見積もり {check.total.toFixed(1)}秒（目安{siteTargetSecondsFor(templateId).min}〜{siteTargetSecondsFor(templateId).max}秒・{siteMaxSecondsFor(templateId)}秒まで）
              {check.tooLong ? '。長すぎるため生成できません。文を短くしてください' : ''}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <CopyButton text={speechScript} label="音声用台本（ひらがな）をコピー" primary disabled={unreadable.length > 0} disabledTitle={`読みに漢字・英字が残っています: ${unreadable.join('・')}`} />
            {unreadable.length > 0 && <span className="text-red-600">読みに漢字・英字が残っています: {unreadable.join('・')}</span>}
          </div>
          {/* ライブDVD・Blu-ray紹介（実画面型）: 公開ページのスクリーンショットを自動で取得して確認する（撮影元のURL・プレビュー・失敗の原因・再取得） */}
          {isLiveHistory && value.target?.liveHistory?.layout === 'screen' && (
            <SiteCapturePanel
              templateId={templateId}
              personName={sel.name}
              autoKey={!stale && value.scriptKey ? JSON.stringify([sel.kind, sel.name, siteProductManifestOf(templateId, value.target)]) : null}
              buildInput={captureInput}
              disabled={stale || !!check?.tooLong}
            />
          )}

          <div className="grid grid-cols-[150px_1fr] gap-x-4 gap-y-2 text-xs border-t border-gray-100 pt-3">
            <span className="text-gray-500">動画タイトル</span>
            <span className="flex items-center gap-2">
              <span className="font-bold text-slate-800">{value.title}</span>
              {value.title && <CopyButton text={value.title} label="コピー" />}
            </span>
            <span className="text-gray-500">Instagram 投稿文案</span>
            <span className="space-y-1">
              <pre className="whitespace-pre-wrap bg-gray-50 border border-gray-200 rounded p-2 font-sans">{caption}</pre>
              {caption && <CopyButton text={caption} label="投稿文をコピー" />}
            </span>
            <span className="text-gray-500">締めの言葉（CTA）</span>
            <span>{ctaText}</span>
            {value.links && (
              <>
                <span className="text-gray-500">推奨リンク先URL</span>
                <span className="flex items-center gap-2 flex-wrap">
                  <code className="bg-gray-50 border border-gray-200 rounded px-1.5 break-all">{decodeURI(value.links.pageUrl)}</code>
                  <CopyButton text={value.links.pageUrl} label="URLをコピー" />
                  <span className="text-gray-500">推しサーチの正式なページ（将来ストーリーズのリンクスタンプにもこのURL）</span>
                </span>
                <span className="text-gray-500">UTM付きリンク</span>
                <span className="flex items-center gap-2 flex-wrap">
                  <code className="bg-gray-50 border border-gray-200 rounded px-1.5 break-all">{decodeURI(value.links.utmUrl)}</code>
                  <CopyButton text={value.links.utmUrl} label="コピー" primary />
                </span>
                <span className="text-gray-500">プロフィールのリンク用</span>
                <span className="flex items-center gap-2 flex-wrap">
                  <code className="bg-gray-50 border border-gray-200 rounded px-1.5 break-all">{value.links.profileUrl}</code>
                  <CopyButton text={value.links.profileUrl} label="コピー" />
                  <span className="text-gray-500">リールの中のURLは押せないため、動画では「{value.segments[value.segments.length - 1].sub}」を案内します</span>
                </span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

type GoodsCand = { id: string; title: string; category: string; url: string; releaseDate: string | null; edition: string | null; relation: string | null; feature?: string | null; trust?: string; official?: string; variants?: number };

/** 推しグッズ5選の商品の選択（候補から3〜5件。チェックで選び、上下で並び替え。選んだ順に動画で紹介する） */
/** 自動選定が上限に満たないときの理由（選定の条件・販売状況の判定は変えず、結果を説明するだけ） */
function GoodsShortfallNote({ shortfall }: { shortfall: GoodsShortfall | null | undefined }) {
  if (!shortfall) return null;
  return (
    <div className="rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
      <p className="font-bold">
        自動選定で選べた商品は{shortfall.picked}件です（このテンプレートの上限は{shortfall.max}件）。理由：
      </p>
      <ul className="list-disc ml-5 mt-1 space-y-0.5">
        {shortfall.reasons.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
    </div>
  );
}

function GoodsPickList({ range, candidates, shortfall, selected, onChange, byCategory = false }: { range: { min: number; max: number }; candidates: GoodsCand[] | null; shortfall?: GoodsShortfall | null; selected: string[]; onChange: (ids: string[]) => void; byCategory?: boolean }) {
  const GOODS_PICK_MIN = range.min;
  const GOODS_PICK_MAX = range.max;
  if (!candidates) return <p className="text-xs text-gray-500">商品の候補を読み込んでいます…</p>;
  if (candidates.length < GOODS_PICK_MIN) {
    return (
      <div className="space-y-2">
        <p className="text-xs text-red-700">推しサーチに掲載中の関連商品が{candidates.length}件のため作れません（{GOODS_PICK_MIN}件以上必要。関係の無い商品では埋めません）。</p>
        <GoodsShortfallNote shortfall={shortfall} />
      </div>
    );
  }
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= selected.length) return;
    const next = [...selected];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const toggle = (id: string) => {
    if (selected.includes(id)) onChange(selected.filter((x) => x !== id));
    else if (selected.length < GOODS_PICK_MAX) onChange([...selected, id]);
  };
  const info = (c: GoodsCand) =>
    [c.category, c.relation, c.releaseDate ? `${c.releaseDate}発売` : null, c.edition, c.feature, c.variants && c.variants > 1 ? `同じ作品${c.variants}点をまとめた代表` : null, c.trust === 'unverified' ? '楽天ブックス以外の店（自動では選ばない）' : null, c.official === 'unknown' ? '公式性を確認できない（自動では選ばない）' : null]
      .filter(Boolean)
      .join('・');
  return (
    <div className="space-y-2 text-xs">
      <GoodsShortfallNote shortfall={shortfall} />
      <div className="rounded border border-gray-200 bg-gray-50 p-2">
        <p className="font-bold text-slate-700">
          紹介する商品（{selected.length}件・{GOODS_PICK_MIN === GOODS_PICK_MAX ? `${GOODS_PICK_MIN}件` : `${GOODS_PICK_MIN}〜${GOODS_PICK_MAX}件`}。この順に紹介）
          {selected.length < GOODS_PICK_MIN && <span className="ml-2 text-red-700">あと{GOODS_PICK_MIN - selected.length}件選んでください</span>}
        </p>
        <ol className="list-decimal ml-5 space-y-1 mt-1">
          {selected.map((id, i) => {
            const c = byId.get(id);
            return (
              <li key={id}>
                <span className="font-bold">{c?.title ?? `（候補に無い商品 ${id}）`}</span>
                {c && <span className="text-gray-500 ml-1">{info(c)}</span>}
                <button type="button" className="ml-2 px-1 border rounded" onClick={() => move(i, -1)} disabled={i === 0}>↑</button>
                <button type="button" className="ml-1 px-1 border rounded" onClick={() => move(i, 1)} disabled={i === selected.length - 1}>↓</button>
                <button type="button" className="ml-1 px-1 border rounded text-red-700" onClick={() => toggle(id)}>外す</button>
              </li>
            );
          })}
        </ol>
      </div>
      <details>
        <summary className="cursor-pointer text-gray-600">候補から選び直す（関連の強い順・{candidates.length}件）</summary>
        {(byCategory ? [...new Set(candidates.map((c) => c.category))] : [null]).map((cat) => (
          <div key={cat ?? 'all'}>
            {cat && <p className="mt-2 font-bold text-slate-700">{cat}</p>}
            <ul className="mt-1 space-y-1">
              {candidates
                .filter((c) => cat === null || c.category === cat)
                .map((c) => (
                  <li key={c.id}>
                    <label className="cursor-pointer">
                      <input type="checkbox" className="mr-1" checked={selected.includes(c.id)} disabled={!selected.includes(c.id) && selected.length >= GOODS_PICK_MAX} onChange={() => toggle(c.id)} />
                      {c.title}
                      <span className="text-gray-500 ml-1">{info(c)}</span>
                      <a href={c.url} target="_blank" rel="noopener noreferrer sponsored" className="ml-1 underline text-gray-500">楽天</a>
                    </label>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </details>
    </div>
  );
}
