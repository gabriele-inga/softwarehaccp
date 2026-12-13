/**
 * F-211 (§12 bis.3 punto 4): il Chromium che stampa i PDF non esegue script, non raggiunge la
 * rete (nemmeno gli indirizzi interni) e non legge file locali. Serve Chromium (come CI).
 */
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { describe, expect, it } from 'vitest';
import { OPZIONI_CONTESTO_PDF } from './pdf.js';

const eseguibile = process.env['CHROMIUM_PATH'] ?? chromium.executablePath();

describe('contesto di stampa dei PDF', () => {
  it.skipIf(!existsSync(eseguibile))(
    'niente script, niente rete, niente file locali',
    async () => {
      const browser = await chromium.launch({ headless: true, executablePath: eseguibile });
      try {
        const contesto = await browser.newContext(OPZIONI_CONTESTO_PDF);
        const pagina = await contesto.newPage();
        const riuscite: string[] = [];
        pagina.on('requestfinished', (r) => riuscite.push(r.url()));
        await pagina.setContent(
          `<p id="p">statico</p>
<script>document.getElementById('p').textContent = 'eseguito'</script>
<iframe src="file:///etc/hostname"></iframe>
<img src="file:///etc/passwd">
<link rel="stylesheet" href="http://169.254.169.254/latest/meta-data/">
<img src="http://127.0.0.1:3000/api/v1/salute">
<img src="https://example.com/traccia.png">`,
          { waitUntil: 'load' },
        );
        expect(await pagina.locator('#p').textContent()).toBe('statico');
        expect(riuscite.filter((u) => !u.startsWith('data:'))).toEqual([]);
        // Nessun pdf con il contenuto di un file locale (l'iframe resta vuoto).
        const pdf = await pagina.pdf({ format: 'A4' });
        expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
      } finally {
        await browser.close();
      }
    },
    60_000,
  );
});
