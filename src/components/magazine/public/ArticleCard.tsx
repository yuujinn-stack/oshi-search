// 記事カード。hero（トップの大きな特集）・grid（一覧のカード）・row（横長・スマホ一覧）・mini（サイドバー）。
// カード全体を1つのリンクにする（カテゴリー名はリンクの中のラベル。リンクの入れ子を作らない）。
import type { PublicArticleSummary } from '@/lib/magazine/public-core';
import { formatDateJa } from '@/lib/magazine/public-core';
import { magazineArticlePath } from '@/lib/magazine/public-config';
import Thumb from './Thumb';

type Variant = 'hero' | 'grid' | 'row' | 'mini';

const SIZES: Record<Variant, string> = {
  hero: '(max-width: 960px) 100vw, 640px',
  grid: '(max-width: 640px) 100vw, (max-width: 1080px) 50vw, 340px',
  row: '140px',
  mini: '96px',
};

export default function ArticleCard({ a, variant, headingLevel = 3, eager }: { a: PublicArticleSummary; variant: Variant; headingLevel?: 2 | 3; eager?: boolean }) {
  const Title = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <article className={`mz-card mz-card--${variant}`}>
      <a href={magazineArticlePath(a.slug)} className="mz-card__link">
        <Thumb eyecatch={a.eyecatch} label={a.categoryName} sizes={SIZES[variant]} eager={eager} className="mz-card__thumb" />
        <div className="mz-card__body">
          {a.categoryName && variant !== 'mini' && <span className="mz-card__cat">{a.categoryName}</span>}
          <Title className="mz-card__title">{a.title}</Title>
          {(variant === 'hero' || variant === 'grid') && a.excerpt && <p className="mz-card__excerpt">{a.excerpt}</p>}
          <p className="mz-card__meta">
            <time dateTime={a.publishedAt}>{formatDateJa(a.publishedAt)}</time>
            {variant !== 'mini' && <span>約{a.readingMinutes}分</span>}
          </p>
        </div>
      </a>
    </article>
  );
}
