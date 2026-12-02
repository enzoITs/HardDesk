import type { Db } from '../lib/db';

export const inserirToken = (db: Db, t: { usuario_id: number; hash_token: string; expira_em: Date; criado_em: Date }) =>
  db('token_recuperacao').insert(t);

/** Consome o token de forma atômica: só um uso, só se não expirou. */
export const consumirToken = (db: Db, hash: string, agora: Date) =>
  db('token_recuperacao')
    .where({ hash_token: hash })
    .whereNull('usado_em')
    .andWhere('expira_em', '>', agora)
    .update({ usado_em: agora })
    .returning(['usuario_id'])
    .then((r) => (r[0] as { usuario_id: number } | undefined) ?? null);
