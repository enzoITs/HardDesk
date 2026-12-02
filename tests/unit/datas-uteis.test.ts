import { describe, expect, it } from 'vitest';
import { calendarioPadrao, segundosUteisEntre, somarSegundosUteis } from '../../src/server/lib/datas-uteis';

const cal = calendarioPadrao();
// Horário de Brasília (UTC-3, sem horário de verão). 2026-03-02 é segunda-feira.
const br = (s: string) => new Date(`${s}:00-03:00`);
const mostra = (d: Date) => d.toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 16).replace(' ', 'T');
const H = 3600;

describe('somarSegundosUteis (§5.3)', () => {
  const casos: [string, string, number, string][] = [
    ['sexta 17:00 + 1 h -> sexta 18:00', '2026-03-06T17:00', 1 * H, '2026-03-06T18:00'],
    ['sexta 17:00 + 2 h -> segunda 08:00', '2026-03-06T17:00', 2 * H, '2026-03-09T08:00'],
    ['segunda 06:00 + 1 h -> segunda 08:00', '2026-03-02T06:00', 1 * H, '2026-03-02T08:00'],
    ['terça 18:30 + 1 h -> quarta 08:00', '2026-03-03T18:30', 1 * H, '2026-03-04T08:00'],
    ['sábado 10:00 + 0,5 h -> segunda 07:30', '2026-03-07T10:00', 0.5 * H, '2026-03-09T07:30'],
    ['segunda 07:00 + 11 h -> segunda 18:00', '2026-03-02T07:00', 11 * H, '2026-03-02T18:00'],
    ['segunda 07:00 + 11 h + 1 s -> terça 07:00:01 (não pula antes do fim)', '2026-03-02T07:00', 11 * H + 1, '2026-03-03T07:00'],
    ['quarta 10:00 + 24 h -> sexta 12:00', '2026-03-04T10:00', 24 * H, '2026-03-06T12:00'],
    ['segunda 07:00 + 72 h -> terça seguinte 13:00', '2026-03-02T07:00', 72 * H, '2026-03-10T13:00'],
    ['domingo 23:00 + 1 h -> segunda 08:00', '2026-03-08T23:00', 1 * H, '2026-03-09T08:00'],
    ['sexta 18:00 + 0,5 h -> segunda 07:30', '2026-03-06T18:00', 0.5 * H, '2026-03-09T07:30'],
  ];
  for (const [nome, ini, seg, esperado] of casos)
    it(nome, () => expect(mostra(somarSegundosUteis(br(ini), seg, cal))).toBe(esperado));

  it('0 segundos devolve o próprio instante (mesmo fora do expediente)', () => {
    const t = br('2026-03-07T10:00');
    expect(somarSegundosUteis(t, 0, cal).getTime()).toBe(t.getTime());
  });
  it('não altera o Date de entrada', () => {
    const t = br('2026-03-02T09:00');
    const antes = t.getTime();
    somarSegundosUteis(t, 5 * H, cal);
    expect(t.getTime()).toBe(antes);
  });
  it('trabalha em UTC na entrada e na saída (fronteira do dia em UTC não interfere)', () => {
    // 2026-03-02T20:30Z = 17:30 em Brasília
    expect(mostra(somarSegundosUteis(new Date('2026-03-02T20:30:00Z'), 1 * H, cal))).toBe('2026-03-03T07:30');
  });
  it('feriado não conta (desafio opcional): feriado em sexta empurra para segunda', () => {
    const c = calendarioPadrao('America/Sao_Paulo', ['2026-03-06']);
    expect(mostra(somarSegundosUteis(br('2026-03-05T17:00'), 2 * H, c))).toBe('2026-03-09T08:00');
  });
  it('feriado no meio do prazo (quarta) adiciona um dia útil', () => {
    const c = calendarioPadrao('America/Sao_Paulo', ['2026-03-04']);
    expect(mostra(somarSegundosUteis(br('2026-03-02T07:00'), 33 * H, c))).toBe('2026-03-05T18:00');
    expect(mostra(somarSegundosUteis(br('2026-03-02T07:00'), 33 * H, cal))).toBe('2026-03-04T18:00');
  });
});

describe('segundosUteisEntre', () => {
  it('mesmo dia dentro do expediente', () => expect(segundosUteisEntre(br('2026-03-02T09:00'), br('2026-03-02T11:30'), cal)).toBe(2.5 * H));
  it('ignora noite e fim de semana', () => {
    expect(segundosUteisEntre(br('2026-03-06T17:00'), br('2026-03-09T08:00'), cal)).toBe(2 * H);
  });
  it('fora do expediente vale 0', () => {
    expect(segundosUteisEntre(br('2026-03-07T09:00'), br('2026-03-08T20:00'), cal)).toBe(0);
    expect(segundosUteisEntre(br('2026-03-02T18:30'), br('2026-03-03T06:30'), cal)).toBe(0);
  });
  it('b <= a vale 0', () => expect(segundosUteisEntre(br('2026-03-03T10:00'), br('2026-03-02T10:00'), cal)).toBe(0));
  it('uma semana inteira = 55 h', () => expect(segundosUteisEntre(br('2026-03-02T00:00'), br('2026-03-09T00:00'), cal)).toBe(55 * H));
  it('propriedade: somar(a, entre(a, b)) = b para b dentro do expediente', () => {
    const a = br('2026-03-04T10:15');
    for (const b of ['2026-03-04T15:00', '2026-03-05T09:30', '2026-03-09T17:59', '2026-03-12T07:01']) {
      expect(somarSegundosUteis(a, segundosUteisEntre(a, br(b), cal), cal).getTime()).toBe(br(b).getTime());
    }
  });
});

describe('pausa no meio (E6, §5.4, L21)', () => {
  it('Alta aberto segunda 07:00 (solução 8 h = segunda 15:00), pausa segunda 10:00, retomada terça 09:00 -> novo prazo terça 14:00', () => {
    const abertura = br('2026-03-02T07:00');
    const prazo = somarSegundosUteis(abertura, 8 * H, cal);
    expect(mostra(prazo)).toBe('2026-03-02T15:00');
    const inicioPausa = br('2026-03-02T10:00');
    const retomada = br('2026-03-03T09:00');
    const restante = segundosUteisEntre(inicioPausa, prazo, cal);
    expect(restante).toBe(5 * H);
    expect(mostra(somarSegundosUteis(retomada, restante, cal))).toBe('2026-03-03T14:00');
  });
});
