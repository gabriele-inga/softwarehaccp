/** F-091: controllo dei backup dagli esiti scritti dal servizio `backup`; allarme all'operatore. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { ContestoJob } from './coda.js';
import { jobControlloBackup, valutaBackup, type EsitoBackup } from './controllo-backup.js';
import { jobEmail } from './email/invio.js';

const ADESSO = new Date('2026-10-06T07:20:00.000Z');
const esito = (oreFa: number, e: 'ok' | 'errore' = 'ok'): EsitoBackup => ({
  il: new Date(ADESSO.getTime() - oreFa * 3_600_000).toISOString(),
  esito: e,
  messaggio: e === 'ok' ? 'snapshot 1a2b3c4d' : 'repository non raggiungibile',
});

describe('valutaBackup', () => {
  it('in regola, fallito, assente o vecchio, prova di ripristino fallita', () => {
    expect(valutaBackup(esito(5), esito(500), ADESSO)).toEqual([]);
    expect(valutaBackup(esito(5, 'errore'), null, ADESSO)).toEqual(['fallito']);
    expect(valutaBackup(null, null, ADESSO)).toEqual(['assente']);
    expect(valutaBackup(esito(31), null, ADESSO)).toEqual(['assente']);
    expect(valutaBackup(esito(5), esito(2, 'errore'), ADESSO)).toEqual(['ripristino_fallito']);
  });
});

describe('job controllo-backup', () => {
  const cartella = mkdtempSync(join(tmpdir(), 'stato-backup-'));
  afterAll(() => {
    rmSync(cartella, { recursive: true, force: true });
  });
  const email = jobEmail({
    trasporto: { sendMail: () => Promise.resolve({}) } as never,
    mittente: 'x',
    urlBase: 'http://localhost',
  });

  async function esegui() {
    const log: { livello: string; messaggio: string; dati?: Record<string, unknown> }[] = [];
    const accodati: { dati: unknown; id: string | undefined }[] = [];
    const ctx: ContestoJob = {
      id: 'j',
      ripetizione: 0,
      db: null as never,
      log: (livello, messaggio, dati) =>
        log.push({ livello, messaggio, ...(dati ? { dati } : {}) }),
      accoda: (_def, dati, o) => {
        accodati.push({ dati, id: o?.id });
        return Promise.resolve(o?.id ?? null);
      },
    };
    await jobControlloBackup({ cartellaStato: cartella, email, adesso: () => ADESSO }).esegui(
      {},
      ctx,
    );
    return { log, accodati };
  }

  it('esiti in regola: nessun allarme', async () => {
    writeFileSync(join(cartella, 'backup.json'), JSON.stringify(esito(5)));
    writeFileSync(join(cartella, 'prova-ripristino.json'), JSON.stringify(esito(200)));
    const { log, accodati } = await esegui();
    expect(accodati).toEqual([]);
    expect(log.map((r) => r.messaggio)).toEqual(['backup in regola']);
  });

  it('backup fallito e prova fallita: allarme nel log ed email all’operatore, una al giorno', async () => {
    writeFileSync(join(cartella, 'backup.json'), JSON.stringify(esito(5, 'errore')));
    writeFileSync(join(cartella, 'prova-ripristino.json'), JSON.stringify(esito(3, 'errore')));
    const { log, accodati } = await esegui();
    expect(log.filter((r) => r.livello === 'errore').map((r) => r.dati?.['motivo'])).toEqual([
      'fallito',
      'ripristino_fallito',
    ]);
    expect(accodati.map((a) => a.dati)).toEqual([
      {
        modello: 'allarme_backup',
        destinatario: { tipo: 'operatore' },
        parametri: { motivo: 'fallito', il: esito(5).il },
      },
      {
        modello: 'allarme_backup',
        destinatario: { tipo: 'operatore' },
        parametri: { motivo: 'ripristino_fallito', il: esito(3).il },
      },
    ]);
    // Stesso giorno e motivo ⇒ stesso id (nessun doppione nella coda).
    expect((await esegui()).accodati.map((a) => a.id)).toEqual(accodati.map((a) => a.id));
  });

  it('file assente o illeggibile: allarme "assente"', async () => {
    writeFileSync(join(cartella, 'backup.json'), 'non json');
    const { accodati } = await esegui();
    expect(accodati[0]?.dati).toMatchObject({ parametri: { motivo: 'assente', il: 'mai' } });
  });
});
