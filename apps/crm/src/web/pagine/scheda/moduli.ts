import { it } from '../../i18n/it.js';

export type Modulo = keyof typeof it.azienda.moduli;

export const MODULI = Object.keys(it.azienda.moduli) as Modulo[];

const haNome = <T extends object>(nomi: T, chiave: string): chiave is Extract<keyof T, string> =>
  Object.hasOwn(nomi, chiave);

/** Il nome di un modulo; uno che la pagina non conosce ancora è «Altro». */
export const nomeModulo = (modulo: string): string =>
  haNome(it.azienda.moduli, modulo) ? it.azienda.moduli[modulo] : it.azienda.moduli.altro;

export const nomeFunzione = (funzione: string): string =>
  haNome(it.azienda.funzioni, funzione) ? it.azienda.funzioni[funzione] : it.azienda.altraFunzione;
