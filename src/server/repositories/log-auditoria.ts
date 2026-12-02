import type { Db } from '../lib/db';

export interface NovoLog {
  usuario_id: number | null;
  acao: string;
  tabela_afetada: string;
  registro_id: string;
  detalhes?: Record<string, unknown> | null;
  data_hora: Date;
}

export const inserirLog = (db: Db, l: NovoLog) =>
  db('log_auditoria').insert({ ...l, detalhes: l.detalhes ? JSON.stringify(l.detalhes) : null });
