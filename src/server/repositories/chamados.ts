import type { Knex } from 'knex';
import type { Ator } from '../lib/contexto';
import type { Db } from '../lib/db';
import type { Pagina, Paginacao } from '../lib/paginacao';

export interface ChamadoLinha {
  id_chamado: number; numero_chamado: string; titulo: string; descricao: string;
  solicitante_id: number; setor_id: number; filial: string; servico_id: number; ativo_id: number | null;
  impacto: string; urgencia: string; prioridade: 'CRITICA' | 'ALTA' | 'MEDIA' | 'BAIXA'; status_chamado: string;
  nivel_atual: 'N1' | 'N2'; atendente_id: number | null; ultimo_atendente_id: number | null;
  data_abertura: Date; inicio_sla: Date | null; prazo_resposta: Date | null; prazo_solucao: Date | null;
  data_primeira_resposta: Date | null; data_resolucao: Date | null; data_fechamento: Date | null;
  solucao: string | null; causa: string | null; tempo_gasto_minutos: number | null; protocolo_terceiro: string | null;
  foi_escalado: boolean; qtd_reaberturas: number; chamado_origem_id: number | null; fechado_automaticamente: boolean;
  alerta_80_enviado: boolean; alerta_vencido_enviado: boolean; ultima_atualizacao_status: Date; versao: number;
  solicitante_nome?: string; atendente_nome?: string | null; categoria?: string; subcategoria?: string;
}

/**
 * Escopo de visibilidade (§5.10, RN07/RN11), aplicado SEMPRE no repositório.
 * Não existe consulta de chamados sem `ator`.
 *  - USU e ADM (L17): só os próprios;  GES: chamados do seu setor;  N1, N2, COO: todos.
 */
export function aplicarEscopo(q: Knex.QueryBuilder, ator: Pick<Ator, 'id' | 'perfil' | 'setorId' | 'filial'>): Knex.QueryBuilder {
  switch (ator.perfil) {
    case 'USU':
    case 'ADM':
      return q.where('c.solicitante_id', ator.id);
    case 'GES':
      return q.where('c.setor_id', ator.setorId).andWhere('c.filial', ator.filial);
    default:
      return q;
  }
}

const base = (db: Db) =>
  db('chamado as c')
    .join('usuario as sol', 'sol.id_usuario', 'c.solicitante_id')
    .leftJoin('usuario as at', 'at.id_usuario', 'c.atendente_id')
    .join('servico_catalogo as s', 's.id_servico', 'c.servico_id')
    .select('c.*', 'sol.nome_usuario as solicitante_nome', 'at.nome_usuario as atendente_nome', 's.categoria', 's.subcategoria');

export const buscarChamadoVisivel = (db: Db, ator: Ator, id: number): Promise<ChamadoLinha | undefined> =>
  aplicarEscopo(base(db), ator).where('c.id_chamado', id).first();

export interface FiltroChamados { status?: string; prioridade?: string; busca?: string; solicitante_id?: number }

export async function listarChamados(db: Db, ator: Ator, p: Paginacao, f: FiltroChamados): Promise<Pagina<ChamadoLinha>> {
  const q = aplicarEscopo(base(db), ator);
  if (f.status) q.where('c.status_chamado', f.status);
  if (f.prioridade) q.where('c.prioridade', f.prioridade);
  if (f.solicitante_id) q.where('c.solicitante_id', f.solicitante_id);
  if (p.busca) {
    const b = `%${p.busca.toLowerCase()}%`;
    q.where((w) => w.whereRaw('lower(c.numero_chamado) like ?', [b]).orWhereRaw('lower(c.titulo) like ?', [b]));
  }
  const total = Number((await db.from(q.clone().clearSelect().clearOrder().select('c.id_chamado').as('x')).count({ n: '*' }).first())?.n ?? 0);
  const itens = await q.orderBy('c.data_abertura', 'desc').orderBy('c.id_chamado', 'desc').limit(p.tamanho).offset((p.pagina - 1) * p.tamanho);
  return { itens: itens as ChamadoLinha[], total, pagina: p.pagina, tamanho: p.tamanho };
}

export const inserirChamado = (db: Db, d: Record<string, unknown>) =>
  db('chamado').insert(d).returning('*').then((r) => r[0] as ChamadoLinha);

/** Atualização com versão (§5.6): 0 linhas -> null (o serviço responde 409). */
export async function atualizarChamado(db: Db, id: number, versao: number, campos: Record<string, unknown>): Promise<ChamadoLinha | null> {
  const r = await db('chamado').where({ id_chamado: id, versao }).update({ ...campos, versao: db.raw('versao + 1') }).returning('*');
  return (r[0] as ChamadoLinha | undefined) ?? null;
}

export const somaSegundosPausados = async (db: Db, chamadoId: number): Promise<number> =>
  Number((await db('chamado_pausa').where({ chamado_id: chamadoId }).whereNotNull('fim_pausa').sum({ s: 'segundos_pausados' }).first())?.s ?? 0);
