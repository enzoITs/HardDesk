import type { Ator, Contexto } from '../lib/contexto';
import type { Paginacao } from '../lib/paginacao';
import { aplicarEscopo, type ChamadoLinha } from '../repositories/chamados';

const base = (ctx: Contexto, ator: Ator) =>
  aplicarEscopo(
    ctx.db('chamado as c')
      .join('usuario as sol', 'sol.id_usuario', 'c.solicitante_id')
      .join('servico_catalogo as s', 's.id_servico', 'c.servico_id')
      .select('c.*', 'sol.nome_usuario as solicitante_nome', 's.categoria', 's.subcategoria'),
    ator,
  );

// Ordem da fila: prazo mais próximo primeiro (resposta enquanto não houve 1ª resposta, depois solução).
const PRAZO_DA_FILA = 'CASE WHEN c.data_primeira_resposta IS NULL THEN c.prazo_resposta ELSE c.prazo_solucao END ASC NULLS LAST, c.id_chamado';

/** Fila N1: chamados prontos para atendimento no nível 1 (Novo/Reaberto, sem atendente). */
export async function filaN1(ctx: Contexto, ator: Ator, p: Paginacao) {
  const q = base(ctx, ator).whereIn('c.status_chamado', ['NOVO', 'REABERTO']).where('c.nivel_atual', 'N1').whereNull('c.atendente_id');
  return paginar(ctx, q, p);
}

/** Fila N2: escalados e Novo/Reaberto de nível 2, sem atendente. */
export async function filaN2(ctx: Contexto, ator: Ator, p: Paginacao) {
  const q = base(ctx, ator).where((w) =>
    w.where('c.status_chamado', 'ESCALADO_N2').orWhere((x) => x.whereIn('c.status_chamado', ['NOVO', 'REABERTO']).where('c.nivel_atual', 'N2')),
  ).whereNull('c.atendente_id');
  return paginar(ctx, q, p);
}

async function paginar(ctx: Contexto, q: ReturnType<typeof base>, p: Paginacao) {
  const total = Number((await ctx.db.from(q.clone().clearSelect().select('c.id_chamado').as('x')).count({ n: '*' }).first())?.n ?? 0);
  const itens = (await q.orderByRaw(PRAZO_DA_FILA).limit(p.tamanho).offset((p.pagina - 1) * p.tamanho)) as ChamadoLinha[];
  return { itens, total, pagina: p.pagina, tamanho: p.tamanho };
}
