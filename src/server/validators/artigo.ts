import { z } from 'zod';
import { versaoOpcional } from './comuns';

export const artigoSchema = z.object({
  titulo: z.string().trim().min(5, 'Mín. 5 caracteres').max(150, 'Máximo 150 caracteres'),
  conteudo: z.string().trim().min(20, 'Mín. 20 caracteres').max(10000, 'Máximo 10000 caracteres'),
  visibilidade: z.enum(['publico', 'interno'], { message: 'Informe publico ou interno' }),
  versao: versaoOpcional,
});
export type ArtigoEntrada = z.infer<typeof artigoSchema>;
export const votoBody = z.object({ util: z.boolean({ message: 'Informe true ou false' }) });
export const sugestaoQuery = z.object({ titulo: z.string().trim().min(3, 'Digite ao menos 3 letras').max(150) });
