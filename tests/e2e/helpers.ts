import { readFileSync, writeFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import pg from 'pg';
import { ARQ_EMAILS, ARQ_RELOGIO, DB_URL, SENHA } from './ambiente';

/** Instante do relógio simulado do servidor. `hora` em Brasília (UTC-3, sem horário de verão desde 2019). */
export function relogio(dataBr: string, hora = '07:00') {
  const [h, m] = hora.split(':').map(Number);
  const utc = new Date(`${dataBr}T00:00:00Z`);
  utc.setUTCHours(h + 3, m);
  writeFileSync(ARQ_RELOGIO, utc.toISOString());
}
export const relogioAtual = () => new Date(readFileSync(ARQ_RELOGIO, 'utf8').trim());

/** Cada teste usa uma semana própria (segunda 2026-03-02 + 7 dias x n): o relógio só anda para frente entre os testes. */
export function segunda(n: number) {
  const d = new Date('2026-03-02T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + 7 * n);
  return d.toISOString().slice(0, 10);
}
export function maisDias(dataBr: string, dias: number) {
  const d = new Date(`${dataBr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export async function bd<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: DB_URL });
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
}

export async function entrar(page: Page, email: string, senha = SENHA) {
  await page.context().clearCookies();
  await page.goto('/');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(senha);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('navigation', { name: 'Menu principal' })).toBeVisible();
}
export async function sair(page: Page) {
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
}

export interface NovoChamado { servico: string; titulo: string; descricao?: string; impacto: string; urgencia: string }
/** Abre um chamado pela tela e devolve o número CH-AAAA-NNNNNN. */
export async function abrirChamadoUI(page: Page, c: NovoChamado): Promise<string> {
  await page.getByRole('link', { name: 'Abrir chamado' }).first().click();
  await page.getByLabel('Serviço').selectOption({ label: c.servico });
  await page.getByLabel('Título').fill(c.titulo);
  await page.getByLabel('Descrição').fill(c.descricao ?? 'Descrição detalhada do problema para o teste automatizado.');
  await page.getByLabel('Impacto').selectOption({ label: c.impacto });
  await page.getByLabel('Urgência').selectOption({ label: c.urgencia });
  await page.getByRole('button', { name: 'Abrir chamado' }).click();
  const titulo = page.getByRole('heading', { level: 1 });
  await expect(titulo).toContainText(/CH-\d{4}-\d{6}/);
  return (await titulo.textContent())!.match(/CH-\d{4}-\d{6}/)![0];
}
export async function abrirPorNumero(page: Page, numero: string) {
  await page.getByRole('link', { name: 'Meus chamados' }).click();
  await page.getByLabel('Buscar por número ou título').fill(numero);
  await page.getByRole('link', { name: numero }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(numero);
}
export async function executar(page: Page, botao: string, preencher?: Record<string, string>, confirmar = 'Confirmar') {
  await page.getByRole('button', { name: botao, exact: true }).click();
  const dialogo = page.getByRole('dialog');
  for (const [rotulo, valor] of Object.entries(preencher ?? {})) {
    const campo = dialogo.getByLabel(rotulo);
    if ((await campo.evaluate((el) => el.tagName)) === 'SELECT') await campo.selectOption({ label: valor }); else await campo.fill(valor);
  }
  await dialogo.getByRole('button', { name: confirmar }).click();
  await expect(dialogo).toBeHidden();
}
export const emails = () => readFileSync(ARQ_EMAILS, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { para: string; assunto: string; texto: string });

/** Último e-mail enviado para `para` (caixa simulada em arquivo). */
export const ultimoEmail = (para: string) => emails().filter((e) => e.para === para).at(-1);

/** Atendimento rápido pela tela: o técnico assume na fila e resolve (usado para preparar o cenário dos roteiros). */
export async function assumirEResolver(page: Page, tecnico: string, numero: string, nivel: 'Fila N1' | 'Fila N2' = 'Fila N1') {
  await entrar(page, tecnico);
  await page.getByRole('link', { name: nivel }).click();
  await page.getByRole('link', { name: numero }).click();
  await executar(page, 'Assumir');
  await executar(page, 'Resolver', { 'Solução aplicada': 'Problema corrigido', Causa: 'Configuração incorreta', 'Tempo gasto (minutos)': '20' });
  await expect(page.locator('.badge.st-RESOLVIDO')).toBeVisible();
}
