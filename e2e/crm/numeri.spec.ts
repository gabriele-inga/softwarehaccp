/**
 * Funzione 2, i numeri dell'elenco (piano delle prove, §2 ed E2): atteso scritto a mano, calcolo
 * indipendente e servizio devono coincidere. Quello che la pagina mostra lo prova `elenco.spec.ts`.
 */
import { readFileSync } from 'node:fs';
import { entra } from './aiuti.js';
import { ATTESE_DA_RICHIAMARE, ATTESE_IN_SCADENZA, ATTESI, type AttesoAzienda } from './attesi.js';
import {
  aspettaIlCalcolo,
  cercaAziende,
  inOrdine,
  misureIndipendenti,
  NOMI_ESEMPIO,
  rigaAttesa,
  rigaMostrata,
  tutteLeAziende,
  type FiltriElenco,
} from './elenco.js';
import { expect, test } from './fixture.js';
import { calcola, giorniFa, giornoRoma, type Grezzi, type Misure } from './verifica/calcolo.js';

/** Il calcolo indipendente nella forma della tabella scritta a mano: giorni fa, non date. */
function comeAtteso(m: Misure, oggi: string): AttesoAzienda {
  const fa = (giorno: string | null): number | null => (giorno ? giorniFa(giorno, oggi) : null);
  return {
    ragioneSociale: m.ragioneSociale,
    stato: m.stato as AttesoAzienda['stato'],
    piano: m.piano as AttesoAzienda['piano'],
    iscrittaGiorniFa: m.eta,
    sediAttive: m.sediAttive,
    comuni: [...m.comuni].sort(),
    utentiTotali: m.utentiTotali,
    ultimoAccessoGiorniFa: fa(m.ultimoAccesso),
    ultimaOperazioneGiorniFa: fa(m.ultimaOperazione),
    utentiAttivi7: m.utentiAttivi7,
    utentiAttivi30: m.utentiAttivi30,
    operazioni7: m.operazioni7,
    operazioni30: m.operazioni30,
    perTipo7: m.perTipo7,
    perTipo30: m.perTipo30,
    passi: {
      sede: fa(m.passoSede),
      invito: fa(m.passoInvito),
      giro: fa(m.passoGiro),
      registrazione: fa(m.passoRegistrazione),
    },
    spazioByte: m.spazioByte,
    indicatore: m.indicatore,
    regola: m.regola,
    fineProvaTraGiorni: m.fineProva === null ? null : 0 - giorniFa(m.fineProva, oggi),
    inScadenza: m.inScadenza,
    daRichiamare: m.daRichiamare,
  };
}

test('E2: atteso a mano, calcolo indipendente e servizio danno gli stessi numeri', async ({
  page,
  operatori,
  operatoreDiProcesso,
}, info) => {
  await entra(page, operatori, operatoreDiProcesso);
  await aspettaIlCalcolo(page);
  const { aziende, calcolatoIl } = await tutteLeAziende(page);
  const adesso = new Date(calcolatoIl ?? '');
  const misure = [...(await misureIndipendenti(adesso)).values()].filter((m) =>
    NOMI_ESEMPIO.includes(m.ragioneSociale),
  );
  expect(misure.map((m) => m.ragioneSociale).sort()).toEqual([...NOMI_ESEMPIO].sort());

  // Servizio = calcolo indipendente, colonna per colonna.
  const perNome = (a: { ragioneSociale: string }, b: { ragioneSociale: string }): number =>
    a.ragioneSociale < b.ragioneSociale ? -1 : 1;
  const mostrate = aziende.filter((a) => NOMI_ESEMPIO.includes(a.ragioneSociale));
  expect(mostrate.map(rigaMostrata).sort(perNome)).toEqual(
    misure.map((m) => rigaAttesa(m, adesso)).sort(perNome),
  );

  // Calcolo indipendente = tabella a mano, se tra caricamento e calcolo non è passata mezzanotte.
  const oggi = giornoRoma(adesso);
  const calcolati = misure.map((m) => comeAtteso(m, oggi));
  const spostamento =
    (calcolati.find((c) => c.ragioneSociale === ATTESI[0]?.ragioneSociale)?.iscrittaGiorniFa ?? 0) -
    (ATTESI[0]?.iscrittaGiorniFa ?? 0);
  if (spostamento === 1) {
    info.annotations.push({
      type: 'mezzanotte',
      description: 'Passata tra caricamento e calcolo: tabella a mano non confrontata',
    });
  } else {
    const conNumeri = ATTESI.map((a) => a.ragioneSociale);
    expect(calcolati.filter((c) => conNumeri.includes(c.ragioneSociale)).sort(perNome)).toEqual(
      ATTESI.map((a) => ({ ...a, comuni: [...a.comuni].sort() })).sort(perNome),
    );
  }
});

test('Regole che valgono per ogni azienda dell’elenco', async ({
  page,
  operatori,
  operatoreDiProcesso,
}) => {
  await entra(page, operatori, operatoreDiProcesso);
  await aspettaIlCalcolo(page);
  const { aziende, calcolatoIl } = await tutteLeAziende(page);
  const giorno = giornoRoma(new Date(calcolatoIl ?? ''));
  const sbagliate = aziende.filter((a) => {
    const chiusa = a.stato === 'sospeso' || a.stato === 'disdetto';
    const fermaDa = a.ultimoAccesso ? giorniFa(a.ultimoAccesso, giorno) : null;
    return (
      a.utentiAttivi7 > a.utentiAttivi30 ||
      Math.min(a.utentiAttivi7, a.operazioni7, a.sediAttive) < 0 ||
      (a.indicatore === null) !== chiusa ||
      (a.indicatore === 'buono' && (fermaDa === null || fermaDa >= 7))
    );
  });
  expect(sbagliate).toEqual([]);
  // La Trattoria della demo c'è, anche se le altre prove ci scrivono sopra.
  expect(aziende.map((a) => a.ragioneSociale)).toContain('Trattoria da Esempio S.r.l.');
});

test('E3, E5, E6, E7: filtri, viste e ordine del servizio', async ({
  page,
  operatori,
  operatoreDiProcesso,
}) => {
  await entra(page, operatori, operatoreDiProcesso);
  const adesso = await aspettaIlCalcolo(page);
  const misure = [...(await misureIndipendenti(adesso)).values()].filter((m) =>
    NOMI_ESEMPIO.includes(m.ragioneSociale),
  );
  const tutte = await tutteLeAziende(page);
  const etichetta = (nome: string): string => {
    const id = tutte.aziende.flatMap((a) => a.etichette).find((e) => e.nome === nome)?.id;
    if (!id) throw new Error(`etichetta «${nome}» non trovata`);
    return id;
  };
  // Con questa etichetta si vedono solo le aziende di esempio: le altre prove non disturbano.
  const collaudo = etichetta('Collaudo (esempio)');
  const nomi = async (filtri: FiltriElenco): Promise<string[]> => {
    const r = await cercaAziende(page, { etichetta: collaudo, perPagina: 100, ...filtri });
    expect(r.totale, 'totale = righe').toBe(r.aziende.length);
    return r.aziende.map((a) => a.ragioneSociale);
  };
  const attesi = (vale: (m: Misure) => boolean): string[] =>
    misure
      .filter(vale)
      .map((m) => m.ragioneSociale)
      .sort();

  expect((await nomi({})).sort()).toEqual([...NOMI_ESEMPIO].sort());
  expect(await nomi({ etichetta: etichetta('Catena (esempio)') })).toEqual([
    'Gruppo Tre Sedi (esempio) S.p.A.',
  ]);
  for (const stato of ['prova', 'attivo', 'sospeso', 'disdetto']) {
    const trovati = await nomi({ stato });
    expect(trovati.length, stato).toBeGreaterThan(0);
    expect(trovati.sort(), stato).toEqual(attesi((m) => m.stato === stato));
  }
  for (const piano of ['base', 'pro', 'enterprise']) {
    expect((await nomi({ piano })).sort(), piano).toEqual(attesi((m) => m.piano === piano));
  }
  for (const indicatore of ['buono', 'da_seguire', 'a_rischio', 'non_valutato']) {
    expect((await nomi({ indicatore })).sort(), indicatore).toEqual(
      attesi((m) => (m.indicatore ?? 'non_valutato') === indicatore),
    );
  }
  // Combinati, scritti a mano.
  expect(await nomi({ stato: 'prova', piano: 'base', indicatore: 'a_rischio' })).toEqual([
    'Locanda Mai Entrata (esempio)',
  ]);
  expect(await nomi({ stato: 'attivo', piano: 'pro', indicatore: 'da_seguire' })).toEqual([
    'Mensa Solo Lettura (esempio)',
  ]);
  expect(await nomi({ stato: 'sospeso', piano: 'base' })).toEqual([]);

  expect(await nomi({ vista: 'in_scadenza' })).toEqual(ATTESE_IN_SCADENZA);
  expect(await nomi({ vista: 'da_richiamare' })).toEqual(ATTESE_DA_RICHIAMARE);
  // I conteggi delle viste non dipendono da ricerca, filtri né vista scelta.
  const r = await cercaAziende(page, { cerca: 'gelateria', vista: 'da_richiamare' });
  expect(r.conteggi).toEqual(tutte.conteggi);
  expect(tutte.conteggi.tutte).toBe(tutte.totale);

  for (const direzione of ['asc', 'desc'] as const) {
    expect(await nomi({ ordina: 'iscrizione', direzione }), direzione).toEqual(
      inOrdine(misure, 'iscrittaIl', direzione),
    );
    expect(await nomi({ ordina: 'ultimo_accesso', direzione }), direzione).toEqual(
      inOrdine(misure, 'ultimoAccesso', direzione),
    );
  }
});

test('E4: la ricerca del servizio non distingue maiuscole né accenti', async ({
  page,
  operatori,
  operatoreDiProcesso,
}) => {
  await entra(page, operatori, operatoreDiProcesso);
  await aspettaIlCalcolo(page);
  const { aziende } = await tutteLeAziende(page);
  const etichetta = aziende
    .flatMap((a) => a.etichette)
    .find((e) => e.nome === 'Collaudo (esempio)')?.id;
  const ancora = 'L\'Òstería dell\'Àncora & Figli — "Da Zoë" (esempio)';
  const tuttobene = 'Osteria Tuttobene (esempio) S.r.l.';
  const piva = aziende.find((a) => a.ragioneSociale === ancora)?.piva ?? '';
  expect(piva).toMatch(/^\d{11}$/);

  const attesi: [string, string[]][] = [
    ['osteria', [ancora, tuttobene]],
    ['OSTERIA', [ancora, tuttobene]],
    ['Òstería', [ancora, tuttobene]],
    ['O\u0300steri\u0301a', [ancora, tuttobene]],
    ['  ancora  ', [ancora]],
    ["l'osteria", [ancora]],
    ['l’osteria', [ancora]],
    ['& figli — "da zoe"', [ancora]],
    ["sant'esempio", [ancora]],
    ['SANT’ESEMPIO D’ADDA', [ancora]],
    [piva, [ancora]],
    [
      'borgo inventato',
      [tuttobene, 'Ristorante Sospeso (esempio)', 'Gruppo Tre Sedi (esempio) S.p.A.'],
    ],
    ['<b>bar</b>', ['<b>Bar</b> Tag; "Virgolette" (esempio)']],
    ['=somma(1;2)', ['=SOMMA(1;2) Bar Formula (esempio)']],
    ['%', []],
    ['_', []],
    ['\\', []],
    ['nessuna azienda si chiama così', []],
    // Dipendenti e loro email non si cercano: l'elenco parla solo di aziende.
    ['zzsegnaposto', []],
    ['@crm.example', []],
  ];
  for (const [cerca, nomi] of attesi) {
    const r = await cercaAziende(page, { cerca, etichetta, perPagina: 100 });
    expect(r.aziende.map((a) => a.ragioneSociale).sort(), `«${cerca}»`).toEqual([...nomi].sort());
    expect(r.totale, `«${cerca}»`).toBe(nomi.length);
  }
});

// ── Il calcolo indipendente, senza CRM ──

test('Il calcolo indipendente non usa niente del CRM', () => {
  const testo = readFileSync(new URL('./verifica/calcolo.ts', import.meta.url), 'utf8');
  const importati = [...testo.matchAll(/\b(?:from|import|import\()\s*['"]([^'"]+)['"]/g)].map(
    (m) => m[1],
  );
  expect(importati).toEqual(['postgres']);
});

/** Un'azienda sola con un utente e le operazioni date, per provare i giorni. */
function unaAzienda(iscritta: string, operazioni: string[]): Grezzi {
  const creato = new Date(iscritta);
  return {
    tenant: [
      {
        id: 'a',
        ragione_sociale: 'Prova (esempio)',
        stato: 'attivo',
        piano: 'base',
        creato_il: creato,
      },
    ],
    sede: [],
    membership: [
      {
        tenant_id: 'a',
        utente_id: 'u',
        ruolo: 'admin',
        stato: 'attivo',
        valido_dal: creato,
        valido_al: null,
      },
    ],
    utente: [{ id: 'u', stato: 'attivo', giro_iniziale_il: null }],
    invito: [],
    accessi: [],
    audit: operazioni.map((il) => ({
      tenant_id: 'a',
      utente_id: 'u',
      attore: 'utente',
      azione: 'crea',
      entita_tipo: 'registrazione',
      il: new Date(il),
    })),
    file: [],
    fineProva: [],
  };
}

for (const [caso, adesso, primaDentro, ultimaFuori, eta] of [
  // 28/03/2027 dura 23 ore: la finestra di 7 giorni comincia il 22, con l'ora solare.
  ['ora legale', '2027-03-28T21:30:00Z', '2027-03-21T23:00:00Z', '2027-03-21T22:59:59.999Z', 28],
  // 31/10/2027 dura 25 ore: la finestra comincia il 25, con l'ora legale.
  ['ora solare', '2027-10-31T22:30:00Z', '2027-10-24T22:00:00Z', '2027-10-24T21:59:59.999Z', 30],
] as const) {
  test(`Calcolo indipendente nel giorno del cambio dell’ora: ${caso}`, () => {
    const inizio = caso === 'ora legale' ? '2027-02-28T12:00:00Z' : '2027-10-01T12:00:00Z';
    const m = calcola(unaAzienda(inizio, [primaDentro, ultimaFuori]), new Date(adesso)).get('a');
    expect(m).toMatchObject({ operazioni7: 1, operazioni30: 2, utentiAttivi7: 1, eta });
    expect(giorniFa(m?.ultimoAccesso ?? '', giornoRoma(new Date(adesso)))).toBe(6);
  });
}
