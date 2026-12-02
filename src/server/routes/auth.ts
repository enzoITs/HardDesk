import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import type { Contexto } from '../lib/contexto';
import { atorDe } from '../lib/http';
import { COOKIE_CSRF } from '../middleware/csrf';
import { COOKIE_SESSAO } from '../middleware/sessao';
import { exigirLogin } from '../middleware/autorizar';
import * as auth from '../services/auth';
import { redefinirPorToken, solicitarRecuperacao } from '../services/recuperacao';
import { loginBody, novaSenhaBody, recuperacaoBody, trocarSenhaBody } from '../validators/auth';
import type { RequestHandler } from 'express';

export function rotasAuth(ctx: Contexto, limitar: RequestHandler): Router {
  const r = Router();
  const opcoesCookie = { httpOnly: true, sameSite: 'lax' as const, secure: ctx.config.producao, path: '/' };

  // Token CSRF para chamadas sem sessão (login, recuperação) e para a SPA ler o token da sessão.
  r.get('/csrf', (req, res) => {
    if (req.sessao) return void res.json({ csrf_token: req.sessao.csrf });
    const token = req.cookies?.[COOKIE_CSRF] || randomBytes(32).toString('hex');
    res.cookie(COOKIE_CSRF, token, { sameSite: 'lax', secure: ctx.config.producao, path: '/' });
    res.json({ csrf_token: token });
  });

  r.post('/login', limitar, async (req, res) => {
    const b = loginBody.parse(req.body);
    const out = await auth.login(ctx, { email: b.email, senha: b.senha, manter: b.manter_conectado });
    const maxAge = out.expiraEm.getTime() - ctx.relogio.agora().getTime();
    res.cookie(COOKIE_SESSAO, out.idSessao, { ...opcoesCookie, maxAge });
    res.json({ usuario: out.usuario, csrf_token: out.csrf });
  });

  r.post('/logout', exigirLogin, async (req, res) => {
    await auth.logout(ctx, req.sessao!.idSessao);
    res.clearCookie(COOKIE_SESSAO, opcoesCookie);
    res.status(204).end();
  });

  r.get('/me', exigirLogin, (req, res) => {
    const a = atorDe(req);
    res.json({ usuario: { id: a.id, nome: a.nome, perfil: a.perfil, setor_id: a.setorId, filial: a.filial, trocar_senha: req.sessao!.trocarSenha }, csrf_token: req.sessao!.csrf });
  });

  r.post('/recuperacao', limitar, async (req, res) => {
    const b = recuperacaoBody.parse(req.body);
    await solicitarRecuperacao(ctx, b.email);
    res.status(202).json({ mensagem: 'Se o e-mail estiver cadastrado, enviaremos as instruções' });
  });

  r.post('/recuperacao/:token', limitar, async (req, res) => {
    const b = novaSenhaBody.parse(req.body);
    await redefinirPorToken(ctx, String(req.params.token), b.nova_senha);
    res.status(204).end();
  });

  r.post('/trocar-senha', exigirLogin, async (req, res) => {
    const b = trocarSenhaBody.parse(req.body);
    await auth.trocarSenha(ctx, atorDe(req), req.sessao!.idSessao, b.senha_atual, b.nova_senha);
    res.status(204).end();
  });

  return r;
}
