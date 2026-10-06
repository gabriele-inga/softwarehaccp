/**
 * F-100: scansione antivirus dei file caricati con ClamAV (clamd, protocollo INSTREAM su TCP),
 * senza dipendenze. Il job legge il file dallo storage, lo invia a clamd e registra l'esito:
 * `pulito` o `infetto` (non più scaricabile, audit e notifica agli amministratori). Se clamd
 * non risponde il job si ripete; esaurite le ripetizioni il file resta `in_attesa`.
 */
import { connect } from 'node:net';
import { accodaNotifica, audit, impostaStatoScansione, leggiFile, leggiSede } from '@haccp/db';
import { CODA_SCANSIONE_FILE, schemaJobScansione } from '@haccp/shared';
import { contestoSistema, jobPerTenant, type DefinizioneJob } from './coda.js';
import type { ArchivioWorker } from './storage.js';

export type EsitoScansione = { esito: 'pulito' } | { esito: 'infetto'; firma: string };
export type Scansiona = (contenuto: Buffer) => Promise<EsitoScansione>;

/** Blocchi inviati a clamd (deve stare sotto StreamMaxLength della sua configurazione). */
const BLOCCO = 64 * 1024;

/** Client clamd: `tcp://host:porta`. Rifiuta se clamd non risponde o risponde con un errore. */
export function scansioneClamd(url: string, timeoutMs = 60_000): Scansiona {
  const u = new URL(url);
  return (contenuto) =>
    new Promise((ok, ko) => {
      const socket = connect({ host: u.hostname, port: Number(u.port) });
      const parti: Buffer[] = [];
      socket.setTimeout(timeoutMs, () => {
        socket.destroy(new Error('clamd: tempo scaduto'));
      });
      socket.on('error', ko);
      socket.on('data', (d) => parti.push(d));
      socket.on('end', () => {
        const risposta = Buffer.concat(parti).toString('utf8').replace(/\0/g, '').trim();
        // Esempi: "stream: OK", "stream: Eicar-Test-Signature FOUND", "INSTREAM size limit exceeded. ERROR".
        const trovato = /^stream: (.+) FOUND$/.exec(risposta);
        if (risposta === 'stream: OK') ok({ esito: 'pulito' });
        else if (trovato?.[1]) ok({ esito: 'infetto', firma: trovato[1] });
        else ko(new Error(`clamd: risposta inattesa (${risposta.slice(0, 100)})`));
      });
      socket.on('connect', () => {
        socket.write('zINSTREAM\0');
        for (let i = 0; i < contenuto.length; i += BLOCCO) {
          const blocco = contenuto.subarray(i, i + BLOCCO);
          const lunghezza = Buffer.alloc(4);
          lunghezza.writeUInt32BE(blocco.length);
          socket.write(lunghezza);
          socket.write(blocco);
        }
        socket.end(Buffer.alloc(4));
      });
    });
}

export function jobScansioneFile(o: {
  scansiona: Scansiona | null;
  archivio: ArchivioWorker;
}): DefinizioneJob {
  return jobPerTenant({
    nome: CODA_SCANSIONE_FILE,
    dati: schemaJobScansione.pick({ fileId: true }),
    ripetizioni: { volte: 5, ritardoSecondi: 60 },
    esegui: async (tx, { tenantId, fileId }, { log }) => {
      const f = await leggiFile(tx, fileId);
      if (f?.stato !== 'caricato' || f.statoScansione !== 'in_attesa') return;
      if (!o.scansiona) {
        // Accodato dall'api ma il worker non ha CLAMAV_URL: si segnala, il file resta in attesa.
        log('avviso', 'scansione antivirus richiesta ma CLAMAV_URL non configurato', { fileId });
        throw new Error('antivirus non configurato nel worker');
      }
      const contenuto = await o.archivio.leggi(f.chiaveStorage);
      if (!contenuto) {
        await impostaStatoScansione(tx, f.id, 'errore');
        log('avviso', 'file da scansionare non trovato nello storage', { fileId });
        return;
      }
      const esito = await o.scansiona(contenuto);
      const ctx = contestoSistema(tenantId);
      if (esito.esito === 'pulito') {
        await impostaStatoScansione(tx, f.id, 'pulito');
        await audit(tx, ctx, {
          azione: 'scansione_antivirus',
          entitaTipo: 'file',
          entitaId: f.id,
          sedeId: f.sedeId,
          dopo: { statoScansione: 'pulito' },
        });
        return;
      }
      await impostaStatoScansione(tx, f.id, 'infetto');
      await audit(tx, ctx, {
        azione: 'scansione_antivirus',
        entitaTipo: 'file',
        entitaId: f.id,
        sedeId: f.sedeId,
        dopo: { statoScansione: 'infetto', firma: esito.firma },
      });
      const sede = f.sedeId ? await leggiSede(tx, f.sedeId) : null;
      await accodaNotifica(tx, {
        tenantId,
        sedeId: f.sedeId,
        evento: 'file.infetto',
        chiave: `file-infetto:${f.id}`,
        titolo: `File bloccato dall’antivirus: ${f.nomeOriginale}`,
        corpo: `Il file è stato bloccato e non si può più scaricare${sede ? ` (sede ${sede.nome})` : ''}. Rilevato: ${esito.firma}.`,
        link: `/t/${tenantId}/altro`,
        ruoli: ['admin'],
      });
      log('avviso', 'file infetto bloccato', { fileId: f.id, firma: esito.firma });
    },
  });
}
