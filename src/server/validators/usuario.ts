import { z } from 'zod';
import { statusSchema, versaoOpcional } from './comuns';

export const PERFIS = ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'] as const;

export const usuarioSchema = z.object({
  nome_usuario: z.string().trim().min(3, 'Mín. 3 caracteres').max(100, 'Máximo 100 caracteres'),
  email: z.string().trim().toLowerCase().max(120, 'Máximo 120 caracteres').email('E-mail inválido'),
  matricula: z.string().trim().regex(/^[0-9]{1,10}$/, 'Somente dígitos, até 10'),
  telefone: z.string().trim().regex(/^[0-9]{10,11}$/, 'Informe 10 ou 11 dígitos').nullish(),
  perfil_acesso: z.enum(PERFIS, { message: 'Perfil inválido' }),
  setor_id: z.coerce.number().int().positive('Informe o setor'),
  versao: versaoOpcional,
});
export type UsuarioEntrada = z.infer<typeof usuarioSchema>;
export const usuarioStatusBody = z.object({ status: statusSchema, versao: versaoOpcional });
export const redefinirBody = z.object({ versao: z.coerce.number().int().positive('Informe a versão') });
