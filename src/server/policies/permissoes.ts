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
  // E6 (§6; a tabela de transições aplica a interseção com §5.7, L19)
  'chamado.assumir': ['N1', 'N2', 'COO'],
  'chamado.escalar': ['N1', 'N2'],
  'chamado.redistribuir': ['N2', 'COO'],
  'fila.n1': ['N1', 'N2', 'COO'],
  'fila.n2': ['N2', 'COO'],
  'mensagem.interna': ['N1', 'N2', 'COO'],
  // E7
  'chamado.avaliar': ['USU', 'GES'], // L35: e só o solicitante
  'artigo.criar': ['N1', 'N2'],
  'artigo.aprovar': ['COO'],
  'artigo.consultar': ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES'],
  'painel.consultar': ['ADM', 'COO', 'N1', 'N2', 'GES'],
  // listas curtas para preencher selects da tela (só nome/perfil; sem e-mail, telefone ou matrícula)
  'opcoes.usuarios': ['ADM', 'N1', 'N2', 'COO'],
} as const satisfies Record<string, readonly Perfil[]>;

export type Acao = keyof typeof permissoes;

export const pode = (perfil: Perfil, acao: Acao): boolean => (permissoes[acao] as readonly Perfil[]).includes(perfil);
