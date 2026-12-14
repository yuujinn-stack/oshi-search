// 目次（H2・H3）。本文の最初の H2 の直前（スマホ・PC 共通）と、PC のサイドバー（compact）に出す。
// JavaScript を使わない（details で開閉。最初は開いた状態）。
import type { TocEntry } from '@/lib/magazine/content-schema';

export default function Toc({ entries, compact }: { entries: TocEntry[]; compact?: boolean }) {
  const items = entries.filter((e) => e.level <= 3);
  if (items.filter((e) => e.level === 2).length < 2) return null;
  let h2 = 0;
  return (
    <nav aria-label={compact ? '目次（サイドバー）' : '目次'} className={`mz-toc${compact ? ' mz-toc--compact' : ''}`}>
      <details open>
        <summary className="mz-toc__head">
          <span className="mz-toc__title">目次</span>
          <span className="mz-toc__en">CONTENTS</span>
          <span className="mz-toc__toggle" aria-hidden="true" />
        </summary>
        <ol className="mz-toc__list">
          {items.map((e) => {
            if (e.level === 2) h2 += 1;
            return (
              <li key={e.id} className={`mz-toc__item mz-toc__item--h${e.level}`}>
                <a href={`#${e.id}`}>
                  {e.level === 2 && <span className="mz-toc__num">{String(h2).padStart(2, '0')}</span>}
                  <span className="mz-toc__text">{e.text}</span>
                </a>
              </li>
            );
          })}
        </ol>
      </details>
    </nav>
  );
}
