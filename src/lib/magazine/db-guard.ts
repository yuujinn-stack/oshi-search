// 推しサーチ MAGAZINE：本番DBへの誤接続・誤書き込みを防ぐガード（純粋関数・DB非依存）。
//
// 背景（2026-12-13 調査）:
// - ローカルの .env.local の DATABASE_URL は本番の Neon（エンドポイント ep-ancient-field-ao4wlt3e）を指していた
// - Vercel の Preview と Production は同じ DATABASE_URL（本番）を共有している
// そのため「本番以外の実行環境で、本番エンドポイントに対してマガジンの書き込み・スキーマ作成をする」ことを拒否する。
//
// 方針:
// - 本番エンドポイントの判定は、接続文字列のホスト名の先頭のエンドポイントID（ep-xxx）で行う（-pooler 付きも同じ扱い）
// - VERCEL_ENV === 'production'（本番デプロイ）のときだけ本番エンドポイントを許可する
// - それ以外（ローカル・Preview・スクリプト）で本番エンドポイントなら拒否する
// - 接続文字列が無い・読めない場合も拒否する（安全側）
// 既存機能（人物・作品・商品など）の DB 接続には一切関与しない。マガジンの書き込み経路と開発用スクリプトだけが呼ぶ。

/** 本番 Neon のエンドポイントID（パスワードを含まない識別子） */
export const PRODUCTION_NEON_ENDPOINT_IDS: readonly string[] = ['ep-ancient-field-ao4wlt3e'];

export interface DbTargetInfo {
  ok: boolean;
  /** 接続先ホスト名（パスワード・ユーザー名は含めない） */
  host: string | null;
  endpointId: string | null;
  isProductionEndpoint: boolean;
  reason: string;
}

/** ホスト名からエンドポイントID（ep-xxx、-pooler を除く）を取り出す */
export function neonEndpointId(host: string): string | null {
  const first = host.split('.')[0]?.toLowerCase() ?? '';
  if (!first.startsWith('ep-')) return null;
  return first.replace(/-pooler$/, '');
}

/**
 * マガジン用の書き込み・スキーマ作成をこの接続先に対して行ってよいか判定する。
 * @param databaseUrl 接続文字列（process.env.DATABASE_URL）
 * @param vercelEnv process.env.VERCEL_ENV（'production' | 'preview' | 'development' | undefined）
 */
export function checkMagazineDbTarget(databaseUrl: string | undefined, vercelEnv: string | undefined): DbTargetInfo {
  if (!databaseUrl) {
    return { ok: false, host: null, endpointId: null, isProductionEndpoint: false, reason: 'DATABASE_URL が設定されていません' };
  }
  let host: string;
  try {
    host = new URL(databaseUrl).hostname.toLowerCase();
  } catch {
    return { ok: false, host: null, endpointId: null, isProductionEndpoint: false, reason: 'DATABASE_URL を読み取れません' };
  }
  const endpointId = neonEndpointId(host);
  const isProductionEndpoint = endpointId !== null && PRODUCTION_NEON_ENDPOINT_IDS.includes(endpointId);
  if (isProductionEndpoint && vercelEnv !== 'production') {
    return {
      ok: false,
      host,
      endpointId,
      isProductionEndpoint,
      reason: `本番DB（${endpointId}）には本番デプロイ以外から書き込めません（VERCEL_ENV=${vercelEnv ?? '未設定'}）`,
    };
  }
  return { ok: true, host, endpointId, isProductionEndpoint, reason: isProductionEndpoint ? '本番デプロイから本番DB' : '開発用DB' };
}

export class MagazineDbGuardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MagazineDbGuardError';
  }
}

/** マガジンの書き込み API・スクリプトの先頭で呼ぶ。許可されない接続先なら例外を投げる。 */
export function assertMagazineDbWritable(
  env: { DATABASE_URL?: string; VERCEL_ENV?: string } = { DATABASE_URL: process.env.DATABASE_URL, VERCEL_ENV: process.env.VERCEL_ENV },
): DbTargetInfo {
  const info = checkMagazineDbTarget(env.DATABASE_URL, env.VERCEL_ENV);
  if (!info.ok) throw new MagazineDbGuardError(info.reason);
  return info;
}

/**
 * ビルド時の確認（next.config.ts から呼ぶ）。本番デプロイ以外で、マガジンを公開する設定（MAGAZINE_PUBLIC_ENABLED='true'）
 * またはマガジンの開発ブランチ（feat/magazine）のビルドなら、接続先が本番DBでないこと・接続先を確認できることを確かめる。
 * - skip … 対象外（本番デプロイ・マガジンと関係ないビルド）
 * - ok … 開発用DB（エンドポイントIDをビルドログに出す。接続文字列・パスワードは出さない）
 * - abort … 本番DB、または接続先を確認できない → ビルドを止める
 */
export function checkMagazineBuildTarget(env: {
  VERCEL_ENV?: string;
  VERCEL_GIT_COMMIT_REF?: string;
  MAGAZINE_PUBLIC_ENABLED?: string;
  DATABASE_URL?: string;
}): { action: 'skip' | 'ok' | 'abort'; message: string } {
  if (env.VERCEL_ENV === 'production') return { action: 'skip', message: '本番デプロイ' };
  const magazineBuild = env.MAGAZINE_PUBLIC_ENABLED === 'true' || env.VERCEL_GIT_COMMIT_REF === 'feat/magazine';
  if (!magazineBuild) return { action: 'skip', message: 'マガジンの確認対象外' };
  const info = checkMagazineDbTarget(env.DATABASE_URL, env.VERCEL_ENV);
  const where = `VERCEL_ENV=${env.VERCEL_ENV ?? '未設定'}・ブランチ=${env.VERCEL_GIT_COMMIT_REF ?? '不明'}`;
  if (!info.endpointId) return { action: 'abort', message: `DB の接続先を確認できないためビルドを中止します（${info.reason}・${where}）` };
  if (info.isProductionEndpoint) return { action: 'abort', message: `本番DB（${info.endpointId}）に接続する設定のためビルドを中止します（${where}）` };
  return { action: 'ok', message: `DB 接続先は開発用DB（${info.endpointId}）です（${where}）` };
}
