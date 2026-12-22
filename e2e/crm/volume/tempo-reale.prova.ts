/**
 * T6 (piano delle prove, §3.2): con 2.000 aziende ciò che salva il collega compare da solo
 * nell'elenco entro 15 secondi, e la rilettura che lo porta risponde in meno di 1 secondo.
 */
import { entra } from '../aiuti.js';
import { cambia, creaPromemoria, test, type Creato } from '../due-operatori.js';
import { aspettaIlCalcolo } from '../elenco.js';
import { expect } from '../fixture.js';
import { data, PaginaElenco } from '../pagina-elenco.js';
import { unico } from '../pagina-lavoro.js';
import { eAutomatica } from '../rete.js';
import { piuGiorni } from '../scheda.js';

const SOGLIA_MS = 1000;
const GIRI = 5;
const DA_SOLO = { timeout: 15_000 };

test('T6: il promemoria del collega compare da solo, con una rilettura sotto 1 secondo', async ({
  page,
  operatori,
  operatoreDiProcesso,
  collega,
}, info) => {
  await entra(page, operatori, operatoreDiProcesso);
  await aspettaIlCalcolo(page, 150_000);
  const clienti = new PaginaElenco(page, info.project.name.endsWith('mobile'));
  const { aziende, totale, oggi } = await clienti.dopo(() => page.reload());
  expect(totale).toBeGreaterThanOrEqual(2000);
  const [azienda] = aziende;
  if (!azienda) throw new Error('elenco vuoto');
  await page.waitForLoadState('networkidle');

  const creati: Creato[] = [];
  const tempi: number[] = [];
  for (let giro = 0; giro <= GIRI; giro++) {
    // Ogni volta più vecchio: è sempre lui il più vicino, quindi quello che si vede.
    const giorni = 400 + giro;
    const scadenza = piuGiorni(oggi, -giorni);
    const arrivo = page.waitForResponse(
      (r) => new URL(r.url()).pathname === '/api/aziende/cerca' && eAutomatica(r.request()),
      DA_SOLO,
    );
    creati.push(
      await creaPromemoria(collega.page, azienda.id, {
        chi: collega.operatore.id,
        titolo: unico('Volume'),
        scadenza,
      }),
    );
    const risposta = await arrivo;
    expect(risposta.status()).toBe(200);
    await risposta.finished();
    tempi.push(Math.round(risposta.request().timing().responseEnd));
    await expect(clienti.riga(azienda.ragioneSociale)).toContainText(
      `Promemoria scaduto da ${String(giorni)} giorni (${data(scadenza)})`,
      DA_SOLO,
    );
  }
  for (const { id, versione } of creati) {
    await cambia(collega.page, 'PUT', `/api/promemoria/${id}`, { stato: 'annullato', versione });
  }
  process.stdout.write(
    `    ${info.project.name}, rilettura dell'elenco: ${tempi.join(', ')} ms ` +
      `(il primo è di riscaldamento)\n`,
  );
  // Senza una misura il browser dà -1: non deve passare per veloce.
  expect(tempi.slice(1).filter((ms) => ms <= 0 || ms >= SOGLIA_MS)).toEqual([]);
});
