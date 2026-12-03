import { expect, test, type Page } from '@playwright/test';
import { USUARIOS } from './ambiente';
import { abrirChamadoUI, abrirPorNumero, entrar, executar, relogio, segunda } from './helpers';

const RESOLUCAO = { 'Solução aplicada': 'Reinstalado o driver', Causa: 'Driver corrompido', 'Tempo gasto (minutos)': '30' };

async function atenderEResolver(page: Page, numero: string, tecnico: string) {
  await entrar(page, tecnico);
  await page.getByRole('link', { name: 'Fila N1' }).click();
  await page.getByRole('link', { name: numero }).click();
  await executar(page, 'Assumir');
  await executar(page, 'Resolver', RESOLUCAO);
  await expect(page.locator('.badge.st-RESOLVIDO')).toBeVisible();
}

// C7 (proposta, L02): encerramento. O solicitante avalia (1 a 5) e o chamado fecha; ou reabre dentro de 5 dias, no máximo 2 vezes.
test('C7: avaliar fecha o chamado com a nota do solicitante', async ({ page }) => {
  relogio(segunda(7), '07:00');
  await entrar(page, USUARIOS.usu);
  const numero = await abrirChamadoUI(page, { servico: 'Hardware - Impressora', titulo: 'Impressora sem toner', impacto: 'Só eu', urgencia: 'Média' });
  await atenderEResolver(page, numero, USUARIOS.n1);

  await entrar(page, USUARIOS.usu);
  await abrirPorNumero(page, numero);
  await page.getByRole('button', { name: 'Avaliar atendimento' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Enviar avaliação' }).click();
  await expect(page.getByRole('dialog').getByText('Informe a nota')).toBeVisible(); // nota é obrigatória
  await page.getByRole('dialog').getByRole('radio', { name: '5' }).click();
  await page.getByRole('dialog').getByLabel('Comentário (opcional)').fill('Atendimento rápido');
  await page.getByRole('dialog').getByRole('button', { name: 'Enviar avaliação' }).click();
  await expect(page.locator('.badge.st-FECHADO')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reabrir chamado' })).toHaveCount(0);

  await test.step('o técnico é notificado e o chamado fechado não recebe mensagens', async () => {
    await expect(page.getByLabel('Nova mensagem')).toHaveCount(0);
    await entrar(page, USUARIOS.n1);
    await page.getByRole('link', { name: /Notificações/ }).click();
    await expect(page.getByText(`Chamado ${numero} avaliado com nota 5`)).toBeVisible();
  });
});

test('C7: reabrir até 2 vezes; a terceira abre um novo chamado vinculado e fecha o original', async ({ page }) => {
  relogio(segunda(8), '07:00');
  await entrar(page, USUARIOS.usu);
  const numero = await abrirChamadoUI(page, { servico: 'Hardware - Impressora', titulo: 'Impressora imprime em branco', impacto: 'Só eu', urgencia: 'Média' });
  await atenderEResolver(page, numero, USUARIOS.n1);

  for (const n of [1, 2]) {
    await test.step(`reabertura ${n}`, async () => {
      await entrar(page, USUARIOS.usu);
      await abrirPorNumero(page, numero);
      await page.getByRole('button', { name: 'Reabrir chamado' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Reabrir', exact: true }).click();
      await expect(page.getByRole('dialog').getByText(/Explique o motivo/)).toBeVisible();
      await page.getByRole('dialog').getByLabel('Motivo da reabertura').fill(`O problema voltou (${n})`);
      await page.getByRole('dialog').getByRole('button', { name: 'Reabrir', exact: true }).click();
      await expect(page.locator('.badge.st-REABERTO')).toBeVisible();
      await expect(page.getByText('Reaberturas')).toBeVisible();
      await entrar(page, USUARIOS.n1);
      await page.getByRole('link', { name: 'Fila N1' }).click();
      await page.getByRole('link', { name: numero }).click();
      await executar(page, 'Assumir');
      await executar(page, 'Resolver', RESOLUCAO);
    });
  }

  await test.step('terceira tentativa cria novo chamado vinculado', async () => {
    await entrar(page, USUARIOS.usu);
    await abrirPorNumero(page, numero);
    await page.getByRole('button', { name: 'Reabrir chamado' }).click();
    await page.getByRole('dialog').getByLabel('Motivo da reabertura').fill('Ainda não resolveu de vez');
    await page.getByRole('dialog').getByRole('button', { name: 'Reabrir', exact: true }).click();
    await expect(page.getByText(/Chamado aberto a partir da terceira reabertura/)).toBeVisible();
    await expect(page.locator('.badge.st-NOVO')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).not.toContainText(numero);
    await page.getByRole('link', { name: 'Ver original' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(numero);
    await expect(page.locator('.badge.st-FECHADO')).toBeVisible();
  });
});
