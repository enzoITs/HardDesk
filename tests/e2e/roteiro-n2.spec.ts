import { expect, test } from '@playwright/test';
import { USUARIOS } from './ambiente';
import { abrirChamadoUI, entrar, executar, relogio, sair, segunda } from './helpers';

// Roteiro do Técnico N2: recebe o escalonamento, ajusta a prioridade, redistribui e resolve.
test('roteiro N2: atende escalonados, muda prioridade, redistribui e resolve', async ({ page }) => {
  relogio(segunda(14), '07:00');
  await entrar(page, USUARIOS.usu);
  const numero = await abrirChamadoUI(page, { servico: 'Rede - VPN', titulo: 'VPN lenta para toda a filial', impacto: 'Toda a filial', urgencia: 'Média' });

  await entrar(page, USUARIOS.n1);
  await page.getByRole('link', { name: 'Fila N1' }).click();
  await page.getByRole('link', { name: numero }).click();
  await executar(page, 'Assumir');
  await executar(page, 'Escalar para N2', { 'Motivo do escalonamento': 'Requer acesso ao firewall', 'Testes realizados': 'Traceroute e teste de banda' });

  await entrar(page, USUARIOS.n2);
  await expect(page.getByRole('link', { name: 'Fila N1' })).toBeVisible(); // N2 também enxerga a fila N1
  await page.getByRole('link', { name: 'Fila N2' }).click();
  await page.getByRole('row', { name: new RegExp(numero) }).getByRole('button', { name: 'Assumir' }).click();
  await expect(page.getByText('Nair Nível 2 (N2)')).toBeVisible();

  await executar(page, 'Alterar prioridade', { 'Nova prioridade': 'Crítica', 'Comentário (obrigatório)': 'Afeta toda a operação da filial' });
  await expect(page.locator('.badge.pr-CRITICA')).toBeVisible();

  await executar(page, 'Redistribuir', { 'Novo atendente': 'Nando Nível 1 (N1)' });
  await expect(page.locator('dd', { hasText: 'Nando Nível 1 (N1)' })).toBeVisible();

  await entrar(page, USUARIOS.n1);
  await page.getByRole('link', { name: 'Minhas pendências' }).click();
  await page.getByRole('link', { name: numero }).click();
  await executar(page, 'Resolver', { 'Solução aplicada': 'Regra de QoS ajustada', Causa: 'Banda saturada', 'Tempo gasto (minutos)': '120' });
  await expect(page.locator('.badge.st-RESOLVIDO')).toBeVisible();
  await sair(page);
});
