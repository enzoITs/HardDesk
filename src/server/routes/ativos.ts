import { Router } from 'express';
import { z } from 'zod';
import type { Contexto } from '../lib/contexto';
import { atorDe } from '../lib/http';
import { paginacaoSchema } from '../lib/paginacao';
import { autorizar } from '../middleware/autorizar';
import * as svc from '../services/ativos';
import { ativoSchema, ativoStatusBody, transferirBody } from '../validators/ativo';
import { idParam, statusSchema } from '../validators/comuns';

export function rotasAtivos(ctx: Contexto): Router {
  const r = Router();
  r.get('/', autorizar('inventario.consultar'), async (req, res) => {
    const f = z.object({ status: statusSchema.optional(), setor_id: z.coerce.number().int().positive().optional() }).parse(req.query);
    res.json(await svc.listar(ctx, paginacaoSchema.parse(req.query), f));
  });
  r.get('/:id', autorizar('inventario.consultar'), async (req, res) => res.json(await svc.obter(ctx, idParam.parse(req.params.id))));
  r.post('/', autorizar('inventario.editar'), async (req, res) => {
    res.status(201).json(await svc.criar(ctx, atorDe(req), ativoSchema.parse(req.body)));
  });
  r.put('/:id', autorizar('inventario.editar'), async (req, res) => {
    res.json(await svc.atualizar(ctx, atorDe(req), idParam.parse(req.params.id), ativoSchema.parse(req.body)));
  });
  r.patch('/:id/status', autorizar('inventario.editar'), async (req, res) => {
    const b = ativoStatusBody.parse(req.body);
    res.json(await svc.alterarStatus(ctx, atorDe(req), idParam.parse(req.params.id), b.status, b.versao));
  });
  r.post('/:id/transferir', autorizar('inventario.editar'), async (req, res) => {
    res.json(await svc.transferir(ctx, atorDe(req), idParam.parse(req.params.id), transferirBody.parse(req.body)));
  });
  return r;
}
