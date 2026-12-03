import { expect, test } from '@playwright/test';
import { USUARIOS } from './ambiente';
import { abrirChamadoUI, entrar, executar, maisDias, relogio, segunda } from './helpers';

// C3 (§5.4): ao pausar e retomar, o prazo de solução é recalculado a partir da retomada com as horas úteis que restavam.
test('C3: pausa por usuário recalcula o prazo de solução a partir da retomada', async ({ page }) => {
  relogio(segunda(3), '07:00'); // segunda
  await entrar(page, USUARIOS.usu);
  const numero = await abrirChamadoUI(page, { servico: 'Hardware - Computador não liga', titulo: 'Computador não liga após queda de energia', impacto: 'Meu setor', urgencia: 'Alta' });
  await expect(page.getByText('23/03/2026, 15:00').first()).toBeVisible(); // Alta: 8 h úteis, 07:00 -> 15:00

  relogio(segunda(3), '07:30');
  await entrar(page, USUARIOS.n1);
  await page.getByRole('link', { name: 'Fila N1' }).click();
  await page.getByRole('link', { name: numero }).click();
  await executar(page, 'Assumir');
  await expect(page.getByText('Em atendimento').first()).toBeVisible();

  // pausa às 09:00: faltam 6 h úteis (09:00 -> 15:00)
  relogio(segunda(3), '09:00');
  await entrar(page, USUARIOS.n1);
  await page.getByRole('link', { name: 'Minhas pendências' }).click();
  await page.getByRole('link', { name: numero }).click();
  await executar(page, 'Aguardar usuário', { 'Comentário (obrigatório)': 'Preciso do número do patrimônio' });
  await expect(page.getByText('Aguardando usuário').first()).toBeVisible();

  // o usuário responde na terça às 08:00 (retomada): novo prazo = terça 08:00 + 6 h úteis = terça 14:00
  relogio(maisDias(segunda(3), 1), '08:00');
  await entrar(page, USUARIOS.usu);
  await page.getByRole('link', { name: 'Minhas pendências' }).click();
  await page.getByRole('link', { name: numero }).click();
  await executar(page, 'Retomar');
  await expect(page.getByText('Em atendimento').first()).toBeVisible();
  await expect(page.getByText('24/03/2026, 14:00').first()).toBeVisible();
  await expect(page.getByText('23/03/2026, 15:00')).toHaveCount(0); // o prazo antigo foi substituído
});
