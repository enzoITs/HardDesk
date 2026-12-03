import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, EMAILS, logado, type Ambiente } from '../helpers/app';
import { abrirChamado, abrirEAssumir, idUsuario, logarTodos, transicao, type Time } from '../helpers/chamados';

let amb: Ambiente;
let t: Time;
beforeAll(async () => { amb = await criarAmbiente(); t = await logarTodos(amb); });
afterAll(async () => { await amb.encerrar(); });

describe('concorrência (§5.6, §11.2)', () => {
  it('dois assumir simultâneos com a mesma versão: um 200 e um 409', async () => {
    const outroN1 = await logado(amb.app, EMAILS.N2);
    for (let i = 0; i < 5; i++) {
      const c = await abrirChamado(t.usu);
      const [a, b] = await Promise.all([transicao(t.n1, c.id_chamado, 'assumir', c.versao), transicao(outroN1, c.id_chamado, 'assumir', c.versao)]);
      expect([a.status, b.status].sort()).toEqual([200, 409]);
      const perdedor = a.status === 409 ? a : b;
      expect(perdedor.body.erro.mensagem).toMatch(/foi alterado por outra pessoa, atualize a tela/i);
      const h = await amb.ctx.db('chamado_historico').where({ chamado_id: c.id_chamado, acao: 'assumir' });
      expect(h).toHaveLength(1);
    }
  });
  it('mesmo para escalar e redistribuir', async () => {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    const dados = { motivo: 'm', testes_realizados: 't' };
    const [a, b] = await Promise.all([
      transicao(t.n1, c.id_chamado, 'escalar', c.versao, { dados }),
      transicao(t.coo, c.id_chamado, 'redistribuir', c.versao, { dados: { atendente_id: await idUsuario(amb, '1005') } }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
  });
  it('quem tenta com versão defasada recebe 409 mesmo depois do outro terminar', async () => {
    const c = await abrirChamado(t.usu);
    expect((await transicao(t.n1, c.id_chamado, 'assumir', c.versao)).status).toBe(200);
    expect((await transicao(t.n2, c.id_chamado, 'assumir', c.versao)).status).toBe(409);
  });
});
