import { Router } from 'express';
import { z } from 'zod';
import type { Contexto } from '../lib/contexto';
import { atorDe } from '../lib/http';
import { paginacaoSchema } from '../lib/paginacao';
import { autorizar } from '../middleware/autorizar';
import * as svc from '../services/catalogo';
import { idParam, statusSchema } from '../validators/comuns';
import { servicoSchema, servicoStatusBody } from '../validators/servico';

export function rotasServicos(ctx: Contexto): Router {
  const r = Router();
  r.get('/', autorizar('catalogo.consultar'), async (req, res) => {
    const f = z.object({ status: statusSchema.optional(), categoria: z.string().max(60).optional() }).parse(req.query);
    res.json(await svc.listar(ctx, atorDe(req), paginacaoSchema.parse(req.query), f));
  });
  r.get('/:id', autorizar('catalogo.consultar'), async (req, res) => res.json(await svc.obter(ctx, atorDe(req), idParam.parse(req.params.id))));
  r.post('/', autorizar('catalogo.editar'), async (req, res) => {
    res.status(201).json(await svc.criar(ctx, atorDe(req), servicoSchema.parse(req.body)));
  });
  r.put('/:id', autorizar('catalogo.editar'), async (req, res) => {
    res.json(await svc.atualizar(ctx, atorDe(req), idParam.parse(req.params.id), servicoSchema.parse(req.body)));
  });
  r.patch('/:id/status', autorizar('catalogo.editar'), async (req, res) => {
    const b = servicoStatusBody.parse(req.body);
    res.json(await svc.alterarStatus(ctx, atorDe(req), idParam.parse(req.params.id), b.status, b.versao));
  });
  return r;
}
