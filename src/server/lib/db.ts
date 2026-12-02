import knex, { type Knex } from 'knex';
import pg from 'pg';

// NUMERIC -> number; BIGINT -> number; DATE -> 'YYYY-MM-DD' (sem deslocamento de fuso).
pg.types.setTypeParser(1700, (v) => parseFloat(v));
pg.types.setTypeParser(20, (v) => parseInt(v, 10));
pg.types.setTypeParser(1082, (v) => v);

export type Db = Knex | Knex.Transaction;

export function criarDb(url: string): Knex {
  return knex({ client: 'pg', connection: url, pool: { min: 0, max: 10 } });
}
