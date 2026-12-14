/**
 * F-242: scheda del lotto ed etichetta con QR. Il QR contiene solo il link interno; la scheda si
 * apre solo nello stesso tenant e con la sede in ambito; stampa con `registri` in scrittura e
 * ogni stampa e ristampa nell'audit del lotto con copie e formato.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';
import { qrSvg } from './etichetta.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Scheda {
  id: string;
  codice: string;
  materia: string;
  fornitore: string | null;
  scadenza: string | null;
  tipoScadenza: string | null;
  registrazioneId: string | null;
  url: string;
  qr: string;
  stampe: number;
  ultimaStampa: string | null;
}

// ESEMPIO – valore dimostrativo: rotolo per stampante di etichette.
const rotolo = {
  nome: 'Rotolo 62x29',
  tipo: 'rotolo',
  paginaLarghezzaMm: 62,
  paginaAltezzaMm: 29,
  etichettaLarghezzaMm: 62,
  etichettaAltezzaMm: 29,
  colonne: 1,
  righe: 1,
  margineAltoMm: 0,
  margineSinistroMm: 0,
  spazioColonneMm: 0,
  spazioRigheMm: 0,
};

async function preparaAzienda() {
  const a = await azienda();
  const { t, amministratore } = a;
  const materiaId = (
    await chiama('POST', `${t}/materie-prime`, amministratore, { nome: 'Mozzarella', unita: 'kg' })
  ).json<{ id: string }>().id;
  const fornitoreId = (
    await chiama('POST', `${t}/fornitori`, amministratore, { ragioneSociale: 'Caseificio Rossi' })
  ).json<{ id: string }>().id;
  const modelloId = (
    await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
      codice: 'ricevimento',
    })
  ).json<{ id: string }>().id;
  const ricevi = async (sedeId: string, codice: string) => {
    // ESEMPIO – da definire dal consulente HACCP: checklist usata solo per la prova.
    const puntoId = (
      await chiama('POST', `${t}/sedi/${sedeId}/punti-controllo`, amministratore, {
        nome: `Ricevimento ${randomUUID().slice(0, 4)}`,
        modelloId,
        limiti: { imballo_integro: { atteso: true } },
        frequenza: { tipo: 'a_evento' },
      })
    ).json<{ id: string }>().id;
    const reg = randomUUID();
    const ok = await chiama('POST', `${t}/sedi/${sedeId}/registrazioni`, amministratore, {
      id: reg,
      puntoId,
      eseguitaIl: new Date().toISOString(),
      valori: {
        fornitore: { id: fornitoreId, nome: '' },
        prodotto: 'Merce',
        imballo_integro: true,
        etichetta_presente: true,
        ddt_presente: true,
      },
    });
    expect(ok.statusCode).toBe(201);
    const r = await chiama(
      'POST',
      `${t}/sedi/${sedeId}/registrazioni/${reg}/lotti`,
      amministratore,
      // ESEMPIO – valori dimostrativi.
      { righe: [{ materiaPrimaId: materiaId, codice, scadenza: '2027-01-15', quantita: 5 }] },
    );
    expect(r.statusCode).toBe(201);
    const id = r.json<{ lotti: { id: string }[] }>().lotti[0]?.id ?? '';
    return { id, registrazioneId: reg };
  };
  return { ...a, ricevi };
}

describe('etichetta e QR del lotto di materia prima (F-242)', () => {
  it('scheda: dati del lotto, QR con il solo link interno; isolamento tenant e sede', async () => {
    const { t, tenantId, s1, s2, amministratore, membro, ricevi } = await preparaAzienda();
    const l1 = await ricevi(s1, 'MOZ-001');
    const l2 = await ricevi(s2, 'MOZ-S2');
    const dipendente = await membro('dipendente', [s1]);

    const r = await chiama('GET', `${t}/sedi/${s1}/lotti/${l1.id}`, dipendente);
    expect(r.statusCode, r.body).toBe(200);
    const s = r.json<Scheda>();
    expect(s).toMatchObject({
      id: l1.id,
      codice: 'MOZ-001',
      materia: 'Mozzarella',
      fornitore: 'Caseificio Rossi',
      scadenza: '2027-01-15',
      tipoScadenza: 'scadenza',
      registrazioneId: l1.registrazioneId,
      stampe: 0,
      ultimaStampa: null,
    });
    // Il QR è il link interno all'app: solo identificativi, nessun dato del lotto né token.
    expect(new URL(s.url).pathname).toBe(`/t/${tenantId}/lotti/${s1}/${l1.id}`);
    expect(new URL(s.url).search).toBe('');
    expect(s.url).not.toMatch(/MOZ|Mozzarella|Caseificio|2027/);
    expect(s.qr).toBe(await qrSvg(s.url));
    expect(s.qr.startsWith('data:image/svg+xml;base64,')).toBe(true);

    // Sede fuori ambito, lotto di un'altra sede nel percorso, lotto inesistente.
    expect((await chiama('GET', `${t}/sedi/${s2}/lotti/${l2.id}`, dipendente)).statusCode).toBe(
      404,
    );
    expect((await chiama('GET', `${t}/sedi/${s2}/lotti/${l1.id}`, amministratore)).statusCode).toBe(
      404,
    );
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/lotti/${randomUUID()}`, amministratore)).statusCode,
    ).toBe(404);
    // Senza sessione: 401.
    expect(
      (
        await appTest.app.inject({
          method: 'GET',
          url: `/api/v1${t}/sedi/${s1}/lotti/${l1.id}`,
        })
      ).statusCode,
    ).toBe(401);

    // Utente di un'altra azienda che apre il link: 404, mai i dati.
    const altra = await azienda();
    const fuori = await chiama('GET', `${t}/sedi/${s1}/lotti/${l1.id}`, altra.amministratore);
    expect(fuori.statusCode).toBe(404);
    expect(fuori.body).not.toContain('MOZ-001');
    expect(
      (await chiama('GET', `${altra.t}/sedi/${s1}/lotti/${l1.id}`, altra.amministratore))
        .statusCode,
    ).toBe(404);
    expect(
      (
        await chiama('POST', `${t}/sedi/${s1}/lotti/${l1.id}/etichetta`, altra.amministratore, {
          copie: 1,
        })
      ).statusCode,
    ).toBe(404);
  });

  it('stampa e ristampa: permessi, formato aziendale, audit con copie e formato', async () => {
    const { t, tenantId, s1, s2, amministratore, membro, ricevi } = await preparaAzienda();
    const l1 = await ricevi(s1, 'MOZ-002');
    const l2 = await ricevi(s2, 'MOZ-S2');
    const dipendente = await membro('dipendente', [s1]);
    const auditor = await membro('auditor', '*');
    const formatoId = (
      await chiama('POST', `${t}/etichette/formati`, amministratore, rotolo)
    ).json<{ id: string }>().id;
    const url = `${t}/sedi/${s1}/lotti/${l1.id}/etichetta`;

    // Chi legge soltanto vede la scheda ma non stampa.
    expect((await chiama('GET', `${t}/sedi/${s1}/lotti/${l1.id}`, auditor)).statusCode).toBe(200);
    expect((await chiama('POST', url, auditor, { copie: 1 })).statusCode).toBe(403);
    // Sede fuori ambito.
    expect(
      (await chiama('POST', `${t}/sedi/${s2}/lotti/${l2.id}/etichetta`, dipendente, { copie: 1 }))
        .statusCode,
    ).toBe(404);
    // Copie e formato non validi.
    expect((await chiama('POST', url, dipendente, { copie: 0 })).statusCode).toBe(400);
    expect((await chiama('POST', url, dipendente, { copie: 101 })).statusCode).toBe(400);
    const senzaFormato = await chiama('POST', url, dipendente, {
      copie: 1,
      formatoId: randomUUID(),
    });
    expect(senzaFormato.statusCode).toBe(422);
    expect(codiceErrore(senzaFormato)).toBe('FORMATO_NON_VALIDO');

    const prima = await chiama('POST', url, dipendente, { copie: 2 });
    expect(prima.statusCode, prima.body).toBe(201);
    expect(prima.json()).toMatchObject({
      copie: 2,
      formato: null,
      ristampa: false,
      scheda: { codice: 'MOZ-002', materia: 'Mozzarella', stampe: 1 },
    });
    const seconda = await chiama('POST', url, dipendente, { copie: 3, formatoId });
    expect(seconda.statusCode).toBe(201);
    expect(seconda.json()).toMatchObject({
      copie: 3,
      formato: { id: formatoId, nome: 'Rotolo 62x29', tipo: 'rotolo' },
      ristampa: true,
      scheda: { stampe: 2 },
    });
    // Formato disattivato: non più usabile.
    await chiama('PATCH', `${t}/etichette/formati/${formatoId}`, amministratore, {
      attivo: false,
    });
    expect((await chiama('POST', url, dipendente, { copie: 1, formatoId })).statusCode).toBe(422);

    const scheda = (
      await chiama('GET', `${t}/sedi/${s1}/lotti/${l1.id}`, dipendente)
    ).json<Scheda>();
    expect(scheda.stampe).toBe(2);
    expect(scheda.ultimaStampa).not.toBeNull();

    const voci = await admin<
      { azione: string; sede_id: string; utente_id: string; dopo: Record<string, unknown> }[]
    >`select azione, sede_id, utente_id, dopo from audit_log where tenant_id = ${tenantId}
        and entita_tipo = 'lotto' and entita_id = ${l1.id}
        and azione in ('stampa_etichetta', 'ristampa_etichetta') order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['stampa_etichetta', 'ristampa_etichetta']);
    expect(voci[0]).toMatchObject({
      sede_id: s1,
      utente_id: dipendente.id,
      dopo: { codice: 'MOZ-002', copie: 2, formatoId: null, formato: null },
    });
    expect(voci[1]?.dopo).toMatchObject({ copie: 3, formatoId, formato: 'Rotolo 62x29' });
    // Le stampe di un lotto non contano per un altro.
    expect(
      (await chiama('GET', `${t}/sedi/${s2}/lotti/${l2.id}`, amministratore)).json<Scheda>().stampe,
    ).toBe(0);
  });
});
