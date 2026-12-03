import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, EMAILS, logado, type Ambiente, type Cliente } from '../helpers/app';
import { abrirChamado, SERV, transicao } from '../helpers/chamados';

let amb: Ambiente;
let usu: Cliente, ges: Cliente, ges2: Cliente, coo: Cliente, n1: Cliente;
beforeAll(async () => {
  amb = await criarAmbiente();
  [usu, ges, ges2, coo, n1] = await Promise.all([EMAILS.USU, EMAILS.GES, EMAILS.GES2, EMAILS.COO, EMAILS.N1].map((e) => logado(amb.app, e)));
});
afterAll(async () => { await amb.encerrar(); });

const br = (d: string) => new Date(d).toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 16).replace(' ', 'T');
const historico = (id: number) => amb.ctx.db('chamado_historico').where({ chamado_id: id }).orderBy('id_historico');
const notifs = (id: number) => amb.ctx.db('notificacao').where({ chamado_id: id });

describe('aprovação (L04, L14)', () => {
  it('GES do setor aprova: vai a Novo, SLA começa na aprovação, histórico e notificações', async () => {
    const c = await abrirChamado(usu, { servico_id: SERV.SOFTWARE_APROVACAO, impacto: 'MEU_SETOR', urgencia: 'MEDIA' }); // Média: 4 h / 24 h
    amb.relogio.definir('2026-03-02T17:00:00Z'); // 14:00 Brasília
    const g = await logado(amb.app, EMAILS.GES);
    const r = await transicao(g, c.id_chamado, 'aprovar', c.versao);
    expect(r.status).toBe(200);
    expect(r.body.chamado).toMatchObject({ status_chamado: 'NOVO', versao: c.versao + 1 });
    expect(br(r.body.chamado.prazo_resposta)).toBe('2026-03-02T18:00'); // 14:00 + 4 h úteis = 18:00
    expect(br(r.body.chamado.prazo_solucao)).toBe('2026-03-04T16:00'); // 4 h seg + 11 ter + 9 qua
    const h = await historico(c.id_chamado);
    expect(h.map((x) => [x.acao, x.status_anterior, x.status_novo])).toEqual([['abrir', null, 'AGUARDANDO_APROVACAO'], ['aprovar', 'AGUARDANDO_APROVACAO', 'NOVO']]);
    const n = await notifs(c.id_chamado);
    expect(n.some((x) => x.tipo === 'aprovado')).toBe(true);
    expect(n.filter((x) => x.tipo === 'novo_chamado').length).toBe(1); // 1 N1 no seed
    amb.relogio.definir('2026-03-02T13:00:00Z');
    usu = await logado(amb.app, EMAILS.USU); ges = await logado(amb.app, EMAILS.GES); ges2 = await logado(amb.app, EMAILS.GES2); coo = await logado(amb.app, EMAILS.COO); n1 = await logado(amb.app, EMAILS.N1);
  });
  it('COO também aprova (L04)', async () => {
    const c = await abrirChamado(usu, { servico_id: SERV.SOFTWARE_APROVACAO });
    expect((await transicao(coo, c.id_chamado, 'aprovar', c.versao)).status).toBe(200);
  });
  it('GES de outro setor não enxerga o chamado (404); N1/N2/USU/ADM não aprovam (403)', async () => {
    const c = await abrirChamado(usu, { servico_id: SERV.SOFTWARE_APROVACAO });
    expect((await transicao(ges2, c.id_chamado, 'aprovar', c.versao)).status).toBe(404);
    expect((await transicao(n1, c.id_chamado, 'aprovar', c.versao)).status).toBe(403);
    expect((await transicao(usu, c.id_chamado, 'aprovar', c.versao)).status).toBe(403);
    expect((await amb.ctx.db('chamado').where({ id_chamado: c.id_chamado }).first()).status_chamado).toBe('AGUARDANDO_APROVACAO');
  });
  it('reprovar exige motivo; vai a Reprovado (final); notifica o solicitante', async () => {
    const c = await abrirChamado(usu, { servico_id: SERV.SOFTWARE_APROVACAO });
    const sem = await transicao(ges, c.id_chamado, 'reprovar', c.versao);
    expect(sem.status).toBe(422);
    expect(sem.body.erro.campos.comentario).toBeDefined();
    const ok = await transicao(ges, c.id_chamado, 'reprovar', c.versao, { comentario: 'Sem orçamento' });
    expect(ok.status).toBe(200);
    expect(ok.body.chamado.status_chamado).toBe('REPROVADO');
    expect(ok.body.acoes_disponiveis).toEqual([]);
    expect((await transicao(coo, c.id_chamado, 'aprovar', ok.body.chamado.versao)).status).toBe(422); // final
    const solicitante = (await amb.ctx.db('usuario').where({ matricula: '1002' }).first()).id_usuario;
    expect((await notifs(c.id_chamado)).some((x) => x.usuario_id === solicitante && x.tipo === 'reprovado')).toBe(true);
    expect((await historico(c.id_chamado)).at(-1)!.comentario).toBe('Sem orçamento');
  });
});

describe('cancelamento', () => {
  it('solicitante cancela chamado Novo com motivo', async () => {
    const c = await abrirChamado(usu);
    expect((await transicao(usu, c.id_chamado, 'cancelar', c.versao)).status).toBe(422);
    const r = await transicao(usu, c.id_chamado, 'cancelar', c.versao, { comentario: 'Resolvi sozinho' });
    expect(r.status).toBe(200);
    expect(r.body.chamado.status_chamado).toBe('CANCELADO');
  });
  it('TI (N1) também cancela; GES do setor que não é o solicitante não cancela (403)', async () => {
    const a = await abrirChamado(usu);
    expect((await transicao(ges, a.id_chamado, 'cancelar', a.versao, { comentario: 'x' })).status).toBe(403);
    expect((await transicao(n1, a.id_chamado, 'cancelar', a.versao, { comentario: 'duplicado' })).status).toBe(200);
  });
  it('só cancela em Novo: depois de aprovado e atendido vira 422', async () => {
    const c = await abrirChamado(usu, { servico_id: SERV.SOFTWARE_APROVACAO });
    expect((await transicao(usu, c.id_chamado, 'cancelar', c.versao, { comentario: 'x' })).status).toBe(422);
  });
});

describe('versão otimista (§5.6)', () => {
  it('versão antiga -> 409 com a mensagem de §5.6; nada é gravado', async () => {
    const c = await abrirChamado(usu);
    const r = await transicao(n1, c.id_chamado, 'cancelar', c.versao + 7, { comentario: 'x' });
    expect(r.status).toBe(409);
    expect(r.body.erro.mensagem).toMatch(/foi alterado por outra pessoa, atualize a tela/i);
    expect((await historico(c.id_chamado)).length).toBe(1);
  });
  it('versão ausente -> 400', async () => {
    const c = await abrirChamado(usu);
    const r = await usu.post(`/api/chamados/${c.id_chamado}/transicoes`, { acao: 'cancelar', comentario: 'x' });
    expect(r.status).toBe(400);
  });
  it('duas transições simultâneas com a mesma versão: uma 200 e outra 409/422', async () => {
    const c = await abrirChamado(usu);
    const [a, b] = await Promise.all([
      transicao(n1, c.id_chamado, 'cancelar', c.versao, { comentario: 'A' }),
      transicao(usu, c.id_chamado, 'cancelar', c.versao, { comentario: 'B' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect((await historico(c.id_chamado)).filter((h) => h.acao === 'cancelar')).toHaveLength(1);
  });
});

describe('RN05: alteração de prioridade com justificativa (L16)', () => {
  it('N1 altera prioridade; prazos recalculados desde a abertura; histórico, auditoria e notificação', async () => {
    const c = await abrirChamado(usu, { impacto: 'MEU_SETOR', urgencia: 'ALTA' }); // Alta: 1 h / 8 h
    const r = await transicao(n1, c.id_chamado, 'alterar_prioridade', c.versao, { comentario: 'Parou a filial inteira', dados: { prioridade: 'CRITICA' } });
    expect(r.status).toBe(200);
    expect(r.body.chamado.prioridade).toBe('CRITICA');
    expect(r.body.chamado.status_chamado).toBe('NOVO');
    expect(br(r.body.chamado.prazo_resposta)).toBe('2026-03-02T10:30');
    expect(br(r.body.chamado.prazo_solucao)).toBe('2026-03-02T14:00');
    const h = (await historico(c.id_chamado)).at(-1)!;
    expect(h).toMatchObject({ acao: 'alterar_prioridade', status_anterior: 'NOVO', status_novo: 'NOVO' });
    expect(h.comentario).toContain('Parou a filial inteira');
    expect(h.comentario).toContain('ALTA → CRITICA');
    const log = await amb.ctx.db('log_auditoria').where({ tabela_afetada: 'chamado', acao: 'alterar_prioridade', registro_id: String(c.id_chamado) }).first();
    expect(log.detalhes).toEqual({ de: 'ALTA', para: 'CRITICA' });
    expect((await notifs(c.id_chamado)).some((x) => x.tipo === 'prioridade_alterada')).toBe(true);
  });
  it('sem justificativa -> 422; prioridade inválida -> 400; igual à atual -> 422', async () => {
    const c = await abrirChamado(usu);
    expect((await transicao(n1, c.id_chamado, 'alterar_prioridade', c.versao, { dados: { prioridade: 'BAIXA' } })).status).toBe(422);
    expect((await transicao(n1, c.id_chamado, 'alterar_prioridade', c.versao, { comentario: 'x', dados: { prioridade: 'ENORME' } })).status).toBe(400);
    expect((await transicao(n1, c.id_chamado, 'alterar_prioridade', c.versao, { comentario: 'x', dados: { prioridade: 'ALTA' } })).status).toBe(422);
  });
  it('USU/GES não alteram prioridade (403); serviço com SLA próprio mantém os prazos', async () => {
    const c = await abrirChamado(usu, { servico_id: SERV.RESET_SLA_PROPRIO, impacto: 'SO_EU', urgencia: 'BAIXA' });
    expect((await transicao(usu, c.id_chamado, 'alterar_prioridade', c.versao, { comentario: 'x', dados: { prioridade: 'ALTA' } })).status).toBe(403);
    expect((await transicao(ges, c.id_chamado, 'alterar_prioridade', c.versao, { comentario: 'x', dados: { prioridade: 'ALTA' } })).status).toBe(403);
    const r = await transicao(coo, c.id_chamado, 'alterar_prioridade', c.versao, { comentario: 'subiu', dados: { prioridade: 'ALTA' } });
    expect(r.status).toBe(200);
    expect(r.body.chamado.prazo_solucao).toBe(c.prazo_solucao);
  });
  it('em chamado aguardando aprovação a prioridade muda sem criar prazos', async () => {
    const c = await abrirChamado(usu, { servico_id: SERV.SOFTWARE_APROVACAO });
    const r = await transicao(coo, c.id_chamado, 'alterar_prioridade', c.versao, { comentario: 'urgente', dados: { prioridade: 'CRITICA' } });
    expect(r.status).toBe(200);
    expect(r.body.chamado.prazo_resposta).toBeNull();
  });
});

describe('ação inexistente ou estado final', () => {
  it('ação desconhecida -> 422', async () => {
    const c = await abrirChamado(usu);
    expect((await transicao(n1, c.id_chamado, 'voar', c.versao)).status).toBe(422);
  });
  it('detalhe devolve ações disponíveis por perfil', async () => {
    const c = await abrirChamado(usu);
    expect((await usu.get(`/api/chamados/${c.id_chamado}`)).body.acoes_disponiveis).toEqual(['cancelar']);
    expect((await n1.get(`/api/chamados/${c.id_chamado}`)).body.acoes_disponiveis.sort()).toEqual(['alterar_prioridade', 'assumir', 'cancelar']);
    expect((await ges.get(`/api/chamados/${c.id_chamado}`)).body.acoes_disponiveis).toEqual([]);
  });
});
