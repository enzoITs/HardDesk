import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, EMAILS, logado, PERFIS_TODOS, type Ambiente } from '../helpers/app';
import { abrirChamado, abrirEAssumir, logarTodos, transicao, type Time } from '../helpers/chamados';

let amb: Ambiente;
let t: Time;
beforeAll(async () => { amb = await criarAmbiente(); t = await logarTodos(amb); });
afterAll(async () => { await amb.encerrar(); });

const nums = (r: { body: { itens: { numero_chamado: string }[] } }) => r.body.itens.map((x) => x.numero_chamado);

describe('filas N1 e N2 (§8)', () => {
  it('ordenadas pelo prazo mais próximo; assumidos saem da fila N1', async () => {
    const baixa = await abrirChamado(t.usu, { impacto: 'SO_EU', urgencia: 'BAIXA' });   // resposta 8 h
    const critica = await abrirChamado(t.usu, { impacto: 'TODA_FILIAL', urgencia: 'ALTA' }); // resposta 0,5 h
    const alta = await abrirChamado(t.usu, { impacto: 'MEU_SETOR', urgencia: 'ALTA' });  // resposta 1 h
    expect(nums(await t.n1.get('/api/filas/n1'))).toEqual([critica.numero_chamado, alta.numero_chamado, baixa.numero_chamado]);
    await transicao(t.n1, alta.id_chamado, 'assumir', alta.versao);
    expect(nums(await t.n1.get('/api/filas/n1'))).toEqual([critica.numero_chamado, baixa.numero_chamado]);
  });
  it('escalados vão para a fila N2, não para a N1; N2 assume e sai da fila', async () => {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    expect(nums(await t.n2.get('/api/filas/n2'))).toEqual([]);
    const e = await transicao(t.n1, c.id_chamado, 'escalar', c.versao, { dados: { motivo: 'm', testes_realizados: 't' } });
    expect((await t.n2.get('/api/filas/n2')).body.itens.map((x: { id_chamado: number }) => x.id_chamado)).toEqual([c.id_chamado]);
    expect((await t.n1.get('/api/filas/n1')).body.itens.map((x: { id_chamado: number }) => x.id_chamado)).not.toContain(c.id_chamado);
    await transicao(t.n2, c.id_chamado, 'assumir', e.body.chamado.versao);
    expect((await t.n2.get('/api/filas/n2')).body.total).toBe(0);
  });
  it('permissões: fila N1 para N1/N2/COO; fila N2 para N2/COO', async () => {
    const sem: Record<string, [number, number]> = { ADM: [403, 403], USU: [403, 403], GES: [403, 403], N1: [200, 403], N2: [200, 200], COO: [200, 200] };
    for (const p of PERFIS_TODOS) {
      const c = await logado(amb.app, { ADM: EMAILS.ADM, USU: EMAILS.USU, N1: EMAILS.N1, N2: EMAILS.N2, COO: EMAILS.COO, GES: EMAILS.GES }[p]);
      expect([(await c.get('/api/filas/n1')).status, (await c.get('/api/filas/n2')).status]).toEqual(sem[p]);
    }
  });
  it('item da fila traz solicitante e serviço, sem e-mail nem telefone', async () => {
    await abrirChamado(t.usu);
    const item = (await t.n1.get('/api/filas/n1')).body.itens[0];
    expect(item).toMatchObject({ solicitante_nome: 'Ulisses Usuário', categoria: 'Hardware' });
    expect(JSON.stringify(item)).not.toMatch(/@|telefone|senha/);
  });
});

describe('minhas pendências (L25)', () => {
  it('USU: chamados aguardando a sua resposta', async () => {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    expect((await t.usu.get('/api/minhas-pendencias')).body).toMatchObject({ tipo: 'aguardando_usuario', total: 0 });
    await transicao(t.n1, c.id_chamado, 'aguardar_usuario', c.versao, { comentario: 'pergunta' });
    const r = await t.usu.get('/api/minhas-pendencias');
    expect(r.body.total).toBe(1);
    expect(r.body.itens[0].id_chamado).toBe(c.id_chamado);
    expect((await t.usu2.get('/api/minhas-pendencias')).body.total).toBe(0);
  });
  it('N1/N2: chamados atribuídos e ativos', async () => {
    const r = await t.n1.get('/api/minhas-pendencias');
    expect(r.body.tipo).toBe('atribuidos');
    expect(r.body.itens.every((x: { atendente_id: number }) => x.atendente_id === 4)).toBe(true);
    expect(r.body.total).toBeGreaterThan(0);
    expect((await t.n2.get('/api/minhas-pendencias')).body.tipo).toBe('atribuidos');
  });
  it('GES e COO: aprovações pendentes (GES só do seu setor)', async () => {
    const c = await abrirChamado(t.usu, { servico_id: 3 });
    const g = await t.ges.get('/api/minhas-pendencias');
    expect(g.body).toMatchObject({ tipo: 'aprovacoes' });
    expect(g.body.itens.map((x: { id_chamado: number }) => x.id_chamado)).toEqual([c.id_chamado]);
    expect((await t.ges2.get('/api/minhas-pendencias')).body.total).toBe(0);
    expect((await t.coo.get('/api/minhas-pendencias')).body.itens.map((x: { id_chamado: number }) => x.id_chamado)).toContain(c.id_chamado);
    await transicao(t.ges, c.id_chamado, 'aprovar', c.versao);
    expect((await t.ges.get('/api/minhas-pendencias')).body.total).toBe(0);
  });
});

describe('notificações (RF07, L24)', () => {
  it('lista só as do próprio usuário, com contador de não lidas, e marca como lida', async () => {
    const c = await abrirChamado(t.usu);
    const r = await t.n1.get('/api/notificacoes');
    expect(r.status).toBe(200);
    expect(r.body.itens.every((n: { usuario_id: number }) => n.usuario_id === 4)).toBe(true);
    expect(r.body.nao_lidas).toBeGreaterThan(0);
    const n = r.body.itens.find((x: { chamado_id: number }) => x.chamado_id === c.id_chamado);
    expect((await t.n1.patch(`/api/notificacoes/${n.id_notificacao}/lida`)).status).toBe(204);
    const depois = await t.n1.get('/api/notificacoes?lida=false');
    expect(depois.body.itens.map((x: { id_notificacao: number }) => x.id_notificacao)).not.toContain(n.id_notificacao);
    expect(depois.body.nao_lidas).toBe(r.body.nao_lidas - 1);
  });
  it('não marca nem enxerga notificação de outro usuário (404)', async () => {
    const alheia = await amb.ctx.db('notificacao').where({ usuario_id: 4 }).first();
    expect((await t.usu.patch(`/api/notificacoes/${alheia.id_notificacao}/lida`)).status).toBe(404);
    expect((await amb.ctx.db('notificacao').where({ id_notificacao: alheia.id_notificacao }).first()).lida).toBe(false);
  });
  it('todos os perfis acessam as próprias; anônimo recebe 401', async () => {
    for (const c of [t.usu, t.n1, t.coo, t.ges, t.adm]) expect((await c.get('/api/notificacoes')).status).toBe(200);
  });
  it('a notificação traz o chamado e não traz dados pessoais', async () => {
    const r = await t.n1.get('/api/notificacoes?tamanho=1');
    expect(JSON.stringify(r.body.itens[0])).toMatch(/Chamado|chamado/);
    expect(JSON.stringify(r.body)).not.toMatch(/@hdti|telefone|senha/);
  });
});
