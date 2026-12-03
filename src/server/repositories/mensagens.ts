import type { Db } from '../lib/db';

export interface MensagemLinha {
  id_mensagem: number; chamado_id: number; autor_id: number; tipo_mensagem: 'publica' | 'interna'; texto: string; data_hora: Date;
  autor_nome?: string; autor_perfil?: string;
}

/**
 * Escopo de mensagens (§5.10): quem não é TI (N1/N2/COO) NUNCA recebe `interna`, em nenhuma consulta.
 * Toda leitura de mensagens ou anexos passa por aqui.
 */
export const veInternas = (perfil: string) => perfil === 'N1' || perfil === 'N2' || perfil === 'COO';

export function listarMensagens(db: Db, chamadoId: number, perfil: string) {
  const q = db('mensagem as m').join('usuario as u', 'u.id_usuario', 'm.autor_id')
    .where('m.chamado_id', chamadoId)
    .select('m.*', 'u.nome_usuario as autor_nome', 'u.perfil_acesso as autor_perfil')
    .orderBy(['m.data_hora', 'm.id_mensagem']);
  if (!veInternas(perfil)) q.andWhere('m.tipo_mensagem', 'publica');
  return q as Promise<MensagemLinha[]>;
}

export const inserirMensagem = (db: Db, m: { chamado_id: number; autor_id: number; tipo_mensagem: string; texto: string; data_hora: Date }) =>
  db('mensagem').insert(m).returning('*').then((r) => r[0] as MensagemLinha);

export const inserirAnexo = (db: Db, a: Record<string, unknown>) => db('anexo').insert(a).returning('*').then((r) => r[0]);

export function listarAnexosDaMensagem(db: Db, ids: number[]) {
  return ids.length ? db('anexo').whereIn('mensagem_id', ids).select('id_anexo', 'mensagem_id', 'chamado_id', 'nome_original', 'tipo_mime', 'tamanho_bytes', 'data_hora').orderBy('id_anexo') : Promise.resolve([]);
}

/** Anexo + tipo da mensagem, para a rota autorizada de download. */
export const buscarAnexo = (db: Db, id: number) =>
  db('anexo as a').leftJoin('mensagem as m', 'm.id_mensagem', 'a.mensagem_id').where('a.id_anexo', id)
    .select('a.*', 'm.tipo_mensagem').first();
