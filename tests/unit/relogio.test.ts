import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RelogioFixo, RelogioSistema } from '../../src/server/lib/relogio';

describe('Relogio', () => {
  it('RelogioFixo devolve sempre o mesmo instante', () => {
    const r = new RelogioFixo('2026-03-02T10:00:00Z');
    expect(r.agora().toISOString()).toBe('2026-03-02T10:00:00.000Z');
    expect(r.agora().toISOString()).toBe('2026-03-02T10:00:00.000Z');
  });
  it('é avançável em minutos, horas e dias', () => {
    const r = new RelogioFixo('2026-03-02T10:00:00Z');
    r.avancarMinutos(15);
    expect(r.agora().toISOString()).toBe('2026-03-02T10:15:00.000Z');
    r.avancarHoras(72);
    expect(r.agora().toISOString()).toBe('2026-03-05T10:15:00.000Z');
  });
  it('não vaza referência mutável', () => {
    const r = new RelogioFixo('2026-03-02T10:00:00Z');
    r.agora().setFullYear(1999);
    expect(r.agora().getUTCFullYear()).toBe(2026);
  });
  it('RelogioSistema devolve o instante atual', () => {
    expect(Math.abs(new RelogioSistema().agora().getTime() - Date.now())).toBeLessThan(1000);
  });
});

describe('guarda: relógio fora das regras (§11.4)', () => {
  const lista = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? lista(p) : p.endsWith('.ts') ? [p] : [];
    });
  const arquivos = [...lista('src/server/services'), ...lista('src/server/lib'), ...lista('src/server/repositories'),
    ...lista('src/server/routes'), ...lista('src/server/middleware')].filter((f) => !f.endsWith('relogio.ts'));
  it('nenhum new Date() sem argumento nem Date.now() em services, lib, repositories, routes ou middleware', () => {
    const ruins = arquivos.filter((f) => /new Date\(\s*\)|Date\.now\(\)/.test(readFileSync(f, 'utf8')));
    expect(ruins).toEqual([]);
  });
});
