import type { Db } from '../lib/db';

export interface PausaLinha {
  id_pausa: number; chamado_id: number; tipo_pausa: 'USUARIO' | 'TERCEIRO';
  inicio_pausa: Date; fim_pausa: Date | null; segundos_pausados: number | null; prazo_solucao_antes: Date | null;
}

export const abrirPausa = (db: Db, p: { chamado_id: number; tipo_pausa: string; inicio_pausa: Date; prazo_solucao_antes: Date | null }) =>
  db('chamado_pausa').insert(p);

export const pausaAberta = (db: Db, chamadoId: number) =>
  db<PausaLinha>('chamado_pausa').where({ chamado_id: chamadoId }).whereNull('fim_pausa').first();

export const fecharPausa = (db: Db, id: number, fim: Date, segundos: number) =>
  db('chamado_pausa').where({ id_pausa: id }).update({ fim_pausa: fim, segundos_pausados: segundos });
