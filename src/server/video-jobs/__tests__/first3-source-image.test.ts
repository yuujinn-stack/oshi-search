import { describe, expect, it, vi } from 'vitest';

// まず見る3作: Worker へ渡す作品画像のURLは、従来画像表示の作品ページのポスターと同じ選び方（作品画像表示設定 D-1 とは無関係）

vi.mock('server-only', () => ({}));
vi.mock('@/db/client', () => ({ db: {} }));

const { first3WorkImageUrl } = await import('@/server/video-jobs/first3-source');

describe('first3WorkImageUrl', () => {
  it('手動画像 > TMDb画像 > 自動取得OG画像の順に選ぶ', () => {
    expect(first3WorkImageUrl({ manualImageUrl: 'https://example.com/manual.jpg', posterUrl: 'https://image.tmdb.org/t/p/w500/a.jpg', ogImageUrl: 'https://example.com/og.jpg' })).toBe('https://example.com/manual.jpg');
    expect(first3WorkImageUrl({ posterUrl: 'https://image.tmdb.org/t/p/w500/a.jpg', ogImageUrl: 'https://example.com/og.jpg' })).toBe('https://image.tmdb.org/t/p/w300/a.jpg');
    expect(first3WorkImageUrl({ ogImageUrl: 'https://example.com/og.jpg' })).toBe('https://example.com/og.jpg');
  });

  it('作品ページと同じく TMDb は w300 の大きさ、HTMLエンティティはデコードする', () => {
    expect(first3WorkImageUrl({ posterUrl: 'https://image.tmdb.org/t/p/w500/9Pw4.jpg' })).toBe('https://image.tmdb.org/t/p/w300/9Pw4.jpg');
    expect(first3WorkImageUrl({ ogImageUrl: 'https://example.com/og.jpg?a=1&amp;b=2' })).toBe('https://example.com/og.jpg?a=1&b=2');
  });

  it('画像が無ければ null（ロゴ等の別の画像で代用しない）', () => {
    expect(first3WorkImageUrl({})).toBeNull();
    expect(first3WorkImageUrl({ posterUrl: '   ' })).toBeNull();
  });
});
