/** L'elenco quando i numeri cambiano o sono vecchi (piano delle prove, E11 ed E12). */
import type { Page } from '@playwright/test';
import { entra } from '../aiuti.js';
import {
  aspettaIlCalcolo,
  misureIndipendenti,
  rigaAttesa,
  rigaMostrata,
  tutteLeAziende,
  type RispostaElenco,
} from '../elenco.js';
import { expect, test } from '../fixture.js';
import { motivo, PaginaElenco, piano } from '../pagina-elenco.js';
import { fermaIlCalcoloDa, nuovaOperazione, ricalcola } from './ricalcolo.js';

const TUTTOBENE = 'Osteria Tuttobene (esempio) S.r.l.';
const VECCHIO = /^I numeri sono fermi da più di due ore/;

function trova(r: RispostaElenco) {
  const a = r.aziende.find((x) => x.ragioneSociale === TUTTOBENE);
  if (!a) throw new Error(`${TUTTOBENE}: non è nell'elenco`);
  return a;
}

const roma = (opzioni: Intl.DateTimeFormatOptions, il: string | null): string =>
  new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', ...opzioni }).format(
    new Date(il ?? ''),
  );

/** La pagina dichiara l'ora di quel calcolo, e il giorno se non è di oggi. */
async function dichiara(page: Page, r: RispostaElenco): Promise<void> {
  const riga = page.getByText(/^Numeri calcolati/);
  await expect(riga).toContainText(roma({ hour: '2-digit', minute: '2-digit' }, r.calcolatoIl));
  const giorno = roma({ day: '2-digit', month: '2-digit', year: 'numeric' }, r.calcolatoIl);
  const diOggi = giorno === r.oggi.split('-').reverse().join('/');
  await expect(riga).toContainText(diOggi ? 'oggi' : giorno);
}

test('E11: un’operazione nuova entra nei numeri solo con il calcolo dopo', async ({
  page,
  operatori,
  operatoreDiProcesso,
}, info) => {
  await entra(page, operatori, operatoreDiProcesso);
  await aspettaIlCalcolo(page);
  const clienti = new PaginaElenco(page, info.project.name.endsWith('mobile'));
  const prima = await tutteLeAziende(page);
  const tuttobene = trova(prima);

  await nuovaOperazione(tuttobene.id);
  // Finché non si ricalcola, numeri e ora restano quelli di prima.
  const inMezzo = await clienti.dopo(() => page.reload());
  expect(trova(inMezzo)).toEqual(tuttobene);
  expect(inMezzo.calcolatoIl).toBe(prima.calcolatoIl);
  expect(piano(await clienti.riga(TUTTOBENE).innerText())).toContain(motivo(tuttobene));

  const calcolatoIl = await ricalcola();
  const dopo = await clienti.dopo(() => page.reload());
  expect(dopo.calcolatoIl).toBe(calcolatoIl.toISOString());
  const cresciuta = {
    ...tuttobene,
    operazioni7: tuttobene.operazioni7 + 1,
    indicatoreNumeri: { ...tuttobene.indicatoreNumeri, operazioni7: tuttobene.operazioni7 + 1 },
  };
  expect(trova(dopo)).toEqual(cresciuta);
  expect(piano(await clienti.riga(TUTTOBENE).innerText())).toContain(motivo(cresciuta));
  await dichiara(page, dopo);

  // Le altre aziende non cambiano, e tutte tornano con il calcolo indipendente di adesso.
  const tutte = await tutteLeAziende(page);
  const altre = (r: RispostaElenco) => r.aziende.filter((a) => a.id !== tuttobene.id);
  expect(altre(tutte)).toEqual(altre(prima));
  const misure = await misureIndipendenti(calcolatoIl);
  expect(tutte.aziende.map(rigaMostrata)).toEqual(
    tutte.aziende.map((a) => {
      const m = misure.get(a.id);
      return m ? rigaAttesa(m, calcolatoIl) : `${a.ragioneSociale}: manca`;
    }),
  );
});

test('E12: con il calcolo fermo la pagina lo dice, e l’elenco si usa lo stesso', async ({
  page,
  operatori,
  operatoreDiProcesso,
}, info) => {
  await entra(page, operatori, operatoreDiProcesso);
  await aspettaIlCalcolo(page);
  await ricalcola();
  const clienti = new PaginaElenco(page, info.project.name.endsWith('mobile'));
  await clienti.dopo(() => page.reload());
  await expect(page.getByText(VECCHIO)).toHaveCount(0);

  await fermaIlCalcoloDa(3);
  try {
    const vecchio = await clienti.dopo(() => page.reload());
    expect(vecchio.riepilogoVecchio).toBe(true);
    await expect(page.getByText(VECCHIO)).toBeVisible();
    await dichiara(page, vecchio);
    const trovate = await clienti.cerca('osteria tuttobene');
    expect(trovate.aziende.map((a) => a.ragioneSociale)).toEqual([TUTTOBENE]);
  } finally {
    await ricalcola();
  }
  const nuovo = await clienti.dopo(() => page.reload());
  expect(nuovo.riepilogoVecchio).toBe(false);
  await expect(page.getByText(VECCHIO)).toHaveCount(0);
});
