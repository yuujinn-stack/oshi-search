// パンくずリスト（表示用）。構造化データは各ページで breadcrumbJsonLd() を同じ並びで出す。
import type { Crumb } from '@/lib/magazine/seo';

export default function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="パンくずリスト" className="mz-crumbs">
      <ol>
        {items.map((c, i) => (
          <li key={c.path}>
            {i < items.length - 1 ? <a href={c.path}>{c.name}</a> : <span aria-current="page">{c.name}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
