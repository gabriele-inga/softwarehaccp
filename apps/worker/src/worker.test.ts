import { describe, expect, it } from 'vitest';
import { avviaWorker } from './worker.js';

describe('avviaWorker', () => {
  it('si avvia e si ferma registrando entrambi gli eventi', async () => {
    const messaggi: string[] = [];
    const worker = avviaWorker((m) => messaggi.push(m));
    await worker.ferma();
    expect(messaggi).toEqual(['worker avviato', 'worker fermato']);
  });
});
