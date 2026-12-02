import type { Calendario } from '../lib/datas-uteis';
import { somarSegundosUteis } from '../lib/datas-uteis';
import type { Db } from '../lib/db';
import { horasParaSegundos } from '../lib/tempo';
import type { PrioridadeChamado } from './prioridade';

export interface ParametrosSla { [prioridade: string]: { sla_resposta_horas: number; sla_solucao_horas: number } }
export interface ServicoSla { sla_proprio: boolean; sla_resposta_horas: number | null; sla_solucao_horas: number | null }

export async function carregarParametros(db: Db): Promise<ParametrosSla> {
  const linhas = await db('parametro_sla').select('prioridade', 'sla_resposta_horas', 'sla_solucao_horas');
  return Object.fromEntries(linhas.map((l) => [l.prioridade, { sla_resposta_horas: l.sla_resposta_horas, sla_solucao_horas: l.sla_solucao_horas }]));
}

/** RN02: horas de SLA do serviço (próprio) ou do parâmetro da prioridade. */
export function horasDeSla(servico: ServicoSla, parametros: ParametrosSla, prioridade: PrioridadeChamado) {
  if (servico.sla_proprio && servico.sla_resposta_horas != null && servico.sla_solucao_horas != null)
    return { resposta: servico.sla_resposta_horas, solucao: servico.sla_solucao_horas };
  const p = parametros[prioridade];
  return { resposta: p.sla_resposta_horas, solucao: p.sla_solucao_horas };
}

/**
 * Prazos em horas úteis a partir de `inicioSla`. `segundosUteisPausados` é somado ao prazo de solução
 * (tempo em que o SLA esteve pausado não conta, RN03).
 */
export function calcularPrazos(
  inicioSla: Date, servico: ServicoSla, parametros: ParametrosSla, prioridade: PrioridadeChamado,
  cal: Calendario, segundosUteisPausados = 0,
) {
  const h = horasDeSla(servico, parametros, prioridade);
  return {
    prazo_resposta: somarSegundosUteis(inicioSla, horasParaSegundos(h.resposta), cal),
    prazo_solucao: somarSegundosUteis(inicioSla, horasParaSegundos(h.solucao) + segundosUteisPausados, cal),
  };
}
