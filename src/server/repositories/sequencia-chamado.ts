import type { Knex } from 'knex';

/** Próximo número CH-AAAA-NNNNNN. Deve rodar DENTRO da transação de abertura (SELECT ... FOR UPDATE, §5.6). */
export async function proximoNumeroChamado(trx: Knex.Transaction, ano: number): Promise<string> {
  await trx.raw('INSERT INTO sequencia_chamado (ano, ultimo_numero) VALUES (?, 0) ON CONFLICT (ano) DO NOTHING', [ano]);
  const linha = await trx('sequencia_chamado').where({ ano }).forUpdate().first();
  const n = (linha.ultimo_numero as number) + 1;
  await trx('sequencia_chamado').where({ ano }).update({ ultimo_numero: n });
  return `CH-${ano}-${String(n).padStart(6, '0')}`;
}
