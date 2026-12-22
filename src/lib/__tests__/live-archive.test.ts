import { execSync } from 'node:child_process';
import fs from 'node:fs';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import PersonLiveArchiveSection from '@/components/live-archive/PersonLiveArchiveSection';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LIVE_ARCHIVE_GROUPS, LIVE_PERFORMANCES } from '@/lib/live-archive/catalog';
import { GROUP_LIVE_PERFORMANCES, LIVE_ARCHIVE_PERFORMANCES, SITE_EXTRA_VARIANTS } from '@/lib/live-archive/catalog-groups';
import {
  booksProductNumberOf, buildLiveArchive, countItems, filterEntries, formatReleaseDate, indexByBooksNumber, isLiveArchiveGroup,
  filterByTenure, formatLinksOf, hasLiveArchive, isInTenure, isVideoLiveItem, itemLabel, liveArchiveGroupNames,
  liveArchiveGroupsForPerson, liveArchiveTenuresForPerson, performancesOf, periodEnd, periodStart, pickSpreadPerformances, sortEntries,
  type LiveArchiveEntry,
} from '@/lib/live-archive/core';
import {
  LIVE_ARCHIVE_GA_EVENTS, liveArchiveFilterEvent, liveArchiveProductClickEvent, liveArchiveViewEvent, rakutenCampaignClickEvent,
} from '@/lib/live-archive/ga';
import { sendGaEvent } from '@/lib/ga-event';
import { currentMemberships, resolvePersonMemberships } from '@/lib/group-membership';
import {
  CONDITIONS_MAX_CHARS, UPCOMING_WINDOW_MS, campaignEndLabel, campaignPeriodLabel, liveArchiveCampaigns, liveCampaignKindOf,
  publicCampaigns, shortConditions, statusAt, type CampaignSource, type PublicCampaign,
} from '@/lib/rakuten-campaign/core';
import { EVENT_TYPES } from '@/lib/rakuten-event/core';
import type { RakutenItem } from '@/types/rakuten';

const ROOT = path.resolve(__dirname, '..', '..', '..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function item(n: string, over: Partial<RakutenItem> = {}): RakutenItem {
  return {
    id: `dv-${n}`,
    title: `title ${n}`,
    price: 5000,
    reviewCount: 0,
    reviewAverage: 0,
    imageUrl: `https://thumbnail.image.rakuten.co.jp/${n}.jpg`,
    itemUrl: `http://books.rakuten.co.jp/rb/${n}/`,
    affiliateUrl: `https://hb.afl.rakuten.co.jp/hgc/abc/?pc=https%3A%2F%2Fbooks.rakuten.co.jp%2Frb%2F${n}%2F`,
    category: 'Blu-ray・DVD',
    relevanceScore: 0,
    priceStale: false,
    priceDateLabel: '11/5時点',
    ...over,
  };
}

describe('掲載リスト（catalog）', () => {
  it('動画（video-maker）の対象は従来どおり M!LK・Snow Man・SixTONES の3グループだけ', () => {
    expect(LIVE_ARCHIVE_GROUPS.map((g) => g.groupName)).toEqual(['M!LK', 'Snow Man', 'SixTONES']);
    expect(isLiveArchiveGroup('Snow Man')).toBe(true);
    expect(isLiveArchiveGroup('乃木坂46')).toBe(false);
  });

  it('公演ID・商品番号は重複せず、発売日・確認元・形式が正しい', () => {
    const ids = new Set<string>();
    const numbers = new Set<string>();
    const groups = new Set(LIVE_ARCHIVE_GROUPS.map((g) => g.groupName));
    for (const p of LIVE_PERFORMANCES) {
      expect(p.id).toMatch(/^[a-z0-9-]+$/);
      expect(ids.has(p.id)).toBe(false);
      ids.add(p.id);
      expect(groups.has(p.groupName)).toBe(true);
      expect(p.releaseDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(p.releaseDate))).toBe(false);
      expect(p.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(p.sourceUrl.startsWith('https://')).toBe(true);
      // 確認元は公式サイト（楽天・通販サイト・Wikipedia は使わない）
      expect(new URL(p.sourceUrl).hostname).toMatch(/(^|\.)(starto\.jp|mentrecording\.jp|sixtones\.jp|sd-milk\.com)$/);
      expect(p.variants.length).toBeGreaterThan(0);
      const combos = new Set<string>();
      for (const v of p.variants) {
        expect(v.productNumber).toMatch(/^\d{6,10}$/);
        expect(numbers.has(v.productNumber)).toBe(false);
        numbers.add(v.productNumber);
        // 同じ公演で同じ形式・盤は1つだけ（先着特典版・セット等を重ねて登録しない）
        const key = `${v.format}|${v.edition}`;
        expect(combos.has(key)).toBe(false);
        combos.add(key);
      }
    }
  });

  it('映画・舞台・CD の特典映像・確認できなかった作品は登録していない', () => {
    const titles = LIVE_PERFORMANCES.map((p) => p.title).join('\n');
    expect(titles).not.toMatch(/滝沢歌舞伎|The Movie|ナイトフラワー|LOVE SONG/);
    expect(titles).not.toMatch(/ASIA TOUR 2D\.2D\./); // 公式ページでライブ本編の収録と確認できなかった
    expect(titles).not.toMatch(/SMILE POP|M!X|HAPPY! HAPPY!/); // 公式の映像作品一覧に無い・特典付きの販売形態しか無い
  });
});

describe('buildLiveArchive', () => {
  const perf = LIVE_PERFORMANCES.find((p) => p.id === 'sixtones-2024-vvs')!;

  it('掲載リストの商品番号だけを公演ごとにまとめる（商品名では判定しない）', () => {
    const index = indexByBooksNumber([
      ...perf.variants.map((v) => item(v.productNumber)),
      item('99999999', { title: 'SixTONES LIVE TOUR 2099（ライブ Blu-ray）' }), // 掲載リストに無い
    ]);
    const entries = buildLiveArchive('SixTONES', index);
    expect(entries).toHaveLength(1);
    expect(entries[0].id).toBe('sixtones-2024-vvs');
    expect(entries[0].items.map((i) => i.productNumber).sort()).toEqual(perf.variants.map((v) => v.productNumber).sort());
    expect(entries[0].releaseYear).toBe(2024);
    expect(entries[0].recorded).toBe('2024年4月22日 東京ドーム公演');
    // 初回盤→通常盤、Blu-ray→DVD の順
    expect(entries[0].items.map(itemLabel)).toEqual(['Blu-ray 初回盤', 'DVD 初回盤', 'Blu-ray 通常盤', 'DVD 通常盤']);
  });

  it('既存の楽天アフィリエイトURLをそのまま使う', () => {
    const it0 = item(perf.variants[0].productNumber);
    const [entry] = buildLiveArchive('SixTONES', indexByBooksNumber([it0]));
    expect(entry.items[0].href).toBe(it0.affiliateUrl);
    expect(entry.items[0].productId).toBe(it0.id);
  });

  it('商品データに無い盤は出さず、1つも無い公演は出さない（空なら空配列）', () => {
    expect(buildLiveArchive('SixTONES', new Map())).toEqual([]);
    const [entry] = buildLiveArchive('SixTONES', indexByBooksNumber([item(perf.variants[1].productNumber)]));
    expect(entry.items).toHaveLength(1);
  });

  it('中古・別グループの商品は使わない', () => {
    const used = item(perf.variants[0].productNumber, { isUsed: true });
    expect(buildLiveArchive('SixTONES', indexByBooksNumber([used]))).toEqual([]);
    expect(buildLiveArchive('Snow Man', indexByBooksNumber([item(perf.variants[0].productNumber)]))).toEqual([]);
  });

  it('価格は取得日時が分かる新しい価格だけ（古い・取得日時不明は null）', () => {
    const n = perf.variants.map((v) => v.productNumber);
    const [entry] = buildLiveArchive('SixTONES', indexByBooksNumber([
      item(n[0]),
      item(n[1], { priceStale: true, priceDateLabel: '2026/7/1' }),
      item(n[2], { priceDateLabel: undefined }),
      item(n[3], { price: 0 }),
    ]));
    const byNumber = new Map(entry.items.map((i) => [i.productNumber, i]));
    expect(byNumber.get(n[0])!.price).toBe(5000);
    expect(byNumber.get(n[0])!.priceDateLabel).toBe('11/5時点');
    expect(byNumber.get(n[1])!.price).toBeNull();
    expect(byNumber.get(n[2])!.price).toBeNull();
    expect(byNumber.get(n[3])!.price).toBeNull();
  });

  it('商品番号は商品URL・アフィリエイトURLの遷移先のどちらからでも取れる', () => {
    expect(booksProductNumberOf({ itemUrl: 'http://books.rakuten.co.jp/rb/17969299/', affiliateUrl: '' })).toBe('17969299');
    expect(booksProductNumberOf({ itemUrl: '', affiliateUrl: 'https://hb.afl.rakuten.co.jp/hgc/x/?pc=https%3A%2F%2Fbooks.rakuten.co.jp%2Frb%2F17969299%2F' })).toBe('17969299');
    expect(booksProductNumberOf({ itemUrl: 'https://item.rakuten.co.jp/shop/abc/', affiliateUrl: '' })).toBeNull();
  });
});

describe('並び替え・絞り込み', () => {
  const all = LIVE_PERFORMANCES.filter((p) => p.groupName === 'SixTONES').flatMap((p) => p.variants.map((v) => item(v.productNumber)));
  const entries = buildLiveArchive('SixTONES', indexByBooksNumber(all));

  it('古い順・新しい順', () => {
    expect(sortEntries(entries, 'old').map((e) => e.releaseYear)).toEqual([2020, 2021, 2022, 2023, 2024, 2025]);
    expect(sortEntries(entries, 'new').map((e) => e.releaseYear)).toEqual([2025, 2024, 2023, 2022, 2021, 2020]);
  });

  it('DVD・Blu-ray で絞り込む（元の配列は変えない）', () => {
    const dvd = filterEntries(entries, 'DVD');
    expect(dvd.every((e) => e.items.every((i) => i.format === 'DVD'))).toBe(true);
    expect(countItems(dvd) + countItems(filterEntries(entries, 'Blu-ray'))).toBe(countItems(entries));
    expect(filterEntries(entries, 'all')).toBe(entries);
    expect(countItems(entries)).toBe(24);
  });

  it('発売日の表示', () => {
    expect(formatReleaseDate('2025-06-11')).toBe('2025年6月11日');
    expect(formatReleaseDate('bad')).toBe('');
  });
});

describe('楽天のキャンペーン枠（publicCampaigns）', () => {
  const H = 60 * 60 * 1000;
  const now = Date.parse('2026-11-05T12:00:00+09:00');
  const base: CampaignSource = {
    id: 1, name: '楽天お買い物マラソン', eventType: 'marathon',
    startsAt: now - 2 * H, endsAt: now + 48 * H,
    officialUrl: 'https://event.rakuten.co.jp/campaign/point-up/marathon/', entryUrl: null,
    lastCheckedAt: now - H, visibility: 'published',
  };

  it('公開・公式確認済み・開催中のイベントを「開催中」で出す', () => {
    const [c] = publicCampaigns([base], now);
    expect(c.status).toBe('active');
    expect(c.url).toBe(base.officialUrl);
    expect(c.typeLabel).toBe('お買い物マラソン');
  });

  it('非公開・公式未確認・終了・楽天以外のURLは出さない', () => {
    expect(publicCampaigns([{ ...base, visibility: 'hidden' }], now)).toEqual([]);
    expect(publicCampaigns([{ ...base, lastCheckedAt: null }], now)).toEqual([]);
    expect(publicCampaigns([{ ...base, officialUrl: null }], now)).toEqual([]);
    expect(publicCampaigns([{ ...base, endsAt: now }], now)).toEqual([]);
    expect(publicCampaigns([{ ...base, officialUrl: 'https://example.com/marathon' }], now)).toEqual([]);
    expect(publicCampaigns([{ ...base, officialUrl: 'https://hb.afl.rakuten.co.jp/hgc/x/' }], now)).toEqual([]);
    expect(publicCampaigns([{ ...base, endsAt: base.startsAt }], now)).toEqual([]);
  });

  it('開始前は7日前から「開催予定」（開催中とは表示しない）', () => {
    const soon = { ...base, startsAt: now + 3 * H, endsAt: now + 100 * H };
    expect(publicCampaigns([soon], now)[0].status).toBe('upcoming');
    const far = { ...base, startsAt: now + UPCOMING_WINDOW_MS + H, endsAt: now + UPCOMING_WINDOW_MS + 50 * H };
    expect(publicCampaigns([far], now)).toEqual([]);
  });

  it('エントリーURLが楽天の公式ページならそちらへ、アフィリエイトの計測リンクなら公式ページへ', () => {
    const entry = 'https://event.rakuten.co.jp/campaign/point-up/marathon/entry/';
    expect(publicCampaigns([{ ...base, entryUrl: entry }], now)[0]).toMatchObject({ url: entry, isEntry: true });
    expect(publicCampaigns([{ ...base, entryUrl: 'https://hb.afl.rakuten.co.jp/hgc/x/' }], now)[0]).toMatchObject({ url: base.officialUrl, isEntry: false });
  });

  it('開催中を先、開催予定を後に並べる', () => {
    const upcoming = { ...base, id: 2, startsAt: now + H, endsAt: now + 10 * H };
    expect(publicCampaigns([upcoming, base], now).map((c) => c.id)).toEqual([1, 2]);
  });

  it('表示後の状態の確認（終了したら null）と期間の表示（日本時間）', () => {
    expect(statusAt(base, now)).toBe('active');
    expect(statusAt(base, base.endsAt)).toBeNull();
    expect(statusAt(base, base.startsAt - 1)).toBe('upcoming');
    expect(campaignPeriodLabel({ startsAt: Date.parse('2026-11-04T20:00:00+09:00'), endsAt: Date.parse('2026-11-11T01:59:00+09:00') }))
      .toBe('11月4日(水)20:00〜11月11日(水)01:59');
  });
});

describe('ライブ映像特集の楽天イベント案内（liveArchiveCampaigns）', () => {
  const H = 60 * 60 * 1000;
  const now = Date.parse('2026-11-05T12:00:00+09:00');
  const src = (over: Partial<CampaignSource>): CampaignSource => ({
    id: 1, name: '楽天お買い物マラソン', eventType: 'marathon',
    startsAt: now - 2 * H, endsAt: now + 48 * H,
    officialUrl: 'https://event.rakuten.co.jp/campaign/point-up/marathon/', entryUrl: null,
    lastCheckedAt: now - H, visibility: 'published', entryRequired: 'required', conditions: null,
    ...over,
  });
  const pick = (events: CampaignSource[], at = now) => liveArchiveCampaigns(publicCampaigns(events, at), at);

  it('楽天ブックスのDVD・Blu-ray関連キャンペーンを管理画面の種類に追加（DBの変更なしで選べる）', () => {
    expect(EVENT_TYPES).toContain('books_media');
  });

  it('買いまわり（マラソン・スーパーSALE・ブラックフライデー）と楽天ブックスのDVD・Blu-ray関連だけを2系統に分けて出す', () => {
    expect(liveCampaignKindOf('marathon')).toBe('market_kaimawari');
    expect(liveCampaignKindOf('super_sale')).toBe('market_kaimawari');
    expect(liveCampaignKindOf('black_friday')).toBe('market_kaimawari');
    expect(liveCampaignKindOf('books_media')).toBe('books_media');
    // 5と0のつく日・クーポン・その他・未知の種類は出さない（名前などから推測しない）
    for (const t of ['five_zero', 'coupon', 'other', 'unknown_type']) expect(liveCampaignKindOf(t)).toBeNull();
    const events = [
      src({ id: 1 }),
      src({ id: 2, eventType: 'five_zero', officialUrl: 'https://event.rakuten.co.jp/campaign/card/pointday/' }),
      src({ id: 3, eventType: 'books_media', name: '楽天ブックス DVD・Blu-rayポイントアップ', officialUrl: 'https://books.rakuten.co.jp/event/dvd/' }),
      src({ id: 4, eventType: 'other', name: 'ブックス DVDセール', officialUrl: 'https://books.rakuten.co.jp/event/x/' }),
    ];
    expect(pick(events).map((c) => c.id)).toEqual([1, 3]);
  });

  it('開催中だけ（開始前・終了後・非公開・公式未確認は出さない）', () => {
    expect(pick([src({ startsAt: now + H, endsAt: now + 10 * H })])).toEqual([]);
    expect(pick([src({ endsAt: now })])).toEqual([]);
    expect(pick([src({ visibility: 'hidden' })])).toEqual([]);
    expect(pick([src({ lastCheckedAt: null })])).toEqual([]);
  });

  it('終了時刻ちょうどで外れる（開いたままのページで端末の時刻で選び直したとき）', () => {
    const list = pick([src({ endsAt: now + 1000 })]);
    expect(liveArchiveCampaigns(list, now + 999)).toHaveLength(1);
    expect(liveArchiveCampaigns(list, now + 1000)).toEqual([]);
    // 選び直しても開始前に戻ったものは出さない
    expect(liveArchiveCampaigns(list, list[0].startsAt - 1)).toEqual([]);
  });

  it('同じイベント（同じID・同じリンク先）は1回だけ', () => {
    const a = src({ id: 1 });
    const list = publicCampaigns([a, src({ id: 5, name: '別名で二重登録' })], now);
    expect(liveArchiveCampaigns([...list, list[0]], now).map((c) => c.id)).toEqual([1]);
  });

  it('簡潔な参加条件：エントリーの要否＋参加条件（長いものは省略。未確認・空なら出さない）', () => {
    const [c] = pick([src({ conditions: '  エントリーのうえ、\n 楽天カードで支払い ' })]);
    expect(c.conditions).toBe('エントリーのうえ、 楽天カードで支払い');
    expect(shortConditions(c)).toBe('エントリー必要・エントリーのうえ、 楽天カードで支払い');
    expect(shortConditions({ entryRequired: 'unknown', conditions: null })).toBeNull();
    expect(shortConditions({ entryRequired: 'not_required', conditions: null })).toBe('エントリー不要');
    const long = 'あ'.repeat(CONDITIONS_MAX_CHARS + 10);
    expect(shortConditions({ entryRequired: 'unknown', conditions: long })).toBe(`${'あ'.repeat(CONDITIONS_MAX_CHARS)}…`);
  });

  it('終了日時の表示（日本時間）', () => {
    expect(campaignEndLabel({ endsAt: Date.parse('2026-11-11T01:59:00+09:00') })).toBe('11月11日(水)01:59まで');
  });
});

describe('画面・計測の配置', () => {
  it('グループページは対象グループだけコーナーを出し、既存の関連商品の前に置く', () => {
    const src = read('src/app/groups/[groupSlug]/page.tsx');
    expect(src).toContain('const liveArchiveGroup = hasLiveArchive(groupName);');
    expect(src).toContain('showLiveArchive && (');
    expect(src).toContain('const showLiveArchive = liveEntries.length > 0;');
    expect(src.indexOf('id="live-archive"')).toBeGreaterThan(0);
    expect(src.indexOf('id="live-archive"')).toBeLessThan(src.indexOf('6. 関連商品'));
    expect(src).toContain('`${groupPath}/live`');
  });

  it('GA4 のイベントを各操作の処理から送り、既存の楽天クリック計測も通す', () => {
    const browser = read('src/components/live-archive/LiveArchiveBrowser.tsx');
    const box = read('src/components/live-archive/RakutenCampaignBox.tsx');
    expect(browser).toContain('sendGaEvent(...liveArchiveViewEvent(');
    expect(browser.match(/sendGaEvent\(\.\.\.liveArchiveFilterEvent\(/g)).toHaveLength(2); // 並び替え・形式
    expect(browser).toContain('sendGaEvent(...liveArchiveProductClickEvent(');
    expect(box).toContain('sendGaEvent(...rakutenCampaignClickEvent(');
    // 既存の楽天クリック計測（/api/track・affiliate_click）も通す
    expect(browser).toContain('trackRakutenClick(');
    expect(browser).toContain('rel="noopener noreferrer sponsored"');
  });

  it('新しい GA4 イベント名は既存のイベント名と重ならない', () => {
    const names = Object.values(LIVE_ARCHIVE_GA_EVENTS);
    const files = execSync("grep -rlE \"sendGaEvent\\(|gtag\\(\" src --include=*.ts --include=*.tsx", { cwd: ROOT }).toString().trim().split('\n')
      .filter((f) => !f.includes('live-archive') && !f.includes('__tests__'));
    for (const f of files) {
      const src = read(f);
      for (const n of names) expect(src.includes(`'${n}'`), `${f} に ${n}`).toBe(false);
    }
  });

  it('一覧ページは動的に描画し、PR表記を出す。サイトマップに対象グループの一覧ページ', () => {
    const page = read('src/app/groups/[groupSlug]/live/page.tsx');
    expect(page).toContain("export const dynamic = 'force-dynamic'");
    expect(page).toContain('<PrNotice');
    expect(read('src/app/sitemap.ts')).toContain('liveArchiveGroupNames()');
    expect(read('src/app/sitemap.ts')).not.toContain('LIVE_ARCHIVE_GROUPS');
    expect(page).toContain('hasLiveArchive(groupName)');
  });
});

describe('GA4 イベント（パラメータと送信）', () => {
  const g = globalThis as unknown as { window?: unknown };
  afterEach(() => { delete g.window; });
  function mockWindow(hostname: string) {
    const gtag = vi.fn();
    g.window = { location: { hostname }, gtag };
    return gtag;
  }

  it('本番ホストでは4つのイベントがパラメータつきで gtag に渡る', () => {
    const gtag = mockWindow('oshi-search.jp');
    sendGaEvent(...liveArchiveViewEvent('snow-man', 'Snow Man', 'group_page', 5));
    sendGaEvent(...liveArchiveFilterEvent('snow-man', 'live_list', { format: 'DVD' }));
    sendGaEvent(...liveArchiveFilterEvent('snow-man', 'live_list', { sort: 'new' }));
    sendGaEvent(...liveArchiveProductClickEvent('snow-man', 'live_list',
      { id: 'snowman-2022-labo', releaseYear: 2023 }, { productId: 'dv-17520096', format: 'DVD', edition: '通常盤' }, 4, { sort: 'new', format: 'DVD' }));
    sendGaEvent(...rakutenCampaignClickEvent({ id: 7, isEntry: true, eventType: 'marathon' }, 'active', 'live_list', 'snow-man'));
    expect(gtag.mock.calls).toEqual([
      ['event', 'live_archive_view', { group_id: 'snow-man', group_name: 'Snow Man', placement: 'group_page', performance_count: 5 }],
      ['event', 'live_archive_filter', { group_id: 'snow-man', placement: 'live_list', filter_type: 'format', filter_value: 'DVD' }],
      ['event', 'live_archive_filter', { group_id: 'snow-man', placement: 'live_list', filter_type: 'sort', filter_value: 'new' }],
      ['event', 'live_archive_product_click', {
        group_id: 'snow-man', product_id: 'dv-17520096', performance_id: 'snowman-2022-labo', format: 'DVD', edition: '通常盤',
        release_year: 2023, placement: 'live_list', position: 4, sort_order: 'new', filter_format: 'DVD',
      }],
      ['event', 'rakuten_campaign_click', { rakuten_event_id: 7, campaign_status: 'active', campaign_kind: 'market_kaimawari', link_type: 'entry', placement: 'live_list', group_id: 'snow-man' }],
    ]);
  });

  it('本番以外のホスト（localhost・Preview）では送らない', () => {
    for (const host of ['localhost', 'oshi-search-git-x.vercel.app']) {
      const gtag = mockWindow(host);
      sendGaEvent(...liveArchiveViewEvent('snow-man', 'Snow Man', 'group_page', 5));
      expect(gtag).not.toHaveBeenCalled();
    }
  });

  it('パラメータに個人情報を含めない（キーは決まった項目だけ）', () => {
    const [, p] = liveArchiveProductClickEvent('x', 'y', { id: 'a', releaseYear: 2020 }, { productId: 'dv-1', format: 'DVD', edition: '通常盤' }, 1, { sort: 'old', format: 'all' });
    expect(Object.keys(p).sort()).toEqual(['edition', 'filter_format', 'format', 'group_id', 'performance_id', 'placement', 'position', 'product_id', 'release_year', 'sort_order']);
  });
});

describe('人物ページの導線', () => {
  const person = (group: string) => ({ name: 'テスト', group });

  it('現在の所属が対象グループのときだけ出す（3グループ以外は出さない）', () => {
    expect(liveArchiveGroupsForPerson(['Snow Man'])).toEqual(['Snow Man']);
    expect(liveArchiveGroupsForPerson(['乃木坂46'])).toEqual([]);
    expect(liveArchiveGroupsForPerson([])).toEqual([]);
    expect(liveArchiveGroupsForPerson(['M!LK', '乃木坂46', 'SixTONES', 'M!LK'])).toEqual(['M!LK', 'SixTONES']);
  });

  it('所属履歴：卒業・脱退した対象グループには出さず、現在の所属だけ', () => {
    const records = [
      { personName: 'テスト', groupName: 'SixTONES', activityStatus: 'graduated' as const },
      { personName: 'テスト', groupName: '別グループ', activityStatus: 'active' as const },
    ];
    const ms = resolvePersonMemberships(person('別グループ'), undefined, records as never);
    expect(liveArchiveGroupsForPerson(currentMemberships(ms).map((m) => m.groupName))).toEqual([]);
  });

  it('formerGroupNames（元所属の記録だけ）や、登録グループが卒業の人物には出さない', () => {
    const former = resolvePersonMemberships(person('別グループ'), { formerGroupNames: ['Snow Man'] }, []);
    expect(liveArchiveGroupsForPerson(currentMemberships(former).map((m) => m.groupName))).toEqual([]);
    const graduated = resolvePersonMemberships(person('M!LK'), { activityStatus: 'graduated' }, []);
    expect(liveArchiveGroupsForPerson(currentMemberships(graduated).map((m) => m.groupName))).toEqual([]);
    const active = resolvePersonMemberships(person('M!LK'), undefined, []);
    expect(liveArchiveGroupsForPerson(currentMemberships(active).map((m) => m.groupName))).toEqual(['M!LK']);
  });

  it('人物ページ：サブスク診断（配信セクション）の後・関連商品ピックアップの直前にコーナーを置き、以前の導線カードは無い', () => {
    const src = read('src/app/person/[slug]/page.tsx');
    expect(src).toContain('liveArchiveTenuresForPerson(memberships, person.name)');
    expect(src).toContain('pickSpreadPerformances(filterByTenure(entries, tenure), 3)');
    const at = src.indexOf('<PersonLiveArchiveSection');
    expect(at).toBeGreaterThan(src.indexOf('title="この人を含めてサブスク診断"'));
    expect(at).toBeLessThan(src.indexOf('<FeaturedProductsSection'));
    expect(src).toContain('listHref={`${membershipGroupHref(a.groupName)}/live`}');
    expect(src).not.toContain('LiveArchiveEntryLink');
    expect(fs.existsSync(path.join(ROOT, 'src/components/live-archive/LiveArchiveEntryLink.tsx'))).toBe(false);
    // セクション番号：既存の番号つき見出しと同じ仕組みで「LIVE ARCHIVE」
    expect(read('src/app/person/[slug]/person-graphic.css')).toContain(`section[id^="live-archive"] h2::before { content: counter(pp-sec, decimal-leading-zero) ' — LIVE ARCHIVE'; }`);
  });
});

describe('人物ページの「過去ライブ映像を発掘」コーナー', () => {
  const all = (g: string) => buildLiveArchive(g, indexByBooksNumber(
    LIVE_PERFORMANCES.filter((p) => p.groupName === g).flatMap((p) => p.variants.map((v) => item(v.productNumber))),
  ));

  it('3公演を発売時期が散らばるように選ぶ（最古・最新を含む・1公演1枠・古い順）', () => {
    expect(pickSpreadPerformances(all('SixTONES')).map((e) => e.id)).toEqual(['sixtones-2020-trackone-impact', 'sixtones-2023-kansei-in-dome', 'sixtones-2025-young-old']);
    expect(pickSpreadPerformances(all('Snow Man')).map((e) => e.id)).toEqual(['snowman-2021-mania', 'snowman-2023-idome', 'snowman-2025-on']);
    expect(pickSpreadPerformances(all('M!LK')).map((e) => e.id)).toEqual(['milk-2022-next-winner', 'milk-2024-hero', 'milk-2024-i-can-drink']);
    for (const g of ['SixTONES', 'Snow Man', 'M!LK']) {
      const ids = pickSpreadPerformances(all(g)).map((e) => e.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
    expect(pickSpreadPerformances(all('SixTONES').slice(0, 2))).toHaveLength(2);
    expect(pickSpreadPerformances([])).toEqual([]);
    // 4公演でも重複しない
    const four = pickSpreadPerformances(all('SixTONES').slice(0, 4));
    expect(new Set(four.map((e) => e.id)).size).toBe(3);
  });

  it('形式ごとに1つのリンク（通常盤を優先、Blu-ray → DVD）', () => {
    const [labo] = all('Snow Man').filter((e) => e.id === 'snowman-2022-labo');
    expect(formatLinksOf(labo).map(itemLabel)).toEqual(['Blu-ray 通常盤', 'DVD 通常盤']);
    const [nw] = all('M!LK').filter((e) => e.id === 'milk-2022-next-winner');
    expect(formatLinksOf(nw).map(itemLabel)).toEqual(['Blu-ray 通常盤', 'DVD 通常盤']);
    const onlyFirst = { ...labo, items: labo.items.filter((i) => i.edition === '初回盤') };
    expect(formatLinksOf(onlyFirst).map(itemLabel)).toEqual(['Blu-ray 初回盤', 'DVD 初回盤']);
  });

  it('表示：見出し・説明文・画像・公演名・発売年・形式・楽天リンク・一覧へのリンク。未確認の情報は出さない', () => {
    const entries = pickSpreadPerformances(all('M!LK'));
    const html = renderToString(createElement(PersonLiveArchiveSection, { id: 'live-archive', groupName: 'M!LK', entries, listHref: '/groups/M!LK/live' }));
    expect(html.startsWith('<section id="live-archive"')).toBe(true);
    expect(html).toContain('M!LK<!-- -->の過去ライブ映像を発掘');
    expect(html).toContain('好きになる前のライブもチェック！過去のDVD・Blu-rayを探してみよう。');
    expect((html.match(/<img /g) ?? [])).toHaveLength(3);
    expect(html).toContain('2022<!-- -->年発売');
    expect(html).toContain('M!LK CONCERT TOUR 2024「HERO」');
    const links = [...html.matchAll(/<a href="([^"]+)" target="_blank" rel="noopener noreferrer sponsored"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
    expect(links).toHaveLength(6); // 3公演 × Blu-ray・DVD
    expect(links.every((u) => u.startsWith('https://hb.afl.rakuten.co.jp/hgc/'))).toBe(true);
    expect(html).toContain('href="/groups/M!LK/live"');
    expect(html).toContain('M!LK<!-- -->のライブ映像をすべて見る');
    expect(html).not.toMatch(/¥|円|本人出演|出演作品|特典付き|先着/);
  });

  it('確認済みの商品が無ければ何も出さない', () => {
    expect(renderToString(createElement(PersonLiveArchiveSection, { id: 'live-archive', groupName: 'M!LK', entries: [], listHref: '/x' }))).toBe('');
  });

  it('クリック計測は既存の TrackedRakutenLink（affiliate_click）だけで、ライブ特集の新しいイベントは送らない', () => {
    const src = read('src/components/live-archive/PersonLiveArchiveSection.tsx');
    expect(src).toContain('<TrackedRakutenLink');
    expect(src).toContain("pageType: 'person'");
    expect(src).not.toMatch(/sendGaEvent|live_archive_product_click|liveArchiveProductClickEvent/);
  });
});

describe('人物ページのコーナーの楽天イベント案内', () => {
  const now = Date.now();
  const H = 60 * 60 * 1000;
  const campaign = (over: Partial<PublicCampaign> = {}): PublicCampaign => ({
    id: 11, name: '楽天お買い物マラソン', typeLabel: 'お買い物マラソン', status: 'active',
    startsAt: now - H, endsAt: now + 24 * H,
    url: 'https://event.rakuten.co.jp/campaign/point-up/marathon/entry/', isEntry: true,
    officialUrl: 'https://event.rakuten.co.jp/campaign/point-up/marathon/',
    eventType: 'marathon', entryRequired: 'required', conditions: '楽天カードで支払い', ...over,
  });
  const entries = () => buildLiveArchive('M!LK', indexByBooksNumber(
    LIVE_PERFORMANCES.filter((p) => p.groupName === 'M!LK').flatMap((p) => p.variants)
      .map((v) => ({ ...item(v.productNumber), affiliateUrl: `https://hb.afl.rakuten.co.jp/hgc/test/?pc=https%3A%2F%2Fbooks.rakuten.co.jp%2Frb%2F${v.productNumber}%2F` })),
  ));
  const render = (campaigns?: PublicCampaign[]) => renderToString(createElement(PersonLiveArchiveSection, {
    id: 'live-archive', groupName: 'M!LK', entries: pickSpreadPerformances(entries(), 3), listHref: '/groups/M!LK/live', campaigns,
  }));
  const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));

  it('キャンペーンが無いときは案内を出さない（通常のコーナーだけ）', () => {
    expect(render()).not.toContain('楽天のイベント情報');
    expect(render([])).not.toContain('楽天のイベント情報');
  });

  it('種類・イベント名・終了日時・参加条件・公式のエントリーページを出し、商品の楽天リンクは変えない', () => {
    const without = render();
    const html = render([campaign(), campaign({ id: 12, name: '楽天ブックス DVDポイントアップ', eventType: 'books_media', url: 'https://books.rakuten.co.jp/event/dvd/', isEntry: false, entryRequired: 'unknown', conditions: null })]);
    expect(html).toContain('楽天のイベント情報');
    expect(html).toContain('楽天市場の買いまわり');
    expect(html).toContain('楽天ブックスのキャンペーン');
    expect(html).toContain('楽天お買い物マラソン');
    expect(html).toMatch(/開催中・(<!-- -->)?\d+月\d+日\(.\)\d\d:\d\dまで/);
    expect(html).toMatch(/参加条件：(<!-- -->)?エントリー必要・楽天カードで支払い/);
    expect(html).toContain('エントリーページ ›');
    expect(html).toContain('楽天公式ページ ›');
    // 商品リンク（アフィリエイト）は案内の有無で変わらない。案内のリンクはアフィリエイトではなく sponsored も付けない
    const productLinks = (h: string) => hrefs(h).filter((u) => u.startsWith('https://hb.afl.rakuten.co.jp/'));
    expect(productLinks(html)).toEqual(productLinks(without));
    expect(productLinks(html).length).toBeGreaterThan(0);
    const extra = hrefs(html).filter((u) => !hrefs(without).includes(u));
    expect(extra).toEqual(['https://event.rakuten.co.jp/campaign/point-up/marathon/entry/', 'https://books.rakuten.co.jp/event/dvd/']);
    expect(html).toMatch(/href="https:\/\/event\.rakuten\.co\.jp\/campaign\/point-up\/marathon\/entry\/" target="_blank" rel="noopener noreferrer"/);
    // 商品ごとのポイント倍率・対象・値下げ・在庫を断定しない
    expect(html).not.toMatch(/ポイント\d+倍|対象商品です|値下げ|在庫あり/);
  });

  it('案内は商品カードの下・「すべて見る」の前（1ページ1回：最初のコーナーだけに渡す）', () => {
    const html = render([campaign()]);
    expect(html.indexOf('楽天のイベント情報')).toBeGreaterThan(html.lastIndexOf('楽天で見る'));
    expect(html.indexOf('楽天のイベント情報')).toBeLessThan(html.indexOf('ライブ映像をすべて見る'));
    const page = read('src/app/person/[slug]/page.tsx');
    expect(page).toContain('campaigns={i === 0 ? liveCampaigns : []}');
    // 楽天イベントの読み込みはページの案内（RakutenCampaignBanner）と共有し、案内に出したイベントは特集の枠から外す
    expect(page).toContain('liveArchiveGroups.length ? withoutCampaign(liveArchiveCampaigns(publicCampaignList, campaignsNow), pageCampaign)');
  });

  it('グループページ・一覧ページも同じ案内（特集用の抽出）を使う', () => {
    expect(read('src/app/groups/[groupSlug]/live/page.tsx')).toContain('loadLiveArchiveCampaigns(');
    expect(read('src/app/groups/[groupSlug]/page.tsx'))
      .toContain('liveArchiveGroup ? withoutCampaign(liveArchiveCampaigns(publicCampaignList, campaignsNow), pageCampaign)');
    for (const f of ['src/app/groups/[groupSlug]/page.tsx', 'src/app/groups/[groupSlug]/live/page.tsx']) {
      expect(read(f).match(/<RakutenCampaignBox/g)).toHaveLength(1);
    }
    expect(read('src/lib/live-archive/data.ts')).toContain('liveArchiveCampaigns(publicCampaigns(');
    // 一覧ページ・グループページとも商品一覧（LiveArchiveBrowser）の下に置く
    for (const f of ['src/app/groups/[groupSlug]/page.tsx', 'src/app/groups/[groupSlug]/live/page.tsx']) {
      const page = read(f);
      expect(page.indexOf('<RakutenCampaignBox')).toBeGreaterThan(page.indexOf('<LiveArchiveBrowser'));
    }
  });
});

// ── 全グループ対応（Task 242） ─────────────────────────────────────────────
describe('全グループ共通の掲載リスト（catalog-groups）', () => {
  it('対象グループは掲載リストに公演があるグループから自動で決まる（グループ名の一覧をコードに持たない）', () => {
    const names = liveArchiveGroupNames();
    for (const g of ['Snow Man', 'SixTONES', 'M!LK', '乃木坂46', 'King & Prince', 'UVERworld']) expect(names).toContain(g);
    expect(new Set(names).size).toBe(names.length);
    expect(hasLiveArchive('乃木坂46')).toBe(true);
    expect(hasLiveArchive('KEY TO LIT')).toBe(false); // ライブ映像作品が無い（楽天ブックス・公式とも確認できない）
    expect(hasLiveArchive('D-BOYS')).toBe(false); // 舞台作品のみ
    for (const g of ['日向坂46', 'FRUITS ZIPPER', 'THE ORAL CIGARETTES', 'SPYAIR', 'Number_i']) expect(hasLiveArchive(g), g).toBe(true);
    expect(hasLiveArchive('存在しないグループ')).toBe(false);
    for (const p of LIVE_ARCHIVE_PERFORMANCES) expect(hasLiveArchive(p.groupName)).toBe(true);
  });

  it('全公演：ID・商品番号は重複せず、発売日・確認元（公式サイト・レコード会社・楽天ブックス）・公演時期の形式が正しい', () => {
    const ids = new Set<string>();
    const numbers = new Set<string>();
    for (const p of LIVE_ARCHIVE_PERFORMANCES) {
      expect(p.id).toMatch(/^[a-z0-9-]+$/);
      expect(ids.has(p.id), p.id).toBe(false);
      ids.add(p.id);
      // 発売日。一次情報に発売年しか無いときだけ "YYYY"
      expect(p.releaseDate).toMatch(/^\d{4}(-\d{2}-\d{2})?$/);
      expect(Number.isNaN(Date.parse(p.releaseDate))).toBe(false);
      expect(p.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(p.sourceUrl.startsWith('https://')).toBe(true);
      // 確認元は公式サイト・レコード会社・楽天ブックス（ほかの通販サイト・Wikipedia は使わない）
      const host = new URL(p.sourceUrl).hostname;
      if (/rakuten/.test(host)) expect(host).toBe('books.rakuten.co.jp');
      expect(host).not.toMatch(/amazon|wikipedia|tower|hmv|yodobashi|oricon/);
      for (const v of [p.performedFrom, p.performedTo]) if (v !== undefined) expect(v, p.id).toMatch(/^\d{4}(-\d{2}(-\d{2})?)?$/);
      if (p.performedTo) expect(p.performedFrom).toBeTruthy();
      // 公演は発売日以前
      if (p.performedFrom) expect(periodStart(p.performedFrom)! <= periodEnd(p.releaseDate)!, p.id).toBe(true);
      expect(p.variants.length).toBeGreaterThan(0);
      const combos = new Set<string>();
      for (const v of p.variants) {
        expect(v.productNumber).toMatch(/^\d{6,10}$/);
        expect(numbers.has(v.productNumber), v.productNumber).toBe(false);
        numbers.add(v.productNumber);
        const key = `${v.format}|${v.edition ?? ''}|${v.spec ?? ''}`;
        expect(combos.has(key), `${p.id} ${key}`).toBe(false);
        combos.add(key);
      }
    }
  });

  it('catalog-groups の動画の対象グループ（Snow Man・SixTONES・M!LK）の公演はサイト専用（siteOnly）だけ（動画の対象・内容を変えない）', () => {
    const videoGroups = new Set(LIVE_ARCHIVE_GROUPS.map((g) => g.groupName));
    for (const p of GROUP_LIVE_PERFORMANCES) if (videoGroups.has(p.groupName)) expect(p.siteOnly, p.id).toBe(true);
    expect(LIVE_ARCHIVE_PERFORMANCES.slice(0, LIVE_PERFORMANCES.length)).toEqual(LIVE_PERFORMANCES);
    // サイトだけで足す盤は catalog.ts の公演にだけ付け、商品番号は掲載リスト全体で重複しない
    const ids = new Set(LIVE_PERFORMANCES.map((p) => p.id));
    const numbers = new Set(LIVE_ARCHIVE_PERFORMANCES.flatMap((p) => p.variants.map((v) => v.productNumber)));
    for (const [id, vs] of Object.entries(SITE_EXTRA_VARIANTS)) {
      expect(ids.has(id), id).toBe(true);
      for (const v of vs) { expect(numbers.has(v.productNumber), v.productNumber).toBe(false); numbers.add(v.productNumber); }
    }
  });

  it('動画の作品選定（use: video）は catalog.ts の公演・盤だけ。サイト専用の公演・サイトだけで足した盤を加えても動画用データは変わらない（Task 245）', () => {
    const extraNumbers = Object.values(SITE_EXTRA_VARIANTS).flat().map((v) => v.productNumber);
    const all = [...LIVE_ARCHIVE_PERFORMANCES.flatMap((p) => p.variants.map((v) => v.productNumber)), ...extraNumbers];
    const index = indexByBooksNumber(all.map((n) => item(n)));
    for (const g of LIVE_ARCHIVE_GROUPS.map((x) => x.groupName)) {
      expect(performancesOf(g, 'video')).toEqual(LIVE_PERFORMANCES.filter((p) => p.groupName === g));
      // 動画の生成に使う形（公演・盤・商品番号・代表画像）を固定する。変わったら動画の内容が変わる
      const video = buildLiveArchive(g, index, 'video').map((e) => ({ id: e.id, title: e.title, releaseDate: e.releaseDate, recorded: e.recorded ?? null, imageUrl: e.imageUrl, items: e.items.map((i) => [i.productNumber, i.format, i.edition ?? null, i.spec ?? null]) }));
      expect(video).toMatchSnapshot(g);
      // サイトはサイト専用の公演・盤も出す（動画用の公演はすべて含む）
      const site = buildLiveArchive(g, index, 'site');
      for (const v of video) expect(site.some((e) => e.id === v.id), v.id).toBe(true);
      const siteNumbers = new Set(site.flatMap((e) => e.items.map((i) => i.productNumber)));
      for (const p of LIVE_PERFORMANCES.filter((x) => x.groupName === g)) for (const v of SITE_EXTRA_VARIANTS[p.id] ?? []) expect(siteNumbers.has(v.productNumber), v.productNumber).toBe(true);
      for (const p of GROUP_LIVE_PERFORMANCES.filter((x) => x.groupName === g)) expect(site.some((e) => e.id === p.id), p.id).toBe(true);
    }
  });

  it('発売中止・再発売・映画・合同公演・特典つきは登録しない', () => {
    const titles = GROUP_LIVE_PERFORMANCES.map((p) => p.title).join('\n');
    expect(titles).not.toMatch(/MOMENTUM/); // timelesz episode 2：公式に発売中止
    // 嵐 5×20 FILM は「東京ドームのシューティングライブの収録」と確認できたため Task 244 で掲載（映画作品の除外は継続）
    expect(titles).not.toMatch(/THE MOVIE|ONAKAMA|BATTLE OF TOKYO|イコノイフェス|24girls/);
    // バラエティ・ドキュメンタリー・MV集・舞台（ライブ映像ではない）
    expect(titles).not.toMatch(/日向坂で会いましょう|HINABINGO|ミュージックパレード|3年目のデビュー|希望と絶望|BEST OF THE BEST CLIPS|5リオシ|Dステ|D-BOYS STAGE/);
    const numbers = new Set(GROUP_LIVE_PERFORMANCES.flatMap((p) => p.variants.map((v) => v.productNumber)));
    // 嵐の 2024 年の Blu-ray 再発売（発売日が初回発売と違う）
    for (const n of ['17970184', '17970186', '17970308', '17970310', '17970313', '18005776', '18005781']) expect(numbers.has(n)).toBe(false);
    // Debut Tour Special盤・特殊商品
    expect(numbers.has('17560407')).toBe(false);
    expect(numbers.has('18843745')).toBe(false);
  });

  it('盤の明記が無い商品は形式だけを表示する', () => {
    expect(itemLabel({ format: 'Blu-ray' })).toBe('Blu-ray');
    expect(itemLabel({ format: 'DVD', spec: 'DAY2' })).toBe('DVD（DAY2）');
    expect(itemLabel({ format: 'DVD', edition: '完全生産限定盤' })).toBe('DVD 完全生産限定盤');
  });

  it('別グループの商品は使わない（商品番号は公演のグループだけで引く）', () => {
    const nogi = GROUP_LIVE_PERFORMANCES.find((p) => p.groupName === '乃木坂46')!;
    const index = indexByBooksNumber(nogi.variants.map((v) => item(v.productNumber)));
    expect(buildLiveArchive('乃木坂46', index).map((e) => e.id)).toEqual([nogi.id]);
    expect(buildLiveArchive('櫻坂46', index)).toEqual([]);
  });

  it('同じ公演の DVD と Blu-ray は1枚のカード（形式ごとに1つのリンク。通常盤 → 盤の明記なし → 最初）', () => {
    const perf = GROUP_LIVE_PERFORMANCES.find((p) => p.id === 'uverworld-2019-unser-tokyo-dome')!;
    const [entry] = buildLiveArchive('UVERworld', indexByBooksNumber(perf.variants.map((v) => item(v.productNumber))));
    expect(formatLinksOf(entry).map((i) => i.productNumber)).toEqual(['16275831', '16275829']);
    const only = GROUP_LIVE_PERFORMANCES.find((p) => p.id === 'kingandprince-2019-concert-tour')!;
    const [e2] = buildLiveArchive('King & Prince', indexByBooksNumber(only.variants.map((v) => item(v.productNumber))));
    // Task 244 で Blu-ray 通常盤を追加したため、通常盤が優先される
    expect(formatLinksOf(e2).map(itemLabel)).toEqual(['Blu-ray 通常盤', 'DVD 通常盤']);
  });

  it('動画の対象グループの盤はすべて動画が扱える盤（isVideoLiveItem）', () => {
    for (const p of LIVE_PERFORMANCES) {
      const [entry] = buildLiveArchive(p.groupName, indexByBooksNumber(p.variants.map((v) => item(v.productNumber))));
      expect(entry.items.every(isVideoLiveItem), p.id).toBe(true);
    }
  });
});

describe('人物ページ：在籍期間に行われた公演だけ（卒業・脱退メンバー対応）', () => {
  const e = (id: string, releaseDate: string, performedFrom?: string, performedTo?: string): LiveArchiveEntry => ({
    id, title: id, releaseDate, releaseYear: Number(releaseDate.slice(0, 4)), sourceUrl: 'https://example.jp/', imageUrl: '', items: [],
    ...(performedFrom ? { performedFrom } : {}), ...(performedTo ? { performedTo } : {}),
  });

  it('期間の始まり・終わり', () => {
    expect(periodStart('2021')).toBe('2021-01-01');
    expect(periodEnd('2021')).toBe('2021-12-31');
    expect(periodStart('2021-06')).toBe('2021-06-01');
    expect(periodEnd('2021-06-07')).toBe('2021-06-07');
    expect(periodStart('不明')).toBeNull();
    expect(periodEnd(undefined)).toBeNull();
  });

  it('現在のメンバー：公演時期で判定し、加入日が分かる人には公演時期不明の公演を出さない（発売日は使わない）', () => {
    const t = { former: false, joinedAt: '2025-02-01' };
    expect(isInTenure(e('a', '2025-01-22', '2024'), t)).toBe(false);
    expect(isInTenure(e('b', '2026-03-25', '2025', '2026'), t)).toBe(true);
    expect(isInTenure(e('c', '2024-06-01'), t)).toBe(false); // 時期なし
    expect(isInTenure(e('d', '2026-01-01'), t)).toBe(false); // 時期なし・加入後に発売でも出さない（公演が加入前の可能性）
    expect(isInTenure(e('f', '2025-06-01', '2025-01-20'), t)).toBe(false); // 加入前の公演が加入後に発売
    expect(isInTenure(e('a', '2025-01-22', '2024'), { former: false })).toBe(true); // 加入日不明（グループの公演として出す）
    expect(isInTenure(e('d', '2026-01-01'), { former: false })).toBe(true);
  });

  it('卒業・脱退メンバー：脱退日以前・加入日以後と確かめられる公演だけ', () => {
    const t = { former: true, joinedAt: '2018-01-17', leftAt: '2023-05-22' };
    expect(isInTenure(e('2019', '2020-01-15', '2019-07-21'), t)).toBe(true);
    expect(isInTenure(e('2022', '2023-01-18', '2022'), t)).toBe(true);
    expect(isInTenure(e('2023', '2024-03-13', '2023'), t)).toBe(false); // 2023年中で脱退日より後の可能性
    expect(isInTenure(e('2018', '2018-12-12', '2018'), t)).toBe(false); // 2018年のどこか（加入前の可能性）
    expect(isInTenure(e('nodate', '2020-01-01'), t)).toBe(false); // 時期が無い（加入日が分かる人には確かめられない）
    expect(isInTenure(e('2019', '2020-01-15', '2019-07-21'), { former: true, joinedAt: '2018-01-17' })).toBe(false); // 脱退日不明
    expect(isInTenure(e('nodate', '2020-01-01'), { former: true, leftAt: '2021-03-31' })).toBe(false); // 公演時期不明（発売日では判定しない）
    expect(isInTenure(e('dated', '2020-01-01', '2019-08'), { former: true, leftAt: '2021-03-31' })).toBe(true); // 加入日不明・公演が脱退前
    expect(isInTenure(e('nodate', '2022-01-01'), { former: true, leftAt: '2021-03-31' })).toBe(false);
    expect(isInTenure(e('y', '2016-01-01', '2015'), { former: true, joinedAt: '2015', leftAt: '2020-01-01' })).toBe(false); // 加入が年だけ・同じ年
    expect(filterByTenure([e('x', '2020-01-15', '2019-07-21'), e('y', '2024-03-13', '2023')], t).map((x) => x.id)).toEqual(['x']);
  });

  it('活動休止中などで掲載リストの absentMembers にある人物には、在籍期間内でも出さない', () => {
    const t = { former: true, joinedAt: '2018-01-17', leftAt: '2021-03-31' };
    const k2019 = e('kingandprince-2019-concert-tour', '2020-01-15', '2019-07-21');
    expect(filterByTenure([k2019], { ...t, personName: '岩橋玄樹' })).toEqual([]);
    expect(filterByTenure([k2019], { ...t, personName: '平野紫耀' }).map((x) => x.id)).toEqual(['kingandprince-2019-concert-tour']);
  });

  it('SPYAIR：2023年4月加入の YOSUKE には IKE 在籍時（〜2021年の公演）を出さない。IKE には脱退前の公演だけ', () => {
    const spy = GROUP_LIVE_PERFORMANCES.filter((p) => p.groupName === 'SPYAIR');
    const entries = buildLiveArchive('SPYAIR', indexByBooksNumber(spy.flatMap((p) => p.variants.map((v) => item(v.productNumber)))));
    const yosuke = filterByTenure(entries, { former: false, personName: 'YOSUKE' }).map((x) => x.id);
    expect(yosuke).toEqual(['spyair-2023-jlt', 'spyair-2024-jlt', 'spyair-2025-jlt']);
    const ike = filterByTenure(entries, { former: true, personName: 'IKE', leftAt: '2022-03-31' }).map((x) => x.id);
    expect(ike).toContain('spyair-2021-re10th-hall-tour');
    expect(ike.some((id) => /2023|2024|2025/.test(id))).toBe(false);
    expect(filterByTenure(entries, { former: false, personName: 'UZ' })).toHaveLength(entries.length);
  });

  it('日向坂46：卒業日の公演（齊藤京子卒業コンサート）は出し、卒業後の公演は出さない。公式に欠席した公演は欠席者に出さない', () => {
    const hina = GROUP_LIVE_PERFORMANCES.filter((p) => p.groupName === '日向坂46');
    const entries = buildLiveArchive('日向坂46', indexByBooksNumber(hina.flatMap((p) => p.variants.map((v) => item(v.productNumber)))));
    const saito = filterByTenure(entries, { former: true, personName: '齊藤京子', joinedAt: '2016-05-08', leftAt: '2024-04-05' }).map((x) => x.id);
    expect(saito).toEqual(['hinatazaka46-3rd-hinatansai', 'hinatazaka46-4th-hinatansai', 'hinatazaka46-2024-saito-kyoko-graduation']);
    // 2022年9月加入の四期生：2022年3月の3回目（加入前）は出さず、2023年4月の4回目は出す
    const fourth = filterByTenure(entries, { former: false, joinedAt: '2022-09-21' }).map((x) => x.id);
    expect(fourth).not.toContain('hinatazaka46-3rd-hinatansai');
    expect(fourth).toContain('hinatazaka46-4th-hinatansai');
    expect(fourth).toContain('hinatazaka46-7th-hinatansai');
    // 公式に欠席が告知されたメンバー
    const hamagishi = filterByTenure(entries, { former: true, personName: '濱岸ひより', joinedAt: '2017-08-13', leftAt: '2024-12-05' }).map((x) => x.id);
    expect(hamagishi).not.toContain('hinatazaka46-3rd-hinatansai');
    expect(hamagishi).toContain('hinatazaka46-4th-hinatansai');
    const kageyama = filterByTenure(entries, { former: true, personName: '影山優佳', joinedAt: '2016-05-08', leftAt: '2023-07-19' }).map((x) => x.id);
    expect(kageyama).toEqual(['hinatazaka46-3rd-hinatansai']);
    const yamashita = filterByTenure(entries, { former: false, personName: '山下葉留花', joinedAt: '2022-09-21' }).map((x) => x.id);
    expect(yamashita).not.toContain('hinatazaka46-4th-hinatansai');
  });

  it('乃木坂46 11th：DAY1 だけ休演した阪口珠美には 5DAYS 盤だけ、全日休演の掛橋沙耶香にはどちらも出さない', () => {
    const nogi = GROUP_LIVE_PERFORMANCES.filter((p) => p.groupName === '乃木坂46');
    const entries = buildLiveArchive('乃木坂46', indexByBooksNumber(nogi.flatMap((p) => p.variants.map((v) => item(v.productNumber)))));
    const ids = (personName: string, joinedAt: string, leftAt: string) =>
      filterByTenure(entries, { former: true, personName, joinedAt, leftAt }).map((x) => x.id).filter((id) => id.includes('11th'));
    expect(ids('阪口珠美', '2016-09-04', '2024-07-15')).toEqual(['nogizaka46-11th-birthday-live']);
    expect(ids('掛橋沙耶香', '2018-12-03', '2024-08-19')).toEqual([]);
    expect(ids('齋藤飛鳥', '2011-08-21', '2023-05-18')).toEqual([]); // 公式に「出演いたしません」
    // 櫻坂46 3rd：休養中だった小池美波には出さない
    const saku = GROUP_LIVE_PERFORMANCES.filter((p) => p.groupName === '櫻坂46');
    const sakuEntries = buildLiveArchive('櫻坂46', indexByBooksNumber(saku.flatMap((p) => p.variants.map((v) => item(v.productNumber)))));
    const koike = filterByTenure(sakuEntries, { former: true, personName: '小池美波', joinedAt: '2015-08-21', leftAt: '2025-05-30' }).map((x) => x.id);
    expect(koike).not.toContain('sakurazaka46-3rd-anniversary-live');
    expect(filterByTenure(sakuEntries, { former: false, personName: '松田里奈', joinedAt: '2018-11-29' }).map((x) => x.id)).toContain('sakurazaka46-3rd-anniversary-live');
    expect(ids('佐藤楓', '2016-09-04', '2025-05-06').sort()).toEqual(['nogizaka46-11th-birthday-live', 'nogizaka46-11th-birthday-live-day1']);
    // 8th：新4期生（2020年2月16日加入）は出演が公式に確認できないため出さない
    const kuromi = filterByTenure(entries, { former: false, personName: '黒見明香', joinedAt: '2020-02-16' }).map((x) => x.id);
    expect(kuromi).not.toContain('nogizaka46-8th-birthday-live');
  });

  it('Task 244：公式に欠席・休養が告知されたメンバーには拡充した公演を出さない', () => {
    const ids = (g: string, name: string, t: { former: boolean; joinedAt?: string; leftAt?: string }) => {
      const perfs = GROUP_LIVE_PERFORMANCES.filter((p) => p.groupName === g);
      const entries = buildLiveArchive(g, indexByBooksNumber(perfs.flatMap((p) => p.variants.map((v) => item(v.productNumber)))));
      return filterByTenure(entries, { ...t, personName: name }).map((x) => x.id);
    };
    // 乃木坂46：中元日芽香（2017年1月〜活動休止）・北野日奈子（2017年11月〜休養）
    expect(ids('乃木坂46', '中元日芽香', { former: true, joinedAt: '2011-08-21', leftAt: '2017-11-06' })).not.toContain('nogizaka46-5th-birthday-live');
    expect(ids('乃木坂46', '中元日芽香', { former: true, joinedAt: '2011-08-21', leftAt: '2017-11-06' })).toContain('nogizaka46-4th-birthday-live');
    expect(ids('乃木坂46', '北野日奈子', { former: true, joinedAt: '2013-03-28', leftAt: '2022-04-30' })).not.toContain('nogizaka46-6th-birthday-live');
    expect(ids('乃木坂46', '中村麗乃', { former: true, joinedAt: '2016-09-04', leftAt: '2025-06-26' })).not.toContain('nogizaka46-13th-birthday-live');
    // 欅坂46：欅共和国2018 は志田愛佳・今泉佑唯が出演見合わせ
    expect(ids('欅坂46', '志田愛佳', { former: true, joinedAt: '2015-08-21', leftAt: '2018-11-16' })).toEqual(['keyakizaka46-2017-keyaki-kyowakoku']);
    // timelesz（Sexy Zone 時代）：松島聡は休養中の PAGES・POPxSTEP!? に出さない。2025年加入のメンバーには出さない
    const sou = ids('timelesz', '松島聡', { former: false, joinedAt: '2011-09-29' });
    expect(sou).toContain('sexyzone-2018-repainting-tour');
    expect(sou).not.toContain('sexyzone-2019-pages');
    expect(sou).not.toContain('sexyzone-2020-popxstep');
    expect(ids('timelesz', '寺西拓人', { former: false, joinedAt: '2025-02-15' }).some((id) => id.startsWith('sexyzone-'))).toBe(false);
    // UVERworld：誠果（2014年加入）には加入前の公演を出さない
    const seika = ids('UVERworld', '誠果', { former: false, joinedAt: '2014-03-26' });
    expect(seika).not.toContain('uverworld-2010-last-tour-final');
    expect(seika).toContain('uverworld-2014-kyocera-dome');
  });

  it('Task 244：再発売・レーベル移管の再出品・区別できない盤・保留作品は掲載しない', () => {
    const numbers = new Set(GROUP_LIVE_PERFORMANCES.flatMap((p) => p.variants.map((v) => v.productNumber)));
    for (const n of ['17169778', '17888162', '18005770', '18005780', '17970183', '17970311', '11377599']) expect(numbers.has(n), n).toBe(false); // 再発売・再出品
    for (const n of ['14604644', '14604645', '11528124', '11528138', '13455554', '13811647']) expect(numbers.has(n), n).toBe(false); // 盤の違いが確認できない
    const titles = GROUP_LIVE_PERFORMANCES.map((p) => p.title).join('\n');
    expect(titles).not.toMatch(/ALL or NOTHING|Johnny's Dome Theatre|^ARASHI AROUND ASIA$/m); // 収録内容・ライブ映像であることを確認できるまで保留
    expect(GROUP_LIVE_PERFORMANCES.some((p) => p.id === 'arashi-5x20-film')).toBe(true); // ライブ本編（東京ドームのシューティングライブ）と確認
  });

  it('発売年しか分からない作品：年だけを表示する（日付を作らない）。在籍判定は公演時期だけで行う', () => {
    expect(formatReleaseDate('2021')).toBe('2021年');
    expect(formatReleaseDate('2021-06-07')).toBe('2021年6月7日');
    expect(isInTenure(e('yr', '2021'), { former: true, leftAt: '2022-01-01' })).toBe(false); // 公演時期なし
    expect(isInTenure(e('yr', '2021', '2020'), { former: true, leftAt: '2021-01-01' })).toBe(true);
    expect(isInTenure(e('yr', '2021', '2020'), { former: false, joinedAt: '2020-06-01' })).toBe(true); // 2020年のどこか＝加入後の可能性（現メンバーはグループの公演として出す）
    expect(isInTenure(e('yr', '2021', '2020'), { former: false, joinedAt: '2021-01-01' })).toBe(false);
  });

  it('コーナーを出すグループ：現在の所属を先に、卒業・脱退は在籍期間つきで後に。formerGroupNames だけ・対象外のグループは出さない', () => {
    const person = { name: 'テスト', group: 'KEY TO LIT' };
    const records = [
      { personName: 'テスト', groupName: 'King & Prince', activityStatus: 'withdrawn' as const, joinedAt: '2018-01-17', leftAt: '2023-05-22' },
      { personName: 'テスト', groupName: 'KEY TO LIT', activityStatus: 'active' as const, joinedAt: null, leftAt: null },
    ];
    const ms = resolvePersonMemberships(person, { formerGroupNames: ['乃木坂46'] }, records);
    expect(liveArchiveTenuresForPerson(ms)).toEqual([
      { groupName: 'King & Prince', tenure: { former: true, joinedAt: '2018-01-17', leftAt: '2023-05-22' } },
    ]);
    expect(liveArchiveTenuresForPerson(ms, 'テスト')[0].tenure.personName).toBe('テスト');
    const current = resolvePersonMemberships({ name: 'B', group: '乃木坂46' }, { activityStatus: 'active', joinedAt: '2025-02-01' }, []);
    expect(liveArchiveTenuresForPerson(current)).toEqual([{ groupName: '乃木坂46', tenure: { former: false, joinedAt: '2025-02-01' } }]);
    expect(liveArchiveTenuresForPerson(resolvePersonMemberships({ name: 'C', group: 'D-BOYS' }, undefined, []))).toEqual([]);
  });
});
