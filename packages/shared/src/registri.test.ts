import { describe, expect, it } from 'vitest';
import {
  conDurate,
  minutiTra,
  schemaCampi,
  schemaValori,
  TEMPLATE_REGISTRO,
  testoValoreLotto,
  type CampoModello,
} from './registri.js';

const campi: CampoModello[] = [
  {
    chiave: 'temperatura',
    etichetta: 'T',
    tipo: 'numero',
    unita: '°C',
    decimali: 1,
    obbligatorio: true,
  },
  { chiave: 'integro', etichetta: 'I', tipo: 'si_no', obbligatorio: true },
  {
    chiave: 'esito',
    etichetta: 'E',
    tipo: 'scelta_singola',
    opzioni: ['A', 'B'],
    obbligatorio: false,
  },
  {
    chiave: 'voci',
    etichetta: 'V',
    tipo: 'scelta_multipla',
    opzioni: ['x', 'y', 'z'],
    obbligatorio: false,
  },
  { chiave: 'note', etichetta: 'N', tipo: 'testo', obbligatorio: false },
  { chiave: 'scadenza', etichetta: 'S', tipo: 'data', obbligatorio: false },
  { chiave: 'foto', etichetta: 'F', tipo: 'foto', obbligatorio: false },
  { chiave: 'firma', etichetta: 'Fi', tipo: 'firma', obbligatorio: false },
];
const UUID = '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f';

describe('modelli di registro (F-026)', () => {
  it('valori validi per ogni tipo di campo', () => {
    const v = {
      temperatura: 3.5,
      integro: true,
      esito: 'B',
      voci: ['x', 'z'],
      note: ' ok ',
      scadenza: '2026-10-15',
      foto: [UUID],
      firma: UUID,
    };
    expect(schemaValori(campi).parse(v)).toEqual({ ...v, note: 'ok' });
    // Facoltativi assenti o null.
    expect(schemaValori(campi).parse({ temperatura: -18, integro: false, note: null })).toEqual({
      temperatura: -18,
      integro: false,
      note: null,
    });
  });

  it.each([
    ['numero come testo', { temperatura: '3,5', integro: true }],
    ['troppi decimali', { temperatura: 3.55, integro: true }],
    ['obbligatorio mancante', { temperatura: 3 }],
    ['sì/no non booleano', { temperatura: 3, integro: 'sì' }],
    ['opzione inesistente', { temperatura: 3, integro: true, esito: 'C' }],
    ['scelta multipla ripetuta', { temperatura: 3, integro: true, voci: ['x', 'x'] }],
    ['data non valida', { temperatura: 3, integro: true, scadenza: '15/10/2026' }],
    ['foto non uuid', { temperatura: 3, integro: true, foto: ['a'] }],
    ['firma non uuid', { temperatura: 3, integro: true, firma: 'x' }],
    ['campo sconosciuto', { temperatura: 3, integro: true, altro: 1 }],
  ])('%s ⇒ rifiutato', (_, valori) => {
    expect(schemaValori(campi).safeParse(valori).success).toBe(false);
  });

  it('definizione dei campi: chiavi valide e uniche, opzioni per le scelte', () => {
    expect(schemaCampi.safeParse(campi).success).toBe(true);
    expect(schemaCampi.safeParse([...campi, campi[0]]).success).toBe(false);
    expect(schemaCampi.safeParse([{ ...campi[0], chiave: 'Temperatura' }]).success).toBe(false);
    expect(
      schemaCampi.safeParse([
        { chiave: 's', etichetta: 'S', tipo: 'scelta_singola', opzioni: ['A'], obbligatorio: true },
      ]).success,
    ).toBe(false);
    expect(schemaCampi.safeParse([]).success).toBe(false);
  });

  it('i template di sistema sono validi e senza limiti o frequenze', () => {
    for (const t of TEMPLATE_REGISTRO) {
      expect(schemaCampi.safeParse(t.campi).success).toBe(true);
      const testo = JSON.stringify(t);
      for (const vietato of ['min', 'max', 'limite', 'soglia', 'frequenza']) {
        expect(testo).not.toContain(`"${vietato}`);
      }
    }
  });

  it('ricevimento merci (F-040): fornitore, prodotto, lotto, scadenza, checklist, foto del DDT', () => {
    const r = TEMPLATE_REGISTRO.find((t) => t.codice === 'ricevimento');
    expect(r?.campi.map((c) => [c.chiave, c.tipo, c.obbligatorio])).toEqual([
      ['fornitore', 'fornitore', true],
      ['prodotto', 'testo', true],
      ['lotto', 'testo', false],
      ['scadenza_prodotto', 'data', false],
      ['temperatura_arrivo', 'numero', false],
      ['imballo_integro', 'si_no', true],
      ['etichetta_presente', 'si_no', true],
      ['ddt_presente', 'si_no', true],
      ['note', 'testo', false],
      ['foto', 'foto', false],
    ]);
  });

  it('scadenze prodotti (F-043): esito per area ed elenco dei prodotti eliminati, senza limiti', () => {
    const r = TEMPLATE_REGISTRO.find((t) => t.codice === 'scadenze');
    expect(r?.campi.map((c) => [c.chiave, c.tipo, c.obbligatorio])).toEqual([
      ['esito', 'scelta_singola', true],
      ['prodotti_eliminati', 'testo', false],
      ['note', 'testo', false],
      ['foto', 'foto', false],
    ]);
    expect(r?.limitiStrutturali).toBeUndefined();
    expect(r?.ncAutomatica).toBeUndefined();
  });

  it('oli di frittura (F-044): tipo di controllo, valore facoltativo, cambio olio, nessuna soglia', () => {
    const r = TEMPLATE_REGISTRO.find((t) => t.codice === 'olio');
    expect(r?.campi.map((c) => [c.chiave, c.tipo, c.obbligatorio])).toEqual([
      ['tipo_controllo', 'scelta_singola', true],
      ['valore', 'numero', false],
      ['cambio_olio', 'si_no', true],
      ['note', 'testo', false],
    ]);
    expect(r?.limitiStrutturali).toBeUndefined();
  });

  it('cottura e raffreddamento (F-045): orari e temperature di inizio e fine, durata calcolata', () => {
    const r = TEMPLATE_REGISTRO.find((t) => t.codice === 'cottura_raffreddamento');
    expect(r?.campi.map((c) => [c.chiave, c.tipo, c.obbligatorio])).toEqual([
      ['processo', 'scelta_singola', true],
      ['prodotto', 'testo', true],
      ['ora_inizio', 'ora', true],
      ['temperatura_inizio', 'numero', false],
      ['ora_fine', 'ora', true],
      ['temperatura_fine', 'numero', false],
      ['durata', 'durata', false],
      ['note', 'testo', false],
    ]);
  });

  it('controlli acqua (F-046): prelievo, laboratorio, esito, referto allegato, nessun parametro', () => {
    const r = TEMPLATE_REGISTRO.find((t) => t.codice === 'acqua');
    expect(r?.campi.map((c) => [c.chiave, c.tipo, c.obbligatorio])).toEqual([
      ['data_prelievo', 'data', true],
      ['laboratorio', 'testo', false],
      ['esito', 'scelta_singola', true],
      ['referto', 'allegato', false],
      ['note', 'testo', false],
    ]);
    expect(r?.limitiStrutturali).toEqual({ esito: { ammessi: ['Conforme'] } });
    const schema = schemaValori(r?.campi ?? []);
    expect(
      schema.safeParse({ data_prelievo: '2026-09-30', esito: 'Conforme', referto: ['x'] }).success,
    ).toBe(false);
  });
});

describe('template a evento (F-223)', () => {
  const template = (codice: string) => TEMPLATE_REGISTRO.find((t) => t.codice === codice);

  it('scongelamento, mantenimento e trasporto: durata calcolata, temperature facoltative, lotto', () => {
    expect(template('scongelamento')?.campi.map((c) => [c.chiave, c.tipo, c.obbligatorio])).toEqual(
      [
        ['prodotto', 'testo', true],
        ['lotto_origine', 'lotto', false],
        ['metodo', 'scelta_singola', false],
        ['apparecchio', 'testo', false],
        ['inizio', 'data_ora', true],
        ['temperatura_inizio', 'numero', false],
        ['fine', 'data_ora', true],
        ['temperatura_fine', 'numero', false],
        ['durata', 'durata', false],
        ['note', 'testo', false],
      ],
    );
    expect(template('mantenimento')?.campi.map((c) => [c.chiave, c.tipo, c.obbligatorio])).toEqual([
      ['modalita', 'scelta_singola', true],
      ['prodotto', 'testo', true],
      ['lotto_origine', 'lotto', false],
      ['apparecchio', 'testo', false],
      ['inizio', 'data_ora', true],
      ['temperatura_inizio', 'numero', false],
      ['fine', 'data_ora', true],
      ['temperatura_fine', 'numero', false],
      ['durata', 'durata', false],
      ['residuo', 'testo', false],
      ['note', 'testo', false],
    ]);
    expect(template('trasporto')?.campi.map((c) => [c.chiave, c.tipo, c.obbligatorio])).toEqual([
      ['prodotto', 'testo', true],
      ['lotto_origine', 'lotto', false],
      ['mezzo', 'testo', false],
      ['destinazione', 'testo', false],
      ['partenza', 'data_ora', true],
      ['temperatura_partenza', 'numero', false],
      ['arrivo', 'data_ora', true],
      ['temperatura_arrivo', 'numero', false],
      ['durata', 'durata', false],
      ['mezzo_pulito', 'si_no', false],
      ['note', 'testo', false],
    ]);
    for (const codice of ['scongelamento', 'mantenimento', 'trasporto']) {
      const t = template(codice);
      expect(t?.tipo).toBe(codice);
      // Nessun limite strutturale né NC automatica: tutto lo decide il consulente sul punto.
      expect(t?.limitiStrutturali).toBeUndefined();
      expect(t?.ncAutomatica).toBeUndefined();
    }
  });

  it('durata dal trasporto oltre la mezzanotte; senza temperature i valori sono validi', () => {
    const campi = template('trasporto')?.campi ?? [];
    const valori = { prodotto: 'Teglie', partenza: '2026-12-10T23:30', arrivo: '2026-12-11T00:15' };
    expect(schemaValori(campi).safeParse(valori).success).toBe(true);
    expect(conDurate(campi, valori)).toMatchObject({ durata: 45 });
    expect(schemaValori(campi).safeParse({ ...valori, arrivo: '2026-12-10T23:00' }).success).toBe(
      false,
    );
  });

  it('valore lotto: id e origine validi, testo leggibile', () => {
    const campi: CampoModello[] = [
      { chiave: 'l', etichetta: 'Lotto', tipo: 'lotto', obbligatorio: true },
    ];
    const schema = schemaValori(campi);
    const id = '8a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
    expect(
      schema.safeParse({ l: { id, origine: 'lotto', codice: 'L1', nome: 'Salmone' } }).success,
    ).toBe(true);
    expect(schema.safeParse({ l: { id, origine: 'ricetta', codice: '', nome: '' } }).success).toBe(
      false,
    );
    expect(
      schema.safeParse({ l: { id: 'x', origine: 'lotto', codice: '', nome: '' } }).success,
    ).toBe(false);
    expect(schema.safeParse({ l: 'L1' }).success).toBe(false);
    expect(schema.safeParse({}).success).toBe(false);
    expect(testoValoreLotto({ id, origine: 'lotto', codice: 'L1', nome: 'Salmone' })).toBe(
      'Lotto L1 – Salmone',
    );
    expect(testoValoreLotto({ id, origine: 'preparazione', codice: '20261210-1', nome: '' })).toBe(
      'Preparazione 20261210-1',
    );
    expect(testoValoreLotto('L1')).toBeNull();
  });
});

describe('durata calcolata (F-045)', () => {
  const campi: CampoModello[] = [
    { chiave: 'inizio', etichetta: 'Inizio', tipo: 'ora', obbligatorio: true },
    { chiave: 'fine', etichetta: 'Fine', tipo: 'ora', obbligatorio: true },
    {
      chiave: 'durata',
      etichetta: 'Durata',
      tipo: 'durata',
      da: 'inizio',
      a: 'fine',
      obbligatorio: true,
    },
  ];

  it('minuti tra due orari, anche oltre la mezzanotte', () => {
    expect(minutiTra('12:00', '13:30')).toBe(90);
    expect(minutiTra('08:15', '08:15')).toBe(0);
    expect(minutiTra('22:30', '01:00')).toBe(150);
    expect(minutiTra('24:00', '01:00')).toBeNull();
    expect(minutiTra('12:00', undefined)).toBeNull();
  });

  it('la durata la calcola il sistema: ignorata se inviata, assente senza entrambi gli orari', () => {
    expect(conDurate(campi, { inizio: '10:00', fine: '10:45', durata: 999 })).toEqual({
      inizio: '10:00',
      fine: '10:45',
      durata: 45,
    });
    expect(conDurate(campi, { inizio: '10:00', durata: 5 })).toEqual({ inizio: '10:00' });
    // Anche se "obbligatoria", nei valori la durata non si digita: obbligatori sono gli orari.
    const schema = schemaValori(campi);
    expect(schema.safeParse({ inizio: '10:00', fine: '11:00' }).success).toBe(true);
    expect(schema.safeParse({ inizio: '10:00' }).success).toBe(false);
    expect(schema.safeParse({ inizio: '25:00', fine: '11:00' }).success).toBe(false);
  });

  it('una durata deve collegare due campi ora esistenti', () => {
    expect(schemaCampi.safeParse(campi).success).toBe(true);
    const [inizio, , durata] = campi;
    expect(schemaCampi.safeParse([inizio, durata]).success).toBe(false);
    expect(
      schemaCampi.safeParse([
        inizio,
        { chiave: 'fine', etichetta: 'Fine', tipo: 'testo', obbligatorio: true },
        durata,
      ]).success,
    ).toBe(false);
  });

  it('data e ora (F-147): durate oltre le 24 ore, fine dopo l’inizio', () => {
    expect(minutiTra('2026-09-30T10:00', '2026-10-01T12:30')).toBe(1590);
    expect(minutiTra('2026-09-30T10:00', '2026-09-30T09:00')).toBeNull();
    expect(minutiTra('2026-09-01T10:00', '2026-10-15T10:00')).toBeNull();
    const conDate: CampoModello[] = [
      { chiave: 'inizio', etichetta: 'Inizio', tipo: 'data_ora', obbligatorio: true },
      { chiave: 'fine', etichetta: 'Fine', tipo: 'data_ora', obbligatorio: true },
      {
        chiave: 'durata',
        etichetta: 'Durata',
        tipo: 'durata',
        da: 'inizio',
        a: 'fine',
        obbligatorio: false,
      },
    ];
    expect(schemaCampi.safeParse(conDate).success).toBe(true);
    const schema = schemaValori(conDate);
    expect(schema.safeParse({ inizio: '2026-09-30T10:00', fine: '2026-10-01T10:00' }).success).toBe(
      true,
    );
    expect(schema.safeParse({ inizio: '2026-09-30T10:00', fine: '2026-09-29T10:00' }).success).toBe(
      false,
    );
    expect(schema.safeParse({ inizio: '2026-09-30 10:00', fine: '2026-10-01T10:00' }).success).toBe(
      false,
    );
    // Una durata tra un orario e una data e ora non è valida.
    const [inizio, , durata] = conDate;
    expect(
      schemaCampi.safeParse([
        inizio,
        { chiave: 'fine', etichetta: 'Fine', tipo: 'ora', obbligatorio: true },
        durata,
      ]).success,
    ).toBe(false);
    const t = TEMPLATE_REGISTRO.find((x) => x.codice === 'abbattimento');
    expect(t?.campi.find((c) => c.chiave === 'durata')).toMatchObject({ da: 'inizio', a: 'fine' });
    expect(t?.limitiStrutturali).toBeUndefined();
  });
});
