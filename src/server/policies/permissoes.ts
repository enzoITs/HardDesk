import type { Perfil } from '../lib/contexto';

// §6: mapa ação -> perfis. Permissão de perfil e escopo de dados são verificações separadas.
// Cada encontro acrescenta só as suas chaves.
export const permissoes = {
  'usuario.gerenciar': ['ADM'],
  'setor.gerenciar': ['ADM'],
  // E4
  'catalogo.editar': ['ADM', 'COO'],
  'catalogo.consultar': ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'],
  'inventario.editar': ['ADM', 'N1', 'N2', 'COO'],
  'inventario.consultar': ['ADM', 'N1', 'N2', 'COO'], // premissa: quem edita consulta (menor privilégio)
  'parametro_sla.editar': ['ADM', 'COO'],
  'parametro_sla.consultar': ['ADM', 'N1', 'N2', 'COO'],
  // E5
  'chamado.abrir': ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'],
  'chamado.aprovar_servico': ['GES', 'COO'], // L04: GES e COO aprovam e reprovam
  'chamado.alterar_prioridade': ['N1', 'N2', 'COO'], // L16
} as const satisfies Record<string, readonly Perfil[]>;

export type Acao = keyof typeof permissoes;

export const pode = (perfil: Perfil, acao: Acao): boolean => (permissoes[acao] as readonly Perfil[]).includes(perfil);
