import pg from 'pg';
import { resetarBanco } from '../../scripts/db-reset';

export const URL_TESTE = process.env.DATABASE_URL_TEST ?? 'postgres://hdti@127.0.0.1:54329/hdti_test';

export async function prepararBanco(): Promise<pg.Pool> {
  await resetarBanco(URL_TESTE);
  return new pg.Pool({ connectionString: URL_TESTE, max: 10 });
}
