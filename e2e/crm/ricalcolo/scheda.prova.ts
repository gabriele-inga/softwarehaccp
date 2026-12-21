/** La scheda quando arrivano operazioni dopo l'ultimo calcolo (piano delle prove, S12). */
import { entra } from '../aiuti.js';
import { aspettaIlCalcolo, cercaAziende } from '../elenco.js';
import { expect, test } from '../fixture.js';
import { PaginaScheda } from '../pagina-scheda.js';
import { nuovaOperazione, ricalcola } from './ricalcolo.js';

test('S12: l’attività è di adesso, i numeri del calcolo; dopo il calcolo tornano insieme', async ({
  page,
  operatori,
  operatoreDiProcesso,
}) => {
  await entra(page, operatori, operatoreDiProcesso);
  await aspettaIlCalcolo(page);
  const elenco = () => cercaAziende(page, { cerca: 'osteria tuttobene' });
  const riga = (await elenco()).aziende[0];
  if (!riga) throw new Error('azienda di esempio non trovata');
  const cliente = new PaginaScheda(page);
  const diOggi = async () => {
    await cliente.finestra(cliente.mostraAttivita);
    return (await cliente.giorniMostrati())[0]?.operazioni ?? 0;
  };
  const [prima] = await cliente.apri(riga.id);
  const operazioniPrima = await diOggi();

  await nuovaOperazione(riga.id);
  const [inMezzo] = await cliente.apri(riga.id);
  expect(inMezzo.riepilogo).toEqual(prima.riepilogo);
  expect(inMezzo.calcolatoIl).toBe(prima.calcolatoIl);
  expect(await diOggi()).toBe(operazioniPrima + 1);
  await expect(page.getByText(/^Letta adesso: può contare operazioni fatte dopo/)).toBeVisible();

  const calcolatoIl = await ricalcola();
  const [dopo, utilizzo] = await cliente.apri(riga.id);
  expect(dopo.calcolatoIl).toBe(calcolatoIl.toISOString());
  expect(dopo.riepilogo?.operazioni7).toBe((prima.riepilogo?.operazioni7 ?? 0) + 1);
  expect(dopo.riepilogo?.operazioni30).toBe((prima.riepilogo?.operazioni30 ?? 0) + 1);
  expect(utilizzo.totale).toBe(dopo.riepilogo?.operazioni30);
  await expect(cliente.moduli).toContainText(`${String(utilizzo.totale)} operazioni in tutto`);
  expect((await elenco()).aziende[0]?.operazioni7).toBe(dopo.riepilogo?.operazioni7);
});

test('«Ricalcola i numeri» parte una volta sola ogni 5 minuti, e lo spiega', async ({
  page,
  operatori,
  operatoreDiProcesso,
}, info) => {
  test.skip(!info.project.name.endsWith('desktop'), 'Il limite vale per tutto il servizio');
  await entra(page, operatori, operatoreDiProcesso);
  const prima = await aspettaIlCalcolo(page);
  const riga = (await cercaAziende(page, { cerca: 'osteria tuttobene' })).aziende[0];
  const cliente = new PaginaScheda(page);
  const pulsante = page.getByRole('button', { name: 'Ricalcola i numeri' });
  await cliente.apri(riga?.id ?? '');
  await pulsante.click();
  await expect(page.getByText(/^Calcolo avviato per tutte le aziende\./)).toBeVisible();
  await expect
    .poll(async () => Date.parse((await cercaAziende(page)).calcolatoIl ?? ''))
    .toBeGreaterThan(prima.getTime());
  await cliente.apri(riga?.id ?? '');
  await pulsante.click();
  await expect(page.getByText(/^Un calcolo è già stato chiesto da poco\./)).toBeVisible();
});
