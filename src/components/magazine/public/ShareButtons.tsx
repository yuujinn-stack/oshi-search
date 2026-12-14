// SNS シェア（X・LINE・Facebook・はてなブックマーク・URLコピー）。各サービスの共有用URLへのリンクだけで、外部スクリプトは読み込まない。
import CopyLinkButton from './CopyLinkButton';

export default function ShareButtons({ url, title }: { url: string; title: string }) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const links = [
    { key: 'x', label: 'X でポスト', href: `https://x.com/intent/post?url=${u}&text=${t}` },
    { key: 'line', label: 'LINE で送る', href: `https://social-plugins.line.me/lineit/share?url=${u}` },
    { key: 'facebook', label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { key: 'hatena', label: 'はてブ', href: `https://b.hatena.ne.jp/add?mode=confirm&url=${u}&title=${t}` },
  ];
  return (
    <div className="mz-share" data-mz-no-track>
      <p className="mz-share__head">
        <span className="mz-share__en">SHARE</span>この記事をシェアする
      </p>
      <ul className="mz-share__list">
        {links.map((l) => (
          <li key={l.key}>
            <a href={l.href} target="_blank" rel="noopener noreferrer" className={`mz-share__btn mz-share__btn--${l.key}`}>
              {l.label}
            </a>
          </li>
        ))}
        <li>
          <CopyLinkButton url={url} />
        </li>
      </ul>
    </div>
  );
}
