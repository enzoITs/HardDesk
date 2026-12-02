import type { Request } from 'express';
import type { Ator } from './contexto';
import { erroNaoAutenticado } from './erros';

export interface DadosSessao {
  idSessao: string;
  csrf: string;
  ator: Ator;
  trocarSenha: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      sessao?: DadosSessao;
    }
  }
}

export function atorDe(req: Request): Ator {
  if (!req.sessao) throw erroNaoAutenticado();
  return req.sessao.ator;
}
