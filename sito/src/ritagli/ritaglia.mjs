// Pezzi d'interfaccia ingranditi. Vengono tutti dal programma vero: src/schermate/servizi/ e src/schermate/vere/.
// Se una schermata cambia, si ricontrollano le misure e si rilancia:  node src/ritagli/ritaglia.mjs
import sharp from 'sharp';

const qui = new URL('.', import.meta.url);
const schermate = new URL('../schermate/', qui);

/** nome: [immagine, sinistra, alto, larghezza, altezza] in pixel dell'originale. */
const ritagli = {
  'da-fare': ['servizi/controlli-intero-2.webp', 36, 611, 894, 1091],
  'nei-limiti': ['servizi/controlli-intero-4.webp', 36, 628, 894, 1086],
  'fuori-limite': ['servizi/fuori-limite-intero-2.webp', 36, 628, 894, 400],
  'azione-correttiva': ['servizi/fuori-limite-intero-4.webp', 16, 640, 943, 732],
  etichetta: ['servizi/lotti-etichette-computer-3.webp', 656, 740, 800, 292],
  lotto: ['servizi/lotti-etichette-telefono-4.webp', 40, 230, 896, 1078],
  scadenze: ['servizi/documenti-telefono-2.webp', 40, 56, 896, 1172],
  lotti: ['servizi/lotti-etichette-telefono-1.webp', 40, 220, 896, 892],
  ricette: ['servizi/food-cost-telefono-1.webp', 0, 16, 975, 1080],
  documenti: ['servizi/documenti-telefono-1.webp', 0, 170, 975, 1230],
  ispezione: ['servizi/ispezione-telefono-4.webp', 0, 180, 975, 1090],
};

for (const [nome, [immagine, left, top, width, height]] of Object.entries(ritagli)) {
  await sharp(new URL(immagine, schermate).pathname)
    .extract({ left, top, width, height })
    .webp({ quality: 92 })
    .toFile(new URL(`${nome}.webp`, qui).pathname);
}
