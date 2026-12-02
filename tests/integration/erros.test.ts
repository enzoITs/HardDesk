import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Cliente, criarAmbiente, EMAILS, logado, type Ambiente } from '../helpers/app';

let amb: Ambiente;
beforeAll(async () => { amb = await criarAmbiente(); });
afterAll(async () => { await amb.encerrar(); });

describe('formato de erro e códigos HTTP (§8)', () => {
  it('400: { erro: { codigo, mensagem, campos } }', async () => {
    const c = await logado(amb.app, EMAILS.ADM);
    const r = await c.post('/api/setores', { nome_setor: '', sigla_setor: '', filial: '' });
    expect(r.status).toBe(400);
    expect(r.body.erro.codigo).toBe('VALIDACAO');
    expect(typeof r.body.erro.mensagem).toBe('string');
    expect(typeof r.body.erro.campos).toBe('object');
  });
  it('401, 403, 404, 409', async () => {
    const anon = await new Cliente(amb.app).iniciar();
    expect((await anon.get('/api/setores')).body.erro.codigo).toBe('NAO_AUTENTICADO');
    const usu = await logado(amb.app, EMAILS.USU);
    expect((await usu.get('/api/setores')).body.erro.codigo).toBe('SEM_PERMISSAO');
    const adm = await logado(amb.app, EMAILS.ADM);
    expect((await adm.get('/api/setores/9999')).body.erro.codigo).toBe('NAO_ENCONTRADO');
    expect((await adm.get('/api/rota-inexistente')).status).toBe(404);
    const dup = await adm.post('/api/setores', { nome_setor: 'TI 2', sigla_setor: 'TI', filial: 'Matriz' });
    expect(dup.status).toBe(409);
    expect(dup.body.erro.codigo).toBe('DUPLICIDADE');
  });
  it('JSON malformado -> 400, id inválido -> 400, sem vazar detalhes internos', async () => {
    const adm = await logado(amb.app, EMAILS.ADM);
    const r = await adm.agent.post('/api/setores').set('X-CSRF-Token', adm.csrf).set('Content-Type', 'application/json').send('{ruim');
    expect(r.status).toBe(400);
    expect((await adm.get('/api/setores/abc')).status).toBe(400);
    expect(JSON.stringify(r.body)).not.toMatch(/stack|at \w+/);
  });
});
