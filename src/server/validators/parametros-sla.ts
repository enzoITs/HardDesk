import { z } from 'zod';

export const PRIORIDADES = ['CRITICA', 'ALTA', 'MEDIA', 'BAIXA'] as const;
export type Prioridade = (typeof PRIORIDADES)[number];

const linha = z.object({
  prioridade: z.enum(PRIORIDADES, { message: 'Prioridade inválida' }),
  sla_resposta_horas: z.coerce.number({ message: 'Informe um número' }).positive('Deve ser maior que zero').max(9999),
  sla_solucao_horas: z.coerce.number({ message: 'Informe um número' }).positive('Deve ser maior que zero').max(9999),
  versao: z.coerce.number().int().positive().optional(),
});

export const parametrosBody = z.object({ parametros: z.array(linha) }).superRefine((b, ctx) => {
  const vistos = new Set(b.parametros.map((p) => p.prioridade));
  if (vistos.size !== 4 || b.parametros.length !== 4)
    ctx.addIssue({ code: 'custom', path: ['parametros'], message: 'Informe as quatro prioridades, sem repetir' });
  b.parametros.forEach((p) => {
    if (p.sla_solucao_horas <= p.sla_resposta_horas)
      ctx.addIssue({ code: 'custom', path: [`parametros.${p.prioridade}`], message: 'O SLA de solução deve ser maior que o de resposta' });
  });
  if (vistos.size === 4) {
    // L11: Crítica <= Alta <= Média <= Baixa, em resposta e em solução
    const m = Object.fromEntries(b.parametros.map((p) => [p.prioridade, p]));
    for (let i = 0; i < 3; i++) {
      const a = m[PRIORIDADES[i]], z2 = m[PRIORIDADES[i + 1]];
      if (a.sla_resposta_horas > z2.sla_resposta_horas || a.sla_solucao_horas > z2.sla_solucao_horas)
        ctx.addIssue({ code: 'custom', path: [`parametros.${z2.prioridade}`], message: `Prazos devem seguir a ordem Crítica ≤ Alta ≤ Média ≤ Baixa (${a.prioridade} é maior que ${z2.prioridade})` });
    }
  }
});
export type ParametrosEntrada = z.infer<typeof parametrosBody>;
