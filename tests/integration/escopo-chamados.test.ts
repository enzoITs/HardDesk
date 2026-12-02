import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, EMAILS, logado, PERFIS_TODOS, type Ambiente, type Cliente } from '../helpers/app';
import { abrirChamado } from '../helpers/chamados';

let amb: Ambiente;
let usu: Cliente, usu2: Cliente, ges: Cliente, ges2: Cliente;
let doUsu: number, doUsu2: number;
beforeAll(async () => {
  amb = await criarAmbiente();
  [usu, usu2, ges, ges2] = await Promise.all([EMAILS.USU, EMAILS.USU2, EMAILS.GES, EMAILS.GES2].map((e) => logado(amb.app, e)));
  doUsu = (await abrirChamado(usu)).id_chamado;
  doUsu2 = (await abrirChamado(usu2)).id_chamado;
});
afterAll(async () => { await amb.encerrar(); });

const ids = (r: { body: { itens: { id_chamado: number }[] } }) => r.body.itens.map((x) => x.id_chamado);

describe('visibilidade de chamados (RN07/RN11, §5.10)', () => {
  it('USU vê só os próprios na lista e no detalhe; o de outro é 404 (L32)', async () => {
    expect(ids(await usu.get('/api/chamados'))).toEqual([doUsu]);
    expect((await usu.get(`/api/chamados/${doUsu}`)).status).toBe(200);
    expect((await usu.get(`/api/chamados/${doUsu2}`)).status).toBe(404);
    expect((await usu2.get(`/api/chamados/${doUsu}`)).status).toBe(404);
  });
  it('GES vê o seu setor e não o outro', async () => {
    expect(ids(await ges.get('/api/chamados'))).toEqual([doUsu]);
    expect(ids(await ges2.get('/api/chamados'))).toEqual([doUsu2]);
    expect((await ges.get(`/api/chamados/${doUsu2}`)).status).toBe(404);
    expect((await ges2.get(`/api/chamados/${doUsu}`)).status).toBe(404);
  });
  it('N1, N2 e COO veem todos', async () => {
    for (const e of [EMAILS.N1, EMAILS.N2, EMAILS.COO]) {
      const c = await logado(amb.app, e);
      expect(ids(await c.get('/api/chamados')).sort()).toEqual([doUsu, doUsu2].sort());
      expect((await c.get(`/api/chamados/${doUsu2}`)).status).toBe(200);
    }
  });
  it('ADM vê só os próprios chamados (L17, menor privilégio)', async () => {
    const adm = await logado(amb.app, EMAILS.ADM);
    expect(ids(await adm.get('/api/chamados'))).toEqual([]);
    expect((await adm.get(`/api/chamados/${doUsu}`)).status).toBe(404);
    const proprio = await abrirChamado(adm);
    expect(ids(await adm.get('/api/chamados'))).toEqual([proprio.id_chamado]);
  });
  it('filtros e busca não furam o escopo', async () => {
    expect(ids(await usu.get(`/api/chamados?busca=${encodeURIComponent('CH-2026')}&tamanho=100`))).toEqual([doUsu]);
    expect((await usu.get('/api/chamados?status=NOVO')).body.total).toBe(1);
    expect((await usu2.get('/api/chamados?prioridade=BAIXA')).body.total).toBe(0);
  });
  it('transição em chamado fora do escopo é 404, não 403', async () => {
    const r = await usu.post(`/api/chamados/${doUsu2}/transicoes`, { acao: 'cancelar', versao: 1, comentario: 'x' });
    expect(r.status).toBe(404);
    const r2 = await ges2.post(`/api/chamados/${doUsu}/transicoes`, { acao: 'aprovar', versao: 1 });
    expect(r2.status).toBe(404);
  });
  it('total da lista respeita o escopo e a paginação', async () => {
    for (let i = 0; i < 4; i++) await abrirChamado(usu);
    const r = await usu.get('/api/chamados?tamanho=2&pagina=2');
    expect(r.body).toMatchObject({ total: 5, pagina: 2, tamanho: 2 });
    expect(r.body.itens).toHaveLength(2);
  });
  it('todos os 6 perfis autenticados listam sem erro', async () => {
    for (const p of PERFIS_TODOS) {
      const c = await logado(amb.app, { ADM: EMAILS.ADM, USU: EMAILS.USU, N1: EMAILS.N1, N2: EMAILS.N2, COO: EMAILS.COO, GES: EMAILS.GES }[p]);
      expect((await c.get('/api/chamados')).status).toBe(200);
    }
  });
});
