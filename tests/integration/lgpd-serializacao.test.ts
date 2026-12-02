import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, EMAILS, logado, type Ambiente } from '../helpers/app';
import { usuarioParaApi } from '../../src/server/services/serializacao';

let amb: Ambiente;
beforeAll(async () => { amb = await criarAmbiente(); });
afterAll(async () => { await amb.encerrar(); });

describe('RNF08: exposição mínima', () => {
  it('nenhuma rota de usuário devolve senha_hash', async () => {
    const adm = await logado(amb.app, EMAILS.ADM);
    const r = await adm.get('/api/usuarios?tamanho=100');
    expect(JSON.stringify(r.body)).not.toMatch(/senha_hash|\$2b\$/);
    const um = await adm.get('/api/usuarios/1');
    expect(JSON.stringify(um.body)).not.toMatch(/senha_hash|\$2b\$/);
  });
  it('/api/me não expõe e-mail, telefone nem matrícula', async () => {
    const c = await logado(amb.app, EMAILS.USU);
    const r = await c.get('/api/me');
    expect(Object.keys(r.body.usuario).sort()).toEqual(['filial', 'id', 'nome', 'perfil', 'setor_id', 'trocar_senha']);
  });
  it('serialização: ADM e o próprio veem contato; terceiros só o mínimo', async () => {
    const u = await amb.ctx.db('usuario').where({ matricula: '1002' }).first();
    const adm = usuarioParaApi(u, { id: 1, perfil: 'ADM' });
    const proprio = usuarioParaApi(u, { id: u.id_usuario, perfil: 'USU' });
    const outro = usuarioParaApi(u, { id: 999, perfil: 'N1' });
    expect(adm).toHaveProperty('email');
    expect(proprio).toHaveProperty('telefone');
    expect(outro).not.toHaveProperty('email');
    expect(outro).not.toHaveProperty('telefone');
    expect(outro).not.toHaveProperty('matricula');
    for (const x of [adm, proprio, outro]) expect(x).not.toHaveProperty('senha_hash');
  });
  it('log do servidor não imprime e-mail completo (e-mail simulado mascara destinatário)', async () => {
    const spy: string[] = [];
    const orig = console.log;
    console.log = (...a: unknown[]) => { spy.push(a.join(' ')); };
    const { MailerConsole } = await import('../../src/server/lib/email');
    await new MailerConsole().enviar({ para: 'maria.silva@empresa.com.br', assunto: 'x', texto: 'y' });
    console.log = orig;
    expect(spy.join('\n')).not.toContain('maria.silva@empresa.com.br');
  });
});
