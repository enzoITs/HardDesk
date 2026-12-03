import { expect, test } from '@playwright/test';
import { USUARIOS } from './ambiente';
import { abrirChamadoUI, entrar, executar, relogio, sair, segunda } from './helpers';

// Roteiro do Técnico N1: fila, atendimento, nota interna, pausa e retomada, resolução e artigo.
test('roteiro N1: atende da fila até resolver e registra um artigo', async ({ page }) => {
  relogio(segunda(13), '07:00');
  await entrar(page, USUARIOS.usu);
  const numero = await abrirChamadoUI(page, { servico: 'Hardware - Impressora', titulo: 'Impressora não puxa papel', impacto: 'Meu setor', urgencia: 'Média' });

  await entrar(page, USUARIOS.n1);
  await expect(page.getByRole('link', { name: 'Fila N2' })).toHaveCount(0);
  for (const proibido of ['Usuários', 'Setores', 'Aprovações']) await expect(page.getByRole('link', { name: proibido })).toHaveCount(0);
  await page.getByRole('link', { name: 'Fila N1' }).click();
  await page.getByRole('row', { name: new RegExp(numero) }).getByRole('button', { name: 'Assumir' }).click();
  await expect(page.getByText('Nando Nível 1 (N1)')).toBeVisible();

  await page.getByRole('link', { name: 'Minhas pendências' }).click();
  await expect(page.getByRole('link', { name: numero })).toBeVisible();
  await page.getByRole('link', { name: numero }).click();

  await page.getByLabel('Nova mensagem').fill('Teste interno: rolo de tração gasto.');
  await page.getByLabel('Nota interna (invisível para o solicitante)').check();
  await page.getByRole('button', { name: 'Enviar mensagem' }).click();
  await expect(page.getByText('nota interna (só a TI vê)')).toBeVisible();

  await executar(page, 'Aguardar terceiro', { 'Protocolo do terceiro': 'PROT-98765' });
  await expect(page.getByText('PROT-98765').first()).toBeVisible();
  await executar(page, 'Retomar');
  await expect(page.locator('.badge.st-EM_ATENDIMENTO')).toBeVisible();
  await executar(page, 'Resolver', { 'Solução aplicada': 'Troca do rolo de tração', Causa: 'Desgaste', 'Tempo gasto (minutos)': '40' });
  await expect(page.locator('.badge.st-RESOLVIDO')).toBeVisible();

  await page.getByRole('link', { name: 'Base de conhecimento' }).click();
  await page.getByRole('button', { name: 'Novo artigo' }).click();
  const d = page.getByRole('dialog');
  await d.getByLabel('Título').fill('Impressora não puxa papel: troca do rolo');
  await d.getByLabel('Conteúdo').fill('Desligue, abra a tampa traseira, remova o rolo de tração desgastado e encaixe o novo.');
  await d.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText(/enviado para aprovação/)).toBeVisible();
  await sair(page);
});
