import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, EMAILS, logado, type Ambiente, type Cliente } from '../helpers/app';

let amb: Ambiente;
let coo: Cliente;
beforeAll(async () => { amb = await criarAmbiente(); coo = await logado(amb.app, EMAILS.COO); });
afterAll(async () => { await amb.encerrar(); });

const base = { categoria: 'Software', subcategoria: 'Licença Office', descricao: 'Pedido de licença', sla_proprio: false, exige_aprovacao: true };

describe('catálogo de serviços (RNF06)', () => {
  it('cria serviço sem SLA próprio, descartando valores de SLA enviados', async () => {
    const r = await coo.post('/api/servicos', { ...base, sla_resposta_horas: 1, sla_solucao_horas: 2 });
    expect(r.status).toBe(201);
    expect(r.body.sla_resposta_horas).toBeNull();
    expect(r.body.exige_aprovacao).toBe(true);
  });
  it('(categoria, subcategoria) duplicada -> 409', async () => {
    const r = await coo.post('/api/servicos', base);
    expect(r.status).toBe(409);
    expect(r.body.erro.campos.subcategoria).toBeDefined();
  });
  it('mesma subcategoria em outra categoria é permitida (L09)', async () => {
    expect((await coo.post('/api/servicos', { ...base, categoria: 'Outra' })).status).toBe(201);
  });
  it('sla_proprio exige os dois SLAs e solução > resposta', async () => {
    const a = await coo.post('/api/servicos', { ...base, subcategoria: 'S1', sla_proprio: true });
    expect(a.status).toBe(400);
    expect(Object.keys(a.body.erro.campos).sort()).toEqual(['sla_resposta_horas', 'sla_solucao_horas']);
    const b = await coo.post('/api/servicos', { ...base, subcategoria: 'S2', sla_proprio: true, sla_resposta_horas: 2, sla_solucao_horas: 2 });
    expect(b.status).toBe(400);
    expect(b.body.erro.campos.sla_solucao_horas).toMatch(/maior/);
    const c = await coo.post('/api/servicos', { ...base, subcategoria: 'S3', sla_proprio: true, sla_resposta_horas: 0.5, sla_solucao_horas: 3 });
    expect(c.status).toBe(201);
    expect(c.body.sla_resposta_horas).toBe(0.5);
  });
  it('rejeita horas <= 0, texto e mais de 2 casas decimais', async () => {
    for (const v of [0, -1, 'abc', 1.234]) {
      const r = await coo.post('/api/servicos', { ...base, subcategoria: 'S4', sla_proprio: true, sla_resposta_horas: v, sla_solucao_horas: 50 });
      expect(r.status).toBe(400);
    }
  });
  it('campos obrigatórios e tamanhos', async () => {
    const r = await coo.post('/api/servicos', { categoria: '', subcategoria: 'x'.repeat(81) });
    expect(r.status).toBe(400);
    expect(Object.keys(r.body.erro.campos).sort()).toEqual(['categoria', 'subcategoria']);
  });
  it('edita com versão; versão antiga -> 409; auditoria gerada', async () => {
    const s = (await coo.post('/api/servicos', { ...base, categoria: 'Rede', subcategoria: 'Wi-Fi' })).body;
    const ok = await coo.put(`/api/servicos/${s.id_servico}`, { ...base, categoria: 'Rede', subcategoria: 'Wi-Fi corporativo', versao: s.versao });
    expect(ok.status).toBe(200);
    expect((await coo.put(`/api/servicos/${s.id_servico}`, { ...base, categoria: 'Rede', subcategoria: 'Wi-Fi', versao: s.versao })).status).toBe(409);
    const logs = await amb.ctx.db('log_auditoria').where({ tabela_afetada: 'servico_catalogo', registro_id: String(s.id_servico) });
    expect(logs.map((l) => l.acao)).toEqual(['criar', 'editar']);
  });
  it('inativar mantém a linha; só ADM/COO veem inativos; USU lista só ativos', async () => {
    const s = (await coo.post('/api/servicos', { ...base, categoria: 'Telefonia', subcategoria: 'Ramal' })).body;
    expect((await coo.patch(`/api/servicos/${s.id_servico}/status`, { status: 'INATIVO' })).status).toBe(200);
    expect((await amb.ctx.db('servico_catalogo').where({ id_servico: s.id_servico }).first()).status_servico).toBe('INATIVO');
    const usu = await logado(amb.app, EMAILS.USU);
    const lista = await usu.get('/api/servicos?tamanho=100');
    expect(lista.body.itens.every((x: { status_servico: string }) => x.status_servico === 'ATIVO')).toBe(true);
    expect((await usu.get(`/api/servicos/${s.id_servico}`)).status).toBe(404);
    expect((await coo.get(`/api/servicos/${s.id_servico}`)).status).toBe(200);
    const cooInativos = await coo.get('/api/servicos?status=INATIVO');
    expect(cooInativos.body.itens.some((x: { id_servico: number }) => x.id_servico === s.id_servico)).toBe(true);
  });
  it('filtro por categoria e busca', async () => {
    const r = await coo.get('/api/servicos?categoria=Hardware');
    expect(r.body.itens.length).toBe(2);
    expect((await coo.get('/api/servicos?busca=vpn')).body.total).toBe(1);
  });
});
