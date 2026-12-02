import type { RequestHandler } from 'express';
import { erroNaoAutenticado, erroSemPermissao } from '../lib/erros';
import { pode, type Acao } from '../policies/permissoes';

export const exigirLogin: RequestHandler = (req, _res, next) => {
  if (!req.sessao) return next(erroNaoAutenticado());
  next();
};

export const autorizar =
  (acao: Acao): RequestHandler =>
  (req, _res, next) => {
    if (!req.sessao) return next(erroNaoAutenticado());
    if (!pode(req.sessao.ator.perfil, acao)) return next(erroSemPermissao());
    next();
  };
