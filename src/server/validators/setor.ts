import { z } from 'zod';
import { statusSchema, versaoOpcional } from './comuns';

export const setorSchema = z.object({
  nome_setor: z.string().trim().min(2, 'Informe o nome (mín. 2 caracteres)').max(80, 'Máximo 80 caracteres'),
  sigla_setor: z.string().trim().min(2, 'Mín. 2 caracteres').max(10, 'Máximo 10 caracteres')
    .regex(/^[A-Za-z0-9]+$/, 'Use apenas letras e números').transform((s) => s.toUpperCase()),
  filial: z.string().trim().min(2, 'Informe a filial').max(60, 'Máximo 60 caracteres'),
  versao: versaoOpcional,
});
export const statusBody = z.object({ status: statusSchema, versao: versaoOpcional });
export type SetorEntrada = z.infer<typeof setorSchema>;
