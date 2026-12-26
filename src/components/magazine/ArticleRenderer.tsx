// 推しサーチ MAGAZINE：記事本文の描画（検証済みの Tiptap JSON → React 要素）。
//
// - HTML 文字列を差し込まない（dangerouslySetInnerHTML を使わない）。文字は React がエスケープする
// - 描画するのは content-schema.ts の許可リストにあるノード・マークだけ。知らない種類は何も描画しない
// - 呼び出し側は validateArticleContent() を通した doc を渡す（ここでも URL などを再確認する）
// - 外部リンクは rel="noopener noreferrer"、広告（ASP）のリンクは rel に sponsored を付ける
// 公開ページ（Phase 1B）と管理画面のプレビューの両方で使う。見た目は magazine-article.css（.mz-article 配下）。
import { Fragment, type ReactNode } from 'react';
import {
  BALLOON_PRESETS,
  BOX_VARIANTS,
  BUTTON_VARIANTS,
  isAffiliateFreeButtonHref,
  isAllowedImageUrl,
  isInternalHref,
  isAllowedLinkHref,
  markerColorKey,
  textColorKey,
  type MzDoc,
  type MzMark,
  type MzNode,
} from '@/lib/magazine/content-schema';
import { affiliatePlacements, isAffiliateHost, resolveAdBlock, type ExternalAdInfo } from '@/lib/magazine/affiliates';
import MagazineAffiliateBlock from './MagazineAffiliateBlock';
import MagazineExternalAdBlock from './MagazineExternalAdBlock';

/** 外部リンクの rel。広告（ASP）のリンク（本文には直接貼れないが、念のため）には sponsored を付ける */
export function linkRel(href: string): string | undefined {
  if (href.startsWith('/') || href.startsWith('#')) return undefined;
  try {
    const host = new URL(href).hostname;
    return isAffiliateHost(host) ? 'sponsored nofollow noopener noreferrer' : 'noopener noreferrer';
  } catch {
    return 'noopener noreferrer';
  }
}

function renderMarks(text: ReactNode, marks: MzMark[] | undefined, key: string): ReactNode {
  if (!marks || marks.length === 0) return text;
  let out: ReactNode = text;
  // 内側から順に包む（link は最も外側）
  const order = ['highlight', 'textStyle', 'strike', 'underline', 'italic', 'bold', 'link'];
  const sorted = [...marks].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  for (const m of sorted) {
    switch (m.type) {
      case 'bold':
        out = <strong>{out}</strong>;
        break;
      case 'italic':
        out = <em>{out}</em>;
        break;
      case 'underline':
        out = <span className="mz-u">{out}</span>;
        break;
      case 'strike':
        out = <s>{out}</s>;
        break;
      case 'textStyle': {
        const k = textColorKey(m.attrs?.color);
        if (k) out = <span className={`mz-c-${k}`}>{out}</span>;
        break;
      }
      case 'highlight': {
        const k = markerColorKey(m.attrs?.color);
        if (k) out = <mark className={`mz-mk mz-mk-${k}`}>{out}</mark>;
        break;
      }
      case 'link': {
        const href = m.attrs?.href;
        if (!isAllowedLinkHref(href)) break;
        const external = !(href.startsWith('/') || href.startsWith('#'));
        out = (
          <a href={href} rel={linkRel(href)} target={external && m.attrs?.target === '_blank' ? '_blank' : undefined}>
            {out}
          </a>
        );
        break;
      }
      default:
        break;
    }
  }
  return <Fragment key={key}>{out}</Fragment>;
}

function renderChildren(n: MzNode, path: string): ReactNode[] {
  return (n.content ?? []).map((c, i) => renderNode(c, `${path}-${i}`));
}

function isEmptyParagraph(n: MzNode): boolean {
  return n.type === 'paragraph' && (n.content ?? []).every((c) => c.type === 'text' && !c.text?.trim());
}

function BalloonAvatar({ preset }: { preset: string }) {
  // 画像を使わない簡単なアイコン（プリセットごとに色を変える）
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={`mz-balloon__icon mz-balloon__icon--${preset}`}>
      <circle cx="24" cy="24" r="24" className="mz-balloon__icon-bg" />
      <circle cx="24" cy="19" r="8" fill="#fff" />
      <path d="M10 40c2-8 8-12 14-12s12 4 14 12" fill="#fff" />
    </svg>
  );
}

/** 表の列数（行ごとの colspan の合計の最大） */
export function tableColumnCount(n: MzNode): number {
  return Math.max(
    0,
    ...(n.content ?? []).map((row) =>
      (row.content ?? []).reduce((sum, cell) => sum + (typeof cell.attrs?.colspan === 'number' && cell.attrs.colspan > 1 ? cell.attrs.colspan : 1), 0),
    ),
  );
}

/** この列数以上の表だけ、スマホで横スクロールにする（それより少ない表は画面幅に収めて折り返す） */
export const WIDE_TABLE_COLUMNS = 4;

function renderTable(n: MzNode, key: string): ReactNode {
  const rows = n.content ?? [];
  const wide = tableColumnCount(n) >= WIDE_TABLE_COLUMNS;
  return (
    <div key={key} className={`mz-table-block${wide ? ' mz-table-block--wide' : ''}`}>
    {wide && <p className="mz-table-hint" aria-hidden="true">表は横にスクロールできます →</p>}
    <div
      className="mz-table-wrap"
      {...(wide ? { role: 'region', 'aria-label': '表（横にスクロールできます）', tabIndex: 0 } : {})}
    >
      <table className="mz-table">
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri}>
              {(row.content ?? []).map((cell, ci) => {
                const colSpan = typeof cell.attrs?.colspan === 'number' && cell.attrs.colspan > 1 ? cell.attrs.colspan : undefined;
                const rowSpan = typeof cell.attrs?.rowspan === 'number' && cell.attrs.rowspan > 1 ? cell.attrs.rowspan : undefined;
                const body = renderChildren(cell, `${key}-${ri}-${ci}`);
                if (cell.type === 'tableHeader') {
                  return <th key={ci} scope={ri === 0 ? 'col' : 'row'} colSpan={colSpan} rowSpan={rowSpan}>{body}</th>;
                }
                return <td key={ci} colSpan={colSpan} rowSpan={rowSpan}>{body}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </div>
  );
}

function renderNode(n: MzNode, key: string): ReactNode {
  switch (n.type) {
    case 'text':
      return renderMarks(n.text ?? '', n.marks, key);
    case 'hardBreak':
      return <br key={key} />;
    case 'paragraph':
      if (isEmptyParagraph(n)) return null;
      return <p key={key}>{renderChildren(n, key)}</p>;
    case 'heading': {
      const level = n.attrs?.level === 3 ? 3 : n.attrs?.level === 4 ? 4 : 2;
      const id = typeof n.attrs?.id === 'string' ? n.attrs.id : undefined;
      const Tag = `h${level}` as 'h2' | 'h3' | 'h4';
      return <Tag key={key} id={id} className={`mz-h${level}`}>{renderChildren(n, key)}</Tag>;
    }
    case 'bulletList':
      return <ul key={key}>{renderChildren(n, key)}</ul>;
    case 'orderedList': {
      const start = typeof n.attrs?.start === 'number' && n.attrs.start > 1 ? n.attrs.start : undefined;
      return <ol key={key} start={start}>{renderChildren(n, key)}</ol>;
    }
    case 'listItem':
      return <li key={key}>{renderChildren(n, key)}</li>;
    case 'blockquote':
      return <blockquote key={key} className="mz-quote">{renderChildren(n, key)}</blockquote>;
    case 'horizontalRule':
      return <hr key={key} className="mz-hr" />;
    case 'mzImage': {
      const a = n.attrs ?? {};
      if (!isAllowedImageUrl(a.src)) return null;
      const variants = Array.isArray(a.variants) ? (a.variants as { w: number; url: string }[]).filter((v) => isAllowedImageUrl(v.url)) : [];
      const srcSet = variants.length > 1 ? variants.map((v) => `${v.url} ${v.w}w`).join(', ') : undefined;
      const caption = typeof a.caption === 'string' && a.caption ? a.caption : null;
      return (
        <figure key={key} className="mz-figure">
          {/* 事前に WebP の各サイズを作ってあるため next/image の最適化は使わない（変換回数の課金を避ける） */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={a.src}
            srcSet={srcSet}
            sizes={srcSet ? '(max-width: 760px) 100vw, 720px' : undefined}
            width={typeof a.width === 'number' ? a.width : undefined}
            height={typeof a.height === 'number' ? a.height : undefined}
            alt={typeof a.alt === 'string' ? a.alt : ''}
            loading="lazy"
            decoding="async"
          />
          {caption && <figcaption>{caption}</figcaption>}
        </figure>
      );
    }
    case 'table':
      return renderTable(n, key);
    case 'mzBox': {
      const variant = BOX_VARIANTS.find((v) => v.key === n.attrs?.variant) ?? BOX_VARIANTS[0];
      const title = typeof n.attrs?.title === 'string' && n.attrs.title ? n.attrs.title : variant.label;
      return (
        <div key={key} className={`mz-box mz-box--${variant.key}`} role="note">
          <p className="mz-box__title">{title}</p>
          <div className="mz-box__body">{renderChildren(n, key)}</div>
        </div>
      );
    }
    case 'mzButton': {
      const a = n.attrs ?? {};
      const href = typeof a.href === 'string' ? a.href : '';
      const label = typeof a.label === 'string' ? a.label.trim() : '';
      if (!label || !isAffiliateFreeButtonHref(href)) return null;
      const variant = BUTTON_VARIANTS.find((v) => v.key === a.variant)?.key ?? 'orange';
      const internal = isInternalHref(href);
      const newTab = a.newTab === true;
      const rel = [
        ...(a.sponsored === true ? ['sponsored', 'nofollow'] : []),
        ...(internal ? [] : ['noopener', 'noreferrer']),
      ].join(' ') || undefined;
      return (
        <p key={key} className="mz-btn-block" data-mz-area="link_button">
          {a.sponsored === true && <span className="mz-btn__pr">PR</span>}
          <a href={href} className={`mz-btn mz-btn--${variant}`} rel={rel} target={newTab ? '_blank' : undefined}>
            <span>{label}</span>
            {newTab && (
              <>
                <span className="mz-btn__ext" aria-hidden="true">↗</span>
                <span className="mz-btn__sr">（新しいタブで開きます）</span>
              </>
            )}
          </a>
        </p>
      );
    }
    case 'mzBalloon': {
      const preset = BALLOON_PRESETS.find((p) => p.key === n.attrs?.preset) ?? BALLOON_PRESETS[0];
      const name = typeof n.attrs?.name === 'string' && n.attrs.name ? n.attrs.name : preset.defaultName;
      const right = n.attrs?.position === 'right';
      return (
        <div key={key} className={`mz-balloon${right ? ' mz-balloon--right' : ''}`}>
          <div className="mz-balloon__who">
            <BalloonAvatar preset={preset.key} />
            <span className="mz-balloon__name">{name}</span>
          </div>
          <div className="mz-balloon__bubble">{renderChildren(n, key)}</div>
        </div>
      );
    }
    default:
      return null;
  }
}

/**
 * @param beforeFirstH2 最初の H2 の直前に差し込む要素（目次など）。H2 が無ければ本文の末尾に置く
 * @param articleSlug 広告ブロックのクリック計測（GA4 の article_slug）に使う
 * @param preview 管理画面のプレビュー（広告はダミー表示にして、広告サーバーに接続しない）
 * @param externalAds 推し活サービスのアフィリエイト管理（DB）に登録された広告の情報（サーバー側で用意する。
 *   公開ページは表示できるものだけ・管理画面のプレビューは状態つきの全件。無い広告のブロックは表示しない）
 */
export default function ArticleRenderer({
  doc,
  className,
  beforeFirstH2,
  articleSlug = '',
  preview = false,
  externalAds,
}: {
  doc: MzDoc;
  className?: string;
  beforeFirstH2?: ReactNode;
  articleSlug?: string;
  preview?: boolean;
  externalAds?: Readonly<Record<string, ExternalAdInfo>>;
}) {
  const placements = affiliatePlacements(doc.content);
  const nodes = doc.content.map((n, i) => {
    if (n.type !== 'mzAffiliate') return renderNode(n, `n${i}`);
    const placement = placements.get(i);
    const ad = placement ? resolveAdBlock(n.attrs, { preview, externalAds }) : null;
    if (!ad || !placement) return null;
    if (ad.kind === 'external') {
      // 広告タグはこのブロックで使う1つ（html）だけをクライアントに渡す（ダミー表示のときは渡さない）
      const { tags: _tags, ...info } = ad.info;
      return (
        <MagazineExternalAdBlock
          key={`n${i}`}
          info={info}
          format={ad.format}
          placement={placement}
          articleSlug={articleSlug}
          mode={ad.mode}
          html={ad.html}
          problem={ad.problem}
        />
      );
    }
    return (
      <MagazineAffiliateBlock
        key={`n${i}`}
        serviceKey={ad.service.key}
        format={ad.format}
        label={typeof n.attrs?.label === 'string' ? n.attrs.label : null}
        placement={placement}
        articleSlug={articleSlug}
        mode={ad.mode}
      />
    );
  });
  if (beforeFirstH2) {
    const idx = doc.content.findIndex((n) => n.type === 'heading' && n.attrs?.level === 2);
    nodes.splice(idx === -1 ? nodes.length : idx, 0, <Fragment key="before-first-h2">{beforeFirstH2}</Fragment>);
  }
  return <div className={className ? `mz-article ${className}` : 'mz-article'}>{nodes}</div>;
}
