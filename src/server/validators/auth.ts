import { z } from 'zod';

export const loginBody = z.object({
  email: z.string().trim().min(1, 'Informe o e-mail').max(120),
  senha: z.string().min(1, 'Informe a senha').max(200),
  manter_conectado: z.boolean().optional().default(false),
});
export const recuperacaoBody = z.object({ email: z.string().trim().min(1, 'Informe o e-mail').max(120) });
export const novaSenhaBody = z.object({ nova_senha: z.string().max(200) });
export const trocarSenhaBody = z.object({ senha_atual: z.string().max(200), nova_senha: z.string().max(200) });
