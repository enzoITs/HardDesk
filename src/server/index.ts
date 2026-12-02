import { criarApp } from './app';
import { lerConfig } from './lib/config';
import { criarDb } from './lib/db';
import { MailerConsole } from './lib/email';
import { RelogioSistema } from './lib/relogio';

const config = lerConfig();
const ctx = { db: criarDb(config.databaseUrl), relogio: new RelogioSistema(), mailer: new MailerConsole(), config };
criarApp(ctx).listen(config.port, () => console.log(`HDTI em http://localhost:${config.port}`));
