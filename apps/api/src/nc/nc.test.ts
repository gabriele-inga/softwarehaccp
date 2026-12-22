/** Non conformità (F-051) su PostgreSQL reale: codice, workflow, permessi, storico, audit. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;
const anno = new Date().getFullYear();

interface Nc {
  id: string;
  codice: string;
  stato: string;
  permessi: { modifica: boolean; transizioni: string[] };
}

async function preparazione() {
  const a = await azienda();
  const dipendente = await a.membro('dipendente', [a.s1], 'Ahmed');
  const responsabile = await a.membro('responsabile_haccp', '*', 'Giulia');
  const consulente = await a.membro('consulente', '*', 'Anna');
  const apri = (u: Utente, extra: object = {}, sede = a.s1) =>
    chiama('POST', `${a.t}/sedi/${sede}/nc`, u, { titolo: 'Frigo aperto', ...extra });
  const passa = (u: Utente, id: string, stato: string) =>
    chiama('POST', `${a.t}/nc/${id}/transizioni`, u, { a: stato });
  return { ...a, dipendente, responsabile, consulente, apri, passa };
}

describe('non conformità', () => {
  it('apertura manuale: codice progressivo per azienda e anno, evento "creata", audit', async () => {
    const { t, dipendente, amministratore, apri } = await preparazione();
    const res = await apri(dipendente, { azioneImmediata: 'Chiuso lo sportello' });
    expect(res.statusCode).toBe(201);
    const nc = res.json<Nc & { rilevataDa: { nome: string }; origine: string }>();
    expect(nc).toMatchObject({
      codice: `NC-${String(anno)}-0001`,
      stato: 'aperta',
      origine: 'manuale',
      rilevataDa: { nome: 'Ahmed' },
      permessi: { modifica: true, transizioni: [], verifica: false },
    });
    // Aperture concorrenti: numeri tutti diversi e consecutivi.
    const altre = await Promise.all([1, 2, 3, 4].map(() => apri(amministratore)));
    expect(altre.map((r) => r.json<Nc>().codice).sort()).toEqual(
      [2, 3, 4, 5].map((n) => `NC-${String(anno)}-000${String(n)}`),
    );
    // Un'altra azienda riparte da 1.
    const altra = await preparazione();
    expect((await altra.apri(altra.dipendente)).json<Nc>().codice).toBe(`NC-${String(anno)}-0001`);

    const dettaglio = (await chiama('GET', `${t}/nc/${nc.id}`, dipendente)).json<{
      eventi: { tipo: string; utente: { nome: string } }[];
    }>();
    expect(dettaglio.eventi).toEqual([
      expect.objectContaining({
        tipo: 'creata',
        utente: expect.objectContaining({ nome: 'Ahmed' }),
      }),
    ]);
    const [voce] = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_id = ${nc.id}`;
    expect(voce?.azione).toBe('crea');
  });

  it('workflow: il Dipendente apre ma non tratta né chiude; responsabile e flag A; storico', async () => {
    const { t, dipendente, responsabile, consulente, apri, passa } = await preparazione();
    const nc = (await apri(dipendente)).json<Nc>();
    // Il Dipendente completa la sua NC ma non la porta avanti.
    expect(
      (await chiama('PATCH', `${t}/nc/${nc.id}`, dipendente, { descrizione: 'Guarnizione rotta' }))
        .statusCode,
    ).toBe(200);
    expect(
      (await chiama('PATCH', `${t}/nc/${nc.id}`, dipendente, { causa: 'Usura' })).statusCode,
    ).toBe(403);
    expect((await passa(dipendente, nc.id, 'in_trattamento')).statusCode).toBe(403);
    expect((await passa(dipendente, nc.id, 'annullata')).statusCode).toBe(403);

    // Da aperta non si chiude.
    const scorciatoia = await passa(responsabile, nc.id, 'chiusa');
    expect(scorciatoia.statusCode).toBe(422);
    expect(codiceErrore(scorciatoia)).toBe('TRANSIZIONE_NON_VALIDA');

    // Assegnata alla consulente (scrittura, senza A): tratta e manda in verifica, non chiude.
    let res = await chiama('PATCH', `${t}/nc/${nc.id}`, responsabile, {
      responsabileId: consulente.id,
      scadenzaAzione: '2026-12-31',
    });
    expect(res.json()).toMatchObject({ responsabile: { id: consulente.id } });
    expect(
      (await chiama('PATCH', `${t}/nc/${nc.id}`, consulente, { responsabileId: dipendente.id }))
        .statusCode,
    ).toBe(403);
    expect((await passa(consulente, nc.id, 'in_trattamento')).statusCode).toBe(200);
    expect(
      (
        await chiama('PATCH', `${t}/nc/${nc.id}`, consulente, {
          causa: 'Guarnizione usurata',
          azioneCorrettiva: 'Sostituita la guarnizione',
        })
      ).statusCode,
    ).toBe(200);
    res = await passa(consulente, nc.id, 'in_verifica');
    expect(res.json<Nc>().permessi.transizioni).toEqual(['in_trattamento']);
    expect((await passa(consulente, nc.id, 'chiusa')).statusCode).toBe(403);

    // F-053: la consulente (senza A né gestione) non registra la verifica.
    expect(
      (await chiama('POST', `${t}/nc/${nc.id}/verifica`, consulente, { esito: 'efficace' }))
        .statusCode,
    ).toBe(403);
    // Verifica non efficace ⇒ di nuovo in trattamento.
    res = await chiama('POST', `${t}/nc/${nc.id}/verifica`, responsabile, {
      esito: 'non_efficace',
      nota: 'La temperatura è risalita',
    });
    expect(res.json()).toMatchObject({ stato: 'in_trattamento', esitoVerifica: 'non_efficace' });
    expect((await passa(responsabile, nc.id, 'in_verifica')).json()).toMatchObject({
      esitoVerifica: null,
    });
    // Senza verifica efficace non si chiude, nemmeno con la firma.
    expect(codiceErrore(await passa(responsabile, nc.id, 'chiusa'))).toBe('VERIFICA_NON_EFFICACE');
    res = await chiama('POST', `${t}/nc/${nc.id}/verifica`, responsabile, { esito: 'efficace' });
    expect(res.json()).toMatchObject({
      stato: 'in_verifica',
      esitoVerifica: 'efficace',
      verificataDa: { id: responsabile.id },
    });
    // Senza firma, o con la firma di un altro, non si chiude.
    expect(codiceErrore(await passa(responsabile, nc.id, 'chiusa'))).toBe('FIRMA_OBBLIGATORIA');
    const firma = async (u: Utente, azione = 'chiude') =>
      (
        await chiama('POST', `${t}/firme`, u, {
          entitaTipo: 'non_conformita',
          entitaId: nc.id,
          azione,
          password: 'una-password-lunga-1',
        })
      ).json<{ id: string }>().id;
    const chiudi = (u: Utente, firmaId: string) =>
      chiama('POST', `${t}/nc/${nc.id}/transizioni`, u, { a: 'chiusa', firmaId });
    expect(codiceErrore(await chiudi(responsabile, await firma(consulente)))).toBe(
      'FIRMA_OBBLIGATORIA',
    );
    expect(codiceErrore(await chiudi(responsabile, await firma(responsabile, 'conferma')))).toBe(
      'FIRMA_OBBLIGATORIA',
    );
    const firmaId = await firma(responsabile);
    res = await chiudi(responsabile, firmaId);
    expect(res.json()).toMatchObject({
      stato: 'chiusa',
      chiusaIl: expect.any(String),
      firmaChiusuraId: firmaId,
    });
    expect(res.json<Nc>().permessi).toEqual({ modifica: false, transizioni: [], verifica: false });
    expect(
      (await chiama('PATCH', `${t}/nc/${nc.id}`, responsabile, { causa: 'x' })).statusCode,
    ).toBe(403);
    expect(codiceErrore(await passa(responsabile, nc.id, 'annullata'))).toBe(
      'TRANSIZIONE_NON_VALIDA',
    );

    const { eventi } = (await chiama('GET', `${t}/nc/${nc.id}`, dipendente)).json<{
      eventi: { tipo: string; dati: { a?: string } }[];
    }>();
    expect(eventi.map((e) => (e.tipo === 'stato' ? `stato:${e.dati.a ?? ''}` : e.tipo))).toEqual([
      'creata',
      'modificata',
      'assegnata',
      'modificata',
      'stato:in_trattamento',
      'modificata',
      'stato:in_verifica',
      'modificata',
      'stato:in_trattamento',
      'stato:in_verifica',
      'modificata',
      'stato:chiusa',
    ]);
    const stati = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_id = ${nc.id} and azione = 'stato'`;
    expect(stati).toHaveLength(5);
  });

  it('validazioni e isolamento: sede, gravità e punti di altri; altra azienda', async () => {
    const { t, s1, s2, dipendente, responsabile, amministratore, apri } = await preparazione();
    const ncS2 = (await apri(amministratore, {}, s2)).json<Nc>();
    // Il Dipendente della sede 1 non vede la NC della sede 2.
    expect((await chiama('GET', `${t}/nc/${ncS2.id}`, dipendente)).statusCode).toBe(404);
    expect((await chiama('GET', `${t}/sedi/${s2}/nc`, dipendente)).statusCode).toBe(404);
    expect((await apri(dipendente, {}, s2)).statusCode).toBe(404);
    const elenco = (await chiama('GET', `${t}/sedi/${s1}/nc?stato=attive`, responsabile)).json<{
      nc: Nc[];
    }>();
    expect(elenco.nc).toEqual([]);

    const altra = await preparazione();
    expect((await chiama('GET', `${altra.t}/nc/${ncS2.id}`, altra.amministratore)).statusCode).toBe(
      404,
    );
    expect((await chiama('GET', `${t}/nc/${ncS2.id}`, altra.amministratore)).statusCode).toBe(404);
    const gravitaAltra = (
      await chiama('PUT', `${altra.t}/gravita-nc`, altra.amministratore, {
        gravita: [{ nome: 'Altra', colore: 'rosso' }],
      })
    ).json<{ gravita: { id: string }[] }>().gravita[0]?.id;
    expect(codiceErrore(await apri(dipendente, { gravitaId: gravitaAltra }))).toBe(
      'GRAVITA_NON_VALIDA',
    );
    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'temperatura',
      })
    ).json<{ id: string }>().id;
    const puntoS2 = (
      await chiama('POST', `${t}/sedi/${s2}/punti-controllo`, amministratore, {
        nome: 'Frigo',
        modelloId,
      })
    ).json<{ id: string }>().id;
    expect(codiceErrore(await apri(amministratore, { puntoId: puntoS2 }))).toBe('PUNTO_NON_VALIDO');
    const nc = (await apri(dipendente)).json<Nc>();
    expect(
      codiceErrore(
        await chiama('PATCH', `${t}/nc/${nc.id}`, responsabile, {
          responsabileId: altra.amministratore.id,
        }),
      ),
    ).toBe('RESPONSABILE_NON_VALIDO');
    expect((await apri(dipendente, { titolo: '' })).statusCode).toBe(400);
  });
});

describe('NC automatica da registrazione fuori limite (F-052)', () => {
  it('fuori limite con NC automatica: aperta nella stessa operazione, idempotente; altrimenti nessuna', async () => {
    const { t, s1, amministratore, dipendente } = await preparazione();
    const gravitaId = (
      await chiama('PUT', `${t}/gravita-nc`, amministratore, {
        gravita: [{ nome: 'Maggiore', colore: 'rosso' }],
      })
    ).json<{ gravita: { id: string }[] }>().gravita[0]?.id;
    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'temperatura',
      })
    ).json<{ id: string }>().id;
    const punto = async (nome: string, apreNcAuto: boolean) =>
      (
        await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
          nome,
          modelloId,
          // ESEMPIO – da definire dal consulente HACCP: valori usati solo per provare il meccanismo.
          limiti: { temperatura: { max: 4 } },
          frequenza: { tipo: 'a_evento' },
          apreNcAuto,
          gravitaNcId: gravitaId,
        })
      ).json<{ id: string }>().id;
    const conNc = await punto('Frigo carni', true);
    const senzaNc = await punto('Frigo bibite', false);
    const registra = (puntoId: string, temperatura: number, id = randomUUID()) =>
      chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, {
        id,
        puntoId,
        eseguitaIl: new Date().toISOString(),
        valori: { temperatura },
        ...(temperatura > 4 ? { azioneCorrettiva: 'Prodotto spostato' } : {}),
      });

    const id = randomUUID();
    const res = await registra(conNc, 9, id);
    expect(res.statusCode).toBe(201);
    const { ncId } = res.json<{ ncId: string | null }>();
    expect(ncId).not.toBeNull();
    const dettaglio = (await chiama('GET', `${t}/nc/${ncId ?? ''}`, dipendente)).json<{
      nc: Record<string, unknown>;
      eventi: { tipo: string }[];
    }>();
    expect(dettaglio.nc).toMatchObject({
      origine: 'automatica',
      registrazioneId: id,
      titolo: 'Frigo carni: valore fuori limite',
      descrizione: 'Temperatura: 9 °C (max 4 °C)',
      azioneImmediata: 'Prodotto spostato',
      gravita: { id: gravitaId },
      punto: { id: conNc, nome: 'Frigo carni' },
      stato: 'aperta',
    });
    expect(dettaglio.eventi.map((e) => e.tipo)).toEqual(['creata']);

    // Invio ripetuto (coda offline): stessa NC, nessun doppione.
    const ripetuta = await registra(conNc, 9, id);
    expect(ripetuta.statusCode).toBe(200);
    expect(ripetuta.json()).toMatchObject({ ncId });
    const [n] = await admin<{ n: number }[]>`
      select count(*)::int as n from non_conformita where registrazione_id = ${id}`;
    expect(n?.n).toBe(1);
    const versioni = (await chiama('GET', `${t}/registrazioni/${id}/versioni`, dipendente)).json<{
      nc: { id: string } | null;
    }>();
    expect(versioni.nc?.id).toBe(ncId);

    // Nei limiti, oppure punto senza NC automatica: nessuna NC.
    expect((await registra(conNc, 3)).json()).toMatchObject({ ncId: null });
    expect((await registra(senzaNc, 9)).json()).toMatchObject({
      esito: 'non_conforme',
      ncId: null,
    });
    const [totale] = await admin<{ n: number }[]>`
      select count(*)::int as n from non_conformita nc join sede s on s.id = nc.sede_id
      where s.id = ${s1} and nc.origine = 'automatica'`;
    expect(totale?.n).toBe(1);
  });
});

describe('invii ripetuti e due schede (F-401)', () => {
  it('stesso id: una sola NC anche con invii contemporanei; id altrui rifiutato', async () => {
    const { t, s1, s2, dipendente, responsabile, apri } = await preparazione();
    const id = randomUUID();
    const risposte = await Promise.all([1, 2, 3].map(() => apri(dipendente, { id })));
    expect(risposte.map((r) => r.statusCode)).toEqual([201, 201, 201]);
    expect(new Set(risposte.map((r) => r.json<Nc>().id))).toEqual(new Set([id]));
    const [n] = await admin<{ n: number }[]>`
      select count(*)::int as n from non_conformita where id = ${id}`;
    expect(n?.n).toBe(1);
    // Lo stesso id da un'altra persona o in un'altra sede non restituisce la NC di altri.
    expect(codiceErrore(await apri(responsabile, { id }))).toBe('ID_GIA_USATO');
    expect(codiceErrore(await apri(responsabile, { id }, s2))).toBe('ID_GIA_USATO');
    const elenco = await chiama('GET', `${t}/sedi/${s1}/nc`, dipendente);
    expect(elenco.json<{ nc: Nc[] }>().nc.filter((x) => x.id === id)).toHaveLength(1);
  });

  it('commenti e passaggi di stato ripetuti non si duplicano nello storico', async () => {
    const { t, responsabile, apri, passa } = await preparazione();
    const nc = (await apri(responsabile)).json<Nc>();
    const chiave = randomUUID();
    const commenti = await Promise.all(
      [1, 2, 3].map(() =>
        chiama('POST', `${t}/nc/${nc.id}/commenti`, responsabile, { testo: 'Visto', chiave }),
      ),
    );
    expect(commenti.map((r) => r.statusCode)).toEqual([200, 200, 200]);
    // Senza chiave due commenti uguali restano due (può essere voluto).
    await chiama('POST', `${t}/nc/${nc.id}/commenti`, responsabile, { testo: 'Visto' });

    const passaggi = await Promise.all(
      [1, 2, 3].map(() => passa(responsabile, nc.id, 'in_trattamento')),
    );
    expect(passaggi.map((r) => r.statusCode)).toEqual([200, 200, 200]);
    expect(passaggi.map((r) => r.json<Nc>().stato)).toEqual(Array(3).fill('in_trattamento'));

    const eventi = (await chiama('GET', `${t}/nc/${nc.id}`, responsabile)).json<{
      eventi: { tipo: string; dati: Record<string, unknown> }[];
    }>().eventi;
    expect(eventi.filter((e) => e.tipo === 'commento')).toHaveLength(2);
    expect(eventi.filter((e) => e.tipo === 'stato')).toHaveLength(1);
    const [audit] = await admin<{ n: number }[]>`
      select count(*)::int as n from audit_log where entita_id = ${nc.id} and azione = 'stato'`;
    expect(audit?.n).toBe(1);
  });

  it('due schede: campi diversi si sommano, lo stesso campo cambiato da altri dà 409', async () => {
    const { t, responsabile, apri } = await preparazione();
    const nc = (await apri(responsabile, { descrizione: 'Vecchia' })).json<Nc>();
    const modifica = (dati: object) => chiama('PATCH', `${t}/nc/${nc.id}`, responsabile, dati);
    // Scheda A: la causa.
    expect((await modifica({ causa: 'Usura', prima: { causa: null } })).statusCode).toBe(200);
    // Scheda B (aperta prima): azione correttiva e descrizione, senza toccare la causa.
    const b = await modifica({
      azioneCorrettiva: 'Guarnizione nuova',
      descrizione: 'Nuova',
      prima: { azioneCorrettiva: null, descrizione: 'Vecchia' },
    });
    expect(b.statusCode).toBe(200);
    expect(b.json()).toMatchObject({
      causa: 'Usura',
      azioneCorrettiva: 'Guarnizione nuova',
      descrizione: 'Nuova',
    });
    // Scheda B riscrive la causa che aveva letto vuota: rifiutata, la causa di A resta.
    const conflitto = await modifica({ causa: 'Altro', prima: { causa: null } });
    expect(conflitto.statusCode).toBe(409);
    expect(codiceErrore(conflitto)).toBe('MODIFICATA_NEL_FRATTEMPO');
    const dopo = (await chiama('GET', `${t}/nc/${nc.id}`, responsabile)).json<{
      nc: { causa: string };
    }>();
    expect(dopo.nc.causa).toBe('Usura');
  });
});
