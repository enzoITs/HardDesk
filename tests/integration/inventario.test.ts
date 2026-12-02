import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, EMAILS, logado, type Ambiente, type Cliente } from '../helpers/app';

let amb: Ambiente;
let n1: Cliente;
beforeAll(async () => { amb = await criarAmbiente(); n1 = await logado(amb.app, EMAILS.N1); });
afterAll(async () => { await amb.encerrar(); });

const base = { numero_patrimonio: 'PAT-0100', numero_serie: 'SN-100', tipo_ativo: 'Notebook', descricao: 'Novo', setor_id: 2, responsavel_id: 2, data_aquisicao: '2025-01-10', data_fim_garantia: '2028-01-10' };

describe('inventário de ativos', () => {
  it('cria ativo; datas voltam como aaaa-mm-dd', async () => {
    const r = await n1.post('/api/ativos', base);
    expect(r.status).toBe(201);
    expect(r.body.data_aquisicao).toBe('2025-01-10');
  });
  it('patrimônio e série únicos -> 409', async () => {
    const a = await n1.post('/api/ativos', { ...base, numero_serie: 'OUTRA' });
    expect(a.status).toBe(409);
    expect(a.body.erro.campos.numero_patrimonio).toBeDefined();
    const b = await n1.post('/api/ativos', { ...base, numero_patrimonio: 'PAT-0101' });
    expect(b.status).toBe(409);
    expect(b.body.erro.campos.numero_serie).toBeDefined();
  });
  it('garantia deve ser posterior à aquisição; datas inválidas rejeitadas', async () => {
    const a = await n1.post('/api/ativos', { ...base, numero_patrimonio: 'PT-1', numero_serie: 'S1', data_fim_garantia: '2025-01-10' });
    expect(a.status).toBe(400);
    expect(a.body.erro.campos.data_fim_garantia).toBeDefined();
    const b = await n1.post('/api/ativos', { ...base, numero_patrimonio: 'PT-2', numero_serie: 'S2', data_aquisicao: '2025-02-31' });
    expect(b.status).toBe(400);
    expect(b.body.erro.campos.data_aquisicao).toBeDefined();
  });
  it('setor/responsável inexistente ou inativo -> 400', async () => {
    const a = await n1.post('/api/ativos', { ...base, numero_patrimonio: 'PT-3', numero_serie: 'S3', setor_id: 99, responsavel_id: 99 });
    expect(a.status).toBe(400);
    expect(Object.keys(a.body.erro.campos).sort()).toEqual(['responsavel_id', 'setor_id']);
  });
  it('transferir muda setor/responsável e audita de-para', async () => {
    const a = (await n1.post('/api/ativos', { ...base, numero_patrimonio: 'PT-4', numero_serie: 'S4' })).body;
    const r = await n1.post(`/api/ativos/${a.id_ativo}/transferir`, { setor_id: 3, responsavel_id: 3, versao: a.versao });
    expect(r.status).toBe(200);
    expect(r.body.setor_id).toBe(3);
    const log = await amb.ctx.db('log_auditoria').where({ tabela_afetada: 'ativo_ti', registro_id: String(a.id_ativo), acao: 'transferir' }).first();
    expect(log.detalhes).toEqual({ de: { setor_id: 2, responsavel_id: 2 }, para: { setor_id: 3, responsavel_id: 3 } });
    expect((await n1.post(`/api/ativos/${a.id_ativo}/transferir`, { setor_id: 1, versao: a.versao })).status).toBe(409);
  });
  it('inativar mantém a linha e bloqueia transferência', async () => {
    const a = (await n1.post('/api/ativos', { ...base, numero_patrimonio: 'PT-5', numero_serie: 'S5' })).body;
    expect((await n1.patch(`/api/ativos/${a.id_ativo}/status`, { status: 'INATIVO' })).status).toBe(200);
    expect((await amb.ctx.db('ativo_ti').where({ id_ativo: a.id_ativo }).first()).status_ativo).toBe('INATIVO');
    expect((await n1.post(`/api/ativos/${a.id_ativo}/transferir`, { setor_id: 1 })).status).toBe(400);
  });
  it('edita com versão', async () => {
    const a = (await n1.post('/api/ativos', { ...base, numero_patrimonio: 'PT-6', numero_serie: 'S6' })).body;
    const ok = await n1.put(`/api/ativos/${a.id_ativo}`, { ...base, numero_patrimonio: 'PT-6', numero_serie: 'S6', descricao: 'Editado', versao: a.versao });
    expect(ok.status).toBe(200);
    expect((await n1.put(`/api/ativos/${a.id_ativo}`, { ...base, numero_patrimonio: 'PT-6', numero_serie: 'S6', versao: a.versao })).status).toBe(409);
  });
  it('lista com busca e filtro de setor', async () => {
    expect((await n1.get('/api/ativos?busca=pat-0001')).body.total).toBe(1);
    expect((await n1.get('/api/ativos?setor_id=3')).body.itens.every((x: { setor_id: number }) => x.setor_id === 3)).toBe(true);
  });
});
