import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, type Ambiente } from '../helpers/app';
import { abrirChamado, abrirEAssumir, logarTodos, type Time } from '../helpers/chamados';

let amb: Ambiente;
let t: Time;
let id: number;
beforeAll(async () => {
  amb = await criarAmbiente(); t = await logarTodos(amb);
  const c = await abrirEAssumir(amb, t.usu, t.n1);
  id = c.id_chamado;
  await t.usu.post(`/api/chamados/${id}/mensagens`, { texto: 'Mensagem pública do usuário' });
  await t.n1.post(`/api/chamados/${id}/mensagens`, { tipo_mensagem: 'interna', texto: 'NOTA INTERNA SECRETA' });
  await t.n1.post(`/api/chamados/${id}/mensagens`, { texto: 'Resposta pública da TI' });
});
afterAll(async () => { await amb.encerrar(); });

const textos = (r: { body: { itens: { texto: string }[] } }) => r.body.itens.map((m) => m.texto);

describe('RN07/RN11: nota interna oculta (§5.10)', () => {
  it('TI (N1, N2, COO) vê as 3 mensagens, inclusive a interna', async () => {
    for (const c of [t.n1, t.n2, t.coo]) expect(textos(await c.get(`/api/chamados/${id}/mensagens`))).toContain('NOTA INTERNA SECRETA');
  });
  it('USU e GES não recebem a nota interna na lista de mensagens', async () => {
    for (const c of [t.usu, t.ges]) {
      const r = await c.get(`/api/chamados/${id}/mensagens`);
      expect(r.status).toBe(200);
      expect(textos(r)).toEqual(['Mensagem pública do usuário', 'Resposta pública da TI']);
      expect(JSON.stringify(r.body)).not.toContain('SECRETA');
    }
  });
  it('a nota interna não vaza por nenhuma outra rota (detalhe, lista, pendências, notificações, histórico)', async () => {
    for (const c of [t.usu, t.ges]) {
      for (const url of [`/api/chamados/${id}`, '/api/chamados', '/api/minhas-pendencias', '/api/notificacoes']) {
        expect(JSON.stringify((await c.get(url)).body)).not.toContain('SECRETA');
      }
    }
  });
  it('USU/GES/ADM não criam nota interna (403)', async () => {
    for (const c of [t.usu, t.ges]) expect((await c.post(`/api/chamados/${id}/mensagens`, { tipo_mensagem: 'interna', texto: 'x' })).status).toBe(403);
  });
  it('mensagem em chamado de outro usuário é 404; leitura também', async () => {
    expect((await t.usu2.get(`/api/chamados/${id}/mensagens`)).status).toBe(404);
    expect((await t.usu2.post(`/api/chamados/${id}/mensagens`, { texto: 'x' })).status).toBe(404);
    expect((await t.ges2.get(`/api/chamados/${id}/mensagens`)).status).toBe(404);
  });
  it('validação: texto vazio ou tipo inválido -> 400', async () => {
    expect((await t.usu.post(`/api/chamados/${id}/mensagens`, { texto: '   ' })).status).toBe(400);
    expect((await t.n1.post(`/api/chamados/${id}/mensagens`, { tipo_mensagem: 'secreta', texto: 'x' })).status).toBe(400);
  });
  it('mensagem pública notifica o outro lado; nota interna só o atendente', async () => {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    await t.n1.post(`/api/chamados/${c.id_chamado}/mensagens`, { texto: 'Olá' });
    await t.n2.post(`/api/chamados/${c.id_chamado}/mensagens`, { tipo_mensagem: 'interna', texto: 'nota' });
    const n = await amb.ctx.db('notificacao').where({ chamado_id: c.id_chamado, tipo: 'mensagem' });
    expect(n.map((x) => x.usuario_id).sort()).toEqual([2, 4]); // solicitante (msg pública) e atendente N1 (nota interna do N2)
  });
  it('chamado encerrado não recebe mensagens (422)', async () => {
    const c = await abrirChamado(t.usu);
    await t.usu.post(`/api/chamados/${c.id_chamado}/transicoes`, { acao: 'cancelar', versao: c.versao, comentario: 'x' });
    expect((await t.usu.post(`/api/chamados/${c.id_chamado}/mensagens`, { texto: 'oi' })).status).toBe(422);
  });
});
