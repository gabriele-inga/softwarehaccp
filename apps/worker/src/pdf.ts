/**
 * Stampa dei PDF con Chromium (F-076): un browser headless condiviso, una pagina per documento;
 * nessuna rete esterna (il documento è HTML autonomo, immagini come data URL).
 */
import type { DocumentoPdf } from '@haccp/pdf-templates';
import { chromium, type Browser } from 'playwright-core';

export type StampaPdf = (d: DocumentoPdf) => Promise<Buffer>;

/**
 * Contesto di stampa (F-211, §12 bis.3 punto 4): niente JavaScript e niente rete, così l'HTML
 * di un PDF non può eseguire codice né fare richieste (SSRF); i `file://` li blocca Chromium
 * (pagina `about:blank`). Il test `pdf-sicurezza.test.ts` lo verifica con un browser vero.
 */
export const OPZIONI_CONTESTO_PDF = { javaScriptEnabled: false, offline: true } as const;

export interface Stampante {
  stampa: StampaPdf;
  chiudi(): Promise<void>;
}

export function stampanteChromium(eseguibile?: string): Stampante {
  let browser: Promise<Browser> | null = null;
  const apri = () => {
    browser ??= chromium.launch({
      headless: true,
      ...(eseguibile ? { executablePath: eseguibile } : {}),
    });
    return browser;
  };
  return {
    async stampa(d) {
      const b = await apri();
      const contesto = await b.newContext(OPZIONI_CONTESTO_PDF);
      try {
        const pagina = await contesto.newPage();
        await pagina.setContent(d.html, { waitUntil: 'load' });
        return await pagina.pdf({
          format: 'A4',
          printBackground: true,
          preferCSSPageSize: true,
          displayHeaderFooter: !d.senzaIntestazione,
          headerTemplate: d.intestazione,
          footerTemplate: d.piede,
        });
      } finally {
        await contesto.close();
      }
    },
    async chiudi() {
      if (browser) await (await browser).close();
      browser = null;
    },
  };
}
