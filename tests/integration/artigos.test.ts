import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, EMAILS, logado, type Ambiente, type Cliente } from '../helpers/app';
import { logarTodos, type Time } from '../helpers/chamados';

let amb: Ambiente;
let t: Time;
beforeAll(async () => { amb = await criarAmbiente(); t = await logarTodos(amb); });
afterAll(async () => { await amb.encerrar(); });

const corpo = (over: Record<string, unknown> = {}) => ({
  titulo: 'Impressora não imprime após a troca do toner', visibilidade: 'publico',
  conteudo: 'Desligue a impressora, retire o toner, recoloque e aguarde o ciclo de calibração terminar.', ...over,
});
const ids = (r: { body: { itens: { id_artigo: number }[] } }) => r.body.itens.map((x) => x.id_artigo);

async function criarAprovado(autor: Cliente, over: Record<string, unknown> = {}) {
  const a = await autor.post('/api/artigos', corpo(over));
  expect(a.status).toBe(201);
  const ap = await t.coo.post(`/api/artigos/${a.body.id_artigo}/aprovar`, {});
  expect(ap.status).toBe(200);
  return ap.body as { id_artigo: number; versao: number; titulo: string };
}

describe('base de conhecimento (RN07/RN11)', () => {
  it('N1 e N2 criam; nasce PENDENTE e o COO é notificado; USU/GES/ADM/COO não criam (403)', async () => {
    const r = await t.n1.post('/api/artigos', corpo());
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ status_artigo: 'PENDENTE', votos_util_sim: 0, votos_util_nao: 0 });
    expect((await t.n2.post('/api/artigos', corpo({ titulo: 'Outro artigo de teste' }))).status).toBe(201);
    for (const c of [t.usu, t.ges, t.adm, t.coo]) expect((await c.post('/api/artigos', corpo())).status).toBe(403);
    expect((await amb.ctx.db('notificacao').where({ tipo: 'artigo_pendente' })).every((n) => n.usuario_id === 6)).toBe(true);
  });
  it('validação: título curto, conteúdo curto, visibilidade inválida', async () => {
    const r = await t.n1.post('/api/artigos', { titulo: 'abc', conteudo: 'curto', visibilidade: 'secreto' });
    expect(r.status).toBe(400);
    expect(Object.keys(r.body.erro.campos).sort()).toEqual(['conteudo', 'titulo', 'visibilidade']);
  });
  it('só o COO aprova (403 para os demais); só pendente aprova (422)', async () => {
    const a = (await t.n1.post('/api/artigos', corpo({ titulo: 'Artigo para aprovar depois' }))).body;
    for (const c of [t.n1, t.n2, t.usu, t.ges, t.adm]) expect((await c.post(`/api/artigos/${a.id_artigo}/aprovar`, {})).status).toBe(403);
    const ok = await t.coo.post(`/api/artigos/${a.id_artigo}/aprovar`, {});
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ status_artigo: 'APROVADO', aprovador_id: 6 });
    expect((await t.coo.post(`/api/artigos/${a.id_artigo}/aprovar`, {})).status).toBe(422);
    expect((await amb.ctx.db('notificacao').where({ tipo: 'artigo_aprovado', usuario_id: 4 })).length).toBeGreaterThan(0);
  });
  it('auditoria de criar e aprovar', async () => {
    const l = await amb.ctx.db('log_auditoria').where({ tabela_afetada: 'artigo_conhecimento' }).pluck('acao');
    expect(l).toEqual(expect.arrayContaining(['criar', 'aprovar']));
  });
});

describe('visibilidade de artigos (§5.10): interno oculto para USU e GES', () => {
  let publico: number, interno: number, pendente: number;
  beforeAll(async () => {
    publico = (await criarAprovado(t.n1, { titulo: 'VPN corporativa no Windows', visibilidade: 'publico' })).id_artigo;
    interno = (await criarAprovado(t.n1, { titulo: 'VPN: reset do certificado interno', visibilidade: 'interno' })).id_artigo;
    pendente = (await t.n1.post('/api/artigos', corpo({ titulo: 'VPN rascunho ainda pendente', visibilidade: 'publico' }))).body.id_artigo;
  });
  it('USU, GES e ADM veem só aprovados e públicos (lista, detalhe e sugestão)', async () => {
    for (const c of [t.usu, t.ges, t.adm, t.usu2]) {
      const lista = await c.get('/api/artigos?tamanho=100');
      expect(ids(lista)).toContain(publico);
      expect(ids(lista)).not.toContain(interno);
      expect(ids(lista)).not.toContain(pendente);
      expect((await c.get(`/api/artigos/${publico}`)).status).toBe(200);
      expect((await c.get(`/api/artigos/${interno}`)).status).toBe(404);
      expect((await c.get(`/api/artigos/${pendente}`)).status).toBe(404);
      const sug = await c.get('/api/artigos/sugestoes?titulo=problema com a VPN');
      expect(ids(sug)).toEqual([publico]);
      expect(JSON.stringify(sug.body)).not.toContain('certificado interno');
    }
  });
  it('filtro por visibilidade não fura o escopo', async () => {
    expect((await t.usu.get('/api/artigos?visibilidade=interno')).body.total).toBe(0);
  });
  it('N1/N2/COO veem o interno; pendente só o autor e o COO', async () => {
    for (const c of [t.n1, t.n2, t.coo]) expect(ids(await c.get('/api/artigos?tamanho=100'))).toContain(interno);
    expect(ids(await t.n1.get('/api/artigos?tamanho=100'))).toContain(pendente);
    expect(ids(await t.n2.get('/api/artigos?tamanho=100'))).not.toContain(pendente);
    expect(ids(await t.coo.get('/api/artigos?status=PENDENTE'))).toContain(pendente);
    expect((await t.n2.get(`/api/artigos/${pendente}`)).status).toBe(404);
  });
  it('sugestão para TI inclui o interno aprovado e nunca o pendente', async () => {
    const r = ids(await t.n1.get('/api/artigos/sugestoes?titulo=VPN certificado'));
    expect(r[0]).toBe(interno);
    expect(r).toContain(publico);
    expect(r).not.toContain(pendente);
  });
  it('voto em artigo interno por USU -> 404', async () => {
    expect((await t.usu.post(`/api/artigos/${interno}/votos`, { util: true })).status).toBe(404);
  });
});

describe('sugestão por título (unaccent)', () => {
  it('ignora acentos e maiúsculas e ordena por relevância', async () => {
    const forte = await criarAprovado(t.n2, { titulo: 'Configuração de e-mail no celular Android' });
    await criarAprovado(t.n2, { titulo: 'Acesso ao e-mail pelo navegador' });
    const r = await t.usu.get('/api/artigos/sugestoes?titulo=CONFIGURACAO do email no celular');
    expect(r.status).toBe(200);
    expect(r.body.itens[0].id_artigo).toBe(forte.id_artigo);
    expect(r.body.itens[0].relevancia).toBeGreaterThanOrEqual(2);
  });
  it('título curto -> 400; sem correspondência -> lista vazia; limita a 5', async () => {
    expect((await t.usu.get('/api/artigos/sugestoes?titulo=ab')).status).toBe(400);
    expect((await t.usu.get('/api/artigos/sugestoes?titulo=zzzzzz')).body.itens).toEqual([]);
    for (let i = 0; i < 7; i++) await criarAprovado(t.n1, { titulo: `Teclado sem resposta variação ${i}`, visibilidade: 'publico' });
    expect((await t.usu.get('/api/artigos/sugestoes?titulo=teclado')).body.itens).toHaveLength(5);
  });
  it('trata caracteres especiais sem quebrar (LIKE/SQL)', async () => {
    const r = await t.usu.get(`/api/artigos/sugestoes?titulo=${encodeURIComponent("100% '; DROP TABLE x; --")}`);
    expect(r.status).toBe(200);
  });
});

describe('votos (§4)', () => {
  it('8 votos concorrentes somam 8; contadores consistentes com a tabela de votos', async () => {
    const a = await criarAprovado(t.n1, { titulo: 'Como resetar a senha do sistema', visibilidade: 'publico' });
    const clientes = await Promise.all(Object.values(EMAILS).map((e) => logado(amb.app, e)));
    const rs = await Promise.all(clientes.map((c) => c.post(`/api/artigos/${a.id_artigo}/votos`, { util: true })));
    expect(rs.every((r) => r.status === 200)).toBe(true);
    const l = await amb.ctx.db('artigo_conhecimento').where({ id_artigo: a.id_artigo }).first();
    expect(l).toMatchObject({ votos_util_sim: 8, votos_util_nao: 0 });
    expect(Number((await amb.ctx.db('voto_artigo').where({ artigo_id: a.id_artigo }).count({ n: '*' }).first())!.n)).toBe(8);
  });
  it('voto repetido não duplica; mudar o voto move o contador', async () => {
    const a = await criarAprovado(t.n1, { titulo: 'Impressora: como trocar o toner', visibilidade: 'publico' });
    await t.usu.post(`/api/artigos/${a.id_artigo}/votos`, { util: true });
    await t.usu.post(`/api/artigos/${a.id_artigo}/votos`, { util: true });
    expect(await amb.ctx.db('artigo_conhecimento').where({ id_artigo: a.id_artigo }).first()).toMatchObject({ votos_util_sim: 1, votos_util_nao: 0 });
    const r = await t.usu.post(`/api/artigos/${a.id_artigo}/votos`, { util: false });
    expect(r.body).toMatchObject({ votos_util_sim: 0, votos_util_nao: 1 });
  });
  it('só artigo aprovado recebe voto (422); valor não booleano -> 400', async () => {
    const p = (await t.n1.post('/api/artigos', corpo({ titulo: 'Pendente sem voto possível' }))).body;
    expect((await t.n1.post(`/api/artigos/${p.id_artigo}/votos`, { util: true })).status).toBe(422);
    const a = await criarAprovado(t.n1, { titulo: 'Voto com valor inválido' });
    expect((await t.usu.post(`/api/artigos/${a.id_artigo}/votos`, { util: 'sim' })).status).toBe(400);
  });
});

describe('edição', () => {
  it('autor edita e o artigo volta a PENDENTE; outro N1/N2 não edita (403); COO edita', async () => {
    const a = await criarAprovado(t.n1, { titulo: 'Artigo que será editado depois' });
    expect((await t.n2.put(`/api/artigos/${a.id_artigo}`, corpo())).status).toBe(403);
    const ok = await t.n1.put(`/api/artigos/${a.id_artigo}`, corpo({ titulo: 'Artigo editado pelo autor' }));
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ status_artigo: 'PENDENTE', aprovador_id: null });
    expect((await t.usu.get(`/api/artigos/${a.id_artigo}`)).status).toBe(404); // saiu do ar até nova aprovação
    expect((await t.coo.put(`/api/artigos/${a.id_artigo}`, corpo({ titulo: 'Artigo editado pelo COO' }))).status).toBe(200);
  });
  it('versão antiga -> 409', async () => {
    const a = await criarAprovado(t.n1, { titulo: 'Artigo com versão controlada' });
    expect((await t.n1.put(`/api/artigos/${a.id_artigo}`, corpo({ versao: a.versao + 9 }))).status).toBe(409);
  });
});
