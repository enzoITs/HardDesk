import type { Db } from '../lib/db';
import type { Pagina, Paginacao } from '../lib/paginacao';

export interface UsuarioLinha {
  id_usuario: number;
  nome_usuario: string;
  email: string;
  matricula: string;
  telefone: string | null;
  senha_hash: string;
  perfil_acesso: 'ADM' | 'USU' | 'N1' | 'N2' | 'COO' | 'GES';
  setor_id: number;
  status_usuario: 'ATIVO' | 'INATIVO';
  trocar_senha: boolean;
  tentativas_login: number;
  bloqueado_ate: Date | null;
  versao: number;
  criado_em: Date;
}

export const buscarPorEmail = (db: Db, email: string) =>
  db<UsuarioLinha>('usuario').whereRaw('lower(email) = lower(?)', [email]).first();

export const buscarUsuario = (db: Db, id: number) => db<UsuarioLinha>('usuario').where({ id_usuario: id }).first();

export async function listarUsuarios(
  db: Db,
  p: Paginacao,
  filtro: { perfil?: string; status?: string; setor_id?: number },
): Promise<Pagina<UsuarioLinha>> {
  const base = db<UsuarioLinha>('usuario');
  if (filtro.perfil) base.where('perfil_acesso', filtro.perfil);
  if (filtro.status) base.where('status_usuario', filtro.status);
  if (filtro.setor_id) base.where('setor_id', filtro.setor_id);
  if (p.busca) {
    const b = `%${p.busca.toLowerCase()}%`;
    base.where((q) => q.whereRaw('lower(nome_usuario) like ?', [b]).orWhereRaw('lower(email) like ?', [b]).orWhere('matricula', 'like', b));
  }
  const total = Number((await base.clone().count({ n: '*' }).first())?.n ?? 0);
  const itens = await base.orderBy('nome_usuario').limit(p.tamanho).offset((p.pagina - 1) * p.tamanho);
  return { itens, total, pagina: p.pagina, tamanho: p.tamanho };
}

export const inserirUsuario = (db: Db, d: Partial<UsuarioLinha>) =>
  db<UsuarioLinha>('usuario').insert(d as never).returning('*').then((r) => r[0] as UsuarioLinha);

/** Atualização com controle otimista opcional: versao informada => WHERE versao. */
export async function atualizarUsuario(db: Db, id: number, campos: Record<string, unknown>, versao?: number) {
  const q = db('usuario').where({ id_usuario: id });
  if (versao !== undefined) q.andWhere({ versao });
  const r = await q.update({ ...campos, versao: db.raw('versao + 1') }).returning('*');
  return (r[0] as UsuarioLinha | undefined) ?? null;
}

export const registrarFalhaLogin = (db: Db, id: number) =>
  db<UsuarioLinha>('usuario').where({ id_usuario: id }).update({ tentativas_login: db.raw('tentativas_login + 1') }).returning('tentativas_login')
    .then((r) => (r[0] as unknown as { tentativas_login: number }).tentativas_login);

export const bloquearLogin = (db: Db, id: number, ate: Date) =>
  db('usuario').where({ id_usuario: id }).update({ bloqueado_ate: ate, tentativas_login: 0 });

export const zerarLogin = (db: Db, id: number) =>
  db('usuario').where({ id_usuario: id }).update({ bloqueado_ate: null, tentativas_login: 0 });

/** Ids de usuários ativos com os perfis dados (opcionalmente de um setor). Para notificações. */
export const idsAtivosPorPerfil = (db: Db, perfis: string[], setorId?: number) => {
  const q = db('usuario').where('status_usuario', 'ATIVO').whereIn('perfil_acesso', perfis);
  if (setorId !== undefined) q.andWhere('setor_id', setorId);
  return q.pluck('id_usuario') as Promise<number[]>;
};
