import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const qui = (nome: string) => fileURLToPath(new URL(nome, import.meta.url));
const sito = (nome: string) =>
  fileURLToPath(new URL(`../../../../sito/src/marchio/${nome}`, import.meta.url));

// F-287: programma e sito di presentazione mostrano lo stesso logo. I file qui sono copie di
// quelli del sito: se il marchio cambia là, questa prova ricorda di ricopiarli.
describe('logo del programma', () => {
  it.each(['logo.svg', 'logo-bianco.svg'])('%s è uguale a quello del sito', (nome) => {
    if (!existsSync(sito(nome))) return;
    expect(readFileSync(qui(nome), 'utf8')).toBe(readFileSync(sito(nome), 'utf8'));
  });

  it.each(['logo.svg', 'logo-bianco.svg'])('%s porta il nome del prodotto', (nome) => {
    expect(readFileSync(qui(nome), 'utf8')).toContain('<title>veloCCP</title>');
  });
});
