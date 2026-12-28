'use client';
// 広告ブロック（推しアドなど）。本文の最上位にだけ置ける。保存するのはサービスのキー・表示形式・ボタンの文言だけで、
// リンクコードは保存しない（公開ページで src/lib/magazine/affiliates.ts の承認済みコードから表示する）。
// エディターではダミーの見た目で表示し、広告サーバーには接続しない。
// 推し活サービスのアフィリエイト管理（DB）の広告（買取王子・JUSTY など）も選べる。未承認・停止中も選べるが、
// 本番で表示されない理由を警告として出す（拡張機能の options.adCatalog に、編集画面のサーバー側で読んだ一覧が入る）。
import { Node, NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react';
import {
  AFFILIATE_FORMATS,
  AFFILIATE_LABEL_MAX,
  EXTERNAL_AD_STATUS_LABEL,
  MAGAZINE_AFFILIATES,
  compactCtaButton,
  externalAdProblem,
  getAffiliateService,
  isAffiliateFormat,
  isExternalAdKey,
  isVodAdKey,
  missingExternalAd,
  parseAccessTradeTextLink,
  type ExternalAdInfo,
} from '@/lib/magazine/affiliates';

export interface MzAffiliateOptions {
  /** アフィリエイト管理（DB：推し活サービス・VOD配信）に登録された広告（状態つき・広告タグなし） */
  adCatalog: readonly ExternalAdInfo[];
}

/** 広告の選択肢（推しアドなど → DB の広告をジャンルごとに。状態が「掲載中」以外は状態を添える） */
export function AdServiceOptions({ catalog, current }: { catalog: readonly ExternalAdInfo[]; current?: string }) {
  const groups = new Map<string, ExternalAdInfo[]>();
  for (const ad of catalog) {
    const g = ad.source === 'vod' ? `VOD配信：${ad.categoryLabel}` : `推し活サービス：${ad.categoryLabel || 'その他'}`;
    groups.set(g, [...(groups.get(g) ?? []), ad]);
  }
  const unknown = current && !getAffiliateService(current) && !catalog.some((c) => c.key === current) ? current : null;
  return (
    <>
      {MAGAZINE_AFFILIATES.map((s) => (
        <option key={s.key} value={s.key}>{s.name}（{s.aspName}）</option>
      ))}
      {[...groups].map(([g, ads]) => (
        <optgroup key={g} label={g}>
          {ads.map((ad) => (
            <option key={ad.key} value={ad.key}>
              {ad.adminLabel ?? ad.name}{ad.status === 'live' ? '' : `（${EXTERNAL_AD_STATUS_LABEL[ad.status]}・本番では非表示）`}
            </option>
          ))}
        </optgroup>
      ))}
      {unknown && <option value={unknown}>{unknown}（未登録・本番では非表示）</option>}
    </>
  );
}

function ExternalAdNotes({ service, info, format, catalogLoaded }: { service: string; info: ExternalAdInfo | undefined; format: string; catalogLoaded: boolean }) {
  if (!isAffiliateFormat(format)) return null;
  const vod = isVodAdKey(service);
  const problem = catalogLoaded ? externalAdProblem(info ?? (vod ? missingExternalAd(service) : undefined), format) : '広告の登録状況を読み込めませんでした';
  // 推し活サービス（グッズ制作・買取など）と動画配信サービス（VOD）で、登録・設定する管理画面が違う
  const where = vod
    ? '「アフィリエイト管理 → VOD配信」の素材（掲載位置「マガジン記事の広告ブロック」）'
    : '「アフィリエイト管理 → 推し活サービス」（承認・広告の有効化・素材の登録）';
  return (
    <>
      {problem && <p className="mz-editor-aff__warn">公開ページには表示されません：{problem}。設定は{where}で行います（表示できるようになると自動で表示されます）。</p>}
      <p className="mz-editor-aff__info">
        推し活サービス・動画配信サービスの広告は、アフィリエイト管理で登録し安全確認に通った ASP の広告コードを、改変せずにそのまま表示します（文言の変更・ボタン化・バナーの縮小表示はしません）。
        {vod
          ? ' 動画配信サービスの広告は、選んだ素材の広告コード（テキストリンクまたはバナー）を、表示形式に合う場合だけ使います。'
          : format === 'compact'
            ? ' コンパクトカードはテキスト素材だけを使います。'
            : format === 'card'
              ? ' サービス紹介カードはバナー素材（無ければテキスト素材）を使います。'
              : ''}
      </p>
    </>
  );
}

function MzAffiliateView({ node, updateAttributes, selected, deleteNode, extension }: ReactNodeViewProps) {
  const a = node.attrs as { service: string; format: string; label: string | null };
  const catalog = (extension.options as Partial<MzAffiliateOptions>).adCatalog ?? [];
  const catalogLoaded = (extension.options as { adCatalogLoaded?: boolean }).adCatalogLoaded !== false;
  const external = isExternalAdKey(a.service);
  const externalInfo = external ? catalog.find((c) => c.key === a.service) : undefined;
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
            <AdServiceOptions catalog={catalog} current={a.service} />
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
        {isCompact && !external && (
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
      {external && <ExternalAdNotes service={a.service} info={externalInfo} format={a.format} catalogLoaded={catalogLoaded} />}
      {isCompact && service && !ctaButton && (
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
      {service && a.format === 'button' && textLink && !labelEditable && (
        <p className="mz-editor-aff__info">
          テキストリンクは広告素材の文言「{textLink.text}」のまま表示します（文言の変更・装飾は規約の確認が取れるまで行いません）。
        </p>
      )}
      {service && a.format === 'button' && !textLink && (
        <p className="mz-editor-aff__warn">{service?.name} はテキストリンクの広告コードが未登録のため、承認済みのバナーを表示します。</p>
      )}
      <button type="button" onClick={() => deleteNode()} className="mz-editor-aff__remove">広告ブロックを削除</button>
    </NodeViewWrapper>
  );
}

export const MzAffiliate = Node.create<MzAffiliateOptions & { adCatalogLoaded: boolean }>({
  name: 'mzAffiliate',
  addOptions() {
    return { adCatalog: [], adCatalogLoaded: true };
  },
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
