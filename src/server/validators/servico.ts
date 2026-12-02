import { z } from 'zod';
import { statusSchema, versaoOpcional } from './comuns';

const horas = (msg: string) =>
  z.coerce.number({ message: msg }).positive('Deve ser maior que zero').max(9999, 'Máximo 9999 horas')
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, 'No máximo 2 casas decimais');

export const servicoSchema = z
  .object({
    categoria: z.string().trim().min(2, 'Mín. 2 caracteres').max(60, 'Máximo 60 caracteres'),
    subcategoria: z.string().trim().min(2, 'Mín. 2 caracteres').max(80, 'Máximo 80 caracteres'),
    descricao: z.string().trim().max(300, 'Máximo 300 caracteres').nullish(),
    sla_proprio: z.boolean().default(false),
    sla_resposta_horas: horas('Informe um número').nullish(),
    sla_solucao_horas: horas('Informe um número').nullish(),
    exige_aprovacao: z.boolean().default(false),
    versao: versaoOpcional,
  })
  .superRefine((d, ctx) => {
    if (!d.sla_proprio) return;
    if (d.sla_resposta_horas == null) ctx.addIssue({ code: 'custom', path: ['sla_resposta_horas'], message: 'Obrigatório quando o serviço tem SLA próprio' });
    if (d.sla_solucao_horas == null) ctx.addIssue({ code: 'custom', path: ['sla_solucao_horas'], message: 'Obrigatório quando o serviço tem SLA próprio' });
    if (d.sla_resposta_horas != null && d.sla_solucao_horas != null && d.sla_solucao_horas <= d.sla_resposta_horas)
      ctx.addIssue({ code: 'custom', path: ['sla_solucao_horas'], message: 'O SLA de solução deve ser maior que o de resposta' });
  });
export type ServicoEntrada = z.infer<typeof servicoSchema>;
export const servicoStatusBody = z.object({ status: statusSchema, versao: versaoOpcional });
