import type { Db } from '../lib/db';

export interface NovoHistorico {
  chamado_id: number; data_hora: Date; usuario_id: number | null; acao: string;
  status_anterior: string | null; status_novo: string; comentario?: string | null;
}

export const inserirHistorico = (db: Db, h: NovoHistorico) => db('chamado_historico').insert({ comentario: null, ...h });

export const listarHistorico = (db: Db, chamadoId: number) =>
  db('chamado_historico as h')
    .leftJoin('usuario as u', 'u.id_usuario', 'h.usuario_id')
    .where('h.chamado_id', chamadoId)
    .orderBy(['h.data_hora', 'h.id_historico'])
    .select('h.id_historico', 'h.data_hora', 'h.acao', 'h.status_anterior', 'h.status_novo', 'h.comentario', 'h.usuario_id', 'u.nome_usuario as usuario_nome');
