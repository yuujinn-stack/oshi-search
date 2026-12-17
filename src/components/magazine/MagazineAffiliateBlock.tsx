'use client';
// 推しサーチ MAGAZINE：記事内の広告ブロック（推しアドなど。サービス紹介カード・テキストリンク・バナー・コンパクトカード）。
//
// - リンクコードは ASP で発行された承認済みのコードを改変せずに使う（src/lib/magazine/affiliates.ts）。
//   バナー・テキストリンクとも、既存の OshiAdBanner・SupportAdsCta と同じく、コードの文字列をそのまま埋め込む
//   （リンク先・rel・referrerpolicy・表示計測用の img・文言を変えない。属性の欠落・書き換えを避けるため）
// - テキストリンクは文言（例「#推しアド」）を変えず、ボタン風の装飾もしない（規約で許可が確認できるまで）。記事 JSON の label は使わない
// - クリックの計測は GA4 の affiliate_click（既存の人物ページ・/support-ads と同じイベント名・affiliate_name）。
//   page_type='magazine'・placement（記事冒頭/本文中/記事末尾）・article_slug・ad_format（card/text/banner）を付ける。
//   リンクコード自体には手を入れず、外側の要素の onClick でバブリングを検知する。1秒以内の連続クリックは1回だけ
// - mode='mock' は管理画面のプレビュー・開発環境・Vercel の Preview 用。ASP のサーバーへは一切接続しない（表示・クリックの計測を発生させない）
// - 表示計測用の画像（バナー画像・テキストリンクの 1px 画像）の読み込みに失敗したとき（広告ブロッカーなど）は、広告ブロックごと隠す
// - コンパクトカード：小さな広告画像（承認済みのバナーのコードのまま・縮小表示）＋サービス名＋短い説明＋CTA。
//   CTA は、サービスの ctaButtonAllowed が true のときだけ文言を変えられるオレンジのボタン（リンク先・1px の表示計測は
//   承認済みのテキストリンクのもの）。false の間は承認済みのテキストリンクのコードを装飾なしでそのまま表示する
import { useEffect, useRef, useState } from 'react';
import { sendGaEvent } from '@/lib/ga-event';
import { GA_AD_FORMAT, compactCtaButton, getAffiliateService, parseAccessTradeTextLink, type AffiliateFormat, type AffiliatePlacement } from '@/lib/magazine/affiliates';

interface Props {
  serviceKey: string;
  format: AffiliateFormat;
  label: string | null;
  placement: AffiliatePlacement;
  articleSlug: string;
  mode: 'live' | 'mock';
}

// label は、コンパクトカードの CTA ボタン（許可済みのサービスだけ）の文言にだけ使う。テキストリンクの文言は広告素材のまま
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
      ad_format: GA_AD_FORMAT[format],
    });
  };

  // テキストリンク形式（とコンパクトカードの CTA）：登録済みのテキストリンクのコードをそのまま。未登録ならバナーで代用
  const textLink = format === 'button' || format === 'compact' ? parseAccessTradeTextLink(service.textLinkHtml) : null;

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

  const text =
    textLink && service.textLinkHtml ? (
      mode === 'live' ? (
        <div
          ref={creativeRef}
          className="mz-aff__textlink"
          onClick={track}
          // 承認済みのテキストリンクのSSLリンクコードを改変せずに埋め込む（文言・表示計測の img を含む）
          dangerouslySetInnerHTML={{ __html: service.textLinkHtml }}
        />
      ) : (
        <div className="mz-aff__textlink mz-aff__textlink--mock">
          <span className="mz-aff__textlink-dummy">{textLink.text}</span>
          <small>確認用のダミー表示（広告サーバーには接続しません）</small>
        </div>
      )
    ) : null;

  const cta = text ?? banner;

  if (format === 'compact') {
    const button = compactCtaButton(service);
    const buttonLabel = label?.trim() || service.defaultButtonLabel;
    // バナーの縮小表示は、規約で許可を確認できたサービスだけ（bannerThumbAllowed）。許可前は画像なし（Preview のダミーも同じ見た目）
    const image = !service.bannerThumbAllowed ? null :
      mode === 'live' ? (
        <div
          ref={creativeRef}
          className="mz-aff__creative mz-aff__thumb"
          onClick={track}
          // 承認済みのバナーのコードを改変せずに埋め込む（表示は縦横比を保って縮小するだけ）
          dangerouslySetInnerHTML={{ __html: service.bannerHtml }}
        />
      ) : (
        <div className="mz-aff__creative mz-aff__creative--mock mz-aff__thumb" aria-hidden="true">
          <span>広告画像</span>
          <small>ダミー</small>
        </div>
      );
    let action;
    if (button) {
      action =
        mode === 'live' ? (
          <a href={button.href} rel="sponsored nofollow" referrerPolicy="no-referrer-when-downgrade" className="mz-aff__btn" onClick={track}>
            {buttonLabel}
            {/* 承認済みのテキストリンクの表示計測用の画像（1px） */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={button.impressionSrc} width={1} height={1} alt="" className="mz-aff__pixel" />
          </a>
        ) : (
          <span className="mz-aff__btn mz-aff__btn--mock">{buttonLabel}</span>
        );
    } else if (text) {
      // ボタン表示の許可が確認できるまで：承認済みのテキストリンクのコードを装飾なしでそのまま
      action = mode === 'live' ? (
        <div className="mz-aff__textlink" onClick={track} dangerouslySetInnerHTML={{ __html: service.textLinkHtml ?? '' }} />
      ) : (
        <div className="mz-aff__textlink mz-aff__textlink--mock">
          <span className="mz-aff__textlink-dummy">{textLink?.text}</span>
          <small>確認用のダミー表示（広告サーバーには接続しません）</small>
        </div>
      );
    } else {
      action = null;
    }
    return (
      <aside className="mz-aff mz-aff--compact" aria-label={`広告（PR）：${service.name}`} data-mz-area="affiliate_compact">
        <div className="mz-aff__compact-main">
          {image}
          <div className="mz-aff__compact-body">
            <div className="mz-aff__head">
              <span className="mz-aff__pr">PR</span>
              <span className="mz-aff__service">{service.name}</span>
            </div>
            <p className="mz-aff__compact-desc">{service.description}</p>
          </div>
        </div>
        {action && <div className="mz-aff__compact-action">{action}</div>}
      </aside>
    );
  }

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
