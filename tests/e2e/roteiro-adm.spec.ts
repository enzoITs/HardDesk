import { expect, test } from '@playwright/test';
import { USUARIOS } from './ambiente';
import { entrar, relogio, sair, segunda, ultimoEmail } from './helpers';

// Roteiro do Administrador: setores, usuários (primeiro acesso, redefinição e inativação), inventário e recuperação de senha.
test('roteiro ADM: cadastra setor e usuário, que troca a senha, recupera e é inativado', async ({ page }) => {
  relogio(segunda(17), '07:00');
  await entrar(page, USUARIOS.adm);
  for (const proibido of ['Fila N1', 'Fila N2', 'Aprovações']) await expect(page.getByRole('link', { name: proibido })).toHaveCount(0);

  await test.step('cria setor (sigla duplicada é recusada)', async () => {
    await page.getByRole('link', { name: 'Setores' }).click();
    await page.getByRole('button', { name: 'Novo', exact: true }).click();
    let d = page.getByRole('dialog');
    await d.getByLabel('Nome do setor').fill('Logística');
    await d.getByLabel('Sigla').fill('LOG');
    await d.getByLabel('Filial').fill('Matriz');
    await d.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Registro salvo')).toBeVisible();
    await page.getByRole('button', { name: 'Novo', exact: true }).click();
    d = page.getByRole('dialog');
    await d.getByLabel('Nome do setor').fill('Outro setor');
    await d.getByLabel('Sigla').fill('log');
    await d.getByLabel('Filial').fill('Matriz');
    await d.getByRole('button', { name: 'Salvar' }).click();
    await expect(d.getByRole('alert')).toBeVisible();
    await d.getByRole('button', { name: 'Cancelar' }).click();
  });

  let provisoria = '';
  await test.step('cria usuário: a senha provisória vai por e-mail simulado', async () => {
    await page.getByRole('link', { name: 'Usuários' }).click();
    await page.getByRole('button', { name: 'Novo', exact: true }).click();
    const d = page.getByRole('dialog');
    await d.getByLabel('Nome completo').fill('Lia Logística');
    await d.getByLabel('E-mail').fill('lia@hdti.test');
    await d.getByLabel('Matrícula').fill('2001');
    await d.getByLabel('Telefone (opcional)').fill('11988887777');
    await d.getByLabel(/^Perfil/).selectOption({ label: 'Usuário' });
    await d.getByLabel(/^Setor/).selectOption({ label: 'Logística (Matriz)' });
    await d.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Registro salvo')).toBeVisible();
    provisoria = ultimoEmail('lia@hdti.test')!.texto.match(/provisória: (\S+)/)![1];
    expect(provisoria.length).toBeGreaterThanOrEqual(8);
  });

  await test.step('primeiro acesso exige troca de senha antes de qualquer tela', async () => {
    await entrar(page, 'lia@hdti.test', provisoria).catch(() => undefined);
    await expect(page.getByRole('heading', { name: 'Troque sua senha para continuar' })).toBeVisible();
    await page.getByLabel('Senha atual').fill(provisoria);
    await page.getByLabel(/^Nova senha/).fill('abc');
    await page.getByLabel('Confirmar nova senha').fill('abc');
    await page.getByRole('button', { name: 'Trocar senha' }).click();
    await expect(page.getByRole('alert').or(page.getByText(/ao menos 8|senha deve/i)).first()).toBeVisible();
    await page.getByLabel(/^Nova senha/).fill('Nova@12345');
    await page.getByLabel('Confirmar nova senha').fill('Nova@12345');
    await page.getByRole('button', { name: 'Trocar senha' }).click();
    await expect(page.getByRole('navigation', { name: 'Menu principal' })).toBeVisible();
    await sair(page);
  });

  await test.step('recuperação de senha pelo link enviado por e-mail (uso único)', async () => {
    await page.getByRole('link', { name: 'Esqueci minha senha' }).click();
    await page.getByLabel('E-mail cadastrado').fill('lia@hdti.test');
    await page.getByRole('button', { name: 'Enviar instruções' }).click();
    await expect(page.getByText(/enviaremos as instruções/)).toBeVisible();
    const link = ultimoEmail('lia@hdti.test')!.texto.match(/(http\S+\/recuperar\/\S+)/)![1];
    await page.goto(link.replace(/^http:\/\/localhost:\d+/, ''));
    await page.getByLabel(/^Nova senha/).fill('Outra@123456');
    await page.getByLabel('Confirmar nova senha').fill('Outra@123456');
    await page.getByRole('button', { name: 'Salvar nova senha' }).click();
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
    await page.goto(link.replace(/^http:\/\/localhost:\d+/, ''));
    await page.getByLabel(/^Nova senha/).fill('Terceira@1234');
    await page.getByLabel('Confirmar nova senha').fill('Terceira@1234');
    await page.getByRole('button', { name: 'Salvar nova senha' }).click();
    await expect(page.getByRole('alert')).toBeVisible(); // o link já foi usado
    await entrar(page, 'lia@hdti.test', 'Outra@123456');
    await sair(page);
  });

  await test.step('inventário: cadastra ativo; usuário inativado não entra mais', async () => {
    await entrar(page, USUARIOS.adm);
    await page.getByRole('link', { name: 'Inventário' }).click();
    await page.getByRole('button', { name: 'Novo', exact: true }).click();
    const d = page.getByRole('dialog');
    await d.getByLabel('Nº de patrimônio').fill('PAT-0900');
    await d.getByLabel('Nº de série').fill('SN-900');
    await d.getByLabel('Tipo', { exact: true }).fill('Coletor');
    await d.getByLabel(/^Setor/).selectOption({ label: 'Logística (Matriz)' });
    await d.getByLabel('Data de aquisição').fill('2026-01-10');
    await d.getByLabel('Fim da garantia').fill('2027-01-10');
    await d.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Registro salvo')).toBeVisible();
    await expect(page.getByRole('cell', { name: 'PAT-0900' })).toBeVisible();

    await page.getByRole('link', { name: 'Usuários' }).click();
    await page.getByLabel('Buscar').fill('Lia');
    await page.getByRole('row', { name: /Lia Logística/ }).getByRole('button', { name: 'Inativar' }).click();
    await expect(page.getByRole('row', { name: /Lia Logística/ })).toContainText('Inativo');
    await page.context().clearCookies();
    await page.goto('/');
    await page.getByLabel('E-mail').fill('lia@hdti.test');
    await page.getByLabel('Senha').fill('Outra@123456');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Menu principal' })).toHaveCount(0);
  });
});
