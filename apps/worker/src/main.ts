import { avviaWorker } from './worker.js';

const worker = avviaWorker();

for (const segnale of ['SIGINT', 'SIGTERM'] as const) {
  process.once(segnale, () => {
    void worker.ferma().then(() => process.exit(0));
  });
}
