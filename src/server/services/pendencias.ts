import type { Ator, Contexto } from '../lib/contexto';
import type { Paginacao } from '../lib/paginacao';
import { aplicarEscopo, type ChamadoLinha } from '../repositories/chamados';

/** L25: o que cada perfil precisa fazer agora. */
export async function minhasPendencias(ctx: Contexto, ator: Ator, p: Paginacao) {
  const q = aplicarEscopo(
    ctx.db('chamado as c').join('usuario as sol', 'sol.id_usuario', 'c.solicitante_id').select('c.*', 'sol.nome_usuario as solicitante_nome'),
    ator,
  );
  let tipo: string;
  switch (ator.perfil) {
    case 'N1':
    case 'N2':
      tipo = 'atribuidos';
      q.where('c.atendente_id', ator.id).whereNotIn('c.status_chamado', ['RESOLVIDO', 'FECHADO', 'CANCELADO', 'REPROVADO']);
      break;
    case 'GES':
    case 'COO':
      tipo = 'aprovacoes';
      q.where('c.status_chamado', 'AGUARDANDO_APROVACAO');
      break;
    default: // USU, ADM: aguardando resposta própria
      tipo = 'aguardando_usuario';
      q.where('c.status_chamado', 'AGUARDANDO_USUARIO');
  }
  const total = Number((await ctx.db.from(q.clone().clearSelect().select('c.id_chamado').as('x')).count({ n: '*' }).first())?.n ?? 0);
  const itens = (await q.orderBy('c.ultima_atualizacao_status', 'asc').limit(p.tamanho).offset((p.pagina - 1) * p.tamanho)) as ChamadoLinha[];
  return { tipo, itens, total, pagina: p.pagina, tamanho: p.tamanho };
}
