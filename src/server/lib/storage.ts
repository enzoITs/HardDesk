import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

export interface TipoArquivo { mime: 'application/pdf' | 'image/jpeg' | 'image/png'; ext: 'pdf' | 'jpg' | 'png' }

/** Detecta o tipo pelos primeiros bytes (magic bytes), nunca pela extensão (RNF09, §7). */
export function detectarTipo(b: Buffer): TipoArquivo | null {
  if (b.length >= 5 && b.subarray(0, 5).toString('latin1') === '%PDF-') return { mime: 'application/pdf', ext: 'pdf' };
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  return null;
}

/** Grava com nome aleatório em diretório privado (fora de qualquer pasta servida). */
export async function salvarArquivo(dir: string, conteudo: Buffer, ext: string): Promise<string> {
  const nome = `${randomBytes(24).toString('hex')}.${ext}`;
  await mkdir(dir, { recursive: true });
  await writeFile(resolve(dir, nome), conteudo, { flag: 'wx' });
  return nome;
}

/** Caminho absoluto de um arquivo guardado; recusa nomes que escapem do diretório. */
export function caminhoArquivo(dir: string, nome: string): string {
  const base = resolve(dir);
  const alvo = resolve(base, nome);
  if (!alvo.startsWith(base + sep) || !/^[0-9a-f]{48}\.(pdf|jpg|png)$/.test(nome)) throw new Error('nome de arquivo inválido');
  return alvo;
}
