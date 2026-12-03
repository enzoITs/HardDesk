import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, type Ambiente } from '../helpers/app';
import { abrirChamado, abrirEAssumir, brHora, buscar, idUsuario, logarTodos, transicao, type Time } from '../helpers/chamados';

let amb: Ambiente;
let t: Time;
beforeAll(async () => { amb = await criarAmbiente(); t = await logarTodos(amb); });
afterAll(async () => { await amb.encerrar(); });

const historico = (id: number) => amb.ctx.db('chamado_historico').where({ chamado_id: id }).orderBy('id_historico');
const notifs = (id: number) => amb.ctx.db('notificacao').where({ chamado_id: id });

describe('assumir (RN03: 1ª resposta)', () => {
  it('N1 assume: Em atendimento, atendente e nível gravados, 1ª resposta registrada, solicitante notificado', async () => {
    const c = await abrirChamado(t.usu);
    amb.relogio.avancarMinutos(20);
    const r = await transicao(t.n1, c.id_chamado, 'assumir', c.versao);
    expect(r.status).toBe(200);
    const l = await buscar(amb, c.id_chamado);
    expect(l).toMatchObject({ status_chamado: 'EM_ATENDIMENTO', nivel_atual: 'N1', atendente_id: await idUsuario(amb, '1004') });
    expect(l.data_primeira_resposta.toISOString()).toBe(amb.relogio.agora().toISOString());
    expect((await notifs(c.id_chamado)).some((n) => n.tipo === 'em_atendimento' && n.usuario_id === 2)).toBe(true);
  });
  it('N2 também assume Novo; USU, GES, ADM e COO não (§5.7 ∩ §6, L19)', async () => {
    const c = await abrirChamado(t.usu);
    for (const cli of [t.coo, t.ges, t.adm, t.usu]) expect([403, 404]).toContain((await transicao(cli, c.id_chamado, 'assumir', c.versao)).status);
    expect((await transicao(t.n2, c.id_chamado, 'assumir', c.versao)).status).toBe(200);
    expect((await buscar(amb, c.id_chamado)).nivel_atual).toBe('N2');
  });
  it('data_primeira_resposta é gravada só na primeira vez (não muda após escalar e reassumir)', async () => {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    const primeira = (await buscar(amb, c.id_chamado)).data_primeira_resposta.toISOString();
    amb.relogio.avancarHoras(1);
    const esc = await transicao(t.n1, c.id_chamado, 'escalar', c.versao, { dados: { motivo: 'Precisa de acesso ao servidor', testes_realizados: 'Reiniciei o serviço' } });
    expect(esc.status).toBe(200);
    amb.relogio.avancarHoras(1);
    const re = await transicao(t.n2, c.id_chamado, 'assumir', esc.body.chamado.versao);
    expect(re.status).toBe(200);
    expect((await buscar(amb, c.id_chamado)).data_primeira_resposta.toISOString()).toBe(primeira);
  });
});

describe('escalonamento', () => {
  it('escalar exige motivo e testes; só N1; vai à fila N2 sem atendente; N2s notificados', async () => {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    const sem = await transicao(t.n1, c.id_chamado, 'escalar', c.versao, { dados: { motivo: 'x' } });
    expect(sem.status).toBe(422);
    expect(Object.keys(sem.body.erro.campos)).toEqual(['dados.testes_realizados']);
    expect((await transicao(t.n2, c.id_chamado, 'escalar', c.versao, { dados: { motivo: 'm', testes_realizados: 't' } })).status).toBe(403);
    const ok = await transicao(t.n1, c.id_chamado, 'escalar', c.versao, { dados: { motivo: 'Falha de hardware', testes_realizados: 'Troquei a fonte' } });
    expect(ok.status).toBe(200);
    const l = await buscar(amb, c.id_chamado);
    expect(l).toMatchObject({ status_chamado: 'ESCALADO_N2', atendente_id: null, nivel_atual: 'N2', foi_escalado: true });
    expect((await historico(c.id_chamado)).at(-1)!.comentario).toBe('Motivo: Falha de hardware | Testes realizados: Troquei a fonte');
    const n2 = await idUsuario(amb, '1005');
    expect((await notifs(c.id_chamado)).some((n) => n.tipo === 'escalado' && n.usuario_id === n2)).toBe(true);
  });
  it('só N2 assume um escalado', async () => {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    const e = await transicao(t.n1, c.id_chamado, 'escalar', c.versao, { dados: { motivo: 'm', testes_realizados: 't' } });
    expect((await transicao(t.n1, c.id_chamado, 'assumir', e.body.chamado.versao)).status).toBe(403);
    const ok = await transicao(t.n2, c.id_chamado, 'assumir', e.body.chamado.versao);
    expect(ok.status).toBe(200);
    expect(ok.body.chamado).toMatchObject({ status_chamado: 'EM_ATENDIMENTO', nivel_atual: 'N2' });
  });
});

describe('redistribuir (§6: N2 e COO)', () => {
  it('COO redistribui para outro técnico; N1 não pode', async () => {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    expect((await transicao(t.n1, c.id_chamado, 'redistribuir', c.versao, { dados: { atendente_id: await idUsuario(amb, '1005') } })).status).toBe(403);
    expect((await transicao(t.coo, c.id_chamado, 'redistribuir', c.versao, { dados: {} })).status).toBe(422);
    expect((await transicao(t.coo, c.id_chamado, 'redistribuir', c.versao, { dados: { atendente_id: await idUsuario(amb, '1002') } })).status).toBe(400); // USU não é técnico
    const ok = await transicao(t.coo, c.id_chamado, 'redistribuir', c.versao, { comentario: 'Férias', dados: { atendente_id: await idUsuario(amb, '1005') } });
    expect(ok.status).toBe(200);
    expect(await buscar(amb, c.id_chamado)).toMatchObject({ atendente_id: await idUsuario(amb, '1005'), nivel_atual: 'N2', status_chamado: 'EM_ATENDIMENTO' });
    expect((await notifs(c.id_chamado)).some((n) => n.tipo === 'redistribuido')).toBe(true);
  });
});

describe('pausa e retomada (RN03, §5.4, L21)', () => {
  it('Aguardando usuário: exige pergunta, abre pausa, cria mensagem pública e notifica o solicitante', async () => {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    expect((await transicao(t.n1, c.id_chamado, 'aguardar_usuario', c.versao)).status).toBe(422);
    const r = await transicao(t.n1, c.id_chamado, 'aguardar_usuario', c.versao, { comentario: 'Qual o número do patrimônio?' });
    expect(r.status).toBe(200);
    expect(r.body.chamado.status_chamado).toBe('AGUARDANDO_USUARIO');
    const p = await amb.ctx.db('chamado_pausa').where({ chamado_id: c.id_chamado });
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ tipo_pausa: 'USUARIO', fim_pausa: null });
    expect((await amb.ctx.db('mensagem').where({ chamado_id: c.id_chamado }))[0]).toMatchObject({ tipo_mensagem: 'publica', texto: 'Qual o número do patrimônio?' });
    expect((await notifs(c.id_chamado)).some((n) => n.tipo === 'pergunta')).toBe(true);
  });
  it('CRITÉRIO 3: pausa no meio recalcula o prazo de solução a partir da retomada', async () => {
    // Alta aberto segunda 07:00 -> solução segunda 15:00; pausa 10:00; retomada terça 09:00 -> terça 14:00
    amb.relogio.definir('2026-03-02T10:00:00Z'); // 07:00 Brasília
    const c = await abrirChamado(t.usu, { impacto: 'MEU_SETOR', urgencia: 'ALTA' });
    expect(brHora(c.prazo_solucao)).toBe('2026-03-02T15:00');
    amb.relogio.definir('2026-03-02T11:00:00Z'); // 08:00
    const a = await transicao(t.n1, c.id_chamado, 'assumir', c.versao);
    amb.relogio.definir('2026-03-02T13:00:00Z'); // 10:00
    const p = await transicao(t.n1, c.id_chamado, 'aguardar_usuario', a.body.chamado.versao, { comentario: 'Pode enviar o print?' });
    expect(p.status).toBe(200);
    amb.relogio.definir('2026-03-03T12:00:00Z'); // terça 09:00
    const r = await transicao(t.usu, c.id_chamado, 'retomar', p.body.chamado.versao);
    expect(r.status).toBe(200);
    expect(r.body.chamado.status_chamado).toBe('EM_ATENDIMENTO');
    expect(brHora(r.body.chamado.prazo_solucao)).toBe('2026-03-03T14:00');
    const pausa = (await amb.ctx.db('chamado_pausa').where({ chamado_id: c.id_chamado }))[0];
    expect(pausa.fim_pausa.toISOString()).toBe('2026-03-03T12:00:00.000Z');
    expect(pausa.segundos_pausados).toBe(3600 * 8 + 2 * 3600); // 10-18 seg (8 h) + 07-09 ter (2 h) em segundos úteis
    amb.relogio.definir('2026-03-02T13:00:00Z');
  });
  it('Aguardando terceiro: protocolo obrigatório; retomada só por N1/N2; usuário não retoma terceiro', async () => {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    expect((await transicao(t.n1, c.id_chamado, 'aguardar_terceiro', c.versao)).status).toBe(422);
    const r = await transicao(t.n1, c.id_chamado, 'aguardar_terceiro', c.versao, { dados: { protocolo: 'FORN-12345' } });
    expect(r.status).toBe(200);
    expect((await buscar(amb, c.id_chamado)).protocolo_terceiro).toBe('FORN-12345');
    expect((await transicao(t.usu, c.id_chamado, 'retomar', r.body.chamado.versao)).status).toBe(403);
    expect((await transicao(t.n2, c.id_chamado, 'retomar', r.body.chamado.versao)).status).toBe(200);
  });
  it('rotas /pausar e /retomar usam a mesma regra (L20)', async () => {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    expect((await t.n1.post(`/api/chamados/${c.id_chamado}/pausar`, { motivo: 'USUARIO', versao: c.versao })).status).toBe(422);
    const p = await t.n1.post(`/api/chamados/${c.id_chamado}/pausar`, { motivo: 'TERCEIRO', versao: c.versao, protocolo: 'P-1' });
    expect(p.status).toBe(200);
    const r = await t.n1.post(`/api/chamados/${c.id_chamado}/retomar`, { versao: p.body.chamado.versao });
    expect(r.status).toBe(200);
    expect(r.body.chamado.status_chamado).toBe('EM_ATENDIMENTO');
    expect((await t.usu.post(`/api/chamados/${c.id_chamado}/pausar`, { motivo: 'USUARIO', versao: r.body.chamado.versao })).status).toBe(403);
  });
  it('não há pausa aberta duplicada e o histórico registra pausa e retomada', async () => {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    const p = await transicao(t.n1, c.id_chamado, 'aguardar_usuario', c.versao, { comentario: 'pergunta' });
    expect((await transicao(t.n1, c.id_chamado, 'aguardar_terceiro', p.body.chamado.versao, { dados: { protocolo: 'x' } })).status).toBe(422);
    await transicao(t.n1, c.id_chamado, 'retomar', p.body.chamado.versao);
    expect((await historico(c.id_chamado)).map((h) => h.acao)).toEqual(['abrir', 'assumir', 'aguardar_usuario', 'retomar']);
  });
  it('prioridade não pode ser alterada com o chamado em pausa', async () => {
    const c = await abrirEAssumir(amb, t.usu, t.n1);
    const p = await transicao(t.n1, c.id_chamado, 'aguardar_usuario', c.versao, { comentario: 'pergunta' });
    expect((await transicao(t.coo, c.id_chamado, 'alterar_prioridade', p.body.chamado.versao, { comentario: 'x', dados: { prioridade: 'BAIXA' } })).status).toBe(422);
  });
});
