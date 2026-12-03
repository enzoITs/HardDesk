import type { Contexto } from '../lib/contexto';
import { percentualConsumido, segundosUteisEntre } from '../lib/datas-uteis';
import { calendarioDe } from '../lib/tempo';
import type { ChamadoLinha } from '../repositories/chamados';
import { somaSegundosPausados } from '../repositories/chamados';
import { destinatariosPorPerfil, notificar } from './notificacoes';

const STATUS_COM_RELOGIO = ['NOVO', 'EM_ATENDIMENTO', 'ESCALADO_N2', 'REABERTO'];

/**
 * RN04 (L22): alertas de SLA. Idempotente: as flags `alerta_*_enviado` são marcadas por UPDATE condicional,
 * então rodar duas vezes não duplica. Chamado direto em teste; em produção, a cada 5 minutos (index.ts).
 * - 80% do prazo vigente em horas úteis -> atendente responsável (ou fila do nível, se ninguém assumiu);
 * - prazo vencido -> todos os coordenadores ativos.
 * O prazo vigente é o de resposta enquanto não houve 1ª resposta; depois, o de solução.
 */
export async function executarJobAlertas(ctx: Contexto): Promise<{ alerta80: number; vencidos: number }> {
  const { db, relogio } = ctx;
  const agora = relogio.agora();
  const cal = calendarioDe(ctx);
  const candidatos = (await db('chamado').whereIn('status_chamado', STATUS_COM_RELOGIO).whereNotNull('inicio_sla')) as ChamadoLinha[];
  let alerta80 = 0, vencidos = 0;

  for (const c of candidatos) {
    const faseResposta = !c.data_primeira_resposta;
    const prazo = faseResposta ? c.prazo_resposta : c.prazo_solucao;
    if (!prazo || !c.inicio_sla) continue;
    const pausado = faseResposta ? 0 : await somaSegundosPausados(db, c.id_chamado);
    const total = segundosUteisEntre(c.inicio_sla, prazo, cal) - pausado;
    const consumido = segundosUteisEntre(c.inicio_sla, agora < prazo ? agora : prazo, cal) - pausado;
    const pct = faseResposta ? percentualConsumido(c.inicio_sla, prazo, agora, cal) : total > 0 ? (consumido / total) * 100 : 100;
    const vencido = agora >= prazo;
    const oQue = faseResposta ? 'resposta' : 'solução';

    if (vencido && !c.alerta_vencido_enviado) {
      const ganhou = await db.transaction(async (trx) => {
        const n = await trx('chamado').where({ id_chamado: c.id_chamado, alerta_vencido_enviado: false }).update({ alerta_vencido_enviado: true, alerta_80_enviado: true });
        if (!n) return false;
        await notificar(ctx, trx, await destinatariosPorPerfil(trx, ['COO']), c.id_chamado, 'sla_vencido', `SLA de ${oQue} vencido no chamado ${c.numero_chamado}`);
        return true;
      });
      if (ganhou) vencidos++;
    } else if (!vencido && pct >= 80 && !c.alerta_80_enviado) {
      const ganhou = await db.transaction(async (trx) => {
        const n = await trx('chamado').where({ id_chamado: c.id_chamado, alerta_80_enviado: false }).update({ alerta_80_enviado: true });
        if (!n) return false;
        const dest = c.atendente_id ? [c.atendente_id] : await destinatariosPorPerfil(trx, [c.nivel_atual]);
        await notificar(ctx, trx, dest, c.id_chamado, 'sla_80', `80% do prazo de ${oQue} consumido no chamado ${c.numero_chamado}`);
        return true;
      });
      if (ganhou) alerta80++;
    }
  }
  return { alerta80, vencidos };
}
