import { Router } from 'express';
import { z } from 'zod';
import type { Contexto } from '../lib/contexto';
import { atorDe } from '../lib/http';
import { paginacaoSchema } from '../lib/paginacao';
import { autorizar, exigirLogin } from '../middleware/autorizar';
import * as chamados from '../services/chamados';
import * as filas from '../services/filas';
import * as notif from '../services/notificacoes-usuario';
import * as pendencias from '../services/pendencias';
import { idParam } from '../validators/comuns';
import { pausarBody, retomarBody } from '../validators/mensagem';

export function rotasFilas(ctx: Contexto): Router {
  const r = Router();
  r.get('/n1', autorizar('fila.n1'), async (req, res) => res.json(await filas.filaN1(ctx, atorDe(req), paginacaoSchema.parse(req.query))));
  r.get('/n2', autorizar('fila.n2'), async (req, res) => res.json(await filas.filaN2(ctx, atorDe(req), paginacaoSchema.parse(req.query))));
  return r;
}

export function rotasPendencias(ctx: Contexto): Router {
  const r = Router();
  r.get('/', exigirLogin, async (req, res) => res.json(await pendencias.minhasPendencias(ctx, atorDe(req), paginacaoSchema.parse(req.query))));
  return r;
}

export function rotasNotificacoes(ctx: Contexto): Router {
  const r = Router();
  r.get('/', exigirLogin, async (req, res) => {
    const f = z.object({ lida: z.enum(['true', 'false']).transform((v) => v === 'true').optional() }).parse(req.query);
    res.json(await notif.listar(ctx, atorDe(req), paginacaoSchema.parse(req.query), f.lida));
  });
  r.patch('/:id/lida', exigirLogin, async (req, res) => {
    await notif.marcar(ctx, atorDe(req), idParam.parse(req.params.id));
    res.status(204).end();
  });
  return r;
}

/** /pausar e /retomar delegam ao mesmo serviço de transição (L20): uma regra, duas portas. */
export function rotasPausas(ctx: Contexto): Router {
  const r = Router({ mergeParams: true });
  r.post('/pausar', exigirLogin, async (req, res) => {
    const b = pausarBody.parse(req.body);
    const id = idParam.parse(req.params.id);
    const acao = b.motivo === 'USUARIO' ? 'aguardar_usuario' : 'aguardar_terceiro';
    await chamados.transicionar(ctx, atorDe(req), id, { acao, versao: b.versao, comentario: b.comentario, dados: { protocolo: b.protocolo } });
    res.json(await chamados.detalhe(ctx, atorDe(req), id));
  });
  r.post('/retomar', exigirLogin, async (req, res) => {
    const b = retomarBody.parse(req.body);
    const id = idParam.parse(req.params.id);
    await chamados.transicionar(ctx, atorDe(req), id, { acao: 'retomar', versao: b.versao, comentario: b.comentario });
    res.json(await chamados.detalhe(ctx, atorDe(req), id));
  });
  return r;
}
