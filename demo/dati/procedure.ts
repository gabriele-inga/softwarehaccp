/**
 * F-231: procedure operative demo. Giulia (responsabile HACCP) adotta dal catalogo il modello di
 * esempio "Gestione dei frigoriferi" per la sede, lo completa (testo dimostrativo, nessun valore
 * normativo: i limiti restano quelli dei punti di controllo della demo), lo collega ai punti di
 * temperatura e lo approva con la firma. La consulente (Anna Rossi) adotta "Gestione degli
 * allergeni" come procedura aziendale e la lascia in bozza, con i segnaposto da completare.
 */
import { PASSWORD_DEMO, type ContestoDemo } from './base.js';

/** Segnaposto dei modelli (`DA_DEFINIRE` di `packages/shared/src/procedure.ts`). */
const DA_DEFINIRE = '[da definire dal consulente HACCP]';

interface Procedura {
  id: string;
  contenuto: {
    sezioni: Record<string, string>;
    sezioniPiano: { chiave: string }[];
    modelliRegistro: { id: string }[];
  };
}

export async function seminaProcedure(ctx: ContestoDemo): Promise<void> {
  const { api, t, cookie, sedeId } = ctx;
  const giulia = cookie.get('giulia@esempio.it') ?? '';
  const rossi = cookie.get('rossi@esempio.it') ?? '';

  const frigo = (
    await api.chiama<Procedura>(
      'POST',
      `${t}/procedure`,
      { modelloCodice: 'gestione-frigoriferi', sedeId },
      giulia,
    )
  ).corpo;
  // Punti di controllo della sede nati dal template delle temperature.
  const modelli = new Set(frigo.contenuto.modelliRegistro.map((m) => m.id));
  const punti = (
    await api.chiama<{ punti: { id: string; modelloId: string }[] }>(
      'GET',
      `${t}/sedi/${sedeId}/punti-controllo`,
      undefined,
      giulia,
    )
  ).corpo.punti.filter((p) => modelli.has(p.modelloId));
  // ESEMPIO – valore dimostrativo: il testo rimanda ai limiti configurati sui punti della demo.
  const sezioni = Object.fromEntries(
    Object.entries(frigo.contenuto.sezioni).map(([k, v]) => [
      k,
      v.replaceAll(DA_DEFINIRE, 'come configurato sui punti di controllo collegati'),
    ]),
  );
  await api.chiama(
    'PUT',
    `${t}/procedure/${frigo.id}`,
    {
      titolo: 'Gestione dei frigoriferi della cucina',
      tipologie: ['ristorante'],
      sezioni: {
        ...sezioni,
        scopo:
          'Tenere sotto controllo la catena del freddo nei frigoriferi della cucina (testo dimostrativo della demo).',
        responsabilita:
          'Il capo cucina rileva le temperature all’apertura; la responsabile HACCP controlla il registro ogni settimana.',
      },
      sezioniPiano: frigo.contenuto.sezioniPiano.map((s) => s.chiave),
      modelliRegistro: [...modelli],
      puntiControllo: punti.map((p) => p.id),
    },
    giulia,
  );
  const firma = await api.chiama<{ id: string }>(
    'POST',
    `${t}/firme`,
    { entitaTipo: 'procedura', entitaId: frigo.id, azione: 'approva', password: PASSWORD_DEMO },
    giulia,
  );
  await api.chiama(
    'POST',
    `${t}/procedure/${frigo.id}/approva`,
    { firmaId: firma.corpo.id },
    giulia,
  );

  // Procedura aziendale in bozza, ancora da completare con il consulente.
  await api.chiama(
    'POST',
    `${t}/procedure`,
    { modelloCodice: 'gestione-allergeni', sedeId: null },
    rossi,
  );
}
