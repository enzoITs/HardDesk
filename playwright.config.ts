import { defineConfig, devices } from '@playwright/test';
import { ARQ_EMAILS, ARQ_RELOGIO, DB_URL, DIR_UPLOADS, PORTA, URL_BASE } from './tests/e2e/ambiente';

// Um único servidor e um único banco (hdti_test), com relógio controlado pelos testes: nada de paralelismo.
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 8_000 },
  reporter: [['list']],
  use: { baseURL: URL_BASE, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', trace: 'retain-on-failure' },
  // PLAYWRIGHT_CHROMIUM_PATH: usa um Chromium já instalado (útil sem acesso à internet para `npx playwright install`)
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined } } }],
  webServer: {
    command: 'npm run build:web && npx tsx scripts/e2e-preparar.ts && npx tsx src/server/index.ts',
    url: `${URL_BASE}/api/csrf`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: DB_URL, PORT: String(PORTA), APP_BASE_URL: URL_BASE, RELOGIO_ARQUIVO: ARQ_RELOGIO, MAIL_ARQUIVO: ARQ_EMAILS,
      UPLOAD_DIR: DIR_UPLOADS, JOBS_INTERVALO_MS: '1000', RATE_LIMIT_MAX: '10000', NODE_ENV: 'test',
    },
  },
});
