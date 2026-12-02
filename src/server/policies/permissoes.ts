import type { Perfil } from '../lib/contexto';

// §6: mapa ação -> perfis. Permissão de perfil e escopo de dados são verificações separadas.
// Cada encontro acrescenta só as suas chaves.
export const permissoes = {
  'usuario.gerenciar': ['ADM'],
  'setor.gerenciar': ['ADM'],
} as const satisfies Record<string, readonly Perfil[]>;

export type Acao = keyof typeof permissoes;

export const pode = (perfil: Perfil, acao: Acao): boolean => (permissoes[acao] as readonly Perfil[]).includes(perfil);
