import { expect, test } from '@playwright/test';
import { USUARIOS } from './ambiente';
import { abrirChamadoUI, entrar, relogio, segunda } from './helpers';

// C1 (proposta, premissa L02): o solicitante abre um chamado pela tela e recebe número, prioridade da matriz e prazos de SLA.
test('C1: abrir chamado gera número, prioridade pela matriz e prazos em horas úteis', async ({ page }) => {
  relogio(segunda(0), '07:00');
  await entrar(page, USUARIOS.usu);

  await test.step('formulário vazio mostra o erro de cada campo', async () => {
    await page.getByRole('link', { name: 'Abrir chamado' }).first().click();
    await page.getByRole('button', { name: 'Abrir chamado' }).click();
    await expect(page.getByText('Selecione o serviço')).toBeVisible();
    await expect(page.getByText('Mín. 5 caracteres')).toBeVisible();
    await expect(page.getByText('Selecione o impacto')).toBeVisible();
  });

  const numero = await abrirChamadoUI(page, { servico: 'Hardware - Computador não liga', titulo: 'Computador do financeiro não liga', impacto: 'Meu setor', urgencia: 'Alta' });
  expect(numero).toBe('CH-2026-000001');

  await expect(page.getByText('Alta', { exact: true }).first()).toBeVisible(); // MEU_SETOR + ALTA = Alta
  await expect(page.getByText('Novo', { exact: true }).first()).toBeVisible();
  // SLA Alta: resposta 1 h, solução 8 h úteis, a partir de segunda 07:00
  await expect(page.getByText('02/03/2026, 08:00').first()).toBeVisible();
  await expect(page.getByText('02/03/2026, 15:00').first()).toBeVisible();

  await page.getByRole('link', { name: 'Meus chamados' }).click();
  await expect(page.getByRole('link', { name: numero })).toBeVisible();
});
