// RN09 (§5.8): função pura. Reabertura até 5 dias corridos após a resolução, no máximo 2 vezes;
// a terceira tentativa gera novo chamado vinculado ao original.
export const DIAS_LIMITE_REABERTURA = 5;
export const MAX_REABERTURAS = 2;

export type DecisaoReabertura = 'REABRIR' | 'NOVO_CHAMADO' | 'EXPIRADO';

export function decidirReabertura(dataResolucao: Date, qtdReaberturas: number, agora: Date): DecisaoReabertura {
  const limite = dataResolucao.getTime() + DIAS_LIMITE_REABERTURA * 86_400_000;
  if (agora.getTime() > limite) return 'EXPIRADO';
  return qtdReaberturas < MAX_REABERTURAS ? 'REABRIR' : 'NOVO_CHAMADO';
}
