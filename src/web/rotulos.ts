// Códigos sem acento no banco/API (L30); rótulos com acento só na tela.
export const STATUS: Record<string, string> = {
  AGUARDANDO_APROVACAO: 'Aguardando aprovação', NOVO: 'Novo', EM_ATENDIMENTO: 'Em atendimento', AGUARDANDO_USUARIO: 'Aguardando usuário',
  AGUARDANDO_TERCEIRO: 'Aguardando terceiro', ESCALADO_N2: 'Escalado N2', RESOLVIDO: 'Resolvido', FECHADO: 'Fechado',
  REABERTO: 'Reaberto', CANCELADO: 'Cancelado', REPROVADO: 'Reprovado',
};
export const PRIORIDADE: Record<string, string> = { CRITICA: 'Crítica', ALTA: 'Alta', MEDIA: 'Média', BAIXA: 'Baixa' };
export const IMPACTO: Record<string, string> = { SO_EU: 'Só eu', MEU_SETOR: 'Meu setor', TODA_FILIAL: 'Toda a filial', TODA_EMPRESA: 'Toda a empresa' };
export const URGENCIA: Record<string, string> = { BAIXA: 'Baixa', MEDIA: 'Média', ALTA: 'Alta' };
export const PERFIL: Record<string, string> = { ADM: 'Administrador', USU: 'Usuário', N1: 'Técnico N1', N2: 'Técnico N2', COO: 'Coordenador de TI', GES: 'Gestor de setor' };
export const ACAO: Record<string, string> = {
  aprovar: 'Aprovar', reprovar: 'Reprovar', cancelar: 'Cancelar chamado', alterar_prioridade: 'Alterar prioridade', assumir: 'Assumir',
  aguardar_usuario: 'Aguardar usuário', aguardar_terceiro: 'Aguardar terceiro', escalar: 'Escalar para N2', retomar: 'Retomar',
  redistribuir: 'Redistribuir', resolver: 'Resolver', avaliar: 'Avaliar atendimento', reabrir: 'Reabrir',
  abrir: 'Abertura', fechar_automatico: 'Fechamento automático', resolver_automatico: 'Resolução automática', reabrir_novo_chamado: 'Reabertura (novo chamado)',
};
const fmt = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
export const dataHora = (iso?: string | null) => (iso ? fmt.format(new Date(iso)) : '-');
export const horas = (seg: number) => { const m = Math.floor(Math.abs(seg) / 60); return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
