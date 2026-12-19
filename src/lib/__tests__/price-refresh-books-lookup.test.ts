import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { RakutenItem } from '@/types/rakuten';
import type { ProductCategory } from '@/types/person';

// ── 以下の偽物は src/lib/__tests__/price-refresh.test.ts と同じ（DB はメモリ上・OpenAI は呼ばれたら数える）──

// ── OpenAI・AI判定・判定保存（呼ばれたら数える。factory が実行された＝モジュールが読み込まれた）──
const spies = vi.hoisted(() => ({
  openaiConstructed: 0,
  openaiCreate: vi.fn(),
  judgeProducts: vi.fn(),
  saveVerdict: vi.fn(),
  getAllVerdicts: vi.fn(),
  aiJudgeLoaded: false,
  judgmentStoreLoaded: false,
}));
vi.mock('openai', () => ({
  default: vi.fn(() => { spies.openaiConstructed++; return { chat: { completions: { create: spies.openaiCreate } } }; }),
}));
vi.mock('@/lib/ai-judge', () => {
  spies.aiJudgeLoaded = true;
  return { judgeProducts: spies.judgeProducts, shouldAutoApprove: () => false, PROMPT_VERSION: 'v3' };
});
vi.mock('@/lib/judgment-store', () => {
  spies.judgmentStoreLoaded = true;
  return { saveVerdict: spies.saveVerdict, getAllVerdicts: spies.getAllVerdicts };
});

// ── 楽天API ──
const rakuten = vi.hoisted(() => ({ getProductsByCategory: vi.fn() }));
vi.mock('@/lib/rakuten', () => rakuten);

// ── DB（products 行をメモリ上で再現）──
const db = vi.hoisted(() => ({ rows: [] as { personName: string; category: string; items: RakutenItem[]; fetchedAt: Date }[], upserts: 0, failOnUpsert: 0 }));
vi.mock('@/db/write', () => ({
  upsertProduct: vi.fn(async (personName: string, category: string, items: RakutenItem[], fetchedAt: number) => {
    db.upserts++;
    if (db.failOnUpsert && db.upserts >= db.failOnUpsert) throw new Error('db down');
    const row = db.rows.find((r) => r.personName === personName && r.category === category);
    if (row) { row.items = structuredClone(items); row.fetchedAt = new Date(fetchedAt); }
    else db.rows.push({ personName, category, items: structuredClone(items), fetchedAt: new Date(fetchedAt) });
  }),
  // 価格更新専用モードの保存（既存行の UPDATE だけ。行が無ければ何もしない）
  updateProductItemsOnly: vi.fn(async (personName: string, category: string, items: RakutenItem[], fetchedAt: number) => {
    db.upserts++;
    if (db.failOnUpsert && db.upserts >= db.failOnUpsert) throw new Error('db down');
    const row = db.rows.find((r) => r.personName === personName && r.category === category);
    if (!row) return false;
    row.items = structuredClone(items); row.fetchedAt = new Date(fetchedAt);
    return true;
  }),
  insertWorkStatusHistory: vi.fn(),
  hasIdempotencyKey: vi.fn().mockResolvedValue(false),
}));
vi.mock('@/db/client', () => ({
  db: { select: () => ({ from: () => ({ where: async () => structuredClone(db.rows) }) }) },
  neonSql: vi.fn(),
}));


// 使用権（セッション）の数を数えるため、共通の呼び出し制御は本物を使いつつ withRakutenApiSession だけ包む
const gate = vi.hoisted(() => ({ sessions: 0 }));
vi.mock('@/lib/rakuten-api-gate', async () => {
  const actual = await vi.importActual<typeof import('../rakuten-api-gate')>('../rakuten-api-gate');
  return { ...actual, withRakutenApiSession: (...args: Parameters<typeof actual.withRakutenApiSession>) => { gate.sessions++; return actual.withRakutenApiSession(...args); } };
});

import { LOOKUP_CHUNK, booksSearchKeyword, lookupPricesByCode, matchBooksResult, selectLookupCandidates, type CachedLookup } from '../price-refresh';
import { __resetRakutenApiGateForTests } from '../rakuten-api-gate';

// 楽天ブックスの商品のコード指定（楽天ブックス総合検索APIで商品名検索 → 商品番号が完全一致したものだけ。src/lib/price-refresh.ts）
const PERSON = '上白石萌歌';
const aff = (pageUrl: string) => `https://hb.afl.rakuten.co.jp/hgc/abc.def/?pc=${encodeURIComponent(pageUrl)}&m=x`;
function book(num: string, over: Partial<RakutenItem> = {}): RakutenItem {
  return { id: `mn-${num}`, title: `上白石萌歌 作品 ${num}`, price: 2000, reviewCount: 0, reviewAverage: 0, imageUrl: `https://thumbnail.image.rakuten.co.jp/${num}.jpg`,
    itemUrl: aff(`https://item.rakuten.co.jp/book/${num}/`), affiliateUrl: aff(`https://item.rakuten.co.jp/book/${num}/`), category: '写真集', relevanceScore: 0, ...over };
}
const seed = (category: ProductCategory, items: RakutenItem[]) =>
  db.rows.push({ personName: PERSON, category, items: structuredClone(items), fetchedAt: new Date(Date.UTC(2026, 6, 1)) });
const rowItems = (category: ProductCategory) => db.rows.find((r) => r.category === category)?.items ?? [];
const booksItem = (num: string, price: number, availability: string) => ({ Item: { itemUrl: `https://books.rakuten.co.jp/rb/${num}/`, itemPrice: price, availability } });
const okRes = (items: unknown[]) => ({ ok: true, status: 200, json: async () => ({ count: items.length, Items: items }) });
const cands = (items: RakutenItem[], category: ProductCategory = '写真集') => selectLookupCandidates({ [category]: { products: items } }, { nowMs: Date.now(), freshMs: 0, limit: 50 });

describe('検索語（保存中の商品名から作る）', () => {
  it.each([
    ['連続ドラマW 宮部みゆき「ソロモンの偽証」 [ 上白石萌歌 ]', '連続ドラマW 宮部みゆき ソロモンの偽証'],
    ['【先着特典】パンダより恋が苦手な私たち DVD-BOX(オリジナルフォンタブ)', 'パンダより恋が苦手な私たち DVD-BOX'],
    ['映画『子供はわかってあげない』Blu-ray豪華版【Blu-ray】 [ 上白石萌歌 ]', '映画 子供はわかってあげない Blu-ray豪華版'],
    ['上白石萌歌 ～虹とシマウマ～ [ 上白石萌歌 ]', '上白石萌歌 虹とシマウマ'],
    ['本 1', '本'],
  ])('%s → %s', (title, kw) => {
    expect(booksSearchKeyword(title)).toBe(kw);
  });
  it('作れない（記号だけ・1文字の半角だけ）なら null。長い商品名は最大4語・40文字', () => {
    expect(booksSearchKeyword('【特典】 [ ] !')).toBeNull();
    expect(booksSearchKeyword('a b')).toBeNull();
    expect(booksSearchKeyword(undefined)).toBeNull();
    const kw = booksSearchKeyword('あいうえおかきくけこ さしすせそたちつてと なにぬねのはひふへほ まみむめもやゆよらり わをん')!;
    expect(kw.split(' ').length).toBeLessThanOrEqual(4);
    expect(kw.length).toBeLessThanOrEqual(40);
  });
});

describe('照合（商品番号の完全一致だけを採用）', () => {
  const stored = book('18561043');
  it('同じ商品番号で購入できれば価格を返す（在庫あり〜予約受付中 1〜5）', () => {
    for (const a of ['1', '2', '3', '4', '5']) expect(matchBooksResult([booksItem('18561043', 19541, a).Item], stored)).toEqual({ kind: 'found', price: 19541 });
  });
  it('似た商品名の別の版・別の商品だけなら採用しない（mismatched）', () => {
    expect(matchBooksResult([booksItem('18561042', 19000, '1').Item, booksItem('17000000', 6000, '1').Item], stored)).toEqual({ kind: 'mismatched' });
  });
  it('0件なら not_found', () => {
    expect(matchBooksResult([], stored)).toEqual({ kind: 'not_found' });
  });
  it('品切れ・販売終了（空）・メーカーに在庫確認（6）・価格が無いものは購入できると確認できないため反映しない（unavailable）', () => {
    expect(matchBooksResult([booksItem('18561043', 19541, '').Item], stored)).toEqual({ kind: 'unavailable' });
    expect(matchBooksResult([booksItem('18561043', 19541, '6').Item], stored)).toEqual({ kind: 'unavailable' });
    expect(matchBooksResult([booksItem('18561043', 0, '1').Item], stored)).toEqual({ kind: 'unavailable' });
  });
  it('楽天市場の商品（books: でない）には使わない', () => {
    const ichiba = { ...stored, itemUrl: 'https://item.rakuten.co.jp/shop/x/', affiliateUrl: '' };
    expect(matchBooksResult([booksItem('18561043', 19541, '1').Item], ichiba)).toEqual({ kind: 'mismatched' });
  });
});

describe('コード指定の取得（楽天ブックス）', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    db.rows.length = 0; db.upserts = 0;
    __resetRakutenApiGateForTests();
    process.env.RAKUTEN_APP_ID = 'test-app'; process.env.RAKUTEN_ACCESS_KEY = 'test-key';
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  const urlOf = (i: number) => new URL(String(fetchMock.mock.calls[i][0]));

  it('楽天ブックス総合検索APIを商品名で検索し（品切れも含めて返させる）、一致した商品の価格の項目だけを更新する', async () => {
    const a = book('17184798', { title: '連続ドラマW 宮部みゆき「ソロモンの偽証」 [ 上白石萌歌 ]', price: 12505 });
    seed('写真集', [a]);
    fetchMock.mockResolvedValueOnce(okRes([booksItem('17184798', 13376, '1')]));
    const r = await lookupPricesByCode(PERSON, cands([a]));
    const u = urlOf(0);
    expect(`${u.origin}${u.pathname}`).toBe('https://openapi.rakuten.co.jp/services/api/BooksTotal/Search/20170404');
    expect(u.searchParams.get('keyword')).toBe('連続ドラマW 宮部みゆき ソロモンの偽証');
    expect(u.searchParams.get('outOfStockFlag')).toBe('1');
    expect(u.searchParams.get('itemCode')).toBeNull();
    expect(r).toMatchObject({ attempted: 1, applied: 1, notFound: 0, mismatched: 0, unavailable: 0, stoppedBy: 'done' });
    const [after] = rowItems('写真集');
    expect(after).toEqual({ ...a, price: 13376, priceFetchedAt: expect.any(Number) }); // 商品名・ID・URL・アフィリエイトURL・画像は不変
  });

  it('似た商品名の別の版だけが返ったら更新しない（別商品への誤照合をしない）', async () => {
    const a = book('18561043', { title: '【先着特典】パンダより恋が苦手な私たち DVD-BOX(オリジナルフォンタブ)', price: 19541 });
    seed('写真集', [a]);
    fetchMock.mockResolvedValueOnce(okRes([booksItem('18561042', 15000, '1'), booksItem('18561044', 9000, '1'), booksItem('18000000', 5000, '1')]));
    const r = await lookupPricesByCode(PERSON, cands([a]));
    expect(r).toMatchObject({ applied: 0, mismatched: 1 });
    expect(rowItems('写真集')[0]).toEqual(a);
    expect(db.upserts).toBe(0);
  });

  it('同じ商品番号でも品切れ・販売終了なら価格・取得日時とも変えない', async () => {
    const a = book('16982113', { price: 5104 });
    seed('写真集', [a]);
    fetchMock.mockResolvedValueOnce(okRes([booksItem('16982113', 3980, '')]));
    const r = await lookupPricesByCode(PERSON, cands([a]));
    expect(r).toMatchObject({ applied: 0, unavailable: 1 });
    expect(rowItems('写真集')[0]).toEqual(a);
  });

  it('30%以上の変動は反映せず確認待ちにする（既存のルール）', async () => {
    const a = book('11462860', { price: 2803 });
    seed('写真集', [a]);
    fetchMock.mockResolvedValueOnce(okRes([booksItem('11462860', 1500, '1')]));
    const r = await lookupPricesByCode(PERSON, cands([a]));
    expect(r.applied).toBe(0);
    expect(r.reviews).toEqual([{ category: '写真集', id: a.id, previousPrice: 2803, fetchedPrice: 1500, changeRate: -0.465, reason: 'price_change_30pct' }]);
    expect(rowItems('写真集')[0]).toEqual(a);
  });

  it('429 は再試行せず残りを呼ばずに終了（何も変えない）', async () => {
    const items = [book('1'), book('2')];
    seed('写真集', items);
    fetchMock.mockResolvedValue({ ok: false, status: 429, headers: { get: () => null } });
    const r = await lookupPricesByCode(PERSON, cands(items));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(r.stoppedBy).toBe('rate_limited');
    expect(db.upserts).toBe(0);
  });

  it('503 が3回続いたら終了し、価格は変えない（次回はその商品から取り直す）', async () => {
    const items = [book('1'), book('2'), book('3'), book('4')];
    seed('写真集', items);
    fetchMock.mockResolvedValue({ ok: false, status: 503, headers: { get: () => null } });
    const r = await lookupPricesByCode(PERSON, cands(items));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(r).toMatchObject({ stoppedBy: 'upstream_errors', failed: 3 });
    expect(rowItems('写真集')).toEqual(items);
  }, 15000);

  it('検索語が作れない商品は API を呼ばず、変えない', async () => {
    const a = book('5', { title: '【特典】 [ ]' });
    seed('写真集', [a]);
    const r = await lookupPricesByCode(PERSON, cands([a]));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(r).toMatchObject({ attempted: 0, notFound: 1 });
  });

  it('取得できなかった結果も共有キャッシュに残し、期限内は他の人物の同じ商品で API を呼ばない（価格も変えない）', async () => {
    const m = new Map<string, CachedLookup>();
    const cache = { getMany: async (codes: readonly string[]) => new Map(codes.filter((c) => m.has(c)).map((c) => [c, m.get(c)!])), setMany: async (es: readonly CachedLookup[]) => { es.forEach((e) => m.set(e.itemCode, e)); } };
    const a = book('16982113');
    seed('写真集', [a]);
    fetchMock.mockResolvedValueOnce(okRes([booksItem('16982113', 3980, '')]));
    await lookupPricesByCode(PERSON, cands([a]), { cache });
    expect(m.get('book:16982113')).toMatchObject({ price: 0, status: 'unavailable' });
    const r2 = await lookupPricesByCode(PERSON, cands([a]), { cache });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(r2).toMatchObject({ attempted: 0, fromCache: 1, applied: 0 });
    expect(rowItems('写真集')[0]).toEqual(a);
  });

  it('楽天市場の商品（数字の itemCode）は従来どおり楽天市場商品検索APIで itemCode 指定', async () => {
    const page = 'https://item.rakuten.co.jp/shop/10001/';
    const it1 = { ...book('x'), id: 'ich-shop:10001', itemUrl: aff(page), affiliateUrl: aff(page), itemCode: 'shop:10001', category: 'グッズ' } as RakutenItem;
    seed('グッズ', [it1]);
    fetchMock.mockResolvedValueOnce(okRes([{ Item: { itemCode: 'shop:10001', itemPrice: 2100 } }]));
    const r = await lookupPricesByCode(PERSON, cands([it1], 'グッズ'));
    const u = urlOf(0);
    expect(`${u.origin}${u.pathname}`).toBe('https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701');
    expect(u.searchParams.get('itemCode')).toBe('shop:10001');
    expect(r.applied).toBe(1);
  });
});

describe('価格更新中でも他の処理が楽天APIを使えるよう、使用権を短く区切る', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    db.rows.length = 0; db.upserts = 0; gate.sessions = 0;
    __resetRakutenApiGateForTests();
    process.env.RAKUTEN_APP_ID = 'test-app'; process.env.RAKUTEN_ACCESS_KEY = 'test-key';
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  const many = (n: number) => Array.from({ length: n }, (_, i) => book(String(1000 + i), { title: `上白石萌歌 作品 ${1000 + i}` }));

  it(`コード指定は ${LOOKUP_CHUNK} 件ごとに使用権を返して取り直す（25件なら3回）。すべて処理する`, async () => {
    const items = many(25);
    seed('写真集', items);
    fetchMock.mockImplementation(async (url: string) => {
      const kw = new URL(url).searchParams.get('keyword')!;
      const num = kw.match(/(\d{4})$/)![1];
      return okRes([booksItem(num, 2100, '1')]);
    });
    const r = await lookupPricesByCode(PERSON, cands(items), { leaseYieldMs: 0 });
    expect(gate.sessions).toBe(3);
    expect(r).toMatchObject({ attempted: 25, applied: 25, stoppedBy: 'done' });
  }, 60000);

  it('429 を受けたら残りの区切りも呼ばない', async () => {
    const items = many(25);
    seed('写真集', items);
    let n = 0;
    fetchMock.mockImplementation(async () => (++n === 12 ? { ok: false, status: 429, headers: { get: () => null } } : okRes([])));
    const r = await lookupPricesByCode(PERSON, cands(items), { leaseYieldMs: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(12);
    expect(r.stoppedBy).toBe('rate_limited');
    expect(gate.sessions).toBe(2);
    expect(db.upserts).toBe(0);
  }, 60000);

  it('503 の連続は区切りをまたいでも数える（10・11・12件目で止まる）', async () => {
    const items = many(25);
    seed('写真集', items);
    let n = 0;
    fetchMock.mockImplementation(async () => (++n >= 10 ? { ok: false, status: 503, headers: { get: () => null } } : okRes([])));
    const r = await lookupPricesByCode(PERSON, cands(items), { leaseYieldMs: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(12);
    expect(r).toMatchObject({ stoppedBy: 'upstream_errors', failed: 3 });
  }, 60000);
});

describe('販売状況の記録（PRICE_REFRESH_STOCK_FIELDS=1 のときだけ。価格の取得日時とは別）', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    db.rows.length = 0; db.upserts = 0;
    __resetRakutenApiGateForTests();
    process.env.RAKUTEN_APP_ID = 'test-app'; process.env.RAKUTEN_ACCESS_KEY = 'test-key';
    process.env.PRICE_REFRESH_STOCK_FIELDS = '1';
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => { delete process.env.PRICE_REFRESH_STOCK_FIELDS; });

  it('購入できる（在庫あり）: 価格と販売状況 available を同じ日時で記録。予約受付中・メーカー取り寄せは価格は従来どおり反映し、販売状況は区別する', async () => {
    seed('写真集', [book('100'), book('101'), book('102')]);
    fetchMock.mockResolvedValueOnce(okRes([booksItem('100', 2100, '1')])).mockResolvedValueOnce(okRes([booksItem('101', 2100, '5')])).mockResolvedValueOnce(okRes([booksItem('102', 2100, '4')]));
    const r = await lookupPricesByCode(PERSON, cands([book('100'), book('101'), book('102')]));
    const [a, b, c] = rowItems('写真集');
    expect(r.applied).toBe(3);
    expect(a.stockStatus).toBe('available');
    expect(a.stockCheckedAt).toBe(a.priceFetchedAt);
    expect(b.stockStatus).toBe('preorder');
    expect(c.stockStatus).toBe('backorder');
  });

  it('メーカーに在庫確認（unavailable）・在庫状況が空（unknown＝品切れと断定しない）・見つからない（not_found）・別の商品番号だけ（mismatched）: 価格は変えず販売状況だけ記録', async () => {
    seed('写真集', [book('200'), book('201'), book('202'), book('203')]);
    fetchMock
      .mockResolvedValueOnce(okRes([booksItem('200', 2000, '6')]))
      .mockResolvedValueOnce(okRes([booksItem('201', 2000, '')]))
      .mockResolvedValueOnce(okRes([]))
      .mockResolvedValueOnce(okRes([booksItem('999', 2000, '1')]));
    const r = await lookupPricesByCode(PERSON, cands([book('200'), book('201'), book('202'), book('203')]));
    const items = rowItems('写真集');
    expect(r.applied).toBe(0);
    expect(r.stockApplied).toBe(4);
    expect(items.map((x) => x.stockStatus)).toEqual(['unavailable', 'unknown', 'not_found', 'mismatched']);
    for (const x of items) { expect(x.price).toBe(2000); expect(x.priceFetchedAt).toBeUndefined(); expect(x.stockCheckedAt).toBeGreaterThan(0); }
  });

  it('楽天市場: 返らなければ unavailable、別の商品コードなら mismatched（価格は変えない）', async () => {
    const page = (n: string) => `https://item.rakuten.co.jp/shop/${n}/`;
    const g = (n: string) => ({ ...book(n), id: `ich-shop:${n}`, itemUrl: aff(page(n)), affiliateUrl: aff(page(n)), itemCode: `shop:${n}`, category: 'グッズ' }) as RakutenItem;
    seed('グッズ', [g('1'), g('2')]);
    fetchMock.mockResolvedValueOnce(okRes([])).mockResolvedValueOnce(okRes([{ Item: { itemCode: 'shop:3', itemPrice: 100 } }]));
    await lookupPricesByCode(PERSON, cands([g('1'), g('2')], 'グッズ'));
    expect(rowItems('グッズ').map((x) => x.stockStatus)).toEqual(['unavailable', 'mismatched']);
  });

  it('共有キャッシュの「購入できない」結果（期限内）は楽天APIを呼ばずに販売状況として記録する', async () => {
    seed('写真集', [book('300'), book('301')]);
    const at = Date.now() - 1000;
    const cache = { getMany: async () => new Map<string, CachedLookup>([
      ['book:300', { itemCode: 'book:300', price: 0, fetchedAt: at, status: 'unavailable', stock: 'unavailable' }],
      // 販売状況の記録が無い古いキャッシュ（内訳が分からない）は販売状況を記録しない
      ['book:301', { itemCode: 'book:301', price: 0, fetchedAt: at, status: 'unavailable' }],
    ]), setMany: async () => {} };
    const r = await lookupPricesByCode(PERSON, cands([book('300'), book('301')]), { cache });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(r.fromCache).toBe(2);
    expect(rowItems('写真集')[0]).toMatchObject({ stockStatus: 'unavailable', stockCheckedAt: at });
    expect(rowItems('写真集')[1].stockStatus).toBeUndefined();
  });

  it('429・503・通信エラーのときは販売状況を変えない（在庫切れと誤判定しない。古い結果は動画側で期限切れになる）', async () => {
    seed('写真集', [book('400', { stockStatus: 'available', stockCheckedAt: 5 }), book('401', { stockStatus: 'available', stockCheckedAt: 5 }), book('402', { stockStatus: 'available', stockCheckedAt: 5 })]);
    fetchMock.mockResolvedValueOnce({ ok: false, status: 503, headers: new Headers(), text: async () => '' })
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({ ok: false, status: 429, headers: new Headers(), text: async () => '' });
    await lookupPricesByCode(PERSON, cands([book('400'), book('401'), book('402')]));
    for (const x of rowItems('写真集')) expect(x).toMatchObject({ stockStatus: 'available', stockCheckedAt: 5 });
  });

  it('PRICE_REFRESH_STOCK_FIELDS が無ければ販売状況の項目は書かない（従来どおり。保護トリガーの更新前でも動く）', async () => {
    delete process.env.PRICE_REFRESH_STOCK_FIELDS;
    seed('写真集', [book('500'), book('501')]);
    fetchMock.mockResolvedValueOnce(okRes([booksItem('500', 2100, '1')])).mockResolvedValueOnce(okRes([booksItem('501', 2000, '')]));
    await lookupPricesByCode(PERSON, cands([book('500'), book('501')]));
    for (const x of rowItems('写真集')) { expect(x.stockStatus).toBeUndefined(); expect(x.stockCheckedAt).toBeUndefined(); }
    expect(rowItems('写真集')[0].price).toBe(2100);
  });

  it('withStock: true なら PRICE_REFRESH_STOCK_FIELDS が無くても販売状況を記録する（動画の商品の販売状況の再確認。Vercel 上で動く）', async () => {
    delete process.env.PRICE_REFRESH_STOCK_FIELDS;
    seed('写真集', [book('600'), book('601')]);
    fetchMock.mockResolvedValueOnce(okRes([booksItem('600', 2100, '1')])).mockResolvedValueOnce(okRes([booksItem('601', 2000, '4')]));
    await lookupPricesByCode(PERSON, cands([book('600'), book('601')]), { withStock: true });
    expect(rowItems('写真集').map((x) => x.stockStatus)).toEqual(['available', 'backorder']);
  });
});
