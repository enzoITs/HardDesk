import type { Contexto } from '../lib/contexto';
import type { Db } from '../lib/db';
import { inserirLog } from '../repositories/log-auditoria';

/**
 * Grava em log_auditoria na MESMA transação da alteração (passe a trx em `db`).
 * `detalhes` nunca deve conter dado pessoal completo (e-mail, telefone): registre só nomes de campos e ids.
 */
export async function auditar(
  ctx: Pick<Contexto, 'relogio'>,
  db: Db,
  entrada: { usuarioId: number | null; acao: string; tabela: string; registroId: number | string; detalhes?: Record<string, unknown> },
): Promise<void> {
  await inserirLog(db, {
    usuario_id: entrada.usuarioId,
    acao: entrada.acao,
    tabela_afetada: entrada.tabela,
    registro_id: String(entrada.registroId),
    detalhes: entrada.detalhes ?? null,
    data_hora: ctx.relogio.agora(),
  });
}
