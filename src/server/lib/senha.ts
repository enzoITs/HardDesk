import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';

export const CUSTO_BCRYPT = 12; // RNF01

export const hashSenha = (senha: string) => bcrypt.hash(senha, CUSTO_BCRYPT);
export const confereSenha = (senha: string, hash: string) => bcrypt.compare(senha, hash);

// Hash fixo para igualar o tempo de resposta quando o e-mail não existe.
const HASH_FALSO = bcrypt.hashSync('nao-existe', CUSTO_BCRYPT);
export const confereSenhaFalsa = (senha: string) => bcrypt.compare(senha, HASH_FALSO);

export function senhaForte(s: string): string | null {
  if (s.length < 8) return 'A senha deve ter ao menos 8 caracteres';
  if (s.length > 72) return 'A senha deve ter no máximo 72 caracteres';
  if (!/[A-Za-z]/.test(s) || !/[0-9]/.test(s)) return 'A senha deve ter letras e números';
  return null;
}

export function gerarSenhaProvisoria(): string {
  return 'Tmp' + randomBytes(6).toString('base64url').replace(/[-_]/g, 'x') + '9';
}
