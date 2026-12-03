import { readFile } from 'node:fs/promises';
import type { Ator, Contexto } from '../lib/contexto';
import { ErroApp, erroNaoEncontrado, erroRegra, erroSemPermissao, erroValidacao } from '../lib/erros';
import { caminhoArquivo, detectarTipo, salvarArquivo } from '../lib/storage';
import * as repo from '../repositories/mensagens';
import { inserirAnexo, listarAnexosDaMensagem, veInternas } from '../repositories/mensagens';
import { ESTADOS_FINAIS, type Status } from './maquina-estados';
import { notificar } from './notificacoes';
import { obterVisivel } from './chamados';

export interface ArquivoEnviado { originalname: string; buffer: Buffer; size: number }

const MAX_ANEXOS = 5;

export async function listar(ctx: Contexto, ator: Ator, chamadoId: number) {
  await obterVisivel(ctx, ator, chamadoId);
  const msgs = await repo.listarMensagens(ctx.db, chamadoId, ator.perfil);
  const anexos = await listarAnexosDaMensagem(ctx.db, msgs.map((m) => m.id_mensagem));
  return { itens: msgs.map((m) => ({ ...m, anexos: anexos.filter((a) => a.mensagem_id === m.id_mensagem) })) };
}

export async function criar(ctx: Contexto, ator: Ator, chamadoId: number, d: { tipo_mensagem: 'publica' | 'interna'; texto: string }, arquivos: ArquivoEnviado[]) {
  const c = await obterVisivel(ctx, ator, chamadoId);
  if (d.tipo_mensagem === 'interna' && !veInternas(ator.perfil)) throw erroSemPermissao('Apenas a TI cria notas internas');
  if (ESTADOS_FINAIS.includes(c.status_chamado as Status)) throw erroRegra('Chamado encerrado não recebe novas mensagens');
  if (arquivos.length > MAX_ANEXOS) throw erroValidacao({ anexos: `No máximo ${MAX_ANEXOS} arquivos por mensagem` });

  // valida tudo ANTES de gravar qualquer coisa (magic bytes, tamanho)
  const validados = arquivos.map((a) => {
    const tipo = detectarTipo(a.buffer);
    if (!tipo) throw erroValidacao({ anexos: `"${a.originalname}": aceitamos apenas PDF, JPG e PNG` });
    if (a.size > ctx.config.uploadMaxBytes) throw erroValidacao({ anexos: `"${a.originalname}" excede 5 MB` });
    return { ...a, tipo };
  });
  const gravados: { nome: string; original: string; tipo: (typeof validados)[number]['tipo']; tamanho: number }[] = [];
  for (const v of validados)
    gravados.push({ nome: await salvarArquivo(ctx.config.uploadDir, v.buffer, v.tipo.ext), original: v.originalname.slice(0, 200), tipo: v.tipo, tamanho: v.size });

  const agora = ctx.relogio.agora();
  return ctx.db.transaction(async (trx) => {
    const m = await repo.inserirMensagem(trx, { chamado_id: chamadoId, autor_id: ator.id, tipo_mensagem: d.tipo_mensagem, texto: d.texto, data_hora: agora });
    const anexos = [];
    for (const g of gravados)
      anexos.push(await inserirAnexo(trx, { chamado_id: chamadoId, mensagem_id: m.id_mensagem, nome_original: g.original, nome_arquivo: g.nome, tipo_mime: g.tipo.mime, tamanho_bytes: g.tamanho, data_hora: agora }));
    const interessados = d.tipo_mensagem === 'interna' ? [c.atendente_id] : [c.solicitante_id, c.atendente_id];
    await notificar(ctx, trx, interessados.filter((x): x is number => x != null), chamadoId, 'mensagem', `Nova mensagem no chamado ${c.numero_chamado}`, ator.id);
    return { ...m, anexos: anexos.map((a) => ({ id_anexo: a.id_anexo, nome_original: a.nome_original, tipo_mime: a.tipo_mime, tamanho_bytes: a.tamanho_bytes })) };
  });
}

/** Download autorizado: mesma visibilidade do chamado; anexo de nota interna só para a TI. */
export async function baixarAnexo(ctx: Contexto, ator: Ator, id: number) {
  const a = await repo.buscarAnexo(ctx.db, id);
  if (!a) throw erroNaoEncontrado('Anexo não encontrado');
  await obterVisivel(ctx, ator, a.chamado_id); // 404 fora do escopo
  if (a.tipo_mensagem === 'interna' && !veInternas(ator.perfil)) throw erroNaoEncontrado('Anexo não encontrado');
  let conteudo: Buffer;
  try {
    conteudo = await readFile(caminhoArquivo(ctx.config.uploadDir, a.nome_arquivo));
  } catch {
    throw new ErroApp(404, 'NAO_ENCONTRADO', 'Arquivo indisponível');
  }
  return { conteudo, nome: a.nome_original as string, mime: a.tipo_mime as string };
}
