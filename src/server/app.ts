import cookieParser from 'cookie-parser';
import express, { type Express, Router } from 'express';
import type { Contexto } from './lib/contexto';
import { csrf } from './middleware/csrf';
import { naoEncontrado, tratarErros } from './middleware/erros';
import { rateLimit } from './middleware/rate-limit';
import { carregarSessao } from './middleware/sessao';
import { rotasAuth } from './routes/auth';
import { rotasSetores } from './routes/setores';
import { rotasUsuarios } from './routes/usuarios';

export function criarApp(ctx: Contexto): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  const api = Router();
  api.use(carregarSessao(ctx));
  api.use(csrf);
  const limitar = ctx.config.rateLimit
    ? rateLimit(ctx.relogio, ctx.config.rateLimit.janelaMs, ctx.config.rateLimit.max)
    : (_q: unknown, _s: unknown, n: () => void) => n();

  api.use('/', rotasAuth(ctx, limitar as never));
  api.use('/setores', rotasSetores(ctx));
  api.use('/usuarios', rotasUsuarios(ctx));
  api.use(naoEncontrado);

  app.use('/api', api);
  app.use(tratarErros);
  return app;
}
