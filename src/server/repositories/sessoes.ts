import type { Db } from '../lib/db';

export const criarSessao = (db: Db, s: { id_sessao: string; usuario_id: number; csrf_token: string; criada_em: Date; expira_em: Date }) =>
  db('sessao').insert(s);

export const buscarSessaoValida = (db: Db, id: string, agora: Date) =>
  db('sessao as s')
    .join('usuario as u', 'u.id_usuario', 's.usuario_id')
    .join('setor as st', 'st.id_setor', 'u.setor_id')
    .where('s.id_sessao', id)
    .andWhere('s.expira_em', '>', agora)
    .andWhere('u.status_usuario', 'ATIVO')
    .select('s.id_sessao', 's.csrf_token', 'u.id_usuario', 'u.nome_usuario', 'u.perfil_acesso', 'u.setor_id', 'u.trocar_senha', 'st.filial')
    .first();

export const apagarSessao = (db: Db, id: string) => db('sessao').where({ id_sessao: id }).del();

export const apagarSessoesDoUsuario = (db: Db, usuarioId: number, exceto?: string) => {
  const q = db('sessao').where({ usuario_id: usuarioId });
  if (exceto) q.andWhereNot({ id_sessao: exceto });
  return q.del();
};
