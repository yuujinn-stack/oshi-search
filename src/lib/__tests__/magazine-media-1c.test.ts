import { describe, expect, test, vi } from 'vitest';
import sharp from 'sharp';

vi.mock('server-only', () => ({}));
const del = vi.fn();
vi.mock('@vercel/blob', () => ({ put: vi.fn(), del: (...a: unknown[]) => del(...a) }));
vi.mock('@/db/client', () => ({ db: {}, neonSql: {} }));
const { isDeletableMagazineBlobUrl, deleteMagazineMediaBlobs } = await import('@/server/magazine/media');
const { makeOgJpeg, ogPathname } = await import('@/server/magazine/og-image');
const { mediaUsageKey } = await import('@/lib/magazine/admin-store');

const HOST = 'https://abc123xyz.public.blob.vercel-storage.com';

describe('画像の削除の安全確認', () => {
  test('この環境の保存先（開発は magazine-dev/）の URL だけ削除できる', () => {
    expect(isDeletableMagazineBlobUrl(`${HOST}/magazine-dev/2026/12/u-1280.webp`, undefined)).toBe(true);
    expect(isDeletableMagazineBlobUrl(`${HOST}/magazine/2026/12/u-1280.webp`, undefined)).toBe(false); // 本番の画像は消さない
    expect(isDeletableMagazineBlobUrl(`${HOST}/magazine/2026/12/u-1280.webp`, 'production')).toBe(true);
    expect(isDeletableMagazineBlobUrl(`${HOST}/magazine-dev/2026/12/u-1280.webp`, 'production')).toBe(false);
    expect(isDeletableMagazineBlobUrl(`${HOST}/persons/a.webp`, undefined)).toBe(false); // マガジン以外の画像
    expect(isDeletableMagazineBlobUrl('https://evil.example/magazine-dev/a.webp', undefined)).toBe(false);
  });

  test('各サイズ・OGP を消し、保存先が違うものは消さない', async () => {
    del.mockReset();
    const n = await deleteMagazineMediaBlobs(
      {
        id: 7,
        url: `${HOST}/magazine-dev/2026/12/u-1280.webp`,
        variants: [
          { w: 640, url: `${HOST}/magazine-dev/2026/12/u-640.webp` },
          { w: 1280, url: `${HOST}/magazine/2026/12/u-1280.webp` }, // 混入しても消さない
        ],
      },
      (id) => ogPathname(id, undefined),
    );
    expect(n).toBe(3);
    expect(del).toHaveBeenCalledWith([
      `${HOST}/magazine-dev/2026/12/u-1280.webp`,
      `${HOST}/magazine-dev/2026/12/u-640.webp`,
      `${HOST}/magazine-dev/og/m7.jpg`,
    ]);
  });

  test('使用状況の検索に使うキーは各サイズ共通の部分', () => {
    expect(mediaUsageKey('magazine-dev/2026/12/abc-def-1280.webp')).toBe('magazine-dev/2026/12/abc-def');
    expect(mediaUsageKey('magazine/x.png')).toBe('magazine/x.png');
  });
});

describe('OGP 画像', () => {
  test('1200×630 の JPEG（メタデータなし）', async () => {
    const src = await sharp({ create: { width: 1280, height: 960, channels: 3, background: '#ff5a00' } }).webp().toBuffer();
    const out = await makeOgJpeg(src);
    const meta = await sharp(out).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 1200, 630]);
    expect(meta.exif).toBeUndefined();
    expect(ogPathname(12, 'production')).toBe('magazine/og/m12.jpg');
    expect(ogPathname(12, 'preview')).toBe('magazine-dev/og/m12.jpg');
  });
});
