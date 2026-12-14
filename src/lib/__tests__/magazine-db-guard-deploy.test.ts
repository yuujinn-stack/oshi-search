import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  assertDeploymentDbAllowed,
  assertMagazineDbWritable,
  assertMagazineDevDb,
  checkDeploymentDbTarget,
  isMagazineGuardedBranch,
  MagazineDbGuardError,
} from '@/lib/magazine/db-guard';

const DEV = 'postgresql://u:p@ep-shy-boat-aoelwwe6-pooler.c-2.ap-southeast-1.aws.neon.tech/neondb';
const PROD = 'postgresql://u:p@ep-ancient-field-ao4wlt3e-pooler.c-2.ap-southeast-1.aws.neon.tech/neondb';
const OTHER = 'postgresql://u:p@ep-some-other-branch123-pooler.c-2.ap-southeast-1.aws.neon.tech/neondb';
const preview = (ref: string, url?: string, flag?: string) => ({ VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: ref, DATABASE_URL: url, MAGAZINE_PUBLIC_ENABLED: flag });

describe('対象ブランチ', () => {
  test('feat/magazine・release/magazine（と -xxx・/xxx）だけ', () => {
    for (const b of ['feat/magazine', 'release/magazine', 'release/magazine-2', 'feat/magazine/fix']) expect(isMagazineGuardedBranch(b)).toBe(true);
    for (const b of ['main', 'feat/magazines', 'release/other', 'magazine', '', undefined]) expect(isMagazineGuardedBranch(b)).toBe(false);
  });
});

describe('checkDeploymentDbTarget（ビルド時・実行時・管理APIで共通）', () => {
  test.each(['feat/magazine', 'release/magazine'])('%s：公開フラグが無効・未設定でも、本番DBなら中止', (ref) => {
    expect(checkDeploymentDbTarget(preview(ref, PROD)).action).toBe('abort');
    expect(checkDeploymentDbTarget(preview(ref, PROD, 'false')).action).toBe('abort');
  });
  test.each(['feat/magazine', 'release/magazine'])('%s：未設定・読めない・Neon 以外・登録外の開発用DBは中止', (ref) => {
    expect(checkDeploymentDbTarget(preview(ref, undefined)).action).toBe('abort');
    expect(checkDeploymentDbTarget(preview(ref, '')).action).toBe('abort');
    expect(checkDeploymentDbTarget(preview(ref, 'not a url')).action).toBe('abort');
    expect(checkDeploymentDbTarget(preview(ref, 'postgresql://u:p@localhost:5432/db')).action).toBe('abort');
    expect(checkDeploymentDbTarget(preview(ref, OTHER)).action).toBe('abort');
  });
  test.each(['feat/magazine', 'release/magazine'])('%s：登録済みの開発用DBなら ok（メッセージに接続文字列を含めない）', (ref) => {
    const r = checkDeploymentDbTarget(preview(ref, DEV));
    expect(r.action).toBe('ok');
    expect(r.endpointId).toBe('ep-shy-boat-aoelwwe6');
    expect(r.message).not.toMatch(/u:p|postgresql/);
  });
  test('本番デプロイ・ほかのブランチの Preview・ローカル（公開フラグなし）は対象外（既存の動作を変えない）', () => {
    expect(checkDeploymentDbTarget({ VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'main', DATABASE_URL: PROD }).action).toBe('skip');
    expect(checkDeploymentDbTarget({ VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'main', DATABASE_URL: PROD, MAGAZINE_PUBLIC_ENABLED: 'true' }).action).toBe('skip');
    expect(checkDeploymentDbTarget(preview('feat/work-image-d1', PROD)).action).toBe('skip');
    expect(checkDeploymentDbTarget({ DATABASE_URL: PROD }).action).toBe('skip');
  });
  test('ほかのブランチ・ローカルでも、公開フラグが有効なら開発用DBだけ', () => {
    expect(checkDeploymentDbTarget(preview('feat/other', PROD, 'true')).action).toBe('abort');
    expect(checkDeploymentDbTarget({ DATABASE_URL: PROD, MAGAZINE_PUBLIC_ENABLED: 'true' }).action).toBe('abort');
    expect(checkDeploymentDbTarget({ DATABASE_URL: DEV, MAGAZINE_PUBLIC_ENABLED: 'true' }).action).toBe('ok');
  });
});

describe('書き込み・スクリプト・実行時のガード', () => {
  test('管理API（書き込み）：対象ブランチでは登録外の DB に書かない', () => {
    expect(() => assertMagazineDbWritable(preview('release/magazine', OTHER))).toThrow(MagazineDbGuardError);
    expect(() => assertMagazineDbWritable(preview('release/magazine', PROD))).toThrow(MagazineDbGuardError);
    expect(assertMagazineDbWritable(preview('release/magazine', DEV)).endpointId).toBe('ep-shy-boat-aoelwwe6');
    // 本番デプロイからの本番DB（テーブル作成・記事の保存）は許可
    expect(assertMagazineDbWritable({ VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'main', DATABASE_URL: PROD }).isProductionEndpoint).toBe(true);
  });
  test('開発用スクリプト：登録済みの開発用DBだけ（本番デプロイの環境変数でも本番DBには実行しない）', () => {
    expect(() => assertMagazineDevDb(PROD)).toThrow(MagazineDbGuardError);
    expect(() => assertMagazineDevDb(OTHER)).toThrow(MagazineDbGuardError);
    expect(() => assertMagazineDevDb(undefined)).toThrow(MagazineDbGuardError);
    expect(assertMagazineDevDb(DEV).endpointId).toBe('ep-shy-boat-aoelwwe6');
  });
  test('実行時：許されない接続先なら例外', () => {
    expect(() => assertDeploymentDbAllowed(preview('release/magazine', PROD))).toThrow(/本番DB/);
    expect(() => assertDeploymentDbAllowed(preview('release/magazine', DEV))).not.toThrow();
  });
});

describe('DB クライアント（src/db/client.ts）は接続を作る前に止まる', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
    vi.doUnmock('@neondatabase/serverless');
  });
  const load = async (env: Record<string, string>) => {
    vi.resetModules();
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    const neon = vi.fn(() => vi.fn());
    vi.doMock('@neondatabase/serverless', () => ({ neon }));
    let error: unknown = null;
    try {
      await import('@/db/client');
    } catch (e) {
      error = e;
    }
    return { neon, error };
  };
  test('release/magazine の Preview で本番DB → 読み込み時に例外・neon() は呼ばれない', async () => {
    const { neon, error } = await load({ VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'release/magazine', DATABASE_URL: PROD, MAGAZINE_PUBLIC_ENABLED: '' });
    expect(String(error)).toContain('本番DB');
    expect(neon).not.toHaveBeenCalled();
  });
  test('feat/magazine の Preview で DATABASE_URL 未設定 → 例外・neon() は呼ばれない', async () => {
    const { neon, error } = await load({ VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'feat/magazine', DATABASE_URL: '' });
    expect(error).toBeTruthy();
    expect(neon).not.toHaveBeenCalled();
  });
  test('開発用DB・本番デプロイは通常どおり作成', async () => {
    expect((await load({ VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'release/magazine', DATABASE_URL: DEV })).neon).toHaveBeenCalledTimes(1);
    expect((await load({ VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'main', DATABASE_URL: PROD })).neon).toHaveBeenCalledTimes(1);
  });
});

describe('マガジン専用テーブルの作成 API', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
    vi.doUnmock('@/db/client');
  });
  const loadRoute = async (env: Record<string, string>) => {
    vi.resetModules();
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    const execute = vi.fn(async () => ({ rows: [] }));
    vi.doMock('@/db/client', () => ({ db: { execute }, neonSql: {} }));
    const mod = await import('@/app/api/admin/magazine/db-setup/route');
    return { mod, execute };
  };
  test('Preview から本番DBへは実行しない（503・SQL を1文も実行しない）', async () => {
    const { mod, execute } = await loadRoute({ VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'release/magazine', DATABASE_URL: PROD });
    const res = await mod.POST();
    expect(res.status).toBe(503);
    expect(execute).not.toHaveBeenCalled();
  });
  test('実行する SQL はマガジンの追加用の文だけ（DROP・DELETE・UPDATE・ALTER・TRUNCATE なし）', async () => {
    const { MAGAZINE_DDL } = await import('@/lib/magazine/ddl');
    for (const stmt of MAGAZINE_DDL) {
      expect(stmt).toMatch(/^(CREATE (UNIQUE )?(TABLE|INDEX) IF NOT EXISTS magazine_|CREATE (UNIQUE )?INDEX IF NOT EXISTS \w+ ON magazine_|INSERT INTO magazine_authors [\s\S]* ON CONFLICT \(slug\) DO NOTHING$)/);
      expect(stmt).not.toMatch(/\b(DROP|DELETE|UPDATE|ALTER|TRUNCATE)\b/i);
    }
  });
  test('開発用DBなら全文を実行', async () => {
    const { MAGAZINE_DDL } = await import('@/lib/magazine/ddl');
    const { mod, execute } = await loadRoute({ VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'release/magazine', DATABASE_URL: DEV });
    const res = await mod.POST();
    expect(res.status).toBe(200);
    expect(execute.mock.calls.length).toBeGreaterThanOrEqual(MAGAZINE_DDL.length);
  });
});
