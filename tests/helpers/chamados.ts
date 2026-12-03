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

import { EMAILS, logado } from './app';

export interface Time { usu: Cliente; usu2: Cliente; ges: Cliente; ges2: Cliente; n1: Cliente; n2: Cliente; coo: Cliente; adm: Cliente }
export async function logarTodos(amb: Ambiente): Promise<Time> {
  const [usu, usu2, ges, ges2, n1, n2, coo, adm] = await Promise.all(
    [EMAILS.USU, EMAILS.USU2, EMAILS.GES, EMAILS.GES2, EMAILS.N1, EMAILS.N2, EMAILS.COO, EMAILS.ADM].map((e) => logado(amb.app, e)));
  return { usu, usu2, ges, ges2, n1, n2, coo, adm };
}

export const brHora = (d: string | Date) => new Date(d).toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 16).replace(' ', 'T');
export const buscar = async (amb: Ambiente, id: number) => (await amb.ctx.db('chamado').where({ id_chamado: id }).first());

/** Abre, e (se pedido) assume com o cliente informado. Devolve o chamado atualizado. */
export async function abrirEAssumir(amb: Ambiente, solicitante: Cliente, tecnico: Cliente, over: Record<string, unknown> = {}) {
  const c = await abrirChamado(solicitante, over);
  const r = await transicao(tecnico, c.id_chamado, 'assumir', c.versao);
  if (r.status !== 200) throw new Error(`assumir falhou: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.chamado as { id_chamado: number; versao: number; prazo_solucao: string; prazo_resposta: string; status_chamado: string };
}
