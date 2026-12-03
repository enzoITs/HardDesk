import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    fileParallelism: false, // um único banco de teste compartilhado
    testTimeout: 20000,
    hookTimeout: 30000,
    env: {
      DATABASE_URL_TEST: process.env.DATABASE_URL_TEST ?? 'postgres://hdti@127.0.0.1:54329/hdti_test',
      TZ_NEGOCIO: 'America/Sao_Paulo',
      MAIL_MODE: 'console',
      UPLOAD_DIR: '.pg/test-uploads',
    },
  },
});
