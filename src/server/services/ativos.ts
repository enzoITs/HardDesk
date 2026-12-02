import type { Ator, Contexto } from '../lib/contexto';
import { erroDuplicidade, erroNaoEncontrado, erroValidacao, erroVersao, violacaoUnica } from '../lib/erros';
import type { Paginacao } from '../lib/paginacao';
import { auditar } from './auditoria';
import * as repo from '../repositories/ativos';
import * as setores from '../repositories/setores';
import * as usuarios from '../repositories/usuarios';
import type { AtivoEntrada } from '../validators/ativo';

const dup = (e: unknown) => {
  const c = violacaoUnica(e);
  if (c === null) return null;
  return c.includes('serie')
    ? erroDuplicidade({ numero_serie: 'Número de série já cadastrado' }, 'Número de série já cadastrado')
    : erroDuplicidade({ numero_patrimonio: 'Número de patrimônio já cadastrado' }, 'Número de patrimônio já cadastrado');
};

async function validarReferencias(ctx: Contexto, setorId: number, responsavelId?: number | null) {
  const erros: Record<string, string> = {};
  const s = await setores.buscarSetor(ctx.db, setorId);
  if (!s || s.status_setor !== 'ATIVO') erros.setor_id = 'Setor inexistente ou inativo';
  if (responsavelId != null) {
    const u = await usuarios.buscarUsuario(ctx.db, responsavelId);
    if (!u || u.status_usuario !== 'ATIVO') erros.responsavel_id = 'Responsável inexistente ou inativo';
  }
  if (Object.keys(erros).length) throw erroValidacao(erros);
}

export const listar = (ctx: Contexto, p: Paginacao, f: { status?: string; setor_id?: number }) => repo.listarAtivos(ctx.db, p, f);

export async function obter(ctx: Contexto, id: number) {
  const a = await repo.buscarAtivo(ctx.db, id);
  if (!a) throw erroNaoEncontrado('Ativo não encontrado');
  return a;
}

const campos = (d: AtivoEntrada) => ({
  numero_patrimonio: d.numero_patrimonio, numero_serie: d.numero_serie, tipo_ativo: d.tipo_ativo, descricao: d.descricao ?? null,
  setor_id: d.setor_id, responsavel_id: d.responsavel_id ?? null, data_aquisicao: d.data_aquisicao, data_fim_garantia: d.data_fim_garantia,
});

export async function criar(ctx: Contexto, ator: Ator, d: AtivoEntrada) {
  await validarReferencias(ctx, d.setor_id, d.responsavel_id);
  try {
    return await ctx.db.transaction(async (trx) => {
      const a = await repo.inserirAtivo(trx, campos(d));
      await auditar(ctx, trx, { usuarioId: ator.id, acao: 'criar', tabela: 'ativo_ti', registroId: a.id_ativo, detalhes: { setor_id: a.setor_id } });
      return a;
    });
  } catch (e) {
    throw dup(e) ?? e;
  }
}

export async function atualizar(ctx: Contexto, ator: Ator, id: number, d: AtivoEntrada) {
  await obter(ctx, id);
  await validarReferencias(ctx, d.setor_id, d.responsavel_id);
  try {
    return await ctx.db.transaction(async (trx) => {
      const a = await repo.atualizarAtivo(trx, id, campos(d), d.versao);
      if (!a) throw erroVersao('O ativo foi alterado por outra pessoa, atualize a tela');
      await auditar(ctx, trx, { usuarioId: ator.id, acao: 'editar', tabela: 'ativo_ti', registroId: id });
      return a;
    });
  } catch (e) {
    throw dup(e) ?? e;
  }
}

export async function alterarStatus(ctx: Contexto, ator: Ator, id: number, status: 'ATIVO' | 'INATIVO', versao?: number) {
  await obter(ctx, id);
  return ctx.db.transaction(async (trx) => {
    const a = await repo.atualizarAtivo(trx, id, { status_ativo: status }, versao);
    if (!a) throw erroVersao('O ativo foi alterado por outra pessoa, atualize a tela');
    await auditar(ctx, trx, { usuarioId: ator.id, acao: 'status', tabela: 'ativo_ti', registroId: id, detalhes: { status } });
    return a;
  });
}

/** L34: transferir muda setor/responsável e registra de-para em log_auditoria. */
export async function transferir(ctx: Contexto, ator: Ator, id: number, d: { setor_id: number; responsavel_id?: number | null; versao?: number }) {
  const atual = await obter(ctx, id);
  if (atual.status_ativo !== 'ATIVO') throw erroValidacao({ _: 'Ativo inativo não pode ser transferido' }, 'Ativo inativo não pode ser transferido');
  await validarReferencias(ctx, d.setor_id, d.responsavel_id);
  return ctx.db.transaction(async (trx) => {
    const a = await repo.atualizarAtivo(trx, id, { setor_id: d.setor_id, responsavel_id: d.responsavel_id ?? null }, d.versao);
    if (!a) throw erroVersao('O ativo foi alterado por outra pessoa, atualize a tela');
    await auditar(ctx, trx, {
      usuarioId: ator.id, acao: 'transferir', tabela: 'ativo_ti', registroId: id,
      detalhes: { de: { setor_id: atual.setor_id, responsavel_id: atual.responsavel_id }, para: { setor_id: a.setor_id, responsavel_id: a.responsavel_id } },
    });
    return a;
  });
}
