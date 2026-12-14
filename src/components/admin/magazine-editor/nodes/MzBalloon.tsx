'use client';
// 吹き出し（会話形式）。人物はプリセットから選び、表示名と左右を変えられる。
import { Node, NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react';
import { BALLOON_PRESETS } from '@/lib/magazine/content-schema';

function MzBalloonView({ node, updateAttributes, deleteNode }: ReactNodeViewProps) {
  const preset = BALLOON_PRESETS.find((p) => p.key === node.attrs.preset) ?? BALLOON_PRESETS[0];
  const right = node.attrs.position === 'right';
  return (
    <NodeViewWrapper className={`mz-editor-balloon${right ? ' is-right' : ''}`}>
      <div className="mz-editor-blockbar" contentEditable={false}>
        <span className="mz-editor-blockbar__label">吹き出し</span>
        <select value={preset.key} onChange={(e) => updateAttributes({ preset: e.target.value })} aria-label="話す人">
          {BALLOON_PRESETS.map((p) => (
            <option key={p.key} value={p.key}>{p.label}</option>
          ))}
        </select>
        <input
          type="text"
          value={node.attrs.name ?? ''}
          maxLength={20}
          placeholder={`表示名（空なら「${preset.defaultName}」）`}
          onChange={(e) => updateAttributes({ name: e.target.value || null })}
        />
        <select value={right ? 'right' : 'left'} onChange={(e) => updateAttributes({ position: e.target.value })} aria-label="左右">
          <option value="left">左</option>
          <option value="right">右</option>
        </select>
        <button type="button" onClick={() => deleteNode()} aria-label="吹き出しを削除">削除</button>
      </div>
      <div className={`mz-balloon${right ? ' mz-balloon--right' : ''}`}>
        <div className="mz-balloon__who" contentEditable={false}>
          <svg viewBox="0 0 48 48" aria-hidden="true" className={`mz-balloon__icon mz-balloon__icon--${preset.key}`}>
            <circle cx="24" cy="24" r="24" className="mz-balloon__icon-bg" />
            <circle cx="24" cy="19" r="8" fill="#fff" />
            <path d="M10 40c2-8 8-12 14-12s12 4 14 12" fill="#fff" />
          </svg>
          <span className="mz-balloon__name">{node.attrs.name || preset.defaultName}</span>
        </div>
        <NodeViewContent className="mz-balloon__bubble" />
      </div>
    </NodeViewWrapper>
  );
}

export const MzBalloon = Node.create({
  name: 'mzBalloon',
  group: 'block',
  content: 'paragraph+',
  defining: true,
  addAttributes() {
    return {
      preset: { default: 'editor', rendered: false },
      name: { default: null, rendered: false },
      position: { default: 'left', rendered: false },
    };
  },
  parseHTML() {
    return [
      {
        tag: 'div[data-mz-balloon]',
        getAttrs: (el) => ({
          preset: (el as HTMLElement).getAttribute('data-mz-balloon') || 'editor',
          name: (el as HTMLElement).getAttribute('data-name') || null,
          position: (el as HTMLElement).getAttribute('data-position') === 'right' ? 'right' : 'left',
        }),
      },
    ];
  },
  renderHTML({ node }) {
    return ['div', { 'data-mz-balloon': node.attrs.preset, 'data-name': node.attrs.name ?? '', 'data-position': node.attrs.position }, 0];
  },
  addNodeView() {
    return ReactNodeViewRenderer(MzBalloonView);
  },
});
