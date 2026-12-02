import type { Ambiente, Cliente } from './app';

// ids do seed
export const SERV = { NOTEBOOK: 1, IMPRESSORA: 2, SOFTWARE_APROVACAO: 3, VPN: 4, RESET_SLA_PROPRIO: 5 } as const;

export const corpoChamado = (over: Record<string, unknown> = {}) => ({
  servico_id: SERV.NOTEBOOK, titulo: 'Computador não liga', descricao: 'Não liga desde ontem à tarde',
  impacto: 'MEU_SETOR', urgencia: 'ALTA', ...over,
});

export async function abrirChamado(c: Cliente, over: Record<string, unknown> = {}) {
  const r = await c.post('/api/chamados', corpoChamado(over));
  if (r.status !== 201) throw new Error(`abrir falhou: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.chamado as { id_chamado: number; numero_chamado: string; versao: number; status_chamado: string; prioridade: string; prazo_resposta: string; prazo_solucao: string };
}

export const transicao = (c: Cliente, id: number, acao: string, versao: number, extra: Record<string, unknown> = {}) =>
  c.post(`/api/chamados/${id}/transicoes`, { acao, versao, ...extra });

export const idUsuario = async (amb: Ambiente, matricula: string) => (await amb.ctx.db('usuario').where({ matricula }).first()).id_usuario as number;
