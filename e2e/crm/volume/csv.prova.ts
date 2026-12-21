/**
 * T4 (piano delle prove, §3.2): il CSV di oltre 2.000 aziende arriva intero in meno di 3 secondi,
 * dal clic al file completo, tutte e 5 le volte dopo una di riscaldamento.
 */
import { entra } from '../aiuti.js';
import { aspettaIlCalcolo, tutteLeAziende } from '../elenco.js';
import { COLONNE, FinestraCsv, rigaCsv } from '../esportazione.js';
import { expect, test } from '../fixture.js';

// Esporta il file: il motivo sta in `../esportazione.spec.ts`.
test.use({ trace: 'off' });

const SOGLIA_MS = 3000;
const GIRI = 5;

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
