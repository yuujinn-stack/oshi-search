import MagazineAdminNav from '../MagazineAdminNav';
import SetupPanel from './SetupPanel';

// 推しサーチ MAGAZINE：専用テーブルの作成（マガジンのテーブルだけ。/admin/db-init の他の処理は実行しない）。認証は src/proxy.ts。
export const dynamic = 'force-dynamic';

export default function MagazineSetupPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <MagazineAdminNav current="setup" />
      <SetupPanel />
    </div>
  );
}
