import mysql from 'mysql2/promise';

declare global {
  var __matchDbPool: mysql.Pool | undefined;
}

function createPool(): mysql.Pool {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not set in .env.local');
  }

  return mysql.createPool({
    uri: databaseUrl,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    decimalNumbers: true,
  });
}

export function getDbPool(): mysql.Pool {
  if (!globalThis.__matchDbPool) {
    globalThis.__matchDbPool = createPool();
  }
  return globalThis.__matchDbPool;
}

export const pool = new Proxy({} as mysql.Pool, {
  get(_target, prop, receiver) {
    const instance = getDbPool();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});
