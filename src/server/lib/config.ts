export interface Config {
  databaseUrl: string;
  sessionSecret: string;
  appBaseUrl: string;
  port: number;
  tzNegocio: string;
  uploadDir: string;
  uploadMaxBytes: number;
  mailMode: 'console' | 'smtp';
  loginMaxTentativas: number;
  loginBloqueioMinutos: number;
  recuperacaoValidadeMinutos: number;
  producao: boolean;
  rateLimit: { janelaMs: number; max: number } | null;
  sessaoHoras: number;
  sessaoLongaDias: number;
}

export function lerConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const n = (v: string | undefined, d: number) => (v && !Number.isNaN(Number(v)) ? Number(v) : d);
  return {
    databaseUrl: env.DATABASE_URL ?? 'postgres://hdti@127.0.0.1:54329/hdti',
    sessionSecret: env.SESSION_SECRET ?? 'troque-em-producao',
    appBaseUrl: env.APP_BASE_URL ?? 'http://localhost:3000',
    port: n(env.PORT, 3000),
    tzNegocio: env.TZ_NEGOCIO ?? 'America/Sao_Paulo',
    uploadDir: env.UPLOAD_DIR ?? './storage/uploads',
    uploadMaxBytes: n(env.UPLOAD_MAX_BYTES, 5_242_880),
    mailMode: env.MAIL_MODE === 'smtp' ? 'smtp' : 'console',
    loginMaxTentativas: n(env.LOGIN_MAX_TENTATIVAS, 5),
    loginBloqueioMinutos: n(env.LOGIN_BLOQUEIO_MINUTOS, 15),
    recuperacaoValidadeMinutos: n(env.RECUPERACAO_VALIDADE_MINUTOS, 60),
    producao: env.NODE_ENV === 'production',
    rateLimit: { janelaMs: 60_000, max: n(env.RATE_LIMIT_MAX, 30) },
    sessaoHoras: 8,
    sessaoLongaDias: 30,
  };
}
