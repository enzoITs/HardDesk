import type { RequestHandler } from 'express';
import type { Relogio } from '../lib/relogio';
import { ErroApp } from '../lib/erros';

/** Limite por IP e rota, em memória, usando o relógio injetado. */
export function rateLimit(relogio: Relogio, janelaMs: number, max: number): RequestHandler {
  const baldes = new Map<string, { inicio: number; n: number }>();
  return (req, _res, next) => {
    const agora = relogio.agora().getTime();
    const chave = `${req.ip}|${req.path}`;
    const b = baldes.get(chave);
    if (!b || agora - b.inicio >= janelaMs) {
      baldes.set(chave, { inicio: agora, n: 1 });
      return next();
    }
    b.n += 1;
    if (b.n > max) return next(new ErroApp(429, 'LIMITE_REQUISICOES', 'Muitas requisições, tente novamente em instantes'));
    next();
  };
}
