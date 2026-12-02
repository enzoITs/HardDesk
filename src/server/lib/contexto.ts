import type { Knex } from 'knex';
import type { Config } from './config';
import type { Mailer } from './email';
import type { Relogio } from './relogio';

/** Dependências injetadas em serviços: banco, relógio, e-mail e configuração. */
export interface Contexto {
  db: Knex;
  relogio: Relogio;
  mailer: Mailer;
  config: Config;
}

export type Perfil = 'ADM' | 'USU' | 'N1' | 'N2' | 'COO' | 'GES';

export interface Ator {
  id: number;
  nome: string;
  perfil: Perfil;
  setorId: number;
  filial: string;
}
