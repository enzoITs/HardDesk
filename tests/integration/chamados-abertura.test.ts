import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, EMAILS, logado, type Ambiente, type Cliente } from '../helpers/app';
import { abrirChamado, corpoChamado, SERV } from '../helpers/chamados';

let amb: Ambiente;
let usu: Cliente;
beforeAll(async () => { amb = await criarAmbiente(); usu = await logado(amb.app, EMAILS.USU); });
afterAll(async () => { await amb.encerrar(); });

const br = (d: string) => new Date(d).toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 16).replace(' ', 'T');

describe('abertura de chamado (RF07, RN01, RN02, §5.6)', () => {
  it('abre: número CH-AAAA-NNNNNN, status Novo, prioridade pela matriz, prazos em horas úteis', async () => {
    // relógio: segunda 2026-03-02 10:00 (Brasília). Meu setor + Alta = Alta -> resposta 1 h, solução 8 h
    const c = await abrirChamado(usu);
    expect(c.numero_chamado).toBe('CH-2026-000001');
    expect(c.status_chamado).toBe('NOVO');
    expect(c.prioridade).toBe('ALTA');
    expect(br(c.prazo_resposta)).toBe('2026-03-02T11:00');
    expect(br(c.prazo_solucao)).toBe('2026-03-02T18:00');
  });
  it('toda a filial + alta = crítica (caso fixo da especificação)', async () => {
    const c = await abrirChamado(usu, { impacto: 'TODA_FILIAL', urgencia: 'ALTA' });
    expect(c.prioridade).toBe('CRITICA');
    expect(br(c.prazo_resposta)).toBe('2026-03-02T10:30');
    expect(br(c.prazo_solucao)).toBe('2026-03-02T14:00');
  });
  it('números sequenciais; virada de ano usa o fuso de negócio (L33)', async () => {
    const a = await abrirChamado(usu);
    expect(a.numero_chamado).toBe('CH-2026-000003');
    amb.relogio.definir('2027-01-01T01:30:00Z'); // 31/12/2026 22:30 em Brasília
    const b = await abrirChamado(await logado(amb.app, EMAILS.USU));
    expect(b.numero_chamado).toBe('CH-2026-000004');
    amb.relogio.definir('2027-01-01T03:30:00Z'); // 01/01/2027 00:30 em Brasília
    const c = await abrirChamado(await logado(amb.app, EMAILS.USU));
    expect(c.numero_chamado).toBe('CH-2027-000001');
    amb.relogio.definir('2026-03-02T13:00:00Z');
  });
  it('serviço com SLA próprio usa os valores do serviço', async () => {
    const c = await abrirChamado(usu, { servico_id: SERV.RESET_SLA_PROPRIO, impacto: 'SO_EU', urgencia: 'BAIXA' });
    expect(c.prioridade).toBe('BAIXA');
    expect(br(c.prazo_resposta)).toBe('2026-03-02T10:30'); // 0,5 h
    expect(br(c.prazo_solucao)).toBe('2026-03-02T12:00'); // 2 h
  });
  it('abertura fora do expediente conta a partir do próximo expediente', async () => {
    amb.relogio.definir('2026-03-07T15:00:00Z'); // sábado 12:00
    const c = await abrirChamado(await logado(amb.app, EMAILS.USU), { impacto: 'TODA_FILIAL', urgencia: 'ALTA' });
    expect(br(c.prazo_resposta)).toBe('2026-03-09T07:30');
    amb.relogio.definir('2026-03-02T13:00:00Z');
  });
  it('setor e filial vêm do solicitante e são gravados no chamado (L18)', async () => {
    const c = await abrirChamado(usu);
    const linha = await amb.ctx.db('chamado').where({ id_chamado: c.id_chamado }).first();
    expect(linha.setor_id).toBe(2);
    expect(linha.filial).toBe('Matriz');
    expect(linha.solicitante_id).toBeGreaterThan(0);
  });
  it('grava histórico inicial e notifica todos os N1 ativos (não o solicitante)', async () => {
    const c = await abrirChamado(usu);
    const h = await amb.ctx.db('chamado_historico').where({ chamado_id: c.id_chamado });
    expect(h).toHaveLength(1);
    expect(h[0]).toMatchObject({ acao: 'abrir', status_anterior: null, status_novo: 'NOVO' });
    const n = await amb.ctx.db('notificacao').where({ chamado_id: c.id_chamado });
    const n1 = await amb.ctx.db('usuario').where({ perfil_acesso: 'N1' }).pluck('id_usuario');
    expect(n.map((x) => x.usuario_id).sort()).toEqual(n1.sort());
  });
  it('serviço que exige aprovação: Aguardando aprovação, sem prazos; notifica GES do setor e COO', async () => {
    const c = await abrirChamado(usu, { servico_id: SERV.SOFTWARE_APROVACAO });
    expect(c.status_chamado).toBe('AGUARDANDO_APROVACAO');
    expect(c.prazo_resposta).toBeNull();
    expect(c.prazo_solucao).toBeNull();
    const dest = (await amb.ctx.db('notificacao').where({ chamado_id: c.id_chamado }).pluck('usuario_id')).sort();
    const esperado = [
      ...(await amb.ctx.db('usuario').where({ perfil_acesso: 'COO' }).pluck('id_usuario')),
      ...(await amb.ctx.db('usuario').where({ perfil_acesso: 'GES', setor_id: 2 }).pluck('id_usuario')),
    ].sort();
    expect(dest).toEqual(esperado);
  });
  it('validações: serviço inexistente/inativo, campos curtos, enums inválidos', async () => {
    const a = await usu.post('/api/chamados', corpoChamado({ servico_id: 999 }));
    expect(a.status).toBe(400);
    expect(a.body.erro.campos.servico_id).toBeDefined();
    const b = await usu.post('/api/chamados', { servico_id: 1, titulo: 'ab', descricao: 'curta', impacto: 'X', urgencia: 'Y' });
    expect(b.status).toBe(400);
    expect(Object.keys(b.body.erro.campos).sort()).toEqual(['descricao', 'impacto', 'titulo', 'urgencia']);
    await amb.ctx.db('servico_catalogo').where({ id_servico: SERV.VPN }).update({ status_servico: 'INATIVO' });
    expect((await usu.post('/api/chamados', corpoChamado({ servico_id: SERV.VPN }))).status).toBe(400);
    await amb.ctx.db('servico_catalogo').where({ id_servico: SERV.VPN }).update({ status_servico: 'ATIVO' });
  });
  it('ativo inexistente é rejeitado; ativo válido é vinculado', async () => {
    expect((await usu.post('/api/chamados', corpoChamado({ ativo_id: 999 }))).status).toBe(400);
    const c = await abrirChamado(usu, { ativo_id: 1 });
    expect((await amb.ctx.db('chamado').where({ id_chamado: c.id_chamado }).first()).ativo_id).toBe(1);
  });
  it('transação: falha na abertura não consome número nem deixa registro parcial', async () => {
    const antes = await amb.ctx.db('sequencia_chamado').where({ ano: 2026 }).first();
    await amb.ctx.db.raw('ALTER TABLE notificacao ADD CONSTRAINT falha_teste CHECK (false) NOT VALID');
    const r = await usu.post('/api/chamados', corpoChamado());
    await amb.ctx.db.raw('ALTER TABLE notificacao DROP CONSTRAINT falha_teste');
    expect(r.status).toBe(500);
    const depois = await amb.ctx.db('sequencia_chamado').where({ ano: 2026 }).first();
    expect(depois.ultimo_numero).toBe(antes.ultimo_numero);
    expect(Number((await amb.ctx.db('chamado').where('numero_chamado', 'like', 'CH-2026-%').count({ n: '*' }).first())!.n)).toBe(Number(antes.ultimo_numero));
  });
});
