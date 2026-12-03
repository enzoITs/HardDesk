import { z } from 'zod';

const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato aaaa-mm-dd');

export const painelQuery = z
  .object({
    inicio: dia.optional(),
    fim: dia.optional(),
    filial: z.string().trim().min(1).max(60).optional(),
    atendente: z.coerce.number().int().positive().optional(),
    formato: z.enum(['json', 'csv']).default('json'),
  })
  .superRefine((q, ctx) => {
    if (q.inicio && q.fim && q.fim < q.inicio) ctx.addIssue({ code: 'custom', path: ['fim'], message: 'A data final deve ser igual ou posterior à inicial' });
  });
export type PainelFiltro = z.infer<typeof painelQuery>;
