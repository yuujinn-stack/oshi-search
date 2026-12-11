import { describe, test, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// 推しアド（AccessTrade）既存広告の掲載位置（Task 220）。
// 広告カード自体（リンクコード・文言・計測）は OshiAdBanner / oshi-ad-link.ts のものをそのまま使い、置き場所だけを固定する。
const root = path.resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');

describe('推しアドの掲載位置', () => {
  test('トップ：推し活サービスの直後・「ジャンルで探す」の前に、既存の OshiAdBanner を <aside> で置く', () => {
    const home = read('src/app/page.tsx');
    const oshikatsu = home.indexOf('<OshikatsuServicesHomeSection');
    const banner = home.indexOf('<OshiAdBanner');
    const genre = home.indexOf('ジャンルで探す</h2>');
    expect(oshikatsu).toBeGreaterThan(0);
    expect(banner).toBeGreaterThan(oshikatsu);
    expect(genre).toBeGreaterThan(banner);
    expect(home).toContain('<OshiAdBanner pageType="home" placement="home_after_oshikatsu"');
    // 表示条件は既存の NEXT_PUBLIC_OSHI_AD_ENABLED（isOshiAdEnabled）と同じ
    expect(home).toContain('isOshiAdEnabled()');
    const asideStart = home.lastIndexOf('<aside', banner);
    expect(asideStart).toBeGreaterThan(oshikatsu);
  });

  test('人物ページ：従来どおり「今すぐ見られる作品」の直後。呼び出しは personName のみ（計測値は従来の既定値）', () => {
    const person = read('src/app/person/[slug]/page.tsx');
    expect(person).toContain('<OshiAdBanner personName={person.name} />');
    expect(person.indexOf('<OshiAdBanner')).toBeGreaterThan(person.indexOf('<StreamingNowSection'));
    const banner = read('src/components/affiliate/OshiAdBanner.tsx');
    expect(banner).toContain("pageType = 'person'");
    expect(banner).toContain("placement = 'after_watch_now'");
    // リンクコードは共通定数から読み込む（改変しない）
    expect(banner).toContain("from './oshi-ad-link'");
  });

  test('推し活サービス一覧（/oshikatsu）：応援広告ガイドへのサイト内リンクを置き、広告リンクは置かない', () => {
    const hub = read('src/app/oshikatsu/page.tsx');
    expect(hub).toContain('href={SUPPORT_ADS_PATH}');
    expect(hub).not.toContain('accesstrade');
    expect(hub).not.toContain('OshiAdBanner');
  });

  test('既存の応援広告ガイドへの導線（フッター・広告カード直下のリンク）を維持', () => {
    expect(read('src/app/layout.tsx')).toContain('href="/support-ads"');
    expect(read('src/components/affiliate/OshiAdBanner.tsx')).toContain('href="/support-ads"');
  });
});
