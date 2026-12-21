/** Nomi con formule, HTML, 200 caratteri e senza partita IVA (piano delle prove, E10). */
import { entra, senzaScorrimentoOrizzontale } from './aiuti.js';
import { AZIENDE_TESTI_DIFFICILI } from './attesi.js';
import { aspettaIlCalcolo } from './elenco.js';
import { expect, test } from './fixture.js';
import { PaginaElenco } from './pagina-elenco.js';

test('E10: i nomi difficili sono testo, interi, e non rompono la pagina', async ({
  page,
  operatori,
  operatoreDiProcesso,
}, info) => {
  await entra(page, operatori, operatoreDiProcesso);
  await aspettaIlCalcolo(page);
  const clienti = new PaginaElenco(page, info.project.name.endsWith('mobile'));
  await clienti.dopo(() => page.reload());

  for (const nome of AZIENDE_TESTI_DIFFICILI) {
    const collegamento = clienti.riga(nome).getByRole('link');
    await expect(collegamento).toHaveText(nome);
    // Il nome resta dentro la sua casella: anche quello di 200 caratteri non copre il resto.
    const esce = await collegamento.evaluate((a) => {
      const casella = a.closest('th, td, li')?.getBoundingClientRect();
      const testo = a.getBoundingClientRect();
      return !casella || testo.left < casella.left - 1 || testo.right > casella.right + 1;
    });
    expect(esce, nome.slice(0, 40)).toBe(false);
  }
  await expect(clienti.elenco.locator('b'), 'nessun nome diventa HTML').toHaveCount(0);
  await senzaScorrimentoOrizzontale(page);

  // Si trovano anche cercando i caratteri difficili, che per la ricerca sono testo come gli altri.
  for (const [cercato, nome] of [
    ['=SOMMA(1;2)', AZIENDE_TESTI_DIFFICILI[0]],
    ['<b>Bar</b>', AZIENDE_TESTI_DIFFICILI[1]],
    ['; "Virgolette"', AZIENDE_TESTI_DIFFICILI[1]],
  ] as const) {
    const r = await clienti.cerca(cercato);
    expect(r.aziende.map((a) => a.ragioneSociale)).toEqual([nome]);
  }
});
