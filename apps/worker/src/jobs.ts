import type { DefinizioneJob } from './coda.js';
import type { ConfigWorker } from './config.js';
import { jobPuliziaAuth } from './pulizia-auth.js';

/** Job registrati dal worker. I moduli aggiungono qui le proprie definizioni. */
export function creaJobs(config: ConfigWorker): readonly DefinizioneJob[] {
  return [jobPuliziaAuth(config.puliziaAuthGiorni)];
}
