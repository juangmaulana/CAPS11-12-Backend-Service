import dotenv from 'dotenv';
import { Kysely, PostgresDialect } from 'kysely';
import type { DB } from './types.js';
import { Pool } from 'pg';

dotenv.config();

export const db = new Kysely<DB>({
  dialect: new PostgresDialect({
    pool: new Pool({
      connectionString: process.env.DATABASE_URL,
    }),
  }),
});