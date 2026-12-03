import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, type Ambiente } from '../helpers/app';
import { abrirChamado, logarTodos, transicao, type Time } from '../helpers/chamados';
import { celulaCsv } from '../../src/server/services/painel';

let amb: Ambiente;
let t: Time;
const DADOS = { solucao: 'ok', causa: 'ok', tempo_gasto_minutos: 10 };
const em = (hhmm: string, dia = '2026-03-02') => amb.relogio.definir(`${dia}T${String(Number(hhmm.slice(0, 2)) + 3).padStart(2, '0')}:${hhmm.slice(3)}:00Z`); // Brasília -> UTC
const ids: Record<string, number> = {};

beforeAll(async () => {
  amb = await criarAmbiente(); t = await logarTodos(amb);
  // A: Alta (resp 08:00 / sol 15:00) - assumido 07:30, resolvido 14:00, nota 5
  em('07:00'); const A = await abrirChamado(t.usu, { impacto: 'MEU_SETOR', urgencia: 'ALTA' });
  em('07:30'); const a1 = await transicao(t.n1, A.id_chamado, 'assumir', A.versao);
  em('14:00'); const a2 = await transicao(t.n1, A.id_chamado, 'resolver', a1.body.chamado.versao, { dados: DADOS });
  await t.usu.post(`/api/chamados/${A.id_chamado}/avaliacao`, { nota_atendimento: 5, versao: a2.body.chamado.versao });
  // B: Crítica (resp 07:30 / sol 11:00) - assumido 07:45 (atrasou), resolvido 12:00 (atrasou), nota 3
  em('07:00'); const B = await abrirChamado(t.usu, { impacto: 'TODA_FILIAL', urgencia: 'ALTA' });
  em('07:45'); const b1 = await transicao(t.n1, B.id_chamado, 'assumir', B.versao);
  em('12:00'); const b2 = await transicao(t.n1, B.id_chamado, 'resolver', b1.body.chamado.versao, { dados: DADOS });
  await t.usu.post(`/api/chamados/${B.id_chamado}/avaliacao`, { nota_atendimento: 3, versao: b2.body.chamado.versao });
  // C: Média da filial Rio - N2 assume 09:00, segue em atendimento
  em('07:00'); const C = await abrirChamado(t.usu2, { impacto: 'MEU_SETOR', urgencia: 'MEDIA' });
  em('09:00'); await transicao(t.n2, C.id_chamado, 'assumir', C.versao);
  // D: Baixa, ninguém assume (resposta vence seg 15:00)
  em('07:00'); const D = await abrirChamado(t.usu, { impacto: 'SO_EU', urgencia: 'BAIXA' });
  // E: Alta escalada; N2 assume e resolve em 13:00 (no prazo)
  em('07:00'); const E = await abrirChamado(t.usu, { impacto: 'MEU_SETOR', urgencia: 'ALTA' });
  em('07:20'); const e1 = await transicao(t.n1, E.id_chamado, 'assumir', E.versao);
  em('09:00'); const e2 = await transicao(t.n1, E.id_chamado, 'escalar', e1.body.chamado.versao, { dados: { motivo: 'm', testes_realizados: 't' } });
  em('10:00'); const e3 = await transicao(t.n2, E.id_chamado, 'assumir', e2.body.chamado.versao);
  em('13:00'); await transicao(t.n2, E.id_chamado, 'resolver', e3.body.chamado.versao, { dados: DADOS });
  Object.assign(ids, { A: A.id_chamado, B: B.id_chamado, C: C.id_chamado, D: D.id_chamado, E: E.id_chamado });
  em('10:00', '2026-03-03'); // "agora": terça 10:00
});
afterAll(async () => { await amb.encerrar(); });

describe('painel de SLA (RF18, §10)', () => {
  it('métricas com valores conhecidos do cenário', async () => {
    const r = await t.coo.get('/api/painel/sla');
    expect(r.status).toBe(200);
    const b = r.body;
    expect(b.total_chamados).toBe(5);
    expect(b.sla_resposta).toEqual({ cumpridos: 3, avaliados: 5, percentual: 60 });
    expect(b.sla_solucao).toEqual({ cumpridos: 2, avaliados: 3, percentual: 66.7 });
    expect(b.satisfacao).toEqual({ media: 4, avaliacoes: 2 });
    expect(b.resolucao_primeiro_nivel).toEqual({ resolvidos_sem_escalonamento: 2, resolvidos: 3, percentual: 66.7 });
    expect(b.volume.por_categoria).toEqual([{ categoria: 'Hardware', total: 5 }]);
    expect(b.volume.por_prioridade).toEqual([
      { prioridade: 'CRITICA', total: 1 }, { prioridade: 'ALTA', total: 2 }, { prioridade: 'MEDIA', total: 1 }, { prioridade: 'BAIXA', total: 1 }]);
    expect(Object.fromEntries(b.volume.por_tecnico.map((x: { nome: string; total: number }) => [x.nome, x.total]))).toEqual({ 'Nando Nível 1': 2, 'Nair Nível 2': 2, 'Sem técnico': 1 });
  });
  it('vencidos: lista o responsável e o atraso (corrido) do prazo vigente', async () => {
    const b = (await t.coo.get('/api/painel/sla')).body;
    expect(b.vencidos.total).toBe(1);
    expect(b.vencidos.itens[0]).toMatchObject({ id_chamado: ids.D, prioridade: 'BAIXA', prazo_tipo: 'RESPOSTA', responsavel: null, atraso_segundos: 19 * 3600 });
  });
  it('filtros: período, filial e técnico; período fora devolve zeros sem erro', async () => {
    expect((await t.coo.get('/api/painel/sla?inicio=2026-03-02&fim=2026-03-02')).body.total_chamados).toBe(5);
    const vazio = (await t.coo.get('/api/painel/sla?inicio=2026-03-03&fim=2026-03-05')).body;
    expect(vazio.total_chamados).toBe(0);
    expect(vazio.sla_resposta.percentual).toBeNull();
    expect(vazio.satisfacao.media).toBeNull();
    expect((await t.coo.get('/api/painel/sla?filial=Filial%20Rio')).body.total_chamados).toBe(1);
    const nair = (await amb.ctx.db('usuario').where({ matricula: '1005' }).first()).id_usuario;
    expect((await t.coo.get(`/api/painel/sla?atendente=${nair}`)).body.total_chamados).toBe(2);
  });
  it('fim inclusivo e no fuso de negócio: chamado das 23:30 BR de 02/03 entra com fim=2026-03-02', async () => {
    amb.relogio.definir('2026-03-03T02:30:00Z'); // 02/03 23:30 em Brasília
    await abrirChamado(t.usu);
    expect((await t.coo.get('/api/painel/sla?inicio=2026-03-02&fim=2026-03-02')).body.total_chamados).toBe(6);
    em('10:00', '2026-03-03');
  });
  it('validação: data inválida e fim < início -> 400', async () => {
    expect((await t.coo.get('/api/painel/sla?inicio=02/03/2026')).status).toBe(400);
    expect((await t.coo.get('/api/painel/sla?inicio=2026-03-05&fim=2026-03-01')).status).toBe(400);
    expect((await t.coo.get('/api/painel/sla?formato=pdf')).status).toBe(400);
  });
  it('escopo (L28): GES vê só o próprio setor; ADM, COO, N1 e N2 veem tudo; USU não acessa', async () => {
    expect((await t.ges.get('/api/painel/sla')).body.total_chamados).toBe(5); // FIN: A,B,D,E + chamado extra
    expect((await t.ges2.get('/api/painel/sla')).body.total_chamados).toBe(1); // COM: só C
    expect((await t.ges2.get('/api/painel/sla?filial=Matriz')).body.total_chamados).toBe(0);
    for (const c of [t.adm, t.coo, t.n1, t.n2]) expect((await c.get('/api/painel/sla')).body.total_chamados).toBe(6);
    expect((await t.usu.get('/api/painel/sla')).status).toBe(403);
    expect((await t.ges.get('/api/painel/sla')).body.filtros_disponiveis.filiais).toEqual(['Matriz']);
  });
});

describe('exportação CSV (T10)', () => {
  it('UTF-8 com BOM, separador ;, cabeçalho em português, uma linha por chamado do filtro', async () => {
    const r = await t.coo.agent.get('/api/painel/sla?formato=csv&inicio=2026-03-02&fim=2026-03-02').buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (d: Buffer) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); });
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toMatch(/text\/csv; charset=utf-8/);
    expect(r.headers['content-disposition']).toMatch(/attachment/);
    const buf = r.body as Buffer;
    expect([...buf.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const linhas = buf.toString('utf8').replace(/^﻿/, '').trim().split('\r\n');
    expect(linhas[0]).toBe('Número;Abertura;Categoria;Serviço;Prioridade;Status;Filial;Técnico;Resposta no prazo;Solução no prazo;Nota');
    expect(linhas).toHaveLength(1 + 6);
    const a = linhas.find((l) => l.startsWith('CH-2026-000001'))!.split(';');
    expect(a).toEqual(['CH-2026-000001', '02/03/2026 07:00', 'Hardware', 'Computador não liga', 'Alta', 'Fechado', 'Matriz', 'Nando Nível 1', 'Sim', 'Sim', '5']);
    const b = linhas.find((l) => l.startsWith('CH-2026-000002'))!.split(';');
    expect(b.slice(8, 11)).toEqual(['Não', 'Não', '3']);
    const d = linhas.find((l) => l.startsWith('CH-2026-000004'))!.split(';');
    expect(d.slice(7)).toEqual(['', 'Não', '', '']);
  });
  it('mesmo filtro da tela: filial e GES restringem as linhas', async () => {
    const csv = (await t.ges2.get('/api/painel/sla?formato=csv')).text.replace(/^﻿/, '').trim().split('\r\n');
    expect(csv).toHaveLength(2);
    expect(csv[1]).toContain('Filial Rio');
  });
  it('USU não exporta (403)', async () => expect((await t.usu.get('/api/painel/sla?formato=csv')).status).toBe(403));
  it('escape: aspas, ; e quebra de linha; neutraliza fórmula (= + - @)', () => {
    expect(celulaCsv('a;b')).toBe('"a;b"');
    expect(celulaCsv('diz "oi"')).toBe('"diz ""oi"""');
    expect(celulaCsv('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(celulaCsv('+55')).toBe("'+55");
    expect(celulaCsv('@a')).toBe("'@a");
    expect(celulaCsv(null)).toBe('');
    expect(celulaCsv(5)).toBe('5');
  });
});
