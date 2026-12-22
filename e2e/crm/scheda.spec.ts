/**
 * Funzione 3, la scheda vista dal servizio (piano delle prove, S1–S8, S10). La pagina ha prove sue.
 */
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { entra } from './aiuti.js';
import { ATTESI } from './attesi.js';
import { aspettaIlCalcolo, misureIndipendenti, tutteLeAziende, type RigaElenco } from './elenco.js';
import { expect, test as base } from './fixture.js';
import {
  attivita,
  daVoci,
  giorniAttesi,
  leggi,
  operazioniGrezze,
  perModulo,
  piuGiorni,
  scheda,
  settimaneAttese,
  utilizzo,
  type Attivita,
} from './scheda.js';
import { giorniFa } from './verifica/calcolo.js';

const TUTTOBENE = 'Osteria Tuttobene (esempio) S.r.l.';
const TRE_SEDI = 'Gruppo Tre Sedi (esempio) S.p.A.';
const CHIUSA = 'Tavola Calda Chiusa (esempio)';
const MAI_ENTRATA = 'Locanda Mai Entrata (esempio)';

/** Le aziende di esempio dell'elenco, per nome. */
const test = base.extend<{ esempio: (nome: string) => RigaElenco }>({
  esempio: async ({ page, operatori, operatoreDiProcesso }, use) => {
    await entra(page, operatori, operatoreDiProcesso);
    await aspettaIlCalcolo(page);
    const { aziende } = await tutteLeAziende(page);
    await use((nome) => {
      const a = aziende.find((x) => x.ragioneSociale === nome);
      if (!a) throw new Error(`${nome}: non è nell'elenco`);
      return a;
    });
  },
});

test('S1, S3, S4, S6: ogni azienda di esempio ha i numeri attesi, uguali all’elenco', async ({
  page,
  esempio,
}) => {
  for (const atteso of ATTESI) {
    const riga = esempio(atteso.ragioneSociale);
    const s = await scheda(page, riga.id);
    const oggi = s.oggi;
    const fa = (g: string | null | undefined): number | null => (g ? giorniFa(g, oggi) : null);
    expect
      .soft(
        {
          ragioneSociale: s.azienda.ragioneSociale,
          stato: s.azienda.stato,
          piano: s.azienda.piano,
          iscrittaGiorniFa: fa(s.azienda.iscrittaIl),
          comuni: s.azienda.sedi
            .filter((x) => !x.archiviata)
            .map((x) => x.comune)
            .sort(),
          utentiTotali: s.riepilogo?.utentiTotali,
          ultimoAccessoGiorniFa: fa(s.riepilogo?.ultimoAccesso),
          ultimaOperazioneGiorniFa: fa(s.riepilogo?.ultimaOperazione),
          utentiAttivi7: s.riepilogo?.utentiAttivi7,
          utentiAttivi30: s.riepilogo?.utentiAttivi30,
          operazioni7: s.riepilogo?.operazioni7,
          operazioni30: s.riepilogo?.operazioni30,
          spazioByte: s.riepilogo?.spazioByte,
          indicatore: s.riepilogo?.indicatore,
          regola: s.riepilogo?.indicatoreRegola,
          passi: {
            sede: fa(s.riepilogo?.passi.sede),
            invito: fa(s.riepilogo?.passi.invito),
            giro: fa(s.riepilogo?.passi.giro),
            registrazione: fa(s.riepilogo?.passi.registrazione),
          },
        },
        atteso.ragioneSociale,
      )
      .toEqual({
        ragioneSociale: atteso.ragioneSociale,
        stato: atteso.stato,
        piano: atteso.piano,
        iscrittaGiorniFa: atteso.iscrittaGiorniFa,
        comuni: [...atteso.comuni].sort(),
        utentiTotali: atteso.utentiTotali,
        ultimoAccessoGiorniFa: atteso.ultimoAccessoGiorniFa,
        ultimaOperazioneGiorniFa: atteso.ultimaOperazioneGiorniFa,
        utentiAttivi7: atteso.utentiAttivi7,
        utentiAttivi30: atteso.utentiAttivi30,
        operazioni7: atteso.operazioni7,
        operazioni30: atteso.operazioni30,
        spazioByte: atteso.spazioByte,
        indicatore: atteso.indicatore,
        regola: atteso.regola,
        passi: atteso.passi,
      });
    // Le parti in comune con l'elenco sono identiche, non solo equivalenti.
    expect.soft(s.azienda.piva).toBe(riga.piva);
    expect.soft(s.riepilogo?.indicatoreNumeri).toEqual(riga.indicatoreNumeri);
    expect.soft(s.etichette).toEqual(riga.etichette);
    expect.soft(s.commerciale.statoCommerciale).toBe(riga.statoCommerciale);
    expect.soft(s.commerciale.fineProva).toBe(riga.fineProva);
  }
});

test('S6: delle quattro sedi una è archiviata, e lo si vede', async ({ page, esempio }) => {
  const { azienda } = await scheda(page, esempio(TRE_SEDI).id);
  expect(azienda.sedi).toHaveLength(4);
  expect(azienda.sedi.filter((x) => x.archiviata).map((x) => x.comune)).toEqual(['Castel Fasullo']);
});

test('S2: solo i referenti del CRM, il principale per primo', async ({ page, esempio }) => {
  const { referenti } = await scheda(page, esempio(TRE_SEDI).id);
  expect(referenti.map((r) => [r.nome, r.principale])).toEqual([
    ['Referente Principale (esempio)', true],
    ['Secondo Referente (esempio)', false],
  ]);
  // Un campo in più sarebbe un dato in più che esce.
  for (const r of referenti) {
    expect(Object.keys(r).sort()).toEqual(
      ['email', 'id', 'nome', 'principale', 'ruolo', 'telefono', 'versione'].sort(),
    );
  }
  expect((await scheda(page, esempio(MAI_ENTRATA).id)).referenti).toEqual([]);
});

test('S3: utilizzo per modulo e per settimana di ogni azienda, uguale al registro grezzo', async ({
  page,
  esempio,
}) => {
  for (const { ragioneSociale: nome } of ATTESI) {
    const { id } = esempio(nome);
    const s = await scheda(page, id);
    const tutte = await operazioniGrezze(id, new Date(s.calcolatoIl ?? ''));
    for (const periodo of [7, 30, 90, 365]) {
      const u = await utilizzo(page, id, periodo);
      const dal = piuGiorni(s.oggi, 1 - periodo);
      const attese = tutte.filter((o) => o.giorno >= dal);
      expect(u.calcolatoIl).toBe(s.calcolatoIl);
      expect(daVoci(u.perModulo), `${nome}, ${String(periodo)} giorni`).toEqual(perModulo(attese));
      expect(u.totale).toBe(attese.length);
      if (periodo === 7) expect(u.totale).toBe(s.riepilogo?.operazioni7);
      if (periodo === 30) expect(u.totale).toBe(s.riepilogo?.operazioni30);
      // Le settimane non dipendono dal periodo scelto.
      expect(
        u.settimane.map(({ dal: lunedi, operazioni }) => ({ dal: lunedi, operazioni })),
      ).toEqual(settimaneAttese(tutte, s.oggi));
    }
  }
  // Tuttobene lavora ogni giorno da 30 giorni con 6 persone: le ultime 4 settimane sono piene.
  const { settimane } = await utilizzo(page, esempio(TUTTOBENE).id, 30);
  expect(settimane.slice(-4).map((x) => x.utentiAttivi)).toEqual([6, 6, 6, 6]);
});

test('S3: utenti attivi per settimana di ogni azienda di esempio, come nei dati grezzi', async ({
  page,
  esempio,
}) => {
  // Questi si leggono al momento, non al calcolo: si confronta con adesso.
  const misure = await misureIndipendenti(new Date());
  for (const { ragioneSociale } of ATTESI) {
    const { id } = esempio(ragioneSociale);
    const { settimane } = await utilizzo(page, id, 30);
    expect
      .soft(
        settimane.map(({ dal, utentiAttivi }) => ({ dal, utentiAttivi })),
        ragioneSociale,
      )
      .toEqual(misure.get(id)?.utentiAttiviSettimane);
  }
});

/** Va indietro di finestra in finestra, come fa «Mostra i giorni precedenti». */
async function tuttaLAttivita(
  page: Page,
  id: string,
  altro: Record<string, string> = {},
): Promise<Attivita['giorni']> {
  let finestra = await attivita(page, id, altro);
  const giorni = [...finestra.giorni];
  for (let giri = 0; finestra.precedente !== null; giri++) {
    expect(giri, 'le finestre finiscono').toBeLessThan(200);
    const al = finestra.precedente;
    expect(al < finestra.dal, 'sempre più indietro').toBe(true);
    finestra = await attivita(page, id, { ...altro, dal: piuGiorni(al, -6), al });
    expect(finestra.giorni[0]?.giorno, 'nessuna finestra vuota').toBe(al);
    giorni.push(...finestra.giorni);
  }
  return giorni;
}

test('S5, S7: attività fino alla prima operazione, senza giorni saltati o ripetuti', async ({
  page,
  esempio,
}) => {
  for (const nome of [TUTTOBENE, TRE_SEDI, CHIUSA, MAI_ENTRATA]) {
    const { id } = esempio(nome);
    const attesi = giorniAttesi(await operazioniGrezze(id, new Date()));
    const giorni = await tuttaLAttivita(page, id);
    expect(
      giorni.map((g) => ({ ...g, voci: daVoci(g.voci) })),
      nome,
    ).toEqual(attesi);
  }
});

test('S5: il filtro per modulo vale anche per il giorno precedente', async ({ page, esempio }) => {
  const { id } = esempio(TRE_SEDI);
  const operazioni = await operazioniGrezze(id, new Date());
  const soli = giorniAttesi(operazioni.filter((o) => o.modulo === 'documenti'));
  expect(soli.length).toBeGreaterThan(7);
  const giorni = await tuttaLAttivita(page, id, { modulo: 'documenti' });
  expect(giorni.map((g) => ({ ...g, voci: daVoci(g.voci) }))).toEqual(soli);
});

test('S5: ogni voce dice solo modulo e quante operazioni', async ({ page, esempio }) => {
  const a = await attivita(page, esempio(TUTTOBENE).id);
  expect(giorniFa(a.dal, a.al), 'sette giorni, oggi compreso').toBe(6);
  expect(a.giorni.length).toBeGreaterThan(0);
  for (const g of a.giorni) {
    expect(Object.keys(g).sort()).toEqual(['giorno', 'operazioni', 'voci']);
    for (const v of g.voci) expect(Object.keys(v).sort()).toEqual(['modulo', 'operazioni']);
  }
});

test('S8: azienda che non esiste, indirizzo o parametri scritti male', async ({
  page,
  esempio,
}) => {
  const { id } = esempio(TUTTOBENE);
  for (const parte of ['', '/utilizzo', '/attivita']) {
    const r = await leggi(page, `/api/aziende/${randomUUID()}${parte}`);
    expect(r.stato, parte).toBe(404);
    expect(r.corpo).toMatchObject({ errore: { codice: 'NON_TROVATO' } });
    expect((await leggi(page, `/api/aziende/non-un-id${parte}`)).stato, parte).toBe(400);
  }
  for (const sbagliato of [
    'utilizzo?periodo=8',
    'attivita?modulo=inventato',
    'attivita?dal=2026-02-30&al=2026-03-01',
    'attivita?dal=2026-03-02&al=2026-03-01',
    'attivita?dal=2026-01-01&al=2026-03-01',
  ]) {
    expect((await leggi(page, `/api/aziende/${id}/${sbagliato}`)).stato, sbagliato).toBe(400);
  }
});
