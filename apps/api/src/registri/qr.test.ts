/** QR dei punti (F-036): risoluzione del token nell'ambito, etichette PDF A4. */
import { PDFDocument } from 'pdf-lib';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';
import { urlQr } from './qr.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);

interface Punto {
  id: string;
  qrToken: string;
}

describe('QR dei punti di controllo', () => {
  it('il token si risolve solo nel tenant e nelle sedi di chi può compilare', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const guidata = async (sede: string, nomi: string[]) =>
      (
        await chiama('POST', `${t}/sedi/${sede}/punti-controllo/guidata`, amministratore, {
          template: 'temperatura',
          apparecchi: nomi.map((nome) => ({ nome })),
        })
      ).json<{ punti: Punto[] }>().punti;
    const [frigo] = await guidata(s1, ['Frigo 1']);
    const [frigoS2] = await guidata(s2, ['Frigo S2']);
    if (!frigo || !frigoS2) throw new Error('punti mancanti');

    const dipendente = await membro('dipendente', [s1]);
    const risolvi = (u: typeof dipendente, token: string, base = t) =>
      chiama('GET', `${base}/qr/${token}`, u);
    let res = await risolvi(dipendente, frigo.qrToken);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      sedeId: s1,
      puntoId: frigo.id,
      attrezzaturaId: null,
      nome: 'Frigo 1',
    });
    // Altra sede, sola lettura (auditor), token inesistente: 404.
    expect((await risolvi(dipendente, frigoS2.qrToken)).statusCode).toBe(404);
    const auditor = await membro('auditor', '*');
    expect((await risolvi(auditor, frigo.qrToken)).statusCode).toBe(404);
    expect((await risolvi(dipendente, 'inesistente')).statusCode).toBe(404);
    // Un token di un altro tenant non apre nulla.
    const altra = await azienda();
    expect((await risolvi(altra.amministratore, frigo.qrToken, altra.t)).statusCode).toBe(404);
    // Punto disattivato: 404.
    await chiama('PATCH', `${t}/sedi/${s1}/punti-controllo/${frigo.id}`, amministratore, {
      attivo: false,
    });
    res = await risolvi(dipendente, frigo.qrToken);
    expect(res.statusCode).toBe(404);
  });

  it('etichette: PDF A4 con 10 etichette per foglio, solo per chi vede la configurazione', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const punti = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo/guidata`, amministratore, {
        template: 'temperatura',
        apparecchi: Array.from({ length: 11 }, (_, i) => ({ nome: `Frigo ${String(i + 1)}` })),
      })
    ).json<{ punti: Punto[] }>().punti;
    const pdf = async (q = '') => {
      const r = await chiama(
        'GET',
        `${t}/sedi/${s1}/punti-controllo/etichette.pdf${q}`,
        amministratore,
      );
      expect(r.statusCode).toBe(200);
      expect(r.headers['content-type']).toBe('application/pdf');
      return PDFDocument.load(r.rawPayload);
    };
    const tutti = await pdf();
    expect(tutti.getPageCount()).toBe(2);
    expect(tutti.getPage(0).getSize()).toEqual({ width: 595.28, height: 841.89 });
    const due = await pdf(`?punti=${punti[0]?.id ?? ''},${punti[1]?.id ?? ''}`);
    expect(due.getPageCount()).toBe(1);
    const dipendente = await membro('dipendente', [s1]);
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/punti-controllo/etichette.pdf`, dipendente)).statusCode,
    ).toBe(403);
  });
});

describe('urlQr (F-170)', () => {
  it('indirizzo pubblico /qr/<token>, letto anche dalla fotocamera del telefono', () => {
    expect(urlQr('https://registri.esempio.it/', 'abc123')).toBe(
      'https://registri.esempio.it/qr/abc123',
    );
    expect(urlQr('http://localhost:5173', 'abc123')).toBe('http://localhost:5173/qr/abc123');
  });
});
