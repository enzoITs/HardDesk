import type { Ator, Contexto } from '../lib/contexto';
import { erroDuplicidade, erroNaoEncontrado, erroVersao, violacaoUnica } from '../lib/erros';
import type { Paginacao } from '../lib/paginacao';
import { auditar } from './auditoria';
import * as repo from '../repositories/servicos';
import type { ServicoEntrada } from '../validators/servico';

const dup = () => erroDuplicidade({ subcategoria: 'Já existe serviço com esta categoria e subcategoria' }, 'Serviço já cadastrado');

const campos = (d: ServicoEntrada) => ({
  categoria: d.categoria, subcategoria: d.subcategoria, descricao: d.descricao ?? null,
  sla_proprio: d.sla_proprio, exige_aprovacao: d.exige_aprovacao,
  // sem SLA próprio os valores são descartados: vale parametro_sla (RN02)
  sla_resposta_horas: d.sla_proprio ? d.sla_resposta_horas ?? null : null,
  sla_solucao_horas: d.sla_proprio ? d.sla_solucao_horas ?? null : null,
});

/** Quem não edita o catálogo só enxerga serviços ativos. */
export const listar = (ctx: Contexto, ator: Ator, p: Paginacao, f: { status?: string; categoria?: string }) =>
  repo.listarServicos(ctx.db, p, { ...f, status: ator.perfil === 'ADM' || ator.perfil === 'COO' ? f.status : 'ATIVO' });

export async function obter(ctx: Contexto, ator: Ator, id: number) {
  const s = await repo.buscarServico(ctx.db, id);
  if (!s || (s.status_servico !== 'ATIVO' && ator.perfil !== 'ADM' && ator.perfil !== 'COO')) throw erroNaoEncontrado('Serviço não encontrado');
  return s;
}

export async function criar(ctx: Contexto, ator: Ator, d: ServicoEntrada) {
  try {
    return await ctx.db.transaction(async (trx) => {
      const s = await repo.inserirServico(trx, campos(d));
      await auditar(ctx, trx, { usuarioId: ator.id, acao: 'criar', tabela: 'servico_catalogo', registroId: s.id_servico, detalhes: { sla_proprio: s.sla_proprio, exige_aprovacao: s.exige_aprovacao } });
      return s;
    });
  } catch (e) {
    if (violacaoUnica(e)) throw dup();
    throw e;
  }
}

export async function atualizar(ctx: Contexto, ator: Ator, id: number, d: ServicoEntrada) {
  if (!(await repo.buscarServico(ctx.db, id))) throw erroNaoEncontrado('Serviço não encontrado');
  try {
    return await ctx.db.transaction(async (trx) => {
      const s = await repo.atualizarServico(trx, id, campos(d), d.versao);
      if (!s) throw erroVersao('O serviço foi alterado por outra pessoa, atualize a tela');
      await auditar(ctx, trx, { usuarioId: ator.id, acao: 'editar', tabela: 'servico_catalogo', registroId: id, detalhes: { sla_proprio: s.sla_proprio, exige_aprovacao: s.exige_aprovacao } });
      return s;
    });
  } catch (e) {
    if (violacaoUnica(e)) throw dup();
    throw e;
  }
}

export async function alterarStatus(ctx: Contexto, ator: Ator, id: number, status: 'ATIVO' | 'INATIVO', versao?: number) {
  if (!(await repo.buscarServico(ctx.db, id))) throw erroNaoEncontrado('Serviço não encontrado');
  return ctx.db.transaction(async (trx) => {
    const s = await repo.atualizarServico(trx, id, { status_servico: status }, versao);
    if (!s) throw erroVersao('O serviço foi alterado por outra pessoa, atualize a tela');
    await auditar(ctx, trx, { usuarioId: ator.id, acao: 'status', tabela: 'servico_catalogo', registroId: id, detalhes: { status } });
    return s;
  });
}
