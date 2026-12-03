import { appendFileSync, readFileSync } from 'node:fs';
import { criarApp } from './app';
import { lerConfig } from './lib/config';
import { criarDb } from './lib/db';
import { MailerArquivo, MailerConsole } from './lib/email';
import { RelogioArquivo, RelogioSistema } from './lib/relogio';
import { executarJobAlertas } from './services/job-alertas';
import { executarJobFechamento } from './services/job-fechamento';

const config = lerConfig();
// RELOGIO_ARQUIVO e MAIL_ARQUIVO existem só para os testes ponta a ponta; em uso normal ficam vazios.
const relogio = process.env.RELOGIO_ARQUIVO ? new RelogioArquivo(process.env.RELOGIO_ARQUIVO, (p) => readFileSync(p, 'utf8')) : new RelogioSistema();
const mailer = process.env.MAIL_ARQUIVO ? new MailerArquivo((l) => appendFileSync(process.env.MAIL_ARQUIVO!, l)) : new MailerConsole();
const ctx = { db: criarDb(config.databaseUrl), relogio, mailer, config };

// RN04 e RN08/RF16: jobs a cada 5 minutos (JOBS_INTERVALO_MS permite encurtar nos testes ponta a ponta)
const intervalo = Number(process.env.JOBS_INTERVALO_MS) || 5 * 60_000;
setInterval(() => executarJobAlertas(ctx).catch((e) => console.error('[job-alertas]', e instanceof Error ? e.message : e)), intervalo).unref();
setInterval(() => executarJobFechamento(ctx).catch((e) => console.error('[job-fechamento]', e instanceof Error ? e.message : e)), intervalo).unref();
criarApp(ctx).listen(config.port, () => console.log(`HDTI em http://localhost:${config.port}`));
