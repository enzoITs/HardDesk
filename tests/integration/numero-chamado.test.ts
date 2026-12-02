import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, EMAILS, logado, type Ambiente } from '../helpers/app';
import { corpoChamado } from '../helpers/chamados';

let amb: Ambiente;
beforeAll(async () => { amb = await criarAmbiente(); });
afterAll(async () => { await amb.encerrar(); });

describe('número do chamado (§5.6)', () => {
  it('20 aberturas em paralelo geram 20 números distintos e sequenciais', async () => {
    const clientes = await Promise.all(Array.from({ length: 4 }, () => logado(amb.app, EMAILS.USU)));
    const respostas = await Promise.all(Array.from({ length: 20 }, (_, i) => clientes[i % 4].post('/api/chamados', corpoChamado({ titulo: `Chamado paralelo ${i}` }))));
    expect(respostas.every((r) => r.status === 201)).toBe(true);
    const numeros = respostas.map((r) => r.body.chamado.numero_chamado).sort();
    expect(new Set(numeros).size).toBe(20);
    expect(numeros).toEqual(Array.from({ length: 20 }, (_, i) => `CH-2026-${String(i + 1).padStart(6, '0')}`));
  });
});
