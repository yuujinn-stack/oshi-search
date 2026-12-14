'use client';
// 記事URLのコピー（シェアボタンの1つ）。
import { useState } from 'react';

export default function CopyLinkButton({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="mz-share__btn mz-share__btn--copy"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          window.prompt('このURLをコピーしてください', url);
        }
      }}
    >
      {done ? 'コピーしました' : 'リンクをコピー'}
    </button>
  );
}
