import mysql from 'mysql2/promise';
import {readFileSync} from 'node:fs';

export function databaseOptions(env = process.env) {
  const port = Number(env.DB_PORT || 3306);
  const limit = Number(env.DB_CONNECTION_LIMIT || 10);
  const driver = env.DB_DRIVER || 'mysql';
  const tls = env.DB_TLS === 'true';
  if (!env.DB_HOST || !env.DB_NAME || !env.DB_USER || !env.DB_PASSWORD ||
      !['mysql', 'tidb'].includes(driver) || (env.DB_TLS !== undefined && !['true','false'].includes(env.DB_TLS)) ||
      !Number.isInteger(port) || port < 1 || port > 65535 ||
      !Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new Error('Check the DB settings in server/.env against server/.env.example.');
  }
  const local = ['127.0.0.1', 'localhost', '::1'].includes(env.DB_HOST);
  if ((driver === 'tidb' || !local || env.NODE_ENV === 'production') && !tls) throw new Error('Enable DB_TLS=true for TiDB and remote database connections.');
  const ssl = tls ? {minVersion: 'TLSv1.2', rejectUnauthorized: true, verifyIdentity: true,
    ...(env.DB_TLS_CA_FILE ? {ca: readFileSync(env.DB_TLS_CA_FILE, 'utf8')} : {})} : undefined;
  return {
    host: env.DB_HOST, port, database: env.DB_NAME, user: env.DB_USER,
    password: env.DB_PASSWORD, connectionLimit: limit, waitForConnections: true,
    queueLimit: 100, connectTimeout: 5000, charset: 'utf8mb4_unicode_ci',
    timezone: 'Z', decimalNumbers: true, multipleStatements: false,
    ...(ssl ? {ssl} : {}),
  };
}
export const createPool = (env = process.env) => {
  const pool = mysql.createPool(databaseOptions(env));
  Object.defineProperty(pool, 'databaseProvider', {value: env.DB_DRIVER || 'mysql'});
  return pool;
};
