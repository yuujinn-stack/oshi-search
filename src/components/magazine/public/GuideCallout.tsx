// 既存の総合ガイド（/support-ads）への導線。応援広告カテゴリーの記事とトップに出す。
// マガジン記事は個別のテーマ（事例・作り方・申し込みのコツ等）を扱い、基本（費用・許可・流れ）はガイドに任せる。
export default function GuideCallout() {
  return (
    <a href="/support-ads" className="mz-guide">
      <span className="mz-guide__en">GUIDE</span>
      <span className="mz-guide__title">はじめての応援広告ガイド</span>
      <span className="mz-guide__desc">費用の目安・事務所の許可・申し込みから掲載までの流れを、最初にまとめて確認できます。</span>
      <span className="mz-guide__arrow" aria-hidden="true">→</span>
    </a>
  );
}
