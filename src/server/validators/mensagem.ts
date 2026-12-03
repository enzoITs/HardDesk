import { z } from 'zod';

export const mensagemBody = z.object({
  tipo_mensagem: z.enum(['publica', 'interna'], { message: 'Tipo inválido' }).default('publica'),
  texto: z.string().trim().min(1, 'Escreva a mensagem').max(4000, 'Máximo 4000 caracteres'),
});

export const pausarBody = z.object({
  motivo: z.enum(['USUARIO', 'TERCEIRO'], { message: 'Informe USUARIO ou TERCEIRO' }),
  versao: z.coerce.number().int().positive('Informe a versão do chamado'),
  comentario: z.string().trim().max(2000).nullish(),
  protocolo: z.string().trim().max(60).nullish(),
});
export const retomarBody = z.object({
  versao: z.coerce.number().int().positive('Informe a versão do chamado'),
  comentario: z.string().trim().max(2000).nullish(),
});
