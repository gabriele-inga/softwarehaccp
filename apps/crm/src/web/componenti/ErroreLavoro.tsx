import { Avviso } from '@haccp/ui';
import { eErroreApi } from '../api/errori.js';
import { lavoro } from '../i18n/lavoro.js';
import { fraseErrore } from './AvvisoErrore.js';

const t = lavoro.errori;

/** I rifiuti del lavoro commerciale (F-350) con una frase loro. */
const FRASI: Record<string, string> = {
  NON_TUA: t.nonTua,
  PROMEMORIA_CHIUSO: t.promemoriaChiuso,
  PROMEMORIA_NON_CHIUSO: t.promemoriaNonChiuso,
  ETICHETTA_DOPPIA: t.etichettaDoppia,
  CHIAVE_GIA_USATA: t.chiaveGiaUsata,
  ASSEGNATARIO_NON_ATTIVO: t.assegnatarioNonAttivo,
  TROPPE_ETICHETTE: t.troppeEtichette,
  TROPPI_REFERENTI: t.troppiReferenti,
};

export const fraseLavoro = (errore: unknown): string =>
  (eErroreApi(errore) && Object.hasOwn(FRASI, errore.codice) ? FRASI[errore.codice] : undefined) ??
  fraseErrore(errore);

export function ErroreLavoro({ errore }: { errore: unknown }) {
  return (
    <Avviso tono="critico" role="alert">
      <p>{fraseLavoro(errore)}</p>
    </Avviso>
  );
}
