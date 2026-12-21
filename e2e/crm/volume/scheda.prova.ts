/**
 * T3 (piano delle prove, §3.2): la scheda dell'azienda con più operazioni (circa 20.000), con 2.000
 * aziende nel database, si apre in meno di 2 secondi: dal gesto ai numeri a schermo.
 */
import postgres from 'postgres';
import { entra } from '../aiuti.js';
import { urlAdminDb } from '../ambiente.js';
import { aspettaIlCalcolo } from '../elenco.js';
import { expect, test } from '../fixture.js';
import { PaginaScheda } from '../pagina-scheda.js';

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
  const [grande] = await sql<{ id: string; quante: number }[]>`
    select tenant_id as id, count(*)::int as quante from audit_log
    where attore = 'utente' group by tenant_id order by quante desc limit 1`;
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
