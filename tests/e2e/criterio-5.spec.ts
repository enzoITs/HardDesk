import { expect, test } from '@playwright/test';
import { USUARIOS } from './ambiente';
import { abrirChamadoUI, abrirPorNumero, entrar, relogio, segunda } from './helpers';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

// C5 (proposta, L02): mensagens e anexos. Nota interna invisível ao solicitante; anexo validado pelo conteúdo, não pela extensão.
test('C5: nota interna oculta, mensagem pública e anexos validados', async ({ page }) => {
  relogio(segunda(5), '07:00');
  await entrar(page, USUARIOS.usu);
  const numero = await abrirChamadoUI(page, { servico: 'Hardware - Impressora', titulo: 'Impressora da sala 2 atolando papel', impacto: 'Meu setor', urgencia: 'Média' });

  await test.step('N1 escreve nota interna e mensagem pública com anexo PNG', async () => {
    relogio(segunda(5), '07:30');
    await entrar(page, USUARIOS.n1);
    await page.getByRole('link', { name: 'Fila N1' }).click();
    await page.getByRole('link', { name: numero }).click();
    await page.getByLabel('Nova mensagem').fill('Suspeita de rolo gasto, verificar histórico do ativo');
    await page.getByLabel('Nota interna (invisível para o solicitante)').check();
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();
    await expect(page.getByText('nota interna (só a TI vê)')).toBeVisible();

    await page.getByLabel('Nova mensagem').fill('Vou até a sala 2 para verificar a impressora.');
    await page.getByLabel(/Anexos/).setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: PNG });
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();
    await expect(page.getByRole('link', { name: 'foto.png' })).toBeVisible();
  });

  await test.step('arquivo cuja extensão mente é recusado', async () => {
    await page.getByLabel('Nova mensagem').fill('Anexo falso');
    await page.getByLabel(/Anexos/).setInputFiles({ name: 'falso.png', mimeType: 'image/png', buffer: Buffer.from('MZ este nao e uma imagem') });
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('link', { name: 'falso.png' })).toHaveCount(0);
  });

  await test.step('o solicitante vê a mensagem pública e o anexo, mas não a nota interna', async () => {
    await entrar(page, USUARIOS.usu);
    await abrirPorNumero(page, numero);
    await expect(page.getByText('Vou até a sala 2')).toBeVisible();
    await expect(page.getByRole('link', { name: 'foto.png' })).toBeVisible();
    await expect(page.getByText('Suspeita de rolo gasto')).toHaveCount(0);
    await expect(page.getByLabel('Nota interna (invisível para o solicitante)')).toHaveCount(0); // sem a opção de criar nota interna

    const baixou = await page.request.get((await page.getByRole('link', { name: 'foto.png' }).getAttribute('href'))!);
    expect(baixou.status()).toBe(200);
    expect((await baixou.body()).subarray(1, 4).toString()).toBe('PNG');
  });
});
