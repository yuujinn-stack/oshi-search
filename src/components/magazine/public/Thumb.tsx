// 記事カード・記事ページのアイキャッチ。画像が無い記事は Graphic Pop 調の文字だけのサムネイルにする。
import type { PublicEyecatch } from '@/lib/magazine/public-core';
import { srcSetOf } from '@/lib/magazine/public-core';

interface Props {
  eyecatch: PublicEyecatch | null;
  label: string | null;
  sizes: string;
  eager?: boolean;
  className?: string;
}

export default function Thumb({ eyecatch, label, sizes, eager, className }: Props) {
  if (!eyecatch) {
    return (
      <div className={`mz-thumb mz-thumb--fallback ${className ?? ''}`} aria-hidden="true">
        <span className="mz-thumb__kicker">OSHI SEARCH</span>
        <span className="mz-thumb__word">MAGAZINE</span>
        {label && <span className="mz-thumb__label">{label}</span>}
      </div>
    );
  }
  const small = eyecatch.variants[0]?.url ?? eyecatch.url;
  return (
    <div className={`mz-thumb ${className ?? ''}`}>
      {/* 事前に WebP の各サイズを作ってあるため next/image の最適化は使わない */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={eager ? eyecatch.url : small}
        srcSet={srcSetOf(eyecatch.variants)}
        sizes={sizes}
        width={eyecatch.width ?? undefined}
        height={eyecatch.height ?? undefined}
        alt={eyecatch.alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        {...(eager ? { fetchPriority: 'high' as const } : {})}
      />
    </div>
  );
}
