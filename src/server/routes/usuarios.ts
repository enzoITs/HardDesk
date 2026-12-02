import { Router } from 'express';
import { z } from 'zod';
import type { Contexto } from '../lib/contexto';
import { atorDe } from '../lib/http';
import { paginacaoSchema } from '../lib/paginacao';
import { autorizar } from '../middleware/autorizar';
import { usuarioParaApi } from '../services/serializacao';
import * as svc from '../services/usuarios';
import { idParam, statusSchema } from '../validators/comuns';
import { PERFIS, redefinirBody, usuarioSchema, usuarioStatusBody } from '../validators/usuario';

const filtroSchema = z.object({
  perfil: z.enum(PERFIS).optional(),
  status: statusSchema.optional(),
  setor_id: z.coerce.number().int().positive().optional(),
});

export function rotasUsuarios(ctx: Contexto): Router {
  const r = Router();
  r.use(autorizar('usuario.gerenciar'));

  r.get('/', async (req, res) => {
    const p = paginacaoSchema.parse(req.query);
    const f = filtroSchema.parse(req.query);
    const pg = await svc.listar(ctx, p, f);
    const ator = atorDe(req);
    res.json({ ...pg, itens: pg.itens.map((u) => usuarioParaApi(u, ator)) });
  });
  r.get('/:id', async (req, res) => {
    res.json(usuarioParaApi(await svc.obter(ctx, idParam.parse(req.params.id)), atorDe(req)));
  });
  r.post('/', async (req, res) => {
    const u = await svc.criar(ctx, atorDe(req), usuarioSchema.parse(req.body));
    res.status(201).json(usuarioParaApi(u, atorDe(req)));
  });
  r.put('/:id', async (req, res) => {
    const u = await svc.atualizar(ctx, atorDe(req), idParam.parse(req.params.id), usuarioSchema.parse(req.body));
    res.json(usuarioParaApi(u, atorDe(req)));
  });
  r.patch('/:id/status', async (req, res) => {
    const b = usuarioStatusBody.parse(req.body);
    const u = await svc.alterarStatus(ctx, atorDe(req), idParam.parse(req.params.id), b.status, b.versao);
    res.json(usuarioParaApi(u, atorDe(req)));
  });
  r.post('/:id/redefinir-senha', async (req, res) => {
    const b = redefinirBody.parse(req.body);
    await svc.redefinirSenha(ctx, atorDe(req), idParam.parse(req.params.id), b.versao);
    res.status(204).end();
  });
  return r;
}
