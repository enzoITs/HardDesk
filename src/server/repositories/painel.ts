import { DateTime } from 'luxon';
import type { Ator } from '../lib/contexto';
import type { Db } from '../lib/db';
import type { PainelFiltro } from '../validators/painel';

const EM_ANDAMENTO = ['NOVO', 'EM_ATENDIMENTO', 'ESCALADO_N2', 'REABERTO'];
const q = (xs: string[]) => xs.map((x) => `'${x}'`).join(',');

/** Chamados do período/filtros. L28: GES só enxerga o próprio setor (mesmo escopo de §5.10). */
function filtrar(db: Db, ator: Ator, f: PainelFiltro, zona: string) {
  const b = db('chamado as c').whereNotIn('c.status_chamado', ['CANCELADO', 'REPROVADO']);
  if (f.inicio) b.where('c.data_abertura', '>=', DateTime.fromISO(f.inicio, { zone: zona }).startOf('day').toJSDate());
  if (f.fim) b.where('c.data_abertura', '<', DateTime.fromISO(f.fim, { zone: zona }).plus({ days: 1 }).startOf('day').toJSDate());
  if (f.filial) b.where('c.filial', f.filial);
  if (f.atendente) b.whereRaw('COALESCE(c.atendente_id, c.ultimo_atendente_id) = ?', [f.atendente]);
  if (ator.perfil === 'GES') b.where('c.setor_id', ator.setorId).andWhere('c.filial', ator.filial);
  return b;
}

const pct = (cumpridos: number, total: number) => (total > 0 ? Math.round((cumpridos / total) * 1000) / 10 : null);

export async function calcularPainel(db: Db, ator: Ator, f: PainelFiltro, agora: Date, zona: string) {
  const ids = () => filtrar(db, ator, f, zona).select('c.id_chamado');

  const sla = (await db('chamado as c').whereIn('c.id_chamado', ids()).select(
    db.raw(`count(*) FILTER (WHERE c.prazo_resposta IS NOT NULL AND (c.data_primeira_resposta IS NOT NULL OR (c.prazo_resposta < ? AND c.status_chamado IN ('NOVO','REABERTO'))))::int AS resp_total`, [agora]),
    db.raw(`count(*) FILTER (WHERE c.data_primeira_resposta IS NOT NULL AND c.data_primeira_resposta <= c.prazo_resposta)::int AS resp_ok`),
    db.raw(`count(*) FILTER (WHERE c.prazo_solucao IS NOT NULL AND (c.data_resolucao IS NOT NULL OR (c.prazo_solucao < ? AND c.status_chamado IN (${q(EM_ANDAMENTO)}))))::int AS sol_total`, [agora]),
    db.raw(`count(*) FILTER (WHERE c.data_resolucao IS NOT NULL AND c.data_resolucao <= c.prazo_solucao)::int AS sol_ok`),
    db.raw(`count(*)::int AS total`),
    db.raw(`count(*) FILTER (WHERE c.status_chamado IN ('RESOLVIDO','FECHADO') AND c.data_resolucao IS NOT NULL)::int AS resolvidos`),
    db.raw(`count(*) FILTER (WHERE c.status_chamado IN ('RESOLVIDO','FECHADO') AND c.data_resolucao IS NOT NULL AND NOT c.foi_escalado)::int AS resolvidos_n1`),
  ).first())!;

  const vencidos = await db('chamado as c').leftJoin('usuario as u', 'u.id_usuario', db.raw('COALESCE(c.atendente_id, c.ultimo_atendente_id)'))
    .whereIn('c.id_chamado', ids()).whereIn('c.status_chamado', EM_ANDAMENTO)
    .whereRaw(`CASE WHEN c.data_primeira_resposta IS NULL THEN c.prazo_resposta ELSE c.prazo_solucao END < ?`, [agora])
    .select('c.id_chamado', 'c.numero_chamado', 'c.prioridade', 'c.status_chamado', 'u.nome_usuario as responsavel',
      db.raw(`CASE WHEN c.data_primeira_resposta IS NULL THEN 'RESPOSTA' ELSE 'SOLUCAO' END AS prazo_tipo`),
      db.raw(`CASE WHEN c.data_primeira_resposta IS NULL THEN c.prazo_resposta ELSE c.prazo_solucao END AS prazo`),
      db.raw(`floor(extract(epoch FROM (?::timestamptz - CASE WHEN c.data_primeira_resposta IS NULL THEN c.prazo_resposta ELSE c.prazo_solucao END)))::int AS atraso_segundos`, [agora]))
    .orderBy('atraso_segundos', 'desc');

  const porCategoria = await db('chamado as c').join('servico_catalogo as s', 's.id_servico', 'c.servico_id').whereIn('c.id_chamado', ids())
    .groupBy('s.categoria').select('s.categoria').count({ total: '*' }).orderBy('total', 'desc').orderBy('s.categoria');
  const porTecnico = await db('chamado as c').leftJoin('usuario as u', 'u.id_usuario', db.raw('COALESCE(c.atendente_id, c.ultimo_atendente_id)'))
    .whereIn('c.id_chamado', ids()).groupBy('u.id_usuario', 'u.nome_usuario').select('u.id_usuario as id', 'u.nome_usuario as nome').count({ total: '*' }).orderBy('total', 'desc');
  const porPrioridade = await db('chamado as c').whereIn('c.id_chamado', ids()).groupBy('c.prioridade').select('c.prioridade').count({ total: '*' });
  const sat = await db('avaliacao as a').whereIn('a.chamado_id', ids()).select(db.raw('avg(a.nota_atendimento)::float AS media'), db.raw('count(*)::int AS avaliacoes')).first();

  const num = <T extends object>(r: unknown): (T & { total: number })[] => (r as (T & { total: unknown })[]).map((x) => ({ ...x, total: Number(x.total) }));
  const ordem = ['CRITICA', 'ALTA', 'MEDIA', 'BAIXA'];
  return {
    periodo: { inicio: f.inicio ?? null, fim: f.fim ?? null },
    total_chamados: sla.total,
    sla_resposta: { cumpridos: sla.resp_ok, avaliados: sla.resp_total, percentual: pct(sla.resp_ok, sla.resp_total) },
    sla_solucao: { cumpridos: sla.sol_ok, avaliados: sla.sol_total, percentual: pct(sla.sol_ok, sla.sol_total) },
    vencidos: { total: vencidos.length, itens: vencidos.slice(0, 100) },
    volume: {
      por_categoria: num<{ categoria: string }>(porCategoria),
      por_tecnico: num<{ id: number | null; nome: string | null }>(porTecnico).map((t) => ({ ...t, nome: t.nome ?? 'Sem técnico' })),
      por_prioridade: num<{ prioridade: string }>(porPrioridade).sort((a, b) => ordem.indexOf(a.prioridade) - ordem.indexOf(b.prioridade)),
    },
    satisfacao: { media: sat?.media == null ? null : Math.round(sat.media * 100) / 100, avaliacoes: sat?.avaliacoes ?? 0 },
    resolucao_primeiro_nivel: { resolvidos_sem_escalonamento: sla.resolvidos_n1, resolvidos: sla.resolvidos, percentual: pct(sla.resolvidos_n1, sla.resolvidos) },
  };
}

/** Linhas de detalhe para o CSV: mesmo filtro da tela. */
export async function detalheParaCsv(db: Db, ator: Ator, f: PainelFiltro, agora: Date, zona: string) {
  return db('chamado as c').join('servico_catalogo as s', 's.id_servico', 'c.servico_id')
    .leftJoin('usuario as u', 'u.id_usuario', db.raw('COALESCE(c.atendente_id, c.ultimo_atendente_id)'))
    .leftJoin('avaliacao as a', 'a.chamado_id', 'c.id_chamado')
    .whereIn('c.id_chamado', filtrar(db, ator, f, zona).select('c.id_chamado'))
    .orderBy('c.data_abertura').orderBy('c.id_chamado')
    .select('c.numero_chamado', 'c.data_abertura', 's.categoria', 's.subcategoria', 'c.prioridade', 'c.status_chamado', 'c.filial',
      'u.nome_usuario as tecnico', 'a.nota_atendimento as nota',
      db.raw(`CASE WHEN c.prazo_resposta IS NULL THEN NULL WHEN c.data_primeira_resposta IS NOT NULL THEN c.data_primeira_resposta <= c.prazo_resposta WHEN c.prazo_resposta < ? THEN false ELSE NULL END AS resposta_no_prazo`, [agora]),
      db.raw(`CASE WHEN c.prazo_solucao IS NULL THEN NULL WHEN c.data_resolucao IS NOT NULL THEN c.data_resolucao <= c.prazo_solucao WHEN c.prazo_solucao < ? AND c.status_chamado IN (${q(EM_ANDAMENTO)}) THEN false ELSE NULL END AS solucao_no_prazo`, [agora]));
}

export const filtrosDisponiveis = async (db: Db, ator: Ator) => ({
  filiais: ator.perfil === 'GES' ? [ator.filial] : (await db('setor').distinct('filial').orderBy('filial')).map((x) => x.filial as string),
  atendentes: await db('usuario').whereIn('perfil_acesso', ['N1', 'N2']).where('status_usuario', 'ATIVO').select('id_usuario as id', 'nome_usuario as nome').orderBy('nome_usuario'),
});
