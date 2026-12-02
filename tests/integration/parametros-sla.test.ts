import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { criarAmbiente, EMAILS, logado, type Ambiente, type Cliente } from '../helpers/app';

let amb: Ambiente;
let adm: Cliente;
beforeAll(async () => { amb = await criarAmbiente(); adm = await logado(amb.app, EMAILS.ADM); });
afterAll(async () => { await amb.encerrar(); });

const padrao = [
  { prioridade: 'CRITICA', sla_resposta_horas: 0.5, sla_solucao_horas: 4 },
  { prioridade: 'ALTA', sla_resposta_horas: 1, sla_solucao_horas: 8 },
  { prioridade: 'MEDIA', sla_resposta_horas: 4, sla_solucao_horas: 24 },
  { prioridade: 'BAIXA', sla_resposta_horas: 8, sla_solucao_horas: 72 },
];
const com = (prio: string, over: object) => padrao.map((p) => (p.prioridade === prio ? { ...p, ...over } : p));

describe('parâmetros de SLA (RN02)', () => {
  it('GET devolve as 4 prioridades na ordem Crítica..Baixa com os valores de §5.2', async () => {
    const r = await adm.get('/api/parametros-sla');
    expect(r.body.parametros.map((p: { prioridade: string }) => p.prioridade)).toEqual(['CRITICA', 'ALTA', 'MEDIA', 'BAIXA']);
    expect(r.body.parametros[0]).toMatchObject({ sla_resposta_horas: 0.5, sla_solucao_horas: 4 });
  });
  it('PUT altera e audita antes/depois', async () => {
    const r = await adm.put('/api/parametros-sla', { parametros: com('BAIXA', { sla_solucao_horas: 96 }) });
    expect(r.status).toBe(200);
    expect(r.body.parametros[3].sla_solucao_horas).toBe(96);
    const log = await amb.ctx.db('log_auditoria').where({ tabela_afetada: 'parametro_sla' }).first();
    expect(log.detalhes.antes.BAIXA).toEqual([8, 72]);
    expect(log.detalhes.depois.BAIXA).toEqual([8, 96]);
  });
  it('solução <= resposta -> 400', async () => {
    const r = await adm.put('/api/parametros-sla', { parametros: com('ALTA', { sla_solucao_horas: 1 }) });
    expect(r.status).toBe(400);
    expect(r.body.erro.campos['parametros.ALTA']).toBeDefined();
  });
  it('ordem entre prioridades (L11): Crítica <= Alta <= Média <= Baixa', async () => {
    const a = await adm.put('/api/parametros-sla', { parametros: com('CRITICA', { sla_resposta_horas: 2, sla_solucao_horas: 9 }) });
    expect(a.status).toBe(400);
    const b = await adm.put('/api/parametros-sla', { parametros: com('MEDIA', { sla_resposta_horas: 9 }) });
    expect(b.status).toBe(400);
    expect(b.body.erro.campos['parametros.BAIXA']).toMatch(/ordem/);
  });
  it('exige as 4 prioridades sem repetir; rejeita valores não numéricos', async () => {
    expect((await adm.put('/api/parametros-sla', { parametros: padrao.slice(0, 3) })).status).toBe(400);
    expect((await adm.put('/api/parametros-sla', { parametros: [...padrao.slice(0, 3), padrao[0]] })).status).toBe(400);
    expect((await adm.put('/api/parametros-sla', { parametros: com('ALTA', { sla_resposta_horas: 'x' }) })).status).toBe(400);
    expect((await adm.put('/api/parametros-sla', { parametros: com('ALTA', { sla_resposta_horas: -1 }) })).status).toBe(400);
  });
  it('versão antiga em qualquer linha -> 409 e nada é gravado', async () => {
    const atual = (await adm.get('/api/parametros-sla')).body.parametros;
    const envio = atual.map((p: { versao: number }, i: number) => ({ ...p, versao: i === 2 ? 999 : p.versao }));
    envio[0].sla_solucao_horas = 3.5;
    const r = await adm.put('/api/parametros-sla', { parametros: envio });
    expect(r.status).toBe(409);
    expect((await adm.get('/api/parametros-sla')).body.parametros[0].sla_solucao_horas).toBe(4);
  });
});
