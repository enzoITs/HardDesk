import { expect, test } from '@playwright/test';
import { USUARIOS } from './ambiente';
import { abrirChamadoUI, abrirPorNumero, assumirEResolver, entrar, executar, relogio, sair, segunda } from './helpers';

// Roteiro do Gestor de setor: aprova pedidos do setor, abre e avalia o próprio chamado e consulta o painel do setor.
test('roteiro GES: aprova, abre o próprio chamado, avalia e vê o painel do setor', async ({ page }) => {
  relogio(segunda(15), '07:00');
  await entrar(page, USUARIOS.usu);
  const pedido = await abrirChamadoUI(page, { servico: 'Software - Instalação de software', titulo: 'Instalar leitor de planilhas', impacto: 'Meu setor', urgencia: 'Baixa' });

  await entrar(page, USUARIOS.ges);
  for (const proibido of ['Fila N1', 'Fila N2', 'Usuários', 'Setores']) await expect(page.getByRole('link', { name: proibido })).toHaveCount(0);
  await page.getByRole('link', { name: 'Minhas pendências' }).click();
  await expect(page.getByText('Aguardando sua aprovação')).toBeVisible();
  await page.getByRole('link', { name: pedido }).click();
  await executar(page, 'Aprovar', { 'Comentário (opcional)': 'Aprovado para o time financeiro' });
  await expect(page.locator('.badge.st-NOVO')).toBeVisible();

  const proprio = await abrirChamadoUI(page, { servico: 'Hardware - Computador não liga', titulo: 'Notebook da gestão não carrega', impacto: 'Só eu', urgencia: 'Alta' });
  await assumirEResolver(page, USUARIOS.n1, proprio);

  await entrar(page, USUARIOS.ges);
  await abrirPorNumero(page, proprio);
  await page.getByRole('button', { name: 'Avaliar atendimento' }).click(); // L35: o GES solicitante avalia o próprio chamado
  await page.getByRole('dialog').getByRole('radio', { name: '5' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Enviar avaliação' }).click();
  await expect(page.locator('.badge.st-FECHADO')).toBeVisible();

  await page.getByRole('link', { name: 'Painel de SLA' }).click();
  await expect(page.getByText('Você vê apenas os chamados do seu setor.')).toBeVisible();
  await expect(page.getByLabel('Indicadores')).toContainText('Satisfação média');
  await sair(page);
});
