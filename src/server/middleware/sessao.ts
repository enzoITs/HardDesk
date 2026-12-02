import type { RequestHandler } from 'express';
import type { Contexto, Perfil } from '../lib/contexto';
import { buscarSessaoValida } from '../repositories/sessoes';

export const COOKIE_SESSAO = 'hdti_sid';

/** Carrega a sessão do cookie (se válida e com usuário ativo) em req.sessao. */
export const carregarSessao = (ctx: Contexto): RequestHandler => async (req, _res, next) => {
  const id = req.cookies?.[COOKIE_SESSAO];
  if (typeof id !== 'string' || !/^[0-9a-f]{64}$/.test(id)) return next();
  const s = await buscarSessaoValida(ctx.db, id, ctx.relogio.agora());
  if (s) {
    req.sessao = {
      idSessao: s.id_sessao.trim(),
      csrf: s.csrf_token.trim(),
      trocarSenha: s.trocar_senha,
      ator: { id: s.id_usuario, nome: s.nome_usuario, perfil: s.perfil_acesso as Perfil, setorId: s.setor_id, filial: s.filial },
    };
  }
  next();
};
