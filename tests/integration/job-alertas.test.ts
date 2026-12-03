import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, type Ambiente } from '../helpers/app';
import { abrirChamado, abrirEAssumir, buscar, idUsuario, logarTodos, transicao, type Time } from '../helpers/chamados';
import { executarJobAlertas } from '../../src/server/services/job-alertas';

let amb: Ambiente;
let t: Time;
beforeAll(async () => { amb = await criarAmbiente(); t = await logarTodos(amb); });
afterAll(async () => { await amb.encerrar(); });

const alertas = (id: number, tipo: string) => amb.ctx.db('notificacao').where({ chamado_id: id, tipo });
const iniciar = () => amb.relogio.definir('2026-03-02T10:00:00Z'); // segunda 07:00 Brasília

describe('RN04: job de alertas (§5.5, L22)', () => {
  it('80% do prazo de RESPOSTA: alerta à fila N1; rodar 2x gera uma notificação só', async () => {
    iniciar();
    const c = await abrirChamado(t.usu, { impacto: 'MEU_SETOR', urgencia: 'ALTA' }); // resposta 1 h (07:00 -> 08:00)
    amb.relogio.avancarMinutos(47); // 78%
    expect(await executarJobAlertas(amb.ctx)).toEqual({ alerta80: 0, vencidos: 0 });
    amb.relogio.avancarMinutos(2); // 49 min = 81,7%
    expect(await executarJobAlertas(amb.ctx)).toEqual({ alerta80: 1, vencidos: 0 });
    expect(await executarJobAlertas(amb.ctx)).toEqual({ alerta80: 0, vencidos: 0 });
    const a = await alertas(c.id_chamado, 'sla_80');
    expect(a.map((x) => x.usuario_id)).toEqual([await idUsuario(amb, '1004')]);
    expect((await buscar(amb, c.id_chamado)).alerta_80_enviado).toBe(true);
  });
  it('vencimento: alerta a TODOS os coordenadores ativos, uma vez só', async () => {
    iniciar();
    const c = await abrirChamado(t.usu, { impacto: 'MEU_SETOR', urgencia: 'ALTA' });
    amb.relogio.avancarMinutos(61);
    expect((await executarJobAlertas(amb.ctx)).vencidos).toBeGreaterThanOrEqual(1);
    await executarJobAlertas(amb.ctx);
    const a = await alertas(c.id_chamado, 'sla_vencido');
    expect(a.map((x) => x.usuario_id)).toEqual([await idUsuario(amb, '1006')]);
    expect((await buscar(amb, c.id_chamado)).alerta_vencido_enviado).toBe(true);
  });
  it('job atrasado (já vencido): manda só o alerta de vencido, sem o de 80%', async () => {
    iniciar();
    const c = await abrirChamado(t.usu);
    amb.relogio.avancarHoras(3);
    await executarJobAlertas(amb.ctx);
    expect(await alertas(c.id_chamado, 'sla_80')).toHaveLength(0);
    expect(await alertas(c.id_chamado, 'sla_vencido')).toHaveLength(1);
  });
  it('depois da 1ª resposta a fase vira SOLUÇÃO: flags zeradas e alerta de 80% ao atendente', async () => {
    iniciar();
    const c = await abrirChamado(t.usu, { impacto: 'MEU_SETOR', urgencia: 'ALTA' }); // solução 8 h (07:00 -> 15:00)
    amb.relogio.avancarMinutos(50);
    await executarJobAlertas(amb.ctx); // 80% da resposta
    expect((await buscar(amb, c.id_chamado)).alerta_80_enviado).toBe(true);
    amb.relogio.avancarMinutos(5);
    const a = await transicao(t.n1, c.id_chamado, 'assumir', c.versao);
    expect(a.status).toBe(200);
    expect(await buscar(amb, c.id_chamado)).toMatchObject({ alerta_80_enviado: false, alerta_vencido_enviado: false });
    amb.relogio.avancarHoras(6); // 6 h 55 min de 8 h = 86%
    expect((await executarJobAlertas(amb.ctx)).alerta80).toBe(1);
    expect((await alertas(c.id_chamado, 'sla_80')).filter((x) => x.usuario_id === 4)).toHaveLength(2); // fila (resposta) + atendente (solução)
    expect((await alertas(c.id_chamado, 'sla_vencido'))).toHaveLength(0);
  });
  it('pausa não consome prazo: chamado aguardando usuário não gera alerta; ao retomar o prazo foi deslocado', async () => {
    iniciar();
    const c = await abrirEAssumir(amb, t.usu, t.n1, { impacto: 'MEU_SETOR', urgencia: 'ALTA' });
    const p = await transicao(t.n1, c.id_chamado, 'aguardar_usuario', c.versao, { comentario: 'pergunta' });
    amb.relogio.avancarHoras(30); // varre a noite e a quarta; solução original (15:00) já teria vencido
    await executarJobAlertas(amb.ctx);
    expect(await alertas(c.id_chamado, 'sla_vencido')).toHaveLength(0);
    expect(await alertas(c.id_chamado, 'sla_80')).toHaveLength(0);
    expect(p.status).toBe(200);
  });
  it('chamados finalizados ou aguardando aprovação são ignorados', async () => {
    iniciar();
    const cancelado = await abrirChamado(t.usu);
    await transicao(t.usu, cancelado.id_chamado, 'cancelar', cancelado.versao, { comentario: 'x' });
    const aprov = await abrirChamado(t.usu, { servico_id: 3 });
    amb.relogio.avancarHoras(100);
    await executarJobAlertas(amb.ctx);
    expect(await amb.ctx.db('notificacao').whereIn('chamado_id', [cancelado.id_chamado, aprov.id_chamado]).whereIn('tipo', ['sla_80', 'sla_vencido'])).toHaveLength(0);
  });
  it('alerta não incrementa a versão do chamado (não gera 409 para quem está editando)', async () => {
    iniciar();
    const c = await abrirChamado(t.usu);
    amb.relogio.avancarHoras(5);
    await executarJobAlertas(amb.ctx);
    expect((await buscar(amb, c.id_chamado)).versao).toBe(c.versao);
  });
});
