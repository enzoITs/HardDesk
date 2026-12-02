import { Router } from 'express';
import type { Contexto } from '../lib/contexto';
import { atorDe } from '../lib/http';
import { paginacaoSchema } from '../lib/paginacao';
import { autorizar } from '../middleware/autorizar';
import * as svc from '../services/setores';
import { idParam, statusSchema } from '../validators/comuns';
import { setorSchema, statusBody } from '../validators/setor';

export function rotasSetores(ctx: Contexto): Router {
  const r = Router();
  r.use(autorizar('setor.gerenciar'));

  r.get('/', async (req, res) => {
    const p = paginacaoSchema.parse(req.query);
    const status = req.query.status ? statusSchema.parse(req.query.status) : undefined;
    res.json(await svc.listar(ctx, p, status));
  });
  r.get('/:id', async (req, res) => res.json(await svc.obter(ctx, idParam.parse(req.params.id))));
  r.post('/', async (req, res) => {
    res.status(201).json(await svc.criar(ctx, atorDe(req), setorSchema.parse(req.body)));
  });
  r.put('/:id', async (req, res) => {
    res.json(await svc.atualizar(ctx, atorDe(req), idParam.parse(req.params.id), setorSchema.parse(req.body)));
  });
  r.patch('/:id/status', async (req, res) => {
    const b = statusBody.parse(req.body);
    res.json(await svc.alterarStatus(ctx, atorDe(req), idParam.parse(req.params.id), b.status, b.versao));
  });
  return r;
}
