import type { Ator, Contexto } from '../lib/contexto';
import { erroDuplicidade, erroNaoEncontrado, erroValidacao, erroVersao, violacaoUnica } from '../lib/erros';
import type { Paginacao } from '../lib/paginacao';
import { gerarSenhaProvisoria, hashSenha } from '../lib/senha';
import { auditar } from './auditoria';
import * as repo from '../repositories/usuarios';
import * as sessoes from '../repositories/sessoes';
import * as setores from '../repositories/setores';
import type { UsuarioEntrada } from '../validators/usuario';

const traduzirDuplicidade = (e: unknown) => {
  const c = violacaoUnica(e);
  if (c === null) return null;
  if (c.includes('email')) return erroDuplicidade({ email: 'E-mail já cadastrado' }, 'E-mail já cadastrado');
  if (c.includes('matricula')) return erroDuplicidade({ matricula: 'Matrícula já cadastrada' }, 'Matrícula já cadastrada');
  return erroDuplicidade({}, 'Registro duplicado');
};

async function exigirSetorAtivo(ctx: Contexto, id: number) {
  const s = await setores.buscarSetor(ctx.db, id);
  if (!s || s.status_setor !== 'ATIVO') throw erroValidacao({ setor_id: 'Setor inexistente ou inativo' });
}

export const listar = (ctx: Contexto, p: Paginacao, f: { perfil?: string; status?: string; setor_id?: number }) =>
  repo.listarUsuarios(ctx.db, p, f);

export async function obter(ctx: Contexto, id: number) {
  const u = await repo.buscarUsuario(ctx.db, id);
  if (!u) throw erroNaoEncontrado('Usuário não encontrado');
  return u;
}

async function notificarSenha(ctx: Contexto, email: string, senha: string, motivo: string) {
  await ctx.mailer.enviar({
    para: email,
    assunto: `HDTI - ${motivo}`,
    texto: `Sua senha provisória: ${senha}\nTroque-a no primeiro acesso.`,
  });
}

export async function criar(ctx: Contexto, ator: Ator, d: UsuarioEntrada) {
  await exigirSetorAtivo(ctx, d.setor_id);
  const senha = gerarSenhaProvisoria();
  const hash = await hashSenha(senha);
  try {
    const u = await ctx.db.transaction(async (trx) => {
      const novo = await repo.inserirUsuario(trx, {
        nome_usuario: d.nome_usuario, email: d.email, matricula: d.matricula, telefone: d.telefone ?? null,
        perfil_acesso: d.perfil_acesso, setor_id: d.setor_id, senha_hash: hash, trocar_senha: true,
      });
      await auditar(ctx, trx, { usuarioId: ator.id, acao: 'criar', tabela: 'usuario', registroId: novo.id_usuario, detalhes: { perfil: novo.perfil_acesso } });
      return novo;
    });
    await notificarSenha(ctx, u.email, senha, 'conta criada');
    return u;
  } catch (e) {
    throw traduzirDuplicidade(e) ?? e;
  }
}

export async function atualizar(ctx: Contexto, ator: Ator, id: number, d: UsuarioEntrada) {
  await obter(ctx, id);
  await exigirSetorAtivo(ctx, d.setor_id);
  try {
    return await ctx.db.transaction(async (trx) => {
      const u = await repo.atualizarUsuario(trx, id, {
        nome_usuario: d.nome_usuario, email: d.email, matricula: d.matricula, telefone: d.telefone ?? null,
        perfil_acesso: d.perfil_acesso, setor_id: d.setor_id,
      }, d.versao);
      if (!u) throw erroVersao('O usuário foi alterado por outra pessoa, atualize a tela');
      await auditar(ctx, trx, { usuarioId: ator.id, acao: 'editar', tabela: 'usuario', registroId: id, detalhes: { campos: ['nome_usuario', 'email', 'matricula', 'telefone', 'perfil_acesso', 'setor_id'] } });
      return u;
    });
  } catch (e) {
    throw traduzirDuplicidade(e) ?? e;
  }
}

export async function alterarStatus(ctx: Contexto, ator: Ator, id: number, status: 'ATIVO' | 'INATIVO', versao?: number) {
  await obter(ctx, id);
  if (id === ator.id && status === 'INATIVO') throw erroValidacao({ status: 'Você não pode inativar a própria conta' });
  return ctx.db.transaction(async (trx) => {
    const u = await repo.atualizarUsuario(trx, id, { status_usuario: status }, versao);
    if (!u) throw erroVersao('O usuário foi alterado por outra pessoa, atualize a tela');
    if (status === 'INATIVO') await sessoes.apagarSessoesDoUsuario(trx, id);
    await auditar(ctx, trx, { usuarioId: ator.id, acao: 'status', tabela: 'usuario', registroId: id, detalhes: { status } });
    return u;
  });
}

export async function redefinirSenha(ctx: Contexto, ator: Ator, id: number, versao: number) {
  const alvo = await obter(ctx, id);
  const senha = gerarSenhaProvisoria();
  const hash = await hashSenha(senha);
  await ctx.db.transaction(async (trx) => {
    const u = await repo.atualizarUsuario(trx, id, { senha_hash: hash, trocar_senha: true, tentativas_login: 0, bloqueado_ate: null }, versao);
    if (!u) throw erroVersao('O usuário foi alterado por outra pessoa, atualize a tela');
    await sessoes.apagarSessoesDoUsuario(trx, id);
    await auditar(ctx, trx, { usuarioId: ator.id, acao: 'redefinir_senha', tabela: 'usuario', registroId: id });
  });
  await notificarSenha(ctx, alvo.email, senha, 'senha redefinida');
}
