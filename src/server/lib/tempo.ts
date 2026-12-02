import { calendarioPadrao, type Calendario } from './datas-uteis';
import type { Contexto } from './contexto';
import { DateTime } from 'luxon';

export const calendarioDe = (ctx: Pick<Contexto, 'config'>): Calendario => calendarioPadrao(ctx.config.tzNegocio);
export const horasParaSegundos = (h: number) => Math.round(h * 3600);

/** Ano civil de `instante` no fuso de negócio (L33). */
export const anoNegocio = (instante: Date, zona: string) => DateTime.fromJSDate(instante, { zone: zona }).year;
