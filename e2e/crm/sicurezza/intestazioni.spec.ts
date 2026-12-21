/**
 * crm-sicurezza, S-29, S-30: nel browser vero niente esce dal CRM e niente dei clienti ci resta.
 * Richieste verso altri indirizzi e violazioni della CSP le ferma il controllo di `fixture.ts`.
 */
import { entra, esci, alloAccesso } from '../aiuti.js';
import { expect, test } from '../fixture.js';
import { aziendaLibera, ZAFFERANO } from '../pagina-lavoro.js';

test('S-29, S-30: intestazioni, nessun dato salvato nel browser, nessun service worker', async ({
  page,
  context,
  operatori,
  operatore,
}) => {
  await entra(page, operatori, operatore);
  const { id } = await aziendaLibera(page, ZAFFERANO);
  for (const percorso of ['/', `/aziende/${id}`, '/promemoria', '/registro', '/impostazioni']) {
    const risposta = await page.goto(percorso);
    const h = risposta?.headers() ?? {};
    expect(h['content-security-policy'], percorso).toContain("default-src 'none'");
    expect(h['content-security-policy'], percorso).not.toMatch(/script-src[^;]*unsafe-/);
    expect(h['x-frame-options'], percorso).toBe('DENY');
    expect(h['referrer-policy'], percorso).toBe('no-referrer');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    const salvato = await page.evaluate(async () => ({
      locale: { ...localStorage },
      sessione: { ...sessionStorage },
      basi: (await indexedDB.databases()).length,
      copie: (await caches.keys()).length,
      lavoratori: (await navigator.serviceWorker.getRegistrations()).length,
      cookieLeggibili: document.cookie,
    }));
    expect(salvato, percorso).toMatchObject({
      locale: {},
      basi: 0,
      copie: 0,
      lavoratori: 0,
      cookieLeggibili: '',
    });
    // Il router può tenere qui la posizione di scorrimento: mai dati delle aziende.
    expect(JSON.stringify(salvato.sessione), percorso).not.toContain('Zafferano');
  }
  for (const c of await context.cookies()) {
    expect(c, c.name).toMatchObject({ httpOnly: true, secure: true, sameSite: 'Strict' });
    expect(c.name).toMatch(/^__Host-/);
  }

  // Dopo l'uscita, «indietro» non riporta i dati sullo schermo.
  await page.goto(`/aziende/${id}`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Zafferano');
  await esci(page);
  await alloAccesso(page);
  await page.goBack();
  await alloAccesso(page);
  await expect(page.getByText('Zafferano')).toHaveCount(0);
});
