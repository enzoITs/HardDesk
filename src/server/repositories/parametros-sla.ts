import type { Db } from '../lib/db';

export interface ParametroLinha { prioridade: 'CRITICA' | 'ALTA' | 'MEDIA' | 'BAIXA'; sla_resposta_horas: number; sla_solucao_horas: number; versao: number }

export const listarParametros = (db: Db) =>
  db<ParametroLinha>('parametro_sla').orderByRaw(`array_position(ARRAY['CRITICA','ALTA','MEDIA','BAIXA'], prioridade::text)`);

export async function atualizarParametro(db: Db, p: { prioridade: string; sla_resposta_horas: number; sla_solucao_horas: number }, versao?: number) {
  const q = db('parametro_sla').where({ prioridade: p.prioridade });
  if (versao !== undefined) q.andWhere({ versao });
  const r = await q.update({ sla_resposta_horas: p.sla_resposta_horas, sla_solucao_horas: p.sla_solucao_horas, versao: db.raw('versao + 1') }).returning('*');
  return (r[0] as ParametroLinha | undefined) ?? null;
}
