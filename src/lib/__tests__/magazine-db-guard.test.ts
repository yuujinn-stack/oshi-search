import { describe, expect, test } from 'vitest';
import { assertMagazineDbWritable, checkMagazineBuildTarget, checkMagazineDbTarget, MagazineDbGuardError, neonEndpointId } from '@/lib/magazine/db-guard';

const PROD = 'postgresql://u:p@ep-ancient-field-ao4wlt3e.c-2.ap-southeast-1.aws.neon.tech/neondb?sslmode=require';
const PROD_POOLER = 'postgresql://u:p@ep-ancient-field-ao4wlt3e-pooler.c-2.ap-southeast-1.aws.neon.tech/neondb';
const DEV = 'postgresql://u:p@ep-dev-branch-abc123.c-2.ap-southeast-1.aws.neon.tech/neondb?sslmode=require';

describe('magazine db guard', () => {
  test('エンドポイントIDを取り出す（-pooler は除く）', () => {
    expect(neonEndpointId('ep-ancient-field-ao4wlt3e-pooler.c-2.aws.neon.tech')).toBe('ep-ancient-field-ao4wlt3e');
    expect(neonEndpointId('localhost')).toBeNull();
  });

  test('ローカル・Preview から本番エンドポイントは拒否', () => {
    for (const env of [undefined, 'development', 'preview']) {
      expect(checkMagazineDbTarget(PROD, env).ok).toBe(false);
      expect(checkMagazineDbTarget(PROD_POOLER, env).ok).toBe(false);
    }
  });

  test('本番デプロイからの本番エンドポイントは許可', () => {
    expect(checkMagazineDbTarget(PROD, 'production').ok).toBe(true);
  });

  test('開発用ブランチは許可', () => {
    const r = checkMagazineDbTarget(DEV, undefined);
    expect(r.ok).toBe(true);
    expect(r.isProductionEndpoint).toBe(false);
  });

  test('未設定・不正な接続文字列は拒否', () => {
    expect(checkMagazineDbTarget(undefined, undefined).ok).toBe(false);
    expect(checkMagazineDbTarget('not a url', undefined).ok).toBe(false);
  });

  test('assert は拒否時に例外を投げ、パスワードをメッセージに含めない', () => {
    expect(() => assertMagazineDbWritable({ DATABASE_URL: PROD, VERCEL_ENV: 'preview' })).toThrow(MagazineDbGuardError);
    try {
      assertMagazineDbWritable({ DATABASE_URL: PROD });
    } catch (e) {
      expect(String(e)).not.toContain('u:p');
    }
  });
});

describe('checkMagazineBuildTarget（ビルド時の確認）', () => {
  const dev = 'postgresql://u:p@ep-shy-boat-aoelwwe6-pooler.c-2.ap-southeast-1.aws.neon.tech/neondb';
  const prod = 'postgresql://u:p@ep-ancient-field-ao4wlt3e-pooler.c-2.ap-southeast-1.aws.neon.tech/neondb';
  test('本番デプロイ・マガジンと関係ない Preview は対象外', () => {
    expect(checkMagazineBuildTarget({ VERCEL_ENV: 'production', DATABASE_URL: prod, MAGAZINE_PUBLIC_ENABLED: 'true' }).action).toBe('skip');
    expect(checkMagazineBuildTarget({ VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'feat/other', DATABASE_URL: prod }).action).toBe('skip');
  });
  test('feat/magazine の Preview が本番DBならビルドを止める', () => {
    const r = checkMagazineBuildTarget({ VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'feat/magazine', DATABASE_URL: prod });
    expect(r.action).toBe('abort');
    expect(r.message).not.toContain('u:p');
  });
  test('マガジン公開の設定で接続先が無い・読めないときも止める', () => {
    expect(checkMagazineBuildTarget({ VERCEL_ENV: 'preview', MAGAZINE_PUBLIC_ENABLED: 'true' }).action).toBe('abort');
    expect(checkMagazineBuildTarget({ VERCEL_ENV: 'preview', MAGAZINE_PUBLIC_ENABLED: 'true', DATABASE_URL: 'postgresql://u:p@localhost/db' }).action).toBe('abort');
  });
  test('開発用DBなら ok（エンドポイントIDだけを出す）', () => {
    const r = checkMagazineBuildTarget({ VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'feat/magazine', DATABASE_URL: dev, MAGAZINE_PUBLIC_ENABLED: 'true' });
    expect(r).toEqual({ action: 'ok', message: expect.stringContaining('ep-shy-boat-aoelwwe6') });
    expect(r.message).not.toContain('u:p');
  });
});
