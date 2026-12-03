import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, type Ambiente } from '../helpers/app';
import { abrirEAssumir, buscar, logarTodos, transicao, type Time } from '../helpers/chamados';
import { executarJobFechamento } from '../../src/server/services/job-fechamento';

let amb: Ambiente;
let t: Time;
beforeAll(async () => { amb = await criarAmbiente(); t = await logarTodos(amb); });
afterAll(async () => { await amb.encerrar(); });

const DADOS = { solucao: 'ok', causa: 'ok', tempo_gasto_minutos: 5 };
const segunda7h = () => amb.relogio.definir('2026-03-02T10:00:00Z');

async function resolver() {
  const c = await abrirEAssumir(amb, t.usu, t.n1);
  const r = await transicao(t.n1, c.id_chamado, 'resolver', c.versao, { dados: DADOS });
  return { id: c.id_chamado, versao: r.body.chamado.versao as number };
}

describe('RN08/RF16: fechamento automático em 72 h (corridas)', () => {
  it('71h59 nada acontece; com 72 h fecha com fechado_automaticamente = true; 2ª execução não altera', async () => {
    segunda7h();
    const { id } = await resolver();
    amb.relogio.avancarMinutos(71 * 60 + 59);
    expect(await executarJobFechamento(amb.ctx)).toEqual({ fechados: 0, resolvidos: 0 });
    expect((await buscar(amb, id)).status_chamado).toBe('RESOLVIDO');
    amb.relogio.avancarMinutos(1);
    expect(await executarJobFechamento(amb.ctx)).toEqual({ fechados: 1, resolvidos: 0 });
    const l = await buscar(amb, id);
    expect(l).toMatchObject({ status_chamado: 'FECHADO', fechado_automaticamente: true });
    expect(l.data_fechamento.toISOString()).toBe(amb.relogio.agora().toISOString());
    const versaoAntes = l.versao;
    expect(await executarJobFechamento(amb.ctx)).toEqual({ fechados: 0, resolvidos: 0 });
    expect((await buscar(amb, id)).versao).toBe(versaoAntes);
    const h = await amb.ctx.db('chamado_historico').where({ chamado_id: id }).orderBy('id_historico');
    expect(h.at(-1)).toMatchObject({ acao: 'fechar_automatico', usuario_id: null, status_novo: 'FECHADO' });
    expect((await amb.ctx.db('notificacao').where({ chamado_id: id, tipo: 'fechado_automatico' })).map((n) => n.usuario_id)).toEqual([2]);
  });
  it('chamado já avaliado (Fechado) não é tocado; resolvido há menos tempo continua Resolvido', async () => {
    segunda7h();
    const a = await resolver();
    await t.usu.post(`/api/chamados/${a.id}/avaliacao`, { nota_atendimento: 4, versao: a.versao });
    const b = await resolver();
    amb.relogio.avancarHoras(80);
    await executarJobFechamento(amb.ctx);
    expect(await buscar(amb, a.id)).toMatchObject({ status_chamado: 'FECHADO', fechado_automaticamente: false });
    expect((await buscar(amb, b.id)).fechado_automaticamente).toBe(true);
  });
  it('critério 6: alterando data_resolucao diretamente no banco, o fechamento acontece', async () => {
    segunda7h();
    const { id } = await resolver();
    await amb.ctx.db('chamado').where({ id_chamado: id }).update({ data_resolucao: new Date(amb.relogio.agora().getTime() - 73 * 3_600_000) });
    await executarJobFechamento(amb.ctx);
    expect((await buscar(amb, id)).status_chamado).toBe('FECHADO');
  });
});

describe('Aguardando usuário sem resposta em 3 dias úteis (33 h úteis, L26)', () => {
  async function aguardando() {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    const p = await transicao(t.n1, c.id_chamado, 'aguardar_usuario', c.versao, { comentario: 'Pode confirmar?' });
    return { id: c.id_chamado, versao: p.body.chamado.versao as number };
  }
  it('após 3 dias úteis vira Resolvido (sistema), fecha a pausa e notifica; antes disso não', async () => {
    amb.relogio.definir('2026-03-02T10:00:00Z'); // seg 07:00 (pausa começa às 07:00)
    const { id } = await aguardando();
    amb.relogio.definir('2026-03-04T20:59:00Z'); // qua 17:59 = 32 h 59 min úteis
    expect(await executarJobFechamento(amb.ctx)).toEqual({ fechados: 0, resolvidos: 0 });
    amb.relogio.definir('2026-03-04T21:00:00Z'); // qua 18:00 = 33 h úteis
    expect(await executarJobFechamento(amb.ctx)).toEqual({ fechados: 0, resolvidos: 1 });
    const l = await buscar(amb, id);
    expect(l.status_chamado).toBe('RESOLVIDO');
    expect(l.data_resolucao.toISOString()).toBe('2026-03-04T21:00:00.000Z');
    expect((await amb.ctx.db('chamado_pausa').where({ chamado_id: id }))[0].fim_pausa).not.toBeNull();
    const h = await amb.ctx.db('chamado_historico').where({ chamado_id: id }).orderBy('id_historico');
    expect(h.at(-1)).toMatchObject({ acao: 'resolver_automatico', usuario_id: null, status_anterior: 'AGUARDANDO_USUARIO', status_novo: 'RESOLVIDO' });
    expect((await amb.ctx.db('notificacao').where({ chamado_id: id, tipo: 'resolvido_automatico' })).length).toBe(2);
  });
  it('fim de semana não conta: aguardando na sexta 17:00 só vence na quarta seguinte às 17:00', async () => {
    amb.relogio.definir('2026-03-06T20:00:00Z'); // sex 17:00
    const { id } = await aguardando();
    amb.relogio.definir('2026-03-11T19:59:00Z'); // qua 16:59 = 1+11+11+9h59 = 32h59 úteis
    expect((await executarJobFechamento(amb.ctx)).resolvidos).toBe(0);
    amb.relogio.definir('2026-03-11T20:00:00Z'); // qua 17:00 = 33 h
    expect((await executarJobFechamento(amb.ctx)).resolvidos).toBe(1);
    expect((await buscar(amb, id)).status_chamado).toBe('RESOLVIDO');
  });
  it('os dois prazos são independentes: resolvido automático NÃO fecha no mesmo ciclo; fecha 72 h depois', async () => {
    amb.relogio.definir('2026-03-02T10:00:00Z');
    const { id } = await aguardando();
    amb.relogio.definir('2026-03-09T10:00:00Z'); // uma semana depois
    expect(await executarJobFechamento(amb.ctx)).toEqual({ fechados: 0, resolvidos: 1 });
    expect((await buscar(amb, id)).status_chamado).toBe('RESOLVIDO');
    amb.relogio.avancarHoras(71);
    expect((await executarJobFechamento(amb.ctx)).fechados).toBe(0);
    amb.relogio.avancarHoras(1);
    expect((await executarJobFechamento(amb.ctx)).fechados).toBe(1);
  });
  it('se o usuário responde (retoma) antes do prazo, o job não resolve', async () => {
    amb.relogio.definir('2026-03-02T10:00:00Z');
    const { id, versao } = await aguardando();
    amb.relogio.definir('2026-03-03T14:00:00Z');
    expect((await transicao(t.usu, id, 'retomar', versao)).status).toBe(200);
    amb.relogio.definir('2026-03-09T14:00:00Z');
    expect((await executarJobFechamento(amb.ctx)).resolvidos).toBe(0);
  });
  it('job não fecha o que o usuário reabriu ou avaliou entre as leituras (UPDATE com versão)', async () => {
    amb.relogio.definir('2026-03-02T10:00:00Z');
    const { id, versao } = await resolver();
    amb.relogio.avancarHoras(100);
    await t.usu.post(`/api/chamados/${id}/reabrir`, { comentario: 'voltou', versao }); // reabre antes do job
    expect((await executarJobFechamento(amb.ctx)).fechados).toBe(0);
    expect((await buscar(amb, id)).status_chamado).toBe('REABERTO');
  });
});
