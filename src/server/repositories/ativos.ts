import type { Db } from '../lib/db';
import type { Pagina, Paginacao } from '../lib/paginacao';

export interface AtivoLinha {
  id_ativo: number; numero_patrimonio: string; numero_serie: string; tipo_ativo: string; descricao: string | null;
  setor_id: number; responsavel_id: number | null; data_aquisicao: string; data_fim_garantia: string;
  status_ativo: 'ATIVO' | 'INATIVO'; versao: number;
}

export const buscarAtivo = (db: Db, id: number) => db<AtivoLinha>('ativo_ti').where({ id_ativo: id }).first();

export async function listarAtivos(db: Db, p: Paginacao, f: { status?: string; setor_id?: number }): Promise<Pagina<AtivoLinha>> {
  const base = db<AtivoLinha>('ativo_ti');
  if (f.status) base.where('status_ativo', f.status);
  if (f.setor_id) base.where('setor_id', f.setor_id);
  if (p.busca) {
    const b = `%${p.busca.toLowerCase()}%`;
    base.where((q) => q.whereRaw('lower(numero_patrimonio) like ?', [b]).orWhereRaw('lower(numero_serie) like ?', [b]).orWhereRaw('lower(tipo_ativo) like ?', [b]));
  }
  const total = Number((await base.clone().count({ n: '*' }).first())?.n ?? 0);
  const itens = await base.orderBy('numero_patrimonio').limit(p.tamanho).offset((p.pagina - 1) * p.tamanho);
  return { itens, total, pagina: p.pagina, tamanho: p.tamanho };
}

export const inserirAtivo = (db: Db, d: Partial<AtivoLinha>) =>
  db<AtivoLinha>('ativo_ti').insert(d as never).returning('*').then((r) => r[0] as AtivoLinha);

export async function atualizarAtivo(db: Db, id: number, campos: Record<string, unknown>, versao?: number) {
  const q = db('ativo_ti').where({ id_ativo: id });
  if (versao !== undefined) q.andWhere({ versao });
  const r = await q.update({ ...campos, versao: db.raw('versao + 1') }).returning('*');
  return (r[0] as AtivoLinha | undefined) ?? null;
}
