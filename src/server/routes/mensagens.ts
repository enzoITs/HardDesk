import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import type { Contexto } from '../lib/contexto';
import { erroValidacao } from '../lib/erros';
import { atorDe } from '../lib/http';
import { exigirLogin } from '../middleware/autorizar';
import * as svc from '../services/mensagens';
import { idParam } from '../validators/comuns';
import { mensagemBody } from '../validators/mensagem';

export function rotasMensagens(ctx: Contexto): Router {
  const r = Router({ mergeParams: true });
  // Memória: o conteúdo só é gravado em disco depois de validado (magic bytes). Limite de 5 MB por arquivo (RNF09).
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: ctx.config.uploadMaxBytes, files: 5, fields: 10 } }).array('anexos', 5);
  const receber = (req: Request, res: Response, next: NextFunction) =>
    upload(req, res, (err) => {
      if (!err) return next();
      const code = (err as { code?: string }).code;
      if (code === 'LIMIT_FILE_SIZE') return next(erroValidacao({ anexos: 'Cada arquivo deve ter no máximo 5 MB' }, 'Arquivo grande demais'));
      if (code === 'LIMIT_FILE_COUNT' || code === 'LIMIT_UNEXPECTED_FILE') return next(erroValidacao({ anexos: 'No máximo 5 arquivos por mensagem' }));
      next(erroValidacao({ anexos: 'Envio inválido' }));
    });

  r.get('/', exigirLogin, async (req, res) => res.json(await svc.listar(ctx, atorDe(req), idParam.parse(req.params.id))));
  r.post('/', exigirLogin, receber, async (req, res) => {
    const arquivos = ((req.files as Express.Multer.File[] | undefined) ?? []).map((f) => ({ originalname: f.originalname, buffer: f.buffer, size: f.size }));
    const d = mensagemBody.parse(req.body);
    res.status(201).json(await svc.criar(ctx, atorDe(req), idParam.parse(req.params.id), d, arquivos));
  });
  return r;
}

export function rotasAnexos(ctx: Contexto): Router {
  const r = Router();
  r.get('/:id', exigirLogin, async (req, res) => {
    const a = await svc.baixarAnexo(ctx, atorDe(req), idParam.parse(req.params.id));
    res.set({
      'Content-Type': a.mime,
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(a.nome)}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });
    res.send(a.conteudo);
  });
  return r;
}
