import { readdirSync, statSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Cliente, criarAmbiente, type Ambiente } from '../helpers/app';
import { abrirEAssumir, logarTodos, type Time } from '../helpers/chamados';
import { caminhoArquivo, detectarTipo } from '../../src/server/lib/storage';

let amb: Ambiente;
let t: Time;
let id: number;
beforeAll(async () => { amb = await criarAmbiente(); t = await logarTodos(amb); id = (await abrirEAssumir(amb, t.usu, t.n1)).id_chamado; });
afterAll(async () => { await amb.encerrar(); });

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('dados-da-imagem')]);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\n');
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('jfif')]);
const enviar = (c: Time['usu'], arquivos: { nome: string; buf: Buffer }[], extra: Record<string, string> = {}, chamado = id) => {
  const r = c.agent.post(`/api/chamados/${chamado}/mensagens`).set('X-CSRF-Token', c.csrf).field('texto', 'Segue o anexo').field('tipo_mensagem', extra.tipo ?? 'publica');
  for (const a of arquivos) r.attach('anexos', a.buf, a.nome);
  return r;
};

describe('RNF09: upload', () => {
  it('aceita PDF, JPG e PNG validados pelos primeiros bytes', async () => {
    const r = await enviar(t.usu, [{ nome: 'a.pdf', buf: PDF }, { nome: 'b.jpg', buf: JPG }, { nome: 'c.png', buf: PNG }]);
    expect(r.status).toBe(201);
    expect(r.body.anexos.map((a: { tipo_mime: string }) => a.tipo_mime)).toEqual(['application/pdf', 'image/jpeg', 'image/png']);
  });
  it('arquivo de 6 MB -> 400', async () => {
    const r = await enviar(t.usu, [{ nome: 'grande.png', buf: Buffer.concat([PNG, Buffer.alloc(6 * 1024 * 1024)]) }]);
    expect(r.status).toBe(400);
    expect(r.body.erro.campos.anexos).toMatch(/5 MB/);
  });
  it('arquivo de exatamente 5 MB é aceito', async () => {
    const r = await enviar(t.usu, [{ nome: 'limite.png', buf: Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024 - PNG.length)]) }]);
    expect(r.status).toBe(201);
  });
  it('.png com conteúdo de texto -> 400 (extensão não vale)', async () => {
    const r = await enviar(t.usu, [{ nome: 'falso.png', buf: Buffer.from('isto é só texto') }]);
    expect(r.status).toBe(400);
    expect(r.body.erro.campos.anexos).toMatch(/PDF, JPG e PNG/);
  });
  it('executável disfarçado de PDF e SVG são rejeitados', async () => {
    expect((await enviar(t.usu, [{ nome: 'x.pdf', buf: Buffer.from('MZ\x90\x00 executável') }])).status).toBe(400);
    expect((await enviar(t.usu, [{ nome: 'x.png', buf: Buffer.from('<svg onload=alert(1)></svg>') }])).status).toBe(400);
  });
  it('mais de 5 arquivos -> 400; nada é gravado quando um dos arquivos é inválido', async () => {
    const antes = Number((await amb.ctx.db('anexo').count({ n: '*' }).first())!.n);
    const seis = Array.from({ length: 6 }, (_, i) => ({ nome: `${i}.png`, buf: PNG }));
    expect((await enviar(t.usu, seis)).status).toBe(400);
    expect((await enviar(t.usu, [{ nome: 'ok.png', buf: PNG }, { nome: 'ruim.png', buf: Buffer.from('texto') }])).status).toBe(400);
    expect(Number((await amb.ctx.db('anexo').count({ n: '*' }).first())!.n)).toBe(antes);
  });
  it('o arquivo é guardado com nome aleatório, fora de pasta pública, sem o nome original', async () => {
    const a = await amb.ctx.db('anexo').orderBy('id_anexo', 'desc').first();
    expect(a.nome_arquivo).toMatch(/^[0-9a-f]{48}\.(pdf|jpg|png)$/);
    expect(a.nome_arquivo).not.toContain('png.png');
    const dir = amb.ctx.config.uploadDir;
    expect(readdirSync(dir)).toContain(a.nome_arquivo);
    expect(statSync(caminhoArquivo(dir, a.nome_arquivo)).size).toBeGreaterThan(0);
    expect(dir).not.toMatch(/public|static|dist/);
  });
  it('detectarTipo e caminhoArquivo: sem path traversal', () => {
    expect(detectarTipo(Buffer.from('GIF89a'))).toBeNull();
    expect(detectarTipo(Buffer.alloc(0))).toBeNull();
    expect(() => caminhoArquivo('/tmp/up', '../../etc/passwd')).toThrow();
    expect(() => caminhoArquivo('/tmp/up', 'nome.png')).toThrow();
  });
});

describe('download autorizado (GET /api/anexos/:id)', () => {
  let anexoId: number;
  let internoId: number;
  beforeAll(async () => {
    anexoId = (await enviar(t.usu, [{ nome: 'relatório.png', buf: PNG }])).body.anexos[0].id_anexo;
    internoId = (await enviar(t.n1, [{ nome: 'log.pdf', buf: PDF }], { tipo: 'interna' })).body.anexos[0].id_anexo;
  });
  it('solicitante, GES do setor e TI baixam; devolve o conteúdo exato e cabeçalhos seguros', async () => {
    for (const c of [t.usu, t.ges, t.n1, t.n2, t.coo]) {
      const r = await c.agent.get(`/api/anexos/${anexoId}`).buffer(true).parse((res, cb) => { const ch: Buffer[] = []; res.on('data', (d: Buffer) => ch.push(d)); res.on('end', () => cb(null, Buffer.concat(ch))); });
      expect(r.status).toBe(200);
      expect(Buffer.compare(r.body as Buffer, PNG)).toBe(0);
      expect(r.headers['content-type']).toBe('image/png');
      expect(r.headers['x-content-type-options']).toBe('nosniff');
      expect(r.headers['content-disposition']).toMatch(/^attachment/);
    }
  });
  it('outro USU e outro GES recebem 404', async () => {
    expect((await t.usu2.get(`/api/anexos/${anexoId}`)).status).toBe(404);
    expect((await t.ges2.get(`/api/anexos/${anexoId}`)).status).toBe(404);
  });
  it('anexo de nota interna: só TI; USU/GES recebem 404', async () => {
    expect((await t.n2.get(`/api/anexos/${internoId}`)).status).toBe(200);
    expect((await t.usu.get(`/api/anexos/${internoId}`)).status).toBe(404);
    expect((await t.ges.get(`/api/anexos/${internoId}`)).status).toBe(404);
  });
  it('anônimo -> 401; id inexistente -> 404; lista de mensagens do USU não mostra anexo interno', async () => {
    const anon = await new Cliente(amb.app).iniciar();
    expect((await anon.get('/api/anexos/1')).status).toBe(401);
    expect((await t.n1.get('/api/anexos/99999')).status).toBe(404);
    const msgs = await t.usu.get(`/api/chamados/${id}/mensagens`);
    expect(JSON.stringify(msgs.body)).not.toContain('log.pdf');
  });
});
