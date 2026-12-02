import { randomBytes } from 'node:crypto';
import type { Ator, Contexto } from '../lib/contexto';
import { ErroApp, erroValidacao } from '../lib/erros';
import { confereSenha, confereSenhaFalsa, hashSenha, senhaForte } from '../lib/senha';
import { auditar } from './auditoria';
import * as usuarios from '../repositories/usuarios';
import * as sessoes from '../repositories/sessoes';

export const MSG_LOGIN = 'E-mail ou senha inválidos';
const falhaLogin = () => new ErroApp(401, 'NAO_AUTENTICADO', MSG_LOGIN);

export interface ResultadoLogin {
  idSessao: string;
  csrf: string;
  expiraEm: Date;
  usuario: { id: number; nome: string; perfil: string; setor_id: number; trocar_senha: boolean };
}

export async function login(ctx: Contexto, entrada: { email: string; senha: string; manter: boolean }): Promise<ResultadoLogin> {
  const { db, relogio, config } = ctx;
  const agora = relogio.agora();
  const u = await usuarios.buscarPorEmail(db, entrada.email);
  // Mesma resposta (e custo de bcrypt) para e-mail inexistente, inativo, bloqueado ou senha errada.
  if (!u || u.status_usuario !== 'ATIVO') {
    await confereSenhaFalsa(entrada.senha);
    throw falhaLogin();
  }
  if (u.bloqueado_ate && u.bloqueado_ate > agora) {
    await confereSenhaFalsa(entrada.senha);
    throw falhaLogin();
  }
  const ok = await confereSenha(entrada.senha, u.senha_hash);
  if (!ok) {
    const tentativas = await usuarios.registrarFalhaLogin(db, u.id_usuario);
    if (tentativas >= config.loginMaxTentativas) {
      const ate = new Date(agora.getTime() + config.loginBloqueioMinutos * 60_000);
      await db.transaction(async (trx) => {
        await usuarios.bloquearLogin(trx, u.id_usuario, ate);
        await auditar(ctx, trx, { usuarioId: u.id_usuario, acao: 'login_bloqueado', tabela: 'usuario', registroId: u.id_usuario });
      });
    }
    throw falhaLogin();
  }
  if (u.tentativas_login > 0 || u.bloqueado_ate) await usuarios.zerarLogin(db, u.id_usuario);

  const idSessao = randomBytes(32).toString('hex');
  const csrf = randomBytes(32).toString('hex');
  const ms = entrada.manter ? config.sessaoLongaDias * 86_400_000 : config.sessaoHoras * 3_600_000;
  const expiraEm = new Date(agora.getTime() + ms);
  await sessoes.criarSessao(db, { id_sessao: idSessao, usuario_id: u.id_usuario, csrf_token: csrf, criada_em: agora, expira_em: expiraEm });
  return {
    idSessao, csrf, expiraEm,
    usuario: { id: u.id_usuario, nome: u.nome_usuario, perfil: u.perfil_acesso, setor_id: u.setor_id, trocar_senha: u.trocar_senha },
  };
}

export const logout = (ctx: Contexto, idSessao: string) => sessoes.apagarSessao(ctx.db, idSessao);

export async function trocarSenha(ctx: Contexto, ator: Ator, idSessaoAtual: string, atual: string, nova: string): Promise<void> {
  const u = await usuarios.buscarUsuario(ctx.db, ator.id);
  if (!u || !(await confereSenha(atual, u.senha_hash))) throw erroValidacao({ senha_atual: 'Senha atual incorreta' });
  const msg = senhaForte(nova);
  if (msg) throw erroValidacao({ nova_senha: msg });
  const hash = await hashSenha(nova);
  await ctx.db.transaction(async (trx) => {
    await usuarios.atualizarUsuario(trx, u.id_usuario, { senha_hash: hash, trocar_senha: false });
    await sessoes.apagarSessoesDoUsuario(trx, u.id_usuario, idSessaoAtual);
    await auditar(ctx, trx, { usuarioId: u.id_usuario, acao: 'trocar_senha', tabela: 'usuario', registroId: u.id_usuario });
  });
}
