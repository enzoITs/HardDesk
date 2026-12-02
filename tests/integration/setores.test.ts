import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, EMAILS, logado, type Ambiente, type Cliente } from '../helpers/app';

let amb: Ambiente;
let adm: Cliente;
beforeAll(async () => { amb = await criarAmbiente(); adm = await logado(amb.app, EMAILS.ADM); });
afterAll(async () => { await amb.encerrar(); });

const novo = { nome_setor: 'Recursos Humanos', sigla_setor: 'rh', filial: 'Matriz' };

describe('setores', () => {
  it('cria com sigla em maiúsculas e devolve versao 1', async () => {
    const r = await adm.post('/api/setores', novo);
    expect(r.status).toBe(201);
    expect(r.body.sigla_setor).toBe('RH');
    expect(r.body.versao).toBe(1);
  });
  it('sigla duplicada (mesmo em minúsculas) -> 409 com campo', async () => {
    const r = await adm.post('/api/setores', { ...novo, nome_setor: 'Outro' });
    expect(r.status).toBe(409);
    expect(r.body.erro.campos.sigla_setor).toBeDefined();
  });
  it('validação: campos obrigatórios e sigla inválida -> 400 com campos', async () => {
    const r = await adm.post('/api/setores', { nome_setor: '', sigla_setor: 'a b', filial: '' });
    expect(r.status).toBe(400);
    expect(Object.keys(r.body.erro.campos).sort()).toEqual(['filial', 'nome_setor', 'sigla_setor']);
  });
  it('edita; versão antiga -> 409', async () => {
    const s = (await adm.post('/api/setores', { nome_setor: 'Logística', sigla_setor: 'LOG', filial: 'Matriz' })).body;
    const ok = await adm.put(`/api/setores/${s.id_setor}`, { nome_setor: 'Logística 2', sigla_setor: 'LOG', filial: 'Matriz', versao: s.versao });
    expect(ok.status).toBe(200);
    expect(ok.body.versao).toBe(2);
    const velho = await adm.put(`/api/setores/${s.id_setor}`, { nome_setor: 'Xx', sigla_setor: 'LOG', filial: 'Matriz', versao: s.versao });
    expect(velho.status).toBe(409);
  });
  it('inexistente -> 404', async () => {
    expect((await adm.get('/api/setores/9999')).status).toBe(404);
  });
  it('lista paginada com filtro de status e busca', async () => {
    const r = await adm.get('/api/setores?pagina=1&tamanho=2&busca=logística');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ pagina: 1, tamanho: 2 });
    expect(r.body.itens.length).toBe(1);
    expect(r.body.total).toBe(1);
    expect((await adm.get('/api/setores?status=XX')).status).toBe(400);
  });
});

describe('exclusão lógica (RNF06)', () => {
  it('inativar setor mantém a linha no banco', async () => {
    const s = (await adm.post('/api/setores', { nome_setor: 'Jurídico', sigla_setor: 'JUR', filial: 'Matriz' })).body;
    const r = await adm.patch(`/api/setores/${s.id_setor}/status`, { status: 'INATIVO' });
    expect(r.status).toBe(200);
    const linha = await amb.ctx.db('setor').where({ id_setor: s.id_setor }).first();
    expect(linha.status_setor).toBe('INATIVO');
    expect((await adm.get(`/api/setores/${s.id_setor}`)).status).toBe(200);
  });
  it('não existe rota DELETE', async () => {
    expect((await adm.req('delete', '/api/setores/1')).status).toBe(404);
    expect((await adm.req('delete', '/api/usuarios/1')).status).toBe(404);
  });
});
