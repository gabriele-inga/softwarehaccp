/**
 * T4 (piano delle prove, §3.2): il CSV di oltre 2.000 aziende arriva intero in meno di 3 secondi,
 * dal clic al file completo, tutte e 5 le volte dopo una di riscaldamento. N3: i suoi numeri sono
 * quelli rifatti dalle tabelle grezze. T5: lo stesso con un filtro e una ricerca.
 */
import { entra } from '../aiuti.js';
import {
  aspettaIlCalcolo,
  misureIndipendenti,
  rigaAttesa,
  tutteLeAziende,
  type FiltriElenco,
} from '../elenco.js';
import { COLONNE, FinestraCsv, rigaCsv } from '../esportazione.js';
import { expect, test } from '../fixture.js';
import { PaginaElenco } from '../pagina-elenco.js';

// Esporta il file: il motivo sta in `../esportazione.spec.ts`.
test.use({ trace: 'off' });

const SOGLIA_MS = 3000;
const GIRI = 5;

/** Celle che il calcolo indipendente non rifà: partita IVA e dati scritti da noi. */
const NON_CALCOLATE = ['partita_iva', 'stato_commerciale', 'etichette'];
/** Una riga del file senza quelle celle, con i comuni in un ordine solo. */
const calcolate = (riga: string[]): Record<string, string> =>
  Object.fromEntries(
    COLONNE.flatMap((c, i) => {
      const cella = riga[i] ?? '';
      if (NON_CALCOLATE.includes(c)) return [];
      return [[c, c === 'comuni' ? cella.split(', ').sort().join(', ') : cella]];
    }),
  );

test('T4: esportazione di 2.000 aziende sotto 3 secondi, con tutte le righe', async ({
  page,
  operatori,
  operatoreDiProcesso,
}, info) => {
  await entra(page, operatori, operatoreDiProcesso);
  await aspettaIlCalcolo(page, 150_000);
  const { aziende } = await tutteLeAziende(page);
  expect(aziende.length).toBeGreaterThanOrEqual(2000);
  const attese = [COLONNE, ...aziende.map(rigaCsv)].map((r) => JSON.stringify(r));
  await page.reload();

  const csv = new FinestraCsv(page);
  const tempi: number[] = [];
  for (let giro = 0; giro <= GIRI; giro++) {
    await csv.apri();
    const file = await csv.scarica(await operatori.codice(operatoreDiProcesso));
    tempi.push(file.durata);
    const diverse = file.righe.filter((r, i) => JSON.stringify(r) !== attese[i]);
    expect([file.righe.length, diverse.length], 'righe, e righe diverse').toEqual([
      attese.length,
      0,
    ]);
    await csv.chiudi();
  }
  process.stdout.write(
    `    ${info.project.name}, esportazione: ${tempi.join(', ')} ms (il primo è di riscaldamento)\n`,
  );
  expect(tempi.slice(1).filter((ms) => ms >= SOGLIA_MS)).toEqual([]);
});

test('N3: il file di 2.000 aziende ha i numeri rifatti dalle tabelle grezze', async ({
  page,
  operatori,
  operatoreDiProcesso,
}, info) => {
  test.skip(!info.project.name.endsWith('desktop'), 'I numeri non dipendono dalla larghezza');
  await entra(page, operatori, operatoreDiProcesso);
  const adesso = await aspettaIlCalcolo(page, 150_000);
  await page.reload();
  const csv = new FinestraCsv(page);
  await csv.apri();
  const { righe } = await csv.scarica(await operatori.codice(operatoreDiProcesso));
  const misure = [...(await misureIndipendenti(adesso)).values()];
  expect(misure.length).toBeGreaterThanOrEqual(2000);

  // Il file non ha identificativi: si confrontano le righe intere, in un ordine solo.
  const inFila = (r: Record<string, string>[]) => r.map((x) => JSON.stringify(x)).sort();
  const nelFile = inFila(righe.slice(1).map(calcolate));
  const attese = inFila(
    misure.map((m) =>
      calcolate(
        rigaCsv({
          ...rigaAttesa(m, adesso),
          piva: null,
          statoCommerciale: '',
          etichette: [],
          prossimoPromemoria: null,
        }),
      ),
    ),
  );
  expect(nelFile.length).toBe(attese.length);
  const diverse = nelFile.flatMap((r, i) => (r === attese[i] ? [] : [[r, attese[i]]]));
  expect(diverse.slice(0, 5), `${String(diverse.length)} righe diverse`).toEqual([]);
});

test('T5: con un filtro e una ricerca escono tutte e sole quelle aziende, sotto 3 secondi', async ({
  page,
  operatori,
  operatoreDiProcesso,
}, info) => {
  await entra(page, operatori, operatoreDiProcesso);
  await aspettaIlCalcolo(page, 150_000);
  const clienti = new PaginaElenco(page, info.project.name.endsWith('mobile'));
  await clienti.dopo(() => page.reload());
  const csv = new FinestraCsv(page);
  const scarica = async (filtri: FiltriElenco): Promise<number> => {
    await csv.apri();
    const file = await csv.scarica(await operatori.codice(operatoreDiProcesso));
    await csv.chiudi();
    const { aziende } = await tutteLeAziende(page, filtri);
    expect(file.righe.slice(1)).toEqual(aziende.map(rigaCsv));
    process.stdout.write(
      `    ${info.project.name}, esportazione di ${String(aziende.length)}: ` +
        `${String(file.durata)} ms\n`,
    );
    expect(file.durata).toBeLessThan(SOGLIA_MS);
    return aziende.length;
  };

  const { totale, conteggi } = await clienti.filtra('stato', 'Attivo');
  // Più di una pagina: nel file ci sono anche le aziende che a schermo non si vedono.
  expect(totale).toBeGreaterThan(50);
  expect(totale).toBeLessThan(conteggi.tutte);
  expect(await scarica({ stato: 'attivo' })).toBe(totale);

  const cercate = await clienti.cerca('borgo');
  expect(cercate.totale).toBeGreaterThan(0);
  expect(cercate.totale).toBeLessThan(totale);
  expect(await scarica({ stato: 'attivo', cerca: 'borgo' })).toBe(cercate.totale);
});
