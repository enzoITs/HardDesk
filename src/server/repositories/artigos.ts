import type { Ator } from '../lib/contexto';
import type { Db } from '../lib/db';
import type { Pagina, Paginacao } from '../lib/paginacao';

export interface ArtigoLinha {
  id_artigo: number; titulo: string; conteudo: string; visibilidade: 'publico' | 'interno';
  status_artigo: 'PENDENTE' | 'APROVADO' | 'INATIVO'; autor_id: number; aprovador_id: number | null;
  votos_util_sim: number; votos_util_nao: number; versao: number; criado_em: Date; autor_nome?: string;
}

const ehTI = (perfil: string) => perfil === 'N1' || perfil === 'N2' || perfil === 'COO';

/**
 * Escopo (§5.10): artigo `interno` NUNCA aparece para quem não é TI, em lista, detalhe ou sugestão.
 * Quem não é TI só vê aprovados e públicos. N1/N2 veem aprovados + os próprios pendentes; COO vê tudo.
 */
export function aplicarEscopoArtigos(q: ReturnType<Db['queryBuilder']>, ator: Pick<Ator, 'id' | 'perfil'>) {
  if (!ehTI(ator.perfil)) return q.where('a.status_artigo', 'APROVADO').andWhere('a.visibilidade', 'publico');
  if (ator.perfil === 'COO') return q.whereNot('a.status_artigo', 'INATIVO');
  return q.where((w) => w.where('a.status_artigo', 'APROVADO').orWhere((x) => x.where('a.autor_id', ator.id).whereNot('a.status_artigo', 'INATIVO')));
}

const base = (db: Db) => db('artigo_conhecimento as a').join('usuario as u', 'u.id_usuario', 'a.autor_id').select('a.*', 'u.nome_usuario as autor_nome');

export const buscarArtigoVisivel = (db: Db, ator: Ator, id: number) =>
  aplicarEscopoArtigos(base(db), ator).where('a.id_artigo', id).first() as Promise<ArtigoLinha | undefined>;

export const buscarArtigo = (db: Db, id: number) => db<ArtigoLinha>('artigo_conhecimento').where({ id_artigo: id }).first();

export async function listarArtigos(db: Db, ator: Ator, p: Paginacao, f: { status?: string; visibilidade?: string }): Promise<Pagina<ArtigoLinha>> {
  const q = aplicarEscopoArtigos(base(db), ator);
  if (f.status) q.where('a.status_artigo', f.status);
  if (f.visibilidade) q.where('a.visibilidade', f.visibilidade);
  if (p.busca) {
    q.whereRaw('unaccent(lower(a.titulo)) like unaccent(lower(?))', [`%${p.busca}%`]);
  }
  const total = Number((await db.from(q.clone().clearSelect().select('a.id_artigo').as('x')).count({ n: '*' }).first())?.n ?? 0);
  const itens = (await q.orderBy('a.criado_em', 'desc').orderBy('a.id_artigo', 'desc').limit(p.tamanho).offset((p.pagina - 1) * p.tamanho)) as ArtigoLinha[];
  return { itens, total, pagina: p.pagina, tamanho: p.tamanho };
}

/** Sugestões por título (abertura de chamado): palavras do título, sem acento nem maiúsculas, só artigos aprovados e visíveis. */
export async function sugerirArtigos(db: Db, ator: Ator, titulo: string, limite = 5) {
  const palavras = [...new Set(titulo.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3).map((w) => w.toLowerCase()))].slice(0, 8);
  if (!palavras.length) return [];
  const q = aplicarEscopoArtigos(base(db), ator).where('a.status_artigo', 'APROVADO');
  const casos = palavras.map(() => `(CASE WHEN unaccent(lower(a.titulo)) LIKE unaccent(?) THEN 1 ELSE 0 END)`).join(' + ');
  const binds = palavras.map((w) => `%${w}%`);
  q.select(db.raw(`(${casos}) AS relevancia`, binds));
  q.where((w) => { for (const p of palavras) w.orWhereRaw('unaccent(lower(a.titulo)) LIKE unaccent(?)', [`%${p}%`]); });
  return (await q.orderBy('relevancia', 'desc').orderBy('a.votos_util_sim', 'desc').limit(limite)) as (ArtigoLinha & { relevancia: number })[];
}

export const inserirArtigo = (db: Db, d: Record<string, unknown>) => db('artigo_conhecimento').insert(d).returning('*').then((r) => r[0] as ArtigoLinha);

export async function atualizarArtigo(db: Db, id: number, campos: Record<string, unknown>, versao?: number) {
  const q = db('artigo_conhecimento').where({ id_artigo: id });
  if (versao !== undefined) q.andWhere({ versao });
  const r = await q.update({ ...campos, versao: db.raw('versao + 1') }).returning('*');
  return (r[0] as ArtigoLinha | undefined) ?? null;
}
