import { expect, test } from '@playwright/test';
import { USUARIOS } from './ambiente';
import { abrirChamadoUI, abrirPorNumero, assumirEResolver, entrar, relogio, sair, segunda } from './helpers';

// Roteiro do perfil Usuário: do login ao fechamento do próprio chamado.
test('roteiro USU: abre, conversa, é avisado da resolução, avalia e sai', async ({ page }) => {
  relogio(segunda(12), '07:00');
  await entrar(page, USUARIOS.usu);
  await expect(page.getByRole('heading', { name: 'Meus chamados' })).toBeVisible();
  // menu do perfil: sem filas, painel nem cadastros
  for (const proibido of ['Fila N1', 'Fila N2', 'Painel de SLA', 'Usuários', 'Setores', 'Parâmetros de SLA', 'Aprovações']) await expect(page.getByRole('link', { name: proibido })).toHaveCount(0);

  const numero = await abrirChamadoUI(page, { servico: 'Rede - VPN', titulo: 'VPN não conecta em casa', impacto: 'Só eu', urgencia: 'Alta' });
  await page.getByLabel('Nova mensagem').fill('Aparece erro 809 ao conectar.');
  await page.getByRole('button', { name: 'Enviar mensagem' }).click();
  await expect(page.getByText('Aparece erro 809 ao conectar.')).toBeVisible();

  await test.step('outro chamado de outro solicitante não é acessível (404)', async () => {
    await entrar(page, USUARIOS.usu2);
    const r = await page.request.get('/api/chamados/1');
    expect(r.status()).toBe(404);
  });

  await assumirEResolver(page, USUARIOS.n1, numero);

  await entrar(page, USUARIOS.usu);
  await page.getByRole('link', { name: /Notificações/ }).click();
  await expect(page.getByText(`Chamado ${numero} resolvido: avalie o atendimento`)).toBeVisible();
  await abrirPorNumero(page, numero);
  await page.getByRole('button', { name: 'Avaliar atendimento' }).click();
  await page.getByRole('dialog').getByRole('radio', { name: '4' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Enviar avaliação' }).click();
  await expect(page.locator('.badge.st-FECHADO')).toBeVisible();
  await sair(page);
});
