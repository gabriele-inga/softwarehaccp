/**
 * Codici GS1 delle etichette (F-306, corsia B): cifra di controllo del GTIN (GS1 General
 * Specifications 7.2.7, modulo 10 con pesi 3 e 1 da destra), GTIN-14, stringa GS1-128 con gli
 * Application Identifier 01, 17/15, 3103, 10 e URI canonico del GS1 Digital Link (URI Syntax
 * 1.7.0). Il GTIN lo assegna l'operatore: qui solo validazione e composizione.
 * Fonte: docs/ricerche/F-306-codici-gs1.md
 */
import { z } from 'zod';

/** Formati del GTIN (AI 01): GTIN-8, -12, -13, -14. */
const GTIN = /^(\d{8}|\d{12,14})$/;
/**
 * Caratteri ammessi nel lotto (AI 10, espressione regolare di ref.gs1.org), fino a 20, senza le
 * parentesi: nella scrittura leggibile «(AI)valore» delimitano gli AI e il generatore del
 * codice le rifiuta.
 */
export const LOTTO_GS1 = /^[!"%&'*-?A-Z_a-z]{1,20}$/;
/** Dominio dell'URI canonico del GS1 Digital Link. */
export const DOMINIO_DIGITAL_LINK = 'https://id.gs1.org';

/** Cifra di controllo GS1 delle cifre date (senza la cifra di controllo). */
export function cifraControllo(cifre: string): number {
  let somma = 0;
  for (let i = 0; i < cifre.length; i++) {
    const c = Number(cifre.charAt(cifre.length - 1 - i));
    somma += c * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (somma % 10)) % 10;
}

export function gtinValido(gtin: string): boolean {
  if (!GTIN.test(gtin)) return false;
  return cifraControllo(gtin.slice(0, -1)) === Number(gtin.slice(-1));
}

/** GTIN su 14 cifre con zeri a sinistra (AI 01, Digital Link). */
export const gtin14 = (gtin: string) => gtin.padStart(14, '0');

/** GTIN stampabile come EAN-13 (GTIN-13, o GTIN-14 che inizia con 0), altrimenti `null`. */
export function gtinEan13(gtin: string): string | null {
  const g = gtin14(gtin);
  return gtin.length >= 13 && g.startsWith('0') ? g.slice(1) : null;
}

export const schemaGtin = z
  .string()
  .trim()
  .refine(gtinValido, { message: 'GTIN non valido (cifre o cifra di controllo)' });

export const TIPI_CODICE_ETICHETTA = ['nessuno', 'ean13', 'gs1_128', 'digital_link'] as const;
export type TipoCodiceEtichetta = (typeof TIPI_CODICE_ETICHETTA)[number];

export interface DatiCodiceGs1 {
  gtin: string;
  /** AAAA-MM-GG; `scadenza` → AI 17, altrimenti AI 15. */
  data: { tipo: 'scadenza' | 'tmc'; giorno: string } | null;
  pesoNettoG: number | null;
  lotto: string | null;
}

const aammgg = (iso: string) => iso.slice(2, 4) + iso.slice(5, 7) + iso.slice(8, 10);
/** AI 3103: kg con tre decimali = grammi interi su sei cifre (massimo 999,999 kg). */
const peso3103 = (g: number) => {
  const n = Math.round(g);
  return n > 0 && n <= 999_999 ? String(n).padStart(6, '0') : null;
};

/** Coppie AI–valore in ordine: lunghezza fissa prima, il lotto (variabile) per ultimo. */
export function elementiGs1(d: DatiCodiceGs1): [string, string][] {
  const e: [string, string][] = [['01', gtin14(d.gtin)]];
  if (d.data) e.push([d.data.tipo === 'scadenza' ? '17' : '15', aammgg(d.data.giorno)]);
  const p = d.pesoNettoG === null ? null : peso3103(d.pesoNettoG);
  if (p) e.push(['3103', p]);
  if (d.lotto && LOTTO_GS1.test(d.lotto)) e.push(['10', d.lotto]);
  return e;
}

/** Stringa leggibile del GS1-128, es. «(01)09520123456788(17)261215(10)AB1». */
export const stringaGs1128 = (d: DatiCodiceGs1) =>
  elementiGs1(d)
    .map(([ai, v]) => `(${ai})${v}`)
    .join('');

/** URI canonico del GS1 Digital Link (lotto nel percorso, date e peso nella query). */
export function uriDigitalLink(d: DatiCodiceGs1): string {
  const el = elementiGs1(d);
  const lotto = el.find(([ai]) => ai === '10');
  const query = el.filter(([ai]) => ai !== '01' && ai !== '10');
  return (
    `${DOMINIO_DIGITAL_LINK}/01/${gtin14(d.gtin)}` +
    (lotto ? `/10/${encodeURIComponent(lotto[1])}` : '') +
    (query.length > 0 ? `?${query.map(([ai, v]) => `${ai}=${v}`).join('&')}` : '')
  );
}
