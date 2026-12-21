/**
 * Funzione 4, i dati che si vedono anche nell'elenco o che le prove in parallelo si toglierebbero a
 * vicenda: referenti, fine prova, rapporto, etichette (piano delle prove, C1, C2, C3, C7, C10).
 * Qui una prova alla volta: conteggi delle viste ed esportazione non cambiano sotto le altre.
 */
import type { Page } from '@playwright/test';
import { entra } from '../aiuti.js';
import { aspettaIlCalcolo, cercaAziende, type RigaElenco } from '../elenco.js';
import { expect, test as base } from '../fixture.js';
import { data, fineProva, PaginaElenco, piano } from '../pagina-elenco.js';
import {
  azioni,
  aziendaLibera,
  chiama,
  pannello,
  riga,
  salva,
  unico,
  ZAFFERANO,
} from '../pagina-lavoro.js';
import { piuGiorni, scheda } from '../scheda.js';
import { giornoRoma } from '../verifica/calcolo.js';

const ETICHETTE = '/impostazioni?parte=etichette';

const test = base.extend<{ azienda: RigaElenco }>({
  /** Azienda in prova, com'era all'inizio: senza fine prova, rapporto «Nuovo», senza referenti. */
  azienda: async ({ page, operatori, operatore }, use) => {
    await entra(page, operatori, operatore);
    await aspettaIlCalcolo(page);
    const azienda = await aziendaLibera(page, ZAFFERANO);
    expect(azienda.stato).toBe('prova');
    await use(azienda);
    const s = await scheda(page, azienda.id);
    for (const { id, versione } of s.referenti) {
      const tolto = await chiama(page, 'DELETE', `/api/referenti/${id}`, { versione });
      expect(tolto.stato, 'referente tolto').toBe(204);
    }
    const { stato } = await chiama(page, 'PUT', `/api/aziende/${azienda.id}/commerciale`, {
      statoCommerciale: 'nuovo',
      fineProva: null,
      assegnatarioId: null,
    });
    expect(stato, 'dati rimessi a posto').toBe(200);
  },
});

async function rapporto(
  page: Page,
  id: string,
  cambia: (campi: ReturnType<typeof pannello>) => Promise<unknown>,
): Promise<void> {
  await page.goto(`/aziende/${id}`);
  await page.getByRole('button', { name: 'Modifica il rapporto' }).click();
  const modulo = pannello(page, 'Rapporto con l’azienda');
  await cambia(modulo);
  await salva(modulo);
}

test('C1, C10: referente e telefono restano; quelli sbagliati si rifiutano', async ({
  page,
  operatore,
  azienda,
}) => {
  await page.goto(`/aziende/${azienda.id}`);
  const chiamare = page.getByRole('region', { name: 'Chi chiamare' });
  await expect(chiamare).toContainText('Nessun referente inserito.');
  // Da «Chi chiamare» si salta al riquadro dove si modifica.
  await chiamare.getByRole('button', { name: 'Vai a modificare rapporto e referenti' }).click();
  await expect(page.getByRole('region', { name: 'Rapporto con l’azienda' })).toBeFocused();
  await page.getByRole('button', { name: 'Aggiungi un referente' }).click();
  const nuovo = pannello(page, 'Nuovo referente');
  await nuovo.getByLabel('Telefono').fill('chiamare Mario');
  await nuovo.getByLabel('Email').fill('non-una-email');
  await nuovo.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect(nuovo.getByRole('alert')).toHaveText([
    'Questo campo serve.',
    'Scrivi solo il numero: almeno 3 cifre, senza parole.',
    'Scrivi un indirizzo email valido.',
  ]);
  await nuovo.getByLabel('Nome e cognome').fill('Zoë D’Esempio');
  await nuovo.getByLabel('Ruolo').fill('Titolare');
  await nuovo.getByLabel('Telefono').fill('+39 000 0000009');
  await nuovo.getByLabel('Email').fill('zoe@crm.example');
  await salva(nuovo);

  await page.reload();
  await expect(chiamare).toContainText('Zoë D’Esempio');
  await expect(chiamare).toContainText('Titolare');
  await expect(chiamare.getByRole('link', { name: 'Chiama' })).toHaveAttribute(
    'href',
    'tel:+390000000009',
  );
  await expect(chiamare.getByRole('link', { name: 'Scrivi' })).toHaveAttribute(
    'href',
    'mailto:zoe@crm.example',
  );

  await page.getByRole('button', { name: 'Modifica: Zoë D’Esempio' }).click();
  const modifica = pannello(page, 'Modifica il referente');
  await modifica.getByLabel('Telefono').fill('000 0000010');
  await salva(modifica);
  await expect(chiamare).toContainText('000 0000010');
  await page.getByRole('button', { name: 'Elimina: Zoë D’Esempio' }).click();
  await pannello(page, 'Eliminare il referente?')
    .getByRole('button', { name: 'Elimina', exact: true })
    .click();
  await expect(chiamare).toContainText('Nessun referente inserito.');
  await page.reload();
  await expect(chiamare).toContainText('Nessun referente inserito.');
  expect(await azioni(operatore.id)).toMatchObject({
    'referente.creato': 1,
    'referente.modificato': 1,
    'referente.eliminato': 1,
  });
});

test('C2: fine prova tra 7 giorni, tra 8, ieri e tolta', async ({ page, azienda }, info) => {
  const oggi = giornoRoma(new Date());
  for (const [giorni, inVista, frase] of [
    [7, true, `scade tra 7 giorni (${data(piuGiorni(oggi, 7))})`],
    [8, false, `scade tra 8 giorni (${data(piuGiorni(oggi, 8))})`],
    [-1, true, `scaduta da 1 giorno (${data(piuGiorni(oggi, -1))})`],
    [null, false, 'fine prova non impostata'],
  ] as const) {
    await test.step(frase, async () => {
      const giorno = giorni === null ? '' : piuGiorni(oggi, giorni);
      await rapporto(page, azienda.id, (m) => m.getByLabel('Fine della prova').fill(giorno));
      const clienti = new PaginaElenco(page, info.project.name.endsWith('mobile'));
      const tutte = await clienti.dopo(() => page.goto('/'));
      const ora = tutte.aziende.find((a) => a.id === azienda.id);
      if (!ora) throw new Error('azienda sparita dall’elenco');
      expect(fineProva(ora, tutte.oggi)).toBe(frase);
      expect(piano(await clienti.riga(ZAFFERANO).innerText())).toContain(frase);
      const vista = await clienti.scegliVista('in_scadenza');
      expect(vista.aziende.some((a) => a.id === azienda.id)).toBe(inVista);
    });
  }
});

test('C2: la fine prova a 21 giorni si propone, e si salva solo con «Salva»', async ({
  page,
  operatore,
  azienda,
}) => {
  const { azienda: a } = await scheda(page, azienda.id);
  const fine = piuGiorni(a.iscrittaIl, 21);
  await page.goto(`/aziende/${azienda.id}`);
  await page.getByRole('button', { name: 'Modifica il rapporto' }).click();
  const modulo = pannello(page, 'Rapporto con l’azienda');
  const proposte = modulo.getByRole('button', { name: /^Metti / });
  // Iscritta da poco: la data non è passata, quindi una proposta sola.
  await expect(proposte).toHaveText([`Metti ${data(fine)} (21 giorni dall’iscrizione)`]);
  await proposte.click();
  await expect(modulo.getByLabel('Fine della prova')).toHaveValue(fine);
  await expect(modulo.getByLabel('Fine della prova')).toBeFocused();
  await expect(proposte).toHaveCount(0);
  expect((await scheda(page, azienda.id)).commerciale.fineProva, 'non ancora salvata').toBeNull();
  await salva(modulo);
  expect((await scheda(page, azienda.id)).commerciale.fineProva).toBe(fine);
  expect((await azioni(operatore.id))['azienda.commerciale_modificata']).toBe(1);
});

test('C3, C10: rapporto e chi lo segue si cambiano, e l’elenco li trova', async ({
  page,
  operatore,
  azienda,
}) => {
  await rapporto(page, azienda.id, async (m) => {
    await m.getByLabel('Rapporto con noi').selectOption({ label: 'In trattativa' });
    await m.getByLabel('Chi lo segue').selectOption(operatore.id);
  });
  await page.reload();
  const chiamare = page.getByRole('region', { name: 'Chi chiamare' });
  await expect(chiamare).toContainText('In trattativa');
  await expect(chiamare).toContainText(operatore.nome);
  const trovate = async (statoCommerciale: string) =>
    (await cercaAziende(page, { statoCommerciale })).aziende.some((a) => a.id === azienda.id);
  expect([await trovate('in_trattativa'), await trovate('nuovo')]).toEqual([true, false]);
  expect((await azioni(operatore.id))['azienda.commerciale_modificata']).toBe(1);
});

test('C7, C10: etichetta creata, messa, filtrata, tolta; il doppione è rifiutato', async ({
  page,
  operatore,
  azienda,
}, info) => {
  const nome = unico('Fiera');
  await page.goto(ETICHETTE);
  const nuova = async (scritta: string) => {
    await page.getByRole('button', { name: 'Nuova etichetta' }).click();
    const modulo = pannello(page, 'Nuova etichetta');
    await modulo.getByLabel('Nome').fill(scritta);
    await modulo.getByLabel('Colore').selectOption({ label: 'Verde' });
    return modulo;
  };
  await salva(await nuova(nome));
  await expect(riga(page, 'Tutte le etichette', nome)).toContainText('Non usata');
  // Lo stesso nome, anche in maiuscolo.
  const doppia = await nuova(nome.toUpperCase());
  await doppia.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect(doppia).toContainText('Esiste già un’etichetta con questo nome.');

  await page.goto(`/aziende/${azienda.id}`);
  const scegli = async (messa: boolean) => {
    await page.getByRole('button', { name: 'Scegli le etichette' }).click();
    const modulo = pannello(page, 'Scegli le etichette');
    await modulo.getByRole('checkbox', { name: nome }).setChecked(messa);
    await salva(modulo);
  };
  await scegli(true);
  const messe = page.getByRole('list', { name: 'Etichette', exact: true });
  await expect(messe).toContainText(nome);

  const clienti = new PaginaElenco(page, info.project.name.endsWith('mobile'));
  await clienti.dopo(() => page.goto('/'));
  const filtrate = await clienti.filtra('etichetta', nome);
  expect(filtrate.aziende.map((a) => a.id)).toEqual([azienda.id]);

  await page.goto(`/aziende/${azienda.id}`);
  await scegli(false);
  await expect(page.getByText('Nessuna etichetta.')).toBeVisible();
  await page.goto(ETICHETTE);
  await page.getByRole('button', { name: `Elimina: ${nome}` }).click();
  const conferma = pannello(page, `Eliminare «${nome}»?`);
  await expect(conferma).toContainText('Nessuna azienda la usa.');
  await salva(conferma, 'Elimina');
  await expect(riga(page, 'Tutte le etichette', nome)).toHaveCount(0);
  expect(await azioni(operatore.id)).toMatchObject({
    'etichetta.creata': 1,
    'etichetta.eliminata': 1,
  });
});
