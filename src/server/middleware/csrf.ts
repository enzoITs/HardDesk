import { timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { erroSemPermissao } from '../lib/erros';

export const COOKIE_CSRF = 'hdti_csrf';
const SEGUROS = new Set(['GET', 'HEAD', 'OPTIONS']);

const igual = (a: string, b: string) => a.length === b.length && a.length > 0 && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * Toda requisição que muda estado exige o cabeçalho X-CSRF-Token.
 * Com sessão: deve igualar o token da sessão. Sem sessão (login, recuperação): double-submit com o cookie hdti_csrf.
 */
export const csrf: RequestHandler = (req, _res, next) => {
  if (SEGUROS.has(req.method)) return next();
  const enviado = req.get('x-csrf-token') ?? '';
  const esperado = req.sessao ? req.sessao.csrf : String(req.cookies?.[COOKIE_CSRF] ?? '');
  if (!igual(enviado, esperado)) return next(erroSemPermissao('Token CSRF ausente ou inválido'));
  next();
};
