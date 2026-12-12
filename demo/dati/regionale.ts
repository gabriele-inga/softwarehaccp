/**
 * F-230: profilo regionale della demo. La Regione è scelta per la demo; il requisito è l'esempio
 * della ricerca (stesso testo di `ESEMPI_REGIONALI.toscana` in `packages/shared/src/regioni.ts`),
 * da verificare sull'atto vigente (docs/ricerche/F-230-profilo-regionale.md).
 */
import type { ContestoDemo } from './base.js';

export async function seminaRegionale(ctx: ContestoDemo): Promise<void> {
  const { api, t, cookie } = ctx;
  const rossi = cookie.get('rossi@esempio.it') ?? '';
  // ESEMPIO – valore dimostrativo: Regione scelta per la demo.
  await api.chiama('PUT', `${t}/profilo-regionale`, { regione: 'toscana' }, rossi);
  // ESEMPIO – fonte: docs/ricerche/F-230-profilo-regionale.md (DGR Toscana 540/2024).
  await api.chiama(
    'POST',
    `${t}/adempimenti-regionali`,
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi – livello 2 e responsabili',
      descrizione:
        'Addetti di livello 2 (es. cuochi, pasticceri, baristi): Modulo A più Modulo B di almeno 4 ore. Responsabili del piano di autocontrollo e preposti: corso di almeno 8 ore (Modulo C). Aggiornamento ogni 5 anni, di almeno 3 ore.',
      link: 'https://www301.regione.toscana.it/bancadati/atti/DettaglioAttiG.xml?codprat=2024DG00000000658',
      fonte: 'DGR Toscana n. 540 del 06/05/2024, Allegato A, par. 3.7',
    },
    rossi,
  );
}
