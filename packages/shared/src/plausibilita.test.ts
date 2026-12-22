/** F-400 (collaudo B-01, B-02): valori impossibili e insoliti prima del salvataggio. */
import { describe, expect, it } from 'vitest';
import { controllaPlausibilita, dataLontana } from './plausibilita.js';
import { schemaValori, type CampoModello } from './registri.js';

const oggi = '2026-12-22';
const temperatura: CampoModello = {
  chiave: 't',
  etichetta: 'Temperatura',
  tipo: 'numero',
  unita: '°C',
  decimali: 1,
  obbligatorio: true,
};
const polari: CampoModello = {
  chiave: 'p',
  etichetta: 'Composti polari',
  tipo: 'numero',
  unita: '% composti polari',
  decimali: 1,
  obbligatorio: true,
};

describe('controllaPlausibilita', () => {
  it('sotto lo zero assoluto e percentuali fuori da 0–100: impossibili', () => {
    expect(controllaPlausibilita([temperatura], { t: -273.2 }, { oggi })).toEqual([
      { campo: 't', gravita: 'impossibile', motivo: 'zeroAssoluto' },
    ]);
    expect(controllaPlausibilita([polari], { p: 250 }, { oggi })).toEqual([
      { campo: 'p', gravita: 'impossibile', motivo: 'percentuale' },
    ]);
    expect(controllaPlausibilita([polari], { p: -12 }, { oggi })).toHaveLength(1);
    expect(controllaPlausibilita([polari], { p: 24 }, { oggi })).toEqual([]);
  });
  it('temperatura insolita per il tipo di registro (−40 °C in un frigo, 999 °C)', () => {
    expect(
      controllaPlausibilita([temperatura], { t: -40 }, { oggi, template: 'temperatura' }),
    ).toMatchObject([{ campo: 't', gravita: 'insolito', motivo: 'intervallo' }]);
    expect(
      controllaPlausibilita([temperatura], { t: 3 }, { oggi, template: 'temperatura' }),
    ).toEqual([]);
    expect(
      controllaPlausibilita([temperatura], { t: 999 }, { oggi, template: 'abbattimento' }),
    ).toHaveLength(1);
    // Registro personalizzato: un forno a 180 °C è normale.
    expect(controllaPlausibilita([temperatura], { t: 180 }, { oggi })).toEqual([]);
  });
  it('date molto lontane da oggi e fine prima dell’inizio con i soli orari', () => {
    const campi: CampoModello[] = [
      { chiave: 'scad', etichetta: 'Scadenza', tipo: 'data', obbligatorio: true },
      { chiave: 'inizio', etichetta: 'Inizio', tipo: 'ora', obbligatorio: true },
      { chiave: 'fine', etichetta: 'Fine', tipo: 'ora', obbligatorio: true },
      {
        chiave: 'durata',
        etichetta: 'Durata',
        tipo: 'durata',
        da: 'inizio',
        a: 'fine',
        obbligatorio: false,
      },
    ];
    expect(
      controllaPlausibilita(
        campi,
        { scad: '2076-01-01', inizio: '14:00', fine: '13:30' },
        { oggi },
      ),
    ).toEqual([
      { campo: 'scad', gravita: 'insolito', motivo: 'dataLontana' },
      { campo: 'fine', gravita: 'insolito', motivo: 'fineGiornoDopo' },
    ]);
    expect(
      controllaPlausibilita(
        campi,
        { scad: '2027-01-10', inizio: '22:30', fine: '23:00' },
        { oggi },
      ),
    ).toEqual([]);
  });
  it('dataLontana', () => {
    expect(dataLontana('1990-05-01', oggi)).toBe(true);
    expect(dataLontana('2099-01-01', oggi)).toBe(true);
    expect(dataLontana('2026-12-01', oggi)).toBe(false);
    expect(dataLontana('2028-06-30T10:00', oggi)).toBe(false);
  });
});

describe('schemaValori: limiti fisici anche sul server', () => {
  const schema = schemaValori([temperatura, polari]);
  it('rifiuta sotto lo zero assoluto e percentuali impossibili', () => {
    const r = schema.safeParse({ t: -300, p: 250 });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.message)).toEqual([
      'Valore impossibile: sotto lo zero assoluto (−273,15 °C)',
      'Valore impossibile: una percentuale va da 0 a 100',
    ]);
  });
  it('numero enorme: «troppo grande», non «al massimo 1 decimali»', () => {
    const r = schema.safeParse({ t: 999_999_999.9, p: 10 });
    expect(r.error?.issues.map((i) => i.message)).toEqual(['Numero troppo grande']);
    const decimali = schema.safeParse({ t: 4.25, p: 10 });
    expect(decimali.error?.issues.map((i) => i.message)).toEqual(['Al massimo 1 decimale']);
  });
  it('accetta valori insoliti ma possibili (−40 °C)', () => {
    expect(schema.safeParse({ t: -40, p: 24 }).success).toBe(true);
  });
});
