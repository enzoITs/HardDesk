import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { prepararBanco } from '../helpers/db';

let db: pg.Pool;
beforeAll(async () => { db = await prepararBanco(); });
afterAll(async () => { await db.end(); });

const rejeita = (sql: string, params: unknown[] = []) => expect(db.query(sql, params)).rejects.toThrow();

describe('seed', () => {
  it('tem um usuário por perfil e dois USU/GES em setores distintos', async () => {
    const r = await db.query('SELECT perfil_acesso, count(*)::int n, count(DISTINCT setor_id)::int s FROM usuario GROUP BY 1');
    const m = Object.fromEntries(r.rows.map((x) => [x.perfil_acesso, x]));
    for (const p of ['ADM', 'USU', 'N1', 'N2', 'COO', 'GES']) expect(m[p]).toBeDefined();
    expect(m.USU.s).toBe(2);
    expect(m.GES.s).toBe(2);
  });
  it('matriz de prioridade tem 12 células e a proposta de §5.1', async () => {
    const r = await db.query("SELECT prioridade FROM matriz_prioridade WHERE impacto='TODA_FILIAL' AND urgencia='ALTA'");
    expect(r.rows[0].prioridade).toBe('CRITICA');
    expect((await db.query('SELECT count(*)::int n FROM matriz_prioridade')).rows[0].n).toBe(12);
  });
});

describe('constraints de §4', () => {
  const novoUsuario = (over: Record<string, string> = {}) => {
    const v = { nome: 'X', email: 'x@x.test', mat: '9999', perfil: 'USU', ...over };
    return db.query(
      `INSERT INTO usuario (nome_usuario,email,matricula,senha_hash,perfil_acesso,setor_id) VALUES ($1,$2,$3,'h',$4,1)`,
      [v.nome, v.email, v.mat, v.perfil]);
  };
  it('perfil inválido é rejeitado', () => rejeita(`INSERT INTO usuario (nome_usuario,email,matricula,senha_hash,perfil_acesso,setor_id) VALUES ('a','a@a','1','h','XXX',1)`));
  it('matrícula não numérica ou com mais de 10 dígitos é rejeitada', async () => {
    await expect(novoUsuario({ mat: '12a' })).rejects.toThrow();
    await expect(novoUsuario({ mat: '12345678901' })).rejects.toThrow();
  });
  it('e-mail é único sem diferença de maiúsculas', () => expect(novoUsuario({ email: 'ADMIN@HDTI.TEST', mat: '777' })).rejects.toThrow());
  it('matrícula é única', () => expect(novoUsuario({ mat: '1001' })).rejects.toThrow());
  it('sigla de setor em minúsculas é rejeitada; duplicada também', async () => {
    await rejeita(`INSERT INTO setor (nome_setor,sigla_setor,filial) VALUES ('a','ab','M')`);
    await rejeita(`INSERT INTO setor (nome_setor,sigla_setor,filial) VALUES ('a','TI','M')`);
  });
  it('ativo: patrimônio/série únicos e garantia posterior à aquisição', async () => {
    await rejeita(`INSERT INTO ativo_ti (numero_patrimonio,numero_serie,tipo_ativo,setor_id,data_aquisicao,data_fim_garantia) VALUES ('PAT-0001','Z','x',1,'2024-01-01','2025-01-01')`);
    await rejeita(`INSERT INTO ativo_ti (numero_patrimonio,numero_serie,tipo_ativo,setor_id,data_aquisicao,data_fim_garantia) VALUES ('Z','SN-A1','x',1,'2024-01-01','2025-01-01')`);
    await rejeita(`INSERT INTO ativo_ti (numero_patrimonio,numero_serie,tipo_ativo,setor_id,data_aquisicao,data_fim_garantia) VALUES ('Z','Z','x',1,'2024-01-01','2024-01-01')`);
  });
  it('serviço: (categoria, subcategoria) único', () =>
    rejeita(`INSERT INTO servico_catalogo (categoria,subcategoria) VALUES ('Hardware','Impressora')`));
  it('serviço com sla_proprio exige os dois SLAs e solução > resposta', async () => {
    await rejeita(`INSERT INTO servico_catalogo (categoria,subcategoria,sla_proprio) VALUES ('K','a',true)`);
    await rejeita(`INSERT INTO servico_catalogo (categoria,subcategoria,sla_proprio,sla_resposta_horas) VALUES ('K','b',true,1)`);
    await rejeita(`INSERT INTO servico_catalogo (categoria,subcategoria,sla_proprio,sla_resposta_horas,sla_solucao_horas) VALUES ('K','c',true,2,2)`);
    await db.query(`INSERT INTO servico_catalogo (categoria,subcategoria,sla_proprio,sla_resposta_horas,sla_solucao_horas) VALUES ('K','d',true,1,2)`);
  });
  it('parâmetro de SLA: solução deve ser maior que resposta', () =>
    rejeita(`UPDATE parametro_sla SET sla_solucao_horas = sla_resposta_horas WHERE prioridade='ALTA'`));
});

describe('chamado e histórico', () => {
  const abrir = (num: string) => db.query(
    `INSERT INTO chamado (numero_chamado,titulo,descricao,solicitante_id,setor_id,filial,servico_id,impacto,urgencia,prioridade,status_chamado,data_abertura,ultima_atualizacao_status)
     VALUES ($1,'t','d',2,2,'Matriz',1,'SO_EU','BAIXA','BAIXA','NOVO',now(),now()) RETURNING id_chamado`, [num]);

  it('número do chamado único e no formato CH-AAAA-NNNNNN', async () => {
    await abrir('CH-2026-000001');
    await expect(abrir('CH-2026-000001')).rejects.toThrow();
    await expect(abrir('CH-26-1')).rejects.toThrow();
  });
  it('status inválido é rejeitado', () =>
    rejeita(`UPDATE chamado SET status_chamado='Em atendimento' WHERE numero_chamado='CH-2026-000001'`));
  it('chamado_historico aceita INSERT e rejeita UPDATE/DELETE', async () => {
    const id = (await db.query(`SELECT id_chamado FROM chamado WHERE numero_chamado='CH-2026-000001'`)).rows[0].id_chamado;
    await db.query(`INSERT INTO chamado_historico (chamado_id,data_hora,acao,status_novo) VALUES ($1,now(),'abrir','NOVO')`, [id]);
    await rejeita('UPDATE chamado_historico SET comentario=$1', ['x']);
    await rejeita('DELETE FROM chamado_historico');
  });
  it('log_auditoria é somente INSERT', async () => {
    await db.query(`INSERT INTO log_auditoria (acao,tabela_afetada,registro_id,data_hora) VALUES ('t','setor','1',now())`);
    await rejeita(`UPDATE log_auditoria SET acao='x'`);
    await rejeita('DELETE FROM log_auditoria');
  });
  it('DELETE físico em chamado e usuario é bloqueado', async () => {
    await rejeita('DELETE FROM chamado');
    await rejeita('DELETE FROM usuario');
  });
  it('só uma pausa aberta por chamado', async () => {
    const id = (await db.query(`SELECT id_chamado FROM chamado LIMIT 1`)).rows[0].id_chamado;
    await db.query(`INSERT INTO chamado_pausa (chamado_id,tipo_pausa,inicio_pausa) VALUES ($1,'USUARIO',now())`, [id]);
    await rejeita(`INSERT INTO chamado_pausa (chamado_id,tipo_pausa,inicio_pausa) VALUES ($1,'TERCEIRO',now())`, [id]);
  });
  it('avaliação: nota entre 1 e 5 e uma por chamado', async () => {
    const id = (await db.query(`SELECT id_chamado FROM chamado LIMIT 1`)).rows[0].id_chamado;
    await rejeita(`INSERT INTO avaliacao (chamado_id,usuario_id,nota_atendimento,data_hora) VALUES ($1,2,6,now())`, [id]);
    await db.query(`INSERT INTO avaliacao (chamado_id,usuario_id,nota_atendimento,data_hora) VALUES ($1,2,5,now())`, [id]);
    await rejeita(`INSERT INTO avaliacao (chamado_id,usuario_id,nota_atendimento,data_hora) VALUES ($1,2,4,now())`, [id]);
  });
});

describe('índices mínimos de §4', () => {
  it('os 8 índices existem', async () => {
    const r = await db.query(`SELECT indexname FROM pg_indexes WHERE schemaname='public'`);
    const nomes = r.rows.map((x) => x.indexname);
    for (const n of ['chamado_status_prazo_resposta_ix','chamado_status_prazo_solucao_ix','chamado_solicitante_ix','chamado_atendente_status_ix','chamado_filial_abertura_ix','chamado_historico_chamado_ix','notificacao_usuario_lida_ix','log_auditoria_tabela_registro_ix'])
      expect(nomes).toContain(n);
  });
});
