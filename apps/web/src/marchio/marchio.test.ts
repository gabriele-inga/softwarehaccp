import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Percorsi composti a mano: `new URL(nome, import.meta.url)` Vite lo tratta come una risorsa e i
// file piccoli (il simbolo) diventano `data:`, non più un percorso da leggere.
const cartella = dirname(fileURLToPath(import.meta.url));
const qui = (nome: string) => join(cartella, nome);
const sito = (nome: string) => join(cartella, '../../../../sito/src/marchio', nome);

// F-287: programma e sito di presentazione mostrano lo stesso logo. I file qui sono copie di
// quelli del sito: se il marchio cambia là, questa prova ricorda di ricopiarli.
describe('logo del programma', () => {
  it.each(['logo.svg', 'logo-bianco.svg', 'simbolo-bianco.svg'])(
    '%s è uguale a quello del sito',
    (nome) => {
      if (!existsSync(sito(nome))) return;
      expect(readFileSync(qui(nome), 'utf8')).toBe(readFileSync(sito(nome), 'utf8'));
    },
  );

  it.each(['logo.svg', 'logo-bianco.svg', 'simbolo-bianco.svg'])(
    '%s porta il nome del prodotto',
    (nome) => {
      expect(readFileSync(qui(nome), 'utf8')).toContain('<title>veloCCP</title>');
    },
  );
});
