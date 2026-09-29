import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';

/** Testa di una catena di audit salvata fuori dal DB applicativo (F-123). */
export interface Ancora {
  /** `tenant-<uuid>` per le catene dei tenant, `accessi` per la catena di piattaforma. */
  catena: string;
  progressivo: number;
  hash: string;
  /** Data del salvataggio, ISO UTC. */
  il: string;
}

export interface ArchivioAncore {
  ultima(catena: string): Promise<Ancora | null>;
  salva(ancora: Ancora): Promise<void>;
}

const schemaAncora = z.object({
  catena: z.string().regex(/^(accessi|tenant-[0-9a-f-]{36})$/),
  progressivo: z.number().int().min(1),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  il: z.iso.datetime(),
});

/** Nome della catena di un tenant nell'archivio. */
export const catenaTenant = (tenantId: string): string => `tenant-${tenantId}`;

/**
 * Archivio su file: una riga JSON per ancora, un file `<catena>.jsonl` per catena, solo in
 * aggiunta. La cartella va inclusa nel backup off-site (docs/04): è lì che un'eventuale
 * riscrittura coerente della catena nel DB diventa rilevabile.
 */
export function archivioSuFile(cartella: string): ArchivioAncore {
  const file = (catena: string) =>
    join(cartella, `${schemaAncora.shape.catena.parse(catena)}.jsonl`);
  return {
    async ultima(catena) {
      let testo: string;
      try {
        testo = await readFile(file(catena), 'utf8');
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw e;
      }
      const righe = testo.split('\n').filter((r) => r.trim() !== '');
      const ultima = righe.at(-1);
      return ultima === undefined ? null : schemaAncora.parse(JSON.parse(ultima));
    },
    async salva(ancora) {
      const a = schemaAncora.parse(ancora);
      await mkdir(cartella, { recursive: true });
      await appendFile(file(a.catena), `${JSON.stringify(a)}\n`, 'utf8');
    },
  };
}
