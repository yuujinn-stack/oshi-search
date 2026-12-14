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

/** マガジンの開発・確認に使ってよい Neon のエンドポイントID（開発用ブランチ dev-magazine）。これ以外の DB には接続させない */
export const MAGAZINE_DEV_NEON_ENDPOINT_IDS: readonly string[] = ['ep-shy-boat-aoelwwe6'];

/**
 * 開発用DBだけに接続させるブランチ（Vercel の Preview）。公開フラグの有無に関係なく、ビルド時・実行時に接続先を確認する。
 * 完全一致のほか「名前-xxx」「名前/xxx」も対象（例: release/magazine-2）
 */
export const MAGAZINE_GUARDED_BRANCHES: readonly string[] = ['feat/magazine', 'release/magazine'];

export function isMagazineGuardedBranch(ref: string | undefined | null): boolean {
  if (!ref) return false;
  return MAGAZINE_GUARDED_BRANCHES.some((b) => ref === b || ref.startsWith(`${b}-`) || ref.startsWith(`${b}/`));
}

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

export interface DeploymentDbEnv {
  VERCEL_ENV?: string;
  VERCEL_GIT_COMMIT_REF?: string;
  MAGAZINE_PUBLIC_ENABLED?: string;
  DATABASE_URL?: string;
}

/** process.env から必要な値だけを取り出す（接続文字列は外に出さない） */
export function deploymentDbEnv(): DeploymentDbEnv {
  return {
    VERCEL_ENV: process.env.VERCEL_ENV,
    VERCEL_GIT_COMMIT_REF: process.env.VERCEL_GIT_COMMIT_REF,
    MAGAZINE_PUBLIC_ENABLED: process.env.MAGAZINE_PUBLIC_ENABLED,
    DATABASE_URL: process.env.DATABASE_URL,
  };
}

/**
 * この実行環境（ビルド・サーバー）の DB 接続先が許されるかを、DB に接続する前に判定する。
 * - skip … 対象外（本番デプロイ・マガジンと関係ないブランチやローカル）
 * - ok … 対象で、接続先が登録済みの開発用DB
 * - abort … 対象なのに、DATABASE_URL が未設定・読めない・本番DB・開発用DB以外 → 止める
 * 対象：本番デプロイ以外で、①マガジンの開発・統合ブランチ（MAGAZINE_GUARDED_BRANCHES。公開フラグの有無は問わない）
 *       ②マガジンの公開フラグ（MAGAZINE_PUBLIC_ENABLED='true'）が有効
 * ログに出すのはエンドポイントIDだけ（接続文字列・パスワードは出さない）。
 */
export function checkDeploymentDbTarget(env: DeploymentDbEnv): { action: 'skip' | 'ok' | 'abort'; message: string; endpointId: string | null } {
  if (env.VERCEL_ENV === 'production') return { action: 'skip', message: '本番デプロイ', endpointId: null };
  const guardedBranch = isMagazineGuardedBranch(env.VERCEL_GIT_COMMIT_REF);
  const flagOn = env.MAGAZINE_PUBLIC_ENABLED === 'true';
  if (!guardedBranch && !flagOn) return { action: 'skip', message: 'マガジンの確認対象外', endpointId: null };
  const where = `VERCEL_ENV=${env.VERCEL_ENV ?? '未設定'}・ブランチ=${env.VERCEL_GIT_COMMIT_REF ?? '不明'}・公開フラグ=${flagOn ? '有効' : '無効'}`;
  const info = checkMagazineDbTarget(env.DATABASE_URL, env.VERCEL_ENV);
  if (!info.endpointId) {
    return { action: 'abort', message: `DB の接続先を確認できないため中止します（${info.reason === '開発用DB' ? 'Neon のエンドポイントではありません' : info.reason}・${where}）`, endpointId: null };
  }
  if (info.isProductionEndpoint) {
    return { action: 'abort', message: `本番DB（${info.endpointId}）に接続する設定のため中止します（${where}）`, endpointId: info.endpointId };
  }
  if (!MAGAZINE_DEV_NEON_ENDPOINT_IDS.includes(info.endpointId)) {
    return { action: 'abort', message: `登録済みの開発用DB以外（${info.endpointId}）に接続する設定のため中止します（${where}）`, endpointId: info.endpointId };
  }
  return { action: 'ok', message: `DB 接続先は開発用DB（${info.endpointId}）です（${where}）`, endpointId: info.endpointId };
}

/** ビルド時の確認（next.config.ts から呼ぶ）。中身は checkDeploymentDbTarget と同じ */
export function checkMagazineBuildTarget(env: DeploymentDbEnv): { action: 'skip' | 'ok' | 'abort'; message: string } {
  const r = checkDeploymentDbTarget(env);
  return { action: r.action, message: r.message };
}

/**
 * マガジンの書き込み API の先頭で呼ぶ。許可されない接続先なら例外を投げる。
 * - 本番エンドポイントへは本番デプロイからだけ（checkMagazineDbTarget）
 * - マガジンの開発・統合ブランチの Preview と公開フラグ有効の環境では、登録済みの開発用DBだけ（checkDeploymentDbTarget）
 */
export function assertMagazineDbWritable(env: DeploymentDbEnv = deploymentDbEnv()): DbTargetInfo {
  const info = checkMagazineDbTarget(env.DATABASE_URL, env.VERCEL_ENV);
  if (!info.ok) throw new MagazineDbGuardError(info.reason);
  const deployment = checkDeploymentDbTarget(env);
  if (deployment.action === 'abort') throw new MagazineDbGuardError(deployment.message);
  return info;
}

/** 開発用のスクリプト（db-setup・cleanup-dev）の先頭で呼ぶ。登録済みの開発用DB以外なら例外を投げる（本番デプロイの環境でも同じ） */
export function assertMagazineDevDb(databaseUrl: string | undefined = process.env.DATABASE_URL): DbTargetInfo {
  const info = checkMagazineDbTarget(databaseUrl, undefined);
  if (!info.endpointId || !MAGAZINE_DEV_NEON_ENDPOINT_IDS.includes(info.endpointId)) {
    throw new MagazineDbGuardError(
      info.endpointId ? `登録済みの開発用DB以外（${info.endpointId}）には実行できません` : `DB の接続先を確認できません（${info.reason}）`,
    );
  }
  return info;
}

/** DB クライアントの作成時に呼ぶ（src/db/client.ts）。対象の環境で接続先が許されなければ、接続する前に例外を投げる */
export function assertDeploymentDbAllowed(env: DeploymentDbEnv = deploymentDbEnv()): void {
  const r = checkDeploymentDbTarget(env);
  if (r.action === 'abort') throw new MagazineDbGuardError(r.message);
}

