'use client';
// リンクボタン（mzButton）。本文の最上位にだけ置ける。設定：表示文言・リンク先・表示形式（オレンジ/黒/アウトライン）・
// 新しいタブで開くか・広告/PR のリンクか（rel に sponsored nofollow）。内部/外部リンクはリンク先から自動で判定して表示する。
// 広告（ASP）の URL は使えない（広告ブロックを使う。保存時の検証 src/lib/magazine/content-schema.ts でも弾く）。
import { Node, NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react';
import { BUTTON_LABEL_MAX, BUTTON_VARIANTS, isAllowedLinkHref, isInternalHref } from '@/lib/magazine/content-schema';
import { isAffiliateUrl } from '@/lib/magazine/affiliates';

interface ButtonAttrs {
  label: string;
  href: string;
  variant: string;
  newTab: boolean;
  sponsored: boolean;
}

function hrefProblem(href: string): string | null {
  if (!href.trim()) return 'リンク先を入れてください';
  if (!isAllowedLinkHref(href.trim())) return '使えないリンク先です（https://〜・/ で始まるサイト内のパス・#見出し だけ）';
  if (isAffiliateUrl(href.trim())) return '広告（ASP）のリンクはボタンに使えません。「＋ブロックを追加」の広告ブロックを使ってください';
  return null;
}

function MzButtonView({ node, updateAttributes, selected, deleteNode }: ReactNodeViewProps) {
  const a = node.attrs as ButtonAttrs;
  const problem = hrefProblem(a.href ?? '');
  const internal = !problem && isInternalHref(a.href.trim());
  const variant = BUTTON_VARIANTS.find((v) => v.key === a.variant)?.key ?? 'orange';
  return (
    <NodeViewWrapper className={`mz-editor-btn${selected ? ' is-selected' : ''}`} data-drag-handle contentEditable={false}>
      <div className="mz-editor-aff__head">
        <b>リンクボタン</b>
        {!problem && <span className={`mz-editor-btn__kind${internal ? '' : ' is-external'}`}>{internal ? 'サイト内リンク' : '外部リンク'}</span>}
        {a.sponsored && <span className="mz-editor-aff__pr">PR</span>}
      </div>
      <div className="mz-editor-aff__fields">
        <label className="mz-editor-aff__label">
          <span>ボタンの文言（{BUTTON_LABEL_MAX}文字まで）</span>
          <input
            type="text"
            value={a.label ?? ''}
            maxLength={BUTTON_LABEL_MAX}
            placeholder="例：応援広告の始め方を見る"
            className={a.label?.trim() ? '' : 'is-empty'}
            onChange={(e) => updateAttributes({ label: e.target.value })}
          />
        </label>
        <label className="mz-editor-aff__label">
          <span>リンク先 URL</span>
          <input
            type="text"
            inputMode="url"
            value={a.href ?? ''}
            placeholder="/support-ads または https://〜"
            className={problem ? 'is-empty' : ''}
            onChange={(e) => updateAttributes({ href: e.target.value.trim() })}
          />
        </label>
        <label>
          <span>表示形式</span>
          <select value={variant} onChange={(e) => updateAttributes({ variant: e.target.value })}>
            {BUTTON_VARIANTS.map((v) => (
              <option key={v.key} value={v.key}>{v.label}</option>
            ))}
          </select>
        </label>
        <label className="mz-editor-btn__check">
          <input type="checkbox" checked={!!a.newTab} onChange={(e) => updateAttributes({ newTab: e.target.checked })} />
          <span>新しいタブで開く</span>
        </label>
        <label className="mz-editor-btn__check">
          <input type="checkbox" checked={!!a.sponsored} onChange={(e) => updateAttributes({ sponsored: e.target.checked })} />
          <span>広告・PR のリンク（rel=&quot;sponsored nofollow&quot;・PR 表記）</span>
        </label>
      </div>
      {problem && <p className="mz-editor-aff__warn">{problem}</p>}
      <div className="mz-article mz-editor-btn__preview" aria-hidden="true">
        <p className="mz-btn-block">
          {a.sponsored && <span className="mz-btn__pr">PR</span>}
          <span className={`mz-btn mz-btn--${variant}`}>{a.label?.trim() || 'ボタンの文言'}</span>
        </p>
      </div>
      <button type="button" onClick={() => deleteNode()} className="mz-editor-aff__remove">リンクボタンを削除</button>
    </NodeViewWrapper>
  );
}

export const MzButton = Node.create({
  name: 'mzButton',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      label: { default: '', rendered: false },
      href: { default: '', rendered: false },
      variant: { default: 'orange', rendered: false },
      newTab: { default: false, rendered: false },
      sponsored: { default: false, rendered: false },
    };
  },
  parseHTML() {
    // エディター内のコピー＆貼り付け用（保存時の検証で URL などを確認する）
    return [
      {
        tag: 'div[data-mz-button]',
        getAttrs: (el) => {
          const e = el as HTMLElement;
          return {
            label: e.getAttribute('data-label') ?? '',
            href: e.getAttribute('data-href') ?? '',
            variant: e.getAttribute('data-variant') ?? 'orange',
            newTab: e.getAttribute('data-new-tab') === 'true',
            sponsored: e.getAttribute('data-sponsored') === 'true',
          };
        },
      },
    ];
  },
  renderHTML({ node }) {
    return [
      'div',
      {
        'data-mz-button': '',
        'data-label': node.attrs.label ?? '',
        'data-href': node.attrs.href ?? '',
        'data-variant': node.attrs.variant ?? 'orange',
        'data-new-tab': String(!!node.attrs.newTab),
        'data-sponsored': String(!!node.attrs.sponsored),
      },
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(MzButtonView);
  },
});
