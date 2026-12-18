import { afterEach, describe, expect, it, vi } from 'vitest';
import { riduciFoto } from './foto.js';

/** Finge il browser: immagine decodificata di `lato` pixel e JPEG prodotto di `byteRidotti` byte. */
function fingiBrowser(larghezza: number, altezza: number, byteRidotti: number) {
  const tele: HTMLCanvasElement[] = [];
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(() => Promise.resolve({ width: larghezza, height: altezza, close: vi.fn() })),
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
    this: HTMLCanvasElement,
    ok,
    tipo,
  ) {
    tele.push(this);
    ok(new Blob([new Uint8Array(byteRidotti)], { type: tipo ?? 'image/png' }));
  });
  return tele;
}

const foto = (byte: number, nome = 'bolla.png', tipo = 'image/png') =>
  new File([new Uint8Array(byte)], nome, { type: tipo });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('riduciFoto (F-278)', () => {
  it('riduce una foto grande a JPEG entro il lato massimo', async () => {
    const tele = fingiBrowser(4000, 3000, 300);
    const ridotta = await riduciFoto(foto(5000));
    expect(ridotta.name).toBe('bolla.jpg');
    expect(ridotta.type).toBe('image/jpeg');
    expect(ridotta.size).toBe(300);
    expect([tele[0]?.width, tele[0]?.height]).toEqual([1600, 1200]);
  });

  it('lascia stare i file che non sono immagini', async () => {
    fingiBrowser(4000, 3000, 300);
    const pdf = foto(5000, 'referto.pdf', 'application/pdf');
    expect(await riduciFoto(pdf)).toBe(pdf);
    expect(createImageBitmap).not.toHaveBeenCalled();
  });

  it('tiene l’originale se la versione ridotta non pesa meno', async () => {
    fingiBrowser(800, 600, 5000);
    const piccola = foto(400);
    expect(await riduciFoto(piccola)).toBe(piccola);
  });

  it('tiene l’originale se il browser non sa decodificare l’immagine', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() => Promise.reject(new Error('formato non supportato'))),
    );
    const heic = foto(5000, 'foto.heic', 'image/heic');
    expect(await riduciFoto(heic)).toBe(heic);
  });
});
