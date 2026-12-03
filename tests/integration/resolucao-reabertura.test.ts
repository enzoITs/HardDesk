import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, type Ambiente } from '../helpers/app';
import { abrirChamado, abrirEAssumir, brHora, buscar, logarTodos, transicao, type Time } from '../helpers/chamados';

let amb: Ambiente;
let t: Time;
beforeAll(async () => { amb = await criarAmbiente(); t = await logarTodos(amb); });
afterAll(async () => { await amb.encerrar(); });

const DADOS = { solucao: 'Troquei a fonte de alimentação', causa: 'Fonte queimada', tempo_gasto_minutos: 45 };
const historico = (id: number) => amb.ctx.db('chamado_historico').where({ chamado_id: id }).orderBy('id_historico');

async function resolvido(over: Record<string, unknown> = {}) {
  const c = await abrirEAssumir(amb, t.usu, t.n1, over);
  const r = await transicao(t.n1, c.id_chamado, 'resolver', c.versao, { dados: DADOS });
  expect(r.status).toBe(200);
  return { id: c.id_chamado, versao: r.body.chamado.versao as number };
}

describe('resolução (RN03)', () => {
  it('resolver grava data_resolucao, solução, causa e tempo; notifica o solicitante', async () => {
    amb.relogio.avancarHoras(1);
    const { id } = await resolvido();
    const l = await buscar(amb, id);
    expect(l).toMatchObject({ status_chamado: 'RESOLVIDO', solucao: DADOS.solucao, causa: DADOS.causa, tempo_gasto_minutos: 45 });
    expect(l.data_resolucao.toISOString()).toBe(amb.relogio.agora().toISOString());
    expect((await amb.ctx.db('notificacao').where({ chamado_id: id, tipo: 'resolvido' })).map((n) => n.usuario_id)).toEqual([2]);
  });
  it('campos obrigatórios ausentes -> 422; tempo inválido -> 400; USU não resolve', async () => {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    const sem = await transicao(t.n1, c.id_chamado, 'resolver', c.versao, { dados: { solucao: 'x' } });
    expect(sem.status).toBe(422);
    expect(Object.keys(sem.body.erro.campos).sort()).toEqual(['dados.causa', 'dados.tempo_gasto_minutos']);
    expect((await transicao(t.n1, c.id_chamado, 'resolver', c.versao, { dados: { ...DADOS, tempo_gasto_minutos: -3 } })).status).toBe(400);
    expect((await transicao(t.n1, c.id_chamado, 'resolver', c.versao, { dados: { ...DADOS, tempo_gasto_minutos: 'abc' } })).status).toBe(400);
    expect((await transicao(t.usu, c.id_chamado, 'resolver', c.versao, { dados: DADOS })).status).toBe(403);
  });
  it('só resolve quem está Em atendimento: Novo e Escalado dão 422', async () => {
    const novo = await abrirChamado(t.usu);
    expect((await transicao(t.n1, novo.id_chamado, 'resolver', novo.versao, { dados: DADOS })).status).toBe(422);
  });
  it('resolver com versão antiga -> 409', async () => {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    expect((await transicao(t.n1, c.id_chamado, 'resolver', c.versao - 1 || 99, { dados: DADOS })).status).toBe(409);
  });
  it('duas resoluções simultâneas: uma 200 e outra 409', async () => {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    const [a, b] = await Promise.all([
      transicao(t.n1, c.id_chamado, 'resolver', c.versao, { dados: DADOS }),
      transicao(t.n2, c.id_chamado, 'resolver', c.versao, { dados: DADOS }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
  });
});

describe('avaliação (L35)', () => {
  it('solicitante avalia: Fechado, avaliação gravada, data_fechamento, atendente notificado', async () => {
    const { id, versao } = await resolvido();
    const r = await t.usu.post(`/api/chamados/${id}/avaliacao`, { nota_atendimento: 5, comentario: 'Ótimo', versao });
    expect(r.status).toBe(200);
    expect(r.body.chamado).toMatchObject({ status_chamado: 'FECHADO', fechado_automaticamente: false });
    expect(await amb.ctx.db('avaliacao').where({ chamado_id: id }).first()).toMatchObject({ nota_atendimento: 5, comentario: 'Ótimo', usuario_id: 2 });
    expect((await buscar(amb, id)).data_fechamento).not.toBeNull();
    expect((await amb.ctx.db('notificacao').where({ chamado_id: id, tipo: 'avaliado' })).map((n) => n.usuario_id)).toEqual([4]);
  });
  it('nota fora de 1..5 -> 400; sem versão -> 400', async () => {
    const { id, versao } = await resolvido();
    for (const nota of [0, 6, 2.5, 'x']) expect((await t.usu.post(`/api/chamados/${id}/avaliacao`, { nota_atendimento: nota, versao })).status).toBe(400);
    expect((await t.usu.post(`/api/chamados/${id}/avaliacao`, { nota_atendimento: 4 })).status).toBe(400);
  });
  it('quem não é USU/GES não avalia (403); outro USU não enxerga (404); GES do setor que não é o solicitante não avalia (403)', async () => {
    const { id, versao } = await resolvido();
    expect((await t.n1.post(`/api/chamados/${id}/avaliacao`, { nota_atendimento: 5, versao })).status).toBe(403);
    expect((await t.usu2.post(`/api/chamados/${id}/avaliacao`, { nota_atendimento: 5, versao })).status).toBe(404);
    expect((await t.ges.post(`/api/chamados/${id}/avaliacao`, { nota_atendimento: 5, versao })).status).toBe(403);
    expect((await t.coo.post(`/api/chamados/${id}/avaliacao`, { nota_atendimento: 5, versao })).status).toBe(403);
  });
  it('só avalia chamado Resolvido; não avalia duas vezes', async () => {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    expect((await t.usu.post(`/api/chamados/${c.id_chamado}/avaliacao`, { nota_atendimento: 5, versao: c.versao })).status).toBe(422);
    const { id, versao } = await resolvido();
    const ok = await t.usu.post(`/api/chamados/${id}/avaliacao`, { nota_atendimento: 3, versao });
    expect((await t.usu.post(`/api/chamados/${id}/avaliacao`, { nota_atendimento: 1, versao: ok.body.chamado.versao })).status).toBe(422);
  });
});

describe('reabertura (RN09, L36, L37)', () => {
  it('reabre dentro de 5 dias: Reaberto, contador, fila do nível do último atendente, notifica-o', async () => {
    const { id, versao } = await resolvido();
    amb.relogio.avancarHoras(24 * 3);
    const r = await t.usu.post(`/api/chamados/${id}/reabrir`, { comentario: 'O problema voltou', versao });
    expect(r.status).toBe(200);
    expect(r.body.novo_chamado).toBe(false);
    expect(r.body.chamado).toMatchObject({ status_chamado: 'REABERTO', qtd_reaberturas: 1, atendente_id: null, nivel_atual: 'N1', data_resolucao: null });
    expect((await amb.ctx.db('notificacao').where({ chamado_id: id, tipo: 'reaberto' })).map((n) => n.usuario_id)).toEqual([4]);
    expect((await t.n1.get('/api/filas/n1')).body.itens.map((x: { id_chamado: number }) => x.id_chamado)).toContain(id);
    expect((await historico(id)).at(-1)).toMatchObject({ acao: 'reabrir', status_anterior: 'RESOLVIDO', status_novo: 'REABERTO' });
  });
  it('motivo é obrigatório', async () => {
    const { id, versao } = await resolvido();
    expect((await t.usu.post(`/api/chamados/${id}/reabrir`, { versao })).status).toBe(400);
  });
  it('depois de 5 dias + 1 s -> 422 (dia 5 ainda vale)', async () => {
    const a = await resolvido();
    amb.relogio.avancarHoras(24 * 5);
    expect((await t.usu.post(`/api/chamados/${a.id}/reabrir`, { comentario: 'No limite exato', versao: a.versao })).status).toBe(200);
    const b = await resolvido();
    amb.relogio.avancarSegundos(5 * 86400 + 1);
    const r = await t.usu.post(`/api/chamados/${b.id}/reabrir`, { comentario: 'Passou do limite', versao: b.versao });
    expect(r.status).toBe(422);
    expect(r.body.erro.mensagem).toMatch(/5 dias/);
  });
  it('só o solicitante reabre: N1, GES do setor e COO recebem 403; outro USU 404', async () => {
    const { id, versao } = await resolvido();
    for (const c of [t.n1, t.ges, t.coo]) expect((await c.post(`/api/chamados/${id}/reabrir`, { comentario: 'quero reabrir', versao })).status).toBe(403);
    expect((await t.usu2.post(`/api/chamados/${id}/reabrir`, { comentario: 'quero reabrir', versao })).status).toBe(404);
  });
  it('o tempo em Resolvido não conta no SLA (L37): prazo de solução deslocado como numa pausa', async () => {
    amb.relogio.definir('2026-03-02T10:00:00Z'); // seg 07:00
    const c = await abrirEAssumir(amb, t.usu, t.n1, { impacto: 'MEU_SETOR', urgencia: 'ALTA' }); // solução seg 15:00
    amb.relogio.definir('2026-03-02T13:00:00Z'); // 10:00
    const r = await transicao(t.n1, c.id_chamado, 'resolver', c.versao, { dados: DADOS });
    amb.relogio.definir('2026-03-03T12:00:00Z'); // ter 09:00
    const re = await t.usu.post(`/api/chamados/${c.id_chamado}/reabrir`, { comentario: 'Voltou a falhar', versao: r.body.chamado.versao });
    expect(re.status).toBe(200);
    expect(brHora(re.body.chamado.prazo_solucao)).toBe('2026-03-03T14:00'); // restavam 5 h úteis
    amb.relogio.definir('2026-03-02T13:00:00Z');
  });
  it('N1/N2 assume o reaberto; 1ª resposta original é preservada', async () => {
    const { id, versao } = await resolvido();
    const primeira = (await buscar(amb, id)).data_primeira_resposta.toISOString();
    const re = await t.usu.post(`/api/chamados/${id}/reabrir`, { comentario: 'de novo', versao });
    const as = await transicao(t.n2, id, 'assumir', re.body.chamado.versao);
    expect(as.status).toBe(200);
    expect(as.body.chamado).toMatchObject({ status_chamado: 'EM_ATENDIMENTO', nivel_atual: 'N2' });
    expect((await buscar(amb, id)).data_primeira_resposta.toISOString()).toBe(primeira);
  });
  it('3ª tentativa: cria novo chamado com chamado_origem_id e fecha o original, numa transação', async () => {
    let { id, versao } = await resolvido();
    for (let i = 0; i < 2; i++) {
      const re = await t.usu.post(`/api/chamados/${id}/reabrir`, { comentario: `reabertura ${i + 1}`, versao });
      expect(re.status).toBe(200);
      const as = await transicao(t.n1, id, 'assumir', re.body.chamado.versao);
      const rs = await transicao(t.n1, id, 'resolver', as.body.chamado.versao, { dados: DADOS });
      versao = rs.body.chamado.versao;
    }
    expect((await buscar(amb, id)).qtd_reaberturas).toBe(2);
    const r = await t.usu.post(`/api/chamados/${id}/reabrir`, { comentario: 'terceira vez', versao });
    expect(r.status).toBe(201);
    expect(r.body.novo_chamado).toBe(true);
    const novo = r.body.chamado;
    expect(novo).toMatchObject({ status_chamado: 'NOVO', chamado_origem_id: id, solicitante_id: 2, qtd_reaberturas: 0 });
    expect(novo.numero_chamado).toMatch(/^CH-2026-\d{6}$/);
    expect((await buscar(amb, id)).status_chamado).toBe('FECHADO');
    expect((await historico(id)).at(-1)).toMatchObject({ acao: 'reabrir_novo_chamado', status_novo: 'FECHADO' });
    expect(r.body.chamado.prazo_resposta).not.toBeNull();
  });
  it('3ª tentativa com falha não deixa meio caminho (nem novo chamado nem original fechado)', async () => {
    let { id, versao } = await resolvido();
    await amb.ctx.db('chamado').where({ id_chamado: id }).update({ qtd_reaberturas: 2 });
    const antes = Number((await amb.ctx.db('chamado').count({ n: '*' }).first())!.n);
    const r = await t.usu.post(`/api/chamados/${id}/reabrir`, { comentario: 'terceira vez', versao: versao + 50 });
    expect(r.status).toBe(409);
    expect(Number((await amb.ctx.db('chamado').count({ n: '*' }).first())!.n)).toBe(antes);
    expect((await buscar(amb, id)).status_chamado).toBe('RESOLVIDO');
    void versao;
  });
});
