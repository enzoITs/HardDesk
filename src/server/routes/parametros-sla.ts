import { Router } from 'express';
import type { Contexto } from '../lib/contexto';
import { atorDe } from '../lib/http';
import { autorizar } from '../middleware/autorizar';
import * as svc from '../services/parametros-sla';
import { parametrosBody } from '../validators/parametros-sla';

export function rotasParametrosSla(ctx: Contexto): Router {
  const r = Router();
  r.get('/', autorizar('parametro_sla.consultar'), async (_req, res) => res.json({ parametros: await svc.listar(ctx) }));
  r.put('/', autorizar('parametro_sla.editar'), async (req, res) => {
    res.json({ parametros: await svc.atualizar(ctx, atorDe(req), parametrosBody.parse(req.body)) });
  });
  return r;
}
