import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Cliente, criarAmbiente, EMAILS, logado, SENHA, type Ambiente } from '../helpers/app';

let amb: Ambiente;
let adm: Cliente;
beforeAll(async () => { amb = await criarAmbiente(); adm = await logado(amb.app, EMAILS.ADM); });
afterAll(async () => { await amb.encerrar(); });

const dados = { nome_usuario: 'Maria Silva', email: 'Maria@hdti.test', matricula: '2001', telefone: '11988887777', perfil_acesso: 'USU', setor_id: 2 };

describe('usuários', () => {
  it('cria com senha provisória enviada por e-mail (não retornada) e obriga troca', async () => {
    const r = await adm.post('/api/usuarios', dados);
    expect(r.status).toBe(201);
    expect(r.body.email).toBe('maria@hdti.test');
    expect(r.body.trocar_senha).toBe(true);
    expect(JSON.stringify(r.body)).not.toMatch(/senha_hash|\$2b\$/);
    const msg = amb.mailer.ultimo()!;
    expect(msg.texto).toMatch(/senha provisória: \S+/);
    const prov = /senha provisória: (\S+)/.exec(msg.texto)![1];
    const c = new Cliente(amb.app);
    const l = await c.login('maria@hdti.test', prov);
    expect(l.status).toBe(200);
    expect(l.body.usuario.trocar_senha).toBe(true);
  });
  it('e-mail e matrícula duplicados -> 409 com campo', async () => {
    const a = await adm.post('/api/usuarios', { ...dados, matricula: '2002' });
    expect(a.status).toBe(409);
    expect(a.body.erro.campos.email).toBeDefined();
    const b = await adm.post('/api/usuarios', { ...dados, email: 'outra@hdti.test' });
    expect(b.status).toBe(409);
    expect(b.body.erro.campos.matricula).toBeDefined();
  });
  it('validações (§11.1): perfil, matrícula, e-mail, telefone, setor', async () => {
    const r = await adm.post('/api/usuarios', { nome_usuario: 'ab', email: 'x', matricula: '12a', telefone: '1', perfil_acesso: 'XX', setor_id: 0 });
    expect(r.status).toBe(400);
    expect(Object.keys(r.body.erro.campos).sort()).toEqual(['email', 'matricula', 'nome_usuario', 'perfil_acesso', 'setor_id', 'telefone']);
  });
  it('setor inativo ou inexistente é rejeitado', async () => {
    const r = await adm.post('/api/usuarios', { ...dados, email: 'z@hdti.test', matricula: '2003', setor_id: 999 });
    expect(r.status).toBe(400);
    expect(r.body.erro.campos.setor_id).toBeDefined();
  });
  it('edita com versão; versão antiga -> 409', async () => {
    const u = (await adm.post('/api/usuarios', { ...dados, email: 'edit@hdti.test', matricula: '2010' })).body;
    const ok = await adm.put(`/api/usuarios/${u.id_usuario}`, { ...dados, email: 'edit@hdti.test', matricula: '2010', nome_usuario: 'Maria Souza', versao: u.versao });
    expect(ok.status).toBe(200);
    expect(ok.body.versao).toBe(2);
    const velho = await adm.put(`/api/usuarios/${u.id_usuario}`, { ...dados, email: 'edit@hdti.test', matricula: '2010', versao: u.versao });
    expect(velho.status).toBe(409);
  });
  it('inativar mantém a linha, encerra sessões e impede login; ADM não inativa a si mesmo', async () => {
    const u = (await adm.post('/api/usuarios', { ...dados, email: 'sai@hdti.test', matricula: '2020' })).body;
    const prov = /senha provisória: (\S+)/.exec(amb.mailer.ultimo()!.texto)![1];
    const c = new Cliente(amb.app);
    await c.login('sai@hdti.test', prov);
    expect((await adm.patch(`/api/usuarios/${u.id_usuario}/status`, { status: 'INATIVO' })).status).toBe(200);
    expect((await c.get('/api/me')).status).toBe(401);
    expect((await new Cliente(amb.app).login('sai@hdti.test', prov)).status).toBe(401);
    expect((await amb.ctx.db('usuario').where({ id_usuario: u.id_usuario }).first()).status_usuario).toBe('INATIVO');
    const eu = (await amb.ctx.db('usuario').where({ matricula: '1001' }).first()).id_usuario;
    expect((await adm.patch(`/api/usuarios/${eu}/status`, { status: 'INATIVO' })).status).toBe(400);
  });
  it('redefinir senha: exige versão, troca a senha, invalida sessões e notifica por e-mail', async () => {
    const alvo = await amb.ctx.db('usuario').where({ matricula: '1003' }).first();
    expect((await adm.post(`/api/usuarios/${alvo.id_usuario}/redefinir-senha`, {})).status).toBe(400);
    expect((await adm.post(`/api/usuarios/${alvo.id_usuario}/redefinir-senha`, { versao: alvo.versao + 5 })).status).toBe(409);
    const c = await logado(amb.app, EMAILS.USU2);
    expect((await adm.post(`/api/usuarios/${alvo.id_usuario}/redefinir-senha`, { versao: alvo.versao })).status).toBe(204);
    expect((await c.get('/api/me')).status).toBe(401);
    expect((await new Cliente(amb.app).login(EMAILS.USU2, SENHA)).status).toBe(401);
    const prov = /senha provisória: (\S+)/.exec(amb.mailer.ultimo()!.texto)![1];
    expect((await new Cliente(amb.app).login(EMAILS.USU2, prov)).status).toBe(200);
    // mesma versão de novo -> 409 (versão avançou)
    expect((await adm.post(`/api/usuarios/${alvo.id_usuario}/redefinir-senha`, { versao: alvo.versao })).status).toBe(409);
  });
  it('lista paginada com filtros', async () => {
    const r = await adm.get('/api/usuarios?perfil=GES&tamanho=1');
    expect(r.status).toBe(200);
    expect(r.body.total).toBe(2);
    expect(r.body.itens.length).toBe(1);
  });
});
