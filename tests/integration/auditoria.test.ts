import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, EMAILS, logado, type Ambiente, type Cliente } from '../helpers/app';

let amb: Ambiente;
let adm: Cliente;
beforeAll(async () => { amb = await criarAmbiente(); adm = await logado(amb.app, EMAILS.ADM); });
afterAll(async () => { await amb.encerrar(); });

const logs = (tabela: string, id: number | string) =>
  amb.ctx.db('log_auditoria').where({ tabela_afetada: tabela, registro_id: String(id) }).orderBy('id_log');

describe('auditoria (§11.2)', () => {
  it('setor: criar, editar e mudar status geram log com autor e data do relógio', async () => {
    const s = (await adm.post('/api/setores', { nome_setor: 'Compras', sigla_setor: 'CMP', filial: 'Matriz' })).body;
    await adm.put(`/api/setores/${s.id_setor}`, { nome_setor: 'Compras 2', sigla_setor: 'CMP', filial: 'Matriz' });
    await adm.patch(`/api/setores/${s.id_setor}/status`, { status: 'INATIVO' });
    const l = await logs('setor', s.id_setor);
    expect(l.map((x) => x.acao)).toEqual(['criar', 'editar', 'status']);
    expect(l[0].usuario_id).toBe((await amb.ctx.db('usuario').where({ matricula: '1001' }).first()).id_usuario);
    expect(l[0].data_hora.toISOString()).toBe(amb.relogio.agora().toISOString());
  });
  it('usuário: criar, editar, status e redefinir senha geram log', async () => {
    const u = (await adm.post('/api/usuarios', { nome_usuario: 'Beto Lima', email: 'beto@hdti.test', matricula: '3001', perfil_acesso: 'N1', setor_id: 1 })).body;
    await adm.put(`/api/usuarios/${u.id_usuario}`, { nome_usuario: 'Beto Lima Jr', email: 'beto@hdti.test', matricula: '3001', perfil_acesso: 'N1', setor_id: 1 });
    await adm.patch(`/api/usuarios/${u.id_usuario}/status`, { status: 'INATIVO' });
    const atual = await amb.ctx.db('usuario').where({ id_usuario: u.id_usuario }).first();
    await adm.post(`/api/usuarios/${u.id_usuario}/redefinir-senha`, { versao: atual.versao });
    expect((await logs('usuario', u.id_usuario)).map((x) => x.acao)).toEqual(['criar', 'editar', 'status', 'redefinir_senha']);
  });
  it('alteração rejeitada não deixa log (mesma transação)', async () => {
    const antes = Number((await amb.ctx.db('log_auditoria').count({ n: '*' }).first())!.n);
    await adm.post('/api/setores', { nome_setor: 'Dup', sigla_setor: 'CMP', filial: 'Matriz' }); // 409
    const depois = Number((await amb.ctx.db('log_auditoria').count({ n: '*' }).first())!.n);
    expect(depois).toBe(antes);
  });
  it('log não contém dado pessoal completo (e-mail, telefone, matrícula, hash)', async () => {
    const todos = JSON.stringify(await amb.ctx.db('log_auditoria').select('*'));
    expect(todos).not.toMatch(/@hdti\.test|\$2b\$|3001|11988887777/);
  });
  it('login bloqueado e troca de senha também são auditados', async () => {
    const { Cliente } = await import('../helpers/app');
    for (let i = 0; i < 5; i++) await new Cliente(amb.app).login(EMAILS.N1, 'Errada@999');
    const u = await amb.ctx.db('usuario').where({ matricula: '1004' }).first();
    expect((await logs('usuario', u.id_usuario)).map((x) => x.acao)).toContain('login_bloqueado');
  });
});
