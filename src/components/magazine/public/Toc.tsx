'use client';
// 目次（H2 の大見出しだけ・番号は 01, 02, 03）。本文の最初の H2 の直前（スマホ・PC 共通）と、PC のサイドバー（compact）に出す。
// - 開閉の初期状態は CSS で決める（data-open="auto"：スマホは折りたたみ・PC は開く）。サーバーの HTML のままで正しく表示され、
//   読み込み後に開閉が切り替わって画面がずれることがない。見出しを押すと、そのときの見た目から開閉を切り替える
// - 番号は自前の .mz-toc__num だけ（ol の番号は CSS で消す。Safari は ::marker の content を効かせないため list-style で消す）
// - 項目は #見出しID へのリンク（ページ内移動。固定ヘッダーに隠れないよう見出しに scroll-margin-top）
import { useEffect, useId, useRef, useState } from 'react';
import type { TocEntry } from '@/lib/magazine/content-schema';

/** 初期状態で目次を開いておく画面幅（magazine.css の .mz-toc[data-open='auto'] と合わせる） */
const TOC_OPEN_MEDIA = '(min-width: 768px)';

/** 目次に出す見出し（H2 だけ） */
export function tocItems(entries: TocEntry[]): TocEntry[] {
  return entries.filter((e) => e.level === 2);
}

export default function Toc({ entries, compact }: { entries: TocEntry[]; compact?: boolean }) {
  const items = tocItems(entries);
  const [open, setOpen] = useState<'auto' | 'true' | 'false'>('auto');
  const listId = useId();
  const listRef = useRef<HTMLOListElement>(null);
  // 初期状態（auto）で一覧が見えているか（aria-expanded 用。見た目は CSS が決める）
  const [autoShown, setAutoShown] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(TOC_OPEN_MEDIA);
    const update = () => setAutoShown(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  if (items.length < 2) return null;

  const isShown = () => (listRef.current ? getComputedStyle(listRef.current).display !== 'none' : open === 'true');

  return (
    <nav aria-label={compact ? '目次（サイドバー）' : '目次'} className={`mz-toc${compact ? ' mz-toc--compact' : ''}`} data-open={open}>
      <button
        type="button"
        className="mz-toc__head"
        aria-controls={listId}
        aria-expanded={open === 'auto' ? autoShown : open === 'true'}
        onClick={() => setOpen(isShown() ? 'false' : 'true')}
      >
        <span className="mz-toc__title">目次</span>
        <span className="mz-toc__en">CONTENTS</span>
        <span className="mz-toc__count">{items.length}項目</span>
        <span className="mz-toc__toggle" aria-hidden="true" />
      </button>
      <ol className="mz-toc__list" id={listId} ref={listRef}>
        {items.map((e, i) => (
          <li key={e.id} className="mz-toc__item mz-toc__item--h2">
            <a href={`#${e.id}`}>
              <span className="mz-toc__num">{String(i + 1).padStart(2, '0')}</span>
              <span className="mz-toc__text">{e.text}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
