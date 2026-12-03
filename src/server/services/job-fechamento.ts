import type { Contexto } from '../lib/contexto';
import { segundosUteisEntre } from '../lib/datas-uteis';
import { calendarioDe } from '../lib/tempo';
import { atualizarChamado, type ChamadoLinha } from '../repositories/chamados';
import { inserirHistorico } from '../repositories/historico';
import { encerrarPausa } from './chamados';
import { notificar } from './notificacoes';

/** L26: "72 h" são horas corridas; "3 dias úteis" são 3 x 11 h úteis (33 h). Os dois prazos são independentes (§5.9). */
export const HORAS_FECHAMENTO_AUTOMATICO = 72;
export const SEGUNDOS_UTEIS_SEM_RESPOSTA = 3 * 11 * 3600;

/**
 * RN08/RF16. Idempotente: cada mudança usa UPDATE com versão; chamados já alterados são ignorados.
 *  - Resolvido sem avaliação há 72 h -> Fechado (fechado_automaticamente = true);
 *  - Aguardando usuário sem resposta há 3 dias úteis -> Resolvido.
 * O segundo passo roda antes só para NÃO fechar no mesmo ciclo: o 72 h começa a contar da resolução automática.
 */
export async function executarJobFechamento(ctx: Contexto): Promise<{ fechados: number; resolvidos: number }> {
  const { db, relogio } = ctx;
  const agora = relogio.agora();
  const cal = calendarioDe(ctx);
  let fechados = 0, resolvidos = 0;

  // 1) fechamento automático: pega os já resolvidos ANTES desta execução
  const aFechar = (await db('chamado').where({ status_chamado: 'RESOLVIDO' }).whereNotNull('data_resolucao')
    .whereRaw(`data_resolucao + interval '${HORAS_FECHAMENTO_AUTOMATICO} hours' <= ?`, [agora])) as ChamadoLinha[];
  for (const c of aFechar) {
    const ok = await db.transaction(async (trx) => {
      const n = await atualizarChamado(trx, c.id_chamado, c.versao, { status_chamado: 'FECHADO', fechado_automaticamente: true, data_fechamento: agora, ultima_atualizacao_status: agora });
      if (!n) return false;
      await inserirHistorico(trx, { chamado_id: c.id_chamado, data_hora: agora, usuario_id: null, acao: 'fechar_automatico', status_anterior: 'RESOLVIDO', status_novo: 'FECHADO', comentario: `Fechado automaticamente: ${HORAS_FECHAMENTO_AUTOMATICO} h sem avaliação` });
      await notificar(ctx, trx, [c.solicitante_id], c.id_chamado, 'fechado_automatico', `Chamado ${c.numero_chamado} fechado automaticamente`);
      return true;
    });
    if (ok) fechados++;
  }

  // 2) aguardando usuário há 3 dias úteis sem resposta -> Resolvido
  const aguardando = (await db('chamado').where({ status_chamado: 'AGUARDANDO_USUARIO' })) as ChamadoLinha[];
  for (const c of aguardando) {
    const pausa = await db('chamado_pausa').where({ chamado_id: c.id_chamado }).whereNull('fim_pausa').first();
    if (!pausa || segundosUteisEntre(pausa.inicio_pausa, agora, cal) < SEGUNDOS_UTEIS_SEM_RESPOSTA) continue;
    const ok = await db.transaction(async (trx) => {
      const extra = await encerrarPausa(ctx, trx, c, agora);
      const n = await atualizarChamado(trx, c.id_chamado, c.versao, {
        ...extra, status_chamado: 'RESOLVIDO', data_resolucao: agora, ultima_atualizacao_status: agora,
        solucao: 'Resolvido automaticamente: sem resposta do usuário em 3 dias úteis.', causa: 'Sem resposta do usuário',
      });
      if (!n) return false;
      await inserirHistorico(trx, { chamado_id: c.id_chamado, data_hora: agora, usuario_id: null, acao: 'resolver_automatico', status_anterior: 'AGUARDANDO_USUARIO', status_novo: 'RESOLVIDO', comentario: 'Sem resposta do usuário em 3 dias úteis' });
      await notificar(ctx, trx, [c.solicitante_id, ...(c.atendente_id ? [c.atendente_id] : [])], c.id_chamado, 'resolvido_automatico', `Chamado ${c.numero_chamado} resolvido: sem resposta em 3 dias úteis`);
      return true;
    });
    if (ok) resolvidos++;
  }
  return { fechados, resolvidos };
}
