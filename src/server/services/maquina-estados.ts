import type { Perfil } from '../lib/contexto';
import { erroRegra, erroSemPermissao } from '../lib/erros';
import { permissoes } from '../policies/permissoes';

export const STATUS = [
  'AGUARDANDO_APROVACAO', 'NOVO', 'EM_ATENDIMENTO', 'AGUARDANDO_USUARIO', 'AGUARDANDO_TERCEIRO',
  'ESCALADO_N2', 'RESOLVIDO', 'FECHADO', 'REABERTO', 'CANCELADO', 'REPROVADO',
] as const;
export type Status = (typeof STATUS)[number];
export const ESTADOS_FINAIS: readonly Status[] = ['FECHADO', 'CANCELADO', 'REPROVADO'];

export interface Transicao {
  acao: string;
  de: readonly Status[];
  /** Mesmo status de origem (a ação só registra histórico, ex.: alterar_prioridade). */
  para: Status | 'MESMO';
  perfis: readonly Perfil[];
  /** Se true, o solicitante do chamado também pode executar. */
  solicitante?: boolean;
  /** Restringe quais perfis podem executar COMO solicitante (ex.: avaliar é de USU/GES, L35). */
  solicitantePerfis?: readonly Perfil[];
  /** Executada só pelo sistema (jobs); nenhum perfil a dispara por API. */
  sistema?: boolean;
  /** Campos obrigatórios: 'comentario' ou 'dados.<chave>'. */
  obrigatorios?: readonly string[];
}

// Tabela de dados (§5.7). Cada encontro acrescenta só as suas linhas.
export const TRANSICOES: readonly Transicao[] = [
  // ---- Encontro 5 ----
  { acao: 'aprovar', de: ['AGUARDANDO_APROVACAO'], para: 'NOVO', perfis: permissoes['chamado.aprovar_servico'] },
  { acao: 'reprovar', de: ['AGUARDANDO_APROVACAO'], para: 'REPROVADO', perfis: permissoes['chamado.aprovar_servico'], obrigatorios: ['comentario'] },
  { acao: 'cancelar', de: ['NOVO'], para: 'CANCELADO', perfis: ['N1', 'N2', 'COO'], solicitante: true, obrigatorios: ['comentario'] },
  { acao: 'alterar_prioridade', de: ['AGUARDANDO_APROVACAO', 'NOVO', 'EM_ATENDIMENTO', 'ESCALADO_N2', 'REABERTO'], para: 'MESMO', perfis: permissoes['chamado.alterar_prioridade'], obrigatorios: ['comentario', 'dados.prioridade'] },
  // ---- Encontro 6 ----
  { acao: 'assumir', de: ['NOVO', 'REABERTO'], para: 'EM_ATENDIMENTO', perfis: ['N1', 'N2'] }, // L19: §5.7 ∩ §6
  { acao: 'assumir', de: ['ESCALADO_N2'], para: 'EM_ATENDIMENTO', perfis: ['N2'] },
  { acao: 'aguardar_usuario', de: ['EM_ATENDIMENTO'], para: 'AGUARDANDO_USUARIO', perfis: ['N1', 'N2'], obrigatorios: ['comentario'] },
  { acao: 'aguardar_terceiro', de: ['EM_ATENDIMENTO'], para: 'AGUARDANDO_TERCEIRO', perfis: ['N1', 'N2'], obrigatorios: ['dados.protocolo'] },
  { acao: 'escalar', de: ['EM_ATENDIMENTO'], para: 'ESCALADO_N2', perfis: ['N1'], obrigatorios: ['dados.motivo', 'dados.testes_realizados'] },
  { acao: 'retomar', de: ['AGUARDANDO_USUARIO'], para: 'EM_ATENDIMENTO', perfis: ['N1', 'N2'], solicitante: true },
  { acao: 'retomar', de: ['AGUARDANDO_TERCEIRO'], para: 'EM_ATENDIMENTO', perfis: ['N1', 'N2'] },
  { acao: 'redistribuir', de: ['EM_ATENDIMENTO', 'ESCALADO_N2'], para: 'MESMO', perfis: permissoes['chamado.redistribuir'], obrigatorios: ['dados.atendente_id'] },
  // ---- Encontro 7 ----
  { acao: 'resolver', de: ['EM_ATENDIMENTO'], para: 'RESOLVIDO', perfis: ['N1', 'N2'], obrigatorios: ['dados.solucao', 'dados.causa', 'dados.tempo_gasto_minutos'] },
  { acao: 'resolver_automatico', de: ['AGUARDANDO_USUARIO'], para: 'RESOLVIDO', perfis: [], sistema: true },
  { acao: 'avaliar', de: ['RESOLVIDO'], para: 'FECHADO', perfis: [], solicitante: true, solicitantePerfis: permissoes['chamado.avaliar'], obrigatorios: ['dados.nota_atendimento'] },
  { acao: 'fechar_automatico', de: ['RESOLVIDO'], para: 'FECHADO', perfis: [], sistema: true },
  { acao: 'reabrir', de: ['RESOLVIDO'], para: 'REABERTO', perfis: [], solicitante: true, obrigatorios: ['comentario'] },
];

export interface EntradaTransicao { comentario?: string | null; dados?: Record<string, unknown> | null }

const temValor = (v: unknown) => v !== undefined && v !== null && String(v).trim() !== '';

export function acoesDoStatus(status: Status) {
  return TRANSICOES.filter((t) => t.de.includes(status));
}

export const podeExecutar = (t: Transicao, perfil: Perfil, ehSolicitante: boolean) =>
  !t.sistema && (t.perfis.includes(perfil) || (!!t.solicitante && ehSolicitante && (!t.solicitantePerfis || t.solicitantePerfis.includes(perfil))));

/** Ações que o ator pode executar no estado atual (para a tela). */
export const acoesDisponiveis = (status: Status, perfil: Perfil, ehSolicitante: boolean) =>
  acoesDoStatus(status).filter((t) => podeExecutar(t, perfil, ehSolicitante)).map((t) => t.acao);

/**
 * Função pura: ok -> devolve a Transicao; fora da tabela -> 422; perfil sem permissão -> 403;
 * campo obrigatório ausente -> 422 com `campos`.
 */
export function validarTransicao(status: Status, acao: string, perfil: Perfil, ehSolicitante: boolean, entrada: EntradaTransicao): Transicao {
  const t = TRANSICOES.find((x) => x.acao === acao && x.de.includes(status));
  if (!t) throw erroRegra(`A ação "${acao}" não é permitida para chamado com status ${status}`);
  if (!podeExecutar(t, perfil, ehSolicitante)) throw erroSemPermissao(`O perfil ${perfil} não pode executar "${acao}"`);
  const faltando: Record<string, string> = {};
  for (const campo of t.obrigatorios ?? []) {
    const valor = campo === 'comentario' ? entrada.comentario : entrada.dados?.[campo.replace(/^dados\./, '')];
    if (!temValor(valor)) faltando[campo] = 'Campo obrigatório';
  }
  if (Object.keys(faltando).length) throw erroRegra('Preencha os campos obrigatórios', faltando);
  return t;
}
