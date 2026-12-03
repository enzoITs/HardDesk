import { describe, expect, it } from 'vitest';
import { ErroApp } from '../../src/server/lib/erros';
import { ESTADOS_FINAIS, STATUS, TRANSICOES, acoesDisponiveis, validarTransicao, type Status } from '../../src/server/services/maquina-estados';

const status = (e: unknown) => (e as ErroApp).status;
const tenta = (fn: () => unknown) => { try { fn(); return 0; } catch (e) { return status(e); } };

// As 15 linhas de §5.7, escritas à mão: [de, para, perfis que executam (ou 'sistema')]
const TABELA_5_7: [Status, Status, string[]][] = [
  ['AGUARDANDO_APROVACAO', 'NOVO', ['GES', 'COO']],
  ['AGUARDANDO_APROVACAO', 'REPROVADO', ['GES', 'COO']],
  ['NOVO', 'EM_ATENDIMENTO', ['N1', 'N2']],
  ['NOVO', 'CANCELADO', ['N1', 'N2', 'COO', 'solicitante']],
  ['EM_ATENDIMENTO', 'AGUARDANDO_USUARIO', ['N1', 'N2']],
  ['EM_ATENDIMENTO', 'AGUARDANDO_TERCEIRO', ['N1', 'N2']],
  ['EM_ATENDIMENTO', 'ESCALADO_N2', ['N1']],
  ['EM_ATENDIMENTO', 'RESOLVIDO', ['N1', 'N2']],
  ['ESCALADO_N2', 'EM_ATENDIMENTO', ['N2']],
  ['AGUARDANDO_USUARIO', 'EM_ATENDIMENTO', ['N1', 'N2', 'solicitante']],
  ['AGUARDANDO_USUARIO', 'RESOLVIDO', ['sistema']],
  ['AGUARDANDO_TERCEIRO', 'EM_ATENDIMENTO', ['N1', 'N2']],
  ['RESOLVIDO', 'FECHADO', ['solicitante', 'sistema']],
  ['RESOLVIDO', 'REABERTO', ['solicitante']],
  ['REABERTO', 'EM_ATENDIMENTO', ['N1', 'N2']],
];

describe('máquina de estados: cobertura da tabela de §5.7', () => {
  it.each(TABELA_5_7)('%s -> %s existe na tabela de dados', (de, para, quem) => {
    const linhas = TRANSICOES.filter((t) => t.de.includes(de) && t.para === para);
    expect(linhas.length).toBeGreaterThan(0);
    for (const q of quem) {
      if (q === 'sistema') expect(linhas.some((l) => l.sistema)).toBe(true);
      else if (q === 'solicitante') expect(linhas.some((l) => l.solicitante)).toBe(true);
      else expect(linhas.some((l) => l.perfis.includes(q as never))).toBe(true);
    }
  });
  it('nenhuma transição fora de §5.7 (exceto as ações sem mudança de status)', () => {
    for (const t of TRANSICOES.filter((x) => x.para !== 'MESMO'))
      for (const de of t.de) expect(TABELA_5_7.some(([d, p]) => d === de && p === t.para), `${de} -> ${t.para}`).toBe(true);
  });
  it('ações de sistema não são executáveis por nenhum perfil', () => {
    for (const p of ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] as const) {
      expect(tenta(() => validarTransicao('RESOLVIDO', 'fechar_automatico', p, true, {}))).toBe(403);
      expect(tenta(() => validarTransicao('AGUARDANDO_USUARIO', 'resolver_automatico', p, true, {}))).toBe(403);
    }
  });
  it('resolver exige solução, causa e tempo gasto', () => {
    expect(tenta(() => validarTransicao('EM_ATENDIMENTO', 'resolver', 'N1', false, { dados: { solucao: 'x', causa: 'y' } }))).toBe(422);
    expect(tenta(() => validarTransicao('EM_ATENDIMENTO', 'resolver', 'N1', false, { dados: { solucao: 'x', causa: 'y', tempo_gasto_minutos: 0 } }))).toBe(0);
    expect(tenta(() => validarTransicao('EM_ATENDIMENTO', 'resolver', 'USU', true, { dados: { solucao: 'x', causa: 'y', tempo_gasto_minutos: 5 } }))).toBe(403);
  });
  it('avaliar: só o solicitante USU/GES (L35); ADM solicitante e terceiros não', () => {
    const d = { dados: { nota_atendimento: 5 } };
    expect(tenta(() => validarTransicao('RESOLVIDO', 'avaliar', 'USU', true, d))).toBe(0);
    expect(tenta(() => validarTransicao('RESOLVIDO', 'avaliar', 'GES', true, d))).toBe(0);
    expect(tenta(() => validarTransicao('RESOLVIDO', 'avaliar', 'ADM', true, d))).toBe(403);
    expect(tenta(() => validarTransicao('RESOLVIDO', 'avaliar', 'USU', false, d))).toBe(403);
    expect(tenta(() => validarTransicao('RESOLVIDO', 'avaliar', 'N1', false, d))).toBe(403);
  });
});

describe('máquina de estados (§5.7): transições do encontro 5', () => {
  it('aprovar: Aguardando aprovação -> Novo por GES e COO', () => {
    for (const p of ['GES', 'COO'] as const) expect(validarTransicao('AGUARDANDO_APROVACAO', 'aprovar', p, false, {}).para).toBe('NOVO');
  });
  it('aprovar por outros perfis -> 403, mesmo sendo solicitante', () => {
    for (const p of ['ADM', 'USU', 'N1', 'N2'] as const) expect(tenta(() => validarTransicao('AGUARDANDO_APROVACAO', 'aprovar', p, true, {}))).toBe(403);
  });
  it('reprovar exige comentário (motivo): ausente -> 422 com campos', () => {
    expect(tenta(() => validarTransicao('AGUARDANDO_APROVACAO', 'reprovar', 'GES', false, {}))).toBe(422);
    expect(tenta(() => validarTransicao('AGUARDANDO_APROVACAO', 'reprovar', 'GES', false, { comentario: '   ' }))).toBe(422);
    expect(validarTransicao('AGUARDANDO_APROVACAO', 'reprovar', 'COO', false, { comentario: 'sem verba' }).para).toBe('REPROVADO');
    try { validarTransicao('AGUARDANDO_APROVACAO', 'reprovar', 'GES', false, {}); } catch (e) { expect((e as ErroApp).campos).toHaveProperty('comentario'); }
  });
  it('cancelar: Novo -> Cancelado pelo solicitante ou TI, com motivo', () => {
    expect(validarTransicao('NOVO', 'cancelar', 'USU', true, { comentario: 'não preciso mais' }).para).toBe('CANCELADO');
    expect(validarTransicao('NOVO', 'cancelar', 'N1', false, { comentario: 'duplicado' }).para).toBe('CANCELADO');
    expect(tenta(() => validarTransicao('NOVO', 'cancelar', 'USU', false, { comentario: 'x' }))).toBe(403); // usuário que não é o solicitante
    expect(tenta(() => validarTransicao('NOVO', 'cancelar', 'USU', true, {}))).toBe(422);
  });
  it('alterar_prioridade: N1/N2/COO, exige justificativa e prioridade', () => {
    for (const p of ['N1', 'N2', 'COO'] as const)
      expect(validarTransicao('EM_ATENDIMENTO', 'alterar_prioridade', p, false, { comentario: 'impacto maior', dados: { prioridade: 'ALTA' } }).para).toBe('MESMO');
    expect(tenta(() => validarTransicao('EM_ATENDIMENTO', 'alterar_prioridade', 'N1', false, { dados: { prioridade: 'ALTA' } }))).toBe(422);
    expect(tenta(() => validarTransicao('EM_ATENDIMENTO', 'alterar_prioridade', 'N1', false, { comentario: 'x' }))).toBe(422);
    expect(tenta(() => validarTransicao('EM_ATENDIMENTO', 'alterar_prioridade', 'USU', true, { comentario: 'x', dados: { prioridade: 'ALTA' } }))).toBe(403);
  });
  it('transição fora da tabela -> 422 (pelo menos uma proibida por estado)', () => {
    const proibidas: [Status, string][] = [
      ['AGUARDANDO_APROVACAO', 'cancelar'], ['NOVO', 'aprovar'], ['NOVO', 'reprovar'], ['EM_ATENDIMENTO', 'cancelar'],
      ['AGUARDANDO_USUARIO', 'aprovar'], ['AGUARDANDO_TERCEIRO', 'cancelar'], ['ESCALADO_N2', 'aprovar'],
      ['RESOLVIDO', 'cancelar'], ['REABERTO', 'aprovar'], ['FECHADO', 'cancelar'], ['CANCELADO', 'aprovar'], ['REPROVADO', 'aprovar'],
    ];
    for (const [s, a] of proibidas) expect(tenta(() => validarTransicao(s, a, 'COO', false, { comentario: 'x' }))).toBe(422);
    expect(tenta(() => validarTransicao('NOVO', 'inexistente', 'COO', false, {}))).toBe(422);
  });
  it('estados finais não têm transição de saída', () => {
    for (const f of ESTADOS_FINAIS) expect(TRANSICOES.filter((t) => t.de.includes(f))).toEqual([]);
  });
  it('todo estado de origem e destino da tabela existe', () => {
    for (const t of TRANSICOES) {
      for (const d of t.de) expect(STATUS).toContain(d);
      if (t.para !== 'MESMO') expect(STATUS).toContain(t.para);
    }
  });
  it('acoesDisponiveis reflete perfil e solicitante', () => {
    expect(acoesDisponiveis('NOVO', 'USU', true)).toEqual(['cancelar']);
    expect(acoesDisponiveis('NOVO', 'USU', false)).toEqual([]);
    expect(acoesDisponiveis('AGUARDANDO_APROVACAO', 'GES', false)).toEqual(expect.arrayContaining(['aprovar', 'reprovar']));
  });
});
