import { describe, expect, it } from 'vitest';
import { it as testi } from '../i18n/it.js';
import { ErroreApi, mappaErrore, ritentabile, type ChiaveErrore } from './errori.js';

const errore = (stato: number, codice = 'X', dettagli?: unknown) =>
  new ErroreApi(stato, codice, 'messaggio del server', dettagli);

describe('mappaErrore', () => {
  it.each<[string, ErroreApi, 'accesso' | 'messaggio', ChiaveErrore]>([
    ['rete assente', errore(0, 'RETE'), 'messaggio', 'rete'],
    ['sessione assente', errore(401, 'NON_AUTENTICATO'), 'accesso', 'nonAutenticato'],
    ['401 senza codice noto', errore(401, 'SCONOSCIUTO'), 'accesso', 'nonAutenticato'],
    ['credenziali errate', errore(401, 'CREDENZIALI_NON_VALIDE'), 'messaggio', 'credenziali'],
    ['permesso negato', errore(403, 'PERMESSO_NEGATO'), 'messaggio', 'permessoNegato'],
    ['tenant sospeso', errore(403, 'TENANT_SOSPESO'), 'messaggio', 'tenantSospeso'],
    ['header anti-CSRF mancante', errore(403, 'CSRF'), 'messaggio', 'generico'],
    ['non trovato', errore(404, 'NON_TROVATO'), 'messaggio', 'nonTrovato'],
    ['validazione', errore(400, 'VALIDAZIONE'), 'messaggio', 'validazione'],
    ['richiesta malformata', errore(400, 'RICHIESTA_NON_VALIDA'), 'messaggio', 'validazione'],
    ['regola di dominio', errore(422, 'REGOLA'), 'messaggio', 'regola'],
    [
      'email già registrata',
      errore(409, 'EMAIL_GIA_REGISTRATA'),
      'messaggio',
      'emailGiaRegistrata',
    ],
    ['conflitto', errore(409, 'CONFLITTO'), 'messaggio', 'conflitto'],
    ['rate limit', errore(429, 'TROPPE_RICHIESTE'), 'messaggio', 'troppeRichieste'],
    ['limite di accesso (F-082)', errore(429, 'TROPPI_TENTATIVI'), 'messaggio', 'troppeRichieste'],
    ['account bloccato (F-082)', errore(429, 'ACCOUNT_BLOCCATO'), 'messaggio', 'troppeRichieste'],
    ['file infetto (F-100)', errore(422, 'FILE_INFETTO'), 'messaggio', 'fileInfetto'],
    ['codice via email errato', errore(400, 'CODICE_NON_VALIDO'), 'messaggio', 'codiceNonValido'],
    ['codice via email scaduto', errore(400, 'CODICE_SCADUTO'), 'messaggio', 'codiceScaduto'],
    // Collaudo M-11: messaggi che dicono cosa correggere.
    [
      'codice di abbinamento del tablet errato',
      errore(422, 'CODICE_NON_VALIDO'),
      'messaggio',
      'codiceAbbinamento',
    ],
    [
      'fine accesso Auditor vicina',
      errore(422, 'SCADENZA_NON_VALIDA'),
      'messaggio',
      'fineAccessoVicina',
    ],
    [
      'tipo di file non ammesso',
      errore(400, 'TIPO_NON_AMMESSO', { ammessi: ['application/pdf'] }),
      'messaggio',
      'tipoFileNonAmmesso',
    ],
    ['file troppo grande', errore(400, 'FILE_TROPPO_GRANDE'), 'messaggio', 'fileTroppoGrande'],
    ['sfida del codice scaduta', errore(401, 'SFIDA_NON_VALIDA'), 'messaggio', 'sfidaNonValida'],
    ['errore interno', errore(500, 'ERRORE_INTERNO'), 'messaggio', 'server'],
    ['gateway', errore(502), 'messaggio', 'server'],
    ['altro 4xx', errore(418), 'messaggio', 'generico'],
  ])('%s', (_caso, e, azione, chiave) => {
    expect(mappaErrore(e)).toMatchObject({ azione, chiave });
  });

  it('gli errori estranei all’API diventano un messaggio generico', () => {
    expect(mappaErrore(new Error('boom'))).toEqual({ azione: 'messaggio', chiave: 'generico' });
    expect(mappaErrore('stringa')).toEqual({ azione: 'messaggio', chiave: 'generico' });
  });

  it('riporta gli errori per campo della validazione, ignorando i dettagli malformati', () => {
    const campi = { email: ['Email non valida'], password: ['Troppo corta'] };
    expect(mappaErrore(errore(400, 'VALIDAZIONE', campi)).campi).toEqual(campi);
    expect(mappaErrore(errore(400, 'VALIDAZIONE', { email: ['ok'], x: 3, y: [1] })).campi).toEqual({
      email: ['ok'],
    });
    expect(mappaErrore(errore(400, 'VALIDAZIONE', ['a'])).campi).toBeUndefined();
    expect(mappaErrore(errore(400, 'VALIDAZIONE', { x: 1 }))).not.toHaveProperty('campi');
  });

  it('F-400: il motivo vero del server al posto del testo generico', () => {
    // 422 senza messaggio dedicato: il motivo scritto dal server (es. file non valido).
    expect(
      mappaErrore(new ErroreApi(422, 'FILE_NON_VALIDO', 'Il file non è un’immagine valida')),
    ).toMatchObject({ chiave: 'regola', dettaglio: 'Il file non è un’immagine valida' });
    // 400 di validazione: i motivi dei campi, senza ripetizioni.
    expect(
      mappaErrore(
        errore(400, 'VALIDAZIONE', {
          valori: ['La fine deve essere dopo l’inizio (al massimo 31 giorni)'],
          altro: ['La fine deve essere dopo l’inizio (al massimo 31 giorni)'],
        }),
      ),
    ).toMatchObject({
      chiave: 'validazione',
      dettaglio: 'La fine deve essere dopo l’inizio (al massimo 31 giorni)',
    });
    // Messaggi tecnici in inglese o generici: niente dettaglio.
    expect(
      mappaErrore(
        errore(400, 'VALIDAZIONE', { quantita: ['Too small: expected number to be >0'] }),
      ),
    ).not.toHaveProperty('dettaglio');
    expect(
      mappaErrore(new ErroreApi(422, 'SCONOSCIUTO', 'Unprocessable Entity')),
    ).not.toHaveProperty('dettaglio');
    expect(
      mappaErrore(new ErroreApi(400, 'RICHIESTA_NON_VALIDA', 'Richiesta non valida')),
    ).not.toHaveProperty('dettaglio');
  });

  it('ogni chiave ha un testo in italiano', () => {
    for (const testo of Object.values(testi.errori)) {
      expect(testo.length).toBeGreaterThan(10);
    }
  });
});

describe('ritentabile', () => {
  it('solo rete assente ed errori del server', () => {
    expect(ritentabile(errore(0))).toBe(true);
    expect(ritentabile(errore(503))).toBe(true);
    for (const stato of [400, 401, 403, 404, 409, 422, 429]) {
      expect(ritentabile(errore(stato))).toBe(false);
    }
    expect(ritentabile(new Error('x'))).toBe(false);
  });
});
