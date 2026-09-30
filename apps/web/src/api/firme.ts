/** F-035: firma elettronica semplice. */
import { schemaFirma, type NuovaFirma } from '@haccp/shared';
import { useMutation } from '@tanstack/react-query';
import { api } from './client.js';
import { caricaFile } from './file.js';

export function useFirma(tenantId: string) {
  return useMutation({
    mutationFn: async ({
      disegno,
      sedeId,
      ...dati
    }: Omit<NuovaFirma, 'immagineFileId'> & { disegno: Blob | null; sedeId: string | null }) => {
      const immagine = disegno
        ? await caricaFile(tenantId, new File([disegno], 'firma.png', { type: 'image/png' }), {
            funzionalita:
              dati.entitaTipo === 'non_conformita'
                ? 'nc'
                : dati.entitaTipo === 'documento_versione'
                  ? 'documenti'
                  : 'registri',
            sedeId,
          })
        : null;
      return api.post(
        `/t/${encodeURIComponent(tenantId)}/firme`,
        { ...dati, immagineFileId: immagine?.id ?? null },
        schemaFirma,
      );
    },
  });
}
