import { Router } from 'express';
import { z } from 'zod';
import type { Contexto } from '../lib/contexto';
import { atorDe } from '../lib/http';
import { paginacaoSchema } from '../lib/paginacao';
import { autorizar } from '../middleware/autorizar';
import * as svc from '../services/artigos';
import { artigoSchema, sugestaoQuery, votoBody } from '../validators/artigo';
import { idParam, versaoOpcional } from '../validators/comuns';

export function rotasArtigos(ctx: Contexto): Router {
  const r = Router();
  r.get('/', autorizar('artigo.consultar'), async (req, res) => {
    const f = z.object({ status: z.enum(['PENDENTE', 'APROVADO']).optional(), visibilidade: z.enum(['publico', 'interno']).optional() }).parse(req.query);
    res.json(await svc.listar(ctx, atorDe(req), paginacaoSchema.parse(req.query), f));
  });
  // Antes de /:id para não ser lida como id.
  r.get('/sugestoes', autorizar('artigo.consultar'), async (req, res) => {
    res.json({ itens: await svc.sugerir(ctx, atorDe(req), sugestaoQuery.parse(req.query).titulo) });
  });
  r.get('/:id', autorizar('artigo.consultar'), async (req, res) => res.json(await svc.obter(ctx, atorDe(req), idParam.parse(req.params.id))));
  r.post('/', autorizar('artigo.criar'), async (req, res) => res.status(201).json(await svc.criar(ctx, atorDe(req), artigoSchema.parse(req.body))));
  r.put('/:id', autorizar('artigo.consultar'), async (req, res) => {
    res.json(await svc.atualizar(ctx, atorDe(req), idParam.parse(req.params.id), artigoSchema.parse(req.body)));
  });
  r.post('/:id/aprovar', autorizar('artigo.aprovar'), async (req, res) => {
    res.json(await svc.aprovar(ctx, atorDe(req), idParam.parse(req.params.id), z.object({ versao: versaoOpcional }).parse(req.body).versao));
  });
  r.post('/:id/votos', autorizar('artigo.consultar'), async (req, res) => {
    res.json(await svc.votar(ctx, atorDe(req), idParam.parse(req.params.id), votoBody.parse(req.body).util));
  });
  return r;
}
