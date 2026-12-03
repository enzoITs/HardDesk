import { describe, expect, it } from 'vitest';
import { decidirReabertura } from '../../src/server/lib/reabertura';

const res = new Date('2026-03-02T15:00:00Z');
const mais = (ms: number) => new Date(res.getTime() + ms);
const DIA = 86_400_000;

describe('RN09: reabertura (§5.8)', () => {
  it('dentro de 5 dias e com 0 ou 1 reabertura -> REABRIR', () => {
    expect(decidirReabertura(res, 0, mais(1000))).toBe('REABRIR');
    expect(decidirReabertura(res, 1, mais(2 * DIA))).toBe('REABRIR');
  });
  it('no instante exato dos 5 dias ainda é permitido', () => expect(decidirReabertura(res, 0, mais(5 * DIA))).toBe('REABRIR'));
  it('5 dias + 1 segundo -> EXPIRADO', () => expect(decidirReabertura(res, 0, mais(5 * DIA + 1000))).toBe('EXPIRADO'));
  it('com 2 reaberturas feitas, a terceira tentativa vira NOVO_CHAMADO', () => {
    expect(decidirReabertura(res, 2, mais(DIA))).toBe('NOVO_CHAMADO');
    expect(decidirReabertura(res, 5, mais(DIA))).toBe('NOVO_CHAMADO');
  });
  it('prazo expirado vale mesmo com 2 reaberturas', () => expect(decidirReabertura(res, 2, mais(6 * DIA))).toBe('EXPIRADO'));
  it('resolvido há 5 dias corridos cobre fim de semana (dias corridos, não úteis)', () => {
    const sexta = new Date('2026-03-06T20:00:00Z');
    expect(decidirReabertura(sexta, 0, new Date('2026-03-11T20:00:00Z'))).toBe('REABRIR');
    expect(decidirReabertura(sexta, 0, new Date('2026-03-11T20:00:01Z'))).toBe('EXPIRADO');
  });
});
