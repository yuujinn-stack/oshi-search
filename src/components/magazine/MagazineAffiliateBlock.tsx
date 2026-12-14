'use client';
// 推しサーチ MAGAZINE：記事内の広告ブロック（推しアドなど。サービス紹介カード・ボタン・バナー）。
//
// - リンクコードは ASP で発行された承認済みのコードを改変せずに使う（src/lib/magazine/affiliates.ts）。
//   バナーは既存の OshiAdBanner・SupportAdsCta と同じく、コードの文字列をそのまま埋め込む（属性の欠落・書き換えを避けるため）
// - クリックの計測は GA4 の affiliate_click（既存の人物ページ・/support-ads と同じイベント名・affiliate_name）。
//   page_type='magazine'・placement（記事冒頭/本文中/記事末尾）・article_slug・ad_format を付ける。
//   リンクコード自体には手を入れず、外側の要素の onClick でバブリングを検知する。1秒以内の連続クリックは1回だけ
// - mode='mock' は管理画面のプレビューと開発環境用。ASP のサーバーへは一切接続しない（表示・クリックの計測を発生させない）
// - バナー画像の読み込みに失敗したとき（広告ブロッカーなど）は、壊れた画像を見せないよう広告ブロックごと隠す
import { useEffect, useRef, useState } from 'react';
import { sendGaEvent } from '@/lib/ga-event';
import { getAffiliateService, parseAccessTradeTextLink, type AffiliateFormat, type AffiliatePlacement } from '@/lib/magazine/affiliates';

interface Props {
  serviceKey: string;
  format: AffiliateFormat;
  label: string | null;
  placement: AffiliatePlacement;
  articleSlug: string;
  mode: 'live' | 'mock';
}

export default function MagazineAffiliateBlock({ serviceKey, format, label, placement, articleSlug, mode }: Props) {
  const service = getAffiliateService(serviceKey);
  const creativeRef = useRef<HTMLDivElement>(null);
  const lastClickAtRef = useRef(0);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    if (mode !== 'live') return;
    const img = creativeRef.current?.querySelector('img');
    if (!img) return;
    const onError = () => setImageFailed(true);
    if (img.complete && img.naturalWidth === 0) {
      onError();
      return;
    }
    img.addEventListener('error', onError);
    return () => img.removeEventListener('error', onError);
  }, [mode]);

  if (!service || imageFailed) return null;

  const track = () => {
    if (mode !== 'live') return;
    const now = Date.now();
    if (now - lastClickAtRef.current < 1000) return;
    lastClickAtRef.current = now;
    sendGaEvent('affiliate_click', {
      affiliate_name: service.gaAffiliateName,
      page_type: 'magazine',
      placement,
      article_slug: articleSlug,
      ad_format: format,
    });
  };

  const textLink = format === 'banner' ? null : parseAccessTradeTextLink(service.textLinkHtml);
  const buttonLabel = label || service.defaultButtonLabel;

  const banner =
    mode === 'live' ? (
      <div
        ref={creativeRef}
        className="mz-aff__creative"
        onClick={track}
        // 承認済みのリンクコードを改変せずに埋め込む（src/components/affiliate/oshi-ad-link.ts）
        dangerouslySetInnerHTML={{ __html: service.bannerHtml }}
      />
    ) : (
      <div className="mz-aff__creative mz-aff__creative--mock" aria-hidden="true">
        <span>{service.name} の広告バナー</span>
        <small>確認用のダミー表示（広告サーバーには接続しません）</small>
      </div>
    );

  const button = textLink ? (
    mode === 'live' ? (
      <>
        <a href={textLink.href} rel="sponsored nofollow noopener" referrerPolicy="no-referrer-when-downgrade" className="mz-aff__button" onClick={track}>
          {buttonLabel}
        </a>
        {textLink.impressionSrc && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={textLink.impressionSrc} width={1} height={1} alt="" className="mz-aff__pixel" />
        )}
      </>
    ) : (
      <span className="mz-aff__button mz-aff__button--mock">{buttonLabel}</span>
    )
  ) : null;

  // ボタンの文字リンクが未登録のときは、ボタンの文言を見出しにして承認済みのバナーを出す
  const cta = button ?? (
    <>
      {format !== 'banner' && <p className="mz-aff__lead">{buttonLabel}</p>}
      {banner}
    </>
  );

  if (format === 'card') {
    return (
      <aside className="mz-aff mz-aff--card" aria-label={`広告（PR）：${service.name}`} data-mz-area="affiliate_card">
        <div className="mz-aff__head">
          <span className="mz-aff__pr">PR</span>
          <span className="mz-aff__service">{service.name}</span>
          <span className="mz-aff__kind">応援広告サービス</span>
        </div>
        <p className="mz-aff__title">{service.tagline}</p>
        <p className="mz-aff__desc">{service.description}</p>
        {service.points.length > 0 && (
          <ul className="mz-aff__points">
            {service.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        <div className="mz-aff__cta">{cta}</div>
        <p className="mz-aff__notice">{service.notice}</p>
        {service.guidePath && service.guideLabel && (
          <a href={service.guidePath} className="mz-aff__guide">
            {service.guideLabel} →
          </a>
        )}
      </aside>
    );
  }

  return (
    <aside className={`mz-aff mz-aff--${format}`} aria-label={`広告（PR）：${service.name}`} data-mz-area="affiliate">
      <span className="mz-aff__pr mz-aff__pr--corner">PR</span>
      <div className="mz-aff__cta">{cta}</div>
    </aside>
  );
}
