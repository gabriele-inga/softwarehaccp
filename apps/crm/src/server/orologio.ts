/** L'ora usata dal servizio per scadenze e blocchi: nelle prove si comanda da fuori. */
export type Orologio = () => Date;

export const orologioDiSistema: Orologio = () => new Date();

export const MINUTO_MS = 60_000;
export const ORA_MS = 60 * MINUTO_MS;

export const piu = (d: Date, ms: number): Date => new Date(d.getTime() + ms);

/** Secondi interi che mancano a `fine`, mai negativi. */
export const secondiA = (fine: Date, adesso: Date): number =>
  Math.max(0, Math.ceil((fine.getTime() - adesso.getTime()) / 1000));
