import cookieParser from 'cookie-parser';
import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { type Express, Router } from 'express';
import type { Contexto } from './lib/contexto';
import { csrf } from './middleware/csrf';
import { naoEncontrado, tratarErros } from './middleware/erros';
import { rateLimit } from './middleware/rate-limit';
import { carregarSessao } from './middleware/sessao';
import { rotasArtigos } from './routes/artigos';
import { rotasAtivos } from './routes/ativos';
import { rotasAuth } from './routes/auth';
import { rotasServicos } from './routes/catalogo';
import { rotasFilas, rotasNotificacoes, rotasPendencias } from './routes/atendimento';
import { rotasChamados } from './routes/chamados';
import { rotasAnexos } from './routes/mensagens';
import { rotasOpcoes } from './routes/opcoes';
import { rotasPainel } from './routes/painel';
import { rotasParametrosSla } from './routes/parametros-sla';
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
  api.use('/servicos', rotasServicos(ctx));
  api.use('/ativos', rotasAtivos(ctx));
  api.use('/parametros-sla', rotasParametrosSla(ctx));
  api.use('/chamados', rotasChamados(ctx));
  api.use('/anexos', rotasAnexos(ctx));
  api.use('/artigos', rotasArtigos(ctx));
  api.use('/painel', rotasPainel(ctx));
  api.use('/opcoes', rotasOpcoes(ctx));
  api.use('/filas', rotasFilas(ctx));
  api.use('/minhas-pendencias', rotasPendencias(ctx));
  api.use('/notificacoes', rotasNotificacoes(ctx));
  api.use(naoEncontrado);

  app.use('/api', api);
  // Front-end compilado (npm run build:web): arquivos estáticos + fallback para a SPA em rotas que não são /api.
  const web = path.resolve(process.cwd(), 'dist/web');
  if (existsSync(path.join(web, 'index.html'))) {
    app.use(express.static(web, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api(\/|$)).*/, (_req, res) => res.sendFile(path.join(web, 'index.html')));
  }
  app.use(tratarErros);
  return app;
}
