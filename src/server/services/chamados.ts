import type { Ator, Contexto } from '../lib/contexto';
import { erroNaoEncontrado, erroRegra, erroValidacao, erroVersao } from '../lib/erros';
import type { Db } from '../lib/db';
import { somarSegundosUteis } from '../lib/datas-uteis';
import type { Paginacao } from '../lib/paginacao';
import { anoNegocio, calendarioDe } from '../lib/tempo';
import * as repo from '../repositories/chamados';
import { listarHistorico, inserirHistorico } from '../repositories/historico';
import { proximoNumeroChamado } from '../repositories/sequencia-chamado';
import * as ativos from '../repositories/ativos';
import * as servicos from '../repositories/servicos';
import * as setores from '../repositories/setores';
import type { AbrirChamado, TransicaoBody } from '../validators/chamado';
import { auditar } from './auditoria';
import { acoesDisponiveis, validarTransicao, type Status } from './maquina-estados';
import { destinatariosPorPerfil, notificar } from './notificacoes';
import { calcularPrioridade, carregarMatriz, type PrioridadeChamado } from './prioridade';
import { calcularPrazos, carregarParametros } from './sla';

export const MSG_VERSAO_CHAMADO = 'O chamado foi alterado por outra pessoa, atualize a tela';
export const erroVersaoChamado = () => erroVersao(MSG_VERSAO_CHAMADO);

const rotulo = (n: string, status: string) => `Chamado ${n}: ${status.toLowerCase().replace(/_/g, ' ')}`;

/** RF07/RN01-RN03: abertura numa única transação (número, prioridade, prazos, status inicial, histórico, notificação). */
export async function abrir(ctx: Contexto, ator: Ator, d: AbrirChamado) {
  const { db, relogio } = ctx;
  const servico = await servicos.buscarServico(db, d.servico_id);
  if (!servico || servico.status_servico !== 'ATIVO') throw erroValidacao({ servico_id: 'Serviço inexistente ou inativo' });
  if (d.ativo_id != null) {
    const a = await ativos.buscarAtivo(db, d.ativo_id);
    if (!a || a.status_ativo !== 'ATIVO') throw erroValidacao({ ativo_id: 'Ativo inexistente ou inativo' });
  }
  const setor = await setores.buscarSetor(db, ator.setorId);
  const agora = relogio.agora();
  const [matriz, parametros] = await Promise.all([carregarMatriz(db), carregarParametros(db)]);
  const prioridade = calcularPrioridade(matriz, d.impacto, d.urgencia);
  const exigeAprovacao = servico.exige_aprovacao;
  const status: Status = exigeAprovacao ? 'AGUARDANDO_APROVACAO' : 'NOVO';
  // L14: o SLA só começa quando o chamado entra em fila (Novo).
  const inicioSla = exigeAprovacao ? null : agora;
  const prazos = inicioSla ? calcularPrazos(inicioSla, servico, parametros, prioridade, calendarioDe(ctx)) : { prazo_resposta: null, prazo_solucao: null };

  return db.transaction(async (trx) => {
    const numero = await proximoNumeroChamado(trx, anoNegocio(agora, ctx.config.tzNegocio));
    const c = await repo.inserirChamado(trx, {
      numero_chamado: numero, titulo: d.titulo, descricao: d.descricao, solicitante_id: ator.id,
      setor_id: ator.setorId, filial: setor!.filial, servico_id: servico.id_servico, ativo_id: d.ativo_id ?? null,
      impacto: d.impacto, urgencia: d.urgencia, prioridade, status_chamado: status, nivel_atual: 'N1',
      data_abertura: agora, inicio_sla: inicioSla, ...prazos, ultima_atualizacao_status: agora,
    });
    await inserirHistorico(trx, { chamado_id: c.id_chamado, data_hora: agora, usuario_id: ator.id, acao: 'abrir', status_anterior: null, status_novo: status, comentario: null });
    const prox = exigeAprovacao
      ? [...(await destinatariosPorPerfil(trx, ['GES'], ator.setorId)), ...(await destinatariosPorPerfil(trx, ['COO']))]
      : await destinatariosPorPerfil(trx, ['N1']);
    await notificar(ctx, trx, prox, c.id_chamado, exigeAprovacao ? 'aprovacao_pendente' : 'novo_chamado',
      exigeAprovacao ? `Chamado ${numero} aguarda aprovação` : `Novo chamado ${numero} na fila`, ator.id);
    return c;
  });
}

export async function obterVisivel(ctx: Contexto, ator: Ator, id: number) {
  const c = await repo.buscarChamadoVisivel(ctx.db, ator, id);
  if (!c) throw erroNaoEncontrado('Chamado não encontrado'); // L32: fora do escopo = 404
  return c;
}

export async function detalhe(ctx: Contexto, ator: Ator, id: number) {
  const c = await obterVisivel(ctx, ator, id);
  const historico = await listarHistorico(ctx.db, id);
  return { chamado: c, historico, acoes_disponiveis: acoesDisponiveis(c.status_chamado as Status, ator.perfil, c.solicitante_id === ator.id) };
}

export const listar = (ctx: Contexto, ator: Ator, p: Paginacao, f: repo.FiltroChamados) => repo.listarChamados(ctx.db, ator, p, f);

/** Recalcula prazos a partir de `inicio_sla` considerando pausas já concluídas (RN05, L16). */
async function recalcularPrazos(ctx: Contexto, db: Db, c: repo.ChamadoLinha, prioridade: PrioridadeChamado) {
  if (!c.inicio_sla) return {};
  const servico = (await servicos.buscarServico(db, c.servico_id))!;
  const parametros = await carregarParametros(db);
  const pausados = await repo.somaSegundosPausados(db, c.id_chamado);
  const p = calcularPrazos(c.inicio_sla, servico, parametros, prioridade, calendarioDe(ctx), pausados);
  // a resposta já ocorrida não é recalculada
  return { prazo_solucao: p.prazo_solucao, ...(c.data_primeira_resposta ? {} : { prazo_resposta: p.prazo_resposta }), alerta_80_enviado: false, alerta_vencido_enviado: false };
}

/** Transição única de chamado (§8): valida na tabela de estados, grava histórico e notificação, controla versão (§5.6). */
export async function transicionar(ctx: Contexto, ator: Ator, id: number, b: TransicaoBody) {
  const { db, relogio } = ctx;
  const atual = await obterVisivel(ctx, ator, id);
  const status = atual.status_chamado as Status;
  const t = validarTransicao(status, b.acao, ator.perfil, atual.solicitante_id === ator.id, { comentario: b.comentario, dados: b.dados });
  const agora = relogio.agora();
  const novoStatus: Status = t.para === 'MESMO' ? status : t.para;

  return db.transaction(async (trx) => {
    let campos: Record<string, unknown> = { status_chamado: novoStatus };
    let comentario = b.comentario ?? null;
    const notifica: { para: number[]; tipo: string; msg: string }[] = [];

    switch (t.acao) {
      case 'aprovar': {
        // L14: SLA começa na aprovação (entrada em Novo)
        const servico = (await servicos.buscarServico(trx, atual.servico_id))!;
        const prazos = calcularPrazos(agora, servico, await carregarParametros(trx), atual.prioridade, calendarioDe(ctx));
        campos = { ...campos, inicio_sla: agora, ...prazos };
        notifica.push({ para: [atual.solicitante_id], tipo: 'aprovado', msg: `Chamado ${atual.numero_chamado} aprovado` });
        notifica.push({ para: await destinatariosPorPerfil(trx, ['N1']), tipo: 'novo_chamado', msg: `Novo chamado ${atual.numero_chamado} na fila` });
        break;
      }
      case 'reprovar':
        notifica.push({ para: [atual.solicitante_id], tipo: 'reprovado', msg: `Chamado ${atual.numero_chamado} reprovado` });
        break;
      case 'cancelar':
        notifica.push({ para: [atual.solicitante_id], tipo: 'cancelado', msg: `Chamado ${atual.numero_chamado} cancelado` });
        break;
      case 'alterar_prioridade': {
        const nova = String(b.dados?.prioridade ?? '') as PrioridadeChamado;
        if (!['CRITICA', 'ALTA', 'MEDIA', 'BAIXA'].includes(nova)) throw erroValidacao({ 'dados.prioridade': 'Prioridade inválida' });
        if (nova === atual.prioridade) throw erroRegra('A prioridade informada já é a atual', { 'dados.prioridade': 'Igual à atual' });
        campos = { prioridade: nova, ...(await recalcularPrazos(ctx, trx, atual, nova)) };
        comentario = `Prioridade ${atual.prioridade} → ${nova}. Justificativa: ${b.comentario}`;
        const interessados = [atual.solicitante_id, ...(atual.atendente_id ? [atual.atendente_id] : [])];
        notifica.push({ para: interessados, tipo: 'prioridade_alterada', msg: `Prioridade do chamado ${atual.numero_chamado} alterada para ${nova}` });
        break;
      }
    }
    if (t.para !== 'MESMO') campos.ultima_atualizacao_status = agora;

    const c = await repo.atualizarChamado(trx, id, b.versao, campos);
    if (!c) throw erroVersaoChamado();
    await inserirHistorico(trx, { chamado_id: id, data_hora: agora, usuario_id: ator.id, acao: t.acao, status_anterior: status, status_novo: novoStatus, comentario });
    if (t.acao === 'alterar_prioridade')
      await auditar(ctx, trx, { usuarioId: ator.id, acao: 'alterar_prioridade', tabela: 'chamado', registroId: id, detalhes: { de: atual.prioridade, para: c.prioridade } });
    for (const n of notifica) await notificar(ctx, trx, n.para, id, n.tipo, n.msg || rotulo(atual.numero_chamado, novoStatus), ator.id);
    return c;
  });
}
