// マガジン共通のヘッダー（ロゴとカテゴリーの導線）。トップは大きな見出し（h1）、他のページは小さなロゴ（リンク）。
// カテゴリーは公開中の記事があるものだけを出す（空のカテゴリーを見せない）。
import type { PublicCategory } from '@/lib/magazine/public-core';
import { MAGAZINE_PATH, MAGAZINE_TAGLINE, magazineCategoryPath } from '@/lib/magazine/public-config';

interface Props {
  variant: 'hero' | 'compact';
  categories: PublicCategory[];
  currentCategorySlug?: string | null;
}

export default function Masthead({ variant, categories, currentCategorySlug }: Props) {
  const visible = categories.filter((c) => c.articleCount > 0);
  return (
    <header className={`mz-masthead mz-masthead--${variant}`}>
      <div className="mz-masthead__inner">
        {variant === 'hero' ? (
          <>
            <h1 className="mz-masthead__title">
              推しサーチ <span className="mz-masthead__en">MAGAZINE</span>
            </h1>
            <p className="mz-masthead__tagline">{MAGAZINE_TAGLINE}<br className="mz-only-sp" />推し活のアイデアとサービスの選び方を、編集部が調べてお届けします。</p>
          </>
        ) : (
          <a href={MAGAZINE_PATH} className="mz-logo" aria-label="推しサーチ MAGAZINE トップ">
            <span className="mz-logo__kicker">OSHI SEARCH</span>
            <span className="mz-logo__word">MAGAZINE</span>
          </a>
        )}
        {visible.length > 0 && (
          <nav className="mz-catnav" aria-label="マガジンのカテゴリー">
            <ul>
              <li>
                <a href={MAGAZINE_PATH} aria-current={variant === 'hero' ? 'page' : undefined}>すべて</a>
              </li>
              {visible.map((c) => (
                <li key={c.id}>
                  <a href={magazineCategoryPath(c.slug)} aria-current={currentCategorySlug === c.slug ? 'page' : undefined}>{c.name}</a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </header>
  );
}
