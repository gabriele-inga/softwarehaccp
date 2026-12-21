import { FUNZIONI, STATI_TENANT } from '@haccp/shared';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OPZIONI as DEL_SERVIZIO } from '../../../server/sessione/rotte.js';
import { schemaOpzioni } from '../../api/cambi.js';
import { OPZIONI } from '../../test/cambi.js';
import { riepilogo, scheda } from '../../test/scheda.js';
import {
  causali,
  differenze,
  limiti,
  passaggio,
  SENZA_EFFETTO,
  statiPossibili,
} from './effetti.js';

const RADICE = join(import.meta.dirname, '../../../../../..');

describe('ciò che la pagina dice è ciò che fa il programma', () => {
  it('i piani finti delle prove sono quelli del servizio', () => {
    const { configPiani } = schemaOpzioni.parse({ ...DEL_SERVIZIO, passaggi: [] });
    expect(OPZIONI.configPiani).toEqual(configPiani);
  });

  it('ogni passaggio di stato del database ha un nome nella pagina, e nessuno è di troppo', () => {
    const cartella = join(RADICE, 'packages/db/migrations');
    // L'ultima migrazione che definisce i passaggi è quella che vale.
    const testo = readdirSync(cartella)
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .map((f) => readFileSync(join(cartella, f), 'utf8'))
      .filter((t) => /FUNCTION crm_azioni\.passaggi\(\)\s+RETURNS/.test(t))
      .at(-1);
    const veri = [...(testo ?? '').matchAll(/\('cambia_stato', '(\w+)', '(\w+)', '\w+'\)/g)]
      .map(([, da, a]) => `${da ?? ''}>${a ?? ''}`)
      .sort();
    expect(veri.length).toBeGreaterThan(5);
    const spiegati = STATI_TENANT.flatMap((da) =>
      STATI_TENANT.filter((a) => passaggio(da, a) !== undefined).map((a) => `${da}>${a}`),
    );
    expect(spiegati.sort()).toEqual(veri);
  });

  it('le funzioni «che oggi non cambiano niente» non si usano davvero in nessun punto', () => {
    const sorgenti = (cartella: string): string[] =>
      readdirSync(cartella, { withFileTypes: true }).flatMap((v) => {
        const p = join(cartella, v.name);
        // `i18n` contiene solo i nomi da mostrare.
        if (v.isDirectory()) return v.name === 'i18n' || v.name === 'test' ? [] : sorgenti(p);
        return /\.tsx?$/.test(v.name) && !/\.test\.tsx?$/.test(v.name)
          ? [readFileSync(p, 'utf8')]
          : [];
      });
    const tutto = ['api', 'web', 'worker']
      .flatMap((a) => sorgenti(join(RADICE, 'apps', a, 'src')))
      .join('\n');
    const mute = FUNZIONI.filter((f) => !new RegExp(`['"]${f}['"]`).test(tutto));
    expect([...SENZA_EFFETTO].sort()).toEqual([...mute].sort());
  });
});

describe('differenze tra prima e dopo', () => {
  it('da Pro a Base: funzioni perse, e a parte quelle che non fanno niente', () => {
    expect(
      differenze(OPZIONI, { piano: 'pro', eccezioni: {} }, { piano: 'base', eccezioni: {} }),
    ).toEqual({
      perde: [
        'notifiche_push',
        'calendario_attivita',
        'audit_interni',
        'report_avanzati',
        'antivirus_upload',
      ],
      guadagna: [],
      senzaEffetto: ['offline_completo', 'editor_diagrammi'],
    });
  });

  it('una funzione data a parte non si perde; una tolta a parte non si guadagna', () => {
    const eccezioni = { audit_interni: true, report_avanzati: false };
    const giu = differenze(OPZIONI, { piano: 'pro', eccezioni }, { piano: 'base', eccezioni });
    expect(giu.perde).toEqual(['notifiche_push', 'calendario_attivita', 'antivirus_upload']);
    const su = differenze(OPZIONI, { piano: 'base', eccezioni }, { piano: 'pro', eccezioni });
    expect(su.guadagna).toEqual(['notifiche_push', 'calendario_attivita', 'antivirus_upload']);
  });

  it('limiti: le sedi archiviate non contano, le soglie sono quelle del programma', () => {
    const sede = { nome: 'S', comune: null, provincia: null };
    const con = (spazioByte: number, attive: number) =>
      limiti(
        OPZIONI,
        scheda({
          riepilogo: riepilogo({ spazioByte }),
          azienda: {
            sedi: [
              { ...sede, archiviata: true },
              ...Array.from({ length: attive }, () => ({ ...sede, archiviata: false })),
            ],
          },
        }).corpo,
        'base',
      );
    expect(con(0, 0)).toMatchObject({ attive: 0, troppeSedi: false, troppiFile: false });
    expect(con(5 * 1024 ** 3 - 1, 1)).toMatchObject({ troppeSedi: true, troppiFile: false });
    expect(con(5 * 1024 ** 3, 2)).toMatchObject({ troppeSedi: true, troppiFile: true });
    const senza = scheda({ riepilogo: null }).corpo;
    expect(limiti(OPZIONI, senza, 'base')).toMatchObject({ occupa: null, troppiFile: false });
    expect(limiti(OPZIONI, senza, 'enterprise')).toMatchObject({ sedi: null, troppeSedi: false });
  });
});

describe('scelte possibili', () => {
  it('solo quelle del servizio che la pagina sa spiegare', () => {
    expect(statiPossibili(OPZIONI, 'attivo')).toEqual(['sospeso', 'disdetto']);
    expect(statiPossibili(OPZIONI, 'disdetto')).toEqual(['sospeso']);
    const strano = { azione: 'cambia_stato', da: 'attivo', a: 'prova', causale: 'x', testo: 'x' };
    expect(statiPossibili({ ...OPZIONI, passaggi: [strano] }, 'attivo')).toEqual([]);
  });

  it('la frase normale viene prima di «correzione»', () => {
    expect(causali(OPZIONI, 'cambia_stato', 'attivo', 'sospeso').map((c) => c.causale)).toEqual([
      'sospensione',
      'correzione',
    ]);
  });
});
