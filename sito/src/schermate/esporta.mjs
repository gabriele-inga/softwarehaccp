// Rifà public/condivisione.png, l'immagine per i social, da condivisione.html e dal cruscotto vero.
// Serve Playwright, che sta fuori dal progetto:
//   STRUMENTI=~/strumenti-veloccp node src/schermate/esporta.mjs
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const qui = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(join(process.env.STRUMENTI ?? process.cwd(), 'package.json'))('playwright');

const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
const pagina = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await pagina.goto(pathToFileURL(join(qui, 'condivisione.html')).href);
await pagina.evaluate(() => document.fonts.ready);
await pagina.screenshot({ path: join(qui, '../../public/condivisione.png') });
await browser.close();
