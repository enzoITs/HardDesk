import { expect, test } from '@playwright/test';
import { USUARIOS } from './ambiente';
import { abrirChamadoUI, entrar, executar, relogio, segunda } from './helpers';

// C4 (proposta, L02): atendimento em dois níveis. N1 assume (1ª resposta), escala com motivo e testes; N2 assume e resolve.
test('C4: N1 assume, escala para o N2, que assume e resolve', async ({ page }) => {
  relogio(segunda(4), '07:00');
  await entrar(page, USUARIOS.usu);
  const numero = await abrirChamadoUI(page, { servico: 'Rede - VPN', titulo: 'VPN cai a cada cinco minutos', impacto: 'Meu setor', urgencia: 'Média' });

  relogio(segunda(4), '07:20');
  await entrar(page, USUARIOS.n1);
  await page.getByRole('link', { name: 'Fila N1' }).click();
  await page.getByRole('row', { name: new RegExp(numero) }).getByRole('button', { name: 'Assumir' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(numero);
  await expect(page.getByText('Nando Nível 1 (N1)')).toBeVisible();
  await expect(page.getByText(/respondido em 30\/03\/2026, 07:20/)).toBeVisible(); // 1ª resposta registrada ao assumir

  await test.step('escalar exige motivo e testes realizados', async () => {
    await page.getByRole('button', { name: 'Escalar para N2' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click();
    await expect(page.getByRole('dialog').getByText(/obrigat|informe/i).first()).toBeVisible();
    await page.getByRole('dialog').getByLabel('Motivo do escalonamento').fill('Falha no concentrador da matriz');
    await page.getByRole('dialog').getByLabel('Testes realizados').fill('Troca de cliente, teste em outra rede');
    await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click();
    await expect(page.getByText('Escalado N2').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Escalar para N2' })).toHaveCount(0);
  });

  await test.step('só o N2 vê o chamado na fila N2 e o N1 não tem a fila N2', async () => {
    await expect(page.getByRole('link', { name: 'Fila N2' })).toHaveCount(0);
    await entrar(page, USUARIOS.n2);
    await page.getByRole('link', { name: 'Fila N2' }).click();
    await page.getByRole('row', { name: new RegExp(numero) }).getByRole('button', { name: 'Assumir' }).click();
    await expect(page.getByText('Nair Nível 2 (N2)')).toBeVisible();
  });

  await test.step('N2 resolve informando solução, causa e tempo', async () => {
    await executar(page, 'Resolver', { 'Solução aplicada': 'Substituído o concentrador', Causa: 'Hardware defeituoso', 'Tempo gasto (minutos)': '90' });
    await expect(page.getByText('Resolvido').first()).toBeVisible();
    await expect(page.locator('dd', { hasText: 'Substituído o concentrador' })).toBeVisible();
  });

  await test.step('histórico registra as etapas', async () => {
    for (const t of ['Assumir', 'Escalar para N2', 'Resolver']) await expect(page.locator('.hist li', { hasText: t }).first()).toBeVisible();
  });
});
