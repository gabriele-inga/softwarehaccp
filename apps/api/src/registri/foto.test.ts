/** Foto sulle registrazioni (F-034): solo file caricati della stessa azienda e sede. */
import { createHash, randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { archivio } = appTest;

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('foto frigo')]);

async function carica(u: Utente, t: string, sedeId: string, funzionalita = 'registri') {
  const res = await chiama('POST', `${t}/file/upload-url`, u, {
    nome: 'frigo.jpg',
    mime: 'image/jpeg',
    dimensione: JPEG.length,
    sha256: createHash('sha256').update(JPEG).digest('hex'),
    funzionalita,
    sedeId,
  });
  const { fileId, url, headers } = res.json<{
    fileId: string;
    url: string;
    headers: Record<string, string>;
  }>();
  archivio.carica(url, headers, JPEG);
  expect((await chiama('POST', `${t}/file/${fileId}/conferma`, u)).statusCode).toBe(200);
  return fileId;
}

async function preparazione() {
  const a = await azienda();
  const modelloId = (
    await chiama('POST', `${a.t}/modelli-registro/da-template`, a.amministratore, {
      codice: 'temperatura',
    })
  ).json<{ id: string }>().id;
  const puntoId = (
    await chiama('POST', `${a.t}/sedi/${a.s1}/punti-controllo`, a.amministratore, {
      nome: 'Frigo',
      modelloId,
      // ESEMPIO – da definire dal consulente HACCP: valori usati solo per provare il meccanismo.
      limiti: { temperatura: { max: 4 } },
      frequenza: { tipo: 'a_evento' },
    })
  ).json<{ id: string }>().id;
  const dipendente = await a.membro('dipendente', [a.s1]);
  const registra = (foto: string[]) =>
    chiama('POST', `${a.t}/sedi/${a.s1}/registrazioni`, dipendente, {
      id: randomUUID(),
      puntoId,
      eseguitaIl: new Date().toISOString(),
      valori: { temperatura: 3, foto },
    });
  return { ...a, dipendente, registra };
}

describe('foto sulle registrazioni', () => {
  it('foto della sede allegata e leggibile; foto di altre sedi, aziende o funzionalità rifiutate', async () => {
    const p = await preparazione();
    const foto = await carica(p.dipendente, p.t, p.s1);
    const ok = await p.registra([foto]);
    expect(ok.statusCode).toBe(201);
    const id = ok.json<{ id: string }>().id;
    const versioni = (
      await chiama('GET', `${p.t}/registrazioni/${id}/versioni`, p.dipendente)
    ).json<{
      versioni: { valori: { foto: string[] } }[];
    }>();
    expect(versioni.versioni[0]?.valori.foto).toEqual([foto]);
    expect((await chiama('GET', `${p.t}/file/${foto}/download`, p.dipendente)).statusCode).toBe(
      200,
    );

    const altraSede = await carica(p.amministratore, p.t, p.s2);
    expect(codiceErrore(await p.registra([altraSede]))).toBe('FOTO_NON_VALIDA');
    const altra = await preparazione();
    const altroTenant = await carica(altra.dipendente, altra.t, altra.s1);
    expect(codiceErrore(await p.registra([altroTenant]))).toBe('FOTO_NON_VALIDA');
    expect((await p.registra([randomUUID()])).statusCode).toBe(422);
  });
});
