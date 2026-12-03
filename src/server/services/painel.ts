import { DateTime } from 'luxon';
import type { Ator, Contexto } from '../lib/contexto';
import type { PainelFiltro } from '../validators/painel';
import * as repo from '../repositories/painel';

export async function painelSla(ctx: Contexto, ator: Ator, f: PainelFiltro) {
  const dados = await repo.calcularPainel(ctx.db, ator, f, ctx.relogio.agora(), ctx.config.tzNegocio);
  return { ...dados, filtros_disponiveis: await repo.filtrosDisponiveis(ctx.db, ator) };
}

// T10: CSV com `;`, UTF-8 com BOM (abre no Excel), cabeçalho em português, mesmo filtro da tela.
const CABECALHO = ['Número', 'Abertura', 'Categoria', 'Serviço', 'Prioridade', 'Status', 'Filial', 'Técnico', 'Resposta no prazo', 'Solução no prazo', 'Nota'];
const PRIORIDADE = { CRITICA: 'Crítica', ALTA: 'Alta', MEDIA: 'Média', BAIXA: 'Baixa' } as Record<string, string>;
const STATUS = (s: string) => ({ AGUARDANDO_APROVACAO: 'Aguardando aprovação', NOVO: 'Novo', EM_ATENDIMENTO: 'Em atendimento', AGUARDANDO_USUARIO: 'Aguardando usuário',
  AGUARDANDO_TERCEIRO: 'Aguardando terceiro', ESCALADO_N2: 'Escalado N2', RESOLVIDO: 'Resolvido', FECHADO: 'Fechado', REABERTO: 'Reaberto', CANCELADO: 'Cancelado', REPROVADO: 'Reprovado' } as Record<string, string>)[s] ?? s;
const simNao = (v: boolean | null) => (v === null ? '' : v ? 'Sim' : 'Não');

/** Escapa para CSV e neutraliza fórmulas (= + - @) que o Excel executaria. */
export function celulaCsv(valor: unknown): string {
  let s = valor == null ? '' : String(valor);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function painelCsv(ctx: Contexto, ator: Ator, f: PainelFiltro): Promise<string> {
  const linhas = await repo.detalheParaCsv(ctx.db, ator, f, ctx.relogio.agora(), ctx.config.tzNegocio);
  const corpo = linhas.map((l) => [
    l.numero_chamado, DateTime.fromJSDate(l.data_abertura, { zone: ctx.config.tzNegocio }).toFormat('dd/MM/yyyy HH:mm'),
    l.categoria, l.subcategoria, PRIORIDADE[l.prioridade] ?? l.prioridade, STATUS(l.status_chamado), l.filial, l.tecnico ?? '',
    simNao(l.resposta_no_prazo), simNao(l.solucao_no_prazo), l.nota ?? '',
  ].map(celulaCsv).join(';'));
  return '﻿' + [CABECALHO.join(';'), ...corpo].join('\r\n') + '\r\n';
}
