import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { ErroApp } from '../lib/erros';

export const naoEncontrado: RequestHandler = (_req, res) => {
  res.status(404).json({ erro: { codigo: 'NAO_ENCONTRADO', mensagem: 'Rota não encontrada' } });
};

// Formato §8: { erro: { codigo, mensagem, campos } }
export const tratarErros: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    const campos: Record<string, string> = {};
    for (const i of err.issues) campos[i.path.join('.') || '_'] ??= i.message;
    res.status(400).json({ erro: { codigo: 'VALIDACAO', mensagem: 'Corrija os campos destacados', campos } });
    return;
  }
  if (err instanceof ErroApp) {
    res.status(err.status).json({ erro: { codigo: err.codigo, mensagem: err.message, ...(err.campos ? { campos: err.campos } : {}) } });
    return;
  }
  const e = err as { type?: string; status?: number };
  if (e?.type === 'entity.parse.failed') {
    res.status(400).json({ erro: { codigo: 'VALIDACAO', mensagem: 'JSON inválido' } });
    return;
  }
  console.error('[erro interno]', err instanceof Error ? err.message : 'desconhecido'); // sem dados pessoais
  res.status(500).json({ erro: { codigo: 'ERRO_INTERNO', mensagem: 'Erro interno' } });
};
