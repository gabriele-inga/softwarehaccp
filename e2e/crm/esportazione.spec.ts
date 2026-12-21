/** Funzione 6, esportazione in CSV (piano delle prove, X1–X7). */
import postgres from 'postgres';
import { codiceSbagliato, entra, FRASI } from './aiuti.js';
import { urlAdminDb } from './ambiente.js';
import { AZIENDE_TESTI_DIFFICILI, SEGNAPOSTI_VIETATI } from './attesi.js';
import {
  aspettaIlCalcolo,
  misureIndipendenti,
  rigaAttesa,
  rigaMostrata,
  tutteLeAziende,
} from './elenco.js';
import { COLONNE, FinestraCsv, rigaCsv } from './esportazione.js';
import { expect, test } from './fixture.js';
import { PaginaElenco } from './pagina-elenco.js';

/**
 * Senza traccia: per salvarla Playwright richiede da capo, con un GET e il suo vero `User-Agent`, il
 * file che la pagina ha già letto. Il servizio vede lo stesso cookie da un altro browser e fa bene a
 * chiudere la sessione (S-19). Una persona non manda mai quella richiesta.
 */
test.use({ trace: 'off' });

/** Righe `elenco.esportato` di un operatore, dalla più vecchia. */
async function esportazioniNelRegistro(
  operatoreId: string,
): Promise<{ esito: string; dettagli: Record<string, unknown>; minutiFa: number }[]> {
  const sql = postgres(urlAdminDb(), { max: 1, onnotice: () => undefined });
  try {
    return await sql`
      select esito, dettagli, (extract(epoch from now() - il) / 60)::float8 as "minutiFa"
      from crm.registro where operatore_id = ${operatoreId} and azione = 'elenco.esportato'
      order by progressivo`;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

test('X1, X3, X4, X5, X7: tutte le aziende, con le colonne approvate e i numeri giusti', async ({
  page,
  operatori,
  operatoreDiProcesso,
}) => {
  await entra(page, operatori, operatoreDiProcesso);
  await aspettaIlCalcolo(page);
  const elenco = await tutteLeAziende(page);
  await page.reload();
  const csv = new FinestraCsv(page);
  await csv.apri();
  const file = await csv.scarica(await operatori.codice(operatoreDiProcesso));

  expect(file.nome).toBe('aziende-crm.csv');
  const [colonne, ...righe] = file.righe;
  expect(colonne).toEqual(COLONNE);
  expect(righe.map((r) => r.length).filter((n) => n !== COLONNE.length)).toEqual([]);
  // Stesse aziende, stesso ordine e stessi valori dell'elenco.
  expect(righe).toEqual(elenco.aziende.map(rigaCsv));

  // E i valori dell'elenco sono quelli del calcolo indipendente allo stesso istante.
  const adesso = new Date(elenco.calcolatoIl ?? '');
  const misure = await misureIndipendenti(adesso);
  expect(elenco.aziende.map(rigaMostrata)).toEqual(
    elenco.aziende.map((a) => {
      const m = misure.get(a.id);
      return m ? rigaAttesa(m, adesso) : `${a.ragioneSociale}: manca nel calcolo indipendente`;
    }),
  );

  // I nomi difficili ci sono davvero: la formula con l'apostrofo, gli altri come sono.
  const nomi = righe.map((r) => r[0]);
  for (const nome of AZIENDE_TESTI_DIFFICILI) {
    expect(nomi).toContain(nome.startsWith('=') ? `'${nome}` : nome);
  }
  // Nessuna cella può essere eseguita, nessun dato vietato, nessun identificativo né indirizzo.
  expect(righe.flat().filter((c) => /^[=+\-@\t\r\n]/.test(c))).toEqual([]);
  expect(SEGNAPOSTI_VIETATI.filter((s) => file.testo.includes(s))).toEqual([]);
  expect(file.testo).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/i);
  expect(file.testo).not.toContain('@');
});

test('X2, X6: con filtro, ordine e ricerca escono le righe viste, e il registro lo racconta', async ({
  page,
  operatori,
  operatore,
}, info) => {
  await entra(page, operatori, operatore);
  await aspettaIlCalcolo(page);
  const clienti = new PaginaElenco(page, info.project.name.endsWith('mobile'));
  await clienti.dopo(() => page.reload());
  await clienti.filtra('stato', 'Attivo');
  const filtrate = await clienti.ordina('Nome, dalla A alla Z');
  const csv = new FinestraCsv(page);

  await csv.apri();
  const conFiltro = await csv.scarica(await operatori.codice(operatore));
  expect(conFiltro.righe.slice(1)).toEqual(filtrate.aziende.map(rigaCsv));
  expect(filtrate.totale, 'tutte in una pagina').toBe(filtrate.aziende.length);
  await csv.chiudi();

  const cercate = await clienti.cerca('osteria');
  expect(cercate.totale).toBeGreaterThan(0);
  expect(cercate.totale).toBeLessThan(filtrate.totale);
  await csv.apri();
  const conRicerca = await csv.scarica(await operatori.codice(operatore));
  expect(conRicerca.righe.slice(1)).toEqual(cercate.aziende.map(rigaCsv));

  const righe = await esportazioniNelRegistro(operatore.id);
  expect(righe).toMatchObject([
    {
      esito: 'ok',
      dettagli: {
        filtri: { stato: 'attivo', ordina: 'nome', ricerca: false },
        righe: filtrate.totale,
        colonne: COLONNE,
        sha256: conFiltro.sha256,
      },
    },
    {
      esito: 'ok',
      dettagli: { filtri: { ricerca: true }, righe: cercate.totale, sha256: conRicerca.sha256 },
    },
  ]);
  for (const r of righe) {
    expect(Math.abs(r.minutiFa), 'ora nel registro').toBeLessThan(2);
  }
  // Del testo cercato resta solo che c'era.
  expect(JSON.stringify(righe).toLowerCase()).not.toContain('osteria');
});

test('Senza il codice giusto non esce nessun file', async ({ page, operatori, operatore }) => {
  await entra(page, operatori, operatore);
  await aspettaIlCalcolo(page);
  await page.reload();
  const scaricati: string[] = [];
  page.on('download', (d) => scaricati.push(d.suggestedFilename()));
  const richieste: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/api/aziende/esporta')) richieste.push(r.url());
  });
  const csv = new FinestraCsv(page);
  await csv.apri();

  // Codice a metà: lo dice la pagina, senza chiedere al servizio.
  await csv.conferma('123');
  await expect(csv.codice).toHaveAttribute('aria-invalid', 'true');
  expect(richieste).toEqual([]);

  await csv.conferma(codiceSbagliato(operatore.chiave));
  await expect(csv.finestra.getByText(FRASI.confermaErrata)).toBeVisible();
  await expect(csv.codice).toHaveValue('');
  expect(richieste).toHaveLength(1);
  expect(scaricati).toEqual([]);
  expect(await esportazioniNelRegistro(operatore.id)).toEqual([]);

  // Dopo l'errore il codice giusto funziona, nella stessa finestra.
  await csv.scarica(await operatori.codice(operatore));
  expect(scaricati).toEqual(['aziende-crm.csv']);
  expect(await esportazioniNelRegistro(operatore.id)).toHaveLength(1);
});
