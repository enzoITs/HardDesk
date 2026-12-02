import type { Db } from '../lib/db';
import type { Pagina, Paginacao } from '../lib/paginacao';

export interface SetorLinha {
  id_setor: number; nome_setor: string; sigla_setor: string; filial: string;
  status_setor: 'ATIVO' | 'INATIVO'; versao: number; criado_em: Date;
}

export const buscarSetor = (db: Db, id: number) => db<SetorLinha>('setor').where({ id_setor: id }).first();

export async function listarSetores(db: Db, p: Paginacao, status?: string): Promise<Pagina<SetorLinha>> {
  const base = db<SetorLinha>('setor');
  if (status) base.where('status_setor', status);
  if (p.busca) {
    const b = `%${p.busca.toLowerCase()}%`;
    base.where((q) => q.whereRaw('lower(nome_setor) like ?', [b]).orWhereRaw('lower(sigla_setor) like ?', [b]));
  }
  const total = Number((await base.clone().count({ n: '*' }).first())?.n ?? 0);
  const itens = await base.orderBy('nome_setor').limit(p.tamanho).offset((p.pagina - 1) * p.tamanho);
  return { itens, total, pagina: p.pagina, tamanho: p.tamanho };
}

export const inserirSetor = (db: Db, d: Partial<SetorLinha>) =>
  db<SetorLinha>('setor').insert(d as never).returning('*').then((r) => r[0] as SetorLinha);

export async function atualizarSetor(db: Db, id: number, campos: Record<string, unknown>, versao?: number) {
  const q = db('setor').where({ id_setor: id });
  if (versao !== undefined) q.andWhere({ versao });
  const r = await q.update({ ...campos, versao: db.raw('versao + 1') }).returning('*');
  return (r[0] as SetorLinha | undefined) ?? null;
}
