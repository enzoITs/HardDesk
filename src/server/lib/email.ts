export interface EmailMsg {
  para: string;
  assunto: string;
  texto: string;
}
export interface Mailer {
  enviar(msg: EmailMsg): Promise<void>;
}

const mascarar = (e: string) => e.replace(/^(.).*@(.).*(\..+)$/, '$1***@$2***$3');

/** Desenvolvimento: escreve no log (destinatário mascarado, §7). Nunca envia e-mail real. */
export class MailerConsole implements Mailer {
  async enviar(m: EmailMsg): Promise<void> {
    console.log(`[email simulado] para=${mascarar(m.para)} assunto="${m.assunto}"\n${m.texto}`);
  }
}

/** Teste: guarda as mensagens em memória. */
export class MailerMemoria implements Mailer {
  enviados: EmailMsg[] = [];
  async enviar(m: EmailMsg): Promise<void> {
    this.enviados.push(m);
  }
  ultimo(): EmailMsg | undefined {
    return this.enviados[this.enviados.length - 1];
  }
}

/** Só para testes ponta a ponta (MAIL_MODE=arquivo): uma linha JSON por e-mail, para o teste ler o link de recuperação. */
export class MailerArquivo implements Mailer {
  constructor(private readonly gravar: (linha: string) => void) {}
  async enviar(m: EmailMsg): Promise<void> {
    this.gravar(JSON.stringify(m) + '\n');
  }
}
