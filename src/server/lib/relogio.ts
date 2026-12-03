// Relógio injetável (§11.4). Regras de negócio nunca chamam new Date() sem argumento: recebem um Relogio.
export interface Relogio {
  agora(): Date;
}

export class RelogioSistema implements Relogio {
  agora(): Date {
    return new Date();
  }
}

/** Relógio de teste: fixo, avançável e redefinível. */
export class RelogioFixo implements Relogio {
  private t: number;
  constructor(inicio: Date | string) {
    this.t = new Date(inicio).getTime();
  }
  agora(): Date {
    return new Date(this.t);
  }
  definir(quando: Date | string): void {
    this.t = new Date(quando).getTime();
  }
  avancarMs(ms: number): void {
    this.t += ms;
  }
  avancarSegundos(s: number): void {
    this.avancarMs(s * 1000);
  }
  avancarMinutos(m: number): void {
    this.avancarMs(m * 60_000);
  }
  avancarHoras(h: number): void {
    this.avancarMs(h * 3_600_000);
  }
}

/**
 * Só para testes ponta a ponta (variável RELOGIO_ARQUIVO): o instante vem de um arquivo de texto com uma data ISO,
 * que o teste reescreve para "viajar no tempo". Sem o arquivo (ou com conteúdo inválido), usa o relógio do sistema.
 */
export class RelogioArquivo implements Relogio {
  constructor(private readonly caminho: string, private readonly leitor: (p: string) => string) {}
  agora(): Date {
    try {
      const t = new Date(this.leitor(this.caminho).trim());
      if (!Number.isNaN(t.getTime())) return t;
    } catch {
      /* arquivo ausente: cai no relógio do sistema */
    }
    return new Date();
  }
}
