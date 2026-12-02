import type { Db } from '../lib/db';
import { erroRegra } from '../lib/erros';

export type Impacto = 'SO_EU' | 'MEU_SETOR' | 'TODA_FILIAL' | 'TODA_EMPRESA';
export type Urgencia = 'BAIXA' | 'MEDIA' | 'ALTA';
export type PrioridadeChamado = 'CRITICA' | 'ALTA' | 'MEDIA' | 'BAIXA';
export type MatrizPrioridade = Record<string, PrioridadeChamado>; // chave `${impacto}|${urgencia}`

export async function carregarMatriz(db: Db): Promise<MatrizPrioridade> {
  const linhas = await db('matriz_prioridade').select('impacto', 'urgencia', 'prioridade');
  return Object.fromEntries(linhas.map((l) => [`${l.impacto}|${l.urgencia}`, l.prioridade as PrioridadeChamado]));
}

/** RN01: função pura; recebe a matriz (tabela editável) em vez de consultar o banco. */
export function calcularPrioridade(matriz: MatrizPrioridade, impacto: Impacto, urgencia: Urgencia): PrioridadeChamado {
  const p = matriz[`${impacto}|${urgencia}`];
  if (!p) throw erroRegra(`Matriz de prioridade sem valor para ${impacto} x ${urgencia}`);
  return p;
}
