// 記事の著者。編集方針（/editorial-policy）への導線を兼ねる。
import type { PublicArticle } from '@/lib/magazine/public-store';

export default function AuthorBox({ author }: { author: NonNullable<PublicArticle['author']> }) {
  return (
    <aside className="mz-author" aria-label="この記事を書いた人">
      <div className="mz-author__icon" aria-hidden="true">{author.name.slice(0, 1)}</div>
      <div className="mz-author__body">
        <p className="mz-author__label">WRITTEN BY</p>
        <p className="mz-author__name">
          {author.name}
          {author.role && author.role !== author.name && <span className="mz-author__role">{author.role}</span>}
        </p>
        {author.bio && <p className="mz-author__bio">{author.bio}</p>}
        <a href="/editorial-policy" className="mz-author__link">推しサーチの情報の調査・更新方針</a>
      </div>
    </aside>
  );
}
