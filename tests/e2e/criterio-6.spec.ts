import { expect, test } from '@playwright/test';
import { USUARIOS } from './ambiente';
import { abrirChamadoUI, bd, entrar, executar, relogio, relogioAtual, segunda } from './helpers';

// C6 (§11.3): chamado Resolvido há mais de 72 h sem avaliação é fechado automaticamente. O teste altera data_resolucao no banco
// e o job (que roda a cada segundo neste ambiente) faz o fechamento.
test('C6: fechamento automático após 72 h sem avaliação', async ({ page }) => {
  relogio(segunda(6), '07:00');
  await entrar(page, USUARIOS.usu);
  const numero = await abrirChamadoUI(page, { servico: 'Hardware - Computador não liga', titulo: 'Monitor sem imagem', impacto: 'Só eu', urgencia: 'Média' });

  await entrar(page, USUARIOS.n1);
  await page.getByRole('link', { name: 'Fila N1' }).click();
  await page.getByRole('link', { name: numero }).click();
  await executar(page, 'Assumir');
  await executar(page, 'Resolver', { 'Solução aplicada': 'Cabo trocado', Causa: 'Cabo rompido', 'Tempo gasto (minutos)': '15' });
  await expect(page.getByText('Resolvido').first()).toBeVisible();

  await test.step('com menos de 72 h continua Resolvido', async () => {
    await bd((c) => c.query(`UPDATE chamado SET data_resolucao = $1 WHERE numero_chamado = $2`, [new Date(relogioAtual().getTime() - 71 * 3_600_000), numero]));
    await page.waitForTimeout(2500);
    await page.reload();
    await expect(page.getByText('Resolvido').first()).toBeVisible();
  });

  await test.step('com 73 h o job fecha o chamado automaticamente', async () => {
    await bd((c) => c.query(`UPDATE chamado SET data_resolucao = $1 WHERE numero_chamado = $2`, [new Date(relogioAtual().getTime() - 73 * 3_600_000), numero]));
    await expect(async () => {
      await page.reload();
      await expect(page.locator('h1')).toContainText(numero);
      await expect(page.locator('.badge.st-FECHADO')).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    await expect(page.getByText('Automático, por falta de avaliação em 72 horas')).toBeVisible();
    await expect(page.locator('.hist li', { hasText: 'Fechamento automático' })).toContainText('Sistema');
  });

  await test.step('o solicitante é notificado', async () => {
    await entrar(page, USUARIOS.usu);
    await page.getByRole('link', { name: /Notificações/ }).click();
    await expect(page.getByText(`Chamado ${numero} fechado automaticamente`)).toBeVisible();
  });
});
