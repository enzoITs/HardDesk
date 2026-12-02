import { describe, expect, it } from 'vitest';
import { calcularPrioridade, type Impacto, type MatrizPrioridade, type PrioridadeChamado, type Urgencia } from '../../src/server/services/prioridade';

// Tabela de §5.1 escrita à mão (impacto x urgência), independente do seed.
const ESPERADO: Record<Impacto, Record<Urgencia, PrioridadeChamado>> = {
  SO_EU:        { BAIXA: 'BAIXA', MEDIA: 'BAIXA',   ALTA: 'MEDIA' },
  MEU_SETOR:    { BAIXA: 'BAIXA', MEDIA: 'MEDIA',   ALTA: 'ALTA' },
  TODA_FILIAL:  { BAIXA: 'MEDIA', MEDIA: 'ALTA',    ALTA: 'CRITICA' },
  TODA_EMPRESA: { BAIXA: 'ALTA',  MEDIA: 'CRITICA', ALTA: 'CRITICA' },
};
const matriz: MatrizPrioridade = {};
for (const i of Object.keys(ESPERADO) as Impacto[]) for (const u of Object.keys(ESPERADO[i]) as Urgencia[]) matriz[`${i}|${u}`] = ESPERADO[i][u];

describe('RN01: matriz de prioridade', () => {
  for (const i of Object.keys(ESPERADO) as Impacto[])
    for (const u of Object.keys(ESPERADO[i]) as Urgencia[])
      it(`${i} x ${u} = ${ESPERADO[i][u]}`, () => expect(calcularPrioridade(matriz, i, u)).toBe(ESPERADO[i][u]));

  it('caso fixo da especificação: toda a filial + alta = crítica', () => expect(calcularPrioridade(matriz, 'TODA_FILIAL', 'ALTA')).toBe('CRITICA'));
  it('usa a matriz recebida (tabela editável): trocar a célula muda o resultado', () => {
    expect(calcularPrioridade({ ...matriz, 'SO_EU|BAIXA': 'CRITICA' }, 'SO_EU', 'BAIXA')).toBe('CRITICA');
  });
  it('célula ausente -> erro de regra (422)', () => expect(() => calcularPrioridade({}, 'SO_EU', 'BAIXA')).toThrow(/Matriz/));
});
