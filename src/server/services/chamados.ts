import type { Knex } from 'knex';
import type { Ator, Contexto } from '../lib/contexto';
import { erroNaoEncontrado, erroRegra, erroValidacao, erroVersao } from '../lib/erros';
import type { Db } from '../lib/db';
import { segundosUteisEntre, somarSegundosUteis } from '../lib/datas-uteis';
import type { Paginacao } from '../lib/paginacao';
import { anoNegocio, calendarioDe } from '../lib/tempo';
import * as repo from '../repositories/chamados';
import * as pausas from '../repositories/pausas';
import { inserirMensagem } from '../repositories/mensagens';
import * as usuariosRepo from '../repositories/usuarios';
import { listarHistorico, inserirHistorico } from '../repositories/historico';
import { proximoNumeroChamado } from '../repositories/sequencia-chamado';
import * as ativos from '../repositories/ativos';
import * as servicos from '../repositories/servicos';
import * as setores from '../repositories/setores';
import { decidirReabertura, DIAS_LIMITE_REABERTURA } from '../lib/reabertura';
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
export interface OpcoesAbertura { trx?: Knex.Transaction; origemId?: number; semAprovacao?: boolean }

export async function abrir(ctx: Contexto, ator: Ator, d: AbrirChamado, opc: OpcoesAbertura = {}) {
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
  const exigeAprovacao = servico.exige_aprovacao && !opc.semAprovacao;
  const status: Status = exigeAprovacao ? 'AGUARDANDO_APROVACAO' : 'NOVO';
  // L14: o SLA só começa quando o chamado entra em fila (Novo).
  const inicioSla = exigeAprovacao ? null : agora;
  const prazos = inicioSla ? calcularPrazos(inicioSla, servico, parametros, prioridade, calendarioDe(ctx)) : { prazo_resposta: null, prazo_solucao: null };

  const corpo = async (trx: Knex.Transaction) => {
    const numero = await proximoNumeroChamado(trx, anoNegocio(agora, ctx.config.tzNegocio));
    const c = await repo.inserirChamado(trx, {
      numero_chamado: numero, titulo: d.titulo, descricao: d.descricao, solicitante_id: ator.id,
      setor_id: ator.setorId, filial: setor!.filial, servico_id: servico.id_servico, ativo_id: d.ativo_id ?? null,
      impacto: d.impacto, urgencia: d.urgencia, prioridade, status_chamado: status, nivel_atual: 'N1',
      data_abertura: agora, inicio_sla: inicioSla, ...prazos, ultima_atualizacao_status: agora, chamado_origem_id: opc.origemId ?? null,
    });
    await inserirHistorico(trx, { chamado_id: c.id_chamado, data_hora: agora, usuario_id: ator.id, acao: 'abrir', status_anterior: null, status_novo: status, comentario: null });
    const prox = exigeAprovacao
      ? [...(await destinatariosPorPerfil(trx, ['GES'], ator.setorId)), ...(await destinatariosPorPerfil(trx, ['COO']))]
      : await destinatariosPorPerfil(trx, ['N1']);
    await notificar(ctx, trx, prox, c.id_chamado, exigeAprovacao ? 'aprovacao_pendente' : 'novo_chamado',
      exigeAprovacao ? `Chamado ${numero} aguarda aprovação` : `Novo chamado ${numero} na fila`, ator.id);
    return c;
  };
  return opc.trx ? corpo(opc.trx) : db.transaction(corpo);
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

/**
 * Fecha a pausa aberta e recalcula o prazo de solução a partir da retomada (§5.4, L21):
 * novo prazo = somar(retomada, horas úteis que faltavam quando a pausa começou). Retorna os campos a gravar.
 */
export async function encerrarPausa(ctx: Contexto, db: Db, c: repo.ChamadoLinha, agora: Date): Promise<Record<string, unknown>> {
  const pausa = await pausas.pausaAberta(db, c.id_chamado);
  if (!pausa) return {};
  const cal = calendarioDe(ctx);
  const restante = c.prazo_solucao ? segundosUteisEntre(pausa.inicio_pausa, c.prazo_solucao, cal) : 0;
  await pausas.fecharPausa(db, pausa.id_pausa, agora, Math.round(segundosUteisEntre(pausa.inicio_pausa, agora, cal)));
  return {
    prazo_solucao: c.prazo_solucao ? somarSegundosUteis(agora, restante, cal) : null,
    alerta_80_enviado: false, alerta_vencido_enviado: false,
  };
}

/** Transição única de chamado (§8): valida na tabela de estados, grava histórico e notificação, controla versão (§5.6). */
export async function transicionar(ctx: Contexto, ator: Ator, id: number, b: TransicaoBody) {
  const { db, relogio } = ctx;
  const atual = await obterVisivel(ctx, ator, id);
  // Tela desatualizada: 409 antes de qualquer outra regra (§5.6), senão o 2º a assumir receberia 422.
  if (b.versao !== atual.versao) throw erroVersaoChamado();
  const status = atual.status_chamado as Status;
  const t = validarTransicao(status, b.acao, ator.perfil, atual.solicitante_id === ator.id, { comentario: b.comentario, dados: b.dados });
  const agora = relogio.agora();
  const novoStatus: Status = t.para === 'MESMO' ? status : t.para;

  return db.transaction(async (trx) => {
    let campos: Record<string, unknown> = { status_chamado: novoStatus };
    let comentario = b.comentario ?? null;
    const notifica: { para: number[]; tipo: string; msg: string }[] = [];

    const assumirCampos = (extra: Record<string, unknown> = {}) => ({
      atendente_id: ator.id, ultimo_atendente_id: ator.id, nivel_atual: ator.perfil === 'N2' ? 'N2' : 'N1', ...extra,
    });
    switch (t.acao) {
      case 'assumir': {
        // 1ª resposta só na primeira saída de Novo (RN03); a troca de fase zera os alertas (L22)
        const primeira = status === 'NOVO' && !atual.data_primeira_resposta;
        campos = { ...campos, ...assumirCampos(primeira ? { data_primeira_resposta: agora, alerta_80_enviado: false, alerta_vencido_enviado: false } : {}) };
        notifica.push({ para: [atual.solicitante_id], tipo: 'em_atendimento', msg: `Chamado ${atual.numero_chamado} em atendimento` });
        break;
      }
      case 'aguardar_usuario': {
        await pausas.abrirPausa(trx, { chamado_id: id, tipo_pausa: 'USUARIO', inicio_pausa: agora, prazo_solucao_antes: atual.prazo_solucao });
        await inserirMensagem(trx, { chamado_id: id, autor_id: ator.id, tipo_mensagem: 'publica', texto: b.comentario!, data_hora: agora });
        notifica.push({ para: [atual.solicitante_id], tipo: 'pergunta', msg: `Chamado ${atual.numero_chamado}: a TI aguarda sua resposta` });
        break;
      }
      case 'aguardar_terceiro': {
        const protocolo = String(b.dados?.protocolo).trim().slice(0, 60);
        await pausas.abrirPausa(trx, { chamado_id: id, tipo_pausa: 'TERCEIRO', inicio_pausa: agora, prazo_solucao_antes: atual.prazo_solucao });
        campos = { ...campos, protocolo_terceiro: protocolo };
        comentario = `Protocolo ${protocolo}${b.comentario ? `: ${b.comentario}` : ''}`;
        notifica.push({ para: [atual.solicitante_id], tipo: 'aguardando_terceiro', msg: `Chamado ${atual.numero_chamado} aguarda um terceiro` });
        break;
      }
      case 'escalar': {
        campos = { ...campos, atendente_id: null, ultimo_atendente_id: ator.id, nivel_atual: 'N2', foi_escalado: true };
        comentario = `Motivo: ${String(b.dados?.motivo).trim()} | Testes realizados: ${String(b.dados?.testes_realizados).trim()}`;
        notifica.push({ para: await destinatariosPorPerfil(trx, ['N2']), tipo: 'escalado', msg: `Chamado ${atual.numero_chamado} escalado para N2` });
        break;
      }
      case 'retomar': {
        campos = { ...campos, ...(await encerrarPausa(ctx, trx, atual, agora)) };
        const quemRetomou = ator.id === atual.solicitante_id ? [atual.atendente_id].filter((x): x is number => x != null) : [atual.solicitante_id];
        notifica.push({ para: quemRetomou, tipo: 'retomado', msg: `Chamado ${atual.numero_chamado} retomado` });
        break;
      }
      case 'redistribuir': {
        const alvoId = Number(b.dados?.atendente_id);
        const alvo = Number.isInteger(alvoId) ? await usuariosRepo.buscarUsuario(trx, alvoId) : undefined;
        if (!alvo || alvo.status_usuario !== 'ATIVO' || !['N1', 'N2'].includes(alvo.perfil_acesso))
          throw erroValidacao({ 'dados.atendente_id': 'Informe um técnico N1 ou N2 ativo' });
        campos = { atendente_id: alvo.id_usuario, ultimo_atendente_id: alvo.id_usuario, nivel_atual: alvo.perfil_acesso };
        comentario = `Atendimento redistribuído${b.comentario ? `: ${b.comentario}` : ''}`;
        notifica.push({ para: [alvo.id_usuario], tipo: 'redistribuido', msg: `Chamado ${atual.numero_chamado} foi atribuído a você` });
        break;
      }
      case 'resolver': {
        const tempo = Number(b.dados?.tempo_gasto_minutos);
        if (!Number.isInteger(tempo) || tempo < 0) throw erroValidacao({ 'dados.tempo_gasto_minutos': 'Informe os minutos gastos (inteiro, 0 ou mais)' });
        campos = { ...campos, data_resolucao: agora, solucao: String(b.dados?.solucao).trim(), causa: String(b.dados?.causa).trim(), tempo_gasto_minutos: tempo };
        comentario = `Solução: ${String(b.dados?.solucao).trim()}`;
        notifica.push({ para: [atual.solicitante_id], tipo: 'resolvido', msg: `Chamado ${atual.numero_chamado} resolvido: avalie o atendimento` });
        break;
      }
      case 'avaliar': {
        const nota = Number(b.dados?.nota_atendimento);
        if (!Number.isInteger(nota) || nota < 1 || nota > 5) throw erroValidacao({ 'dados.nota_atendimento': 'A nota deve ser um inteiro de 1 a 5' });
        await trx('avaliacao').insert({ chamado_id: id, usuario_id: ator.id, nota_atendimento: nota, comentario: b.comentario ?? null, data_hora: agora });
        campos = { ...campos, data_fechamento: agora };
        comentario = `Avaliação: nota ${nota}${b.comentario ? ` - ${b.comentario}` : ''}`;
        notifica.push({ para: atual.atendente_id ? [atual.atendente_id] : atual.ultimo_atendente_id ? [atual.ultimo_atendente_id] : [], tipo: 'avaliado', msg: `Chamado ${atual.numero_chamado} avaliado com nota ${nota}` });
        break;
      }
      case 'reabrir': {
        const decisao = decidirReabertura(atual.data_resolucao ?? agora, atual.qtd_reaberturas, agora);
        if (decisao === 'EXPIRADO')
          throw erroRegra(`A reabertura só é permitida até ${DIAS_LIMITE_REABERTURA} dias corridos após a resolução. Abra um novo chamado`);
        if (decisao === 'NOVO_CHAMADO') {
          // 3ª tentativa: novo chamado vinculado ao original (mesma função de abertura) e original encerrado, numa transação
          const novo = await abrir(ctx, ator, {
            servico_id: atual.servico_id, titulo: `Reabertura: ${atual.titulo}`.slice(0, 120),
            descricao: `${atual.descricao}\n\nNovo chamado pela terceira reabertura de ${atual.numero_chamado}. Motivo: ${b.comentario}`.slice(0, 4000),
            impacto: atual.impacto as AbrirChamado['impacto'], urgencia: atual.urgencia as AbrirChamado['urgencia'], ativo_id: atual.ativo_id,
          }, { trx, origemId: id, semAprovacao: true });
          const fechado = await repo.atualizarChamado(trx, id, b.versao, { status_chamado: 'FECHADO', data_fechamento: agora, ultima_atualizacao_status: agora });
          if (!fechado) throw erroVersaoChamado();
          await inserirHistorico(trx, { chamado_id: id, data_hora: agora, usuario_id: ator.id, acao: 'reabrir_novo_chamado', status_anterior: status, status_novo: 'FECHADO', comentario: `Limite de reaberturas atingido. Novo chamado: ${novo.numero_chamado}. Motivo: ${b.comentario}` });
          await notificar(ctx, trx, [novo.solicitante_id], novo.id_chamado, 'reabertura_novo', `Chamado ${atual.numero_chamado} encerrado; novo chamado ${novo.numero_chamado}`, ator.id);
          return novo;
        }
        // 1ª ou 2ª reabertura: o tempo em Resolvido não conta no SLA (L37) -> pausa sintética e prazo recalculado como na retomada
        const cal = calendarioDe(ctx);
        const restante = atual.prazo_solucao && atual.data_resolucao ? segundosUteisEntre(atual.data_resolucao, atual.prazo_solucao, cal) : 0;
        if (atual.data_resolucao)
          await trx('chamado_pausa').insert({ chamado_id: id, tipo_pausa: 'REABERTURA', inicio_pausa: atual.data_resolucao, fim_pausa: agora, segundos_pausados: Math.round(segundosUteisEntre(atual.data_resolucao, agora, cal)), prazo_solucao_antes: atual.prazo_solucao });
        const ultimo = atual.ultimo_atendente_id ? await usuariosRepo.buscarUsuario(trx, atual.ultimo_atendente_id) : undefined;
        campos = {
          ...campos, qtd_reaberturas: atual.qtd_reaberturas + 1, data_resolucao: null, atendente_id: null,
          nivel_atual: ultimo?.perfil_acesso === 'N2' ? 'N2' : 'N1', // L36: fila do nível do último atendente
          prazo_solucao: atual.prazo_solucao ? somarSegundosUteis(agora, restante, cal) : null,
          alerta_80_enviado: false, alerta_vencido_enviado: false,
        };
        notifica.push({ para: atual.ultimo_atendente_id ? [atual.ultimo_atendente_id] : await destinatariosPorPerfil(trx, ['N1']), tipo: 'reaberto', msg: `Chamado ${atual.numero_chamado} reaberto` });
        break;
      }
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
