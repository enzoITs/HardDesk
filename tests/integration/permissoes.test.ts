import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { permissoes } from '../../src/server/policies/permissoes';
import { Cliente, criarAmbiente, EMAILS, logado, PERFIS_TODOS, type Ambiente } from '../helpers/app';

let amb: Ambiente;
beforeAll(async () => { amb = await criarAmbiente(); });
afterAll(async () => { await amb.encerrar(); });

type P = (typeof PERFIS_TODOS)[number];
const EMAIL_DO: Record<P, string> = { ADM: EMAILS.ADM, USU: EMAILS.USU, N1: EMAILS.N1, N2: EMAILS.N2, COO: EMAILS.COO, GES: EMAILS.GES };

// Matriz ESCRITA À MÃO a partir de §6 (não importada do código): quem pode cada rota.
// Cada rota é chamada com dados que não alteram o estado dos demais (ids/valores inexistentes ou inválidos),
// de modo que "permitido" = qualquer status diferente de 401/403.
const ROTAS: { metodo: 'get' | 'post' | 'put' | 'patch'; url: string; body?: unknown; permitidos: P[] }[] = [
  { metodo: 'get', url: '/api/setores', permitidos: ['ADM'] },
  { metodo: 'get', url: '/api/setores/999', permitidos: ['ADM'] },
  { metodo: 'post', url: '/api/setores', body: {}, permitidos: ['ADM'] },
  { metodo: 'put', url: '/api/setores/999', body: {}, permitidos: ['ADM'] },
  { metodo: 'patch', url: '/api/setores/999/status', body: {}, permitidos: ['ADM'] },
  { metodo: 'get', url: '/api/usuarios', permitidos: ['ADM'] },
  { metodo: 'get', url: '/api/usuarios/999', permitidos: ['ADM'] },
  { metodo: 'post', url: '/api/usuarios', body: {}, permitidos: ['ADM'] },
  { metodo: 'put', url: '/api/usuarios/999', body: {}, permitidos: ['ADM'] },
  { metodo: 'patch', url: '/api/usuarios/999/status', body: {}, permitidos: ['ADM'] },
  { metodo: 'post', url: '/api/usuarios/999/redefinir-senha', body: {}, permitidos: ['ADM'] },
  // E4 (§6): catálogo
  { metodo: 'get', url: '/api/servicos', permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'get', url: '/api/servicos/999', permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'post', url: '/api/servicos', body: {}, permitidos: ['ADM', 'COO'] },
  { metodo: 'put', url: '/api/servicos/999', body: {}, permitidos: ['ADM', 'COO'] },
  { metodo: 'patch', url: '/api/servicos/999/status', body: {}, permitidos: ['ADM', 'COO'] },
  // inventário
  { metodo: 'get', url: '/api/ativos', permitidos: ['ADM', 'N1', 'N2', 'COO'] },
  { metodo: 'get', url: '/api/ativos/999', permitidos: ['ADM', 'N1', 'N2', 'COO'] },
  { metodo: 'post', url: '/api/ativos', body: {}, permitidos: ['ADM', 'N1', 'N2', 'COO'] },
  { metodo: 'put', url: '/api/ativos/999', body: {}, permitidos: ['ADM', 'N1', 'N2', 'COO'] },
  { metodo: 'patch', url: '/api/ativos/999/status', body: {}, permitidos: ['ADM', 'N1', 'N2', 'COO'] },
  { metodo: 'post', url: '/api/ativos/999/transferir', body: {}, permitidos: ['ADM', 'N1', 'N2', 'COO'] },
  // chamados (E5): abrir é de todos; transições são autorizadas pela tabela de estados (403 só dentro da regra)
  { metodo: 'get', url: '/api/chamados', permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'get', url: '/api/chamados/999', permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'post', url: '/api/chamados', body: {}, permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'post', url: '/api/chamados/999/transicoes', body: {}, permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  // E6
  { metodo: 'get', url: '/api/chamados/999/mensagens', permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'post', url: '/api/chamados/999/mensagens', body: { texto: 'x' }, permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'post', url: '/api/chamados/999/pausar', body: {}, permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'post', url: '/api/chamados/999/retomar', body: {}, permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'get', url: '/api/anexos/999', permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'get', url: '/api/filas/n1', permitidos: ['N1', 'N2', 'COO'] },
  { metodo: 'get', url: '/api/filas/n2', permitidos: ['N2', 'COO'] },
  { metodo: 'get', url: '/api/minhas-pendencias', permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'get', url: '/api/notificacoes', permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'patch', url: '/api/notificacoes/999/lida', body: {}, permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  // E7 (§6)
  { metodo: 'post', url: '/api/chamados/999/avaliacao', body: {}, permitidos: ['USU', 'GES'] },
  { metodo: 'post', url: '/api/chamados/999/reabrir', body: {}, permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'get', url: '/api/artigos', permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'get', url: '/api/artigos/999', permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'get', url: '/api/artigos/sugestoes?titulo=abcd', permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'post', url: '/api/artigos', body: {}, permitidos: ['N1', 'N2'] },
  { metodo: 'put', url: '/api/artigos/999', body: {}, permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'post', url: '/api/artigos/999/aprovar', body: {}, permitidos: ['COO'] },
  { metodo: 'post', url: '/api/artigos/999/votos', body: {}, permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'get', url: '/api/painel/sla', permitidos: ['ADM', 'COO', 'N1', 'N2', 'GES'] },
  { metodo: 'get', url: '/api/opcoes/setores', permitidos: ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] },
  { metodo: 'get', url: '/api/opcoes/usuarios', permitidos: ['ADM', 'N1', 'N2', 'COO'] },
  // parâmetros de SLA
  { metodo: 'get', url: '/api/parametros-sla', permitidos: ['ADM', 'N1', 'N2', 'COO'] },
  { metodo: 'put', url: '/api/parametros-sla', body: {}, permitidos: ['ADM', 'COO'] },
];

describe('matriz de permissões (6 perfis + anônimo)', () => {
  for (const rota of ROTAS) {
    describe(`${rota.metodo.toUpperCase()} ${rota.url}`, () => {
      it('anônimo -> 401', async () => {
        const c = await new Cliente(amb.app).iniciar();
        const r = await c[rota.metodo](rota.url, rota.body as object);
        expect(r.status).toBe(401);
      });
      for (const perfil of PERFIS_TODOS) {
        const ok = rota.permitidos.includes(perfil);
        it(`${perfil} -> ${ok ? 'permitido' : '403'}`, async () => {
          const c = await logado(amb.app, EMAIL_DO[perfil]);
          const r = await c[rota.metodo](rota.url, rota.body as object);
          if (ok) expect([401, 403]).not.toContain(r.status);
          else expect(r.status).toBe(403);
        });
      }
    });
  }
  it('rotas autenticadas gerais acessíveis a todos os perfis (me, trocar-senha com dados inválidos)', async () => {
    for (const p of PERFIS_TODOS) {
      const c = await logado(amb.app, EMAIL_DO[p]);
      expect((await c.get('/api/me')).status).toBe(200);
      expect((await c.post('/api/trocar-senha', { senha_atual: 'x', nova_senha: 'y' })).status).toBe(400);
    }
  });
});

// E8-T02: todas as chaves de §6, escritas à mão (perfis esperados + uma rota representativa da matriz acima).
// `rota: null` = ação decidida pela tabela de transições do chamado (coberta em maquina-estados e chamados-transicoes).
const TODOS: P[] = ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'];
const CHAVES_6: Record<string, { perfis: P[]; rota: { metodo: string; url: string } | null }> = {
  'usuario.gerenciar': { perfis: ['ADM'], rota: { metodo: 'get', url: '/api/usuarios' } },
  'setor.gerenciar': { perfis: ['ADM'], rota: { metodo: 'get', url: '/api/setores' } },
  'catalogo.editar': { perfis: ['ADM', 'COO'], rota: { metodo: 'post', url: '/api/servicos' } },
  'catalogo.consultar': { perfis: TODOS, rota: { metodo: 'get', url: '/api/servicos' } },
  'inventario.editar': { perfis: ['ADM', 'N1', 'N2', 'COO'], rota: { metodo: 'post', url: '/api/ativos' } },
  'inventario.consultar': { perfis: ['ADM', 'N1', 'N2', 'COO'], rota: { metodo: 'get', url: '/api/ativos' } },
  'parametro_sla.editar': { perfis: ['ADM', 'COO'], rota: { metodo: 'put', url: '/api/parametros-sla' } },
  'parametro_sla.consultar': { perfis: ['ADM', 'N1', 'N2', 'COO'], rota: { metodo: 'get', url: '/api/parametros-sla' } },
  'chamado.abrir': { perfis: TODOS, rota: { metodo: 'post', url: '/api/chamados' } },
  'chamado.aprovar_servico': { perfis: ['GES', 'COO'], rota: null },
  'chamado.alterar_prioridade': { perfis: ['N1', 'N2', 'COO'], rota: null },
  'chamado.assumir': { perfis: ['N1', 'N2', 'COO'], rota: null },
  'chamado.escalar': { perfis: ['N1', 'N2'], rota: null },
  'chamado.redistribuir': { perfis: ['N2', 'COO'], rota: null },
  'fila.n1': { perfis: ['N1', 'N2', 'COO'], rota: { metodo: 'get', url: '/api/filas/n1' } },
  'fila.n2': { perfis: ['N2', 'COO'], rota: { metodo: 'get', url: '/api/filas/n2' } },
  'mensagem.interna': { perfis: ['N1', 'N2', 'COO'], rota: null },
  'chamado.avaliar': { perfis: ['USU', 'GES'], rota: { metodo: 'post', url: '/api/chamados/999/avaliacao' } },
  'artigo.criar': { perfis: ['N1', 'N2'], rota: { metodo: 'post', url: '/api/artigos' } },
  'artigo.aprovar': { perfis: ['COO'], rota: { metodo: 'post', url: '/api/artigos/999/aprovar' } },
  'artigo.consultar': { perfis: TODOS, rota: { metodo: 'get', url: '/api/artigos' } },
  'painel.consultar': { perfis: ['ADM', 'COO', 'N1', 'N2', 'GES'], rota: { metodo: 'get', url: '/api/painel/sla' } },
  'opcoes.usuarios': { perfis: ['ADM', 'N1', 'N2', 'COO'], rota: { metodo: 'get', url: '/api/opcoes/usuarios' } },
};

describe('E8-T02: todas as chaves de permissão de §6 x 6 perfis', () => {
  it('o código não tem chave que a tabela de §6 não conhece, nem o contrário', () => {
    expect(Object.keys(permissoes).sort()).toEqual(Object.keys(CHAVES_6).sort());
  });
  for (const [chave, esperado] of Object.entries(CHAVES_6)) {
    it(`${chave}: perfis do código = §6`, () => {
      expect([...(permissoes as Record<string, readonly string[]>)[chave]].sort()).toEqual([...esperado.perfis].sort());
    });
    if (esperado.rota) {
      it(`${chave}: a rota representativa está na matriz com os mesmos perfis`, () => {
        const r = ROTAS.find((x) => x.metodo === esperado.rota!.metodo && x.url === esperado.rota!.url);
        expect(r, `${esperado.rota!.metodo} ${esperado.rota!.url} fora da matriz`).toBeDefined();
        expect([...r!.permitidos].sort()).toEqual([...esperado.perfis].sort());
      });
    }
  }
});
