import { expect, test } from '@playwright/test';
import { USUARIOS } from './ambiente';
import { abrirChamadoUI, entrar, executar, relogio, segunda } from './helpers';

// C2 (proposta, L02): serviço com aprovação. O chamado espera o gestor do setor; o SLA só começa na aprovação (L14).
test('C2: aprovação do gestor do setor libera o chamado e inicia o SLA', async ({ page }) => {
  relogio(segunda(1), '07:00');
  await entrar(page, USUARIOS.usu);
  const numero = await abrirChamadoUI(page, { servico: 'Software - Instalação de software', titulo: 'Instalar planilhas avançadas', impacto: 'Meu setor', urgencia: 'Média' });
  await expect(page.getByText('Aguardando aprovação').first()).toBeVisible();
  await expect(page.getByText('Prazo de resposta')).toBeVisible();
  await expect(page.locator('dd', { hasText: /^-$/ })).toHaveCount(2); // sem prazos até a aprovação

  await test.step('chamado aguardando aprovação não aparece na fila do N1', async () => {
    await entrar(page, USUARIOS.n1);
    await page.getByRole('link', { name: 'Fila N1' }).click();
    await expect(page.getByRole('heading', { name: 'Fila N1' })).toBeVisible();
    await expect(page.getByRole('link', { name: numero })).toHaveCount(0);
  });

  await test.step('gestor de OUTRO setor não enxerga o chamado', async () => {
    await entrar(page, USUARIOS.ges2);
    await page.getByRole('link', { name: 'Aprovações' }).click();
    await expect(page.getByText('Nenhum chamado encontrado.')).toBeVisible();
  });

  await test.step('gestor do setor aprova: vira Novo e ganha prazos a partir da aprovação', async () => {
    relogio(segunda(1), '09:00');
    await entrar(page, USUARIOS.ges);
    await page.getByRole('link', { name: 'Aprovações' }).click();
    await page.getByRole('link', { name: numero }).click();
    await executar(page, 'Aprovar');
    await expect(page.getByText('Novo', { exact: true }).first()).toBeVisible();
    // Média: resposta 4 h úteis -> 09:00 + 4 h = 13:00 do mesmo dia
    await expect(page.getByText('09/03/2026, 13:00').first()).toBeVisible();
  });

  await test.step('agora entra na fila do N1', async () => {
    await entrar(page, USUARIOS.n1);
    await page.getByRole('link', { name: 'Fila N1' }).click();
    await expect(page.getByRole('link', { name: numero })).toBeVisible();
  });
});

test('C2: reprovar exige motivo e encerra o chamado como Reprovado', async ({ page }) => {
  relogio(segunda(2), '07:00');
  await entrar(page, USUARIOS.usu);
  const numero = await abrirChamadoUI(page, { servico: 'Software - Instalação de software', titulo: 'Instalar software não homologado', impacto: 'Só eu', urgencia: 'Baixa' });
  await entrar(page, USUARIOS.ges);
  await abrirPorNumeroGestor(page, numero);
  await page.getByRole('button', { name: 'Reprovar', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible(); // motivo obrigatório
  await page.getByRole('dialog').getByLabel('Comentário (obrigatório)').fill('Software fora da lista homologada');
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click();
  await expect(page.getByText('Reprovado').first()).toBeVisible();
  await expect(page.getByText('Software fora da lista homologada')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aprovar', exact: true })).toHaveCount(0);
});

async function abrirPorNumeroGestor(page: import('@playwright/test').Page, numero: string) {
  await page.getByRole('link', { name: 'Aprovações' }).click();
  await page.getByRole('link', { name: numero }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(numero);
}
