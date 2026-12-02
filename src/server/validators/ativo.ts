import { z } from 'zod';
import { statusSchema, versaoOpcional } from './comuns';

const data = (msg: string) =>
  z.string({ message: msg }).regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato aaaa-mm-dd')
    .refine((s) => !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().startsWith(s), 'Data inválida');

export const ativoSchema = z
  .object({
    numero_patrimonio: z.string().trim().min(3, 'Mín. 3 caracteres').max(30, 'Máximo 30 caracteres'),
    numero_serie: z.string().trim().min(2, 'Mín. 2 caracteres').max(40, 'Máximo 40 caracteres'),
    tipo_ativo: z.string().trim().min(2, 'Mín. 2 caracteres').max(40, 'Máximo 40 caracteres'),
    descricao: z.string().trim().max(200, 'Máximo 200 caracteres').nullish(),
    setor_id: z.coerce.number().int().positive('Informe o setor'),
    responsavel_id: z.coerce.number().int().positive().nullish(),
    data_aquisicao: data('Informe a data de aquisição'),
    data_fim_garantia: data('Informe o fim da garantia'),
    versao: versaoOpcional,
  })
  .superRefine((d, ctx) => {
    if (d.data_aquisicao && d.data_fim_garantia && d.data_fim_garantia <= d.data_aquisicao)
      ctx.addIssue({ code: 'custom', path: ['data_fim_garantia'], message: 'O fim da garantia deve ser posterior à aquisição' });
  });
export type AtivoEntrada = z.infer<typeof ativoSchema>;
export const ativoStatusBody = z.object({ status: statusSchema, versao: versaoOpcional });
export const transferirBody = z.object({
  setor_id: z.coerce.number().int().positive('Informe o setor'),
  responsavel_id: z.coerce.number().int().positive().nullish(),
  versao: versaoOpcional,
});
