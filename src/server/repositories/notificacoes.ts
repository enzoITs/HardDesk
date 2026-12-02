import type { Db } from '../lib/db';

export interface NovaNotificacao {
  usuario_id: number; chamado_id: number | null; tipo: string; mensagem: string; data_hora: Date;
}

export const inserirNotificacoes = (db: Db, itens: NovaNotificacao[]) =>
  itens.length ? db('notificacao').insert(itens) : Promise.resolve();
