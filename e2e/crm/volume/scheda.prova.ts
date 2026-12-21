/**
 * T3 (piano delle prove, §3.2): la scheda dell'azienda con più operazioni (circa 20.000), con 2.000
 * aziende nel database, si apre in meno di 2 secondi: dal gesto ai numeri a schermo.
 */
import postgres from 'postgres';
import { entra } from '../aiuti.js';
import { urlAdminDb } from '../ambiente.js';
import { aspettaIlCalcolo, misureIndipendenti } from '../elenco.js';
import { expect, test } from '../fixture.js';
import { PaginaScheda } from '../pagina-scheda.js';
import { utilizzo } from '../scheda.js';

const SOGLIA_MS = 2000;
const GIRI = 5;

test('T3: la scheda più grande si apre in meno di 2 secondi', async ({
  page,
  operatori,
  operatoreDiProcesso,
}, info) => {
  await entra(page, operatori, operatoreDiProcesso);
  await aspettaIlCalcolo(page, 150_000);
  const sql = postgres(urlAdminDb(), { max: 1, onnotice: () => undefined });
  // A parità di operazioni quella che ha lavorato di più di recente: è la più lenta da leggere.
  const [grande] = await sql<{ id: string; quante: number }[]>`
    select tenant_id as id, count(*)::int as quante from audit_log
    where attore = 'utente' group by tenant_id
    order by quante desc, count(*) filter (where il > now() - interval '84 days') desc, tenant_id
    limit 1`;
  await sql.end({ timeout: 5 });
  if (!grande) throw new Error('nessuna azienda con operazioni');
  expect(grande.quante).toBeGreaterThanOrEqual(15_000);

  const cliente = new PaginaScheda(page);
  const tempi: Record<string, number[]> = { apertura: [], attività: [] };
  const misura = async (nome: string, gesto: () => Promise<unknown>): Promise<void> => {
    const inizio = performance.now();
    await gesto();
    tempi[nome]?.push(Math.round(performance.now() - inizio));
  };
  for (let giro = 0; giro <= GIRI; giro++) {
    await page.goto('/promemoria');
    await misura('apertura', async () => {
      await cliente.apri(grande.id);
      await expect(cliente.moduli).toContainText(/operazion[ei] (in tutto|in questo periodo)/);
    });
    await misura('attività', () => cliente.finestra(cliente.mostraAttivita));
  }
  for (const [nome, t] of Object.entries(tempi)) {
    process.stdout.write(
      `    ${info.project.name}, scheda, ${nome} (${String(grande.quante)} operazioni): ` +
        `${t.join(', ')} ms (il primo è di riscaldamento)\n`,
    );
  }
  const lenti = Object.entries(tempi).filter(([, t]) => t.slice(1).some((ms) => ms >= SOGLIA_MS));
  expect(Object.fromEntries(lenti)).toEqual({});
});

test('Con 2.000 aziende gli utenti attivi per settimana restano quelli dei dati grezzi', async ({
  page,
  operatori,
  operatoreDiProcesso,
}, info) => {
  test.skip(!info.project.name.endsWith('desktop'), 'I numeri non dipendono dalla larghezza');
  await entra(page, operatori, operatoreDiProcesso);
  await aspettaIlCalcolo(page, 150_000);
  const misure = [...(await misureIndipendenti(new Date())).values()];
  const attivi = (m: (typeof misure)[number]) =>
    m.utentiAttiviSettimane.reduce((somma, s) => somma + s.utentiAttivi, 0);
  // Le 20 con più utenti attivi e una ogni 100 delle altre.
  const ordinate = misure.sort((a, b) => attivi(b) - attivi(a));
  const scelte = ordinate.filter((_, i) => i < 20 || i % 100 === 0);
  expect(scelte.filter((m) => attivi(m) > 0).length).toBeGreaterThanOrEqual(20);
  for (const m of scelte) {
    const { settimane } = await utilizzo(page, m.aziendaId, 30);
    expect
      .soft(
        settimane.map(({ dal, utentiAttivi }) => ({ dal, utentiAttivi })),
        m.ragioneSociale,
      )
      .toEqual(m.utentiAttiviSettimane);
  }
});
