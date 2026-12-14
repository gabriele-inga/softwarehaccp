/** F-232: configurazione della qualifica fornitori nel formato dell'api (spenta se assente). */
import type { RigaConfigQualifica } from '@haccp/db';
import {
  CONFIGURAZIONE_QUALIFICA_VUOTA,
  schemaFrequenzaManutenzione,
  type ConfigurazioneQualifica,
} from '@haccp/shared';

export function configurazioneQualifica(r: RigaConfigQualifica | null): ConfigurazioneQualifica {
  if (!r) return CONFIGURAZIONE_QUALIFICA_VUOTA;
  const intervallo = schemaFrequenzaManutenzione.safeParse(r.rivalutazioneIntervallo);
  return {
    attiva: r.attiva,
    tipiFornitore: r.tipiFornitore,
    conRiserva: r.conRiserva,
    azioneRicevimento: r.azioneRicevimento === 'blocco' ? 'blocco' : 'avviso',
    sogliaNcRiesame: r.sogliaNcRiesame,
    rivalutazioneIntervallo: intervallo.success ? intervallo.data : null,
    preavvisoRivalutazioneGiorni: r.preavvisoRivalutazioneGiorni,
  };
}
