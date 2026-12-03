import type { Db } from '../lib/db';

export interface NovaNotificacao {
  usuario_id: number; chamado_id: number | null; tipo: string; mensagem: string; data_hora: Date;
}

export const inserirNotificacoes = (db: Db, itens: NovaNotificacao[]) =>
  itens.length ? db('notificacao').insert(itens) : Promise.resolve();

export function listarNotificacoes(db: Db, usuarioId: number, f: { lida?: boolean }, pagina: number, tamanho: number) {
  const q = db('notificacao').where({ usuario_id: usuarioId });
  if (f.lida !== undefined) q.andWhere({ lida: f.lida });
  return q.orderBy([{ column: 'data_hora', order: 'desc' }, { column: 'id_notificacao', order: 'desc' }]).limit(tamanho).offset((pagina - 1) * tamanho);
}

export const contarNotificacoes = async (db: Db, usuarioId: number, f: { lida?: boolean }) => {
  const q = db('notificacao').where({ usuario_id: usuarioId });
  if (f.lida !== undefined) q.andWhere({ lida: f.lida });
  return Number((await q.count({ n: '*' }).first())?.n ?? 0);
};

/** Só o dono marca como lida; outro usuário recebe 0 linhas (404). */
export const marcarLida = (db: Db, usuarioId: number, id: number) =>
  db('notificacao').where({ id_notificacao: id, usuario_id: usuarioId }).update({ lida: true });
