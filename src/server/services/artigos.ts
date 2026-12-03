import type { Ator, Contexto } from '../lib/contexto';
import { erroNaoEncontrado, erroRegra, erroSemPermissao, erroVersao } from '../lib/erros';
import type { Paginacao } from '../lib/paginacao';
import * as repo from '../repositories/artigos';
import type { ArtigoEntrada } from '../validators/artigo';
import { auditar } from './auditoria';
import { destinatariosPorPerfil, notificar } from './notificacoes';

/** Artigo visível ao ator, ou 404 (nunca revela a existência de um artigo interno). */
export async function obter(ctx: Contexto, ator: Ator, id: number) {
  const a = await repo.buscarArtigoVisivel(ctx.db, ator, id);
  if (!a) throw erroNaoEncontrado('Artigo não encontrado');
  return a;
}

export const listar = (ctx: Contexto, ator: Ator, p: Paginacao, f: { status?: string; visibilidade?: string }) => repo.listarArtigos(ctx.db, ator, p, f);
export const sugerir = (ctx: Contexto, ator: Ator, titulo: string) => repo.sugerirArtigos(ctx.db, ator, titulo);

/** N1/N2 criam; o artigo nasce PENDENTE e o COO precisa aprovar (RN07/RN11). */
export async function criar(ctx: Contexto, ator: Ator, d: ArtigoEntrada) {
  return ctx.db.transaction(async (trx) => {
    const a = await repo.inserirArtigo(trx, { titulo: d.titulo, conteudo: d.conteudo, visibilidade: d.visibilidade, autor_id: ator.id, status_artigo: 'PENDENTE', criado_em: ctx.relogio.agora() });
    await auditar(ctx, trx, { usuarioId: ator.id, acao: 'criar', tabela: 'artigo_conhecimento', registroId: a.id_artigo, detalhes: { visibilidade: a.visibilidade } });
    await notificar(ctx, trx, await destinatariosPorPerfil(trx, ['COO']), null, 'artigo_pendente', `Artigo "${a.titulo.slice(0, 60)}" aguarda aprovação`, ator.id);
    return a;
  });
}

/** Editar devolve o artigo a PENDENTE: nova aprovação do COO. Só o autor ou o COO editam. */
export async function atualizar(ctx: Contexto, ator: Ator, id: number, d: ArtigoEntrada) {
  const atual = await obter(ctx, ator, id);
  if (ator.perfil !== 'COO' && atual.autor_id !== ator.id) throw erroSemPermissao('Só o autor ou o coordenador editam o artigo');
  return ctx.db.transaction(async (trx) => {
    const a = await repo.atualizarArtigo(trx, id, { titulo: d.titulo, conteudo: d.conteudo, visibilidade: d.visibilidade, status_artigo: 'PENDENTE', aprovador_id: null }, d.versao);
    if (!a) throw erroVersao('O artigo foi alterado por outra pessoa, atualize a tela');
    await auditar(ctx, trx, { usuarioId: ator.id, acao: 'editar', tabela: 'artigo_conhecimento', registroId: id });
    return a;
  });
}

export async function aprovar(ctx: Contexto, ator: Ator, id: number, versao?: number) {
  const atual = await obter(ctx, ator, id);
  if (atual.status_artigo !== 'PENDENTE') throw erroRegra('Só artigos pendentes podem ser aprovados');
  return ctx.db.transaction(async (trx) => {
    const a = await repo.atualizarArtigo(trx, id, { status_artigo: 'APROVADO', aprovador_id: ator.id }, versao ?? atual.versao);
    if (!a) throw erroVersao('O artigo foi alterado por outra pessoa, atualize a tela');
    await auditar(ctx, trx, { usuarioId: ator.id, acao: 'aprovar', tabela: 'artigo_conhecimento', registroId: id });
    await notificar(ctx, trx, [a.autor_id], null, 'artigo_aprovado', `Seu artigo "${a.titulo.slice(0, 60)}" foi aprovado`, ator.id);
    return a;
  });
}

/**
 * Voto útil/não útil: um por usuário (pode mudar). Contadores atualizados por UPDATE atômico na mesma
 * transação, então votos concorrentes somam certo (§4).
 */
export async function votar(ctx: Contexto, ator: Ator, id: number, util: boolean) {
  const a = await obter(ctx, ator, id);
  if (a.status_artigo !== 'APROVADO') throw erroRegra('Só artigos aprovados recebem votos');
  return ctx.db.transaction(async (trx) => {
    const anterior = await trx('voto_artigo').where({ artigo_id: id, usuario_id: ator.id }).forUpdate().first();
    if (anterior && anterior.util === util) return trx('artigo_conhecimento').where({ id_artigo: id }).first();
    if (anterior) await trx('voto_artigo').where({ artigo_id: id, usuario_id: ator.id }).update({ util });
    else await trx('voto_artigo').insert({ artigo_id: id, usuario_id: ator.id, util });
    const mais = util ? 'votos_util_sim' : 'votos_util_nao';
    const menos = util ? 'votos_util_nao' : 'votos_util_sim';
    const upd: Record<string, unknown> = { [mais]: trx.raw('?? + 1', [mais]) };
    if (anterior) upd[menos] = trx.raw('GREATEST(?? - 1, 0)', [menos]);
    const r = await trx('artigo_conhecimento').where({ id_artigo: id }).update(upd).returning('*');
    return r[0];
  });
}
