/** F-237: riconoscimento del tipo, elenco degli ZIP e sanificazione dell'HTML dei .docx. */
import { describe, expect, it } from 'vitest';
import { sanificaHtml } from './sanifica.js';
import { riconosciTipo } from './tipo.js';
import { elencoZip } from './zip.js';

const byte = (...parti: (string | number[])[]) =>
  new Uint8Array(
    parti.flatMap((p) => (typeof p === 'string' ? [...new TextEncoder().encode(p)] : p)),
  );

/** ZIP minimo "stored" con i nomi dati (contenuti vuoti), costruito a mano. */
function zip(nomi: string[], utf8 = true): ArrayBuffer {
  const enc = new TextEncoder();
  const locali: number[] = [];
  const centrale: number[] = [];
  const u16 = (v: number) => [v & 0xff, (v >> 8) & 0xff];
  const u32 = (v: number) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff];
  for (const nome of nomi) {
    const n = [...enc.encode(nome)];
    const offset = locali.length;
    const dimensione = nome.endsWith('/') ? 0 : 1234;
    locali.push(...u32(0x04034b50), ...u16(20), ...u16(utf8 ? 0x800 : 0), ...u16(0));
    locali.push(...u32(0), ...u32(0), ...u32(0), ...u32(dimensione), ...u16(n.length), ...u16(0));
    locali.push(...n);
    centrale.push(...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(utf8 ? 0x800 : 0));
    centrale.push(...u16(0), ...u32(0), ...u32(0), ...u32(0), ...u32(dimensione));
    centrale.push(...u16(n.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0));
    centrale.push(...u32(offset), ...n);
  }
  const fine = [
    ...u32(0x06054b50),
    ...u16(0),
    ...u16(0),
    ...u16(nomi.length),
    ...u16(nomi.length),
    ...u32(centrale.length),
    ...u32(locali.length),
    ...u16(0),
  ];
  return new Uint8Array([...locali, ...centrale, ...fine]).buffer;
}

describe('riconosciTipo', () => {
  it('riconosce PDF e immagini dai primi byte, con il tipo del blob deciso qui', () => {
    expect(riconosciTipo(byte('%PDF-1.7\n'), 'application/octet-stream')).toEqual({ tipo: 'pdf' });
    expect(riconosciTipo(byte([0xff, 0xd8, 0xff, 0xe0]), null)).toEqual({
      tipo: 'immagine',
      mimeImmagine: 'image/jpeg',
    });
    expect(
      riconosciTipo(byte([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'text/html'),
    ).toEqual({ tipo: 'immagine', mimeImmagine: 'image/png' });
    expect(riconosciTipo(byte('RIFF', [0, 0, 0, 0], 'WEBPVP8 '), null)).toMatchObject({
      mimeImmagine: 'image/webp',
    });
  });

  it('distingue .docx da ZIP e non mostra .doc né tipi sconosciuti', () => {
    expect(riconosciTipo(new Uint8Array(zip(['word/document.xml'])), null).tipo).toBe('word');
    expect(riconosciTipo(new Uint8Array(zip(['registri.pdf'])), 'application/zip').tipo).toBe(
      'zip',
    );
    const ole = byte([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    expect(riconosciTipo(ole, 'application/msword').tipo).toBe('nessuna');
    expect(riconosciTipo(byte('MZ'), 'application/octet-stream').tipo).toBe('nessuna');
  });

  it('testo solo per i tipi semplici ammessi, UTF-8 valido e senza byte nulli', () => {
    expect(riconosciTipo(byte('a;b\n1;2'), 'text/csv; charset=utf-8').tipo).toBe('testo');
    expect(riconosciTipo(byte('{"a":1}'), 'application/json').tipo).toBe('testo');
    // HTML e SVG non sono mai interpretati né mostrati come testo ammesso.
    expect(riconosciTipo(byte('<script>alert(1)</script>'), 'text/html').tipo).toBe('nessuna');
    expect(riconosciTipo(byte('<svg onload=alert(1)>'), 'image/svg+xml').tipo).toBe('nessuna');
    // Un PNG dichiarato come testo resta un'immagine; un binario dichiarato testo non passa.
    expect(riconosciTipo(byte('a', [0], 'b'), 'text/plain').tipo).toBe('nessuna');
    expect(riconosciTipo(byte([0xc3, 0x28]), 'text/plain').tipo).toBe('nessuna');
  });
});

describe('elencoZip', () => {
  it('elenca file e cartelle con le dimensioni non compresse', () => {
    expect(elencoZip(zip(['registri/', 'registri/temperature.pdf', 'perché.csv']))).toEqual([
      { nome: 'registri/', dimensione: 0, cartella: true },
      { nome: 'registri/temperature.pdf', dimensione: 1234, cartella: false },
      { nome: 'perché.csv', dimensione: 1234, cartella: false },
    ]);
  });

  it('contenuto non valido ⇒ null', () => {
    expect(elencoZip(new Uint8Array([1, 2, 3]).buffer)).toBeNull();
    const rotto = new Uint8Array(zip(['a.pdf']));
    rotto[0] = 0; // la directory centrale resta: si legge comunque
    expect(elencoZip(rotto.buffer)).toHaveLength(1);
    const troncato = new Uint8Array(zip(['a.pdf'])).slice(0, 40);
    expect(elencoZip(troncato.buffer)).toBeNull();
  });
});

describe('sanificaHtml', () => {
  const html = (frammento: DocumentFragment) => {
    const div = document.createElement('div');
    div.append(frammento);
    return div.innerHTML;
  };

  it('tiene la struttura del documento e scarta script, eventi, stili e iframe', () => {
    const esito = html(
      sanificaHtml(
        '<h1 onclick="x()">Manuale</h1><p style="color:red" class="a">Testo <strong>forte</strong></p>' +
          '<script>alert(1)</script><iframe src="https://esempio.test"></iframe>' +
          '<table><tr><td colspan="2" onmouseover="x()">c</td></tr></table><ul><li>uno</li></ul>' +
          '<svg><a href="javascript:alert(1)">s</a></svg><custom-tag>dentro</custom-tag><!-- nota -->',
      ),
    );
    expect(esito).toBe(
      '<h1>Manuale</h1><p>Testo <strong>forte</strong></p>' +
        '<table><tbody><tr><td colspan="2">c</td></tr></tbody></table><ul><li>uno</li></ul>dentro',
    );
  });

  it('link solo http(s)/mailto in una nuova scheda; immagini solo data: raster', () => {
    const esito = html(
      sanificaHtml(
        '<a href="javascript:alert(1)">a</a><a href="https://esempio.test/x">b</a>' +
          '<a href="mailto:info@esempio.test">c</a>' +
          '<img src="data:image/png;base64,iVBORw0KGgo=" alt="logo" onerror="x()">' +
          '<img src="https://traccia.test/pixel.gif"><img src="data:image/svg+xml;base64,PHN2Zz4=">',
      ),
    );
    expect(esito).toBe(
      '<a>a</a><a href="https://esempio.test/x" target="_blank" rel="noopener noreferrer">b</a>' +
        '<a href="mailto:info@esempio.test" target="_blank" rel="noopener noreferrer">c</a>' +
        '<img src="data:image/png;base64,iVBORw0KGgo=" alt="logo">',
    );
  });
});
