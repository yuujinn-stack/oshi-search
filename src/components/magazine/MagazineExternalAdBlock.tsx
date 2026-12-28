'use client';
// 推しサーチ MAGAZINE：推し活サービスのアフィリエイト管理（DB）に登録された広告のブロック（買取王子・JUSTY など）。
//
// - 広告タグは ASP が発行し、管理画面で登録・安全確認（checkAdTag）されたものを、1文字も変えずにそのまま埋め込む
//   （リンク先・文言・rel・計測用の画像を変えない。ボタン化・バナーの縮小表示・文言の差し替えはしない）
// - 表示するかどうかはサーバー側で決める（src/lib/magazine/affiliates.ts の resolveAdBlock）。ここに来るのは表示してよいものだけ
// - クリックの計測は GA4 の affiliate_click（推しアドのブロックと同じ。affiliate_name はサービスキー、page_type='magazine'）。
//   タグには手を入れず、外側の要素の onClick でバブリングを検知する。1秒以内の連続クリックは1回だけ
// - mode='mock' は管理画面のプレビュー・開発環境・Vercel の Preview 用。ASP のサーバーへは一切接続しない
// - 広告タグの画像（バナー・計測用の画像）の読み込みに失敗したとき（広告ブロッカーなど）は、ブロックごと隠す
import { useEffect, useRef, useState } from 'react';
import { sendGaEvent } from '@/lib/ga-event';
import { GA_AD_FORMAT, externalAdKindFor, type AffiliateFormat, type AffiliatePlacement, type ExternalAdInfo } from '@/lib/magazine/affiliates';

interface Props {
  info: ExternalAdInfo;
  format: AffiliateFormat;
  placement: AffiliatePlacement;
  articleSlug: string;
  mode: 'live' | 'mock';
  /** live のときの広告タグ（改変しない） */
  html: string | null;
  /** 管理画面のプレビューで添える「本番では表示されません」の理由 */
  problem?: string | null;
}

export default function MagazineExternalAdBlock({ info, format, placement, articleSlug, mode, html, problem = null }: Props) {
  const creativeRef = useRef<HTMLDivElement>(null);
  const lastClickAtRef = useRef(0);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    if (mode !== 'live') return;
    const imgs = [...(creativeRef.current?.querySelectorAll('img') ?? [])];
    if (imgs.length === 0) return;
    const onError = () => setImageFailed(true);
    if (imgs.some((img) => img.complete && img.naturalWidth === 0)) {
      onError();
      return;
    }
    imgs.forEach((img) => img.addEventListener('error', onError));
    return () => imgs.forEach((img) => img.removeEventListener('error', onError));
  }, [mode]);

  if (imageFailed) return null;
  if (mode === 'live' && !html) return null;

  const track = () => {
    if (mode !== 'live') return;
    const now = Date.now();
    if (now - lastClickAtRef.current < 1000) return;
    lastClickAtRef.current = now;
    sendGaEvent('affiliate_click', {
      affiliate_name: info.gaAffiliateName ?? info.key,
      page_type: 'magazine',
      placement,
      article_slug: articleSlug,
      ad_format: GA_AD_FORMAT[format],
    });
  };

  const kind = externalAdKindFor(info, format) ?? (format === 'banner' || format === 'card' ? 'banner' : 'text');
  // バナーは広告画像の大きさのまま（推しアド用の幅300pxの枠に合わせて縮小しない。幅300px以下のものだけがここに来る）
  const tagClass = kind === 'banner' ? 'mz-aff__creative mz-aff__creative--asis' : 'mz-aff__textlink';
  const tag =
    mode === 'live' ? (
      // 管理画面で登録・安全確認済みの ASP の広告タグを改変せずに埋め込む（src/lib/oshikatsu-affiliate/ad-tag.ts）
      <div ref={creativeRef} className={tagClass} onClick={track} dangerouslySetInnerHTML={{ __html: html ?? '' }} />
    ) : kind === 'banner' ? (
      <div className="mz-aff__creative mz-aff__creative--mock" aria-hidden="true">
        <span>{info.name} の広告バナー</span>
        <small>確認用のダミー表示（広告サーバーには接続しません）</small>
      </div>
    ) : (
      <div className="mz-aff__textlink mz-aff__textlink--mock">
        <span className="mz-aff__textlink-dummy">{info.name} の広告リンク</span>
        <small>確認用のダミー表示（広告サーバーには接続しません）</small>
      </div>
    );

  const warn = problem ? (
    <p className="mz-aff__preview-warn" role="note">
      本番では表示されません：{problem}
    </p>
  ) : null;
  const label = `広告（PR）：${info.name}`;

  if (format === 'card') {
    return (
      <aside className="mz-aff mz-aff--card" aria-label={label} data-mz-area="affiliate_card">
        {warn}
        <div className="mz-aff__head">
          <span className="mz-aff__pr">PR</span>
          <span className="mz-aff__service">{info.name}</span>
          {info.categoryLabel && <span className="mz-aff__kind">{info.categoryLabel}サービス</span>}
        </div>
        {info.description && <p className="mz-aff__desc">{info.description}</p>}
        <div className="mz-aff__cta">{tag}</div>
        <p className="mz-aff__notice">料金・条件・対象は、公式サイトで必ず確認してください。</p>
        {info.guidePath && info.guideLabel && (
          <a href={info.guidePath} className="mz-aff__guide">
            {info.guideLabel} →
          </a>
        )}
      </aside>
    );
  }

  if (format === 'compact') {
    return (
      <aside className="mz-aff mz-aff--compact" aria-label={label} data-mz-area="affiliate_compact">
        {warn}
        <div className="mz-aff__compact-main">
          <div className="mz-aff__compact-body">
            <div className="mz-aff__head">
              <span className="mz-aff__pr">PR</span>
              <span className="mz-aff__service">{info.name}</span>
            </div>
            {info.description && <p className="mz-aff__compact-desc">{info.description}</p>}
          </div>
        </div>
        <div className="mz-aff__compact-action">{tag}</div>
      </aside>
    );
  }

  return (
    <aside className={`mz-aff mz-aff--${format}`} aria-label={label} data-mz-area="affiliate">
      {warn}
      <span className="mz-aff__pr mz-aff__pr--corner">PR</span>
      <div className="mz-aff__cta">{tag}</div>
    </aside>
  );
}
