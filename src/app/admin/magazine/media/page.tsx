import MagazineAdminNav from '../MagazineAdminNav';
import MediaManager from './MediaManager';

// 推しサーチ MAGAZINE：アップロード済み画像の管理（代替テキスト・キャプションの修正、使われていない画像の削除）。
// 認証は src/proxy.ts（/admin/*）。一覧は API（/api/admin/magazine/media?usage=1）から読み込む。
export const dynamic = 'force-dynamic';

export default function MagazineMediaPage() {
  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <MagazineAdminNav current="media" />
      <MediaManager />
    </div>
  );
}
