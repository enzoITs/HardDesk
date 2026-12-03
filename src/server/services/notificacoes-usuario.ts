import type { Ator, Contexto } from '../lib/contexto';
import { erroNaoEncontrado } from '../lib/erros';
import type { Paginacao } from '../lib/paginacao';
import { contarNotificacoes, listarNotificacoes, marcarLida } from '../repositories/notificacoes';

/** RF07: leitura das notificações do próprio usuário (nunca de outro). */
export async function listar(ctx: Contexto, ator: Ator, p: Paginacao, lida?: boolean) {
  const [itens, total, naoLidas] = await Promise.all([
    listarNotificacoes(ctx.db, ator.id, { lida }, p.pagina, p.tamanho),
    contarNotificacoes(ctx.db, ator.id, { lida }),
    contarNotificacoes(ctx.db, ator.id, { lida: false }),
  ]);
  return { itens, total, pagina: p.pagina, tamanho: p.tamanho, nao_lidas: naoLidas };
}

export async function marcar(ctx: Contexto, ator: Ator, id: number) {
  const n = await marcarLida(ctx.db, ator.id, id);
  if (!n) throw erroNaoEncontrado('Notificação não encontrada');
}
