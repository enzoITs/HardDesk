import { expect, test } from '@playwright/test';
import { USUARIOS } from './ambiente';
import { abrirChamadoUI, entrar, executar, relogio, sair, segunda } from './helpers';

// Roteiro do Coordenador de TI: parâmetros de SLA, catálogo, aprovação de serviço e de artigos, redistribuição e painel.
test('roteiro COO: governa SLA, catálogo, artigos e acompanha o painel', async ({ page }) => {
  relogio(segunda(16), '07:00');
  await entrar(page, USUARIOS.coo);
  for (const proibido of ['Usuários', 'Setores']) await expect(page.getByRole('link', { name: proibido })).toHaveCount(0);

  await test.step('parâmetros de SLA: ordem Crítica ≤ Alta ≤ Média ≤ Baixa é validada', async () => {
    await page.getByRole('link', { name: 'Parâmetros de SLA' }).click();
    await page.getByLabel('Resposta Crítica').fill('9');
    await page.getByRole('button', { name: 'Salvar parâmetros' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByLabel('Resposta Crítica').fill('0.5');
    await page.getByRole('button', { name: 'Salvar parâmetros' }).click();
    await expect(page.getByText(/Parâmetros salvos/)).toBeVisible();
  });

  await test.step('catálogo: cria serviço com SLA próprio e o usuário passa a vê-lo', async () => {
    await page.getByRole('link', { name: 'Catálogo de serviços' }).click();
    await page.getByRole('button', { name: 'Novo', exact: true }).click();
    const d = page.getByRole('dialog');
    await d.getByLabel('Categoria', { exact: true }).fill('Telefonia');
    await d.getByLabel('Subcategoria / serviço').fill('Ramal sem sinal');
    await d.getByLabel('Tem SLA próprio').check();
    await d.getByLabel('SLA de resposta (horas úteis)').fill('1');
    await d.getByLabel('SLA de solução (horas úteis)').fill('6');
    await d.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Registro salvo')).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Ramal sem sinal' })).toBeVisible();
  });

  await test.step('abertura com o novo serviço usa o SLA próprio (resposta 1 h, solução 6 h)', async () => {
    await entrar(page, USUARIOS.usu);
    await abrirChamadoUI(page, { servico: 'Telefonia - Ramal sem sinal', titulo: 'Ramal da recepção mudo', impacto: 'Só eu', urgencia: 'Baixa' });
    await expect(page.getByText('Ramal sem sinal')).toBeVisible();
    await expect(page.locator('dd', { hasText: '22/06/2026, 08:00' })).toBeVisible(); // resposta 1 h
    await expect(page.locator('dd', { hasText: '22/06/2026, 13:00' })).toBeVisible(); // solução 6 h úteis
  });

  await test.step('COO aprova artigo pendente e vê o painel completo', async () => {
    await entrar(page, USUARIOS.coo);
    await page.getByRole('link', { name: 'Base de conhecimento' }).click();
    await page.getByLabel('Situação').selectOption({ label: 'Pendentes de aprovação' });
    const aprovar = page.getByRole('button', { name: 'Aprovar' });
    if (await aprovar.count()) { await aprovar.first().click(); await expect(page.getByText('Artigo aprovado')).toBeVisible(); }
    await page.getByRole('link', { name: 'Painel de SLA' }).click();
    await expect(page.getByLabel('Indicadores')).toContainText('SLA de resposta cumprido');
    await expect(page.getByRole('button', { name: 'Exportar CSV' })).toBeVisible();
  });

  await test.step('COO redistribui um chamado em atendimento', async () => {
    await entrar(page, USUARIOS.usu);
    const numero = await abrirChamadoUI(page, { servico: 'Hardware - Impressora', titulo: 'Impressora do almoxarifado parada', impacto: 'Meu setor', urgencia: 'Alta' });
    await entrar(page, USUARIOS.n1);
    await page.getByRole('link', { name: 'Fila N1' }).click();
    await page.getByRole('link', { name: numero }).click();
    await executar(page, 'Assumir');
    await entrar(page, USUARIOS.coo);
    await page.getByRole('link', { name: 'Fila N1' }).click();
    await page.getByRole('link', { name: 'Meus chamados' }).click();
    await page.getByLabel('Buscar por número ou título').fill(numero);
    await page.getByRole('link', { name: numero }).click();
    await executar(page, 'Redistribuir', { 'Novo atendente': 'Nair Nível 2 (N2)' });
    await expect(page.getByText('Nair Nível 2')).toBeVisible();
  });
  await sair(page);
});
