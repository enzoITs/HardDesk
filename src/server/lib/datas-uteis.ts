import { DateTime } from 'luxon';

/**
 * Cálculo de prazo em horas úteis (§5.3). Funções puras: entrada e saída em instantes UTC (Date),
 * contas no fuso do calendário. Não usa aritmética de dias corridos: percorre dia a dia.
 */
export interface Calendario {
  zona: string;
  /** Hora de início do expediente (07:00). */
  horaInicio: number;
  /** Hora de fim do expediente (18:00). */
  horaFim: number;
  /** Datas de feriado 'YYYY-MM-DD' (desafio opcional; vazio por padrão, L07). */
  feriados: ReadonlySet<string>;
}

export const calendarioPadrao = (zona = 'America/Sao_Paulo', feriados: Iterable<string> = []): Calendario => ({
  zona, horaInicio: 7, horaFim: 18, feriados: new Set(feriados),
});

export const SEGUNDOS_UTEIS_POR_DIA = (cal: Calendario) => (cal.horaFim - cal.horaInicio) * 3600;

const diaUtil = (d: DateTime, cal: Calendario) => d.weekday <= 5 && !cal.feriados.has(d.toISODate()!);
const janela = (d: DateTime, cal: Calendario) => ({
  ini: d.startOf('day').set({ hour: cal.horaInicio }),
  fim: d.startOf('day').set({ hour: cal.horaFim }),
});
const proximoDia = (d: DateTime) => d.startOf('day').plus({ days: 1 });
const secs = (a: DateTime, b: DateTime) => (b.toMillis() - a.toMillis()) / 1000;

/** Soma `segundos` úteis a partir de `inicio`. 0 segundos devolve o próprio instante. */
export function somarSegundosUteis(inicio: Date, segundos: number, cal: Calendario): Date {
  if (!(segundos > 0)) return new Date(inicio);
  let cursor: DateTime = DateTime.fromJSDate(inicio, { zone: cal.zona });
  let restante = segundos;
  for (let guarda = 0; guarda < 100_000; guarda++) {
    if (diaUtil(cursor, cal)) {
      const { ini, fim } = janela(cursor, cal);
      if (cursor < ini) cursor = ini;
      if (cursor < fim) {
        const disponivel = secs(cursor, fim);
        if (restante <= disponivel) return cursor.plus({ milliseconds: Math.round(restante * 1000) }).toJSDate();
        restante -= disponivel;
      }
    }
    cursor = proximoDia(cursor);
  }
  throw new Error('somarSegundosUteis: prazo fora do alcance');
}

/** Segundos úteis entre dois instantes (0 se b <= a). Inverso de somarSegundosUteis dentro do expediente. */
export function segundosUteisEntre(a: Date, b: Date, cal: Calendario): number {
  if (b <= a) return 0;
  const fimTotal = DateTime.fromJSDate(b, { zone: cal.zona });
  let cursor: DateTime = DateTime.fromJSDate(a, { zone: cal.zona });
  let total = 0;
  while (cursor < fimTotal) {
    if (diaUtil(cursor, cal)) {
      const { ini, fim } = janela(cursor, cal);
      const de = cursor > ini ? cursor : ini;
      const ate = fimTotal < fim ? fimTotal : fim;
      if (ate > de) total += secs(de, ate);
    }
    cursor = proximoDia(cursor);
  }
  return total;
}

/** Percentual do prazo útil já consumido entre `inicio` e `prazo` no instante `agora` (para o alerta de 80%, RN04). */
export function percentualConsumido(inicio: Date, prazo: Date, agora: Date, cal: Calendario): number {
  const total = segundosUteisEntre(inicio, prazo, cal);
  if (total <= 0) return agora >= prazo ? 100 : 0;
  return (segundosUteisEntre(inicio, agora < prazo ? agora : prazo, cal) / total) * 100;
}
