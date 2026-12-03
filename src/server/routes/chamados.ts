import { Router } from 'express';
import type { Contexto } from '../lib/contexto';
import { atorDe } from '../lib/http';
import { paginacaoSchema } from '../lib/paginacao';
import { autorizar, exigirLogin } from '../middleware/autorizar';
import * as svc from '../services/chamados';
import { abrirChamadoBody, avaliacaoBody, filtroChamadosSchema, reabrirBody, transicaoBody } from '../validators/chamado';
import { idParam } from '../validators/comuns';
import { rotasPausas } from './atendimento';
import { rotasMensagens } from './mensagens';

export function rotasChamados(ctx: Contexto): Router {
  const r = Router();
  r.get('/', exigirLogin, async (req, res) => {
    res.json(await svc.listar(ctx, atorDe(req), paginacaoSchema.parse(req.query), filtroChamadosSchema.parse(req.query)));
  });
  r.post('/', autorizar('chamado.abrir'), async (req, res) => {
    const c = await svc.abrir(ctx, atorDe(req), abrirChamadoBody.parse(req.body));
    res.status(201).json(await svc.detalhe(ctx, atorDe(req), c.id_chamado));
  });
  r.get('/:id', exigirLogin, async (req, res) => res.json(await svc.detalhe(ctx, atorDe(req), idParam.parse(req.params.id))));
  // A permissão de cada ação vem da tabela de transições (máquina de estados), não da rota.
  r.post('/:id/transicoes', exigirLogin, async (req, res) => {
    const id = idParam.parse(req.params.id);
    await svc.transicionar(ctx, atorDe(req), id, transicaoBody.parse(req.body));
    res.json(await svc.detalhe(ctx, atorDe(req), id));
  });
  // §8: avaliação (só o solicitante USU/GES, L35) e reabertura (RN09) usam a mesma transição única
  r.post('/:id/avaliacao', autorizar('chamado.avaliar'), async (req, res) => {
    const b = avaliacaoBody.parse(req.body);
    const id = idParam.parse(req.params.id);
    await svc.transicionar(ctx, atorDe(req), id, { acao: 'avaliar', versao: b.versao, comentario: b.comentario, dados: { nota_atendimento: b.nota_atendimento } });
    res.json(await svc.detalhe(ctx, atorDe(req), id));
  });
  r.post('/:id/reabrir', exigirLogin, async (req, res) => {
    const b = reabrirBody.parse(req.body);
    const id = idParam.parse(req.params.id);
    const resultado = await svc.transicionar(ctx, atorDe(req), id, { acao: 'reabrir', versao: b.versao, comentario: b.comentario });
    const novo = resultado.id_chamado !== id;
    res.status(novo ? 201 : 200).json({ ...(await svc.detalhe(ctx, atorDe(req), resultado.id_chamado)), novo_chamado: novo, chamado_original_id: id });
  });
  r.use('/:id/mensagens', rotasMensagens(ctx));
  r.use('/:id', rotasPausas(ctx));
  return r;
}
