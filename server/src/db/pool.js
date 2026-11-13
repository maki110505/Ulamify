import mysql from 'mysql2/promise';

export function createPool(env = process.env) {
  const port = Number(env.DB_PORT || 3306);
  const limit = Number(env.DB_CONNECTION_LIMIT || 10);
  if (!env.DB_HOST || !env.DB_NAME || !env.DB_USER || !env.DB_PASSWORD ||
      !Number.isInteger(port) || port < 1 || port > 65535 ||
      !Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new Error('Check the DB settings in server/.env against server/.env.example.');
  }
  return mysql.createPool({
    host: env.DB_HOST, port, database: env.DB_NAME, user: env.DB_USER,
    password: env.DB_PASSWORD, connectionLimit: limit, waitForConnections: true,
    queueLimit: 100, connectTimeout: 5000, charset: 'utf8mb4_unicode_ci',
    timezone: 'Z', decimalNumbers: true, multipleStatements: false,
  });
}
