import { z } from 'zod';

export const idParam = z.coerce.number().int().positive();
export const statusSchema = z.enum(['ATIVO', 'INATIVO']);
export const versaoOpcional = z.coerce.number().int().positive().optional();
