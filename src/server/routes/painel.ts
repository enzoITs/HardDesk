import { Router } from 'express';
import type { Contexto } from '../lib/contexto';
import { atorDe } from '../lib/http';
import { autorizar } from '../middleware/autorizar';
import * as svc from '../services/painel';
import { painelQuery } from '../validators/painel';

export function rotasPainel(ctx: Contexto): Router {
  const r = Router();
  r.get('/sla', autorizar('painel.consultar'), async (req, res) => {
    const f = painelQuery.parse(req.query);
    if (f.formato === 'csv') {
      res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="painel-sla.csv"', 'Cache-Control': 'private, no-store' });
      return void res.send(await svc.painelCsv(ctx, atorDe(req), f));
    }
    res.json(await svc.painelSla(ctx, atorDe(req), f));
  });
  return r;
}
