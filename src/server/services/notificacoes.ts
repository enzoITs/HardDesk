import type { Contexto } from '../lib/contexto';
import type { Db } from '../lib/db';
import { inserirNotificacoes } from '../repositories/notificacoes';
import { idsAtivosPorPerfil } from '../repositories/usuarios';

/** Cria notificações no sistema (RF07) na mesma transação da mudança. Ignora destinatários repetidos. */
export async function notificar(
  ctx: Pick<Contexto, 'relogio'>, db: Db,
  destinatarios: number[], chamadoId: number | null, tipo: string, mensagem: string, excetoUsuarioId?: number,
) {
  const unicos = [...new Set(destinatarios)].filter((id) => id !== excetoUsuarioId);
  await inserirNotificacoes(db, unicos.map((usuario_id) => ({ usuario_id, chamado_id: chamadoId, tipo, mensagem, data_hora: ctx.relogio.agora() })));
}

export const destinatariosPorPerfil = (db: Db, perfis: string[], setorId?: number) => idsAtivosPorPerfil(db, perfis, setorId);
