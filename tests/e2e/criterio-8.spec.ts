import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { USUARIOS } from './ambiente';
import { entrar, relogio, segunda } from './helpers';

// C8 (proposta, L02): conhecimento e gestão. Artigo interno só para a TI; sugestões ao abrir chamado; painel de SLA com CSV.
test('C8: artigos passam por aprovação e o interno nunca chega ao usuário', async ({ page }) => {
  relogio(segunda(10), '07:00');
  await entrar(page, USUARIOS.n1);
  await page.getByRole('link', { name: 'Base de conhecimento' }).click();
  for (const [titulo, vis] of [['Como configurar o certificado da VPN', 'Público'], ['VPN: reset interno do certificado raiz', 'Interno (TI)']] as const) {
    await page.getByRole('button', { name: 'Novo artigo' }).click();
    const d = page.getByRole('dialog');
    await d.getByLabel('Título').fill(titulo);
    await d.getByLabel('Conteúdo').fill('Passo a passo detalhado para resolver o problema de acesso remoto da VPN corporativa.');
    await d.getByLabel('Visibilidade').selectOption({ label: vis });
    await d.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText(/enviado para aprovação/)).toBeVisible();
  }

  await test.step('pendente ainda não aparece para o usuário', async () => {
    await entrar(page, USUARIOS.usu);
    await page.getByRole('link', { name: 'Base de conhecimento' }).click();
    await expect(page.getByText('Nenhum artigo encontrado.')).toBeVisible();
  });

  await test.step('só o coordenador aprova', async () => {
    await expect(page.getByRole('button', { name: 'Novo artigo' })).toHaveCount(0);
    await entrar(page, USUARIOS.coo);
    await page.getByRole('link', { name: 'Base de conhecimento' }).click();
    await page.getByLabel('Situação').selectOption({ label: 'Pendentes de aprovação' });
    await expect(page.getByRole('button', { name: 'Aprovar' })).toHaveCount(2);
    await page.getByRole('button', { name: 'Aprovar' }).first().click();
    await expect(page.getByRole('button', { name: 'Aprovar' })).toHaveCount(1);
    await page.getByRole('button', { name: 'Aprovar' }).click();
    await expect(page.getByRole('button', { name: 'Aprovar' })).toHaveCount(0);
  });

  await test.step('usuário vê apenas o público e recebe sugestão ao digitar o título', async () => {
    await entrar(page, USUARIOS.usu);
    await page.getByRole('link', { name: 'Base de conhecimento' }).click();
    await expect(page.getByRole('link', { name: 'Como configurar o certificado da VPN' })).toBeVisible();
    await expect(page.getByText('reset interno do certificado raiz')).toHaveCount(0);

    await page.getByRole('link', { name: 'Abrir chamado' }).first().click();
    await page.getByLabel('Título').fill('Problema com a VPN');
    const sugestoes = page.getByLabel('Artigos sugeridos');
    await expect(sugestoes.getByRole('link', { name: 'Como configurar o certificado da VPN' })).toBeVisible();
    await expect(sugestoes.getByText('reset interno')).toHaveCount(0);
  });

  await test.step('votar útil soma no contador', async () => {
    await page.getByRole('link', { name: 'Base de conhecimento' }).click();
    await page.getByRole('link', { name: 'Como configurar o certificado da VPN' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /^Sim/ }).click();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Sim (1)' })).toBeVisible();
  });
});

test('C8: painel de SLA mostra indicadores, respeita o escopo do gestor e exporta CSV', async ({ page }) => {
  relogio(segunda(11), '07:00');
  await entrar(page, USUARIOS.coo);
  await page.getByRole('link', { name: 'Painel de SLA' }).click();
  const ind = page.getByLabel('Indicadores');
  await expect(ind).toContainText('SLA de resposta cumprido');
  await expect(ind).toContainText('SLA de solução cumprido');
  await expect(ind).toContainText('Satisfação média');
  await expect(page.getByRole('heading', { name: /Chamados com prazo vencido/ })).toBeVisible();
  const totalCoo = Number((await ind.locator('.metrica', { hasText: 'Chamados no período' }).locator('b').textContent())!);
  expect(totalCoo).toBeGreaterThan(5); // acumulado dos critérios anteriores

  await test.step('filtro de período fora dos dados zera as métricas', async () => {
    await page.getByLabel('De').fill('2030-01-01');
    await expect(ind.locator('.metrica', { hasText: 'Chamados no período' }).locator('b')).toHaveText('0');
    await page.getByLabel('De').fill('');
  });

  await test.step('exportação CSV: UTF-8 com BOM, separador ; e cabeçalho em português', async () => {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar CSV' }).click()]);
    expect(download.suggestedFilename()).toBe('painel-sla.csv');
    const bytes = readFileSync((await download.path())!);
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const linhas = bytes.toString('utf8').replace(/^﻿/, '').trim().split('\r\n');
    expect(linhas[0]).toBe('Número;Abertura;Categoria;Serviço;Prioridade;Status;Filial;Técnico;Resposta no prazo;Solução no prazo;Nota');
    expect(linhas.length - 1).toBe(totalCoo);
  });

  await test.step('gestor vê só o próprio setor; usuário comum nem vê o menu', async () => {
    await entrar(page, USUARIOS.ges2);
    await page.getByRole('link', { name: 'Painel de SLA' }).click();
    await expect(page.getByText('Você vê apenas os chamados do seu setor.')).toBeVisible();
    const totalGes = Number((await page.getByLabel('Indicadores').locator('.metrica', { hasText: 'Chamados no período' }).locator('b').textContent())!);
    expect(totalGes).toBeLessThan(totalCoo);
    await entrar(page, USUARIOS.usu);
    await expect(page.getByRole('link', { name: 'Painel de SLA' })).toHaveCount(0);
    expect((await page.request.get('/api/painel/sla')).status()).toBe(403);
  });
});
