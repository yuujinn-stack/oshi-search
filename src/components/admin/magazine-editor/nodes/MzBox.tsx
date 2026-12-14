'use client';
// ボックス（ポイント・注意・補足・メリット・デメリット）。中に段落・箇条書き・画像を入れられる。
import { Node, NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react';
import { BOX_VARIANTS } from '@/lib/magazine/content-schema';

function MzBoxView({ node, updateAttributes, deleteNode }: ReactNodeViewProps) {
  const variant = BOX_VARIANTS.find((v) => v.key === node.attrs.variant) ?? BOX_VARIANTS[0];
  return (
    <NodeViewWrapper className={`mz-box mz-box--${variant.key} mz-editor-box`}>
      <div className="mz-editor-blockbar" contentEditable={false}>
        <select value={variant.key} onChange={(e) => updateAttributes({ variant: e.target.value })} aria-label="ボックスの種類">
          {BOX_VARIANTS.map((v) => (
            <option key={v.key} value={v.key}>{v.label}</option>
          ))}
        </select>
        <input
          type="text"
          value={node.attrs.title ?? ''}
          maxLength={60}
          placeholder={`見出し（空なら「${variant.label}」）`}
          onChange={(e) => updateAttributes({ title: e.target.value || null })}
        />
        <button type="button" onClick={() => deleteNode()} aria-label="ボックスを削除">削除</button>
      </div>
      <NodeViewContent className="mz-box__body" />
    </NodeViewWrapper>
  );
}

export const MzBox = Node.create({
  name: 'mzBox',
  group: 'block',
  content: '(paragraph|bulletList|orderedList|mzImage)+',
  defining: true,
  addAttributes() {
    return {
      variant: { default: 'point', rendered: false },
      title: { default: null, rendered: false },
    };
  },
  parseHTML() {
    return [
      {
        tag: 'div[data-mz-box]',
        getAttrs: (el) => ({
          variant: (el as HTMLElement).getAttribute('data-mz-box') || 'point',
          title: (el as HTMLElement).getAttribute('data-title') || null,
        }),
      },
    ];
  },
  renderHTML({ node }) {
    return ['div', { 'data-mz-box': node.attrs.variant, 'data-title': node.attrs.title ?? '' }, 0];
  },
  addNodeView() {
    return ReactNodeViewRenderer(MzBoxView);
  },
});
