import type { Db } from '../lib/db';
import type { Pagina, Paginacao } from '../lib/paginacao';

export interface ServicoLinha {
  id_servico: number; categoria: string; subcategoria: string; descricao: string | null;
  sla_proprio: boolean; sla_resposta_horas: number | null; sla_solucao_horas: number | null;
  exige_aprovacao: boolean; status_servico: 'ATIVO' | 'INATIVO'; versao: number;
}

export const buscarServico = (db: Db, id: number) => db<ServicoLinha>('servico_catalogo').where({ id_servico: id }).first();

export async function listarServicos(db: Db, p: Paginacao, f: { status?: string; categoria?: string }): Promise<Pagina<ServicoLinha>> {
  const base = db<ServicoLinha>('servico_catalogo');
  if (f.status) base.where('status_servico', f.status);
  if (f.categoria) base.where('categoria', f.categoria);
  if (p.busca) {
    const b = `%${p.busca.toLowerCase()}%`;
    base.where((q) => q.whereRaw('lower(categoria) like ?', [b]).orWhereRaw('lower(subcategoria) like ?', [b]));
  }
  const total = Number((await base.clone().count({ n: '*' }).first())?.n ?? 0);
  const itens = await base.orderBy(['categoria', 'subcategoria']).limit(p.tamanho).offset((p.pagina - 1) * p.tamanho);
  return { itens, total, pagina: p.pagina, tamanho: p.tamanho };
}

export const inserirServico = (db: Db, d: Partial<ServicoLinha>) =>
  db<ServicoLinha>('servico_catalogo').insert(d as never).returning('*').then((r) => r[0] as ServicoLinha);

export async function atualizarServico(db: Db, id: number, campos: Record<string, unknown>, versao?: number) {
  const q = db('servico_catalogo').where({ id_servico: id });
  if (versao !== undefined) q.andWhere({ versao });
  const r = await q.update({ ...campos, versao: db.raw('versao + 1') }).returning('*');
  return (r[0] as ServicoLinha | undefined) ?? null;
}
