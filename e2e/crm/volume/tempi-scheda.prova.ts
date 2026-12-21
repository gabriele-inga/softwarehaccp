/**
 * Di che cosa è fatto il tempo di apertura della scheda più grande (aggiunta a T3): file della
 * pagina, ogni richiesta al servizio, disegno. Dall'indirizzo e dall'elenco. I tempi li prende il
 * browser, senza la traccia di Playwright; qui si misura, la soglia sta in `scheda.prova.ts`.
 */
import postgres from 'postgres';
import { entra } from '../aiuti.js';
import { urlAdminDb } from '../ambiente.js';
import { aspettaIlCalcolo } from '../elenco.js';
import { expect, test } from '../fixture.js';
import { PaginaElenco } from '../pagina-elenco.js';
import { PaginaScheda } from '../pagina-scheda.js';

test.use({ trace: 'off' });

const GIRI = 5;

interface Tappe {
  /** Millisecondi dall'inizio: indirizzo aperto oppure clic sul nome. */
  file: number;
  richieste: Record<string, { parte: number; attesa: number; fine: number }>;
  completa: number;
}

const mediana = (n: number[]): number =>
  Math.round([...n].sort((a, b) => a - b)[Math.floor(n.length / 2)] ?? 0);

test('T3: di che cosa è fatto il tempo di apertura', async ({
  page,
  operatori,
  operatoreDiProcesso,
}, info) => {
  test.setTimeout(90_000);
  await entra(page, operatori, operatoreDiProcesso);
  await aspettaIlCalcolo(page, 150_000);
  const sql = postgres(urlAdminDb(), { max: 1, onnotice: () => undefined });
  // A parità di operazioni quella che ha lavorato di più di recente: è la più lenta da leggere.
  const [grande] = await sql<{ id: string; nome: string }[]>`
    select t.id, t.ragione_sociale as nome from tenant t
    where t.id = (select tenant_id from audit_log where attore = 'utente'
      group by tenant_id order by count(*) desc,
        count(*) filter (where il > now() - interval '84 days') desc, tenant_id limit 1)`;
  if (!grande) throw new Error('nessuna azienda con operazioni');

  // Il browser segna da solo quando parte il clic e quando i numeri dei moduli sono a schermo.
  await page.addInitScript(() => {
    const w = window as unknown as { clic: number; completa: number };
    w.clic = 0;
    w.completa = 0;
    addEventListener(
      'click',
      () => {
        w.clic = performance.now();
        w.completa = 0;
      },
      true,
    );
    const guarda = () => {
      const pronta =
        document.querySelector('main h1') !== null &&
        /operazion[ei] in (tutto|questo periodo)/.test(
          document.querySelector('main')?.textContent ?? '',
        );
      if (pronta && w.completa === 0) {
        // Dopo il fotogramma che la disegna.
        requestAnimationFrame(() => setTimeout(() => (w.completa ||= performance.now())));
      }
    };
    new MutationObserver(guarda).observe(document, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  });

  const tappe = async (): Promise<Tappe> => {
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { completa: number }).completa), {
        message: 'numeri dei moduli a schermo',
        timeout: 10_000,
      })
      .toBeGreaterThan(0);
    return page.evaluate((id) => {
      const { clic, completa } = window as unknown as { clic: number; completa: number };
      const voci = (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).filter(
        (r) => r.startTime >= clic,
      );
      const [pagina] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
      const file = voci.filter((r) => /\.(js|css|woff2)$/.test(new URL(r.name).pathname));
      const richieste = voci.filter((r) => new URL(r.name).pathname.startsWith('/api/'));
      return {
        file: Math.max(
          clic > 0 ? 0 : (pagina?.responseEnd ?? 0),
          ...file.map((r) => r.responseEnd - clic),
        ),
        richieste: Object.fromEntries(
          richieste.map((r) => [
            new URL(r.name).pathname.replace(id, '<id>'),
            {
              parte: r.startTime - clic,
              attesa: r.responseStart - r.requestStart,
              fine: r.responseEnd - clic,
            },
          ]),
        ),
        completa: completa - clic,
      };
    }, grande.id);
  };

  const cliente = new PaginaScheda(page);
  const clienti = new PaginaElenco(page, info.project.name.endsWith('mobile'));
  const misure: Record<string, Tappe[]> = { 'da indirizzo': [], 'dall’elenco': [] };
  for (let giro = 0; giro <= GIRI; giro++) {
    await page.waitForLoadState('networkidle');
    await page.goto('/promemoria');
    await page.waitForLoadState('networkidle');
    await cliente.apri(grande.id);
    const daIndirizzo = await tappe();
    // Cambiare pagina con richieste ancora aperte le interrompe, e la console lo segna.
    await page.waitForLoadState('networkidle');
    // Pagina ricaricata: niente resta in memoria dalla scheda appena vista.
    await clienti.dopo(() => page.goto('/'));
    await clienti.cerca(grande.nome);
    await cliente.apri(grande.id, () => clienti.nomi.first().click());
    const dallElenco = await tappe();
    await page.waitForLoadState('networkidle');
    if (giro === 0) continue; // riscaldamento
    misure['da indirizzo']?.push(daIndirizzo);
    misure['dall’elenco']?.push(dallElenco);
  }

  // La stessa lettura degli utenti attivi per settimana che fa il servizio, da sola nel database.
  const settimane = async (quante: number) => {
    const tempi: number[] = [];
    for (let i = 0; i < 3; i++) {
      const inizio = performance.now();
      await sql.begin('read only', async (tx) => {
        await tx`set local role crm_app`;
        await tx`select * from crm_lettura.utenti_attivi_settimanali(${grande.id}::uuid, ${quante}::integer)`;
      });
      tempi.push(performance.now() - inizio);
    }
    return mediana(tempi);
  };
  process.stdout.write(
    `    ${info.project.name}, nel database, utenti attivi per settimana: ` +
      `${String(await settimane(53))} ms per 53 settimane, ${String(await settimane(12))} ms per 12\n`,
  );
  await sql.end({ timeout: 5 });

  for (const [come, giri] of Object.entries(misure)) {
    const di = (scegli: (t: Tappe) => number) => String(mediana(giri.map(scegli)));
    const righe = [`file arrivati a ${di((t) => t.file)}`];
    for (const nome of Object.keys(giri[0]?.richieste ?? {})) {
      const r = (campo: 'parte' | 'attesa' | 'fine') => di((t) => t.richieste[nome]?.[campo] ?? 0);
      righe.push(`${nome} parte a ${r('parte')}, attesa ${r('attesa')}, finita a ${r('fine')}`);
    }
    const ultima = (t: Tappe) => Math.max(0, ...Object.values(t.richieste).map((r) => r.fine));
    righe.push(`disegno dopo l'ultima risposta ${di((t) => t.completa - ultima(t))}`);
    righe.push(`numeri a schermo a ${di((t) => t.completa)}`);
    process.stdout.write(
      `    ${info.project.name}, ${come} (mediana di ${String(GIRI)}, ms):\n` +
        righe.map((r) => `      ${r} ms\n`).join(''),
    );
    expect(giri).toHaveLength(GIRI);
  }
});
