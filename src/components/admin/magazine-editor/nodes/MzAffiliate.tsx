'use client';
// 広告ブロック（推しアドなど）。本文の最上位にだけ置ける。保存するのはサービスのキー・表示形式・ボタンの文言だけで、
// リンクコードは保存しない（公開ページで src/lib/magazine/affiliates.ts の承認済みコードから表示する）。
// エディターではダミーの見た目で表示し、広告サーバーには接続しない。
import { Node, NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react';
import { AFFILIATE_FORMATS, AFFILIATE_LABEL_MAX, MAGAZINE_AFFILIATES, compactCtaButton, getAffiliateService, parseAccessTradeTextLink } from '@/lib/magazine/affiliates';

function MzAffiliateView({ node, updateAttributes, selected, deleteNode }: ReactNodeViewProps) {
  const a = node.attrs as { service: string; format: string; label: string | null };
  const service = getAffiliateService(a.service);
  const textLink = parseAccessTradeTextLink(service?.textLinkHtml ?? null);
  const labelEditable = a.format === 'button' && !!textLink && !!service?.textLinkCustomLabelAllowed;
  const isCompact = a.format === 'compact';
  const ctaButton = service ? compactCtaButton(service) : null;
  return (
    <NodeViewWrapper className={`mz-editor-aff${selected ? ' is-selected' : ''}`} data-drag-handle contentEditable={false}>
      <div className="mz-editor-aff__head">
        <span className="mz-editor-aff__pr">PR</span>
        <b>広告ブロック</b>
        <span className="mz-editor-aff__note">公開ページでは PR 表記つきで表示（ここではダミー表示）</span>
      </div>
      <div className="mz-editor-aff__fields">
        <label>
          <span>広告</span>
          <select value={a.service} onChange={(e) => updateAttributes({ service: e.target.value })}>
            {MAGAZINE_AFFILIATES.map((s) => (
              <option key={s.key} value={s.key}>{s.name}（{s.aspName}）</option>
            ))}
          </select>
        </label>
        <label>
          <span>表示形式</span>
          <select value={a.format} onChange={(e) => updateAttributes({ format: e.target.value })}>
            {AFFILIATE_FORMATS.map((f) => (
              <option key={f.key} value={f.key}>{f.label}</option>
            ))}
          </select>
        </label>
        {labelEditable && (
          <label className="mz-editor-aff__label">
            <span>リンクの文言</span>
            <input
              type="text"
              value={a.label ?? ''}
              maxLength={AFFILIATE_LABEL_MAX}
              placeholder={textLink?.text}
              onChange={(e) => updateAttributes({ label: e.target.value || null })}
            />
          </label>
        )}
        {isCompact && (
          <label className="mz-editor-aff__label">
            <span>ボタンの文言（{AFFILIATE_LABEL_MAX}文字まで・空なら「{service?.defaultButtonLabel}」）</span>
            <input
              type="text"
              value={a.label ?? ''}
              maxLength={AFFILIATE_LABEL_MAX}
              placeholder={service?.defaultButtonLabel}
              onChange={(e) => updateAttributes({ label: e.target.value || null })}
            />
          </label>
        )}
      </div>
      {isCompact && !ctaButton && (
        <p className="mz-editor-aff__info">
          {service?.name} は、広告の文言の変更・ボタン装飾の許可を ASP・広告主の規約で確認するまで、ボタンの代わりに承認済みのテキストリンク
          「{textLink?.text ?? '（未登録）'}」を装飾なしで表示します。ボタンの文言は保存され、許可の設定後にボタンとして表示されます。
        </p>
      )}
      {isCompact && service && !service.bannerThumbAllowed && (
        <p className="mz-editor-aff__info">
          {service.name} は、バナーの縮小表示の許可を ASP・広告主の規約で確認するまで、コンパクトカードに広告画像を表示しません（サービス名・説明・リンクだけで表示します）。
        </p>
      )}
      {a.format === 'button' && textLink && !labelEditable && (
        <p className="mz-editor-aff__info">
          テキストリンクは広告素材の文言「{textLink.text}」のまま表示します（文言の変更・装飾は規約の確認が取れるまで行いません）。
        </p>
      )}
      {a.format === 'button' && !textLink && (
        <p className="mz-editor-aff__warn">{service?.name} はテキストリンクの広告コードが未登録のため、承認済みのバナーを表示します。</p>
      )}
      <button type="button" onClick={() => deleteNode()} className="mz-editor-aff__remove">広告ブロックを削除</button>
    </NodeViewWrapper>
  );
}

export const MzAffiliate = Node.create({
  name: 'mzAffiliate',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      service: { default: 'oshi_ad', rendered: false },
      format: { default: 'card', rendered: false },
      label: { default: null, rendered: false },
    };
  },
  parseHTML() {
    // エディター内のコピー＆貼り付け用（保存時の検証で、登録済みの広告・形式以外は弾く）
    return [
      {
        tag: 'div[data-mz-affiliate]',
        getAttrs: (el) => {
          const e = el as HTMLElement;
          return { service: e.getAttribute('data-service'), format: e.getAttribute('data-format'), label: e.getAttribute('data-label') };
        },
      },
    ];
  },
  renderHTML({ node }) {
    return ['div', { 'data-mz-affiliate': '', 'data-service': node.attrs.service, 'data-format': node.attrs.format, 'data-label': node.attrs.label ?? '' }];
  },
  addNodeView() {
    return ReactNodeViewRenderer(MzAffiliateView);
  },
});
