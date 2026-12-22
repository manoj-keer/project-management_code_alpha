import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _taskoraPostgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._taskoraPostgresPool) {
    const connectionString = process.env['DATABASE_URL'];
    global._taskoraPostgresPool = new Pool(
      connectionString
        ? {
            connectionString,
            max: 10,
            connectionTimeoutMillis: 15000,
            ssl: connectionString.includes('localhost') ? false : { rejectUnauthorized: false },
          }
        : {
            host: process.env['SQL_HOST'],
            user: process.env['SQL_USER'],
            password: process.env['SQL_PASSWORD'],
            database: process.env['SQL_DB_NAME'],
            max: 10,
            connectionTimeoutMillis: 15000,
          },
    );

    global._taskoraPostgresPool.on('error', (err) => {
      console.error('Unexpected error on idle PostgreSQL pool client:', err);
    });
  }
  return global._taskoraPostgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, { schema });
