/**
 * 2.000 aziende (piano delle prove, §3.2): i numeri restano giusti e ogni gesto sull'elenco
 * risponde in meno di 1 secondo, tutte e 5 le volte dopo una di riscaldamento. Il tempo va dal
 * gesto alle righe giuste a schermo, passando dall'intermediario delle prove: è per eccesso.
 */
import postgres from 'postgres';
import { entra, titolo } from '../aiuti.js';
import { urlAdminDb } from '../ambiente.js';
import {
  aspettaIlCalcolo,
  misureIndipendenti,
  rigaAttesa,
  rigaMostrata,
  tutteLeAziende,
  type RispostaElenco,
} from '../elenco.js';
import { expect, test } from '../fixture.js';
import { NOMI, PaginaElenco } from '../pagina-elenco.js';

const SOGLIA_MS = 1000;
const GIRI = 5;
const ATTESA_CALCOLO_MS = 150_000;

test('2.000 aziende: servizio e calcolo indipendente danno gli stessi numeri', async ({
  page,
  operatori,
  operatoreDiProcesso,
}, info) => {
  test.skip(!info.project.name.endsWith('desktop'), 'I numeri non dipendono dalla larghezza');
  await entra(page, operatori, operatoreDiProcesso);
  await aspettaIlCalcolo(page, ATTESA_CALCOLO_MS);
  const { aziende, calcolatoIl, conteggi } = await tutteLeAziende(page);
  expect(aziende.length).toBeGreaterThanOrEqual(2000);
  const adesso = new Date(calcolatoIl ?? '');
  const misure = await misureIndipendenti(adesso);
  expect(misure.size).toBe(aziende.length);
  const diverse = aziende.flatMap((a) => {
    const m = misure.get(a.id);
    const attesa = m ? rigaAttesa(m, adesso) : null;
    const mostrata = rigaMostrata(a);
    return JSON.stringify(ordinate(mostrata)) === JSON.stringify(attesa && ordinate(attesa))
      ? []
      : [{ mostrata, attesa }];
  });
  expect(diverse.length, 'aziende con numeri diversi').toBe(0);
  const conta = (vale: (m: { inScadenza: boolean; daRichiamare: boolean }) => boolean): number =>
    [...misure.values()].filter(vale).length;
  expect(conteggi).toEqual({
    tutte: misure.size,
    inScadenza: conta((m) => m.inScadenza),
    daRichiamare: conta((m) => m.daRichiamare),
  });

  // Nessuna soglia, solo un'annotazione: quanto dura il calcolo dei riepiloghi.
  const sql = postgres(urlAdminDb(), { max: 1, onnotice: () => undefined });
  const [c] = await sql<{ durata_ms: number; aziende: number }[]>`
    select durata_ms, aziende from crm.calcolo where esito = 'ok' order by finito_il desc limit 1`;
  await sql.end({ timeout: 5 });
  scrivi(`calcolo dei riepiloghi: ${String(c?.durata_ms)} ms per ${String(c?.aziende)} aziende`);
});

test('Pagine: avanti, indietro, ricarica e ritorno alla prima con un filtro (E9)', async ({
  page,
  operatori,
  operatoreDiProcesso,
}, info) => {
  await entra(page, operatori, operatoreDiProcesso);
  await aspettaIlCalcolo(page, ATTESA_CALCOLO_MS);
  const clienti = new PaginaElenco(page, info.project.name.endsWith('mobile'));
  const nomi = (r: RispostaElenco): string[] => r.aziende.map((a) => a.ragioneSociale);
  const prima = page.getByRole('button', { name: NOMI.paginaPrima });
  const dopo = page.getByRole('button', { name: NOMI.paginaDopo });

  const uno = await clienti.dopo(() => page.reload());
  expect(uno.aziende).toHaveLength(50);
  await expect(prima).toBeDisabled();
  const due = await clienti.dopo(() => dopo.click());
  const tre = await clienti.dopo(() => dopo.click());
  const viste = [uno, due, tre].flatMap(nomi);
  expect(new Set(viste).size, 'nessuna azienda ripetuta').toBe(150);
  await prima.click();
  await clienti.mostra(nomi(due));

  // La pagina sta nell'indirizzo: resta dopo la ricarica. Un filtro nuovo riporta alla prima.
  await expect(page).toHaveURL(/[?&]pagina=2(&|$)/);
  expect(nomi(await clienti.dopo(() => page.reload()))).toEqual(nomi(due));
  await clienti.filtra('stato', 'Attivo');
  await expect(page).not.toHaveURL(/pagina=/);
  await expect(prima).toBeDisabled();

  // Ultima pagina: le righe che restano, e «Successiva» spento. Oltre, si torna all'ultima.
  const ultima = Math.ceil(uno.totale / 50);
  const fine = await clienti.dopo(() => page.goto(`/?pagina=${String(ultima)}`));
  expect(fine.aziende).toHaveLength(uno.totale - 50 * (ultima - 1));
  await expect(dopo).toBeDisabled();
  await page.goto(`/?pagina=${String(ultima + 5)}`);
  await clienti.mostra(nomi(fine));
});

test('T1, T2: elenco, ricerca, filtro, ordine e cambio pagina sotto 1 secondo', async ({
  page,
  operatori,
  operatoreDiProcesso,
}, info) => {
  await entra(page, operatori, operatoreDiProcesso);
  await aspettaIlCalcolo(page, ATTESA_CALCOLO_MS);
  const clienti = new PaginaElenco(page, info.project.name.endsWith('mobile'));
  const tempi: Record<string, number[]> = {};
  const misura = async (nome: string, gesto: () => Promise<unknown>): Promise<void> => {
    await gesto();
    (tempi[nome] ??= []).push(clienti.durata);
  };

  for (let giro = 0; giro <= GIRI; giro++) {
    await page.goto('/promemoria');
    await expect(titolo(page, 'Promemoria')).toBeVisible();
    await misura('apertura', () => clienti.dopo(() => page.goto('/')));
    await misura('cambio pagina', () =>
      clienti.dopo(() => page.getByRole('button', { name: NOMI.paginaDopo }).click()),
    );
    await misura('filtro', () => clienti.filtra('stato', 'Attivo'));
    await misura('ordine', () => clienti.ordina('Nome, dalla A alla Z'));
    await misura('ricerca', () => clienti.cerca('borgo'));
    await misura('vista', () => clienti.scegliVista('da_richiamare'));
  }
  for (const [nome, t] of Object.entries(tempi)) {
    scrivi(`${info.project.name}, ${nome}: ${t.join(', ')} ms (il primo è di riscaldamento)`);
  }
  const lenti = Object.entries(tempi).filter(([, t]) => t.slice(1).some((ms) => ms >= SOGLIA_MS));
  expect(Object.fromEntries(lenti), 'gesti da 1 secondo in su').toEqual({});
});

const scrivi = (riga: string): void => {
  process.stdout.write(`    ${riga}\n`);
};

/** Stesse chiavi nello stesso ordine: il confronto di 2.000 righe non dipende dalla scrittura. */
function ordinate(valore: object): unknown {
  return Object.entries(valore)
    .map(([k, v]: [string, unknown]) => [
      k,
      v !== null && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v).sort() : v,
    ])
    .sort(([a], [b]) => (String(a) < String(b) ? -1 : 1));
}
