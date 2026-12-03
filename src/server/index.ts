import { criarApp } from './app';
import { lerConfig } from './lib/config';
import { criarDb } from './lib/db';
import { MailerConsole } from './lib/email';
import { RelogioSistema } from './lib/relogio';
import { executarJobAlertas } from './services/job-alertas';
import { executarJobFechamento } from './services/job-fechamento';

const config = lerConfig();
const ctx = { db: criarDb(config.databaseUrl), relogio: new RelogioSistema(), mailer: new MailerConsole(), config };
// RN04: job de alertas a cada 5 minutos
setInterval(() => executarJobAlertas(ctx).catch((e) => console.error('[job-alertas]', e instanceof Error ? e.message : e)), 5 * 60_000).unref();
// RN08/RF16: fechamento e resolução automáticos
setInterval(() => executarJobFechamento(ctx).catch((e) => console.error('[job-fechamento]', e instanceof Error ? e.message : e)), 5 * 60_000).unref();
criarApp(ctx).listen(config.port, () => console.log(`HDTI em http://localhost:${config.port}`));
