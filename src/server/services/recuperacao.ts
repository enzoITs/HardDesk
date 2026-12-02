import { createHash, randomBytes } from 'node:crypto';
import type { Contexto } from '../lib/contexto';
import { erroValidacao } from '../lib/erros';
import { hashSenha, senhaForte } from '../lib/senha';
import { auditar } from './auditoria';
import * as usuarios from '../repositories/usuarios';
import * as sessoes from '../repositories/sessoes';
import * as tokens from '../repositories/tokens-recuperacao';

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/** Sempre conclui sem revelar se o e-mail existe. */
export async function solicitarRecuperacao(ctx: Contexto, email: string): Promise<void> {
  const { db, relogio, config, mailer } = ctx;
  const u = await usuarios.buscarPorEmail(db, email);
  if (!u || u.status_usuario !== 'ATIVO') return;
  const token = randomBytes(32).toString('base64url');
  const agora = relogio.agora();
  await db.transaction(async (trx) => {
    await tokens.inserirToken(trx, {
      usuario_id: u.id_usuario,
      hash_token: sha256(token), // só o hash é guardado
      expira_em: new Date(agora.getTime() + config.recuperacaoValidadeMinutos * 60_000),
      criado_em: agora,
    });
    await auditar(ctx, trx, { usuarioId: u.id_usuario, acao: 'recuperacao_solicitada', tabela: 'usuario', registroId: u.id_usuario });
  });
  await mailer.enviar({
    para: u.email,
    assunto: 'HDTI - recuperação de senha',
    texto: `Use o link em até ${config.recuperacaoValidadeMinutos} minutos (uso único):\n${config.appBaseUrl}/recuperar/${token}`,
  });
}

export async function redefinirPorToken(ctx: Contexto, token: string, novaSenha: string): Promise<void> {
  const msg = senhaForte(novaSenha);
  if (msg) throw erroValidacao({ nova_senha: msg });
  const hash = await hashSenha(novaSenha);
  await ctx.db.transaction(async (trx) => {
    const t = await tokens.consumirToken(trx, sha256(token), ctx.relogio.agora());
    if (!t) throw erroValidacao({ token: 'Link inválido ou expirado' }, 'Link inválido ou expirado');
    await usuarios.atualizarUsuario(trx, t.usuario_id, { senha_hash: hash, trocar_senha: false, tentativas_login: 0, bloqueado_ate: null });
    await sessoes.apagarSessoesDoUsuario(trx, t.usuario_id);
    await auditar(ctx, trx, { usuarioId: t.usuario_id, acao: 'senha_redefinida_token', tabela: 'usuario', registroId: t.usuario_id });
  });
}
