'use client';
// 記事画像（マガジンにアップロードした画像だけ）。代替テキスト・キャプションをその場で編集できる。
import { Node, NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react';

function MzImageView({ node, updateAttributes, selected, deleteNode }: ReactNodeViewProps) {
  const a = node.attrs as { src: string | null; alt: string; caption: string | null; width: number | null; height: number | null };
  return (
    <NodeViewWrapper as="figure" className={`mz-figure mz-editor-figure${selected ? ' is-selected' : ''}`} data-drag-handle>
      {a.src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={a.src} alt={a.alt} width={a.width ?? undefined} height={a.height ?? undefined} draggable={false} />
      ) : (
        <div className="mz-editor-figure__missing">画像がありません</div>
      )}
      <div className="mz-editor-figure__fields" contentEditable={false}>
        <label>
          <span>代替テキスト（alt）<b>必須</b></span>
          <input
            type="text"
            value={a.alt ?? ''}
            maxLength={200}
            placeholder="画像の内容を短く説明（例：渋谷駅の応援広告の掲出例）"
            onChange={(e) => updateAttributes({ alt: e.target.value })}
            className={!a.alt?.trim() ? 'is-empty' : undefined}
          />
        </label>
        <label>
          <span>キャプション（任意）</span>
          <input
            type="text"
            value={a.caption ?? ''}
            maxLength={300}
            placeholder="画像の下に表示する説明・出典"
            onChange={(e) => updateAttributes({ caption: e.target.value || null })}
          />
        </label>
        <button type="button" onClick={() => deleteNode()} className="mz-editor-figure__remove">画像を削除</button>
      </div>
    </NodeViewWrapper>
  );
}

export const MzImage = Node.create({
  name: 'mzImage',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      src: { default: null, rendered: false },
      width: { default: null, rendered: false },
      height: { default: null, rendered: false },
      variants: { default: [], rendered: false },
      alt: { default: '', rendered: false },
      caption: { default: null, rendered: false },
      mediaId: { default: null, rendered: false },
    };
  },
  parseHTML() {
    // エディター内のコピー＆貼り付け用。外部サイトの画像は受け付けない（保存時の検証でも Blob の URL 以外は弾く）
    return [
      {
        tag: 'figure[data-mz-image]',
        getAttrs: (el) => {
          try {
            const v = JSON.parse((el as HTMLElement).getAttribute('data-attrs') ?? '{}');
            return typeof v === 'object' && v ? v : false;
          } catch {
            return false;
          }
        },
      },
    ];
  },
  renderHTML({ node }) {
    return ['figure', { 'data-mz-image': '', 'data-attrs': JSON.stringify(node.attrs) }, ['img', { src: node.attrs.src ?? '', alt: node.attrs.alt ?? '' }]];
  },
  addNodeView() {
    return ReactNodeViewRenderer(MzImageView);
  },
});
