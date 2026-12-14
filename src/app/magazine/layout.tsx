import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import GraphicPageStyles from '@/components/site/GraphicPageStyles';
import { isMagazinePublic } from '@/lib/magazine/public-config';
import '@/components/magazine/magazine-article.css';
import './magazine.css';

// 推しサーチ MAGAZINE の公開ページ共通。公開デザイン「Graphic Pop」（.oshi-graphic-page）の上に、
// マガジン専用のスタイル（magazine.css・.mz-site 配下だけ）を重ねる。
// MAGAZINE_PUBLIC_ENABLED が 'true' でなければ 404（src/lib/magazine/public-config.ts）。
export default function MagazineLayout({ children }: { children: ReactNode }) {
  if (!isMagazinePublic()) notFound();
  return (
    <div className="oshi-graphic-page oshi-graphic-page--magazine mz-site">
      <GraphicPageStyles />
      {children}
    </div>
  );
}
