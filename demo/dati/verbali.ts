/**
 * F-436: verbale della visita della consulente (Anna Rossi) di dieci giorni fa, chiuso: un
 * rilievo apre una NC, due azioni concordate (una già fatta, una scaduta che compare nello
 * scadenziario) e una bozza della visita di oggi. Contenuti dimostrativi.
 */
import { giornoDemo, type ContestoDemo } from './base.js';

interface Verbale {
  id: string;
  rilievi: { id: string }[];
  azioni: { id: string }[];
}

export async function seminaVerbali(ctx: ContestoDemo): Promise<void> {
  const { api, t, cookie, sedeId } = ctx;
  const rossi = cookie.get('rossi@esempio.it') ?? '';
  const base = `${t}/sedi/${sedeId}/verbali`;
  const dati = {
    dataVisita: giornoDemo(-10),
    presenti: 'Giulia Verdi (responsabile HACCP), Marco Bianchi (titolare)',
    puntiVerificati:
      'Celle frigorifere e registri delle temperature, magazzino, etichette delle preparazioni.',
    rilievi: [
      { testo: 'Guarnizione della porta della cella 2 rovinata.', apriNc: true },
      { testo: 'Due preparazioni in cella senza etichetta con la data.' },
    ],
    azioni: [],
    note: 'Visita dimostrativa.',
  };
  const bozza = (await api.chiama<Verbale>('POST', base, dati, rossi)).corpo;
  const [guarnizione, etichette] = bozza.rilievi;
  const completo = (
    await api.chiama<Verbale>(
      'PUT',
      `${base}/${bozza.id}`,
      {
        ...dati,
        rilievi: dati.rilievi.map((r, i) => ({ ...r, id: bozza.rilievi[i]?.id })),
        azioni: [
          {
            descrizione: 'Far sostituire la guarnizione della cella 2.',
            responsabile: 'Marco Bianchi',
            scadenza: giornoDemo(-2),
            rilievoId: guarnizione?.id ?? null,
          },
          {
            descrizione: 'Ricordare al personale l’etichetta con la data su ogni preparazione.',
            responsabile: 'Giulia Verdi',
            scadenza: giornoDemo(-5),
            rilievoId: etichette?.id ?? null,
          },
        ],
      },
      rossi,
    )
  ).corpo;
  await api.chiama('POST', `${base}/${bozza.id}/chiudi`, {}, rossi);
  const fatta = completo.azioni[1];
  if (fatta)
    await api.chiama('POST', `${base}/${bozza.id}/azioni/${fatta.id}`, { fatta: true }, rossi);

  await api.chiama(
    'POST',
    base,
    { dataVisita: giornoDemo(0), presenti: 'Giulia Verdi', rilievi: [], azioni: [] },
    rossi,
  );
}
