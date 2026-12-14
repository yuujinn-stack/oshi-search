import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from './schema';
import { assertDeploymentDbAllowed } from '../lib/magazine/db-guard';

// 推しサーチ MAGAZINE の開発・統合ブランチの Preview（と公開フラグ有効の本番以外の環境）では、
// 接続先が登録済みの開発用DBでなければ、DB に接続する前にここで止める（本番デプロイ・ほかのブランチでは何もしない）。
assertDeploymentDbAllowed();

// drizzle-orm/neon-http は db.transaction() を非対応。
// トランザクションが必要な場合は neonSql.transaction() を使う（HTTP バッチ API）。
export const neonSql = neon(process.env.DATABASE_URL!);
export const db = drizzle(neonSql, { schema });
export type DB = typeof db;
