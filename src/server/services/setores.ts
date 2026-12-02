import type { Ator, Contexto } from '../lib/contexto';
import { erroDuplicidade, erroNaoEncontrado, erroVersao, violacaoUnica } from '../lib/erros';
import type { Paginacao } from '../lib/paginacao';
import { auditar } from './auditoria';
import * as repo from '../repositories/setores';
import type { SetorEntrada } from '../validators/setor';

const dup = () => erroDuplicidade({ sigla_setor: 'Sigla já cadastrada' }, 'Sigla já cadastrada');

export const listar = (ctx: Contexto, p: Paginacao, status?: string) => repo.listarSetores(ctx.db, p, status);

export async function obter(ctx: Contexto, id: number) {
  const s = await repo.buscarSetor(ctx.db, id);
  if (!s) throw erroNaoEncontrado('Setor não encontrado');
  return s;
}

export async function criar(ctx: Contexto, ator: Ator, d: SetorEntrada) {
  try {
    return await ctx.db.transaction(async (trx) => {
      const s = await repo.inserirSetor(trx, { nome_setor: d.nome_setor, sigla_setor: d.sigla_setor, filial: d.filial });
      await auditar(ctx, trx, { usuarioId: ator.id, acao: 'criar', tabela: 'setor', registroId: s.id_setor, detalhes: { sigla: s.sigla_setor } });
      return s;
    });
  } catch (e) {
    if (violacaoUnica(e)) throw dup();
    throw e;
  }
}

export async function atualizar(ctx: Contexto, ator: Ator, id: number, d: SetorEntrada) {
  await obter(ctx, id);
  try {
    return await ctx.db.transaction(async (trx) => {
      const s = await repo.atualizarSetor(trx, id, { nome_setor: d.nome_setor, sigla_setor: d.sigla_setor, filial: d.filial }, d.versao);
      if (!s) throw erroVersao('O setor foi alterado por outra pessoa, atualize a tela');
      await auditar(ctx, trx, { usuarioId: ator.id, acao: 'editar', tabela: 'setor', registroId: id, detalhes: { campos: ['nome_setor', 'sigla_setor', 'filial'] } });
      return s;
    });
  } catch (e) {
    if (violacaoUnica(e)) throw dup();
    throw e;
  }
}

export async function alterarStatus(ctx: Contexto, ator: Ator, id: number, status: 'ATIVO' | 'INATIVO', versao?: number) {
  await obter(ctx, id);
  return ctx.db.transaction(async (trx) => {
    const s = await repo.atualizarSetor(trx, id, { status_setor: status }, versao);
    if (!s) throw erroVersao('O setor foi alterado por outra pessoa, atualize a tela');
    await auditar(ctx, trx, { usuarioId: ator.id, acao: 'status', tabela: 'setor', registroId: id, detalhes: { status } });
    return s;
  });
}
