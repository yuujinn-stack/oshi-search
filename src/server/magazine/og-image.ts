import 'server-only';
// 推しサーチ MAGAZINE：SNS 共有用の OGP 画像（1200×630 の JPEG）を、アイキャッチ画像から作る。
//
// - 本文用の画像は従来どおり WebP（src/server/magazine/media.ts）。LINE など WebP を表示できない SNS があるため、OGP だけ JPEG にする
// - 作るのは「アイキャッチを設定・変更したとき」と「アイキャッチがあるのに OGP 画像が無いとき」の保存時だけ（自動保存のたびには作らない）
// - 保存先は画像ごとに1つ: {magazine|magazine-dev}/og/m{画像ID}.jpg（同じ画像を別の記事で使っても1つ）
// - 元画像は Blob に保存済みの最大幅の WebP（マガジン用 Blob の URL だけを読む）
// - 失敗しても記事の保存は止めない（OGP は本文用の WebP にフォールバックする）
import sharp from 'sharp';
import { put } from '@vercel/blob';
import { isAllowedImageUrl } from '@/lib/magazine/content-schema';
import { magazineBlobPrefix, MEDIA_MAX_PIXELS } from './media';
import { getMedia, type MagazineArticleRow } from '@/lib/magazine/admin-store';
import type { ArticlePatch } from '@/lib/magazine/article-input';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/** 1200×630 の JPEG にする（中央付近の目立つ部分を残して切り抜く・メタデータなし） */
export async function makeOgJpeg(input: Buffer): Promise<Buffer> {
  return sharp(input, { limitInputPixels: MEDIA_MAX_PIXELS })
    .rotate()
    .resize(OG_WIDTH, OG_HEIGHT, { fit: 'cover', position: sharp.strategy.attention })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

export function ogPathname(mediaId: number, vercelEnv = process.env.VERCEL_ENV): string {
  return `${magazineBlobPrefix(vercelEnv)}/og/m${mediaId}.jpg`;
}

interface MediaForOg {
  id: number;
  url: string;
  variants: unknown;
}

function largestSource(media: MediaForOg): string | null {
  const variants = Array.isArray(media.variants) ? (media.variants as { w?: unknown; url?: unknown }[]) : [];
  const best = variants
    .filter((v) => typeof v.w === 'number' && isAllowedImageUrl(v.url))
    .sort((a, b) => (b.w as number) - (a.w as number))[0];
  const url = (best?.url as string | undefined) ?? media.url;
  return isAllowedImageUrl(url) ? url : null;
}

/** アイキャッチの画像から OGP 用の JPEG を作って Blob に保存し、その URL を返す */
export async function createOgImageForMedia(media: MediaForOg): Promise<string> {
  const src = largestSource(media);
  if (!src) throw new Error('OGP の元画像がマガジン用の画像ではありません');
  const res = await fetch(src, { cache: 'no-store' });
  if (!res.ok) throw new Error(`OGP の元画像を読み込めません（${res.status}）`);
  const jpg = await makeOgJpeg(Buffer.from(await res.arrayBuffer()));
  const blob = await put(ogPathname(media.id), jpg, {
    access: 'public',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'image/jpeg',
    cacheControlMaxAge: 60 * 60 * 24 * 30,
  });
  return blob.url;
}

/**
 * 記事の保存時に、OGP 画像の URL を決める（undefined は変更なし）。
 * - アイキャッチを外した … null
 * - アイキャッチを設定・変更した、またはアイキャッチがあるのに OGP 画像が無い … 作る（失敗したら null と警告）
 * - それ以外 … 変更なし（自動保存のたびに作り直さない）
 * アイキャッチの URL は、画像 ID からサーバー側で決め直す（画面から送られた URL と画像が食い違わないように）。
 */
export async function resolveOgImageForPatch(
  current: MagazineArticleRow,
  patch: ArticlePatch,
  warnings: string[],
  opts: { autosave?: boolean } = {},
): Promise<string | null | undefined> {
  const mediaId = patch.eyecatchMediaId !== undefined ? patch.eyecatchMediaId : current.eyecatchMediaId;
  if (mediaId === null) {
    if (patch.eyecatchMediaId === null) patch.eyecatchUrl = null;
    return current.ogImageUrl === null ? undefined : null;
  }
  const changed = mediaId !== current.eyecatchMediaId;
  if (!changed && current.ogImageUrl && current.ogImageUrl.endsWith(`/${ogPathname(mediaId)}`)) return undefined;
  // 自動保存では、作れなかった OGP 画像の作り直しをしない（手動の保存のときだけ再挑戦する）
  if (!changed && opts.autosave) return undefined;
  const media = await getMedia(mediaId);
  if (!media) {
    warnings.push('アイキャッチの画像が見つかりません（削除された可能性があります）。選び直してください');
    return null;
  }
  patch.eyecatchUrl = media.url;
  try {
    return await createOgImageForMedia(media);
  } catch (err) {
    console.error(`[magazine] OGP 画像の作成に失敗（画像 ${mediaId}）:`, err instanceof Error ? err.message : String(err));
    warnings.push('SNS 用の画像（1200×630 の JPEG）を作れませんでした。SNS では本文用の画像が使われます。保存し直すと再度作成します');
    return null;
  }
}
