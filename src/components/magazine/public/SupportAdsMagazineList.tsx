// 既存の /support-ads（総合ガイド）の下部に、マガジンの応援広告カテゴリーの新着記事を出す。
// - 公開設定（MAGAZINE_PUBLIC_ENABLED）で、記事が1件以上あるときだけ表示する（無ければ何も描画しない）
// - 読み取りに失敗してもガイド本体は表示する（readMagazineSafely）
// 役割分担: ガイド＝費用・許可・流れの基本、マガジン記事＝事例・作り方・申し込みのコツなどの個別テーマ。
import { isMagazinePublic, magazineArticlePath, magazineCategoryPath, SUPPORT_ADS_CATEGORY_SLUG } from '@/lib/magazine/public-config';
import { formatDateJa } from '@/lib/magazine/public-core';
import { getPublishedSummaries, readMagazineSafely } from '@/lib/magazine/public-store';
import './support-ads-magazine.css';

export default async function SupportAdsMagazineList({ sectionStyle }: { sectionStyle?: React.CSSProperties }) {
  if (!isMagazinePublic()) return null;
  const all = await readMagazineSafely('応援広告ガイドの関連記事', getPublishedSummaries, []);
  const items = all.filter((a) => a.categorySlug === SUPPORT_ADS_CATEGORY_SLUG).slice(0, 4);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="sa-magazine" style={sectionStyle}>
      <h2 id="sa-magazine" className="sa-h2">応援広告の記事をもっと読む</h2>
      <p className="sa-text">事例や作り方など、テーマごとに詳しく解説した記事です（推しサーチ MAGAZINE）。</p>
      <ul className="sam-list">
        {items.map((a) => (
          <li key={a.id}>
            <a href={magazineArticlePath(a.slug)} className="sam-item">
              <span className="sam-title">{a.title}</span>
              <time className="sam-date" dateTime={a.publishedAt}>{formatDateJa(a.publishedAt)}</time>
            </a>
          </li>
        ))}
      </ul>
      <a href={magazineCategoryPath(SUPPORT_ADS_CATEGORY_SLUG)} className="sam-more">応援広告の記事一覧へ →</a>
    </section>
  );
}
