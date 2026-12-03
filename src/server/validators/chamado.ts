import { z } from 'zod';
import { versaoOpcional } from './comuns';

export const IMPACTOS = ['SO_EU', 'MEU_SETOR', 'TODA_FILIAL', 'TODA_EMPRESA'] as const;
export const URGENCIAS = ['BAIXA', 'MEDIA', 'ALTA'] as const;
export const PRIORIDADES_CH = ['CRITICA', 'ALTA', 'MEDIA', 'BAIXA'] as const;

export const abrirChamadoBody = z.object({
  servico_id: z.coerce.number({ message: 'Selecione o serviço' }).int().positive('Selecione o serviço'),
  titulo: z.string().trim().min(5, 'Mín. 5 caracteres').max(120, 'Máximo 120 caracteres'),
  descricao: z.string().trim().min(10, 'Mín. 10 caracteres').max(4000, 'Máximo 4000 caracteres'),
  impacto: z.enum(IMPACTOS, { message: 'Selecione o impacto' }),
  urgencia: z.enum(URGENCIAS, { message: 'Selecione a urgência' }),
  ativo_id: z.coerce.number().int().positive().nullish(),
});
export type AbrirChamado = z.infer<typeof abrirChamadoBody>;

export const transicaoBody = z.object({
  acao: z.string().trim().min(1, 'Informe a ação').max(40),
  versao: z.coerce.number({ message: 'Informe a versão do chamado' }).int().positive('Informe a versão do chamado'),
  comentario: z.string().trim().max(2000, 'Máximo 2000 caracteres').nullish(),
  dados: z.record(z.string(), z.unknown()).nullish(),
});
export type TransicaoBody = z.infer<typeof transicaoBody>;

export const filtroChamadosSchema = z.object({
  status: z.string().max(30).optional(),
  prioridade: z.enum(PRIORIDADES_CH).optional(),
});
export { versaoOpcional };

export const avaliacaoBody = z.object({
  nota_atendimento: z.coerce.number({ message: 'Informe a nota' }).int('A nota deve ser inteira').min(1, 'A nota vai de 1 a 5').max(5, 'A nota vai de 1 a 5'),
  comentario: z.string().trim().max(500, 'Máximo 500 caracteres').nullish(),
  versao: z.coerce.number({ message: 'Informe a versão do chamado' }).int().positive('Informe a versão do chamado'),
});
export const reabrirBody = z.object({
  comentario: z.string().trim().min(5, 'Explique o motivo (mín. 5 caracteres)').max(2000, 'Máximo 2000 caracteres'),
  versao: z.coerce.number({ message: 'Informe a versão do chamado' }).int().positive('Informe a versão do chamado'),
});
