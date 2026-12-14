import { describe, expect, test, vi } from 'vitest';
import sharp from 'sharp';

vi.mock('server-only', () => ({}));
vi.mock('@vercel/blob', () => ({ put: vi.fn() }));
const { processMagazineImage, magazineBlobPrefix, MEDIA_MAX_BYTES } = await import('@/server/magazine/media');

async function png(w: number, h: number) {
  return sharp({ create: { width: w, height: h, channels: 3, background: '#ff5a00' } }).png().toBuffer();
}

describe('processMagazineImage', () => {
  test('PNG を WebP の 640/1280 に変換（拡大しない）', async () => {
    const r = await processMagazineImage(await png(2000, 1000));
    expect(r.variants.map((v) => v.w)).toEqual([640, 1280]);
    expect(r.variants[1].h).toBe(640);
    const meta = await sharp(r.variants[0].buffer).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.exif).toBeUndefined();
  });

  test('小さい画像は元の幅のまま1つ', async () => {
    const r = await processMagazineImage(await png(500, 300));
    expect(r.variants.map((v) => v.w)).toEqual([500]);
  });

  test('EXIF・位置情報を残さない', async () => {
    const jpg = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#000' } })
      .jpeg()
      .withExif({ IFD0: { Copyright: 'secret-location' } })
      .toBuffer();
    expect((await sharp(jpg).metadata()).exif).toBeDefined();
    const r = await processMagazineImage(jpg);
    for (const v of r.variants) expect((await sharp(v.buffer).metadata()).exif).toBeUndefined();
  });

  test('SVG・GIF・画像でないもの・大きすぎるものは拒否', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>');
    await expect(processMagazineImage(svg)).rejects.toThrow();
    const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#000' } }).gif().toBuffer();
    await expect(processMagazineImage(gif)).rejects.toThrow(/gif/);
    await expect(processMagazineImage(Buffer.from('<html>not an image</html>'))).rejects.toThrow();
    await expect(processMagazineImage(Buffer.alloc(MEDIA_MAX_BYTES + 1))).rejects.toThrow(/4MB/);
    await expect(processMagazineImage(Buffer.alloc(0))).rejects.toThrow();
  });

  test('縦横の上限', async () => {
    await expect(processMagazineImage(await png(8001, 10))).rejects.toThrow(/8000px/);
  });

  test('保存先は本番デプロイだけ magazine/、それ以外は magazine-dev/', () => {
    expect(magazineBlobPrefix('production')).toBe('magazine');
    expect(magazineBlobPrefix('preview')).toBe('magazine-dev');
    expect(magazineBlobPrefix(undefined)).toBe('magazine-dev');
  });
});
