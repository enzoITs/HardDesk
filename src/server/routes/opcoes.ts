import { Router } from 'express';
import { z } from 'zod';
import type { Contexto } from '../lib/contexto';
import { autorizar, exigirLogin } from '../middleware/autorizar';

/** Listas curtas para selects da tela. Só campos não sensíveis (sem e-mail, telefone ou matrícula, RNF08). */
export function rotasOpcoes(ctx: Contexto): Router {
  const r = Router();
  r.get('/setores', exigirLogin, async (_req, res) => {
    res.json({ itens: await ctx.db('setor').where({ status_setor: 'ATIVO' }).select('id_setor', 'nome_setor', 'sigla_setor', 'filial').orderBy('nome_setor') });
  });
  r.get('/usuarios', autorizar('opcoes.usuarios'), async (req, res) => {
    const perfis = z.string().optional().parse(req.query.perfil)?.split(',').filter(Boolean);
    const q = ctx.db('usuario').where({ status_usuario: 'ATIVO' }).select('id_usuario', 'nome_usuario', 'perfil_acesso', 'setor_id').orderBy('nome_usuario');
    if (perfis?.length) q.whereIn('perfil_acesso', perfis);
    res.json({ itens: await q });
  });
  return r;
}
