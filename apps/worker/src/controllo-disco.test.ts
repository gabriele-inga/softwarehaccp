/** F-092: controllo dello spazio su disco; allarme all'operatore oltre la soglia. */
import { describe, expect, it } from 'vitest';
import type { ContestoJob } from './coda.js';
import { jobControlloDisco, percentualeOccupata, type LeggiDisco } from './controllo-disco.js';
import { jobEmail } from './email/invio.js';

const ADESSO = new Date('2026-12-14T10:35:00.000Z');
// 1000 blocchi: `usati` occupati, 50 riservati a root (liberi ma non disponibili).
const disco = (usati: number) => ({ blocks: 1000, bfree: 1000 - usati, bavail: 950 - usati });

describe('percentualeOccupata', () => {
  it('come df: i blocchi riservati non contano come liberi, arrotondata per eccesso', () => {
    expect(percentualeOccupata(disco(0))).toBe(0);
    expect(percentualeOccupata(disco(475))).toBe(50);
    expect(percentualeOccupata(disco(800))).toBe(85);
    expect(percentualeOccupata(disco(950))).toBe(100);
    expect(percentualeOccupata({ blocks: 0, bfree: 0, bavail: 0 })).toBe(0);
  });
});

describe('job controllo-disco', () => {
  const email = jobEmail({
    trasporto: { sendMail: () => Promise.resolve({}) } as never,
    mittente: 'x',
    urlBase: 'http://localhost',
  });

  async function esegui(leggi: LeggiDisco) {
    const log: { livello: string; messaggio: string }[] = [];
    const accodati: { dati: unknown; id: string | undefined }[] = [];
    const ctx: ContestoJob = {
      id: 'j',
      ripetizione: 0,
      db: null as never,
      log: (livello, messaggio) => log.push({ livello, messaggio }),
      accoda: (_def, dati, o) => {
        accodati.push({ dati, id: o?.id });
        return Promise.resolve(o?.id ?? null);
      },
    };
    await jobControlloDisco({
      cartelle: ['/', '/var/lib/haccp'],
      sogliaPercento: 85,
      email,
      leggi,
      adesso: () => ADESSO,
    }).esegui({}, ctx);
    return { log, accodati };
  }

  it('sotto la soglia: nessun allarme', async () => {
    const { accodati, log } = await esegui(() => Promise.resolve(disco(400)));
    expect(accodati).toEqual([]);
    expect(log.every((r) => r.livello === 'info')).toBe(true);
  });

  it('oltre la soglia: un allarme al giorno per cartella, nel log e via email', async () => {
    const { accodati, log } = await esegui((c) =>
      Promise.resolve(c === '/' ? disco(900) : disco(100)),
    );
    expect(log).toContainEqual({ livello: 'errore', messaggio: 'ALLARME disco.pieno' });
    expect(accodati).toHaveLength(1);
    expect(accodati[0]?.dati).toEqual({
      modello: 'allarme_disco',
      destinatario: { tipo: 'operatore' },
      parametri: { cartella: '/', occupato: '95', soglia: '85' },
    });
    const ripetuto = await esegui((c) => Promise.resolve(c === '/' ? disco(900) : disco(100)));
    expect(ripetuto.accodati[0]?.id).toBe(accodati[0]?.id);
  });

  it('cartella non leggibile: avviso nel log, le altre si controllano lo stesso', async () => {
    const { accodati, log } = await esegui((c) =>
      c === '/' ? Promise.reject(new Error('ENOENT')) : Promise.resolve(disco(900)),
    );
    expect(log[0]).toEqual({ livello: 'avviso', messaggio: 'spazio su disco non leggibile' });
    expect(accodati).toHaveLength(1);
  });
});
