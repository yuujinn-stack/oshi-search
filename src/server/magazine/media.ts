import 'server-only';
// 推しサーチ MAGAZINE：記事画像のアップロード（sharp で検証・変換 → Vercel Blob（public）に保存）。
//
// - 受け付けるのは JPEG / PNG / WebP だけ。拡張子・Content-Type ではなく、sharp で画像の中身から形式を判定する
//   （SVG・GIF・HEIC などは受け付けない。SVG はスクリプトを含められるため）
// - 1ファイル 4MB まで（Vercel Functions のリクエスト本文の上限 4.5MB の内側）。縦横 8000px・4000万画素まで
// - EXIF の向きを反映してからメタデータ（位置情報など）を消し、WebP の 640px / 1280px（元が小さければ元の幅）に変換する
// - 保存先: 本番デプロイは magazine/、それ以外（ローカル・Preview）は magazine-dev/
//   BLOB_READ_WRITE_TOKEN は全環境で同じストアのため、開発中の画像も公開URLになる。記事に載せる画像以外は置かない
import sharp from 'sharp';
import { del, put } from '@vercel/blob';
import { isAllowedImageUrl } from '@/lib/magazine/content-schema';

export const MEDIA_MAX_BYTES = 4 * 1024 * 1024;
export const MEDIA_MAX_DIMENSION = 8000;
export const MEDIA_MAX_PIXELS = 40_000_000;
export const MEDIA_VARIANT_WIDTHS = [640, 1280] as const;
const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);
const FORMAT_MIME: Record<string, string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

export class MediaInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MediaInputError';
  }
}

export function magazineBlobPrefix(vercelEnv = process.env.VERCEL_ENV): 'magazine' | 'magazine-dev' {
  return vercelEnv === 'production' ? 'magazine' : 'magazine-dev';
}

export interface ProcessedVariant {
  w: number;
  h: number;
  buffer: Buffer;
}

export interface ProcessedImage {
  sourceFormat: string;
  sourceMime: string;
  variants: ProcessedVariant[];
}

/** 画像を検証して WebP の各サイズに変換する（Blob には書かない。テスト可能な部分） */
export async function processMagazineImage(input: Buffer): Promise<ProcessedImage> {
  if (input.length === 0) throw new MediaInputError('ファイルが空です');
  if (input.length > MEDIA_MAX_BYTES) throw new MediaInputError(`画像は ${MEDIA_MAX_BYTES / 1024 / 1024}MB までです`);
  let meta: sharp.Metadata;
  try {
    meta = await sharp(input, { limitInputPixels: MEDIA_MAX_PIXELS }).metadata();
  } catch {
    throw new MediaInputError('画像として読み取れません（JPEG・PNG・WebP のみ）');
  }
  if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) {
    throw new MediaInputError(`この形式（${meta.format ?? '不明'}）は使えません。JPEG・PNG・WebP のみです`);
  }
  if ((meta.pages ?? 1) > 1) throw new MediaInputError('アニメーション画像は使えません');
  const srcW = meta.autoOrient?.width ?? meta.width ?? 0;
  const srcH = meta.autoOrient?.height ?? meta.height ?? 0;
  if (!srcW || !srcH) throw new MediaInputError('画像の大きさを読み取れません');
  if (srcW > MEDIA_MAX_DIMENSION || srcH > MEDIA_MAX_DIMENSION) {
    throw new MediaInputError(`画像は縦横 ${MEDIA_MAX_DIMENSION}px までです`);
  }

  const widths = [...new Set(MEDIA_VARIANT_WIDTHS.map((w) => Math.min(w, srcW)))].sort((a, b) => a - b);
  const variants: ProcessedVariant[] = [];
  for (const w of widths) {
    const { data, info } = await sharp(input, { limitInputPixels: MEDIA_MAX_PIXELS })
      .rotate() // EXIF の向きを反映（以降の出力にはメタデータを付けない＝sharp の既定）
      .resize({ width: w, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    variants.push({ w: info.width, h: info.height, buffer: data });
  }
  return { sourceFormat: meta.format, sourceMime: FORMAT_MIME[meta.format], variants };
}

export interface UploadedMagazineImage {
  pathname: string;
  url: string;
  width: number;
  height: number;
  bytes: number;
  variants: { w: number; url: string }[];
}

/** 変換した各サイズを Blob に保存する。url は最大幅の版 */
export async function uploadMagazineImage(processed: ProcessedImage, now = new Date()): Promise<UploadedMagazineImage> {
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const id = crypto.randomUUID();
  const base = `${magazineBlobPrefix()}/${yyyy}/${mm}/${id}`;
  const uploaded: { w: number; url: string; pathname: string; h: number; bytes: number }[] = [];
  for (const v of processed.variants) {
    const pathname = `${base}-${v.w}.webp`;
    const blob = await put(pathname, v.buffer, {
      access: 'public',
      addRandomSuffix: false,
      contentType: 'image/webp',
      cacheControlMaxAge: 60 * 60 * 24 * 365,
    });
    uploaded.push({ w: v.w, url: blob.url, pathname: blob.pathname, h: v.h, bytes: v.buffer.length });
  }
  const largest = uploaded[uploaded.length - 1];
  return {
    pathname: largest.pathname,
    url: largest.url,
    width: largest.w,
    height: largest.h,
    bytes: largest.bytes,
    variants: uploaded.map(({ w, url }) => ({ w, url })),
  };
}

/**
 * この環境の保存先（本番は magazine/、それ以外は magazine-dev/）にある、マガジン用 Blob の URL か。
 * 削除はこれを満たす URL だけ（開発環境から本番の画像を消さない・マガジン以外の画像を消さない）
 */
export function isDeletableMagazineBlobUrl(url: unknown, vercelEnv = process.env.VERCEL_ENV): url is string {
  if (!isAllowedImageUrl(url)) return false;
  return new URL(url).pathname.startsWith(`/${magazineBlobPrefix(vercelEnv)}/`);
}

/**
 * 画像の Blob（各サイズ・OGP 用 JPEG）を削除する。この環境の保存先にあるものだけを消し、それ以外は残してログに出す。
 * @returns 削除を依頼した URL の数
 */
export async function deleteMagazineMediaBlobs(media: { id: number; url: string; variants: unknown }, ogPathnameForId: (id: number) => string): Promise<number> {
  const urls = new Set<string>([media.url]);
  if (Array.isArray(media.variants)) {
    for (const v of media.variants as { url?: unknown }[]) if (typeof v.url === 'string') urls.add(v.url);
  }
  try {
    urls.add(`${new URL(media.url).origin}/${ogPathnameForId(media.id)}`);
  } catch {
    // URL が壊れていれば OGP は消さない
  }
  const deletable = [...urls].filter((u) => isDeletableMagazineBlobUrl(u));
  const skipped = [...urls].filter((u) => !deletable.includes(u));
  if (skipped.length > 0) console.warn(`[magazine] 画像 ${media.id}: この環境の保存先ではないため Blob を削除しません（${skipped.length}件）`);
  if (deletable.length > 0) await del(deletable);
  return deletable.length;
}
