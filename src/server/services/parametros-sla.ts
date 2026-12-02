import type { Ator, Contexto } from '../lib/contexto';
import { erroVersao } from '../lib/erros';
import { auditar } from './auditoria';
import * as repo from '../repositories/parametros-sla';
import type { ParametrosEntrada } from '../validators/parametros-sla';

export const listar = (ctx: Contexto) => repo.listarParametros(ctx.db);

export async function atualizar(ctx: Contexto, ator: Ator, d: ParametrosEntrada) {
  return ctx.db.transaction(async (trx) => {
    const antes = await repo.listarParametros(trx);
    for (const p of d.parametros) {
      const r = await repo.atualizarParametro(trx, p, p.versao);
      if (!r) throw erroVersao('Os parâmetros foram alterados por outra pessoa, atualize a tela');
    }
    await auditar(ctx, trx, {
      usuarioId: ator.id, acao: 'editar', tabela: 'parametro_sla', registroId: 'todos',
      detalhes: { antes: Object.fromEntries(antes.map((a) => [a.prioridade, [a.sla_resposta_horas, a.sla_solucao_horas]])),
                  depois: Object.fromEntries(d.parametros.map((a) => [a.prioridade, [a.sla_resposta_horas, a.sla_solucao_horas]])) },
    });
    return repo.listarParametros(trx);
  });
}
