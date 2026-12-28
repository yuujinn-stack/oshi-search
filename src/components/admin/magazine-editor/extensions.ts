// 推しサーチ MAGAZINE エディターの Tiptap 拡張の構成。
// エディターのスキーマ（置けるブロック・子要素）を、サーバー側の検証（src/lib/magazine/content-schema.ts）と一致させる。
// 一致しないと「エディターでは作れるのに保存できない」状態になるため、ノードを増やすときは両方を変える。
import StarterKit from '@tiptap/starter-kit';
import { Blockquote } from '@tiptap/extension-blockquote';
import { ListItem } from '@tiptap/extension-list';
import { Color, TextStyle } from '@tiptap/extension-text-style';
import { Highlight } from '@tiptap/extension-highlight';
import { TableKit, TableCell, TableHeader } from '@tiptap/extension-table';
import { CharacterCount, Placeholder } from '@tiptap/extensions';
import { getStyleProperty } from '@tiptap/react';
import { isAllowedLinkHref, paletteMarkerColor, paletteTextColor } from '@/lib/magazine/content-schema';
import { isAffiliateUrl } from '@/lib/magazine/affiliates';
import { HeadingIds } from './heading-ids';
import { MzImage } from './nodes/MzImage';
import { MzBox } from './nodes/MzBox';
import { MzBalloon } from './nodes/MzBalloon';
import { MzAffiliate } from './nodes/MzAffiliate';
import type { ExternalAdInfo } from '@/lib/magazine/affiliates';
import { MzButton } from './nodes/MzButton';

const CELL_CONTENT = '(paragraph|bulletList|orderedList)+';

// 貼り付けた文字色・マーカーの色はパレットの値に直す（パレット外は色なし）。
// これが無いと、ほかのサイトから貼った任意の色がエディターでは見えるのに、保存すると消える（公開ページと見た目が食い違う）。
const PaletteColor = Color.extend({
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          color: {
            default: null,
            parseHTML: (element: HTMLElement) => paletteTextColor(getStyleProperty(element, 'color') ?? element.style.color),
            renderHTML: (attributes: { color?: string | null }) => {
              const c = paletteTextColor(attributes.color);
              return c ? { style: `color: ${c}` } : {};
            },
          },
        },
      },
    ];
  },
});

const PaletteHighlight = Highlight.extend({
  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (element: HTMLElement) =>
          paletteMarkerColor(element.getAttribute('data-color') || getStyleProperty(element, 'background-color') || element.style.backgroundColor),
        renderHTML: (attributes: { color?: string | null }) => {
          const c = paletteMarkerColor(attributes.color);
          return c ? { 'data-color': c, style: `background-color: ${c}; color: inherit` } : {};
        },
      },
    };
  },
});

/**
 * @param opts.adCatalog アフィリエイト管理（DB：推し活サービス・VOD配信）の広告（編集画面のサーバー側で読む。無ければ推しアドだけ）
 * @param opts.adCatalogLoaded 一覧の読み込みに成功したか（失敗時は広告ブロックに「読み込めませんでした」と表示）
 */
export function magazineEditorExtensions(opts: { adCatalog?: readonly ExternalAdInfo[]; adCatalogLoaded?: boolean } = {}) {
  return [
    StarterKit.configure({
      heading: { levels: [2, 3, 4] },
      code: false,
      codeBlock: false,
      horizontalRule: { HTMLAttributes: { class: 'mz-hr' } },
      blockquote: false,
      listItem: false,
      link: {
        openOnClick: false,
        autolink: true,
        defaultProtocol: 'https',
        // 広告（ASP）のリンクは本文に直接貼れない（広告ブロックで入れる）
        isAllowedUri: (url) => isAllowedLinkHref(url) && !isAffiliateUrl(url),
        // rel・target は保存しない（公開ページで内部/外部/広告を判定して付ける）
        HTMLAttributes: { rel: null, target: null, class: null },
      },
    }),
    Blockquote.extend({ content: CELL_CONTENT }).configure({ HTMLAttributes: { class: 'mz-quote' } }),
    ListItem.extend({ content: 'paragraph (paragraph|bulletList|orderedList)*' }),
    TextStyle,
    PaletteColor,
    PaletteHighlight.configure({ multicolor: true }),
    TableKit.configure({ table: { resizable: false }, tableCell: false, tableHeader: false }),
    TableCell.extend({ content: CELL_CONTENT }),
    TableHeader.extend({ content: CELL_CONTENT }),
    MzImage,
    MzBox,
    MzBalloon,
    MzAffiliate.configure({ adCatalog: opts.adCatalog ?? [], adCatalogLoaded: opts.adCatalogLoaded ?? true }),
    MzButton,
    HeadingIds,
    CharacterCount,
    Placeholder.configure({ placeholder: '本文を入力…（見出し・ボックス・表などは上のツールバーから追加できます）' }),
  ];
}
