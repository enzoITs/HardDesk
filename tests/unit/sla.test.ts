import { describe, expect, it } from 'vitest';
import { calendarioPadrao } from '../../src/server/lib/datas-uteis';
import { calcularPrazos, horasDeSla, type ParametrosSla } from '../../src/server/services/sla';

const cal = calendarioPadrao();
const br = (s: string) => new Date(`${s}:00-03:00`);
const mostra = (d: Date) => d.toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 16).replace(' ', 'T');
// §5.2
const param: ParametrosSla = {
  CRITICA: { sla_resposta_horas: 0.5, sla_solucao_horas: 4 }, ALTA: { sla_resposta_horas: 1, sla_solucao_horas: 8 },
  MEDIA: { sla_resposta_horas: 4, sla_solucao_horas: 24 }, BAIXA: { sla_resposta_horas: 8, sla_solucao_horas: 72 },
};
const padrao = { sla_proprio: false, sla_resposta_horas: null, sla_solucao_horas: null };

describe('RN02: prazos de SLA', () => {
  it('usa parametro_sla quando o serviço não tem SLA próprio', () => {
    expect(horasDeSla(padrao, param, 'ALTA')).toEqual({ resposta: 1, solucao: 8 });
    expect(horasDeSla(padrao, param, 'CRITICA')).toEqual({ resposta: 0.5, solucao: 4 });
  });
  it('serviço com SLA próprio ignora a prioridade', () => {
    const s = { sla_proprio: true, sla_resposta_horas: 0.25, sla_solucao_horas: 2 };
    expect(horasDeSla(s, param, 'BAIXA')).toEqual({ resposta: 0.25, solucao: 2 });
  });
  it('Alta aberta sexta 17:00: resposta sexta 18:00, solução segunda 15:00', () => {
    const p = calcularPrazos(br('2026-03-06T17:00'), padrao, param, 'ALTA', cal);
    expect(mostra(p.prazo_resposta)).toBe('2026-03-06T18:00');
    expect(mostra(p.prazo_solucao)).toBe('2026-03-09T14:00'); // 1 h sexta + 7 h segunda
  });
  it('Crítica aberta segunda 06:00: resposta 07:30, solução 11:00', () => {
    const p = calcularPrazos(br('2026-03-02T06:00'), padrao, param, 'CRITICA', cal);
    expect(mostra(p.prazo_resposta)).toBe('2026-03-02T07:30');
    expect(mostra(p.prazo_solucao)).toBe('2026-03-02T11:00');
  });
  it('segundos pausados já concluídos empurram o prazo de solução', () => {
    const p = calcularPrazos(br('2026-03-02T07:00'), padrao, param, 'ALTA', cal, 3600);
    expect(mostra(p.prazo_solucao)).toBe('2026-03-02T16:00');
    expect(mostra(p.prazo_resposta)).toBe('2026-03-02T08:00');
  });
});
