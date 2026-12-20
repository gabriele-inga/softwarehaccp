/**
 * F-343: codice a 6 cifre dell'app di autenticazione (RFC 6238) con la libreria `otpauth`
 * (docs/12-crm.md §6.3, S-06…S-08): SHA-1, 6 cifre, 30 secondi, un intervallo di tolleranza.
 * Qui non c'è l'anti-riuso: `verificaCodice` restituisce l'intervallo accettato e chi chiama lo
 * confronta, in modo atomico, con `totp_ultimo_passo` nel database.
 */
import { Secret, TOTP } from 'otpauth';
import QRCode from 'qrcode';

const PERIODO_SECONDI = 30;
const EMITTENTE = 'veloCCP CRM';

function totp(segretoBase32: string, etichetta = ''): TOTP {
  return new TOTP({
    issuer: EMITTENTE,
    label: etichetta,
    algorithm: 'SHA1',
    digits: 6,
    period: PERIODO_SECONDI,
    secret: Secret.fromBase32(segretoBase32),
  });
}

/** Segreto nuovo di 160 bit, in base32 (la chiave che si può copiare a mano). */
export function nuovoSegreto(): string {
  return new Secret({ size: 20 }).base32;
}

export const eCodice = (codice: string): boolean => /^[0-9]{6}$/.test(codice);

/**
 * Intervallo (numero di periodi di 30 secondi dall'epoca) a cui appartiene il codice, se è
 * valido in `adesso` con un intervallo di tolleranza prima e dopo; altrimenti `null`.
 */
export function verificaCodice(segretoBase32: string, codice: string, adesso: Date): number | null {
  if (!eCodice(codice)) return null;
  const scarto = totp(segretoBase32).validate({
    token: codice,
    timestamp: adesso.getTime(),
    window: 1,
  });
  if (scarto === null) return null;
  return Math.floor(adesso.getTime() / 1000 / PERIODO_SECONDI) + scarto;
}

/** Il codice valido in `adesso`: serve solo alle prove e allo script della demo. */
export function codiceIn(segretoBase32: string, adesso: Date): string {
  return totp(segretoBase32).generate({ timestamp: adesso.getTime() });
}

export interface SecondoFattoreNuovo {
  otpauth: string;
  chiave: string;
  /** Matrice del QR, una riga per elemento, senza margine: la pagina la disegna in SVG. */
  matrice: boolean[][];
}

/** Ciò che serve alla pagina per collegare l'app: indirizzo, chiave e matrice del QR. */
export function secondoFattoreNuovo(segretoBase32: string, email: string): SecondoFattoreNuovo {
  const otpauth = totp(segretoBase32, email).toString();
  const qr = QRCode.create(otpauth, { errorCorrectionLevel: 'M' });
  const lato = qr.modules.size;
  const matrice: boolean[][] = [];
  for (let r = 0; r < lato; r++) {
    const riga: boolean[] = [];
    for (let c = 0; c < lato; c++) riga.push(qr.modules.data[r * lato + c] === 1);
    matrice.push(riga);
  }
  return { otpauth, chiave: segretoBase32, matrice };
}
